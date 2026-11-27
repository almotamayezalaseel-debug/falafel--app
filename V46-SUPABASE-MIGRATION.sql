-- V46 Deep Repair — additive Supabase migration for Al-Mutamayiz Al-Aseel.
-- Target: EXISTING project https://cvoicturjwrzqnqufjwu.supabase.co
-- Owner access schema as confirmed: owner_access(id,email,password_hash,role,created_at)
-- Owner role value: Arabic text 'مالك'.
-- SAFE: no table, business row, wallet, announcement, order, token, image or column is deleted.
-- This script replaces only named V46 policies/functions; unknown policies/data are preserved.

begin;

create extension if not exists pgcrypto;

-- 1. Owner verification: compare authenticated Auth email to owner_access.email and role.
-- Never select or expose password_hash from the browser.
create or replace function public.v46_is_owner()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.owner_access oa
    where lower(coalesce(oa.email,'')) = lower(coalesce(auth.jwt()->>'email',''))
      and oa.role = 'مالك'
  );
$$;
revoke all on function public.v46_is_owner() from public, anon;
grant execute on function public.v46_is_owner() to authenticated;

-- 2. Protect owner_access. Users may read only their own email/role/ID/date.
-- password_hash remains in the database but is not selectable by anon/authenticated.
alter table public.owner_access enable row level security;
revoke all on table public.owner_access from public, anon, authenticated;
grant select (id,email,role,created_at) on table public.owner_access to authenticated;
-- Explicitly revoke any historical column-level SELECT grant on the password hash.
revoke select (password_hash) on table public.owner_access from public, anon, authenticated;
drop policy if exists v46_owner_access_select_own on public.owner_access;
drop policy if exists v46_owner_access_select_guard on public.owner_access;
create policy v46_owner_access_select_own
on public.owner_access as permissive for select to authenticated
using (
  lower(coalesce(email,'')) = lower(coalesce((select auth.jwt()->>'email'),''))
  and role = 'مالك'
);
create policy v46_owner_access_select_guard
on public.owner_access as restrictive for select to authenticated
using (
  lower(coalesce(email,'')) = lower(coalesce((select auth.jwt()->>'email'),''))
  and role = 'مالك'
);

-- 3. Preserve/reconfirm optional customer email; no password columns are dropped.
alter table public.customers add column if not exists email text;
alter table public.customers alter column email drop not null;
alter table public.customers add column if not exists auth_user_id uuid;

