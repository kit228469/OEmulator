package com.oemulator.qemubridge

import android.view.Surface

data class QemuVmConfiguration(
    val vmId: String,
    val operatingSystem: String,
    val cpuCount: Int,
    val memoryMiB: Long,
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
 * JNI contract for the future native QEMU runtime.
 *
 * No native library is bundled in this project yet; callers must not invoke these methods until
 * the matching C++ JNI implementation is built and packaged for the device ABI.
 */
object QemuNative {
    external fun initialize(appDataPath: String, cachePath: String, abi: String): Long
    external fun configureVm(runtimeHandle: Long, configuration: QemuVmConfiguration): Boolean
    external fun startVm(runtimeHandle: Long, vmId: String): Boolean
    external fun stopVm(runtimeHandle: Long, vmId: String): Boolean
    fun getVmStatus(runtimeHandle: Long, vmId: String): QemuVmStatus =
        QemuVmStatus.fromNativeCode(nativeGetVmStatus(runtimeHandle, vmId))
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
