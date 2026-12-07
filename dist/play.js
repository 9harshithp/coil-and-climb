import { BOARDS, FINISH, getBoard, resolveRoll } from './rules.js';

export function randomDie() {
  const one=new Uint8Array(1);
  do crypto.getRandomValues(one); while(one[0]>=252);
  return one[0]%6+1;
}
export function dailyDie(date,step) {
  let hash=2166136261;
  for(const letter of date) hash=Math.imul(hash^letter.charCodeAt(0),16777619);
  let number=Math.imul(hash^(step+1),0x45d9f3b);
  number=Math.imul(number^(number>>>16),0x45d9f3b);
  return ((number^(number>>>16))>>>0)%6+1;
}
export function dailyBoard(date) {
  return Object.values(BOARDS)[Math.floor(Date.parse(date)/86400000)%3];
}
export function newMatch(mode,board,players,date,round=0,scores=[]) {
  return {
    mode,board,players:players.map(player=>({...player,position:0,hook:['daily','cup','expedition'].includes(mode),split:false})),
    date,round,scores:scores.length?scores:players.map(()=>0),turn:1,active:0,phase:'ready',
    highlights:{},pending:null,last:null,winner:null,
  };
}

function route(state,position,value) {
  const result=resolveRoll(position,value,state.mode,state.board);
  return {...result,from:position};
}
export function choicesFor(state,value,decision) {
  const player=state.players[state.active];
  if(state.mode==='party' && player.split && value>1 && decision.split===undefined) {
    return {key:'split',prompt:'Split this roll and activate the route at your first stop?',options:[
      {value:0,label:'Move full roll'},...Array.from({length:value-1},(_,i)=>({value:i+1,label:`${i+1} + ${value-i-1}`}))]};
  }
  const split=decision.split||0;
  const legs=split ? [route(state,player.position,split)] : [];
  if(legs[0]?.end!==100) legs.push(route(state,legs[0]?.end??player.position,value-split));
  const last=legs.at(-1);
  if(last.kind==='slide' && player.hook && decision.hook===undefined) {
    return {key:'hook',prompt:`Use your grappling hook to stay on square ${last.landing}?`,options:[
      {value:true,label:'Use grappling hook'},{value:false,label:'Save hook'}]};
  }
  const special=getBoard(state.board).specials[last.end];
  if(last.kind==='move' && (state.mode==='party' || (state.mode==='daily' && special==='shortcut'))) {
    if(special==='shortcut' && decision.shortcut===undefined) return {key:'shortcut',prompt:'Take the shortcut for four extra squares?',options:[{value:true,label:'Take shortcut +4'},{value:false,label:'Stay here'}]};
    if(special==='swap' && decision.swap===undefined) {
      const targets=state.players.flatMap((candidate,index)=>index===state.active || candidate.position===last.end ? [] : [{value:index,label:`Swap with ${candidate.name}`}]);
      if(targets.length) return {key:'swap',prompt:'Swap positions with another player?',options:[{value:-1,label:'Stay here'},...targets]};
    }
  }
  return null;
}

export function playTurn(previous,value,decision={}) {
  const choice=choicesFor(previous,value,decision);
  if(choice) return {...previous,pending:{value,decision,choice},phase:'choice'};
  const state=structuredClone(previous);
  const index=state.active;
  const player=state.players[index];
  const split=decision.split||0;
  const legs=split ? [route(state,player.position,split)] : [];
  if(legs[0]?.end!==FINISH) legs.push(route(state,legs[0]?.end??player.position,value-split));
  const last=legs.at(-1);
  const baseEnd=last.end;
  const event={index,value,legs,swap:null,turn:state.turn};
  state.pending=null;
  state.last=event;
  player.split=false;
  if(decision.hook===true && last.kind==='slide' && player.hook) {
    player.hook=false; last.end=last.landing; last.kind='hook';
  }
  if(last.kind==='move') {
    const special=getBoard(state.board).specials[baseEnd];
    if((state.mode==='daily'||state.mode==='party') && special==='shortcut' && decision.shortcut) {
      last.end=Math.min(FINISH,baseEnd+4); last.kind='shortcut';
    }
    if(state.mode==='party' && special==='split') { player.split=true; last.kind='split'; }
    if(state.mode==='party' && special==='swap' && decision.swap>=0) {
      const other=state.players[decision.swap];
      last.end=other.position; last.kind='swap';
      event.swap={index:decision.swap,from:other.position,to:baseEnd};
      other.position=baseEnd;
    }
  }
  player.position=last.end;
  for(const leg of legs) {
    for(const kind of ['ladder','slide']) {
      if(leg.kind===kind && Math.abs(leg.end-leg.landing)>Math.abs(state.highlights[kind]?.leg.end-state.highlights[kind]?.leg.landing||0)) {
        state.highlights[kind]={index,leg,value};
      }
    }
  }
  if(player.position===FINISH) {
    state.phase='won'; state.winner=index;
    state.highlights.win={index,leg:last,legs,value};
    if(state.mode==='cup') {
      const ranked=[...state.players].map((p,i)=>({i,square:p.position})).sort((a,b)=>b.square-a.square);
      ranked.forEach(({i,square})=>{
        const rank=ranked.findIndex(item=>item.square===square);
        state.scores[i]+=Math.max(0,3-rank);
      });
    }
  } else {
    state.phase='ready';
    if(value!==6) state.active=(index+1)%state.players.length;
  }
  state.turn++;
  return state;
}

export function botDecision(state) {
  const {choice,value}=state.pending;
  if(choice.key==='hook') {
    const player=state.players[state.active];
    const result=route(state,player.position,value);
    return result.landing-result.end>=13;
  }
  if(choice.key==='shortcut') return true;
  if(choice.key==='swap') return choice.options.slice(1).reduce((best,option)=>state.players[option.value].position>(state.players[best]?.position??state.players[state.active].position+value) ? option.value : best,-1);
  if(choice.key==='split') {
    const start=state.players[state.active].position;
    return choice.options.reduce((best,option)=>{
      const score=part=>part ? route(state,route(state,start,part).end,value-part).end : route(state,start,value).end;
      return score(option.value)>score(best)?option.value:best;
    },0);
  }
  return choice.options[0].value;
}

export function selectChoice(state,value) {
  if(state.phase!=='choice'||!state.pending.choice.options.some(option=>option.value===value)) return null;
  const {decision,choice,value:roll}=state.pending;
  return playTurn(state,roll,{...decision,[choice.key]:value});
}