-- 4. Offline owner verifier: only PBKDF2 hash/salt are stored; never the raw local PIN.
create table if not exists public.owner_offline_credentials (
  owner_user_id uuid primary key references auth.users(id) on delete restrict,
  salt text not null,
  verifier text not null,
  iterations integer not null default 180000 check (iterations >= 100000),
  must_change boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.owner_offline_credentials enable row level security;
revoke all on table public.owner_offline_credentials from public, anon;
grant select, insert, update on public.owner_offline_credentials to authenticated;
drop policy if exists v45_owner_offline_credentials_self on public.owner_offline_credentials;
drop policy if exists v46_owner_offline_credentials_self on public.owner_offline_credentials;
create policy v46_owner_offline_credentials_self
on public.owner_offline_credentials as permissive for all to authenticated
using (auth.uid() = owner_user_id and public.v46_is_owner())
with check (auth.uid() = owner_user_id and public.v46_is_owner());
create policy v46_owner_offline_credentials_guard
on public.owner_offline_credentials as restrictive for all to authenticated
using (auth.uid() = owner_user_id and public.v46_is_owner())
with check (auth.uid() = owner_user_id and public.v46_is_owner());

-- 5. Aggregate-only visit analytics, no visitor names/phones/images/device identifiers.
create table if not exists public.v45_traffic_daily (
  traffic_date date not null,
  metric text not null check (metric in ('visit','browse','order')),
  audience text not null check (audience in ('logged','guest','all')),
  amount bigint not null default 0 check (amount >= 0),
  primary key (traffic_date, metric, audience)
);
create table if not exists public.v45_traffic_totals (
  metric text not null check (metric in ('visit','browse','order')),
  audience text not null check (audience in ('logged','guest','all')),
  amount bigint not null default 0 check (amount >= 0),
  primary key (metric, audience)
);
alter table public.v45_traffic_daily enable row level security;
alter table public.v45_traffic_totals enable row level security;
revoke all on public.v45_traffic_daily from public, anon, authenticated;
revoke all on public.v45_traffic_totals from public, anon, authenticated;
create or replace function public.v45_record_traffic(p_metric text, p_audience text default 'all')
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_metric text:=lower(coalesce(p_metric,'')); v_audience text;
begin
 if v_metric not in ('visit','browse','order') then raise exception 'invalid_metric'; end if;
 if v_metric='order' then v_audience:='all';
 elsif auth.uid() is not null then v_audience:='logged'; else v_audience:='guest'; end if;
 insert into public.v45_traffic_daily(traffic_date,metric,audience,amount)
 values(current_date,v_metric,v_audience,1)
 on conflict(traffic_date,metric,audience) do update set amount=public.v45_traffic_daily.amount+1;
 insert into public.v45_traffic_totals(metric,audience,amount)
 values(v_metric,v_audience,1)
 on conflict(metric,audience) do update set amount=public.v45_traffic_totals.amount+1;
 -- Keep all aggregate daily counters. No visitor-level data is stored, and this release does not auto-delete existing data.
 return true;
end; $$;
revoke all on function public.v45_record_traffic(text,text) from public;
grant execute on function public.v45_record_traffic(text,text) to anon,authenticated;
create or replace function public.v45_owner_traffic_report()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare d date:=current_date; w date:=date_trunc('week',now())::date; m date:=date_trunc('month',now())::date; result jsonb;
begin
 if auth.uid() is null or not public.v46_is_owner() then raise exception 'owner_only'; end if;
 select jsonb_build_object(
  'today',(select jsonb_build_object('visits',coalesce(sum(amount) filter(where metric='visit'),0),'logged',coalesce(sum(amount) filter(where metric='visit' and audience='logged'),0),'guest',coalesce(sum(amount) filter(where metric='visit' and audience='guest'),0),'orders',coalesce(sum(amount) filter(where metric='order'),0),'browse',coalesce(sum(amount) filter(where metric='browse'),0),'interactions',coalesce(sum(amount),0)) from public.v45_traffic_daily where traffic_date=d),
  'week',(select jsonb_build_object('visits',coalesce(sum(amount) filter(where metric='visit'),0),'logged',coalesce(sum(amount) filter(where metric='visit' and audience='logged'),0),'guest',coalesce(sum(amount) filter(where metric='visit' and audience='guest'),0),'orders',coalesce(sum(amount) filter(where metric='order'),0),'browse',coalesce(sum(amount) filter(where metric='browse'),0),'interactions',coalesce(sum(amount),0)) from public.v45_traffic_daily where traffic_date>=w and traffic_date<=d),
  'month',(select jsonb_build_object('visits',coalesce(sum(amount) filter(where metric='visit'),0),'logged',coalesce(sum(amount) filter(where metric='visit' and audience='logged'),0),'guest',coalesce(sum(amount) filter(where metric='visit' and audience='guest'),0),'orders',coalesce(sum(amount) filter(where metric='order'),0),'browse',coalesce(sum(amount) filter(where metric='browse'),0),'interactions',coalesce(sum(amount),0)) from public.v45_traffic_daily where traffic_date>=m and traffic_date<=d)
 ) into result;
 return result;
end; $$;
revoke all on function public.v45_owner_traffic_report() from public,anon;
grant execute on function public.v45_owner_traffic_report() to authenticated;

-- 6. FCM token table. Do not delete stale token rows automatically.
create table if not exists public.push_tokens (
 id uuid primary key default gen_random_uuid(),
 user_id uuid null,
 fcm_token text not null,
 device_type text not null default 'web',
 created_at timestamptz not null default now()
);
alter table public.push_tokens add column if not exists user_id uuid null;
alter table public.push_tokens add column if not exists fcm_token text;
alter table public.push_tokens add column if not exists device_type text default 'web';
alter table public.push_tokens add column if not exists created_at timestamptz default now();
-- Do not discard duplicate device tokens automatically. Stop with a clear error so the owner can review them first.
do $$
begin
  if exists (
    select 1 from public.push_tokens
    group by fcm_token having count(*) > 1
  ) then
    raise exception 'V46: duplicate fcm_token values exist in push_tokens. No rows were deleted. Review duplicates manually, then rerun this migration.';
  end if;
end $$;
create unique index if not exists push_tokens_fcm_token_v46_uidx on public.push_tokens(fcm_token);
alter table public.push_tokens enable row level security;
revoke all on table public.push_tokens from public;
revoke all on table public.push_tokens from anon,authenticated;
grant insert on table public.push_tokens to anon,authenticated;
grant select,update on table public.push_tokens to authenticated;
drop policy if exists v46_push_tokens_insert_device on public.push_tokens;
drop policy if exists v46_push_tokens_insert_guard on public.push_tokens;
drop policy if exists v46_push_tokens_select_self on public.push_tokens;
drop policy if exists v46_push_tokens_select_guard on public.push_tokens;
drop policy if exists v46_push_tokens_update_self on public.push_tokens;
drop policy if exists v46_push_tokens_update_guard on public.push_tokens;
create policy v46_push_tokens_insert_device on public.push_tokens as permissive for insert to anon,authenticated
with check (user_id is null or user_id=auth.uid());
create policy v46_push_tokens_insert_guard on public.push_tokens as restrictive for insert to anon,authenticated
with check (user_id is null or user_id=auth.uid());
create policy v46_push_tokens_select_self on public.push_tokens as permissive for select to authenticated
using (user_id=auth.uid() or public.v46_is_owner());
create policy v46_push_tokens_select_guard on public.push_tokens as restrictive for select to authenticated
using (user_id=auth.uid() or public.v46_is_owner());
create policy v46_push_tokens_update_self on public.push_tokens as permissive for update to authenticated
using (user_id=auth.uid() or public.v46_is_owner()) with check (user_id=auth.uid() or public.v46_is_owner());
create policy v46_push_tokens_update_guard on public.push_tokens as restrictive for update to authenticated
using (user_id=auth.uid() or public.v46_is_owner()) with check (user_id=auth.uid() or public.v46_is_owner());

-- 7. External announcements table. Existing announcement data is preserved.
create table if not exists public.external_notifications (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 message text not null,
 image_url text null,
 target text not null default 'all',
 status text not null default 'draft',
 sent_count integer not null default 0,
 created_at timestamptz not null default now(),
 sent_at timestamptz null
);
alter table public.external_notifications add column if not exists title text;
alter table public.external_notifications add column if not exists message text;
alter table public.external_notifications add column if not exists image_url text;
alter table public.external_notifications add column if not exists target text default 'all';
alter table public.external_notifications add column if not exists status text default 'draft';
alter table public.external_notifications add column if not exists sent_count integer default 0;
alter table public.external_notifications add column if not exists created_at timestamptz default now();
alter table public.external_notifications add column if not exists sent_at timestamptz;
alter table public.external_notifications enable row level security;
revoke all on table public.external_notifications from public,anon,authenticated;
grant select,insert,update,delete on public.external_notifications to authenticated;
drop policy if exists v46_external_notifications_owner_all on public.external_notifications;
drop policy if exists v46_external_notifications_owner_guard on public.external_notifications;
create policy v46_external_notifications_owner_all on public.external_notifications as permissive for all to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());
create policy v46_external_notifications_owner_guard on public.external_notifications as restrictive for all to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());

