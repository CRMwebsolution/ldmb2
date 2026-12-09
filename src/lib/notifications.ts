export type NotificationCampaignType = "event_reminder" | "promotion" | "all";
export type AutoReminderTrigger = "auto_lead" | "auto_dayof";
export type QuickTemplateKey = "race_reminder" | "weather_update" | "promotion" | "results_posted";

export interface SubscriberLike {
  id?: string;
  email: string;
  first_name?: string | null;
  status: string;
  event_reminders: boolean;
  promotions: boolean;
  source?: string;
  subscribed_at?: string;
  unsubscribed_at?: string | null;
  unsubscribe_token?: string;
}

export interface RaceReminderLike {
  id?: string;
  name: string;
  date: string;
  special_label?: string | null;
  slug?: string | null;
  event_status?: string;
  show_on_schedule?: boolean;
  auto_reminders_enabled?: boolean;
}

export interface ReminderScheduleSettings {
  auto_reminders_enabled: boolean;
  remind_days_before: number;
  remind_day_of: boolean;
}

export interface EmailTemplateDraft {
  campaignType: NotificationCampaignType;
  subject: string;
  headline: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
}

export const DEFAULT_SITE_ORIGIN = "https://littledoomudbog.com";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string): boolean {
  const email = normalizeEmail(input);
  return email.length > 0 && email.length <= 254 && EMAIL_RE.test(email);
}

export function isValidUuid(input: string): boolean {
  return UUID_RE.test(input.trim());
}

export function isLikelySpamSignup(email: string, firstName = ""): boolean {
  const normalized = normalizeEmail(email);
  const local = normalized.split("@")[0] || "";
  if (/^[^.]*\.[^.]*\.[^.]*\./.test(local)) return true;
  const cleanName = firstName.trim();
  if (cleanName && /^[A-Za-z]{20,}$/.test(cleanName)) return true;
  return false;
}

export function sanitizeFirstName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const clean = input.replace(/\s+/g, " ").trim().slice(0, 120);
  return clean || null;
}

export function sanitizeSource(input: unknown): string {
  if (typeof input !== "string") return "website";
  const clean = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return clean || "website";
}

export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const [local, domain] = normalized.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) return `${local[0] || "*"}*@${domain}`;
  return `${local.slice(0, 2)}${"*".repeat(Math.min(6, local.length - 2))}@${domain}`;
}

export function buildUnsubscribeUrl(token: string, origin = DEFAULT_SITE_ORIGIN): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function matchesCampaignAudience(
  subscriber: Pick<SubscriberLike, "status" | "event_reminders" | "promotions">,
  campaignType: NotificationCampaignType,
): boolean {
  if (subscriber.status !== "subscribed") return false;
  if (campaignType === "event_reminder") return subscriber.event_reminders;
  if (campaignType === "promotion") return subscriber.promotions;
  return subscriber.event_reminders || subscriber.promotions;
}

