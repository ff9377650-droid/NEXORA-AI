alter table public.nexora_profiles
  add column if not exists device_user_agent text,
  add column if not exists device_platform text,
  add column if not exists device_last_seen_at timestamptz;

comment on column public.nexora_profiles.device_user_agent is 'Latest user-agent reported by the signed-in client; informational only.';
comment on column public.nexora_profiles.device_platform is 'Latest client platform label reported by the signed-in client.';
comment on column public.nexora_profiles.device_last_seen_at is 'Last time the client reported its device information.';
