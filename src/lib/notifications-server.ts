import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/types";
import { DEFAULT_SITE_ORIGIN } from "@/lib/notifications";

export const DEFAULT_NOTIFICATIONS_WEBHOOK_URL =
  "https://n8n.southernautomate.com/webhook/ldmb-notifications";
const DEFAULT_SUPABASE_URL = "https://shxpqufymaxwvwamlmmz.supabase.co";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server environment variable: ${name}`);
  return value;
}

function supabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
}

export function notificationsWebhookUrl(): string {
  return process.env.LDMB_NOTIFICATIONS_WEBHOOK_URL?.trim() || DEFAULT_NOTIFICATIONS_WEBHOOK_URL;
}

export function notificationsServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(
    supabaseUrl(),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export async function requireRaceAdminWithUser(
  request: NextRequest,
): Promise<{ ok: true; email: string | null } | { ok: false }> {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return { ok: false };

  const scoped = createClient<Database>(
    supabaseUrl(),
    requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  const { data: userData, error: userError } = await scoped.auth.getUser(token);
  if (userError || !userData.user) return { ok: false };

  const { data: isAdmin, error: rpcError } = await scoped.rpc("is_current_race_admin");
  if (rpcError || isAdmin !== true) return { ok: false };

  return { ok: true, email: userData.user.email ?? null };
}

export function resolveSiteOrigin(request: NextRequest): string {
  const configured = process.env.ANALYTICS_ALLOWED_ORIGIN?.trim();
  const originHeader = request.headers.get("origin") || request.nextUrl.origin;

  try {
    const parsed = new URL(originHeader);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "littledoomudbog.com" ||
      host === "www.littledoomudbog.com" ||
      host.endsWith(".vercel.app") ||
      host === "localhost" ||
      host === "127.0.0.1"
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to configured or canonical production origin.
  }

  return configured || DEFAULT_SITE_ORIGIN;
}

export async function triggerNotificationWebhook(
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const webhookUrl = notificationsWebhookUrl();
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Notification workflow returned HTTP ${response.status}.`,
      };
    }

    return { ok: true, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not reach notification workflow.",
    };
  }
}
