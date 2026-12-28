-- NEXORA wallet, payment verification, and account monitoring
create table if not exists public.nexora_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.nexora_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_balance bigint not null default 0 check (token_balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.nexora_topup_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id text not null,
  amount_idr integer not null check (amount_idr > 0),
  package_tokens bigint not null check (package_tokens > 0),
  credited_tokens bigint check (credited_tokens is null or credited_tokens > 0),
  status text not null default 'pending' check (status in ('pending','under_review','approved','rejected','expired')),
  proof_path text,
  admin_note text,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 hour'),
  submitted_at timestamptz,
  reviewed_at timestamptz
);
create index if not exists nexora_topup_orders_user_created_idx on public.nexora_topup_orders(user_id, created_at desc);
create index if not exists nexora_topup_orders_status_created_idx on public.nexora_topup_orders(status, created_at desc);

create table if not exists public.nexora_token_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.nexora_topup_orders(id),
  amount bigint not null,
  balance_after bigint not null,
  entry_type text not null check (entry_type in ('topup','adjustment','usage','refund')),
  description text,
  created_at timestamptz not null default now()
);
create index if not exists nexora_token_ledger_user_created_idx on public.nexora_token_ledger(user_id, created_at desc);

create or replace function public.nexora_handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.nexora_profiles(user_id) values (new.id) on conflict do nothing;
  insert into public.nexora_wallets(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists nexora_on_auth_user_created on auth.users;
create trigger nexora_on_auth_user_created after insert on auth.users
for each row execute procedure public.nexora_handle_new_user();

insert into public.nexora_profiles(user_id)
select id from auth.users on conflict do nothing;
insert into public.nexora_wallets(user_id)
select id from auth.users on conflict do nothing;

alter table public.nexora_profiles enable row level security;
alter table public.nexora_wallets enable row level security;
alter table public.nexora_topup_orders enable row level security;
alter table public.nexora_token_ledger enable row level security;

drop policy if exists "Users read own nexora profile" on public.nexora_profiles;
create policy "Users read own nexora profile" on public.nexora_profiles for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own wallet" on public.nexora_wallets;
create policy "Users read own wallet" on public.nexora_wallets for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own topup orders" on public.nexora_topup_orders;
create policy "Users read own topup orders" on public.nexora_topup_orders for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own token ledger" on public.nexora_token_ledger;
create policy "Users read own token ledger" on public.nexora_token_ledger for select to authenticated using (auth.uid() = user_id);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('nexora-payment-proofs','nexora-payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists "Users upload own payment proof" on storage.objects;
create policy "Users upload own payment proof" on storage.objects for insert to authenticated
with check (bucket_id = 'nexora-payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users read own payment proof" on storage.objects;
create policy "Users read own payment proof" on storage.objects for select to authenticated
using (bucket_id = 'nexora-payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.nexora_admin_review_topup(
  p_order_id uuid, p_status text, p_tokens bigint default null, p_note text default null, p_admin_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.nexora_topup_orders%rowtype;
  v_balance bigint;
  v_admin uuid := coalesce(p_admin_id, auth.uid());
  v_credit bigint;
begin
  if v_admin is null or not exists (
    select 1 from public.nexora_profiles where user_id = v_admin and role = 'admin'
  ) then raise exception 'Admin access required'; end if;
  if p_status not in ('approved','rejected') then raise exception 'Invalid review status'; end if;

  select * into v_order from public.nexora_topup_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status <> 'under_review' then raise exception 'Order is not awaiting review'; end if;

  if p_status = 'approved' then
    v_credit := coalesce(p_tokens, v_order.package_tokens);
    if v_credit <= 0 or v_credit > 1000000000000 then raise exception 'Invalid token amount'; end if;
    insert into public.nexora_wallets(user_id, token_balance)
    values (v_order.user_id, 0) on conflict (user_id) do nothing;
    update public.nexora_wallets set token_balance = token_balance + v_credit, updated_at = now()
    where user_id = v_order.user_id returning token_balance into v_balance;
    update public.nexora_topup_orders set status='approved', credited_tokens=v_credit,
      admin_note=p_note, reviewed_by=v_admin, reviewed_at=now() where id=p_order_id;
    insert into public.nexora_token_ledger(user_id, order_id, amount, balance_after, entry_type, description)
    values (v_order.user_id, p_order_id, v_credit, v_balance, 'topup', 'Top up ' || v_order.order_code);
  else
    update public.nexora_topup_orders set status='rejected', admin_note=p_note,
      reviewed_by=v_admin, reviewed_at=now() where id=p_order_id;
    select token_balance into v_balance from public.nexora_wallets where user_id=v_order.user_id;
  end if;
  return jsonb_build_object('success',true,'status',p_status,'token_balance',coalesce(v_balance,0));
end;
$$;

revoke all on function public.nexora_admin_review_topup(uuid,text,bigint,text,uuid) from public;
grant execute on function public.nexora_admin_review_topup(uuid,text,bigint,text,uuid) to service_role;

create or replace function public.nexora_is_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.nexora_profiles where user_id=auth.uid() and role='admin');
$$;
revoke all on function public.nexora_is_admin() from public;
grant execute on function public.nexora_is_admin() to authenticated;
