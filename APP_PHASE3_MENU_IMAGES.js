/* Al-Mutamayiz Al-Aseel — Release 55 image repair.
   Images are resolved from the product name/category, not fragile numeric IDs.
   Owner-uploaded HTTPS/data images remain preferred; broken uploads fall back to a matching packaged photo or emoji. */
(function () {
  'use strict';
  const ASSETS = {
    falafelBites: 'assets/embedded/523ffb1ff920aefa.jpg',
    falafelPlate: 'assets/menu-v53/falafel-plate-green.jpg',
    falafelPitaPlate: 'assets/menu-v53/falafel-plate-pita.jpg',
    falafelSandwich: 'assets/menu-v53/falafel-sandwich-handheld.jpg',
    maxSandwich: 'assets/menu-v53/falafel-sandwich-board.jpg',
    eggSandwich: 'assets/menu-v53/falafel-sandwich-egg.jpg',
    boiledPotato: 'assets/embedded/48225d8f66a836a4.jpg',
    potatoSandwich: 'assets/menu-v53/potato-sandwich.jpg',
    boiledEgg: 'assets/embedded/57704030fc63e38e.jpg',
    fries: 'assets/menu-v53/potato-fries.jpg',
    potatoSlices: 'assets/menu-v53/potato-chips.jpg',
    madahesh: 'assets/embedded/09027aed180d67e0.jpg',
    mixedPlate: 'assets/originals/plate-chips-falafel.webp',
    sauces: 'assets/menu-v53/sauces-set.jpg',
    tea: 'assets/menu-v53/tea-glass.jpg',
    samosa: 'assets/menu-v54-9/samosa.webp',
    lemonade: 'assets/menu-v54-9/lemonade.webp',
    fruitJuice: 'assets/menu-v54-9/fruit-juice.webp',
    salad: 'assets/menu-v54-9/salad.webp',
    ramadan: 'assets/ramadan/ramadan-menu-emerald-gold.webp'
  };
  const normalize = value => String(value || '')
    .normalize('NFKC')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const absolute = path => {
    // Resolve under the app's actual deployment path (also works in a nested Pages path).
    try { return new URL(String(path).replace(/^\/+/, ''), document.baseURI).href; }
    catch (_) { return ''; }
  };

  function classify(item) {
    if (!item || typeof item !== 'object') return '';
    const name = normalize(item.name || item.title || '');
    const description = normalize(item.description || '');
    const category = normalize(item.category || item.category_name || '');
    const text = name + ' ' + description;
    const isSandwich = /سندوتش|سندويتش|ساندوتش|sandwich/.test(name);
    const isPlate = /صحن|طبق/.test(name);

    // Ramadan items use their exact product photo; generic seasonal category uses the Ramadan board.
    if (/سمبوس|سامبوس/.test(name)) return ASSETS.samosa;
    if (/عصير ليمون|ليمون.*(قلاص|قاروره|عصير)|ليموناده/.test(name)) return ASSETS.lemonade;
    if (/عصر فواكه|عصير فواكه|فاكهتك/.test(name)) return ASSETS.fruitJuice;
    if (/سلطه|سلطة/.test(name) && /رمضان/.test(category + ' ' + name)) return ASSETS.salad;
    if (category === 'ramadan-day' || /نهار رمضان/.test(category)) return ASSETS.ramadan;

    if (/شاهي|شاي|tea/.test(name)) return ASSETS.tea;
    if (/صحن سلطه|سلطه|سلطة|salad/.test(name)) return ASSETS.salad;
    if (/صوص|كاتشب|ثوميه|ثومية|سحاوق|بسباس|شطة|صلصه|صلصة|اضافات|إضافات|sauce/.test(name)) return ASSETS.sauces;
    if (/كيس خبز|روتي|خبز|صامولي|صامولى|bread/.test(name) && !/صحن منوع|منوع|تشكيله|تشكيلة|طبق مشكل/.test(name)) return '';

    // Yemeni terminology: "شيبس/شبس" = finger fries; round potato slices = crisps.
    if (/شرائح البطاط|بطاطس مدور|بطاط مدور|بطاطس مقلية|رقائق البطاط|potato slices/.test(name + ' ' + description)) return ASSETS.potatoSlices;
    if (/مدهش/.test(name)) return ASSETS.madahesh;

    // Resolve the principal dish before its ingredients or included sides.
    if (/صحن منوع|منوع|تشكيله|تشكيلة|طبق مشكل/.test(name)) return ASSETS.mixedPlate;
    if (isPlate && /فلافل|طعمية|falafel/.test(text)) return ASSETS.falafelPlate;
    if (/بطاط مسلوق|بطاطه مسلوق|بطاطس مسلوق|boiled potato/.test(name + ' ' + description) || category === 'potatoes') {
      return isSandwich ? ASSETS.potatoSandwich : ASSETS.boiledPotato;
    }
    if (isSandwich && /ماكس|max/.test(name)) return ASSETS.maxSandwich;
    if (isSandwich && /فلافل|طعمية|falafel/.test(text)) return ASSETS.falafelSandwich;
    if (isSandwich && /بيض|egg/.test(text)) return ASSETS.eggSandwich;
    if (isSandwich && /بطاط|potato/.test(text)) return ASSETS.potatoSandwich;
    if (/بيض|egg/.test(name) || category === 'eggs') return isSandwich ? ASSETS.eggSandwich : ASSETS.boiledEgg;
    if (/شيبس|شبس|شيب|fries|chips|crisps/.test(name) || category === 'chips') return ASSETS.fries;
    if (/فلافل|طعمية|falafel/.test(name) || category === 'falafel') {
      if (isSandwich) return ASSETS.falafelSandwich;
      if (isPlate) return ASSETS.falafelPlate;
      return ASSETS.falafelBites;
    }
    if (/سلطه|سلطة/.test(text)) return ASSETS.salad;
    if (/سمبوس|سامبوس/.test(text)) return ASSETS.samosa;
    if (/ليمون/.test(text)) return ASSETS.lemonade;
    if (/عصير|مشروب/.test(name) || category === 'drinks') return ASSETS.fruitJuice;
    return '';
  }

  function resolveMenuImage(item, forcePackagedFallback) {
    if (!item || typeof item !== 'object') return '';
    const current = String(item.img || item.image || '').trim();
    if (!forcePackagedFallback && /^(?:https?:|data:image\/|blob:)/i.test(current)) return current;
    const matched = classify(item);
    if (matched) return absolute(matched);
    if (!forcePackagedFallback && /^\/?assets\/[a-z0-9_./-]+\.(?:png|jpe?g|webp|avif|svg)(?:\?.*)?$/i.test(current)) return absolute(current.split('?')[0]);
    return '';
  }

  window.v55ResolveMenuImage = resolveMenuImage;
  window.__ASEEL_PHASE3_IMAGES__ = {
    version: '55.0.1-image-repair',
    mappingMode: 'name-category-description',
    assetCount: Object.keys(ASSETS).length,
    resolve: resolveMenuImage,
    classify
  };

  function mappedItem(item) {
    if (!item || typeof item !== 'object') return item;
    const resolved = resolveMenuImage(item, false);
    if (resolved) return { ...item, img: resolved };
    // Keep owner data images intact; remove an unusable local legacy path so its emoji is shown.
    const current = String(item.img || '').trim();
    if (/^(?:https?:|data:image\/|blob:)/i.test(current)) return item;
    return { ...item, img: '' };
  }

  function installRenderer() {
    const original = window.renderProductCards;
    if (typeof original !== 'function' || original.__v55ImageRepair) return false;
    const wrapped = function (items) {
      const mapped = Array.isArray(items) ? items.map(mappedItem) : items;
      const rendered = original.apply(this, [mapped, ...Array.prototype.slice.call(arguments, 1)]);
      if (typeof rendered !== 'string') return rendered;
      return rendered.replace(/<img\\b([^>]*)>/gi, (tag, attrs) => {
        let next = attrs;
        if (!/\\bloading\\s*=/.test(next)) next += ' loading="lazy"';
        if (!/\\bdecoding\\s*=/.test(next)) next += ' decoding="async"';
        return '<img' + next + '>';
      });
    };
    wrapped.__v55ImageRepair = true;
    window.renderProductCards = wrapped;
    try { renderProductCards = wrapped; } catch (_) {}
    return true;
  }

  // If a local file or owner-uploaded image fails, retry the name-matched packaged photo once,
  // then display the product emoji instead of a broken-image icon or an unrelated falafel photo.
  document.addEventListener('error', function (event) {
    const image = event.target;
    if (!image || image.tagName !== 'IMG' || image.dataset.v55ImageRepairDone === '1') return;
    const card = image.closest?.('[data-v42-item-id]');
    if (!card) return;
    image.dataset.v55ImageRepairDone = '1';
    const id = String(card.getAttribute('data-v42-item-id') || '');
    const rows = Array.isArray(window.appItems) ? window.appItems : [];
    const item = rows.find(row => String(row.id) === id) || { name: image.alt || '' };
    const fallback = resolveMenuImage(item, true);
    if (fallback && !String(image.src || '').includes(fallback)) {
      image.dataset.v55ImageRepairDone = '2';
      image.src = fallback;
      return;
    }
    const emoji = document.createElement('span');
    emoji.className = 'text-5xl';
    emoji.setAttribute('role', 'img');
    emoji.setAttribute('aria-label', item.name || image.alt || 'صنف');
    emoji.textContent = item.emoji || '🍽️';
    image.replaceWith(emoji);
  }, true);

  function refresh() {
    installRenderer();
    try {
      if (Array.isArray(window.appItems)) {
        let changed = false;
        window.appItems = window.appItems.map(item => {
          const mapped = mappedItem(item);
          if (mapped.img !== item.img) changed = true;
          return mapped;
        });
        if (changed) {
          try { localStorage.setItem('almutamayiz_items_v16', JSON.stringify(window.appItems)); } catch (_) {}
        }
      }
    } catch (_) {}
    // The native Android startup gate owns the first home render, and the
    // Android-safe router renders the menu only when the customer opens it.
    // Keep image mapping/renderer wrapping here, but avoid duplicate full-grid
    // renders during the launch window. Browser/PWA behavior remains unchanged.
    const cap = window.Capacitor;
    const nativeAndroid = !!(cap && typeof cap.isNativePlatform === 'function' &&
      cap.isNativePlatform() && typeof cap.getPlatform === 'function' && cap.getPlatform() === 'android');
    if (!nativeAndroid) {
      try { window.renderMenu?.(); } catch (_) {}
      try { window.renderHomeItems?.(); } catch (_) {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh, { once: true });
  else refresh();
  window.addEventListener('load', () => { installRenderer(); }, { once: true });
})();
