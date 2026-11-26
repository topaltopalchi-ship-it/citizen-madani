-- Secure welfare partner editing with immutable ownership and database audit history.
create table if not exists public.welfare_partner_audit (
  id bigint generated always as identity primary key,
  partner_id uuid not null,
  actor_id uuid not null references public.employee_profiles(id),
  action text not null check (action in ('updated', 'status_changed')),
  changed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.welfare_partner_audit enable row level security;
revoke all privileges on public.welfare_partner_audit from public, anon, authenticated;
grant select on public.welfare_partner_audit to authenticated;

drop policy if exists "Admins read welfare partner history" on public.welfare_partner_audit;
create policy "Admins read welfare partner history"
  on public.welfare_partner_audit for select to authenticated
  using (public.is_citizen_madani_admin());

create or replace function public.audit_welfare_partner_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changes jsonb := '{}'::jsonb;
  v_actor uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    if old.name is distinct from new.name then v_changes := v_changes || jsonb_build_object('name', jsonb_build_object('old', old.name, 'new', new.name)); end if;
    if old.category is distinct from new.category then v_changes := v_changes || jsonb_build_object('category', jsonb_build_object('old', old.category, 'new', new.category)); end if;
    if old.benefit_type is distinct from new.benefit_type then v_changes := v_changes || jsonb_build_object('benefit_type', jsonb_build_object('old', old.benefit_type, 'new', new.benefit_type)); end if;
    if old.description is distinct from new.description then v_changes := v_changes || jsonb_build_object('description', jsonb_build_object('old', old.description, 'new', new.description)); end if;
    if old.discount_percent is distinct from new.discount_percent then v_changes := v_changes || jsonb_build_object('discount_percent', jsonb_build_object('old', old.discount_percent, 'new', new.discount_percent)); end if;
    if old.installment_terms is distinct from new.installment_terms then v_changes := v_changes || jsonb_build_object('installment_terms', jsonb_build_object('old', old.installment_terms, 'new', new.installment_terms)); end if;
    if old.offer_details is distinct from new.offer_details then v_changes := v_changes || jsonb_build_object('offer_details', jsonb_build_object('old', old.offer_details, 'new', new.offer_details)); end if;
    if old.address is distinct from new.address then v_changes := v_changes || jsonb_build_object('address', jsonb_build_object('old', old.address, 'new', new.address)); end if;
    if old.phone is distinct from new.phone then v_changes := v_changes || jsonb_build_object('phone', jsonb_build_object('old', old.phone, 'new', new.phone)); end if;
    if old.website_url is distinct from new.website_url then v_changes := v_changes || jsonb_build_object('website_url', jsonb_build_object('old', old.website_url, 'new', new.website_url)); end if;
    if old.ends_at is distinct from new.ends_at then v_changes := v_changes || jsonb_build_object('ends_at', jsonb_build_object('old', old.ends_at, 'new', new.ends_at)); end if;
    if old.status is distinct from new.status then v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('old', old.status, 'new', new.status)); end if;
    if old.published_at is distinct from new.published_at then v_changes := v_changes || jsonb_build_object('published_at', jsonb_build_object('old', old.published_at, 'new', new.published_at)); end if;
    if v_changes <> '{}'::jsonb then
      insert into public.welfare_partner_audit(partner_id, actor_id, action, changed_fields)
      values (new.id, coalesce(v_actor, new.created_by), case when v_changes ? 'status' then 'status_changed' else 'updated' end, v_changes);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists welfare_partner_audit_trigger on public.welfare_partners;
create trigger welfare_partner_audit_trigger
  after update on public.welfare_partners
  for each row execute function public.audit_welfare_partner_changes();

create or replace function public.update_welfare_partner(
  p_partner_id uuid,
  p_name text,
  p_category text,
  p_benefit_type text,
  p_description text,
  p_discount_percent numeric default null,
  p_installment_terms text default null,
  p_offer_details text default null,
  p_address text default null,
  p_phone text default null,
  p_website_url text default null,
  p_ends_at timestamptz default null
)
returns public.welfare_partners
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result public.welfare_partners;
begin
  if not public.is_citizen_madani_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 160 then
    raise exception 'invalid partner name' using errcode = '22023';
  end if;
  if p_category not in ('sports','shopping','food','health','travel','education','services','other') then
    raise exception 'invalid category' using errcode = '22023';
  end if;
  if p_benefit_type not in ('discount','installment','special_price','other') then
    raise exception 'invalid benefit type' using errcode = '22023';
  end if;
  if p_description is null or char_length(btrim(p_description)) not between 5 and 3000 then
    raise exception 'invalid description' using errcode = '22023';
  end if;
  if p_benefit_type = 'discount' and (p_discount_percent is null or p_discount_percent not between 0 and 100) then
    raise exception 'invalid discount percent' using errcode = '22023';
  end if;
  if p_benefit_type = 'installment' and (p_installment_terms is null or char_length(p_installment_terms) > 1000) then
    raise exception 'invalid installment terms' using errcode = '22023';
  end if;
  if p_website_url is not null and p_website_url !~ '^https?://' then
    raise exception 'invalid website url' using errcode = '22023';
  end if;
  update public.welfare_partners
  set name = btrim(p_name), category = p_category, benefit_type = p_benefit_type,
      description = btrim(p_description), discount_percent = case when p_benefit_type = 'discount' then p_discount_percent else null end,
      installment_terms = case when p_benefit_type = 'installment' then p_installment_terms else null end,
      offer_details = p_offer_details, address = nullif(btrim(p_address), ''),
      phone = nullif(btrim(p_phone), ''), website_url = nullif(btrim(p_website_url), ''),
      ends_at = p_ends_at, updated_at = now()
  where id = p_partner_id
  returning * into v_result;
  if not found then raise exception 'welfare partner not found' using errcode = 'P0002'; end if;
  return v_result;
end;
$$;

revoke all on function public.update_welfare_partner(uuid,text,text,text,text,numeric,text,text,text,text,text,timestamptz) from public, anon;
grant execute on function public.update_welfare_partner(uuid,text,text,text,text,numeric,text,text,text,text,text,timestamptz) to authenticated;
