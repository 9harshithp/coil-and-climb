export const AUDIO_MIX={music:.50,effects:.82,ambience:.55};
const THEMES={
  jungle:{music:'rainforest',ambience:'river'},
  snow:{music:'snow',ambience:'wind'},
  lava:{music:'volcanic',ambience:'fire'},
};
const EFFECTS={roll:'dice',footfall:'footstep',ladder:'ladder',slide:'snake',win:'win',tension:'footstep',spring:'ladder'};
let audio,master,bus,enabled=false,biome='jungle',nature=true;
let music,ambience,loopVersion=0;
const mix={...AUDIO_MIX};
const buffers=new Map();

function load(file) {
  if(!buffers.has(file)) {
    const task=fetch(new URL('./audio/'+file+'.mp3',import.meta.url))
      .then(response=>{
        if(!response.ok) throw new Error('Audio file unavailable: '+file);
        return response.arrayBuffer();
      })
      .then(bytes=>audio.decodeAudioData(bytes))
      .catch(error=>{buffers.delete(file);console.warn(error);return null;});
    buffers.set(file,task);
  }
  return buffers.get(file);
}

function startLoop(buffer,channel,volume) {
  const source=audio.createBufferSource();
  const gain=audio.createGain();
  source.buffer=buffer;
  source.loop=true;
  gain.gain.value=volume;
  source.connect(gain).connect(bus[channel]);
  source.start();
  return source;
}

function refreshLoops() {
  const version=++loopVersion;
  music?.stop();ambience?.stop();music=ambience=undefined;
  if(!audio||!enabled) return;
  const theme=THEMES[biome];
  void load(theme.music).then(buffer=>{
    if(buffer&&version===loopVersion) music=startLoop(buffer,'music',.78);
  });
  void load(theme.ambience).then(buffer=>{
    if(buffer&&version===loopVersion) ambience=startLoop(buffer,'ambience',.32);
  });
}

function startAudio() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio) return false;
  audio=new Audio();
  master=audio.createGain();
  master.connect(audio.destination);
  bus=Object.fromEntries(Object.entries(mix).map(([name,level])=>{
    const node=audio.createGain();
    node.gain.value=name==='ambience'&&!nature?0:level;
    node.connect(master);
    return [name,node];
  }));
  return true;
}

export function setSound(next) {
  if(next&&!audio&&!startAudio()) return false;
  enabled=next;
  if(audio) {
    master.gain.value=next?1:0;
    if(next&&!document.hidden) {
      void audio.resume().catch(()=>{});
      for(const file of new Set(Object.values(EFFECTS))) void load(file);
    } else void audio.suspend().catch(()=>{});
    refreshLoops();
  }
  return enabled;
}

export function setAudioMix(channel,value) {
  if(!Object.hasOwn(AUDIO_MIX,channel)) return;
  mix[channel]=Math.max(0,Math.min(1,Number.isFinite(value)?value:AUDIO_MIX[channel]));
  bus?.[channel].gain.setTargetAtTime(channel==='ambience'&&!nature?0:mix[channel],audio.currentTime,.045);
}

export function setBiomeAudio(theme,hasNature) {
  const next=Object.hasOwn(THEMES,theme)?theme:'jungle';
  const changed=next!==biome;
  biome=next;
  nature=hasNature;
  setAudioMix('ambience',mix.ambience);
  if(changed) refreshLoops();
}

export function audioVisibility(hidden) {
  if(!audio||!enabled) return;
  void (hidden?audio.suspend():audio.resume()).catch(()=>{});
}

export function effect(kind,detail=0) {
  if(!enabled||!audio||document.hidden) return;
  if(kind==='clash'||kind==='turn') {
    const now=audio.currentTime;
    const osc=audio.createOscillator();
    const gain=audio.createGain();
    if(kind==='clash') {
      osc.type='triangle';
      osc.frequency.setValueAtTime(190,now);
      osc.frequency.exponentialRampToValueAtTime(52,now+.13);
      gain.gain.setValueAtTime(.55,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+.14);
      osc.connect(gain).connect(bus.effects);
      osc.start(now);osc.stop(now+.15);
    } else {
      osc.type='sine';
      osc.frequency.setValueAtTime(587.33,now);
      osc.frequency.setValueAtTime(880,now+.08);
      gain.gain.setValueAtTime(.22,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+.24);
      osc.connect(gain).connect(bus.effects);
      osc.start(now);osc.stop(now+.25);
    }
    return;
  }
  const file=EFFECTS[kind];
  if(!file) return;
  const version=loopVersion;
  void load(file).then(buffer=>{
    if(!buffer||!enabled||document.hidden||version!==loopVersion) return;
    const source=audio.createBufferSource();
    const gain=audio.createGain();
    const now=audio.currentTime;
    source.buffer=buffer;
    gain.gain.value=kind==='roll'?.83-detail*.19:kind==='footfall'?.53:kind==='tension'?.44:.72;
    source.playbackRate.value=kind==='roll'?(1+detail*.16):kind==='tension'?.63:kind==='spring'?1.4:1;
    source.connect(gain).connect(bus.effects);
    source.start(now);
  });
}
