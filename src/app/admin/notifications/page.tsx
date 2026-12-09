"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Download,
  Mail,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Eye,
  FlaskConical,
  Clock,
  CloudRain,
  Trophy,
  Megaphone,
  Save,
  Play,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/supabase/auth-context";
import type {
  NotificationCampaign,
  NotificationSettings,
  NotificationSubscriber,
  Race,
} from "@/lib/supabase/types";
import {
  buildQuickTemplate,
  calendarDaysBetween,
  DEFAULT_SITE_ORIGIN,
  isValidEmail,
  matchesCampaignAudience,
  normalizeEmail,
  subscribersToCsv,
  type NotificationCampaignType,
  type QuickTemplateKey,
} from "@/lib/notifications";
import { isUpcomingEvent, todayAtTrack } from "@/lib/race-schedule";
import { formatRaceDate } from "@/lib/race-results";

type ActiveTab = "subscribers" | "broadcast" | "automation";
type StatusFilter = "all" | "subscribed" | "unsubscribed";

const DEFAULT_SETTINGS: NotificationSettings = {
  id: 1,
  auto_reminders_enabled: true,
  remind_days_before: 3,
  remind_day_of: true,
  updated_at: "",
};

function badgeForCampaignType(type: NotificationCampaignType): string {
  if (type === "event_reminder") return "Event Reminder";
  if (type === "promotion") return "Track Promotion";
  return "Little Doo Update";
}

function triggerLabel(source?: string | null): string {
  if (source === "auto_lead") return "Auto Lead";
  if (source === "auto_dayof") return "Auto Race Day";
  if (source === "test") return "Test";
  return "Manual";
}

