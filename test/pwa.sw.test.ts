import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const SCOPE = 'https://example.test/app/';
const PRECACHE = ['./', './index.html', './assets/app.js', './assets/app.css'];

type Listener = (event: any) => void;

/** Runs the service worker template against fake browser APIs. */
function loadWorker(opts: { online?: boolean; existingCaches?: string[] } = {}) {
  const source = readFileSync('src/pwa/sw.template.js', 'utf8')
    .replace("const VERSION = '__VERSION__';", "const VERSION = 'v2';")
    .replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify(PRECACHE)};`);

  const listeners = new Map<string, Listener>();
  const stores = new Map<string, Map<string, Response>>();
  /** the Origin request header each cached response was fetched with, for Vary matching */
  const fetchedWithOrigin = new Map<Response, string | undefined>();
  for (const name of opts.existingCaches ?? []) stores.set(name, new Map());
  const network = { online: opts.online ?? true, requests: [] as string[] };
  const absolute = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, SCOPE).href;

  const fakeFetch = async (r: any) => {
    network.requests.push(absolute(r));
    if (!network.online) throw new TypeError('offline');
    const response = new Response(`body of ${absolute(r)}`, { status: 200, headers: { vary: 'Origin' } });
    fetchedWithOrigin.set(response, typeof r === 'string' ? undefined : r.headers?.origin);
    Object.defineProperty(response, 'type', { value: 'basic' }); // what a same-origin fetch returns
    return response;
  };
  const cacheFor = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      addAll: async (urls: string[]) => {
        for (const u of urls) store.set(absolute(u), await fakeFetch(u));
      },
      match: async (r: any, options: { ignoreVary?: boolean } = {}) => {
        const hit = store.get(absolute(r));
        if (!hit) return undefined;
        // like a real cache: a response with "Vary: Origin" only matches a request with the same Origin
        const sameOrigin = fetchedWithOrigin.get(hit) === (typeof r === 'string' ? undefined : r.headers?.origin);
        return options.ignoreVary || sameOrigin ? hit.clone() : undefined;
      },
      put: async (r: any, response: Response) => void store.set(absolute(r), response),
    };
  };

  let skipped = false;
  let claimed = false;
  const context: any = {
    URL, Response, TypeError,
    fetch: fakeFetch,
    caches: {
      open: async (name: string) => cacheFor(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
    self: {
      location: new URL(SCOPE + 'sw.js'),
      registration: { scope: SCOPE },
      clients: { claim: async () => void (claimed = true) },
      skipWaiting: () => void (skipped = true),
      addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    },
  };
  vm.runInNewContext(source, context);

  /** Dispatch an event and wait for whatever it passed to waitUntil / respondWith. */
  async function dispatch(type: string, event: any = {}): Promise<{ responded: boolean; response?: Response }> {
    let pending: Promise<any> | undefined;
    let responded = false;
    const e = { ...event, waitUntil: (p: Promise<any>) => (pending = p), respondWith: (p: Promise<any>) => { responded = true; pending = p; } };
    listeners.get(type)!(e);
    const value = await pending;
    return { responded, response: responded ? value : undefined };
  }
  return { dispatch, stores, network, state: { get skipped() { return skipped; }, get claimed() { return claimed; } } };
}

const get = (path: string, mode = 'cors') => ({ url: SCOPE + path, method: 'GET', mode });

describe('service worker', () => {
  it('precaches the app shell on install', async () => {
    const sw = loadWorker();
    await sw.dispatch('install');
    const cached = [...sw.stores.get('tower-companion-v2')!.keys()];
    const byName = (a: string, b: string) => a.localeCompare(b, 'en');
    expect(cached.sort(byName)).toEqual(['app/', 'app/assets/app.css', 'app/assets/app.js', 'app/index.html'].map((p) => 'https://example.test/' + p).sort(byName));
  });

  it('removes older Tower Companion caches (and only those) on activate, then takes control', async () => {
    const sw = loadWorker({ existingCaches: ['tower-companion-v1', 'tower-companion-v2', 'someone-elses-cache'] });
    await sw.dispatch('activate');
    expect([...sw.stores.keys()].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(['someone-elses-cache', 'tower-companion-v2']);
    expect(sw.state.claimed).toBe(true);
  });

  it('only activates a waiting version when the page asks', async () => {
    const sw = loadWorker();
    await sw.dispatch('install');
    expect(sw.state.skipped).toBe(false); // no automatic skipWaiting: updates wait for the player
    await sw.dispatch('message', { data: 'skip-waiting', origin: 'https://example.test' });
    expect(sw.state.skipped).toBe(true);
  });

  it('ignores update messages that do not come from its own origin', async () => {
    const sw = loadWorker();
    await sw.dispatch('message', { data: 'skip-waiting', origin: 'https://elsewhere.test' });
    await sw.dispatch('message', { data: 'skip-waiting', origin: '' });
    expect(sw.state.skipped).toBe(false);
    await sw.dispatch('message', { data: 'something else', origin: 'https://example.test' });
    expect(sw.state.skipped).toBe(false);
  });

  it('serves cached files without touching the network', async () => {
    const sw = loadWorker();
    await sw.dispatch('install');
    sw.network.requests.length = 0;
    const r = await sw.dispatch('fetch', { request: get('assets/app.js') });
    expect(await r.response!.text()).toBe('body of https://example.test/app/assets/app.js');
    expect(sw.network.requests).toEqual([]);
  });

  it('serves precached files even when the request carries an Origin header the precache request lacked', async () => {
    // e.g. a crossorigin stylesheet; the server sends "Vary: Origin" and a strict cache match would miss
    const sw = loadWorker();
    await sw.dispatch('install');
    sw.network.online = false;
    const request = { ...get('assets/app.css'), headers: { origin: 'https://example.test' } };
    const r = await sw.dispatch('fetch', { request });
    expect(r.response!.type).not.toBe('error');
    expect(await r.response!.text()).toBe('body of https://example.test/app/assets/app.css');
  });

  it('answers any navigation with the cached shell, even offline', async () => {
    const sw = loadWorker();
    await sw.dispatch('install');
    sw.network.online = false;
    for (const path of ['', 'index.html', 'some/deep/link?x=1']) {
      const r = await sw.dispatch('fetch', { request: get(path, 'navigate') });
      expect(await r.response!.text()).toBe('body of https://example.test/app/index.html');
    }
  });

  it('fetches and remembers other same-origin files, and fails cleanly when offline', async () => {
    const sw = loadWorker();
    await sw.dispatch('install');
    const first = await sw.dispatch('fetch', { request: get('assets/extra.js') });
    expect(first.response!.ok).toBe(true);
    sw.network.online = false;
    const again = await sw.dispatch('fetch', { request: get('assets/extra.js') });
    expect(await again.response!.text()).toBe('body of https://example.test/app/assets/extra.js');
    const missing = await sw.dispatch('fetch', { request: get('assets/never-seen.js') });
    expect(missing.response!.type).toBe('error');
  });

  it('leaves non-GET requests and other origins alone', async () => {
    const sw = loadWorker();
    expect((await sw.dispatch('fetch', { request: { ...get('x'), method: 'POST' } })).responded).toBe(false);
    expect((await sw.dispatch('fetch', { request: { url: 'https://elsewhere.test/a.js', method: 'GET', mode: 'cors' } })).responded).toBe(false);
  });
});
