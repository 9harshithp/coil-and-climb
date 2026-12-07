import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, DoubleSide, Vector3 } from './vendor/three.js';
import { bevelProfile } from './rainforest-table.js';

const ground=-1.25, tau=Math.PI*2;
const clamp=(t,min=0,max=1)=>Math.max(min,Math.min(max,t));
const mix=(a,b,t)=>a+(b-a)*t;

function randomSource(seed) {
  return ()=> {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function linear(hex) {
  return [0,2,4].map(index=>{
    const t=parseInt(hex.slice(index+1,index+3),16)/255;
    return t<=.04045?t/12.92:((t+.055)/1.055)**2.4;
  });
}

function vertexSurface(roughness=.82) {
  const material=new MeshStandardMaterial({vertexColors:true,roughness,side:DoubleSide});
  material.userData.rgb=[255,255,255];
  return material;
}

function meshData(points, faces, tones, uv) {
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  if(tones) geometry.setAttribute('color',new Float32BufferAttribute(tones,3));
  if(uv) geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function frozenStream(imageMaterial) {
  const image=document.createElement('canvas');
  image.width=512;image.height=1024;
  const ctx=image.getContext('2d'), random=randomSource(93);
  const edge=ctx.createLinearGradient(0,0,512,0);
  for(const [at,color] of [[0,'#d7e7ea'],[.12,'#9cc7d5'],[.34,'#5888a2'],[.58,'#6c9cb5'],[.82,'#8bb5c6'],[1,'#ecf4f2']]) edge.addColorStop(at,color);
  ctx.fillStyle=edge;ctx.fillRect(0,0,512,1024);
  for(let i=0;i<2800;i++) {
    ctx.fillStyle=i%2?'#e1f5f719':'#234a6818';
    ctx.fillRect(random()*512,random()*1024,2+random()*8,1+random()*3);
  }
  for(const [x,y] of [[130,120],[370,307],[115,453],[352,660],[178,812],[308,918]]) {
    for(let i=0;i<5;i++) {
      let px=x,py=y;
      const angle=i*tau/5+random();
      ctx.beginPath();ctx.moveTo(px,py);
      const count=2+Math.floor(random()*4);
      for(let section=0;section<count;section++) {
        px+=Math.cos(angle+random()*.56)*37;
        py+=Math.sin(angle+random()*.53)*35;
        ctx.lineTo(px,py);
      }
      ctx.strokeStyle=i%2?'#e1f5f5af':'#355c7790';
      ctx.lineWidth=1+random()*2;
      ctx.stroke();
    }
  }
  return imageMaterial(image,{roughness:.48});
}

export function buildSnowFortress(parent,{add,solid,bar,photo,imageMaterial,surface},effects) {
  const random=randomSource(94031);
  const shape=(kind,color,point,scale)=>solid(parent,kind,color,point,scale);
  const beam=(color,from,to,width,kind)=>bar(parent,color,from,to,width,kind);
  const snow=vertexSurface();
  const warm=linear('#efbc87');
  const shade=linear('#8daebe'), powder=linear('#edf1ee');
  const torches=[[-2.17,-7.05],[1.77,-7.05]];
  const litSnow=[];
  const flicker=(time,i)=>Math.sin(time*.016+i*2)*.08 + Math.sin(time*.034-i)*.045;
  function snowbank(x,z,rx,rz,rise,base=ground) {
    const points=[],faces=[],colors=[],spill=[];
    const count=12;
    const offsets=Array.from({length:count},()=>.87+random()*.23);
    for(const [row,scale] of [1,.73,.38,.035].entries()) {
      for(let i=0;i<count;i++) {
        const theta=i*tau/count;
        const radius=scale*offsets[i];
        const px=x+Math.sin(theta)*rx*radius, pz=z+Math.cos(theta)*rz*radius;
        points.push(px,base+rise*[.02,.31,.88,1][row],pz);
        const light=clamp(.37+row*.16+Math.cos(theta+.3)*.19);
        const weights=torches.map(([tx,tz])=>clamp(1-Math.hypot(px-tx,pz-tz)/1.9));
        const index=weights[0]>=weights[1]?0:1;
        const glow=weights[index]*.45;
        const cold=shade.map((value,c)=>mix(value,powder[c],light));
        colors.push(...cold.map((value,c)=>mix(value,warm[c],glow)));
        spill.push({index,glow,cold});
        if(row===0) continue;
        const a=(row-1)*count+i, b=(row-1)*count+(i+1)%count;
        faces.push(a,b,a+count,b,b+count,a+count);
      }
    }
    const geometry=meshData(points,faces,colors);
    const dynamic=spill.some(({glow})=>glow>0);
    if(dynamic) litSnow.push({color:geometry.getAttribute('color'),spill});
    return add(dynamic?effects:parent,geometry,snow,[0,0,0],[1,1,1],{receives:true,casts:rise>.43});
  }
  function ridge(peaks,far) {
    const points=[],colors=[],faces=[];
    const columns=45, rows=14;
    const snowTint=linear(far?'#c4d9e3':'#dce8ea');
    const slate=linear(far?'#829ebc':'#627e97');
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
      const x=-24+48*i/columns;
      const z=(far?-13.9:-10.3)-j*(far?.44:.39);
      const falloff=Math.sin(Math.PI*j/rows)**1.25;
      const profile=Math.max(0,...peaks.map(([at,height,width])=>height*(1-Math.abs(x-at)/width)));
      const erosion=(Math.sin(x*1.72+j*.4)*.47+Math.cos(x*.7-j*.71)*.56)*falloff;
      const y=ground+Math.max(0,profile*falloff+erosion);
      points.push(x,y,z);
      const stripe=Math.sin(x*1.08+j*.56)*.18+Math.sin(x*.43-j*1.15)*.11;
      const weight=clamp((y-ground)/(far?3.4:2.8)+stripe-.08);
      colors.push(...slate.map((color,c)=>mix(color,snowTint[c],weight)));
      if(i&&j) {
        const a=j*(columns+1)+i;
        faces.push(a,a-columns-2,a-1,a,a-columns-1,a-columns-2);
      }
    }
    add(parent,meshData(points,faces,colors),snow,[0,0,0],[1,1,1],{casts:false});
  }
  ridge([[-19,3.1,7],[-12,3.7,7],[-4.2,2.23,7],[2.7,3.8,6],[10,2.72,8],[17.6,3.7,9]],true);
  ridge([[-17.1,2.7,8],[-9,3.02,6.2],[-3.1,1.45,5.8],[5.4,2.4,5],[12.6,3.6,8],[18.8,3.4,7]],false);

  const creek=[
    [8.5,-13.7,1.35],[7.3,-10.8,1.38],[8.9,-8.4,1.41],[8.2,-5.8,1.50],[7.0,-3.2,1.38],
    [7.7,-.7,1.52],[8.1,1.6,1.57],[7.5,4.2,1.39],[8.0,6.7,1.55],[6.0,9.0,1.77],[3.5,10.2,1.42],
  ];
  const ripple=frozenStream(imageMaterial);
  ripple.userData.disposeWithMesh=true;
  const points=[],faces=[],uv=[];
  for(const [i,[x,z,width]] of creek.entries()) {
    points.push(x-width,ground+.081,z,x+width,ground+.081,z);
    uv.push(0,1-i/(creek.length-1),1,1-i/(creek.length-1));
    if(i) { const a=i*2-2;faces.push(a,a+2,a+1,a+1,a+2,a+3); }
    if(i>0&&i<creek.length-1) for(const side of [-1,1]) {
      snowbank(x+side*(width+.42),z,.92+random()*.32,1.1+random()*.54,.15+random()*.17);
    }
  }
  add(parent,meshData(points,faces,null,uv),ripple,[0,0,0],[1,1,1],{casts:false,receives:true});

  const oak='#4a4a48', needleColors=['#223f42','#2c4e48','#416054'];
  const crown=vertexSurface();
  function fir(x,z,size,lean,seed) {
    const picker=randomSource(seed);
    const y=ground+.17;
    beam(oak,[x,y,z],[x+lean,y+size,z-.12],size*.046);
    const points=[],faces=[],colors=[];
    const tips=5+Math.floor(picker()*3);
    const spread=.30+picker()*.095;
    const drift=linear(seed%2?'#dce8e7':'#b5ccd3'), needles=linear(needleColors[seed%3]);
    const tiers=5+Math.floor(picker()*3);
    for(let tier=0;tier<tiers;tier++) {
      const level=tier/(tiers-1);
      const at=y+size*(.22+.70*level);
      const cx=x+lean*level;
      const radius=size*spread*(1-level*.84);
      for(let b=0;b<tips;b++) {
        const theta=(b/tips+level*.34)*tau;
        const span=radius*(.64+picker()*.53);
        const dx=Math.cos(theta), dz=Math.sin(theta);
        const broad=span*(.23+picker()*.15);
        const tipY=at-size*(.036+picker()*.08);
        const base=points.length/3;
        points.push(cx,at+size*.17,z-.12*level,
          cx+dx*span*.64-dz*broad,at+size*.025,z+dz*span*.64+dx*broad,
          cx+dx*span,tipY,z+dz*span,
          cx+dx*span*.63+dz*broad,at+size*.025,z+dz*span*.63-dx*broad,
          cx+dx*span*.53,at+size*.061,z+dz*span*.54);
        const load=picker()>.29?.63:.23;
        for(const weight of [.17,load,.07,load*.67,load+.11]) {
          colors.push(...needles.map((color,c)=>mix(color,drift[c],clamp(weight))));
        }
        faces.push(base,base+1,base+4,base+1,base+2,base+4,base+2,base+3,base+4,base+3,base,base+4);
      }
    }
    add(parent,meshData(points,faces,colors),crown,[0,0,0],[1,1,1]);
  }
  const groves=[
    [-8.9,-8.2,2.7],[-7.7,-6.2,1.76],[-9.9,-3.9,2.52],[-7.65,-2.8,1.31],
    [-8.75,.36,2.31],[-7.49,2.51,1.59],[-8.33,5.6,1.94],[-6.61,7.64,1.27],
    [-4.3,9.4,1.05],[10.9,-7.05,2.23],[6.05,-9.05,1.53],[11.2,-3.7,2.11],
    [9.8,.37,1.29],[10.89,3.2,2.50],[9.82,6.17,1.63],[10.2,8.25,1.2],
  ];
  for(const [i,[x,z,size]] of groves.entries()) {
    snowbank(x,z,size*.49,size*.41,.14+random()*.3);
    fir(x,z,size,(random()-.5)*.5,731+i*17);
    if(i%3===0) fir(x+.63,z-.57,size*.56,-.16,22+i*5);
  }

  const rockMaterial=photo('stone','#657281');
  for(const [x,z,s,wide,tilt] of [
    [-6.85,-4.16,.81,1.7,.25],[-7.16,1.0,1.26,1.38,-.36],[-6.8,4.31,.64,1.65,.21],
    [-5.81,6.3,.47,.91,.43],[-1.0,8.2,.57,1.5,.39],[3.68,7.08,.63,1.56,-.37],
    [9.9,4.37,1.0,1.22,.36],[10.07,-2.62,.85,1.48,-.28],[7.99,-8.08,.77,1.21,.47],
  ]) {
    const stone=shape('rock','#687c88',[x,ground+.24*s,z],[s*wide,s*.63,s*.77]);
    stone.material=rockMaterial;
    stone.rotation.set(tilt,z,tilt*.51);
    snowbank(x+s*.18,z+s*.06,s*wide*.87,s*.71,s*.34,ground+s*.33);
    for(let i=0;i<3;i++) {
      const chip=shape('rock','#8594a0',[x+(random()-.5)*2.1*s,ground+.13,z+(random()-.5)*1.9*s],[.17+random()*.20,.13+random()*.12,.22]);
      chip.rotation.y=random()*tau;
    }
  }

  // The main gate sits between two curtain walls and three unequal towers.
  const wallShades=['#637b8c','#798c99','#5e7388','#87a0ad'];
  const stoneMaterials=wallShades.map(color=>photo('stone',color));
  const brick=(point,span,index)=>{
    const block=shape('box',wallShades[index%4],point,span);
    block.material=stoneMaterials[index%4];
    block.receiveShadow=true;
    return block;
  };
  const frosted=surface('#d8e8ea',{roughness:.88});
  const dressed=photo('stone','#6b8090');
  const blueIce=surface('#81afc7',{roughness:.43,metalness:.08});
  const lit=surface('#eeb76b',{emissive:'#db7827',emissiveIntensity:.45,roughness:.54});
  const hot=surface('#fff1aa',{emissive:'#fdb449',emissiveIntensity:.75,roughness:.51});
  function tier(x,z,y,w,d,h,material) {
    return add(parent,bevelProfile([[y,w*.95,d*.95,.11],[y+h*.15,w,d,.14],[y+h*.85,w,d,.14],[y+h,w*.95,d*.95,.10]]),
      material,[x,0,z],[1,1,1],{receives:true});
  }
  function window(x,y,z,w,h) {
    shape('box','#435464',[x,y,z-.025],[w+.20,h+.18,.12]);
    shape('box','#8e755e',[x,y-h*.46,z+.063],[w+.26,.105,.22]);
    shape('box','#ad845a',[x,y,z+.032],[w+.05,h+.04,.10]);
    solid(parent,'box','#eeb76b',[x,y,z+.097],[w,h,.042],{casts:false}).material=lit;
    solid(parent,'box','#fff1aa',[x+.023,y+.02,z+.125],[w*.50,h*.70,.038],{casts:false}).material=hot;
    shape('box','#655347',[x,y,z+.147],[.039,h+.03,.025]);
    shape('box','#655347',[x,y+.055,z+.149],[w+.03,.041,.027]);
  }
  function tower(x,z,w,h,accent) {
    const base=ground+.26;
    tier(x,z,base,w+.39,w+.29,.23,dressed);
    tier(x,z,base+.19,w,w,h-.42,dressed);
    for(const fraction of [.32,.58,.77]) {
      tier(x,z,base+h*fraction,w+.085,w+.085,.061,blueIce);
    }
    tier(x,z,base+h-.21,w+.23,w+.22,.17,frosted);
    tier(x,z,base+h-.08,w+.27,w+.24,.14,dressed);
    for(const dx of [-.38,.38]) for(const dz of [-.41,.41]) {
      brick([x+dx*w,base+h+.15,z+dz*w],[w*.28,.30,w*.22],accent);
      shape('box','#e0ecec',[x+dx*w,base+h+.328,z+dz*w],[w*.30,.075,w*.24]);
    }
    window(x,base+h*.61,z+w*.493,.30,.45);
    for(let i=0;i<5;i++) {
      const length=.11+random()*.19;
      const icicle=shape('spike','#9bbfd1',[x+(i-2)*w*.144,base+h-.22-length*.4,z+w*.57],[.045,length,.045]);
      icicle.rotation.z=Math.PI-.11+i*.027;
    }
  }

  snowbank(-.28,-8.59,5.7,1.94,.51);
  const wallZ=-8.02;
  for(const [lo,hi] of [[-5.91,-1.34],[1.1,5.45]]) {
    const length=hi-lo;
    for(let row=0;row<4;row++) {
      const count=7+(row%2);
      const pitch=length/count;
      for(let i=0;i<count;i++) {
        const x=lo+(i+.5)*pitch;
        const brickZ=wallZ+(random()-.5)*.09;
        brick([x,ground+.52+row*.27,brickZ],[pitch-.034,.253,.65],row+i);
      }
    }
    tier((lo+hi)/2,wallZ,ground+1.47,length+.13,.78,.14,blueIce);
    tier((lo+hi)/2,wallZ,ground+1.58,length+.21,.84,.11,frosted);
    for(let i=0;i<6;i++) if(i!==4||lo>0) {
      const x=lo+(i+.35)*length/6;
      brick([x,ground+1.83,wallZ],[.31,.34,.64],i);
      shape('box','#e1ebed',[x,ground+2.02,wallZ],[.33,.08,.66]);
    }
    window((lo+hi)/2,ground+1.13,wallZ+.32,.26,.36);
  }
  tower(-4.71,-8.72,1.55,2.94,1);
  tower(3.86,-8.66,1.35,2.65,2);
  tower(-.20,-9.28,1.94,3.56,3);
  for(const [x,z] of [[-3.56,-7.60],[2.55,-7.60]]) {
    const banner=shape('box','#86554c',[x,ground+1.08,z],[.28,.53,.027]);
    banner.rotation.z=x<0?.06:-.045;
    shape('box','#ae8e63',[x,ground+1.36,z+.014],[.39,.052,.045]);
    const badge=shape('box','#caa574',[x,ground+1.12,z+.017],[.081,.081,.022]);
    badge.rotation.z=Math.PI/4;
  }
  for(const [x,z,h] of [[-4.78,-8.79,.69],[3.92,-8.80,.53],[-.27,-9.32,.84]]) {
    const base=ground+(x<-2?3.08:x>2?2.78:3.68);
    const ice=shape('rock','#a4c9da',[x,base+.40,z],[.48,h,.44]);
    ice.material=blueIce;
    ice.rotation.y=.6;
  }

  const gateX=-.13, gateZ=-7.42;
  tier(gateX,-8.18,ground+.26,2.63,1.51,2.40,dressed);
  tier(gateX,-8.12,ground+2.52,2.75,1.65,.13,frosted);
  const gateY=ground+1.21;
  for(let row=0;row<5;row++) for(const side of [-1,1]) {
    brick([gateX+side*.91,ground+.44+row*.255,gateZ],[.36,.241,.38],row+side+1);
  }
  shape('box','#242c36',[gateX,ground+.86,gateZ+.20],[1.50,1.14,.08]);
  const portal=shape('disc','#242c36',[gateX,gateY,gateZ+.21],[.75,.09,.75]);
  portal.rotation.x=Math.PI/2;
  for(let i=0;i<9;i++) {
    const angle=(i+.5)*Math.PI/9;
    const block=brick([gateX+.91*Math.cos(angle),gateY+.91*Math.sin(angle),gateZ+.20],[.31,.35,.31],i);
    block.rotation.z=angle-Math.PI/2;
  }
  for(let i=-3;i<=3;i++) {
    const x=gateX+i*.18;
    const h=1.0+Math.sqrt(Math.max(.0,.51-(x-gateX)**2));
    const board=shape('box','#594c43',[x,ground+.28+h/2,gateZ+.263],[.14,h,.065]);
    board.material=photo('wood',i%2?'#73614c':'#655646');
  }
  for(const y of [ground+.63,ground+1.11]) {
    shape('box','#364553',[gateX,y,gateZ+.308],[1.27,.10,.062]);
    for(const x of [gateX-.54,gateX+.54]) shape('box','#ab8865',[x,y,gateZ+.352],[.072,.070,.040]);
  }

  for(let i=0;i<4;i++) {
    const step=brick([gateX,ground+.1+.047*i,-6.54-i*.20],[2.27-i*.12,.17,.43],i);
    step.rotation.y=(i-2)*.012;
  }
  const flames=[];
  for(const [x,z] of torches) {
    beam('#394753',[x,ground+.21,z],[x,ground+1.29,z],.079,'box');
    shape('disc','#69645a',[x,ground+1.29,z],[.171,.102,.171]);
    const outer=solid(effects,'rock','#eeb76b',[x,ground+1.46,z],[.141,.24,.136],{casts:false});
    outer.material=lit;
    outer.rotation.y=.73;
    const inner=solid(effects,'rock','#fff1aa',[x-.018,ground+1.49,z+.02],[.085,.17,.080],{casts:false});
    inner.material=hot;
    inner.rotation.y=.96;
    flames.push([outer,inner]);
    snowbank(x+.11,z+.23,.47,.43,.15);
  }
  for(const [x,z,rx,rz,rise] of [[-6.0,4.98,.65,.61,.22],[-5.97,6.45,.53,.74,.28],
    [-.79,6.6,.86,.59,.28],[.77,6.62,1.22,.71,.27],[4.15,6.37,1.31,.69,.36],
    [5.7,5.76,.54,.75,.24],[5.67,2.77,.56,1.07,.27],[-5.71,1.87,.56,1.0,.28]]) snowbank(x,z,rx,rz,rise);
  return time=>{
    const waves=torches.map((_,i)=>flicker(time,i));
    flames.forEach(([outer,inner],i)=>{
      const wave=waves[i];
      outer.scale.y=.24+wave*.88;
      outer.rotation.z=wave;
      inner.scale.y=.17-wave*.38;
      inner.rotation.z=-wave*1.9;
    });
    for(const {color,spill} of litSnow) {
      for(const [vertex,{index,glow,cold}] of spill.entries()) {
        const strength=glow*(1+waves[index]*1.65);
        color.setXYZ(vertex,mix(cold[0],warm[0],strength),mix(cold[1],warm[1],strength),mix(cold[2],warm[2],strength));
      }
      color.needsUpdate=true;
    }
  };
}

export function buildIceChute(routes,{add,solid,bar},curve) {
  const points=[], faces=[], colors=[];
  const rows=32;
  const profile=[[-.98,.034],[-.87,.169],[-.72,.164],[-.52,.030],[-.22,-.043],
    [.22,-.043],[.52,.030],[.72,.164],[.87,.169],[.98,.034],[.69,-.139],[0,-.21],[-.69,-.139]];
  const palette=['#517e9e','#e0f5f7','#a6d9e7','#7cbcd6','#83bad6','#82bdd8','#6eabc9',
    '#91cada','#daf0f5','#6da6c1','#527996','#416682','#577f9a'].map(linear);
  for(let i=0;i<=rows;i++) {
    const t=i/rows, point=curve(t);
    const tangent=curve(Math.min(1,t+.013)).sub(curve(Math.max(0,t-.013))).normalize();
    const width=.255+.035*(1-t)+.035*Math.sin(t*tau+1.5)**2;
    const end=Math.max(0,1-Math.min(t,1-t)*13);
    for(const [column,[x,y]] of profile.entries()) {
      const offset=x*width;
      points.push(point.x+tangent.z*offset,point.y+y*(1-t*.29),point.z-tangent.x*offset);
      const sheen=.10*Math.sin(t*33+column*.73)+.051*Math.cos(t*85+column*1.43);
      colors.push(...palette[column].map(value=>clamp(value*(1+sheen)+end*.10)));
      if(i===0) continue;
      const a=(i-1)*profile.length+column, b=(i-1)*profile.length+(column+1)%profile.length;
      faces.push(a,b,a+profile.length,b,b+profile.length,a+profile.length);
    }
  }
  const material=vertexSurface(.42);
  material.metalness=.1;
  const ice=add(routes,meshData(points,faces,colors),material,[0,0,0],[1,1,1],{receives:true});
  ice.userData.owned=true;

  for(const t of [.085,.48,.84]) {
    const p=curve(t);
    const base=[p.x,.034,p.z];
    bar(routes,'#596c80',base,[p.x,p.y-.08,p.z],.104,'box');
    if(p.y>.32) solid(routes,'rock','#9cc6de',[p.x,p.y-.20,p.z],[.17,.24,.14]);
  }

  for(const [t,color] of [[.06,'#d8f3f2'],[.14,'#c7e4ef'],[.89,'#d9f3f5'],[.96,'#f3fbf9']]) {
    const p=curve(t), n=curve(t+.015).sub(curve(t-.015)).normalize();
    const y=p.y-.031*(1-t*.29);
    const marker=new Vector3(p.x+n.x*.07,y,p.z+n.z*.07);
    for(const side of [-1,1]) {
      const wing=[p.x+side*n.z*.116,y,p.z-side*n.x*.116];
      bar(routes,color,wing,marker.toArray(),.016,'box');
    }
  }
}
