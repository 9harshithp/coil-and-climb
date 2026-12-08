import { createTurnWatch, idleRollLabel } from './turn-watch.js';
import { FIGURES } from './figures.js';
import { BOARDS, FINISH, MODES, getBoard, slideStyle } from './rules.js';
import { newMatch, randomDie, dailyDie, dailyBoard, playTurn, selectChoice, botDecision } from './play.js';
import { connectBuilder } from './builder.js';
import { connectRooms } from './online.js';
import { animateToken, createBoard } from './board.js';
import { createDie, dieDuration } from './die.js';
import { stepDuration } from './figure-motion.js';
import { AUDIO_MIX, audioVisibility, effect, setAudioMix, setBiomeAudio, setSound } from './audio.js';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'board','sound','sound-text','rules','rules-open','setup','setup-open','setup-form','count','slots','camera',
  'mode-label','slide-label','spring-legend','hook-legend','party-legend','celebration','turn-count','turn-title','turn-hint','dice','roll',
  'roll-label','players-count','players','history','speed','game','fullscreen','choices','highlights','cup-status','cinematic','ambient','mode','map','figure-preview','figure-title','mode-help',
].map(id => [id, byId(id)]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let board,match,roomClient,customBoard;
let sound=false,fast=false,overhead=false,cinematic=true,nature=true,busy=false,remote=false;
let skipMoment=false;
const skip=()=>skipMoment||document.hidden||reducedMotion.matches;
const die=createDie(ui.dice,()=>rollAction());
let controller=new AbortController();
let draft=[],previewDraw,previewAngle=.24;
const playerType=(index,count)=>index?(count===2?'cpu':'human'):'human';
const cupBoards=['jungle','snow','lava'];
const today=()=>new Date().toISOString().slice(0,10);
const descriptions={
  classic:'Race to square 100 with classic rules.', chutes:'Chutes replace snakes.',
  switchback:'Spring tiles jump you three squares.', expedition:'One grappling hook per player can stop a slide.',
  party:'Swap places, split rolls, and take shortcuts.', cup:'Play all three boards and score points by position.',
  daily:'A solo shared UTC challenge scored by turns taken.',
};
const byModeOptions=Object.entries(MODES);
for(const [key,label] of byModeOptions) ui.mode.add(new Option(label,key));
for(const layout of Object.values(BOARDS)) ui.map.add(new Option(layout.name,layout.id));
const time=duration=>reducedMotion.matches?0:Math.round(duration*(fast?1.45:1));
const button=(title,callback,style='quiet')=>{
  const element=document.createElement('button');
  element.type='button';element.className=style;element.textContent=title;element.addEventListener('click',callback);
  return element;
};

function defaults(count) {
  return Array.from({length: count}, (_, index) => ({color: index, type: playerType(index, count)}));
}
function buildPlayers(config) {
  const humans = config.filter(player => player.type === 'human').length;
  let human = 0;
  let cpu = 0;
  return config.map(player => ({
    ...player,
    position: 0,
    name: player.type === 'cpu' ? `CPU ${++cpu}` : humans === 1 ? 'You' : `Player ${++human}`,
  }));
}
function displayName(player) {
  return player.name === 'You' ? 'Your' : `${player.name}’s`;
}
function addLog(message) {
  const item = document.createElement('li');
  item.textContent = message;
  ui.history.prepend(item);
  if (ui.history.children.length > 8) ui.history.lastElementChild.remove();
}
function hasControl() {
  return remote ? roomClient.room?.index===match.active : match.players[match.active].type!=='cpu';
}
function updateControls() {
  const player=match.players[match.active];
  ui.game.style.setProperty('--turn-color',FIGURES[player.color].hex);
  const isWon=match.phase==='won';
  const winner=match.players[match.winner];
  const control=hasControl();
  ui['turn-count'].textContent=`Turn ${String(isWon?match.turn-1:match.turn).padStart(2,'0')}`;
  ui['turn-title'].textContent=isWon ? (winner.name==='You'?'You win!':`${winner.name} wins!`) : `${displayName(player)} turn`;
  const awaySuffix=remote&&!control&&!isWon&&roomClient.room?.awayIn!=null?` · Bot in ${roomClient.room.awayIn}s`:'';
  ui['turn-hint'].hidden=!busy&&!match.pending&&control&&!isWon;
  ui['turn-hint'].textContent=busy ? 'Pieces in motion…' : match.pending?.choice.prompt ?? (isWon?'Reached square 100.':!control?`Waiting for the next roll.${awaySuffix}`:'Roll to get moving.');
  ui.speed.disabled=busy;
  byId('skip-moment').hidden=!busy||skipMoment||reducedMotion.matches;
  ui.roll.disabled=busy||(isWon ? remote : match.phase!=='ready'||!control);
  ui['roll-label'].textContent=busy?'Moving…':isWon?(remote?'Match complete':match.mode==='cup'&&match.round<2?'Next board':'Play again'):idleRollLabel(remote,control,match.pending);
  die.enable(!busy&&!isWon&&match.phase==='ready'&&control);
  ui.choices.hidden=busy||!match.pending||!control;
  ui.choices.replaceChildren(...(ui.choices.hidden?[]:match.pending.choice.options.map(option=>button(option.label,()=>choose(option.value)))));
  ui.highlights.hidden=!isWon;
  ui.highlights.replaceChildren(...(isWon?Object.entries(match.highlights).map(([key,event])=>button(({ladder:'Replay biggest climb',slide:'Replay worst slide',win:'Replay winning roll'})[key],()=>replay(event,key))):[]));
  ui['cup-status'].hidden=match.mode!=='cup'&&match.mode!=='daily';
  if(match.mode==='cup') {
    const high=Math.max(...match.scores);
    const leaders=match.players.filter((_,i)=>match.scores[i]===high).map(p=>p.name).join(', ');
    ui['cup-status'].textContent=(isWon&&match.round===2?`Cup result · ${leaders}`:`Board ${match.round+1} of 3`)+' · '+match.players.map((p,i)=>`${p.name} ${match.scores[i]} pts`).join(' · ');
  }
  if(match.mode==='daily') {
    let best=0;
    try {best=Number(localStorage.getItem('coil-daily:'+match.date));} catch {}
    ui['cup-status'].textContent=`${match.date} UTC · ${match.turn-1} rolls used`+(best?` · Device best ${best}`:'');
  }
  ui['players-count'].textContent=`${match.players.length} ${match.players.length===1?'player':'players'}`;
  ui.players.replaceChildren(...match.players.map((entry,index)=>{
    const item=document.createElement('li');item.className=`player${index===match.active?' active':''}`;
    if(index===match.active) item.setAttribute('aria-current','true');
    const figure=FIGURES[entry.color];
    item.style.setProperty('--piece',figure.hex);
    const icon=document.createElement('span');icon.className='player-icon';
    const text=document.createElement('div');
    const name=document.createElement('div');name.className='player-name';name.textContent=entry.name;
    const detail=document.createElement('span');detail.className='figure-name';
    const onlineSeat=remote&&roomClient.room?.seats[index];
    detail.textContent=figure.name+(entry.hook?' · Hook ready':'')+(entry.split?' · Split ready':'')+(onlineSeat?.away?' · Away':'');
    const progress=document.createElement('span');progress.className='player-progress';progress.setAttribute('aria-hidden','true');
    const bar=document.createElement('span');bar.style.width=`${entry.position}%`;progress.append(bar);
    text.append(name,detail,progress);
    const position=document.createElement('span');position.className='player-position';position.textContent=entry.position?`Square ${entry.position}`:'Start';
    item.append(icon,text,position);return item;
  }));
  board.active(match.active);
}
const turns=createTurnWatch({
  status() {
    if(remote||busy||!match||match.phase==='won'||document.querySelector('dialog[open]')) return 'paused';
    return hasControl()?'human':'cpu';
  },
  dispatch() {
    const turn=match.phase==='choice'?choose(botDecision(match)):roll(true);
    void turn.catch(reportTurnError);
  },
  recover(next) {
    controller.abort();controller=new AbortController();
    busy=false;match=next;
    die.set(next.pending?.value??next.last?.value??5);
    board.focus(0);
    for(const leg of next.last?.legs??[]) if(leg.kind==='slide') board.routePose(leg.landing,1);
    board.sync(next.players);
    addLog('Turn recovered.');
    updateControls();scheduleComputer();
    if(next.phase==='won') {
      recordDailyWin(next);
      if(!document.querySelector('dialog[open]')) openVictory();
    }
  },
});
function scheduleComputer() { turns.schedule(); }
function reportTurnError(error) { console.error('Turn presentation interrupted:',error); }
setInterval(()=>turns.check(),250);
function loadMatch(next,online=false) {
  controller.abort();controller=new AbortController();
  byId('victory').close();
  skipMoment=false;
  turns.suspend();
  turns.finish();
  busy=false;remote=online;match=next;
  const layout=getBoard(match.board);
  ui.game.dataset.biome=layout.theme;
  const log=ui.history.parentElement;
  log.open=false;
  ui.celebration.replaceChildren();
  ui['mode-label'].textContent=`${layout.name} · ${MODES[match.mode]}`;
  const style=slideStyle(layout,match.mode);
  ui['slide-label'].textContent=style==='chutes'?'Chute down':'Snake down';
  document.querySelector('.swatch.snake').classList.toggle('chute',style==='chutes');
  ui['spring-legend'].hidden=match.mode!=='switchback';
  if(ui['hook-legend']) ui['hook-legend'].hidden=!['expedition','cup','daily'].includes(match.mode);
  if(ui['party-legend']) ui['party-legend'].hidden=!['party','daily'].includes(match.mode);
  die.set(match.pending?.value??match.last?.value??5);
  ui.history.replaceChildren();addLog('Game started.');
  board.reset(match.mode,match.players,layout);
  setBiomeAudio(layout.theme,nature);
  updateControls();scheduleComputer();
}
function initialize(mode,config,layout=BOARDS.jungle,round=0,scores=[]) {
  const date=mode==='daily'?today():undefined;
  const players=mode==='daily'?[{type:'human',name:'You',color:config[0]?.color??0}]:buildPlayers(config);
  const selected=mode==='daily'?dailyBoard(date):mode==='cup'?BOARDS[cupBoards[round]]:layout;
  loadMatch(newMatch(mode,selected,players,date,round,scores));
}
async function animateDice(value,signal,tension=false) {
  turns.touch();
  const duration=time(dieDuration(fast));
  if(!duration) effect('roll');
  await die.roll(value,duration,signal,hit=>effect('roll',hit),{skip,tension});
}
function celebrate() {
  if (reducedMotion.matches) return;
  const confetti = document.createDocumentFragment();
  for (let index = 0; index < 35; index++) {
    const chip = document.createElement('i');
    chip.style.left = `${(index * 29) % 101}%`;
    chip.style.background = FIGURES[index % FIGURES.length].hex;
    chip.style.animationDelay = `${index % 7 * .055}s`;
    chip.style.setProperty('--drift', `${index % 2 ? 65 : -65}px`);
    confetti.append(chip);
  }
  ui.celebration.append(confetti);
}
function moveDescription(result,style) {
  return ({
    ladder:`Climbed a ladder to ${result.end}.`, slide:`Slid down a ${style==='chutes'?'chute':'snake'} to ${result.end}.`,
    spring:`Sprang to ${result.end}.`, shortcut:`Took a shortcut to ${result.end}.`, split:'Banked a split for the next roll.',
    swap:`Swapped to square ${result.end}.`, hook:`Used a grappling hook to stay on ${result.end}.`,
    overshoot:'An exact roll is needed to finish.',move:`Moved to square ${result.end}.`,win:'Reached square 100.',
  })[result.kind];
}
async function moveLeg(leg,index,style,signal,livePositions) {
  for(let square=leg.from+1;square<=leg.landing;square++) {
    turns.touch();
    const duration=stepDuration(fast,match.players[index].color);
    await animateToken(board,index,square-1,square,'move',time(duration),style,signal,{skip});
    if(signal.aborted)return;
  }
  if(leg.end!==leg.landing) {
    turns.touch();
    const dramatic=leg.kind==='slide'||leg.kind==='ladder';
    if(dramatic) board.focus(leg.end);
    effect(leg.kind);
    await animateToken(board,index,leg.landing,leg.end,leg.kind,time(leg.kind==='slide'?(fast?900:1580):leg.kind==='ladder'?(fast?410:675):480),style,signal,
      {camera:cinematic&&dramatic,skip,react:t=>{
        if(leg.kind!=='slide'&&leg.kind!=='ladder') return;
        match.players.forEach((_,other)=>{
          if(other!==index) board.pose(other,leg.kind==='slide'?'cheer':'sulk',t);
        });
      }});
    if(!signal.aborted&&dramatic) {
      board.emote?.(board.positionFor(leg.end,index).point,leg.kind==='slide'?'😢':'😄',time(fast?1050:1550));
      match.players.forEach((_,other)=>{
        if(other!==index&&livePositions) {
          board.emote?.(board.positionFor(livePositions[other],other).point,leg.kind==='slide'?'😄':'😢',time(fast?1050:1550));
        }
      });
      await playBeat(time(fast?350:750),signal,t=>{
        board.pose(index,leg.kind==='slide'?'sulk':'cheer',t);
        match.players.forEach((_,other)=>{
          if(other!==index) board.pose(other,leg.kind==='slide'?'cheer':'sulk',t);
        });
      });
      board.focus(0);
    }
  }
  if(signal.aborted)return;
  if(livePositions) livePositions[index]=leg.end;
  const rivals=livePositions?livePositions.map((pos,other)=>other!==index&&pos===leg.end&&leg.end>0&&leg.end<FINISH?other:-1).filter(other=>other>=0):[];
  if(rivals.length&&!skip()) {
    turns.touch();
    const myStart=board.positionFor(leg.end,index);
    const foeStart=board.positionFor(leg.end,rivals[0]);
    const me=myStart.point, foe=foeStart.point;
    const baseYaw=Math.atan2(foe[0]-me[0],foe[2]-me[2]);
    const mid=[(me[0]+foe[0])/2,.34,(me[2]+foe[2])/2];
    if(cinematic) board.focus(leg.end,.85);
    let nextSpark=.18, emoteStage=0;
    effect('clash');
    board.emote?.(mid,'⚔️',time(fast?900:1200));
    await playBeat(time(fast?1350:2600),signal,t=>{
      turns.touch();
      const engage=Math.sin(Math.PI*Math.min(1,t*1.12));
      const jostle=Math.sin(t*Math.PI*6)*.10*engage;
      const push=Math.sin(t*Math.PI*8)*.09*engage;
      const close=.58*engage;
      const myPt=[me[0]+(mid[0]-me[0])*close+jostle-push,me[1],me[2]+(mid[2]-me[2])*close];
      board.token(index,myPt,myStart.scale);
      board.pose(index,'fight',t,baseYaw+jostle*1.4);
      rivals.forEach((other,slotIndex)=>{
        const start=board.positionFor(leg.end,other);
        const pt=start.point;
        const spread=rivals.length>1?(slotIndex-(rivals.length-1)/2)*.22:0;
        const foePt=[pt[0]+(mid[0]-pt[0])*close-jostle+push+spread,pt[1],pt[2]+(mid[2]-pt[2])*close+spread];
        board.token(other,foePt,start.scale);
        board.pose(other,'fight',t,Math.atan2(myPt[0]-foePt[0],myPt[2]-foePt[2]));
      });
      if(emoteStage===0&&t>=.34) {
        emoteStage=1;
        board.emote?.(mid,'💥',time(fast?800:1100));
      } else if(emoteStage===1&&t>=.68) {
        emoteStage=2;
        board.emote?.(mid,'🥊',time(fast?750:1000));
      }
      if(t>=nextSpark&&t<.9) {
        board.spray(mid,'#ffd87a',8);
        effect('clash');
        nextSpark+=.24;
      }
    });
    if(!signal.aborted) {
      board.focus(0);
      board.sync(livePositions.map((position,slot)=>({...match.players[slot],position})));
    }
  }
}
function playBeat(duration,signal,draw) {
  if(skip()||signal.aborted||!duration) return Promise.resolve();
  const started=performance.now();
  return new Promise(resolve=>{
    function frame(now) {
      if(signal.aborted) {resolve();return;}
      const t=skip()?1:Math.min(1,(now-started)/duration);
      draw(t);
      if(t<1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
async function victory(index,signal) {
  turns.touch();
  const throne=board.positionFor(FINISH,index);
  const tx=throne.point[0], ty=throne.point[1], tz=throne.point[2];
  const losers=match.players.map((player,other)=>({
    other,
    start:board.positionFor(player.position,other),
    ring:[tx+.42*Math.cos(other*1.7),ty,tz+.42*Math.sin(other*1.7)],
  })).filter(item=>item.other!==index);
  const target=losers[0]?.ring??[tx+.42,ty,tz+.25];
  const kickYaw=Math.atan2(target[0]-tx,target[2]-tz);
  if(cinematic) board.focus(FINISH,.85);
  let kicked=false, crowned=false;
  await playBeat(time(fast?1350:2400),signal,t=>{
    turns.touch();
    if(t<.38) {
      const p=t/.38;
      board.token(index,[tx-.26*(1-p),ty,tz+.20*(1-p)],throne.scale);
      board.pose(index,'kick',p,kickYaw);
      for(const {other,start,ring} of losers) {
        board.token(other,ring,start.scale);
        board.pose(other,'idle',p,Math.atan2(tx-ring[0],tz-ring[2]));
      }
    } else if(t<.74) {
      if(!kicked) {
        kicked=true;
        effect('clash');
        board.spray([tx,.36,tz],'#ffd87a',18);
        board.emote?.(throne.point,'💥',time(fast?800:1100));
        for(const {other,ring} of losers) board.emote?.(ring,'😵',time(fast?900:1300));
      }
      const p=(t-.38)/.36;
      board.token(index,[tx,ty,tz],throne.scale);
      board.pose(index,'win',p,0);
      for(const {other,start,ring} of losers) {
        const dx=ring[0]-tx||.4, dz=ring[2]-tz||.2;
        const len=Math.hypot(dx,dz)||1;
        const fly=[ring[0]+(dx/len)*1.65*p,ty+Math.sin(Math.PI*p)*.65,ring[2]+(dz/len)*1.65*p];
        board.token(other,fly,start.scale);
        board.pose(other,'knocked',p,Math.atan2(tx-ring[0],tz-ring[2]));
      }
    } else {
      if(!crowned) {
        crowned=true;
        board.spray([tx,.45,tz],'#ffe598',20);
        board.emote?.(throne.point,'👑',time(fast?1100:1500));
      }
      const p=(t-.74)/.26;
      board.token(index,[tx,ty,tz],throne.scale);
      board.pose(index,'win',p**1.2,0);
      for(const {other,start,ring} of losers) {
        const dx=ring[0]-tx||.4, dz=ring[2]-tz||.2;
        const len=Math.hypot(dx,dz)||1;
        board.token(other,[ring[0]+(dx/len)*1.65,ty,ring[2]+(dz/len)*1.65],start.scale);
        board.pose(other,'sulk',p);
      }
    }
  });
  if(!signal.aborted) {
    board.focus(0);
    board.sync(match.players);
  }
}
function recordStats(state) {
  let stats={played:0,wins:0};
  try { stats=JSON.parse(localStorage.getItem('coil-stats'))||stats; } catch {}
  stats.played=(stats.played||0)+1;
  const winner=state.players[state.winner];
  if(remote ? state.winner===roomClient.room?.index : winner?.type==='human') stats.wins=(stats.wins||0)+1;
  try { localStorage.setItem('coil-stats',JSON.stringify(stats)); } catch {}
  return stats;
}
async function syncDailyLeaderboard(state,boardNode) {
  boardNode.hidden=true;
  if(state.mode!=='daily'||document.documentElement.dataset.online==='off') return;
  const rolls=state.turn-1;
  const name=(state.players[0]?.name==='You'?'Explorer':state.players[0]?.name)||'Explorer';
  const apiBase=document.documentElement.dataset.api||'';
  try {
    const res=await fetch(apiBase+'/api/daily',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({date:state.date,name,rolls})});
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.entries?.length) return;
    boardNode.textContent=`Daily Top ${Math.min(5,data.entries.length)} (${state.date}): `+data.entries.slice(0,5).map((e,i)=>`#${i+1} ${e.name} (${e.rolls})`).join(' · ');
    boardNode.hidden=false;
  } catch {}
}
function openVictory() {
  const dialog=byId('victory');
  const winner=match.players[match.winner];
  const stats=recordStats(match);
  byId('victory-title').textContent=winner.name==='You'?'You win!':`${winner.name} wins!`;
  byId('victory-result').textContent=`Reached square 100 · ${match.turn-1} ${match.turn===2?'turn':'turns'} · Record: ${stats.wins}W / ${stats.played}G`;
  void syncDailyLeaderboard(match,byId('daily-board'));
  const again=byId('victory-again');
  again.hidden=remote&&!roomClient.room?.host;
  again.textContent=match.mode==='cup'&&match.round<2?'Next board':'Play again';
  dialog.showModal();
  board.figure(winner.color,byId('victory-figure'))(.34);
  if(!skipMoment) celebrate();
}
function recordDailyWin(state) {
  if(state.mode!=='daily') return;
  const key='coil-daily:'+state.date, rolls=state.turn-1;
  try {
    const prior=Number(localStorage.getItem(key));
    if(!prior||rolls<prior) localStorage.setItem(key,String(rolls));
  } catch {}
}
function transition(next,options) {
  const {signal}=controller;
  let stop;
  const aborted=new Promise(resolve=>{stop=resolve;});
  signal.addEventListener('abort',stop,{once:true});
  return Promise.race([presentTransition(next,options).catch(reportTurnError),aborted])
    .finally(()=>signal.removeEventListener('abort',stop));
}
async function presentTransition(next,{showDice=true,animate=true}={}) {
  const {signal}=controller;
  const previous=match;
  const event=next.last;
  skipMoment=false;
  if(next.pending) {
    turns.begin(next);busy=true;updateControls();
    if(showDice) {
      await animateDice(next.pending.value,signal);
    }
    if(signal.aborted)return;
    match=next;turns.finish();busy=false;updateControls();scheduleComputer();return;
  }
  if(event?.turn===previous.last?.turn||!event) {
    match=next;updateControls();scheduleComputer();return;
  }
  const style=slideStyle(previous.board,previous.mode);
  const near=event.legs.some(leg=>leg.kind==='overshoot'&&leg.from>=94);
  const tension=near||next.phase==='won';
  turns.begin(next);busy=true;updateControls();
  if(showDice&&animate) {
    await animateDice(event.value,signal,tension);
  }
  if(signal.aborted)return;
  if(animate) {
    const name=previous.players[event.index].name;
    addLog(`${name==='You'?'You':name} rolled a ${event.value}.`);
    if(tension) {
      effect('tension');
      const square=near?previous.players[event.index].position:FINISH;
      board.focus(square);
      await playBeat(fast?160:340,signal,t=>{
        if(near) board.pose(event.index,'sulk',t);
      });
      if(signal.aborted)return;
      board.focus(0);
    }
    const livePositions=previous.players.map(player=>player.position);
    for(const leg of event.legs) {
      await moveLeg(leg,event.index,style,signal,livePositions);
      if(signal.aborted)return;
      addLog(moveDescription(leg,style));
    }
  } else {
    die.set(event.value);
  }
  board.sync(next.players);
  match=next;
  if(next.phase==='won') {
    recordDailyWin(next);
    if(animate) { effect('win');await victory(next.winner,signal); }
  } else if(event.value===6) addLog('A six earns a bonus roll.');
  if(signal.aborted)return;
  turns.finish();busy=false;updateControls();scheduleComputer();
  if(animate&&next.phase==='won') openVictory();
}
async function roll(computer=false) {
  if(busy||match.phase!=='ready'||document.querySelector('dialog[open]')||hasControl()===computer)return;
  if(remote){await roomClient.roll();return;}
  const value=match.mode==='daily'?dailyDie(match.date,match.turn-1):randomDie();
  await transition(playTurn(match,value));
}
async function choose(value) {
  if(busy||match.phase!=='choice')return;
  if(remote){if(hasControl())await roomClient.choice(value);return;}
  const next=selectChoice(match,value);
  if(next) await transition(next,{showDice:false});
}
async function replay(event,kind) {
  if(busy)return;
  const {signal}=controller;
  const legs=kind==='win'?(event.legs??[event.leg]):[{...event.leg,from:event.leg.landing}];
  turns.begin(match);skipMoment=false;busy=true;updateControls();
  board.active(event.index);board.relocate(event.index,legs[0].from);
  addLog(`Replay · ${kind==='ladder'?'biggest climb':kind==='slide'?'worst slide':'winning roll'} · rolled ${event.value}`);
  await animateDice(event.value,signal);
  for(const leg of legs) {
    if(signal.aborted)return;
    await moveLeg(leg,event.index,slideStyle(match.board,match.mode),signal);
  }
  if(!signal.aborted&&kind==='win') await victory(event.index,signal);
  if(signal.aborted)return;
  board.sync(match.players);
  turns.finish();busy=false;updateControls();
}
function selectField(label, choices, selected, onChange) {
  const element = document.createElement('select');
  element.setAttribute('aria-label', label);
  for (const [value, text] of choices) element.add(new Option(text, value));
  element.value = selected;
  element.addEventListener('change', () => onChange(element.value));
  return element;
}
function renderSlots() {
  const active = draft.slice(0, ui.mode.value==='daily'?1:Number(ui.count.value));
  ui.slots.replaceChildren(...active.map((player, index) => {
    const row = document.createElement('div');
    row.className = 'slot';
    const label = document.createElement('span');
    label.textContent = `Player ${index + 1}`;
    const type = selectField(`Player ${index + 1} type`, [['human','Human'], ['cpu','Computer']], player.type, value => { player.type = value; });
    const color = selectField(`Player ${index + 1} figure`, FIGURES.map((entry, i) => [i, entry.name]), player.color, value => {
      const next = Number(value);
      const existing = draft.find(entry => entry.color === next);
      if (existing) existing.color = player.color;
      player.color = next;
      showFigure(next);
      ui.slots.querySelectorAll('.slot select:last-child').forEach((field, i) => { field.value = draft[i].color; });
    });
    color.addEventListener('focus',()=>showFigure(player.color));
    label.addEventListener('click',()=>showFigure(player.color));
    if(ui.mode.value==='daily') type.disabled=true;
    row.append(label,type,color);
    return row;
  }));
}
let previewColor;
function showFigure(color) {
  if(previewColor===color&&previewDraw) return;
  previewColor=color;previewAngle=.24;
  previewDraw=board.figure(color,ui['figure-preview']);
  ui['figure-title'].textContent=FIGURES[color].name;
  previewDraw(previewAngle);
}
function updateSetup() {
  const mode=ui.mode.value;
  ui.map.disabled=mode==='daily'||mode==='cup';
  ui.count.disabled=mode==='daily';
  ui['mode-help'].textContent=descriptions[mode];
  renderSlots();
}
function openSetup() {
  if(roomClient.room){roomClient.open();return;}
  const existing=match.players.map(({color,type})=>({color,type}));
  const remaining=FIGURES.map((_,index)=>index).filter(color=>!existing.some(player=>player.color===color));
  draft=[...existing,...remaining.map(color=>({color,type:'human'}))];
  ui.count.value=Math.max(2,existing.length);
  ui.mode.value=match.mode;
  ui.map.value=getBoard(match.board).id;
  updateSetup();
  turns.suspend();
  ui.setup.showModal();
  previewDraw=null;showFigure(draft[0].color);
}
let previewPointer;
const preview=ui['figure-preview'];
function rotatePreview(delta) {previewAngle+=delta;previewDraw?.(previewAngle);}
preview.addEventListener('pointerdown',event=>{previewPointer=event.clientX;preview.setPointerCapture(event.pointerId);});
preview.addEventListener('pointermove',event=>{
  if(previewPointer===undefined)return;
  rotatePreview((event.clientX-previewPointer)*.018);previewPointer=event.clientX;
});
preview.addEventListener('lostpointercapture',()=>{previewPointer=undefined;});
preview.addEventListener('keydown',event=>{
  if(!['ArrowRight','ArrowLeft'].includes(event.key))return;
  event.preventDefault();rotatePreview(event.key==='ArrowRight'?.42:-.42);
});
byId('preview-left').addEventListener('click',()=>rotatePreview(-.42));
byId('preview-right').addEventListener('click',()=>rotatePreview(.42));

ui['setup-open'].addEventListener('click',openSetup);
ui['rules-open'].addEventListener('click',()=>{
  turns.suspend();ui.rules.showModal();
});
const openBuilder=connectBuilder(layout=>{
  customBoard=layout;
  [...ui.map.options].filter(option=>option.value==='custom').forEach(option=>option.remove());
  ui.map.add(new Option(layout.name,'custom'));
  const roomCodeInput=byId('room-board-code');
  if(roomCodeInput) {
    const packed=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(layout)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    roomCodeInput.value=packed;
  }
  openSetup();ui.map.value='custom';
  if(Object.keys(layout.specials).length) ui.mode.value='party';
  else if(layout.springs.length) ui.mode.value='switchback';
  else if(ui.mode.value==='cup'||ui.mode.value==='daily') ui.mode.value='classic';
  updateSetup();
});
byId('builder-open').addEventListener('click',()=>{
  if(roomClient.room){roomClient.open();return;}
  turns.suspend();openBuilder();
});
const credits=byId('credits');
const audioSettings=byId('audio-settings');
byId('audio-settings-open').addEventListener('click',()=>audioSettings.showModal());
for(const [channel,level] of Object.entries(AUDIO_MIX)) {
  const slider=byId('level-'+channel);
  let value=level;
  try {
    const saved=localStorage.getItem('coil-audio-'+channel);
    if(saved!==null&&Number.isFinite(Number(saved))) value=Math.max(0,Math.min(1,Number(saved)));
  } catch {}
  slider.value=value*100;
  setAudioMix(channel,value);
  slider.addEventListener('input',()=>{
    const next=Number(slider.value)/100;
    setAudioMix(channel,next);
    try {localStorage.setItem('coil-audio-'+channel,String(next));} catch {}
  });
}
document.addEventListener('visibilitychange',()=>audioVisibility(document.hidden));
byId('credits-open').addEventListener('click',event=>{
  event.preventDefault();
  credits.showModal();
});
for(const dialog of [ui.setup,ui.rules,byId('builder'),byId('online'),byId('victory'),credits,audioSettings]) {
  dialog.querySelectorAll('[data-close]').forEach(control=>control.addEventListener('click',()=>dialog.close()));
  dialog.addEventListener('close',scheduleComputer);
}
ui.setup.addEventListener('close',()=>{previewDraw=null;preview.replaceChildren();});
ui.count.addEventListener('change',renderSlots);
ui.mode.addEventListener('change',updateSetup);
ui['setup-form'].addEventListener('submit',event=>{
  event.preventDefault();
  initialize(ui.mode.value,draft.slice(0,Number(ui.count.value)),ui.map.value==='custom'?customBoard:BOARDS[ui.map.value]);
  ui.setup.close();
});
function rollAction() {
  if(!match||ui.roll.disabled)return;
  if(match.phase==='won') {
    if(match.mode==='cup'&&match.round<2) initialize('cup',match.players,undefined,match.round+1,match.scores);
    else initialize(match.mode,match.players,getBoard(match.board));
  } else roll();
}
ui.roll.addEventListener('click', rollAction);
byId('skip-moment').addEventListener('click',()=>{
  skipMoment=true;
  byId('skip-moment').hidden=true;
  board.clearEmotes?.();
});
byId('victory-again').addEventListener('click',()=>{
  byId('victory').close();
  if(remote) { roomClient.rematch(); return; }
  rollAction();
});
byId('emote-bar')?.addEventListener('click',event=>{
  const btn=event.target.closest('[data-emote]');
  if(!btn||!match) return;
  const emoji=btn.dataset.emote;
  if(remote) { void roomClient.emote(emoji); return; }
  const idx=match.players[match.active]?.type==='human'?match.active:Math.max(0,match.players.findIndex(p=>p.type==='human'));
  const player=match.players[idx];
  if(player) board.emote?.(board.positionFor(player.position,idx).point,emoji,1400);
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.code !== 'Space' || event.repeat || document.querySelector('dialog[open]')
    || event.target.closest('button, input, select, a, textarea')) return;
  event.preventDefault();
  rollAction();
});
function updateCameraButton() {
  ui.camera.setAttribute('aria-pressed',String(overhead));
  ui.camera.innerHTML = `<span aria-hidden="true">▧</span> ${overhead ? '3D view' : 'Top view'}`;
}
ui.camera.addEventListener('click',() => {
  if (!board) return;
  overhead = !overhead;
  updateCameraButton();
  board.view(overhead);
});
ui.board.addEventListener('orbit',() => {
  overhead = false;
  updateCameraButton();
});
ui.fullscreen.hidden = !document.fullscreenEnabled;
ui.fullscreen.addEventListener('click',() => {
  const operation = document.fullscreenElement ? document.exitFullscreen() : ui.game.requestFullscreen();
  operation.catch(() => {});
});
document.addEventListener('fullscreenchange',() => {
  const isFull = Boolean(document.fullscreenElement);
  ui.fullscreen.setAttribute('aria-pressed',String(isFull));
  ui.fullscreen.setAttribute('aria-label',isFull ? 'Exit fullscreen' : 'Enter fullscreen');
});
ui.speed.addEventListener('click', () => {
  fast = !fast;
  ui.speed.textContent = fast ? 'Speed: Fast' : 'Speed: Normal';
  ui.speed.setAttribute('aria-pressed', String(fast));
  scheduleComputer();
});
ui.cinematic.addEventListener('click',()=>{
  cinematic=!cinematic;ui.cinematic.setAttribute('aria-pressed',String(cinematic));
});
ui.ambient.addEventListener('click',()=>{
  nature=!nature;ui.ambient.setAttribute('aria-pressed',String(nature));
  ui.ambient.textContent=nature?'Nature on':'Nature off';
  board.ambient(nature);setBiomeAudio(getBoard(match.board).theme,nature);
});
ui.sound.addEventListener('click', () => {
  sound = setSound(!sound);
  ui.sound.setAttribute('aria-pressed', String(sound));
  ui['sound-text'].textContent = sound ? 'Sound on' : 'Sound off';
});

ui.game.append(ui.setup,ui.rules,byId('builder'),byId('online'),byId('victory'),audioSettings);
let lastEmoteId='', lastTurnActive=-1;
roomClient=connectRooms({
  async onUpdate(room,previous) {
    if(!room.state) return;
    if(room.emote&&room.emote.id!==lastEmoteId) {
      lastEmoteId=room.emote.id;
      const p=room.state.players[room.emote.index];
      if(p) board.emote?.(board.positionFor(p.position,room.emote.index).point,room.emote.emoji,1400);
    }
    if(!previous?.state||!remote||(previous.state.phase==='won'&&room.state.phase==='ready'&&room.state.turn===1)) {
      const vic=byId('victory');
      if(vic?.open) vic.close();
      lastTurnActive=room.state.active;
      loadMatch(room.state,true);
    } else if(room.revision!==previous.revision) {
      await transition(room.state,{
        showDice:!previous.state.pending,
        animate:room.revision===previous.revision+1,
      });
      if(room.state.phase==='ready'&&room.state.active===room.index&&lastTurnActive!==room.state.active) effect('turn');
      lastTurnActive=room.state.active;
    } else if(!busy) updateControls();
  },
  onLeave(){if(remote)initialize('classic',defaults(2));else scheduleComputer();},
});
byId('online-open').addEventListener('click',()=>{turns.suspend();roomClient.open();});
ui.roll.disabled = true;
ui['setup-open'].disabled = true;
ui['rules-open'].disabled = true;
ui.speed.disabled = true;
const qualitySelect=byId('quality');
let quality=matchMedia('(max-width:720px)').matches?'low':'high';
try {
  const saved=localStorage.getItem('coil-quality');
  if(saved==='low'||saved==='high') quality=saved;
} catch {}
qualitySelect.value=quality;
await new Promise(resolve=>requestAnimationFrame(resolve));
board = await createBoard(ui.board,quality);
qualitySelect.addEventListener('change',()=>{
  board.quality(qualitySelect.value);
  try {localStorage.setItem('coil-quality',qualitySelect.value);} catch {}
});
initialize('classic', defaults(2));
ui['setup-open'].disabled = false;
ui['rules-open'].disabled = false;
ui.speed.disabled = false;
for(const hudBtn of [ui.camera,ui.ambient,ui.cinematic,ui.speed,ui.sound,ui.fullscreen,byId('zoom'),byId('skip-moment')]) {
  hudBtn?.addEventListener('click',()=>hudBtn.blur());
}
if(location.hash.startsWith('#board='))openBuilder();
if(document.documentElement.dataset.online!=='off') await roomClient.restore();
if(location.protocol.startsWith('http')&&'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
