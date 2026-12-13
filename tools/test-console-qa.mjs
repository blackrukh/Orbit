import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read=(path)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
for(const path of ['src/App.tsx','src/ConsoleShell.tsx','src/controller-navigation.ts','src/orbit-audio.ts','src/types.ts']) {
  const file=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.equal(file.parseDiagnostics.length,0,`${path} contains a syntax error`);
}
const app=read('src/App.tsx');
const nav=read('src/controller-navigation.ts');
const shell=read('src/ConsoleShell.tsx');
const css=read('src/console-shell.css');
const rust=read('src-tauri/src/lib.rs');
assert.match(app,/setPage\(nextTopTab\(page,delta\)\)/,'shoulders must only switch top tabs');
assert.doesNotMatch(app,/cycle\(SHELL_CATEGORIES/,'library categories must not steal L1/R1');
assert.match(nav,/\.cs-dropdown-panel/,'opened popup must capture navigation scope');
assert.match(nav,/el\.showPicker\(\)/,'native dropdown should open on confirm');
assert.doesNotMatch(nav,/active\.selectedIndex=/,'D-pad must not silently cycle a closed native select');
assert.match(shell,/createPortal\(<div ref=\{panel\}/,'dropdown must escape clipped glass panels');
assert.match(shell,/role="listbox"/,'dropdown must show selectable options');
assert.match(shell,/cs-stats-sessions/,'statistics must have per-game session history');
assert.match(rust,/sessions\.push\(GameSession/,'game sessions must be recorded');
assert.match(rust,/orbit:\/\/game-session-finished/,'game session completion event must be emitted');
assert.match(app,/listen<string>\('orbit:\/\/game-session-finished'/,'stats must refresh after game exit');
assert.match(app,/if\(document\.querySelector\('\.cs-dropdown-panel'\)\)/,'controller Back must dismiss a dropdown first');
assert.match(rust,/auto_game_artwork/,'missing cover lookup command must be registered');
assert.match(css,/\.cs-screen\s*\{\s*overflow:hidden;/,'root console viewport must never scroll');
assert.match(css,/prefers-reduced-motion:reduce/,'motion accessibility must be supported');
console.log('Orbit UI QA contract checks: passed');
