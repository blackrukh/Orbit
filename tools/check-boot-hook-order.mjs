/**
 * Prevent the boot-screen -> loaded-app React #310 regression.
 * App() renders once before the async Orbit snapshot arrives, and again after.
 * A hook below the boot-screen early return changes the hook count and crashes.
 * This small, dependency-free guard targets top-level App() hooks only; it does
 * not replace a complete react-hooks lint rule.
 */
import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'src/App.tsx';
const source = readFileSync(path, 'utf8');
const appStart = source.indexOf('export default function App() {');
if (appStart < 0) throw new Error(`Cannot locate App() in ${path}`);
const app = source.slice(appStart);
const earlyReturn = app.indexOf('\n  if (!data) return ');
if (earlyReturn < 0) throw new Error('Boot-screen early return not found; update the hook-order guard.');
// At two-space indentation, a use* call is directly inside App(), not inside
// an event handler or nested component. It must precede the boot early return.
const afterReturn = app.slice(earlyReturn);
const hook = /^  (?:(?:const|let)\s+[\w$]+\s*=\s*)?(use[A-Z][\w$]*)\s*\(/m.exec(afterReturn);
if (hook) {
  const line = source.slice(0, appStart + earlyReturn + hook.index).split('\n').length;
  throw new Error(`${path}:${line}: ${hook[1]}() is after the boot-screen early return. Move it above to keep React hook order stable (React #310).`);
}
console.log('React boot-screen hook-order guard: passed');
