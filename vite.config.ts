import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Emits sw.js from src/pwa/sw.template.js, with the list of built files to precache and a version
 * derived from their content (so any change produces a new cache and an update prompt).
 */
function serviceWorker(): Plugin {
  return {
    name: 'tower-companion-service-worker',
    apply: 'build',
    enforce: 'post', // after Vite has emitted index.html
    generateBundle(_options, bundle) {
      const files = new Map<string, string | Uint8Array>();
      for (const [name, item] of Object.entries(bundle)) files.set(name, item.type === 'chunk' ? item.code : item.source);
      for (const name of readdirSync('public', { recursive: true, encoding: 'utf8' })) {
        if (/\.[a-z0-9]+$/i.test(name)) files.set(name.replaceAll('\\', '/'), readFileSync(`public/${name}`));
      }
      const names = [...files.keys()].sort((a, b) => a.localeCompare(b, 'en'));
      const hash = createHash('sha256');
      for (const name of names) hash.update(name).update(files.get(name)!);
      // the install-dialog screenshots are only fetched by the browser's install UI, so they are not precached
      const precache = ['./', ...names.filter((n) => !n.startsWith('screenshots/')).map((n) => `./${n}`)];
      const source = readFileSync('src/pwa/sw.template.js', 'utf8')
        .replace("const VERSION = '__VERSION__';", `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
        .replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify(precache, null, 2)};`);
      if (source.includes('__VERSION__') || source.includes('__PRECACHE__')) throw new Error('service worker placeholders were not replaced');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // relative URLs, so the build works from any path (a sub-folder, a LAN host, a static host)
  base: './',
  plugins: [serviceWorker()],
  test: { include: ['test/**/*.test.ts'] },
});
