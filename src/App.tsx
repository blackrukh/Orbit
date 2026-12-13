import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, AudioLines, Check, CheckCircle2,
  ChevronDown, ChevronLeft, ChevronRight, Command, Compass, Cpu, Download,
  FileArchive, Folder, FolderOpen, Gamepad2, Gauge, Globe2, HardDrive, Heart,
  Home, Image as ImageIcon, Info, Keyboard, Layers, LayoutGrid, List,
  LoaderCircle, Menu, Package, Palette, Play, Plus, RefreshCw, Rocket, Search,
  Settings, ShieldCheck, Sparkles, Terminal,
  Upload, WandSparkles, X
} from 'lucide-react';
import { allConsoles, consoles, families, familyOf, formatDate, formatTime } from './types';
import type { Console, Emulator, Family, Game, OrbitData } from './types';
import { choosePath, isDesktop, native, openWebsite, snapshot } from './api';
import { useControllerNavigation } from './controller-navigation';
import ConsoleShell, { ConsoleDropdown } from './ConsoleShell';
import type { ConsoleCategory, ConsolePage } from './ConsoleShell';
import { nextTopTab } from './console-navigation-order';
import { unlockOrbitAudio, playOrbitCue } from './orbit-audio';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import type { EmulatorRelease, DownloadProgress } from './types';
import manifest from '../package.json';

type Page = ConsolePage;
type LibraryLayout = 'carousel' | 'grid' | 'list';
type Toast = { message: string; kind: 'success' | 'error' | 'info' } | null;
type OrbitUpdateStatus = { configured:boolean; available:boolean; currentVersion:string; version:string|null; notes:string|null };
type OrbitUpdateProgress = { downloaded:number; total:number|null; phase:string };
type SetupStage = 'welcome' | 'storage' | 'platforms' | 'emulators' | 'controller' | 'appearance' | 'complete';
const stages: SetupStage[] = ['welcome', 'storage', 'platforms', 'controller', 'appearance', 'emulators', 'complete'];
const stageTitles:Record<SetupStage,string>={welcome:'Welcome',storage:'Storage',platforms:'Systems',emulators:'Emulators',controller:'Controller',appearance:'Theme',complete:'Ready'};
const setupPhase=(stage:SetupStage)=>stage==='welcome'?0:stage==='emulators'?2:stage==='complete'?3:1;
const displayOptions=[['fullscreen','Fullscreen (recommended)'],['borderless','Borderless fullscreen'],['windowed','Windowed']] as const;

