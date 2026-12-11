-- The parts of a Supabase database that the migrations rely on, for the local
-- PGlite tests (tests/db/harness.ts). The functions are written exactly as Supabase
-- writes them. PGlite runs as a superuser, so it allows things Supabase's postgres
-- role may not: the CI job "database" runs the same tests on the real Supabase image.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

-- Older Supabase projects give the API roles every right on new tables in public.
-- Kept here so the tests prove the migrations' revokes, whatever the project's age.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key,
  email text,
  encrypted_password varchar(255),
  updated_at timestamptz,
  -- Read by the Team page (Stage 5): invitation accepted, last sign-in, sign-in blocked.
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz
);

-- Supabase Auth's authenticators (the columns the migrations read).
create type auth.factor_type as enum ('totp', 'webauthn', 'phone');
create type auth.factor_status as enum ('unverified', 'verified');
create table auth.mfa_factors (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type auth.factor_type not null,
  status auth.factor_status not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz, -- as in Supabase: no default (Auth always sets it)
  not_after timestamptz
);

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;

-- The role Supabase Auth writes with, set up as Supabase sets it up: it owns the auth
-- tables and has usage on the auth schema, and nothing in public or private. Auth's
-- own changes (an authenticator added or removed, a password changed, an account
-- deleted) are made as this role (tests/db/auth-role.test.ts).
create role supabase_auth_admin nologin noinherit;
grant usage on schema auth to supabase_auth_admin;
alter table auth.users owner to supabase_auth_admin;
alter table auth.mfa_factors owner to supabase_auth_admin;
alter table auth.sessions owner to supabase_auth_admin;
alter type auth.factor_type owner to supabase_auth_admin;
alter type auth.factor_status owner to supabase_auth_admin;
