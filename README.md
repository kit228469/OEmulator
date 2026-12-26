# OEmulator

OEmulator packages its existing React 19, TypeScript, Vite, Tailwind CSS 4 and Liquid Glass-style
interface in a Capacitor Android application. The app currently saves **VM configurations** on
the device; it does not run virtual machines.

## Architecture

- `src/` — responsive React interface, client-side VM configuration validation and local storage.
- `android/` — generated Capacitor Android app (minimum Android API 24).
- `native/qemu-bridge/` — Kotlin Android library with the typed JNI contract for a future QEMU
  runtime. Native JNI/C++ and QEMU binaries are not implemented or bundled.
- `qemu/` — existing QEMU Git submodule; this project does not modify or vendor over it.
- `.github/workflows/android.yml` — reproducible web checks, Capacitor sync, debug APK build and
  artifact upload.

Android packaging targets `arm64-v8a` and `x86_64`. This only prepares the app/package boundary;
it does not mean QEMU can run on either architecture yet.

## Build the web app

Use Node.js 22 or newer and npm:

```bash
npm ci
npm run typecheck
npm run build
```

## Build Android locally

Install Android Studio or the Android SDK command-line tools, Android SDK Platform 36 and a JDK 21.
Then run:

```bash
npm ci
npm run build
npm run cap:sync
npm run android:debug
```

The debug APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`. The Capacitor Android platform currently
requires Android API 24 (Android 7.0) or newer. No storage or media permission is requested: ISO
registration uses the user-mediated file picker, and only the selected file's name and size are
saved. The Android app's Internet permission is used by the existing remote Google Fonts import.

## GitHub Actions APK

The Android workflow runs for pushes, pull requests, and manual dispatch. Open the completed run
under **Actions → Android Build**, then download the `oemulator-debug-apk` artifact from the run's
**Artifacts** section. The artifact contains `app-debug.apk`.

## Implemented now

- Responsive Liquid Glass interface with functional navigation for Overview, Virtual machines,
  ISO Library, Storage and Settings.
- Create, edit, delete, validate, and persist VM configuration records in device-local browser
  storage. Configurations include OS, CPU cores, RAM, virtual disk capacity and an optional ISO
  record.
- User-mediated `.iso` file selection and persistence of ISO **metadata only**.
- Explicit error states for invalid input, unreadable saved data and local-storage write errors.
- Kotlin/JNI API declarations for runtime initialization, VM configuration and lifecycle, status,
  CPU/RAM values, disk image management and display attachment.

## QEMU integration status and limitations

**QEMU is not integrated.** There is no compiled QEMU runtime, C/C++ JNI implementation, VM start
or stop operation, live status source, disk image creation, or display output. The Kotlin `external`
methods in `native/qemu-bridge/` are declarations and must not be called until their matching JNI
library exists. The UI never reports a VM as running.

ISO file selection currently saves only its filename and size; it does not copy or retain ISO
contents, so an ISO cannot be consumed by QEMU. Configured disk capacity is metadata, not an
allocated disk file. A working runtime still needs an Android NDK cross-build and validation of
QEMU and its dependencies for each ABI, followed by native JNI implementation, file lifecycle,
display integration, and device testing. See
[`native/qemu-bridge/README.md`](native/qemu-bridge/README.md) for the investigated build boundary.
