-- Leads from the website forms, staff list and audit log.
-- Paste into the file created by: npx supabase migration new init_leads

create type public.lead_status as enum ('new', 'contacted', 'booked', 'closed', 'spam');

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  form text not null check (form in ('contact', 'home', 'callback')),
  first_name text not null check (char_length(first_name) <= 100),
  last_name text check (char_length(last_name) <= 100),
  company text check (char_length(company) <= 150),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 50),
  preferred_contact text,
  industry text,
  service text,
  best_time text,
  heard_from text,
  wants_updates boolean not null default false,
  message text check (char_length(message) <= 5000),
  status public.lead_status not null default 'new',
  staff_note text,
  constraint leads_contact_present check (email is not null or phone is not null)
);

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users (id),
  action text not null,
  lead_id uuid
);

create index leads_created_at_idx on public.leads (created_at desc);
create index leads_status_idx on public.leads (status);

alter table public.leads enable row level security;
alter table public.staff enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.leads, public.staff, public.audit_log from anon;

-- true only for a listed staff member whose session passed MFA
create or replace function public.is_staff_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.staff s where s.user_id = (select auth.uid())
         )
     and coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

create policy "staff can read leads" on public.leads
  for select to authenticated using (public.is_staff_mfa());

create policy "staff can update leads" on public.leads
  for update to authenticated
  using (public.is_staff_mfa()) with check (public.is_staff_mfa());

create policy "staff can read own row" on public.staff
  for select to authenticated using (user_id = (select auth.uid()));

create policy "staff can read audit log" on public.audit_log
  for select to authenticated using (public.is_staff_mfa());

create policy "staff can write audit log" on public.audit_log
  for insert to authenticated
  with check (public.is_staff_mfa() and user_id = (select auth.uid()));

-- Data API access. New Supabase projects no longer grant table access to the API
-- roles automatically, so each role gets exactly what it needs and nothing more.
-- anon gets nothing.
revoke all on function public.is_staff_mfa() from public, anon;
grant execute on function public.is_staff_mfa() to authenticated;

grant select, update on public.leads to authenticated;      -- limited further by RLS (staff + MFA)
grant select on public.staff to authenticated;              -- own row only (RLS)
grant select, insert on public.audit_log to authenticated;  -- staff + MFA (RLS)

grant select, insert on public.leads to service_role;       -- the server action that stores a lead
