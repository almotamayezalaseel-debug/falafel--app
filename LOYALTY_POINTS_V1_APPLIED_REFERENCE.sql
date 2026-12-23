begin;

create table if not exists public.loyalty_settings_v1 (
  id boolean primary key default true check (id is true),
  earn_purchase_yer numeric(12,2) not null default 10 check (earn_purchase_yer > 0 and earn_purchase_yer <= 1000000),
  earn_points integer not null default 1 check (earn_points > 0 and earn_points <= 100000),
  redeem_points_step integer not null default 100 check (redeem_points_step > 0 and redeem_points_step <= 1000000),
  redeem_discount_yer numeric(12,2) not null default 100 check (redeem_discount_yer >= 0 and redeem_discount_yer <= 10000000),
  min_redeem_points integer not null default 100 check (min_redeem_points > 0 and min_redeem_points <= 1000000),
  redemption_enabled boolean not null default true,
  contact_phone_primary text not null default '734620405',
  contact_phone_secondary text not null default '779592211',
  contact_email text not null default 'almotamayizalaseel@gmail.com',
  updated_at timestamptz not null default now(),
  updated_by uuid null references auth.users(id) on delete set null
);

insert into public.loyalty_settings_v1(id)
values (true)
on conflict (id) do nothing;

alter table public.loyalty_settings_v1 enable row level security;
revoke all on table public.loyalty_settings_v1 from public, anon, authenticated;

create or replace function public.get_loyalty_settings_v1()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'earn_purchase_yer', s.earn_purchase_yer,
    'earn_points', s.earn_points,
    'redeem_points_step', s.redeem_points_step,
    'redeem_discount_yer', s.redeem_discount_yer,
    'min_redeem_points', s.min_redeem_points,
    'redemption_enabled', s.redemption_enabled,
    'contact_phone_primary', s.contact_phone_primary,
    'contact_phone_secondary', s.contact_phone_secondary,
    'contact_email', s.contact_email,
    'updated_at', s.updated_at
  )
  from public.loyalty_settings_v1 s
  where s.id is true
  limit 1;
$function$;
revoke all on function public.get_loyalty_settings_v1() from public;
grant execute on function public.get_loyalty_settings_v1() to anon, authenticated;

