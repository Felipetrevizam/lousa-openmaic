/**
 * Bundle the server into one file inside the plugin.
 *
 * Installing a plugin copies its folder and runs no build, so the file the
 * plugin starts must carry its dependencies and is committed. `test/bundle.test.ts`
 * fails when the committed copy no longer matches the source.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const outputDir = resolve(packageDir, '../../plugins/lousa/server');

/** The package.json that owns a bundled file, skipping nested marker files. */
function owner(file) {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    const path = join(dir, 'package.json');
    if (!existsSync(path)) continue;
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    if (manifest.name && manifest.version) return { dir, manifest };
  }
  throw new Error(`No package.json found for ${file}`);
}

/** Licenses of the third-party code in the bundle, which MIT and BSD require. */
function notices(inputs) {
  const packages = new Map();
  for (const input of Object.keys(inputs)) {
    const { dir, manifest } = owner(resolve(packageDir, input));
    if (manifest.name !== 'lousa-mcp') packages.set(manifest.name, { dir, manifest });
  }
  const sections = [...packages.values()]
    .sort((a, b) => (a.manifest.name < b.manifest.name ? -1 : 1))
    .map(({ dir, manifest }) => {
      const file = readdirSync(dir).find((name) => /^licen[cs]e/i.test(name));
      const text = file ? readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim() : '';
      return `${manifest.name} ${manifest.version} (${manifest.license})\n\n${text}`;
    });
  return `lousa-mcp.mjs includes the packages below.\n\n${sections.join(`\n\n${'-'.repeat(72)}\n\n`)}\n`;
}

export async function bundle() {
  const result = await build({
    absWorkingDir: packageDir,
    entryPoints: ['src/index.ts'],
    outfile: join(outputDir, 'lousa-mcp.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    minify: true,
    legalComments: 'none',
    metafile: true,
    write: false,
    // Bundled CommonJS dependencies still ask for Node's own modules.
    banner: {
      js: "import { createRequire as lousaRequire } from 'node:module';\nconst require = lousaRequire(import.meta.url);",
    },
  });
  return {
    'lousa-mcp.mjs': result.outputFiles[0].text,
    'THIRD-PARTY-NOTICES.txt': notices(result.metafile.inputs),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, text] of Object.entries(await bundle())) {
    writeFileSync(join(outputDir, name), text);
    console.log(`${name}: ${Math.round(text.length / 1024)} KB`);
  }
}
