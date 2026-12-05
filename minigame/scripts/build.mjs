import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MINIGAME_ROOT = path.resolve(__dirname, '..');

const SRC_DIR = path.join(MINIGAME_ROOT, 'src');
const LEVELS_DIR = path.join(MINIGAME_ROOT, 'levels');
const SHELL_DIR = path.join(MINIGAME_ROOT, 'wechat-shell');
const DIST_WEB = path.join(MINIGAME_ROOT, 'dist', 'web');
const DIST_WECHAT = path.join(MINIGAME_ROOT, 'dist', 'wechat');

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(src, dest, transformFile = null) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  let count = 0;

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += await copyDir(srcPath, destPath, transformFile);
    } else if (entry.isFile()) {
      if (transformFile) {
        const content = await fs.readFile(srcPath, 'utf8');
        const out = transformFile(srcPath, content);
        await fs.writeFile(destPath, out, 'utf8');
      } else {
        await fs.copyFile(srcPath, destPath);
      }
      count++;
    }
  }
  return count;
}

/**
 * Lightweight, deterministic ESM -> CommonJS transform for WeChat Mini-Game runtime.
 * Supports named imports/exports across minigame/src/ with zero external bundlers.
 */
function transformEsmToCjs(filePath, source) {
  if (!filePath.endsWith('.js')) return source;

  const exportedNames = [];
  let code = source;

  // Convert named imports (single or multi-line)
  code = code.replace(
    /import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]\s*;?/g,
    (_m, specifiers, specPath) => {
      const normalized = specifiers
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\s+as\s+/g, ': ');
      return `const { ${normalized} } = require('${specPath}');`;
    }
  );

  // Convert default imports if any
  code = code.replace(
    /import\s+([A-Za-z_$][\w$]*)\s+from\s*['"]([^'"]+)['"]\s*;?/g,
    (_m, ident, specPath) => `const ${ident} = require('${specPath}');`
  );

  // Convert export declarations
  code = code.replace(
    /^export\s+(class|function|const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
    (_m, kind, name) => {
      exportedNames.push(name);
      return `${kind} ${name}`;
    }
  );

  if (exportedNames.length > 0) {
    const tail = exportedNames.map((n) => `exports.${n} = ${n};`).join('\n');
    code = `${code.trimEnd()}\n\n${tail}\n`;
  }

  return code;
}

async function buildWeb() {
  await fs.rm(DIST_WEB, { recursive: true, force: true });
  await fs.mkdir(DIST_WEB, { recursive: true });

  await fs.copyFile(path.join(MINIGAME_ROOT, 'index.html'), path.join(DIST_WEB, 'index.html'));
  const srcFiles = await copyDir(SRC_DIR, path.join(DIST_WEB, 'src'));
  let levelFiles = 0;
  if (await exists(LEVELS_DIR)) {
    levelFiles = await copyDir(LEVELS_DIR, path.join(DIST_WEB, 'levels'));
  }

  return { srcFiles, levelFiles };
}

async function buildWechat() {
  await fs.rm(DIST_WECHAT, { recursive: true, force: true });
  await fs.mkdir(DIST_WECHAT, { recursive: true });

  const shellFiles = await copyDir(SHELL_DIR, DIST_WECHAT);
  const srcFiles = await copyDir(SRC_DIR, path.join(DIST_WECHAT, 'src'), transformEsmToCjs);
  let levelFiles = 0;
  if (await exists(LEVELS_DIR)) {
    levelFiles = await copyDir(LEVELS_DIR, path.join(DIST_WECHAT, 'levels'));
  }

  // Inject WECHAT_APPID if provided in environment
  const envAppId = process.env.WECHAT_APPID;
  const projCfgPath = path.join(DIST_WECHAT, 'project.config.json');
  const projCfg = JSON.parse(await fs.readFile(projCfgPath, 'utf8'));
  if (envAppId && envAppId.startsWith('wx')) {
    projCfg.appid = envAppId;
    await fs.writeFile(projCfgPath, JSON.stringify(projCfg, null, 2) + '\n', 'utf8');
  }

  // Ensure Node/tools treat dist/wechat/*.js as CommonJS even though minigame/package.json is ESM
  await fs.writeFile(
    path.join(DIST_WECHAT, 'package.json'),
    JSON.stringify({ name: 'mortal-cultivation-wechat', private: true, type: 'commonjs' }, null, 2) + '\n',
    'utf8'
  );

  // Verify required WeChat shell files exist
  for (const required of ['game.js', 'game.json', 'project.config.json']) {
    const full = path.join(DIST_WECHAT, required);
    if (!(await exists(full))) {
      throw new Error(`Missing required WeChat build artifact: ${full}`);
    }
  }

  return { shellFiles, srcFiles, levelFiles };
}

async function main() {
  const started = Date.now();
  const web = await buildWeb();
  const wechat = await buildWechat();
  const elapsed = Date.now() - started;

  console.log(
    JSON.stringify(
      {
        ok: true,
        elapsedMs: elapsed,
        distWeb: { path: path.relative(MINIGAME_ROOT, DIST_WEB), ...web },
        distWechat: { path: path.relative(MINIGAME_ROOT, DIST_WECHAT), ...wechat },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('[minigame/build] FAILED:', err);
  process.exit(1);
});
