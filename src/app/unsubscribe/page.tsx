"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BellOff, CheckCircle2, AlertCircle, SlidersHorizontal } from "lucide-react";

interface SubscriptionInfo {
  maskedEmail: string;
  firstName: string | null;
  status: string;
  eventReminders: boolean;
  promotions: boolean;
}

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [eventReminders, setEventReminders] = useState(false);
  const [promotions, setPromotions] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!token) {
        setError("This unsubscribe link is missing a token. Use the link at the bottom of any Little Doo email.");
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`);
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "We could not find a matching subscription.");
          return;
        }
        setInfo(data);
        setEventReminders(Boolean(data.eventReminders));
        setPromotions(Boolean(data.promotions));
      } catch {
        if (active) setError("Could not load your notification preferences. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  async function submitUpdate(action: "unsubscribe" | "update") {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/notifications/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          eventReminders,
          promotions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not update your subscription.");
      }

      setInfo((prev) => ({
        maskedEmail: data.maskedEmail || prev?.maskedEmail || "",
        firstName: prev?.firstName || null,
        status: data.status,
        eventReminders: Boolean(data.eventReminders),
        promotions: Boolean(data.promotions),
      }));
      setEventReminders(Boolean(data.eventReminders));
      setPromotions(Boolean(data.promotions));

      if (data.status === "unsubscribed") {
        setNotice("You have been unsubscribed from Little Doo Mud Bog notification emails.");
      } else {
        setNotice("Your email notification preferences have been updated.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your subscription.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-14">
      <div
        className="rounded-2xl border p-6 sm:p-8"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <span
          className="text-xs font-bold uppercase tracking-widest"
          style={{ color: "var(--primary)" }}
        >
          Little Doo Mud Bog
        </span>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1" style={{ color: "var(--foreground)" }}>
          Email Notification Preferences
        </h1>

        {loading ? (
          <p className="text-sm mt-6" style={{ color: "var(--muted-fg)" }}>
            Loading your subscription details...
          </p>
        ) : error && !info ? (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>
              <Link
                href="/"
                className="inline-block mt-3 text-xs font-bold underline"
                style={{ color: "var(--primary)" }}
              >
                Return to Little Doo homepage
              </Link>
            </div>
          </div>
        ) : info ? (
          <div className="mt-6 space-y-5">
            <div
              className="rounded-xl border p-4 text-sm"
              style={{ background: "var(--muted)", borderColor: "var(--border)" }}
            >
              <p className="text-xs uppercase font-bold tracking-wider" style={{ color: "var(--muted-fg)" }}>
                Subscribed Email
              </p>
              <p className="font-bold mt-1" style={{ color: "var(--foreground)" }}>
                {info.maskedEmail}
              </p>
              <p className="text-xs mt-1" style={{ color: "var(--muted-fg)" }}>
                Current status:{" "}
                <span className="font-bold capitalize" style={{ color: "var(--foreground)" }}>
                  {info.status}
                </span>
              </p>
            </div>

            {notice && (
              <div
                role="status"
                className="rounded-xl border border-emerald-600/30 bg-emerald-500/10 p-4 flex items-start gap-2.5 text-sm text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-widest flex items-center gap-1.5" style={{ color: "var(--muted-fg)" }}>
                <SlidersHorizontal className="w-3.5 h-3.5" /> Choose What You Receive
              </p>
              <label
                className="flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <input
                  type="checkbox"
                  checked={eventReminders}
                  onChange={(e) => setEventReminders(e.target.checked)}
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  <span className="block text-sm font-bold" style={{ color: "var(--foreground)" }}>
                    Event Reminders
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                    Upcoming race dates, gate times, and schedule updates.
                  </span>
                </span>
              </label>

              <label
                className="flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer"
                style={{ background: "var(--muted)", borderColor: "var(--border)" }}
              >
                <input
                  type="checkbox"
                  checked={promotions}
                  onChange={(e) => setPromotions(e.target.checked)}
                  className="mt-0.5 accent-amber-600"
                />
                <span>
                  <span className="block text-sm font-bold" style={{ color: "var(--foreground)" }}>
                    Promotions &amp; Specials
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: "var(--muted-fg)" }}>
                    Special event promotions, giveaways, and track announcements.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => submitUpdate("update")}
                className="flex-1 px-5 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer disabled:opacity-60"
                style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
              >
                {saving ? "Saving..." : "Save Preferences"}
              </button>
              <button
                type="button"
                disabled={saving || info.status === "unsubscribed"}
                onClick={() => submitUpdate("unsubscribe")}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm border transition-all cursor-pointer disabled:opacity-50"
                style={{ borderColor: "var(--border)", color: "var(--foreground)" }}
              >
                <BellOff className="w-4 h-4" />
                Unsubscribe All
              </button>
            </div>

            <div className="pt-4 border-t flex items-center justify-between text-xs" style={{ borderColor: "var(--border)" }}>
              <Link href="/" className="font-semibold hover:underline" style={{ color: "var(--primary)" }}>
                Back to Homepage
              </Link>
              <Link href="/events" className="font-semibold hover:underline" style={{ color: "var(--muted-fg)" }}>
                View Race Schedule
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto px-4 py-14 text-sm" style={{ color: "var(--muted-fg)" }}>
          Loading subscription preferences...
        </div>
      }
    >
      <UnsubscribeContent />
    </Suspense>
  );
}
