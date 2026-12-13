// Checks the packages in ant.lock against npm's security advisories, as
// `npm audit` does. Ant has no audit command. Only packages that came from
// the npm registry are sent. Exits with 1 when any advisory applies.
//
// Usage: node scripts/audit.mjs

import { readFileSync } from "node:fs";

const NPM_REGISTRY = "https://registry.npmjs.org/";
const SEVERITY_ORDER = ["critical", "high", "moderate", "low", "info"];

const lock = JSON.parse(readFileSync("ant.lock", "utf8"));

const versionsByName = {};
for (const [key, entry] of Object.entries(lock.packages)) {
  if (!entry.resolved?.startsWith(NPM_REGISTRY)) continue;
  const at = key.lastIndexOf("@");
  const name = key.slice(0, at);
  versionsByName[name] ??= [];
  versionsByName[name].push(key.slice(at + 1));
}

const response = await fetch(
  `${NPM_REGISTRY}-/npm/v1/security/advisories/bulk`,
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(versionsByName),
  },
);
if (!response.ok) {
  throw new Error(`npm advisories: ${response.status} ${response.statusText}`);
}
const advisoriesByName = await response.json();

const findings = Object.entries(advisoriesByName).flatMap(
  ([name, advisories]) =>
    advisories.map((advisory) => ({
      name,
      versions: versionsByName[name].join(", "),
      ...advisory,
    })),
);
findings.sort(
  (a, b) =>
    SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
    a.name.localeCompare(b.name),
);

for (const finding of findings) {
  console.log(
    `${finding.severity.padEnd(8)} ${finding.name} ${finding.versions}`,
  );
  console.log(`         ${finding.title}`);
  console.log(
    `         ${finding.url} (vulnerable ${finding.vulnerable_versions})`,
  );
}

const packageCount = Object.keys(versionsByName).length;
console.log(
  `\n${findings.length} advisories across ${packageCount} packages from npm.`,
);
process.exitCode = findings.length > 0 ? 1 : 0;
