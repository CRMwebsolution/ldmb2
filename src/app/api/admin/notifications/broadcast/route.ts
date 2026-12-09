import { NextRequest, NextResponse } from "next/server";
import {
  buildUnsubscribeUrl,
  isValidEmail,
  isValidUuid,
  matchesCampaignAudience,
  normalizeEmail,
  type NotificationCampaignType,
} from "@/lib/notifications";
import {
  notificationsServiceClient,
  requireRaceAdminWithUser,
  resolveSiteOrigin,
  triggerNotificationWebhook,
} from "@/lib/notifications-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set<NotificationCampaignType>(["event_reminder", "promotion", "all"]);

function cleanHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireRaceAdminWithUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: "Admin access required." }, { status: 401 });
    }

    const body = await request.json();
    const campaignType = body?.campaignType as NotificationCampaignType;
    if (!ALLOWED_TYPES.has(campaignType)) {
      return NextResponse.json({ error: "Invalid notification type." }, { status: 400 });
    }

    const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
    const headline = typeof body?.headline === "string" ? body.headline.trim() : "";
    const messageBody = typeof body?.body === "string" ? body.body.trim() : "";
    const ctaLabel = typeof body?.ctaLabel === "string" ? body.ctaLabel.trim().slice(0, 80) : "";
    const rawCtaUrl = typeof body?.ctaUrl === "string" ? body.ctaUrl.trim() : "";
    const ctaUrl = cleanHttpUrl(rawCtaUrl);
    const raceId = typeof body?.raceId === "string" && isValidUuid(body.raceId) ? body.raceId.trim() : null;
    const eventName = typeof body?.eventName === "string" ? body.eventName.trim().slice(0, 120) : "";
    const eventDate = typeof body?.eventDate === "string" ? body.eventDate.trim().slice(0, 40) : "";
    const rawTestEmail = typeof body?.testEmail === "string" ? body.testEmail.trim() : "";

    if (!subject || subject.length > 200) {
      return NextResponse.json({ error: "Subject is required (max 200 characters)." }, { status: 400 });
    }
    if (!headline || headline.length > 200) {
      return NextResponse.json({ error: "Headline is required (max 200 characters)." }, { status: 400 });
    }
    if (!messageBody || messageBody.length > 10_000) {
      return NextResponse.json({ error: "Message body is required (max 10,000 characters)." }, { status: 400 });
    }
    if (rawCtaUrl && !ctaUrl) {
      return NextResponse.json({ error: "Button link must start with http:// or https://." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const origin = resolveSiteOrigin(request);

    // Test-send mode: sends a single preview email to the specified address without touching subscriber records.
    if (rawTestEmail) {
      if (!isValidEmail(rawTestEmail)) {
        return NextResponse.json({ error: "Please enter a valid test email address." }, { status: 400 });
      }
      const testEmail = normalizeEmail(rawTestEmail);
      const webhookResult = await triggerNotificationWebhook({
        eventType: "test",
        siteOrigin: origin,
        timestamp: now,
        campaign: {
          id: "test-preview",
          type: campaignType,
          subject,
          headline,
          body: messageBody,
          ctaLabel: ctaLabel || "",
          ctaUrl: ctaUrl || "",
          eventName,
          eventDate,
        },
        recipients: [
          {
            email: testEmail,
            firstName: "Track Admin",
            unsubscribeUrl: `${origin}/events`,
          },
        ],
      });

      if (!webhookResult.ok) {
        return NextResponse.json(
          {
            error: "Could not send test email through n8n.",
            details: webhookResult.error || "Webhook returned a non-2xx response.",
          },
          { status: 502 },
        );
      }

      return NextResponse.json(
        {
          ok: true,
          mode: "test",
          recipientEmail: testEmail,
          sentAt: now,
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    const db = notificationsServiceClient();
    const { data: rows, error: listError } = await db
      .from("notification_subscribers")
      .select("id, email, first_name, status, event_reminders, promotions, unsubscribe_token")
      .eq("status", "subscribed")
      .order("subscribed_at", { ascending: true });

    if (listError) {
      console.error("Failed loading subscribers for broadcast", listError);
      return NextResponse.json({ error: "Could not load subscribers." }, { status: 503 });
    }

    const matching = (rows || []).filter((row) => matchesCampaignAudience(row, campaignType));
    if (matching.length === 0) {
      return NextResponse.json(
        { error: "No active subscribers match this audience yet." },
        { status: 400 },
      );
    }

    const { data: campaignRow, error: insertError } = await db
      .from("notification_campaigns")
      .insert({
        campaign_type: campaignType,
        subject,
        headline,
        body: messageBody,
        cta_label: ctaLabel || null,
        cta_url: ctaUrl,
        race_id: raceId,
        recipient_count: matching.length,
        delivery_status: "queued",
        trigger_source: "manual",
        created_by: auth.email,
      })
      .select("id")
      .single();

    if (insertError || !campaignRow) {
      console.error("Failed creating campaign log", insertError);
      return NextResponse.json({ error: "Could not record campaign in database." }, { status: 503 });
    }

    const recipients = matching.map((sub) => ({
      email: sub.email,
      firstName: sub.first_name || "",
      unsubscribeUrl: buildUnsubscribeUrl(sub.unsubscribe_token, origin),
    }));

    const webhookResult = await triggerNotificationWebhook({
      eventType: "broadcast",
      siteOrigin: origin,
      timestamp: now,
      campaign: {
        id: campaignRow.id,
        type: campaignType,
        subject,
        headline,
        body: messageBody,
        ctaLabel: ctaLabel || "",
        ctaUrl: ctaUrl || "",
        eventName,
        eventDate,
      },
      recipients,
    });

    if (!webhookResult.ok) {
      const note = (webhookResult.error || "n8n webhook did not accept the broadcast.").slice(0, 500);
      await db
        .from("notification_campaigns")
        .update({
          delivery_status: "failed",
          delivery_note: note,
        })
        .eq("id", campaignRow.id);

      return NextResponse.json(
        {
          error:
            "Campaign was saved in history as failed because the n8n workflow could not be triggered.",
          details: note,
          campaignId: campaignRow.id,
          recipientCount: matching.length,
        },
        { status: 502 },
      );
    }

    await db
      .from("notification_campaigns")
      .update({
        delivery_status: "queued",
        delivery_note: `Sent to n8n webhook for ${matching.length} active recipient${matching.length === 1 ? "" : "s"}.`,
        sent_at: now,
      })
      .eq("id", campaignRow.id);

    return NextResponse.json(
      {
        ok: true,
        mode: "broadcast",
        campaignId: campaignRow.id,
        recipientCount: matching.length,
        sentAt: now,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Broadcast request failed", error);
    return NextResponse.json({ error: "Could not send notification broadcast." }, { status: 500 });
  }
}
