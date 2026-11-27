-- RLS policies restrict deletion to active welfare managers and administrators.
grant delete on public.welfare_partners to authenticated;
