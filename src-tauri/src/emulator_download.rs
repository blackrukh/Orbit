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
        .user_agent("Orbit/0.3 (+https://github.com/blackrukh/Orbit)")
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
/// Dolphin explicitly asks download integrations to use its bot-protection-exempt
/// updater API rather than scraping the HTML download page (which returns 403).
/// See Dolphin's June 2026 progress report for the documented response shape.
#[derive(Deserialize)]
struct DolphinFeed { shortrev: String, artifacts: Vec<DolphinArtifact> }
#[derive(Deserialize)]
struct DolphinArtifact { system: String, url: String }
fn dolphin_official_url(url: &str) -> bool {
    url.starts_with("https://dl.dolphin-emu.org/releases/") ||
    url.starts_with("https://dl.dolphin-emu.org/builds/")
}
fn fetch_dolphin()->Result<(Release,GithubAsset),String>{
    let source="https://dolphin-emu.org/update/latest/beta";
    let response=client()?.get(source).send().map_err(|e|format!("Dolphin update API: {e}"))?
        .error_for_status().map_err(|e|format!("Dolphin update API rejected request: {e}"))?;
    let feed:DolphinFeed=response.json().map_err(|e|format!("Dolphin API response changed: {e}"))?;
    let system=if cfg!(target_os="windows") {"Windows x64"}
        else if cfg!(target_os="macos") {"macOS"}
        else {return Err("Dolphin downloads not supported on this OS".into())};
    let suffix=if cfg!(target_os="windows") {".7z"} else {".dmg"};
    let url=feed.artifacts.iter().find(|a|
        a.system.contains(system) && a.url.ends_with(suffix) && dolphin_official_url(&a.url))
        .map(|a|a.url.clone()).ok_or("No compatible official Dolphin release artifact in its updater API")?;
    let name=url.rsplit('/').next().ok_or("Invalid Dolphin package URL")?.to_string();
    if !name.starts_with("dolphin-") || name.contains("..") {return Err("Unexpected Dolphin package name".into());}
    let asset=GithubAsset{name:name.clone(),size:0,browser_download_url:url,digest:None};
    let release=Release{emulator_id:"dolphin".into(),version:feed.shortrev,
        source:source.into(),asset_name:name,bytes:0,
        auto_extract:cfg!(target_os="windows"),sha256:None};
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
        asset_name:asset.name.clone(),bytes:asset.size,auto_extract:asset.name.to_ascii_lowercase().ends_with(".zip") || asset.name.to_ascii_lowercase().ends_with(".7z"),sha256:digest };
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
        "dolphin"=> &["Dolphin.exe","dolphin-emu","Dolphin.app/Contents/MacOS/Dolphin"],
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
fn extract_package(root:&Path,id:&str,version:&str,package:&Path)->Result<Option<String>,String>{
    let file=package.file_name().and_then(|n|n.to_str()).ok_or("Invalid package filename")?;
    if !file.starts_with(&format!("{id}-")) {return Err("Package does not match selected emulator".into());}
    let lower=file.to_ascii_lowercase();
    if !lower.ends_with(".zip") && !lower.ends_with(".7z") {
        return Err("This package needs manual installation. Extract or install it, then locate the executable.".into());
    }
    let dir=root.join("Emulators").join(id);
    let version=safe_directory_name(version);
    let installed=dir.join(&version);
    if installed.exists() {
        return locate_executable(&installed,id).map(|p|Some(p.to_string_lossy().into_owned()))
            .ok_or_else(||"Package was already extracted, but no launcher was detected. Use Locate executable.".into());
    }
    let staging=dir.join(format!(".staging-{version}"));
    if staging.exists(){fs::remove_dir_all(&staging).map_err(|e|e.to_string())?;}
    fs::create_dir_all(&staging).map_err(|e|e.to_string())?;
    let extraction=if lower.ends_with(".zip") {extract_zip(package,&staging)} else {
        // Version 0.27+ validates paths and lets us bound archive expansion,
        // entry count and decoder memory before writing files.
        let limits=sevenz_rust2::ExtractLimits::new()
            .max_total_size(4_000_000_000).max_entries(25_000).max_memory_kb(256*1024);
        sevenz_rust2::decompress_file_with_limits(package,&staging,limits)
            .map_err(|e|format!("7z extraction failed: {e}"))
    };
    if let Err(error)=extraction {let _=fs::remove_dir_all(&staging);return Err(error);}
    if let Err(error)=fs::rename(&staging,&installed) {
        let _=fs::remove_dir_all(&staging);
        return Err(format!("Could not finish emulator extraction: {error}"));
    }
    Ok(locate_executable(&installed,id).map(|p|p.to_string_lossy().into_owned()))
}
/// Completes a package downloaded by an older Orbit version without downloading twice.
/// Restricts the chosen archive to Orbit's own downloads directory and allowlisted IDs.
pub fn finish_existing(root:&Path,id:&str,downloaded:&str)->Result<String,String>{
    if id!="dolphin" && project(id).is_none() {return Err("Unknown emulator download".into());}
    let allowed=root.join("Emulators/Downloads");
    let path=fs::canonicalize(downloaded).map_err(|e|format!("Downloaded package missing: {e}"))?;
    let allowed=fs::canonicalize(allowed).map_err(|e|e.to_string())?;
    if !path.starts_with(&allowed) || !path.is_file() {return Err("Package is outside Orbit's managed download folder".into());}
    let prefix=format!("{id}-");
    let name=path.file_name().and_then(|x|x.to_str()).ok_or("Invalid package filename")?;
    let version=name.strip_prefix(&prefix).ok_or("Unexpected emulator package name")?
        .trim_end_matches(".zip").trim_end_matches(".7z");
    extract_package(root,id,version,&path)?.ok_or_else(||"Extracted package, but could not detect an executable; select it manually.".into())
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
            emit(app,id,received,release.bytes,"extracting");
            executable=extract_package(root,id,&release.version,&target)?;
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
    #[test] fn dolphin_urls_must_be_owned_by_dolphin(){
        assert!(dolphin_official_url("https://dl.dolphin-emu.org/releases/2609/dolphin-2609-x64.7z"));
        assert!(!dolphin_official_url("https://dl.dolphin-emu.org.evil.com/releases/dolphin.7z"));
    }
    #[test] fn unsafe_archive_names_are_not_rewritten(){assert_eq!(safe_directory_name("v2/preview"),"v2_preview");}
    #[test] fn rejects_source_assets(){
        let asset=GithubAsset{name:"emulator-windows-x64-source.zip".into(),size:123,browser_download_url:"https://github.com/example".into(),digest:None};
        assert!(!supported_asset(&asset,"cemu"));
    }
}
