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
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import type {
  NotificationCampaign,
  NotificationSubscriber,
  Race,
} from "@/lib/supabase/types";
import {
  DEFAULT_SITE_ORIGIN,
  isValidEmail,
  matchesCampaignAudience,
  normalizeEmail,
  subscribersToCsv,
  type NotificationCampaignType,
} from "@/lib/notifications";
import { isUpcomingEvent, todayAtTrack } from "@/lib/race-schedule";
import { formatRaceDate } from "@/lib/race-results";

type ActiveTab = "subscribers" | "broadcast";
type StatusFilter = "all" | "subscribed" | "unsubscribed";

export default function AdminNotificationsPage() {
  const [tab, setTab] = useState<ActiveTab>("subscribers");
  const [subscribers, setSubscribers] = useState<NotificationSubscriber[]>([]);
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [upcomingRaces, setUpcomingRaces] = useState<Race[]>([]);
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

  // Broadcast form
  const [campaignType, setCampaignType] = useState<NotificationCampaignType>("event_reminder");
  const [selectedRaceId, setSelectedRaceId] = useState("");
  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [body, setBody] = useState("");
  const [ctaLabel, setCtaLabel] = useState("View Race Schedule");
  const [ctaUrl, setCtaUrl] = useState(`${DEFAULT_SITE_ORIGIN}/events`);
  const [sending, setSending] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const fetchNotificationData = useCallback(async () => {
    const [subsRes, campsRes, racesRes] = await Promise.all([
      supabase
        .from("notification_subscribers")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("notification_campaigns")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("races")
        .select("*")
        .eq("show_on_schedule", true)
        .order("date", { ascending: true }),
    ]);

    if (subsRes.error) throw subsRes.error;
    if (campsRes.error) throw campsRes.error;

    const todayStr = todayAtTrack();
    return {
      subscribers: subsRes.data || [],
      campaigns: campsRes.data || [],
      upcomingRaces: (racesRes.data || []).filter((race) => isUpcomingEvent(race, todayStr)),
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
    } catch (err) {
      console.error("Failed to load notification data:", err);
      setLoadError(
        "Could not load notification list tables. If this branch's database migration has not been applied to Supabase yet, apply supabase/migrations/20261208200100_email_notification_list.sql first.",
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
        setLoadError("");
      })
      .catch((err) => {
        if (!active) return;
        console.error("Failed to load notification data:", err);
        setLoadError(
          "Could not load notification list tables. If this branch's database migration has not been applied to Supabase yet, apply supabase/migrations/20261208200100_email_notification_list.sql first.",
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
        } via n8n?`,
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
        text: `Broadcast queued to n8n for ${data.recipientCount} subscriber${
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
            Manage email subscribers and send race reminders or track promotions through n8n.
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
      <div className="flex items-center gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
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
      </div>

      {tab === "subscribers" ? (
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
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-amber-600/30 bg-amber-500/10 p-4 text-xs leading-relaxed">
            <strong style={{ color: "var(--foreground)" }}>n8n Email Delivery Note:</strong>{" "}
            <span style={{ color: "var(--muted-fg)" }}>
              Broadcasts trigger the <strong>Little Doo Mud Bog — Notification List</strong> workflow in n8n&apos;s{" "}
              <em>website contacts</em> folder. Before sending live campaigns, connect Little Doo&apos;s email
              credential on the Send Email node in n8n and publish the workflow.
            </span>
          </div>

          <form
            onSubmit={handleSendBroadcast}
            className="rounded-2xl border p-6 space-y-5"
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
                  Pre-fill From Upcoming Race (optional)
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
                    <option value="">Choose an upcoming race to pre-fill...</option>
                    {upcomingRaces.map((race) => (
                      <option key={race.id} value={race.id}>
                        {race.name} ({race.date})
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

            <div
              className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <p className="text-xs" style={{ color: "var(--muted-fg)" }}>
                Matching audience:{" "}
                <strong style={{ color: "var(--foreground)" }}>
                  {matchingRecipientsCount} active subscriber{matchingRecipientsCount === 1 ? "" : "s"}
                </strong>
                . Each email automatically includes a one-click unsubscribe link.
              </p>
              <button
                type="submit"
                disabled={sending || matchingRecipientsCount === 0}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm cursor-pointer disabled:opacity-50"
                style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
              >
                <Send className="w-4 h-4" />
                {sending ? "Sending to n8n..." : "Send Broadcast"}
              </button>
            </div>
          </form>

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
    </div>
  );
}
