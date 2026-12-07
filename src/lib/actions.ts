import type { Download, DownloadStatus } from "./types";

const RESUMABLE: DownloadStatus[] = ["pending", "paused", "failed", "cancelled"];
const PAUSABLE: DownloadStatus[] = ["downloading", "queued"];
const CANCELLABLE: DownloadStatus[] = ["downloading", "queued", "paused", "pending", "failed"];

export const canResume = (d: Download) => RESUMABLE.includes(d.status);
export const canPause = (d: Download) => PAUSABLE.includes(d.status);
export const canCancel = (d: Download) => CANCELLABLE.includes(d.status);
export const canRedownload = (d: Download) => d.status === "completed" || d.status === "failed" || d.status === "cancelled";

/** Ids from `selected` for which `predicate` holds. */
export function eligible(downloads: Download[], selected: Set<string>, predicate: (d: Download) => boolean) {
  return downloads.filter((d) => selected.has(d.id) && predicate(d)).map((d) => d.id);
}

/** Video and audio types Babarify Media Player opens (matches media_player.rs). */
const MEDIA_EXTENSIONS = new Set([
  "mp4", "m4v", "mkv", "mov", "avi", "wmv", "webm", "ts", "mts", "m2ts", "flv", "mpg", "mpeg", "3gp", "ogv",
  "mp3", "m4a", "aac", "flac", "wav", "ogg", "oga", "opus", "wma",
]);

export const isMediaName = (name: string) => MEDIA_EXTENSIONS.has(name.split(".").pop()?.toLowerCase() ?? "");

/** A video or audio download with something on disk to play: finished, or partly downloaded. */
export const canPreview = (d: Download) =>
  isMediaName(d.fileName) && (d.status === "completed" || (d.status !== "cancelled" && d.downloadedBytes > 0));
