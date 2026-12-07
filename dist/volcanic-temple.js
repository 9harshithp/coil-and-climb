import { BufferGeometry, DoubleSide, Float32BufferAttribute, MeshStandardMaterial } from './vendor/three.js';
import { bevelProfile } from './rainforest-table.js';

const ground=-1.25;
const TAU=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));

function randomSource(seed) {
  return ()=> {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function image(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
}

function linear(hex) {
  return [1,3,5].map(index=>{
    const value=parseInt(hex.slice(index,index+2),16)/255;
    return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;
  });
}

function geometry(points,faces,colors,uv) {
  const mesh=new BufferGeometry();
  mesh.setAttribute('position',new Float32BufferAttribute(points,3));
  if(colors) mesh.setAttribute('color',new Float32BufferAttribute(colors,3));
  if(uv) mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
  mesh.setIndex(faces);
  mesh.computeVertexNormals();
  return mesh;
}

export function volcanicMaterials(imageMaterial) {
  const cache=new Map();
  return tint=>{
    if(cache.has(tint)) return cache.get(tint);
    const canvas=image(512,512), ctx=canvas.getContext('2d');
    const random=randomSource(39857);
    ctx.fillStyle=tint;
    ctx.fillRect(0,0,512,512);
    for(let i=0;i<3400;i++) {
      ctx.fillStyle=i%3?'#b6a08a20':'#0c091041';
      const size=1+random()*11;
      ctx.fillRect(random()*512,random()*512,size,size*.53);
    }
    for(let i=0;i<22;i++) {
      const x=random()*512, y=random()*512, direction=random()*TAU;
      ctx.beginPath();ctx.moveTo(x,y);
      let px=x,py=y;
      for(let j=0;j<4;j++) {
        const angle=direction+(random()-.5)*1.11;
        const advance=12+random()*28;
        px+=Math.cos(angle)*advance;
        py+=Math.sin(angle)*advance;
        ctx.lineTo(px,py);
      }
      ctx.strokeStyle=i%3?'#160d1368':'#b1976f73';
      ctx.lineWidth=i%4===0?2.5:1.2;
      ctx.stroke();
    }
    const material=imageMaterial(canvas,{roughness:.95});
    cache.set(tint,material);
    return material;
  };
}

export const lavaHeat=(time,offset)=>.5+.5*Math.sin(offset*19-time*.00185)*Math.cos(offset*5-time*.0011);

function makeLava(imageMaterial) {
  const width=384,height=1152;
  const canvas=image(width,height), ctx=canvas.getContext('2d',{willReadFrequently:true});
  const ribbon=image(width,1536), detail=image(width,1536);
  const random=randomSource(4389);
  const spots=Array.from({length:45},()=>[random(),random(),.02+random()*.15,.016+random()*.08,random()*TAU]);
  const pores=Array.from({length:400},()=>[random()*width,random()*detail.height,1+random()*10]);
  function bakeFlow(target,base) {
    const brush=target.getContext('2d');
    brush.fillStyle=base;
    brush.fillRect(0,0,target.width,target.height);
    for(const [u,v,sx,sy,angle] of spots) {
      for(const wrap of [-1,0,1]) {
        brush.save();
        brush.translate(u*width,(v+wrap)*target.height);
        brush.rotate(angle*.13-.43);
        brush.scale(width*sx,target.height*sy);
        const light=brush.createRadialGradient(0,0,.05,0,0,1);
        light.addColorStop(0,'#ffe697dd');
        light.addColorStop(.26,'#ffad39dc');
        light.addColorStop(.59,'#f45b20c9');
        light.addColorStop(1,'#e22a0b00');
        brush.fillStyle=light;brush.fillRect(-1,-1,2,2);
        brush.restore();
      }
    }
    brush.lineWidth=1.4;
    for(const [x,y,size] of pores) {
      brush.strokeStyle=size>4?'#401922a1':'#ffd698aa';
      brush.beginPath();
      brush.moveTo(x-size*.4,y);
      brush.lineTo(x+size*.11,y+size*.43);
      brush.lineTo(x+size*.58,y+size*.75);
      brush.stroke();
    }
  }
  bakeFlow(ribbon,'#ce3c1c');
  bakeFlow(detail,'#73251b');
  const banks=ctx.createLinearGradient(0,0,width,0);
  for(const [at,color] of [[0,'#391422'],[.12,'#6b2d218c'],[.25,'#d94a1800'],[.75,'#cc3b1400'],[.93,'#60232699'],[1,'#331423']]) banks.addColorStop(at,color);
  function layer(source,y,h) {
    const shift=((y%source.height)+source.height)%source.height;
    const part=Math.min(h,source.height-shift);
    const split=part/h*height;
    ctx.drawImage(source,0,shift,width,part,0,0,width,split);
    if(part<h) ctx.drawImage(source,0,0,width,h-part,0,split,width,height-split);
  }
  let material,next=0;
  function update(time) {
    if(time<next) return;
    next=time+66;
    ctx.globalAlpha=1;
    layer(ribbon,480-time*.074,1140);
    ctx.globalAlpha=.35;
    layer(detail,229-time*.101,1480);
    ctx.globalAlpha=1;
    ctx.fillStyle=banks;
    ctx.fillRect(0,0,width,height);
    if(material) {
      material.userData.image=ctx.getImageData(0,0,width,height);
      material.map.needsUpdate=true;
    }
  }
  update(0);
  material=imageMaterial(canvas,{roughness:.54,emissive:'#ffd1a0',emissiveIntensity:.77});
  material.emissiveMap=material.map;
  material.userData.unlit=true;
  material.userData.disposeWithMesh=true;
  return {material,update};
}

export function buildVolcanicTemple(parent,{add,solid,bar,surface,imageMaterial,basalt,photo},effects) {
  const random=randomSource(83614);
  const shape=(kind,color,point,scale,options)=>solid(parent,kind,color,point,scale,options);
  const beam=(color,from,to,width,kind)=>bar(parent,color,from,to,width,kind);
  const groundMaterial=new MeshStandardMaterial({vertexColors:true,roughness:.94,side:DoubleSide});
  groundMaterial.userData.rgb=[255,255,255];
  const ash=linear('#60515b'), basaltTone=linear('#3e444c'), warm=linear('#dd7838');
  const brightStone=basalt('#ddd9d2');
  const heatedBasalt=new MeshStandardMaterial({map:brightStone.map,roughness:.93});
  heatedBasalt.vertexColors=true;
  heatedBasalt.side=DoubleSide;
  heatedBasalt.userData.rgb=[255,255,255];
  heatedBasalt.userData.image=brightStone.userData.image;
  heatedBasalt.userData.modulateTexture=true;
  const shoreline=[];
  function rock(x,z,rx,rz,height,{lift=0,hot=null,riverside=1,phase=0}={}) {
    const points=[],faces=[],light=[],uv=[];
    const facets=6+Math.floor(random()*5);
    const angles=Array.from({length:facets},(_,i)=>[
      (i+(random()-.5)*.45)*TAU/facets+phase,
      .82+random()*.33, (random()-.5)*.19,
    ]);
    for(const [row,[level,radius]] of [[.02,.78],[.34,1],[.70,.81],[.93,.54],[1,.012]].entries()) {
      for(let i=0;i<=facets;i++) {
        const [angle,span,shear]=angles[i%facets];
        points.push(x+Math.cos(angle)*rx*radius*span+level*.13*rx,
          ground+lift+height*(level+shear),
          z+Math.sin(angle)*rz*radius*span-level*.084*rz);
        uv.push(i/facets,row*.245);
        const dye=clamp(.36+Math.cos(angle+.7)*.19+shear);
        light.push(...basaltTone.map((value,c)=>mix(value,ash[c],dye)));
        if(row===0||i===facets) continue;
        const a=(row-1)*(facets+1)+i,b=a+facets+1;
        faces.push(a,b,a+1,a+1,b,b+1);
      }
    }
    const mesh=geometry(points,faces,hot===null?null:light,uv);
    if(hot!==null) {
      const base=mesh.getAttribute('color');
      shoreline.push({base,light,points,offset:hot,center:x,riverside,rx,height});
    }
    return add(hot===null?parent:effects,mesh,hot===null?basalt('#51505a'):heatedBasalt,[0,0,0],[1,1,1],{receives:true,casts:height>.62});
  }

  function ridge(front,peaks,depth,far) {
    const points=[],faces=[],colors=[];
    const steps=46,rows=14;
    const crest=linear(far?'#846671':'#6b4c58'), foot=linear(far?'#473e4d':'#342f39');
    for(let j=0;j<=rows;j++) for(let i=0;i<=steps;i++) {
      const x=-25+50*i/steps;
      const z=front-j*depth/rows;
      const hill=Math.max(0,...peaks.map(([at,h,w])=>h*(1-Math.abs(x-at)/w)));
      const y=Math.max(0,(hill+Math.cos(x*1.67+j*.31)*.49+Math.sin(x*.52-j*.53)*.62)*Math.sin(j/rows*Math.PI)**1.25);
      points.push(x,ground+y,z);
      const t=clamp(y/(far?3.2:2.45)+Math.sin(x*.61-j*.34)*.17);
      colors.push(...foot.map((value,c)=>mix(value,crest[c],t)));
      if(i&&j) {
        const a=j*(steps+1)+i;
        faces.push(a,a-steps-2,a-1,a,a-steps-1,a-steps-2);
      }
    }
    add(parent,geometry(points,faces,colors),groundMaterial,[0,0,0],[1,1,1],{casts:false});
  }
  ridge(-14.3,[[-18,3.4,7],[-10,3.4,6.1],[-2,4.0,6],[2,3.9,5],[9,3.0,8],[17,3.8,7]],5.7,true);
  ridge(-10.4,[[-17,3.1,8],[-9.1,2.74,6],[-2.8,1.42,4],[5.2,2.8,5],[12.9,3.4,7],[19,2.8,7]],5.2,false);

  const channel=[[9.25,-13.5,1.02],[8.18,-10.2,1.41],[7.22,-8.0,1.43],[8.00,-5.55,1.34],[7.45,-3.18,1.37],
    [7.29,-.58,1.51],[8.08,1.64,1.58],[7.63,4.06,1.39],[7.18,6.13,1.37],[6.44,8.31,1.42],
    [4.30,9.8,1.63],[1.01,10.87,1.30]];
  const lava=makeLava(imageMaterial);
  const points=[], faces=[], uv=[], distance=[0];
  for(let i=1;i<channel.length;i++) {
    distance.push(distance[i-1]+Math.hypot(channel[i][0]-channel[i-1][0],channel[i][1]-channel[i-1][1]));
  }
  for(const [i,[x,z,width]] of channel.entries()) {
    points.push(x-width,ground+.075,z,x+width,ground+.075,z);
    const offset=distance[i]/distance.at(-1);
    uv.push(0,1-offset,1,1-offset);
    if(i) {const a=i*2-2;faces.push(a,a+2,a+1,a+1,a+2,a+3);}
    for(const side of [-1,1]) {
      const rx=.42+random()*.40, rz=.56+random()*.91;
      const stagger=(random()-.45)*.92;
      rock(x+side*(width+.19+stagger*.15),z+.23+stagger,rx,rz,.25+random()*.49,
        {hot:offset,riverside:side,phase:i*.63+stagger});
      if(i%2===0) rock(x+side*(width+.72),z-.31,rx*.84,rz*.72,.32+random()*.31,{phase:-i*.52});
    }
  }
  add(effects,geometry(points,faces,null,uv),lava.material,[0,0,0],[1,1,1],{casts:false});

  for(const [x,z,rx,rz,h] of [
    [-8.8,-7.3,2.1,2.5,1.18],[-10.6,-4.1,2.4,2.0,1.47],[-8.32,-1.7,1.73,2.3,.82],
    [-7.65,2.14,1.6,2.15,1.09],[-8.87,5.14,2.2,1.6,1.42],[-6.8,7.22,1.1,.84,.76],
    [-4.27,7.92,1.38,1.02,.65],[-1.38,7.2,.91,.72,.41],[1.9,7.62,1.17,.82,.51],
    [11.51,-6.78,2.05,2.4,1.55],[10.23,-2.2,1.24,2.16,.85],[10.97,1.92,1.82,1.97,.95],
    [11.22,5.95,2.12,1.77,1.28],[9.29,8.10,1.7,1.23,.74],
  ]) {
    rock(x,z,rx,rz,h,{phase:random()*TAU});
    rock(x+rx*.42,z-rz*.28,rx*.62,rz*.61,h*.72,{lift:h*.15,phase:random()*TAU});
    for(let i=0;i<3;i++) {
      const chip=.19+random()*.36;
      rock(x+(random()-.5)*rx*2.45,z+(random()-.5)*rz*2.1,chip*1.49,chip,chip*1.09,{phase:random()*TAU});
    }
  }
  for(const [x,z,s] of [[-6.24,.54,.53],[-6.1,4.74,.38],[-5.5,6.37,.31],[4.7,6.78,.5],[5.78,3.9,.33],[-5.97,-4.26,.41]]) {
    rock(x,z,s*1.31,s*1.42,s,{phase:random()*TAU});
    rock(x-.29,z+.53,s*.75,s*.86,s*.61,{phase:-x});
  }

  const dark=basalt('#464049'), brick=basalt('#635259'), face=basalt('#756267'), gold=surface('#a77e55',{roughness:.69,metalness:.22});
  const lamp=surface('#ec8b3d',{roughness:.54,emissive:'#fd581d',emissiveIntensity:.56});
  function tier(x,z,y,w,d,h,material) {
    add(parent,bevelProfile([[y,w*.93,d*.93,.14],[y+h*.17,w,d,.20],[y+h*.81,w,d,.19],[y+h,w*.91,d*.90,.14]]),
      material,[x,0,z],[1,1,1],{receives:true});
  }
  function block(at,size,material) {
    const stone=shape('box','#665058',at,size,{receives:true});
    stone.material=material;
    return stone;
  }
  const center=-.37;
  for(let i=0;i<4;i++) {
    tier(center,-8.45-i*.28,ground+.15+i*.49,6.2-i*.61,2.91-i*.43,.52,i%2?brick:dark);
    tier(center,-8.48-i*.28,ground+.57+i*.49,6.33-i*.61,3.02-i*.42,.14,i%2?brick:face);
    if(i<3) for(const side of [-1,1]) {
      for(let j=0;j<3;j++) {
        const x=center+side*(.92+j*.62-i*.19);
        block([x,ground+.39+i*.49,-6.96-i*.53],[.45,.27,.055],j%2?brick:face).rotation.y=side*.018;
      }
    }
  }
  for(let i=0;i<7;i++) {
    block([center,ground+.12+i*.182,-6.13-i*.28],[1.65-i*.034,.23,.40],i%2?face:brick);
  }
  tier(center,-9.87,ground+2.10,2.69,1.83,1.01,dark);
  tier(center,-9.87,ground+2.96,2.88,2.07,.22,face);
  tier(center,-9.9,ground+3.12,2.58,1.90,.20,brick);
  tier(center,-9.91,ground+3.30,2.12,1.60,.105,face);
  tier(center,-9.9,ground+3.36,1.57,1.18,.055,gold);
  const facadeZ=-8.79;
  block([center,ground+2.54,facadeZ],[1.65,.91,.16],brick);
  block([center,ground+2.54,facadeZ+.093],[.82,.71,.08],dark);
  const door=shape('box','#2d222b',[center,ground+2.57,facadeZ+.141],[.68,.58,.051]);
  door.material=photo('wood','#563f40');
  for(const side of [-1,1]) {
    for(const range of [[.45,1.06],[1.33,1.86]]) for(let i=0;i<4;i++) {
      const [from,to]=range;
      const x=center+side*mix(from,to,i/3);
      const z=-8.10;
      const relief=block([x,ground+2.03,z],[.13,.13,.047],i%3===0?gold:dark);
      relief.rotation.z=Math.PI/4;
    }
    for(let i=0;i<5;i++) {
      const x=center+side*(.74-i*.021), y=ground+2.20+i*.152;
      block([x,y,facadeZ+.098],[.23,.121,.205],i%2?face:brick).rotation.z=side*i*.016;
    }
    const cut=shape('box','#d8a05d',[center+side*.19,ground+2.62,facadeZ+.177],[.032,.42,.022]);
    cut.material=lamp;
    for(const [x,z,h,w] of [[center+side*3.17,-8.12,1.78,.78],[center+side*4.02,-9.42,1.25,.68]]) {
      tier(x,z,ground+.17,w,w,h,brick);
      tier(x,z,ground+h+.11,w+.22,w+.21,.19,face);
      const relief=block([x,ground+h*.73,z+w*.51],[.24,.28,.10],gold);
      relief.rotation.z=Math.PI/4;
    }
    const brazierX=center+side*1.03;
    block([brazierX,ground+.49,-6.27],[.26,.69,.33],dark);
    shape('disc','#1d2932',[brazierX,ground+.86,-6.27],[.28,.10,.28]);
    const flame=shape('rock','#ef8a38',[brazierX,ground+.96,-6.27],[.15,.23,.13],{casts:false});
    flame.material=lamp;
  }
  const crest=block([center,ground+3.05,facadeZ+.07],[.27,.27,.113],gold);
  crest.rotation.z=Math.PI/4;
  beam('#211f28',[center-.44,ground+2.86,facadeZ+.13],[center+.44,ground+2.86,facadeZ+.13],.041,'box');

  function animate(time) {
    lava.update(time);
    for(const {base,light,points,offset,center,riverside,rx,height} of shoreline) {
      const pulse=.20+.41*lavaHeat(time,offset);
      for(let i=0;i<base.count;i++) {
        const edge=clamp(.45+(center-points[i*3])*riverside/rx*.56);
        const rise=clamp((points[i*3+1]-ground)/height);
        const heat=pulse*edge*(1-rise*.45);
        base.setXYZ(i,mix(light[i*3],warm[0],heat),mix(light[i*3+1],warm[1],heat),mix(light[i*3+2],warm[2],heat));
      }
      base.needsUpdate=true;
    }
  }
  animate(0);
  return animate;
}
