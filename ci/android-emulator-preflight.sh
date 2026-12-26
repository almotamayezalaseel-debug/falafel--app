#!/usr/bin/env bash
# Emulator-only preparation. Never runs in the installed customer application.
set -Eeuo pipefail

api_level="${ASEEL_ANDROID_API_LEVEL:-}"
if [[ "$api_level" != "26" ]]; then
  echo "Android API $api_level: no legacy Google Play Movies isolation required."
  exit 0
fi

# The emulator runner may briefly report ADB as offline during cold boot.
# Do not run package-manager commands until Android itself reports boot-complete.
adb wait-for-device
boot_completed=""
for attempt in {1..30}; do
  boot_completed="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)"
  [[ "$boot_completed" == "1" ]] && break
  sleep 1
done

if [[ "$boot_completed" != "1" ]]; then
  echo "Android API 26 emulator did not reach sys.boot_completed=1 within 30 seconds." >&2
  exit 1
fi

installed_packages="$(adb shell pm list packages com.google.android.videos | tr -d '\r')"
if printf '%s\n' "$installed_packages" | grep -Fqx 'package:com.google.android.videos'; then
  adb shell pm disable-user --user 0 com.google.android.videos
  disabled_packages="$(adb shell pm list packages -d | tr -d '\r')"
  if ! printf '%s\n' "$disabled_packages" | grep -Fqx 'package:com.google.android.videos'; then
    echo "Google Play Movies package is still enabled after pm disable-user." >&2
    exit 1
  fi
  echo "Verified disabled com.google.android.videos in the Android 8 test emulator."
else
  echo "com.google.android.videos is not installed in this Android 8 emulator; no isolation change needed."
fi
