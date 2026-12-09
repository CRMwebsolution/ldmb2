import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUnsubscribeUrl,
  isLikelySpamSignup,
  isValidEmail,
  isValidUuid,
  maskEmail,
  matchesCampaignAudience,
  normalizeEmail,
  sanitizeFirstName,
  sanitizeSource,
  subscribersToCsv,
} from "../src/lib/notifications.ts";
import { isTrackablePath } from "../src/lib/analytics/policy.ts";

test("email normalization and validation handle real and invalid addresses", () => {
  assert.equal(normalizeEmail("  Racer.One@Example.COM  "), "racer.one@example.com");
  assert.equal(isValidEmail("driver@littledoomudbog.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing@tld"), false);
  assert.equal(isValidUuid("123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(isValidUuid("not-a-uuid"), false);
});

test("spam heuristics flag dotted gmail spam and gibberish single-token names", () => {
  assert.equal(isLikelySpamSignup("a.b.c.d@gmail.com", "Alex"), true);
  assert.equal(isLikelySpamSignup("driver@example.com", "Abcdefghijklmnopqrstuv"), true);
  assert.equal(isLikelySpamSignup("first.last@example.com", "Cody"), false);
});

test("name, source, email masking, and unsubscribe URL helpers are safe", () => {
  assert.equal(sanitizeFirstName("  Billy   Bob  "), "Billy Bob");
  assert.equal(sanitizeFirstName("   "), null);
  assert.equal(sanitizeSource("Events Page!"), "events-page");
  assert.equal(maskEmail("driver@example.com"), "dr****@example.com");
  assert.equal(
    buildUnsubscribeUrl("123e4567-e89b-12d3-a456-426614174000", "https://littledoomudbog.com/"),
    "https://littledoomudbog.com/unsubscribe?token=123e4567-e89b-12d3-a456-426614174000",
  );
  assert.equal(isTrackablePath("/unsubscribe"), false);
});

test("audience matching respects subscribed status and per-topic preferences", () => {
  const remindersOnly = { status: "subscribed", event_reminders: true, promotions: false };
  const promosOnly = { status: "subscribed", event_reminders: false, promotions: true };
  const unsubscribed = { status: "unsubscribed", event_reminders: true, promotions: true };

  assert.equal(matchesCampaignAudience(remindersOnly, "event_reminder"), true);
  assert.equal(matchesCampaignAudience(remindersOnly, "promotion"), false);
  assert.equal(matchesCampaignAudience(remindersOnly, "all"), true);

  assert.equal(matchesCampaignAudience(promosOnly, "event_reminder"), false);
  assert.equal(matchesCampaignAudience(promosOnly, "promotion"), true);

  assert.equal(matchesCampaignAudience(unsubscribed, "event_reminder"), false);
  assert.equal(matchesCampaignAudience(unsubscribed, "all"), false);
});

test("subscriber CSV export neutralizes spreadsheet formulas", () => {
  const csv = subscribersToCsv([
    {
      email: "fan@example.com",
      first_name: "=SUM(A1:A2)",
      status: "subscribed",
      event_reminders: true,
      promotions: false,
      source: "home",
      subscribed_at: "2026-12-08T19:00:00.000Z",
      unsubscribed_at: null,
    },
  ]);

  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"'=SUM\(A1:A2\)"/);
  assert.match(csv, /"fan@example\.com"/);
  assert.match(csv, /"Yes","No"/);
});
