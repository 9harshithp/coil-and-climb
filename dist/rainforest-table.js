import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from './vendor/three.js';

export function isRainforestShowcase(mode, players, layout) {
  return mode === 'classic' && players.length === 2 && layout.id === 'jungle';
}

// Profile entries run from the bottom to the top. Each band has its own face
// normals so the highlight rolls over the bevel and stops at the inlay.
export function bevelProfile(profile) {
  const positions = [], texcoords = [], indices = [];
  const corners = 4, steps = 5;
  const ringSize = corners * (steps + 1);
  function perimeter([y, width, depth, radius]) {
    return Array.from({length:ringSize},(_,index)=>{
      const corner=Math.floor(index/(steps+1));
      const angle=(corner+index%(steps+1)/steps)*Math.PI/2;
      const mid=(corner+.5)*Math.PI/2;
      return [
        Math.sign(Math.cos(mid))*(width/2-radius)+Math.cos(angle)*radius,
        y,
        Math.sign(Math.sin(mid))*(depth/2-radius)+Math.sin(angle)*radius,
      ];
    });
  }
  const perimeters=profile.map(perimeter);
  for(let row=1;row<perimeters.length;row++) {
    const offset=positions.length/3;
    const lo=perimeters[row-1],hi=perimeters[row];
    for(let i=0;i<=ringSize;i++) {
      positions.push(...lo[i%ringSize],...hi[i%ringSize]);
      texcoords.push(i/ringSize,0,i/ringSize,1);
      if(i===ringSize)continue;
      const a=offset+i*2;
      indices.push(a,a+1,a+2,a+2,a+1,a+3);
    }
  }
  for(const [rim,up] of [[perimeters[0],false],[perimeters.at(-1),true]]) {
    const center=positions.length/3;
    positions.push(0,rim[0][1],0);
    texcoords.push(.5,.5);
    rim.forEach(([x,y,z],i)=>{
      positions.push(x,y,z);texcoords.push(x/12+.5,z/12+.5);
      const a=center+1+i,b=center+1+(i+1)%ringSize;
      indices.push(...(up?[center,b,a]:[center,a,b]));
    });
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new Float32BufferAttribute(texcoords,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function makeRainforestTable({add,solid,surface,photo}) {
  const wood=photo('wood','#92613a');
  const dark=surface('#432b24',{roughness:.76});
  const brass=surface('#c18b46',{roughness:.35,metalness:.66});
  const bronze=surface('#755133',{roughness:.40,metalness:.45});
  const stone=photo('stone','#3f5748');
  return group=>{
    function tier(material,profile) {
      add(group,bevelProfile(profile),material,[0,0,0],[1,1,1],{receives:true});
    }
    tier(stone,[[-1.21,10.86,10.86,.39],[-1.10,11.14,11.14,.41],[-.87,11.10,11.1,.37],[-.75,10.94,10.94,.30]]);
    tier(dark,[[-.86,10.80,10.80,.29],[-.77,11.11,11.11,.36],[-.69,11.22,11.22,.39],[-.62,11.18,11.18,.38]]);
    tier(bronze,[[-.695,11.15,11.15,.39],[-.68,11.24,11.24,.41],[-.638,11.24,11.24,.41],[-.61,11.12,11.12,.38]]);
    tier(wood,[[-.63,11.04,11.04,.31],[-.57,11.23,11.23,.39],[-.22,11.26,11.26,.43],[-.13,11.09,11.09,.39],[-.095,10.92,10.92,.35]]);
    tier(brass,[[-.18,11.14,11.14,.40],[-.14,11.24,11.24,.42],[-.087,11.19,11.19,.42],[-.052,11.03,11.03,.39]]);
    tier(wood,[[-.073,11.03,11.03,.38],[-.035,11.0,11, .38],[-.012,10.91,10.91,.35]]);
    for(const side of [-1,1]) {
      for(const x of [-5.27,5.27]) {
        add(group,bevelProfile([[-.009,.23,.23,.07],[.016,.22,.22,.07]]),brass,[x,0,side*5.28],[1,1,1],{casts:false,receives:true}).rotation.y=Math.PI/4;
      }
      solid(group,'box','#bd9354',[0,-.365,side*5.635],[1.36,.11,.03],{casts:false});
      for(const offset of [-.38,0,.38]){
        const stud=solid(group,'box','#edc888',[offset,-.365,side*5.656],[.084,.084,.031],{casts:false});
        stud.rotation.z=Math.PI/4;
      }
    }
  };
}

export function forestReflection() {
  const image=document.createElement('canvas');
  image.width=256;image.height=128;
  const ctx=image.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,image.height);
  sky.addColorStop(0,'#718b80');sky.addColorStop(.49,'#627455');sky.addColorStop(.65,'#293e37');sky.addColorStop(1,'#101d20');
  ctx.fillStyle=sky;ctx.fillRect(0,0,image.width,image.height);
  for(const [x,y,r,color] of [[51,25,55,'#ffd492'],[190,38,43,'#b4e8e8'],[8,46,31,'#dae4af']]) {
    const reflection=ctx.createRadialGradient(x,y,1,x,y,r);
    reflection.addColorStop(0,color);reflection.addColorStop(1,color+'00');
    ctx.fillStyle=reflection;ctx.fillRect(0,0,image.width,image.height);
  }
  const map=new CanvasTexture(image);
  // EquirectangularReflectionMapping in the vendored Three.js r187 build.
  map.mapping=303;
  map.colorSpace=SRGBColorSpace;
  return map;
}
