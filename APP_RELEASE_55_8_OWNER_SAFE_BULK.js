/* Release 55.8.0 — safe owner bulk actions.
 * Adds reversible group actions only where the current schema supports them.
 * No bulk hard-delete and no changes to cloud schema.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_55_8_OWNER_SAFE_BULK__) return;
  root.__ASEEL_55_8_OWNER_SAFE_BULK__ = true;
  const $ = id => doc.getElementById(id);
  const selectedWorkers = new Set();
  let workerBusy = false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const workerRows = () => Array.isArray(root.v24Workers) ? root.v24Workers : [];

  function workerStatus(message, isError = false) {
    const host = $('v24-workers-list');
    let status = $('v58-worker-bulk-status');
    if (!status && host?.parentElement) {
      status = doc.createElement('p'); status.id = 'v58-worker-bulk-status';
      status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
      host.insertAdjacentElement('beforebegin', status);
    }
    if (status) {
      status.textContent = message;
      status.style.cssText = `font-size:11px;line-height:1.8;padding:8px 10px;border-radius:10px;background:${isError?'#451a1a':'#102a22'};color:${isError?'#fecaca':'#bbf7d0'};margin:7px 0`;
    }
  }

  function readWorkerId(card) {
    const edit = card.querySelector('button[onclick*="v24EditWorker"]');
    const match = String(edit?.getAttribute('onclick') || '').match(/v24EditWorker\(['"]([^'"]+)['"]\)/);
    return match?.[1] || '';
  }

  async function setSelectedWorkersActive(nextActive) {
    if (workerBusy) return;
    if (typeof root.ownerGuard === 'function' && !root.ownerGuard()) return;
    const ids = [...selectedWorkers];
    const rows = workerRows().filter(row => ids.includes(String(row.id)));
    if (!rows.length) { workerStatus('حدد عاملاً واحداً على الأقل.', true); return; }
    const eligible = rows.filter(row => nextActive ? (!row.active && !!row.auth_user_id) : !!row.active);
    const skipped = rows.length - eligible.length;
    if (!eligible.length) {
      workerStatus(nextActive ? 'لا يمكن تفعيل سجل عامل قبل ربط حساب الدخول وتفعيله.' : 'كل العمال المحددين متوقفون بالفعل.');
      return;
    }
    const action = nextActive ? 'إعادة تفعيل' : 'إيقاف';
    if (!root.confirm(`سيتم ${action} ${eligible.length} عاملاً. ستبقى الطلبات والمكافآت والسجلات السابقة محفوظة. متابعة؟`)) return;
    workerBusy = true;
    let success = 0, failed = 0;
    const tool = $('v58-worker-bulk-toolbar');
    tool?.querySelectorAll('button').forEach(button => button.disabled = true);
    try {
      for (const row of eligible) {
        try {
          await root.v24Rest('workers', 'id=eq.' + encodeURIComponent(String(row.id)), {
            method:'PATCH', owner:true,
            json:{active:!!nextActive, updated_at:new Date().toISOString()},
            headers:{Prefer:'return=minimal'}
          });
          success++;
        } catch (error) {
          failed++;
          console.warn('55.8 worker bulk status failed:', row.id, error?.message || error);
        }
      }
      selectedWorkers.clear();
      let refreshed = false;
      try { refreshed = await root.v24RefreshOwnerSection?.('workers') === true; } catch (error) { console.warn('55.8 worker refresh failed:', error); }
      workerStatus(`تم ${action} ${success} عاملاً؛ تعذر ${failed}${skipped ? `، وتُرك ${skipped} سجلاً غير مؤهل دون تغيير` : ''}.${refreshed ? ' تم تحديث القائمة من السحابة.' : ' لم يتأكد تحديث القائمة؛ أعد التحديث قبل إجراء آخر.'}`, failed > 0 || !refreshed);
    } finally {
      workerBusy = false;
      tool?.querySelectorAll('button').forEach(button => button.disabled = false);
      decorateWorkers();
    }
  }

  function decorateWorkers() {
    const host = $('v24-workers-list');
    if (!host) return;
    let toolbar = $('v58-worker-bulk-toolbar');
    if (!toolbar) {
      toolbar = doc.createElement('div'); toolbar.id = 'v58-worker-bulk-toolbar'; toolbar.dir = 'rtl';
      toolbar.style.cssText = 'display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:10px;margin:8px 0;border:1px solid #b88b2c;border-radius:12px;background:#111f32;color:#f8e7af';
      toolbar.innerHTML = '<b style="width:100%;font-size:12px">تحديد العاملين — إجراءات آمنة</b><button type="button" data-v58-select-all>تحديد الكل</button><button type="button" data-v58-clear>إلغاء التحديد</button><button type="button" data-v58-enable>تفعيل المحدد</button><button type="button" data-v58-disable>إيقاف المحدد</button><small data-v58-count style="width:100%;font-size:10px;color:#cbd5e1">0 محدد</small><small style="width:100%;font-size:10px;color:#aebdce;line-height:1.8">التحديد الجماعي لا يحذف السجلات. لا يمكن تفعيل عامل قبل ربط حساب دخوله؛ الحذف الفردي يتحول إلى إيقاف عند وجود سجل سابق مرتبط.</small>';
      toolbar.querySelectorAll('button').forEach(button => {
        button.style.cssText = 'padding:8px 10px;border-radius:9px;background:#263a52;color:#fff;font-size:11px;font-weight:900';
      });
      toolbar.querySelector('[data-v58-select-all]').onclick = () => {
        host.querySelectorAll('[data-v58-worker-select]').forEach(input => { input.checked = true; selectedWorkers.add(input.value); });
        updateCount();
      };
      toolbar.querySelector('[data-v58-clear]').onclick = () => {
        selectedWorkers.clear(); host.querySelectorAll('[data-v58-worker-select]').forEach(input => input.checked = false); updateCount();
      };
      toolbar.querySelector('[data-v58-enable]').onclick = () => setSelectedWorkersActive(true);
      toolbar.querySelector('[data-v58-disable]').onclick = () => setSelectedWorkersActive(false);
      host.insertAdjacentElement('beforebegin', toolbar);
    }
    const stillVisible = new Set();
    [...host.children].forEach(card => {
      if (!(card instanceof HTMLElement) || card.tagName === 'P') return;
      const id = readWorkerId(card);
      if (!id) return;
      stillVisible.add(id);
      card.dataset.v58WorkerId = id;
      let input = card.querySelector('[data-v58-worker-select]');
      if (!input) {
        const label = doc.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;gap:7px;padding:4px 0 8px;color:#bfdbfe;font-size:11px;font-weight:800';
        input = doc.createElement('input'); input.type = 'checkbox'; input.dataset.v58WorkerSelect = '1'; input.value = id;
        input.style.cssText = 'width:19px;height:19px;accent-color:#d4af37';
        input.setAttribute('aria-label','تحديد العامل');
        input.addEventListener('change', () => { if (input.checked) selectedWorkers.add(id); else selectedWorkers.delete(id); updateCount(); });
        label.append(input, doc.createTextNode('تحديد العامل'));
        card.insertBefore(label, card.firstChild);
      }
      input.checked = selectedWorkers.has(id);
    });
    for (const id of [...selectedWorkers]) if (!stillVisible.has(id)) selectedWorkers.delete(id);
    updateCount();
  }
  function updateCount() {
    const count = $('v58-worker-bulk-toolbar')?.querySelector('[data-v58-count]');
    if (count) count.textContent = `${selectedWorkers.size} محدد`;
  }

  function installWorkerHooks() {
    const original = root.v24RenderWorkers;
    if (typeof original === 'function' && !original.__aseel558Wrapped) {
      const wrapped = function () { const result = original.apply(this, arguments); root.setTimeout(decorateWorkers, 0); return result; };
      wrapped.__aseel558Wrapped = true;
      root.v24RenderWorkers = wrapped;
    }
    const host = $('v24-workers-list');
    if (host && !host.__aseel558Observer && root.MutationObserver) {
      const observer = new MutationObserver(() => decorateWorkers());
      observer.observe(host, {childList:true,subtree:false});
      host.__aseel558Observer = observer;
    }
    decorateWorkers();
  }

  function installOwnerReviewRefresh() {
    // The review runtime renders cloud rows when the owner dashboard refreshes.
    // Its built-in bulk toolbar lives beside its real Supabase update path.
    const reviewHost = $('p2-review-list');
    if (reviewHost) reviewHost.dataset.aseel558Bulk = 'available';
  }

  function start() {
    installWorkerHooks(); installOwnerReviewRefresh();
    const rootPanel = $('tab-owner-dashboard');
    if (rootPanel && root.MutationObserver && !rootPanel.__aseel558Observer) {
      const observer = new MutationObserver(() => { installWorkerHooks(); installOwnerReviewRefresh(); });
      observer.observe(rootPanel, {childList:true,subtree:true});
      rootPanel.__aseel558Observer = observer;
    }
    doc.addEventListener('v46-owner-ready', () => { installWorkerHooks(); installOwnerReviewRefresh(); });
    doc.addEventListener('aseel:owner-section-refreshed', event => { if (event.detail?.section === 'workers') installWorkerHooks(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, {once:true}); else start();
  root.ASEEL_OWNER_BULK_TOOLS_558 = Object.freeze({version:'55.8.0',refreshWorkers:installWorkerHooks});
})(window, document);
