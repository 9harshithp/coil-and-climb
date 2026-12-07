import * as T from './vendor/three.js';
import { createSoftwareRenderer } from './raster.js';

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

function finish(color,rgb) {
  const material=new T.MeshStandardMaterial({color,roughness:.54});
  material.userData.rgb=rgb;
  return material;
}

export function createDie(host,onRoll) {
  const renderer=createSoftwareRenderer({transparent:true});
  const actors=new T.Group(), die=new T.Group();
  actors.add(die);
  die.userData.posed=true;
  const geometry=new T.BoxGeometry(1,1,1,12,12,12);
  const position=geometry.getAttribute('position');
  const p=new T.Vector3(), core=new T.Vector3();
  for(let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i);
    core.set(clamp(p.x,-.39,.39),clamp(p.y,-.39,.39),clamp(p.z,-.39,.39));
    p.sub(core).normalize().multiplyScalar(.11).add(core);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  geometry.computeVertexNormals();
  die.add(new T.Mesh(geometry,finish('#f7dcaa',[247,220,170])));
  const dot=new T.SphereGeometry(1,12,8), ink=finish('#49332e',[73,51,46]);
  for(const [i,direction] of FACE_NORMALS.entries()) {
    const normal=new T.Vector3(...direction);
    const align=turn.clone().setFromUnitVectors(UP,normal);
    for(const n of marks[i]) {
      const pip=new T.Mesh(dot,ink);
      pip.position.set((n%3-1)*.228,.501,(Math.floor(n/3)-1)*.228).applyQuaternion(align);
      pip.quaternion.copy(align);
      pip.scale.set(.069,.009,.069);
      die.add(pip);
    }
  }
  const camera=new T.PerspectiveCamera(32,1,.1,20);
  camera.position.set(2.35,2.7,3.75);
  camera.lookAt(0,.48,0);
  camera.zoom=1.23;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  renderer.resize(128,128);
  renderer.prepare({actors,scenery:new T.Group(),routes:new T.Group()});
  renderer.canvas.setAttribute('aria-hidden','true');
  host.append(renderer.canvas);
  let enabled=false, pointer, gesture, serial=0, value=5;
  let first=true;
  function draw() {renderer.render(camera,first);first=false;}
  function set(next) {
    serial++;
    value=next;
    die.position.set(0,.5,0);
    die.quaternion.copy(settledDie(next));
    host.dataset.face=String(next);
    delete host.dataset.rolling;
    host.setAttribute('aria-label',`Flick die to roll. Top face ${next}.`);
    draw();
  }
  set(value);
  host.addEventListener('pointerdown',event=>{
    if(!enabled||event.button!==0) return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now()};
    host.setPointerCapture(event.pointerId);
  });
  host.addEventListener('pointercancel',()=>{pointer=null;});
  host.addEventListener('pointerup',event=>{
    if(pointer?.id!==event.pointerId) return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    const distance=Math.hypot(dx,dy);
    if(distance>=14) {
      gesture={axis:new T.Vector3(-dy,dx*.28,dx).normalize(),energy:clamp(distance/Math.max(80,performance.now()-pointer.at),.20,1)};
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
      const axis=input?.axis??new T.Vector3(.84,.32,.62).normalize();
      const energy=input?.energy??.55;
      const start=die.quaternion.clone(), end=settledDie(next);
      const spin=turn.clone();
      let hit=0;
      const startAt=performance.now();
      return new Promise(resolve=>{
        function frame(now) {
          if(id!==serial||signal.aborted) {resolve();return;}
          const elapsed=clamp((now-startAt)/duration);
          const t=tension ? 1-(1-elapsed)**1.63 : elapsed;
          if(elapsed===1||document.hidden||skip()) {set(next);resolve();return;}
          const stop=clamp((t-.62)/.31);
          const blend=stop*stop*(3-2*stop);
          const angle=(4.3+energy*1.7)*Math.PI*(1-(1-t)**2);
          spin.setFromAxisAngle(axis,angle);
          die.quaternion.copy(start).premultiply(spin).slerp(end,blend);
          const phase=t<.56?t/.56:t<.78?(t-.56)/.22:(t-.78)/.22;
          const height=Math.sin(Math.PI*phase)* (t<.56?.45:t<.78?.17:.043);
          die.position.set(Math.sin(t*Math.PI)*.20*(axis.z||1),.5+height+(1-blend)*.08,0);
          if(t>[.53,.758,.94][hit]) onBounce(hit++);
          draw();
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    },
  };
}
