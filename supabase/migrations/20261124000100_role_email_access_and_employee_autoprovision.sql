create table if not exists public.role_email_access (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  role text not null check (role in ('vendor','welfare_manager','hospital_management','hospital_president')),
  is_active boolean not null default true,
  booth_number integer,
  category text not null default '',
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_email_access_vendor_fields check (
    (role = 'vendor' and booth_number is not null and booth_number > 0 and length(btrim(category)) > 0)
    or (role <> 'vendor' and booth_number is null and category = '')
  )
);
alter table public.role_email_access alter column created_by set default auth.uid();
alter table public.role_email_access enable row level security;
grant select, insert, update, delete on public.role_email_access to authenticated;
drop policy if exists "Admins manage role email access" on public.role_email_access;
create policy "Admins manage role email access" on public.role_email_access
for all to authenticated using (public.is_citizen_madani_admin()) with check (public.is_citizen_madani_admin());

create or replace function public.sync_role_email_access()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare target_id uuid;
begin
  if tg_op = 'DELETE' then
    select u.id into target_id from auth.users u where lower(u.email) = old.email limit 1;
    if target_id is not null then
      update public.employee_profiles set role = 'employee', is_active = false
      where id = target_id and role = old.role and role <> 'admin';
    end if;
    return old;
  end if;
  select u.id into target_id from auth.users u where lower(u.email) = new.email limit 1;
  if target_id is not null then
    if exists (select 1 from public.employee_profiles p where p.id = target_id and p.role = 'admin') then
      raise exception 'مدیر اصلی را نمی‌توان به نقش دیگری تبدیل کرد';
    end if;
    if new.is_active then
      update public.employee_profiles set role = new.role, is_active = true where id = target_id;
      if not found then
        insert into public.employee_profiles(id,display_name,role,is_active)
        select target_id,coalesce(nullif(u.raw_user_meta_data->>'display_name',''),split_part(u.email,'@',1)),new.role,true
        from auth.users u where u.id=target_id
        on conflict(id) do update set role=excluded.role,is_active=true;
      end if;
      if new.role='vendor' then
        insert into public.vendor_profiles(user_id,shop_name,description,contact_phone,workplace,booth_number,category,updated_at)
        values(target_id,'غرفه '||new.booth_number::text,'','','',new.booth_number,new.category,now())
        on conflict(user_id) do update set booth_number=excluded.booth_number,category=excluded.category,updated_at=now();
      end if;
    else
      update public.employee_profiles set role='employee',is_active=false
      where id=target_id and role=new.role and role<>'admin';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists sync_role_email_access_after_change on public.role_email_access;
create trigger sync_role_email_access_after_change
after insert or update or delete on public.role_email_access
for each row execute function public.sync_role_email_access();

create or replace function public.handle_new_citizen_user()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare access_role text; declare access_active boolean; declare booth integer; declare booth_category text; declare assigned_role text;
begin
  select a.role,a.is_active,a.booth_number,a.category into access_role,access_active,booth,booth_category
  from public.role_email_access a where a.email=lower(new.email) limit 1;
  if access_role is not null then
    if not coalesce(access_active,false) then raise exception 'دسترسی این ایمیل توسط مدیر غیرفعال شده است'; end if;
    assigned_role:=access_role;
  else
    if coalesce(new.raw_user_meta_data->>'account_type','')='vendor' then raise exception 'این ایمیل از طرف مدیر برای غرفه‌داری مجاز نشده است'; end if;
    assigned_role:='employee';
  end if;
  insert into public.employee_profiles(id,display_name,role,is_active)
  values(new.id,coalesce(nullif(new.raw_user_meta_data->>'display_name',''),split_part(new.email,'@',1),'کاربر'),assigned_role,true)
  on conflict(id) do update set role=excluded.role,is_active=true;
  if assigned_role='vendor' then
    insert into public.vendor_profiles(user_id,shop_name,description,contact_phone,workplace,booth_number,category,updated_at)
    values(new.id,'غرفه '||booth::text,'','','',booth,booth_category,now())
    on conflict(user_id) do update set booth_number=excluded.booth_number,category=excluded.category,updated_at=now();
  end if;
  return new;
end;
$function$;

-- Intentionally do not bulk-activate inactive employee accounts.
insert into public.role_email_access(email,role,is_active,booth_number,category)
values('madanirefah@gmail.com','welfare_manager',true,null,'')
on conflict(email) do update set role=excluded.role,is_active=true,booth_number=null,category='',updated_at=now();

revoke all on function public.sync_role_email_access() from public, anon, authenticated;
revoke all on function public.handle_new_citizen_user() from public, anon, authenticated;
revoke all on function public.is_citizen_madani_admin() from public, anon;
grant execute on function public.is_citizen_madani_admin() to authenticated;

revoke all on function public.submit_welfare_manager_registration(text,text,text,text) from public, anon, authenticated;
revoke all on function public.submit_welfare_manager_registration(text,text,text,text,text) from public, anon, authenticated;

drop policy if exists "profile self or admin read" on public.employee_profiles;
create policy "profile self admin or active employee read" on public.employee_profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_citizen_madani_admin() or (role = 'employee' and is_active = true));

drop policy if exists "Vendors manage own products" on public.vendor_products;
drop policy if exists "Active vendors manage own products" on public.vendor_products;
create policy "Active vendors manage own products" on public.vendor_products
for all to authenticated
using (vendor_id = (select auth.uid()) and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='vendor' and p.is_active=true))
with check (vendor_id = (select auth.uid()) and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='vendor' and p.is_active=true));

drop policy if exists "Vendors submit own registration request" on public.vendor_account_reviews;
revoke insert on public.vendor_account_reviews from authenticated;

drop policy if exists "active employees create own requests" on public.exchange_requests;
create policy "active employees create own requests" on public.exchange_requests
for insert to authenticated
with check (employee_id = (select auth.uid()) and exists (select 1 from public.employee_profiles p where p.id=(select auth.uid()) and p.role='employee' and p.is_active=true));

alter table public.employee_profiles drop constraint if exists employee_profiles_role_check;
alter table public.employee_profiles add constraint employee_profiles_role_check
check (role = any (array['employee','admin','hospital_management','hospital_president','welfare_manager','vendor']::text[]));

grant select on table public.role_email_access to service_role;
