import { AlertCircle, Cpu, HardDrive, MemoryStick } from 'lucide-react';
import type { FormEvent } from 'react';
import type { IsoImage } from '../vm-storage';

export interface MachineDraft {
  name: string;
  os: string;
  vcpu: string;
  memoryMiB: string;
  diskGiB: string;
  isoId: string;
}

interface MachineEditorProps {
  draft: MachineDraft;
  isEditing: boolean;
  isos: IsoImage[];
  error: string;
  onChange: (field: keyof MachineDraft, value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

const operatingSystems = ['Ubuntu', 'Debian', 'Fedora', 'Windows', 'Другой'];

function bytesLabel(bytes: number): string {
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} МБ`;
  return `${(bytes / 1024 ** 3).toFixed(2)} ГБ`;
}

export function MachineEditor({
  draft,
  isEditing,
  isos,
  error,
  onChange,
  onSubmit,
  onCancel,
}: MachineEditorProps) {
  const cpu = Math.min(64, Math.max(1, Number(draft.vcpu) || 1));
  const memory = Math.min(262144, Math.max(512, Number(draft.memoryMiB) || 512));
  const disk = Math.min(2048, Math.max(4, Number(draft.diskGiB) || 4));

  return (
    <section className="editor-page glass" aria-labelledby="editor-heading">
      <div className="page-toolbar">
        <div>
          <div className="eyebrow">КОНФИГУРАЦИЯ ВИРТУАЛЬНОЙ МАШИНЫ</div>
          <h2 id="editor-heading">{isEditing ? 'Настройки виртуальной машины' : 'Создание виртуальной машины'}</h2>
          <p>Параметры будут сохранены на устройстве. Сохранение не запускает гостевую систему.</p>
        </div>
      </div>
      <form className="machine-editor-form" onSubmit={onSubmit}>
        <label className="form-field">
          Название
          <input
            autoFocus
            required
            maxLength={60}
            value={draft.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder="Например, Ubuntu для разработки"
          />
        </label>
        <label className="form-field">
          Операционная система
          <select value={draft.os} onChange={(event) => onChange('os', event.target.value)}>
            {operatingSystems.map((os) => <option key={os}>{os}</option>)}
          </select>
        </label>
        <div className="editor-spec-grid">
          <label className="form-field">
            <span><Cpu size={15} /> Ядра процессора</span>
            <input type="range" min="1" max="64" step="1" value={cpu} onChange={(event) => onChange('vcpu', event.target.value)} />
            <input type="number" min="1" max="64" step="1" value={draft.vcpu} onChange={(event) => onChange('vcpu', event.target.value)} />
          </label>
          <label className="form-field">
            <span><MemoryStick size={15} /> Оперативная память (МиБ)</span>
            <input type="range" min="512" max="262144" step="512" value={memory} onChange={(event) => onChange('memoryMiB', event.target.value)} />
            <input type="number" min="512" max="262144" step="1" value={draft.memoryMiB} onChange={(event) => onChange('memoryMiB', event.target.value)} />
          </label>
        </div>
        <label className="form-field">
          <span><HardDrive size={15} /> Ёмкость виртуального диска (ГиБ)</span>
          <input type="range" min="4" max="2048" step="4" value={disk} onChange={(event) => onChange('diskGiB', event.target.value)} />
          <input type="number" min="4" max="2048" step="1" value={draft.diskGiB} onChange={(event) => onChange('diskGiB', event.target.value)} />
          <small className="field-note">Сейчас сохраняется только размер в настройках; файл диска не создаётся.</small>
        </label>
        <label className="form-field">
          Загрузочный ISO
          <select value={draft.isoId} onChange={(event) => onChange('isoId', event.target.value)}>
            <option value="">Не выбран</option>
            {isos.map((iso) => (
              <option value={iso.id} key={iso.id}>
                {iso.name} · {bytesLabel(iso.sizeBytes)}{iso.contentStored ? '' : ' · файл не импортирован'}
              </option>
            ))}
          </select>
        </label>
        <div className="notice info-notice editor-runtime-note">
          <AlertCircle size={17} />
          <p>Архитектура гостевой ОС и режим BIOS/UEFI не предлагаются: среда QEMU пока не объявляет поддерживаемые варианты. Android-приложение собрано для arm64-v8a и x86_64 — это архитектуры хоста, а не гостевой ОС.</p>
        </div>
        {error && <div className="form-error" role="alert"><AlertCircle size={16} />{error}</div>}
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>Отмена</button>
          <button type="submit" className="primary">{isEditing ? 'Сохранить настройки' : 'Создать конфигурацию'}</button>
        </div>
      </form>
    </section>
  );
}
