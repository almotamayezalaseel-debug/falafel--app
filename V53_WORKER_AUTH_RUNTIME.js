/* V53 worker onboarding/login bridge: worker account uses the same public auth page.
   Does not change customer flow when worker invitation fields are blank. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),sb=window.supabaseClientV45,oldCustomerSubmit=window.submitAuth;let workerEnrollmentOpen=false;window.__v53WorkerPortalRequested=false;
 function ensureWorkerFields(){
  if($('v53-worker-enrollment'))return;
  const root=$('tab-auth'); if(!root)return;
  const holder=document.createElement('section');holder.id='v53-worker-enrollment';holder.style.cssText='display:none;margin-top:10px;padding:12px;border:1px solid #64748b;border-radius:12px;background:#07101d';
  holder.innerHTML='<p style="font-size:12px;color:#f5d76e;font-weight:900;margin-bottom:8px">تفعيل حساب العامل (ببيانات الإدارة)</p><input id="v53-worker-code" inputmode="text" autocomplete="off" placeholder="رقم العامل W-000000 أو ع-000000 أو أكثر" style="width:100%;padding:10px;margin:5px 0;background:#020617;color:white;border:1px solid #475569;border-radius:9px"><input id="v53-worker-invite" autocomplete="off" placeholder="رمز التفعيل الذي سلمته الإدارة" style="width:100%;padding:10px;margin:5px 0;background:#020617;color:white;border:1px solid #475569;border-radius:9px"><p style="font-size:10px;color:#cbd5e1;line-height:1.7">هذه البيانات مطلوبة للعامل فقط. رقم العامل يبدأ W- أو ع- ويتبعه 6 خانات أو أكثر. لا تُنشئ حساب عامل من دون سجل ورمز تفعيل صادرين من المالك.</p>';
  const btn=$('btn-mode-register');btn?.insertAdjacentElement('afterend',holder);
  const workerToggle=document.createElement('button');workerToggle.type='button';workerToggle.id='v53-worker-toggle';workerToggle.textContent='أنا عامل — تفعيل حساب العمل';workerToggle.style.cssText='width:100%;margin-top:8px;padding:10px;border:1px solid #64748b;border-radius:10px;background:#17243a;color:#e2e8f0;font-size:12px;font-weight:800';
  btn?.parentElement?.insertAdjacentElement('afterend',workerToggle);
  workerToggle.onclick=()=>{workerEnrollmentOpen=!workerEnrollmentOpen;window.__v53WorkerPortalRequested=workerEnrollmentOpen;holder.style.display=workerEnrollmentOpen?'block':'none';if(workerEnrollmentOpen){if(typeof authMode!=='undefined'&&authMode==='login')$('auth-phone')?.focus();else setAuthMode('register');}};
 }
 function normalizeWorkerPhone(value){let digits=String(value??'').replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[\u06f0-\u06f9]/g,d=>String(d.charCodeAt(0)-0x06f0)).replace(/\D/g,'');if(digits.startsWith('00967'))digits=digits.slice(5);else if(digits.startsWith('967'))digits=digits.slice(3);if(digits.startsWith('0')&&digits.length===10)digits=digits.slice(1);return /^(70|71|73|77|78)\d{7}$/.test(digits)?digits:'';}
 function workerInputs(){return {code:String($('v53-worker-code')?.value||'').trim().toUpperCase(),invite:String($('v53-worker-invite')?.value||'').trim()};}
 function storeWorker(user,worker,session){
  window.__v53WorkerPortalRequested=false;workerEnrollmentOpen=false;
  const cu={name:worker.name||'عامل',email:user.email||'',phone:worker.phone||user.user_metadata?.phone||'',role:'worker',branch_id:worker.branch_id,auth_user_id:user.id,worker_id:worker.id,worker_code:worker.worker_code||'',language:worker.language||'ar',profilePic:''};
  try{localStorage.setItem('almutamayiz_user_v9',JSON.stringify(cu));sessionStorage.setItem('almutamayiz_auth_session_v32',JSON.stringify(session));}catch(_){ }
  window.currentUser=cu;try{currentUser=cu;}catch(_){}
  $('auth-pass').value='';$('auth-pass-confirm').value='';
  window.applyUserSession?.();window.switchTab?.('menu');
 }
 async function claim(user,phone,session){
  const {code,invite}=workerInputs();if(!code||!invite)throw new Error('أدخل رقم العامل ورمز التفعيل الصادرين من الإدارة.');
  if(!session?.access_token)throw new Error('يلزم إكمال جلسة Auth قبل تفعيل سجل العامل.');
  const result=await sb.functions.invoke('v54-customer-phone-auth',{
   body:{action:'worker_claim',phone,workerCode:code,enrollmentCode:invite},
   headers:{Authorization:`Bearer ${session.access_token}`}
  });
  if(result.error||!result.data?.success||result.data.worker?.id===undefined)throw new Error(result.data?.message||result.error?.message||'لم يؤكد الخادم تفعيل حساب العامل.');
  storeWorker(user,result.data.worker,session);return result.data.worker;
 }
 const oldMode=window.setAuthMode;
 window.setAuthMode=function(mode){oldMode?.(mode);ensureWorkerFields();const toggle=$('v53-worker-toggle');if(toggle)toggle.textContent=mode==='login'?'أنا عامل — دخول العامل':'أنا عامل — تفعيل حساب العمل';const box=$('v53-worker-enrollment');if(box)box.style.display=(mode==='register'&&workerEnrollmentOpen)?'block':'none';};
 window.submitAuth=async function(){
  const mode=(typeof authMode!=='undefined'&&authMode==='register')?'register':'login';
  const email=String($('v45-customer-email')?.value||'').trim().toLowerCase(),phone=normalizeWorkerPhone($('auth-phone')?.value||''),name=String($('auth-name')?.value||'').trim(),password=String($('auth-pass')?.value||''),confirmPass=String($('auth-pass-confirm')?.value||''),w=workerInputs();
  if(!sb?.auth||!navigator.onLine){alert('يلزم اتصال بالإنترنت لدخول العامل أو تفعيل حسابه.');return;}
  if(!phone){alert('أدخل رقم الهاتف اليمني الصحيح.');return;}
  if(password.length<8){alert('كلمة المرور يجب ألا تقل عن 8 أحرف.');return;}
  const isWorkerRegister=mode==='register'&&(w.code||w.invite);
  if(mode==='register'&&workerEnrollmentOpen&&!isWorkerRegister){alert('أدخل رقم العامل ورمز التفعيل اللذين سلّمتهما لك الإدارة.');return;}
  if(mode==='register'&&!workerEnrollmentOpen&&!isWorkerRegister){return oldCustomerSubmit?.();}
  if(mode==='login'&&workerEnrollmentOpen&&!w.code&&!w.invite){
   const button=document.querySelector('#tab-auth button[onclick="submitAuth()"]');if(button){button.disabled=true;button.textContent='جارٍ التحقق…';}
   try{
    const {data,error}=await sb.functions.invoke('v54-customer-phone-auth',{body:{action:'worker_login',phone,password}});
    if(error||!data?.success||!data?.session||!data?.worker)throw new Error(data?.message||error?.message||'تعذر دخول العامل.');
    const adopted=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
    if(adopted.error||!adopted.data?.user||adopted.data.user.id===undefined)throw new Error('لم يستطع التطبيق اعتماد جلسة العامل.');
    storeWorker(adopted.data.user,data.worker,adopted.data.session);
    $('auth-pass').value='';alert('تم دخول العامل بنجاح.');
   }catch(e){console.warn('V54 worker phone login:',e);alert(e.message||'تعذر دخول العامل. لم نعلن نجاحًا.');}
   finally{if(button){button.disabled=false;button.textContent='دخول / متابعة';}}
   return;
  }
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){alert('لإنشاء أو تفعيل حساب العامل، أدخل بريدًا صالحًا لهذا الحساب.');return;}
  if(mode==='register'){
   if(!name||password!==confirmPass){alert('أدخل الاسم وأكد كلمة المرور.');return;}
   if(!w.code||!w.invite){alert('أدخل رقم العامل ورمز التفعيل.');return;}
   if(!extra21HasConsent()){showPrivacyPolicyV21();alert('الموافقة على الخصوصية والشروط مطلوبة.');return;}
  }
  const button=document.querySelector('#tab-auth button[onclick="submitAuth()"]');if(button){button.disabled=true;button.textContent='جارٍ التحقق…';}
  try{
   let auth;
   if(mode==='register'){
    const res=await sb.auth.signUp({email,password,options:{data:{name,full_name:name,phone},emailRedirectTo:location.origin+location.pathname}});
    if(res.error)throw res.error;auth=res.data;
    if(!auth?.session){alert('تم إنشاء حساب العامل في Auth لكن لم تصدر جلسة بعد. أكّد البريد، ثم ارجع إلى دخول واستخدم الهاتف وكلمة المرور ورقم العامل ورمز التفعيل.');return;}
    await claim(auth.user,phone,auth.session);
    alert('تم تفعيل حساب العامل وربطه بالفرع بنجاح.');
   }else{
    const res=await sb.auth.signInWithPassword({email,password});if(res.error)throw res.error;auth=res.data;
    const owner=await sb.rpc('is_app_owner');if(owner.error)throw owner.error;if(owner.data===true){await sb.auth.signOut();throw new Error('حساب المالك يستخدم بوابة المالك الخاصة.');}
    const {data:worker,error}=await sb.from('workers').select('id,name,phone,branch_id,active,auth_user_id,worker_code,language,must_change_password').eq('auth_user_id',auth.user.id).maybeSingle();if(error)throw error;
    if(worker){if(!worker.active){await sb.auth.signOut();throw new Error('حساب العامل موقوف من الإدارة.');}
      if(w.code&&w.invite){throw new Error('هذا الحساب مربوط بعامل بالفعل؛ لا تستخدم رمز تفعيل جديد.');}
      storeWorker(auth.user,worker,auth.session);alert('تم دخول العامل بنجاح.');
    }else if(w.code&&w.invite){await claim(auth.user,phone,auth.session);alert('تم تفعيل حساب العامل وربطه بالفرع.');}
    else {await sb.auth.signOut();throw new Error('الحساب غير مربوط بسجل عامل. راجع المالك.');}
   }
  }catch(e){console.warn('V53 worker auth:',e);alert(e.message||'تعذر تفعيل/دخول العامل.');}
  finally{if(button){button.disabled=false;button.textContent='دخول / متابعة';}}
 };
 window.addEventListener('DOMContentLoaded',ensureWorkerFields);window.addEventListener('load',ensureWorkerFields);
})();
