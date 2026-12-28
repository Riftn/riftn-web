//! New app builds.
//!
//! The page inside the app is riftn.com itself, so it is always current. Only
//! the window around it (this program) needs updating now and then. A short
//! while after launch, and every six hours after that, the app reads
//! `latest.json` from the newest release. When that names a higher version it
//! asks, at most once every 15 minutes across restarts, and "Later" waits a
//! day before asking about the same version again. On Windows "Update" downloads the new installer,
//! checks it against the published SHA-256 and runs it quietly, which closes
//! and reopens the app. On macOS and Linux it opens the download page.

use std::io::Read;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};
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

/// Shortest gap between two update questions, even across restarts.
const ASK_GAP_SECS: u64 = 15 * 60;
/// After "Later", the same version is not offered again for a day.
const LATER_SECS: u64 = 24 * 60 * 60;

/// The last question asked, kept on disk so a restart (or an update that did
/// not take) cannot ask again straight away.
#[derive(Serialize, Deserialize, Default, Clone, PartialEq, Debug)]
struct Asked {
    version: String,
    at: u64,
    later: bool,
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn should_ask(last: Option<&Asked>, version: &str, now: u64) -> bool {
    let Some(last) = last else { return true };
    let since = now.saturating_sub(last.at);
    if since < ASK_GAP_SECS {
        return false;
    }
    !(last.later && last.version == version && since < LATER_SECS)
}

fn asked_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("update-asked.json"))
}

fn read_asked(app: &AppHandle) -> Option<Asked> {
    let text = std::fs::read_to_string(asked_path(app)?).ok()?;
    serde_json::from_str(&text).ok()
}

fn write_asked(app: &AppHandle, asked: &Asked) {
    if let Some(path) = asked_path(app) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(text) = serde_json::to_string(asked) {
            let _ = std::fs::write(path, text);
        }
    }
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
        loop {
            if let Some(latest) = fetch_latest() {
                let current = app.package_info().version.to_string();
                if is_newer(&latest.version, &current)
                    && should_ask(read_asked(&app).as_ref(), &latest.version, now_secs())
                {
                    let mut asked = Asked { version: latest.version.clone(), at: now_secs(), later: false };
                    write_asked(&app, &asked);
                    if !offer(&app, latest) {
                        asked.later = true;
                        write_asked(&app, &asked);
                    }
                }
            }
            std::thread::sleep(Duration::from_secs(6 * 60 * 60));
        }
    });
}

/// Shows the question. Returns false when the person picked "Later".
fn offer(app: &AppHandle, latest: Latest) -> bool {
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
        return false;
    }

    #[cfg(target_os = "windows")]
    if let Some(asset) = latest.windows.clone() {
        match install_windows(&asset) {
            Ok(()) => {
                app.exit(0);
                return true;
            }
            Err(_) => { /* fall through to the download page */ }
        }
    }

    let _ = app.opener().open_url(crate::DOWNLOAD_PAGE, None::<&str>);
    true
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
    use super::{is_newer, should_ask, Asked};

    #[test]
    fn asks_at_most_every_15_minutes() {
        let last = Asked { version: "0.1.1".into(), at: 1_000, later: false };
        assert!(should_ask(None, "0.1.1", 1_000));
        assert!(!should_ask(Some(&last), "0.1.1", 1_000 + 60));
        assert!(!should_ask(Some(&last), "0.1.2", 1_000 + 14 * 60));
        assert!(should_ask(Some(&last), "0.1.1", 1_000 + 15 * 60));
    }

    #[test]
    fn later_waits_a_day_for_that_version() {
        let last = Asked { version: "0.1.1".into(), at: 1_000, later: true };
        assert!(!should_ask(Some(&last), "0.1.1", 1_000 + 3_600));
        assert!(should_ask(Some(&last), "0.1.2", 1_000 + 3_600));
        assert!(should_ask(Some(&last), "0.1.1", 1_000 + 24 * 3_600));
    }

    #[test]
    fn compares_versions() {
        assert!(is_newer("0.1.1", "0.1.0"));
        assert!(is_newer("v0.2.0", "0.1.9"));
        assert!(is_newer("1.0.0", "0.9.9"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.0.9", "0.1.0"));
    }
}
