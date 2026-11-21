-- Allow any active administrator to publish or archive any welfare partner through a guarded RPC.
create or replace function public.set_welfare_partner_status(
  p_partner_id uuid,
  p_status text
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

  if p_status is null or p_status not in ('draft', 'published', 'archived') then
    raise exception 'invalid welfare partner status' using errcode = '22023';
  end if;

  update public.welfare_partners
  set status = p_status,
      published_at = case
        when p_status = 'published' then coalesce(published_at, now())
        else published_at
      end,
      updated_at = now()
  where id = p_partner_id
  returning * into v_result;

  if not found then
    raise exception 'welfare partner not found' using errcode = 'P0002';
  end if;

  return v_result;
end;
$$;

revoke all on function public.set_welfare_partner_status(uuid, text) from public, anon;
grant execute on function public.set_welfare_partner_status(uuid, text) to authenticated;
