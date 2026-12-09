import { NextRequest, NextResponse } from "next/server";
import {
  buildAutoReminderContent,
  buildUnsubscribeUrl,
  DEFAULT_SITE_ORIGIN,
  dueReminderTrigger,
  type ReminderScheduleSettings,
} from "@/lib/notifications";
import {
  notificationsServiceClient,
  requireRaceAdminWithUser,
  resolveSiteOrigin,
  triggerNotificationWebhook,
  verifyNotificationWebhookSecret,
} from "@/lib/notifications-server";
import { todayAtTrack } from "@/lib/race-schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_SETTINGS: ReminderScheduleSettings = {
  auto_reminders_enabled: true,
  remind_days_before: 3,
  remind_day_of: true,
};

export async function POST(request: NextRequest) {
  try {
    const validSecret = verifyNotificationWebhookSecret(request);
    let actor = "auto-scheduler";

    if (!validSecret) {
      const adminAuth = await requireRaceAdminWithUser(request);
      if (!adminAuth.ok) {
        return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
      }
      actor = adminAuth.email || "admin-manual-check";
    }

    let dryRun = false;
    try {
      const parsed = await request.json();
      dryRun = Boolean(parsed?.dryRun);
    } catch {
      // Empty body is valid for scheduled triggers.
    }

    const db = notificationsServiceClient();
    const { data: settingsRow } = await db
      .from("notification_settings")
      .select("auto_reminders_enabled, remind_days_before, remind_day_of")
      .eq("id", 1)
      .maybeSingle();

    const settings: ReminderScheduleSettings = settingsRow
      ? {
          auto_reminders_enabled: settingsRow.auto_reminders_enabled,
          remind_days_before: settingsRow.remind_days_before,
          remind_day_of: settingsRow.remind_day_of,
        }
      : DEFAULT_SETTINGS;

    const todayYmd = todayAtTrack();

    if (!settings.auto_reminders_enabled) {
      return NextResponse.json(
        { ok: true, today: todayYmd, skipped: "disabled", dueCount: 0, results: [] },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    const { data: races, error: racesError } = await db
      .from("races")
      .select("id, name, date, special_label, slug, event_status, show_on_schedule, auto_reminders_enabled")
      .eq("show_on_schedule", true)
      .eq("event_status", "scheduled")
      .gte("date", todayYmd)
      .order("date", { ascending: true });

    if (racesError) {
      console.error("Auto-reminder race lookup failed", racesError);
      return NextResponse.json({ error: "Could not load upcoming races." }, { status: 503 });
    }

    const dueItems = (races || [])
      .filter((race) => race.auto_reminders_enabled !== false)
      .map((race) => ({
        race,
        trigger: dueReminderTrigger(race.date, todayYmd, settings),
      }))
      .filter((item): item is { race: NonNullable<typeof races>[number]; trigger: "auto_lead" | "auto_dayof" } =>
        Boolean(item.trigger),
      );

    if (dueItems.length === 0) {
      return NextResponse.json(
        {
          ok: true,
          today: todayYmd,
          checkedRaces: (races || []).length,
          dueCount: 0,
          results: [],
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    const raceIds = dueItems.map((item) => item.race.id);
    const { data: priorCampaigns, error: priorError } = await db
      .from("notification_campaigns")
      .select("race_id, trigger_source, delivery_status")
      .in("race_id", raceIds)
      .eq("delivery_status", "queued");

    if (priorError) {
      console.error("Auto-reminder prior campaign check failed", priorError);
      return NextResponse.json({ error: "Could not check sent reminder history." }, { status: 503 });
    }

    const alreadySentKeys = new Set(
      (priorCampaigns || []).map((row) => `${row.race_id}:${row.trigger_source}`),
    );

    const { data: subscribers, error: subError } = await db
      .from("notification_subscribers")
      .select("email, first_name, unsubscribe_token")
      .eq("status", "subscribed")
      .eq("event_reminders", true)
      .order("subscribed_at", { ascending: true });

    if (subError) {
      console.error("Auto-reminder subscriber lookup failed", subError);
      return NextResponse.json({ error: "Could not load event reminder subscribers." }, { status: 503 });
    }

    const activeSubscribers = subscribers || [];
    const origin = validSecret
      ? (process.env.ANALYTICS_ALLOWED_ORIGIN?.trim() || DEFAULT_SITE_ORIGIN)
      : resolveSiteOrigin(request);

    const results: Array<{
      raceId: string;
      raceName: string;
      raceDate: string;
      trigger: string;
      status: string;
      recipientCount: number;
      note?: string;
    }> = [];

    for (const { race, trigger } of dueItems) {
      const dedupeKey = `${race.id}:${trigger}`;
      if (alreadySentKeys.has(dedupeKey)) {
        results.push({
          raceId: race.id,
          raceName: race.name,
          raceDate: race.date,
          trigger,
          status: "already_sent",
          recipientCount: 0,
        });
        continue;
      }

      if (activeSubscribers.length === 0) {
        results.push({
          raceId: race.id,
          raceName: race.name,
          raceDate: race.date,
          trigger,
          status: "skipped_no_subscribers",
          recipientCount: 0,
        });
        continue;
      }

      const content = buildAutoReminderContent(race, trigger, settings.remind_days_before, origin);

      if (dryRun) {
        results.push({
          raceId: race.id,
          raceName: race.name,
          raceDate: race.date,
          trigger,
          status: "would_send",
          recipientCount: activeSubscribers.length,
          note: content.subject,
        });
        continue;
      }

      const now = new Date().toISOString();
      const { data: campaignRow, error: insertError } = await db
        .from("notification_campaigns")
        .insert({
          campaign_type: "event_reminder",
          subject: content.subject,
          headline: content.headline,
          body: content.body,
          cta_label: content.ctaLabel,
          cta_url: content.ctaUrl,
          race_id: race.id,
          recipient_count: activeSubscribers.length,
          delivery_status: "queued",
          trigger_source: trigger,
          created_by: actor,
        })
        .select("id")
        .single();

      if (insertError) {
        // Unique index conflict means a concurrent run already queued this reminder.
        if (insertError.code === "23505") {
          results.push({
            raceId: race.id,
            raceName: race.name,
            raceDate: race.date,
            trigger,
            status: "already_sent",
            recipientCount: 0,
          });
          continue;
        }
        console.error("Auto-reminder insert failed", insertError);
        results.push({
          raceId: race.id,
          raceName: race.name,
          raceDate: race.date,
          trigger,
          status: "failed",
          recipientCount: 0,
          note: insertError.message,
        });
        continue;
      }

      const recipients = activeSubscribers.map((sub) => ({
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
          type: "event_reminder",
          subject: content.subject,
          headline: content.headline,
          body: content.body,
          ctaLabel: content.ctaLabel,
          ctaUrl: content.ctaUrl,
          eventName: `${race.name} Race Night`,
          eventDate: race.date,
        },
        recipients,
      });

      if (!webhookResult.ok) {
        const note = (webhookResult.error || "n8n webhook rejected auto-reminder.").slice(0, 500);
        await db
          .from("notification_campaigns")
          .update({ delivery_status: "failed", delivery_note: note })
          .eq("id", campaignRow.id);
        results.push({
          raceId: race.id,
          raceName: race.name,
          raceDate: race.date,
          trigger,
          status: "failed",
          recipientCount: activeSubscribers.length,
          note,
        });
        continue;
      }

      await db
        .from("notification_campaigns")
        .update({
          delivery_status: "queued",
          delivery_note: `Auto-sent (${trigger}) to ${activeSubscribers.length} subscriber${
            activeSubscribers.length === 1 ? "" : "s"
          }.`,
          sent_at: now,
        })
        .eq("id", campaignRow.id);

      results.push({
        raceId: race.id,
        raceName: race.name,
        raceDate: race.date,
        trigger,
        status: "queued",
        recipientCount: activeSubscribers.length,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        today: todayYmd,
        checkedRaces: (races || []).length,
        dueCount: dueItems.length,
        results,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Auto-reminder job failed", error);
    return NextResponse.json({ error: "Auto-reminder check failed." }, { status: 500 });
  }
}
