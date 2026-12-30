#!/usr/bin/env bash
# Drive the real phone from this PC. No emulator, no KVM, no root.
#
# Over USB (simplest): turn on Developer options -> USB debugging, plug the
# phone in, then:
#
#   ./tools/phone.sh install     install the built APK on the phone
#   ./tools/phone.sh mirror      show the phone on the PC screen and control it
#   ./tools/phone.sh logcat      follow the app, WebView and TextToSpeech logs
#   ./tools/phone.sh inspect     print how to open chrome://inspect
#
# Over wifi instead (Android 11 or newer, no cable):
#
#   phone: Settings -> Developer options -> Wireless debugging -> Pair device with pairing code
#   ./tools/phone.sh pair 192.0.2.10:41234 123456
#   ./tools/phone.sh connect 192.0.2.10            # port comes from the phone screen
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
ADB="$ANDROID_HOME/platform-tools/adb"
SCRCPY="${SCRCPY:-$HOME/.local/opt/scrcpy-linux-x86_64-v5.2/scrcpy}"
APK="$ROOT/app/android/app/build/outputs/apk/debug/app-debug.apk"
PKG=no.akkofakko.app

usage() { sed -n '2,22p' "${BASH_SOURCE[0]}"; }

require_device() {
  if ! "$ADB" devices | grep -qE "device$"; then
    echo "No phone in the list. USB debugging on, cable in, or use: $0 pair / connect" >&2
    "$ADB" devices -l >&2
    exit 2
  fi
}

case "${1:-}" in
  devices)
    "$ADB" devices -l
    ;;

  pair)
    [ $# -eq 3 ] || { echo "usage: $0 pair <ip:port> <code>" >&2; exit 1; }
    "$ADB" pair "$2" "$3"
    ;;

  connect)
    [ $# -ge 2 ] || { echo "usage: $0 connect <ip[:port]>" >&2; exit 1; }
    "$ADB" connect "$2"
    ;;

  disconnect)
    "$ADB" disconnect >/dev/null 2>&1 || true
    echo "disconnected"
    ;;

  install)
    require_device
    [ -f "$APK" ] || { echo "No APK at $APK — build it first." >&2; exit 1; }
    "$ADB" install -r "$APK"
    "$ADB" shell am start -n "$PKG/.MainActivity" >/dev/null
    echo "Installed and launched."
    ;;

  launch)
    require_device
    "$ADB" shell am start -n "$PKG/.MainActivity" >/dev/null
    echo "Launched."
    ;;

  mirror)
    require_device
    [ -x "$SCRCPY" ] || { echo "scrcpy not found at $SCRCPY" >&2; exit 1; }
    # --stay-awake keeps the screen on while you work; -m caps the size so the
    # window fits next to the app's own large text
    exec "$SCRCPY" --stay-awake --max-size=1024 --window-title="Akko Fakko on the phone"
    ;;

  mirror-no-window)
    require_device
    exec "$SCRCPY" --no-display --stay-awake --record="$ROOT/preview/phone-recording.mp4"
    ;;

  logcat)
    require_device
    "$ADB" logcat -v time TextToSpeech:* chromium:* WebView:* AndroidRuntime:E "$PKG":V
    ;;

  inspect)
    require_device
    cat <<'TXT'
Open chrome://inspect in Chromium or Chrome on the PC, then pick the WebView
under "Remote Target". The debug APK enables WebView debugging; release builds
do not. From there you get the console, the DOM and a live screenshot.
TXT
    ;;

  screenshot)
    require_device
    out="$ROOT/preview/shots/phone-$(date +%H%M%S).png"
    "$ADB" exec-out screencap -p >"$out"
    echo "wrote $out"
    ;;

  uninstall)
    require_device
    "$ADB" uninstall "$PKG"
    ;;

  *)
    usage
    exit 1
    ;;
esac
