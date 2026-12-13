//! Official, opt-in emulator downloads. No game files, BIOS, keys, or firmware.
//! Only an allowlisted project's release assets can be downloaded. ZIP files are
//! extracted with path traversal, symlink and decompressed-size checks.
use std::{fs, io::{Read, Write}, path::{Path, PathBuf}, time::Duration};
use serde::{Serialize, Deserialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    pub emulator_id: String,
    pub version: String,
    pub source: String,
    pub asset_name: String,
    pub bytes: u64,
    pub auto_extract: bool,
    pub sha256: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallResult {
    pub release: Release,
    pub package_path: String,
    pub executable: Option<String>,
    pub downloaded_sha256: String,
}

#[derive(Deserialize)]
struct GithubRelease { tag_name: String, assets: Vec<GithubAsset> }
#[derive(Deserialize, Clone)]
struct GithubAsset {
    name: String,
    size: u64,
    browser_download_url: String,
    #[serde(default)] digest: Option<String>,
}
#[derive(Serialize, Clone)]
#[serde(rename_all="camelCase")]
struct Progress { emulator_id:String, received:u64, total:u64, phase:String }

/// Only these upstream projects are allowed as download sources.
/// Dolphin has its own public release download page and a separate adapter below.
fn project(id: &str) -> Option<&'static str> {
    match id {
        "rpcs3" if cfg!(target_os="windows") => Some("RPCS3/rpcs3-binaries-win"),
        "rpcs3" if cfg!(target_os="macos") => Some("RPCS3/rpcs3-binaries-mac-arm64"),
        "cemu" => Some("cemu-project/Cemu"),
        "pcsx2" => Some("PCSX2/pcsx2"),
        "shadps4" => Some("shadps4-emu/shadPS4"),
        "xbox360" if cfg!(target_os="windows") => Some("xenia-canary/xenia-canary"),
        _ => None,
    }
}
fn client() -> Result<reqwest::blocking::Client,String> {
    reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(45))
        .connect_timeout(Duration::from_secs(12))
        .user_agent("Orbit/0.2 (+https://github.com/blackrukh/Orbit)")
        .build().map_err(|e| format!("HTTP setup: {e}"))
}
fn supported_asset(asset: &GithubAsset,id:&str) -> bool {
    let name = asset.name.to_ascii_lowercase();
    if ![".zip", ".7z", ".dmg", ".tar.gz"].iter().any(|e|name.ends_with(e)) {return false;}
    if ["source", "symbols", "debug", "pdb", "linux", "android", "armv7", "i386", "x86.zip", "flatpak", "appimage"].iter().any(|v|name.contains(v)) {return false;}
    if cfg!(target_os="windows") {
        (id=="xbox360" && name.contains("xenia") && name.ends_with(".zip") && !name.contains("linux")) || (name.contains("windows") || name.contains("win64") || name.contains("win-x64") || name.contains("win_x64") || name.contains("-win-") || name.contains("x64"))
            && !name.contains("mac") && !name.contains("arm64") && !name.contains("aarch64")
    } else if cfg!(target_os="macos") {
        (id=="rpcs3" && name.ends_with(".dmg") && name.contains("rpcs3")) || (name.contains("macos") || name.contains("mac-") || name.contains("darwin") || name.contains("osx"))
            && (name.contains("arm64") || name.contains("aarch64") || name.contains("universal"))
    } else { false }
}
/// Parses only the first stable-release package published on Dolphin's own
/// download page. Do not follow arbitrary links or mirror URLs.
fn fetch_dolphin()->Result<(Release,GithubAsset),String>{
    let source="https://dolphin-emu.org/download/";
    let html=client()?.get(source).send().map_err(|e|e.to_string())?
        .error_for_status().map_err(|e|e.to_string())?
        .text().map_err(|e|e.to_string())?;
    let marker="https://dl.dolphin-emu.org/releases/";
    let ext=if cfg!(target_os="windows") {"-x64.7z"} else if cfg!(target_os="macos") {"-universal.dmg"} else {return Err("Dolphin auto-download is not supported on this platform".into());};
    let mut found=None;
    for chunk in html.split(marker).skip(1).take(80) {
        let ending=chunk.find(|c:char|c=='"'||c=='\''||c=='<'||c.is_whitespace());
        if let Some(end)=ending {
            let full=format!("{marker}{}",&chunk[..end]);
            if full.ends_with(ext) && !full.contains("..") {found=Some(full);break;}
        }
    }
    let url=found.ok_or("No official Dolphin stable download link could be found on the publisher's site")?;
    let name=url.rsplit('/').next().ok_or("Invalid upstream download name")?.to_string();
    let version=name.trim_start_matches("dolphin-").split('-').next().unwrap_or("current").to_string();
    let bytes=client()?.head(&url).send().ok().and_then(|r|r.content_length()).unwrap_or(0);
    let asset=GithubAsset{name:name.clone(),size:bytes,browser_download_url:url,digest:None};
    let release=Release{emulator_id:"dolphin".into(),version,source:source.into(),asset_name:name,
        bytes,auto_extract:false,sha256:None};
    Ok((release,asset))
}
fn fetch_asset(id: &str) -> Result<(Release, GithubAsset),String> {
    if id=="dolphin" {return fetch_dolphin();}
    let repo=project(id).ok_or_else(||format!("Automatic downloads for {id} are not yet available on this OS. You can still locate an installed executable inside Orbit."))?;
    let url=format!("https://api.github.com/repos/{repo}/releases/latest");
    let response=client()?.get(&url).send().map_err(|e|format!("Official release lookup failed: {e}"))?
        .error_for_status().map_err(|e|format!("Official release API: {e}"))?;
    let github: GithubRelease=response.json().map_err(|e|format!("Invalid upstream release metadata: {e}"))?;
    let asset=github.assets.iter().filter(|a|supported_asset(a,id))
        .filter(|a|a.size>0 && a.size < 2_000_000_000)
        .max_by_key(|a| {
            let n=a.name.to_ascii_lowercase();
            // Prefer portable ZIPs that Orbit can safely unpack, over installer bundles.
            (if n.ends_with(".zip") {10} else if n.ends_with(".7z") {5} else {1}) +
            (if n.contains("portable") {2} else {0})
        }).cloned().ok_or_else(||format!("No compatible release package is advertised by {repo} for this computer. Locate an existing installation instead."))?;
    let prefix=format!("https://github.com/{repo}/releases/download/");
    if !asset.browser_download_url.starts_with(&prefix) {return Err("Upstream release asset URL failed origin validation".into());}
    let digest=asset.digest.as_deref().and_then(|d| d.strip_prefix("sha256:"))
        .filter(|d|d.len()==64 && d.bytes().all(|b|b.is_ascii_hexdigit())).map(str::to_owned);
    let release=Release { emulator_id:id.into(),version:github.tag_name,source:format!("https://github.com/{repo}"),
        asset_name:asset.name.clone(),bytes:asset.size,auto_extract:asset.name.to_ascii_lowercase().ends_with(".zip"),sha256:digest };
    Ok((release,asset))
}
pub fn release(id: &str)->Result<Release,String>{ Ok(fetch_asset(id)?.0) }

