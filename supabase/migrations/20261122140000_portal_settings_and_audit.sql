-- Editable public-facing portal identity and contact details.
create table if not exists public.portal_settings (
  singleton boolean primary key default true check (singleton),
  app_name text not null default 'شهروند مدنی',
  app_tagline text not null default 'جامعه دیجیتال کارکنان بیمارستان مدنی',
  welcome_title text not null default 'یک جامعه؛ هزاران فرصت همکاری',
  welcome_message text not null default 'با همکاران خود ارتباط بگیرید، درخواست‌های همکاری ثبت کنید و از تازه‌ترین اطلاعیه‌ها باخبر شوید.',
  contact_phone text,
  contact_email text,
  contact_address text,
  updated_by uuid references public.employee_profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint portal_settings_app_name_length check (char_length(btrim(app_name)) between 3 and 80),
  constraint portal_settings_tagline_length check (char_length(btrim(app_tagline)) between 3 and 160),
  constraint portal_settings_welcome_title_length check (char_length(btrim(welcome_title)) between 3 and 140),
  constraint portal_settings_welcome_message_length check (char_length(btrim(welcome_message)) between 3 and 1000),
  constraint portal_settings_phone_length check (contact_phone is null or char_length(contact_phone) <= 40),
  constraint portal_settings_email_length check (contact_email is null or char_length(contact_email) <= 160),
  constraint portal_settings_address_length check (contact_address is null or char_length(contact_address) <= 300)
);

insert into public.portal_settings (singleton)
values (true)
on conflict (singleton) do nothing;

alter table public.portal_settings enable row level security;
revoke all on public.portal_settings from public, anon;
grant select on public.portal_settings to authenticated;

drop policy if exists "Active employees can read portal settings" on public.portal_settings;
create policy "Active employees can read portal settings"
on public.portal_settings for select to authenticated
using (public.is_citizen_madani_active_employee());

create table if not exists public.portal_settings_audit (
  id bigserial primary key,
  actor_id uuid references public.employee_profiles(id) on delete set null,
  changed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.portal_settings_audit enable row level security;
revoke all on public.portal_settings_audit from public, anon, authenticated;
grant select on public.portal_settings_audit to authenticated;

drop policy if exists "Admins can read portal settings audit" on public.portal_settings_audit;
create policy "Admins can read portal settings audit"
on public.portal_settings_audit for select to authenticated
using (public.is_citizen_madani_admin());

create or replace function public.audit_portal_settings_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb := '{}'::jsonb;
begin
  if old.app_name is distinct from new.app_name then
    changes := changes || jsonb_build_object('app_name', jsonb_build_object('old', old.app_name, 'new', new.app_name));
  end if;
  if old.app_tagline is distinct from new.app_tagline then
    changes := changes || jsonb_build_object('app_tagline', jsonb_build_object('old', old.app_tagline, 'new', new.app_tagline));
  end if;
  if old.welcome_title is distinct from new.welcome_title then
    changes := changes || jsonb_build_object('welcome_title', jsonb_build_object('old', old.welcome_title, 'new', new.welcome_title));
  end if;
  if old.welcome_message is distinct from new.welcome_message then
    changes := changes || jsonb_build_object('welcome_message', jsonb_build_object('old', old.welcome_message, 'new', new.welcome_message));
  end if;
  if old.contact_phone is distinct from new.contact_phone then
    changes := changes || jsonb_build_object('contact_phone', jsonb_build_object('old', old.contact_phone, 'new', new.contact_phone));
  end if;
  if old.contact_email is distinct from new.contact_email then
    changes := changes || jsonb_build_object('contact_email', jsonb_build_object('old', old.contact_email, 'new', new.contact_email));
  end if;
  if old.contact_address is distinct from new.contact_address then
    changes := changes || jsonb_build_object('contact_address', jsonb_build_object('old', old.contact_address, 'new', new.contact_address));
  end if;

  if changes <> '{}'::jsonb then
    insert into public.portal_settings_audit (actor_id, changed_fields)
    values (auth.uid(), changes);
  end if;
  return new;
end;
$;

revoke all on function public.audit_portal_settings_changes() from public, anon, authenticated;

revoke all on function public.audit_portal_settings_changes() from public, anon, authenticated;

drop trigger if exists portal_settings_audit_after_update on public.portal_settings;
create trigger portal_settings_audit_after_update
after update on public.portal_settings
for each row execute function public.audit_portal_settings_changes();

create or replace function public.update_portal_settings(
  p_app_name text,
  p_app_tagline text,
  p_welcome_title text,
  p_welcome_message text,
  p_contact_phone text default null,
  p_contact_email text default null,
  p_contact_address text default null
)
returns public.portal_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.portal_settings;
begin
  if not public.is_citizen_madani_admin() then
    raise exception 'Only an authorized administrator can update portal settings' using errcode = '42501';
  end if;
  if p_app_name is null or char_length(btrim(p_app_name)) not between 3 and 80
    or p_app_tagline is null or char_length(btrim(p_app_tagline)) not between 3 and 160
    or p_welcome_title is null or char_length(btrim(p_welcome_title)) not between 3 and 140
    or p_welcome_message is null or char_length(btrim(p_welcome_message)) not between 3 and 1000 then
    raise exception 'Portal settings contain invalid required text lengths' using errcode = '22023';
  end if;
  if p_contact_phone is not null and char_length(p_contact_phone) > 40
    or p_contact_email is not null and (char_length(p_contact_email) > 160 or position('@' in p_contact_email) = 0)
    or p_contact_address is not null and char_length(p_contact_address) > 300 then
    raise exception 'Portal contact details are invalid' using errcode = '22023';
  end if;

  update public.portal_settings
  set app_name = btrim(p_app_name),
      app_tagline = btrim(p_app_tagline),
      welcome_title = btrim(p_welcome_title),
      welcome_message = btrim(p_welcome_message),
      contact_phone = nullif(btrim(coalesce(p_contact_phone, '')), ''),
      contact_email = nullif(btrim(coalesce(p_contact_email, '')), ''),
      contact_address = nullif(btrim(coalesce(p_contact_address, '')), ''),
      updated_by = auth.uid(),
      updated_at = now()
  where singleton = true
  returning * into saved;

  return saved;
end;
$$;

revoke all on function public.update_portal_settings(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_portal_settings(text, text, text, text, text, text, text) to authenticated;

comment on table public.portal_settings is 'Public-facing portal name, welcome copy, and contact details editable only by authorized administrators through update_portal_settings.';
