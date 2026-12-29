#!/usr/bin/env node
/**
 * Cross-Host Skill Installer for UltraSDE
 * Installs/syncs skills/ultrasde into Antigravity/Codex (.agents/skills/ultrasde)
 * and Claude Code (.claude/skills/ultrasde), either per-workspace or globally.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_SRC = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
      args[k] = v;
    }
  }
  return args;
}

function copyRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

const args = parseArgs(process.argv.slice(2));
const isGlobal = Boolean(args.global);
const targetRoot = path.resolve(args.target || process.cwd());
const host = (args.host || 'all').toLowerCase();

const destinations = [];
if (isGlobal) {
  const home = os.homedir();
  if (host === 'all' || host === 'antigravity') {
    destinations.push(path.join(home, '.gemini', 'config', 'skills', 'ultrasde'));
  }
  if (host === 'all' || host === 'codex') {
    destinations.push(path.join(home, '.codex', 'skills', 'ultrasde'));
  }
  if (host === 'all' || host === 'claude') {
    destinations.push(path.join(home, '.claude', 'skills', 'ultrasde'));
  }
} else {
  if (host === 'all' || host === 'antigravity' || host === 'codex') {
    destinations.push(path.join(targetRoot, '.agents', 'skills', 'ultrasde'));
  }
  if (host === 'all' || host === 'claude') {
    destinations.push(path.join(targetRoot, '.claude', 'skills', 'ultrasde'));
  }
}

for (const dest of destinations) {
  if (path.resolve(dest) === SKILL_SRC) continue;
  copyRecursive(SKILL_SRC, dest);
}

console.log(JSON.stringify({ ok: true, source: SKILL_SRC, installedTo: destinations }, null, 2));
