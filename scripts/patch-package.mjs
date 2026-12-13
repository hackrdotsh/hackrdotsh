// Builds patches/<package>@<version>.tgz: the npm release with
// patches/<package>@<version>.patch applied, which package.json installs as a
// file: dependency because Ant can't apply patches itself. The tarball is
// reproducible, so running this again changes nothing unless the patch did.
//
// Usage: node scripts/patch-package.mjs @convex-dev/better-auth 0.12.6
// Needs `patch` and GNU tar on PATH.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [name, version] = process.argv.slice(2);
if (!name || !version) {
  console.error("Usage: node scripts/patch-package.mjs <package> <version>");
  process.exit(1);
}

const base = `${name.replace("/", "__")}@${version}`;
const patchFile = resolve("patches", `${base}.patch`);
const output = resolve("patches", `${base}.tgz`);

const response = await fetch(`https://registry.npmjs.org/${name}/${version}`);
if (!response.ok) throw new Error(`${name}@${version}: ${response.status}`);
const { dist } = await response.json();

const release = Buffer.from(await (await fetch(dist.tarball)).arrayBuffer());
const integrity = `sha512-${createHash("sha512").update(release).digest("base64")}`;
if (integrity !== dist.integrity) {
  throw new Error(`${name}@${version} does not match the registry's integrity`);
}

const work = mkdtempSync(join(tmpdir(), "patch-package-"));
try {
  writeFileSync(join(work, "release.tgz"), release);
  execFileSync("tar", ["-xzf", "release.tgz"], { cwd: work });
  execFileSync("patch", ["--forward", "-p1", "-d", "package"], {
    cwd: work,
    input: readFileSync(patchFile),
    stdio: ["pipe", "ignore", "inherit"],
  });

  const tar = execFileSync(
    "tar",
    [
      "--sort=name",
      "--mtime=@0",
      "--owner=0",
      "--group=0",
      "--numeric-owner",
      "-cf",
      "-",
      "package",
    ],
    { cwd: work, maxBuffer: 64 * 1024 * 1024 },
  );
  writeFileSync(output, execFileSync("gzip", ["-n", "-9"], { input: tar }));
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(`Wrote patches/${base}.tgz`);
