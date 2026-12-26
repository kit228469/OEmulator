package com.oemulator.qemubridge

import android.view.Surface

data class QemuVmConfiguration(
    val vmId: String,
    val operatingSystem: String,
    val cpuCount: Int,
    val memoryMiB: Long,
    val diskSizeGiB: Long,
    val diskImagePath: String?,
    val installerIsoPath: String?,
)

enum class QemuVmStatus(val nativeCode: Int) {
    UNKNOWN(-1),
    STOPPED(0),
    STARTING(1),
    RUNNING(2),
    STOPPING(3),
    FAILED(4);

    companion object {
        fun fromNativeCode(code: Int): QemuVmStatus =
            entries.firstOrNull { it.nativeCode == code } ?: UNKNOWN
    }
}

/**
 * JNI contract for the native QEMU runtime.
 *
 * Native methods return explicit unsupported/status values until a matching QEMU binary is bundled
 * and found for the device ABI. They must not be used as a fake VM-start mechanism.
 */
object QemuNative {
    init {
        try {
            System.loadLibrary("qemu_bridge")
        } catch (_: UnsatisfiedLinkError) {
            // The native status methods remain unavailable without the matching JNI library.
        }
    }

    external fun initialize(appDataPath: String, cachePath: String, nativeLibraryPath: String, abi: String): Long
    external fun configureVm(runtimeHandle: Long, configuration: QemuVmConfiguration): Boolean
    external fun startVm(runtimeHandle: Long, vmId: String): Boolean
    external fun stopVm(runtimeHandle: Long, vmId: String): Boolean
    fun getVmStatus(runtimeHandle: Long, vmId: String): QemuVmStatus =
        QemuVmStatus.fromNativeCode(nativeGetVmStatus(runtimeHandle, vmId))
    external fun getRuntimeError(runtimeHandle: Long): String
    external fun createDiskImage(
        runtimeHandle: Long,
        path: String,
        sizeGiB: Long,
        format: String,
    ): Boolean
    external fun deleteDiskImage(runtimeHandle: Long, path: String): Boolean
    external fun attachDisplay(runtimeHandle: Long, vmId: String, surface: Surface): Boolean
    external fun detachDisplay(runtimeHandle: Long, vmId: String): Boolean

    private external fun nativeGetVmStatus(runtimeHandle: Long, vmId: String): Int
}
