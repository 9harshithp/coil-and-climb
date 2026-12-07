import { Vector3 } from './vendor/three.js';
import { squareCenter } from './rules.js';

// Each profile has its own curve, body silhouette, and skull proportions.
// Entries follow the engine's seven existing Rainforest snake start squares.
const profiles = {
  24: [.43,2.4,.11,.23,.255,.99,1.10,1.05],
  33: [.41,2.85,.45,.18,.233,1.12,.84,1.08],
  58: [.49,2.0,-.17,.28,.270,.88,1.12,1.18],
  68: [.45,2.05,.43,.25,.232,1.20,.85,.95],
  70: [.41,2.92,.10,.22,.252,.97,1.20,1.08],
  84: [.43,2.38,-.24,.29,.245,1.06,.92,1.02],
  95: [.46,2.58,.14,.21,.246,.96,1.03,.94],
};
export function snakeLook(square) {
  const [,,,,radius,width,height,length]=(profiles[square]??[,,,,.238,1,1,1]);
  return {radius,width,height,length};
}
export function rainforestSnakePoint(from,to,t) {
  const [x,z]=squareCenter(from);
  const [endX,endZ]=squareCenter(to);
  if(t===0)return new Vector3(x,.73,z);
  if(t===1)return new Vector3(endX,.045,endZ);
  const [amplitude,frequency,phase,lift]=profiles[from]??[.43,2.4,.10,.22];
  const dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
  const arc=Math.sin(Math.PI*t);
  const wave=amplitude*arc*Math.sin(Math.PI*frequency*t+phase);
  const crest=Math.sin(Math.PI*2*t+phase)**2;
  return new Vector3(x+dx*t-dz/length*wave,
    .045+.685*Math.exp(-t*11)+arc*(.105+crest*lift),
    z+dz*t+dx/length*wave);
}
export const START_TRAY=[-3.56,-.113,6.12];
export function showcaseStart(index) {
  return [START_TRAY[0]+(index===0?-.73:.73),-.035,START_TRAY[2]+.07];
}

export function fitRainforestCamera(camera,width,height,azimuth,elevation) {
  const target=new Vector3(-.10,-.32,.49);
  const distance=16.0;
  camera.aspect=width/height;
  camera.zoom=1;
  camera.clearViewOffset();
  camera.position.set(
    target.x+distance*Math.cos(elevation)*Math.sin(azimuth),
    target.y+distance*Math.sin(elevation),
    target.z+distance*Math.cos(elevation)*Math.cos(azimuth),
  );
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const hull=[];
  for(const x of [-5.64,5.64]) for(const y of [-1.21,.04]) for(const z of [-5.64,5.64]) hull.push(new Vector3(x,y,z));
  for(const x of [-5.48,-1.61]) for(const y of [-.42,1.67]) for(const z of [5.38,6.86]) hull.push(new Vector3(x,y,z));
  for(const square of Object.keys(profiles)) {
    const [x,z]=squareCenter(+square);
    hull.push(new Vector3(x,1.16,z));
  }
  const projected=hull.map(vertex=>vertex.project(camera));
  const bounds=axis=>[Math.min(...projected.map(p=>p[axis])),Math.max(...projected.map(p=>p[axis]))];
  const [left,right]=bounds('x'),[bottom,top]=bounds('y');
  const screenTop=width<560?.77:.81;
  const screenBottom=-.92;
  const horizontal=width<560?1.88:1.87;
  const zoom=Math.min(horizontal/(right-left),(screenTop-screenBottom)/(top-bottom));
  camera.zoom=zoom;
  const xOffset=(left+right)*zoom*width/4;
  const yOffset=((screenTop+screenBottom)/2-(top+bottom)*zoom/2)*height/2;
  camera.setViewOffset(width,height,xOffset,yOffset,width,height);
}
