//! Orbit's local-first desktop backend. No remote code execution, no shell interpolation,
//! no game/firmware downloads. User-chosen paths are passed to native child processes.
mod emulator_download;
mod orbit_updates;
mod artwork_catalog;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, io::Write, path::{Path, PathBuf}, process::Command, sync::Mutex, time::Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use uuid::Uuid;
use walkdir::WalkDir;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GameSession {
    started_at: DateTime<Utc>,
    duration_seconds: u64,
    outcome: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Game {
    id: String,
    title: String,
    console: String,
    path: String,
    #[serde(default)] artwork_path: Option<String>,
    #[serde(default)] favorite: bool,
    #[serde(default)] playtime_seconds: u64,
    #[serde(default)] sessions: Vec<GameSession>,
    #[serde(default)] last_played: Option<DateTime<Utc>>,
    #[serde(default)] emulator_id: Option<String>,
    #[serde(default)] manually_added: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Emulator {
    id: String,
    name: String,
    consoles: Vec<String>,
    #[serde(default)] executable: String,
    args: Vec<String>,
    website: String,
    #[serde(default)] custom: bool,
    #[serde(default)] downloaded_package: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ModEntry {
    id: String,
    game_id: String,
    name: String,
    archive_path: String,
    #[serde(default)] installed: bool,
    #[serde(default)] enabled: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Diagnostic {
    time: DateTime<Utc>,
    level: String,
    operation: String,
    message: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
struct AppData {
    setup_completed: bool,
    root: String,
    controller: String,
    theme: String,
    background_mode: String,
    display_mode: String,
    selected_consoles: Vec<String>,
    games: Vec<Game>,
    emulators: Vec<Emulator>,
    mods: Vec<ModEntry>,
    diagnostics: Vec<Diagnostic>,
}
impl Default for AppData {
    fn default() -> Self {
        Self { setup_completed: false, root: default_root().to_string_lossy().to_string(),
            controller: "DualSense (PS5)".into(), theme: "Orbit Dark".into(),
            background_mode: "Game artwork".into(), display_mode: "fullscreen".into(),
            selected_consoles: vec!["Wii", "Wii U", "Switch", "Xbox 360", "PS2", "PS3", "PS4"].into_iter().map(str::to_owned).collect(),
            games: vec![], emulators: emulator_defaults(), mods: vec![], diagnostics: vec![] }
    }
}
fn default_root() -> PathBuf { dirs::home_dir().unwrap_or_else(std::env::temp_dir).join("Orbit") }
fn platform() -> &'static str { if cfg!(target_os="macos") { "macos" } else if cfg!(target_os="windows") { "windows" } else { "other" } }
fn platform_family(c: &str) -> &'static str { match c { "Wii"|"Wii U"|"Switch" => "Nintendo", "PS2"|"PS3"|"PS4" => "PlayStation", "Xbox 360" => "Xbox", _ => "Other" } }
fn emulator_defaults() -> Vec<Emulator> {
    let definitions: &[(&str, &str, &[&str], &[&str], &str)] = &[
        ("dolphin", "Dolphin", &["Wii"], &["-b", "-e", "{game}"], "https://dolphin-emu.org/download/"),
        ("cemu", "Cemu", &["Wii U"], &["-g", "{game}"], "https://cemu.info/"),
        ("pcsx2", "PCSX2", &["PS2"], &["{game}"], "https://pcsx2.net/downloads/"),
        ("rpcs3", "RPCS3", &["PS3"], &["--no-gui", "{game}"], "https://rpcs3.net/download"),
        ("shadps4", "shadPS4", &["PS4"], &["{game}"], "https://github.com/shadps4-emu/shadPS4/releases"),
        ("xbox360", if cfg!(target_os="macos") { "XeniOS" } else { "Xenia Canary" }, &["Xbox 360"], &["{game}"], if cfg!(target_os="macos") { "https://xenios.jp/" } else { "https://github.com/xenia-canary/xenia-canary/releases" }),
    ];
    definitions.iter().map(|(id,name,consoles,args,website)| Emulator {
        id: id.to_string(), name: name.to_string(), consoles: consoles.iter().map(|s|s.to_string()).collect(),
        executable: detect_emulator(id), args: args.iter().map(|s|s.to_string()).collect(),
        website: website.to_string(), custom: false, downloaded_package: None
    }).collect()
}
fn executable_candidates(id: &str) -> &'static [&'static str] {
    match id {
        "dolphin" => &["Dolphin.exe", "dolphin-emu", "Dolphin.app/Contents/MacOS/Dolphin"],
        "cemu" => &["Cemu", "Cemu.exe", "Cemu.app/Contents/MacOS/Cemu"],
        "pcsx2" => &["pcsx2-qt", "pcsx2-qt.exe", "PCSX2.app/Contents/MacOS/pcsx2-qt"],
        "rpcs3" => &["rpcs3", "rpcs3.exe", "RPCS3.app/Contents/MacOS/rpcs3"],
        "shadps4" => &["shadPS4", "shadPS4.exe", "shadPS4.app/Contents/MacOS/shadPS4"],
        "xbox360" => &["xenia_canary.exe", "XeniOS.app/Contents/MacOS/XeniOS"],
        _ => &[],
    }
}
fn detect_emulator(id: &str) -> String {
    let mut bases = vec![];
    if cfg!(target_os="macos") { bases.push(PathBuf::from("/Applications")); bases.push(dirs::home_dir().unwrap_or_default().join("Applications")); }
    if cfg!(target_os="windows") {
        for k in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] { if let Ok(p)=std::env::var(k) { bases.push(PathBuf::from(p)); } }
    }
    for candidate in executable_candidates(id) {
        for base in &bases {
            let name = candidate.trim_end_matches(".exe");
            for path in [base.join(candidate), base.join(name).join(candidate), base.join(name).join("bin").join(candidate)] {
                if path.is_file() { return path.to_string_lossy().to_string(); }
            }
        }
        if let Some(path_var) = std::env::var_os("PATH") {
            for folder in std::env::split_paths(&path_var) {
                let path=folder.join(candidate);
                if path.is_file() { return path.to_string_lossy().to_string(); }
            }
        }
    }
    String::new()
}
struct Store { data: AppData, bootstrap_path: PathBuf }
impl Store {
    fn load(app: &AppHandle) -> Self {
        let dir = app.path().app_config_dir().unwrap_or_else(|_| default_root().join("Data"));
        let bootstrap_path=dir.join("bootstrap.json");
        let root = fs::read(&bootstrap_path).ok().and_then(|buf|serde_json::from_slice::<serde_json::Value>(&buf).ok())
            .and_then(|j|j.get("root").and_then(|r|r.as_str()).map(str::to_owned));
        let state_file = root.as_ref().map(|r| Path::new(r).join("Data/state.json"));
        let original = state_file.as_ref().and_then(|p| fs::read(p).ok())
            .and_then(|buf| serde_json::from_slice::<AppData>(&buf).ok());
        let recovered = original.is_none() && state_file.as_ref().is_some_and(|p|p.exists());
        let backup = state_file.as_ref().and_then(|p| fs::read(p.with_extension("json.bak")).ok())
            .and_then(|buf| serde_json::from_slice::<AppData>(&buf).ok());
        let restored_from_backup = original.is_none() && backup.is_some();
        let mut data = original.or(backup).unwrap_or_default();
        if let Some(root) = root { data.root=root; }
        let mut store = Self { data, bootstrap_path };
        if restored_from_backup {store.diagnostic("warn", "state_recovery", "Recovered preferences from the previous valid state backup");}
        else if recovered {store.diagnostic("error", "state_recovery", "Existing state file could not be parsed and no valid backup was found");}
        store
    }
    fn save(&self) -> Result<(), String> {
        if !self.data.setup_completed { return Ok(()); }
        let root=Path::new(&self.data.root);
        let state_file=root.join("Data/state.json");
        if let Some(parent)=state_file.parent() { fs::create_dir_all(parent).map_err(|e|e.to_string())?; }
        let raw=serde_json::to_vec_pretty(&self.data).map_err(|e|e.to_string())?;
        // Atomic replacement where supported; the fallback handles Windows rename semantics.
        let tmp=state_file.with_extension("json.tmp");
        if let Ok(previous) = fs::read(&state_file) {
            if serde_json::from_slice::<AppData>(&previous).is_ok() {
                let _=fs::write(state_file.with_extension("json.bak"), previous);
            }
        }
        fs::write(&tmp,raw).map_err(|e|e.to_string())?;
        if fs::rename(&tmp, &state_file).is_err() {
            fs::copy(&tmp,&state_file).map_err(|e|e.to_string())?;
            let _=fs::remove_file(&tmp);
        }
        Ok(())
    }
    fn diagnostic(&mut self, level: &str, operation: &str, message: impl Into<String>) {
        let message=message.into();
        self.data.diagnostics.push(Diagnostic { time: Utc::now(), level: level.into(), operation: operation.into(), message:message.clone() });
        if self.data.diagnostics.len()>300 { self.data.diagnostics.drain(..self.data.diagnostics.len()-300); }
        if self.data.setup_completed {
            let path=Path::new(&self.data.root).join("Data/Logs/events.jsonl");
            if let Some(parent)=path.parent() { let _=fs::create_dir_all(parent); }
            if let Ok(mut file)=fs::OpenOptions::new().create(true).append(true).open(path) {
                if let Some(last)=self.data.diagnostics.last() { if let Ok(line)=serde_json::to_string(last) { let _=writeln!(file,"{line}"); } }
            }
        }
    }
}
type Shared = Mutex<Store>;
fn lock<'a>(s: &'a State<'_, Shared>) -> Result<std::sync::MutexGuard<'a, Store>, String> {
    s.lock().map_err(|_| "Orbit state lock poisoned".to_string())
}
fn get_game<'a>(data: &'a mut AppData, id: &str) -> Result<&'a mut Game,String> { data.games.iter_mut().find(|g|g.id==id).ok_or_else(||"Game not found".into()) }
fn stable_id(path: &Path) -> String { Uuid::new_v5(&Uuid::NAMESPACE_URL, path.to_string_lossy().to_lowercase().as_bytes()).to_string() }
fn proper_title(path: &Path) -> String {
    let stem=path.file_stem().unwrap_or_else(|| std::ffi::OsStr::new("")).to_string_lossy().to_string();
    let base=if ["eboot", "default", "game"].contains(&stem.to_lowercase().as_str()) { path.parent().and_then(|p|p.file_name()).unwrap_or_else(|| std::ffi::OsStr::new("")).to_string_lossy().to_string() } else { stem };
    base.replace('_'," ").replace('.'," ").trim().to_owned()
}
fn valid_game(path: &Path, console: &str) -> bool {
    let ext=path.extension().and_then(|s|s.to_str()).unwrap_or("").to_lowercase();
    match console {
        "Wii" => ["iso","wbfs","rvz","gcm","ciso"].contains(&ext.as_str()),
        "Wii U" => ["wud","wux","wua","rpx"].contains(&ext.as_str()),
        "Switch" => ["xci","nsp","nro","app","exe"].contains(&ext.as_str()),
        "PS2" => ["iso","chd","cso","cue"].contains(&ext.as_str()),
        "PS3" => ["iso","self","bin"].contains(&ext.as_str()),
        "PS4" => ["elf","bin"].contains(&ext.as_str()),
        "Xbox 360" => ["iso","xex"].contains(&ext.as_str()),
        _ => false,
    }
}
const GAME_FOLDERS: &[(&str,&str)] = &[("Nintendo/Wii","Wii"),("Nintendo/Wii U","Wii U"),("Nintendo/Switch","Switch"),
    ("PlayStation/PS2","PS2"),("PlayStation/PS3","PS3"),("PlayStation/PS4","PS4"),("Xbox/Xbox 360","Xbox 360")];
