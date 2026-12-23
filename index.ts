import { createClient } from "npm:@supabase/supabase-js@2.105.0";

const URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const EXPECTED_FIREBASE_PROJECT = "almotamayezalaseel-2361a";
if (!URL || !SERVICE) throw new Error("supabase_server_config_missing");
const db = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
let cachedGoogleToken: { token: string; expiresAt: number } | null = null;

function response(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
function b64url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function decodeB64(value: string): string {
  const compact = String(value || "").replace(/\s+/g, "");
  if (!compact || compact.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) throw new Error("firebase_service_account_invalid_base64");
  try {
    const raw = atob(compact);
    const bytes = Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("firebase_service_account_invalid_base64");
  }
}
function escapeRawJsonLineBreaks(input: string): string {
  let output = "", inside = false, escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inside) {
      if (escaped) { output += ch; escaped = false; continue; }
      if (ch === "\\") { output += ch; escaped = true; continue; }
      if (ch === '"') { inside = false; output += ch; continue; }
      if (ch === "\n" || ch === "\r") { if (ch === "\r" && input[i + 1] === "\n") i++; output += "\\n"; continue; }
      if (ch === "\t") { output += "\\t"; continue; }
      if (ch.charCodeAt(0) < 0x20) { output += " "; continue; }
      output += ch;
    } else {
      if (ch === '"') inside = true;
      output += ch;
    }
  }
  return output;
}
function getServiceAccount(): Record<string, any> {
  const encoded = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_B64") || "";
  let raw = encoded ? decodeB64(encoded) : (Deno.env.get("FIREBASE_SERVICE_ACCOUNT") || Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "");
  raw = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (raw.length >= 2 && raw[0] === "'" && raw[raw.length - 1] === "'") raw = raw.slice(1, -1).trim();
  let account: any;
  try { account = JSON.parse(raw); }
  catch { account = JSON.parse(escapeRawJsonLineBreaks(raw)); }
  if (typeof account === "string") account = JSON.parse(escapeRawJsonLineBreaks(account));
  if (!account || account.type !== "service_account" || !account.client_email || !account.private_key || !account.project_id) throw new Error("firebase_service_account_missing_fields");
  if (account.project_id !== EXPECTED_FIREBASE_PROJECT) throw new Error("firebase_project_id_mismatch");
  account.private_key = String(account.private_key).replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  return account;
}
async function googleAccessToken(account: Record<string, any>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedGoogleToken && cachedGoogleToken.expiresAt > now + 90) return cachedGoogleToken.token;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: account.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const pem = String(account.private_key).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, "");
  const keyBytes = Uint8Array.from(atob(pem), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${b64url(new Uint8Array(signature))}`;
  const tokenResponse = await fetch(account.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const payload = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !payload.access_token) throw new Error("firebase_oauth_token_failed");
  cachedGoogleToken = { token: String(payload.access_token), expiresAt: now + (Number(payload.expires_in) || 3600) };
  return cachedGoogleToken.token;
}
async function getTokens() {
  const result: any[] = [];
  for (let offset = 0; offset < 5000; offset += 1000) {
    const batch = await db.from("push_tokens").select("id,user_id,fcm_token").range(offset, offset + 999);
    if (batch.error) throw new Error("push_tokens_unavailable");
    result.push(...(batch.data || []));
    if ((batch.data || []).length < 1000) break;
  }
  const seen = new Set<string>();
  return result.filter((row) => {
    const token = String(row.fcm_token || "");
    if (!token || seen.has(token)) return false;
    seen.add(token); return true;
  });
}
async function campaignTokens(target: string) {
  if (!['all', 'customers', 'recent_7_days'].includes(target)) throw new Error("invalid_campaign_target");
  let rows = await getTokens();
  if (target === "customers") {
    const customers = await db.from("customers").select("auth_user_id").not("auth_user_id", "is", null).limit(5000);
    if (customers.error) throw new Error("customer_audience_lookup_failed");
    const ids = new Set((customers.data || []).map((row: any) => String(row.auth_user_id || "")));
    rows = rows.filter((row: any) => row.user_id && ids.has(String(row.user_id)));
  } else if (target === "recent_7_days") {
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const orders = await db.from("orders").select("user_id").gte("created_at", since).not("user_id", "is", null).limit(5000);
    if (orders.error) throw new Error("recent_customer_audience_lookup_failed");
    const ids = new Set((orders.data || []).map((row: any) => String(row.user_id || "")));
    rows = rows.filter((row: any) => row.user_id && ids.has(String(row.user_id)));
  }
  return rows;
}
async function sendFcm(rows: any[], campaign: any) {
  if (!rows.length) return { sent: 0, failed: 0, removed: 0 };
  const account = getServiceAccount();
  const accessToken = await googleAccessToken(account);
  let sent = 0, failed = 0, removed = 0;
  const safeUrl = `/?open=campaign&campaign_id=${encodeURIComponent(String(campaign.id))}`;
  for (let offset = 0; offset < rows.length; offset += 15) {
    await Promise.all(rows.slice(offset, offset + 15).map(async (row) => {
      try {
        const data: Record<string, string> = {
          title: String(campaign.title || "المتميز الأصيل").slice(0, 80),
          body: String(campaign.message || "لديك عرض جديد").slice(0, 240),
          url: safeUrl,
          kind: "announcement",
          notification_id: String(campaign.id),
        };
        if (campaign.image_url && /^https:\/\//i.test(String(campaign.image_url))) data.image_url = String(campaign.image_url);
        const result = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { token: row.fcm_token, data, webpush: { headers: { Urgency: "high", TTL: "86400" } } } }),
        });
        if (result.ok) sent++;
        else {
          const detail = await result.text(); failed++;
          if (/UNREGISTERED|registration-token-not-registered|NOT_FOUND/i.test(detail)) {
            const deletion = await db.from("push_tokens").delete().eq("id", row.id);
            if (!deletion.error) removed++;
          }
        }
      } catch { failed++; }
    }));
  }
  return { sent, failed, removed };
}

async function processDueCampaigns() {
  const settings = await db.from("push_notification_settings")
    .select("external_enabled").eq("id", "default").maybeSingle();
  if (settings.error || !settings.data) throw new Error("push_notification_settings_unavailable");
  if (settings.data?.external_enabled === false) {
    return { processed: 0, paused: true, reason: "external_notifications_disabled", results: [] };
  }
  const now = new Date().toISOString();
  // Do not silently retry a campaign whose previous worker disappeared after FCM may have accepted it.
  const staleAt = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const stale = await db.from("external_notifications").update({
    status: "failed",
    dispatch_last_error: "scheduler_worker_interrupted; راجع سجل الإرسال قبل إعادة المحاولة.",
  }).eq("status", "sending").lt("dispatch_started_at", staleAt);
  if (stale.error) throw new Error("stale_campaign_recovery_failed");

  const due = await db.from("external_notifications")
    .select("id,title,message,image_url,target,scheduled_at,dispatch_attempts")
    .eq("status", "scheduled").lte("scheduled_at", now)
    .order("scheduled_at", { ascending: true }).limit(3);
  if (due.error) throw new Error("scheduled_campaign_lookup_failed");

  const results: any[] = [];
  for (const candidate of due.data || []) {
    const claimedAt = new Date().toISOString();
    const attempt = Number(candidate.dispatch_attempts || 0) + 1;
    const claim = await db.from("external_notifications").update({
      status: "sending",
      dispatch_started_at: claimedAt,
      dispatch_attempts: attempt,
      dispatch_last_error: null,
    }).eq("id", candidate.id).eq("status", "scheduled").lte("scheduled_at", now)
      .select("id,title,message,image_url,target,scheduled_at,dispatch_attempts").maybeSingle();
    if (claim.error || !claim.data) continue;

    const campaign = claim.data;
    try {
      const tokens = await campaignTokens(String(campaign.target || "all"));
      if (!tokens.length) throw new Error("no_registered_devices");
      const delivery = await sendFcm(tokens, campaign);
      const status = delivery.sent > 0 ? "sent" : "failed";
      const lastError = delivery.failed > 0 ? `partial_delivery_failed:${delivery.failed}` : null;
      const update = await db.from("external_notifications").update({
        status,
        sent_count: delivery.sent,
        sent_at: delivery.sent > 0 ? new Date().toISOString() : null,
        dispatch_last_error: lastError,
      }).eq("id", campaign.id).eq("status", "sending");
      if (update.error) throw new Error("campaign_delivery_record_update_failed");
      results.push({ id: campaign.id, status, ...delivery });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "delivery_failed";
      await db.from("external_notifications").update({
        status: "failed",
        dispatch_last_error: reason.slice(0, 500),
      }).eq("id", campaign.id).eq("status", "sending");
      results.push({ id: campaign.id, status: "failed", error: reason });
    }
  }
  return { processed: results.length, results };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return response(405, { success: false, error: "method_not_allowed" });
  const apiKey = String(req.headers.get("apikey") || "").trim();
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  // pg_cron calls this server-to-server function using the service key stored in Vault.
  if (apiKey !== SERVICE && bearer !== SERVICE) return response(401, { success: false, error: "scheduler_auth_required" });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "process_scheduled") {
    return response(400, { success: false, error: "unsupported_action" });
  }
  try {
    return response(200, { success: true, ...(await processDueCampaigns()) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "scheduled_dispatch_failed";
    console.error("fcm_scheduler_failed", reason);
    return response(503, { success: false, error: reason });
  }
});
