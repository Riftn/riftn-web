//! New app builds.
//!
//! The page inside the app is riftn.com itself, so it is always current. Only
//! the window around it (this program) needs updating now and then. A short
//! while after launch, and every six hours after that, the app reads
//! `latest.json` from the newest release. When that names a higher version it
//! asks once per version. On Windows "Update" downloads the new installer,
//! checks it against the published SHA-256 and runs it quietly, which closes
//! and reopens the app. On macOS and Linux it opens the download page.

use std::io::Read;
use std::time::Duration;

use serde::Deserialize;
use sha2::{Digest, Sha256};
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

const LATEST_JSON: &str =
    "https://github.com/Riftn/riftn-web/releases/latest/download/latest.json";

#[derive(Deserialize, Clone)]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
struct Asset {
    url: String,
    sha256: String,
}

#[derive(Deserialize, Clone)]
struct Latest {
    version: String,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    windows: Option<Asset>,
}

fn parse_version(v: &str) -> Vec<u64> {
    v.trim()
        .trim_start_matches('v')
        .split(|c| c == '.' || c == '-' || c == '+')
        .take(3)
        .map(|p| p.parse::<u64>().unwrap_or(0))
        .collect()
}

fn is_newer(remote: &str, current: &str) -> bool {
    parse_version(remote) > parse_version(current)
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout(Duration::from_secs(600))
        .user_agent(concat!("RiftnDesktop/", env!("CARGO_PKG_VERSION")))
        .build()
}

fn fetch_latest() -> Option<Latest> {
    agent().get(LATEST_JSON).call().ok()?.into_json().ok()
}

pub fn start(app: AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(20));
        let mut asked: Option<String> = None;
        loop {
            if let Some(latest) = fetch_latest() {
                let current = app.package_info().version.to_string();
                if is_newer(&latest.version, &current) && asked.as_deref() != Some(&latest.version) {
                    asked = Some(latest.version.clone());
                    offer(&app, latest);
                }
            }
            std::thread::sleep(Duration::from_secs(6 * 60 * 60));
        }
    });
}

fn offer(app: &AppHandle, latest: Latest) {
    let yes = app
        .dialog()
        .message(format!(
            "Riftn {} is ready. Update now? It takes a few seconds and the app reopens by itself.",
            latest.version
        ))
        .title("Riftn update")
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Update".into(),
            "Later".into(),
        ))
        .blocking_show();
    if !yes {
        return;
    }

    #[cfg(target_os = "windows")]
    if let Some(asset) = latest.windows.clone() {
        match install_windows(&asset) {
            Ok(()) => {
                app.exit(0);
                return;
            }
            Err(_) => { /* fall through to the download page */ }
        }
    }

    let _ = app.opener().open_url(crate::DOWNLOAD_PAGE, None::<&str>);
}

#[allow(dead_code)]
fn download_verified(asset: &Asset) -> Result<Vec<u8>, String> {
    let resp = agent().get(&asset.url).call().map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    resp.into_reader()
        .take(400 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    let digest = Sha256::digest(&bytes);
    let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    if !hex.eq_ignore_ascii_case(asset.sha256.trim()) {
        return Err("checksum mismatch".into());
    }
    Ok(bytes)
}

#[cfg(target_os = "windows")]
fn install_windows(asset: &Asset) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let bytes = download_verified(asset)?;
    let path = std::env::temp_dir().join("Riftn-Setup-update.exe");
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    // /P = passive (progress bar only), /R = start Riftn again when done.
    std::process::Command::new(&path)
        .args(["/P", "/R", "/UPDATE"])
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::is_newer;

    #[test]
    fn compares_versions() {
        assert!(is_newer("0.1.1", "0.1.0"));
        assert!(is_newer("v0.2.0", "0.1.9"));
        assert!(is_newer("1.0.0", "0.9.9"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.0.9", "0.1.0"));
    }
}