fn emit(app:&AppHandle,id:&str,received:u64,total:u64,phase:&str) {
    let _=app.emit("orbit://emulator-download",Progress {emulator_id:id.into(),received,total,phase:phase.into()});
}
fn safe_directory_name(tag:&str)->String{
    tag.chars().map(|c|if c.is_ascii_alphanumeric() || c=='-' || c=='_' || c=='.' {c} else {'_'}).take(85).collect()
}
fn locate_executable(root:&Path,id:&str)->Option<PathBuf>{
    let names: &[&str]=match id {
        "cemu"=> &["Cemu.exe","Cemu","Cemu.app/Contents/MacOS/Cemu"],
        "rpcs3"=> &["rpcs3.exe","rpcs3","RPCS3.app/Contents/MacOS/rpcs3"],
        "pcsx2"=> &["pcsx2-qt.exe","pcsx2-qt","PCSX2.app/Contents/MacOS/pcsx2-qt"],
        "shadps4"=> &["shadPS4.exe","shadPS4","shadPS4.app/Contents/MacOS/shadPS4"],
        "xbox360"=> &["xenia_canary.exe","xenia.exe"],
        _=>&[],
    };
    walkdir::WalkDir::new(root).follow_links(false).max_depth(9).into_iter()
        .filter_map(Result::ok).filter(|e|e.file_type().is_file())
        .map(|e|e.into_path()).find(|p|names.iter().any(|name|p.to_string_lossy().replace('\\',"/").ends_with(name)))
}
fn extract_zip(archive:&Path,destination:&Path)->Result<(),String>{
    let file=fs::File::open(archive).map_err(|e|e.to_string())?;
    let mut zip=zip::ZipArchive::new(file).map_err(|e|format!("Unreadable archive: {e}"))?;
    if zip.len()>25_000 {return Err("Archive contains too many entries".into());}
    let mut expanded=0u64;
    for idx in 0..zip.len() {
        let mut entry=zip.by_index(idx).map_err(|e|e.to_string())?;
        // Reject Unix symlink and special file modes; never follow archive links.
        if let Some(mode)=entry.unix_mode() { let kind=mode & 0o170000; if kind!=0 && kind!=0o100000 && kind!=0o040000 {return Err("Archive includes a symbolic link or special file".into());} }
        let rel=entry.enclosed_name().ok_or("Archive contains an unsafe path")?.to_path_buf();
        if rel.as_os_str().is_empty(){continue;}
        expanded=expanded.checked_add(entry.size()).ok_or("Archive size overflow")?;
        if expanded>4_000_000_000 {return Err("Archive expands beyond the 4 GB safety limit".into());}
        let output=destination.join(rel);
        if entry.is_dir(){fs::create_dir_all(&output).map_err(|e|e.to_string())?;continue;}
        if let Some(parent)=output.parent(){fs::create_dir_all(parent).map_err(|e|e.to_string())?;}
        let mut out=fs::File::create(&output).map_err(|e|e.to_string())?;
        std::io::copy(&mut entry,&mut out).map_err(|e|format!("Archive extraction failed: {e}"))?;
        #[cfg(unix)] if let Some(mode)=entry.unix_mode(){
            use std::os::unix::fs::PermissionsExt;
            // Preserve executable bits on app binaries, never setuid/setgid/sticky.
            let permissions=fs::Permissions::from_mode(mode & 0o777);
            fs::set_permissions(&output,permissions).map_err(|e|e.to_string())?;
        }
    }
    Ok(())
}
/// Performs blocking networking in a Tauri worker thread (never on the UI thread).
/// The caller must first show upstream publisher, package and size for approval.
pub fn install(app:&AppHandle,id:&str,root:&Path,approved_version:&str,approved_asset:&str)->Result<InstallResult,String>{
    if !root.is_absolute(){return Err("Choose an absolute Orbit storage folder first".into());}
    let (release,asset)=fetch_asset(id)?;
    // Record the advertised size independently: the release metadata is moved into
    // InstallResult inside the closure, but failure reporting still needs this value.
    let release_bytes=release.bytes;
    // Reject changing releases between consent and download (a feed can update at any time).
    if release.version!=approved_version || release.asset_name!=approved_asset {
        return Err("The publisher's latest release changed after you approved it. Review the new package before continuing.".into());
    }
    let safe_name=Path::new(&asset.name).file_name().ok_or("Invalid release filename")?;
    if safe_name.to_string_lossy()!=asset.name {return Err("Unsafe upstream filename".into());}
    let download_dir=root.join("Emulators/Downloads");
    fs::create_dir_all(&download_dir).map_err(|e|e.to_string())?;
    let target=download_dir.join(format!("{}-{}",id,asset.name));
    let part=target.with_extension("orbit-part");
    let result=(|| ->Result<InstallResult,String>{
        let mut response=client()?.get(&asset.browser_download_url).timeout(Duration::from_secs(900)).send()
            .map_err(|e|format!("Download failed: {e}"))?.error_for_status()
            .map_err(|e|format!("Download rejected: {e}"))?;
        let mut file=fs::File::create(&part).map_err(|e|e.to_string())?;
        let mut sha=Sha256::new();
        let mut received=0u64;
        let mut buffer=[0u8;64*1024];
        loop {
            let n=response.read(&mut buffer).map_err(|e|format!("Download interrupted: {e}"))?;
            if n==0 {break;}
            received+=n as u64;
            if received > 2_000_000_000 {return Err("Download exceeds the 2 GB safety limit".into());}
            sha.update(&buffer[..n]);
            file.write_all(&buffer[..n]).map_err(|e|e.to_string())?;
            if received%(1024*512)<n as u64 || (release.bytes>0 && received==release.bytes){
                emit(app,id,received,release.bytes,"downloading");
            }
        }
        file.flush().map_err(|e|e.to_string())?;
        if asset.size>0 && received!=asset.size{return Err(format!("Download incomplete: expected {} bytes, received {received}",asset.size));}
        let calculated=format!("{:x}",sha.finalize());
        if let Some(expected)=&release.sha256 {if !calculated.eq_ignore_ascii_case(expected){return Err("SHA-256 mismatch. Package rejected.".into());}}
        // Avoid silently replacing pre-existing packages, and never execute downloaded installers.
        if target.exists(){fs::remove_file(&target).map_err(|e|e.to_string())?;}
        fs::rename(&part,&target).map_err(|e|e.to_string())?;
        emit(app,id,received,release.bytes,"downloaded");
        let mut executable=None;
        if release.auto_extract {
            let install_dir=root.join("Emulators").join(id).join(safe_directory_name(&release.version));
            let staging=root.join("Emulators").join(id).join(format!(".staging-{}",safe_directory_name(&release.version)));
            if staging.exists(){fs::remove_dir_all(&staging).map_err(|e|e.to_string())?;}
            fs::create_dir_all(&staging).map_err(|e|e.to_string())?;
            emit(app,id,received,release.bytes,"extracting");
            if let Err(e)=extract_zip(&target,&staging){let _=fs::remove_dir_all(&staging);return Err(e);}
            if install_dir.exists(){let _=fs::remove_dir_all(&staging);return Err("This emulator version already exists; existing files were not overwritten".into());}
            fs::rename(&staging,&install_dir).map_err(|e|e.to_string())?;
            executable=locate_executable(&install_dir,id).map(|p|p.to_string_lossy().into_owned());
        }
        emit(app,id,received,release.bytes,"finished");
        Ok(InstallResult{release,package_path:target.to_string_lossy().into_owned(),executable,downloaded_sha256:calculated})
    })();
    if result.is_err(){let _=fs::remove_file(&part);emit(app,id,0,release_bytes,"failed");}
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn source_allowlist(){assert!(project("cemu").is_some());assert!(project("custom").is_none());}
    #[test] fn unsafe_archive_names_are_not_rewritten(){assert_eq!(safe_directory_name("v2/preview"),"v2_preview");}
    #[test] fn rejects_source_assets(){
        let asset=GithubAsset{name:"emulator-windows-x64-source.zip".into(),size:123,browser_download_url:"https://github.com/example".into(),digest:None};
        assert!(!supported_asset(&asset,"cemu"));
    }
}
