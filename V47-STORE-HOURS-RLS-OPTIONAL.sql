-- V47 optional, narrowly scoped Supabase RLS policies for store hours.
-- No table/column changes. No business records are deleted.
-- Run manually in Supabase SQL Editor only if cross-device store-hours sync is required.

begin;

-- Remove only earlier copies of these V47-specific policies so this file can be re-run.
drop policy if exists "v47_public_read_store_hours_keys" on public.app_settings;
drop policy if exists "v47_owner_insert_store_hours_keys" on public.app_settings;
drop policy if exists "v47_owner_update_store_hours_keys" on public.app_settings;
drop policy if exists "v47_owner_delete_store_hours_keys" on public.app_settings;

-- Public app users may read only the three store-status keys used by V47.
grant select on table public.app_settings to anon, authenticated;
create policy "v47_public_read_store_hours_keys"
  on public.app_settings
  for select
  to anon, authenticated
  using (key in ('restaurant_hours_config','restaurant_hours_mode','restaurant_status'));

-- Only the authenticated owner account listed in owner_access with role "مالك"
-- may insert/update/delete these three keys. All other app_settings rows remain outside these policies.
grant insert, update, delete on table public.app_settings to authenticated;
create policy "v47_owner_insert_store_hours_keys"
  on public.app_settings
  for insert
  to authenticated
  with check (
    key in ('restaurant_hours_config','restaurant_hours_mode','restaurant_status')
    and exists (
      select 1 from public.owner_access oa
      where lower(oa.email) = lower(coalesce(auth.jwt()->>'email',''))
        and oa.role = 'مالك'
    )
  );

create policy "v47_owner_update_store_hours_keys"
  on public.app_settings
  for update
  to authenticated
  using (
    key in ('restaurant_hours_config','restaurant_hours_mode','restaurant_status')
    and exists (
      select 1 from public.owner_access oa
      where lower(oa.email) = lower(coalesce(auth.jwt()->>'email',''))
        and oa.role = 'مالك'
    )
  )
  with check (
    key in ('restaurant_hours_config','restaurant_hours_mode','restaurant_status')
    and exists (
      select 1 from public.owner_access oa
      where lower(oa.email) = lower(coalesce(auth.jwt()->>'email',''))
        and oa.role = 'مالك'
    )
  );

create policy "v47_owner_delete_store_hours_keys"
  on public.app_settings
  for delete
  to authenticated
  using (
    key = 'restaurant_hours_config'
    and exists (
      select 1 from public.owner_access oa
      where lower(oa.email) = lower(coalesce(auth.jwt()->>'email',''))
        and oa.role = 'مالك'
    )
  );

commit;
