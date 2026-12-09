import { NextRequest, NextResponse } from "next/server";
import {
  buildUnsubscribeUrl,
  isLikelySpamSignup,
  isValidEmail,
  normalizeEmail,
  sanitizeFirstName,
  sanitizeSource,
} from "@/lib/notifications";
import {
  notificationsServiceClient,
  resolveSiteOrigin,
  triggerNotificationWebhook,
} from "@/lib/notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (Number(request.headers.get("content-length") || 0) > 4096) {
      return NextResponse.json({ error: "Request payload is too large." }, { status: 413 });
    }

    const body = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    // Honeypot field for bots.
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true, alreadySubscribed: false, notificationQueued: false });
    }

    const rawEmail = typeof body.email === "string" ? body.email : "";
    if (!isValidEmail(rawEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const email = normalizeEmail(rawEmail);
    const firstName = sanitizeFirstName(body.firstName);
    const source = sanitizeSource(body.source);
    const eventReminders = body.eventReminders !== false;
    const promotions = body.promotions !== false;

    if (!eventReminders && !promotions) {
      return NextResponse.json(
        { error: "Please choose at least one notification type (event reminders or promotions)." },
        { status: 400 },
      );
    }

    if (isLikelySpamSignup(email, firstName || "")) {
      return NextResponse.json({ ok: true, alreadySubscribed: false, notificationQueued: false });
    }

    const db = notificationsServiceClient();
    const now = new Date().toISOString();

    const { data: existing, error: lookupError } = await db
      .from("notification_subscribers")
      .select("id, email, first_name, status, event_reminders, promotions, unsubscribe_token")
      .eq("email", email)
      .maybeSingle();

    if (lookupError) {
      console.error("Subscriber lookup failed", {
        code: lookupError.code,
        message: lookupError.message,
        hint: lookupError.hint,
      });
      return NextResponse.json(
        { error: "Could not save your signup right now. Please try again shortly." },
        { status: 503 },
      );
    }

    let unsubscribeToken: string;
    let alreadySubscribed = false;
    let reactivated = false;
    let savedName = firstName;

    if (!existing) {
      const { data: inserted, error: insertError } = await db
        .from("notification_subscribers")
        .insert({
          email,
          first_name: firstName,
          status: "subscribed",
          event_reminders: eventReminders,
          promotions,
          source,
          subscribed_at: now,
          updated_at: now,
        })
        .select("unsubscribe_token, first_name")
        .single();

      if (insertError || !inserted) {
        console.error("Subscriber insert failed", insertError);
        return NextResponse.json(
          { error: "Could not save your signup right now. Please try again shortly." },
          { status: 503 },
        );
      }

      unsubscribeToken = inserted.unsubscribe_token;
      savedName = inserted.first_name;
    } else {
      unsubscribeToken = existing.unsubscribe_token;
      savedName = firstName ?? existing.first_name;
      alreadySubscribed = existing.status === "subscribed";
      reactivated = existing.status !== "subscribed";

      const { error: updateError } = await db
        .from("notification_subscribers")
        .update({
          first_name: savedName,
          status: "subscribed",
          event_reminders: eventReminders,
          promotions,
          source,
          subscribed_at: reactivated ? now : undefined,
          unsubscribed_at: null,
          updated_at: now,
        })
        .eq("id", existing.id);

      if (updateError) {
        console.error("Subscriber update failed", updateError);
        return NextResponse.json(
          { error: "Could not update your notification preferences right now." },
          { status: 503 },
        );
      }
    }

    const origin = resolveSiteOrigin(request);
    const unsubscribeUrl = buildUnsubscribeUrl(unsubscribeToken, origin);

    let notificationQueued = false;
    if (!alreadySubscribed) {
      const webhookResult = await triggerNotificationWebhook({
        eventType: "signup",
        siteOrigin: origin,
        timestamp: now,
        subscriber: {
          email,
          firstName: savedName || "",
          eventReminders,
          promotions,
          source,
          reactivated,
          unsubscribeUrl,
        },
      });
      notificationQueued = webhookResult.ok;
      if (!webhookResult.ok) {
        console.warn("Notification signup webhook did not queue:", webhookResult.error);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        alreadySubscribed,
        reactivated,
        notificationQueued,
        preferences: { eventReminders, promotions },
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("Notification signup failed", error);
    return NextResponse.json(
      { error: "Could not process your signup right now. Please try again." },
      { status: 500 },
    );
  }
}
