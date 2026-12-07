import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, MODES } from '../dist/rules.js';
import { botDecision, dailyBoard, dailyDie, newMatch, playTurn, selectChoice } from '../dist/play.js';
import { snakeSequence } from '../dist/route-motion.js';
import { handleRooms } from '../worker/rooms.js';

const players=[{name:'Test player',color:0,type:'human'},{name:'Bot',color:1,type:'cpu'}];
const maps=Object.keys(BOARDS);
function seeded(seed) {
  return ()=> {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return 1+Math.floor(seed/0x100000000*6);
  };
}
function finish(initial,seed) {
  let state=initial;
  const roll=seeded(seed);
  for(let i=0;i<4000&&state.phase!=='won';i++) {
    state=state.phase==='choice' ? selectChoice(state,botDecision(state))
      : playTurn(state,state.mode==='daily'?dailyDie(state.date,state.turn-1):roll());
    assert(state);
  }
  assert.equal(state.phase,'won',initial.mode+' '+(initial.board.id??initial.board));
  assert.equal(state.players[state.winner].position,100);
  return state;
}
for(const mode of Object.keys(MODES).filter(mode=>mode!=='cup'&&mode!=='daily')) {
  for(const [i,board] of maps.entries()) {
    test(`full local ${mode} game on ${board} with a bot`,()=>finish(newMatch(mode,BOARDS[board],players),319+i));
  }
}
test('all three Cup rounds play to completion and accumulate scores',()=>{
  let scores=[];
  for(const [round,key] of maps.entries()) {
    const state=finish(newMatch('cup',BOARDS[key],players,undefined,round,scores),930+round);
    scores=state.scores;
  }
  assert.equal(scores.reduce((a,b)=>a+b),15);
});
test('Daily Trail plays to completion on all three scheduled biomes',()=>{
  const boards=new Map();
  for(let day=1;day<=14;day++) {
    const date='2026-12-'+String(day).padStart(2,'0');
    const layout=dailyBoard(date);
    boards.set(layout.id,date);
  }
  assert.equal(boards.size,3);
  for(const [key,date] of boards) finish(newMatch('daily',BOARDS[key],[players[0]],date),1);
});
test('snake presentation begins and ends at normal size and does not reverse along the path',()=>{
  let prior=0;
  for(let step=0;step<=100;step++) {
    const {carry,pawnScale}=snakeSequence(step/100);
    assert(carry>=prior);
    assert(pawnScale>0&&pawnScale<=1.00001);
    prior=carry;
  }
  assert.equal(snakeSequence(0).pawnScale,1);
  assert.equal(snakeSequence(1).pawnScale,1);
  assert(snakeSequence(.60).pawnScale<.1);
});
test('complete rooms on all supported modes and biomes, with bots and guest restoration',async t=>{
  const rooms=new Map();
  let version=0, now=1_800_000_000_000;
  t.mock.method(Date,'now',()=>now);
  const store={
    async get(key) {
      const record=rooms.get(key);
      return record&&{etag:record.etag,json:async()=>JSON.parse(record.body)};
    },
    async put(key,body,{onlyIf}) {
      const old=rooms.get(key);
      if((onlyIf instanceof Headers&&old)||(onlyIf.etagMatches&&onlyIf.etagMatches!==old?.etag)) return null;
      const record={body,etag:String(++version)};
      rooms.set(key,record);
      return record;
    },
  };
  async function send(path,data,status=200) {
    const result=await handleRooms(new Request('http://localhost/api/rooms'+path,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    }),store);
    const body=await result.json();
    assert.equal(result.status,status,JSON.stringify(body));
    return body;
  }
  for(const mode of ['classic','chutes','switchback','expedition','party']) for(const board of maps) {
    const room=await send('',{capacity:3,mode,board,name:'Host'},201);
    const path='/'+room.code;
    const guest=await send(path,{action:'join',name:'Guest'});
    let current=await send(path,{action:'start',token:room.token});
    const reconnect=await send(path,{action:'join',token:guest.token});
    assert.equal(reconnect.index,1);
    assert(current.seats[2].bot);
    const tokens=[room.token,guest.token];
    for(let step=0;step<3000&&current.state.phase!=='won';step++) {
      now+=1900;
      const token=tokens[current.state.active];
      if(!token) current=await send(path,{action:'poll',token:room.token});
      else {
        // Refresh both seats on longer simulations so the bot only owns seat three.
        if(step%4===0) for(const seat of tokens) {
          current=await send(path,{action:'join',token:seat});
        }
        const choice=current.state.phase==='choice';
        current=await send(path,{token,revision:current.revision,
          action:choice?'choice':'roll',...(choice?{value:botDecision(current.state)}:{})});
      }
    }
    assert.equal(current.state.phase,'won',mode+' '+board);
    assert.equal(current.state.players[current.state.winner].position,100);
  }
});
