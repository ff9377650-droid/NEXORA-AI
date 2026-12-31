create table if not exists public.nexora_bug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  reporter_name text not null check (char_length(reporter_name) between 1 and 100),
  report_text text not null check (char_length(report_text) between 1 and 10000),
  user_agent text,
  app_version text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'closed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nexora_bug_reports_created_at_idx
  on public.nexora_bug_reports (created_at desc);
create index if not exists nexora_bug_reports_user_id_idx
  on public.nexora_bug_reports (user_id);

alter table public.nexora_bug_reports enable row level security;

drop policy if exists "Users can submit own bug reports" on public.nexora_bug_reports;
create policy "Users can submit own bug reports"
  on public.nexora_bug_reports
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can read own bug reports" on public.nexora_bug_reports;
create policy "Users can read own bug reports"
  on public.nexora_bug_reports
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Admins can read all bug reports" on public.nexora_bug_reports;
create policy "Admins can read all bug reports"
  on public.nexora_bug_reports
  for select to authenticated
  using (
    exists (
      select 1
      from public.nexora_profiles p
      where p.user_id = auth.uid()
        and p.role = 'admin'
    )
  );

drop policy if exists "Admins can update bug reports" on public.nexora_bug_reports;
create policy "Admins can update bug reports"
  on public.nexora_bug_reports
  for update to authenticated
  using (
    exists (
      select 1
      from public.nexora_profiles p
      where p.user_id = auth.uid()
        and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.nexora_profiles p
      where p.user_id = auth.uid()
        and p.role = 'admin'
    )
  );

grant select, insert, update on public.nexora_bug_reports to authenticated;
