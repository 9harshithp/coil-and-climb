import { Vector3 } from './vendor/three.js';

const vents=[[8.8,-10.35],[9.1,-4.5],[9.5,2.7],[-3.55,-9.45],[6.5,8.1]];

export function createVolcanicAtmosphere(host) {
  const canvas=document.createElement('canvas');
  canvas.className='volcanic-atmosphere';
  canvas.hidden=true;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  const ctx=canvas.getContext('2d'), point=new Vector3();
  const haze=document.createElement('canvas');
  haze.width=haze.height=96;
  const brush=haze.getContext('2d');
  const cloud=brush.createRadialGradient(48,48,4,48,48,48);
  cloud.addColorStop(0,'#ba9885d0');
  cloud.addColorStop(.55,'#9f837962');
  cloud.addColorStop(1,'#92767500');
  brush.fillStyle=cloud;brush.fillRect(0,0,96,96);
  return (camera,width,height,time,visible)=>{
    canvas.hidden=!visible;
    if(!visible) return;
    const w=Math.min(1100,Math.ceil(width)),h=Math.ceil(height*w/width);
    if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h;}
    ctx.clearRect(0,0,w,h);
    const screen=(x,y,z)=>{
      point.set(x,y,z).project(camera);
      return [(point.x+1)*w*.5,(1-point.y)*h*.5];
    };
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,w,h);
    for(const [index,[x,z]] of [[-5.20,-5.20],[5.20,-5.20],[5.20,5.20],[-5.20,5.20]].entries()) {
      const [px,py]=screen(x,.012,z);
      if(index===0) ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath();
    ctx.clip('evenodd');
    const seconds=time/1000;
    for(const [i,[x,z]] of vents.entries()) {
      for(let puff=0;puff<5;puff++) {
        const t=(seconds*.15+i*.37+puff*.2)%1;
        const [px,py]=screen(x+Math.sin(seconds*.57+i+t*3)*t*.57,-.96+t*2.86,z-t*.65);
        const size=(18+t*39)*w/975;
        ctx.globalAlpha=Math.sin(t*Math.PI)*.30;
        ctx.drawImage(haze,px-size*.5,py-size*.5,size,size);
      }
      for(let flake=0;flake<10;flake++) {
        const t=(seconds*(.26+flake*.017)+flake*.123+i*.33)%1;
        const [px,py]=screen(x+Math.cos(flake*2.3)*(.16+t*.65)+t*.54,-1+t*1.80,z+Math.sin(flake*1.7)*(.26+t*1.8));
        ctx.globalAlpha=(1-t)*(.35+.50*Math.sin(t*Math.PI));
        ctx.fillStyle=flake%3?'#ff843d':'#ffe3a2';
        ctx.beginPath();
        ctx.arc(px,py,(.75+flake%3*.34)*w/880,0,Math.PI*2); ctx.fill();
      }
    }
    ctx.restore();
  };
}
