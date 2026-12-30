#!/usr/bin/env bash
# Run the real APK in an Android emulator on this PC.
#
#   ./tools/android_emulator.sh setup       create the AVD (once)
#   ./tools/android_emulator.sh start       boot it (background, logs to /tmp)
#   ./tools/android_emulator.sh install     install the built APK and launch it
#   ./tools/android_emulator.sh screenshot  save a PNG into preview/shots/
#   ./tools/android_emulator.sh logcat      follow the app's log (Ctrl+C to stop)
#   ./tools/android_emulator.sh stop        shut the emulator down
#
# The emulator needs /dev/kvm. If it is missing:
#   sudo modprobe kvm_amd        # kvm_intel on an Intel CPU
#   sudo chmod 666 /dev/kvm      # or add yourself to the kvm group and log back in
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk}"
SDK="$ANDROID_HOME"
ADB="$SDK/platform-tools/adb"
AVDMANAGER="$SDK/cmdline-tools/latest/bin/avdmanager"
EMULATOR="$SDK/emulator/emulator"
AVD="${AVD:-akkofakko}"
IMAGE="${IMAGE:-system-images;android-36;google_apis;x86_64}"
APK="$ROOT/app/android/app/build/outputs/apk/debug/app-debug.apk"
LOG=/tmp/akkofakko-emulator.log
PKG=no.akkofakko.app

need_kvm() {
  if [ ! -e /dev/kvm ]; then
    echo "No /dev/kvm, so the emulator would run in slow software emulation." >&2
    echo "Run:  sudo modprobe kvm_amd   (kvm_intel on an Intel CPU)" >&2
    echo "Then: sudo chmod 666 /dev/kvm  (or join the kvm group and log back in)" >&2
    exit 2
  fi
  if [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then
    echo "/dev/kvm exists but is not writable by $(whoami)." >&2
    echo "Run:  sudo chmod 666 /dev/kvm" >&2
    exit 2
  fi
}

case "${1:-start}" in
  setup)
    need_kvm
    if "$AVDMANAGER" list avd 2>/dev/null | grep -q "Name: $AVD"; then
      echo "AVD $AVD already exists."
    else
      echo no | "$AVDMANAGER" create avd -n "$AVD" -k "$IMAGE" -d pixel_6 --force
      echo "Created AVD $AVD from $IMAGE."
    fi
    ;;

  start)
    need_kvm
    if "$ADB" devices | grep -q "emulator-.*device$"; then
      echo "An emulator is already running."
      exit 0
    fi
    "$EMULATOR" -avd "$AVD" -no-boot-anim -no-snapshot -gpu swiftshader_indirect \
      -netdelay none -netspeed full >"$LOG" 2>&1 &
    echo "Booting $AVD in the background, log: $LOG"
    "$ADB" wait-for-device
    printf "waiting for Android to finish booting"
    until [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do
      printf "."
      sleep 3
    done
    echo
    echo "Booted. Next: $0 install"
    ;;

  install)
    [ -f "$APK" ] || { echo "No APK yet. Build it first (see app/README.md)." >&2; exit 1; }
    "$ADB" install -r "$APK"
    "$ADB" shell am start -n "$PKG/.MainActivity" >/dev/null
    echo "Installed and launched $PKG."
    ;;

  screenshot)
    out="$ROOT/preview/shots/emulator-$(date +%H%M%S).png"
    "$ADB" exec-out screencap -p >"$out"
    echo "wrote $out"
    ;;

  logcat)
    "$ADB" logcat -v time TextToSpeech:* WebView:* chromium:* AndroidRuntime:E "$PKG":V
    ;;

  shell)
    shift
    "$ADB" shell "$@"
    ;;

  stop)
    "$ADB" emu kill || true
    ;;

  *)
    sed -n '2,20p' "${BASH_SOURCE[0]}"
    exit 1
    ;;
esac
