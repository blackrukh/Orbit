/**
 * Real React render smoke test for the async loading -> main UI transition.
 * Unlike the static hook-order guard, this mounts App with ReactDOM and waits
 * for its snapshot to resolve. Run both desktop-like and preview flows in CI.
 */
import { JSDOM } from 'jsdom';

const mode = process.argv[2] ?? 'preview';
const isDesktopTest = mode.startsWith('desktop');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:1420',
  pretendToBeVisual: true,
});

for (const [name, value] of Object.entries({
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLButtonElement: dom.window.HTMLButtonElement,
  HTMLAnchorElement: dom.window.HTMLAnchorElement,
  Event: dom.window.Event,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  navigator: dom.window.navigator,
})) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
// jsdom intentionally does not implement this scrolling API.
dom.window.HTMLElement.prototype.scrollIntoView = function () {};

// Match the event internals installed by Tauri itself. `listen()` returns a
// cleanup function that calls this object before invoking plugin:event|unlisten.
// A desktop smoke test that mocks only `__TAURI_INTERNALS__` crashes during
// React StrictMode effect cleanup, even though the real desktop runtime does not.
const registeredEventIds = new Set<number>();
let nextEventId = 0;

const errors: string[] = [];
const priorError = console.error;
console.error = (...args: unknown[]) => {
  errors.push(args.map(String).join(' '));
  priorError(...args);
};

let sampleData: import('../src/types.ts').OrbitData;
if (isDesktopTest) {
  // The mock must be configured BEFORE importing api.ts; that module detects
  // desktop mode when it loads, just as it does inside the installed app.
  (dom.window as any).__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener: (_event: string, eventId: number) => {
      registeredEventIds.delete(eventId);
    },
  };
  (dom.window as any).__TAURI_INTERNALS__ = {
    invoke: async (command: string) => {
      switch (command) {
        case 'app_snapshot':
        case 'scan_library':
        case 'refresh_emulator_detection':
          return structuredClone(sampleData);
        case 'system_platform': return 'windows';
        case 'check_orbit_update': return { configured: false, available: false, currentVersion: '0.3.0', version: null, notes: null };
        case 'plugin:event|listen': {
          const id = ++nextEventId;
          registeredEventIds.add(id);
          return id;
        }
        case 'plugin:event|unlisten': return null;
        default: throw new Error(`Unmocked Tauri command: ${command}`);
      }
    },
    transformCallback: () => 1,
    unregisterCallback: () => {},
    metadata: { currentWindow: { label: 'main' } },
  };
}

const { previewData } = await import('../src/api.ts');
sampleData = structuredClone(previewData);
if (mode === 'desktop-setup') sampleData.setupCompleted = false;

// Import after window initialization so ReactDOM uses browser rendering.
const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: App } = await import('../src/App.tsx');
const { default: ErrorBoundary } = await import('../src/ErrorBoundary.tsx');
const host = dom.window.document.getElementById('root');
if (!host) throw new Error('Missing test root');
const root = createRoot(host);
root.render(React.createElement(React.StrictMode, null, React.createElement(ErrorBoundary, null, React.createElement(App))));

let loaded = false;
try {
  const deadline = Date.now() + 4500;
  while (Date.now() < deadline) {
    if (host.querySelector('.fatal-screen')) {
      throw new Error(`App entered error boundary: ${host.querySelector('.fatal-screen')?.textContent}`);
    }
    if (host.querySelector('.orbit-app')) { loaded = true; break; }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  if (!loaded) throw new Error(`Orbit UI did not mount after snapshot in ${mode} mode.`);
  // Allow effects scheduled after the first loaded paint to run as well.
  await new Promise(resolve => setTimeout(resolve, 150));
  if (host.querySelector('.fatal-screen')) {
    throw new Error(`App crashed after initial paint: ${host.querySelector('.fatal-screen')?.textContent}`);
  }
  if (errors.some(x => /rendered more hooks|rendered fewer hooks|error #310/i.test(x))) {
    throw new Error(`React hook-order error during ${mode} startup:\n${errors.join('\n')}`);
  }
  console.log(`Orbit ${mode} boot smoke test passed (boot screen -> interactive UI).`);
} finally {
  root.unmount();
  dom.window.close();
  console.error = priorError;
}
