/** Fixed console navigation order, shared by real input handlers and tests. */
export const TOP_LEVEL_TABS = ['home','library','emulators','downloads','settings'] as const;
export const LIBRARY_CATEGORIES = ['All Games','PlayStation','Xbox','Nintendo','PC','Emulation','Favorites'] as const;
export function cycle<T extends string>(items:readonly T[],current:T,delta:number):T {
  if(!items.length)throw new Error('Cannot cycle an empty navigation list');
  const from=items.indexOf(current);
  const index=from<0?0:from;
  return items[(index+delta%items.length+items.length)%items.length];
}

/** Shoulder buttons always move between top-level tabs, never the library's
 * PlayStation/Xbox/Nintendo sidebar categories. */
export function nextTopTab(page:string, delta:number):typeof TOP_LEVEL_TABS[number] {
  const current=TOP_LEVEL_TABS.find(tab=>tab===page)??'home';
  return cycle(TOP_LEVEL_TABS,current,delta);
}
