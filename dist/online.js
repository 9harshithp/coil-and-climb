import { BOARDS, MODES } from './rules.js';

export function connectRooms({onUpdate,onLeave}) {
  const node=id=>document.getElementById(id);
  const dialog=node('online');
  const status=node('room-status');
  let room=null,timer=0,inflight=null,epoch=0,actionBusy=false,inviteCode='';
  let socket,requestId=0;
  const pendingPolls=new Map();
  const copy=node('room-invite');
  const copyLabel=node('room-invite-label');

  const apiBase=document.documentElement.dataset.api||'';
  const apiUrl=path=>apiBase+path;

  function connectSocket() {
    if(socket||!('WebSocket' in window)) return;
    const endpoint=new URL('/ws',apiBase||window.location.origin);
    endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';
    let connection;
    try { connection=new WebSocket(endpoint); } catch { return; }
    socket=connection;
    let opened=false;
    connection.addEventListener('open',()=>{opened=true;});
    connection.addEventListener('message',event=>{
      let reply;
      try { reply=JSON.parse(event.data); } catch { return; }
      pendingPolls.get(reply.id)?.(reply);
    });
    connection.addEventListener('close',()=>{
      if(socket!==connection) return;
      socket=undefined;
      for(const finish of pendingPolls.values()) finish(null);
      if(opened&&room) setTimeout(()=>{if(room) connectSocket();},2000);
    });
  }
  function socketPoll(code,payload) {
    if(socket?.readyState!==WebSocket.OPEN) return Promise.resolve(null);
    return new Promise(resolve=>{
      const id=++requestId;
      const timeout=setTimeout(()=>finish(null),850);
      function finish(reply) {
        clearTimeout(timeout);
        pendingPolls.delete(id);
        resolve(reply);
      }
      pendingPolls.set(id,finish);
      try { socket.send(JSON.stringify({id,code,token:payload.token,revision:payload.revision})); }
      catch { finish(null); }
    });
  }
  for(const b of Object.values(BOARDS)) node('room-map').add(new Option(b.name,b.id));
  for(const key of ['classic','chutes','switchback','expedition','party']) node('room-mode').add(new Option(MODES[key],key));
  function render() {
    node('room-entry').hidden=!!room;
    node('create-room').hidden=Boolean(inviteCode);
    node('online-title').textContent=inviteCode&&!room?`Join room ${inviteCode}`:'Online rooms';
    node('room-description').textContent=inviteCode&&!room?'Enter your name to join this private room.':'Create a private room or join one with a code.';
    node('room-lobby').hidden=!room;
    if(!room) return;
    node('room-number').textContent=room.code;
    const boardInfo=typeof room.board==='string'?BOARDS[room.board]:room.board;
    const summary=node('room-summary');
    if(summary) summary.textContent=`· ${boardInfo?.name||'Custom'} · ${MODES[room.mode]||room.mode}`;
    node('room-start').hidden=!room.host||!!room.state;
    node('room-seats').replaceChildren(...room.seats.map(seat=>Object.assign(document.createElement('li'),{
      textContent:seat ? `${seat.name}${seat.bot?' · Bot':seat.away?' · Away (bot takes turns)':''}` : 'Open seat',
    })));
  }
  async function linked(endpoint,payload,silent=false) {
    if(inflight) return false;
    let release;
    inflight=new Promise(resolve=>{release=resolve;});
    const currentEpoch=epoch;
    try {
      const wsReply=payload.action==='poll'?await socketPoll(room.code,payload):null;
      if(epoch!==currentEpoch) return false;
      const result=wsReply?{status:wsReply.status,ok:wsReply.status===200,json:async()=>wsReply.body}:await fetch(apiUrl(endpoint),{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(9000),
      });
      const next=await result.json().catch(()=>null);
      if(epoch!==currentEpoch) return false;
      if(!result.ok || !next) {
        if(result.status===403||result.status===410) {
          if(room) leave();
        }
        throw new Error(next?.error||'Could not reach the room server.');
      }
      const previous=room;
      room=next;
      sessionStorage.setItem('coil-room',JSON.stringify({code:room.code,token:room.token}));
      if(payload.name) localStorage.setItem('coil-seat:'+room.code+':'+payload.name.trim().toLowerCase(),room.token);
      status.textContent=room.state?'Match running.':'Waiting for the host to start.';
      render();
      if(room.state&&!previous?.state&&dialog.open) dialog.close();
      await onUpdate(room,previous);
      return true;
    } catch(error) {
      status.textContent=error.message;
      if(!silent&&!dialog.open) dialog.showModal();
      return false;
    } finally {
      inflight=null;release();
    }
  }
  async function actions(action,extra={}) {
    if(!room||actionBusy) return false;
    if(action==='poll') return linked('/api/rooms/'+room.code,{action,token:room.token,revision:room.revision},true);
    actionBusy=true;
    const roomCode=room.code;
    try {
      await inflight;
      if(!room||room.code!==roomCode)return false;
      return await linked('/api/rooms/'+room.code,{action,token:room.token,revision:room.revision,...extra});
    } finally {actionBusy=false;}
  }
  function beginPolling() {
    clearInterval(timer);
    connectSocket();
    timer=setInterval(()=>{if(room) actions('poll');},550);
  }
  function leave() {
    epoch++;
    room=null;clearInterval(timer);
    for(const finish of pendingPolls.values()) finish(null);
    socket?.close();socket=undefined;
    inviteCode='';copyLabel.hidden=true;copy.value='';
    sessionStorage.removeItem('coil-room');
    status.textContent='Room left. Rejoin with the same name and code to recover your seat.';
    render();onLeave();
  }
  node('create-room').addEventListener('submit',async event=>{
    event.preventDefault();
    const boardCode=node('room-board-code')?.value.trim()||'';
    const payload={name:node('host-name').value,capacity:+node('room-capacity').value,mode:node('room-mode').value,board:node('room-map').value};
    if(boardCode) payload.boardCode=boardCode;
    const success=await linked('/api/rooms',payload);
    if(success) beginPolling();
  });
  node('join-room').addEventListener('submit',async event=>{
    event.preventDefault();
    const code=node('room-code').value.trim().toUpperCase(),name=node('guest-name').value.trim();
    if(!/^[A-Z2-9]{6}$/.test(code)) {status.textContent='Enter a six-character room code.';return;}
    const token=localStorage.getItem('coil-seat:'+code+':'+name.toLowerCase());
    const success=await linked('/api/rooms/'+code,{action:'join',name,token});
    if(success) beginPolling();
  });
  node('room-start').addEventListener('click',()=>actions('start'));
  node('room-leave').addEventListener('click',leave);
  node('room-copy').addEventListener('click',async()=>{
    if(!room) return;
    const invited=new URL(window.location.origin);
    invited.pathname=window.location.pathname;
    invited.searchParams.set('room',room.code);
    copy.value=invited.href;
    copyLabel.hidden=false;
    try { await navigator.clipboard.writeText(invited.href);status.textContent='Invite link copied.'; }
    catch { copy.select();status.textContent='Select and copy the invite link above.'; }
  });
  return {
    open(){if(!dialog.open) dialog.showModal();render();},
    roll:()=>actions('roll'),
    choice:value=>actions('choice',{value}),
    rematch:()=>actions('rematch'),
    emote:emoji=>actions('emote',{emoji}),
    get room(){return room;},
    async restore(){
      const requested=new URLSearchParams(window.location.search).get('room');
      const invite=/^[A-Z2-9]{6}$/.test(requested??'')?requested:'';
      if(invite) {
        inviteCode=invite;
        node('room-code').value=invite;
      }
      let saved;
      try{saved=JSON.parse(sessionStorage.getItem('coil-room'));}catch{}
      if(saved&&/^[A-Z2-9]{6}$/.test(saved.code)&&(!invite||invite===saved.code)) {
        if(await linked('/api/rooms/'+saved.code,{action:'join',token:saved.token},true)) {
          beginPolling();
          if(!room.state) this.open();
          return;
        }
      }
      if(invite) this.open();
    },
  };
}
