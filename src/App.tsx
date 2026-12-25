import { useState } from 'react';
import { GlassCard } from '@/components/liquid-glass';
import { Activity, Cpu, HardDrive, MemoryStick, Plus, Search, Settings, Power, Monitor, LayoutDashboard, Disc3, FolderOpen, ChevronRight, Sparkles, Play, MoreHorizontal, CloudUpload, CircleHelp } from 'lucide-react';
const machines = [
 {name:'Windows 11',sub:'x86_64 · UEFI',tag:'Not configured',color:'blue',icon:'▦'},
 {name:'Ubuntu 24.04',sub:'x86_64 · UEFI',tag:'Not configured',color:'orange',icon:'◉'},
 {name:'Fedora Workstation',sub:'x86_64 · UEFI',tag:'Not configured',color:'purple',icon:'❖'}
];
export default function App(){
 const [tab,setTab]=useState('Overview'); const [query,setQuery]=useState('');
 const nav=[['Overview',LayoutDashboard],['Virtual machines',Monitor],['ISO Library',Disc3],['Storage',FolderOpen],['Settings',Settings]];
 return <main className="shell">
  <aside className="sidebar glass">
   <div className="brand"><div className="brandmark"><Cpu size={21}/></div><div><b>OEmulator</b><small>VIRTUALIZATION STUDIO</small></div></div>
   <div className="navlabel">WORKSPACE</div>
   {nav.map(([label,Icon]:any)=><button key={label} className={'navitem '+(tab===label?'active':'')} onClick={()=>setTab(label)}><Icon size={18}/><span>{label}</span>{label==='Virtual machines'&&<i>3</i>}</button>)}
   <div className="sidebottom glass-soft"><div className="orb"><Sparkles size={16}/></div><b>OEmulator Preview</b><p>Your virtual lab, beautifully organized.</p><span className="version">UI BUILD · 0.1.0</span></div>
  </aside>
  <section className="content">
   <header><div className="crumb">Workspace <ChevronRight size={14}/> <b>{tab}</b></div><div className="headright"><span className="status"><i/> Runtime not connected</span><button className="avatar">OE</button></div></header>
   <div className="welcome"><div><div className="eyebrow"><Sparkles size={14}/> YOUR PERSONAL VIRTUAL LAB</div><h1>{tab==='Overview'?'Run anything.':tab+'.'}</h1><p>One place for the systems you want to explore.</p></div><button className="primary" onClick={()=>setTab('Virtual machines')}><Plus size={18}/> New virtual machine</button></div>
   <div className="stats">
    <GlassCard surface="frosted" className="stat"><div className="staticon"><Monitor/></div><span>VIRTUAL MACHINES</span><strong>03</strong><small>Ready to configure</small></div>
    <GlassCard surface="frosted" className="stat"><div className="staticon violet"><Activity/></div><span>RUNNING NOW</span><strong>00</strong><small>No active sessions</small></div>
    <GlassCard surface="frosted" className="stat"><div className="staticon cyan"><HardDrive/></div><span>STORAGE USED</span><strong>0 <em>GB</em></strong><small>Local library is empty</small></GlassCard>
   </div>
   <div className="sectionhead"><div><h2>Virtual machines</h2><p>Pick up where you left off.</p></div><button className="textbtn" onClick={()=>setTab('Virtual machines')}>View all <ChevronRight size={15}/></button></div>
   <div className="machinegrid">{machines.filter(m=>m.name.toLowerCase().includes(query.toLowerCase())).map(m=><GlassCard surface="frosted" className="machine" key={m.name}><div className="machine-top"><div className={'osicon '+m.color}>{m.icon}</div><button className="more"><MoreHorizontal/></button></div><h3>{m.name}</h3><p>{m.sub}</p><div className="machine-foot"><span className="dotlabel"><i/>{m.tag}</span><button className="launch" title="Runtime not connected"><Play size={15} fill="currentColor"/></button></div></GlassCard>)}
    <button className="addmachine glass" onClick={()=>setTab('Virtual machines')}><div><Plus size={22}/></div><b>Create a virtual machine</b><span>Configure a new system</span></button>
   </div>
   <div className="sectionhead lower"><div><h2>Quick access</h2><p>Everything you need to get started.</p></div></div>
   <div className="quickgrid"><button className="quick glass" onClick={()=>setTab('ISO Library')}><div className="quickicon"><Disc3/></div><div><b>ISO Library</b><small>Manage installation images</small></div><ChevronRight/></button><button className="quick glass" onClick={()=>setTab('Settings')}><div className="quickicon"><Settings/></div><div><b>Preferences</b><small>Customize your environment</small></div><ChevronRight/></button></div>
   <footer><span>OEmulator <b>0.1.0</b></span><span><CircleHelp size={14}/> UI preview · QEMU runtime coming later</span></footer>
  </section>
 </main>
}