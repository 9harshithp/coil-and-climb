import * as T from './vendor/three.js';

export const dieDuration=fast=>fast?400:1000;
export const FACE_NORMALS=[[0,1,0],[1,0,0],[0,0,1],[0,0,-1],[-1,0,0],[0,-1,0]];
const marks=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
const UP=new T.Vector3(0,1,0);
const turn=new T.Group().quaternion;
const clamp=(t,min=0,max=1)=>Math.min(max,Math.max(min,t));

export function settledDie(value) {
  const up=turn.clone().setFromUnitVectors(new T.Vector3(...FACE_NORMALS[value-1]),UP);
  return up.premultiply(turn.clone().setFromAxisAngle(UP,.28));
}

function drawFace(ctx,face,angle=0,scale=1,offsetY=0) {
  const size=128,cx=size/2,cy=size/2+offsetY;
  ctx.clearRect(0,0,256,256);
  ctx.save();
  ctx.scale(2,2);
  ctx.translate(cx,cy);
  ctx.rotate(angle);
  ctx.scale(scale,scale);

  // Soft shadow
  ctx.fillStyle='rgba(8,22,19,0.34)';
  ctx.beginPath();
  ctx.roundRect(-41,-37,82,82,16);
  ctx.fill();

  // 2D die face
  const grad=ctx.createLinearGradient(-41,-41,41,41);
  grad.addColorStop(0,'#fff0cc');
  grad.addColorStop(1,'#efd199');
  ctx.fillStyle=grad;
  ctx.strokeStyle='#9a7748';
  ctx.lineWidth=2.5;
  ctx.beginPath();
  ctx.roundRect(-41,-41,82,82,16);
  ctx.fill();
  ctx.stroke();

  // Pips
  ctx.fillStyle='#49332e';
  const step=20;
  for(const n of marks[face-1]) {
    const px=(n%3-1)*step;
    const py=(Math.floor(n/3)-1)*step;
    ctx.beginPath();
    ctx.arc(px,py,7.2,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

export function createDie(host,onRoll) {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=256;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  host.append(canvas);

  let enabled=false, pointer, gesture, serial=0, value=5;
  function set(next) {
    serial++;
    value=next;
    host.dataset.face=String(next);
    delete host.dataset.rolling;
    host.setAttribute('aria-label',`Flick die to roll. Face ${next}.`);
    drawFace(ctx,next,0,1,0);
  }
  set(value);

  host.addEventListener('pointerdown',event=>{
    if(!enabled||event.button!==0) return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now()};
    try { host.setPointerCapture(event.pointerId); } catch {}
  });
  host.addEventListener('pointercancel',()=>{pointer=null;});
  host.addEventListener('pointerup',event=>{
    if(pointer?.id!==event.pointerId) return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    const distance=Math.hypot(dx,dy);
    if(distance>=14) {
      gesture={dir:dx>=0?1:-1,energy:clamp(distance/Math.max(80,performance.now()-pointer.at),.25,1)};
      onRoll();
    }
    pointer=null;
  });
  host.addEventListener('keydown',event=>{
    if(enabled&&(event.key==='Enter'||event.key===' ')) {
      event.preventDefault();
      onRoll();
    }
  });

  return {
    set,
    enable(next) {
      enabled=next;
      host.setAttribute('aria-disabled',String(!next));
    },
    roll(next,duration,signal,onBounce=()=>{},{skip=()=>false,tension=false}={}) {
      const id=++serial;
      const input=gesture;
      gesture=null;
      if(signal.aborted) return Promise.resolve();
      if(!duration||document.hidden||skip()) {set(next);return Promise.resolve();}
      host.dataset.rolling='true';
      const dir=input?.dir??1;
      const energy=input?.energy??.55;
      let hit=0, lastFace=value, lastSwap=0;
      const startAt=performance.now();
      return new Promise(resolve=>{
        function frame(now) {
          if(id!==serial||signal.aborted) {resolve();return;}
          const elapsed=clamp((now-startAt)/duration);
          const t=tension ? 1-(1-elapsed)**1.63 : elapsed;
          if(elapsed===1||document.hidden||skip()) {set(next);resolve();return;}

          const settle=clamp((t-.66)/.34);
          const damp=1-settle*settle*(3-2*settle);
          const angle=dir*Math.sin(t*Math.PI*(3.5+energy*1.5))*.32*damp;
          const phase=t<.56?t/.56:t<.78?(t-.56)/.22:(t-.78)/.22;
          const bounce=Math.sin(Math.PI*phase)*(t<.56?14:t<.78?6:2);
          const scale=1+.08*Math.sin(Math.PI*phase)*damp;

          if(t<.72&&now-lastSwap>75) {
            lastFace=(lastFace%6)+1;
            lastSwap=now;
          } else if(t>=.72) {
            lastFace=next;
          }
          if(t>[.53,.758,.94][hit]) onBounce(hit++);
          drawFace(ctx,lastFace,angle,scale,-bounce);
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    },
  };
}
