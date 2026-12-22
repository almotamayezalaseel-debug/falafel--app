/* Al-Mutamayiz Al-Aseel — Phase 3 menu photo variation, 53.28
   Only replaces built-in duplicate placeholders. Owner-uploaded https/data images are preserved. */
(function () {
  'use strict';
  const ROOT = 'assets/menu-v53/';
  const byId = {
    105: 'falafel-sandwich-classic.jpg',
    106: 'falafel-sandwich-handheld.jpg',
    107: 'falafel-sandwich-board.jpg',
    108: 'falafel-plate-green.jpg',
    109: 'falafel-plate-pita.jpg',
    301: '../embedded/48225d8f66a836a4.jpg', 302: '../embedded/57704030fc63e38e.jpg', 303: '../embedded/48225d8f66a836a4.jpg',
    305: '../embedded/48225d8f66a836a4.jpg', 401: '../embedded/57704030fc63e38e.jpg', 402: '../embedded/57704030fc63e38e.jpg', 403: '../embedded/57704030fc63e38e.jpg',
    201: 'falafel-sandwich-handheld.jpg',
    202: 'falafel-sandwich-egg.jpg',
    203: 'falafel-sandwich-egg.jpg',
    204: 'falafel-sandwich-egg.jpg',
    205: 'falafel-sandwich-egg.jpg',
    206: 'potato-sandwich.jpg',
    207: 'potato-sandwich.jpg',
    208: 'falafel-sandwich-board.jpg',
    501: 'potato-fries.jpg', 502: 'potato-fries.jpg',
    503: 'potato-fries.jpg', 504: 'potato-fries.jpg',
    505: 'potato-fries.jpg', 506: 'potato-fries.jpg',
    507: 'potato-fries.jpg', 508: 'potato-fries.jpg',
    509: 'potato-fries.jpg', 510: 'potato-fries.jpg',
    511: 'potato-fries.jpg', 512: 'potato-fries.jpg',
    513: 'potato-fries.jpg', 514: 'potato-fries.jpg', 515: 'potato-fries.jpg',
    604: 'potato-chips.jpg', 605: 'potato-chips.jpg',
    606: 'potato-chips.jpg', 607: 'potato-chips.jpg',
    608: 'falafel-plate-green.jpg', 609: 'falafel-plate-green.jpg',
    610: 'falafel-plate-pita.jpg', 611: 'falafel-plate-green.jpg', 617: '../menu-v54-9/salad.webp'
  };
  const oldBuiltIns = /^assets\/(?:embedded|originals)\//i;
  function mappedItem(item) {
    if (!item || item.id == null) return item;
    const current = String(item.img || '').trim();
    // Preserve images that the owner uploaded or assigned as remote URLs/data URLs.
    if (current && !oldBuiltIns.test(current)) return item;
    let filename = byId[Number(item.id)] || '';
    const name = String(item.name || '').toLowerCase();
    const category = String(item.category || '').toLowerCase();
    if (!filename && /(شاي|شاهي|tea|مشروب|drink)/i.test(name + ' ' + category)) filename = 'tea-glass.jpg';
    if (!filename && /(صوص|كاتشب|ثوميه|ثومية|سحاوق|بسباس|شطة|صلصة|إضافات|اضافه|sauce|addon)/i.test(name + ' ' + category)) filename = 'sauces-set.jpg';
    if (!filename) return item;
    return { ...item, img: filename.startsWith('../') ? 'assets/' + filename.slice(3) : ROOT + filename };
  }
  const original = window.renderProductCards;
  if (typeof original === 'function' && !original.__v53PhotoVariants) {
    const wrapped = function (items) {
      const mapped = Array.isArray(items) ? items.map(mappedItem) : items;
      return original.apply(this, [mapped, ...Array.prototype.slice.call(arguments, 1)]);
    };
    wrapped.__v53PhotoVariants = true;
    window.renderProductCards = wrapped;
    try { renderProductCards = wrapped; } catch (_) {}
  }
  // Show the supplied sauces photograph inside the existing add-ons chooser.
  // The app's add-ons are configured in a modal rather than rendered as menu cards.
  function addSaucesPreview() {
    const sheet = document.querySelector('#v22-item-modal .v22-sheet');
    if (!sheet || sheet.querySelector('.v53-sauces-preview')) return;
    const heading = Array.from(sheet.querySelectorAll('h4')).find(h => /الإضافات|extras/i.test(h.textContent || ''));
    if (!heading) return;
    const wrap = document.createElement('div');
    wrap.className = 'v53-sauces-preview';
    wrap.style.cssText = 'margin:8px 0 10px;padding:7px;border:1px solid rgba(212,175,55,.3);border-radius:12px;background:#0b1422';
    const img = document.createElement('img');
    img.src = ROOT + 'sauces-set.jpg';
    img.alt = 'مجموعة صلصات وإضافات المطعم';
    img.loading = 'lazy';
    img.style.cssText = 'width:100%;height:112px;object-fit:cover;object-position:center 55%;border-radius:8px';
    wrap.appendChild(img);
    heading.before(wrap);
  }
  function installSaucesPreview() {
    const api = window.v31V22API;
    if (api && typeof api.configureItem === 'function' && !api.configureItem.__v53SaucesPreview) {
      const old = api.configureItem;
      const wrapped = function () { const result = old.apply(this, arguments); addSaucesPreview(); return result; };
      wrapped.__v53SaucesPreview = true;
      api.configureItem = wrapped;
    }
    const oldGlobal = window.v22ConfigureItem;
    if (typeof oldGlobal === 'function' && !oldGlobal.__v53SaucesPreview) {
      const wrapped = function () { const result = oldGlobal.apply(this, arguments); addSaucesPreview(); return result; };
      wrapped.__v53SaucesPreview = true;
      window.v22ConfigureItem = wrapped;
      try { v22ConfigureItem = wrapped; } catch (_) {}
    }
  }
  window.__ASEEL_PHASE3_IMAGES__ = {
    version: '54.9.4-P3',
    mappedItems: Object.keys(byId).length,
    ownerImagesPreserved: true,
    resolve: mappedItem,
    addSaucesPreview
  };
  function refresh() {
    installSaucesPreview();
    try { window.renderMenu?.(); } catch (_) {}
    try { window.renderHomeItems?.(); } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh, { once: true });
  else refresh();
})();
