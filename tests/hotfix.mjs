import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { BOARDS, MODES } from '../dist/rules.js';
import { botDecision, dailyBoard, dailyDie, newMatch, playTurn, selectChoice } from '../dist/play.js';
import { CPU_DELAY, TURN_TIMEOUT, createTurnWatch, idleRollLabel } from '../dist/turn-watch.js';

const roster=[{type:'human',name:'Player',color:0},{type:'cpu',name:'CPU',color:1}];
for(const mode of Object.keys(MODES)) {
  test(`50 local ${mode} rolls, with injected CPU timer losses and presentation stalls`,()=>{
    const date='2026-12-06';
    const newGame=()=>newMatch(mode,mode==='daily'?dailyBoard(date):BOARDS.jungle,mode==='daily'?roster.slice(0,1):roster,date);
    let state=newGame(), clock=0, task, ready=true, busy=false;
    let rolls=0, computerRolls=0, lostTimers=0, recoveries=0;
    let seed=81367;
    const watch=createTurnWatch({
      status:()=>busy||!ready||state.phase==='won'?'paused':state.players[state.active].type,
      dispatch:()=>advance(true),
      recover(next){assert(busy);recoveries++;commit(next);},
      now:()=>clock,later(fn,delay){task={fn,at:clock+delay};return task;},
      cancel(timer){if(task===timer) task=null;},
    });
    function commit(next) {
      state=next;busy=false;watch.finish();watch.schedule();
    }
    function advance(cpu) {
      assert(!busy);
      assert.equal(state.players[state.active].type,cpu?'cpu':'human');
      const choice=state.phase==='choice';
      if(!choice) {rolls++;if(cpu) computerRolls++;}
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const next=choice?selectChoice(state,botDecision(state)):
        playTurn(state,mode==='daily'?dailyDie(date,state.turn-1):1+(seed%6));
      busy=true;watch.begin(next);
      if(rolls%7===0&&!choice) {
        clock+=TURN_TIMEOUT-1;watch.check();assert(busy);
        clock++;watch.check();assert(!busy);
        assert.equal(state,next);
      } else commit(next);
    }
    while(rolls<50) {
      if(state.phase==='won') { state=newGame();watch.schedule(); }
      const cpu=state.players[state.active].type==='cpu';
      assert.notEqual(idleRollLabel(false,!cpu,state.pending),'Waiting for other player');
      if(!cpu) {advance(false);continue;}
      assert(task,'CPU turn schedules a wakeup');
      if(computerRolls%5===0) {
        task=null;lostTimers++;clock+=TURN_TIMEOUT;watch.check();
      } else {
        const scheduled=task;task=null;clock+=CPU_DELAY;scheduled.fn();
      }
    }
    assert(recoveries>=7);
    if(mode!=='daily') {assert(computerRolls>0);assert(lostTimers>0);}
    else assert.equal(computerRolls,0);
  });
}
test('a modal pauses CPU and watchdog while real progress keeps long presentations alive',()=>{
  let clock=0,state='paused',calls=0,scheduled;
  const watch=createTurnWatch({now:()=>clock,status:()=>state,dispatch:()=>calls++,
    recover:()=>{calls+=10;},later(fn){scheduled=fn;return fn;},cancel(){scheduled=null;}});
  watch.schedule();clock+=10_000;watch.check();assert.equal(calls,0);
  state='cpu';watch.schedule();scheduled();assert.equal(calls,1);
  state='paused';
  watch.begin({});
  clock+=4900;watch.touch();clock+=4900;watch.check();assert.equal(calls,1);
  clock+=100;watch.check();assert.equal(calls,11);
  assert.equal(idleRollLabel(true,false,false),'Waiting for other player');
});

test('single Node process serves the app, health check, audio, and authenticated room polling over WebSocket',async t=>{
  const server=spawn(process.execPath,['scripts/dev.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>server.kill());
  const [stdout]=await once(server.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const origin=stdout.toString().match(/http:\/\/localhost:\d+/)?.[0];
  assert(origin);
  const health=await fetch(origin+'/healthz');
  assert.equal(health.status,200);
  assert.equal((await health.json()).status,'ok');
  assert.match(await (await fetch(origin)).text(),/Coil &amp; Climb/);
  const audio=await fetch(origin+'/audio/dice.mp3');
  assert.equal(audio.headers.get('content-type'),'audio/mpeg');
  assert((await audio.arrayBuffer()).byteLength>512);
  const create=await fetch(origin+'/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({name:'Host',board:'jungle',mode:'classic',capacity:2})});
  assert.equal(create.status,201);
  const room=await create.json();
  const socket=new WebSocket(origin.replace('http','ws')+'/ws',{origin});
  t.after(()=>socket.terminate());
  await once(socket,'open',{signal:AbortSignal.timeout(3000)});
  async function poll(token,id) {
    const answer=once(socket,'message',{signal:AbortSignal.timeout(3000)});
    socket.send(JSON.stringify({code:room.code,revision:room.revision,id,token}));
    return JSON.parse((await answer)[0].toString());
  }
  const valid=await poll(room.token,1);
  assert.equal(valid.status,200);
  assert.equal(valid.body.code,room.code);
  assert.equal((await poll('wrong-token',2)).status,403);
});
