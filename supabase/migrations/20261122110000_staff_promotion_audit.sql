create table if not exists public.staff_promotion_audit (
  id bigint generated always as identity primary key,
  promotion_id uuid not null references public.staff_promotions(id) on delete cascade,
  actor_id uuid references public.employee_profiles(id) on delete set null,
  action text not null check (action in ('created','updated')),
  changed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists staff_promotion_audit_promotion_created_idx
  on public.staff_promotion_audit (promotion_id, created_at desc);

alter table public.staff_promotion_audit enable row level security;

revoke all on public.staff_promotion_audit from anon, authenticated;
grant select on public.staff_promotion_audit to authenticated;

create policy "Managers read staff promotion audit"
  on public.staff_promotion_audit for select to authenticated
  using (public.is_citizen_madani_admin());

create or replace function public.audit_staff_promotion_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changes jsonb;
  v_actor uuid;
begin
  v_actor := auth.uid();
  if tg_op = 'INSERT' then
    v_changes := jsonb_build_object(
      'title', jsonb_build_object('old', null, 'new', to_jsonb(new.title)),
      'body', jsonb_build_object('old', null, 'new', to_jsonb(new.body)),
      'status', jsonb_build_object('old', null, 'new', to_jsonb(new.status)),
      'starts_at', jsonb_build_object('old', null, 'new', to_jsonb(new.starts_at)),
      'ends_at', jsonb_build_object('old', null, 'new', to_jsonb(new.ends_at)),
      'destination_url', jsonb_build_object('old', null, 'new', to_jsonb(new.destination_url))
    );
    insert into public.staff_promotion_audit (promotion_id, actor_id, action, changed_fields)
    values (new.id, coalesce(v_actor, new.created_by), 'created', v_changes);
    return new;
  end if;

  v_changes := jsonb_strip_nulls(jsonb_build_object(
    'title', case when old.title is distinct from new.title then jsonb_build_object('old', to_jsonb(old.title), 'new', to_jsonb(new.title)) end,
    'body', case when old.body is distinct from new.body then jsonb_build_object('old', to_jsonb(old.body), 'new', to_jsonb(new.body)) end,
    'status', case when old.status is distinct from new.status then jsonb_build_object('old', to_jsonb(old.status), 'new', to_jsonb(new.status)) end,
    'starts_at', case when old.starts_at is distinct from new.starts_at then jsonb_build_object('old', to_jsonb(old.starts_at), 'new', to_jsonb(new.starts_at)) end,
    'ends_at', case when old.ends_at is distinct from new.ends_at then jsonb_build_object('old', to_jsonb(old.ends_at), 'new', to_jsonb(new.ends_at)) end,
    'destination_url', case when old.destination_url is distinct from new.destination_url then jsonb_build_object('old', to_jsonb(old.destination_url), 'new', to_jsonb(new.destination_url)) end,
    'image_url', case when old.image_url is distinct from new.image_url then jsonb_build_object('old', to_jsonb(old.image_url), 'new', to_jsonb(new.image_url)) end,
    'image_path', case when old.image_path is distinct from new.image_path then jsonb_build_object('old', to_jsonb(old.image_path), 'new', to_jsonb(new.image_path)) end
  ));

  if v_changes <> '{}'::jsonb then
    insert into public.staff_promotion_audit (promotion_id, actor_id, action, changed_fields)
    values (new.id, v_actor, 'updated', v_changes);
  end if;
  return new;
end;
$$;

revoke all on function public.audit_staff_promotion_changes() from public, anon, authenticated;

drop trigger if exists staff_promotions_audit_changes on public.staff_promotions;
create trigger staff_promotions_audit_changes
  after insert or update on public.staff_promotions
  for each row execute function public.audit_staff_promotion_changes();

comment on table public.staff_promotion_audit is
  'Manager-only audit trail for promotion creation and content, schedule, image, and publication changes.';
