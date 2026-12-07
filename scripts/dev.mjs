import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { handleRooms } from '../worker/rooms.js';

const objects=new Map();
const bucket={
  async get(key) {
    const record=objects.get(key);
    return record&&{etag:record.etag,json:async()=>JSON.parse(record.value)};
  },
  async put(key,value,options) {
    const record=objects.get(key);
    const only=options.onlyIf;
    if((only instanceof Headers&&only.get('If-None-Match')==='*'&&record) || (only?.etagMatches&&only.etagMatches!==record?.etag)) return null;
    const etag=createHash('sha256').update(value).digest('hex');
    objects.set(key,{value,etag});
    return {etag};
  },
};
const types={js:'text/javascript',html:'text/html',css:'text/css',json:'application/manifest+json',svg:'image/svg+xml',mp3:'audio/mpeg'};
const server=createServer(async(req,res)=>{
  try {
    const origin='http://'+req.headers.host;
    const url=new URL(req.url,origin);
    if(url.pathname==='/healthz'&&(req.method==='GET'||req.method==='HEAD')) {
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:'{"status":"ok"}');
      return;
    }
    if(url.pathname==='/api/rooms'||url.pathname.startsWith('/api/rooms/')) {
      const chunks=[];
      for await(const chunk of req) chunks.push(chunk);
      const body=Buffer.concat(chunks);
      const response=await handleRooms(new Request(url,{method:req.method,headers:req.headers,body:body.length?body:undefined}),bucket);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    if(req.method!=='GET'&&req.method!=='HEAD') {res.writeHead(405).end();return;}
    const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(path!=='vendor/LICENSE'&&!/^(vendor\/)?[\w-]+\.(html|css|js|json|svg)$/.test(path)&&!/^audio\/[a-z-]+\.mp3$/.test(path)) {res.writeHead(404).end();return;}
    const file=await readFile(join('dist',path)).catch(()=>null);
    if(!file){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]??'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':path.startsWith('audio/')?'public, max-age=3600':'no-store'}).end(req.method==='HEAD'?undefined:file);
  } catch(error) {console.error(error);res.writeHead(500).end();}
});
// The host terminates TLS. The browser upgrades via wss on the same origin.
const sockets=new WebSocketServer({noServer:true,maxPayload:2048});
server.on('upgrade',(request,socket,head)=>{
  let origin;
  try { origin=new URL(request.headers.origin); } catch { socket.destroy();return; }
  if(request.url!=='/ws'||origin.host!==request.headers.host||
    !['http:','https:'].includes(origin.protocol)) { socket.destroy();return; }
  sockets.handleUpgrade(request,socket,head,connection=>sockets.emit('connection',connection));
});
sockets.on('connection',socket=>{
  let polling=false;
  socket.on('error',()=>{ socket.terminate(); });
  socket.on('message',async raw=>{
    if(polling) return;
    let message;
    try { message=JSON.parse(raw.toString()); } catch { return; }
    if(!message||!Number.isSafeInteger(message.id)||!Number.isSafeInteger(message.revision)||
      typeof message.code!=='string'||! /^[A-Z2-9]{6}$/.test(message.code)||
      typeof message.token!=='string'||message.token.length>100) return;
    polling=true;
    try {
      const {id,code,token,revision}=message;
      const reply=await handleRooms(new Request('http://rooms.internal/api/rooms/'+code,{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({action:'poll',token,revision}),
      }),bucket);
      if(socket.readyState===socket.OPEN) socket.send(JSON.stringify({id,status:reply.status,body:await reply.json()}));
    } catch(error) {
      console.error('Room socket poll failed:',error);
    } finally { polling=false; }
  });
});
server.listen(Number(process.env.PORT||4173),'0.0.0.0',()=>{
  const {port}=server.address();
  console.log(`Coil & Climb is running at http://localhost:${port}/`);
  console.log('Keep this terminal open. Press Ctrl+C to stop.');
});
