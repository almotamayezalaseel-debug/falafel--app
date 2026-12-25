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
        # prepare-android-web.mjs transpiles optional chaining to Chrome 69 syntax.
        # Match the exact guard in either source or downlevel output; do not accept
        # unrelated references elsewhere in the legacy navigation module.
        import re
        legacy_back_guard = re.search(
            r"if\s*\(\s*(?:root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\?\.\s*installed"
            r"|root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\s*==\s*null\s*\?\s*void 0"
            r"\s*:\s*root\.__ASEEL_ANDROID_SAFE_INTERACTIONS__\.installed)"
            r"\s*\)\s*return\s*;",
            back_runtime,
        ) is not None
        if not legacy_back_guard:
            token = "root.__ASEEL_ANDROID_SAFE_INTERACTIONS__"
            offsets = [match.start() for match in re.finditer(re.escape(token), back_runtime)]
            print("APK BACK GUARD DIAGNOSTIC: occurrences=" + str(len(offsets)))
            for number, offset in enumerate(offsets, 1):
                start = max(0, offset - 140)
                end = min(len(back_runtime), offset + len(token) + 180)
                print("APK BACK GUARD DIAGNOSTIC " + str(number) + ": " + repr(back_runtime[start:end]))
            fail("Legacy back handler can still double-handle Android navigation")
        safe_runtime = archive.read("assets/public/APP_ANDROID_SAFE_INTERACTIONS.js").decode("utf-8", "replace")
        if "root.switchTab = safeSwitchTab" not in safe_runtime or "aseel:android-back" not in safe_runtime:
            fail("Android tap-safe navigation/back recovery is missing")
        if ("doc.body.appendChild(nav)" not in safe_runtime
                or "nav.style.setProperty('z-index', '2000', 'important')" not in safe_runtime
                or "2147483647" in safe_runtime):
            fail("Android bottom navigation must stay below modal overlays at z-index 2000")
        if "#privacy-policy-modal { z-index:13000; }" not in index and "#privacy-policy-modal { z-index:13000;" not in index:
            fail("Privacy modal stacking style is missing from the packaged app")
        if "cdn.tailwindcss.com" in index or "cdn.jsdelivr.net/npm/@supabase" in index:
            fail("the native app still uses a remote blocking framework/SDK CDN")
        if "CATEGORIES.filter(cat=>cat.id!=='ramadan-day'||ramadanIsOpen())" not in index:
            fail("disabled Ramadan category guard is missing")
        if "#v40-restaurant-status{display:block!important;" not in index:
            fail("customer service status display fix is missing")
        if "const flavorLoad=v56LoadItemFlavors(item,activeConfig,modal)" not in index:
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
