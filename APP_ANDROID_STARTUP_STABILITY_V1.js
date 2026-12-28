(function installAseelAndroidStartupStability(root, doc) {
  "use strict";
  if (!root || !doc) return;
  var nativeAndroid = false;
  try {
    nativeAndroid = !!(root.Capacitor &&
      typeof root.Capacitor.isNativePlatform === "function" &&
      root.Capacitor.isNativePlatform() &&
      typeof root.Capacitor.getPlatform === "function" &&
      root.Capacitor.getPlatform() === "android");
  } catch (_) {}
  if (!nativeAndroid) return;
  if (root.__ASEEL_NATIVE_STARTUP_STABILITY__ &&
      root.__ASEEL_NATIVE_STARTUP_STABILITY__.installed) return;

  var state = {
    installed: true, version: "55.18.0", quiet: true,
    quietWindowMs: 12000, mainUiReadyAt: 0, releasedAt: 0,
    releaseReason: "", refreshStarted: false, refreshDeferred: false,
    refreshSkippedReason: "", longTasks: []
  };
  root.__ASEEL_NATIVE_STARTUP_STABILITY__ = state;
  doc.documentElement.classList.add("aseel-native-android");

  var originalPause = typeof root.v21ShouldPauseBackgroundCloud === "function"
    ? root.v21ShouldPauseBackgroundCloud : root.v45ShouldPauseBackgroundCloud;
  var originalV45Pause = typeof root.v45ShouldPauseBackgroundCloud === "function"
    ? root.v45ShouldPauseBackgroundCloud : originalPause;
  function backgroundCloudPaused() {
    if (state.quiet) return true;
    try {
      if (typeof originalPause === "function" && originalPause.call(root)) return true;
      if (typeof originalV45Pause === "function" && originalV45Pause !== originalPause &&
          originalV45Pause.call(root)) return true;
      return false;
    } catch (_) { return true; }
  }
  backgroundCloudPaused.__aseelNativeStartupGate = true;
  root.v21ShouldPauseBackgroundCloud = backgroundCloudPaused;
  root.v45ShouldPauseBackgroundCloud = backgroundCloudPaused;

  try {
    if (typeof root.PerformanceObserver === "function") {
      var observer = new root.PerformanceObserver(function (list) {
        (list.getEntries() || []).forEach(function (entry) {
          state.longTasks.push({
            duration: Math.round(Number(entry.duration) || 0),
            startTime: Math.round(Number(entry.startTime) || 0)
          });
        });
        if (state.longTasks.length > 30) state.longTasks.splice(0, state.longTasks.length - 30);
      });
      observer.observe({ entryTypes: ["longtask"] });
      state.performanceObserverInstalled = true;
    }
  } catch (_) { state.performanceObserverInstalled = false; }

  function syncChatViewportHeight() {
    var inner = Number(root.innerHeight || doc.documentElement.clientHeight || 0);
    var visual = root.visualViewport && Number(root.visualViewport.height || 0);
    var height = Math.max(220, Math.round(visual > 0 ? Math.min(inner || visual, visual) : inner));
    if (height > 0) {
      doc.documentElement.style.setProperty("--aseel-native-visible-height", height + "px");
      state.visibleViewportHeight = height;
    }
  }
  syncChatViewportHeight();
  root.addEventListener("resize", syncChatViewportHeight, { passive:true });
  root.addEventListener("orientationchange", function () { root.setTimeout(syncChatViewportHeight, 100); }, { passive:true });
  if (root.visualViewport) {
    root.visualViewport.addEventListener("resize", syncChatViewportHeight, { passive:true });
    root.visualViewport.addEventListener("scroll", syncChatViewportHeight, { passive:true });
  }
  doc.addEventListener("focusin", function (event) {
    if (event.target && event.target.id === "bot-input") root.setTimeout(syncChatViewportHeight, 80);
  }, true);
  doc.addEventListener("focusout", function (event) {
    if (event.target && event.target.id === "bot-input") root.setTimeout(syncChatViewportHeight, 120);
  }, true);

  var style = doc.createElement("style");
  style.id = "aseel-native-startup-stability-style";
  style.textContent = [
    "html.aseel-native-android.aseel-sidebar-open #main-header,html.aseel-native-android.aseel-sidebar-open .bottom-nav{display:none!important;visibility:hidden!important;pointer-events:none!important}",
    "html.aseel-native-android #sidebar-backdrop{z-index:30000!important}",
    "html.aseel-native-android #sidebar{z-index:30001!important;max-height:100vh;max-height:100dvh}",
    "html.aseel-native-android[dir=rtl] #sidebar.open{left:auto!important;right:0!important}",
    "html.aseel-native-android[dir=ltr] #sidebar.open{right:auto!important;left:0!important}",
    "html.aseel-native-android body.extra20-chat-mode #main-header,html.aseel-native-android body.extra20-chat-mode .bottom-nav{display:none!important;visibility:hidden!important;pointer-events:none!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open{z-index:31000!important;display:flex!important;flex-direction:column!important;position:fixed!important;left:0!important;right:0!important;top:0!important;bottom:auto!important;width:100%!important;height:var(--aseel-native-visible-height,100vh)!important;min-height:var(--aseel-native-visible-height,100vh)!important;max-height:var(--aseel-native-visible-height,100vh)!important;box-sizing:border-box!important;margin:0!important;border-radius:0!important;overflow:hidden!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open>div:first-child{flex:0 0 auto!important;min-height:58px!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open #bot-msgs{min-height:0!important;flex:1 1 0!important;max-height:none!important;overflow-y:auto!important;padding-bottom:78px!important;overscroll-behavior:contain!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open #aseel-chat-quick-replies{flex:0 0 auto!important;max-height:42px!important;min-height:34px!important;overflow-x:auto!important;overflow-y:hidden!important;white-space:nowrap!important;scrollbar-width:none!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open #aseel-chat-composer{position:absolute!important;left:0!important;right:0!important;bottom:0!important;z-index:31002!important;display:flex!important;flex:0 0 auto!important;width:100%!important;min-height:62px!important;box-sizing:border-box!important;background:#111927!important;padding:9px 12px max(9px,env(safe-area-inset-bottom))!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open #bot-input{display:block!important;min-width:0!important;flex:1 1 auto!important;max-width:100%!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open button[onclick='sendBot()']{display:inline-flex!important;flex:0 0 auto!important;visibility:visible!important;opacity:1!important;min-width:68px!important;align-items:center!important;justify-content:center!important}",
    "html.aseel-native-android #tab-chat.extra20-chat-open button[onclick='sendBot()']{display:inline-flex!important;flex:0 0 auto!important;visibility:visible!important;opacity:1!important;min-width:68px!important;align-items:center!important;justify-content:center!important}"
    ,"html.aseel-native-android #tab-chat #aseel-chat-close{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-width:58px!important;padding:8px 12px!important;border:1px solid rgba(15,23,42,.3)!important;border-radius:10px!important;background:#fff!important;color:#111827!important;font-size:12px!important;font-weight:900!important}"
  ].join("\n");
  (doc.head || doc.documentElement).appendChild(style);

  function ensureChatCloseButton() {
    var chat = doc.getElementById("tab-chat");
    var header = chat && chat.firstElementChild;
    var messages = chat && doc.getElementById("bot-msgs");
    var quickReplies = chat && messages && messages.nextElementSibling;
    var composer = chat && doc.getElementById("bot-input") && doc.getElementById("bot-input").parentElement;
    if (header) header.id = "aseel-chat-header";
    if (quickReplies) quickReplies.id = "aseel-chat-quick-replies";
    if (composer) composer.id = "aseel-chat-composer";
    if (!header || doc.getElementById("aseel-chat-close")) return;
    var button = doc.createElement("button");
    button.id = "aseel-chat-close";
    button.type = "button";
    button.textContent = "رجوع";
    button.setAttribute("aria-label", "العودة إلى الرئيسية");
    button.setAttribute("onclick", "closeBotPage()");
    header.appendChild(button);
    state.chatCloseButtonInstalled = true;
  }
  ensureChatCloseButton();

  function sidebarIsOpen() {
    var sidebar = doc.getElementById("sidebar");
    var backdrop = doc.getElementById("sidebar-backdrop");
    return !!((sidebar && sidebar.classList.contains("open")) ||
      (backdrop && backdrop.classList.contains("open")));
  }
  function syncSidebarChrome() {
    var open = sidebarIsOpen();
    doc.documentElement.classList.toggle("aseel-sidebar-open", open);
    state.sidebarOpen = open;
  }
  function wrapSidebarMethod(name) {
    var original = root[name];
    if (typeof original !== "function" || original.__aseelSidebarChromeWrapped) return;
    var wrapped = function () {
      var result = original.apply(this, arguments);
      syncSidebarChrome();
      return result;
    };
    wrapped.__aseelSidebarChromeWrapped = true;
    root[name] = wrapped;
  }
  wrapSidebarMethod("openSidebar");
  wrapSidebarMethod("closeSidebar");
  syncSidebarChrome();
  try {
    var drawerObserver = new root.MutationObserver(syncSidebarChrome);
    var sidebar = doc.getElementById("sidebar");
    var backdrop = doc.getElementById("sidebar-backdrop");
    if (sidebar) drawerObserver.observe(sidebar, { attributes: true, attributeFilter: ["class"] });
    if (backdrop) drawerObserver.observe(backdrop, { attributes: true, attributeFilter: ["class"] });
  } catch (_) {}

  function activeAuthMode() {
    var registerButton = doc.getElementById("btn-mode-register");
    return registerButton && registerButton.className.indexOf("bg-amber-500") >= 0
      ? "register" : "login";
  }
  function applyAuthMode(mode) {
    var registering = String(mode || activeAuthMode()) === "register";
    var forgotButton = doc.getElementById("v39-forgot-password-button");
    if (!forgotButton) {
      forgotButton = doc.querySelector('#tab-auth button[onclick*="v39ForgotPassword"]');
      if (forgotButton) forgotButton.id = "v39-forgot-password-button";
    }
    var forgotButtons = doc.querySelectorAll('#tab-auth button[onclick*="v39ForgotPassword"],#tab-auth [data-v41-forgot="1"]');
    for (var i = 0; i < forgotButtons.length; i++) {
      var button = forgotButtons[i];
      if (button !== forgotButton) { button.remove(); continue; }
    }
    if (forgotButton) {
      forgotButton.hidden = registering;
      forgotButton.style.setProperty("display", registering ? "none" : "block", "important");
      forgotButton.setAttribute("aria-hidden", registering ? "true" : "false");
    }
    var confirmWrap = doc.getElementById("auth-pass-confirm-wrap");
    if (confirmWrap) {
      confirmWrap.classList.toggle("hidden", !registering);
      confirmWrap.style.setProperty("display", registering ? "block" : "none", "important");
      confirmWrap.setAttribute("aria-hidden", registering ? "false" : "true");
    }
    state.authMode = registering ? "register" : "login";
  }
  var originalSetAuthMode = root.setAuthMode;
  if (typeof originalSetAuthMode === "function" &&
      !originalSetAuthMode.__aseelNativeAuthModeWrapped) {
    var authWrapped = function (mode) {
      var result = originalSetAuthMode.apply(this, arguments);
      applyAuthMode(mode);
      return result;
    };
    authWrapped.__aseelNativeAuthModeWrapped = true;
    root.setAuthMode = authWrapped;
  }
  applyAuthMode(activeAuthMode());
  ["btn-mode-login", "btn-mode-register"].forEach(function (id) {
    var button = doc.getElementById(id);
    if (button) button.addEventListener("click", function () {
      root.setTimeout(function () {
        applyAuthMode(id === "btn-mode-register" ? "register" : "login");
      }, 0);
    });
  });

  function runBackgroundRefresh() {
    if (state.refreshStarted) return true;
    if (root.navigator.onLine === false) {
      state.refreshDeferred = true;
      state.refreshSkippedReason = "offline-at-startup-release";
      return false;
    }
    state.refreshStarted = true;
    state.refreshDeferred = false;
    var chain = Promise.resolve();
    function enqueue(name, fn, args) {
      if (typeof fn !== "function") return;
      chain = chain.then(function () {
        if (root.navigator.onLine === false) {
          state.refreshDeferred = true;
          state.refreshSkippedReason = "connection-lost-before-" + name;
          return false;
        }
        try { return Promise.resolve(fn.apply(root, args || [])); }
        catch (error) { return Promise.reject(error); }
      }).catch(function (error) {
        try { root.console.warn("[Aseel startup] Deferred " + name + " postponed:", error); } catch (_) {}
        return false;
      });
    }
    var sync = root.AseelSharedCloudSyncV57;
    if (sync && typeof sync.refreshPublicState === "function") {
      enqueue("public menu, shared content and service status", sync.refreshPublicState, ["native-startup-idle", true]);
      enqueue("customer session restore", root.restoreCustomerSessionV21, []);
      enqueue("paid add-ons refresh", root.loadPaidAddons, [true]);
      enqueue("customer order outbox", root.flushOrderQueueV21, []);
      enqueue("owner pending queue", sync.schedule, ["native-startup-idle"]);
    } else {
      enqueue("public menu", root.v24LoadPublicCloud || root.loadPublicCloudDataV21 || root.loadV22Public, []);
      enqueue("shared page content", root.v54RefreshSharedContent, [false]);
      enqueue("service hours and status", root.v47RefreshCloudSettings, []);
      enqueue("customer session restore", root.restoreCustomerSessionV21, []);
      enqueue("paid add-ons refresh", root.loadPaidAddons, [true]);
      enqueue("customer order outbox", root.flushOrderQueueV21, []);
    }
    chain.then(function () { state.refreshFinishedAt = Date.now(); });
    return true;
  }

  root.addEventListener("online", function () {
    if (!state.quiet && state.refreshDeferred) runBackgroundRefresh();
  });

  function release(reason) {
    if (!state.quiet) return false;
    state.quiet = false;
    state.releasedAt = Date.now();
    state.releaseReason = String(reason || "quiet-window-elapsed");
    if (state.timer) root.clearTimeout(state.timer);
    state.timer = null;
    try {
      root.dispatchEvent(new root.CustomEvent("aseel:native-startup-idle", {
        detail: { reason: state.releaseReason, elapsedMs: state.releasedAt - state.mainUiReadyAt }
      }));
    } catch (_) {}
    root.setTimeout(runBackgroundRefresh, 500);
    return true;
  }
  state.release = release;

  function scheduleQuietWindow() {
    if (state.mainUiReadyAt) return;
    state.mainUiReadyAt = Date.now();
    state.timer = root.setTimeout(function () {
      release("12-second-native-launch-window");
    }, state.quietWindowMs);
  }
  root.addEventListener("aseel:main-ui-ready", scheduleQuietWindow, { once: true });
  state.applyAuthMode = applyAuthMode;
  state.getDiagnostics = function () {
    return {
      installed: state.installed, version: state.version, quiet: state.quiet,
      quietWindowMs: state.quietWindowMs, mainUiReadyAt: state.mainUiReadyAt,
      releasedAt: state.releasedAt, releaseReason: state.releaseReason,
      refreshStarted: state.refreshStarted, refreshDeferred: state.refreshDeferred,
      refreshSkippedReason: state.refreshSkippedReason,
      refreshFinishedAt: state.refreshFinishedAt || 0,
      sidebarOpen: state.sidebarOpen === true, chatCloseButtonInstalled: state.chatCloseButtonInstalled === true,
      authMode: state.authMode || "login",
      performanceObserverInstalled: state.performanceObserverInstalled === true,
      longTasks: state.longTasks.slice()
    };
  };
})(window, document);