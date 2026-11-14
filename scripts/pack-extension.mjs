// Packs the extension:
//   npm run ext:pack  →  dist-extension/bdm-extension-<version>.zip        (keeps the development "key",
//                                                                            for loading unpacked: the release zip)
//                        dist-extension/bdm-extension-<version>-store.zip  (no "key": upload this to the
//                                                                            Chrome Web Store and Edge Add-ons)
// Both stores accept the same Manifest V3 package. Tests are left out.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";

const root = resolve(import.meta.dirname, "..");
const src = join(root, "extension");
const out = join(root, "dist-extension");
const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
const { version } = manifest;
const ENTRIES = ["manifest.json", "icons", "src", "popup", "options"];
// Windows ships bsdtar, which writes zip archives with -a. Call it by full
// path: Git Bash's GNU tar would read "E:" as a remote host.
const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";

function pack(name, edit) {
  const stage = join(out, "stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  for (const entry of ENTRIES) {
    cpSync(join(src, entry), join(stage, entry), { recursive: true });
  }
  if (edit) writeFileSync(join(stage, "manifest.json"), JSON.stringify(edit({ ...manifest }), null, 2) + "\n");
  const zip = join(out, name);
  // List the entries by name: archiving "." would store them as "./manifest.json", and the
  // Chrome Web Store then reports "No manifest found in package".
  execFileSync(tar, ["-a", "-c", "-f", zip, "-C", stage, ...ENTRIES], { stdio: "inherit" });
  rmSync(stage, { recursive: true, force: true });
  console.log(`Packed ${zip}`);
}

rmSync(out, { recursive: true, force: true });
pack(`bdm-extension-${version}.zip`);
// The stores manage the extension's key themselves and refuse a manifest that has one.
pack(`bdm-extension-${version}-store.zip`, ({ key, ...rest }) => rest);
