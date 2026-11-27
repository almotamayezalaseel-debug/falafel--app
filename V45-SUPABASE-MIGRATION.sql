-- Owner authorization helper aligned with the actual owner_access schema:
-- id, email, password_hash, role, created_at; role value is exactly Arabic "مالك".
-- The helper reads only email/role and never exposes password_hash to the browser.
CREATE OR REPLACE FUNCTION public.v46_is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.owner_access oa
    WHERE lower(coalesce(oa.email,'')) = lower(coalesce(auth.jwt()->>'email',''))
      AND oa.role = 'مالك'
  );
$$;
REVOKE ALL ON FUNCTION public.v46_is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.v46_is_owner() TO authenticated;

-- Let an authenticated user read only their own owner's non-secret columns.
ALTER TABLE public.owner_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.owner_access FROM PUBLIC, anon, authenticated;
GRANT SELECT (id,email,role,created_at) ON TABLE public.owner_access TO authenticated;
REVOKE SELECT (password_hash) ON TABLE public.owner_access FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS v46_owner_access_select_own ON public.owner_access;
DROP POLICY IF EXISTS v46_owner_access_select_guard ON public.owner_access;
CREATE POLICY v46_owner_access_select_own
ON public.owner_access AS PERMISSIVE FOR SELECT TO authenticated
USING (lower(coalesce(email,'')) = lower(coalesce((select auth.jwt()->>'email'),'')) AND role='مالك');
CREATE POLICY v46_owner_access_select_guard
ON public.owner_access AS RESTRICTIVE FOR SELECT TO authenticated
USING (lower(coalesce(email,'')) = lower(coalesce((select auth.jwt()->>'email'),'')) AND role='مالك');

-- V45 preparation for the EXISTING Supabase project.
-- Review before running. Does not create a new Supabase project.
-- Does not rename or delete existing tables, columns, functions, or rows.

-- 1) Customer email stays optional (NULL/empty accepted); auth_user_id is preserved.
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.customers ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS auth_user_id uuid;

-- 2) Local/offline owner-password verifier: only PBKDF2 salt/hash are stored, never the password.
CREATE TABLE IF NOT EXISTS public.owner_offline_credentials (
  owner_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  salt text NOT NULL,
  verifier text NOT NULL,
  iterations integer NOT NULL DEFAULT 180000 CHECK (iterations >= 100000),
  must_change boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.owner_offline_credentials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS v45_owner_offline_credentials_self ON public.owner_offline_credentials;
CREATE POLICY v45_owner_offline_credentials_self
ON public.owner_offline_credentials
FOR ALL TO authenticated
USING (
  auth.uid() = owner_user_id
  AND public.v46_is_owner()
)
WITH CHECK (
  auth.uid() = owner_user_id
  AND public.v46_is_owner()
);
GRANT SELECT, INSERT, UPDATE ON public.owner_offline_credentials TO authenticated;

-- 3) Aggregate-only analytics. Keep all daily aggregate rows; no automatic deletion.
CREATE TABLE IF NOT EXISTS public.v45_traffic_daily (
  traffic_date date NOT NULL,
  metric text NOT NULL CHECK (metric IN ('visit','browse','order')),
  audience text NOT NULL CHECK (audience IN ('logged','guest','all')),
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  PRIMARY KEY (traffic_date, metric, audience)
);
CREATE TABLE IF NOT EXISTS public.v45_traffic_totals (
  metric text NOT NULL CHECK (metric IN ('visit','browse','order')),
  audience text NOT NULL CHECK (audience IN ('logged','guest','all')),
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  PRIMARY KEY (metric, audience)
);
ALTER TABLE public.v45_traffic_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.v45_traffic_totals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.v45_traffic_daily FROM anon, authenticated;
REVOKE ALL ON public.v45_traffic_totals FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.v45_record_traffic(p_metric text, p_audience text DEFAULT 'all')
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_metric text := lower(coalesce(p_metric,''));
  v_audience text;
BEGIN
  IF v_metric NOT IN ('visit','browse','order') THEN
    RAISE EXCEPTION 'invalid_metric';
  END IF;
  IF v_metric = 'order' THEN
    v_audience := 'all';
  ELSIF auth.uid() IS NOT NULL THEN
    v_audience := 'logged';
  ELSE
    v_audience := 'guest';
  END IF;
  INSERT INTO public.v45_traffic_daily(traffic_date,metric,audience,amount)
  VALUES (current_date,v_metric,v_audience,1)
  ON CONFLICT (traffic_date,metric,audience)
  DO UPDATE SET amount = public.v45_traffic_daily.amount + 1;
  INSERT INTO public.v45_traffic_totals(metric,audience,amount)
  VALUES (v_metric,v_audience,1)
  ON CONFLICT (metric,audience)
  DO UPDATE SET amount = public.v45_traffic_totals.amount + 1;
  -- Keep aggregate daily counters in this release; do not auto-delete historical data.
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.v45_record_traffic(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v45_record_traffic(text,text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.v45_owner_traffic_report()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  d date := current_date;
  w date := date_trunc('week', now())::date;
  m date := date_trunc('month', now())::date;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.v46_is_owner() THEN
    RAISE EXCEPTION 'owner_only';
  END IF;
  SELECT jsonb_build_object(
    'today', (SELECT jsonb_build_object(
      'visits',coalesce(sum(amount) FILTER (WHERE metric='visit'),0),
      'logged',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='logged'),0),
      'guest',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='guest'),0),
      'orders',coalesce(sum(amount) FILTER (WHERE metric='order'),0),
      'browse',coalesce(sum(amount) FILTER (WHERE metric='browse'),0),
      'interactions',coalesce(sum(amount),0)
    ) FROM public.v45_traffic_daily WHERE traffic_date=d),
    'week', (SELECT jsonb_build_object(
      'visits',coalesce(sum(amount) FILTER (WHERE metric='visit'),0),
      'logged',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='logged'),0),
      'guest',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='guest'),0),
      'orders',coalesce(sum(amount) FILTER (WHERE metric='order'),0),
      'browse',coalesce(sum(amount) FILTER (WHERE metric='browse'),0),
      'interactions',coalesce(sum(amount),0)
    ) FROM public.v45_traffic_daily WHERE traffic_date>=w AND traffic_date<=d),
    'month', (SELECT jsonb_build_object(
      'visits',coalesce(sum(amount) FILTER (WHERE metric='visit'),0),
      'logged',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='logged'),0),
      'guest',coalesce(sum(amount) FILTER (WHERE metric='visit' AND audience='guest'),0),
      'orders',coalesce(sum(amount) FILTER (WHERE metric='order'),0),
      'browse',coalesce(sum(amount) FILTER (WHERE metric='browse'),0),
      'interactions',coalesce(sum(amount),0)
    ) FROM public.v45_traffic_daily WHERE traffic_date>=m AND traffic_date<=d)
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.v45_owner_traffic_report() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.v45_owner_traffic_report() TO authenticated;