-- 8. Wallets: owner manages; workers read only their own assigned active wallet; public sees active branch wallets only.
create table if not exists public.wallets (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 provider text not null,
 account_number text not null,
 wallet_type text not null default 'general' check(wallet_type in ('general','branch','worker')),
 branch_id uuid null references public.branches(id) on delete restrict,
 worker_id uuid null references public.workers(id) on delete restrict,
 assigned_user_id uuid null,
 is_active boolean not null default true,
 created_by uuid null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.wallets enable row level security;
create index if not exists wallets_assigned_user_v46_idx on public.wallets(assigned_user_id);
create index if not exists wallets_branch_v46_idx on public.wallets(branch_id);
create index if not exists wallets_worker_v46_idx on public.wallets(worker_id);
revoke all on table public.wallets from public,anon,authenticated;
grant select,insert,update,delete on public.wallets to authenticated;
drop policy if exists v46_wallets_owner_all on public.wallets;
drop policy if exists v46_wallets_assigned_user_read on public.wallets;
drop policy if exists v46_wallets_public_branch_read on public.wallets;
drop policy if exists v46_wallets_select_guard on public.wallets;
drop policy if exists v46_wallets_insert_guard on public.wallets;
drop policy if exists v46_wallets_update_guard on public.wallets;
drop policy if exists v46_wallets_delete_guard on public.wallets;
create policy v46_wallets_owner_all on public.wallets as permissive for all to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());
create policy v46_wallets_assigned_user_read on public.wallets as permissive for select to authenticated
using (assigned_user_id=auth.uid() and is_active=true);
create policy v46_wallets_public_branch_read on public.wallets as permissive for select to anon,authenticated
using (wallet_type='branch' and is_active=true);
create policy v46_wallets_select_guard on public.wallets as restrictive for select to anon,authenticated
using (public.v46_is_owner() or (assigned_user_id=auth.uid() and is_active=true) or (wallet_type='branch' and is_active=true));
create policy v46_wallets_insert_guard on public.wallets as restrictive for insert to authenticated
with check (public.v46_is_owner());
create policy v46_wallets_update_guard on public.wallets as restrictive for update to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());
create policy v46_wallets_delete_guard on public.wallets as restrictive for delete to authenticated
using (public.v46_is_owner());

