# QEMU bridge status

This directory is the Android library boundary for a future QEMU runtime. The Kotlin module is
compiled with the Android app and declares typed configuration/status models plus the JNI contract
for runtime initialization, VM configuration, start/stop/status, CPU/RAM, disk image operations,
and display `Surface` attachment.

**No C/C++ JNI implementation, `libqemu_bridge.so`, or QEMU executable is present.** The
`QemuNative` external methods are declarations only and will fail with `UnsatisfiedLinkError` if
called before the matching native library is built and loaded. The UI does not call them, and no
configured VM is represented as running.

## Build investigation and next steps

The upstream QEMU build-system documentation describes a `configure` stage that generates a Meson
build, followed by Ninja, with cross-compilation described by a Meson machine/cross file:
[QEMU build system](https://www.qemu.org/docs/master/devel/build-system.html). It does not provide
a turnkey Android app or Android NDK build in this repository. A real port must build and validate
the required QEMU system targets against the Android NDK/sysroot and Android-compatible dependency
set separately for `arm64-v8a` and `x86_64`, then implement and test the JNI boundary and display
surface lifecycle. The QEMU submodule is left untouched and is not initialized in this checkout.

The eventual runtime must validate the supplied host ABI against its packaged native libraries and
return an explicit unsupported-architecture error. The current declarations do not probe devices
or advertise runtime compatibility.

The Android library ABI, Kotlin API, and Gradle app ABI filters are groundwork only. They do not
provide emulation, disk creation, file copying, display output, or runtime status.