-- 4) Safely link an email Auth user to a phone customer only after the existing
-- customer password RPC confirms the same phone/password pair. No password is stored.
CREATE OR REPLACE FUNCTION public.v45_link_customer_auth(p_phone text, p_password text, p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_login jsonb;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_email IS NULL OR length(trim(p_email)) = 0 THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid AND lower(coalesce(u.email,'')) = lower(trim(p_email))) THEN
    RETURN false;
  END IF;
  IF trim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RETURN false;
  END IF;
  v_login := to_jsonb(public.login_customer_v21(p_phone,p_password));
  IF coalesce(v_login->>'ok','false') <> 'true' THEN
    RETURN false;
  END IF;
  UPDATE public.customers
  SET auth_user_id = v_uid, email = lower(trim(p_email)), updated_at = now()
  WHERE phone = trim(p_phone)
    AND (auth_user_id IS NULL OR auth_user_id = v_uid);
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.v45_link_customer_auth(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.v45_link_customer_auth(text,text,text) TO authenticated;

-- 5) Non-enumerating recovery pre-check: returns one boolean, never the stored address.
CREATE OR REPLACE FUNCTION public.v45_customer_email_recovery_check(p_customer_code text, p_phone text, p_email text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.customers c
    JOIN auth.users u ON u.id = c.auth_user_id
    WHERE c.customer_code = trim(p_customer_code)
      AND c.phone = trim(p_phone)
      AND c.auth_user_id IS NOT NULL
      AND lower(coalesce(c.email,'')) = lower(trim(p_email))
      AND lower(coalesce(u.email,'')) = lower(trim(p_email))
  );
$$;
REVOKE ALL ON FUNCTION public.v45_customer_email_recovery_check(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v45_customer_email_recovery_check(text,text,text) TO anon, authenticated;


-- 6) A customer can read only the public-safe fields of their own profile after Auth login.
-- No password, password hash, salt, or private administrative fields are returned.
CREATE OR REPLACE FUNCTION public.v45_get_customer_profile()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'phone', c.phone,
    'points_balance', c.points_balance,
    'lifetime_orders', c.lifetime_orders,
    'discount_count', c.discount_count,
    'account_status', c.account_status,
    'customer_code', c.customer_code,
    'email', c.email,
    'auth_user_id', c.auth_user_id,
    'language', c.language
  )
  FROM public.customers c
  WHERE c.auth_user_id = auth.uid()
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.v45_get_customer_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.v45_get_customer_profile() TO authenticated;

-- 7) Read-only inspection: check for any legacy password-named columns.
-- Do NOT drop hash/salt fields until existing login_customer_v21 and register_customer_v21
-- definitions have been reviewed for dependencies. V45 does not write a cloud password.
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='public' AND table_name='customers'
  AND column_name ILIKE '%pass%'
ORDER BY ordinal_position;

-- 8) Read-only final audit. Run after reviewing sections 1-7.
-- It reports target table existence, RLS status and policy counts without altering anything.
WITH target_tables(table_name) AS (
  VALUES
    ('customers'), ('orders'), ('menu_items'), ('menu'), ('owner_access'),
    ('customer_password_recovery_requests'), ('points_redemptions'),
    ('menu_addons_paid'), ('branches'), ('workers'),
    ('owner_offline_credentials'), ('v45_traffic_daily'), ('v45_traffic_totals')
)
SELECT
  t.table_name,
  (c.oid IS NOT NULL) AS exists,
  coalesce(c.relrowsecurity, false) AS rls_enabled,
  (SELECT count(*) FROM pg_policies p
   WHERE p.schemaname='public' AND p.tablename=t.table_name) AS policy_count
FROM target_tables t
LEFT JOIN pg_class c ON c.oid = to_regclass('public.' || t.table_name)
ORDER BY t.table_name;

-- Confirm email and Auth-link columns exist once each in the customers table.
SELECT
  (SELECT count(*) FROM information_schema.columns
   WHERE table_schema='public' AND table_name='customers' AND column_name='email') AS email_column_count,
  (SELECT count(*) FROM information_schema.columns
   WHERE table_schema='public' AND table_name='customers' AND column_name='auth_user_id') AS auth_user_id_column_count,
  (SELECT bool_or(is_nullable='YES') FROM information_schema.columns
   WHERE table_schema='public' AND table_name='customers' AND column_name='email') AS email_is_nullable;

-- Confirm the manual owner-recovery table remains present; this script does not alter it.
SELECT to_regclass('public.customer_password_recovery_requests') AS manual_recovery_table;
