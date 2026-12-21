import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a build script without types
import { bundle, outputDir } from '../scripts/bundle.mjs';

describe('the server bundled in the plugin', () => {
  it('matches the source: run `pnpm --filter lousa-mcp bundle` after a change', async () => {
    const files = (await bundle()) as Record<string, string>;
    for (const [name, text] of Object.entries(files)) {
      // Not `toBe`: a diff of the minified file would be unreadable.
      expect({ name, current: readFileSync(join(outputDir, name), 'utf8') === text }).toEqual({
        name,
        current: true,
      });
    }
  }, 30_000);
});
