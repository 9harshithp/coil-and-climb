import { BufferGeometry, Float32BufferAttribute, Group } from './vendor/three.js';

const TAU = Math.PI * 2;
const GROUND = -1.24;

export function buildBiome(parent, {solid,bar,add,surface,photo,river},effects,showcase=false) {
  const scene = new Group();
  parent.add(scene);
  const shape = (kind,color,point,scale,options) => solid(scene,kind,color,point,scale,options);
  const beam = (color,from,to,width,kind) => bar(scene,color,from,to,width,kind);
  const low = {casts:false};
  const bank = showcase?'#455638':'#52633f';
  const soil = '#2a503c';
  const rock = '#3d5552';
  const sand = '#8d8457';
  const moss = ['#4b793b','#658d43','#7f9a4c'];
  const greens = ['#336746','#49814b','#639851','#7fa455'];
  const palms=[], ripples=[], waterfall=[];
  let seed = 7254;
  function next() {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed / 4294967296;
  }
  function mesh(color, points, indices, options = {}, material, uv) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(points,3));
    if (uv) geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return add(scene,geometry,material||surface(color),[0,0,0],[1,1,1],options);
  }
  function rockShelf(x,y,z,a,b,c,tint = rock) {
    if(a<.27) {
      const pebble=shape('rock',tint,[x,y,z],[a,b,c]);
      pebble.rotation.set(next()*.22,.3+next()*2,next()*.14);
      return pebble;
    }
    const points=[],uv=[],faces=[];
    const corners=7+Math.floor(next()*3), phase=next()*TAU;
    const outline=Array.from({length:corners},()=>[.82+next()*.28,(next()-.5)*.26]);
    const bedding=.17*(next()-.5);
    const profiles=[[-.78,.61],[-.34,1],[.24,.95],[.64,.72],[.72,.035]];
    for(const [tier,[elevation,span]] of profiles.entries()) {
      for(let i=0;i<=corners;i++) {
        const [skew,crack]=outline[i%corners];
        const theta=phase+(i%corners+crack)*TAU/corners;
        const width=span*skew*(1+.085*Math.sin(i*1.7+tier));
        points.push(x+Math.cos(theta)*a*width,y+b*(elevation+crack+(tier<4?Math.cos(theta)*bedding:0)),z+Math.sin(theta)*c*width);
        uv.push(i/corners*Math.max(1,a*.88),tier*.27);
        if(tier===0||i===corners) continue;
        const lo=(tier-1)*(corners+1)+i, hi=lo+corners+1;
        faces.push(lo,hi,lo+1,lo+1,hi,hi+1);
      }
    }
    const stone=photo('stone',tint,true);
    return mesh(tint,points,faces,{receives:true},stone,uv);
  }
  function broadleaf(x,y,z,size,angle,kind) {
    const count=kind==='elephant'?5:7;
    const foliage=kind==='elephant'?'#5e8042':'#365e43';
    for(let index=0;index<count;index++) {
      const heading=angle+index*TAU/count+(next()-.5)*.34;
      const dx=Math.cos(heading),dz=Math.sin(heading);
      const span=size*(.50+next()*.48);
      const stalk=.18+size*(.16+next()*.34);
      const start=[x+dx*span*.33,y+stalk,z+dz*span*.33];
      beam('#626d3d',[x,y,z],start,.024+size*.012);
      const points=[],uv=[],faces=[];
      for(let row=0;row<=6;row++) {
        const t=row/6;
        const core=Math.sin(Math.PI*t)**(kind==='elephant'?.67:1.18);
        const wave=kind==='elephant'?1:1+.17*Math.sin(row*2.8+index);
        const width=span*core*wave*(kind==='elephant'?.41:.195);
        const midY=start[1]+span*(.37*t-.45*t*t);
        const px=start[0]+dx*t*span, pz=start[2]+dz*t*span;
        points.push(px-dz*width,midY-.13*width,pz+dx*width,
          px,midY+.25*width,pz,px+dz*width,midY-.12*width,pz-dx*width);
        uv.push(.05,t,.5,t,.95,t);
        if(row<6) {
          const a=row*3;
          faces.push(a,a+1,a+3,a+1,a+4,a+3,a+1,a+2,a+4,a+2,a+5,a+4);
        }
      }
      mesh(foliage,points,faces,low,photo('leaf',foliage,true),uv);
    }
  }
  function fern(x,y,z,size,angle) {
    const ridge = [];
    const faces = [];
    const points = [];
    const darkPoints = [];
    const count = 6;
    for (let leaf = 0; leaf < count; leaf++) {
      const theta = angle+leaf*TAU/count;
      const dx = Math.cos(theta), dz = Math.sin(theta);
      for (let i = 0; i <= 4; i++) {
        const t = i/4;
        const length = t*size*.89;
        const height = size*(t*.45+Math.sin(t*Math.PI)*.32);
        const breadth = size*.130*Math.sin(t*Math.PI);
        const center = [x+length*dx,y+height,z+length*dz];
        ridge.push(...center);
        points.push(center[0]+dz*breadth,center[1]-.052*size,center[2]-dx*breadth);
        darkPoints.push(center[0]-dz*breadth,center[1]-.065*size,center[2]+dx*breadth);
      }
      for (let i = 0; i < 4; i++) {
        const index = (leaf*5+i)*2;
        faces.push(index,index+2,index+1,index+1,index+2,index+3);
      }
    }
    function leaflet(side,color,sideFaces) {
      const vertices = [];
      for (let i=0;i<ridge.length;i+=3) {
        vertices.push(...ridge.slice(i,i+3),...side.slice(i,i+3));
      }
      mesh(color,vertices,sideFaces,low);
    }
    leaflet(points,greens[2],faces);
    leaflet(darkPoints,greens[1],faces.map((_,i) => faces[Math.floor(i/3)*3+(2-i%3)]));
  }
  function palm(x,y,z,h,bend) {
    const trunk = '#635440';
    const base = [x,y,z];
    const branch = [x+bend*.39,y+h*.59,z-.12];
    const crown = [x+bend,y+h,z-.27];
    beam(trunk,base,branch,h*.080);
    beam('#806749',branch,crown,h*.058);
    for (let i = 1; i < 5; i++) {
      const t = i/5;
      const joint = [x+bend*t*t,y+h*t,z-.21*t];
      shape('disc','#9a7d52',joint,[h*(.083-.020*t),h*.028,h*(.081-.020*t)],low).rotation.z = -.11;
    }
    const fronds=new Group();
    fronds.position.set(...crown);
    effects.add(fronds); palms.push(fronds);
    for (let i = 0; i < 7; i++) {
      const theta = i*TAU/7 + x;
      const dx = Math.cos(theta), dz = Math.sin(theta);
      const points = [];
      const indices = [], uv=[];
      const span = h*(.53+next()*.17);
      for (let step = 0;step <= 6;step++) {
        const t = step/6;
        const rise = span*(.30*Math.sin(t*Math.PI)-.29*t*t);
        const width = Math.sin(t*Math.PI)*span*.18*(step % 2 ? .76 : 1);
        const cx = dx*t*span;
        const cz = dz*t*span;
        points.push(cx+dz*width,rise-.045,cz-dx*width,cx,rise,cz,cx-dz*width,rise-.06,cz+dx*width);
        uv.push(.08,t,.5,t,.92,t);
        if (step < 6) {
          const a = step*3;
          for (const shift of [0,1]) {
            const v = a+shift;
            indices.push(v,v+1,v+3,v+1,v+4,v+3);
          }
        }
      }
      const leaf=mesh(greens[i%greens.length],points,indices,low,photo('leaf',greens[i%4],true),uv);
      fronds.add(leaf);
    }
    rockShelf(...crown,.11,.11,.12,'#788b49');
  }
  function layeredLeaves(at,h,phase) {
    const colors=['#326147','#417850','#568d52','#75a15a','#477451'];
    for(let layer=0;layer<3;layer++) {
      for(let i=0;i<5;i++) {
        const angle=phase+i*TAU/5+layer*.45;
        const dx=Math.cos(angle),dz=Math.sin(angle);
        const length=h*(.49-layer*.105)*(.81+(i%3)*.11);
        const width=length*(.21+(i%2)*.04);
        const x=at[0]+dx*h*.035,z=at[2]+dz*h*.035,y=at[1]+layer*h*.09;
        const points=[],indices=[],uv=[];
        for(let j=0;j<=5;j++) {
          const t=j/5,w=Math.sin(Math.PI*t)*width;
          const lift=(Math.sin(Math.PI*t)*.30-t*t*.29+layer*.065*t)*length;
          const cx=x+dx*t*length,cz=z+dz*t*length;
          points.push(cx+dz*w,y+lift-.075*w,cz-dx*w,
                      cx,y+lift+w*.30,cz,
                      cx-dz*w,y+lift-.14*w,cz+dx*w);
          uv.push(.07,t,.5,t,.93,t);
          if(j===5)continue;
          const a=j*3;
          indices.push(a,a+1,a+3,a+1,a+4,a+3,a+1,a+2,a+4,a+2,a+5,a+4);
        }
        const tint=colors[(i+layer)%colors.length];
        mesh(tint,points,indices,low,photo('leaf',tint,true),uv);
      }
    }
  }
  function canopy(x,y,z,h) {
    const joint = [x+.14,y+h*.70,z];
    beam('#544d40',[x,y,z],joint,h*.095);
    for (const [dx,dz,top] of [[-.48,-.11,.98],[.41,-.34,1.13],[.39,.47,.91],[-.29,.48,1.07]]) {
      const endpoint = [x+dx*h,y+top*h,z+dz*h];
      beam('#645a45',joint,endpoint,h*.05);
      if(showcase) layeredLeaves(endpoint,h,dx*4+dz);
      else {
        rockShelf(...endpoint,h*.46,h*.22,h*.42,greens[Math.floor(next()*3)]);
        rockShelf(endpoint[0]-.11,endpoint[1]+h*.10,endpoint[2]-.03,h*.32,h*.16,h*.32,greens[2]);
      }
    }
  }

  const channel = [
    ...(showcase?[[9.9,-12,1.3],[6.35,-10.68,1.29],[5.66,-9.70,1.24],[7.20,-7.75,1.46]]
      :[[9.9,-12,1.3],[9.25,-9,1.55]]),
    [8.0,-6.4,1.61],[7.3,-3.8,1.47],
    [7.78,-.9,1.55],[7.49,2.1,1.57],[6.97,4.72,1.42],[6.55,7.15,1.37],
    [5.30,8.6,1.40],[3.36,9.27,1.48],[.78,9.72,1.69],[-3.36,10.78,1.86],
  ];
  const distance=[0];
  for(let i=1;i<channel.length;i++) {
    distance.push(distance.at(-1)+Math.hypot(channel[i][0]-channel[i-1][0],channel[i][1]-channel[i-1][1]));
  }
  function ribbon(y,span,material,moving) {
    const points=[], uv=[], indices=[];
    for(const [i,[x,z,w]] of channel.entries()) {
      points.push(x-w*span,y,z,x+w*span,y,z);
      const downstream=1-distance[i]/distance.at(-1);
      if(moving) uv.push(0,downstream,1,downstream);
      else uv.push((x-w*span)*.24,z*.26,(x+w*span)*.24,z*.26);
      if(i===0) continue;
      const a=i*2-2;
      indices.push(a,a+2,a+1,a+1,a+2,a+3);
    }
    const water=mesh(sand,points,indices,{casts:false,receives:true},material,uv);
    if(moving) effects.add(water);
  }
  ribbon(GROUND+.017,1.29,photo('stone',sand),false);
  ribbon(GROUND+.052,1.12,river.material,true);
  for (let i = 1; i < channel.length-1; i++) {
    const [x,z,w] = channel[i];
    for (const direction of [-1,1]) {
      for (let j = 0; j < 3; j++) {
        const size = .10+next()*.24;
        rockShelf(x+direction*(w*1.19+next()*.25),GROUND+size*.31,z+(next()-.5)*1.92,size,size*.48,size*.90,j%2 ? soil : rock);
      }
    }
    for (let j = 0; j < 4; j++) {
      const rippleX = x+(next()-.45)*w*.92;
      const rippleZ = z+(next()-.42)*1.5;
      const strip = shape('disc',j%2 ? '#8abb9e' : '#57a5a2',[rippleX,GROUND+.065,rippleZ],[.20+next()*.36,.008,.023+next()*.024],low);
      strip.rotation.y = .24*j-.28;
    }
  }

  // The upstream cascade emerges between two shelves and feeds the river.
  for (const side of [-1,1]) {
    rockShelf(9.9+side*1.33,GROUND+.67,-11.96,1.22,1.10,1.26,rock);
    rockShelf(9.9+side*1.40,GROUND+1.45,-12.11,1.05,.36,1.06,bank);
    fern(9.9+side*1.43,GROUND+1.57,-12.02,.77,side);
  }
  rockShelf(9.91,GROUND+.80,-12.34,1.18,.70,.72,'#4e6259');
  for (let i=0;i<7;i++) {
    const a=9.90+(i-3)*.255-.13;
    const b=a+.26;
    const color=i%2 ? '#61948f' : '#99bab0';
    mesh(color,[a,GROUND+1.36,-12.22,b,GROUND+1.36,-12.22,
      a,GROUND+.55,-11.91,b,GROUND+.64,-11.91,
      a-.06,GROUND+.078,-11.45,b+.07,GROUND+.078,-11.45],
    [0,2,1,1,2,3,2,4,3,3,4,5],low,photo('water',color,true),
    [i/7,1,(i+1)/7,1,i/7,.5,(i+1)/7,.5,i/7,0,(i+1)/7,0]);
  }
  for (let i=0;i<12;i++) {
    const x=8.98+next()*1.89;
    const z=-11.49+next()*.6;
    shape('disc',i%3 ? '#b6cbbb' : '#84b5ac',[x,GROUND+.085,z],[.10+next()*.20,.016,.044+next()*.070],low);
  }

  // Pools, broken stepping stones and a bridge connect the two banks.
  for (let i=0;i<8;i++) {
    const x=5.97+i*.37;
    const z=3.50+(i%3)*.07;
    rockShelf(x,GROUND+.12,z,.17,.17,.17,'#77816a');
  }
  if(showcase) {
    const left=4.09,right=7.78;
    const crossing=x=>-9.93-(x-left)*.09;
    const height=x=>GROUND+.35+Math.sin(Math.PI*(x-left)/(right-left))*.19;
    for(const x of [left,right]) {
      shape('box','#505547',[x,GROUND+.067,crossing(x)],[.62,.22,1.10]);
      shape('box','#77715a',[x,GROUND+.25,crossing(x)],[.59,.20,1.0]);
      for(const edge of [-.44,.44]) {
        shape('box','#594330',[x,GROUND+.51,crossing(x)+edge],[.13,.52,.13]);
      }
    }
    for(let i=0;i<13;i++) {
      const x=left+(right-left)*i/12;
      const deck=shape('box',i%3?'#9c754c':'#89613d',[x,height(x),crossing(x)],[.24,.105,.89]);
      deck.rotation.y=.090+(next()-.5)*.043;
      deck.material=photo('wood',i%3?'#8f6741':'#785238');
    }
    for(const edge of [-.42,.42]) for(let i=0;i<4;i++) {
      const x=left+(right-left)*i/4, ex=left+(right-left)*(i+1)/4;
      beam('#6e543d',[x,height(x)+.35,crossing(x)+edge],
        [ex,height(ex)+.35,crossing(ex)+edge],.074);
    }
  } else {
    for (const z of [-2.62,-1.96]) {
      beam('#5d4c36',[5.55,GROUND+.13,z],[10.0,GROUND+.13,z],.13,'box');
    }
    for (let i=0;i<15;i++) {
      shape('box',i%3 ? '#9f7952' : '#866648',[5.67+i*.30,GROUND+.20,-2.29],[.269,.093,.87]).rotation.y = (i%3-1)*.03;
    }
    for (const x of [5.57,9.95]) {
      for (const z of [-2.69,-1.9]) shape('box','#69543f',[x,GROUND+.25,z],[.13,.52,.13]);
    }
    beam('#775d42',[5.55,GROUND+.48,-2.67],[9.97,GROUND+.48,-2.67],.09,'box');
  }

  // Elevated limestone terraces carry most of the forest on the outside rim.
  for (const [x,z,s] of [[-8.12,-5.7,1.27],[-7.75,-2.6,1.07],[-7.9,1.55,1.08],[-8,5.1,.87],[-5.9,-8.2,1.22],[-2.9,-8.16,1.2],[.55,-8.3,1.55],[3.4,-7.65,1.15],[5.5,-7.9,1.05],[10.2,-4.95,1.34],[10.0,.55,1.14],[9.48,4.9,1.0]]) {
    rockShelf(x,GROUND-.13,z,s*1.55,s*.47,s*1.61,soil);
    rockShelf(x-.36*s,GROUND+.28*s,z-.21*s,s*.87,s*.56,s*.83);
    rockShelf(x+.32*s,GROUND+.13*s,z+.21*s,s*.96,s*.27,s*.95,bank);
    rockShelf(x-.30*s,GROUND+.62*s,z-.19*s,s*.74,s*.19,s*.68,moss[Math.floor(next()*moss.length)]);
    fern(x+.38*s,GROUND+.53*s,z+.42*s,s*.69,next()*TAU);
    if((x+z)%2>.15) {
      broadleaf(x-.71*s,GROUND+.32*s,z+.40*s,s*.69,next()*TAU,'split');
    } else {
      broadleaf(x+.47*s,GROUND+.32*s,z-.49*s,s*.58,next()*TAU,'elephant');
    }
    if (z < 3) {
      if (x < -6) canopy(x-.27,GROUND+.64*s,z-.16,1.42*s);
      else if(!showcase||x<2||x>7||z>-6) palm(x-.14,GROUND+.64*s,z-.14,1.62*s,(next()-.55)*s);
    }
  }
  for (const [x,z,s] of [[-6.25,2.25,.61],[-6.73,5.26,.87],[-5.85,7.30,.68],[-3.8,7.48,.48],[-1.16,7.34,.49],[1.41,7.34,.66],[4.00,7.20,.66],[5.92,5.67,.38],[5.97,1.0,.56],[6.08,-5.0,.48]]) {
    rockShelf(x,GROUND+.055,z,s*.8,s*.18,s*.65,soil);
    fern(x,GROUND+.15,z,s,1.88);
    for (const side of [-1,1]) {
      const fx=x+side*s*.48, fz=z+.20;
      beam('#66713f',[fx,GROUND+.15,fz],[fx,GROUND+.35,fz],.040);
      shape('sphere',side===1 ? '#dd8253' : '#e6ad62',[fx,GROUND+.35,fz],[.104,.058,.097],low);
    }
  }

  // Low foreground shelves and a higher, broken cliff line bank the river.
  for(const [x,z,width,rise,depth] of [
    [-11.7,-4.2,3.3,1.05,3.3],[-10.65,2.8,2.4,.74,3.65],[-9.9,7.5,2.9,.51,2.5],
    [-6.7,9.0,2.43,.47,1.28],[-2.9,10.8,1.64,.38,1.29],[2.8,11.25,2.0,.57,1.53],
    [10.4,6.8,2.0,.78,2.55],[12.4,1.93,2.6,1.02,3.0],[12.0,-7.05,2.64,1.35,2.55],
    [-9.36,-12.3,3.47,1.9,2.4],[-4.55,-12.9,3.2,2.28,2.31],[.45,-13.6,3.6,2.43,2.72],
    [4.2,-13.3,2.68,1.77,2.33],[13.75,-11.5,3.18,2.59,2.74],
  ]) {
    const back=z<-10;
    rockShelf(x,GROUND+.24,z,width,rise,depth,back?'#607367':'#41583e');
    rockShelf(x+.38,GROUND+(back?.91:.52)*rise,z-.41,width*.72,rise*.62,depth*.72,back?'#667d65':'#566749');
    const y=GROUND+rise*(back?1.21:.92);
    if(back) canopy(x+.07,y,z-.24,1.31+rise*.45);
    else broadleaf(x,y,z,width*.38,next()*TAU,width>2.5?'elephant':'split');
  }

  // Monument and broken stair stones sit behind the board.
  for(let i=0;i<9;i++) {
    const x=7.22+(i%3)*.57;
    const z=-3.06+i*.66;
    const strip=solid(effects,'box','#86c1b2',[x,GROUND+.071,z],[.33,.012,.027],low);
    ripples.push({strip,x,z});
  }
  for(let i=0;i<7;i++) {
    const x=9.07+i*.24;
    const streak=solid(effects,'box','#c5e0d2',[x,GROUND+.55,-11.72],[.041,.19,.035],low);
    streak.rotation.x=-.53;
    waterfall.push(streak);
  }
  const shrine = [-2.08,-7.7];
  for (let tier=0;tier<3;tier++) {
    const step=shape('box','#657468',[shrine[0],GROUND+.39+tier*.17,shrine[1]],[2.46-tier*.36,.18,1.45-tier*.22]);
    step.material=photo('stone',tier%2?'#69705b':'#516559');
  }
  for (const side of [-1,1]) {
    for (let tier=0;tier<4;tier++) {
      const stone = shape('box',tier%2 ? '#758271' : '#626f64',[shrine[0]+side*.69,GROUND+.96+tier*.245,shrine[1]],[.40,.239,.56]);
      stone.rotation.y = (tier-2)*side*.034;
      stone.material=photo('stone',tier%2?'#83826b':'#666f60');
    }
    fern(shrine[0]+side*.79,GROUND+1.83,shrine[1],.47,side);
  }
  const lintel=shape('box','#8a8e6e',[shrine[0],GROUND+1.91,shrine[1]],[1.99,.27,.65]);
  lintel.rotation.z=.04;
  lintel.material=photo('stone','#7b8067');
  shape('rock','#b0a274',[shrine[0],GROUND+2.09,shrine[1]+.32],[.25,.22,.10]);
  return time=>{
    river.flow(time);
    const seconds=time*.001;
    palms.forEach((palm,i)=>{
      palm.rotation.z=Math.sin(seconds*1.2+i*.81)*.085;
      palm.rotation.x=Math.sin(seconds*.97+i*.54)*.060;
    });
    ripples.forEach(({strip,x,z},i)=>{
      const phase=(seconds*.36+i*.17)%1;
      strip.position.set(x+Math.sin(phase*TAU)*.12,GROUND+.071,z+phase*.78);
      strip.scale.x=.10+Math.sin(Math.PI*phase)*.45;
    });
    waterfall.forEach((streak,i)=>{
      const phase=(seconds*.92+i*.21)%1;
      streak.position.y=GROUND+1.23-phase*1.11;
      streak.position.z=-12.03+phase*.64;
    });
  };

}