create or replace function public.owner_update_loyalty_settings_v1(
  p_earn_purchase_yer numeric,
  p_earn_points integer,
  p_redeem_points_step integer,
  p_redeem_discount_yer numeric,
  p_min_redeem_points integer,
  p_redemption_enabled boolean,
  p_contact_phone_primary text default '734620405',
  p_contact_phone_secondary text default '779592211',
  p_contact_email text default 'almotamayizalaseel@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_primary text := regexp_replace(coalesce(p_contact_phone_primary,''), '[^0-9+]', '', 'g');
  v_secondary text := regexp_replace(coalesce(p_contact_phone_secondary,''), '[^0-9+]', '', 'g');
  v_email text := lower(btrim(coalesce(p_contact_email,'')));
begin
  perform private.require_owner_access_aal2_v1();
  if p_earn_purchase_yer is null or p_earn_purchase_yer <= 0 or p_earn_purchase_yer > 1000000 then raise exception 'invalid_earn_purchase_yer'; end if;
  if p_earn_points is null or p_earn_points < 1 or p_earn_points > 100000 then raise exception 'invalid_earn_points'; end if;
  if p_redeem_points_step is null or p_redeem_points_step < 1 or p_redeem_points_step > 1000000 then raise exception 'invalid_redeem_points_step'; end if;
  if p_redeem_discount_yer is null or p_redeem_discount_yer < 0 or p_redeem_discount_yer > 10000000 then raise exception 'invalid_redeem_discount_yer'; end if;
  if p_min_redeem_points is null or p_min_redeem_points < p_redeem_points_step or p_min_redeem_points > 1000000 then raise exception 'invalid_min_redeem_points'; end if;
  if p_min_redeem_points % p_redeem_points_step <> 0 then raise exception 'minimum_must_match_redeem_step'; end if;
  if length(v_primary) not between 9 and 16 then raise exception 'invalid_primary_contact_phone'; end if;
  if length(v_secondary) not between 9 and 16 then raise exception 'invalid_secondary_contact_phone'; end if;
  if length(v_email) > 254 or (v_email <> '' and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'invalid_contact_email'; end if;

  insert into public.loyalty_settings_v1(
    id, earn_purchase_yer, earn_points, redeem_points_step,
    redeem_discount_yer, min_redeem_points, redemption_enabled,
    contact_phone_primary, contact_phone_secondary, contact_email,
    updated_at, updated_by
  ) values (
    true, p_earn_purchase_yer, p_earn_points, p_redeem_points_step,
    p_redeem_discount_yer, p_min_redeem_points, coalesce(p_redemption_enabled,false),
    v_primary, v_secondary, v_email, now(), v_uid
  )
  on conflict (id) do update set
    earn_purchase_yer=excluded.earn_purchase_yer,
    earn_points=excluded.earn_points,
    redeem_points_step=excluded.redeem_points_step,
    redeem_discount_yer=excluded.redeem_discount_yer,
    min_redeem_points=excluded.min_redeem_points,
    redemption_enabled=excluded.redemption_enabled,
    contact_phone_primary=excluded.contact_phone_primary,
    contact_phone_secondary=excluded.contact_phone_secondary,
    contact_email=excluded.contact_email,
    updated_at=now(), updated_by=v_uid;

  return public.get_loyalty_settings_v1();
end;
$function$;
revoke all on function public.owner_update_loyalty_settings_v1(numeric,integer,integer,numeric,integer,boolean,text,text,text) from public;
grant execute on function public.owner_update_loyalty_settings_v1(numeric,integer,integer,numeric,integer,boolean,text,text,text) to authenticated;

create or replace function public.request_points_redemption_v53(
  p_points integer,
  p_target_branch_id uuid,
  p_target_worker_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_customer public.customers%rowtype;
  v_branch public.branches%rowtype;
  v_worker public.workers%rowtype;
  v_cfg public.loyalty_settings_v1%rowtype;
  v_reserved integer := 0;
  v_code text;
  v_id uuid;
  v_discount numeric(12,2);
begin
  if v_uid is null then raise exception 'customer_login_required'; end if;
  select * into v_cfg from public.loyalty_settings_v1 where id is true;
  if not found or v_cfg.redemption_enabled is not true then raise exception 'redemption_disabled'; end if;
  if p_points is null or p_points < v_cfg.min_redeem_points or p_points % v_cfg.redeem_points_step <> 0 then
    raise exception 'points_must_match_configured_step';
  end if;
  select * into v_customer from public.customers c
  where c.auth_user_id=v_uid and c.account_status='active'
  for update;
  if not found then raise exception 'customer_profile_not_found_or_inactive'; end if;
  select * into v_branch from public.branches b where b.id=p_target_branch_id and b.is_active is true;
  if not found then raise exception 'active_branch_required'; end if;
  if p_target_worker_id is not null then
    select * into v_worker from public.workers w
    where w.id=p_target_worker_id and w.branch_id=p_target_branch_id and w.active is true;
    if not found then raise exception 'worker_not_active_in_target_branch'; end if;
  end if;
  select coalesce(sum(r.points_redeemed),0)::integer into v_reserved
  from public.points_redemptions r
  where r.customer_id=v_customer.id and r.status in ('pending','approved');
  if coalesce(v_customer.points_balance,0)-v_reserved < p_points then raise exception 'not_enough_available_points'; end if;
  v_discount := ((p_points / v_cfg.redeem_points_step)::numeric * v_cfg.redeem_discount_yer);
  loop
    v_code := 'C' || lpad(floor(random()*1000000)::integer::text,6,'0');
    exit when not exists(select 1 from public.points_redemptions r where r.operation_code=v_code);
  end loop;
  insert into public.points_redemptions(
    customer_id, points_redeemed, status, operation_code,
    discount_value, target_branch_id, target_worker_id
  ) values (
    v_customer.id, p_points, 'pending', v_code,
    v_discount, p_target_branch_id, p_target_worker_id
  ) returning id into v_id;
  return jsonb_build_object(
    'success',true,'redemption_id',v_id,'operation_code',v_code,
    'points_redeemed',p_points,'discount_value',v_discount,
    'status','pending','status_ar','قيد الانتظار',
    'target_branch_id',p_target_branch_id,'target_worker_id',p_target_worker_id
  );
end;
$function$;
revoke all on function public.request_points_redemption_v53(integer,uuid,uuid) from public;
grant execute on function public.request_points_redemption_v53(integer,uuid,uuid) to authenticated;

create or replace function private.notify_customer_points_redemption_v1()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid;
  v_name text;
  v_title text;
  v_body text;
  v_amount numeric(12,2);
begin
  select c.auth_user_id, c.name into v_user_id, v_name
  from public.customers c where c.id = new.customer_id;
  if v_user_id is null then return new; end if;

  if tg_op = 'INSERT' then
    v_title := 'تم استلام طلب استبدال النقاط';
    v_body := 'تم تسجيل طلبك رقم ' || coalesce(new.operation_code,new.id::text) || '. عدد النقاط: ' || new.points_redeemed::text || '. قيمة الخصم/المكافأة: ' || coalesce(new.discount_value,0)::text || ' ريال. الطلب بانتظار مراجعة الإدارة.';
  elsif old.status is distinct from new.status then
    v_amount := coalesce(new.discount_value,0);
    if new.status = 'approved' then
      v_title := 'تم اعتماد طلب النقاط';
      v_body := 'اعتمدت الإدارة طلبك رقم ' || coalesce(new.operation_code,new.id::text) || '. قيمة الخصم/المكافأة ' || v_amount::text || ' ريال. لم يُخصم الرصيد بعد؛ ينتظر تأكيد التسليم.';
    elsif new.status = 'rejected' then
      v_title := 'تعذر اعتماد طلب النقاط';
      v_body := 'تم رفض طلبك رقم ' || coalesce(new.operation_code,new.id::text) || '. لم يتم خصم أي نقاط من رصيدك. تواصل مع الإدارة عند الحاجة.';
    elsif new.status = 'delivered' then
      v_title := 'اكتملت عملية استبدال النقاط';
      v_body := 'تم تأكيد تسليم مكافأتك للطلب ' || coalesce(new.operation_code,new.id::text) || '. رصيدك قبل العملية ' || coalesce(new.balance_before,0)::text || ' وبعدها ' || coalesce(new.balance_after,0)::text || ' نقطة.';
    else
      return new;
    end if;
  else
    return new;
  end if;

  insert into public.notifications(user_id,title,body,created_at)
  values(v_user_id,left(v_title,100),left(v_body,500),now());
  return new;
end;
$function$;
revoke all on function private.notify_customer_points_redemption_v1() from public;

drop trigger if exists customer_points_redemption_notifications_v1 on public.points_redemptions;
create trigger customer_points_redemption_notifications_v1
after insert or update of status on public.points_redemptions
for each row execute function private.notify_customer_points_redemption_v1();

commit;
