import { Vector3 } from './vendor/three.js';

// Clip the weather to the scenery in screen space so the print stays clear,
// including when a flake would cross a tile in the angled projection.
export function createSnowfall(host) {
  const canvas=document.createElement('canvas');
  canvas.className='snowfall';
  canvas.hidden=true;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  const ctx=canvas.getContext('2d');
  const point=new Vector3();
  const flakes=Array.from({length:105},(_,i)=>[
    ((i*67)%113)/113*28-14, ((i*59)%109)/109*26-14,
    ((i*31)%107)/107, .33+(i%7)*.08, i*.67,
  ]);
  return (camera,width,height,time,visible)=>{
    canvas.hidden=!visible;
    if(!visible) return;
    const w=Math.min(1100,Math.ceil(width)), h=Math.ceil(height*w/width);
    if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h;}
    ctx.clearRect(0,0,w,h);
    const screen=(x,y,z)=>{
      point.set(x,y,z).project(camera);
      return [(point.x+1)*w*.5,(1-point.y)*h*.5];
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,w,h);
    for(const [i,[x,z]] of [[-5.16,-5.16],[5.16,-5.16],[5.16,5.16],[-5.16,5.16]].entries()) {
      const [px,py]=screen(x,.04,z);
      if(i===0) ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath();
    ctx.clip('evenodd');
    const seconds=time/1000;
    for(const [i,[x,z,phase,pace,offset]] of flakes.entries()) {
      const cycle=(phase+seconds*pace*.21)%1;
      const [a,b]=screen(x+.45*Math.sin(seconds*.67+offset)+cycle*.85,4.65-5.8*cycle,z);
      const radius=(.65+(i%4)*.37)*(w/850);
      ctx.globalAlpha=Math.sin(Math.PI*cycle)*(.46+(i%5)*.09);
      ctx.fillStyle=i%3?'#f0f8fa':'#bddeea';
      ctx.beginPath();
      ctx.ellipse(a,b,radius*.72,radius,0,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  };
}
