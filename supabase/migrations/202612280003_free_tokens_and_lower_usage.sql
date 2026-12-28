-- One-time 300,000-token starter grant for every free NEXORA account.
-- Existing accounts receive it once; new accounts receive it from the auth trigger.
create or replace function public.nexora_grant_starter_tokens(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
begin
  if p_user_id is null then return; end if;

  insert into public.nexora_wallets(user_id, token_balance)
  values (p_user_id, 0)
  on conflict (user_id) do nothing;

  perform 1 from public.nexora_wallets
  where user_id = p_user_id
  for update;

  if exists (
    select 1 from public.nexora_token_ledger
    where user_id = p_user_id
      and entry_type = 'adjustment'
      and description = 'Bonus awal pengguna gratis'
  ) then
    return;
  end if;

  update public.nexora_wallets
  set token_balance = token_balance + 300000,
      updated_at = now()
  where user_id = p_user_id
  returning token_balance into v_balance;

  insert into public.nexora_token_ledger(
    user_id, amount, balance_after, entry_type, description
  ) values (
    p_user_id, 300000, v_balance, 'adjustment', 'Bonus awal pengguna gratis'
  );
end;
$$;

revoke all on function public.nexora_grant_starter_tokens(uuid) from public, anon, authenticated;

create or replace function public.nexora_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.nexora_profiles(user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  perform public.nexora_grant_starter_tokens(new.id);
  return new;
end;
$$;

drop trigger if exists nexora_on_auth_user_created on auth.users;
create trigger nexora_on_auth_user_created
after insert on auth.users
for each row execute procedure public.nexora_handle_new_user();

-- Backfill current accounts safely. The ledger marker prevents duplicate grants.
do $$
declare
  v_user_id uuid;
begin
  for v_user_id in select id from auth.users loop
    perform public.nexora_grant_starter_tokens(v_user_id);
  end loop;
end;
$$;
