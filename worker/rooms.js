import { BOARDS, MODES } from '../dist/rules.js';
import { decodeBoard } from '../dist/layout.js';
import { newMatch, randomDie, playTurn, botDecision, selectChoice } from '../dist/play.js';

const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const reconnectWindow=30_000;
const heartbeat=12_000;
const lifetime=86_400_000;
const roomModes=['classic','chutes','switchback','expedition','party'];
const roomEmotes=['😄','👏','😱','🥊','🔥'];
const roomJson=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const fail=(message,status)=>roomJson({error:message},status);
const roomKey=code=>'room/'+code;
const nameOf=value=>typeof value==='string' ? value.trim().replace(/\s+/g,' ').slice(0,20) : '';
const tokenOf=()=>crypto.randomUUID();
const disconnected=(seat,now)=>!seat.bot&&now-seat.seen>reconnectWindow;

function view(room,index,token) {
  const now=Date.now();
  const activeSeat=room.game&&room.game.phase!=='won'?room.seats[room.game.active]:null;
  const awayIn=activeSeat&&!activeSeat.bot?Math.max(0,Math.ceil((reconnectWindow-(now-activeSeat.seen))/1000)):null;
  const emote=room.emote&&now-room.emote.at<8000?room.emote:null;
  return {
    code:room.code,index,token,host:index===0,revision:room.revision,mode:room.mode,board:room.board,
    seats:room.seats.map(seat=>seat&&{name:seat.name,bot:seat.bot,away:disconnected(seat,now),color:seat.color}),
    state:room.game,awayIn,emote,
  };
}
function nextBot(room,now) {
  if(!room.game||room.game.phase==='won'||now<(room.nextBot||0)) return false;
  const current=room.seats[room.game.active];
  if(!current.bot&&!disconnected(current,now)) return false;
  room.game=room.game.phase==='choice' ? selectChoice(room.game,botDecision(room.game)) : playTurn(room.game,randomDie());
  room.revision++;
  room.nextBot=now+1600;
  return true;
}
async function createRoom(bucket,data) {
  const name=nameOf(data.name);
  const capacity=Number(data.capacity);
  const customInput=typeof data.boardCode==='string'?data.boardCode.trim():'';
  if(!name||!Number.isInteger(capacity)||capacity<2||capacity>6||!roomModes.includes(data.mode)||(!customInput&&!Object.hasOwn(BOARDS,data.board))) return fail('Check the room settings.',400);
  let board=data.board;
  if(customInput) {
    try { board=decodeBoard(customInput); }
    catch(error) { return fail(error.message||'Enter a valid board code or share link.',400); }
  }
  for(let round=0;round<6;round++) {
    const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),byte=>alphabet[byte%alphabet.length]).join('');
    const token=tokenOf();
    const seats=Array(capacity).fill(null);
    seats[0]={token,name,seen:Date.now(),color:0,bot:false};
    const room={code,seats,mode:data.mode,board,game:null,revision:0,updated:Date.now()};
    if(await bucket.put(roomKey(code),JSON.stringify(room),{onlyIf:new Headers({'If-None-Match':'*'})})) return roomJson(view(room,0,token),201);
  }
  return fail('Could not allocate a room code. Try again.',503);
}

export async function handleRooms(request,bucket) {
  if(!bucket) return fail('Online room storage is unavailable.',503);
  const path=new URL(request.url).pathname;
  if(request.method!=='POST') return fail('This endpoint accepts POST.',405);
  const contentType=request.headers.get('Content-Type')||'';
  if(!contentType.startsWith('application/json')) return fail('Use JSON for room actions.',415);
  const data=await request.json().catch(()=>null);
  if(!data||typeof data!=='object'||Array.isArray(data)) return fail('Invalid room action.',400);
  if(path==='/api/rooms') return createRoom(bucket,data);
  const match=path.match(/^\/api\/rooms\/([A-Z2-9]{6})$/);
  if(!match) return fail('Room not found.',404);
  const key=roomKey(match[1]);
  for(let attempt=0;attempt<6;attempt++) {
    const object=await bucket.get(key);
    if(!object) return fail('Room not found.',404);
    const room=await object.json();
    const now=Date.now();
    if(now-room.updated>lifetime) return fail('This room has expired.',410);
    let index=typeof data.token==='string' ? room.seats.findIndex(seat=>seat?.token===data.token) : -1;
    let changed=false;
    if(data.action==='join'&&index===-1) {
      if(room.game) return fail('This match has started. Rejoining requires your original seat.',409);
      index=room.seats.findIndex(seat=>seat===null);
      if(index<0) return fail('This room is full.',409);
      const name=nameOf(data.name);
      if(!name) return fail('Enter a player name.',400);
      room.seats[index]={name,token:tokenOf(),seen:now,color:index,bot:false};
      room.revision++;changed=true;
    }
    if(index<0) return fail('Your seat could not be verified.',403);
    const seat=room.seats[index];
    if(now-seat.seen>=heartbeat||data.action==='join') {
      seat.seen=now;changed=true;
    }
    if(data.action==='start'||data.action==='rematch') {
      if(index!==0||(data.action==='start'&&room.game)||(data.action==='rematch'&&room.game?.phase!=='won')) {
        return fail('Only the host can start or rematch.',409);
      }
      room.seats=room.seats.map((existing,i)=>existing??{name:`Bot ${i+1}`,bot:true,color:i,seen:now});
      const players=room.seats.map(({name,color,bot})=>({name,color,type:bot?'cpu':'human'}));
      room.game=newMatch(room.mode,room.board,players);
      room.emote=null;
      room.revision++;changed=true;
    } else if(data.action==='emote') {
      if(!roomEmotes.includes(data.emoji)) return fail('Choose a valid emote.',400);
      room.emote={id:crypto.randomUUID(),index,emoji:data.emoji,at:now};
      changed=true;
    } else if(data.action==='roll'||data.action==='choice') {
      if(!room.game||room.game.active!==index||room.revision!==data.revision) return fail('The turn changed. Wait for the room to sync.',409);
      const next=data.action==='roll' && room.game.phase==='ready' ? playTurn(room.game,randomDie())
        : data.action==='choice' ? selectChoice(room.game,data.value) : null;
      if(!next) return fail('That move is unavailable.',409);
      room.game=next;room.revision++;room.nextBot=now+1500;changed=true;
    } else if(!['join','poll'].includes(data.action)) return fail('Unknown room action.',400);
    if(data.action==='poll'&&nextBot(room,now)) changed=true;
    if(!changed) return roomJson(view(room,index,seat.token));
    room.updated=now;
    if(await bucket.put(key,JSON.stringify(room),{onlyIf:{etagMatches:object.etag}})) return roomJson(view(room,index,seat.token));
  }
  return fail('The room is busy. Try again.',409);
}
