export interface VmConfiguration {
  id: string;
  name: string;
  os: string;
  vcpu: number;
  memoryMiB: number;
  diskGiB: number;
  isoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IsoImage {
  id: string;
  name: string;
  sizeBytes: number;
  registeredAt: string;
  contentStored?: boolean;
}

export interface VmData {
  machines: VmConfiguration[];
  isos: IsoImage[];
}

const storageKey = 'oemulator.vm-data.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isVmConfiguration(value: unknown): value is VmConfiguration {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.os === 'string'
    && Number.isInteger(value.vcpu)
    && Number.isInteger(value.memoryMiB)
    && Number.isInteger(value.diskGiB)
    && (typeof value.isoId === 'string' || value.isoId === null)
    && typeof value.createdAt === 'string'
    && typeof value.updatedAt === 'string';
}

function isIsoImage(value: unknown): value is IsoImage {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && Number.isFinite(value.sizeBytes)
    && typeof value.registeredAt === 'string'
    && (value.contentStored === undefined || typeof value.contentStored === 'boolean');
}

export function loadVmData(): VmData {
  const raw = window.localStorage.getItem(storageKey);
  if (raw === null) return { machines: [], isos: [] };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Сохранённые данные повреждены: не удалось прочитать формат JSON.');
  }
  if (!isRecord(parsed)
    || !Array.isArray(parsed.machines)
    || !parsed.machines.every(isVmConfiguration)
    || !Array.isArray(parsed.isos)
    || !parsed.isos.every(isIsoImage)) {
    throw new Error('Сохранённые данные имеют неизвестный или некорректный формат.');
  }
  return { machines: parsed.machines, isos: parsed.isos };
}

export function saveVmData(data: VmData): void {
  window.localStorage.setItem(storageKey, JSON.stringify(data));
}
