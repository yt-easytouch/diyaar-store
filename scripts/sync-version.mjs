#!/usr/bin/env node
// Fans the version out to every place a build reads it: src/app-config.ts,
// android/app/build.gradle and the iOS pbxproj. Run by `npm run build:native`;
// also runnable on its own.
//
// versionName comes from package.json and is yours to bump (`npm version patch`).
// versionCode lives in version.json and is reused as-is: a plain sync (or a CI build)
// never changes it, so the code that ships is exactly the one you committed. It only
// moves when you ask for it:
//
//   npm run version:set 2.3.1     new name plus a new code (--bump, from the clock)
//   npm run version:set --code N  pin an exact code
//
// It matters because an update is only offered when the server's version_code is
// greater than the one compiled into the installed bundle — publish two bundles on
// the same code and installs silently never see the second one.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// version.json holds the global values. versionName/versionCode are written by this
// script; minNativeVersion is yours to set and is preserved.
const versionFile = join(root, 'version.json');
const globals = JSON.parse(readFileSync(versionFile, 'utf8'));

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const versionName = pkg.version;

const core = versionName.split('-')[0];
const [major, minor, patch] = core.split('.').map(Number);
if ([major, minor, patch].some((n) => !Number.isInteger(n))) {
  throw new Error(`package.json version must be semver (x.y.z), got "${versionName}"`);
}

const BUILD_EPOCH_MS = Date.UTC(2020, 0, 1);
const currentCode = Number(globals.versionCode ?? 0);

let versionCode;
if (process.env.BUILD_NUMBER) {
  // Written exactly as given, even if lower than the stored code — that is how you
  // put a device below a published bundle to test an OTA.
  versionCode = Number(process.env.BUILD_NUMBER);
} else if (process.argv.includes('--bump')) {
  // Minutes since 2020-01-01 UTC: monotonic with no stored state, so a laptop and a
  // CI runner agree. Clamped upwards so two bumps in the same minute still differ.
  const fromClock = Math.floor((Date.now() - BUILD_EPOCH_MS) / 60_000);
  versionCode = fromClock > currentCode ? fromClock : currentCode + 1;
} else {
  versionCode = currentCode;
}

if (!Number.isInteger(versionCode) || versionCode < 1) {
  throw new Error(`Invalid versionCode: ${versionCode}`);
}

// Android hard-caps versionCode; Play rejects anything above this.
if (versionCode > 2_100_000_000) {
  throw new Error(`versionCode ${versionCode} exceeds the Android maximum of 2100000000`);
}

function edit(relPath, replacements) {
  const file = join(root, relPath);
  let text = readFileSync(file, 'utf8');
  for (const [pattern, replacement] of replacements) {
    if (!pattern.test(text)) {
      throw new Error(`${relPath}: no match for ${pattern}`);
    }
    text = text.replace(pattern, replacement);
  }
  writeFileSync(file, text);
}

edit('src/app-config.ts', [
  [/versionCode: \d+/, `versionCode: ${versionCode}`],
  [/versionName: '[^']*'/, `versionName: '${versionName}'`],
]);

edit('android/app/build.gradle', [
  [/versionCode \d+/, `versionCode ${versionCode}`],
  [/versionName "[^"]*"/, `versionName "${versionName}"`],
]);

edit('ios/App/App.xcodeproj/project.pbxproj', [
  [/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${versionName};`],
  [/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${versionCode};`],
]);

writeFileSync(
  versionFile,
  `${JSON.stringify({ ...globals, versionName, versionCode }, null, 2)}\n`
);

const codeNote =
  versionCode === currentCode ? 'unchanged' : `was ${currentCode}`;
console.log(`Synced version ${versionName} (versionCode ${versionCode}, ${codeNote})`);
