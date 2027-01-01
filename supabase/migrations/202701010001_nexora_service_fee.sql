alter table public.nexora_topup_orders
  add column if not exists package_price_idr integer,
  add column if not exists service_fee_idr integer;

-- Preserve historical transaction values; the new service fee applies only to new orders.
update public.nexora_topup_orders
set package_price_idr = amount_idr,
    service_fee_idr = 0
where package_price_idr is null or service_fee_idr is null;

alter table public.nexora_topup_orders
  alter column package_price_idr set not null,
  alter column service_fee_idr set not null,
  alter column service_fee_idr set default 0;

alter table public.nexora_topup_orders
  drop constraint if exists nexora_topup_orders_amount_breakdown_check;

alter table public.nexora_topup_orders
  add constraint nexora_topup_orders_amount_breakdown_check
  check (amount_idr = package_price_idr + service_fee_idr);
