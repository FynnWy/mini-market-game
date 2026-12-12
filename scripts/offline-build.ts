import { createHash } from 'node:crypto';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** Use the actual dist contents, including Vite chunks and files copied from public. */
export function offlineBuild(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'market-offline-build',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    async closeBundle() {
      if (!config.build.write) return;
      const output = resolve(config.root, config.build.outDir);
      const worker = await readFile(resolve(config.root, 'scripts/service-worker.js'), 'utf8');
      await copyFile(resolve(config.root, 'LICENSE'), join(output, 'LICENSE'));
      await writeFile(join(output, '.nojekyll'), '');
      const edition = ['ap4-test', 'ap4-bridge', 'ap4-layout9'].includes(config.mode)
        ? 'ap4'
        : config.mode === 'ap2-test'
          ? 'ap2'
          : config.mode === 'ap1-test'
            ? 'ap1'
            : 'flight';
      if (edition !== 'flight') {
        const path = join(output, 'manifest.webmanifest');
        const manifest = JSON.parse(await readFile(path, 'utf8'));
        manifest.id = `./?edition=${edition}`;
        if (edition === 'ap4')
          manifest.description = 'A compact supermarket with central receiving.';
        const label = edition.toUpperCase();
        manifest.name = `Mini Market · ${label} Playtest`;
        manifest.short_name = `Market ${label}`;
        await writeFile(path, JSON.stringify(manifest));
      }
      const assets = (
        await Promise.all(
          (await readdir(output, { recursive: true, withFileTypes: true }))
            .filter(
              (entry) =>
                entry.isFile() &&
                !entry.name.startsWith('.') &&
                !/\.(md|txt|map)$/i.test(entry.name) &&
                entry.name !== 'LICENSE' &&
                entry.name !== 'sw.js',
            )
            .map(async (entry) => {
              const path = join(entry.parentPath, entry.name);
              const asset = relative(output, path).split(sep).map(encodeURIComponent).join('/');
              const hash = createHash('sha256')
                .update(await readFile(path))
                .digest('base64');
              return [asset, `sha256-${hash}`] as const;
            }),
        )
      ).sort(([left], [right]) => left.localeCompare(right, 'en'));
      const manifest = JSON.stringify(assets);
      const version = createHash('sha256')
        .update(manifest)
        .update(worker)
        .digest('hex')
        .slice(0, 20);
      await writeFile(
        join(output, 'sw.js'),
        `self.marketBuild = ${JSON.stringify({ version, assets, edition })};\n${worker}`,
      );
    },
  };
}
