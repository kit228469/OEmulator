import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  CircleHelp,
  Cpu,
  Disc3,
  FileText,
  FolderOpen,
  HardDrive,
  LayoutDashboard,
  MemoryStick,
  Monitor,
  Pencil,
  Play,
  Plus,
  Power,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react';
import { GlassCard } from './components/GlassCard';
import { MachineEditor, type MachineDraft } from './components/MachineEditor';
import { clearIsoFiles, deleteIsoFile, loadIsoFile, saveIsoFile } from './iso-storage';
import {
  configureAndCreateDisk,
  clearNativeFiles,
  deleteNativeDisk,
  deleteNativeIso,
  getNativeVmStatus,
  initializeQemu,
  startNativeVm,
  stopNativeVm,
  stageIso,
  type NativeVmStatus,
} from './qemu-runtime';
import {
  loadVmData,
  saveVmData,
  type IsoImage,
  type VmConfiguration,
} from './vm-storage';

type Tab = 'overview' | 'machines' | 'isos' | 'storage' | 'settings';
type MachinePage = { kind: 'settings' | 'display'; machineId: string };
type EditorReturn = 'list' | 'settings';

const navigation: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'machines', label: 'Виртуальные машины', icon: Monitor },
  { id: 'isos', label: 'Библиотека ISO', icon: Disc3 },
  { id: 'storage', label: 'Хранилище', icon: FolderOpen },
  { id: 'settings', label: 'Настройки', icon: Settings },
];

