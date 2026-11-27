-- Preserve separate pools, gyms, vehicle services, and family services within existing welfare categories.
alter table public.welfare_partners add column if not exists subcategory text;
