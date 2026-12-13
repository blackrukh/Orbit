/**
 * Orbit's reference-driven, controller-native console shell.
 * This UI consumes the real Orbit store and native operations; no game or
 * emulator files are bundled. Each family-specific library is a distinct
 * case-carousel view. The All Games view is intentionally a cover shelf.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, ArrowLeft, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, Clock, CloudDownload, Cpu, Download, Folder,
  Gamepad2, Grid2X2, HardDrive, Heart, Home, Image, Info, Layers, Library,
  List, Monitor, Music2, Palette, Play, Plus, RefreshCw, Search, Settings,
  ShieldCheck, Sparkles, Star, Terminal, Volume2, Wifi, X,
} from 'lucide-react';
import type { Game, Emulator, OrbitData, DownloadProgress } from './types';
import { familyOf, formatDate, formatTime } from './types';
import { TOP_LEVEL_TABS, LIBRARY_CATEGORIES } from './console-navigation-order';
import { getAudioSettings, setAudioSettings } from './orbit-audio';
import type { AudioSettings } from './orbit-audio';

export type ConsolePage = 'home'|'library'|'details'|'mods'|'emulators'|'downloads'|'settings'|'stats'|'diagnostics';
export const SHELL_TABS: readonly ConsolePage[] = TOP_LEVEL_TABS;
export const SHELL_CATEGORIES = LIBRARY_CATEGORIES;
export type ConsoleCategory = typeof SHELL_CATEGORIES[number];
type UpdateInfo={configured:boolean;available:boolean;currentVersion:string;version:string|null;notes:string|null}|null;
type Section='main'|'display'|'audio'|'controllers'|'storage'|'appearance'|'system';

interface Props {
  data:OrbitData;
  page:ConsolePage;
  category:ConsoleCategory;
  onPage:(p:ConsolePage)=>void;
  onCategory:(c:ConsoleCategory)=>void;
  selectedId:string;
  onSelectId:(id:string)=>void;
  artwork:Record<string,string>;
  gamepad:string|null;
  now:Date;
  busy:boolean;
  downloading:boolean;
  progress:Record<string,DownloadProgress>;
  update:UpdateInfo;
  updateChecking:boolean;
  updateError:string;
  onCheckUpdate:()=>void;
  onInstallUpdate:()=>void;
  onAddGame:()=>void;
  onAddEmulator:()=>void;
  onScan:()=>void;
  onPlay:(g:Game)=>void;
  onDetails:(g:Game)=>void;
  onMods:(g:Game)=>void;
  onImportMod:(g:Game)=>void;
  onRename:(g:Game)=>void;
  onRemove:(g:Game)=>void;
  onFavorite:(g:Game)=>void;
  onArt:(g:Game)=>void;
  onAssign:(g:Game,id:string)=>void;
  onInstallEmulator:(e:Emulator)=>void;
  onConfigureEmulator:(e:Emulator)=>void;
  onFinishEmulator:(e:Emulator)=>void;
  onPreference:(field:'theme'|'controller'|'backgroundMode'|'displayMode',value:string)=>void;
  onSetupPreview:()=>void;
  onDiagnostics:()=>void;
  onHealth:()=>void;
  onExport:()=>void;
}
const navTabs = [
  {key:'home',label:'Home',Icon:Home},
  {key:'library',label:'Library',Icon:Grid2X2},
  {key:'emulators',label:'Emulators',Icon:Gamepad2},
  {key:'downloads',label:'Downloads',Icon:Download},
  {key:'settings',label:'Settings',Icon:Settings},
] as const;
const settingsRows=[
  {key:'display',label:'Display',description:'Resolution, scaling, fullscreen and more.',Icon:Monitor},
  {key:'audio',label:'Audio',description:'Sound output and audio settings.',Icon:Volume2},
  {key:'controllers',label:'Controllers',description:'Button prompts, detection and navigation.',Icon:Gamepad2},
  {key:'storage',label:'Storage',description:'Library location, scanning and files.',Icon:HardDrive},
  {key:'appearance',label:'Appearance',description:'Themes, backgrounds and visual effects.',Icon:Palette},
  {key:'system',label:'System',description:'Updates, startup and diagnostics.',Icon:Info},
] as const;


/** Real controller-accessible dropdown: A opens, up/down browses, A chooses,
 * B closes. Unlike a cycling button, its choices are visibly listed. */
