import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { ANALYTICS_SITE_ID } from "./policy";

const DEFAULT_SUPABASE_URL = "https://shxpqufymaxwvwamlmmz.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNoeHBxdWZ5bWF4d3Z3YW1sbW16Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDY0NzM5NjksImV4cCI6MjA2MjA0OTk2OX0.o2TGdyJOPFgR4pJ2IZlbjk7rOyRXeq6-01zQu1kIGNI";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server environment variable: ${name}`);
  return value;
}

function supabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
}

function supabaseAnonKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || DEFAULT_SUPABASE_ANON_KEY;
}

export function serverAnalyticsVersion() {
  return process.env.ANALYTICS_SITE_VERSION
    || process.env.VERCEL_GIT_COMMIT_SHA
    || process.env.NEXT_PUBLIC_SITE_VERSION
    || "local-development";
}

export function serverLayoutVersion() {
  return process.env.ANALYTICS_LAYOUT_VERSION
    || process.env.NEXT_PUBLIC_LAYOUT_VERSION
    || serverAnalyticsVersion();
}

export function analyticsAdminClient(): SupabaseClient {
  return createClient(
    supabaseUrl(),
    required("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export async function requireAnalyticsAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return false;

  const scoped = createClient(
    supabaseUrl(),
    supabaseAnonKey(),
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data: userData, error: userError } = await scoped.auth.getUser(token);
  if (userError || !userData.user) return false;
  const { data, error } = await scoped.rpc("is_current_race_admin");
  return !error && data === true;
}

export function analyticsIdentity() {
  return {
    siteId: ANALYTICS_SITE_ID,
    deploymentVersion: serverAnalyticsVersion(),
    layoutVersion: serverLayoutVersion(),
  };
}
