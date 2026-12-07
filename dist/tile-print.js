import { PerspectiveCamera, Vector3 } from './vendor/three.js';
import { squareCenter } from './rules.js';
import { fitRainforestCamera } from './rainforest-art.js';

const width=1200, height=800, stride=width+1;
const poses=[[.19,.67],[0,Math.PI/2-.018]];
const inset=4;
const sizes=[38,35,32,29,26,23,20,18];

function routeSilhouette(routes, fitCamera, azimuth, elevation) {
  const camera=new PerspectiveCamera(37,width/height,.5,100);
  fitCamera(camera,width,height,azimuth,elevation);
  const point=new Vector3();
  const screen=(x,y)=>[(x+1)*width/2,(1-y)*height/2];
  const mask=document.createElement('canvas');
  mask.width=width;
  mask.height=height;
  const ctx=mask.getContext('2d',{willReadFrequently:true});
  routes.updateWorldMatrix(true,true);
  routes.traverseVisible(mesh=>{
    if(!mesh.isMesh) return;
    ctx.beginPath();
    const positions=mesh.geometry.attributes.position;
    const vertices=Array.from({length:positions.count},(_,i)=>{
      point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).project(camera);
      return screen(point.x,point.y);
    });
    const index=mesh.geometry.index?.array;
    for(let i=0;i<(index?.length??vertices.length);i+=3) {
      const [a,b,c]=[i,i+1,i+2].map(j=>vertices[index?.[j]??j]);
      const clockwise=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])>0;
      const second=clockwise?b:c, third=clockwise?c:b;
      ctx.moveTo(a[0],a[1]);
      ctx.lineTo(second[0],second[1]);
      ctx.lineTo(third[0],third[1]);
      ctx.closePath();
    }
    ctx.fill();
  });
  const alpha=ctx.getImageData(0,0,width,height).data;
  const area=new Uint32Array(stride*(height+1));
  for(let y=0;y<height;y++) {
    let row=0;
    for(let x=0;x<width;x++) {
      row+=Number(alpha[(y*width+x)*4+3]>0);
      area[(y+1)*stride+x+1]=area[y*stride+x+1]+row;
    }
  }
  return (x,z,w,h)=>{
    const box=[[x,z],[x+w,z],[x+w,z+h],[x,z+h]].map(([gx,gz])=>{
      point.set(gx,.003,gz).project(camera);
      return screen(point.x,point.y);
    });
    const left=Math.max(0,Math.floor(Math.min(...box.map(p=>p[0])))-1);
    const right=Math.min(width,Math.ceil(Math.max(...box.map(p=>p[0])))+1);
    const top=Math.max(0,Math.floor(Math.min(...box.map(p=>p[1])))-1);
    const bottom=Math.min(height,Math.ceil(Math.max(...box.map(p=>p[1])))+1);
    const sum=(l,r,t,b)=>area[b*stride+r]-area[b*stride+l]-area[t*stride+r]+area[t*stride+l];
    if(!sum(left,right,top,bottom)) return 0;
    let cover=0;
    for(let y=top;y<bottom;y++) {
      const crossings=[];
      for(let i=0;i<4;i++) {
        const [ax,ay]=box[i], [bx,by]=box[(i+1)%4];
        if(y+.5<Math.min(ay,by)||y+.5>=Math.max(ay,by)) continue;
        crossings.push(ax+(bx-ax)*(y+.5-ay)/(by-ay));
      }
      if(crossings.length<2) continue;
      const l=Math.max(left,Math.floor(Math.min(...crossings))-1);
      const r=Math.min(right,Math.ceil(Math.max(...crossings))+1);
      cover+=sum(l,r,y,y+1);
    }
    return cover;
  };
}

function candidates(w,h,limitY) {
  const right=128-inset-w, bottom=limitY-h;
  const points=[];
  for(let y=inset;y<=bottom;y+=3) {
    for(let x=inset;x<=right;x+=3) points.push([x,y]);
    points.push([right,y]);
  }
  for(let x=inset;x<=right;x+=3) points.push([x,bottom]);
  return [[10,12],[right,12],[10,bottom],[right,bottom],...points]
    .filter(([x,y])=>x>=inset&&y>=inset&&x<=right&&y<=bottom);
}

export function makeTilePrint(routes,ctx,camera={fit:fitRainforestCamera,poses}) {
  const masks=camera.poses.map(pose=>routeSilhouette(routes,camera.fit,...pose));
  const labels=[new Map(),new Map()];
  const unresolved=[[],[]];
  for(let square=1;square<=100;square++) {
    const [x,z]=squareCenter(square);
    const limitY=square===1||square===100?96:122;
    function fit(check,minSize=18,condense=1) {
      let best;
      for(const size of sizes) {
        if(size<minSize) break;
        const font=`900 ${size}px system-ui`;
        ctx.font=font;
        ctx.textBaseline='alphabetic';
        ctx.textAlign='left';
        const metrics=ctx.measureText(String(square));
        const w=(metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight)*condense+4;
        const h=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent+4;
        for(const [dx,dz] of candidates(w,h,limitY)) {
          const box=[x-.5+dx/128,z-.5+dz/128,w/128,h/128];
          const overlap=check.reduce((total,hit)=>total+hit(...box),0);
          if(best&&overlap>=best.overlap) continue;
          best={font,condense,dx:dx+metrics.actualBoundingBoxLeft*condense+2,
            dy:dz+metrics.actualBoundingBoxAscent+2,overlap};
          if(overlap===0) return best;
        }
      }
      return best;
    }
    const shared=fit(masks,32);
    for(const [view,mask] of masks.entries()) {
      let label=shared.overlap===0?shared:fit([mask],24);
      if(label.overlap) label=fit([mask],20,.76);
      if(label.overlap) label=fit([mask],18,.58);
      if(label.overlap) unresolved[view].push(square);
      labels[view].set(square,label);
    }
  }
  return {labels,unresolved};
}
