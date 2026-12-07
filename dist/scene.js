import * as T from './vendor/three.js';
import { getBoard, slideStyle, slideCoordinates, squareCenter } from './rules.js';
import { buildFigure, FIGURES } from './figures.js';
import { snakeSequence } from './route-motion.js';
import { animateFigure } from './figure-motion.js';
import { buildAlternateBiome, buildBiome } from './biome.js';
import { rainforestSnakePoint, snakeLook, showcaseStart, START_TRAY } from './rainforest-art.js';
import { isRainforestShowcase, makeRainforestTable } from './rainforest-table.js';
import { rainforestMaterials } from './rainforest-materials.js';
import { buildVolcanicTemple, volcanicMaterials } from './volcanic-temple.js';
import { buildIceChute, buildSnowFortress } from './snow-fortress.js';
import { bevelProfile } from './rainforest-table.js';
import { createRiverTexture } from './river-texture.js';
import { makeTilePrint } from './tile-print.js';

export const LIGHT = [-.46, .79, .40];
export const mix = (a, b, t) => a + (b - a) * t;
const TAU = 2 * Math.PI;
const UP = new T.Vector3(0, 1, 0);
const SNAKE_COLORS = [
  ['#cc4f29','#f3a75d','#f2b760'], ['#278969','#b0ce80','#62c69a'],
  ['#b87827','#fac56c','#fed87c'], ['#7251a6','#c9a5de','#ad8bd6'],
  ['#247f89','#64bfae','#82cfd8'], ['#bd5147','#eb9a72','#ffb08a'],
  ['#679034','#bdd86c','#c9da62'],
];
const VOLCANIC_SNAKES=[
  ['#448c73','#b2dab1','#77c9a8'],['#38869d','#a0d9e7','#75c2d2'],
  ['#8c62bc','#ddbbf1','#cea0e4'],['#bac566','#e2edac','#d3df91'],
  ['#5d7cc7','#a4c6f1','#8daae4'],['#c47a9e','#f0bcd7','#df9ac2'],
  ['#6aa89b','#bbdfcf','#91ceba'],
];
// Positions are world-space so the formation is identical in every view and biome.
export function pawnPlacement(positions, index, showcase) {
  const square = positions[index];
  const size = showcase ? 1.70 : 1.30;
  if (!square) {
    return {point: showcase ? showcaseStart(index) : [-4.43 + index * .66, -.08, 5.78], scale: size};
  }
  const [x, z] = squareCenter(square);
  const occupants = positions.flatMap((position, slot) => position === square ? [slot] : []);
  if (occupants.length === 1) return {point: [x, .015, z], scale: size};

  const slot = occupants.indexOf(index);
  const columns = Math.max(2,Math.ceil(occupants.length/2));
  const row = Math.floor(slot / columns);
  const inRow = Math.min(columns, occupants.length - row * columns);
  const spacing = 1 / columns;
  const dx = (slot % columns - (inRow - 1) / 2) * spacing;
  const dz = occupants.length === 2 ? 0 : (row - .5) * .50;
  return {point: [x + dx, .015, z + dz], scale: size};
}

export function ladderPoint(from,to,t,side = 0) {
  const [x,z] = squareCenter(from);
  const [ex,ez] = squareCenter(to);
  const length = Math.hypot(ex-x,ez-z);
  return [
    mix(x,ex,t)+(ez-z)*side/length,
    mix(.14,.48,t),
    mix(z,ez,t)-(ex-x)*side/length,
  ];
}

export function slidePoint(from, to, t, mode) {
  return new T.Vector3(...slideCoordinates(from,to,t,mode));
}

const TILE_PALETTES = {jungle:['#a4c9ab','#e8d8aa','#1c564b'],snow:['#a4c9df','#e4edf1','#42647c'],lava:['#bf9184','#e4bd98','#57373a']};