const emptyDraft: MachineDraft = {
  name: '',
  os: 'Ubuntu',
  vcpu: '2',
  memoryMiB: '4096',
  diskGiB: '32',
  isoId: '',
};

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'На устройстве недостаточно свободного места.';
  }
  if (error instanceof DOMException && error.name === 'SecurityError') {
    return 'Android запретил доступ к локальному хранилищу.';
  }
  return error instanceof Error ? error.message : 'Произошла неизвестная ошибка.';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} МиБ`;
  return `${(bytes / 1024 ** 3).toFixed(2)} ГиБ`;
}

function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(new Date(isoDate));
}

function formatMemory(memoryMiB: number): string {
  return memoryMiB >= 1024
    ? `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(memoryMiB / 1024)} ГиБ`
    : `${memoryMiB} МиБ`;
}

export default function App() {
  const [stored, setStored] = useState(() => {
    try {
      return { ...loadVmData(), ready: true, error: null as string | null };
    } catch (error) {
      return {
        machines: [] as VmConfiguration[],
        isos: [] as IsoImage[],
        ready: false,
        error: errorMessage(error),
      };
    }
  });
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [machinePage, setMachinePage] = useState<MachinePage | null>(null);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<MachineDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorReturn, setEditorReturn] = useState<EditorReturn>('list');
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [runtime, setRuntime] = useState({
    available: false,
    abi: '',
    error: 'Проверка нативной среды QEMU...',
  });
  const [vmStatuses, setVmStatuses] = useState<Record<string, NativeVmStatus>>({});

  useEffect(() => {
    void initializeQemu().then(setRuntime);
  }, []);

  const configuredDiskGiB = useMemo(
    () => stored.machines.reduce((total, machine) => total + machine.diskGiB, 0),
    [stored.machines],
  );
  const savedIsoBytes = useMemo(
    () => stored.isos
      .filter((iso) => iso.contentStored)
      .reduce((total, iso) => total + iso.sizeBytes, 0),
    [stored.isos],
  );
  const filteredMachines = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('ru-RU');
    return stored.machines.filter((machine) =>
      `${machine.name} ${machine.os}`.toLocaleLowerCase('ru-RU').includes(normalizedQuery),
    );
  }, [query, stored.machines]);
  const currentMachine = machinePage
    ? stored.machines.find((machine) => machine.id === machinePage.machineId)
    : undefined;

  function persist(machines: VmConfiguration[], isos: IsoImage[]): boolean {
    if (!stored.ready) {
      setActionError('Сохранённые данные не прочитаны. Изменения отключены, чтобы не потерять их.');
      return false;
    }
    try {
      saveVmData({ machines, isos });
      setStored({ machines, isos, ready: true, error: null });
      setActionError('');
      return true;
    } catch (error) {
      setActionError(`Не удалось сохранить изменения: ${errorMessage(error)}`);
      return false;
    }
  }

  function navigate(tab: Tab) {
    setActiveTab(tab);
    setMachinePage(null);
    setDraft(null);
    setEditingId(null);
    setActionError('');
  }

  function openCreateForm() {
    setActiveTab('machines');
    setMachinePage(null);
    setEditingId(null);
    setEditorReturn('list');
    setDraft({ ...emptyDraft });
    setFormError('');
    setActionError('');
  }

  function openMachineSettings(machine: VmConfiguration) {
    setActiveTab('machines');
    setDraft(null);
    setMachinePage({ kind: 'settings', machineId: machine.id });
    setActionError('');
  }

  function openEditForm(machine: VmConfiguration) {
    setEditingId(machine.id);
    setEditorReturn('settings');
    setMachinePage(null);
    setDraft({
      name: machine.name,
      os: machine.os,
      vcpu: String(machine.vcpu),
      memoryMiB: String(machine.memoryMiB),
      diskGiB: String(machine.diskGiB),
      isoId: machine.isoId ?? '',
    });
    setFormError('');
    setActionError('');
  }

  function closeEditor() {
    const previousPage = editorReturn === 'settings' && editingId
      ? { kind: 'settings' as const, machineId: editingId }
      : null;
    setDraft(null);
    setEditingId(null);
    setFormError('');
    setMachinePage(previousPage);
    if (!previousPage) setActiveTab('machines');
  }

  function updateDraft(field: keyof MachineDraft, value: string) {
    setDraft((current) => current ? { ...current, [field]: value } : current);
    setFormError('');
  }

  function handleSaveMachine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;

    const name = draft.name.trim();
    const vcpu = Number(draft.vcpu);
    const memoryMiB = Number(draft.memoryMiB);
    const diskGiB = Number(draft.diskGiB);
    if (!name) {
      setFormError('Укажите название виртуальной машины.');
      return;
    }
    if (!Number.isInteger(vcpu) || vcpu < 1 || vcpu > 64) {
      setFormError('Число ядер должно быть целым от 1 до 64.');
      return;
    }
    if (!Number.isInteger(memoryMiB) || memoryMiB < 512 || memoryMiB > 262144) {
      setFormError('Объём памяти должен быть целым от 512 до 262144 МиБ.');
      return;
    }
    if (!Number.isInteger(diskGiB) || diskGiB < 4 || diskGiB > 2048) {
      setFormError('Размер диска должен быть целым от 4 до 2048 ГиБ.');
      return;
    }
    if (draft.isoId && !stored.isos.some((iso) => iso.id === draft.isoId)) {
      setFormError('Выбранный ISO отсутствует в библиотеке. Выберите другой образ или «Не выбран».');
      return;
    }

    const previous = stored.machines.find((machine) => machine.id === editingId);
    const now = new Date().toISOString();
    const machine: VmConfiguration = {
      id: previous?.id ?? crypto.randomUUID(),
      name,
      os: draft.os,
      vcpu,
      memoryMiB,
      diskGiB,
      isoId: draft.isoId || null,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
    const machines = previous
      ? stored.machines.map((item) => (item.id === previous.id ? machine : item))
      : [...stored.machines, machine];

    if (persist(machines, stored.isos)) {
      const returnPage = editorReturn === 'settings' && editingId
        ? { kind: 'settings' as const, machineId: editingId }
        : null;
      setDraft(null);
      setEditingId(null);
      setMachinePage(returnPage);
      setActiveTab('machines');
    }
  }

  function handleDeleteMachine(machine: VmConfiguration) {
    if (!window.confirm(`Удалить конфигурацию «${machine.name}»?`)) return;
    if (persist(stored.machines.filter((item) => item.id !== machine.id), stored.isos)) {
      void deleteNativeDisk(machine.id);
      if (machinePage?.machineId === machine.id) setMachinePage(null);
      setDraft(null);
    }
  }

  async function handleIsoSelection(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setActionError('');
    if (!file.name.toLowerCase().endsWith('.iso')) {
      setActionError('Выберите файл с расширением .iso.');
      return;
    }
    if (file.size === 0) {
      setActionError('Выбранный ISO-файл пуст.');
      return;
    }

    const image: IsoImage = {
      id: crypto.randomUUID(),
      name: file.name,
      sizeBytes: file.size,
      registeredAt: new Date().toISOString(),
      contentStored: true,
    };
    try {
      await saveIsoFile(image.id, file);
      if (!persist(stored.machines, [...stored.isos, image])) {
        await deleteIsoFile(image.id);
        return;
      }
      if (runtime.available) {
        await stageIso(image.id, file);
      }
    } catch (error) {
      setActionError(`Не удалось импортировать ISO: ${errorMessage(error)}`);
    }
  }

  function handleDeleteIso(image: IsoImage) {
    const assignedTo = stored.machines.filter((machine) => machine.isoId === image.id);
    if (assignedTo.length > 0) {
      setActionError(`ISO «${image.name}» выбран в настройках: ${assignedTo.map((machine) => machine.name).join(', ')}. Сначала измените эти конфигурации.`);
      return;
    }
    if (!window.confirm(`Удалить ISO «${image.name}» из библиотеки?`)) return;
    if (!persist(stored.machines, stored.isos.filter((item) => item.id !== image.id))) return;
    void deleteNativeIso(image.id);
    void deleteIsoFile(image.id).catch((error: unknown) => {
      setActionError(`Запись удалена, но не удалось очистить файл ISO: ${errorMessage(error)}`);
    });
  }

  async function handleStartMachine(machine: VmConfiguration) {
    setActionError('');
    if (!runtime.available) {
      setActionError(runtime.error || 'Нативная среда QEMU недоступна.');
      return;
    }

    let installerIsoPath: string | null = null;
    if (machine.isoId) {
      try {
        const iso = await loadIsoFile(machine.isoId);
        if (!iso) {
          setActionError('Файл ISO не сохранён в Android-хранилище. Импортируйте его снова.');
          return;
        }
        installerIsoPath = await stageIso(machine.isoId, iso);
      } catch (error) {
        setActionError(`Не удалось подготовить ISO: ${errorMessage(error)}`);
        return;
      }
    }

    try {
      setVmStatuses((current) => ({ ...current, [machine.id]: 'STARTING' }));
      const disk = await configureAndCreateDisk(machine, installerIsoPath);
      if (disk.error) {
        setVmStatuses((current) => ({ ...current, [machine.id]: 'FAILED' }));
        setActionError(disk.error);
        return;
      }
      const started = await startNativeVm(machine.id);
      setVmStatuses((current) => ({ ...current, [machine.id]: started.status }));
      if (!started.started) {
        setVmStatuses((current) => ({ ...current, [machine.id]: 'FAILED' }));
        setActionError(started.error || 'QEMU не удалось запустить процесс.');
        return;
      }
      window.setTimeout(() => {
        void getNativeVmStatus(machine.id).then((status) => {
          setVmStatuses((current) => ({ ...current, [machine.id]: status.status }));
          if (status.error) setActionError(status.error);
        });
      }, 1000);
    } catch (error) {
      setVmStatuses((current) => ({ ...current, [machine.id]: 'FAILED' }));
      setActionError(`Не удалось запустить VM: ${errorMessage(error)}`);
    }
  }

  async function handleStopMachine(machine: VmConfiguration) {
    setActionError('');
    try {
      setVmStatuses((current) => ({ ...current, [machine.id]: 'STOPPING' }));
      const stopped = await stopNativeVm(machine.id);
      setVmStatuses((current) => ({ ...current, [machine.id]: stopped.status }));
      if (!stopped.stopped) {
        setVmStatuses((current) => ({ ...current, [machine.id]: 'FAILED' }));
        setActionError(stopped.error || 'Не удалось остановить процесс QEMU.');
      }
    } catch (error) {
      setVmStatuses((current) => ({ ...current, [machine.id]: 'FAILED' }));
      setActionError(`Не удалось остановить VM: ${errorMessage(error)}`);
    }
  }

  function handleClearData() {
    if (!window.confirm('Удалить все сохранённые конфигурации и ISO-файлы с этого устройства?')) return;
    if (!persist([], [])) return;
    void clearNativeFiles();
    void clearIsoFiles().catch((error: unknown) => {
      setActionError(`Конфигурации удалены, но не удалось очистить файлы ISO: ${errorMessage(error)}`);
    });
  }

  const pageTitle = draft
    ? editingId ? 'Настройки виртуальной машины' : 'Создание виртуальной машины'
    : machinePage
      ? machinePage.kind === 'settings' ? 'Параметры виртуальной машины' : 'Экран виртуальной машины'
      : navigation.find((item) => item.id === activeTab)?.label ?? 'Обзор';
  const pageDescription = draft
    ? 'Настройте сохраняемую конфигурацию.'
    : machinePage?.kind === 'settings'
      ? 'Параметры конфигурации и возможности текущей сборки.'
      : machinePage?.kind === 'display'
        ? 'Состояние экранного вывода и журнал QEMU.'
        : activeTab === 'overview'
          ? 'Ваша лаборатория виртуальных систем.'
          : 'Управление конфигурациями OEmulator.';

  return (
    <main className="shell">
      <aside className="sidebar glass">
        <div className="brand">
          <div className="brandmark"><Cpu size={21} /></div>
          <div><b>OEmulator</b><small>СТУДИЯ ВИРТУАЛИЗАЦИИ</small></div>
        </div>
        <div className="navlabel">РАБОЧАЯ ОБЛАСТЬ</div>
        <nav aria-label="Основная навигация">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`navitem ${activeTab === id && !machinePage && !draft ? 'active' : ''}`}
              onClick={() => navigate(id)}
              aria-current={activeTab === id && !machinePage && !draft ? 'page' : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'machines' && stored.machines.length > 0 && <i>{stored.machines.length}</i>}
            </button>
          ))}
        </nav>
        <div className="sidebottom glass-soft">
          <div className="orb"><Sparkles size={16} /></div>
          <b>Виртуальная лаборатория</b>
          <p>{runtime.available ? 'Нативная среда QEMU обнаружена. Доступна проверенная логика запуска.' : 'Конфигурации сохраняются на устройстве; реальный запуск требует собранный QEMU.'}</p>
          <span className="version">CAPACITOR · ANDROID 7+</span>
        </div>
      </aside>

      <section className="content">
        <header>
          <div className="crumb">OEmulator <ChevronRight size={14} /> <b>{pageTitle}</b></div>
          <div className="headright">
            <span className="status"><i /> {runtime.available ? `QEMU готов · ${runtime.abi}` : 'QEMU не подключён'}</span>
            <button className="avatar" aria-label="Открыть настройки" onClick={() => navigate('settings')}>OE</button>
          </div>
        </header>

        <div className={`welcome ${draft || machinePage ? 'welcome-subpage' : ''}`}>
          <div>
            <div className="eyebrow"><Sparkles size={14} /> ВАША ВИРТУАЛЬНАЯ ЛАБОРАТОРИЯ</div>
            <h1>{activeTab === 'overview' && !draft && !machinePage ? 'Настройте свою лабораторию.' : pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          {!draft && !machinePage && activeTab !== 'settings' && (
            <button className="primary" onClick={openCreateForm} disabled={!stored.ready}>
              <Plus size={18} /> Создать виртуальную машину
            </button>
          )}
        </div>

        {!stored.ready && (
          <div className="notice error-notice" role="alert">
            <AlertCircle size={18} />
            <div><b>Не удалось прочитать сохранённые данные.</b><p>{stored.error} Данные не изменены.</p></div>
          </div>
        )}
        {actionError && (
          <div className="notice error-notice" role="alert">
            <AlertCircle size={18} /><p>{actionError}</p>
            <button className="icon-button" onClick={() => setActionError('')} aria-label="Закрыть сообщение"><X size={16} /></button>
          </div>
        )}

        {draft && (
          <MachineEditor
            draft={draft}
            isEditing={editingId !== null}
            isos={stored.isos}
            error={formError}
            onChange={updateDraft}
            onSubmit={handleSaveMachine}
            onCancel={closeEditor}
          />
        )}

        {!draft && machinePage?.kind === 'settings' && currentMachine && (
          <MachineSettings
            machine={currentMachine}
            iso={stored.isos.find((image) => image.id === currentMachine.isoId)}
            onBack={() => setMachinePage(null)}
            onEdit={() => openEditForm(currentMachine)}
            onOpenDisplay={() => setMachinePage({ kind: 'display', machineId: currentMachine.id })}
            onDelete={() => handleDeleteMachine(currentMachine)}
          />
        )}

        {!draft && machinePage?.kind === 'display' && currentMachine && (
          <MachineDisplay
            machine={currentMachine}
            onBack={() => setMachinePage({ kind: 'settings', machineId: currentMachine.id })}
          />
        )}

        {!draft && machinePage && !currentMachine && (
          <EmptyState
            icon={Monitor}
            title="Конфигурация не найдена"
            detail="Возможно, она была удалена."
            action="К списку виртуальных машин"
            onAction={() => navigate('machines')}
          />
        )}

        {!draft && !machinePage && activeTab === 'overview' && (
          <Overview
            machines={stored.machines}
            isos={stored.isos}
            configuredDiskGiB={configuredDiskGiB}
            onCreate={openCreateForm}
            onOpenMachines={() => navigate('machines')}
            onOpenIsos={() => navigate('isos')}
            onOpenSettings={() => navigate('settings')}
            onMachineSettings={openMachineSettings}
            onDeleteMachine={handleDeleteMachine}
            ready={stored.ready}
            runtimeAvailable={runtime.available}
            runtimeAbi={runtime.abi}
            vmStatuses={vmStatuses}
            onStartMachine={handleStartMachine}
            onStopMachine={handleStopMachine}
          />
        )}

        {!draft && !machinePage && activeTab === 'machines' && (
          <section aria-labelledby="machines-heading">
            <div className="page-toolbar">
              <div><h2 id="machines-heading">Ваши конфигурации</h2><p>Настроенные машины отдельно от работающих сеансов.</p></div>
              <label className="searchbox"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по названию или ОС" aria-label="Поиск виртуальных машин" /></label>
            </div>
            {filteredMachines.length === 0 ? (
              <EmptyState
                icon={Monitor}
                title={query ? 'Совпадений нет' : 'Виртуальных машин пока нет'}
                detail={query ? 'Измените поисковый запрос.' : 'Создайте первую конфигурацию. Она сохранится на устройстве, но не запустится без среды QEMU.'}
                action={query ? undefined : 'Создать виртуальную машину'}
                onAction={openCreateForm}
                disabled={!stored.ready}
              />
            ) : (
              <div className="machinegrid machine-list">
                {filteredMachines.map((machine) => (
                  <MachineCard
                    key={machine.id}
                    machine={machine}
                    iso={stored.isos.find((image) => image.id === machine.isoId)}
                    disabled={!stored.ready}
                    onSettings={openMachineSettings}
                    onDelete={handleDeleteMachine}
                    runtimeAvailable={runtime.available}
                    runtimeStatus={vmStatuses[machine.id]}
                    onStart={() => handleStartMachine(machine)}
                    onStop={() => handleStopMachine(machine)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {!draft && !machinePage && activeTab === 'isos' && (
          <IsoLibrary
            isos={stored.isos}
            machines={stored.machines}
            disabled={!stored.ready}
            onSelect={handleIsoSelection}
            onDelete={handleDeleteIso}
          />
        )}

        {!draft && !machinePage && activeTab === 'storage' && (
          <StoragePage
            machines={stored.machines}
            isos={stored.isos}
            configuredDiskGiB={configuredDiskGiB}
            savedIsoBytes={savedIsoBytes}
          />
        )}

        {!draft && !machinePage && activeTab === 'settings' && (
          <ApplicationSettings
            ready={stored.ready}
            onClearData={handleClearData}
            runtime={runtime}
          />
        )}

        <footer>
          <span>OEmulator <b>0.1.0</b></span>
          <span><CircleHelp size={14} /> {runtime.available ? `Среда QEMU: ${runtime.abi}` : 'Среда QEMU не подключена'}</span>
        </footer>
      </section>
    </main>
  );
}

function Overview({
  machines,
  isos,
  configuredDiskGiB,
  onCreate,
  onOpenMachines,
  onOpenIsos,
  onOpenSettings,
  onMachineSettings,
  onDeleteMachine,
  ready,
  runtimeAvailable,
  runtimeAbi,
  vmStatuses,
  onStartMachine,
  onStopMachine,
}: {
  machines: VmConfiguration[];
  isos: IsoImage[];
  configuredDiskGiB: number;
  onCreate: () => void;
  onOpenMachines: () => void;
  onOpenIsos: () => void;
  onOpenSettings: () => void;
  onMachineSettings: (machine: VmConfiguration) => void;
  onDeleteMachine: (machine: VmConfiguration) => void;
  ready: boolean;
  runtimeAvailable: boolean;
  runtimeAbi: string;
  vmStatuses: Record<string, NativeVmStatus>;
  onStartMachine: (machine: VmConfiguration) => void;
  onStopMachine: (machine: VmConfiguration) => void;
}) {
  return (
    <>
      <div className="stats">
        <GlassCard className="stat">
          <div className="staticon"><Monitor /></div>
          <span>ВИРТУАЛЬНЫЕ МАШИНЫ</span>
          <strong>{String(machines.length).padStart(2, '0')}</strong>
          <small>Сохранённые конфигурации</small>
        </GlassCard>
        <GlassCard className="stat">
          <div className="staticon violet"><Activity /></div>
          <span>РАБОЧАЯ СРЕДА QEMU</span>
          <strong className="stat-word">{runtimeAvailable ? 'Готова' : 'Не подключена'}</strong>
          <small>{runtimeAvailable ? `Найдена ABI ${runtimeAbi}` : 'Сеансы не имитируются'}</small>
        </GlassCard>
        <GlassCard className="stat">
          <div className="staticon cyan"><HardDrive /></div>
          <span>ЗАДАННЫЙ РАЗМЕР ДИСКОВ</span>
          <strong>{configuredDiskGiB} <em>ГиБ</em></strong>
          <small>Ёмкость конфигураций, не файлы дисков</small>
        </GlassCard>
      </div>

      <div className="sectionhead">
        <div><h2>Виртуальные машины</h2><p>Последние сохранённые конфигурации.</p></div>
        <button className="textbtn" onClick={onOpenMachines}>Все машины <ChevronRight size={15} /></button>
      </div>
      {machines.length === 0 ? (
        <EmptyState
          icon={Monitor}
          title="Создайте первую виртуальную машину"
          detail="Задайте ОС, процессор, память, диск и установочный ISO."
          action="Создать виртуальную машину"
          onAction={onCreate}
          disabled={!ready}
        />
      ) : (
        <div className="machinegrid">
          {machines.slice(0, 3).map((machine) => (
            <MachineCard
              key={machine.id}
              machine={machine}
              iso={isos.find((image) => image.id === machine.isoId)}
              disabled={!ready}
              onSettings={onMachineSettings}
              onDelete={onDeleteMachine}
              runtimeAvailable={runtimeAvailable}
              runtimeStatus={vmStatuses[machine.id]}
              onStart={() => onStartMachine(machine)}
              onStop={() => onStopMachine(machine)}
            />
          ))}
          <button className="addmachine glass" onClick={onCreate} disabled={!ready}>
            <div><Plus size={22} /></div><b>Создать виртуальную машину</b><span>Настроить новую систему</span>
          </button>
        </div>
      )}

      <div className="sectionhead lower">
        <div><h2>Недавно запущенные</h2><p>Здесь появятся сеансы после подключения реальной среды QEMU.</p></div>
      </div>
      <div className="notice info-notice recent-empty">
        <Power size={17} /><p>Запусков пока нет: QEMU не подключён, поэтому приложение не меняет статус машин на «Работает».</p>
      </div>

      <div className="sectionhead lower"><div><h2>Быстрый доступ</h2><p>Библиотека образов и параметры приложения.</p></div></div>
      <div className="quickgrid">
        <QuickLink icon={Disc3} title="Библиотека ISO" detail={`${isos.length} записей · локальные файлы`} onClick={onOpenIsos} />
        <QuickLink icon={Settings} title="Настройки приложения" detail="Хранилище и возможности среды QEMU" onClick={onOpenSettings} />
      </div>
    </>
  );
}

function MachineCard({
  machine,
  iso,
  disabled,
  runtimeAvailable,
  runtimeStatus,
  onSettings,
  onDelete,
  onStart,
  onStop,
}: {
  machine: VmConfiguration;
  iso?: IsoImage;
  disabled: boolean;
  runtimeAvailable: boolean;
  runtimeStatus?: NativeVmStatus;
  onSettings: (machine: VmConfiguration) => void;
  onDelete: (machine: VmConfiguration) => void;
  onStart: () => void;
  onStop: () => void;
}) {
  const statusLabels: Record<NativeVmStatus, string> = {
    UNKNOWN: 'Статус неизвестен',
    STOPPED: 'Остановлена',
    STARTING: 'Запускается',
    RUNNING: 'Работает',
    STOPPING: 'Останавливается',
    FAILED: 'Ошибка',
  };
  const status = runtimeStatus ?? 'STOPPED';
  return (
    <GlassCard className="machine vm-card">
      <div className="machine-top">
        <div className={`osicon ${machine.os === 'Fedora' ? 'purple' : machine.os === 'Windows' ? 'cyan' : ''}`} aria-hidden="true">
          {machine.os === 'Windows' ? '⊞' : machine.os.slice(0, 1).toUpperCase()}
        </div>
        <span className="configured-badge">Настроена</span>
      </div>
      <h3 title={machine.name}>{machine.name}</h3>
      <p className="machine-os">{machine.os}</p>
      <div className="vm-spec-grid">
        <div><Cpu size={14} /><b>{machine.vcpu}</b><small>{machine.vcpu === 1 ? 'ядро' : 'ядра'}</small></div>
        <div><MemoryStick size={14} /><b>{formatMemory(machine.memoryMiB)}</b><small>ОЗУ</small></div>
        <div><HardDrive size={14} /><b>{machine.diskGiB} ГиБ</b><small>диск</small></div>
      </div>
      <p className="machine-iso">{iso ? `ISO: ${iso.name}` : 'ISO не выбран'}</p>
      <div className="machine-foot vm-card-footer">
        <span className="dotlabel"><i /> {statusLabels[status]}</span>
        <div className="machine-actions">
          <button className="vm-action-button" onClick={onStart} disabled={disabled || !runtimeAvailable || status === 'RUNNING' || status === 'STARTING'} title={runtimeAvailable ? 'Запустить реальный процесс QEMU' : 'Среда QEMU не подключена'} aria-label={`Запустить ${machine.name}`}><Play size={15} /><span>Запустить</span></button>
          <button className="vm-action-button" onClick={onStop} disabled={disabled || !runtimeAvailable || (status !== 'RUNNING' && status !== 'STARTING' && status !== 'FAILED')} title={runtimeAvailable ? 'Остановить процесс QEMU' : 'Среда QEMU не подключена'} aria-label={`Остановить ${machine.name}`}><Power size={15} /><span>Остановить</span></button>
          <button className="vm-action-button" onClick={() => onSettings(machine)} disabled={disabled} aria-label={`Настройки: ${machine.name}`}><Settings size={15} /><span>Настройки</span></button>
          <button className="vm-action-button danger" onClick={() => onDelete(machine)} disabled={disabled} aria-label={`Удалить ${machine.name}`}><Trash2 size={15} /><span>Удалить</span></button>
        </div>
      </div>
      <small className="runtime-hint">{runtimeAvailable ? 'Статус получен от нативного процесса QEMU.' : 'Статус недоступен: исполняемый QEMU не найден.'}</small>
    </GlassCard>
  );
}

function MachineSettings({
  machine,
  iso,
  onBack,
  onEdit,
  onOpenDisplay,
  onDelete,
}: {
  machine: VmConfiguration;
  iso?: IsoImage;
  onBack: () => void;
  onEdit: () => void;
  onOpenDisplay: () => void;
  onDelete: () => void;
}) {
  return (
    <section className="detail-page" aria-labelledby="vm-settings-heading">
      <div className="detail-toolbar">
        <button className="secondary-button back-button" onClick={onBack}><ArrowLeft size={16} /> К списку</button>
        <span className="configured-badge">Конфигурация сохранена · не запущена</span>
      </div>
      <div className="vm-settings-heading">
        <div className="osicon">{machine.os.slice(0, 1).toUpperCase()}</div>
        <div><h2 id="vm-settings-heading">{machine.name}</h2><p>{machine.os} · создана {formatDate(machine.createdAt)}</p></div>
      </div>
      <div className="vm-settings-grid">
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><Cpu size={18} /></div>
          <div><h3>Процессор</h3><p><b>{machine.vcpu}</b> {machine.vcpu === 1 ? 'ядро' : 'ядра'}</p><small>Архитектура гостевой ОС и дополнительные флаги недоступны: среда QEMU не объявляет поддерживаемые модели.</small></div>
        </GlassCard>
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><MemoryStick size={18} /></div>
          <div><h3>Оперативная память</h3><p><b>{formatMemory(machine.memoryMiB)}</b></p><small>Объём свободной памяти устройства не запрашивается. Реальное выделение произойдёт только при запуске среды QEMU.</small></div>
        </GlassCard>
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><HardDrive size={18} /></div>
          <div><h3>Накопители</h3><p>Заданная ёмкость: <b>{machine.diskGiB} ГиБ</b></p><small>Файл виртуального диска ещё не создан. Нельзя подключить или удалить физический диск до интеграции QEMU.</small></div>
        </GlassCard>
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><Disc3 size={18} /></div>
          <div><h3>Загрузочный ISO</h3><p>{iso?.name ?? 'Не выбран'}</p><small>{iso ? iso.contentStored ? 'Файл сохранён в локальном хранилище приложения.' : 'Сохранена только запись без содержимого файла.' : 'Выберите образ в настройках конфигурации.'}</small></div>
        </GlassCard>
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><Activity size={18} /></div>
          <div><h3>Загрузка системы</h3><p>BIOS / UEFI не настроены</p><small>Выбор прошивки и порядка загрузки не поддерживается текущей средой QEMU.</small></div>
        </GlassCard>
        <GlassCard className="vm-setting-card">
          <div className="setting-icon"><Wifi size={18} /></div>
          <div><h3>Дополнительные параметры</h3><p>Сеть и общие папки недоступны</p><small>Эти функции не показываются как активные до реализации в нативном слое.</small></div>
        </GlassCard>
      </div>
      <div className="detail-actions">
        <button className="primary" onClick={onEdit}><Pencil size={16} /> Изменить параметры</button>
        <button className="secondary-button" onClick={onOpenDisplay}><Monitor size={16} /> Состояние экрана и журнал</button>
        <button className="secondary-button danger-button" onClick={onDelete}><Trash2 size={16} /> Удалить конфигурацию</button>
      </div>
    </section>
  );
}

function MachineDisplay({ machine, onBack }: { machine: VmConfiguration; onBack: () => void }) {
  return (
    <section className="display-page" aria-labelledby="display-heading">
      <div className="detail-toolbar">
        <button className="secondary-button back-button" onClick={onBack}><ArrowLeft size={16} /> К настройкам машины</button>
        <span className="runtime-unavailable-badge">Среда QEMU не подключена</span>
      </div>
      <div className="display-controls">
        <div><h2 id="display-heading">{machine.name}</h2><p>Сеанс не запущен. Экран гостевой ОС отсутствует.</p></div>
        <div className="display-actions">
          <button className="secondary-button" disabled title="Нет запущенного сеанса"><Power size={15} /> Остановить</button>
          <button className="secondary-button" disabled title="Нет запущенного сеанса"><Activity size={15} /> Перезагрузить</button>
          <button className="secondary-button" disabled title="Нет видеопотока QEMU"><Monitor size={15} /> Полный экран</button>
        </div>
      </div>
      <div className="guest-display glass" role="status" aria-live="polite">
        <div className="display-empty-icon"><Monitor size={30} /></div>
        <h3>Видеовывод недоступен</h3>
        <p>Здесь появится реальный поток экрана после подключения QEMU display backend. Изображение-заглушка не используется.</p>
      </div>
      <GlassCard className="runtime-log-panel">
        <div className="log-heading"><FileText size={17} /><h3>Журнал QEMU</h3></div>
        <p>Логи недоступны: нативный процесс QEMU не запускался.</p>
      </GlassCard>
    </section>
  );
}

function IsoLibrary({
  isos,
  machines,
  disabled,
  onSelect,
  onDelete,
}: {
  isos: IsoImage[];
  machines: VmConfiguration[];
  disabled: boolean;
  onSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onDelete: (image: IsoImage) => void;
}) {
  return (
    <section aria-labelledby="isos-heading">
      <div className="page-toolbar">
        <div><h2 id="isos-heading">Библиотека образов ISO</h2><p>Импортируйте ISO с устройства; загрузка образов из интернета не выполняется.</p></div>
        <label className="primary file-picker"><Upload size={17} /> Импортировать ISO<input type="file" accept=".iso,application/x-iso9660-image" onChange={onSelect} disabled={disabled} /></label>
      </div>
      <div className="notice info-notice"><FileText size={17} /><p>Выбранные файлы сохраняются локально в хранилище приложения. Удаление файла из библиотеки не удаляет исходник из другого места.</p></div>
      {isos.length === 0 ? (
        <EmptyState icon={Disc3} title="Библиотека ISO пуста" detail="Выберите существующий .iso-файл через системный диалог. OEmulator ничего не скачивает автоматически." />
      ) : (
        <div className="record-list">
          {isos.map((image) => {
            const assignedTo = machines.filter((machine) => machine.isoId === image.id);
            return (
              <GlassCard className="record-row" key={image.id}>
                <div className="record-icon"><Disc3 size={19} /></div>
                <div className="record-main">
                  <b>{image.name}</b>
                  <small>{formatBytes(image.sizeBytes)} · добавлен {formatDate(image.registeredAt)} · {image.contentStored ? 'файл сохранён' : 'только запись'}</small>
                  {assignedTo.length > 0 && <small>Выбран: {assignedTo.map((machine) => machine.name).join(', ')}</small>}
                </div>
                <button className="icon-button danger" onClick={() => onDelete(image)} disabled={disabled} aria-label={`Удалить ISO ${image.name}`} title="Удалить из локальной библиотеки"><Trash2 size={17} /></button>
              </GlassCard>
            );
          })}
        </div>
      )}
    </section>
  );
}

function StoragePage({
  machines,
  isos,
  configuredDiskGiB,
  savedIsoBytes,
}: {
  machines: VmConfiguration[];
  isos: IsoImage[];
  configuredDiskGiB: number;
  savedIsoBytes: number;
}) {
  const metadataOnlyCount = isos.filter((iso) => !iso.contentStored).length;
  return (
    <section aria-labelledby="storage-heading">
      <div className="page-toolbar"><div><h2 id="storage-heading">Хранилище приложения</h2><p>Реально сохранённые файлы отделены от параметров конфигураций.</p></div></div>
      <div className="storage-grid">
        <GlassCard className="storage-card"><div className="storage-heading"><div className="staticon"><HardDrive /></div><span>ЗАДАННЫЙ РАЗМЕР ДИСКОВ</span></div><strong>{configuredDiskGiB} <em>ГиБ</em></strong><p>{machines.length} конфигураций. Файлы дисков не созданы; отображается только выбранная ёмкость.</p></GlassCard>
        <GlassCard className="storage-card"><div className="storage-heading"><div className="staticon cyan"><Disc3 /></div><span>СОДЕРЖИМОЕ ИМПОРТИРОВАННЫХ ISO</span></div><strong>{formatBytes(savedIsoBytes)}</strong><p>{isos.length} записей в библиотеке; только содержимое новых импортов сохранено в IndexedDB.</p></GlassCard>
      </div>
      {metadataOnlyCount > 0 && <div className="notice info-notice"><AlertCircle size={17} /><p>{metadataOnlyCount} старых записей содержат только имя и размер; их нужно импортировать повторно, чтобы сохранить файл.</p></div>}
      <div className="notice info-notice"><AlertCircle size={17} /><p>Создание виртуальных дисков и подключение ISO к гостевой системе требуют нативной среды QEMU, которой пока нет.</p></div>
    </section>
  );
}

function ApplicationSettings({ ready, onClearData, runtime }: {
  ready: boolean;
  onClearData: () => void;
  runtime: { available: boolean; abi: string; error: string };
}) {
  return (
    <section aria-labelledby="settings-heading">
      <div className="page-toolbar"><div><h2 id="settings-heading">Настройки приложения</h2><p>Состояние Android-оболочки и подключённых возможностей.</p></div></div>
      <div className="settings-list">
        <GlassCard className="setting-row"><div className="setting-icon"><Activity size={18} /></div><div><b>Нативная среда QEMU</b><small>{runtime.available ? 'JNI-библиотека загружена и исполняемый QEMU найден.' : runtime.error}</small></div><span className="settings-value">{runtime.available ? 'Доступна' : 'Недоступна'}</span></GlassCard>
        <GlassCard className="setting-row"><div className="setting-icon"><Cpu size={18} /></div><div><b>ABI Android-приложения</b><small>Подготовлены цели сборки хоста. Они не означают поддержку таких же архитектур гостевых ОС.</small></div><span className="settings-value">arm64-v8a · x86_64</span></GlassCard>
        <GlassCard className="setting-row"><div className="setting-icon"><MemoryStick size={18} /></div><div><b>Архитектура гостевой ОС</b><small>Не выбирается, пока нативная среда QEMU не объявит реально поддерживаемые варианты.</small></div><span className="settings-value">Не объявлена</span></GlassCard>
        <GlassCard className="setting-row"><div className="setting-icon"><FolderOpen size={18} /></div><div><b>Постоянное хранилище</b><small>Настройки хранятся локально; содержимое ISO — в IndexedDB WebView.</small></div><span className="settings-value">{ready ? 'Доступно' : 'Ошибка чтения'}</span></GlassCard>
        <GlassCard className="setting-row"><div className="setting-icon"><Activity size={18} /></div><div><b>KVM и TCG</b><small>KVM доступен только если устройство и ядро Android его предоставляют приложению. TCG требует отдельной сборки и может быть медленным.</small></div><span className="settings-value">Не настроены</span></GlassCard>
        <GlassCard className="setting-row"><div className="setting-icon"><Wifi size={18} /></div><div><b>Сеть, BIOS и UEFI</b><small>Эти возможности не отображаются как работающие функции без реализации в QEMU.</small></div><span className="settings-value">Не подключены</span></GlassCard>
      </div>
      <div className="settings-danger">
        <div><b>Удалить локальные данные</b><p>Очистить конфигурации машин и импортированные ISO с этого устройства.</p></div>
        <button className="secondary-button danger-button" onClick={onClearData} disabled={!ready}>Очистить данные</button>
      </div>
    </section>
  );
}

function EmptyState({
  icon: Icon,
  title,
  detail,
  action,
  onAction,
  disabled = false,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  action?: string;
  onAction?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="empty-state glass">
      <div className="empty-icon"><Icon size={22} /></div>
      <h3>{title}</h3><p>{detail}</p>
      {action && onAction && <button className="primary" onClick={onAction} disabled={disabled}><Plus size={16} />{action}</button>}
    </div>
  );
}

function QuickLink({ icon: Icon, title, detail, onClick }: { icon: LucideIcon; title: string; detail: string; onClick: () => void }) {
  return <button className="quick glass" onClick={onClick}><div className="quickicon"><Icon /></div><div><b>{title}</b><small>{detail}</small></div><ChevronRight /></button>;
}
