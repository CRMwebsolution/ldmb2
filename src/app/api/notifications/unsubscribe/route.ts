import { NextRequest, NextResponse } from "next/server";
import { isValidUuid, maskEmail } from "@/lib/notifications";
import { notificationsServiceClient } from "@/lib/notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token")?.trim() || "";
    if (!isValidUuid(token)) {
      return NextResponse.json({ error: "Invalid unsubscribe link." }, { status: 400 });
    }

    const db = notificationsServiceClient();
    const { data, error } = await db
      .from("notification_subscribers")
      .select("email, first_name, status, event_reminders, promotions")
      .eq("unsubscribe_token", token)
      .maybeSingle();

    if (error) {
      console.error("Unsubscribe lookup failed", error);
      return NextResponse.json({ error: "Unable to look up subscription right now." }, { status: 503 });
    }

    if (!data) {
      return NextResponse.json({ error: "We could not find a subscription matching this link." }, { status: 404 });
    }

    return NextResponse.json(
      {
        ok: true,
        maskedEmail: maskEmail(data.email),
        firstName: data.first_name,
        status: data.status,
        eventReminders: data.event_reminders,
        promotions: data.promotions,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Unsubscribe GET failed", error);
    return NextResponse.json({ error: "Unable to load subscription preferences." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!isValidUuid(token)) {
      return NextResponse.json({ error: "Invalid unsubscribe link." }, { status: 400 });
    }

    const action = body?.action === "update" ? "update" : "unsubscribe";
    const db = notificationsServiceClient();
    const now = new Date().toISOString();

    const { data: existing, error: lookupError } = await db
      .from("notification_subscribers")
      .select("id, email, status, event_reminders, promotions")
      .eq("unsubscribe_token", token)
      .maybeSingle();

    if (lookupError) {
      console.error("Unsubscribe POST lookup failed", lookupError);
      return NextResponse.json({ error: "Unable to update subscription right now." }, { status: 503 });
    }

    if (!existing) {
      return NextResponse.json({ error: "We could not find a subscription matching this link." }, { status: 404 });
    }

    let nextStatus = "unsubscribed";
    let nextEventReminders = false;
    let nextPromotions = false;
    let nextUnsubscribedAt: string | null = now;

    if (action === "update") {
      nextEventReminders = Boolean(body.eventReminders);
      nextPromotions = Boolean(body.promotions);
      if (nextEventReminders || nextPromotions) {
        nextStatus = "subscribed";
        nextUnsubscribedAt = null;
      }
    }

    const { error: updateError } = await db
      .from("notification_subscribers")
      .update({
        status: nextStatus,
        event_reminders: nextEventReminders,
        promotions: nextPromotions,
        unsubscribed_at: nextUnsubscribedAt,
        updated_at: now,
      })
      .eq("id", existing.id);

    if (updateError) {
      console.error("Unsubscribe update failed", updateError);
      return NextResponse.json({ error: "Could not save your preferences right now." }, { status: 503 });
    }

    return NextResponse.json(
      {
        ok: true,
        maskedEmail: maskEmail(existing.email),
        status: nextStatus,
        eventReminders: nextEventReminders,
        promotions: nextPromotions,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Unsubscribe POST failed", error);
    return NextResponse.json({ error: "Could not process your request right now." }, { status: 500 });
  }
}
