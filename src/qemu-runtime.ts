import { Capacitor, registerPlugin } from '@capacitor/core';

export type NativeVmStatus =
  | 'UNKNOWN'
  | 'STOPPED'
  | 'STARTING'
  | 'RUNNING'
  | 'STOPPING'
  | 'FAILED';

interface RuntimeStatus {
  available: boolean;
  abi: string;
  error: string;
}

interface VmPlugin {
  initialize(): Promise<RuntimeStatus>;
  stageIsoChunk(options: { id: string; base64: string; offset: number; reset: boolean }): Promise<{ path: string }>;
  configureVm(options: {
    vmId: string;
    operatingSystem: string;
    cpuCount: number;
    memoryMiB: number;
    diskSizeGiB: number;
    diskImagePath: string;
    installerIsoPath: string | null;
  }): Promise<{ configured: boolean; diskImagePath: string; error: string }>;
  createDisk(options: { path: string; sizeGiB: number }): Promise<{ created: boolean; error: string }>;
  startVm(options: { vmId: string }): Promise<{ started: boolean; status: NativeVmStatus; error: string }>;
  stopVm(options: { vmId: string }): Promise<{ stopped: boolean; status: NativeVmStatus; error: string }>;
  getVmStatus(options: { vmId: string }): Promise<{ status: NativeVmStatus; error: string }>;
  deleteIso(options: { id: string }): Promise<{ deleted: boolean }>;
  clearNativeFiles(): Promise<{ deleted: boolean }>;
  deleteDisk(options: { path: string; vmId: string }): Promise<{ deleted: boolean }>;
}

const qemuPlugin = registerPlugin<VmPlugin>('OemulatorQemu');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function initializeQemu(): Promise<RuntimeStatus> {
  if (!isNativeAndroid()) {
    return { available: false, abi: 'web', error: 'Нативная среда недоступна в веб-просмотре.' };
  }
  return qemuPlugin.initialize();
}

export async function stageIso(id: string, blob: Blob): Promise<string> {
  if (!isNativeAndroid()) throw new Error('Передача ISO доступна только в Android-приложении.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 768 * 1024;
  let path = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    let binary = '';
    for (let index = 0; index < chunk.length; index += 0x8000) {
      binary += String.fromCharCode(...chunk.subarray(index, index + 0x8000));
    }
    const response = await qemuPlugin.stageIsoChunk({
      id,
      base64: btoa(binary),
      offset,
      reset: offset === 0,
    });
    path = response.path;
  }
  return path;
}

export async function configureAndCreateDisk(
  machine: {
    id: string;
    name: string;
    os: string;
    vcpu: number;
    memoryMiB: number;
    diskGiB: number;
  },
  installerIsoPath: string | null,
): Promise<{ diskImagePath: string; error: string }> {
  if (!isNativeAndroid()) return { diskImagePath: '', error: 'Нативная среда недоступна в веб-просмотре.' };
  const configured = await qemuPlugin.configureVm({
    vmId: machine.id,
    operatingSystem: machine.os,
    cpuCount: machine.vcpu,
    memoryMiB: machine.memoryMiB,
    diskSizeGiB: machine.diskGiB,
    diskImagePath: '',
    installerIsoPath,
  });
  if (!configured.configured) return { diskImagePath: '', error: configured.error };
  const diskImagePath = configured.diskImagePath;
  const created = await qemuPlugin.createDisk({ path: diskImagePath, sizeGiB: machine.diskGiB });
  if (!created.created) return { diskImagePath: '', error: created.error };
  return { diskImagePath, error: '' };
}

export async function startNativeVm(vmId: string): Promise<{ started: boolean; status: NativeVmStatus; error: string }> {
  return qemuPlugin.startVm({ vmId });
}

export async function stopNativeVm(vmId: string): Promise<{ stopped: boolean; status: NativeVmStatus; error: string }> {
  return qemuPlugin.stopVm({ vmId });
}

export async function getNativeVmStatus(vmId: string): Promise<{ status: NativeVmStatus; error: string }> {
  return qemuPlugin.getVmStatus({ vmId });
}

export async function deleteNativeIso(id: string): Promise<void> {
  if (isNativeAndroid()) await qemuPlugin.deleteIso({ id });
}

export async function clearNativeFiles(): Promise<void> {
  if (isNativeAndroid()) await qemuPlugin.clearNativeFiles();
}

export async function deleteNativeDisk(vmId: string): Promise<void> {
  if (!isNativeAndroid()) return;
  await qemuPlugin.deleteDisk({ path: '', vmId });
}