export function ConsoleDropdown({label,value,options,onChange}:{label:string;value:string;options:readonly {value:string;label:string}[];onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false);
  const button=useRef<HTMLButtonElement|null>(null);
  const panel=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{
    if(!open)return;
    const frame=requestAnimationFrame(()=>{
      const items=[...document.querySelectorAll<HTMLButtonElement>('.cs-dropdown-panel [role="option"]')];
      (items.find(el=>el.getAttribute('data-value')===value)??items[0])?.focus({preventScroll:true});
    });
    const close=()=>{setOpen(false);requestAnimationFrame(()=>button.current?.focus({preventScroll:true}));};
    const outside=(event:PointerEvent)=>{
      const target=event.target as Node;
      if(!button.current?.contains(target)&&!panel.current?.contains(target))close();
    };
    window.addEventListener('orbit:dropdown-back',close);
    window.addEventListener('pointerdown',outside);
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('orbit:dropdown-back',close);window.removeEventListener('pointerdown',outside);};
  },[open,value]);
  return <div className="cs-dropdown"><button type="button" ref={button} className="cs-dropdown-trigger" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={()=>setOpen(was=>!was)}><span>{options.find(o=>o.value===value)?.label??'Choose…'}</span><ChevronDown size={18}/></button>{open&&createPortal(<div ref={panel} className="cs-dropdown-panel" role="listbox" aria-label={label} data-controller-scroll="priority" onMouseDown={event=>event.stopPropagation()}>{options.map(opt=><button type="button" key={opt.value} role="option" data-value={opt.value} aria-selected={value===opt.value} onClick={()=>{onChange(opt.value);setOpen(false);requestAnimationFrame(()=>button.current?.focus({preventScroll:true}))}}>{opt.label}{value===opt.value&&<CheckCircle2 size={18}/>}</button>)}</div>,document.body)}</div>;
}
function OrbitLogo(){return <span className="cs-logo" aria-label="Orbit">Orbit<span className="cs-logo-star">✦</span><span className="cs-logo-ring"/></span>}
function BrandBackground(){return <div className="cs-scene" aria-hidden="true"><span className="cs-scene-planet"/><span className="cs-scene-arch"/><span className="cs-scene-water"/><span className="cs-scene-glow"/></div>}
function GameArt({game,src,wide=false}:{game:Game;src?:string;wide?:boolean}){
  const n=[...game.title].reduce((a,v)=>a+v.charCodeAt(0),0)%7;
  return <span className={`cs-game-art cs-art-${n} ${wide?'cs-art-wide':''}`}>{src
    ?<img loading="lazy" src={src} alt=""/>
    :<span className="cs-generated-art"><span className="cs-art-sun"/><span className="cs-art-hills"/><span className="cs-art-name">{game.title}</span></span>}
  </span>;
}
function ArtTile({game,art,selected,onFocus,onClick,caseMode=false,defaultFocus=false}:{game:Game;art?:string;selected:boolean;onFocus:()=>void;onClick:()=>void;caseMode?:boolean;defaultFocus?:boolean}){
  return <button type="button" className={`cs-art-tile ${caseMode?'cs-case':'cs-cover'} ${selected?'is-current':''}`} data-nav-default={defaultFocus?'true':undefined} data-game-id={game.id} onFocus={onFocus} onMouseEnter={onFocus} onClick={onClick} aria-label={`${game.title}, ${game.console}`} aria-pressed={selected}>
    {caseMode&&<span className="cs-case-spine" aria-hidden="true"><span>{game.console}</span></span>}
    {caseMode&&<span className="cs-case-band">{game.console}</span>}
    <GameArt game={game} src={art}/>
    {caseMode&&<span className="cs-case-foot">◉ <span>ORBIT GAME LIBRARY</span></span>}
  </button>;
}
function ControllerHint({library=false,controller}:{library?:boolean;controller:string}) {
  const ps=/DualSense|DualShock|PlayStation/i.test(controller);
  const switchPad=/Nintendo|Switch Pro/i.test(controller);
  const accept=ps?'✕':switchPad?'B':'A', back=ps?'◯':switchPad?'A':'B', options=ps?'△':switchPad?'X':'Y';
  const left=ps?'L1':'LB',right=ps?'R1':'RB';
  return <div className="cs-prompts"><span><b>{accept}</b> Select</span><span><b>{back}</b> Back</span><span><b>{options}</b> Options</span><span><b>{left}</b><b>{right}</b> Switch Tab</span><span className="cs-right-scroll">D-pad · Browse {library?'systems & games':'menus'}</span></div>
}
function Empty({title,description,onAction,label}:{title:string;description:string;onAction:()=>void;label:string}){return <div className="cs-empty"><Sparkles size={41}/><h3>{title}</h3><p>{description}</p><button className="cs-button cs-primary" onClick={onAction}><Plus size={19}/>{label}</button></div>}

