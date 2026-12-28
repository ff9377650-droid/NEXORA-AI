-- Atomic, server-only NEXORA wallet charge for completed AI requests.
create or replace function public.nexora_charge_chat_usage(
  p_user_id uuid,
  p_tokens bigint,
  p_model text,
  p_prompt_tokens bigint,
  p_completion_tokens bigint,
  p_cost_usd numeric default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
  v_after bigint;
begin
  if p_user_id is null or p_tokens is null or p_tokens < 0 or p_tokens > 1000000000000 then
    raise exception 'Invalid usage charge';
  end if;

  insert into public.nexora_wallets(user_id, token_balance)
  values (p_user_id, 0)
  on conflict (user_id) do nothing;

  select token_balance into v_balance
  from public.nexora_wallets
  where user_id = p_user_id
  for update;

  if coalesce(v_balance, 0) < p_tokens then
    return jsonb_build_object(
      'success', false,
      'insufficient', true,
      'token_balance', coalesce(v_balance, 0),
      'required_tokens', p_tokens
    );
  end if;

  v_after := v_balance - p_tokens;
  update public.nexora_wallets
  set token_balance = v_after, updated_at = now()
  where user_id = p_user_id;

  if p_tokens > 0 then
    insert into public.nexora_token_ledger(
      user_id, amount, balance_after, entry_type, description
    ) values (
      p_user_id,
      -p_tokens,
      v_after,
      'usage',
      'AI usage: ' || left(coalesce(p_model, 'unknown'), 160) ||
      ' | input=' || coalesce(p_prompt_tokens, 0)::text ||
      ' | output=' || coalesce(p_completion_tokens, 0)::text ||
      ' | estimated_usd=' || coalesce(p_cost_usd, 0)::text
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'charged_tokens', p_tokens,
    'token_balance', v_after,
    'estimated_cost_usd', p_cost_usd
  );
end;
$$;

revoke all on function public.nexora_charge_chat_usage(uuid,bigint,text,bigint,bigint,numeric) from public, anon, authenticated;
grant execute on function public.nexora_charge_chat_usage(uuid,bigint,text,bigint,bigint,numeric) to service_role;
