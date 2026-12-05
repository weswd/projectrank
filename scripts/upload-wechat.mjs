#!/usr/bin/env node
/**
 * WeChat Mini-Game CI Uploader (`miniprogram-ci`).
 *
 * Reads configuration from environment variables:
 *   - WECHAT_APPID              (required) Mini-Game AppID
 *   - WECHAT_PROJECT_PATH       (optional, default: ./minigame/dist/wechat)
 *   - WECHAT_PRIVATE_KEY_PATH   (preferred if key file already exists on disk)
 *   - WECHAT_UPLOAD_KEY         (fallback inline PEM key; written to 0o600 temp file and deleted in finally)
 *   - WECHAT_UPLOAD_VERSION     (optional, default: 0.1.0)
 *   - WECHAT_UPLOAD_DESC        (optional, default: staging whitebox build)
 *   - WECHAT_ROBOT              (optional, default: 1)
 *
 * Security:
 *   - NEVER logs private key contents or unmasked credentials.
 *   - Exits cleanly with installation instructions if `miniprogram-ci` is not installed locally.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const isStrictCi = args.has('--strict') || process.env.REQUIRE_MINIPROGRAM_CI === '1';

function maskAppId(appid) {
  if (!appid || appid.length <= 6) return '***';
  return `${appid.slice(0, 4)}****${appid.slice(-2)}`;
}

function printMissingPackageInstructions() {
  console.log(
    [
      '[upload-wechat] `miniprogram-ci` is not installed in this environment.',
      'To enable WeChat Mini-Game upload, install it locally or in a temporary tool directory:',
      '  npm install --no-save miniprogram-ci',
      'Or install globally on the IP-whitelisted CI server:',
      '  npm install -g miniprogram-ci',
      'Then re-run with WECHAT_APPID, WECHAT_PROJECT_PATH, and WECHAT_PRIVATE_KEY_PATH (or WECHAT_UPLOAD_KEY).',
    ].join('\n')
  );
}

async function loadMiniprogramCi() {
  try {
    const mod = await import('miniprogram-ci');
    return mod.default ?? mod;
  } catch (err) {
    if (!err || (err.code !== 'ERR_MODULE_NOT_FOUND' && err.code !== 'MODULE_NOT_FOUND')) {
      throw new Error(`Failed to load miniprogram-ci: ${err?.message ?? 'unknown error'}`);
    }
  }

  const candidatePaths = [
    process.env.MINIPROGRAM_CI_PATH,
    '/tmp/wx-ci-tools/node_modules/miniprogram-ci',
    '/www/wwwroot/shared/wx-ci/node_modules/miniprogram-ci',
    '/usr/local/lib/node_modules/miniprogram-ci',
  ].filter(Boolean);

  const require = createRequire(import.meta.url);
  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      const mod = require(candidate);
      return mod.default ?? mod;
    }
  }

  return null;
}

function validateProjectDir(projectPath) {
  if (!fs.existsSync(projectPath)) {
    throw new Error(`WECHAT_PROJECT_PATH does not exist: ${projectPath}. Run "node minigame/scripts/build.mjs" first.`);
  }
  const requiredFiles = ['game.json', 'game.js'];
  for (const file of requiredFiles) {
    const full = path.join(projectPath, file);
    if (!fs.existsSync(full)) {
      throw new Error(`Missing required Mini-Game file "${file}" in ${projectPath}.`);
    }
  }
}

function prepareKeyFile() {
  const keyPathEnv = (process.env.WECHAT_PRIVATE_KEY_PATH || '').trim();
  const inlineKey = (process.env.WECHAT_UPLOAD_KEY || '').trim();

  if (keyPathEnv) {
    const resolvedKeyPath = path.resolve(keyPathEnv);
    if (!fs.existsSync(resolvedKeyPath)) {
      throw new Error('WECHAT_PRIVATE_KEY_PATH was set, but the file does not exist.');
    }
    return { keyPath: resolvedKeyPath, cleanup: () => {} };
  }

  if (inlineKey) {
    const normalizedKey = inlineKey.includes('\\n') ? inlineKey.replace(/\\n/g, '\n') : inlineKey;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-ci-'), { mode: 0o700 });
    const tempKeyPath = path.join(tempDir, 'private.key');
    fs.writeFileSync(tempKeyPath, `${normalizedKey.trimEnd()}\n`, { mode: 0o600 });
    return {
      keyPath: tempKeyPath,
      cleanup: () => {
        fs.rmSync(tempDir, { recursive: true, force: true });
      },
    };
  }

  throw new Error('Missing WeChat upload credentials: set WECHAT_PRIVATE_KEY_PATH or WECHAT_UPLOAD_KEY.');
}

async function main() {
  const ci = await loadMiniprogramCi();
  if (!ci) {
    printMissingPackageInstructions();
    process.exitCode = isStrictCi ? 1 : 0;
    return;
  }

  const appid = (process.env.WECHAT_APPID || '').trim();
  if (!appid) {
    console.error('[upload-wechat] Missing required env var: WECHAT_APPID');
    process.exitCode = 1;
    return;
  }

  const projectPath = path.resolve(process.env.WECHAT_PROJECT_PATH || './minigame/dist/wechat');
  const version = (process.env.WECHAT_UPLOAD_VERSION || '0.1.0').trim();
  const desc = (process.env.WECHAT_UPLOAD_DESC || 'staging whitebox build').trim();
  const robot = Number.parseInt(process.env.WECHAT_ROBOT || '1', 10) || 1;
  const projectType = (process.env.WECHAT_PROJECT_TYPE || 'miniGame').trim();

  validateProjectDir(projectPath);
  const { keyPath, cleanup } = prepareKeyFile();

  try {
    console.log(
      `[upload-wechat] Preparing ${projectType} upload for ${maskAppId(appid)} (version=${version}, robot=${robot}, path=${projectPath})`
    );

    if (isDryRun) {
      console.log('[upload-wechat] --dry-run enabled; skipping remote WeChat CI upload.');
      return;
    }

    const project = new ci.Project({
      appid,
      type: projectType,
      projectPath,
      privateKeyPath: keyPath,
      ignores: ['node_modules/**/*'],
    });

    await ci.upload({
      project,
      version,
      desc,
      setting: {
        es6: true,
        es7: true,
        minify: true,
        autoPrefixWXSS: false,
      },
      robot,
    });

    console.log(`[upload-wechat] Upload succeeded for ${maskAppId(appid)} version ${version}.`);
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  // Never dump raw error objects that might contain privateKey fields.
  console.error(`[upload-wechat] Error: ${err?.message || 'Upload failed'}`);
  process.exitCode = 1;
});
