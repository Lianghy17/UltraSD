#!/usr/bin/env node
/**
 * UltraSDE Unified Public CLI (`npx ultrasde <command>`)
 * Bridges cross-host skill installation (`install`, `doctor`) and project studio commands
 * (`init`, `resume`, `dashboard`, `triage`, `phase`, `blast-radius`, `amend-contract`, `rework`, `security-scan`, `fast-track`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INSTALL_SCRIPT = path.join(ROOT, 'skills', 'ultrasde', 'scripts', 'install.mjs');
const ENGINE_SCRIPT = path.join(ROOT, 'skills', 'ultrasde', 'scripts', 'ultrasde.mjs');

const argv = process.argv.slice(2);
const cmd = argv[0];

function printHelp() {
  console.log(`
UltraSDE v1.1.0 — Principled AI Co-Founder & Full-Lifecycle Product Studio

Usage:
  npx ultrasde install [--global] [--target <dir>] [--host all|claude|codex|antigravity]
  npx ultrasde doctor
  npx ultrasde init --project <dir> --name "<ProjectName>"
  npx ultrasde resume [--project <dir>]
  npx ultrasde dashboard [--project <dir>]
  npx ultrasde security-scan [--project <dir>]
  npx ultrasde triage --request "<UserPrompt>"

Docs & Cases: https://github.com/Lianghy17/UltraSDE
`.trim());
}

if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
  printHelp();
  process.exit(0);
}

if (cmd === 'install') {
  const res = spawnSync(process.execPath, [INSTALL_SCRIPT, ...argv.slice(1)], { stdio: 'inherit' });
  process.exit(res.status ?? 0);
}

if (cmd === 'doctor') {
  const home = os.homedir();
  const report = {
    ok: true,
    nodeVersion: process.version,
    platform: process.platform,
    detectedHostDirs: {
      claudeCode: fs.existsSync(path.join(home, '.claude')),
      codex: fs.existsSync(path.join(home, '.codex')),
      antigravity: fs.existsSync(path.join(home, '.gemini'))
    },
    installedGlobalSkills: {
      claudeCode: fs.existsSync(path.join(home, '.claude', 'skills', 'ultrasde', 'SKILL.md')),
      codex: fs.existsSync(path.join(home, '.codex', 'skills', 'ultrasde', 'SKILL.md')),
      antigravity: fs.existsSync(path.join(home, '.gemini', 'config', 'skills', 'ultrasde', 'SKILL.md'))
    },
    installedWorkspaceSkills: {
      agentsDir: fs.existsSync(path.join(process.cwd(), '.agents', 'skills', 'ultrasde', 'SKILL.md')),
      claudeDir: fs.existsSync(path.join(process.cwd(), '.claude', 'skills', 'ultrasde', 'SKILL.md'))
    }
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const res = spawnSync(process.execPath, [ENGINE_SCRIPT, ...argv], { stdio: 'inherit' });
process.exit(res.status ?? 0);
