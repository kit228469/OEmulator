package com.oemulator.app

import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.oemulator.qemubridge.QemuNative
import com.oemulator.qemubridge.QemuVmConfiguration
import java.io.RandomAccessFile
import android.util.Base64
import java.io.File

@CapacitorPlugin(name = "OemulatorQemu")
class OemulatorQemuPlugin : Plugin() {
    private var runtimeHandle: Long = 0

    @PluginMethod
    fun initialize(call: PluginCall) {
        val abi = Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"
        try {
            val handle = QemuNative.initialize(
                context.filesDir.absolutePath,
                context.cacheDir.absolutePath,
                context.applicationInfo.nativeLibraryDir,
                abi,
            )
            runtimeHandle = handle
            val error = if (handle != 0L) QemuNative.getRuntimeError(handle) else
                "Нативная библиотека QEMU bridge не загружена."
            val result = JSObject()
            result.put("available", handle != 0L && error.isEmpty())
            result.put("abi", abi)
            result.put("error", error)
            call.resolve(result)
        } catch (error: Throwable) {
            val result = JSObject()
            result.put("available", false)
            result.put("abi", abi)
            result.put("error", "Нативный QEMU runtime недоступен: ${error.message ?: error.javaClass.simpleName}")
            call.resolve(result)
        }
    }

    @PluginMethod
    fun stageIsoChunk(call: PluginCall) {
        val id = call.getString("id")?.takeIf { it.isNotBlank() }
        val base64 = call.getString("base64")
        val offset = call.getLong("offset") ?: 0L
        val reset = call.getBoolean("reset") ?: false
        if (id == null || base64 == null) {
            call.reject("id и base64 обязательны")
            return
        }
        try {
            val isoDirectory = File(context.filesDir, "isos").apply { mkdirs() }
            val file = File(isoDirectory, "$id.iso")
            RandomAccessFile(file, "rw").use { writer ->
                if (reset) writer.setLength(0)
                writer.seek(offset)
                writer.write(Base64.decode(base64, Base64.NO_WRAP))
            }
            val result = JSObject()
            result.put("path", file.absolutePath)
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось сохранить ISO: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun configureVm(call: PluginCall) {
        val vmId = call.getString("vmId")
        val operatingSystem = call.getString("operatingSystem") ?: "Другой"
        val cpuCount = call.getInt("cpuCount") ?: 2
        val memoryMiB = call.getLong("memoryMiB") ?: 4096L
        val diskSizeGiB = call.getLong("diskSizeGiB") ?: 32L
        val diskImagePath = call.getString("diskImagePath")?.takeIf { it.isNotBlank() }
            ?: File(context.filesDir, "disks/${vmId}.raw").absolutePath
        val installerIsoPath = call.getString("installerIsoPath")
        if (vmId.isNullOrBlank()) {
            call.reject("vmId обязателен")
            return
        }
        try {
            val configured = QemuNative.configureVm(
                runtimeHandle,
                QemuVmConfiguration(
                    vmId,
                    operatingSystem,
                    cpuCount,
                    memoryMiB,
                    diskSizeGiB,
                    diskImagePath,
                    installerIsoPath,
                ),
            )
            val result = JSObject()
            result.put("configured", configured)
            result.put("diskImagePath", diskImagePath)
            result.put("error", if (configured) "" else QemuNative.getRuntimeError(runtimeHandle))
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось настроить VM: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun createDisk(call: PluginCall) {
        val path = call.getString("path")
        val sizeGiB = call.getLong("sizeGiB") ?: 32L
        if (path.isNullOrBlank()) {
            call.reject("Путь диска обязателен")
            return
        }
        try {
            val created = QemuNative.createDiskImage(runtimeHandle, path, sizeGiB, "raw")
            val result = JSObject()
            result.put("created", created)
            result.put("error", if (created) "" else QemuNative.getRuntimeError(runtimeHandle))
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось создать диск: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun startVm(call: PluginCall) {
        val vmId = call.getString("vmId")
        if (vmId.isNullOrBlank()) {
            call.reject("vmId обязателен")
            return
        }
        try {
            val started = QemuNative.startVm(runtimeHandle, vmId)
            val result = JSObject()
            result.put("started", started)
            result.put("status", QemuNative.getVmStatus(runtimeHandle, vmId).name)
            result.put("error", if (started) "" else QemuNative.getRuntimeError(runtimeHandle))
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось запустить VM: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun stopVm(call: PluginCall) {
        val vmId = call.getString("vmId")
        if (vmId.isNullOrBlank()) {
            call.reject("vmId обязателен")
            return
        }
        try {
            val stopped = QemuNative.stopVm(runtimeHandle, vmId)
            val result = JSObject()
            result.put("stopped", stopped)
            result.put("status", QemuNative.getVmStatus(runtimeHandle, vmId).name)
            result.put("error", if (stopped) "" else QemuNative.getRuntimeError(runtimeHandle))
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось остановить VM: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun getVmStatus(call: PluginCall) {
        val vmId = call.getString("vmId")
        if (vmId.isNullOrBlank()) {
            call.reject("vmId обязателен")
            return
        }
        try {
            val result = JSObject()
            result.put("status", QemuNative.getVmStatus(runtimeHandle, vmId).name)
            result.put("error", QemuNative.getRuntimeError(runtimeHandle))
            call.resolve(result)
        } catch (error: Throwable) {
            call.reject("Не удалось получить статус VM: ${error.message ?: error.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun deleteIso(call: PluginCall) {
        val id = call.getString("id")
        if (id.isNullOrBlank()) {
            call.reject("id обязателен")
            return
        }
        val file = File(context.filesDir, "isos/$id.iso")
        val result = JSObject()
        result.put("deleted", !file.exists() || file.delete())
        call.resolve(result)
    }

    @PluginMethod
    fun clearNativeFiles(call: PluginCall) {
        val directories = listOf(
            File(context.filesDir, "isos"),
            File(context.filesDir, "disks"),
            File(context.filesDir, "logs"),
        )
        var deleted = true
        directories.forEach { directory ->
            directory.listFiles()?.forEach { deleted = it.deleteRecursively() && deleted }
        }
        val result = JSObject()
        result.put("deleted", deleted)
        call.resolve(result)
    }

    @PluginMethod
    fun deleteDisk(call: PluginCall) {
        val path = call.getString("path")
        val vmId = call.getString("vmId")
        val diskPath = path?.takeIf { it.isNotBlank() }
            ?: vmId?.let { File(context.filesDir, "disks/$it.raw").absolutePath }
        if (diskPath.isNullOrBlank()) {
            call.reject("Путь диска или vmId обязателен")
            return
        }
        val deleted = QemuNative.deleteDiskImage(runtimeHandle, diskPath)
        val result = JSObject()
        result.put("deleted", deleted)
        call.resolve(result)
    }
}
