// Shows how often each GitHub release file was downloaded, and the totals across releases.
//   npm run stats
// Uses the GitHub CLI (`gh`), signed in; reads public counts only. GitHub resets a file's count when it is
// replaced, so publish each version as a new release instead of replacing files (RELEASE.md).

import { execFileSync } from "node:child_process";

const REPO = "tanveerbaber-lgtm/Babarify-Download-Manager-BDM";
const releases = JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/releases?per_page=100`], { encoding: "utf8" }));

const kind = (name) => (/setup\.exe$/i.test(name) ? "Installer" : /extension.*\.zip$/i.test(name) ? "Edge extension" : null);
const totals = { Installer: 0, "Edge extension": 0 };
for (const r of releases) {
  console.log(`${r.tag_name}  (${r.published_at?.slice(0, 10) ?? "draft"})`);
  for (const a of r.assets) {
    console.log(`  ${String(a.download_count).padStart(7)}  ${a.name}  (file updated ${a.updated_at.slice(0, 10)})`);
    const k = kind(a.name);
    if (k) totals[k] += a.download_count;
  }
}
console.log("\nTotal downloads");
for (const [k, n] of Object.entries(totals)) console.log(`  ${String(n).padStart(7)}  ${k}`);
