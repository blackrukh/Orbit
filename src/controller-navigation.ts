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
const scope=():HTMLElement=>document.querySelector<HTMLElement>('.modal-backdrop .modal') ??
  document.querySelector<HTMLElement>('.setup-overlay .setup-panel') ??
  document.querySelector<HTMLElement>('.orbit-app') ?? document.body;
const options=():HTMLElement[]=>[...scope().querySelectorAll<HTMLElement>(focusable)].filter(visible);
const selected=()=>document.activeElement instanceof HTMLElement?document.activeElement:null;
function markFocus(el:HTMLElement){
  document.querySelectorAll('.controller-focused').forEach(item=>item.classList.remove('controller-focused'));
  el.classList.add('controller-focused');
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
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
  if(active instanceof HTMLSelectElement && (dir==='left'||dir==='right')){
    const delta=dir==='right'?1:-1;
    active.selectedIndex=(active.selectedIndex+delta+active.options.length)%active.options.length;
    active.dispatchEvent(new Event('change',{bubbles:true}));return;
  }
  const r=active.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;
  const horizontal=dir==='left'||dir==='right';const sign=(dir==='left'||dir==='up')?-1:1;
  let best:HTMLElement|null=null, score=Infinity;
  for(const el of items){if(el===active)continue;const b=el.getBoundingClientRect();const dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
    const primary=(horizontal?dx:dy)*sign,secondary=Math.abs(horizontal?dy:dx);
    if(primary<3)continue;
    // Prefer movement in the requested axis, allowing diagonal jumps across rows.
    const weight=primary+secondary*1.6+Math.max(0,secondary-primary)*0.4;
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
  if(el instanceof HTMLSelectElement){navigate('right');return;}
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
        last.set(name,now);handler();
      }
    };
    const poll=(time:number)=>{
      const pad=[...(navigator.getGamepads?.() ?? [])].find((p):p is Gamepad=>Boolean(p&&p.connected))??null;
      if(connected!==(pad?.id??null)){connected=pad?.id??null;actionsRef.current.onController(connected);last.clear();}
      if(pad){
        const held=(i:number)=>Boolean(pad.buttons[i]?.pressed);
        const axisX=pad.axes[0]??0,axisY=pad.axes[1]??0;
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
