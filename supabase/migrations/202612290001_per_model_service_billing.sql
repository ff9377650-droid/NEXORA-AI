-- Per-model and per-service billing configuration for NEXORA.
-- Rates are intentionally disabled and zero until Super Admin configures verified prices.
create table if not exists public.nexora_billing_rates (
  id uuid primary key default gen_random_uuid(),
  service_key text not null,
  model_key text not null default '*',
  billing_type text not null check (billing_type in ('text','per_image','per_character','per_second','per_call','per_page','per_input_token','per_text_unit','per_song')),
  base_tokens bigint not null default 0 check (base_tokens >= 0),
  input_multiplier numeric(18,8) not null default 0 check (input_multiplier >= 0),
  output_multiplier numeric(18,8) not null default 0 check (output_multiplier >= 0),
  unit_tokens bigint not null default 0 check (unit_tokens >= 0),
  unit_size numeric(18,6) not null default 1 check (unit_size > 0),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint nexora_billing_rates_service_model_unique unique(service_key, model_key)
);

alter table public.nexora_billing_rates enable row level security;
revoke all on public.nexora_billing_rates from anon, authenticated;
grant all on public.nexora_billing_rates to service_role;

insert into public.nexora_billing_rates(service_key,model_key,billing_type)
values
 ('chat','*','text'),
 ('messages','*','text'),
 ('responses','*','text'),
 ('gemini','*','text'),
 ('image','*','per_image'),
 ('speech','*','per_character'),
 ('transcribe','*','per_second'),
 ('music','*','per_song'),
 ('video','*','per_second'),
 ('web_search','*','per_call'),
 ('web_fetch','*','per_call'),
 ('x_search','*','per_call'),
 ('ocr','*','per_page'),
 ('embeddings','*','per_input_token'),
 ('rerank','*','per_text_unit')
on conflict(service_key,model_key) do nothing;

comment on table public.nexora_billing_rates is
'Server-only billing rates. Configure service defaults with model_key=* and optional model-specific overrides. Disabled rows must never charge users.';
comment on column public.nexora_billing_rates.unit_size is
'Quantity divisor for unit billing, e.g. 1000 characters or 1 second. Set per service in Super Admin.';