-- 9. Notification settings: only owner reads/changes them.
create table if not exists public.push_notification_settings (
 id text primary key default 'default',
 new_orders_enabled boolean not null default true,
 external_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into public.push_notification_settings(id,new_orders_enabled,external_enabled)
values('default',true,true) on conflict(id) do nothing;
alter table public.push_notification_settings enable row level security;
revoke all on table public.push_notification_settings from public,anon,authenticated;
grant select,insert,update on public.push_notification_settings to authenticated;
drop policy if exists v46_push_settings_owner_all on public.push_notification_settings;
drop policy if exists v46_push_settings_owner_guard on public.push_notification_settings;
create policy v46_push_settings_owner_all on public.push_notification_settings as permissive for all to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());
create policy v46_push_settings_owner_guard on public.push_notification_settings as restrictive for all to authenticated
using (public.v46_is_owner()) with check (public.v46_is_owner());

-- 10. Section editor table: public content read, owner-only content changes. Existing app pages remain intact.
create table if not exists public.owner_section_items_v46 (
 section_key text not null,
 item_key text not null,
 item_type text not null check(item_type in ('text','image','custom','page_order')),
 content_text text not null default '',
 image_url text null,
 is_hidden boolean not null default false,
 sort_order bigint not null default 0,
 updated_at timestamptz not null default now(),
 updated_by uuid null,
 primary key(section_key,item_key)
);
alter table public.owner_section_items_v46 enable row level security;
revoke all on table public.owner_section_items_v46 from public,anon,authenticated;
grant select on public.owner_section_items_v46 to anon,authenticated;
grant insert,update,delete on public.owner_section_items_v46 to authenticated;
drop policy if exists v46_section_content_public_read on public.owner_section_items_v46;
drop policy if exists v46_section_content_owner_write on public.owner_section_items_v46;
drop policy if exists v46_section_content_owner_guard on public.owner_section_items_v46;
drop policy if exists v46_section_content_owner_update_guard on public.owner_section_items_v46;
drop policy if exists v46_section_content_owner_delete_guard on public.owner_section_items_v46;
create policy v46_section_content_public_read on public.owner_section_items_v46 as permissive for select to anon,authenticated using(true);
create policy v46_section_content_owner_write on public.owner_section_items_v46 as permissive for all to authenticated
using(public.v46_is_owner()) with check(public.v46_is_owner());
create policy v46_section_content_owner_guard on public.owner_section_items_v46 as restrictive for insert to authenticated with check(public.v46_is_owner());
create policy v46_section_content_owner_update_guard on public.owner_section_items_v46 as restrictive for update to authenticated using(public.v46_is_owner()) with check(public.v46_is_owner());
create policy v46_section_content_owner_delete_guard on public.owner_section_items_v46 as restrictive for delete to authenticated using(public.v46_is_owner());

