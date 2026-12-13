/** Tiny original synth ambience. No copyrighted music or network assets.
 * Browser audio starts only after an actual user interaction. */
let context: AudioContext | null = null;
let musicBus: GainNode | null = null;
let effectsBus: GainNode | null = null;
let started = false;
const musicKey = 'orbit:ambient-music';
const effectsKey = 'orbit:ui-sounds';
export type AudioSettings={music:boolean;effects:boolean};
export const getAudioSettings=():AudioSettings=>({
  music:typeof localStorage==='undefined'||localStorage.getItem(musicKey)!=='off',
  effects:typeof localStorage==='undefined'||localStorage.getItem(effectsKey)!=='off'
});
export function setAudioSettings(next:AudioSettings){
  localStorage.setItem(musicKey,next.music?'on':'off');
  localStorage.setItem(effectsKey,next.effects?'on':'off');
  if(musicBus && context)musicBus.gain.setTargetAtTime(next.music?.19:0,context.currentTime,.25);
  if(effectsBus && context)effectsBus.gain.setTargetAtTime(next.effects?.12:0,context.currentTime,.12);
}
function activate(){
  if(typeof window==='undefined')return;
  try {
    context??=new AudioContext();
    void context.resume().catch(()=>{});
    if(started)return;
    started=true;
    const music=context.createGain();music.gain.value=getAudioSettings().music?.19:0;music.connect(context.destination);musicBus=music;
    const effects=context.createGain();effects.gain.value=getAudioSettings().effects?.12:0;effects.connect(context.destination);effectsBus=effects;
    // A slow, quiet original pad made of layered pure tones; its dynamics breathe.
    [130.81,155.56,196,293.66].forEach((hz,i)=>{
      const osc=context!.createOscillator(),gain=context!.createGain();
      osc.type='sine';osc.frequency.value=hz;gain.gain.value=i===3?.015:.025;
      const lfo=context!.createOscillator(),depth=context!.createGain();
      lfo.type='sine';lfo.frequency.value=.035+i*.006;depth.gain.value=.009;
      lfo.connect(depth);depth.connect(gain.gain);osc.connect(gain);gain.connect(music);
      osc.start();lfo.start();
    });
  } catch { /* optional audio must never interfere with navigation */ }
}
export function unlockOrbitAudio(){activate()}
let lastCue=0;
export function playOrbitCue(type:'move'|'select'|'back'='move'){
  if(!getAudioSettings().effects)return;
  activate();if(!context||!effectsBus||context.state!=='running')return;
  const now=context.currentTime;
  if(type==='move'&&now-lastCue<.06)return;
  lastCue=now;
  const osc=context.createOscillator(),gain=context.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(type==='back'?280:type==='select'?600:440,now);
  osc.frequency.exponentialRampToValueAtTime(type==='select'?820:570,now+.065);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.065,now+.006);
  gain.gain.exponentialRampToValueAtTime(.0001,now+.085);
  osc.connect(gain);gain.connect(effectsBus);osc.start(now);osc.stop(now+.095);
}
