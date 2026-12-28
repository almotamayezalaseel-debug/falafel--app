#!/usr/bin/env python3
"""Strict post-build integrity checks for the Android APK artifact."""
from __future__ import annotations

import hashlib
import pathlib
import sys
import zipfile

EXPECTED_PACKAGE = "com.almotamayezalaseel.falafel"
REQUIRED = {
    "classes.dex",
    "assets/public/index.html",
    "assets/public/supabase.min.js",
    "assets/public/APP_ANDROID_LAYOUT_RUNTIME.js",
    "assets/public/APP_BACK_NAVIGATION_V1.js",
    "assets/public/APP_STARTUP_GATE_V55_11.js",
    "assets/public/APP_ANDROID_SAFE_INTERACTIONS.js",
    "assets/public/APP_ANDROID_STARTUP_STABILITY_V1.js",
    "assets/public/APP_MENU_IMAGE_LIVE_SYNC_V1.js",
    "assets/public/APP_SWIPE_NAVIGATION_V1.js",
    "assets/public/APP_SHARED_CLOUD_SYNC_V57.js",
    "assets/public/APP_ORDER_FEE_PREVIEW_V57.js",
    "assets/public/APP_NATIVE_SCREEN_SECURITY.js",
    "assets/public/APP_ANDROID_UPDATER.js",
    "assets/public/assets/originals/brand-flame-original.png",
    "assets/public/assets/originals/splash-chef-visual.webp",
    "assets/public/assets/menu-v53/falafel-plate-green.jpg",
    "assets/public/assets/menu-v53/potato-fries.jpg",
    "assets/public/assets/menu-v54-9/samosa.webp",
}

def fail(message: str) -> None:
    raise SystemExit("APK VERIFY FAILED: " + message)

