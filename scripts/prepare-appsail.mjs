import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'appsail-dist');

const RUNTIME_DEPS = [
  '@google/genai',
  'dotenv',
  'express',
  'mammoth',
  'pdf-lib',
  'tsx',
];

const distSrc = path.join(ROOT, 'dist');
if (!fs.existsSync(distSrc)) {
  throw new Error('dist/ not found. Run "npm run build" before prepare-appsail.');
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// Copy compiled frontend and backend runtime TypeScript sources
fs.cpSync(distSrc, path.join(OUT_DIR, 'dist'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.ts'), path.join(OUT_DIR, 'server.ts'));
fs.cpSync(path.join(ROOT, 'src', 'server'), path.join(OUT_DIR, 'src', 'server'), {
  recursive: true,
});
fs.cpSync(path.join(ROOT, 'src', 'shared'), path.join(OUT_DIR, 'src', 'shared'), {
  recursive: true,
});

// Copy AppSail config targeting the staged folder root
const appConfigPath = path.join(ROOT, 'app-config.json');
if (fs.existsSync(appConfigPath)) {
  const cfg = JSON.parse(fs.readFileSync(appConfigPath, 'utf8'));
  cfg.build_path = '.';
  delete cfg.scripts;
  fs.writeFileSync(
    path.join(OUT_DIR, 'app-config.json'),
    `${JSON.stringify(cfg, null, 2)}\n`,
    'utf8'
  );
}

// Generate minimal package.json with only server runtime dependencies
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const serverDeps = {};
for (const dep of RUNTIME_DEPS) {
  if (rootPkg.dependencies?.[dep]) {
    serverDeps[dep] = rootPkg.dependencies[dep];
  } else if (rootPkg.devDependencies?.[dep]) {
    serverDeps[dep] = rootPkg.devDependencies[dep];
  }
}

const minimalPkg = {
  name: rootPkg.name || 'intellisummarize-ai',
  private: true,
  version: rootPkg.version || '1.0.0',
  type: 'module',
  scripts: {
    start: 'tsx server.ts --production',
  },
  dependencies: serverDeps,
};

fs.writeFileSync(
  path.join(OUT_DIR, 'package.json'),
  `${JSON.stringify(minimalPkg, null, 2)}\n`,
  'utf8'
);

console.log('Prepared minimal AppSail bundle in appsail-dist/');
