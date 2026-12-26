import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Activity,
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
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import { GlassCard } from './components/GlassCard';
import {
  loadVmData,
  saveVmData,
  type IsoImage,
  type VmConfiguration,
} from './vm-storage';

type Tab = 'Overview' | 'Virtual machines' | 'ISO Library' | 'Storage' | 'Settings';

const navigation: { label: Tab; icon: LucideIcon }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Virtual machines', icon: Monitor },
  { label: 'ISO Library', icon: Disc3 },
  { label: 'Storage', icon: FolderOpen },
  { label: 'Settings', icon: Settings },
];

const operatingSystems = [
  'Ubuntu',
  'Debian',
  'Fedora',
  'Windows',
  'Other',
] as const;

type MachineDraft = {
  name: string;
  os: string;
  vcpu: string;
  memoryMiB: string;
  diskGiB: string;
  isoId: string;
};

const emptyDraft: MachineDraft = {
  name: '',
  os: 'Ubuntu',
  vcpu: '2',
  memoryMiB: '4096',
  diskGiB: '32',
  isoId: '',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(isoDate));
}

export default function App() {
  const [stored, setStored] = useState(() => {
    try {
      return { ...loadVmData(), ready: true, error: null as string | null };
    } catch (error) {
      return { machines: [] as VmConfiguration[], isos: [] as IsoImage[], ready: false, error: errorMessage(error) };
    }
  });
  const [activeTab, setActiveTab] = useState<Tab>('Overview');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<MachineDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const configuredDiskGiB = useMemo(
    () => stored.machines.reduce((total, machine) => total + machine.diskGiB, 0),
    [stored.machines],
  );
  const registeredIsoBytes = useMemo(
    () => stored.isos.reduce((total, iso) => total + iso.sizeBytes, 0),
    [stored.isos],
  );
  const filteredMachines = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return stored.machines.filter((machine) =>
      `${machine.name} ${machine.os}`.toLowerCase().includes(normalizedQuery),
    );
  }, [query, stored.machines]);

  function persist(machines: VmConfiguration[], isos: IsoImage[]): boolean {
    if (!stored.ready) {
      setActionError('Saved data could not be loaded. Changes are disabled to protect existing data.');
      return false;
    }
    try {
      saveVmData({ machines, isos });
      setStored({ machines, isos, ready: true, error: null });
      setActionError('');
      return true;
    } catch (error) {
      setActionError(`Could not save changes: ${errorMessage(error)}`);
      return false;
    }
  }

  function openCreateForm() {
    setEditingId(null);
    setDraft({ ...emptyDraft });
    setFormError('');
    setActionError('');
  }

  function openEditForm(machine: VmConfiguration) {
    setEditingId(machine.id);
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

  function closeForm() {
    setDraft(null);
    setEditingId(null);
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
      setFormError('Enter a name for this virtual machine.');
      return;
    }
    if (!Number.isInteger(vcpu) || vcpu < 1 || vcpu > 64) {
      setFormError('CPU cores must be a whole number between 1 and 64.');
      return;
    }
    if (!Number.isInteger(memoryMiB) || memoryMiB < 512 || memoryMiB > 262144) {
      setFormError('RAM must be a whole number between 512 and 262144 MiB.');
      return;
    }
    if (!Number.isInteger(diskGiB) || diskGiB < 4 || diskGiB > 2048) {
      setFormError('Virtual disk size must be a whole number between 4 and 2048 GiB.');
      return;
    }
    if (draft.isoId && !stored.isos.some((iso) => iso.id === draft.isoId)) {
      setFormError('The selected ISO is no longer in the library. Choose another ISO or select None.');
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
      closeForm();
      setActiveTab('Virtual machines');
    }
  }

  function handleDeleteMachine(machine: VmConfiguration) {
    if (!window.confirm(`Delete the configuration for “${machine.name}”?`)) return;
    persist(stored.machines.filter((item) => item.id !== machine.id), stored.isos);
  }

  function handleIsoSelection(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setActionError('');
    if (!file.name.toLowerCase().endsWith('.iso')) {
      setActionError('Choose a file with the .iso extension.');
      return;
    }
    if (file.size === 0) {
      setActionError('The selected ISO file is empty.');
      return;
    }
    const image: IsoImage = {
      id: crypto.randomUUID(),
      name: file.name,
      sizeBytes: file.size,
      registeredAt: new Date().toISOString(),
    };
    persist(stored.machines, [...stored.isos, image]);
  }

  function handleDeleteIso(image: IsoImage) {
    const assignedTo = stored.machines.filter((machine) => machine.isoId === image.id);
    if (assignedTo.length > 0) {
      setActionError(`“${image.name}” is selected by ${assignedTo.map((machine) => machine.name).join(', ')}. Edit those configurations before removing it.`);
      return;
    }
    if (!window.confirm(`Remove the ISO record for “${image.name}”?`)) return;
    persist(stored.machines, stored.isos.filter((item) => item.id !== image.id));
  }

  function handleClearData() {
    if (!window.confirm('Delete all saved VM configurations and ISO records from this device?')) return;
    persist([], []);
  }

  const selectedTab = navigation.find((item) => item.label === activeTab);

  return (
    <main className="shell">
      <aside className="sidebar glass">
        <div className="brand">
          <div className="brandmark"><Cpu size={21} /></div>
          <div><b>OEmulator</b><small>VIRTUALIZATION STUDIO</small></div>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <nav aria-label="Workspace">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`navitem ${activeTab === label ? 'active' : ''}`}
              onClick={() => { setActiveTab(label); setActionError(''); }}
              aria-current={activeTab === label ? 'page' : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              {label === 'Virtual machines' && stored.machines.length > 0 && <i>{stored.machines.length}</i>}
            </button>
          ))}
        </nav>
        <div className="sidebottom glass-soft">
          <div className="orb"><Sparkles size={16} /></div>
          <b>OEmulator Preview</b>
          <p>Configured systems are saved on this device. VM execution is not available yet.</p>
          <span className="version">CAPACITOR · ANDROID 24+</span>
        </div>
      </aside>

      <section className="content">
        <header>
          <div className="crumb">Workspace <ChevronRight size={14} /> <b>{activeTab}</b></div>
          <div className="headright">
            <span className="status"><i /> Runtime not connected</span>
            <button className="avatar" aria-label="Open settings" onClick={() => setActiveTab('Settings')}>OE</button>
          </div>
        </header>

        <div className="welcome">
          <div>
            <div className="eyebrow"><Sparkles size={14} /> YOUR PERSONAL VIRTUAL LAB</div>
            <h1>{activeTab === 'Overview' ? 'Build your virtual lab.' : activeTab + '.'}</h1>
            <p>Configure the systems you want to explore.</p>
          </div>
          {activeTab !== 'Settings' && (
            <button className="primary" onClick={openCreateForm} disabled={!stored.ready}>
              <Plus size={18} /> New virtual machine
            </button>
          )}
        </div>

        {!stored.ready && (
          <div className="notice error-notice" role="alert">
            <AlertCircle size={18} />
            <div><b>Saved data could not be read.</b><p>{stored.error} No existing data has been changed.</p></div>
          </div>
        )}
        {actionError && <div className="notice error-notice" role="alert"><AlertCircle size={18} /><p>{actionError}</p><button className="icon-button" onClick={() => setActionError('')} aria-label="Dismiss error"><X size={16} /></button></div>}

        {activeTab === 'Overview' && (
          <>
            <div className="stats">
              <GlassCard className="stat">
                <div className="staticon"><Monitor /></div>
                <span>CONFIGURED MACHINES</span>
                <strong>{String(stored.machines.length).padStart(2, '0')}</strong>
                <small>Saved configurations</small>
              </GlassCard>
              <GlassCard className="stat">
                <div className="staticon violet"><Activity /></div>
                <span>RUNTIME STATUS</span>
                <strong className="stat-word">Unavailable</strong>
                <small>QEMU runtime is not integrated</small>
              </GlassCard>
              <GlassCard className="stat">
                <div className="staticon cyan"><HardDrive /></div>
                <span>CONFIGURED DISKS</span>
                <strong>{configuredDiskGiB} <em>GB</em></strong>
                <small>Capacity settings, not created files</small>
              </GlassCard>
            </div>
            <div className="sectionhead">
              <div><h2>Virtual machines</h2><p>Your saved system configurations.</p></div>
              <button className="textbtn" onClick={() => setActiveTab('Virtual machines')}>View all <ChevronRight size={15} /></button>
            </div>
            {stored.machines.length === 0 ? (
              <EmptyState icon={Monitor} title="No virtual machines configured" detail="Create a configuration to save an operating system, CPU, RAM, disk size, and optional ISO selection." action="Create a virtual machine" onAction={openCreateForm} disabled={!stored.ready} />
            ) : (
              <div className="machinegrid">
                {stored.machines.slice(0, 3).map((machine) => (
                  <MachineCard key={machine.id} machine={machine} iso={stored.isos.find((image) => image.id === machine.isoId)} onEdit={openEditForm} onDelete={handleDeleteMachine} />
                ))}
                <button className="addmachine glass" onClick={openCreateForm} disabled={!stored.ready}><div><Plus size={22} /></div><b>Create a virtual machine</b><span>Configure a new system</span></button>
              </div>
            )}
            <div className="sectionhead lower"><div><h2>Quick access</h2><p>Manage your images and settings.</p></div></div>
            <div className="quickgrid">
              <QuickLink icon={Disc3} title="ISO Library" detail="Register installation image metadata" onClick={() => setActiveTab('ISO Library')} />
              <QuickLink icon={Settings} title="Preferences" detail="Runtime and device information" onClick={() => setActiveTab('Settings')} />
            </div>
          </>
        )}

        {activeTab === 'Virtual machines' && (
          <section aria-labelledby="machines-heading">
            <div className="page-toolbar">
              <div><h2 id="machines-heading">Saved configurations</h2><p>These are configured VMs, not running virtual machines.</p></div>
              <label className="searchbox"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search configurations" aria-label="Search virtual machines" /></label>
            </div>
            {filteredMachines.length === 0 ? (
              <EmptyState icon={Monitor} title={query ? 'No matching configurations' : 'No virtual machines configured'} detail={query ? 'Try another name or operating system.' : 'Create your first VM configuration. Nothing is started or running by saving it.'} action={query ? undefined : 'Create a virtual machine'} onAction={openCreateForm} disabled={!stored.ready} />
            ) : (
              <div className="machinegrid machine-list">
                {filteredMachines.map((machine) => (
                  <MachineCard key={machine.id} machine={machine} iso={stored.isos.find((image) => image.id === machine.isoId)} onEdit={openEditForm} onDelete={handleDeleteMachine} />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'ISO Library' && (
          <section aria-labelledby="isos-heading">
            <div className="page-toolbar">
              <div><h2 id="isos-heading">Registered installation images</h2><p>Choose an ISO file to register its name and size on this device.</p></div>
              <label className="primary file-picker"><Upload size={17} /> Select ISO file<input type="file" accept=".iso,application/x-iso9660-image" onChange={handleIsoSelection} disabled={!stored.ready} /></label>
            </div>
            <div className="notice info-notice"><FileText size={17} /><p>Only file metadata is saved by this UI; the image contents are not copied into app storage or made available to a VM runtime.</p></div>
            {stored.isos.length === 0 ? (
              <EmptyState icon={Disc3} title="Your ISO library is empty" detail="Select a local .iso file to register its filename and size. The file itself stays where it is." />
            ) : (
              <div className="record-list">
                {stored.isos.map((image) => {
                  const assigned = stored.machines.some((machine) => machine.isoId === image.id);
                  return (
                    <GlassCard className="record-row" key={image.id}>
                      <div className="record-icon"><Disc3 size={19} /></div>
                      <div className="record-main"><b>{image.name}</b><small>{formatBytes(image.sizeBytes)} · Added {formatDate(image.registeredAt)}</small></div>
                      {assigned && <span className="assigned-label">Assigned to a VM</span>}
                      <button className="icon-button danger" onClick={() => handleDeleteIso(image)} disabled={assigned || !stored.ready} aria-label={`Remove ${image.name}`} title={assigned ? 'Edit the VM configuration before removing this ISO' : 'Remove ISO record'}><Trash2 size={17} /></button>
                    </GlassCard>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'Storage' && (
          <section aria-labelledby="storage-heading">
            <div className="page-toolbar"><div><h2 id="storage-heading">Storage overview</h2><p>Configured capacity and registered file metadata.</p></div></div>
            <div className="storage-grid">
              <GlassCard className="storage-card"><div className="storage-heading"><div className="staticon"><HardDrive /></div><span>CONFIGURED VIRTUAL DISKS</span></div><strong>{configuredDiskGiB} <em>GB</em></strong><p>Requested by {stored.machines.length} saved configuration{stored.machines.length === 1 ? '' : 's'}. No disk image files have been created.</p></GlassCard>
              <GlassCard className="storage-card"><div className="storage-heading"><div className="staticon cyan"><Disc3 /></div><span>REGISTERED ISO METADATA</span></div><strong>{formatBytes(registeredIsoBytes)}</strong><p>{stored.isos.length} ISO record{stored.isos.length === 1 ? '' : 's'}. Image contents are not copied or persisted by this UI.</p></GlassCard>
            </div>
            <div className="notice info-notice"><AlertCircle size={17} /><p>Real disk image creation, capacity allocation, and ISO access require the native QEMU integration, which is not included yet.</p></div>
          </section>
        )}

        {activeTab === 'Settings' && (
          <section aria-labelledby="settings-heading">
            <div className="page-toolbar"><div><h2 id="settings-heading">Application settings</h2><p>Local configuration and native runtime status.</p></div></div>
            <div className="settings-list">
              <GlassCard className="setting-row"><div className="setting-icon"><Activity size={18} /></div><div><b>Virtualization runtime</b><small>Not connected — no QEMU runtime is built or bundled.</small></div><span className="settings-value">Unavailable</span></GlassCard>
              <GlassCard className="setting-row"><div className="setting-icon"><Cpu size={18} /></div><div><b>Prepared Android ABI targets</b><small>ARM64 and x86_64 packaging targets. QEMU execution is not provided.</small></div><span className="settings-value">arm64-v8a · x86_64</span></GlassCard>
              <GlassCard className="setting-row"><div className="setting-icon"><FolderOpen size={18} /></div><div><b>Configuration storage</b><small>Saved to this app's local browser storage on this device.</small></div><span className="settings-value">{stored.ready ? 'Available' : 'Error'}</span></GlassCard>
              <GlassCard className="setting-row"><div className="setting-icon"><Disc3 size={18} /></div><div><b>ISO handling</b><small>Selection and metadata only; bytes are not retained by OEmulator yet.</small></div><span className="settings-value">Metadata only</span></GlassCard>
            </div>
            <div className="settings-danger">
              <div><b>Clear local data</b><p>Remove all saved VM configurations and ISO records from this device.</p></div>
              <button className="secondary-button danger-button" onClick={handleClearData} disabled={!stored.ready}>Clear data</button>
            </div>
          </section>
        )}

        <footer><span>OEmulator <b>0.1.0</b></span><span><CircleHelp size={14} /> Configuration UI · QEMU runtime not integrated</span></footer>
      </section>

      {draft && (
        <div className="dialog-backdrop" role="presentation">
          <section className="machine-dialog glass" role="dialog" aria-modal="true" aria-labelledby="machine-dialog-title">
            <div className="dialog-heading">
              <div><span className="eyebrow">VM CONFIGURATION</span><h2 id="machine-dialog-title">{editingId ? 'Edit virtual machine' : 'Create virtual machine'}</h2><p>Saved settings do not start a VM.</p></div>
              <button className="icon-button" onClick={closeForm} aria-label="Close form"><X size={19} /></button>
            </div>
            <form onSubmit={handleSaveMachine}>
              <label className="form-field">Name<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} maxLength={60} placeholder="e.g. Ubuntu development" /></label>
              <label className="form-field">Operating system<select value={draft.os} onChange={(event) => setDraft({ ...draft, os: event.target.value })}>{operatingSystems.map((os) => <option key={os}>{os}</option>)}</select></label>
              <div className="form-row">
                <label className="form-field"><span><Cpu size={15} /> CPU cores</span><input type="number" min="1" max="64" step="1" value={draft.vcpu} onChange={(event) => setDraft({ ...draft, vcpu: event.target.value })} /></label>
                <label className="form-field"><span><MemoryStick size={15} /> RAM (MiB)</span><input type="number" min="512" max="262144" step="1" value={draft.memoryMiB} onChange={(event) => setDraft({ ...draft, memoryMiB: event.target.value })} /></label>
              </div>
              <label className="form-field"><span><HardDrive size={15} /> Virtual disk capacity (GiB)</span><input type="number" min="4" max="2048" step="1" value={draft.diskGiB} onChange={(event) => setDraft({ ...draft, diskGiB: event.target.value })} /></label>
              <label className="form-field">Installation ISO<select value={draft.isoId} onChange={(event) => setDraft({ ...draft, isoId: event.target.value })}><option value="">None selected</option>{stored.isos.map((iso) => <option value={iso.id} key={iso.id}>{iso.name} ({formatBytes(iso.sizeBytes)})</option>)}</select></label>
              {formError && <div className="form-error" role="alert"><AlertCircle size={16} />{formError}</div>}
              <div className="form-actions"><button type="button" className="secondary-button" onClick={closeForm}>Cancel</button><button type="submit" className="primary"><Plus size={16} /> Save configuration</button></div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function MachineCard({
  machine,
  iso,
  onEdit,
  onDelete,
}: {
  machine: VmConfiguration;
  iso?: IsoImage;
  onEdit: (machine: VmConfiguration) => void;
  onDelete: (machine: VmConfiguration) => void;
}) {
  return (
    <GlassCard className="machine">
      <div className="machine-top"><div className="osicon">{machine.os.slice(0, 1).toUpperCase()}</div><span className="configured-badge">Configured</span></div>
      <h3 title={machine.name}>{machine.name}</h3>
      <p>{machine.os} · {machine.vcpu} CPU · {machine.memoryMiB} MiB RAM</p>
      <p className="machine-iso">{iso ? `ISO: ${iso.name}` : 'No installation ISO selected'}</p>
      <div className="machine-foot">
        <span className="dotlabel"><i /> Runtime unavailable</span>
        <div className="machine-actions"><button className="icon-button" onClick={() => onEdit(machine)} aria-label={`Edit ${machine.name}`}><Pencil size={15} /></button><button className="icon-button danger" onClick={() => onDelete(machine)} aria-label={`Delete ${machine.name}`}><Trash2 size={15} /></button></div>
      </div>
    </GlassCard>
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
