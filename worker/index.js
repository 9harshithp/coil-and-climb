import { DurableObject } from 'cloudflare:workers';
import { handleRooms } from './rooms.js';
import { assets } from './assets.js';

export class RoomStore extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    ctx.blockConcurrencyWhile(async()=>{
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          etag TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS daily_scores (
          date TEXT NOT NULL,
          name TEXT NOT NULL,
          rolls INTEGER NOT NULL,
          at INTEGER NOT NULL
        );
      `);
    });
  }

  async getRoom(key) {
    const rows=this.ctx.storage.sql.exec('SELECT value, etag FROM rooms WHERE key = ?',key).toArray();
    if(!rows.length) return null;
    return {value:rows[0].value,etag:rows[0].etag};
  }

  async putRoom(key,value,ifNoneMatch,etagMatches) {
    const existing=this.ctx.storage.sql.exec('SELECT etag FROM rooms WHERE key = ?',key).toArray();
    const currentEtag=existing.length?existing[0].etag:null;
    if(ifNoneMatch&&currentEtag!==null) return null;
    if(etagMatches&&etagMatches!==currentEtag) return null;
    const etag=crypto.randomUUID();
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO rooms (key, value, etag) VALUES (?, ?, ?)',key,value,etag);
    return {etag};
  }

  async getDaily(date) {
    return this.ctx.storage.sql.exec(
      'SELECT name, rolls, at FROM daily_scores WHERE date = ? ORDER BY rolls ASC, at ASC LIMIT 10',
      date
    ).toArray();
  }

  async addDaily(date,name,rolls) {
    this.ctx.storage.sql.exec(
      'INSERT INTO daily_scores (date, name, rolls, at) VALUES (?, ?, ?, ?)',
      date,name,rolls,Date.now()
    );
    return this.getDaily(date);
  }
}

function createRoomStorage(namespace) {
  if(!namespace) return null;
  return {
    async get(key) {
      const record=await namespace.getByName(key).getRoom(key);
      return record&&{etag:record.etag,json:async()=>JSON.parse(record.value)};
    },
    async put(key,value,options={}) {
      const only=options.onlyIf;
      const ifNoneMatch=only instanceof Headers&&only.get('If-None-Match')==='*';
      const etagMatches=only?.etagMatches??null;
      return namespace.getByName(key).putRoom(key,value,ifNoneMatch,etagMatches);
    },
  };
}

function allowedOrigin(request,url) {
  const origin=request.headers.get('Origin');
  if(!origin) return '';
  try {
    const parsed=new URL(origin);
    if(parsed.host===url.host||parsed.origin==='https://coilandclimb.pages.dev'||(parsed.protocol==='https:'&&parsed.hostname.endsWith('.coilandclimb.pages.dev'))) {
      return parsed.origin;
    }
  } catch {}
  return '';
}

function withCors(response,origin) {
  if(!origin) return response;
  const headers=new Headers(response.headers);
  headers.set('access-control-allow-origin',origin);
  headers.set('vary','Origin');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const origin=allowedOrigin(request,url);
    if(request.method==='OPTIONS'&&(url.pathname.startsWith('/api/')||url.pathname==='/healthz')) {
      return new Response(null,{
        status:204,
        headers:origin?{
          'access-control-allow-origin':origin,
          'access-control-allow-methods':'GET, POST, OPTIONS',
          'access-control-allow-headers':'Content-Type',
          'access-control-max-age':'86400',
          'vary':'Origin',
        }:{},
      });
    }
    if(url.pathname==='/healthz'&&(request.method==='GET'||request.method==='HEAD')) {
      return withCors(new Response(request.method==='HEAD'?null:'{"status":"ok"}',{
        status:200,
        headers:{'content-type':'application/json','cache-control':'no-store'},
      }),origin);
    }
    if(url.pathname==='/ws'&&request.headers.get('Upgrade')?.toLowerCase()==='websocket') {
      if(request.headers.get('Origin')&&!origin) return new Response('Forbidden',{status:403});
      const pair=new WebSocketPair();
      const [client,server]=Object.values(pair);
      const storage=createRoomStorage(env.ROOMS);
      server.accept();
      server.addEventListener('message',async event=>{
        let message;
        try { message=JSON.parse(String(event.data)); } catch { return; }
        if(!message||!Number.isSafeInteger(message.id)||!Number.isSafeInteger(message.revision)
          ||typeof message.code!=='string'||!/^[A-Z2-9]{6}$/.test(message.code)
          ||typeof message.token!=='string'||message.token.length>100) return;
        try {
          const reply=await handleRooms(new Request('https://rooms.internal/api/rooms/'+message.code,{
            method:'POST',
            headers:{'content-type':'application/json'},
            body:JSON.stringify({action:'poll',token:message.token,revision:message.revision}),
          }),storage);
          server.send(JSON.stringify({id:message.id,status:reply.status,body:await reply.json()}));
        } catch {}
      });
      return new Response(null,{status:101,webSocket:client});
    }
    if(url.pathname==='/api/rooms'||url.pathname.startsWith('/api/rooms/')) return withCors(await handleRooms(request,createRoomStorage(env.ROOMS)),origin);
    if(url.pathname==='/api/daily') {
      if(!env.ROOMS) return withCors(Response.json({error:'Leaderboard unavailable.'},{status:503}),origin);
      const board=env.ROOMS.getByName('daily-leaderboard');
      if(request.method==='GET') {
        const date=url.searchParams.get('date')||new Date().toISOString().slice(0,10);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return withCors(Response.json({error:'Invalid date.'},{status:400}),origin);
        return withCors(Response.json({date,entries:await board.getDaily(date)},{headers:{'cache-control':'no-store'}}),origin);
      }
      if(request.method==='POST') {
        const data=await request.json().catch(()=>null);
        const date=typeof data?.date==='string'?data.date:'';
        const name=typeof data?.name==='string'?data.name.trim().replace(/\s+/g,' ').slice(0,20):'';
        const rolls=Number(data?.rolls);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!name||!Number.isInteger(rolls)||rolls<1||rolls>500) {
          return withCors(Response.json({error:'Invalid score.'},{status:400}),origin);
        }
        return withCors(Response.json({date,entries:await board.addDaily(date,name,rolls)},{status:201,headers:{'cache-control':'no-store'}}),origin);
      }
      return new Response('Method not allowed',{status:405});
    }
    if(request.method!=='GET'&&request.method!=='HEAD') return new Response('Method not allowed',{status:405});
    const asset=assets[url.pathname==='/'?'/index.html':url.pathname];
    if(!asset||!Array.isArray(asset)) return new Response('Not found',{status:404});
    return new Response(request.method==='HEAD'?null:asset[2]?Uint8Array.from(atob(asset[1]),character=>character.charCodeAt(0)):asset[1],{headers:{
      'content-type':asset[0], 'x-content-type-options':'nosniff',
      'cache-control':url.pathname==='/vendor/three.js'?'public, max-age=86400':'no-cache',
    }});
  },
};