function numberAtlas(mode,layout,style,showcase,labels) {
  const {ladders,slides,springs,specials,theme}=layout;
  const lava=theme==='lava';
  const [odd,even,border]=lava?['#43434c','#56525b','#24252d']:showcase ? ['#9db6a0','#f0e0b7','#3c4d3d'] : theme==='snow'?['#a9c6d5','#e4eaec','#486477']:TILE_PALETTES[theme];
  const palette=lava?VOLCANIC_SNAKES:SNAKE_COLORS;
  const accents=new Map(Object.keys(slides).map((square,index)=>[+square,palette[index%palette.length]]));
  const image = document.createElement('canvas');
  const cell = 128;
  const winter=theme==='snow';
  const resolution=showcase||winter||lava?1.5:1;
  image.width = image.height = cell * 10 * resolution;
  const ctx = image.getContext('2d');
  ctx.scale(resolution,resolution);
  const isChutes = style === 'chutes';

  ctx.fillStyle = border;
  ctx.fillRect(0, 0, image.width, image.height);
  for (let square = 1; square <= 100; square++) {
    const [x, y] = squareCenter(square).map(coordinate => Math.round((coordinate + 4.5) * cell));
    const checker = ((x + y) / cell) % 2;
    const spring = mode === 'switchback' && springs.includes(square);
    const special=mode==='party' || (mode==='daily'&&specials[square]==='shortcut') ? specials[square] : undefined;
    const gold = spring || special || square === 100;
    const base = lava?(gold?'#675044':slides[square]?'#554451':ladders[square]?'#4c4c57':checker?odd:even):gold ? (winter?'#ebd2a5':'#f3c86c') : slides[square] ? (isChutes?(winter?'#91b8ce':'#87bfcd'):'#edba96')
      : ladders[square] ? (winter?'#a8bcbc':'#9acc9b') : checker ? odd : even;
    ctx.fillStyle = base;
    if(showcase||winter||lava) {
      ctx.beginPath();
      ctx.roundRect(x+2.5,y+2.5,cell-5,cell-5,6);
      ctx.fill();
      ctx.save();
      ctx.clip();
    } else ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    const gradient = ctx.createLinearGradient(x, y, x + cell * .8, y + cell);
    gradient.addColorStop(0,lava?'#d0b9a624':'#fff6');
    gradient.addColorStop(.42, '#fff0');
    gradient.addColorStop(1, lava?'#180f1e78':winter?'#4a738234':'#26463623');
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    for (let i = 0; i < 22; i++) {
      const px = x + 8 + ((i * 37 + square * 17) % 112);
      const py = y + 8 + ((i * 61 + square * 19) % 112);
      ctx.fillStyle = i % 2 ? '#fff2' : '#13433118';
      ctx.fillRect(px, py, i % 3 + 1, 1);
    }
    ctx.fillStyle = lava?'#c3ad8755':'#fbf8d780';
    ctx.fillRect(x + 3, y + 3, cell - 6, 2);
    ctx.fillStyle = '#25514145';
    ctx.fillRect(x + 3, y + cell - 5, cell - 6, 2);
    if(lava) {
      ctx.strokeStyle='#16152477';
      ctx.lineWidth=1.8;
      for(let i=0;i<4;i++) {
        const at=x+9+(i*41+square*17)%99, depth=y+7+(i*31+square*21)%95;
        ctx.beginPath();
        ctx.moveTo(at,depth);
        ctx.lineTo(at+8-i*2,depth+6+i*2);
        ctx.lineTo(at+16+i,depth+8+i*2);
        ctx.stroke();
      }
    }
    if(winter) {
      const frost=ctx.createRadialGradient(x+cell-9,y+4,1,x+cell-9,y+4,74);
      frost.addColorStop(0,'#fafdfc86');
      frost.addColorStop(1,'#edf9ff00');
      ctx.fillStyle=frost;
      ctx.fillRect(x+2,y+2,cell-4,cell-4);
      for(let i=0;i<23;i++) {
        const px=x+cell-6-(i*23+square*7)%51;
        const py=y+5+(i*31+square*11)%41;
        ctx.fillStyle=i%3?'#f4fbfd78':'#fff9';
        ctx.fillRect(px,py,(i%2)+1,1);
      }
    }
    if(showcase||winter||lava) ctx.restore();
    ctx.fillStyle = lava?'#fff0d5':showcase?'#14372c':winter?'#173344':'#183e32';
    ctx.font='800 38px system-ui';
    ctx.textBaseline='top';
    let numberX=x+11, numberY=y+9;
    if(labels) {
      const label=labels.get(square);
      ctx.font=label.font;
      ctx.textBaseline='alphabetic';
      numberX=x+label.dx;
      numberY=y+label.dy;
      ctx.lineJoin='round';
      ctx.lineWidth=2.5;
      ctx.strokeStyle=lava?'#1e1724ec':winter?'#ecf7ffd9':'#f4e8cbe0';
      ctx.save();
      ctx.translate(numberX,numberY);
      ctx.scale(label.condense,1);
      ctx.strokeText(square,0,0);
      ctx.fillText(square,0,0);
      ctx.restore();
    } else ctx.fillText(square,numberX,numberY);
    ctx.textBaseline='top';
    if (square === 1 || square === 100) {
      ctx.font = '800 18px system-ui';
      ctx.fillText(square === 1 ? 'START' : 'FINISH', x + 10, y + 100);
    }
    if (square === 100 || spring || special) {
      ctx.fillStyle = lava?'#e9b977':'#734917';
      ctx.font = '800 43px system-ui';
      ctx.fillText(square===100?'★':special?({swap:'⇄',split:'½',shortcut:'+'})[special]:'✦', x + 74, y + 51);
    }
    if (slides[square]) {
      ctx.fillStyle = isChutes ? '#4268a7' : accents.get(square)[0];
      if(showcase||winter||lava) ctx.fillRect(x+101,y+117,15,3);
      else ctx.fillRect(x+10,y+52,21,4);
    }
  }
  return image;
}

function hexRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function createModels(photos) {
  const scene = new T.Scene();
  const scenery = new T.Group();
  const routes = new T.Group();
  const actors = new T.Group();
  const effects = new T.Group();
  const snakeActors = new T.Group();
  const liveEffects = new T.Group();
  const snakes = new Map();
  const particles=[];
  const landscape = new T.Group();
  const plinth = new T.Group();
  scenery.add(landscape,plinth);
  scene.add(scenery,routes,actors,effects,snakeActors,liveEffects);
  const shared = {
    box: new T.BoxGeometry(1, 1, 1),
    sphere: new T.SphereGeometry(1, 14, 10),
    rock: new T.DodecahedronGeometry(1),
    spike: new T.CylinderGeometry(0,1,1,7),
    cylinder: new T.CylinderGeometry(1, 1, 1, 12),
    disc: new T.CylinderGeometry(1, .86, 1, 22),
    pedestal: new T.CylinderGeometry(.65, 1, 1, 22),
    plane: new T.PlaneGeometry(1, 1),
    ring: new T.TorusGeometry(.22, .022, 7, 26),
  };
  const palette = new Map();
  function surface(hex,finish) {
    const key=finish?hex+JSON.stringify(finish):hex;
    if (!palette.has(key)) {
      const material = new T.MeshStandardMaterial({color: hex, roughness: .57,...finish});
      material.userData.rgb = hexRgb(hex);
      palette.set(key, material);
    }
    return palette.get(key);
  }
  function imageMaterial(image,finish,repeat=false) {
    const texture = new T.CanvasTexture(image);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    if (repeat) texture.wrapS=texture.wrapT=1000; // RepeatWrapping in Three.js r187.
    const material = new T.MeshStandardMaterial({map: texture, roughness: .83,...finish});
    material.userData.rgb = [255,255,255];
    material.userData.repeat=repeat;
    const ctx = image.getContext('2d', {willReadFrequently:true});
    material.userData.image = ctx.getImageData(0, 0, image.width, image.height);
    return material;
  }
  const photo=rainforestMaterials(photos,imageMaterial,T.DoubleSide);
  const basalt=volcanicMaterials(imageMaterial);
  function add(group, geometry, material, point, scale, options = {}) {
    const item = new T.Mesh(geometry, material);
    item.position.set(...point);
    item.scale.set(...scale);
    item.castShadow = options.casts ?? true;
    item.receiveShadow = options.receives ?? false;
    group.add(item);
    return item;
  }
  function solid(group, shape, hex, point, size, options) {
    return add(group, shared[shape], surface(hex), point, size, options);
  }
  function bar(group, hex, from, to, radius, shape = 'cylinder') {
    const delta = new T.Vector3(...to).sub(new T.Vector3(...from));
    const center = from.map((coordinate, axis) => (coordinate + to[axis]) * .5);
    const item = solid(group, shape, hex, center, [radius,delta.length(),radius]);
    item.quaternion.setFromUnitVectors(UP, delta.normalize());
    return item;
  }
  function floor(theme) {
    if (theme==='jungle') {
      const ground=new T.PlaneGeometry(48,48,38,38);
      const pos=ground.attributes.position, uv=ground.attributes.uv;
      for(let i=0;i<pos.count;i++) {
        const x=pos.getX(i), z=-pos.getY(i);
        const edge=Math.max(0,Math.min(1,(Math.abs(x)-10)/5,(Math.abs(z)-11)/6));
        pos.setZ(i,edge*(Math.sin(x*.44+z*.20)*.55+Math.cos(z*.53)*.38)-.025);
        uv.setXY(i,(x+24)/4.8,(z+24)/4.8);
      }
      ground.computeVertexNormals();
      add(landscape,ground,photo('floor'),[0,-1.27,0],[1,1,1],{casts:false,receives:true}).rotation.x=-Math.PI/2;
      return;
    }
    const image = document.createElement('canvas');
    image.width = image.height = 512;
    const ctx = image.getContext('2d');
    const light = ctx.createRadialGradient(253,264,16,253,267,330);
    const colors={jungle:showcase?['#1b493e','#12332d','#081d20']:['#235448','#173b35','#0a1a19'],snow:['#b7cbd6','#8da8bc','#3f576c'],lava:['#51313a','#35232b','#1d151e']}[theme];
    colors.forEach((color,index)=>light.addColorStop(index/2,color));
    ctx.fillStyle = light;
    ctx.fillRect(0,0,512,512);
    if(theme==='snow') {
      for(let i=0;i<1900;i++) {
        ctx.fillStyle=i%3?'#e4f0f424':'#59768c20';
        ctx.fillRect((i*971)%512,(i*349+Math.floor(i/19)*17)%512,1+i%3,1);
      }
    }
    if(theme==='lava') {
      for(let i=0;i<2900;i++) {
        const x=(i*971+Math.floor(i/7)*11)%512,y=(i*349+Math.floor(i/19)*17)%512;
        ctx.fillStyle=i%3?'#a68a7542':'#231b4060';
        ctx.fillRect(x,y,1+i%4,1);
      }
    }
    const floorMaterial=imageMaterial(image);
    floorMaterial.userData.disposeWithMesh=true;
    const slab = add(landscape, new T.PlaneGeometry(1,1,24,24), floorMaterial, [0,-1.25,0], [64,64,1], {casts:false,receives:true});
    slab.rotation.x = -Math.PI / 2;
  }
  function stonework(showcase, seats) {
    const strata = [
      [-.99,.42,10.88,'#23473c'],
      [-.73,.14,11.14,'#45725b'],
      [-.58,.17,11.00,'#294b3e'],
      [-.465,.075,11.11,'#c89855'],
      [-.26,.34,11.04,'#bd9a68'],
      [-.081,.076,11.14,'#f4d698'],
      [-.028,.050,10.04,'#366550'],
    ];
    if (rainforest) buildTable(plinth);
    else if(winter) {
      const bands=[
        [photo('stone','#5b7080'),[[-1.2,10.82,10.82,.32],[-1.08,11.11,11.11,.35],[-.68,11.06,11.06,.36]]],
        [photo('wood','#786052'),[[-.69,11.05,11.05,.29],[-.60,11.20,11.20,.34],[-.23,11.20,11.20,.34],[-.16,11.07,11.07,.32]]],
        [surface('#ad956e',{roughness:.5,metalness:.4}),[[-.23,11.23,11.23,.37],[-.19,11.24,11.24,.37],[-.145,11.17,11.17,.34]]],
        [surface('#c2d7df',{roughness:.71}),[[-.15,11.15,11.15,.34],[-.076,11.22,11.22,.35],[-.017,11.07,11.07,.35]]],
      ];
      for(const [material,profile] of bands) add(plinth,bevelProfile(profile),material,[0,0,0],[1,1,1],{receives:true});
      for(const x of [-5.25,5.25]) for(const z of [-5.25,5.25]) {
        const stud=solid(plinth,'box','#8f7957',[x,-.012,z],[.225,.037,.225],{casts:false});
        stud.rotation.y=Math.PI/4;
      }
    }
    else if(volcanic) {
      const bands=[
        [basalt('#39343d'),[[-1.21,10.82,10.82,.31],[-1.10,11.13,11.13,.35],[-.57,11.14,11.14,.38]]],
        [basalt('#594851'),[[-.61,11.08,11.08,.33],[-.50,11.23,11.23,.37],[-.18,11.17,11.17,.36]]],
        [surface('#ab8156',{roughness:.52,metalness:.29}),[[-.26,11.22,11.22,.37],[-.219,11.27,11.27,.41],[-.155,11.20,11.20,.38]]],
        [basalt('#666069'),[[-.155,11.15,11.15,.34],[-.078,11.24,11.24,.38],[-.017,11.08,11.08,.35]]],
      ];
      for(const [material,profile] of bands) add(plinth,bevelProfile(profile),material,[0,0,0],[1,1,1],{receives:true});
      for(const x of [-5.22,5.22]) for(const z of [-5.22,5.22]) {
        const stud=solid(plinth,'box','#cda36a',[x,-.011,z],[.224,.037,.224],{casts:false});
        stud.rotation.y=Math.PI/4;
      }
    }
    else for (const [y,h,w,color] of strata) solid(plinth, 'box', color, [0,y,0], [w,h,w]);
    if (!rainforest&&!winter&&!volcanic) for (const side of [-1,1]) {
      for (let i = 0; i < 9; i++) {
        const at = -4.85 + i * 1.21;
        solid(plinth,'box','#947140',[at,-.27,side*5.525],[.026,.241,.022],{casts:false});
        solid(plinth,'box','#947140',[side*5.525,-.27,at],[.022,.241,.026],{casts:false});
      }
      for (const x of [-5.24,5.24]) {
        const pin = solid(plinth,'rock','#9d692f',[x,-.013,side*5.24],[.12,.033,.12],{casts:false});
        pin.rotation.y = Math.PI / 4;
      }
    }
    if(rainforest) {
      const [x,y,z]=START_TRAY;
      const extension=seats>4 ? .52 : 0;
      const offset=extension/2;
      const wood=solid(plinth,'box','#684833',[x+offset,y-.25,z],[3.82+extension,.29,1.45],{receives:true});
      wood.material=photo('wood','#745037');
      solid(plinth,'box','#b98543',[x+offset,y-.118,z],[3.92+extension,.069,1.54],{receives:true});
      solid(plinth,'box','#365343',[x+offset,y-.034,z],[3.75+extension,.081,1.40],{receives:true});
      for(let i=0;i<seats;i++) {
        const at=pawnPlacement(Array(6).fill(0),i,showcase).point;
        const radius=showcase?.54:.30;
        solid(plinth,'disc','#9b7c48',[at[0],y+.009,at[2]],[radius,.018,radius],{casts:false});
        solid(plinth,'disc','#254135',[at[0],y+.022,at[2]],[radius-.056,.021,radius-.056],{casts:false,receives:true});
      }
      return;
    }
    solid(plinth,'box',volcanic?'#3c3541':winter?'#445b69':'#315647',[-2.89,-.39,5.76],[3.55,.35,1.05],{receives:true});
    solid(plinth,'box',volcanic?'#aa805d':winter?'#a58a65':'#c39556',[-2.89,-.193,5.76],[3.61,.083,1.11],{receives:true});
    solid(plinth,'box',volcanic?'#6c626d':winter?'#91acba':'#35574a',[-2.89,-.126,5.76],[3.48,.068,.98],{receives:true});
    for (let i = 0; i < 6; i++) {
      solid(plinth,'disc',volcanic?'#3a303f':winter?'#395968':'#233f36',[-4.43+i*.66,-.083,5.78],[.255,.016,.30],{casts:false});
    }
  }
  function ladder(from,to,rope) {
    const [x,z] = squareCenter(from);
    const [ex,ez] = squareCenter(to);
    const length = Math.hypot(ex - x, ez - z);
    const point = (t,side) => ladderPoint(from,to,t,side);
    for (const side of [-.20,.20]) {
      const rail=bar(routes,rope?(volcanic?'#dfbd89':'#c29871'):'#a86a30',point(-.05,side),point(1.05,side),rope?.049:.13,rope?'cylinder':'box');
      if(rainforest||winter) rail.material=photo('wood',winter?'#786147':'#8d592c');
      const trim = t => point(t,side).map((value, axis) => axis === 1 ? value + .042 : value);
      const edge=bar(routes,rope?(volcanic?'#f1dbac':'#efd09a'):'#f3bd68',trim(-.055),trim(1.055),rope?.021:.08,rope?'cylinder':'box');
      if(rainforest||winter) edge.material=photo('wood',winter?'#b18a60':'#c09559');
      for (const t of [.01,.96]) {
        const endpoint = point(t,side);
        bar(routes,'#74502d',[endpoint[0],.031,endpoint[2]],endpoint,.085,'box');
        const pin = trim(t);
        solid(routes,'disc','#f8dd9b',pin,[.040,.05,.040]);
      }
    }
    const steps = Math.ceil(length / .36);
    for (let i = 0; i <= steps; i++) {
      const left = point(i/steps,-.195);
      const right = point(i/steps,.195);
      const rung=bar(routes,volcanic?'#efd19a':rainforest?'#e7b975':'#dca75d',left,right,.054);
      if(rainforest||winter||volcanic) rung.material=photo('wood',volcanic?'#e2bd83':winter?'#c5ab7f':'#cfa86c');
    }
  }
  function body(curve, radius, base, belly, markings, segments = 30, scalePattern = false) {
    const radial = scalePattern ? 20 : 12;
    const points = [];
    const colors = [];
    const indices = [];
    const baseRGB = hexRgb(base).map(value => TColor(value));
    const bellyRGB = hexRgb(belly).map(value => TColor(value));
    const patternRGB = hexRgb(markings).map(value => TColor(value));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const center = curve(t);
      const direction = curve(Math.min(t+.015,1)).sub(curve(Math.max(t-.015,0))).normalize();
      const across = new T.Vector3().crossVectors(direction,UP).normalize();
      const vertical = new T.Vector3().crossVectors(across,direction).normalize();
      for (let j = 0; j < radial; j++) {
        const angle = TAU * j / radial;
        const ridge=scalePattern ? Math.max(0,Math.cos(i*Math.PI/2+j*Math.PI*.5)) : 0;
        const size=radius(t)*(1+ridge*.065);
        const point = center.clone().addScaledVector(across,Math.cos(angle)*size)
          .addScaledVector(vertical,Math.sin(angle)*size*.86);
        points.push(...point.toArray());
        const amount = Math.max(0,-Math.sin(angle)*.9);
        const marked = Math.sin(angle) > .2 && (i + Math.floor(j / 2)) % 7 === 0;
        const color=scalePattern
          ? baseRGB.map((value,index)=>{
            const motif=Math.max(0,Math.sin(t*Math.PI*13+j*Math.PI*.12))*.28;
            const skin=mix(value,patternRGB[index],(ridge*.32+motif)*Math.max(.2,Math.sin(angle)));
            return mix(skin,bellyRGB[index],amount)*(ridge?.99:.83);
          }) : marked ? patternRGB : baseRGB.map((value,index) => mix(value,bellyRGB[index],amount));
        colors.push(...color);
        if (i < segments) {
          const a = i * radial + j;
          const b = i * radial + (j + 1) % radial;
          indices.push(a,a+radial,b,b,a+radial,b+radial);
        }
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new T.MeshStandardMaterial({vertexColors:true, roughness:.46, side:T.DoubleSide});
    material.userData.rgb = [255,255,255];
    const object = add(routes,geometry,material,[0,0,0],[1,1,1]);
    object.userData.owned = true;
    return {object,points,radial,segments};
  }

  function snake(from,to,look) {
    const [main, light, markings] = look;
    const look3d=rainforest?snakeLook(from):{radius:.195,width:1,height:1,length:1};
    const curve=showcase?t=>rainforestSnakePoint(from,to,t):t=>slidePoint(from,to,t,'classic');
    const radius=t=>mix(look3d.radius,rainforest?.014:.024,t ** (rainforest?1.73:1.45));
    const tube=body(curve,radius,main,light,markings,rainforest?48:volcanic?39:30,rainforest||volcanic);
    const head = curve(0);
    const forward = curve(0).sub(curve(.035));
    forward.y = 0;
    forward.normalize();
    const socket = new T.Group();
    socket.position.copy(head);
    socket.rotation.y = Math.atan2(forward.x,Math.abs(forward.z)*.8+.34);
    socket.rotation.x = -.10;
    socket.scale.set(look3d.width,look3d.height,look3d.length);
    routes.add(socket);
    solid(socket,'sphere',main,[0,.025,.06],[.273,.215,.36]);
    const jaw=new T.Group();
    socket.add(jaw);
    solid(jaw,'sphere',light,[0,-.056,.18],[.235,.119,.26]);
    const throat=solid(socket,'sphere','#472634',[0,-.045,.246],[.185,.130,.175]);
    throat.visible=false;
    const eyes=[];
    solid(socket,'sphere',main,[0,.046,.238],[.225,.144,.20]);
    for (const side of [-1,1]) {
      solid(socket,'sphere',main,[side*.158,.178,.085],[.111,.147,.124]);
      solid(socket,'sphere','#fff1ae',[side*.168,.221,.156],[.084,.101,.082]);
      eyes.push(solid(socket,'sphere','#20221b',[side*.164,.227,.222],[.034,.067,.031]));
      solid(socket,'sphere','#fff8d9',[side*.166-.012,.257,.245],[.014,.017,.010]);
      solid(socket,'sphere','#62412c',[side*.090,.113,.389],[.031,.021,.022]);
      bar(socket,'#ed5557',[0,-.02,.379],[side*.077,-.052,.588],.021);
    }
    const centres=Array.from({length:tube.segments+1},(_,i)=>curve(i/tube.segments));
    snakes.set(from,{tube,socket,jaw,throat,eyes,head,centres,height:look3d.height,
      pupilX:eyes.map(eye=>eye.position.x),moving:false});
  }
  function chute(from,to) {
    const curve = t => slidePoint(from,to,t,'chutes');
    if(winter) {
      buildIceChute(routes,{add,solid,bar},curve);
      return;
    }
    body(curve,() => .207,'#487fa1','#295271','#88c3d4',23);
    for (const side of [-1,1]) {
      body(t => {
        const point = curve(t);
        const tangent = curve(Math.min(1,t+.025)).sub(curve(Math.max(0,t-.025))).normalize();
        point.x += tangent.z*side*.197;
        point.z -= tangent.x*side*.197;
        point.y += .145;
        return point;
      },() => .051,'#addec8','#568c98','#d6f1db',23);
    }
    for (const t of [.08,.41,.7]) {
      const [x,y,z] = curve(t).toArray();
      bar(routes,'#2a5552',[x,.022,z],[x,y,z],.13,'box');
    }
  }
  function spring(square) {
    const [x,z] = squareCenter(square);
    solid(routes,'disc','#825824',[x,.065,z],[.22,.10,.22]);
    for (let i = 0; i < 3; i++) {
      const ring = solid(routes,'ring','#e5ac47',[x,.12+i*.054,z],[.71,.71,.71]);
      ring.rotation.x = -Math.PI / 2;
    }
    solid(routes,'disc','#f2ce67',[x,.29,z],[.193,.08,.193]);
  }
  function pawn(player,root=actors) {
    const group = new T.Group();
    const staged=showcase&&root===actors;
    group.position.set(...pawnPlacement([player.position],0,staged).point);
    group.scale.setScalar(staged?1.70:1.30);
    group.userData.color=player.color;
    root.add(group);
    const hue = FIGURES[player.color].hex;
    const base = [
      solid(group,'disc','#23372d',[0,.045,0],[.215,.09,.215]),
      solid(group,'disc',hue,[0,.097,0],[.194,.044,.194]),
    ];
    group.userData.base=base;
    const halo = solid(group,'ring','#ffd77a',[0,.032,0],[1.11,1.11,1.11],{casts:false});
    halo.rotation.x = -Math.PI/2;
    group.userData.halo = halo;
    const figure=buildFigure(player.color,{solid,bar});
    if(rainforest) figure.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const {rgb}=mesh.material.userData;
      const shade='#'+rgb.map(value=>value.toString(16).padStart(2,'0')).join('');
      mesh.material=surface(shade,{roughness:.82});
    });
    group.add(figure);
    Object.assign(group.userData,{figure, onTray:!player.position, step:0});
    group.rotation.y=.25;
    base.forEach(mesh=>{ mesh.visible=group.userData.onTray; });
    animateFigure(figure,player.color,'idle',0,0,0,group.userData.onTray);
    return group;
  }

  let showcase, rainforest, winter, volcanic, traySeats;
  let buildTable;
  const board = add(scenery,shared.plane,surface('#ffffff'),[0,.003,0],[10,10,1],{casts:false,receives:true});
  board.rotation.x = -Math.PI / 2;
  let actorList = [];
  let theme,ambient,unresolvedLabels=[], tileAtlases=[];
  function clearRoutes() {
    for(const object of [...snakeActors.children]) routes.add(object);
    snakes.clear();
    liveEffects.clear();
    particles.length=0;
    routes.traverse(object => {
      if (object.userData.owned) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    routes.clear();
  }
  return {
    scene, scenery, routes, actors, effects,snakeActors,liveEffects,
    get showcase() {return showcase;},
    get rainforest() {return rainforest;},
    get winter() {return winter;},
    get volcanic() {return volcanic;},
    get unresolvedLabels() {return unresolvedLabels;},
    labelView(overhead) {
      if(!rainforest&&!winter&&!volcanic) return;
      const atlas=tileAtlases[Number(overhead)];
      board.material.map=atlas.map;
      board.material.userData.image=atlas.userData.image;
    },
    reset(mode, players, boardLayout) {
      const layout=getBoard(boardLayout);
      const style=slideStyle(layout,mode);
      const selected=isRainforestShowcase(mode,players,layout);
      const nextRainforest=layout.theme==='jungle';
      const nextWinter=layout.theme==='snow';
      const nextVolcanic=layout.theme==='lava';
      const artChanged=rainforest!==nextRainforest||winter!==nextWinter||volcanic!==nextVolcanic;
      const trayChanged=showcase!==selected||(nextRainforest&&traySeats!==players.length);
      rainforest=nextRainforest;
      winter=nextWinter;
      volcanic=nextVolcanic;
      if(artChanged||trayChanged) {
        plinth.traverse(mesh=>{
          if(mesh.isMesh&&!Object.values(shared).includes(mesh.geometry)) mesh.geometry.dispose();
        });
        plinth.clear();showcase=selected;
        if(rainforest&&!buildTable)buildTable=makeRainforestTable({add,solid,surface,photo});
        traySeats=players.length;
        stonework(showcase,traySeats);
      }
      if(theme!==layout.theme||artChanged) {
        landscape.traverse(mesh=>{
          if(!mesh.isMesh||Object.values(shared).includes(mesh.geometry)) return;
          mesh.geometry.dispose();
          if(mesh.material.userData.disposeWithMesh) {mesh.material.map.dispose();mesh.material.dispose();}
        });
        effects.traverse(mesh=>{
          if(!mesh.isMesh) return;
          if(!Object.values(shared).includes(mesh.geometry)) mesh.geometry.dispose();
          if(mesh.material.userData.disposeWithMesh) {
            mesh.material.map.dispose();
            mesh.material.dispose();
          }
        });
        landscape.clear(); effects.clear(); theme=layout.theme;
        floor(theme);
        ambient=theme==='jungle' ? buildBiome(landscape,{
          solid,bar,add,surface,photo,river:createRiverTexture(photos.water,imageMaterial),
        },effects,true) : undefined;
        if(winter) ambient=buildSnowFortress(landscape,{add,solid,bar,photo,imageMaterial,surface},effects);
        if(volcanic) ambient=buildVolcanicTemple(landscape,{add,solid,bar,surface,imageMaterial,basalt,photo},effects);
        else if(!winter&&theme!=='jungle') buildAlternateBiome(landscape,{solid,bar},theme);
      }
      clearRoutes();
      for(const atlas of tileAtlases) {
        atlas.map.dispose();
        atlas.dispose();
      }
      if(board.material.map) board.material.dispose();
      for (const [from,to] of Object.entries(layout.ladders)) ladder(+from,to,theme==='lava');
      Object.entries(layout.slides).forEach(([from,to],index) => {
        if (style === 'chutes') chute(+from,to);
        else {
          const colors=volcanic?VOLCANIC_SNAKES:SNAKE_COLORS;
          snake(+from,to,colors[index%colors.length]);
        }
      });
      if (mode === 'switchback') layout.springs.forEach(spring);
      const camera=winter||volcanic?{fit:winter?fitSnowCamera:fitVolcanicCamera,poses:[[.225,.82],[0,Math.PI/2-.018]]}:undefined;
      const print=rainforest||winter||volcanic?makeTilePrint(routes,document.createElement('canvas').getContext('2d'),camera):null;
      unresolvedLabels=print?.unresolved??[];
      for(const snake of snakes.values()) snakeActors.add(snake.tube.object,snake.socket);
      tileAtlases=(print?.labels??[null]).map(labels=>imageMaterial(numberAtlas(mode,layout,style,rainforest,labels)));
      board.material=new T.MeshStandardMaterial({map:tileAtlases[0].map,roughness:.83});
      board.material.userData.rgb=[255,255,255];
      board.material.userData.image=tileAtlases[0].userData.image;
      actors.clear();
      const positions = players.map(player => player.position);
      actorList = players.map((player,index)=>{
        const actor = pawn(player);
        const {point, scale} = pawnPlacement(positions,index,showcase);
        actor.position.set(...point);
        actor.scale.setScalar(scale);
        return actor;
      });
    },
    place(index, point, scale, onTray) {
      const actor = actorList[index];
      actor.position.set(...point);
      actor.scale.setScalar(scale);
      actor.userData.onTray=onTray;
      actor.userData.base.forEach(mesh=>{ mesh.visible=onTray; });
    },
    ambient(time,index) {
      ambient?.(time);
      const target=actorList[index]?.position;
      for(const [square,snake] of snakes) {
        const {eyes,pupilX,socket}=snake;
        if(snake.moving) continue;
        const breath=.5+.5*Math.sin(time*.0022+square);
        socket.scale.y=snake.height*(1-.024*breath);
        const glance=target?Math.max(-1,Math.min(1,(target.x-socket.position.x)*.42)):0;
        eyes.forEach((eye,i)=>{eye.position.x=pupilX[i]+glance*.016;});
      }
      return Boolean(ambient)||snakes.size>0;
    },
    routePose(from,t) {
      const snake=snakes.get(from);
      if(!snake) return;
      const {socket,jaw,throat,head,tube,centres}=snake;
      const moment=snakeSequence(t);
      socket.position.copy(head);
      socket.position.y+=moment.notice*.07-moment.strike*.31;
      socket.rotation.x=-.1+moment.strike*.38;
      socket.scale.y=snake.height;
      jaw.rotation.x=moment.jaw*.79;
      throat.visible=moment.jaw>.19;
      const attribute=tube.object.geometry.attributes.position;
      const peak=moment.carry*.91+.043;
      for(let row=0;row<=tube.segments;row++) {
        const at=row/tube.segments;
        const {x,y,z}=centres[row];
        const swell=1+moment.bulge*.66*Math.exp(-Math.pow((at-peak)*11,2));
        for(let ring=0;ring<tube.radial;ring++) {
          const i=row*tube.radial+ring, j=i*3;
          attribute.setXYZ(i,x+(tube.points[j]-x)*swell,y+(tube.points[j+1]-y)*swell,z+(tube.points[j+2]-z)*swell);
        }
      }
      attribute.needsUpdate=true;
      tube.object.geometry.computeVertexNormals();
      snake.moving=t<1;
    },
    spray(point,color,count,time) {
      while(particles.length+count>46) liveEffects.remove(particles.shift().mesh);
      for(let i=0;i<count;i++) {
        const angle=i*TAU/count+time*.002;
        const size=.026+i%3*.008;
        const mesh=solid(liveEffects,'rock',color,point,[size,size*1.3,size],{casts:false});
        particles.push({mesh,point:[...point],dx:Math.sin(angle)*(.23+i%4*.10),dz:Math.cos(angle)*(.30+i%3*.13),
          born:time,life:280+i%4*48,size});
      }
    },
    updateSpray(time) {
      let changed=false;
      for(let i=particles.length-1;i>=0;i--) {
        const {mesh,point,dx,dz,born,life,size}=particles[i];
        const t=(time-born)/life;
        if(t>=1) {
          particles.splice(i,1);
          liveEffects.remove(mesh);
        } else {
          mesh.position.set(point[0]+t*dx,point[1]+Math.sin(Math.PI*t)*.44,point[2]+t*dz);
          mesh.scale.setScalar(size*(1-t*.81));
        }
        changed=true;
      }
      return changed;
    },
    pose(index,style,t,yaw,travel) {
      const actor=actorList[index];
      if(!actor) return;
      const data=actor.userData;
      if(yaw!==undefined) {
        actor.rotation.y=yaw;
      }
      data.moving=style!=='idle' && t<1;
      data.posed=true;
      animateFigure(data.figure,data.color,style,t,travel,data.step%2,data.onTray);
    },
    finish(index,kind) {
      const actor=actorList[index];
      if(kind==='move') actor.userData.step++;
      actor.userData.moving=false;
    },
    idle(index,time) {
      const actor=actorList[index];
      if(!actor || actor.userData.moving) return false;
      const data=actor.userData;
      data.posed=true;
      animateFigure(data.figure,data.color,'idle',time+index*.57,0,0,data.onTray);
      return true;
    },
    preview(color) {
      const roots={scenery:new T.Group(),routes:new T.Group(),actors:new T.Group(),effects:new T.Group()};
      solid(roots.scenery,'disc','#466b63',[0,-.025,0],[.50,.10,.50]);
      const figure=pawn({position:0,color},roots.actors);
      figure.position.set(0,0,0);
      figure.userData.halo.visible=false;
      return roots;
    },
    active(index) {
      actorList.forEach((actor,slot) => { actor.userData.halo.visible = slot === index; });
    },
  };
}

function TColor(value) {
  const normalized = value / 255;
  return normalized <= .04045 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
}

export function fitCamera(camera, width, height, azimuth, elevation) {
  camera.aspect = width / height;
  const target = new T.Vector3(0,-.25,.55);
  const direction = new T.Vector3(
    Math.cos(elevation)*Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation)*Math.cos(azimuth),
  );
  const frame = [
    [-5.6,0,-5.6],[5.6,0,-5.6],[-5.6,-1.2,5.6],[5.6,-1.2,5.6],[-4.75,.60,6.1],[5.6,0,5.6],
  ].map(point => new T.Vector3(...point));
  let distance = 14.75;
  const horizontal = width < 650 ? .94 : .86;
  for (let attempt = 0; attempt < 3; attempt++) {
    camera.position.copy(target).addScaledVector(direction,distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    let factor = 0;
    for (const point of frame) {
      const spot = point.clone().project(camera);
      factor = Math.max(factor,Math.abs(spot.x)/horizontal,Math.abs(spot.y)/.90);
    }
    if (factor <= .997 || attempt === 2) break;
    distance *= factor * 1.02;
  }
}


export function fitSnowCamera(camera,width,height,azimuth,elevation) {
  camera.clearViewOffset();
  fitCamera(camera,width,height,azimuth,elevation);
  const landscape=1-Math.max(0,Math.min(1,(elevation-.83)/.53));
  camera.zoom=1-.11*landscape;
  camera.setViewOffset(width,height,0,-height*.059*landscape,width,height);
}


export function fitVolcanicCamera(camera,width,height,azimuth,elevation) {
  camera.clearViewOffset();
  fitCamera(camera,width,height,azimuth,elevation);
  const landscape=1-Math.max(0,Math.min(1,(elevation-.83)/.53));
  camera.zoom=1-.09*landscape;
  camera.setViewOffset(width,height,0,-height*.052*landscape,width,height);
}
