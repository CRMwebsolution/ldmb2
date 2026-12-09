-- Automatic event reminder settings, per-race opt-out, and duplicate-send protection.
alter table public.races
  add column if not exists auto_reminders_enabled boolean not null default true;

-- Default invite-only scheduled races to opt-out so general list reminders are not sent unintentionally.
update public.races
set auto_reminders_enabled = false
where event_status = 'scheduled'
  and special_label is not null
  and (
    special_label ilike '%invitation%'
    or special_label ilike '%invite%'
  );

alter table public.notification_campaigns
  add column if not exists trigger_source text not null default 'manual';

alter table public.notification_campaigns
  drop constraint if exists notification_campaigns_trigger_source_check;

alter table public.notification_campaigns
  add constraint notification_campaigns_trigger_source_check
  check (trigger_source in ('manual', 'auto_lead', 'auto_dayof', 'test'));

create unique index if not exists notification_campaigns_auto_race_unique
  on public.notification_campaigns(race_id, trigger_source)
  where race_id is not null
    and trigger_source in ('auto_lead', 'auto_dayof')
    and delivery_status = 'queued';

create table if not exists public.notification_settings (
  id integer primary key default 1 check (id = 1),
  auto_reminders_enabled boolean not null default true,
  remind_days_before integer not null default 3 check (remind_days_before between 1 and 14),
  remind_day_of boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.notification_settings (id, auto_reminders_enabled, remind_days_before, remind_day_of)
values (1, true, 3, true)
on conflict (id) do nothing;

alter table public.notification_settings enable row level security;

revoke all on public.notification_settings from anon, authenticated;
grant select, insert, update on public.notification_settings to authenticated;
grant all on public.notification_settings to service_role;

drop policy if exists "race admins manage notification_settings" on public.notification_settings;
create policy "race admins manage notification_settings"
  on public.notification_settings
  for all
  to authenticated
  using ((select public.is_current_race_admin()))
  with check ((select public.is_current_race_admin()));
