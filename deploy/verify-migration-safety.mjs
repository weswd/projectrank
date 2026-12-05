#!/usr/bin/env node
/**
 * Gatekeeper: Verify migration safety, legacy isolation, deploy boundaries,
 * secret hygiene, and strict Mortal Cultivation IP compliance.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const failures = [];
const warnings = [];

function checkLegacyIsolation() {
  let baseRef = null;
  for (const candidate of ['origin/main', 'main']) {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', candidate], { cwd: repoRoot, stdio: 'ignore' });
      baseRef = candidate;
      break;
    } catch {
      // Try next candidate
    }
  }

  if (!baseRef) {
    warnings.push('Neither `origin/main` nor `main` git ref is available locally; skipped git diff check against main.');
    return;
  }

  const diffOutput = execFileSync('git', ['diff', '--name-only', baseRef, '--', 'backend/', 'public/'], {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();

  if (diffOutput.length > 0) {
    failures.push(`Legacy isolation violation: modifications detected under backend/ or public/ vs ${baseRef}:\n${diffOutput}`);
  }
}

function checkDeployWorkflowSafety() {
  const workflowPath = path.join(repoRoot, '.github', 'workflows', 'deploy.yml');
  if (!fs.existsSync(workflowPath)) {
    failures.push('Missing .github/workflows/deploy.yml');
    return;
  }

  const yml = fs.readFileSync(workflowPath, 'utf8');

  if (!/branches:\s*\n\s*-\s*staging\b/.test(yml)) {
    failures.push('.github/workflows/deploy.yml must trigger ONLY on branch `staging`.');
  }
  if (/branches:.*\bmain\b/m.test(yml) || /branches:.*\bmaster\b/m.test(yml)) {
    failures.push('.github/workflows/deploy.yml must NEVER trigger on `main` or `master`.');
  }
  if (!yml.includes('/www/wwwroot/test.projectrank.top')) {
    failures.push('.github/workflows/deploy.yml must target /www/wwwroot/test.projectrank.top.');
  }
  if (!yml.includes('/www/wwwroot/shared/studio-staging.env')) {
    failures.push('.github/workflows/deploy.yml must symlink /www/wwwroot/shared/studio-staging.env.');
  }
  if (!yml.includes('studio-staging')) {
    failures.push('.github/workflows/deploy.yml must reload PM2 process `studio-staging`.');
  }
  if (!yml.includes('rm -f') || !yml.includes('upload-wechat.mjs')) {
    failures.push('.github/workflows/deploy.yml must run scripts/upload-wechat.mjs conditionally and delete temp key via `rm -f`.');
  }

  const forbiddenTargets = [
    '/www/wwwroot/projectrank',
    'KeyboardBackend',
    'youpin8.top',
    '.sql',
  ];
  for (const forbidden of forbiddenTargets) {
    if (yml.includes(forbidden)) {
      failures.push(`.github/workflows/deploy.yml contains forbidden production reference: ${forbidden}`);
    }
  }
}

function checkEcosystemAndNginx() {
  const ecoPath = path.join(repoRoot, 'deploy', 'ecosystem.studio.config.cjs');
  const nginxPath = path.join(repoRoot, 'deploy', 'nginx-test-projectrank.conf');

  if (!fs.existsSync(ecoPath)) {
    failures.push('Missing deploy/ecosystem.studio.config.cjs');
  } else {
    const eco = fs.readFileSync(ecoPath, 'utf8');
    if (!eco.includes('studio-staging') || !eco.includes('3001')) {
      failures.push('deploy/ecosystem.studio.config.cjs must define `studio-staging` on port `3001`.');
    }
  }

  if (!fs.existsSync(nginxPath)) {
    failures.push('Missing deploy/nginx-test-projectrank.conf');
  } else {
    const nginx = fs.readFileSync(nginxPath, 'utf8');
    if (!nginx.includes('test.projectrank.top') || !nginx.includes('127.0.0.1:3001')) {
      failures.push('deploy/nginx-test-projectrank.conf must proxy `test.projectrank.top` to `127.0.0.1:3001`.');
    }
  }
}

function collectFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, result);
    } else if (/\.(?:mjs|js|cjs|json|html|css|md|yml|yaml|example)$/i.test(entry.name)) {
      result.push(full);
    }
  }
  return result;
}

function checkIpAndSecrets() {
  // Construct banned copyrighted IP terms dynamically so this verifier never stores literals.
  const bannedIpTerms = [
    '\u51e1\u4eba\u4fee\u4ed9\u4f20',
    '\u97e9\u7acb',
    '\u5357\u5bab\u5a49',
    '\u638c\u5929\u74f6',
    '\u5389\u98de\u96e8',
    '\u58a8\u5927\u592b',
    '\u9ec4\u67ab\u8c37',
  ];

  const secretPatterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\bghp_[A-Za-z0-9]{20,}\b/,
  ];

  const scanRoots = ['minigame', 'studio-server', 'docs', 'scripts', 'deploy', '.github', 'GEMINI.md', 'CLAUDE.md', '.env.example'];
  const files = [];
  for (const rel of scanRoots) {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) continue;
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      collectFiles(abs, files);
    } else {
      files.push(abs);
    }
  }

  for (const file of files) {
    const rel = path.relative(repoRoot, file);
    const content = fs.readFileSync(file, 'utf8');

    for (const term of bannedIpTerms) {
      if (content.includes(term)) {
        failures.push(`IP compliance violation in ${rel}: prohibited copyrighted term detected.`);
      }
    }
    for (const pattern of secretPatterns) {
      if (pattern.test(content)) {
        failures.push(`Secret leak detected in ${rel}: matches ${pattern}`);
      }
    }
  }
}

function main() {
  checkLegacyIsolation();
  checkDeployWorkflowSafety();
  checkEcosystemAndNginx();
  checkIpAndSecrets();

  for (const w of warnings) {
    console.warn(`[verify-migration-safety] WARN: ${w}`);
  }

  if (failures.length > 0) {
    console.error('[verify-migration-safety] FAILED:');
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log('[verify-migration-safety] PASS: Legacy isolation, deploy boundaries, secret hygiene, and IP compliance verified.');
}

main();
