//! Riftn for Windows, macOS and Linux.
//!
//! The app is a native window around riftn.com: the site ships many times a
//! day, so the window always shows the current version without an app update.
//! What lives here is only what a browser tab can't do on its own: a proper
//! app name and icon, one window per person (a second launch focuses the
//! first), remembered window size, sign-in popups that keep working, outside
//! links opening in the normal browser, and a check for newer app builds.

use std::sync::atomic::{AtomicUsize, Ordering};

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

mod obs;
mod update;

/// Where the app opens. `index.html` (the offline screen) sends people here as
/// soon as riftn.com answers.
pub const SITE_URL: &str = "https://riftn.com/app";
pub const DOWNLOAD_PAGE: &str = "https://riftn.com/download";

const MAIN_LABEL: &str = "main";

/// Hosts that may open a popup inside the app instead of the browser. Sign-in
/// and wallet popups need to stay in the app: they report back to the page that
/// opened them, which only works when both live in the same app.
const IN_APP_HOSTS: &[&str] = &[
    "riftn.com",
    "dehub.io",
    "supabase.co",
    "oauth.telegram.org",
    "accounts.google.com",
    "appleid.apple.com",
    "thirdweb.com",
    "walletconnect.com",
    "walletconnect.org",
    "reown.com",
    "coinbase.com",
    "stripe.com",
    "checkout.stripe.com",
    "moonpay.com",
];

static POPUP_COUNT: AtomicUsize = AtomicUsize::new(0);

fn host_matches(url: &Url, list: &[&str]) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    let host = host.trim_start_matches("www.");
    list.iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}")))
}

fn is_web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

/// Schemes the window itself can show. Anything else (mailto:, tel:, tg:,
/// wallet deep links...) is handed to the computer.
fn is_internal_scheme(url: &Url) -> bool {
    matches!(
        url.scheme(),
        "http" | "https" | "tauri" | "about" | "data" | "blob" | "asset" | "ipc"
    )
}

/// Lets riftn.com know it is running in the desktop app (the download page
/// shows "installed" instead of a download button), which build,
/// and whether OBS is on this computer.
fn desktop_marker_script() -> String {
    let os = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "mac"
    } else {
        "linux"
    };
    format!(
        "try{{Object.defineProperty(window,'__RIFTN_DESKTOP__',{{value:Object.freeze({{version:'{}',os:'{}',obs:{}}}),configurable:false}});}}catch(e){{}}",
        env!("CARGO_PKG_VERSION"),
        os,
        obs::installed()
    )
}

/// Builds an app window with every handler attached, so popups opened from a
/// popup follow the same rules as the main window.
fn window_builder<'a>(
    app: &'a AppHandle,
    label: &str,
    url: WebviewUrl,
) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    let nav_app = app.clone();
    let popup_app = app.clone();
    let dl_app = app.clone();

    #[allow(unused_mut)]
    let mut builder = WebviewWindowBuilder::new(app, label, url)
        .title("Riftn")
        .background_color(tauri::window::Color(0, 0, 0, 255))
        // Let the page take dropped files itself (drag a photo or video onto
        // the composer). Without this the app swallows the drop.
        .disable_drag_drop_handler()
        .initialization_script(desktop_marker_script())
        .on_navigation(move |url| {
            if is_internal_scheme(url) {
                return true;
            }
            if url.scheme() == obs::SCHEME {
                obs::open();
                return false;
            }
            let _ = nav_app.opener().open_url(url.as_str(), None::<&str>);
            false
        })
        .on_new_window(move |url, features| {
            let blank = url.scheme() == "about";
            let sized_popup = features.size().is_some();
            if url.scheme() == obs::SCHEME {
                obs::open();
                return NewWindowResponse::Deny;
            }
            if !is_web(&url) && !blank {
                let _ = popup_app.opener().open_url(url.as_str(), None::<&str>);
                return NewWindowResponse::Deny;
            }
            if blank || sized_popup || host_matches(&url, IN_APP_HOSTS) {
                let n = POPUP_COUNT.fetch_add(1, Ordering::Relaxed);
                let label = format!("popup-{n}");
                let built = window_builder(
                    &popup_app,
                    &label,
                    WebviewUrl::External("about:blank".parse().unwrap()),
                )
                .window_features(features)
                .inner_size(520.0, 720.0)
                .build();
                return match built {
                    Ok(window) => NewWindowResponse::Create { window },
                    Err(_) => NewWindowResponse::Deny,
                };
            }
            // Ordinary outside links open in the person's own browser, where
            // they are already signed in to those sites.
            let _ = popup_app.opener().open_url(url.as_str(), None::<&str>);
            NewWindowResponse::Deny
        })
        .on_download(move |_webview, event| {
            if let DownloadEvent::Requested { destination, .. } = event {
                if !destination.is_absolute() || destination.as_os_str().is_empty() {
                    if let Ok(dir) = dl_app.path().download_dir() {
                        let name = destination
                            .file_name()
                            .map(|n| n.to_os_string())
                            .unwrap_or_else(|| "riftn-download".into());
                        *destination = dir.join(name);
                    }
                }
            }
            true
        });

    // WKWebView's own user agent has no browser version in it, and some
    // sign-in pages refuse it as an "embedded browser". Present as Safari,
    // which is what the engine is.
    #[cfg(target_os = "macos")]
    {
        builder = builder.user_agent(
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
        );
    }

    builder
}

fn focus_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN_LABEL) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn open_main(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    window_builder(app, MAIN_LABEL, WebviewUrl::App("index.html".into()))
        .inner_size(1280.0, 840.0)
        .min_inner_size(400.0, 560.0)
        .center()
        .build()
        .inspect(fit_to_screen)
}

/// Keeps the main window inside the screen's usable area. Small laptop
/// screens (e.g. 1366x768, or 1920x1080 at 125% scaling) are shorter than
/// the default size, which would leave the window running off the edge.
fn fit_to_screen(window: &WebviewWindow) {
    if window.is_maximized().unwrap_or(false) {
        return;
    }
    let monitor = match window.current_monitor() {
        Ok(Some(m)) => m,
        _ => match window.primary_monitor() {
            Ok(Some(m)) => m,
            _ => return,
        },
    };
    let (Ok(outer), Ok(inner)) = (window.outer_size(), window.inner_size()) else {
        return;
    };
    // Before the window is on screen some platforms report a bogus outer
    // size, so fall back to a typical title bar when it looks wrong.
    let frame_w = outer.width.checked_sub(inner.width).filter(|f| *f < 200).unwrap_or(0);
    let frame_h = outer.height.checked_sub(inner.height).filter(|f| *f < 200).unwrap_or(40);
    let work = monitor.work_area();
    let (mut origin, mut area) = (work.position, work.size);
    if area.width == 0 || area.height == 0 {
        origin = *monitor.position();
        area = *monitor.size();
    }
    if area.width < 200 || area.height < 200 {
        return;
    }
    if inner.width + frame_w <= area.width && inner.height + frame_h <= area.height {
        return;
    }
    let max_w = (area.width as f64 * 0.94) as u32;
    let max_h = (area.height as f64 * 0.94) as u32;
    let width = inner.width.min(max_w.saturating_sub(frame_w)).max(400);
    let height = inner.height.min(max_h.saturating_sub(frame_h)).max(560);
    let _ = window.set_size(PhysicalSize::new(width, height));
    let x = origin.x + (area.width.saturating_sub(width + frame_w) / 2) as i32;
    let y = origin.y + (area.height.saturating_sub(height + frame_h) / 2) as i32;
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main(app);
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            open_main(&handle)?;
            update::start(handle);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Riftn failed to start");
}