export function buildAlternateBiome(parent,{solid,bar},theme) {
  const snow=theme==='snow';
  const stone=snow?'#506b87':'#41303b', top=snow?'#c0e2ec':'#763939';
  const ground=-1.24;
  const parts=new Group();
  parent.add(parts);
  const land=(kind,hue,point,size)=>solid(parts,kind,hue,point,size);
  const beam=(hue,from,to,size)=>bar(parts,hue,from,to,size,'box');
  for(const z of [-10,-7,-4,-1,2,5,8]) {
    for(const side of [-1,1]) {
      const x=side*(7.7+.48*Math.sin(z));
      land('rock',stone,[x,ground+.08,z],[2.0,.7,1.81]).rotation.y=z;
      land('rock',top,[x,ground+.51,z],[1.76,.33,1.62]).rotation.y=z;
      if(snow) {
        const fx=x-.25*side;
        land('cylinder','#514b58',[fx,ground+.82,z],[.12,.88,.12]);
        for(let layer=0;layer<3;layer++) {
          const y=ground+1+layer*.44,w=.66-layer*.12;
          land('spike','#345f71',[fx,y,z],[w,.83,w]);
          land('spike','#d5ebef',[fx,y+.19,z],[w*.85,.66,w*.85]);
        }
      } else {
        land('rock','#923f39',[x,ground+.75,z],[.52,.43,.43]);
        land('rock','#e78443',[x,ground+.96,z],[.22,.28,.18]).rotation.z=.29;
      }
    }
  }
  for(const side of [-1,1]) {
    const x=side*7.23;
    for(let i=0;i<3;i++) {
      land('box',i%2 ? top : stone,[x,ground+.19+i*.32,-7.56],[1.17,1.09,.19]);
      land('box',stone,[x,ground+.20+i*.35,6.71],[.92,.43,.94]);
    }
  }
  if(snow) {
    beam('#607792',[-6.7,ground+.1,-7.1],[6.7,ground+.1,-7.1],.56);
    for(let i=0;i<13;i++) {
      const x=i-6;
      land('box',i%2 ? '#91adca':'#7798b2',[x,ground+.55,-7.1],[.93,1.08,.59]);
      land('box','#cee6ee',[x,ground+1.15,-7.1],[.40,.33,.62]);
    }
    for(const x of [-3.7,0,3.7]) {
      land('box','#6688a6',[x,ground+.94,-7.54],[.83,1.94,.83]);
      land('spike','#d6eaf0',[x,ground+2.19,-7.54],[.69,.69,.69]);
    }
    for(const [x,z,r] of [[6.8,4.0,1.12],[-6.6,6.9,1.12],[5.9,-5.0,.65],[-6.9,-2.2,.71]]) {
      land('disc','#5e9fbb',[x,ground+.024,z],[r,.038,r*1.58]);
      land('disc','#86c6dd',[x-.18,ground+.053,z],[r*.69,.018,r*1.28]);
      for(let i=0;i<3;i++) land('rock','#dcf1f3',[x+i*.31-.30,ground+.19+i*.11,z-.31],[.18,.26+i*.08,.17]);
    }
  } else {
    for(let i=0;i<15;i++) {
      const x=7.38+.61*Math.sin(i*.54),z=-9.6+i*1.33;
      land('disc','#933b25',[x,ground+.017,z],[1.39,.025,1.65]);
      land('disc','#e76a2f',[x-.21,ground+.041,z],[.97,.017,1.43]);
      land('disc','#fab453',[x-.38,ground+.052,z],[.38,.016,1.16]);
    }
    for(let tier=0;tier<5;tier++) {
      land('box',tier%2?'#76493c':'#634238',[-1.92,ground+.22+tier*.31,-7.97],[4.08-tier*.51,.32,2.12-tier*.18]);
      land('box','#a46544',[-1.92,ground+.32+tier*.31,-6.84-tier*.20],[1.13,.18,.60]);
    }
    for(const x of [-2.43,-1.42]) land('box','#ad7155',[x,ground+1.83,-8.0],[.31,.84,.53]);
    land('box','#bb8160',[-1.92,ground+2.27,-8.0],[1.58,.28,.81]);
  }
}
