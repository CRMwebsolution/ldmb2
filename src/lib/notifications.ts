export type NotificationCampaignType = "event_reminder" | "promotion" | "all";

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

export const DEFAULT_SITE_ORIGIN = "https://littledoomudbog.com";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