export default function ConsoleShell(p:Props){
  const [settingsSection,setSettingsSection]=useState<Section>('main');
  const [shelfSort,setShelfSort]=useState<'recent'|'title'|'played'>('recent');
  const [systemFilter,setSystemFilter]=useState<'All Games'|'Favorites'|'Recently Played'>('All Games');
  const [searching,setSearching]=useState(false);
  const [query,setQuery]=useState('');
  const [libraryLayout,setLibraryLayout]=useState<'cover'|'list'>('cover');
  const [quickPreview,setQuickPreview]=useState(false);
  const [emulatorIndex,setEmulatorIndex]=useState(0);
  const [audioSettings,setLocalAudioSettings]=useState<AudioSettings>(getAudioSettings);
  const changeAudio=(kind:keyof AudioSettings,enabled:boolean)=>{const next={...audioSettings,[kind]:enabled};setLocalAudioSettings(next);setAudioSettings(next);};
  const artFor=(g:Game)=>p.artwork[g.id] || (g.artworkPath?.startsWith('/orbit-art/')?g.artworkPath:undefined);
  const games=useMemo(()=>[...p.data.games].sort((a,b)=>shelfSort==='title' ? a.title.localeCompare(b.title) : shelfSort==='played' ? Date.parse(b.lastPlayed||'1970-01-01') - Date.parse(a.lastPlayed||'1970-01-01') : 0),[p.data.games,shelfSort]);
  const available=useMemo(()=>games.filter(g=>g.title.toLowerCase().includes(query.toLowerCase())),[games,query]);
  const categoryGames=useMemo(()=>available.filter(g=>p.category==='Favorites'?g.favorite:!['All Games','PC','Emulation'].includes(p.category)?familyOf(g.console)===p.category:p.category==='PC'?/\.(exe|app)$/i.test(g.path):p.category==='Emulation'?!/\.(exe|app)$/i.test(g.path):true),[available,p.category]);
  const sectionGames=(p.category==='All Games'||p.category==='Favorites')?categoryGames:categoryGames.filter(g=>systemFilter==='Favorites'?g.favorite:systemFilter==='Recently Played'?Boolean(g.lastPlayed):true);
  const active=sectionGames.find(g=>g.id===p.selectedId)??sectionGames[Math.floor(sectionGames.length/2)]??null;
  const current=games.find(g=>g.id===p.selectedId)??games[0]??null;
  // Selected game stays physically centered, like the approved Home reference.
  const homeCards=useMemo(()=>{
    if(!games.length)return [];
    const index=Math.max(0,games.findIndex(g=>g.id===(p.selectedId||games[0].id)));
    const count=Math.min(7,games.length);
    const offsets=Array.from({length:count},(_,i)=>i-Math.floor(count/2));
    return offsets.map(d=>games[(index+d+games.length)%games.length]);
  },[games,p.selectedId]);
  const pinnedCategories=['PlayStation','Xbox','Nintendo'] as const;
  const categoryGroups:ConsoleCategory[]=p.category==='Favorites'?['Favorites']:[...pinnedCategories];
  const emulatorCards=useMemo(()=>{
    const all=p.data.emulators;
    if(all.length<=5)return all.map((e,i)=>({emulator:e,index:i}));
    return Array.from({length:5},(_,i)=>{
      const index=(emulatorIndex+i-2+all.length)%all.length;
      return {emulator:all[index],index};
    });
  },[emulatorIndex,p.data.emulators]);
  const changeActive=(delta:number)=>{
    if(!sectionGames.length)return;
    const index=sectionGames.findIndex(g=>g.id===active?.id);
    p.onSelectId(sectionGames[(index+delta+sectionGames.length)%sectionGames.length].id);
  };
  useEffect(()=>{
    const back=()=>{if(quickPreview)setQuickPreview(false);else setSettingsSection('main')};
    window.addEventListener('orbit:console-back',back);
    return()=>window.removeEventListener('orbit:console-back',back);
  },[quickPreview]);
  useEffect(()=>{setSystemFilter('All Games');setQuery('');setSearching(false)},[p.category]);
  // Restore a meaningful controller focus target when entering/leaving submenus.
  useEffect(()=>{
    if(p.page!=='settings')return;
    const frame=requestAnimationFrame(()=>{
      const selector=settingsSection==='main' ? '.cs-setting-option' : '.cs-setting-control button, .cs-setting-contents .cs-button, .cs-setting-back';
      document.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
    });
    return()=>cancelAnimationFrame(frame);
  },[settingsSection,p.page]);
  // Returning from another page always shows the six top-level setting choices.
  useEffect(()=>{if(p.page!=='settings')setSettingsSection('main')},[p.page]);
  useEffect(()=>{
    if(p.page==='library' && !['All Games','Favorites'].includes(p.category) && active){
      document.querySelector<HTMLElement>('.cs-case-row .cs-case.is-current')?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
    }
  },[p.page,p.category,active?.id]);
  useEffect(()=>{
    if(!quickPreview)return;
    const frame=requestAnimationFrame(()=>document.querySelector<HTMLElement>('.cs-quick-menu [data-nav-default]')?.focus());
    return()=>cancelAnimationFrame(frame);
  },[quickPreview]);
  // Gamepad shoulder navigation is owned by App, avoiding duplicated handlers.
  // Cover selection stays in sync with the Rust-backed game list.
  const frontPage=navTabs.find(t=>t.key===p.page);
  return <div className="console-shell" data-console-page={p.page}>
    <BrandBackground/>
    <header className="cs-header"><button className="cs-brand" aria-label="Orbit Home" onClick={()=>p.onPage('home')}><OrbitLogo/></button>
      <nav className="cs-nav" data-nav-lane="top-tabs" aria-label="Main sections">{navTabs.map(({key,label,Icon})=><button key={key} data-nav-default={frontPage?.key===key?'true':undefined} className={frontPage?.key===key?'cs-active':''} onClick={()=>p.onPage(key)} aria-current={frontPage?.key===key?'page':undefined}><Icon size={21}/>{label}</button>)}</nav>
      <div className="cs-status" aria-label="Controller and time"><Wifi size={22}/><Gamepad2 size={22} className={p.gamepad?'cs-connected':''}/><time>{p.now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</time></div>
    </header>

    <main className={`cs-screen cs-${p.page}`}>
    {p.page==='home'&&<div className="cs-home">
      <div className="cs-home-gallery" data-nav-lane="home-covers">{homeCards.map(g=><ArtTile key={g.id} game={g} art={artFor(g)} selected={g.id===current?.id} onFocus={()=>p.onSelectId(g.id)} onClick={()=>p.onSelectId(g.id)} defaultFocus={g.id===current?.id}/>)}</div>
      {current?<div className="cs-home-info"><h1>{current.title}</h1><p>{current.console}<span>✦</span>{formatTime(current.playtimeSeconds)}</p><div className="cs-home-actions"><button className="cs-button cs-primary" onClick={()=>p.onPlay(current)}><Play size={22} fill="currentColor"/>Play</button><button className="cs-icon-button" aria-label="Game information" onClick={()=>p.onDetails(current)}><Info size={22}/></button><button className="cs-icon-button" aria-label="Game options" onClick={()=>p.onDetails(current)}><Settings size={22}/></button></div></div>
      :<Empty title="Your next adventure begins here" description="Add your first game to start building your Orbit library." onAction={p.onAddGame} label="Add game"/>}
      <div className="cs-home-bottom"><button onClick={()=>p.onPage('downloads')}><Download size={20}/>{p.downloading?'Downloads in progress':'No active downloads'}</button><button className="cs-control-centre" onClick={()=>setQuickPreview(true)}><Grid2X2 size={20}/> Quick Menu preview</button></div>
    </div>}

    {p.page==='library'&&<div className="cs-library-shell">
      <div className="cs-library-heading"><div><h1><Grid2X2 size={31}/> {p.category==='All Games'?'All Games':p.category}</h1><span>{categoryGames.length} {categoryGames.length===1?'Game':'Games'}{p.category==='All Games'?' · Your platforms':''}</span></div><div className="cs-library-tools"><div className="cs-sort-label"><Layers size={16}/><ConsoleDropdown label="Sort games" value={shelfSort} onChange={v=>setShelfSort(v as typeof shelfSort)} options={[{value:'recent',label:'Recently added'},{value:'title',label:'Title A–Z'},{value:'played',label:'Recently played'}]}/></div><button className="cs-tool cs-search-toggle" aria-label="Search games" onClick={()=>setSearching(v=>!v)}><Search size={20}/></button><button className="cs-tool" aria-label="Toggle library layout" onClick={()=>setLibraryLayout(v=>v==='cover'?'list':'cover')}>{libraryLayout==='cover'?<List size={21}/>:<Grid2X2 size={21}/>}</button></div></div>
      {searching&&<div className="cs-search"><Search size={18}/><input autoFocus aria-label="Search library" placeholder="Search your library..." value={query} onChange={e=>setQuery(e.target.value)}/><button aria-label="Close search" onClick={()=>{setSearching(false);setQuery('')}}><X size={18}/></button></div>}
      <aside className="cs-sidebar" aria-label="Game library categories" data-nav-lane="library-categories">{SHELL_CATEGORIES.map(c=><button key={c} className={p.category===c?'cs-active':''} onClick={()=>p.onCategory(c)} aria-pressed={p.category===c}>{c==='PlayStation'?<Gamepad2/>:c==='Xbox'?<Gamepad2/>:c==='Nintendo'?<Gamepad2/>:c==='PC'?<Monitor/>:c==='Emulation'?<Cpu/>:c==='Favorites'?<Heart/>:<Grid2X2/>}<span>{c}</span></button>)}</aside>
      <div className="cs-library-body">
      {(p.category==='All Games'||p.category==='Favorites')?<div className="cs-shelves" data-controller-scroll="priority">{categoryGroups.map((cat)=>{const subset=(p.category==='Favorites'?categoryGames:available.filter(g=>familyOf(g.console)===cat));return <section className="cs-shelf" key={cat}><div className="cs-shelf-title"><h2>{cat} <ChevronRight size={20}/></h2><span>{subset.length} Games</span></div>{subset.length?<div className={`cs-shelf-covers ${libraryLayout==='list'?'cs-as-list':''}`} data-nav-lane={`shelf-${cat}`}>{subset.map((g,i)=><ArtTile key={g.id} game={g} art={artFor(g)} selected={g.id===p.selectedId} onFocus={()=>p.onSelectId(g.id)} onClick={()=>p.onDetails(g)} defaultFocus={i===0&&cat==='PlayStation'}/>)}</div>:<button className="cs-shelf-empty" onClick={()=>p.onCategory(cat==='Favorites'?'All Games':cat)}>No games yet — Browse {cat} <ChevronRight size={16}/></button>}</section>})}</div>
      :<div className="cs-system-view"><div className="cs-system-filter"><span>{p.category}</span><button className={`cs-filter ${systemFilter==='All Games'?'cs-active':''}`} onClick={()=>setSystemFilter('All Games')}>All Games</button><button className={`cs-filter ${systemFilter==='Favorites'?'cs-active':''}`} onClick={()=>setSystemFilter('Favorites')}><Star size={17}/> Favorites</button><button className={`cs-filter ${systemFilter==='Recently Played'?'cs-active':''}`} onClick={()=>{setSystemFilter('Recently Played');setShelfSort('played')}}><Clock size={17}/> Recently Played</button></div>
        {sectionGames.length?<><div className="cs-case-stage" data-nav-lane="system-cases"><button className="cs-case-arrow" aria-label="Previous game" onClick={()=>changeActive(-1)}><ChevronLeft size={31}/></button><div className="cs-case-row" data-controller-scroll="priority">{sectionGames.slice(0,30).map(g=><ArtTile key={g.id} game={g} art={artFor(g)} selected={g.id===active?.id} onFocus={()=>p.onSelectId(g.id)} onClick={()=>p.onSelectId(g.id)} caseMode defaultFocus={g.id===active?.id}/>)}</div><button className="cs-case-arrow" aria-label="Next game" onClick={()=>changeActive(1)}><ChevronRight size={31}/></button></div>
          {active&&<div className="cs-game-details glass-panel"><div className="cs-detail-poster"><GameArt game={active} src={artFor(active)} wide/></div><div className="cs-detail-meta"><h2>{active.title}</h2><p>{active.console}</p><dl><div><dt>Playtime</dt><dd>{formatTime(active.playtimeSeconds)}</dd></div><div><dt>Last Played</dt><dd>{formatDate(active.lastPlayed)}</dd></div><div><dt>Source</dt><dd>Your Orbit library</dd></div></dl><span className="cs-detail-footnote">Choose an emulator to play your own game file.</span></div>
          <div className="cs-detail-emulator"><label>LAUNCH USING</label><ConsoleDropdown label="Select emulator" value={active.emulatorId??''} onChange={v=>p.onAssign(active,v)} options={[{value:'',label:'Automatic'},...p.data.emulators.filter(e=>e.consoles.includes(active.console)).map(e=>({value:e.id,label:`${e.name}${e.executable?'':' (not configured)'}`}))]}/></div>
          <div className="cs-detail-actions"><button className="cs-button cs-primary" onClick={()=>p.onPlay(active)}><Play size={21} fill="currentColor"/>Play</button><button className="cs-button" onClick={()=>p.onDetails(active)}><Settings size={19}/>Details &amp; Settings</button><button className="cs-button" onClick={()=>p.onArt(active)}><Image size={19}/>Change Artwork</button><button className="cs-button" onClick={p.onAddGame}><Plus size={19}/>Add Game</button></div></div>}
        </>:<Empty title={`No ${p.category} games yet`} description="Your games appear here when you add them or scan the library." onAction={p.onAddGame} label="Add Game"/>}</div>}
      </div>
    </div>}

    {p.page==='emulators'&&<div className="cs-emulators-page"><div className="cs-page-heading"><h1>Emulator Manager</h1><p>Install, configure, and manage your emulators.</p></div><div className="cs-emulator-carousel" data-controller-scroll="priority" data-nav-lane="emulator-carousel"><button className="cs-case-arrow" aria-label="Previous emulator" onClick={()=>setEmulatorIndex(n=>(n-1+p.data.emulators.length)%Math.max(1,p.data.emulators.length))}><ChevronLeft size={28}/></button>{emulatorCards.map(({emulator:e,index:i})=><button key={e.id} className={`cs-emu-card ${i===emulatorIndex?'is-current':''}`} onFocus={()=>setEmulatorIndex(i)} onClick={()=>setEmulatorIndex(i)}><Gamepad2 size={68}/><strong>{e.name}</strong><span>{e.consoles.join(' · ')}</span><small className={e.executable?'cs-installed':''}>{e.executable?'✓ Ready':e.downloadedPackage?'Downloaded':'↓ Not Installed'}</small><span className="cs-emu-action">{e.executable?'Configure':e.downloadedPackage?'Finish setup':'Install'}</span></button>)}<button className="cs-case-arrow" aria-label="Next emulator" onClick={()=>setEmulatorIndex(n=>(n+1)%Math.max(1,p.data.emulators.length))}><ChevronRight size={28}/></button></div>
      {p.data.emulators[emulatorIndex]&&<div className="cs-emu-footer"><div><h2>{p.data.emulators[emulatorIndex].name}</h2><p>{p.data.emulators[emulatorIndex].executable?'Ready to launch your games':p.data.emulators[emulatorIndex].downloadedPackage?'Package downloaded — finish configuring it':'Available from the official publisher'}</p></div><button className="cs-button cs-primary" disabled={p.busy||p.downloading} onClick={()=>{const e=p.data.emulators[emulatorIndex]; e.executable?p.onConfigureEmulator(e):e.downloadedPackage?p.onFinishEmulator(e):p.onInstallEmulator(e)}}>{p.data.emulators[emulatorIndex].executable?'Configure':p.data.emulators[emulatorIndex].downloadedPackage?'Finish setup':'Install'}</button><button className="cs-button" onClick={p.onAddEmulator}><Plus size={19}/>Add Custom</button></div>}
    </div>}

    {p.page==='downloads'&&<div className="cs-simple-page"><div className="cs-page-heading"><h1><Download size={33}/> Downloads</h1><p>Your emulator packages and Orbit updates.</p></div><div className="cs-download-grid"><section className="cs-pane"><h2><CloudDownload size={23}/> Emulator downloads</h2>{Object.values(p.progress).length?Object.values(p.progress).map(v=><div className="cs-download-item" key={v.emulatorId}><strong>{v.emulatorId}</strong><span>{v.phase}{v.total?` · ${Math.round(v.received/v.total*100)}%`:''}</span><div className="cs-progress"><span style={{width:`${v.total?Math.min(100,Math.round(v.received/v.total*100)):10}%`}}/></div></div>):<div className="cs-download-empty"><CheckCircle2 size={32}/><p>No active downloads</p><span>Emulator packages will appear here when you approve them.</span></div>}<button className="cs-button" onClick={()=>p.onPage('emulators')}><Gamepad2 size={17}/>Emulator Manager</button></section>
      <section className="cs-pane"><h2><RefreshCw size={23}/> Orbit Update Center</h2><p>Current version: <strong>{p.update?.currentVersion??'Installed Orbit'}</strong></p><p>{p.updateError||(!p.update?.configured?'CI preview: signed updates are enabled only in official release installers':p.update?.available?`Version ${p.update.version} available`:'You are up to date')}</p><div className="cs-actions-inline"><button className="cs-button" disabled={p.updateChecking} onClick={p.onCheckUpdate}><RefreshCw size={18}/>Check now</button>{p.update?.available&&<button className="cs-button cs-primary" onClick={p.onInstallUpdate}>Install {p.update.version}</button>}</div></section></div></div>}

    {p.page==='settings'&&<div className="cs-settings-page" data-section={settingsSection}><div className="cs-page-heading"><h1><Settings size={43}/>{settingsSection==='main'?'Settings':settingsRows.find(x=>x.key===settingsSection)?.label}</h1><p>Customize your Orbit experience.</p></div>
      <section className="cs-settings-panel" data-controller-scroll="priority">{settingsSection==='main'?settingsRows.map(({key,label,description,Icon})=><button key={key} className="cs-setting-option" onClick={()=>setSettingsSection(key)}><Icon size={28}/><span><strong>{label}</strong><small>{description}</small></span><ChevronRight size={24}/></button>)
      :<div className="cs-setting-contents"><button className="cs-setting-back" onClick={()=>setSettingsSection('main')}><ArrowLeft size={20}/> All settings</button>
        {settingsSection==='display'&&<><div className="cs-setting-control"><span><strong>Window mode</strong><small>Fullscreen at startup, or choose another mode</small></span><ConsoleDropdown label="Window mode" value={p.data.displayMode} onChange={v=>p.onPreference('displayMode',v)} options={[{value:'fullscreen',label:'Fullscreen'},{value:'borderless',label:'Borderless fullscreen'},{value:'windowed',label:'Windowed'}]}/></div><p className="cs-help">Changing display mode takes effect immediately.</p></>}
        {settingsSection==='audio'&&<><label className="cs-setting-control"><span><strong>Ambient soundtrack</strong><small>Subtle original synthesised space-ocean atmosphere. Starts after your first interaction.</small></span><input aria-label="Enable ambient soundtrack" type="checkbox" checked={audioSettings.music} onChange={e=>changeAudio('music',e.target.checked)}/></label><label className="cs-setting-control"><span><strong>Navigation sounds</strong><small>Soft selection and focus cues when moving around Orbit.</small></span><input aria-label="Enable navigation sounds" type="checkbox" checked={audioSettings.effects} onChange={e=>changeAudio('effects',e.target.checked)}/></label><p className="cs-help"><Music2 size={18}/> These settings affect Orbit only. Emulator/game audio stays under its own controls.</p></>}
        {settingsSection==='controllers'&&<><div className="cs-setting-control"><span><strong>Button prompts</strong><small>Adapt Orbit's controller labels</small></span><ConsoleDropdown label="Button prompts" value={p.data.controller} onChange={v=>p.onPreference('controller',v)} options={['DualSense (PS5)','DualShock 4','Xbox Controller','Nintendo Switch Pro','Generic Gamepad','Keyboard & Mouse'].map(v=>({value:v,label:v}))}/></div><div className="cs-setting-control"><span><strong>Detected controller</strong><small>{p.gamepad||'No controller connected'}</small></span><Gamepad2 size={24}/></div><p className="cs-help">D-pad and left stick move focus. Right stick scrolls. L1/R1 always change the top tabs in order; use the D-pad for platform categories.</p></>}
        {settingsSection==='storage'&&<><div className="cs-setting-control"><span><strong>Orbit directory</strong><small>{p.data.root}</small></span><Folder size={24}/></div><button className="cs-button" onClick={p.onScan}><RefreshCw size={19}/>Scan library</button><button className="cs-button" onClick={p.onSetupPreview}>Revisit setup</button></>}
        {settingsSection==='appearance'&&<><div className="cs-setting-control"><span><strong>Theme</strong><small>Color and atmosphere</small></span><ConsoleDropdown label="Theme" value={p.data.theme} onChange={v=>p.onPreference('theme',v)} options={['Orbit Dark','Solar Blue','Aurora'].map(v=>({value:v,label:v}))}/></div><div className="cs-setting-control"><span><strong>Background</strong><small>Ambient environment or game artwork</small></span><ConsoleDropdown label="Background" value={p.data.backgroundMode} onChange={v=>p.onPreference('backgroundMode',v)} options={['Game artwork','Space only'].map(v=>({value:v,label:v}))}/></div></>}
        {settingsSection==='system'&&<><div className="cs-setting-control"><span><strong>Orbit Update Center</strong><small>{p.update?.available?`Version ${p.update.version} is available`:p.updateError||'Updates are cryptographically verified before installation.'}</small></span><button className="cs-button" onClick={p.onCheckUpdate}>Check now</button></div>{p.update?.available&&<button className="cs-button cs-primary" onClick={p.onInstallUpdate}>Update to {p.update.version}</button>}<button className="cs-button" onClick={p.onDiagnostics}><Terminal size={18}/>Diagnostics</button><button className="cs-button" onClick={()=>p.onPage('stats')}><Activity size={18}/>Statistics</button></>}
      </div>}</section></div>}

    {p.page==='details'&&<div className="cs-simple-page">{current?<><div className="cs-page-heading"><h1>{current.title}</h1><p>{current.console} · Game details</p></div><div className="cs-details-view"><div className="cs-details-cover"><GameArt game={current} src={artFor(current)}/></div><div className="cs-pane"><h2>{current.title}</h2><p>{formatTime(current.playtimeSeconds)} · Last played {formatDate(current.lastPlayed)}</p><div className="cs-action-column"><button className="cs-button cs-primary" onClick={()=>p.onPlay(current)}><Play size={19}/> Play game</button><button className="cs-button" onClick={()=>p.onMods(current)}><Layers size={19}/> Mods &amp; patches</button><button className="cs-button" onClick={()=>p.onFavorite(current)}><Heart size={19}/> {current.favorite?'Remove favorite':'Add favorite'}</button><button className="cs-button" onClick={()=>p.onArt(current)}><Image size={19}/> Change artwork</button><button className="cs-button" onClick={()=>p.onRename(current)}>Rename game</button><button className="cs-button" onClick={()=>p.onRemove(current)}>Remove from library</button></div></div></div></>:<Empty title="No selected game" description="Choose a game from your library." onAction={()=>p.onPage('library')} label="Library"/>}</div>}
    {p.page==='mods'&&<div className="cs-simple-page"><div className="cs-page-heading"><h1>Mods &amp; Patches</h1><p>Mod deployment differs by emulator and game.</p></div><div className="cs-pane"><h2>Saved mod packages</h2>{p.data.mods.filter(m=>m.gameId===current?.id).map(m=><div className="cs-download-item" key={m.id}>{m.name}</div>)}<p>Orbit can organize packages locally. Automatic installation is not yet supported.</p><div className="cs-actions-inline"><button className="cs-button cs-primary" disabled={!current} onClick={()=>{if(current)p.onImportMod(current)}}><Plus size={19}/>Import mod</button><button className="cs-button" onClick={()=>p.onPage('details')}>Back to game</button></div></div></div>}
    {p.page==='stats'&&<div className="cs-stats-page"><div className="cs-page-heading"><h1><Activity size={32}/> Your play history</h1><p>Local play sessions, recorded when each game closes.</p></div><div className="cs-stats-summary"><div className="cs-stats-mini"><Library/><span><strong>{p.data.games.length}</strong><small>Games in library</small></span></div><div className="cs-stats-mini"><Clock/><span><strong>{formatTime(p.data.games.reduce((a,g)=>a+g.playtimeSeconds,0))}</strong><small>Total playtime</small></span></div><div className="cs-stats-mini"><Play/><span><strong>{p.data.games.filter(g=>g.lastPlayed).length}</strong><small>Games played</small></span></div></div><div className="cs-stats-content"><section className="cs-pane cs-stats-feature"><h2>Selected game</h2>{current?<><div className="cs-stats-game"><GameArt game={current} src={artFor(current)}/><div><h3>{current.title}</h3><span>{current.console}</span><dl><div><dt>Time played</dt><dd>{formatTime(current.playtimeSeconds)}</dd></div><div><dt>Last session</dt><dd>{formatDate(current.lastPlayed)}</dd></div><div><dt>In library</dt><dd>{current.favorite?'★ Favorite':'Added game'}</dd></div><div><dt>Recorded sessions</dt><dd>{current.sessions?.length??0}</dd></div></dl><button className="cs-button cs-primary" onClick={()=>p.onDetails(current)}>Game details</button></div></div><div className="cs-stats-sessions"><h3>Recent sessions</h3>{current.sessions?.length?current.sessions.slice(-4).reverse().map((session,i)=><div key={`${session.startedAt}-${i}`}><span>{new Date(session.startedAt).toLocaleString()}</span><strong>{formatTime(session.durationSeconds)}</strong><small>{session.outcome}</small></div>):<p>New sessions will be recorded after you finish playing a game.</p>}</div></>:<p>Add a game to see its play history.</p>}</section><section className="cs-pane cs-stats-ranking"><h2>Most played</h2><div data-controller-scroll="priority" className="cs-stats-list">{[...p.data.games].sort((a,b)=>b.playtimeSeconds-a.playtimeSeconds).map((g,i)=><button key={g.id} className={g.id===current?.id?'cs-stats-selected':''} onClick={()=>p.onSelectId(g.id)}><span className="cs-stats-number">{String(i+1).padStart(2,'0')}</span><span className="cs-stats-name"><strong>{g.title}</strong><small>{g.console} · {formatDate(g.lastPlayed)}</small></span><span className="cs-stats-time">{formatTime(g.playtimeSeconds)}</span></button>)}{!p.data.games.length&&<p>No games in your library yet.</p>}</div></section></div></div>}
    {p.page==='diagnostics'&&<div className="cs-simple-page"><div className="cs-page-heading"><h1>Diagnostics</h1><p>Local system and emulator activity.</p></div><div className="cs-pane"><div className="cs-actions-inline"><button className="cs-button" onClick={p.onHealth}><ShieldCheck size={19}/>Health check</button><button className="cs-button" onClick={p.onExport}><Download size={19}/>Export report</button></div><div className="cs-logs">{p.data.diagnostics.slice(-40).reverse().map((d,i)=><div key={i}><span>{d.level}</span><strong>{d.operation}</strong><small>{d.message}</small></div>)}</div></div></div>}
    </main>
    <ControllerHint library={p.page==='library'} controller={p.data.controller}/>
    {quickPreview&&<div className="cs-quick-backdrop"><div className="cs-quick-menu" role="dialog" aria-modal="true" aria-label="Quick Menu design preview"><OrbitLogo/><span className="cs-quick-label">QUICK MENU · VISUAL PREVIEW</span><button className="cs-button cs-primary" data-nav-default="true" onClick={()=>setQuickPreview(false)}><Play/> Resume Orbit</button><button className="cs-button" onClick={()=>{setQuickPreview(false);p.onPage('home')}}><Home/> Orbit Home</button><button className="cs-button" onClick={()=>{setQuickPreview(false);p.onPage('settings')}}><Settings/> Game Options</button><button className="cs-button" onClick={()=>setQuickPreview(false)}><X/> Close Preview</button><small>In-game overlay integration is not yet implemented.</small></div></div>}
  </div>;
}
