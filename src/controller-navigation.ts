/** Controller-first spatial navigation shared by setup, home, libraries and dialogs.
 * Uses the standard Gamepad API (including DualSense where exposed by WebView2/WebKit).
 * All actions target real focusable DOM controls: no separate, incomplete controller UI.
 */
import { useEffect, useRef } from 'react';

type Direction='up'|'down'|'left'|'right';
type NavigationActions={
  key:string;
  onBack:()=>void;
  onOptions:()=>void;
  onShoulder:(delta:number)=>void;
  onController:(name:string|null)=>void;
};
const focusable='button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]):not([disabled])';
const visible=(el:HTMLElement)=> {
  const box=el.getBoundingClientRect(), css=getComputedStyle(el);
  return box.width>2 && box.height>2 && css.visibility!=='hidden' && css.display!=='none' && !el.closest('[aria-hidden="true"]');
};
const scope=():HTMLElement=>document.querySelector<HTMLElement>('.cs-dropdown-panel') ??
  document.querySelector<HTMLElement>('.modal-backdrop .modal') ??
  document.querySelector<HTMLElement>('.cs-quick-backdrop .cs-quick-menu') ??
  document.querySelector<HTMLElement>('.setup-overlay .setup-panel') ??
  document.querySelector<HTMLElement>('.orbit-app') ?? document.body;
const options=():HTMLElement[]=>[...scope().querySelectorAll<HTMLElement>(focusable)].filter(visible);
// Right stick pans console shelves and scrolls native UI lists without requiring a mouse.
// When a modal is visible, its declared scroll region always gets priority.
function panViewport(x:number,y:number){
  const deadzone=0.22;
  const dx=Math.abs(x)>deadzone ? Math.sign(x)*(Math.abs(x)-deadzone)/(1-deadzone) : 0;
  const dy=Math.abs(y)>deadzone ? Math.sign(y)*(Math.abs(y)-deadzone)/(1-deadzone) : 0;
  if(!dx&&!dy)return;
  const region=scope();
  const active=selected();
  const target=(active?.closest<HTMLElement>('[data-controller-scroll]') ??
    region.querySelector<HTMLElement>('[data-controller-scroll="priority"]') ??
    region.querySelector<HTMLElement>('[data-controller-scroll]')) as HTMLElement | null;
  if(!target)return;
  const speed=23;
  target.scrollBy({left:dx*speed,top:dy*speed,behavior:'instant'});
}

const selected=()=>document.activeElement instanceof HTMLElement?document.activeElement:null;
function markFocus(el:HTMLElement){
  document.querySelectorAll('.controller-focused').forEach(item=>item.classList.remove('controller-focused'));
  el.classList.add('controller-focused');
  el.focus({preventScroll:true});
  // Never scroll the outer console page in response to controller focus.
  const region=el.closest<HTMLElement>('[data-controller-scroll]');
  if(region && region!==document.documentElement)el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}