-- 11. Storage buckets: image objects public-read; uploads/updates/deletes owner-only.
insert into storage.buckets(id,name,public) values('notifications','notifications',true)
on conflict(id) do update set public=true;
insert into storage.buckets(id,name,public) values('owner-content-v46','owner-content-v46',true)
on conflict(id) do update set public=true;
-- We replace only this release's named policies; other bucket policies are preserved.
drop policy if exists v46_notifications_public_read on storage.objects;
drop policy if exists v46_notifications_owner_insert on storage.objects;
drop policy if exists v46_notifications_owner_update on storage.objects;
drop policy if exists v46_notifications_owner_delete on storage.objects;
drop policy if exists v46_owner_content_public_read on storage.objects;
drop policy if exists v46_owner_content_owner_insert on storage.objects;
drop policy if exists v46_owner_content_owner_update on storage.objects;
drop policy if exists v46_owner_content_owner_delete on storage.objects;
drop policy if exists v46_storage_insert_guard on storage.objects;
drop policy if exists v46_storage_update_guard on storage.objects;
drop policy if exists v46_storage_delete_guard on storage.objects;
create policy v46_notifications_public_read on storage.objects as permissive for select to anon,authenticated using(bucket_id='notifications');
create policy v46_notifications_owner_insert on storage.objects as permissive for insert to authenticated with check(bucket_id='notifications' and public.v46_is_owner());
create policy v46_notifications_owner_update on storage.objects as permissive for update to authenticated using(bucket_id='notifications' and public.v46_is_owner()) with check(bucket_id='notifications' and public.v46_is_owner());
create policy v46_notifications_owner_delete on storage.objects as permissive for delete to authenticated using(bucket_id='notifications' and public.v46_is_owner());
create policy v46_owner_content_public_read on storage.objects as permissive for select to anon,authenticated using(bucket_id='owner-content-v46');
create policy v46_owner_content_owner_insert on storage.objects as permissive for insert to authenticated with check(bucket_id='owner-content-v46' and public.v46_is_owner());
create policy v46_owner_content_owner_update on storage.objects as permissive for update to authenticated using(bucket_id='owner-content-v46' and public.v46_is_owner()) with check(bucket_id='owner-content-v46' and public.v46_is_owner());
create policy v46_owner_content_owner_delete on storage.objects as permissive for delete to authenticated using(bucket_id='owner-content-v46' and public.v46_is_owner());
-- Restrictive guards stop any older broad storage policy from granting writes to these two buckets.
-- Other buckets retain their existing access rules unchanged.
create policy v46_storage_insert_guard on storage.objects as restrictive for insert to anon,authenticated
with check (bucket_id not in ('notifications','owner-content-v46') or (auth.role()='authenticated' and public.v46_is_owner()));
create policy v46_storage_update_guard on storage.objects as restrictive for update to anon,authenticated
using (bucket_id not in ('notifications','owner-content-v46') or (auth.role()='authenticated' and public.v46_is_owner()))
with check (bucket_id not in ('notifications','owner-content-v46') or (auth.role()='authenticated' and public.v46_is_owner()));
create policy v46_storage_delete_guard on storage.objects as restrictive for delete to anon,authenticated
using (bucket_id not in ('notifications','owner-content-v46') or (auth.role()='authenticated' and public.v46_is_owner()));

-- 12. Read-only verification queries. They do not change or remove data.
select t.table_name,
       (c.oid is not null) as table_exists,
       coalesce(c.relrowsecurity,false) as rls_enabled,
       (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=t.table_name) as policy_count
from (values ('owner_access'),('owner_offline_credentials'),('v45_traffic_daily'),('v45_traffic_totals'),('push_tokens'),('external_notifications'),('wallets'),('push_notification_settings'),('owner_section_items_v46')) as t(table_name)
left join pg_class c on c.oid=to_regclass('public.'||t.table_name)
order by t.table_name;

select column_name, privilege_type
from information_schema.column_privileges
where table_schema='public' and table_name='owner_access' and grantee='authenticated'
order by column_name,privilege_type;

select to_regclass('public.customer_password_recovery_requests') as manual_recovery_table_preserved;

commit;
