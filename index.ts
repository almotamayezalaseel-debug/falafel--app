// Supabase Edge Function: send-notification
// Uses Firebase Cloud Messaging HTTP v1. FCM server credentials are secrets and never go to the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type, x-order-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const PROJECT_ID = 'almotamayezaseel-2361a';
const enc = new TextEncoder();
let cachedGoogleToken: { value: string; expiresAt: number } | null = null;

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function b64url(bytes: Uint8Array) {
  let binary = ''; for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function textB64url(value: string) { return b64url(enc.encode(value)); }
function constantTimeEqual(a: string, b: string) {
  const x=enc.encode(a), y=enc.encode(b); if(x.length!==y.length || !x.length)return false;
  let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;
}
function keyFromPem(pem: string) {
  const clean=pem.replace(/-----BEGIN PRIVATE KEY-----/g,'').replace(/-----END PRIVATE KEY-----/g,'').replace(/\s/g,'');
  const raw=Uint8Array.from(atob(clean),c=>c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8',raw,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
}
async function googleAccessToken() {
  if(cachedGoogleToken && cachedGoogleToken.expiresAt>Date.now()+60_000)return cachedGoogleToken.value;
  const raw=Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
  if(!raw)throw new Error('Firebase server credentials are not configured (FIREBASE_SERVICE_ACCOUNT_JSON).');
  const sa=JSON.parse(raw);
  if(sa.project_id!==PROJECT_ID)throw new Error('Firebase service account project_id does not match the configured Firebase project.');
  const now=Math.floor(Date.now()/1000);
  const header=textB64url(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const claims=textB64url(JSON.stringify({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const unsigned=`${header}.${claims}`;
  const key=await keyFromPem(sa.private_key);
  const signature=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(unsigned)));
  const assertion=`${unsigned}.${b64url(signature)}`;
  const form=new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion});
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:form});
  const body=await response.json().catch(()=>({}));
  if(!response.ok || !body.access_token)throw new Error(`Google OAuth token failed (${response.status}).`);
  cachedGoogleToken={value:body.access_token,expiresAt:Date.now()+Number(body.expires_in||3600)*1000};
  return body.access_token;
}
async function sendFcm(token: string, deviceType: string, payload: {title:string;message:string;image_url?:string|null;url?:string;notification_id?:string;kind?:string}) {
  const access=await googleAccessToken();
  const targetUrl=payload.url||'/?open=offers';
  const notification={title:payload.title,body:payload.message,...(payload.image_url?{image:payload.image_url}:{})};
  const data={title:payload.title,body:payload.message,image_url:payload.image_url||'',url:targetUrl,notification_id:payload.notification_id||'',kind:payload.kind||'external'};
  const message: Record<string,unknown>={token,data};
  if(deviceType==='web'){
    // Data-only Web Push is displayed by firebase-messaging-sw.js; notificationclick routes to offers.
    message.webpush={headers:{Urgency:'high'}};
  } else {
    message.notification=notification;
    message.android={priority:'HIGH',notification:{channel_id:'alaseel_orders',sound:'default',...(payload.image_url?{image:payload.image_url}:{})}};
  }
  const response=await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`,{
    method:'POST',headers:{authorization:`Bearer ${access}`,'content-type':'application/json'},body:JSON.stringify({message}),
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){const code=String(result?.error?.details?.[0]?.errorCode||result?.error?.status||'');return {ok:false,status:response.status,invalid:code==='UNREGISTERED',error:result?.error?.message||'FCM send failed'};}
  return {ok:true,name:result.name};
}

function getPublishableKey(){
  const direct=Deno.env.get('SUPABASE_PUBLISHABLE_KEY')||Deno.env.get('SUPABASE_ANON_KEY');if(direct)return direct;
  try{const obj=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}');return obj.default||Object.values(obj)[0]||'';}catch(_){return '';}
}
function getSecretKey(){
  const direct=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Deno.env.get('SUPABASE_SECRET_KEY');if(direct)return direct;
  try{const obj=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');return obj.default||Object.values(obj)[0]||'';}catch(_){return '';}
}
const SUPABASE_URL=Deno.env.get('SUPABASE_URL')||'';
const PUB_KEY=getPublishableKey();
const SECRET_KEY=getSecretKey();
function adminClient(){if(!SUPABASE_URL||!SECRET_KEY)throw new Error('Missing Supabase server secret key.');return createClient(SUPABASE_URL,SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});}
async function authorizeOwner(request: Request){
  const auth=request.headers.get('authorization')||'';const token=auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token||!PUB_KEY||!SUPABASE_URL)return null;
  const userClient=createClient(SUPABASE_URL,PUB_KEY,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await userClient.auth.getUser(token);if(error||!user?.id)return null;
  const ownerEmail=String(user.email||'').trim().toLowerCase();
  const {data:owner,error:ownerError}=await userClient.from('owner_access').select('id,email,role').eq('email',ownerEmail).eq('role','مالك').maybeSingle();
  if(ownerError||!owner)return null;
  return {user,admin:adminClient()};
}
async function authenticatedUser(request: Request){
  const auth=request.headers.get('authorization')||'';const token=auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token||!PUB_KEY||!SUPABASE_URL)return null;
  const client=createClient(SUPABASE_URL,PUB_KEY,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await client.auth.getUser(token);
  return error||!user?.id?null:user;
}
async function handleTokenRegistration(request: Request, body:any){
  const user=await authenticatedUser(request);if(!user)return reply({ok:false,message:'Authentication required to associate this device with an account.'},401);
  const token=String(body?.token||'');const deviceType=String(body?.device_type||'web');
  if(token.length<50||token.length>8192||!/^[a-z0-9:_-]+$/i.test(token)||!/^[a-z0-9_-]+$/i.test(deviceType))return reply({ok:false,message:'Invalid FCM token or device type.'},400);
  const {error}=await adminClient().from('push_tokens').upsert({user_id:user.id,fcm_token:token,device_type:deviceType},{onConflict:'fcm_token'});
  if(error)throw error;
  return reply({ok:true,message:'Device token associated with the signed-in account.'});
}
async function isEnabled(admin: ReturnType<typeof createClient>, key: 'new_orders_enabled'|'external_enabled'){
  const {data}=await admin.from('push_notification_settings').select(key).eq('id','default').maybeSingle();
  return data?.[key]!==false;
}
async function allTokens(admin: ReturnType<typeof createClient>){
  const rows:any[]=[];let from=0;const size=500;
  while(true){const {data,error}=await admin.from('push_tokens').select('id,user_id,fcm_token,device_type').not('fcm_token','is',null).range(from,from+size-1);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<size)break;from+=size;}
  return rows;
}
async function ownerAuthIds(admin: ReturnType<typeof createClient>){
  const {data:ownerRows,error:ownerError}=await admin.from('owner_access').select('email').eq('role','مالك');
  if(ownerError)throw new Error('Cannot read owner email list: '+ownerError.message);
  const emails=new Set((ownerRows||[]).map((x:any)=>String(x.email||'').trim().toLowerCase()).filter(Boolean));
  if(!emails.size)return new Set<string>();
  const ids=new Set<string>();let page=1;const perPage=1000;
  while(true){
    const {data,error}=await admin.auth.admin.listUsers({page,perPage});
    if(error)throw new Error('Cannot resolve owner Auth user ids: '+error.message);
    const users=data?.users||[];
    for(const u of users)if(u.id&&emails.has(String(u.email||'').trim().toLowerCase()))ids.add(String(u.id));
    if(users.length<perPage)break;page++;
    if(page>100)throw new Error('Auth user list exceeded the safe paging limit.');
  }
  return ids;
}
async function tokensForTarget(admin: ReturnType<typeof createClient>, target: string){
  const tokens=await allTokens(admin);
  if(target==='all')return tokens;
  if(target==='customers'){
    const [ownerIdsResult,workersResult,customersResult]=await Promise.all([
      ownerAuthIds(admin),
      admin.from('workers').select('auth_user_id'),
      admin.from('customers').select('auth_user_id').not('auth_user_id','is',null),
    ]);
    if(workersResult.error)throw workersResult.error;if(customersResult.error)throw customersResult.error;
    const excluded=new Set([...ownerIdsResult,...(workersResult.data||[]).map((x:any)=>String(x.auth_user_id||'')).filter(Boolean)]);
    const customerIds=new Set((customersResult.data||[]).map((x:any)=>String(x.auth_user_id||'')).filter(Boolean));
    return tokens.filter(t=>t.user_id && customerIds.has(String(t.user_id)) && !excluded.has(String(t.user_id)));
  }
  if(target==='recent_7_days'){
    const since=new Date(Date.now()-7*86400000).toISOString();
    let orderRows:any[]=[];
    let q=await admin.from('orders').select('customer_id,user_id,created_at').gte('created_at',since);
    if(!q.error)orderRows=q.data||[];
    else{
      q=await admin.from('orders').select('customer_id,created_at').gte('created_at',since);
      if(!q.error)orderRows=q.data||[];
      else{q=await admin.from('orders').select('user_id,created_at').gte('created_at',since);if(q.error)throw new Error('Cannot resolve recent customer orders: '+q.error.message);orderRows=q.data||[];}
    }
    const ids=[...new Set(orderRows.map(o=>o.customer_id).filter(Boolean).map(String))];
    const direct=[...new Set(orderRows.map(o=>o.user_id).filter(Boolean).map(String))];
    let authIds=new Set(direct);
    if(ids.length){const {data,error}=await admin.from('customers').select('id,auth_user_id').in('id',ids);if(error)throw new Error('Cannot link recent orders to push tokens: '+error.message);for(const c of data||[])if(c.auth_user_id)authIds.add(String(c.auth_user_id));}
    return tokens.filter(t=>t.user_id && authIds.has(String(t.user_id)));
  }
  throw new Error('Unknown announcement target.');
}
async function sendToTokens(admin: ReturnType<typeof createClient>, tokens:any[], payload:any){
  if(!tokens.length)return {sent_count:0,failed_count:0};
  let sent=0,failed=0;const concurrency=8;
  for(let i=0;i<tokens.length;i+=concurrency){
    const batch=tokens.slice(i,i+concurrency);
    const results=await Promise.all(batch.map(async t=>{
      try{return {t,r:await sendFcm(String(t.fcm_token),String(t.device_type||'web'),payload)};}catch(e){return {t,r:{ok:false,error:String(e)}};}
    }));
    for(const x of results){if(x.r.ok)sent++;else failed++;}
  }
  // Preserve all token rows. Invalid tokens are reported but never deleted automatically.
  return {sent_count:sent,failed_count:failed};
}
async function handleOwnerAction(request: Request, body:any){
  const auth=await authorizeOwner(request);if(!auth)return reply({ok:false,message:'Owner authorization required.'},403);
  const {user,admin}=auth;
  if(body.action==='test'){
    const {data,error}=await admin.from('push_tokens').select('id,user_id,fcm_token,device_type').eq('user_id',user.id);
    if(error)throw error;
    const payload={title:String(body.title||'اختبار إشعارات المتميز الأصيل').slice(0,80),message:String(body.message||'هذا إشعار تجريبي من مطعم المتميز الأصيل للفلافل.').slice(0,240),image_url:body.image_url||null,url:body.url||'/?open=offers',kind:'test'};
    const out=await sendToTokens(admin,data||[],payload);const ok=out.sent_count>0;return reply({ok,...out,message:ok?'FCM accepted the test notification.':'No FCM token is registered for this owner device.'},ok?200:409);
  }
  if(body.action!=='send'||!body.notification_id)return reply({ok:false,message:'Invalid action.'},400);
  const {data:row,error}=await admin.from('external_notifications').select('id,title,message,image_url,target,status').eq('id',body.notification_id).single();if(error||!row)return reply({ok:false,message:'Announcement was not found.'},404);
  if(!await isEnabled(admin,'external_enabled'))return reply({ok:false,message:'External notifications are disabled.'},409);
  const tokens=await tokensForTarget(admin,String(row.target||'all'));
  const out=await sendToTokens(admin,tokens,{title:String(row.title).slice(0,80),message:String(row.message).slice(0,240),image_url:row.image_url||null,url:'/?open=offers',notification_id:row.id,kind:'external'});
  if(out.sent_count>0){const {error:updateError}=await admin.from('external_notifications').update({status:'sent',sent_count:out.sent_count,sent_at:new Date().toISOString()}).eq('id',row.id);if(updateError)throw updateError;}
  return reply({ok:out.sent_count>0,...out,message:out.sent_count>0?'FCM accepted the notification sends.':'No registered recipient tokens accepted the notification.'},out.sent_count>0?200:409);
}
async function handleOrderWebhook(request: Request, body:any){
  const secret=Deno.env.get('ORDER_WEBHOOK_SECRET')||'';const supplied=request.headers.get('x-order-webhook-secret')||'';
  if(!secret||!constantTimeEqual(secret,supplied))return reply({ok:false,message:'Invalid webhook signature.'},401);
  const type=String(body?.type||body?.eventType||'INSERT').toUpperCase();const table=String(body?.table||'orders');
  if(table!=='orders'||type!=='INSERT')return reply({ok:true,ignored:true});
  const admin=adminClient();if(!await isEnabled(admin,'new_orders_enabled'))return reply({ok:true,disabled:true});
  const ownerIds=await ownerAuthIds(admin);if(!ownerIds.size)return reply({ok:true,sent_count:0});
  const tokens=await allTokens(admin);const recipient=tokens.filter(t=>t.user_id&&ownerIds.has(String(t.user_id)));
  const rec=body?.record||body?.new||{};const orderNo=String(rec.order_code||rec.order_number||rec.id||'').slice(0,48);
  const out=await sendToTokens(admin,recipient,{title:'طلب جديد',message:orderNo?`تم استلام طلب جديد رقم ${orderNo}`:'تم استلام طلب جديد في المطعم.',url:'/?open=offers',kind:'new_order'});
  return reply({ok:true,...out});
}
Deno.serve(async (request: Request)=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers:CORS});
  if(request.method!=='POST')return reply({ok:false,message:'Method not allowed.'},405);
  try{
    const body=await request.json().catch(()=>null);if(!body)return reply({ok:false,message:'Invalid JSON.'},400);
    if(request.headers.has('x-order-webhook-secret'))return await handleOrderWebhook(request,body);
    if(body.action==='register_token')return await handleTokenRegistration(request,body);
    return await handleOwnerAction(request,body);
  }catch(e){console.error('send-notification error:',e);return reply({ok:false,message:e instanceof Error?e.message:'Unexpected send error.'},500);}
});