fn create_folders(root: &Path) -> Result<(),String> {
    for (folder,_) in GAME_FOLDERS { fs::create_dir_all(root.join(folder)).map_err(|e|e.to_string())?; }
    for folder in ["Emulators","Mods/Downloads","Mods/Backups","Artwork/Covers","Artwork/Backgrounds","Artwork/Custom","Saves","Backups","Themes","Data/Logs","Data/Diagnostics"] {
        fs::create_dir_all(root.join(folder)).map_err(|e|e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
fn app_snapshot(s: State<'_,Shared>) -> Result<AppData,String> { Ok(lock(&s)?.data.clone()) }

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
struct SetupInput { root: String, controller: String, theme: String, selected_consoles: Vec<String> }
#[tauri::command]
fn complete_setup(input: SetupInput,s: State<'_,Shared>) -> Result<AppData,String> {
    let root=PathBuf::from(input.root.trim());
    if !root.is_absolute() || root.as_os_str().is_empty() { return Err("Choose an absolute folder path".into()); }
    create_folders(&root)?;
    let mut store=lock(&s)?;
    store.data.root=root.to_string_lossy().to_string();
    store.data.setup_completed=true;
    store.data.controller=input.controller;
    store.data.theme=input.theme;
    store.data.selected_consoles=input.selected_consoles;
    if let Some(parent)=store.bootstrap_path.parent() { fs::create_dir_all(parent).map_err(|e|e.to_string())?; }
    fs::write(&store.bootstrap_path,serde_json::to_vec_pretty(&serde_json::json!({"root": store.data.root})).map_err(|e|e.to_string())?)
        .map_err(|e|e.to_string())?;
    store.diagnostic("info","setup","Orbit storage and configuration initialized");
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn scan_library(s: State<'_,Shared>) -> Result<AppData,String> {
    let mut store=lock(&s)?;
    if !store.data.setup_completed { return Err("Complete first-run setup first".into()); }
    let root=PathBuf::from(&store.data.root);
    let mut added=0;
    let mut seen:HashSet<String>=store.data.games.iter().map(|g|g.id.clone()).collect();
    for (folder,console) in GAME_FOLDERS {
        if !store.data.selected_consoles.iter().any(|c|c==console) {continue;}
        let base=root.join(folder);
        for entry in WalkDir::new(base).follow_links(false).min_depth(1).max_depth(6).into_iter().filter_map(Result::ok) {
            let path=entry.path();
            let ps3_folder=*console=="PS3" && path.is_dir() && path.join("PS3_GAME/PARAM.SFO").is_file();
            let app_bundle=*console=="Switch" && path.is_dir() && path.extension().and_then(|x|x.to_str())==Some("app");
            if !ps3_folder && !app_bundle && !(path.is_file() && valid_game(path,console)) { continue; }
            let id=stable_id(path);
            if seen.insert(id.clone()) {
                store.data.games.push(Game { id, title:proper_title(path), console:(*console).into(), path:path.to_string_lossy().to_string(),
                    artwork_path: None, favorite: false, playtime_seconds:0, sessions:vec![], last_played:None, emulator_id:None, manually_added:false });
                added+=1;
            }
        }
    }
    store.diagnostic("info","scan_library",format!("Scan complete: {added} new entries"));
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn add_game(path: String,console: String,s:State<'_,Shared>)->Result<AppData,String>{
    let source=PathBuf::from(&path);
    if !source.exists() {return Err("Selected game file or directory does not exist".into());}
    if !GAME_FOLDERS.iter().any(|(_,c)|*c==console) {return Err("Unsupported console".into());}
    let mut store=lock(&s)?;
    let id=stable_id(&source);
    if !store.data.games.iter().any(|g|g.id==id){
        store.data.games.push(Game{id,title:proper_title(&source),console,path,artwork_path:None,favorite:false,playtime_seconds:0,sessions:vec![],last_played:None,emulator_id:None,manually_added:true});
        store.diagnostic("info","add_game","Registered a user-selected game (original file remains in place)");
        store.save()?;
    }
    Ok(store.data.clone())
}
#[tauri::command]
fn toggle_favorite(game_id:String,s:State<'_,Shared>)->Result<AppData,String>{
    let mut store=lock(&s)?;
    let g=get_game(&mut store.data,&game_id)?;
    g.favorite=!g.favorite;
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn set_game_artwork(game_id:String,path:String,s:State<'_,Shared>)->Result<AppData,String>{
    let p=Path::new(&path);
    if !p.is_file() {return Err("Artwork must be an existing image file".into());}
    let ext=p.extension().and_then(|s|s.to_str()).unwrap_or("").to_ascii_lowercase();
    if !["png","jpg","jpeg","webp"].contains(&ext.as_str()){return Err("Use PNG, JPEG, or WebP artwork".into());}
    let mut store=lock(&s)?;
    get_game(&mut store.data,&game_id)?.artwork_path=Some(path);
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn game_artwork(game_id:String,s:State<'_,Shared>)->Result<Option<String>,String>{
    use base64::{engine::general_purpose::STANDARD,Engine as _};
    let store=lock(&s)?;
    let p=store.data.games.iter().find(|g|g.id==game_id).and_then(|g|g.artwork_path.as_ref());
    let Some(p)=p else{return Ok(None)};
    let path=Path::new(p);
    let metadata=fs::metadata(path).map_err(|e|e.to_string())?;
    if metadata.len()>8*1024*1024{return Err("Artwork exceeds the 8 MB preview limit".into());}
    let ext=path.extension().and_then(|s|s.to_str()).unwrap_or("png").to_lowercase();
    let mime=match ext.as_str(){"jpg"|"jpeg"=>"image/jpeg","webp"=>"image/webp",_=>"image/png"};
    let bytes=fs::read(path).map_err(|e|e.to_string())?;
    Ok(Some(format!("data:{mime};base64,{}",STANDARD.encode(bytes))))
}

/// Looks up missing covers when connected, stores a small local PNG cache,
/// and leaves explicit user-selected artwork untouched.
#[tauri::command]
async fn auto_game_artwork(app:AppHandle,game_id:String)->Result<Option<String>,String>{
    use base64::{engine::general_purpose::STANDARD,Engine as _};
    let (title,console,cache)={
        let state=app.state::<Shared>();
        let store=state.lock().map_err(|_|"State lock poisoned")?;
        let Some(game)=store.data.games.iter().find(|g|g.id==game_id) else {return Ok(None)};
        if game.artwork_path.as_ref().is_some_and(|p|Path::new(p).is_file()) {
            return Ok(None);
        }
        (game.title.clone(),game.console.clone(),Path::new(&store.data.root).join("Artwork/Covers").join(format!("{}.png",game.id)))
    };
    let fetched=tauri::async_runtime::spawn_blocking(move || artwork_catalog::fetch_cover(&console,&title,&cache))
        .await.map_err(|e|e.to_string())??;
    let Some(path)=fetched else {return Ok(None)};
    let bytes=fs::read(&path).map_err(|e|e.to_string())?;
    {
        let state=app.state::<Shared>();
        let mut store=state.lock().map_err(|_|"State lock poisoned")?;
        let game=get_game(&mut store.data,&game_id)?;
        if game.artwork_path.as_ref().is_some_and(|p|Path::new(p).is_file()) {return Ok(None)}
        game.artwork_path=Some(path.to_string_lossy().to_string());
        store.save()?;
    }
    Ok(Some(format!("data:image/png;base64,{}",STANDARD.encode(bytes))))
}

#[tauri::command]
fn configure_emulator(emulator_id:String,executable:String,s:State<'_,Shared>)->Result<AppData,String>{
    if !Path::new(&executable).is_file() {return Err("Select the emulator's actual executable (not a directory)".into());}
    let mut store=lock(&s)?;
    let emu=store.data.emulators.iter_mut().find(|e|e.id==emulator_id).ok_or("Emulator not found")?;
    emu.executable=executable;
    store.diagnostic("info","configure_emulator","A user-approved emulator executable was configured");
    store.save()?;
    Ok(store.data.clone())
}
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
struct CustomEmulatorInput { name:String, consoles:Vec<String>, executable:String, args:Vec<String> }
#[tauri::command]
fn add_custom_emulator(input:CustomEmulatorInput,s:State<'_,Shared>)->Result<AppData,String>{
    if input.name.trim().is_empty() || input.consoles.is_empty() || !Path::new(&input.executable).is_file() {return Err("Provide a name, console and valid executable".into());}
    let mut store=lock(&s)?;
    store.data.emulators.push(Emulator{id:Uuid::new_v5(&Uuid::NAMESPACE_URL,format!("{}{}",input.name,input.executable).as_bytes()).to_string(),
        name:input.name,consoles:input.consoles,executable:input.executable,args:input.args,website:String::new(),custom:true,downloaded_package:None});
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn assign_emulator(game_id:String,emulator_id:String,s:State<'_,Shared>)->Result<AppData,String>{
    let mut store=lock(&s)?;
    let console=store.data.games.iter().find(|g|g.id==game_id).ok_or("Game not found")?.console.clone();
    if !store.data.emulators.iter().any(|e|e.id==emulator_id && e.consoles.contains(&console)) {return Err("Selected emulator does not support this game's configured console".into());}
    get_game(&mut store.data,&game_id)?.emulator_id=Some(emulator_id);
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn update_preferences(theme:Option<String>,controller:Option<String>,background_mode:Option<String>,display_mode:Option<String>,s:State<'_,Shared>)->Result<AppData,String>{
    let mut store=lock(&s)?;
    if let Some(v)=theme {store.data.theme=v;}
    if let Some(v)=controller {store.data.controller=v;}
    if let Some(v)=background_mode {store.data.background_mode=v;}
    if let Some(v)=display_mode {
        if !["fullscreen","borderless","windowed"].contains(&v.as_str()) { return Err("Invalid display mode".into()); }
        store.data.display_mode=v;
    }
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn launch_game(app:AppHandle,game_id:String,s:State<'_,Shared>)->Result<String,String>{
    let mut store=lock(&s)?;
    let game=store.data.games.iter().find(|g|g.id==game_id).cloned().ok_or("Game not found")?;
    if !Path::new(&game.path).exists(){
        store.diagnostic("error","launch_game",format!("Game path missing: {}",game.title));
        let _=store.save();
        return Err("Game path is missing. Open Details to check the location.".into());
    }
    let emu=game.emulator_id.as_ref().and_then(|id|store.data.emulators.iter().find(|e|&e.id==id))
        .or_else(||store.data.emulators.iter().find(|e|e.consoles.contains(&game.console)&&!e.executable.is_empty())).cloned();
    let path=PathBuf::from(&game.path);
    let native = path.extension().and_then(|x|x.to_str()).map(|x|["exe","app"].contains(&x.to_lowercase().as_str())).unwrap_or(false);
    let mut command=if native && (game.console=="Switch" || emu.is_none()) {
        if path.is_dir() && cfg!(target_os="macos") {let mut c=Command::new("/usr/bin/open");c.arg("-a").arg(&path);c}
        else {Command::new(&path)}
    } else {
        let e=match emu {Some(e) if Path::new(&e.executable).is_file()=>e,
            _=>{store.diagnostic("error","launch_game",format!("No executable configured for {}",game.console));let _=store.save();return Err(format!("No installed emulator configured for {}. Open Settings → Emulators.",game.console));}};
        let mut c=Command::new(&e.executable);
        for arg in &e.args {c.arg(arg.replace("{game}",&game.path));}
        c
    };
    let mut child=match command.spawn(){Ok(c)=>c,Err(err)=>{
        store.diagnostic("error","launch_game",format!("Could not launch {}: {}",game.title,err));
        let _=store.save(); return Err(format!("Could not start game: {err}"));
    }};
    let pid=child.id();
    let started_at=Utc::now();
    store.diagnostic("info","launch_game",format!("Started {} (pid {pid})",game.title));
    if let Ok(g)=get_game(&mut store.data,&game_id){g.last_played=Some(Utc::now());}
    store.save()?;
    drop(store);
    std::thread::spawn(move || {
        let started=Instant::now();
        let result=child.wait();
        let state=app.state::<Shared>();
        if let Ok(mut guard)=state.lock(){
            let duration=started.elapsed().as_secs();
            let (level,outcome,details)=match result {Ok(status) if status.success()=> ("info","completed",format!("Process exited normally; {duration}s monitored")),
                Ok(status)=>("warn","exited with error",format!("Process exited with {status}; {duration}s monitored")),
                Err(error)=>("error","monitoring error",format!("Failed to monitor game process: {error}"))};
            if let Ok(g)=get_game(&mut guard.data,&game_id){
                g.playtime_seconds=g.playtime_seconds.saturating_add(duration);
                g.sessions.push(GameSession{started_at,duration_seconds:duration,outcome:outcome.to_string()});
                if g.sessions.len()>100 {g.sessions.drain(..g.sessions.len()-100);}
            }
            guard.diagnostic(level,"launch_game",details);
            let _=guard.save();
            drop(guard);
            // Emit after releasing the store lock; the frontend may immediately
            // request a fresh snapshot in response to this notification.
            let _=app.emit("orbit://game-session-finished", &game_id);
        }; // End the temporary lock result before `state` is dropped (E0597).
    });
    Ok(format!("Started {}",game.title))
}
#[tauri::command]
fn import_mod(game_id:String,archive:String,s:State<'_,Shared>)->Result<AppData,String>{
    let source=PathBuf::from(&archive);
    if !source.is_file(){return Err("Choose a mod archive or file".into());}
    if fs::metadata(&source).map_err(|e|e.to_string())?.len()>1024*1024*1024 {return Err("Mod exceeds the current 1 GB import limit".into());}
    let mut store=lock(&s)?;
    if !store.data.games.iter().any(|g|g.id==game_id){return Err("Unknown game".into());}
    let file=source.file_name().ok_or("Invalid filename")?;
    let dest=Path::new(&store.data.root).join("Mods/Downloads").join(&game_id);
    fs::create_dir_all(&dest).map_err(|e|e.to_string())?;
    let target=dest.join(file);
    if target.exists(){return Err("This mod file is already imported".into());}
    fs::copy(&source,&target).map_err(|e|e.to_string())?;
    store.data.mods.push(ModEntry{id:stable_id(&target),game_id,name:source.file_stem().unwrap_or_else(|| std::ffi::OsStr::new("")).to_string_lossy().to_string(),archive_path:target.to_string_lossy().to_string(),installed:false,enabled:false});
    store.diagnostic("info","import_mod","Stored a mod package; emulator-specific installation is not yet available");
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn remove_game(game_id:String,s:State<'_,Shared>)->Result<AppData,String>{
    let mut store=lock(&s)?;
    let before=store.data.games.len();
    store.data.games.retain(|g| g.id!=game_id);
    if store.data.games.len()==before { return Err("Game not found".into()); }
    store.data.mods.retain(|m|m.game_id!=game_id);
    store.diagnostic("info","remove_game","Removed game from the library; original game files untouched");
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn rename_game(game_id:String,title:String,s:State<'_,Shared>)->Result<AppData,String>{
    let trimmed=title.trim();
    if trimmed.is_empty() || trimmed.chars().count()>160 { return Err("Enter a title between 1 and 160 characters".into()); }
    let mut store=lock(&s)?;
    get_game(&mut store.data,&game_id)?.title=trimmed.to_owned();
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn report_frontend_error(operation:String,message:String,s:State<'_,Shared>)->Result<(),String>{
    let mut store=lock(&s)?;
    // Keep a diagnostic event bounded; do not store arbitrary payloads or credentials.
    let safe_op:String=operation.chars().take(70).collect();
    let safe_msg:String=message.chars().take(800).collect();
    store.diagnostic("error",&safe_op,safe_msg);
    store.save()?;
    Ok(())
}
#[tauri::command]
fn refresh_emulator_detection(s:State<'_,Shared>)->Result<AppData,String>{
    let mut store=lock(&s)?;
    let mut found=0;
    for emulator in &mut store.data.emulators {
        if !emulator.custom && (emulator.executable.is_empty() || !Path::new(&emulator.executable).is_file()) {
            let detected=detect_emulator(&emulator.id);
            if !detected.is_empty(){emulator.executable=detected;found+=1;}
        }
    }
    store.diagnostic("info","emulator_detection",format!("Discovered {found} emulator executables"));
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn set_emulator_args(emulator_id:String,args:Vec<String>,s:State<'_,Shared>)->Result<AppData,String>{
    if args.len()>25 || args.iter().any(|arg|arg.len()>1024){ return Err("Too many or overly long emulator arguments".into()); }
    let mut store=lock(&s)?;
    let emu=store.data.emulators.iter_mut().find(|e|e.id==emulator_id).ok_or("Emulator not found")?;
    emu.args=args;
    store.diagnostic("info","emulator_configuration","Updated custom launch arguments");
    store.save()?;
    Ok(store.data.clone())
}
#[tauri::command]
fn health_check(s:State<'_,Shared>)->Result<Vec<String>,String>{
    let mut store=lock(&s)?;
    let mut problems=Vec::new();
    if !Path::new(&store.data.root).is_dir(){problems.push("Orbit storage directory is missing".to_string());}
    for g in &store.data.games {if !Path::new(&g.path).exists(){problems.push(format!("Game missing: {}",g.title));}}
    for e in &store.data.emulators {if !e.executable.is_empty()&&!Path::new(&e.executable).is_file(){problems.push(format!("Emulator missing: {}",e.name));}}
    if problems.is_empty(){store.diagnostic("info","health_check","All configured paths are accessible");}
    else {store.diagnostic("warn","health_check",format!("{} configuration issue(s) found",problems.len()));}
    let _=store.save();
    Ok(problems)
}
#[tauri::command]
fn export_diagnostics(s:State<'_,Shared>)->Result<String,String>{
    let mut store=lock(&s)?;
    let root=store.data.root.clone();
    let home=dirs::home_dir().unwrap_or_default().to_string_lossy().to_string();
    let scrub=|v:&str| { let cleaned=if root.is_empty(){v.to_owned()}else{v.replace(&root,"{ORBIT_ROOT}")}; if home.is_empty() { cleaned } else { cleaned.replace(&home,"{HOME}") } };
    let diagnostics=store.data.diagnostics.iter().map(|d|serde_json::json!({"time":d.time,"level":d.level,"operation":d.operation,"message":scrub(&d.message)})).collect::<Vec<_>>();
    let payload=serde_json::json!({"orbitVersion":env!("CARGO_PKG_VERSION"),"platform":platform(),"diagnostics":diagnostics,
        "counts":{"games":store.data.games.len(),"emulators":store.data.emulators.len(),"mods":store.data.mods.len()},
        "emulators":store.data.emulators.iter().map(|e|serde_json::json!({"name":e.name,"configured":!e.executable.is_empty(),"consoles":e.consoles})).collect::<Vec<_>>(),
        "note":"No game contents, save data, or credentials are included. Review this report before sharing."});
    let path=Path::new(&root).join("Data/Diagnostics").join(format!("orbit-report-{}.json",Utc::now().format("%Y%m%d-%H%M%S")));
    if let Some(dir)=path.parent(){fs::create_dir_all(dir).map_err(|e|e.to_string())?;}
    fs::write(&path,serde_json::to_vec_pretty(&payload).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
    store.diagnostic("info","export_diagnostics","A sanitized diagnostic report was exported locally");
    let _=store.save();
    Ok(path.to_string_lossy().to_string())
}
#[tauri::command]
async fn emulator_release(emulator_id:String)->Result<emulator_download::Release,String>{
    tauri::async_runtime::spawn_blocking(move||emulator_download::release(&emulator_id))
        .await.map_err(|e|format!("Release lookup worker failed: {e}"))?
}
#[tauri::command]
async fn install_emulator(app:AppHandle,emulator_id:String,root:String,approved_version:String,approved_asset:String)->Result<AppData,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let id=emulator_id.clone();
        let result=emulator_download::install(&app,&id,Path::new(&root),&approved_version,&approved_asset);
        let state=app.state::<Shared>();
        let mut store=state.lock().map_err(|_|"Orbit state lock poisoned".to_string())?;
        match result {
            Ok(installed)=>{
                if let Some(executable)=&installed.executable {
                    if let Some(emu)=store.data.emulators.iter_mut().find(|e|e.id==id){emu.executable=executable.clone();}
                }
                if let Some(emu)=store.data.emulators.iter_mut().find(|e|e.id==id){emu.downloaded_package=Some(installed.package_path.clone());}
                store.diagnostic("info","emulator_download",format!("Downloaded {} {} from approved upstream; SHA-256 {}; executable configured: {}",id,installed.release.version,installed.downloaded_sha256,installed.executable.is_some()));
                store.save()?;
                Ok(store.data.clone())
            },
            Err(error)=>{
                store.diagnostic("error","emulator_download",format!("{id}: {error}"));
                let _=store.save();
                Err(error)
            }
        }
    }).await.map_err(|e|format!("Emulator download worker failed: {e}"))?
}
#[tauri::command]
async fn complete_emulator_download(app:AppHandle,emulator_id:String)->Result<AppData,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let (root, package)={
            let state=app.state::<Shared>();
            let store=state.lock().map_err(|_|"Orbit state lock poisoned".to_string())?;
            let emulator=store.data.emulators.iter().find(|e|e.id==emulator_id).ok_or("Emulator missing")?;
            let package=emulator.downloaded_package.clone().ok_or("No downloaded package to finish")?;
            (store.data.root.clone(),package)
        };
        let result=emulator_download::finish_existing(Path::new(&root),&emulator_id,&package);
        let state=app.state::<Shared>();
        let mut store=state.lock().map_err(|_|"Orbit state lock poisoned".to_string())?;
        match result {
            Ok(executable)=>{
                let emu=store.data.emulators.iter_mut().find(|e|e.id==emulator_id).ok_or("Emulator missing")?;
                emu.executable=executable;
                store.diagnostic("info","emulator_detection",format!("Configured {emulator_id} from a previously downloaded package"));
                store.save()?;
                Ok(store.data.clone())
            },
            Err(error)=>{
                store.diagnostic("warn","emulator_detection",format!("{emulator_id}: {error}"));
                let _=store.save();
                Err(error)
            }
        }
    }).await.map_err(|e|format!("Extraction worker failed: {e}"))?
}
#[tauri::command]
async fn check_orbit_update(app:AppHandle)->Result<orbit_updates::UpdateStatus,String>{
    orbit_updates::check(app).await
}
#[tauri::command]
async fn install_orbit_update(app:AppHandle,approved_version:String)->Result<(),String>{
    orbit_updates::install(app,approved_version).await
}
#[tauri::command]
fn system_platform()->String{platform().into()}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Tauri requires plugins.updater.pubkey to be present in the config,
            // even when the verified public key is supplied via the Rust builder.
            // A broken optional updater should never prevent Orbit from opening.
            if cfg!(target_os = "windows") {
                if let Some(key)=option_env!("ORBIT_UPDATER_PUBLIC_KEY") {
                    if !key.trim().is_empty() {
                        match app.handle().plugin(tauri_plugin_updater::Builder::new().pubkey(key).build()) {
                            Ok(()) => orbit_updates::mark_ready(),
                            Err(error) => eprintln!("Orbit signed updater unavailable: {error}"),
                        }
                    }
                }
            }
            let store=Store::load(app.handle());
            app.manage(Mutex::new(store));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![app_snapshot, complete_setup,scan_library,add_game,toggle_favorite,set_game_artwork,game_artwork,auto_game_artwork,
            configure_emulator,add_custom_emulator,set_emulator_args,assign_emulator,update_preferences,launch_game,import_mod,remove_game,rename_game,refresh_emulator_detection,report_frontend_error,health_check,export_diagnostics,system_platform,emulator_release,install_emulator,complete_emulator_download,check_orbit_update,install_orbit_update])
        .run(tauri::generate_context!())
        .expect("error running Orbit");
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn folder_mapping(){assert_eq!(platform_family("Wii U"),"Nintendo");assert_eq!(platform_family("PS4"),"PlayStation");}
    #[test] fn games_match_console(){assert!(valid_game(Path::new("test.wbfs"),"Wii"));assert!(!valid_game(Path::new("test.wbfs"),"PS4"));}
    #[test] fn stable_game_ids(){assert_eq!(stable_id(Path::new("/a/b.iso")),stable_id(Path::new("/a/b.iso")));}
}
