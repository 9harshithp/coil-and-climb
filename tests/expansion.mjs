import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, squareCenter } from '../dist/rules.js';
import { dailyBoard, dailyDie, newMatch, playTurn, selectChoice } from '../dist/play.js';
import { decodeBoard } from '../dist/builder.js';
import { fitCamera } from '../dist/scene.js';
import { layoutIssues } from '../dist/layout.js';
import { handleRooms } from '../worker/rooms.js';
import { PerspectiveCamera, Vector3 } from '../dist/vendor/three.js';

const players=[{name:'Host',color:0,type:'human'},{name:'Guest',color:1,type:'human'}];
test('all maps pass route clearance and fit both camera angles',()=>{
  for(const board of Object.values(BOARDS)) {
    assert.deepEqual(layoutIssues(board),[]);
    const camera=new PerspectiveCamera(37,1,.5,100);
    for(const elevation of [.82,Math.PI/2-.018]) for(const [width,height] of [[920,650],[370,390]]) {
      fitCamera(camera,width,height,.225,elevation);
      for(const square of [1,10,91,100]) {
        const [x,z]=squareCenter(square);
        const point=new Vector3(x,0,z).project(camera);
        assert(Math.abs(point.x)<1&&Math.abs(point.y)<1,board.name);
      }
    }
  }
});
test('classic never offers a hook, expedition offers exactly one',()=>{
  const classic=newMatch('classic','jungle',players);
  classic.players[0].position=21;
  assert.equal(playTurn(classic,3).players[0].position,4);
  const expedition=newMatch('expedition','jungle',players);
  expedition.players[0].position=21;
  const choice=playTurn(expedition,3);
  assert.equal(choice.pending.choice.key,'hook');
  const used=selectChoice(choice,true);
  assert.equal(used.players[0].position,24);
  assert.equal(used.players[0].hook,false);
  const saved=selectChoice(choice,false);
  assert.equal(saved.players[0].position,4);
  assert.equal(saved.players[0].hook,true);
  assert.equal(saved.highlights.slide.leg.end,4);
});
test('party supports swaps, split routes, and shortcuts',()=>{
  const swap=newMatch('party','jungle',players);
  swap.players[0].position=35;swap.players[1].position=75;
  const swapped=selectChoice(playTurn(swap,1),1);
  assert.deepEqual(swapped.players.map(p=>p.position),[75,36]);
  const split=newMatch('party','jungle',players);
  split.players[0].position=53;
  const banked=playTurn(split,4);
  assert.equal(banked.players[0].split,true);
  banked.active=0;
  const splitDone=selectChoice(playTurn(banked,4),1);
  assert.equal(splitDone.last.legs.length,2);
  assert.equal(splitDone.last.legs[0].end,38);
  const shortcut=newMatch('party','jungle',players);
  shortcut.players[0].position=23;
  assert.equal(selectChoice(playTurn(shortcut,2),true).players[0].position,29);
});
test('cup carries position points and captures the winning roll',()=>{
  let state=newMatch('cup','jungle',players);
  for(const [round,layout] of ['jungle','snow','lava'].entries()) {
    state=newMatch('cup',layout,players,undefined,round,state.scores);
    state.players[0].position=97;
    const finished=playTurn(state,3);
    assert.equal(finished.phase,'won');
    assert.equal(finished.highlights.win.value,3);
    assert.equal(finished.scores[0],(round+1)*3);
    state=finished;
  }
});
test('daily dice are deterministic and bounded',()=>{
  const date='2026-12-04';
  const rolls=Array.from({length:80},(_,i)=>dailyDie(date,i));
  assert.deepEqual(rolls,Array.from({length:80},(_,i)=>dailyDie(date,i)));
  assert.equal(new Set(rolls).size,6);
  assert.notDeepEqual(rolls,Array.from({length:80},(_,i)=>dailyDie('2026-12-05',i)));
  assert(BOARDS[dailyBoard(date).id]);
});
test('valid board links round-trip and crossed paths are rejected',()=>{
  const encode=layout=>Buffer.from(JSON.stringify(layout)).toString('base64url');
  assert.deepEqual(decodeBoard(encode(BOARDS.snow)).slides,BOARDS.snow.slides);
  assert.throws(()=>decodeBoard(encode({...BOARDS.jungle,ladders:{2:29,9:22},slides:{},springs:[],specials:{}})),/overlaps/);
});
test('room creation, authorized turns, concurrent rolls, bots and reconnect',async()=>{
  const records=new Map();
  let version=0;
  const bucket={
    async get(key){const entry=records.get(key);return entry&&{etag:entry.etag,json:async()=>JSON.parse(entry.value)};},
    async put(key,value,{onlyIf}){
      const current=records.get(key);
      if((onlyIf instanceof Headers&&current)||(onlyIf.etagMatches&&onlyIf.etagMatches!==current?.etag))return null;
      const entry={value,etag:String(++version)};records.set(key,entry);return entry;
    },
  };
  const request=async(path,payload)=>{
    const res=await handleRooms(new Request('https://example.test/api/rooms'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),bucket);
    return {code:res.status,body:await res.json()};
  };
  const host=await request('',{name:'Host',mode:'classic',board:'jungle',capacity:3});
  assert.equal(host.code,201);
  const path='/'+host.body.code;
  const guest=await request(path,{action:'join',name:'Guest'});
  assert.equal(guest.body.index,1);
  assert.equal((await request(path,{action:'start',token:guest.body.token})).code,409);
  const started=(await request(path,{action:'start',token:host.body.token})).body;
  assert.equal(started.seats[2].bot,true);
  assert(!('token' in started.seats[0]));
  const concurrent=await Promise.all([0,1].map(()=>request(path,{action:'roll',token:host.body.token,revision:started.revision})));
  assert.deepEqual(concurrent.map(x=>x.code).sort(),[200,409]);
  const [key,entry]=[...records.entries()][0];
  const stored=JSON.parse(entry.value);
  stored.game.active=1;stored.nextBot=0;stored.seats[1].seen=Date.now()-31_000;
  records.set(key,{...entry,value:JSON.stringify(stored)});
  const advanced=(await request(path,{action:'poll',token:host.body.token})).body;
  assert.equal(advanced.state.last.index,1);
  const rejoin=(await request(path,{action:'join',token:guest.body.token})).body;
  assert.equal(rejoin.index,1);
  assert.equal(rejoin.seats[1].away,false);
});

