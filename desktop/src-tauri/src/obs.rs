//! Opens OBS Studio for a creator who streams with it. A website can't start a
//! program, so riftn.com asks for `riftn-obs:open` here, and only when the app
//! said OBS is on this computer. Nothing from the page is passed on.

use std::path::PathBuf;
use std::process::Command;

pub const SCHEME: &str = "riftn-obs";

/// Where the installer puts OBS.
#[cfg(target_os = "windows")]
fn program() -> Option<PathBuf> {
    ["ProgramW6432", "ProgramFiles"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|dir| PathBuf::from(dir).join(r"obs-studio\bin\64bit\obs64.exe"))
        .find(|path| path.is_file())
}

#[cfg(target_os = "macos")]
fn program() -> Option<PathBuf> {
    let home = std::env::var_os("HOME").map(|dir| PathBuf::from(dir).join("Applications/OBS.app"));
    [Some(PathBuf::from("/Applications/OBS.app")), home]
        .into_iter()
        .flatten()
        .find(|path| path.is_dir())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn program() -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?)
        .map(|dir| dir.join("obs"))
        .find(|path| path.is_file())
}

pub fn installed() -> bool {
    program().is_some()
}

/// Brings a running OBS to the front, or starts it.
pub fn open() {
    let Some(path) = program() else { return };
    #[cfg(target_os = "windows")]
    {
        // A second copy asks whether to run twice, so a running one is shown.
        if running::show() {
            return;
        }
        let mut start = Command::new(&path);
        // OBS finds its own files from the folder it is started in.
        if let Some(dir) = path.parent() {
            start.current_dir(dir);
        }
        let _ = start.spawn();
    }
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg("-a").arg(&path).spawn();
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let _ = Command::new(&path).spawn();
}

#[cfg(target_os = "windows")]
mod running {
    use std::ffi::c_void;

    type Window = *mut c_void;
    const RESTORE: i32 = 9;

    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(each: extern "system" fn(Window, isize) -> i32, out: isize) -> i32;
        fn GetWindowTextW(window: Window, text: *mut u16, max: i32) -> i32;
        fn IsWindowVisible(window: Window) -> i32;
        fn IsIconic(window: Window) -> i32;
        fn ShowWindow(window: Window, how: i32) -> i32;
        fn SetForegroundWindow(window: Window) -> i32;
    }

    /// The main window is titled "OBS 32.0.1 - Profile: ... - Scenes: ...".
    extern "system" fn each(window: Window, out: isize) -> i32 {
        let mut text = [0u16; 64];
        // SAFETY: Windows gives a window that exists for this call, `text` is
        // as long as said, and `out` is the `found` below, alive throughout.
        unsafe {
            let len = GetWindowTextW(window, text.as_mut_ptr(), text.len() as i32).max(0) as usize;
            let title = String::from_utf16_lossy(&text[..len]);
            let version = title
                .strip_prefix("OBS ")
                .and_then(|rest| rest.chars().next())
                .is_some_and(|c| c.is_ascii_digit());
            if version && IsWindowVisible(window) != 0 {
                *(out as *mut Window) = window;
                return 0;
            }
        }
        1
    }

    pub fn show() -> bool {
        let mut found: Window = std::ptr::null_mut();
        // SAFETY: `found` outlives the call, which is done when it returns.
        unsafe {
            EnumWindows(each, &mut found as *mut Window as isize);
            if found.is_null() {
                return false;
            }
            if IsIconic(found) != 0 {
                ShowWindow(found, RESTORE);
            }
            SetForegroundWindow(found);
        }
        true
    }
}