const platformThemes: Record<Family, { subtitle: string; style: string; description: string }> = {
  Nintendo: { subtitle: 'IMAGINATION IN MOTION', style: 'nintendo', description: 'The worlds you grew up with. All together.' },
  PlayStation: { subtitle: 'THE NEXT DIMENSION', style: 'playstation', description: 'Your PlayStation collection, one seamless library.' },
  Xbox: { subtitle: 'PLAY BEYOND LIMITS', style: 'xbox', description: 'Your Xbox adventures, ready when you are.' }
};
const gameTones = ['violet', 'azure', 'coral', 'aqua', 'gold', 'mint', 'rose'];
const gameTone = (game: Game) => gameTones[Math.abs([...game.id].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % gameTones.length];
function logError(error: unknown): string { return error instanceof Error ? error.message : String(error); }

function Logo({ small = false }: { small?: boolean }) {
  return <div className={`orbit-logo ${small ? 'orbit-logo-small' : ''}`} aria-label="Orbit">
    <span className="orbit-mark" aria-hidden="true"><span className="orbit-core" /><span className="orbit-path" /></span>
    {!small && <span className="orbit-wordmark">ORBIT<span className="logo-dot">.</span></span>}
  </div>;
}
function Planet({ minimal = false }: { minimal?: boolean }) {
  return <div className={`planet-scene ${minimal ? 'planet-small' : ''}`} aria-hidden="true">
    <div className="planet-glow" /><div className="planet-orbit outer" /><div className="planet-orbit inner" />
    <div className="planet"><span className="planet-continent" /><span className="planet-shine" /></div>
    <div className="planet-orbit front" /><span className="planet-satellite" />
  </div>;
}
function GameCover({ game, art, size = 'normal' }: { game: Game; art?: string; size?: 'normal' | 'large' | 'mini' }) {
  return <div className={`game-box tone-${gameTone(game)} cover-${size}`}>
    <div className="game-box-spine" />
    {art ? <img src={art} alt={`${game.title} cover`} className="cover-img" /> : <div className="generated-cover" aria-label={`${game.title} placeholder artwork`}>
      <span className="cover-sun" /><span className="cover-arc one" /><span className="cover-arc two" /><span className="cover-particle" />
      <span className="cover-title">{game.title}</span><span className="cover-footer">ORBIT LIBRARY</span>
    </div>}
    <div className="cover-bottom"><span>{game.console}</span><span>◈</span></div>
  </div>;
}
function Tag({ children, color = '' }: { children: ReactNode; color?: string }) { return <span className={`tag ${color}`}>{children}</span>; }
function CardHeading({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: ReactNode }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{aside}</div>;
}
function EmptyState({ icon: Icon = FolderOpen, title, description, action, onAction }: {
  icon?: typeof FolderOpen; title: string; description: string; action?: string; onAction?: () => void;
}) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={34} /></div><h3>{title}</h3><p>{description}</p>{action && <button className="button button-primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>;
}

export default function App() {
  const [data, setData] = useState<OrbitData | null>(null);
  const [page, setPage] = useState<Page>('home');
  const [consoleCategory, setConsoleCategory] = useState<ConsoleCategory>('All Games');
  const [family, setFamily] = useState<Family>('PlayStation');
  const [hoverFamily, setHoverFamily] = useState<Family>('Nintendo');
  const [layout, setLayout] = useState<LibraryLayout>('carousel');
  const [selected, setSelected] = useState<string>('');
  const [filter, setFilter] = useState('All consoles');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<Toast>(null);
  const [busy, setBusy] = useState(false);
  const [artwork, setArtwork] = useState<Record<string, string>>({});
  const [showAddGame, setShowAddGame] = useState(false);
  const [showAddEmulator, setShowAddEmulator] = useState(false);
  const [modTab, setModTab] = useState<'installed' | 'discover' | 'patches'>('installed');
  const [health, setHealth] = useState<string[]>([]);
  const [gamepad, setGamepad] = useState<string | null>(null);
  const [setup, setSetup] = useState<SetupStage>('welcome');
  const [setupRoot, setSetupRoot] = useState('');
  const [setupController, setSetupController] = useState('DualSense (PS5)');
  const [setupTheme, setSetupTheme] = useState('Orbit Dark');
  const [setupConsoles, setSetupConsoles] = useState<string[]>([...allConsoles]);
  const [setupPreview, setSetupPreview] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [now, setNow] = useState(new Date());
  const [installFilter, setInstallFilter] = useState<'installed' | 'available' | 'custom'>('installed');
  const [selectedEmulators, setSelectedEmulators] = useState<string[]>(['dolphin','cemu','pcsx2','rpcs3','shadps4','xbox360']);
  const [showInstallApproval, setShowInstallApproval] = useState<EmulatorRelease[] | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<Record<string, DownloadProgress>>({});
  const [downloading, setDownloading] = useState(false);
  const [orbitUpdate, setOrbitUpdate] = useState<OrbitUpdateStatus | null>(null);
  const [orbitUpdateChecking, setOrbitUpdateChecking] = useState(false);
  const [orbitUpdateError, setOrbitUpdateError] = useState('');
  const [orbitUpdateApproval, setOrbitUpdateApproval] = useState(false);
  const [orbitUpdateInstalling, setOrbitUpdateInstalling] = useState(false);
  const [orbitUpdateProgress, setOrbitUpdateProgress] = useState<OrbitUpdateProgress | null>(null);
  const [platform, setPlatform] = useState('');
  const [customName, setCustomName] = useState('');
  const [customConsole, setCustomConsole] = useState<Console>('Wii');
  const [customExecutable, setCustomExecutable] = useState('');
  const [customArgs, setCustomArgs] = useState('{game}');
  const [addGameConsole, setAddGameConsole] = useState<Console>('PS2');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const artAttempts=useRef(new Set<string>());
  // WebView2 requires a user gesture before sound can start. Keep navigation
  // audible (quietly) without making sound a prerequisite for any action.
  useEffect(()=>{
    const unlock=()=>unlockOrbitAudio();
    let lastFocus:EventTarget|null=null;
    const focus=(event:FocusEvent)=>{
      if(event.target===lastFocus)return;
      lastFocus=event.target;
      if(event.target instanceof HTMLElement && event.target.matches('button,select,input'))playOrbitCue('move');
    };
    const click=()=>playOrbitCue('select');
    window.addEventListener('pointerdown',unlock);
    window.addEventListener('keydown',unlock);
    window.addEventListener('orbit:user-action',unlock);
    window.addEventListener('focusin',focus);
    window.addEventListener('click',click);
    return ()=>{window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);window.removeEventListener('orbit:user-action',unlock);window.removeEventListener('focusin',focus);window.removeEventListener('click',click)};
  },[]);


  const notify = useCallback((message: string, kind: NonNullable<Toast>['kind'] = 'info') => {
    setToast({ message, kind });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  const perform = useCallback(async <T,>(operation: string, job: () => Promise<T>, onResult?: (result: T) => void) => {
    setBusy(true);
    try { const result = await job(); onResult?.(result); return result; }
    catch (e) {
      const message = logError(e); notify(message, 'error');
      if (isDesktop) void native('report_frontend_error', { operation, message }).catch(() => {});
      return undefined;
    } finally { setBusy(false); }
  }, [notify]);

  useEffect(() => {
    let active = true;
    void snapshot().then(async result => {
      if (!active) return;
      setData(result); setSetupRoot(result.root); setSetupController(result.controller); setSetupTheme(result.theme);
      setSetupConsoles(result.selectedConsoles);
      if (isDesktop) {
        void native<string>('system_platform').then(value => { if (active) setPlatform(value); }).catch(() => {});
        if (result.setupCompleted) {
          // Both scans preserve existing metadata and are safe to run on each launch.
          await native<OrbitData>('refresh_emulator_detection').catch(() => null);
          const updated = await native<OrbitData>('scan_library').catch(() => null);
          if (updated && active) setData(updated);
        }
      } else setPlatform('preview');
    }).catch(e => notify(logError(e), 'error'));
    const interval = setInterval(() => setNow(new Date()), 30000);
    const onError = (event: ErrorEvent) => {
      if (isDesktop) void native('report_frontend_error', { operation: 'ui_unhandled_error', message: event.message }).catch(() => {});
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isDesktop) void native('report_frontend_error', { operation: 'ui_unhandled_rejection', message: logError(event.reason) }).catch(() => {});
    };
    window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onRejection);
    return () => { active = false; clearInterval(interval); window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, [notify]);


  // Apply the preference after the first snapshot; the native window initially
  // opens in fullscreen even before React has loaded.
  useEffect(() => {
    if (!isDesktop || !data) return;
    let cancelled=false;
    const mode=data.displayMode||'fullscreen';
    const configure=async()=>{
      const window=getCurrentWindow();
      if (mode==='fullscreen') {
        await window.setFullscreen(true);
      } else if(mode==='borderless') {
        await window.setFullscreen(false);
        await window.setDecorations(false);
        await window.maximize();
      } else {
        await window.setFullscreen(false);
        await window.unmaximize();
        await window.setDecorations(true);
        await window.setSize(new LogicalSize(1280,800));
      }
    };
    void configure().catch(err=>{if(!cancelled)notify(`Display mode: ${logError(err)}`,'error');});
    return()=>{cancelled=true;};
  }, [data?.displayMode,Boolean(data),notify]);

  const selectedGame = useMemo(() => data?.games.find(g => g.id === selected) ?? null, [data, selected]);
  const libraryGames = useMemo(() => (data?.games ?? []).filter(g => familyOf(g.console) === family)
    .filter(g => filter === 'All consoles' || g.console === filter)
    .filter(g => g.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
    .sort((a, b) => a.title.localeCompare(b.title)), [data, family, filter, search]);
  const recentlyPlayed = useMemo(() => [...(data?.games ?? [])].filter(g => g.lastPlayed).sort((a, b) =>
    new Date(b.lastPlayed!).getTime() - new Date(a.lastPlayed!).getTime()).slice(0, 5), [data]);
  const favourites = data?.games.filter(g => g.favorite) ?? [];

  useEffect(() => {
    if (!isDesktop || !selectedGame?.artworkPath || artwork[selectedGame.id]) return;
    let active = true;
    void native<string | null>('game_artwork', { gameId: selectedGame.id }).then(image => {
      if (image && active) setArtwork(prev => ({ ...prev, [selectedGame.id]: image }));
    }).catch(() => {});
    return () => { active = false; };
  }, [selectedGame, artwork]);

  // A bounded batch keeps the initial library responsive even with many custom covers.
  useEffect(() => {
    if (!isDesktop || !data) return;
    let active = true;
    const needs = data.games.filter(g => g.artworkPath && !artwork[g.id]).slice(0, 60);
    if (!needs.length) return;
    void Promise.all(needs.map(g => native<string | null>('game_artwork', { gameId: g.id })
      .then(src => ({ id: g.id, src })).catch(() => ({ id: g.id, src: null })))).then(images => {
      if (!active) return;
      setArtwork(current => {
        const updated = { ...current };
        for (const image of images) if (image.src) updated[image.id] = image.src;
        return updated;
      });
    });
    return () => { active = false; };
  }, [data?.games]);

  // A local cover cache is filled automatically for missing games via Libretro
  // community thumbnails. Never replaces manually chosen covers.
  useEffect(()=>{
    if(!isDesktop||!data?.setupCompleted)return;
    let active=true;
    const pending=data.games.filter(g=>!g.artworkPath&&!artAttempts.current.has(g.id));
    const worker=async(batch:Game[])=>{
      for(const game of batch){
        if(!active)break;
        // Mark an attempt only when it actually starts. A library refresh
        // can cancel a worker, and its unprocessed games must remain eligible.
        if(artAttempts.current.has(game.id))continue;
        artAttempts.current.add(game.id);
        try {
          const image=await native<string|null>('auto_game_artwork',{gameId:game.id});
          if(image&&active)setArtwork(old=>({...old,[game.id]:image}));
        }catch{/* Network failures simply leave the fallback cover. */}
      }
    };
    void worker(pending.filter((_,i)=>i%2===0));
    void worker(pending.filter((_,i)=>i%2===1));
    return()=>{active=false};
  },[data?.setupCompleted,data?.games]);

  const openFamily = useCallback((next: Family) => {
    setFamily(next); setConsoleCategory(next); setFilter('All consoles'); setSearch(''); setPage('library');
    const first = data?.games.filter(g => familyOf(g.console) === next).sort((a, b) => a.title.localeCompare(b.title))[0];
    setSelected(first?.id ?? ''); setShowMenu(false);
  }, [data]);
  const showDetails = useCallback((game: Game) => { setSelected(game.id); setPage('details'); }, []);
  const launch = useCallback((game: Game) => {
    if (!isDesktop) { notify('Preview mode — install the desktop app to launch your own games.', 'info'); return; }
    void perform('launch_game', () => native<string>('launch_game', { gameId: game.id }), msg => notify(msg, 'success'));
  }, [perform, notify]);
  const selectGame = useCallback((game: Game) => { setSelected(game.id); launch(game); }, [launch]);
  const refresh = useCallback(() => {
    void perform('scan_library', () => native<OrbitData>('scan_library'), result => {
      setData(result); notify('Library scan finished', 'success');
    });
  }, [perform, notify]);
  const chooseArtwork = useCallback((game: Game) => {
    void perform('set_game_artwork', async () => {
      const path = await choosePath();
      if (!path) return null;
      return native<OrbitData>('set_game_artwork', { gameId: game.id, path });
    }, result => {
      if (result) { setData(result); setArtwork(prev => { const next = { ...prev }; delete next[game.id]; return next; }); notify('Artwork updated', 'success'); }
    });
  }, [perform, notify]);
  const toggleFavorite = useCallback((game: Game) => {
    void perform('toggle_favorite', () => native<OrbitData>('toggle_favorite', { gameId: game.id }), setData);
  }, [perform]);
  const openMods = useCallback((game: Game) => { setSelected(game.id); setModTab('installed'); setPage('mods'); }, []);

  const goBack = useCallback(() => {
    // A real confirmation dialog takes precedence over the shell's menus.
    if (orbitUpdateApproval) { setOrbitUpdateApproval(false); return; }
    if (showInstallApproval) { setShowInstallApproval(null); return; }
    // Dismiss a visible dropdown before its enclosing Add Game / Emulator modal.
    if(document.querySelector('.cs-dropdown-panel')) { window.dispatchEvent(new Event('orbit:dropdown-back')); return; }
    if (showAddGame) { setShowAddGame(false); return; }
    if (showAddEmulator) { setShowAddEmulator(false); return; }
    if(document.querySelector('.cs-quick-backdrop')) { window.dispatchEvent(new Event('orbit:console-back')); return; }
    if(page==='settings' && document.querySelector('.cs-settings-page[data-section]:not([data-section="main"])')) {
      window.dispatchEvent(new Event('orbit:console-back')); return;
    }
    if (!data?.setupCompleted || setupPreview) {
      const index=stages.indexOf(setup);
      if(index>0)setSetup(stages[index-1]);
      else if(setupPreview)setSetupPreview(false);
      return;
    }
    if (page === 'mods') { setPage('details'); return; }
    if (page === 'details') { setPage('library'); return; }
    if (page === 'library') { if(consoleCategory!=='All Games'){setConsoleCategory('All Games');setSelected('')}else setPage('home'); return; }
    setPage('home');
  }, [page, showAddGame, showAddEmulator, data?.setupCompleted, setupPreview, setup, showInstallApproval, orbitUpdateApproval, consoleCategory]);
  useControllerNavigation({
    key: `${(!data?.setupCompleted || setupPreview)? `setup-${setup}`:page}-${showAddGame}-${showAddEmulator}-${!!showInstallApproval}-${orbitUpdateApproval}`,
    onBack: goBack,
    onController: setGamepad,
    onShoulder: (delta) => {
      if (!data?.setupCompleted || setupPreview || showInstallApproval || orbitUpdateApproval || showAddGame || showAddEmulator || document.querySelector('.cs-quick-backdrop') || document.querySelector('.cs-dropdown-panel')) return;
      // Shoulder buttons ONLY change the five top-level tabs, regardless of
      // which control currently holds focus. Console categories use the D-pad.
      setPage(nextTopTab(page,delta));
    },
    onOptions: () => {
      if (!data?.setupCompleted || setupPreview || showInstallApproval || orbitUpdateApproval || document.querySelector('.cs-quick-backdrop')) return;
      if(page==='library'){
        const id=(document.activeElement as HTMLElement)?.closest('[data-game-id]')?.getAttribute('data-game-id') ?? selected;
        const game=data?.games.find(g=>g.id===id);
        if(game)showDetails(game);
      } else if(page==='home')setPage('settings');
    }
  });

  // Hooks must run in the same order on the boot screen and after the snapshot arrives.
  // Subscribing here (before the boot-screen early return) prevents React error #310.
  useEffect(() => {
    if(!isDesktop)return;
    let active=true;
    let unlisten:(()=>void)|undefined;
    void listen<DownloadProgress>('orbit://emulator-download',event=>{
      if(active)setDownloadProgress(old=>({...old,[event.payload.emulatorId]:event.payload}));
    }).then(fn=>{if(active)unlisten=fn;else fn();}).catch(()=>{});
    return()=>{active=false;unlisten?.();};
  },[]);

  // Refresh local playtime and recorded sessions after a game process exits.
  // Listening (rather than polling) keeps game-specific Statistics current.
  useEffect(() => {
    if(!isDesktop)return;
    let active=true;
    let unlisten:(()=>void)|undefined;
    void listen<string>('orbit://game-session-finished', async () => {
      try {
        const updated=await snapshot();
        if(active)setData(updated);
      } catch { /* a later refresh can still recover the saved sessions */ }
    }).then(fn=>{if(active)unlisten=fn;else fn();}).catch(()=>{});
    return()=>{active=false;unlisten?.();};
  },[]);

  // Startup checks never interrupt play. Installation requires a separate
  // controller-accessible confirmation and a verified Tauri update signature.
  useEffect(() => {
    if (!isDesktop || !data?.setupCompleted) return;
    let active=true;
    setOrbitUpdateChecking(true);
    void native<OrbitUpdateStatus>('check_orbit_update').then(result=>{
      if(active){setOrbitUpdate(result);setOrbitUpdateError('');}
    }).catch(error=>{
      if(active)setOrbitUpdateError(logError(error));
    }).finally(()=>{if(active)setOrbitUpdateChecking(false);});
    return ()=>{active=false;};
  }, [data?.setupCompleted]);

  useEffect(() => {
    if(!isDesktop)return;
    let active=true;let unlisten:(()=>void)|undefined;
    void listen<OrbitUpdateProgress>('orbit://app-update',event=>{
      if(active)setOrbitUpdateProgress(event.payload);
    }).then(fn=>{if(active)unlisten=fn;else fn();}).catch(()=>{});
    return ()=>{active=false;unlisten?.();};
  },[]);

  const checkOrbitAgain=async()=>{
    if(!isDesktop){notify('Update checks are available in the installed desktop app.');return;}
    setOrbitUpdateChecking(true);setOrbitUpdateError('');
    try {
      const result=await native<OrbitUpdateStatus>('check_orbit_update');
      setOrbitUpdate(result);
      notify(!result.configured?'This preview cannot check updates: the public verification key was not included in the build.':result.available?`Orbit v${result.version} is available.`:'Orbit is up to date.',result.available?'success':'info');
    }catch(error){const message=logError(error);setOrbitUpdateError(message);notify(message,'error');}
    finally {setOrbitUpdateChecking(false);}
  };
  const installOrbitUpdate=async()=>{
    if(!orbitUpdate?.available||!orbitUpdate.version)return;
    setOrbitUpdateApproval(false);setOrbitUpdateInstalling(true);
    setOrbitUpdateProgress({downloaded:0,total:null,phase:'downloading'});
    try {
      await native('install_orbit_update',{approvedVersion:orbitUpdate.version});
      // Windows exits when Tauri launches the verified NSIS installer.
      notify('Orbit update installed. Restart Orbit if it did not reopen.','success');
    }catch(error){setOrbitUpdateError(logError(error));notify(logError(error),'error');}
    finally {setOrbitUpdateInstalling(false);}
  };

  if (!data) return <div className="boot-screen"><Logo /><div className="boot-loader"/><span>Initializing your universe</span></div>;
  const showSetup = !data.setupCompleted || setupPreview;
  const isPreview = !isDesktop;
  const totalTime = data.games.reduce((total, g) => total + g.playtimeSeconds, 0);

  const finishSetup = async () => {
    if (setupPreview && data.setupCompleted) { setSetupPreview(false); setPage('home'); notify('Setup preview complete', 'success'); return; }
    const next = await perform('complete_setup', () => native<OrbitData>('complete_setup', { input: {
      root: setupRoot, controller: setupController, theme: setupTheme, selectedConsoles: setupConsoles
    } }), setData);
    if (next) { notify('Welcome to Orbit. Your library is ready.', 'success'); setSetupPreview(false); setPage('home'); }
  };

  const handleSetup = () => {
    const index = stages.indexOf(setup);
    if (setup === 'complete') { void finishSetup(); return; }
    if (setup === 'storage' && !setupRoot.trim()) { notify('Choose an Orbit storage folder', 'error'); return; }
    if (setup === 'platforms' && setupConsoles.length === 0) { notify('Select at least one console', 'error'); return; }
    setSetup(stages[index + 1]);
  };
  const updatePreference = (field: 'theme' | 'controller' | 'backgroundMode' | 'displayMode', value: string) => {
    if (!isDesktop) { setData(prev => prev ? { ...prev, [field]: value } : prev); return; }
    void perform('update_preferences', () => native<OrbitData>('update_preferences', { [field]: value }), setData);
  };
  const addGame = async (consoleName: Console) => {
    const result = await perform('add_game', async () => {
      const path = await choosePath(false);
      if (!path) return null;
      return native<OrbitData>('add_game', { path, console: consoleName });
    }, updated => {
      if (updated) { setData(updated); setShowAddGame(false); notify('Game added to your library', 'success'); }
    });
    return result;
  };
  const importMod = (game: Game) => {
    void perform('import_mod', async () => {
      const archive = await choosePath(); if (!archive) return null;
      return native<OrbitData>('import_mod', { gameId: game.id, archive });
    }, result => { if (result) { setData(result); notify('Mod package saved. Installation is not yet supported in v0.1.', 'success'); } });
  };
  const requestDownloads = async (emulators: Emulator[]) => {
    if(!isDesktop){notify('Emulator downloads are available in the desktop app.', 'info');return;}
    if(!emulators.length){notify('Choose an emulator to install first.', 'info');return;}
    setBusy(true);
    const releases:EmulatorRelease[]=[];
    const missing:string[]=[];
    for(const emulator of emulators){
      try {releases.push(await native<EmulatorRelease>('emulator_release',{emulatorId:emulator.id}));}
      catch(e){missing.push(`${emulator.name}: ${logError(e)}`);}
    }
    setBusy(false);
    if(missing.length) notify(`No automatic package: ${missing.join(' | ').slice(0,280)}`, 'info');
    if(releases.length)setShowInstallApproval(releases);
  };
  const approveDownloads = async () => {
    const releases=showInstallApproval;
    if(!releases?.length)return;
    setShowInstallApproval(null);setDownloading(true);
    const errors:string[]=[];
    for(const release of releases){
      try {
        const updated=await native<OrbitData>('install_emulator',{
          emulatorId:release.emulatorId,
          approvedVersion:release.version,
          approvedAsset:release.assetName,
          root:(!data?.setupCompleted || setupPreview)?setupRoot:data?.root
        });
        setData(updated);
        const emulator=updated.emulators.find(e=>e.id===release.emulatorId);
        if(emulator?.executable)notify(`${emulator.name} installed and configured`, 'success');
        else notify(`${release.assetName} downloaded. Select Finish setup or Locate executable to complete configuration.`, 'info');
      } catch(error){errors.push(`${release.emulatorId}: ${logError(error)}`);}
    }
    setDownloading(false);
    if(errors.length)notify(errors.join(' | ').slice(0,380),'error');
  };
  const completeExisting=(emulator:Emulator)=>{
    void perform('complete_emulator_download',()=>native<OrbitData>('complete_emulator_download',{emulatorId:emulator.id}),result=>{
      setData(result);
      notify(`${emulator.name} is now ready to launch!`,'success');
    });
  };
  const configuration = (emulator: Emulator) => {
    void perform('configure_emulator', async () => {
      const executable = await choosePath();
      if (!executable) return null;
      return native<OrbitData>('configure_emulator', { emulatorId: emulator.id, executable });
    }, result => { if (result) { setData(result); notify(`${emulator.name} configured`, 'success'); } });
  };
  const addCustomEmulator = () => {
    void perform('add_custom_emulator', () => native<OrbitData>('add_custom_emulator', { input: {
      name: customName, consoles: [customConsole], executable: customExecutable,
      args: customArgs.split(' ').filter(Boolean)
    } }), result => { setData(result); setShowAddEmulator(false); setCustomName(''); setCustomExecutable(''); notify('Custom emulator added', 'success'); });
  };
  const checkHealth = () => void perform('health_check', () => native<string[]>('health_check'), result => {
    setHealth(result); notify(result.length ? `${result.length} issue(s) found` : 'Health check passed', result.length ? 'info' : 'success');
  });
  const exportReport = () => void perform('export_diagnostics', () => native<string>('export_diagnostics'), path => notify(`Report saved: ${path}`, 'success'));
  const removeGame = (game: Game) => {
    if (!window.confirm(`Remove ${game.title} from Orbit? The game files will NOT be deleted.`)) return;
    void perform('remove_game', () => native<OrbitData>('remove_game', { gameId: game.id }), result => {
      setData(result); setPage('library'); notify('Removed from library; original files unchanged', 'success');
    });
  };
  const renameGame = (game: Game) => {
    const title = window.prompt('Game title', game.title);
    if (!title || title.trim() === game.title) return;
    void perform('rename_game', () => native<OrbitData>('rename_game', { gameId: game.id, title }), setData);
  };

  // Reference-screen mode lives alongside the previous UI until visual QA is complete.
  // Both use the same Rust store, download approval, signed updater and game commands.
  if (!showSetup) return <div className={`orbit-app orbit-reference-app view-${page}`}>
    <ConsoleShell
      data={data} page={page} category={consoleCategory} onPage={setPage}
      onCategory={c => {setConsoleCategory(c); if(c==='PlayStation'||c==='Xbox'||c==='Nintendo')setFamily(c); setSelected('');}}
      selectedId={selected} onSelectId={setSelected} artwork={artwork} gamepad={gamepad} now={now}
      busy={busy} downloading={downloading} progress={downloadProgress}
      update={orbitUpdate} updateChecking={orbitUpdateChecking} updateError={orbitUpdateError}
      onCheckUpdate={()=>void checkOrbitAgain()} onInstallUpdate={()=>setOrbitUpdateApproval(true)}
      onAddGame={()=>setShowAddGame(true)} onAddEmulator={()=>setShowAddEmulator(true)} onScan={refresh}
      onPlay={launch} onDetails={showDetails} onMods={openMods} onImportMod={importMod} onRename={renameGame} onRemove={removeGame} onFavorite={toggleFavorite} onArt={chooseArtwork}
      onAssign={(game,emulatorId)=>{if(emulatorId)void perform('assign_emulator',()=>native<OrbitData>('assign_emulator',{gameId:game.id,emulatorId}),setData)}}
      onInstallEmulator={emulator=>void requestDownloads([emulator])} onConfigureEmulator={configuration}
      onFinishEmulator={completeExisting} onPreference={updatePreference}
      onSetupPreview={()=>{setSetup('welcome');setSetupPreview(true)}}
      onDiagnostics={()=>setPage('diagnostics')} onHealth={checkHealth} onExport={exportReport}
    />
    {orbitUpdateApproval&&orbitUpdate?.version&&<div className="modal-backdrop" role="presentation"><section className="modal glass-panel update-approval" role="dialog" aria-modal="true" aria-label="Approve Orbit update"><div className="setup-icon"><RefreshCw size={28}/></div><span className="eyebrow">OFFICIAL SIGNED RELEASE</span><h2>Update Orbit to v{orbitUpdate.version}?</h2><p>Orbit will download the publisher-signed Windows installer, verify its signature and close the launcher to install. Finish any running game before continuing. Your local game library will stay in place.</p><div className="modal-actions"><button className="button button-ghost" onClick={()=>setOrbitUpdateApproval(false)}>Later</button><button className="button button-primary" data-nav-default="true" onClick={()=>void installOrbitUpdate()}><ShieldCheck size={18}/> Update now</button></div></section></div>}
    {showInstallApproval && <div className="modal-backdrop" role="presentation"><section className="modal glass-panel download-consent" role="dialog" aria-modal="true" aria-label="Approve emulator downloads"><div className="setup-icon"><Download size={28}/></div><span className="eyebrow">OFFICIAL EMULATOR PACKAGES</span><h2>Approve downloads</h2><p>Orbit will download these emulator builds directly from their official GitHub Releases into your selected Orbit folder. This requires an internet connection.</p><div className="download-consent-list" data-controller-scroll="priority" aria-label="Packages to install">{showInstallApproval.map(r=><div key={r.emulatorId} tabIndex={0} aria-label={`${r.emulatorId} ${r.version}`}><strong>{r.emulatorId.toUpperCase()} <small>{r.version}</small></strong><span>{r.assetName} · {r.bytes?(r.bytes/1048576).toFixed(1)+' MB':'size unknown'}</span><small>{r.autoExtract?'ZIP / 7z · unpacked automatically':'Package · manual install may be needed'} · {r.sha256?'SHA-256 published by upstream':'No upstream checksum provided'}</small><small>Publisher: {r.source}</small></div>)}</div><div className="setup-callout"><ShieldCheck size={18}/> No emulator is downloaded without approval. Orbit never downloads copyrighted games, system firmware or BIOS.</div><div className="modal-actions"><button className="button button-ghost" onClick={()=>setShowInstallApproval(null)}>Cancel</button><button className="button button-primary" data-nav-default="true" onClick={()=>void approveDownloads()}><Download size={17}/> Download {showInstallApproval.every(r=>r.bytes>0)?(showInstallApproval.reduce((n,r)=>n+r.bytes,0)/1048576).toFixed(0)+' MB':'selected'}</button></div></section></div>}
    {showAddGame && <div className="modal-backdrop" onMouseDown={() => setShowAddGame(false)}><section className="modal glass-panel" onMouseDown={(e: { stopPropagation(): void }) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add game"><button className="modal-close" onClick={() => setShowAddGame(false)}><X size={20}/></button><div className="setup-icon"><Plus size={26}/></div><span className="eyebrow">EXPAND YOUR UNIVERSE</span><h2>Add a game</h2><p>Import a game file or installed native app that you already own. The original stays in place.</p><label className="field-label">Console<ConsoleDropdown label="Game system" value={addGameConsole} onChange={v=>setAddGameConsole(v as Console)} options={allConsoles.map(c=>({value:c,label:c}))}/></label><button className="button button-primary full-width" disabled={busy} onClick={() => void addGame(addGameConsole)}><Upload size={18}/> Choose game file</button><div className="modal-note"><Info size={16}/> For folder-format games (such as PS3), put your game inside the appropriate Orbit folder and use Scan Library. The game is not downloaded or copied.</div></section></div>}
    {showAddEmulator && <div className="modal-backdrop" onMouseDown={() => setShowAddEmulator(false)}><section className="modal glass-panel" onMouseDown={(e: { stopPropagation(): void }) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add custom emulator"><button className="modal-close" onClick={() => setShowAddEmulator(false)}><X size={20}/></button><div className="setup-icon"><Cpu size={26}/></div><span className="eyebrow">BUILD YOUR OWN CONNECTION</span><h2>Add custom emulator</h2><p>Select a trusted application and configure how it opens your game files.</p><label className="field-label">Display name<input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="My Emulator" /></label><label className="field-label">Console<ConsoleDropdown label="Emulator system" value={customConsole} onChange={v=>setCustomConsole(v as Console)} options={allConsoles.map(c=>({value:c,label:c}))}/></label><label className="field-label">Executable<button className="path-box compact" onClick={() => void perform('choose_emulator', () => choosePath(), path => { if (path) setCustomExecutable(path); })}><FolderOpen size={17}/><span>{customExecutable || 'Choose executable...'}</span></button></label><label className="field-label">Launch arguments<input value={customArgs} onChange={e => setCustomArgs(e.target.value)} placeholder="{game}" /></label><div className="modal-note"><ShieldCheck size={16}/> Commands are executed directly, without a shell. Only connect programs you trust.</div><button className="button button-primary full-width" disabled={!customName.trim() || !customExecutable || busy} onClick={addCustomEmulator}><Plus size={17}/> Add to Orbit</button></section></div>}
    {downloading && <div className="download-live" role="status"><LoaderCircle size={19} className="spin"/><div><strong>Downloading emulator packages</strong>{Object.values(downloadProgress).filter(p=>p.phase==='downloading'||p.phase==='extracting').map(p=><span key={p.emulatorId}>{p.emulatorId} · {p.phase} {p.total?Math.round(100*p.received/p.total)+'%':''}</span>)}</div></div>}
    {toast && <div className={`toast toast-${toast.kind}`} role="status">{toast.kind === 'error' ? <AlertCircle size={19}/> : toast.kind === 'success' ? <CheckCircle2 size={19}/> : <Info size={19}/>}<span>{toast.message}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16}/></button></div>}
  </div>;

  return <div className={`orbit-app ${data.theme === 'Aurora' ? 'theme-aurora' : data.theme === 'Solar Blue' ? 'theme-solar' : ''} ${(!data.setupCompleted || setupPreview) ? 'in-setup' : `view-${page}`} ${page==='library' ? `accent-${family.toLowerCase()}` : page==='home'? `accent-${hoverFamily.toLowerCase()}` : ''}`}>
    <div className="cosmic-background"><div className="aero-aurora"/><div className="aero-caustics"/><div className="space-haze"/><div className="starfield far"/><div className="starfield near"/><div className="atmosphere" />{selectedGame && artwork[selectedGame.id] && data.backgroundMode === 'Game artwork' && ['library','details','mods'].includes(page) && <div className="dynamic-game-background" style={{ backgroundImage: `url(${artwork[selectedGame.id]})` }} />}</div>
    {showSetup ? <div className="setup-overlay">
      <header className="setup-top"><Logo/><span className="eyebrow">FIRST-RUN CONFIGURATION</span><span className="step-count">{stages.indexOf(setup) + 1} / {stages.length}</span></header>
      <div className="setup-scene"><Planet minimal /></div>
      <section className="setup-panel glass-panel" data-setup-stage={setup} data-controller-scroll="priority">
        <div className="cs-setup-brand"><span>Orbit</span><b>✦</b></div>
        <div className="cs-setup-foursteps" aria-label="Setup phases">{(['Welcome','Essentials','Emulators','Finish'] as const).map((name,i)=><div key={name} className={i<=setupPhase(setup)?'reached':''}><span/><small>{name}</small></div>)}</div>
        <div className="setup-progress" aria-label={`Setup step ${stages.indexOf(setup)+1} of ${stages.length}`}>{stages.map(stage => <div key={stage} title={stageTitles[stage]} className={`progress-step ${stages.indexOf(stage) <= stages.indexOf(setup) ? 'active' : ''}`}/>)}</div><div className="setup-step-label"><span>STEP {stages.indexOf(setup)+1} / {stages.length}</span><strong>{stageTitles[setup]}</strong></div>
        {setup === 'welcome' && <><div className="setup-icon"><Rocket size={29}/></div><span className="eyebrow">A NEW UNIVERSE AWAITS</span><h1>Welcome to <em>Orbit.</em></h1><p>Your games, emulators, and customizations — together in one beautifully connected space. Let's prepare your launchpad.</p><div className="setup-callout"><Sparkles size={19}/> Everything is stored locally. Orbit does not include games, BIOS, or firmware.</div></>}
        {setup === 'storage' && <><div className="setup-icon"><HardDrive size={29}/></div><span className="eyebrow">YOUR OWN LITTLE UNIVERSE</span><h1>Choose your game folder.</h1><p>Orbit has suggested a default location. You can keep it and continue, or browse to a different folder. Orbit will organize your Nintendo, PlayStation, and Xbox games into individual console folders here.</p><div className="path-box"><Folder size={19}/><span title={setupRoot}>{setupRoot || 'No folder selected'}</span><button className="icon-button" aria-label="Browse folders" onClick={() => void perform('choose_root', () => choosePath(true), path => { if (path) setSetupRoot(path); })}><FolderOpen size={20}/></button></div><div className="setup-callout"><Info size={18}/> You can move or back up this data folder. Some emulator apps will still use system-specific directories.</div></>}
        {setup === 'platforms' && <><div className="setup-icon"><Gamepad2 size={29}/></div><span className="eyebrow">PERSONALIZE YOUR LIBRARY</span><h1>Choose your platforms.</h1><p>Only these platforms will be scanned. You can change your selection later.</p><div className="setup-platforms">{families.map(fam => <div className="setup-platform" key={fam}><b>{fam}</b><div>{consoles[fam].map(c => <button key={c} className={`console-chip ${setupConsoles.includes(c) ? 'chosen' : ''}`} onClick={() => setSetupConsoles(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])}>{setupConsoles.includes(c) && <Check size={13}/>} {c}</button>)}</div></div>)}</div></>}
        {setup === 'emulators' && <><div className="setup-icon"><Cpu size={29}/></div><span className="eyebrow">CHOOSE YOUR ENGINES</span><h1>Make your systems playable.</h1><p>Choose emulators to download from their official releases. Downloads are optional — you can skip this step and set them up later in Emulator Manager.</p><div className="setup-emulators installer-list">{data.emulators.filter(e=>e.consoles.some(c=>setupConsoles.includes(c))).map(e=>{
          const progress=downloadProgress[e.id]; const included=selectedEmulators.includes(e.id);
          return <div key={e.id} className={`installer-row ${included?'installer-selected':''}`}>
            <button className="installer-choice" aria-pressed={included} aria-label={`${included?'Exclude':'Include'} ${e.name}`} onClick={()=>setSelectedEmulators(old=>included?old.filter(x=>x!==e.id):[...old,e.id])}>{included?<Check size={17}/>:<Plus size={17}/>}</button>
            <span className="emu-icon"><Cpu size={20}/></span><span className="installer-meta"><b>{e.name}</b><small>{e.consoles.join(' · ')}</small></span>
            {progress?.phase==='downloading'?<span className="installer-status">{progress.total?Math.round(progress.received/progress.total*100):0}%</span>:<Tag color={e.executable?'green':'amber'}>{e.executable?'Ready':e.downloadedPackage?'Downloaded':'Not installed'}</Tag>}
            <button className="installer-install button button-outline" disabled={downloading||busy||Boolean(e.executable)||Boolean(e.downloadedPackage)} onClick={()=>void requestDownloads([e])}><Download size={15}/> Download</button>
            {e.downloadedPackage&&!e.executable&&/\.(zip|7z)$/i.test(e.downloadedPackage)&&<button className="button button-primary installer-install" disabled={busy||downloading} onClick={()=>void completeExisting(e)}><Package size={15}/> Finish setup</button>}
            {!e.executable && <button className="installer-locate button button-ghost" title={`Find installed ${e.name}`} onClick={()=>configuration(e)}><FolderOpen size={17}/></button>}
          </div>;
        })}</div><div className="setup-install-footer"><span><ShieldCheck size={16}/> Games, BIOS, keys and firmware are never downloaded.</span><button className="button button-primary" disabled={downloading||busy} onClick={()=>void requestDownloads(data.emulators.filter(e=>selectedEmulators.includes(e.id)&&e.consoles.some(c=>setupConsoles.includes(c))&&!e.executable&&!e.downloadedPackage))}><Download size={17}/> Download selected</button></div></>}
        {setup === 'controller' && <><div className="setup-icon"><Gamepad2 size={29}/></div><span className="eyebrow">HOW DO YOU PLAY?</span><h1>Your controller. Your rules.</h1><p>Select your preferred button prompts. Use the D-pad or left stick to move, Cross / A to select, and Circle / B to go back.</p><div className="controller-options">{['DualSense (PS5)', 'DualShock 4', 'Xbox Controller', 'Nintendo Switch Pro', 'Generic Gamepad', 'Keyboard & Mouse'].map(name => <button key={name} className={`controller-option ${setupController === name ? 'chosen' : ''}`} onClick={() => setSetupController(name)}><Gamepad2 size={22}/><span>{name}</span>{setupController === name && <CheckCircle2 size={19}/>}</button>)}</div><div className="controller-detection"><span className={`status-dot ${gamepad ? 'green' : ''}`}/>{gamepad ? `Connected: ${gamepad}` : 'No gamepad detected yet — keyboard and mouse always work'}</div></>}
        {setup === 'appearance' && <><div className="setup-icon"><Palette size={29}/></div><span className="eyebrow">SET YOUR ATMOSPHERE</span><h1>Make it yours.</h1><p>Choose your starting color palette. Animated orbital backgrounds and game artwork are enabled by default.</p><div className="theme-options">{['Orbit Dark', 'Solar Blue', 'Aurora'].map(theme => <button key={theme} className={`theme-tile tile-${theme.toLowerCase().replace(' ', '-')} ${setupTheme === theme ? 'chosen' : ''}`} onClick={() => setSetupTheme(theme)}><span className="theme-preview"><span/></span><b>{theme}</b>{setupTheme === theme && <Check size={18}/>}</button>)}</div><div className="setup-callout"><WandSparkles size={18}/> You can adjust visual effects and backgrounds any time in Settings.</div></>}
        {setup === 'complete' && <><div className="setup-icon complete"><CheckCircle2 size={35}/></div><span className="eyebrow">READY FOR LIFTOFF</span><h1>Your orbit begins here.</h1><p>We've prepared your configuration. Next, add your own games, link emulator installations, and make the universe yours.</p><div className="setup-summary"><span><Check size={18}/> {setupConsoles.length} platforms selected</span><span><Check size={18}/> {setupController} prompts</span><span><Check size={18}/> {setupTheme} theme</span></div></>}
        <div className="setup-actions">{setup==='emulators'&&<button className="button button-ghost setup-skip" onClick={()=>setSetup('controller')}>Set up emulators later</button>}{setup !== 'welcome' && <button className="button button-ghost" onClick={() => setSetup(stages[Math.max(0, stages.indexOf(setup) - 1)])}><ArrowLeft size={17}/> Back</button>}{setup === 'welcome' && <span/>}<button className="button button-primary" data-nav-default={['welcome','complete'].includes(setup)?'true':undefined} disabled={busy} onClick={handleSetup}>{busy ? <LoaderCircle className="spin" size={18}/> : setup === 'complete' ? <Rocket size={18}/> : <ArrowRight size={18}/>} {setup === 'complete' ? 'Enter Orbit' : setup === 'welcome' ? 'Get started' : 'Continue'}</button></div>
        <div className="setup-gamepad-hint"><Gamepad2 size={17}/> D-pad / Left stick: move <span>✕ / A: select</span><span>◯ / B: back</span><span>Right stick: scroll</span></div>
      </section>
      <div className="setup-foot">© Orbit · Bring your own legally obtained games, firmware and BIOS · <span>Offline-first</span></div>
    </div> : <>
      <aside className="side-rail">
        <button className="rail-brand" aria-label="Orbit Home" onClick={() => setPage('home')}><Logo small /></button>
        <nav aria-label="Main navigation"><button title="Home" aria-label="Home" className={page === 'home' ? 'active' : ''} onClick={() => setPage('home')}><Home size={23}/></button>
          <button title="Statistics" aria-label="Statistics" className={page === 'stats' ? 'active' : ''} onClick={() => setPage('stats')}><Activity size={22}/></button>
          <button title="Emulators" aria-label="Emulators" className={page === 'emulators' ? 'active' : ''} onClick={() => setPage('emulators')}><Cpu size={23}/></button>
          <button title="Settings" aria-label="Settings" className={page === 'settings' ? 'active' : ''} onClick={() => setPage('settings')}><Settings size={23}/></button></nav>
        <div className="rail-bottom"><button className={page === 'diagnostics' ? 'active' : ''} title="Diagnostics" aria-label="Diagnostics" onClick={() => setPage('diagnostics')}><Terminal size={22}/></button><div className="rail-avatar">O</div></div>
      </aside>
      <div className="application-layout">
        <header className="app-topbar"><div className="top-left"><Logo/><span className="top-divider"/><span className="breadcrumb">{page === 'home' ? 'Home' : page === 'library' ? `${family} Library` : page === 'details' ? selectedGame?.title ?? 'Game Details' : page === 'mods' ? 'Mod Hub' : page === 'emulators' ? 'Emulator Manager' : page === 'stats' ? 'Statistics' : page === 'diagnostics' ? 'Diagnostics' : 'Settings'}</span></div>
          <div className="top-right"><span className="top-connected"><span className={`status-dot ${gamepad ? 'green' : ''}`}/>{gamepad ? 'Controller connected' : 'Keyboard ready'}</span><span className="top-time">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><button className="top-action" title="Open Settings" aria-label="Open settings" onClick={() => setPage('settings')}><Settings size={20}/></button></div>
        </header>
        {isPreview && <div className="preview-banner"><Info size={15}/> Interactive browser preview — example games only. File operations require the desktop build.</div>}
        <main className="main-content" key={page}>
                     {page === 'home' && <div className="console-home">
             <div className="console-intro"><span className="eyebrow">ORBIT · YOUR PERSONAL GAME UNIVERSE</span><h1>Where to next?</h1><p>Pick a library. Everything else is one button away.</p></div>
             <section className="console-platform-shelf" aria-label="Console libraries" data-nav-lane="platforms" data-controller-scroll="horizontal">
               {families.map((fam,i)=><button key={fam} data-nav-default={i===0?'true':undefined} className={`console-platform-tile platform-${fam.toLowerCase()} ${hoverFamily===fam?'is-selected':''}`} onFocus={()=>setHoverFamily(fam)} onMouseEnter={()=>setHoverFamily(fam)} onClick={()=>openFamily(fam)}>
                 <div className="console-tile-ambient"/><span className="console-platform-index">0{i+1} / LIBRARY</span><span className="console-platform-glyph">{fam==='Nintendo'?<Compass size={45}/>:fam==='PlayStation'?<Gamepad2 size={45}/>:<Command size={45}/>}</span>
                 <span className="console-platform-text"><strong>{fam}</strong><small>{data.games.filter(g=>familyOf(g.console)===fam).length} games · {consoles[fam].join(' / ')}</small></span><ChevronRight size={24}/>
               </button>)}
             </section>
             <section className="console-lower-deck">
               <div className="console-recent"><div className="console-section-heading"><span className="eyebrow">YOUR COLLECTION</span><h2>Pick up & play</h2></div>
                 {recentlyPlayed.length?<div className="console-recent-shelf" data-nav-lane="recent" data-controller-scroll="horizontal">{recentlyPlayed.slice(0,9).map(game=><button key={game.id} className="console-recent-card" onClick={()=>selectGame(game)} title={`Play ${game.title}`}><GameCover game={game} art={artwork[game.id]}/><strong>{game.title}</strong><small>{game.console}</small></button>)}</div>:
                   <div className="console-recent-empty"><Sparkles size={27}/><span>Your recently played games will appear here.</span><button onClick={()=>setShowAddGame(true)}>Add your first game <ArrowRight size={16}/></button></div>}
               </div>
               <div className="console-quick-access"><span className="eyebrow">QUICK ACCESS</span><button onClick={()=>setPage('emulators')}><Cpu size={22}/><span>Emulators<small>Download & configure</small></span><ChevronRight size={17}/></button><button onClick={()=>setPage('settings')}><Settings size={22}/><span>Settings<small>Controller & display</small></span><ChevronRight size={17}/></button><button onClick={()=>setShowAddGame(true)}><Plus size={22}/><span>Add a game<small>Grow your collection</small></span><ChevronRight size={17}/></button></div>
             </section>
             <div className="console-button-guide"><span>◯ Back</span><span>✕ Select</span><span>L1 / R1 Switch section</span><span>Right stick Scroll</span></div>
           </div>}
           {page === 'library' && <div className={`console-library platform-${family.toLowerCase()}`}>
             <div className="console-library-top"><button className="console-back" onClick={()=>setPage('home')} aria-label="Back to libraries"><ArrowLeft size={20}/></button><div><span className="eyebrow">ORBIT / {platformThemes[family].subtitle}</span><h1>{family}</h1><p>{libraryGames.length} games · Use L1 / R1 to change platform</p></div>
               <div className="console-library-filters"><div className="console-view-switch" aria-label="Library layout"><button aria-label="Carousel" title="Carousel" className={layout==='carousel'?'active':''} onClick={()=>setLayout('carousel')}><Layers size={17}/></button><button aria-label="Grid" title="Grid" className={layout==='grid'?'active':''} onClick={()=>setLayout('grid')}><LayoutGrid size={17}/></button><button aria-label="List" title="List" className={layout==='list'?'active':''} onClick={()=>setLayout('list')}><List size={17}/></button></div><label><Search size={16}/><input aria-label="Search games" placeholder="Find game" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Console filter" value={filter} onChange={e=>setFilter(e.target.value)}><option>All consoles</option>{consoles[family].map(c=><option key={c}>{c}</option>)}</select></div>
             </div>
             {libraryGames.length?<><div className={`console-library-showcase library-${layout}`} aria-label={`${family} game shelf`} data-nav-lane="games" data-controller-scroll="horizontal">
               {libraryGames.map((game,i)=><button key={game.id} data-game-id={game.id} data-nav-default={i===0?'true':undefined} className={`console-shelf-game ${selected===game.id?'is-current':''}`} onFocus={()=>setSelected(game.id)} onMouseEnter={()=>setSelected(game.id)} onClick={()=>selectGame(game)} title={`Play ${game.title}`}><GameCover game={game} art={artwork[game.id]}/><strong>{game.title}</strong><small>{game.console}</small></button>)}
               <button className="console-shelf-add" onClick={()=>{setAddGameConsole(consoles[family][0]);setShowAddGame(true);}}><Plus size={27}/><strong>Add game</strong></button>
             </div><div className="console-library-spotlight"><div><span className="eyebrow">SELECTED GAME</span><h2>{selectedGame&&familyOf(selectedGame.console)===family?selectedGame.title:'Choose a game'}</h2><p>{selectedGame&&familyOf(selectedGame.console)===family?selectedGame.console+' · '+formatTime(selectedGame.playtimeSeconds):'Use left and right to browse your collection'}</p></div><div className="console-spotlight-actions" data-nav-lane="actions">{selectedGame&&familyOf(selectedGame.console)===family&&<><button className="button button-primary" onClick={()=>selectGame(selectedGame)}><Play size={17}/> Play</button><button className="button button-outline" onClick={()=>showDetails(selectedGame)}>Game options</button></>}<button className="button button-ghost" onClick={refresh} disabled={busy}><RefreshCw size={18}/> Rescan</button></div></div></>:
                 <EmptyState icon={Gamepad2} title="Your shelf is empty" description="Add a game, or drop your legally obtained files into the console folder and scan your library." action="Add a game" onAction={()=>{setAddGameConsole(consoles[family][0]);setShowAddGame(true);}}/>}
             <div className="console-button-guide"><span>✕ Play</span><span>Options Game details</span><span>◯ Back</span><span>L1 / R1 Libraries</span></div>
           </div>}
{page === 'details' && selectedGame && <><div className="page-intro"><button className="back-circle" onClick={() => setPage('library')}><ArrowLeft size={19}/></button><div><span className="eyebrow">GAME DETAILS · {selectedGame.console}</span><h1>{selectedGame.title}</h1></div></div><div className="details-panel glass-panel"><div className="details-art"><GameCover game={selectedGame} art={artwork[selectedGame.id]} size="large"/><span className="art-shine"/></div><div className="details-content"><div className="details-top"><Tag color="cyan">{familyOf(selectedGame.console)}</Tag><Tag>{selectedGame.console}</Tag>{selectedGame.favorite && <Tag color="rose">♥ Favourite</Tag>}</div><h2>{selectedGame.title}</h2><p className="details-description">Launch your adventure, customize its appearance, or manage compatible mods and patches from one place.</p><div className="game-facts"><div><span>TOTAL PLAYTIME</span><b>{formatTime(selectedGame.playtimeSeconds)}</b></div><div><span>LAST PLAYED</span><b>{formatDate(selectedGame.lastPlayed)}</b></div><div><span>LAUNCH METHOD</span><b>{data.emulators.find(e => e.id === selectedGame.emulatorId)?.name ?? data.emulators.find(e => e.consoles.includes(selectedGame.console) && e.executable)?.name ?? 'Not configured'}</b></div></div><div className="details-actions"><button className="button button-primary" onClick={() => launch(selectedGame)}><Play size={17} fill="currentColor"/> Play game</button><button className="button button-outline" onClick={() => openMods(selectedGame)}><Package size={18}/> Mods & Patches <ArrowRight size={16}/></button><button className={`button button-icon-label ${selectedGame.favorite ? 'liked' : ''}`} onClick={() => toggleFavorite(selectedGame)} aria-label="Toggle favourite"><Heart size={19} fill={selectedGame.favorite ? 'currentColor' : 'none'}/></button></div></div><div className="details-quick-actions" aria-label="Game actions"><span className="eyebrow">GAME ACTIONS</span>
              <button data-nav-default="true" className="quick-action action-play" onClick={()=>launch(selectedGame)}><Play size={17} fill="currentColor"/> Play <ChevronRight size={15}/></button>
              <button className="quick-action action-mods" onClick={()=>openMods(selectedGame)}><Package size={17}/> Mods &amp; Patches <ChevronRight size={15}/></button>
              <button className="quick-action" onClick={()=>{setShowMenu(true);document.querySelector('.details-secondary')?.scrollIntoView({block:'nearest',behavior:'smooth'});}}><Settings size={17}/> Game settings <ChevronRight size={15}/></button>
              <button className="quick-action" onClick={()=>toggleFavorite(selectedGame)}><Heart size={17} fill={selectedGame.favorite?'currentColor':'none'}/> {selectedGame.favorite?'Unfavourite':'Favourite'} <ChevronRight size={15}/></button>
              <button className="quick-action" onClick={()=>chooseArtwork(selectedGame)}><ImageIcon size={17}/> Change artwork <ChevronRight size={15}/></button>
              <button className="quick-action" onClick={()=>notify('Game metadata matching is planned; use Game Settings to edit the title for now.','info')}><Info size={17}/> More information <ChevronRight size={15}/></button>
            </div></div><div className="details-secondary"><div className="detail-card glass-panel"><div className="detail-card-icon"><ImageIcon size={23}/></div><div><h3>Artwork & identity</h3><p>Give this adventure a cover of its own.</p></div><button className="button button-ghost" onClick={() => chooseArtwork(selectedGame)}>Change artwork</button></div><div className="detail-card glass-panel"><div className="detail-card-icon"><Settings size={23}/></div><div><h3>Game settings</h3><p>Change launch method and edit metadata.</p></div><button className="button button-ghost" onClick={() => setShowMenu(v => !v)}>Configure <ChevronDown size={14}/></button>{showMenu && <div className="detail-popover"><label>Emulator<select value={selectedGame.emulatorId ?? ''} onChange={e => { if (e.target.value) void perform('assign_emulator', () => native<OrbitData>('assign_emulator', { gameId: selectedGame.id, emulatorId: e.target.value }), setData); }}><option value="">Automatic</option>{data.emulators.filter(e => e.consoles.includes(selectedGame.console)).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label><button onClick={() => renameGame(selectedGame)}>Rename game</button><button className="danger" onClick={() => removeGame(selectedGame)}>Remove from library</button></div>}</div></div><div className="legal-hint"><ShieldCheck size={16}/> Orbit never bundles game files, BIOS, firmware, or proprietary assets.</div></>}
          {page === 'mods' && selectedGame && <><div className="page-intro"><button className="back-circle" onClick={() => setPage('details')}><ArrowLeft size={19}/></button><div><span className="eyebrow">CUSTOMIZE YOUR EXPERIENCE</span><h1>Mods & Patches</h1><p>{selectedGame.title} <span className="subtle-divider">•</span> {selectedGame.console}</p></div><Tag color="cyan">MOD HUB · PREVIEW</Tag></div><div className="mods-layout"><div className="mod-primary glass-panel"><div className="subnav">{([['installed','My mods'], ['discover','Discover'], ['patches','Patches & cheats']] as const).map(([id, label]) => <button key={id} className={modTab === id ? 'current' : ''} onClick={() => setModTab(id)}>{label}</button>)}</div>{modTab === 'installed' ? <><CardHeading eyebrow="YOUR MOD COLLECTION" title="Installed & imported" aside={<button className="button button-primary" onClick={() => importMod(selectedGame)}><Plus size={17}/> Import mod</button>}/>{data.mods.filter(m => m.gameId === selectedGame.id).length ? <div className="mod-list">{data.mods.filter(m => m.gameId === selectedGame.id).map(mod => <div key={mod.id} className="mod-row"><span className="mod-file"><FileArchive size={25}/></span><div><strong>{mod.name}</strong><small>Locally imported · Not deployed to emulator</small></div><Tag color="amber">Stored only</Tag></div>)}</div> : <EmptyState icon={Package} title="A blank canvas" description="Import a mod archive to keep it organized here. Installing or activating emulator-specific mods is not available in v0.1." action="Import a mod" onAction={() => importMod(selectedGame)}/>}</> : modTab === 'discover' ? <><CardHeading eyebrow="SOURCES & REPOSITORIES" title="Discover mods"/><div className="mod-notice"><ShieldCheck size={27}/><div><h3>A safe foundation first.</h3><p>Built-in cross-repository search, automatic downloads and one-click deployment are planned, but are not enabled yet. Browse trusted sources directly below.</p></div></div><div className="source-grid"><button onClick={() => void openWebsite('https://gamebanana.com')}><Globe2 size={25}/><strong>GameBanana</strong><small>External source <ArrowRight size={14}/></small></button><button onClick={() => void openWebsite('https://github.com/topics/game-mods')}><Command size={25}/><strong>GitHub mod projects</strong><small>External source <ArrowRight size={14}/></small></button></div></> : <><CardHeading eyebrow="GAME COMPATIBILITY" title="Patches & cheats"/><EmptyState icon={Gauge} title="Adapter in development" description="Each emulator needs its own validated patch and cheat integration. Orbit will only enable a patch once the correct game and version can be confirmed."/></>}</div><aside className="mod-side glass-panel"><span className="eyebrow">CURRENT GAME</span><div className="mod-side-cover"><GameCover game={selectedGame} art={artwork[selectedGame.id]}/></div><h3>{selectedGame.title}</h3><p>{selectedGame.console}</p><div className="mod-side-rule"/><div className="mod-side-stat"><span>Imported packages</span><b>{data.mods.filter(m => m.gameId === selectedGame.id).length}</b></div><div className="mod-side-stat"><span>Active mods</span><b>0</b></div><div className="mod-side-callout"><AlertCircle size={16}/> Mods can impact stability. Original files should be backed up before deployment.</div></aside></div></>}
          {page === 'emulators' && <><div className="page-intro"><div className="page-intro-icon"><Cpu size={28}/></div><div><span className="eyebrow">THE POWER BEHIND YOUR GAMES</span><h1>Emulator Manager</h1><p>Connect installed emulators, choose launch methods and expand Orbit.</p></div></div><div className="manager-content glass-panel"><div className="manager-head"><div className="subnav">{([['installed','Configured'], ['available','Not configured'], ['custom','Custom']] as const).map(([id, label]) => <button key={id} className={installFilter === id ? 'current' : ''} onClick={() => setInstallFilter(id)}>{label}</button>)}</div><button className="button button-outline" onClick={() => void perform('refresh_emulator_detection', () => native<OrbitData>('refresh_emulator_detection'), result => { setData(result); notify('Detection complete', 'success'); })}><RefreshCw size={17}/> Detect again</button></div><div className="emulator-list">{data.emulators.filter(e => installFilter === 'custom' ? e.custom : installFilter === 'installed' ? Boolean(e.executable) && !e.custom : !e.executable && !e.custom).length ? data.emulators.filter(e => installFilter === 'custom' ? e.custom : installFilter === 'installed' ? Boolean(e.executable) && !e.custom : !e.executable && !e.custom).map(e => <div key={e.id} className="emulator-row"><div className="emulator-icon"><Cpu size={23}/></div><div className="emulator-meta"><strong>{e.name}</strong><small>{e.consoles.join(', ')} · {e.custom ? 'Custom adapter' : platform === 'macos' ? 'macOS' : 'Windows / macOS'}{e.downloadedPackage&&!e.executable?' · Downloaded (link/extract to finish)':''}</small></div><Tag color={e.executable ? 'green' : 'amber'}>{e.executable ? 'Ready' : e.downloadedPackage ? 'Downloaded' : 'Missing'}</Tag><div className="emulator-row-actions">{e.downloadedPackage&&!e.executable&&!e.custom&&/\.(zip|7z)$/i.test(e.downloadedPackage)&&<button className="button button-primary" disabled={downloading||busy} onClick={()=>void completeExisting(e)}><Package size={16}/> Finish setup</button>}{!e.executable && !e.downloadedPackage && !e.custom && <button className="button button-primary" disabled={downloading||busy} onClick={()=>void requestDownloads([e])}><Download size={16}/> Download</button>}{e.website && !e.executable && <button className="button button-ghost" onClick={() => void openWebsite(e.website)}><Globe2 size={17}/> Official site</button>}<button className="button button-outline" onClick={() => configuration(e)}><FolderOpen size={17}/>{e.executable ? 'Change path' : 'Locate executable'}</button></div></div>) : <EmptyState icon={CheckCircle2} title={installFilter === 'installed' ? 'No configured emulators yet' : installFilter === 'custom' ? 'Your custom tools live here' : 'Everything is configured'} description={installFilter === 'custom' ? 'Add a new emulator or native tool by choosing an executable and launch arguments.' : 'Orbit will show matching emulators here when detected.'} action={installFilter === 'custom' ? 'Add custom emulator' : undefined} onAction={() => setShowAddEmulator(true)}/>}</div><div className="manager-footer"><div><Info size={17}/> ZIP and 7z packages are safely extracted and linked. DMG packages still need a manual install and Locate executable.</div><button className="button button-primary" onClick={() => setShowAddEmulator(true)}><Plus size={18}/> Add emulator</button></div></div></>}
          {page === 'stats' && <><div className="page-intro"><div className="page-intro-icon"><Activity size={27}/></div><div><span className="eyebrow">YOUR JOURNEY SO FAR</span><h1>Your universe in numbers.</h1><p>A little look at all the worlds you've explored.</p></div></div><div className="stats-grid">{[[Gamepad2, 'TOTAL GAMES', data.games.length.toString()], [AudioLines, 'TIME PLAYED', formatTime(totalTime)], [Heart, 'FAVOURITES', favourites.length.toString()], [Compass, 'PLATFORMS', new Set(data.games.map(g => familyOf(g.console))).size.toString()]].map(([Icon, label, value], i) => { const I = Icon as typeof Gamepad2; return <div className="stat-card glass-panel" key={i}><span className="stat-icon"><I size={27}/></span><span className="eyebrow">{label as string}</span><strong>{value as string}</strong></div>; })}</div><div className="stats-detail glass-panel"><CardHeading eyebrow="BY PLATFORM" title="Where you spend your time"/>{families.map(fam => { const seconds = data.games.filter(g => familyOf(g.console) === fam).reduce((sum, g) => sum + g.playtimeSeconds, 0); const pct = totalTime ? Math.round(seconds / totalTime * 100) : 0; return <div className="stats-line" key={fam}><span>{fam}</span><div className="bar-bg"><div className={`bar-fill ${fam.toLowerCase()}`} style={{ width: `${pct}%` }}/></div><strong>{pct}%</strong></div>; })}</div></>}
          {page === 'settings' && <><div className="page-intro"><div className="page-intro-icon"><Settings size={27}/></div><div><span className="eyebrow">TAILOR YOUR EXPERIENCE</span><h1>Settings</h1><p>Make Orbit feel like your very own corner of the universe.</p></div></div><div className="settings-grid"><section className="settings-card glass-panel"><h2><Palette size={22}/> Appearance</h2><label className="setting-row"><span><b>Theme</b><small>Choose your visual atmosphere</small></span><select value={data.theme} onChange={e => updatePreference('theme', e.target.value)}><option>Orbit Dark</option><option>Solar Blue</option><option>Aurora</option></select></label><label className="setting-row"><span><b>Background mode</b><small>Game artwork or animated space</small></span><select value={data.backgroundMode} onChange={e => updatePreference('backgroundMode', e.target.value)}><option>Game artwork</option><option>Space only</option></select></label><label className="setting-row"><span><b>Display mode</b><small>Fullscreen on launch; choose a window mode if preferred</small></span><select aria-label="Display mode" value={data.displayMode||'fullscreen'} onChange={e=>updatePreference('displayMode',e.target.value)}>{displayOptions.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><div className="setting-row"><span><b>Animation</b><small>Slow nebula, light and orbital motion. Reduced-motion settings are respected.</small></span><Tag color="green">Active</Tag></div></section><section className="settings-card glass-panel"><h2><Gamepad2 size={22}/> Controller</h2><label className="setting-row"><span><b>Button prompts</b><small>Customize your input hints</small></span><select value={data.controller} onChange={e => updatePreference('controller', e.target.value)}>{['DualSense (PS5)', 'DualShock 4', 'Xbox Controller', 'Nintendo Switch Pro', 'Generic Gamepad', 'Keyboard & Mouse'].map(name => <option key={name}>{name}</option>)}</select></label><div className="setting-row"><span><b>Detected controller</b><small>{gamepad ?? 'None. Keyboard always works.'}</small></span><span className={`status-dot ${gamepad ? 'green' : ''}`}/></div><div className="setting-footnote"><Info size={16}/> D-pad, left stick, confirm, back, shoulder buttons and Options are supported. Device support varies by operating system.</div></section><section className="settings-card glass-panel"><h2><HardDrive size={22}/> Library & storage</h2><div className="setting-row"><span><b>Orbit directory</b><small className="truncate" title={data.root}>{data.root}</small></span><Folder size={20}/></div><div className="setting-row"><span><b>Library scanning</b><small>Rescan selected console folders</small></span><button className="button button-outline" onClick={refresh}><RefreshCw size={16}/> Scan now</button></div><div className="setting-row"><span><b>First-run experience</b><small>Revisit the onboarding flow without clearing settings</small></span><button className="button button-ghost" onClick={() => { setSetup('welcome'); setSetupPreview(true); }}>Preview</button></div></section><section className="settings-card glass-panel update-center"><h2><RefreshCw size={22}/> Orbit Update Center</h2><div className="setting-row"><span><b>Current version</b><small>Preview releases · checked on launch</small></span><Tag>v{manifest.version}</Tag></div>
            <div className="setting-row"><span><b>Update status</b><small>{orbitUpdate?.available?`Orbit v${orbitUpdate.version} is ready to install`:orbitUpdateError||(!isDesktop?'Desktop app required':orbitUpdateChecking?'Checking releases…':orbitUpdate?.configured?'Up to date':'Release signing not configured')}</small></span><Tag color={orbitUpdate?.available?'green':orbitUpdateError?'amber':''}>{orbitUpdate?.available?'Available':orbitUpdateChecking?'Checking':orbitUpdate?.configured?'Current':'Setup needed'}</Tag></div>
            {orbitUpdate?.available&&<div className="update-announcement"><span className="eyebrow">NEW RELEASE</span><h3>Orbit v{orbitUpdate.version}</h3><p>{(orbitUpdate.notes||'Security, stability, and interface improvements.').slice(0,650)}</p><button className="button button-primary" data-nav-default="true" disabled={orbitUpdateInstalling} onClick={()=>setOrbitUpdateApproval(true)}><Download size={18}/> Download &amp; install update</button></div>}
            {orbitUpdateInstalling&&<div className="update-download-progress"><LoaderCircle size={19} className="spin"/><span>{orbitUpdateProgress?.phase==='installing'?'Verifying and installing the signed update…':`Downloading update ${orbitUpdateProgress?.total?Math.floor(100*orbitUpdateProgress.downloaded/orbitUpdateProgress.total)+'%':'…'}`}</span></div>}
            <div className="setting-row"><span><b>Manual update check</b><small>Updates are signed. Orbit never installs without permission.</small></span><button className="button button-outline" disabled={orbitUpdateChecking||orbitUpdateInstalling} onClick={()=>void checkOrbitAgain()}><RefreshCw size={16}/> Check now</button></div>
            <div className="setting-footnote"><ShieldCheck size={16}/> Only publisher-signed Windows releases can install. Close any running game first. No game library or emulator data is removed.</div>
            </section><section className="settings-card glass-panel"><h2><Terminal size={22}/> Support</h2><div className="setting-row"><span><b>Diagnostics centre</b><small>Health checks, errors and reports</small></span><button className="button button-outline" onClick={() => setPage('diagnostics')}>Open <ArrowRight size={16}/></button></div><div className="setting-row"><span><b>Emulator manager</b><small>Paths and integrations</small></span><button className="button button-ghost" onClick={() => setPage('emulators')}>Configure</button></div></section><section className="settings-card glass-panel"><h2><Info size={22}/> About Orbit</h2><p className="about-copy">Orbit v{manifest.version} alpha · A local-first cross-platform emulation frontend. Made for people who love their game collections.</p><div className="setting-footnote"><ShieldCheck size={16}/> Games, BIOS, system firmware and proprietary assets are not included. Bring your own legally obtained files.</div><div className="about-links"><button onClick={() => void openWebsite('https://github.com/blackrukh')}>Project owner <Globe2 size={15}/></button></div></section></div></>}
          {page === 'diagnostics' && <><div className="page-intro"><div className="page-intro-icon"><Terminal size={26}/></div><div><span className="eyebrow">UNDER THE HOOD</span><h1>Orbit Diagnostics</h1><p>Understand what happened, check configured paths, and export a private support report.</p></div></div><div className="diagnostic-tools glass-panel"><div><h2>System health</h2><p>Checks game files, storage and emulator executable paths.</p></div><div className="diagnostic-actions"><button className="button button-outline" onClick={checkHealth} disabled={busy}><Activity size={18}/> Run health check</button><button className="button button-primary" onClick={exportReport} disabled={busy}><Download size={18}/> Export report</button></div></div>{health.length > 0 && <div className="health-list glass-panel"><h3><AlertCircle size={19}/> Detected issues</h3>{health.map((message, i) => <div key={i}>{message}</div>)}</div>}<div className="log-panel glass-panel"><CardHeading eyebrow="LOCAL EVENTS" title="Recent activity" aside={<Tag>{data.diagnostics.length} events</Tag>}/><div className="logs">{[...data.diagnostics].reverse().slice(0, 60).map((entry, i) => <div className="log-line" key={i}><span className={`log-level ${entry.level}`}>{entry.level}</span><span className="log-date">{new Date(entry.time).toLocaleString()}</span><strong>{entry.operation}</strong><span>{entry.message}</span></div>)}{!data.diagnostics.length && <p className="log-empty">No diagnostic events yet.</p>}</div></div><div className="legal-hint"><ShieldCheck size={16}/> Reports are stored locally. Nothing is sent to Orbit or to ChatGPT automatically. Review any report before sharing.</div></>}
        </main>
        <footer className="app-footer"><span><span className="footer-orb">◉</span> ORBIT <span className="muted">v{manifest.version} alpha</span></span><div><span><Gamepad2 size={15}/> ✕ / A Select</span><span><Menu size={15}/> Options Game details</span><span><ChevronLeft size={15}/> ◯ / B Back</span><span><Keyboard size={15}/> Keyboard supported</span></div><span className="footer-right"><span className="live-indicator"/> LOCAL MODE</span></footer>
      </div>
    </>}
    {orbitUpdateApproval&&orbitUpdate?.version&&<div className="modal-backdrop" role="presentation"><section className="modal glass-panel update-approval" role="dialog" aria-modal="true" aria-label="Approve Orbit update"><div className="setup-icon"><RefreshCw size={28}/></div><span className="eyebrow">OFFICIAL SIGNED RELEASE</span><h2>Update Orbit to v{orbitUpdate.version}?</h2><p>Orbit will download the publisher-signed Windows installer, verify its signature and close the launcher to install. Finish any running game before continuing. Your local game library will stay in place.</p><div className="modal-actions"><button className="button button-ghost" onClick={()=>setOrbitUpdateApproval(false)}>Later</button><button className="button button-primary" data-nav-default="true" onClick={()=>void installOrbitUpdate()}><ShieldCheck size={18}/> Update now</button></div></section></div>}
    {showInstallApproval && <div className="modal-backdrop" role="presentation"><section className="modal glass-panel download-consent" role="dialog" aria-modal="true" aria-label="Approve emulator downloads"><div className="setup-icon"><Download size={28}/></div><span className="eyebrow">OFFICIAL EMULATOR PACKAGES</span><h2>Approve downloads</h2><p>Orbit will download these emulator builds directly from their official GitHub Releases into your selected Orbit folder. This requires an internet connection.</p><div className="download-consent-list" data-controller-scroll="priority" aria-label="Packages to install">{showInstallApproval.map(r=><div key={r.emulatorId} tabIndex={0} aria-label={`${r.emulatorId} ${r.version}`}><strong>{r.emulatorId.toUpperCase()} <small>{r.version}</small></strong><span>{r.assetName} · {r.bytes?(r.bytes/1048576).toFixed(1)+' MB':'size unknown'}</span><small>{r.autoExtract?'ZIP / 7z · unpacked automatically':'Package · manual install may be needed'} · {r.sha256?'SHA-256 published by upstream':'No upstream checksum provided'}</small><small>Publisher: {r.source}</small></div>)}</div><div className="setup-callout"><ShieldCheck size={18}/> No emulator is downloaded without approval. Orbit never downloads copyrighted games, system firmware or BIOS.</div><div className="modal-actions"><button className="button button-ghost" onClick={()=>setShowInstallApproval(null)}>Cancel</button><button className="button button-primary" data-nav-default="true" onClick={()=>void approveDownloads()}><Download size={17}/> Download {showInstallApproval.every(r=>r.bytes>0)?(showInstallApproval.reduce((n,r)=>n+r.bytes,0)/1048576).toFixed(0)+' MB':'selected'}</button></div></section></div>}
    {showAddGame && <div className="modal-backdrop" onMouseDown={() => setShowAddGame(false)}><section className="modal glass-panel" onMouseDown={(e: { stopPropagation(): void }) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add game"><button className="modal-close" onClick={() => setShowAddGame(false)}><X size={20}/></button><div className="setup-icon"><Plus size={26}/></div><span className="eyebrow">EXPAND YOUR UNIVERSE</span><h2>Add a game</h2><p>Import a game file or installed native app that you already own. The original stays in place.</p><label className="field-label">Console<ConsoleDropdown label="Game system" value={addGameConsole} onChange={v=>setAddGameConsole(v as Console)} options={allConsoles.map(c=>({value:c,label:c}))}/></label><button className="button button-primary full-width" disabled={busy} onClick={() => void addGame(addGameConsole)}><Upload size={18}/> Choose game file</button><div className="modal-note"><Info size={16}/> For folder-format games (such as PS3), put your game inside the appropriate Orbit folder and use Scan Library. The game is not downloaded or copied.</div></section></div>}
    {showAddEmulator && <div className="modal-backdrop" onMouseDown={() => setShowAddEmulator(false)}><section className="modal glass-panel" onMouseDown={(e: { stopPropagation(): void }) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add custom emulator"><button className="modal-close" onClick={() => setShowAddEmulator(false)}><X size={20}/></button><div className="setup-icon"><Cpu size={26}/></div><span className="eyebrow">BUILD YOUR OWN CONNECTION</span><h2>Add custom emulator</h2><p>Select a trusted application and configure how it opens your game files.</p><label className="field-label">Display name<input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="My Emulator" /></label><label className="field-label">Console<ConsoleDropdown label="Emulator system" value={customConsole} onChange={v=>setCustomConsole(v as Console)} options={allConsoles.map(c=>({value:c,label:c}))}/></label><label className="field-label">Executable<button className="path-box compact" onClick={() => void perform('choose_emulator', () => choosePath(), path => { if (path) setCustomExecutable(path); })}><FolderOpen size={17}/><span>{customExecutable || 'Choose executable...'}</span></button></label><label className="field-label">Launch arguments<input value={customArgs} onChange={e => setCustomArgs(e.target.value)} placeholder="{game}" /></label><div className="modal-note"><ShieldCheck size={16}/> Commands are executed directly, without a shell. Only connect programs you trust.</div><button className="button button-primary full-width" disabled={!customName.trim() || !customExecutable || busy} onClick={addCustomEmulator}><Plus size={17}/> Add to Orbit</button></section></div>}
    {downloading && <div className="download-live" role="status"><LoaderCircle size={19} className="spin"/><div><strong>Downloading emulator packages</strong>{Object.values(downloadProgress).filter(p=>p.phase==='downloading'||p.phase==='extracting').map(p=><span key={p.emulatorId}>{p.emulatorId} · {p.phase} {p.total?Math.round(100*p.received/p.total)+'%':''}</span>)}</div></div>}
    {toast && <div className={`toast toast-${toast.kind}`} role="status">{toast.kind === 'error' ? <AlertCircle size={19}/> : toast.kind === 'success' ? <CheckCircle2 size={19}/> : <Info size={19}/>}<span>{toast.message}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16}/></button></div>}
  </div>;
}