export function calendarDaysBetween(fromYmd: string, toYmd: string): number | null {
  const fromMatch = YMD_RE.exec(fromYmd.slice(0, 10));
  const toMatch = YMD_RE.exec(toYmd.slice(0, 10));
  if (!fromMatch || !toMatch) return null;

  const fromUtc = Date.UTC(Number(fromMatch[1]), Number(fromMatch[2]) - 1, Number(fromMatch[3]));
  const toUtc = Date.UTC(Number(toMatch[1]), Number(toMatch[2]) - 1, Number(toMatch[3]));
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function dueReminderTrigger(
  raceDate: string,
  todayYmd: string,
  settings: ReminderScheduleSettings,
): AutoReminderTrigger | null {
  if (!settings.auto_reminders_enabled) return null;
  const days = calendarDaysBetween(todayYmd, raceDate);
  if (days === null || days < 0) return null;
  if (days === 0 && settings.remind_day_of) return "auto_dayof";
  if (days > 0 && days === settings.remind_days_before) return "auto_lead";
  return null;
}

function formatReadableRaceDate(ymd: string): string {
  const match = YMD_RE.exec(ymd.slice(0, 10));
  if (!match) return ymd;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function buildAutoReminderContent(
  race: RaceReminderLike,
  trigger: AutoReminderTrigger,
  daysBefore = 3,
  origin = DEFAULT_SITE_ORIGIN,
): EmailTemplateDraft {
  const prettyDate = formatReadableRaceDate(race.date);
  const labelSuffix = race.special_label ? ` (${race.special_label})` : "";
  const baseOrigin = origin.replace(/\/+$/, "");

  if (trigger === "auto_dayof") {
    return {
      campaignType: "event_reminder",
      subject: `IT'S RACE DAY! ${race.name} Race Night at Little Doo Mud Bog`,
      headline: `Race Day: ${race.name} Race Night${labelSuffix}`,
      body:
        `Today is race day at Little Doo Mud Bog!\n\n` +
        `Date: ${prettyDate}\n` +
        `Location: Across from 759 Tom Mann Rd, Newport, NC 28570\n` +
        `Gates Open: 2:00 PM | Racing Starts: 4:00 PM\n` +
        `Admission: $10 Adults (Kids 12 & under free with a paid adult)\n\n` +
        `Pack your chairs, bring the family, and come watch the trucks take on the 200-foot pit!`,
      ctaLabel: "View Event & Track Info",
      ctaUrl: `${baseOrigin}/events`,
    };
  }

  const dayText = daysBefore === 1 ? "Tomorrow" : `In ${daysBefore} Days`;
  return {
    campaignType: "event_reminder",
    subject: `Race Night Reminder (${dayText}): ${race.name} Race — ${prettyDate}`,
    headline: `${race.name} Race Night${labelSuffix}`,
    body:
      `Little Doo Mud Bog is back ${daysBefore === 1 ? "tomorrow" : `in ${daysBefore} days`}!\n\n` +
      `Date: ${prettyDate}\n` +
      `Location: Across from 759 Tom Mann Rd, Newport, NC 28570\n` +
      `Gates Open: 2:00 PM | Racing Starts: 4:00 PM\n` +
      `Admission: $10 Adults (Kids 12 & under free with a paid adult)\n\n` +
      `Check vehicle classes and track rules ahead of time, and we'll see you at the bog!`,
    ctaLabel: "View Race Schedule",
    ctaUrl: `${baseOrigin}/events`,
  };
}

export function buildQuickTemplate(
  key: QuickTemplateKey,
  options?: {
    nextRace?: RaceReminderLike | null;
    latestResultsRace?: RaceReminderLike | null;
    origin?: string;
  },
): EmailTemplateDraft {
  const origin = (options?.origin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, "");
  const nextRace = options?.nextRace || null;
  const latestResultsRace = options?.latestResultsRace || null;

  if (key === "race_reminder") {
    if (nextRace) {
      return buildAutoReminderContent(nextRace, "auto_lead", 3, origin);
    }
    return {
      campaignType: "event_reminder",
      subject: "Upcoming Race Night at Little Doo Mud Bog!",
      headline: "Next Race Night Is Coming Up",
      body:
        "Get ready for mud racing at Little Doo Mud Bog!\n\n" +
        "Location: Across from 759 Tom Mann Rd, Newport, NC 28570\n" +
        "Gates Open: 2:00 PM | Racing Starts: 4:00 PM\n" +
        "Admission: $10 Adults (Kids 12 & under free with a paid adult)\n\n" +
        "Bring your lawn chairs, family, and friends — we'll see you at the pit!",
      ctaLabel: "View Race Schedule",
      ctaUrl: `${origin}/events`,
    };
  }

  if (key === "weather_update") {
    const raceTitle = nextRace ? `${nextRace.name} Race Night` : "This Weekend's Race Night";
    const raceDateLine = nextRace ? `Scheduled Date: ${formatReadableRaceDate(nextRace.date)}\n\n` : "";
    return {
      campaignType: "event_reminder",
      subject: `Schedule & Weather Update — ${raceTitle}`,
      headline: `Schedule Update: ${raceTitle}`,
      body:
        `${raceDateLine}We wanted to share a quick update regarding ${raceTitle} at Little Doo Mud Bog.\n\n` +
        `[Add your weather, gate time, or reschedule details here.]\n\n` +
        `Thank you for your patience and support. Check our Events page or call (252) 342-0865 if you have questions.`,
      ctaLabel: "Check Latest Schedule",
      ctaUrl: `${origin}/events`,
    };
  }

  if (key === "results_posted") {
    const raceTitle = latestResultsRace ? `${latestResultsRace.name} Race` : "Latest Race Night";
    const resultsPath = latestResultsRace
      ? `/race-results/${latestResultsRace.slug || latestResultsRace.id}`
      : "/race-results";
    return {
      campaignType: "all",
      subject: `Official Results Posted: ${raceTitle} — Little Doo Mud Bog`,
      headline: `${raceTitle} Results Are Live!`,
      body:
        `Thanks to every driver, crew member, sponsor, and fan who came out to Little Doo Mud Bog!\n\n` +
        `Pass times, class winners, and updated records from ${raceTitle} are now posted on the website.\n\n` +
        `Click below to see how every class finished and check out the next race on the schedule.`,
      ctaLabel: "View Race Results",
      ctaUrl: `${origin}${resultsPath}`,
    };
  }

  return {
    campaignType: "promotion",
    subject: "Special Track Promotion from Little Doo Mud Bog!",
    headline: "Special Announcement & Track Promo",
    body:
      "We've got something special coming up at Little Doo Mud Bog in Newport, NC!\n\n" +
      "[Share your promotion details, giveaway, special class payout, or sponsor deal here.]\n\n" +
      "Gates open at 2:00 PM and racing starts at 4:00 PM. We hope to see you out at the track!",
    ctaLabel: "See Upcoming Events",
    ctaUrl: `${origin}/events`,
  };
}

function safeCsvCell(value: unknown): string {
  const text = String(value ?? "");
  const protectedText = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${protectedText.replaceAll('"', '""')}"`;
}

export function subscribersToCsv(subscribers: SubscriberLike[]): string {
  const rows: string[][] = [
    ["Email", "Name", "Status", "Event Reminders", "Promotions", "Source", "Subscribed At", "Unsubscribed At"],
  ];

  for (const sub of subscribers) {
    rows.push([
      sub.email,
      sub.first_name || "",
      sub.status,
      sub.event_reminders ? "Yes" : "No",
      sub.promotions ? "Yes" : "No",
      sub.source || "website",
      sub.subscribed_at || "",
      sub.unsubscribed_at || "",
    ]);
  }

  return "\uFEFF" + rows.map((row) => row.map(safeCsvCell).join(",")).join("\r\n");
}
