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
        )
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

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname==='/healthz'&&(request.method==='GET'||request.method==='HEAD')) {
      return new Response(request.method==='HEAD'?null:'{"status":"ok"}',{
        status:200,
        headers:{'content-type':'application/json','cache-control':'no-store'},
      });
    }
    if(url.pathname==='/api/rooms'||url.pathname.startsWith('/api/rooms/')) return handleRooms(request,createRoomStorage(env.ROOMS));
    if(request.method!=='GET'&&request.method!=='HEAD') return new Response('Method not allowed',{status:405});
    const asset=assets[url.pathname==='/'?'/index.html':url.pathname];
    if(!asset||!Array.isArray(asset)) return new Response('Not found',{status:404});
    return new Response(request.method==='HEAD'?null:asset[2]?Uint8Array.from(atob(asset[1]),character=>character.charCodeAt(0)):asset[1],{headers:{
      'content-type':asset[0], 'x-content-type-options':'nosniff',
      'cache-control':url.pathname==='/vendor/three.js'?'public, max-age=86400':'no-cache',
    }});
  },
};
