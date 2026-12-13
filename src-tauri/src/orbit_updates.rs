//! Signed Windows updates. Release metadata is hosted in a dedicated public
//! repository branch, not bundled with the downloadable EXE asset.
//! A trusted signing public key must be supplied at *build time*. Never ship a
//! binary containing a placeholder key or an unsigned update installer.
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::UpdaterExt;
use std::sync::{Arc, atomic::{AtomicU64, Ordering}};

const PREVIEW_METADATA: &str = "https://raw.githubusercontent.com/blackrukh/Orbit/release-metadata/update/preview.json";

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct UpdateStatus {
    configured: bool,
    available: bool,
    current_version: String,
    version: Option<String>,
    notes: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all="camelCase")]
struct UpdateProgress { downloaded: u64, total: Option<u64>, phase: String }

pub fn has_signing_key() -> bool {
    cfg!(target_os="windows") && option_env!("ORBIT_UPDATER_PUBLIC_KEY")
        .map(|key| !key.trim().is_empty()).unwrap_or(false)
}

async fn query_update(app: &AppHandle) -> Result<Option<tauri_plugin_updater::Update>, String> {
    let endpoint = url::Url::parse(PREVIEW_METADATA).map_err(|e| e.to_string())?;
    // The updater plugin independently verifies signatures using the *pinned*
    // key that the release build compiles into Orbit.
    app.updater_builder().endpoints(vec![endpoint]).map_err(|e|e.to_string())?
        .build().map_err(|e|e.to_string())?.check().await.map_err(|e|format!("Orbit update check: {e}"))
}

pub async fn check(app: AppHandle) -> Result<UpdateStatus, String> {
    let mut status = UpdateStatus {
        configured:has_signing_key(),
        available:false,
        current_version:app.package_info().version.to_string(),
        version:None,
        notes:None,
    };
    if !status.configured {return Ok(status);}
    if let Some(update)=query_update(&app).await? {
        status.available=true;
        status.version=Some(update.version);
        status.notes=update.body;
    }
    Ok(status)
}

pub async fn install(app:AppHandle, approved_version:String)->Result<(),String>{
    if !has_signing_key() {return Err("This Orbit build was not signed for in-app updates".into());}
    let update=query_update(&app).await?.ok_or("No newer signed Orbit release is available")?;
    if update.version!=approved_version {
        return Err("The available Orbit release changed. Review it before installing.".into());
    }
    let downloaded=Arc::new(AtomicU64::new(0));
    let emit_progress=app.clone();
    let emit_complete=app.clone();
    let tally=downloaded.clone();
    update.download_and_install(move |chunk,total| {
        let received=tally.fetch_add(chunk as u64,Ordering::Relaxed)+chunk as u64;
        let _=emit_progress.emit("orbit://app-update",UpdateProgress{
            downloaded:received,total,phase:"downloading".into(),
        });
    }, move || {
        let _=emit_complete.emit("orbit://app-update",UpdateProgress{
            downloaded:0,total:None,phase:"installing".into(),
        });
    }).await.map_err(|e|format!("Signed update failed: {e}"))?;
    // On Windows, Tauri exits Orbit after launching the verified NSIS setup;
    // the updater will restart Orbit after a successful installation.
    Ok(())
}