export default function AdminNotificationsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<ActiveTab>("subscribers");
  const [subscribers, setSubscribers] = useState<NotificationSubscriber[]>([]);
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [upcomingRaces, setUpcomingRaces] = useState<Race[]>([]);
  const [latestResultsRace, setLatestResultsRace] = useState<Race | null>(null);
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Subscriber filters & manual add
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("subscribed");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newReminders, setNewReminders] = useState(true);
  const [newPromos, setNewPromos] = useState(true);
  const [adding, setAdding] = useState(false);
  const [subFeedback, setSubFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Broadcast form & test send
  const [campaignType, setCampaignType] = useState<NotificationCampaignType>("event_reminder");
  const [selectedRaceId, setSelectedRaceId] = useState("");
  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [body, setBody] = useState("");
  const [ctaLabel, setCtaLabel] = useState("View Race Schedule");
  const [ctaUrl, setCtaUrl] = useState(`${DEFAULT_SITE_ORIGIN}/events`);
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [sending, setSending] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Automation controls
  const [savingSettings, setSavingSettings] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [togglingRaceId, setTogglingRaceId] = useState<string | null>(null);
  const [autoFeedback, setAutoFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const effectiveTestEmail = testEmail || user?.email || "";

  const fetchNotificationData = useCallback(async () => {
    const [subsRes, campsRes, racesRes, settingsRes] = await Promise.all([
      supabase
        .from("notification_subscribers")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("notification_campaigns")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(35),
      supabase
        .from("races")
        .select("*")
        .order("date", { ascending: false }),
      supabase
        .from("notification_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (subsRes.error) throw subsRes.error;
    if (campsRes.error) throw campsRes.error;

    const allRaces = racesRes.data || [];
    const todayStr = todayAtTrack();
    const upcoming = allRaces
      .filter((race) => race.show_on_schedule && isUpcomingEvent(race, todayStr))
      .sort((a, b) => a.date.localeCompare(b.date));
    const latestWithResults =
      allRaces.find((race) => race.published || race.live_results) || null;

    return {
      subscribers: subsRes.data || [],
      campaigns: campsRes.data || [],
      upcomingRaces: upcoming,
      latestResultsRace: latestWithResults,
      settings: settingsRes.data || DEFAULT_SETTINGS,
    };
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await fetchNotificationData();
      setSubscribers(result.subscribers);
      setCampaigns(result.campaigns);
      setUpcomingRaces(result.upcomingRaces);
      setLatestResultsRace(result.latestResultsRace);
      setSettings(result.settings);
    } catch (err) {
      console.error("Failed to load notification data:", err);
      setLoadError(
        "Could not load notification list tables. Make sure both notification SQL migrations have been applied in Supabase.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchNotificationData]);

  useEffect(() => {
    let active = true;
    fetchNotificationData()
      .then((result) => {
        if (!active) return;
        setSubscribers(result.subscribers);
        setCampaigns(result.campaigns);
        setUpcomingRaces(result.upcomingRaces);
        setLatestResultsRace(result.latestResultsRace);
        setSettings(result.settings);
        setLoadError("");
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load notification data:", err);
        setLoadError(
          "Could not load notification list tables. Make sure both notification SQL migrations have been applied in Supabase.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchNotificationData]);

  const stats = useMemo(() => {
    const active = subscribers.filter((s) => s.status === "subscribed");
    return {
      active: active.length,
      reminders: active.filter((s) => s.event_reminders).length,
      promotions: active.filter((s) => s.promotions).length,
      unsubscribed: subscribers.length - active.length,
    };
  }, [subscribers]);

  const filteredSubscribers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return subscribers.filter((sub) => {
      if (statusFilter !== "all" && sub.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        sub.email.toLowerCase().includes(needle) ||
        (sub.first_name || "").toLowerCase().includes(needle) ||
        sub.source.toLowerCase().includes(needle)
      );
    });
  }, [subscribers, search, statusFilter]);

  const matchingRecipientsCount = useMemo(
    () => subscribers.filter((sub) => matchesCampaignAudience(sub, campaignType)).length,
    [subscribers, campaignType],
  );

  const sentAutoKeys = useMemo(() => {
    const set = new Set<string>();
    for (const camp of campaigns) {
      if (camp.race_id && camp.delivery_status === "queued" && camp.trigger_source) {
        set.add(`${camp.race_id}:${camp.trigger_source}`);
      }
    }
    return set;
  }, [campaigns]);

  function handleExportCsv(onlyActive: boolean) {
    const list = onlyActive
      ? subscribers.filter((sub) => sub.status === "subscribed")
      : filteredSubscribers;
    const csv = subscribersToCsv(list);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `ldmb-notification-list-${onlyActive ? "active" : "filtered"}-${stamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubFeedback(null);

    if (!isValidEmail(newEmail)) {
      setSubFeedback({ kind: "error", text: "Please enter a valid email address." });
      return;
    }
    if (!newReminders && !newPromos) {
      setSubFeedback({ kind: "error", text: "Select at least one notification type." });
      return;
    }

    setAdding(true);
    try {
      const email = normalizeEmail(newEmail);
      const now = new Date().toISOString();
      const { error } = await supabase.from("notification_subscribers").upsert(
        {
          email,
          first_name: newName.trim() || null,
          status: "subscribed",
          event_reminders: newReminders,
          promotions: newPromos,
          source: "admin-manual",
          subscribed_at: now,
          unsubscribed_at: null,
          updated_at: now,
        },
        { onConflict: "email" },
      );
      if (error) throw error;

      setNewEmail("");
      setNewName("");
      setNewReminders(true);
      setNewPromos(true);
      setShowAddForm(false);
      setSubFeedback({ kind: "ok", text: `Saved ${email} to the notification list.` });
      await loadAll();
    } catch (err) {
      console.error("Failed adding subscriber:", err);
      setSubFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not add subscriber.",
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleStatus(sub: NotificationSubscriber) {
    setSubFeedback(null);
    const nextStatus = sub.status === "subscribed" ? "unsubscribed" : "subscribed";
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("notification_subscribers")
      .update({
        status: nextStatus,
        unsubscribed_at: nextStatus === "unsubscribed" ? now : null,
        updated_at: now,
      })
      .eq("id", sub.id);

    if (error) {
      setSubFeedback({ kind: "error", text: error.message });
      return;
    }
    setSubscribers((prev) =>
      prev.map((row) =>
        row.id === sub.id
          ? {
              ...row,
              status: nextStatus,
              unsubscribed_at: nextStatus === "unsubscribed" ? now : null,
              updated_at: now,
            }
          : row,
      ),
    );
  }

  async function handleDeleteSubscriber(sub: NotificationSubscriber) {
    if (!window.confirm(`Permanently delete ${sub.email} from the notification list?`)) return;
    setSubFeedback(null);
    const { error } = await supabase.from("notification_subscribers").delete().eq("id", sub.id);
    if (error) {
      setSubFeedback({ kind: "error", text: error.message });
      return;
    }
    setSubscribers((prev) => prev.filter((row) => row.id !== sub.id));
    setSubFeedback({ kind: "ok", text: `Removed ${sub.email}.` });
  }

  function applyQuickTemplate(key: QuickTemplateKey) {
    const nextRace = upcomingRaces.find((r) => r.event_status === "scheduled") || upcomingRaces[0] || null;
    const draft = buildQuickTemplate(key, {
      nextRace,
      latestResultsRace,
      origin: DEFAULT_SITE_ORIGIN,
    });
    setCampaignType(draft.campaignType);
    setSubject(draft.subject);
    setHeadline(draft.headline);
    setBody(draft.body);
    setCtaLabel(draft.ctaLabel);
    setCtaUrl(draft.ctaUrl);
    if (key === "race_reminder" || key === "weather_update") {
      setSelectedRaceId(nextRace?.id || "");
    } else if (key === "results_posted") {
      setSelectedRaceId(latestResultsRace?.id || "");
    } else {
      setSelectedRaceId("");
    }
    setBroadcastFeedback(null);
  }

  function handlePrefillRace(raceId: string) {
    setSelectedRaceId(raceId);
    const race = upcomingRaces.find((r) => r.id === raceId);
    if (!race) return;

    const prettyDate = formatRaceDate(race.date, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    const labelSuffix = race.special_label ? ` (${race.special_label})` : "";

    setCampaignType("event_reminder");
    setSubject(`Race Night Reminder: ${race.name} Race — ${prettyDate}`);
    setHeadline(`${race.name} Race Night${labelSuffix}`);
    setBody(
      `Get ready for mud racing at Little Doo Mud Bog!\n\n` +
        `Date: ${prettyDate}\n` +
        `Location: Across from 759 Tom Mann Rd, Newport, NC 28570\n` +
        `Gates Open: 2:00 PM | Racing Starts: 4:00 PM\n` +
        `Admission: $10 Adults (Kids 12 & under free with a paid adult)\n\n` +
        `Bring your lawn chairs, family, and friends — we'll see you at the pit!`,
    );
    setCtaLabel("View Event Details");
    setCtaUrl(`${DEFAULT_SITE_ORIGIN}/events`);
  }

  async function handleSendTestEmail() {
    setBroadcastFeedback(null);

    if (!subject.trim() || !headline.trim() || !body.trim()) {
      setBroadcastFeedback({
        kind: "error",
        text: "Fill in Subject, Headline, and Message Body before sending a test email.",
      });
      return;
    }
    if (!isValidEmail(effectiveTestEmail)) {
      setBroadcastFeedback({
        kind: "error",
        text: "Enter a valid email address for the test send.",
      });
      return;
    }

    setSendingTest(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error("Admin session expired. Please sign in again.");
      }

      const selectedRace = upcomingRaces.find((r) => r.id === selectedRaceId);
      const response = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          campaignType,
          subject: subject.trim(),
          headline: headline.trim(),
          body: body.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
          raceId: selectedRace?.id || null,
          eventName: selectedRace ? `${selectedRace.name} Race Night` : "",
          eventDate: selectedRace?.date || "",
          testEmail: effectiveTestEmail.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not send test email.");
      }

      setBroadcastFeedback({
        kind: "ok",
        text: `Test email sent to ${data.recipientEmail} (subject prefixed with [TEST]). No subscribers were emailed.`,
      });
    } catch (err) {
      setBroadcastFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not send test email.",
      });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    setBroadcastFeedback(null);

    if (matchingRecipientsCount === 0) {
      setBroadcastFeedback({
        kind: "error",
        text: "There are no active subscribers matching this audience yet.",
      });
      return;
    }

    if (
      !window.confirm(
        `Send "${subject.trim()}" to ${matchingRecipientsCount} active subscriber${
          matchingRecipientsCount === 1 ? "" : "s"
        } via n8n/Resend?`,
      )
    ) {
      return;
    }

    setSending(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error("Admin session expired. Please sign in again.");
      }

      const selectedRace = upcomingRaces.find((r) => r.id === selectedRaceId);
      const response = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          campaignType,
          subject: subject.trim(),
          headline: headline.trim(),
          body: body.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
          raceId: selectedRace?.id || null,
          eventName: selectedRace ? `${selectedRace.name} Race Night` : "",
          eventDate: selectedRace?.date || "",
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not trigger broadcast.");
      }

      setBroadcastFeedback({
        kind: "ok",
        text: `Broadcast queued to n8n/Resend for ${data.recipientCount} subscriber${
          data.recipientCount === 1 ? "" : "s"
        }.`,
      });
      await loadAll();
    } catch (err) {
      setBroadcastFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not send broadcast.",
      });
      await loadAll();
    } finally {
      setSending(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setAutoFeedback(null);
    setSavingSettings(true);
    try {
      const now = new Date().toISOString();
      const { error } = await supabase.from("notification_settings").upsert(
        {
          id: 1,
          auto_reminders_enabled: settings.auto_reminders_enabled,
          remind_days_before: Math.min(14, Math.max(1, Number(settings.remind_days_before) || 3)),
          remind_day_of: settings.remind_day_of,
          updated_at: now,
        },
        { onConflict: "id" },
      );
      if (error) throw error;
      setAutoFeedback({ kind: "ok", text: "Saved automatic reminder settings." });
      await loadAll();
    } catch (err) {
      setAutoFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not save settings. Make sure the automation SQL migration has been run in Supabase.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleRaceAutoRemind(race: Race) {
    setAutoFeedback(null);
    setTogglingRaceId(race.id);
    const nextValue = race.auto_reminders_enabled === false;
    try {
      const { error } = await supabase
        .from("races")
        .update({ auto_reminders_enabled: nextValue })
        .eq("id", race.id);
      if (error) throw error;
      setUpcomingRaces((prev) =>
        prev.map((row) =>
          row.id === race.id ? { ...row, auto_reminders_enabled: nextValue } : row,
        ),
      );
      setAutoFeedback({
        kind: "ok",
        text: `${race.name} (${race.date}) automatic reminders ${nextValue ? "enabled" : "disabled"}.`,
      });
    } catch (err) {
      setAutoFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not update race auto-reminder setting.",
      });
    } finally {
      setTogglingRaceId(null);
    }
  }

  async function handleRunAutoCheck(dryRun: boolean) {
    setAutoFeedback(null);
    if (
      !dryRun &&
      !window.confirm(
        "Check for any automatic event reminders due today and send them now to matching subscribers?",
      )
    ) {
      return;
    }

    setRunningAuto(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error("Admin session expired. Please sign in again.");
      }

      const response = await fetch("/api/notifications/auto-reminders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ dryRun }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Auto-reminder check failed.");
      }

      if (data.skipped === "disabled") {
        setAutoFeedback({
          kind: "ok",
          text: "Auto-reminders are currently turned off globally. Nothing was sent.",
        });
      } else if (!data.results || data.results.length === 0) {
        setAutoFeedback({
          kind: "ok",
          text: `Checked ${data.checkedRaces ?? 0} scheduled race(s) for ${data.today}: no reminders are due today.`,
        });
      } else {
        const summary = data.results
          .map(
            (r: { raceName: string; trigger: string; status: string; recipientCount: number }) =>
              `${r.raceName} (${triggerLabel(r.trigger)}): ${r.status.replaceAll("_", " ")}${
                r.recipientCount ? ` (${r.recipientCount} recipients)` : ""
              }`,
          )
          .join(" · ");
        setAutoFeedback({
          kind: "ok",
          text: `${dryRun ? "Dry run" : "Run complete"} for ${data.today}: ${summary}`,
        });
        if (!dryRun) await loadAll();
      }
    } catch (err) {
      setAutoFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not check automatic reminders.",
      });
    } finally {
      setRunningAuto(false);
    }
  }

  const previewParagraphs = useMemo(
    () =>
      (body.trim() || "Write your event reminder or track promotion message to see a live preview here.")
        .split(/\r?\n\r?\n/)
        .map((para) => para.trim())
        .filter(Boolean),
    [body],
  );

  const todayYmd = todayAtTrack();

  const inputStyle = {
    background: "var(--muted)",
    border: "1px solid var(--border)",
    color: "var(--foreground)",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: "var(--foreground)" }}>
            Notification List
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: "var(--muted-fg)" }}>
            Manage email subscribers, configure automatic race reminders, and send manual promotions via n8n + Resend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(true)}
            disabled={stats.active === 0}
            className="px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
          >
            <Download className="w-3.5 h-3.5" /> Export Active CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("subscribers");
              setShowAddForm((prev) => !prev);
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
          >
            <Plus className="w-3.5 h-3.5" /> Add Email
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-600/40 bg-amber-500/10 p-4 flex items-start gap-3 text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <p style={{ color: "var(--foreground)" }}>{loadError}</p>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Active Subscribers", value: stats.active, icon: UserCheck },
          { label: "Event Reminders", value: stats.reminders, icon: Bell },
          { label: "Promotions", value: stats.promotions, icon: Sparkles },
          { label: "Unsubscribed", value: stats.unsubscribed, icon: UserX },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border p-4"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between mb-2">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: "rgba(180,83,9,0.12)", color: "var(--primary)" }}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black tracking-tight" style={{ color: "var(--foreground)" }}>
                {loading ? "..." : card.value}
              </div>
              <div className="text-xs font-bold mt-0.5" style={{ color: "var(--muted-fg)" }}>
                {card.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
        <button
          type="button"
          onClick={() => setTab("subscribers")}
          className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            background: tab === "subscribers" ? "var(--primary)" : "var(--surface)",
            color: tab === "subscribers" ? "var(--primary-fg)" : "var(--foreground)",
            border: "1px solid var(--border)",
          }}
        >
          <Mail className="w-3.5 h-3.5" /> Subscribers ({subscribers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("broadcast")}
          className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            background: tab === "broadcast" ? "var(--primary)" : "var(--surface)",
            color: tab === "broadcast" ? "var(--primary-fg)" : "var(--foreground)",
            border: "1px solid var(--border)",
          }}
        >
          <Send className="w-3.5 h-3.5" /> Send Reminder / Promo
        </button>
        <button
          type="button"
          onClick={() => setTab("automation")}
          className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            background: tab === "automation" ? "var(--primary)" : "var(--surface)",
            color: tab === "automation" ? "var(--primary-fg)" : "var(--foreground)",
            border: "1px solid var(--border)",
          }}
        >
          <Clock className="w-3.5 h-3.5" /> Auto-Reminders
          <span
            className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] ${
              settings.auto_reminders_enabled
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                : "bg-stone-500/20 text-stone-600 dark:text-stone-300"
            }`}
          >
            {settings.auto_reminders_enabled ? "ON" : "OFF"}
          </span>
        </button>
      </div>

      {tab === "subscribers" && (
        <div className="space-y-4">
          {subFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                subFeedback.kind === "ok"
                  ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {subFeedback.kind === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{subFeedback.text}</span>
            </div>
          )}

          {showAddForm && (
            <form
              onSubmit={handleManualAdd}
              className="rounded-2xl border p-5 space-y-4"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="text-sm font-black" style={{ color: "var(--foreground)" }}>
                Add Subscriber Manually
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: "var(--muted-fg)" }}>
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="driver@example.com"
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: "var(--muted-fg)" }}>
                    First Name (optional)
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="First name"
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newReminders}
                    onChange={(e) => setNewReminders(e.target.checked)}
                    className="accent-amber-600"
                  />
                  Event Reminders
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPromos}
                    onChange={(e) => setNewPromos(e.target.checked)}
                    className="accent-amber-600"
                  />
                  Promotions
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={adding}
                  className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                  style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
                >
                  {adding ? "Saving..." : "Save Subscriber"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer"
                  style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--muted-fg)" }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by email, name, or source..."
                className="w-full rounded-xl pl-9 pr-3 py-2 text-sm outline-none"
                style={inputStyle}
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["subscribed", "unsubscribed", "all"] as StatusFilter[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatusFilter(item)}
                  className="px-3 py-2 rounded-xl text-xs font-bold capitalize cursor-pointer border"
                  style={{
                    background: statusFilter === item ? "var(--muted)" : "var(--surface)",
                    borderColor: statusFilter === item ? "var(--primary)" : "var(--border)",
                    color: statusFilter === item ? "var(--primary)" : "var(--muted-fg)",
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Subscriber Table */}
          <div
            className="rounded-2xl border overflow-hidden"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            {loading ? (
              <p className="p-6 text-sm" style={{ color: "var(--muted-fg)" }}>
                Loading subscribers...
              </p>
            ) : filteredSubscribers.length === 0 ? (
              <p className="p-6 text-sm" style={{ color: "var(--muted-fg)" }}>
                No subscribers match the current filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr
                      className="border-b text-[11px] uppercase tracking-wider"
                      style={{ borderColor: "var(--border)", color: "var(--muted-fg)" }}
                    >
                      <th className="px-4 py-3 font-bold">Subscriber</th>
                      <th className="px-4 py-3 font-bold">Alerts</th>
                      <th className="px-4 py-3 font-bold">Source</th>
                      <th className="px-4 py-3 font-bold">Joined</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border)" }}>
                    {filteredSubscribers.map((sub) => (
                      <tr key={sub.id} className="hover:bg-black/5 dark:hover:bg-white/5">
                        <td className="px-4 py-3">
                          <div className="font-semibold" style={{ color: "var(--foreground)" }}>
                            {sub.email}
                          </div>
                          {sub.first_name && (
                            <div className="text-xs" style={{ color: "var(--muted-fg)" }}>
                              {sub.first_name}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {sub.event_reminders && (
                              <span
                                className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                                style={{ background: "rgba(180,83,9,0.14)", color: "var(--primary)" }}
                              >
                                Reminders
                              </span>
                            )}
                            {sub.promotions && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                Promos
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize" style={{ color: "var(--muted-fg)" }}>
                          {sub.source}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap" style={{ color: "var(--muted-fg)" }}>
                          {new Date(sub.subscribed_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize ${
                              sub.status === "subscribed"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-stone-500/15 text-stone-600 dark:text-stone-400"
                            }`}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(sub)}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer"
                              style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
                            >
                              {sub.status === "subscribed" ? "Unsubscribe" : "Resubscribe"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSubscriber(sub)}
                              aria-label={`Delete ${sub.email}`}
                              className="p-1.5 rounded-lg border text-red-600 dark:text-red-400 cursor-pointer"
                              style={{ borderColor: "var(--border)" }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "broadcast" && (
        <div className="space-y-6">
          {/* Quick Templates */}
          <div
            className="rounded-2xl border p-4 sm:p-5"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <p className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: "var(--muted-fg)" }}>
              Quick Templates
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { key: "race_reminder" as QuickTemplateKey, label: "Race Night Reminder", icon: Calendar },
                { key: "weather_update" as QuickTemplateKey, label: "Weather / Schedule", icon: CloudRain },
                { key: "promotion" as QuickTemplateKey, label: "Track Promotion", icon: Megaphone },
                { key: "results_posted" as QuickTemplateKey, label: "Results Posted", icon: Trophy },
              ].map((tpl) => {
                const Icon = tpl.icon;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => applyQuickTemplate(tpl.key)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left text-xs font-bold transition-colors hover:border-amber-600/60 cursor-pointer"
                    style={{ background: "var(--muted)", borderColor: "var(--border)", color: "var(--foreground)" }}
                  >
                    <Icon className="w-4 h-4 shrink-0" style={{ color: "var(--primary)" }} />
                    <span className="truncate">{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid xl:grid-cols-12 gap-6 items-start">
            {/* Composer Form */}
            <form
              onSubmit={handleSendBroadcast}
              className="xl:col-span-7 rounded-2xl border p-5 sm:p-6 space-y-5"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              {broadcastFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-start gap-2 ${
                    broadcastFeedback.kind === "ok"
                      ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                  }`}
                >
                  {broadcastFeedback.kind === "ok" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{broadcastFeedback.text}</span>
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Notification Type
                  </label>
                  <select
                    value={campaignType}
                    onChange={(e) => setCampaignType(e.target.value as NotificationCampaignType)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={inputStyle}
                  >
                    <option value="event_reminder">Event Reminder (subscribers opted into reminders)</option>
                    <option value="promotion">Promotion / Special (subscribers opted into promos)</option>
                    <option value="all">General Track Update (all active subscribers)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Pre-fill From Upcoming Race
                  </label>
                  <div className="relative">
                    <Calendar
                      className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--muted-fg)" }}
                    />
                    <select
                      value={selectedRaceId}
                      onChange={(e) => handlePrefillRace(e.target.value)}
                      className="w-full rounded-xl pl-9 pr-3.5 py-2.5 text-sm outline-none"
                      style={inputStyle}
                    >
                      <option value="">Choose an upcoming race...</option>
                      {upcomingRaces.map((race) => (
                        <option key={race.id} value={race.id}>
                          {race.name} ({race.date}){race.special_label ? ` — ${race.special_label}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Email Subject *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., This Saturday: Little Doo Mud Bog Race Night!"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Email Banner Headline *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g., Gates Open at 2:00 PM This Saturday"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                  Message Body *
                </label>
                <textarea
                  required
                  rows={7}
                  maxLength={10000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your event reminder, schedule note, or special promotion..."
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none resize-y"
                  style={inputStyle}
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Button Text (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="View Race Schedule"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest mb-1.5" style={{ color: "var(--muted-fg)" }}>
                    Button Link (optional)
                  </label>
                  <input
                    type="url"
                    maxLength={500}
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="https://littledoomudbog.com/events"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>

              {/* Test Send Bar */}
              <div
                className="rounded-xl border p-3.5 space-y-2"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--muted-fg)" }}>
                  <FlaskConical className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} /> Send Test Email First
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={effectiveTestEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="your@email.com"
                    className="flex-1 rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)" }}
                  />
                  <button
                    type="button"
                    onClick={handleSendTestEmail}
                    disabled={sendingTest || sending}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50"
                    style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--foreground)" }}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    {sendingTest ? "Sending Test..." : "Send Test"}
                  </button>
                </div>
              </div>

              <div
                className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: "var(--border)" }}
              >
                <p className="text-xs" style={{ color: "var(--muted-fg)" }}>
                  Matching audience:{" "}
                  <strong style={{ color: "var(--foreground)" }}>
                    {matchingRecipientsCount} active subscriber{matchingRecipientsCount === 1 ? "" : "s"}
                  </strong>
                  . Includes a 1-click unsubscribe link per recipient.
                </p>
                <button
                  type="submit"
                  disabled={sending || sendingTest || matchingRecipientsCount === 0}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
                >
                  <Send className="w-4 h-4" />
                  {sending ? "Sending Broadcast..." : "Send Broadcast"}
                </button>
              </div>
            </form>

            {/* Live Email Preview */}
            <div
              className="xl:col-span-5 rounded-2xl border overflow-hidden"
              style={{ background: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div
                className="px-4 py-3 border-b flex items-center justify-between"
                style={{ borderColor: "var(--border)", background: "var(--muted)" }}
              >
                <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--foreground)" }}>
                  <Eye className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} /> Live Email Preview
                </span>
                <span className="text-[11px] truncate max-w-[60%]" style={{ color: "var(--muted-fg)" }}>
                  {subject.trim() || "Subject preview"}
                </span>
              </div>

              <div className="p-4" style={{ background: "#F7F4EF" }}>
                <div
                  className="rounded-xl overflow-hidden border mx-auto"
                  style={{ maxWidth: 520, background: "#FFFFFF", borderColor: "#E7E5E4", color: "#1C1917" }}
                >
                  <div style={{ background: "#0C0A07", padding: "20px 22px", borderBottom: "4px solid #D97706" }}>
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: "1.5px",
                        textTransform: "uppercase",
                        color: "#D97706",
                        marginBottom: 4,
                      }}
                    >
                      Little Doo Mud Bog &bull; Newport, NC
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 900, color: "#FFFFFF", lineHeight: 1.25, marginBottom: 8 }}>
                      {headline.trim() || "Your Email Headline"}
                    </div>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: "rgba(217,119,6,0.2)",
                        color: "#FCD34D",
                        border: "1px solid rgba(217,119,6,0.45)",
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: "0.7px",
                        textTransform: "uppercase",
                      }}
                    >
                      {badgeForCampaignType(campaignType)}
                    </span>
                  </div>

                  <div style={{ padding: "20px 22px 12px 22px", fontSize: 13.5, lineHeight: 1.6, color: "#1C1917" }}>
                    <p style={{ margin: "0 0 12px 0", fontWeight: 700 }}>Hey Subscriber,</p>
                    {previewParagraphs.map((para, idx) => (
                      <p key={idx} style={{ margin: "0 0 12px 0", whiteSpace: "pre-line" }}>
                        {para}
                      </p>
                    ))}
                    {ctaLabel.trim() && ctaUrl.trim() && (
                      <div style={{ paddingTop: 4, paddingBottom: 8 }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "10px 18px",
                            background: "#B45309",
                            color: "#FFFFFF",
                            borderRadius: 9,
                            fontSize: 13,
                            fontWeight: 700,
                          }}
                        >
                          {ctaLabel.trim()}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      background: "#F5F5F4",
                      borderTop: "1px solid #E7E5E4",
                      padding: "14px 22px",
                      fontSize: 11,
                      lineHeight: 1.55,
                      color: "#78716C",
                    }}
                  >
                    <div>
                      <strong>Little Doo Mud Bog</strong> &bull; Across from 759 Tom Mann Rd, Newport, NC 28570
                    </div>
                    <div>Gates Open: 2:00 PM &bull; Racing: 4:00 PM &bull; (252) 342-0865</div>
                    <div style={{ marginTop: 6, color: "#B45309", fontWeight: 700, textDecoration: "underline" }}>
                      Manage preferences or unsubscribe
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Campaign History */}
          <div
            className="rounded-2xl border overflow-hidden"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-base font-black" style={{ color: "var(--foreground)" }}>
                Recent Broadcast History
              </h2>
            </div>
            {campaigns.length === 0 ? (
              <p className="p-5 text-sm" style={{ color: "var(--muted-fg)" }}>
                No broadcasts have been triggered yet.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                {campaigns.map((camp) => (
                  <div key={camp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm" style={{ color: "var(--foreground)" }}>
                          {camp.subject}
                        </span>
                        <span
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                          style={{ background: "var(--muted)", color: "var(--muted-fg)" }}
                        >
                          {camp.campaign_type.replace("_", " ")}
                        </span>
                        <span
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                          style={{ background: "rgba(180,83,9,0.12)", color: "var(--primary)" }}
                        >
                          {triggerLabel(camp.trigger_source)}
                        </span>
                      </div>
                      <p className="text-xs mt-1" style={{ color: "var(--muted-fg)" }}>
                        {camp.recipient_count} recipient{camp.recipient_count === 1 ? "" : "s"} ·{" "}
                        {new Date(camp.created_at).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {camp.delivery_note ? ` · ${camp.delivery_note}` : ""}
                      </p>
                    </div>
                    <span
                      className={`self-start sm:self-center text-[11px] font-bold uppercase px-2.5 py-1 rounded-full ${
                        camp.delivery_status === "queued"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : camp.delivery_status === "failed"
                            ? "bg-red-500/15 text-red-700 dark:text-red-300"
                            : "bg-stone-500/15 text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      {camp.delivery_status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "automation" && (
        <div className="space-y-6">
          {autoFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-start gap-2 ${
                autoFeedback.kind === "ok"
                  ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {autoFeedback.kind === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{autoFeedback.text}</span>
            </div>
          )}

          {/* Global Auto-Reminder Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border p-5 sm:p-6 space-y-5"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black" style={{ color: "var(--foreground)" }}>
                  Automatic Race Reminder Schedule
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                  n8n checks daily at 9:00 AM Eastern. Cancelled, postponed, and opted-out races are automatically skipped, and duplicate sends are blocked at the database level.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={runningAuto}
                  onClick={() => handleRunAutoCheck(true)}
                  className="px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
                >
                  <Eye className="w-3.5 h-3.5" /> Dry Run Today
                </button>
                <button
                  type="button"
                  disabled={runningAuto}
                  onClick={() => handleRunAutoCheck(false)}
                  className="px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ borderColor: "var(--border)", color: "var(--primary)" }}
                >
                  <Play className="w-3.5 h-3.5" /> {runningAuto ? "Running..." : "Run Due Now"}
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <label
                className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <input
                  type="checkbox"
                  checked={settings.auto_reminders_enabled}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, auto_reminders_enabled: e.target.checked }))
                  }
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  <span className="block text-sm font-bold" style={{ color: "var(--foreground)" }}>
                    Enable Auto-Reminders
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                    Master switch for all scheduled automatic reminders.
                  </span>
                </span>
              </label>

              <div
                className="rounded-xl border p-4"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--muted-fg)" }}>
                  Lead Reminder (Days Before)
                </label>
                <select
                  value={settings.remind_days_before}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, remind_days_before: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                  style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--foreground)" }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 10, 14].map((d) => (
                    <option key={d} value={d}>
                      {d} day{d === 1 ? "" : "s"} before race night
                    </option>
                  ))}
                </select>
              </div>

              <label
                className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <input
                  type="checkbox"
                  checked={settings.remind_day_of}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, remind_day_of: e.target.checked }))
                  }
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  <span className="block text-sm font-bold" style={{ color: "var(--foreground)" }}>
                    Race-Day Morning Alert
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                    Also send an &ldquo;IT&apos;S RACE DAY!&rdquo; email at 9:00 AM on race day.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-60"
                style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
              >
                <Save className="w-3.5 h-3.5" />
                {savingSettings ? "Saving..." : "Save Reminder Settings"}
              </button>
            </div>
          </form>

          {/* Per-Race Auto-Reminder Controls */}
          <div
            className="rounded-2xl border overflow-hidden"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="px-5 py-4 border-b" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-base font-black" style={{ color: "var(--foreground)" }}>
                Upcoming Races — Per-Race Auto-Remind Controls
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                Turn off automatic reminders for private or invitation-only races while keeping normal monthly races automated.
              </p>
            </div>

            {upcomingRaces.length === 0 ? (
              <p className="p-5 text-sm" style={{ color: "var(--muted-fg)" }}>
                No upcoming races currently on the schedule.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                {upcomingRaces.map((race) => {
                  const daysAway = calendarDaysBetween(todayYmd, race.date);
                  const isEnabled = race.auto_reminders_enabled !== false;
                  const leadSent = sentAutoKeys.has(`${race.id}:auto_lead`);
                  const dayOfSent = sentAutoKeys.has(`${race.id}:auto_dayof`);
                  const isScheduled = race.event_status === "scheduled";

                  return (
                    <div
                      key={race.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm" style={{ color: "var(--foreground)" }}>
                            {race.name} Race Night
                          </span>
                          {race.special_label && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              {race.special_label}
                            </span>
                          )}
                          {!isScheduled && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 capitalize">
                              {race.event_status} (skipped)
                            </span>
                          )}
                        </div>
                        <p className="text-xs mt-1" style={{ color: "var(--muted-fg)" }}>
                          {formatRaceDate(race.date, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                          {daysAway !== null && daysAway >= 0
                            ? ` · ${daysAway === 0 ? "Today" : `In ${daysAway} day${daysAway === 1 ? "" : "s"}`}`
                            : ""}
                          {leadSent ? " · Lead reminder sent" : ""}
                          {dayOfSent ? " · Race-day reminder sent" : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={togglingRaceId === race.id}
                          onClick={() => handleToggleRaceAutoRemind(race)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                            isEnabled
                              ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-stone-500/30 bg-stone-500/10 text-stone-600 dark:text-stone-400"
                          }`}
                        >
                          {togglingRaceId === race.id
                            ? "Updating..."
                            : isEnabled
                              ? "Auto-Remind: ON"
                              : "Auto-Remind: OFF"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