test('custom board rooms validate, save, and restore layout across guest join and reconnect',async()=>{
  const records=new Map();
  let version=0;
  const bucket={
    async get(key){const entry=records.get(key);return entry&&{etag:entry.etag,json:async()=>JSON.parse(entry.value)};},
    async put(key,value,{onlyIf}){
      const current=records.get(key);
      if((onlyIf instanceof Headers&&current)||(onlyIf.etagMatches&&onlyIf.etagMatches!==current?.etag))return null;
      const entry={value,etag:String(++version)};records.set(key,entry);return entry;
    },
  };
  const request=async(path,payload)=>{
    const res=await handleRooms(new Request('https://example.test/api/rooms'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),bucket);
    return {code:res.status,body:await res.json()};
  };
  const encode=board=>Buffer.from(JSON.stringify(board)).toString('base64url');
  const invalid=await request('',{name:'Host',mode:'classic',board:'snow',capacity:2,boardCode:'not-valid-board'});
  assert.equal(invalid.code,400);
  const crossing=await request('',{name:'Host',mode:'classic',board:'jungle',capacity:2,boardCode:encode({...BOARDS.jungle,ladders:{2:29,9:22},slides:{},springs:[],specials:{}})});
  assert.equal(crossing.code,400);

  const movedLadders={...BOARDS.snow.ladders};
  delete movedLadders[5];
  movedLadders[4]=25;
  const customBoard={name:'Snow Shifted',theme:'snow',ladders:movedLadders,slides:BOARDS.snow.slides,springs:BOARDS.snow.springs,specials:BOARDS.snow.specials};
  const host=await request('',{name:'Host',mode:'classic',board:'snow',capacity:2,boardCode:'https://example.test/#board='+encode(customBoard)});
  assert.equal(host.code,201);
  assert.equal(host.body.board.id,'custom');
  assert.equal(host.body.board.theme,'snow');
  assert.equal(host.body.board.ladders['4'],25);
  assert.equal(host.body.board.ladders['5'],undefined);

  const path='/'+host.body.code;
  const guest=await request(path,{action:'join',name:'Guest'});
  assert.equal(guest.code,200);
  assert.deepEqual(guest.body.board,host.body.board);

  const started=await request(path,{action:'start',token:host.body.token});
  assert.equal(started.code,200);
  assert.deepEqual(started.body.state.board,host.body.board);

  const rejoin=await request(path,{action:'join',token:guest.body.token});
  assert.equal(rejoin.code,200);
  assert.deepEqual(rejoin.body.board,host.body.board);
  assert.deepEqual(rejoin.body.state.board,host.body.board);

  const badEmote=await request(path,{action:'emote',token:guest.body.token,emoji:'invalid'});
  assert.equal(badEmote.code,400);
  const okEmote=await request(path,{action:'emote',token:guest.body.token,emoji:'🔥'});
  assert.equal(okEmote.code,200);
  assert.equal(okEmote.body.emote.emoji,'🔥');
  assert.equal(okEmote.body.emote.index,1);
  assert.equal(typeof okEmote.body.awayIn,'number');
});
