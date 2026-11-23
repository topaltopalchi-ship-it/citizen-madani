-- Allow the trusted Edge Function service role to process vendor approvals.
-- RLS remains enabled; these grants are not given to anon or authenticated.
grant select, insert, update on table public.vendor_account_reviews to service_role;
grant select, insert, update on table public.vendor_profiles to service_role;
