//! Previewing downloads in Babarify Media Player.
//!
//! The player is a separate Babarify app (libVLC). BDM hands it a path on the command line: the finished file,
//! or, while a download is still running, the part already on disk. A second start of the player passes the
//! file to the window that is already open.

use std::path::{Path, PathBuf};

use crate::models::{Download, DownloadKind, DownloadStatus};

const EXE: &str = "Babarify Media Player.exe";
/// The player's Inno Setup uninstall entry (its AppId), which records where it was installed.
#[cfg(windows)]
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{6C6E6628-FE5B-4E93-ADA0-C13ADF7F99A2}_is1";
/// Where to get the player.
pub const PAGE_URL: &str = "https://babarify.com/babarify-media-player";

/// Video and audio types the player opens.
const MEDIA_EXTENSIONS: &[&str] = &[
    "mp4", "m4v", "mkv", "mov", "avi", "wmv", "webm", "ts", "mts", "m2ts", "flv", "mpg", "mpeg", "3gp", "ogv", "mp3",
    "m4a", "aac", "flac", "wav", "ogg", "oga", "opus", "wma",
];

/// Whether a file name is video or audio.
pub fn is_media_name(name: &str) -> bool {
    Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MEDIA_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// The player's exe: where its installer says it went, else the default folders.
pub fn find() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    {
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        for root in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
            let dir = winreg::RegKey::predef(root)
                .open_subkey(UNINSTALL_KEY)
                .and_then(|key| key.get_value::<String, _>("InstallLocation"));
            if let Ok(dir) = dir {
                candidates.push(PathBuf::from(dir).join(EXE));
            }
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(PathBuf::from(local).join("Programs").join("Babarify Media Player").join(EXE));
    }
    for var in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Some(dir) = std::env::var_os(var) {
            candidates.push(PathBuf::from(dir).join("Babarify Media Player").join(EXE));
        }
    }
    candidates.into_iter().find(|p| p.is_file())
}

/// What to play for a download: the finished file, or the part downloaded so far.
pub fn source(d: &Download) -> Option<PathBuf> {
    if d.status == DownloadStatus::Completed {
        return d.saved_path.as_deref().map(PathBuf::from).filter(|p| p.is_file());
    }
    let temp = PathBuf::from(d.temp_path.as_deref()?);
    match d.kind {
        // One file, written in place (segments fill it from several points; the start comes first).
        DownloadKind::File => temp.metadata().is_ok_and(|m| m.is_file() && m.len() > 0).then_some(temp),
        // yt-dlp's work folder: the biggest file in it is the video (or audio) being received.
        DownloadKind::Media => largest_media_part(&temp),
    }
}

fn largest_media_part(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_ascii_lowercase();
            // Fragments of a stream can't be played on their own; ".part" files of whole formats can.
            !n.ends_with(".ytdl") && !n.contains(".part-frag") && !n.ends_with(".temp") && !n.ends_with(".json")
        })
        .filter_map(|e| Some((e.metadata().ok()?.len(), e.path())))
        .filter(|(len, _)| *len > 0)
        .max_by_key(|(len, _)| *len)
        .map(|(_, p)| p)
}

/// Starts the player with `file`; it is not waited for.
pub fn open(player: &Path, file: &Path) -> std::io::Result<()> {
    let mut cmd = std::process::Command::new(player);
    cmd.arg(file);
    if let Some(dir) = player.parent() {
        cmd.current_dir(dir);
    }
    cmd.spawn().map(drop)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_names() {
        assert!(is_media_name("Clip.MP4"));
        assert!(is_media_name("song.opus"));
        assert!(!is_media_name("setup.exe"));
        assert!(!is_media_name("noext"));
    }

    #[test]
    fn largest_part_skips_fragments_and_notes() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("v.f137.mp4.part"), vec![0u8; 50]).unwrap();
        std::fs::write(dir.path().join("v.f140.m4a.part"), vec![0u8; 10]).unwrap();
        std::fs::write(dir.path().join("v.mp4.part-Frag3"), vec![0u8; 500]).unwrap();
        std::fs::write(dir.path().join("v.mp4.ytdl"), vec![0u8; 900]).unwrap();
        assert_eq!(largest_media_part(dir.path()).unwrap(), dir.path().join("v.f137.mp4.part"));
    }
}
