"use client";

import { useId, useState } from "react";
import { Bell, CheckCircle2, Mail, Sparkles } from "lucide-react";

interface NotificationSignupProps {
  source: string;
  variant?: "card" | "compact";
  heading?: string;
  description?: string;
}

export function NotificationSignup({
  source,
  variant = "card",
  heading = "Get Event Reminders & Track Promotions",
  description = "Join the Little Doo notification list for race night reminders, schedule updates, and special track promotions. Unsubscribe anytime.",
}: NotificationSignupProps) {
  const uid = useId();
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [eventReminders, setEventReminders] = useState(true);
  const [promotions, setPromotions] = useState(true);
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatusMessage("");

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    if (!eventReminders && !promotions) {
      setError("Select at least one alert type to join the list.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/notifications/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          firstName: firstName.trim(),
          eventReminders,
          promotions,
          source,
          website,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not complete signup. Please try again.");
      }

      if (data.alreadySubscribed) {
        setStatusMessage("You're already on the list — we saved your latest preferences.");
      } else if (data.reactivated) {
        setStatusMessage("Welcome back! You're subscribed again for Little Doo updates.");
      } else {
        setStatusMessage("You're on the list! Watch your inbox for upcoming race nights and promotions.");
      }
      setEmail("");
      setFirstName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete signup. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle = {
    background: "var(--muted)",
    border: "1px solid var(--border)",
    color: "var(--foreground)",
  };

  if (variant === "compact") {
    return (
      <div
        data-analytics-private="true"
        className="rounded-2xl border p-4 sm:p-5"
        style={{ background: "var(--background)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2 mb-1.5">
          <Bell className="w-4 h-4 shrink-0" style={{ color: "var(--primary)" }} />
          <h3 className="text-sm font-black tracking-tight" style={{ color: "var(--foreground)" }}>
            Race Night Reminders &amp; Promos
          </h3>
        </div>
        <p className="text-xs leading-relaxed mb-3" style={{ color: "var(--muted-fg)" }}>
          Get monthly race reminders, weather updates, and track promotions straight to your inbox.
        </p>

        {statusMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300 border-emerald-600/30 bg-emerald-500/10"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="hidden" aria-hidden="true">
              <label htmlFor={`${uid}-website`}>Website</label>
              <input
                id={`${uid}-website`}
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <label htmlFor={`${uid}-email`} className="sr-only">
                Email address
              </label>
              <input
                id={`${uid}-email`}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="flex-1 min-w-0 rounded-xl px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-600/40"
                style={inputStyle}
              />
              <button
                type="submit"
                disabled={submitting}
                className="shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition-all hover:opacity-95 disabled:opacity-60 cursor-pointer"
                style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
              >
                {submitting ? "Joining..." : "Join List"}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    );
  }

  return (
    <div
      data-analytics-private="true"
      className="rounded-2xl border p-6 sm:p-8"
      style={{ background: "var(--surface)", borderColor: "var(--border)" }}
    >
      <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-center">
        <div className="lg:col-span-5">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full"
            style={{ background: "rgba(180,83,9,0.14)", color: "var(--primary)" }}
          >
            <Bell className="w-3.5 h-3.5" /> Notification List
          </span>
          <h2
            className="text-2xl sm:text-3xl font-black tracking-tight mt-3"
            style={{ color: "var(--foreground)" }}
          >
            {heading}
          </h2>
          <p className="text-sm leading-relaxed mt-2" style={{ color: "var(--muted-fg)" }}>
            {description}
          </p>
          <div className="flex flex-wrap gap-3 mt-4 text-xs font-semibold" style={{ color: "var(--muted-fg)" }}>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} /> Event Reminders
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} /> Special Promotions
            </span>
          </div>
        </div>

        <div className="lg:col-span-7">
          {statusMessage ? (
            <div
              role="status"
              className="rounded-2xl border p-6 text-center border-emerald-600/30 bg-emerald-500/10"
            >
              <CheckCircle2 className="w-10 h-10 mx-auto mb-3 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-lg font-black" style={{ color: "var(--foreground)" }}>
                You&apos;re Subscribed!
              </h3>
              <p className="text-sm mt-1.5" style={{ color: "var(--muted-fg)" }}>
                {statusMessage}
              </p>
              <button
                type="button"
                onClick={() => setStatusMessage("")}
                className="mt-4 text-xs font-bold underline cursor-pointer"
                style={{ color: "var(--primary)" }}
              >
                Add another email
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="hidden" aria-hidden="true">
                <label htmlFor={`${uid}-website`}>Website</label>
                <input
                  id={`${uid}-website`}
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {error}
                </p>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`${uid}-name`}
                    className="block text-xs font-bold uppercase tracking-widest mb-1.5"
                    style={{ color: "var(--muted-fg)" }}
                  >
                    First Name <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    id={`${uid}-name`}
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="given-name"
                    maxLength={120}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-600/40"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${uid}-email`}
                    className="block text-xs font-bold uppercase tracking-widest mb-1.5"
                    style={{ color: "var(--muted-fg)" }}
                  >
                    Email Address *
                  </label>
                  <input
                    id={`${uid}-email`}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-amber-600/40"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <label
                  htmlFor={`${uid}-reminders`}
                  className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors"
                  style={{
                    background: eventReminders ? "rgba(180,83,9,0.08)" : "var(--muted)",
                    borderColor: eventReminders ? "var(--primary)" : "var(--border)",
                  }}
                >
                  <input
                    id={`${uid}-reminders`}
                    type="checkbox"
                    checked={eventReminders}
                    onChange={(e) => setEventReminders(e.target.checked)}
                    className="mt-0.5 accent-amber-600"
                  />
                  <span>
                    <span className="block text-xs font-bold" style={{ color: "var(--foreground)" }}>
                      Event Reminders
                    </span>
                    <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-fg)" }}>
                      Monthly race dates, gate times &amp; schedule changes
                    </span>
                  </span>
                </label>

                <label
                  htmlFor={`${uid}-promos`}
                  className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors"
                  style={{
                    background: promotions ? "rgba(180,83,9,0.08)" : "var(--muted)",
                    borderColor: promotions ? "var(--primary)" : "var(--border)",
                  }}
                >
                  <input
                    id={`${uid}-promos`}
                    type="checkbox"
                    checked={promotions}
                    onChange={(e) => setPromotions(e.target.checked)}
                    className="mt-0.5 accent-amber-600"
                  />
                  <span>
                    <span className="block text-xs font-bold" style={{ color: "var(--foreground)" }}>
                      Promotions &amp; Specials
                    </span>
                    <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted-fg)" }}>
                      Special event nights, giveaways &amp; track promos
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-[11px]" style={{ color: "var(--muted-fg)" }}>
                  We never sell your email. One-click unsubscribe in every message.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold text-sm transition-all hover:scale-[1.02] active:scale-100 disabled:opacity-60 cursor-pointer"
                  style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
                >
                  <Bell className="w-4 h-4" />
                  {submitting ? "Joining..." : "Join Notification List"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
