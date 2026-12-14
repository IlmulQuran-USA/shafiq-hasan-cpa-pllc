-- After v2, item 2: note templates (docs/admin-v2-plan.md P2).
--
-- Short texts the owner keeps in Settings, which any member can put into the note box or
-- the contact note on a lead's page, change, and save as an ordinary note. Expand only:
-- a new table, four new functions and three new actions in the log. No existing table,
-- column, policy or function changes, apart from the log's list of actions (replaced
-- whole, with every action it already had).
--
-- Guarantees:
-- 1. Only the owner, signed in with the second factor (aal2), adds, changes or removes a
--    template; no fresh code is asked for. Every member who may use the admin (the
--    firm's sign-in rule) can read the list. Nobody else can do either.
-- 2. A title is 1 to 60 characters on one line, a text 1 to 500; at most 20 templates.
--    The list starts empty.
-- 3. A note keeps no link to a template: removing or changing one changes no note.
-- 4. Each change is logged (template_added, template_changed, template_removed) with the
--    template's id only, never its title or text.
-- 5. The functions are owned by firm_admin (no login, no RLS bypass); RLS still applies
--    inside them. The API roles get no right on the table.

-- ── 1. New actions in the log ─────────────────────────────────────────────────────
-- The whole list again (a check constraint is replaced, never edited), plus the three
-- template actions.
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (
  action in (
    -- Phase 5
    'view_list', 'view_lead', 'export', 'view_audit', 'status_changed', 'note_changed', 'deleted',
    -- Leads (Stage 3)
    'assigned', 'follow_up_set', 'closed', 'note_added', 'contact_logged', 'bulk_changed',
    -- Pages
    'view_dashboard', 'view_activity', 'view_team', 'view_visitors',
    -- Team and Auth
    'member_invited', 'member_added', 'role_changed', 'member_removed', 'member_restored',
    'mfa_reset', 'mfa_enrolled', 'mfa_removed', 'password_changed',
    -- Settings
    'mfa_policy_changed',
    -- Stage 4
    'audit_downloaded',
    -- Stage 5: Supabase Auth's answer to the ban and to lifting it
    'sign_in_blocked', 'sign_in_unblocked',
    -- After v2 (P2): note templates
    'template_added', 'template_changed', 'template_removed'
  )
);

-- ── 2. The templates ──────────────────────────────────────────────────────────────
create table if not exists public.note_templates (
  id uuid primary key default gen_random_uuid(),
  -- The order they were added in (two added in one moment still have an order).
  seq bigint generated always as identity unique,
  title text not null check (char_length(title) between 1 and 60 and title !~ '[[:cntrl:]]'),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.note_templates enable row level security;
revoke all on table public.note_templates from anon, authenticated, service_role;

-- A title and a text as the functions keep them: line endings as \n, no space or line
-- break at either end (the same as a note's count on the lead page).
create or replace function private.template_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(replace(replace(p_text, E'\r\n', E'\n'), E'\r', E'\n'), '^\s+|\s+$', '', 'g')
$$;
revoke all on function private.template_text(text) from public, anon, authenticated, service_role;

-- The title and text checked, or 22023.
create or replace function private.template_checked(p_title text, p_body text)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_title text := private.template_text(p_title);
  v_body text := private.template_text(p_body);
begin
  if v_title is null or v_title = '' or char_length(v_title) > 60 or v_title ~ '[[:cntrl:]]' then
    raise exception 'a title of 1 to 60 characters on one line' using errcode = '22023';
  end if;
  if v_body is null or v_body = '' or char_length(v_body) > 500 then
    raise exception 'a text of 1 to 500 characters' using errcode = '22023';
  end if;
  return array[v_title, v_body];
end;
$$;
revoke all on function private.template_checked(text, text) from public, anon, authenticated, service_role;

-- ── 3. Reading the list (every member) ────────────────────────────────────────────
-- In the order they were added. Not logged: a template holds no client information.
create or replace function public.settings_note_templates()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff_mfa() then
    raise exception 'staff only' using errcode = '42501';
  end if;
  return coalesce(
    (select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body) order by n.seq)
     from public.note_templates n),
    '[]'::jsonb
  );
end;
$$;

-- ── 4. Changing the list (the owner, aal2) ────────────────────────────────────────
-- AD014: the list already has 20. The lock makes two owners adding at once count right.
create or replace function public.settings_add_template(p_title text, p_body text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text[];
  v_id uuid;
begin
  if not public.is_owner_mfa() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  v := private.template_checked(p_title, p_body);
  lock table public.note_templates in share row exclusive mode;
  if (select count(*) from public.note_templates) >= 20 then
    raise exception 'at most 20 templates' using errcode = 'AD014';
  end if;
  insert into public.note_templates (title, body) values (v[1], v[2]) returning id into v_id;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'template_added', jsonb_build_object('template', v_id));
  return v_id;
end;
$$;

-- P0002: no such template. The same title and text again changes and logs nothing.
create or replace function public.settings_change_template(p_id uuid, p_title text, p_body text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v text[];
  v_found boolean;
begin
  if not public.is_owner_mfa() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  v := private.template_checked(p_title, p_body);
  select true into v_found from public.note_templates n where n.id = p_id for update;
  if v_found is null then
    raise exception 'no such template' using errcode = 'P0002';
  end if;
  update public.note_templates n
     set title = v[1], body = v[2], updated_at = now()
   where n.id = p_id and (n.title is distinct from v[1] or n.body is distinct from v[2]);
  if found then
    insert into public.audit_log (user_id, action, detail)
    values (private.staff_uid(), 'template_changed', jsonb_build_object('template', p_id));
  end if;
  return p_id;
end;
$$;

-- P0002: no such template (already removed).
create or replace function public.settings_remove_template(p_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  delete from public.note_templates n where n.id = p_id;
  if not found then
    raise exception 'no such template' using errcode = 'P0002';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'template_removed', jsonb_build_object('template', p_id));
  return p_id;
end;
$$;

-- ── 5. Owners and rights ──────────────────────────────────────────────────────────
grant execute on function private.template_text(text) to firm_admin;
grant execute on function private.template_checked(text, text) to firm_admin;
grant select, insert, update, delete on table public.note_templates to firm_admin;

-- RLS still applies inside the functions: a member reads, the owner (aal2) changes.
drop policy if exists "templates read by members" on public.note_templates;
create policy "templates read by members" on public.note_templates
  for select to firm_admin using ((select public.is_staff_mfa()));
drop policy if exists "templates added by the owner" on public.note_templates;
create policy "templates added by the owner" on public.note_templates
  for insert to firm_admin with check ((select public.is_owner_mfa()));
drop policy if exists "templates changed by the owner" on public.note_templates;
create policy "templates changed by the owner" on public.note_templates
  for update to firm_admin using ((select public.is_owner_mfa())) with check ((select public.is_owner_mfa()));
drop policy if exists "templates removed by the owner" on public.note_templates;
create policy "templates removed by the owner" on public.note_templates
  for delete to firm_admin using ((select public.is_owner_mfa()));

grant create on schema public to firm_admin;
alter function public.settings_note_templates() owner to firm_admin;
alter function public.settings_add_template(text, text) owner to firm_admin;
alter function public.settings_change_template(uuid, text, text) owner to firm_admin;
alter function public.settings_remove_template(uuid) owner to firm_admin;
revoke create on schema public from firm_admin;

revoke all on function public.settings_note_templates() from public, anon, service_role;
revoke all on function public.settings_add_template(text, text) from public, anon, service_role;
revoke all on function public.settings_change_template(uuid, text, text) from public, anon, service_role;
revoke all on function public.settings_remove_template(uuid) from public, anon, service_role;
grant execute on function public.settings_note_templates() to authenticated;
grant execute on function public.settings_add_template(text, text) to authenticated;
grant execute on function public.settings_change_template(uuid, text, text) to authenticated;
grant execute on function public.settings_remove_template(uuid) to authenticated;