def main() -> None:
    if len(sys.argv) != 2:
        fail("usage: verify-android-apk.py <apk-path>")
    apk = pathlib.Path(sys.argv[1])
    if not apk.is_file() or apk.stat().st_size < 1_000_000:
        fail("APK missing or unexpectedly small")

    with zipfile.ZipFile(apk) as archive:
        bad = archive.testzip()
        if bad:
            fail("ZIP CRC error in " + bad)
        names = set(archive.namelist())
        missing = sorted(REQUIRED - names)
        if missing:
            fail("required APK entries missing: " + ", ".join(missing))
        forbidden = sorted(name for name in names
            if name.lower().endswith(".ts") or "/booking-api/" in ("/" + name.lower()))
        if forbidden:
            fail("server-only TypeScript/booking API files must not ship inside the APK: " + ", ".join(forbidden[:15]))

        index = archive.read("assets/public/index.html").decode("utf-8", "replace")
        if "55.16.0" not in index or "55.15.0" in index:
            fail("embedded app version is not the current 55.16.0 checkpoint")
        if "APP_ANDROID_LAYOUT_RUNTIME.js" not in index:
            fail("Android layout runtime is not referenced by the packaged index")
        if "APP_STARTUP_GATE_V55_11.js?v=55.16.0" not in index:
            fail("startup gate is not ordered/tagged as 55.16.0")
        if "APP_ANDROID_SAFE_INTERACTIONS.js?v=55.16.0" not in index:
            fail("Android safe-interactions runtime is not included")
        if "APP_SHARED_CLOUD_SYNC_V57.js?v=55.16.0" not in index:
            fail("45-second shared cloud sync runtime is not included")
        if "APP_ORDER_FEE_PREVIEW_V57.js?v=55.16.0" not in index:
            fail("live delivery-fee preview runtime is not included")
        back_runtime = archive.read("assets/public/APP_BACK_NAVIGATION_V1.js").decode("utf-8", "replace")
        # esbuild/Chrome 69 output can alias the global object to a temporary
        # variable (for example: (_a2 = root.__ASEEL_ANDROID_SAFE_INTERACTIONS__)
        # == null ? void 0 : _a2.installed). Require the guard inside BOTH
        # legacy listeners, not merely an unrelated token occurrence elsewhere.
        import re
        guard_pattern = re.compile(
            r"if\s*\(\s*(?:"
            r"root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\?\.\s*installed"
            r"|root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\s*==\s*null\s*\?\s*void\s+0"
            r"\s*:\s*root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\.installed"
            r"|\(\s*(?P<alias>_[A-Za-z0-9_$]+)\s*=\s*root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__"
            r"\s*\)\s*==\s*null\s*\?\s*void\s+0\s*:\s*(?P=alias)\.installed"
            r")\s*\)\s*return\s*;"
        )
        def listener_body(event_name: str, callback: str):
            pattern = (
                r"root\.addEventListener\(\s*[\"']" + re.escape(event_name) +
                r"[\"']\s*,\s*" + callback + r"\s*\{(?P<body>.*?)\}\s*\);"
            )
            match = re.search(pattern, back_runtime, re.DOTALL)
            return match.group("body") if match else None

        popstate_body = listener_body("popstate", r"\(event\)\s*=>")
        android_back_body = listener_body("aseel:android-back", r"\(\)\s*=>")
        popstate_guard = bool(popstate_body and guard_pattern.search(popstate_body)
                              and re.search(r"\bonPopState\s*\(\s*event\s*\)", popstate_body))
        android_back_guard = bool(android_back_body and guard_pattern.search(android_back_body)
                                  and re.search(r"\bgoBack\s*\(\s*\)", android_back_body))
        if not popstate_guard or not android_back_guard:
            fail("Both legacy popstate and native Android-back listeners must stop when the safe router is installed")
        safe_runtime = archive.read("assets/public/APP_ANDROID_SAFE_INTERACTIONS.js").decode("utf-8", "replace")
        startup_stability = archive.read("assets/public/APP_ANDROID_STARTUP_STABILITY_V1.js").decode("utf-8", "replace")
        swipe_runtime = archive.read("assets/public/APP_SWIPE_NAVIGATION_V1.js").decode("utf-8", "replace")
        swipe_threshold = re.search(r"COMMIT_DISTANCE\s*=\s*68\b", swipe_runtime)
        if not swipe_threshold:
            fail("bottom-only swipe navigation must retain its 68px commit threshold")
        for event_name in ("touchstart", "touchmove", "touchend"):
            listener = re.search(
                r"nav\.addEventListener\(\s*['\"]" + event_name + r"['\"]",
                swipe_runtime,
            )
            if not listener:
                fail("bottom navigation is missing its " + event_name + " listener")
        can_start = re.search(
            r"function\s+canStart\s*\(\s*target\s*\)\s*\{(?P<body>[^{}]*)\}",
            swipe_runtime,
            re.DOTALL,
        )
        if not can_start or ".bottom-nav" not in can_start.group("body") or "closest" not in can_start.group("body"):
            fail("swipe start region is not restricted to the bottom navigation bar")
        if re.search(r"doc\.addEventListener\(\s*['\"]touch(?:start|move|end)['\"]", swipe_runtime):
            fail("swipe handlers must not capture gestures on the header or page")
        expected_tabs = ("home", "menu", "cart", "orders", "auth")
        tab_positions = [swipe_runtime.find('"' + tab + '"') for tab in expected_tabs]
        if any(position < 0 for position in tab_positions) or any(
            tab_positions[index] <= tab_positions[index - 1] for index in range(1, len(tab_positions))
        ):
            fail("bottom navigation order must be home, menu, cart, orders, account")
        if not re.search(r"quietWindowMs\s*:\s*(?:12000|12e3)", startup_stability):
            fail("native startup quiet window is not packaged with the expected 12-second duration")
        for marker in ("offline-at-startup-release", "connection-lost-before-"):
            if marker not in startup_stability:
                fail("native startup cloud-work offline guard is missing: " + marker)
        realtime_runtime = archive.read("assets/public/APP_MENU_IMAGE_LIVE_SYNC_V1.js").decode("utf-8", "replace")
        for marker in ("waiting-startup-idle", "waiting-online", "removeChannel"):
            if marker not in realtime_runtime:
                fail("Realtime offline/startup guard is missing from the APK: " + marker)
        if 'v39-forgot-password-button' not in archive.read("assets/public/index.html").decode("utf-8", "replace"):
            fail("customer forgot-password control has no stable accessible target")
        if "state.applyAuthMode = applyAuthMode" not in startup_stability:
            fail("native login/register recovery control mode guard is missing")
        for marker in ("aseel:native-startup-idle", "aseel-sidebar-open", "extra20-chat-mode", "auth-pass-confirm-wrap", "aseel-chat-close"):
            if marker not in startup_stability:
                fail("native startup/UI stability control missing: " + marker)
        if "root.switchTab = safeSwitchTab" not in safe_runtime or "aseel:android-back" not in safe_runtime:
            fail("Android tap-safe navigation/back recovery is missing")
        # esbuild normalizes JavaScript string literals to double quotes in the
        # packaged Chrome 69 bundle. Match either quote style while preserving
        # the exact required z-index value and !important priority.
        import re
        bottom_nav_z_index = re.search(
            r"""nav\.style\.setProperty\(\s*["']z-index["']\s*,\s*["']2000["']\s*,\s*["']important["']\s*\)""",
            safe_runtime,
        )
        if ("doc.body.appendChild(nav)" not in safe_runtime
                or not bottom_nav_z_index
                or "2147483647" in safe_runtime):
            fail("Android bottom navigation must stay below modal overlays at z-index 2000")
        if "#privacy-policy-modal { z-index:13000; }" not in index and "#privacy-policy-modal { z-index:13000;" not in index:
            fail("Privacy modal stacking style is missing from the packaged app")
        if "cdn.tailwindcss.com" in index or "cdn.jsdelivr.net/npm/@supabase" in index:
            fail("the native app still uses a remote blocking framework/SDK CDN")
        # esbuild adds spaces and normalizes JS quotes in the packaged index.
        # Preserve the full behavioral condition: exclude the Ramadan category
        # unless ramadanIsOpen() reports that the category should be visible.
        ramadan_category_guard = re.search(
            r"""CATEGORIES\.filter\(\s*\(\s*cat\s*\)\s*=>\s*cat\.id\s*!==\s*["']ramadan-day["']\s*\|\|\s*ramadanIsOpen\(\)\s*\)""",
            index,
        )
        if not ramadan_category_guard:
            fail("disabled Ramadan category guard is missing")
        if "#v40-restaurant-status{display:block!important;" not in index:
            fail("customer service status display fix is missing")
        # Match the compiled call while requiring all three original arguments.
        flavor_loader_guard = re.search(
            r"""const\s+flavorLoad\s*=\s*v56LoadItemFlavors\(\s*item\s*,\s*activeConfig\s*,\s*modal\s*\)""",
            index,
        )
        if not flavor_loader_guard:
            fail("safe item customizer flavor-loader guard is missing")
        polish = archive.read("assets/public/APP_ORDER_POLISH_54.js").decode("utf-8", "replace")
        if "v55FreeMarkupKey" not in polish or "#v41-item-station-options, #v41-free-addon-status" not in polish:
            fail("item customizer observer loop guard is missing")

        dex = archive.read("classes.dex")
        for marker in (
            b"ScreenSecurityPlugin",
            b"ApkUpdaterPlugin",
            b"AppExitPlugin",
            b"screen_secure_enabled",
        ):
            if marker not in dex:
                fail("native class/setting missing from DEX: " + marker.decode())

        digests: dict[str, str] = {}
        duplicates: list[str] = []
        for name in names:
            lower = name.lower()
            if not lower.startswith("assets/public/assets/"):
                continue
            if not lower.endswith((".png", ".jpg", ".jpeg", ".webp", ".svg")):
                continue
            digest = hashlib.sha256(archive.read(name)).hexdigest()
            if digest in digests:
                duplicates.append(digests[digest] + " == " + name)
            else:
                digests[digest] = name
        if duplicates:
            fail("duplicate packaged image bytes: " + "; ".join(duplicates[:10]))

    digest = hashlib.sha256(apk.read_bytes()).hexdigest()
    print("APK archive: valid")
    print("Embedded web runtime: present")
    print("Offline Supabase SDK: present")
    print("Native screenshot, updater and exit plugins: present")
    print("Seasonal visibility and service-status guards: present")
    print("Packaged images: " + str(len(digests)) + " unique files; no identical duplicates")
    print("APK size: " + str(apk.stat().st_size) + " bytes")
    print("APK SHA-256: " + digest)

if __name__ == "__main__":
    main()
