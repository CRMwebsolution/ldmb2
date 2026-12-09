-- Email notification list subscribers and broadcast campaign log for event reminders and promotions.
create table if not exists public.notification_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (
    email = lower(btrim(email))
    and char_length(email) <= 254
    and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
  ),
  first_name text check (first_name is null or char_length(first_name) <= 120),
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  event_reminders boolean not null default true,
  promotions boolean not null default true,
  source text not null default 'website' check (char_length(source) <= 64),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_type text not null check (campaign_type in ('event_reminder', 'promotion', 'all')),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  headline text not null check (char_length(btrim(headline)) between 1 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  cta_label text check (cta_label is null or char_length(cta_label) <= 80),
  cta_url text check (cta_url is null or char_length(cta_url) <= 500),
  race_id uuid references public.races(id) on delete set null,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  delivery_status text not null default 'queued' check (delivery_status in ('queued', 'failed', 'draft')),
  delivery_note text check (delivery_note is null or char_length(delivery_note) <= 500),
  created_by text check (created_by is null or char_length(created_by) <= 254),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notification_subscribers_status_created_idx
  on public.notification_subscribers(status, created_at desc);

create index if not exists notification_subscribers_active_prefs_idx
  on public.notification_subscribers(event_reminders, promotions)
  where status = 'subscribed';

create index if not exists notification_campaigns_created_idx
  on public.notification_campaigns(created_at desc);

create index if not exists notification_campaigns_race_id_idx
  on public.notification_campaigns(race_id)
  where race_id is not null;

alter table public.notification_subscribers enable row level security;
alter table public.notification_campaigns enable row level security;

revoke all on public.notification_subscribers from anon, authenticated;
revoke all on public.notification_campaigns from anon, authenticated;

grant select, insert, update, delete on public.notification_subscribers to authenticated;
grant select, insert, update, delete on public.notification_campaigns to authenticated;

grant all on public.notification_subscribers to service_role;
grant all on public.notification_campaigns to service_role;

drop policy if exists "race admins manage notification_subscribers" on public.notification_subscribers;
create policy "race admins manage notification_subscribers"
  on public.notification_subscribers
  for all
  to authenticated
  using ((select public.is_current_race_admin()))
  with check ((select public.is_current_race_admin()));

drop policy if exists "race admins manage notification_campaigns" on public.notification_campaigns;
create policy "race admins manage notification_campaigns"
  on public.notification_campaigns
  for all
  to authenticated
  using ((select public.is_current_race_admin()))
  with check ((select public.is_current_race_admin()));
