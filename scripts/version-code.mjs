#!/usr/bin/env node
// Prints a value from version.json, the global version record.
// Usage: node scripts/version-code.mjs [versionCode|versionName|minNativeVersion]
//
// Reads the stored value rather than recomputing it: version:sync already wrote the
// number that is compiled into the bundle, and what CI reports to the update server
// must be exactly that. A mismatch means installs either never see the update or
// re-prompt for one they already have.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const globals = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8'));

const key = process.argv[2] || 'versionCode';
const value = globals[key];

if (value === undefined) {
  throw new Error(`version.json has no "${key}" (have: ${Object.keys(globals).join(', ')})`);
}

process.stdout.write(String(value));