function firstFocus(){
  const items=options();
  const preferred=items.find(el=>el.matches('[data-nav-default="true"]')) ??
    items.find(el=>el.matches('.home-platform-list>button,.controller-option,.console-chip,.setup-emulators button,.library-entry .game-click')) ??
    items[0];
  if (preferred)markFocus(preferred);
}
function navigate(dir:Direction) {
  const items=options();if(!items.length)return;
  const active=selected();
  if(!active || !items.includes(active)){firstFocus();return;}
  // Console-specific focus routes are explicit. A player entering Library
  // lands in its system list, and Right moves into the art rail without
  // unpredictable diagonal jumps across the page.
  if(dir==='down' && active.closest('.cs-nav') && document.querySelector('[data-console-page="library"]')) {
    const target=document.querySelector<HTMLElement>('.cs-sidebar .cs-active');
    if(target){markFocus(target);return;}
  }
  if(dir==='right' && active.closest('.cs-sidebar')) {
    const target=document.querySelector<HTMLElement>('.cs-case-row .cs-case.is-current, .cs-shelf-covers .cs-cover, .cs-shelf-empty');
    if(target){markFocus(target);return;}
  }
  if(dir==='left' && active.matches('.cs-case-row .cs-case') &&
      active===document.querySelector('.cs-case-row .cs-case:first-child')) {
    const target=document.querySelector<HTMLElement>('.cs-sidebar .cs-active');
    if(target){markFocus(target);return;}
  }
  // A closed dropdown must not silently rotate values when the player navigates.
  // Press A/Enter to open the native picker instead.

  // Keep left/right movements inside a console shelf where possible.
  const r=active.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;
  const horizontal=dir==='left'||dir==='right';const sign=(dir==='left'||dir==='up')?-1:1;
  let best:HTMLElement|null=null, score=Infinity;
  const activeLane=active.closest('[data-nav-lane]');
  for(const el of items){if(el===active)continue;const b=el.getBoundingClientRect();const dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
    const primary=(horizontal?dx:dy)*sign,secondary=Math.abs(horizontal?dy:dx);
    if(primary<3)continue;
    // Prefer movement in the requested axis, allowing diagonal jumps across rows.
    const lanePenalty=horizontal && activeLane && el.closest('[data-nav-lane]')!==activeLane ? 1500 : 0;
    const weight=primary+secondary*1.6+Math.max(0,secondary-primary)*0.4+lanePenalty;
    if(weight<score){score=weight;best=el;}
  }
  if(!best){
    // Wrap on lists when there is nothing in that direction.
    const sorted=items.slice().sort((a,b)=>{
      const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
      return horizontal?x.left-y.left:x.top-y.top;
    });
    best=sign>0?sorted[0]:sorted[sorted.length-1];
  }
  if(best) markFocus(best);
}
function activate(){
  const el=selected();
  if(!el || !options().includes(el)){firstFocus();return;}
  if(el instanceof HTMLInputElement && ['checkbox','radio'].includes(el.type)){el.click();return;}
  if(el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement){el.click();return;}
  if(el instanceof HTMLSelectElement){try {el.showPicker();} catch {el.focus();el.click();}return;}
  el.focus();
}
export function useControllerNavigation(actions:NavigationActions){
  const actionsRef=useRef(actions);actionsRef.current=actions;
  useEffect(()=>{
    const id=requestAnimationFrame(firstFocus);
    return()=>cancelAnimationFrame(id);
  },[actions.key]);
  useEffect(()=>{
    const keyboard=(e:KeyboardEvent)=>{
      if(!['Shift','Control','Alt','Meta'].includes(e.key)){
        document.documentElement.dataset.orbitInput='keyboard';
      }
      const tag=(e.target as HTMLElement)?.tagName;
      const editing=tag==='INPUT' || tag==='TEXTAREA';
      if((e.key==='Escape'||e.key==='Backspace')&&!editing){e.preventDefault();actionsRef.current.onBack();return;}
      const dir:Record<string,Direction>={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
      if(dir[e.key]&&!editing){e.preventDefault();navigate(dir[e.key]);return;}
      if(e.key==='F1'&&!editing){e.preventDefault();actionsRef.current.onOptions();}
    };
    window.addEventListener('keydown',keyboard);
    const onPointer=()=>{document.documentElement.dataset.orbitInput='pointer';};
    window.addEventListener('pointerdown',onPointer);
    let raf=0;let connected:string|null=null;const last=new Map<string,number>();
    const action=(name:string,held:boolean,now:number,repeat=false,handler=()=>{})=>{
      if(!held){last.delete(name);return;}
      const previous=last.get(name);
      if(previous===undefined || repeat && now-previous>190){
        document.documentElement.dataset.orbitInput='gamepad';
        window.dispatchEvent(new Event('orbit:user-action'));
        last.set(name,now);handler();
      }
    };
    const poll=(time:number)=>{
      const pad=[...(navigator.getGamepads?.() ?? [])].find((p):p is Gamepad=>Boolean(p&&p.connected))??null;
      if(connected!==(pad?.id??null)){connected=pad?.id??null;actionsRef.current.onController(connected);last.clear();}
      if(pad){
        const held=(i:number)=>Boolean(pad.buttons[i]?.pressed);
        const axisX=pad.axes[0]??0,axisY=pad.axes[1]??0;
        // Gamepad standard mapping: 2/3 are the right-stick axes on DualSense and Xbox.
        // Continuous analog scrolling works for approval dialogs and long setup lists.
        panViewport(pad.axes[2]??0,pad.axes[3]??0);
        action('up',held(12)||axisY<-0.55,time,true,()=>navigate('up'));
        action('down',held(13)||axisY>0.55,time,true,()=>navigate('down'));
        action('left',held(14)||axisX<-0.55,time,true,()=>navigate('left'));
        action('right',held(15)||axisX>0.55,time,true,()=>navigate('right'));
        action('confirm',held(0),time,false,activate);
        action('back',held(1),time,false,()=>actionsRef.current.onBack());
        action('options',held(9)||held(3),time,false,()=>actionsRef.current.onOptions());
        action('L1',held(4),time,false,()=>actionsRef.current.onShoulder(-1));
        action('R1',held(5),time,false,()=>actionsRef.current.onShoulder(1));
      }
      raf=requestAnimationFrame(poll);
    };
    raf=requestAnimationFrame(poll);
    const onFocus=(e:FocusEvent)=>{if(e.target instanceof HTMLElement && options().includes(e.target)){
      document.querySelectorAll('.controller-focused').forEach(el=>el.classList.remove('controller-focused'));
      e.target.classList.add('controller-focused');
    }};
    window.addEventListener('focusin',onFocus);
    return()=>{window.removeEventListener('keydown',keyboard);window.removeEventListener('pointerdown',onPointer);window.removeEventListener('focusin',onFocus);cancelAnimationFrame(raf);last.clear();};
  },[]);
}
