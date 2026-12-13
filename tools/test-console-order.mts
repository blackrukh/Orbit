import assert from 'node:assert/strict';
import { TOP_LEVEL_TABS, LIBRARY_CATEGORIES, cycle, nextTopTab } from '../src/console-navigation-order.ts';
for(const list of [TOP_LEVEL_TABS, LIBRARY_CATEGORIES]) {
  for(let i=0;i<list.length;i++) {
    assert.equal(cycle(list,list[i],1),list[(i+1)%list.length],'R1 skips an entry');
    assert.equal(cycle(list,list[i],-1),list[(i-1+list.length)%list.length],'L1 skips an entry');
    assert.equal(cycle(list,cycle(list,list[i],1),-1),list[i],'reversing direction lost selection');
  }
}
assert.deepEqual([...TOP_LEVEL_TABS],['home','library','emulators','downloads','settings']);
assert.deepEqual([...LIBRARY_CATEGORIES],['All Games','PlayStation','Xbox','Nintendo','PC','Emulation','Favorites']);
console.log('Console shoulder navigation order: passed');

for(const tab of TOP_LEVEL_TABS){
  assert.equal(nextTopTab(tab,1),cycle(TOP_LEVEL_TABS,tab,1));
  assert.equal(nextTopTab(tab,-1),cycle(TOP_LEVEL_TABS,tab,-1));
}
// Even when the Library has a selected console, shoulders navigate top tabs.
assert.equal(nextTopTab('library',1),'emulators');
assert.equal(nextTopTab('library',-1),'home');
