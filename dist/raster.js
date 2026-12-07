import { Matrix4, OrthographicCamera, Vector3 } from './vendor/three.js';
import { LIGHT } from './scene.js';

const SHADOW_SIZE = 512;
const sequentialIndices = new WeakMap();
const cameraMatrix = new Matrix4();
const matrix = new Matrix4();
const position = new Vector3();
const normal = new Vector3();
const key = new Vector3(...LIGHT).normalize();
const bounce = new Vector3(.68,.31,-.64).normalize();
const rim=new Vector3(.28,.50,-.82).normalize();
const srgb = Float32Array.from({length:1025}, (_, i) => {
  const value = i / 1024;
  return 255 * (value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055);
});

function meshData(root,showcase=false) {
  root.updateWorldMatrix(true,true);
  const output = [];
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const attribute = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const texcoords = geometry.attributes.uv;
    const colors = geometry.attributes.color;
    const texture = mesh.material.userData.image;
    const {rgb:tint,repeat,unlit} = mesh.material.userData;
    const vertices = new Float32Array(3 * attribute.count);
    const shade = new Float32Array(attribute.count);
    const color = colors && new Uint8ClampedArray(3 * attribute.count);
    matrix.copy(mesh.matrixWorld);
    for (let v = 0; v < attribute.count; v++) {
      position.fromBufferAttribute(attribute,v).applyMatrix4(matrix).toArray(vertices,v * 3);
      // The inverse transpose handles nonuniform scaling on ellipsoids.
      normal.fromBufferAttribute(normals,v);
      shade[v] = unlit?1:normalLighting(normal, mesh.matrixWorld, showcase);
      if (color) {
        color[v*3] = srgb[Math.round(colors.getX(v)*1024)];
        color[v*3+1] = srgb[Math.round(colors.getY(v)*1024)];
        color[v*3+2] = srgb[Math.round(colors.getZ(v)*1024)];
      }
    }
    if (!geometry.index && !sequentialIndices.has(geometry)) {
      sequentialIndices.set(geometry,Uint16Array.from({length:attribute.count},(_,i) => i));
    }
    output.push({
      mesh, vertices, shade, color, tint, texture, repeat,
      uv: texture && texcoords.array,
      index: geometry.index?.array ?? sequentialIndices.get(geometry),
      casts: mesh.castShadow,
      receives: mesh.receiveShadow,
      double: mesh.material.side === 2,
    });
  });
  return output;
}

// Cofactors form the inverse-transpose direction without allocating a matrix per vertex.
function normalLighting(n, world, showcase) {
  const m = world.elements;
  if (m[1] === 0 && m[2] === 0 && m[4] === 0 && m[6] === 0 && m[8] === 0 && m[9] === 0) {
    n.set(n.x/m[0],n.y/m[5],n.z/m[10]).normalize();
  } else {
    const a = n.x; const b = n.y; const c = n.z;
    n.set(
      (m[5]*m[10]-m[9]*m[6])*a + (m[9]*m[2]-m[1]*m[10])*b + (m[1]*m[6]-m[5]*m[2])*c,
      (m[8]*m[6]-m[4]*m[10])*a + (m[0]*m[10]-m[8]*m[2])*b + (m[4]*m[2]-m[0]*m[6])*c,
      (m[4]*m[9]-m[8]*m[5])*a + (m[8]*m[1]-m[0]*m[9])*b + (m[0]*m[5]-m[4]*m[1])*c,
    ).normalize();
  }
  if(showcase) return .57+.47*Math.max(0,n.dot(key))+.12*Math.max(0,n.dot(bounce))+.09*Math.max(0,n.dot(rim));
  return .61 + .49 * Math.max(0,n.dot(key)) + .10 * Math.max(0,n.dot(bounce));
}

function project(data, camera, width,height, dx = 0,dy = 0,dz = 0) {
  const points = new Float32Array(data.length/3 * 4);
  const e = cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
  for (let k = 0,p = 0; k < data.length; k += 3,p += 4) {
    const x = data[k]+dx, y = data[k+1]+dy, z = data[k+2]+dz;
    const w = e[3]*x + e[7]*y + e[11]*z + e[15];
    const inverse = 1 / w;
    points[p] = ((e[0]*x + e[4]*y + e[8]*z + e[12])*inverse + 1)*width*.5;
    points[p+1] = (1 - (e[1]*x + e[5]*y + e[9]*z + e[13])*inverse)*height*.5;
    points[p+2] = -(e[2]*x + e[6]*y + e[10]*z + e[14])*inverse;
    points[p+3] = inverse;
  }
  return points;
}

function edge(ax,ay,bx,by,cx,cy) {
  return (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
}

function shadowFactor(map,x,y,z,showcase) {
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < 1 || sy < 1 || sx >= SHADOW_SIZE-2 || sy >= SHADOW_SIZE-2) return 1;
  const i = sy * SHADOW_SIZE + sx;
  const threshold=z+(showcase?.008:.010);
  const count = Number(map[i] > threshold) + Number(map[i+2] > threshold)
    + Number(map[i+SHADOW_SIZE*2] > threshold) + Number(map[i+SHADOW_SIZE*2+2] > threshold);
  return 1-count*(showcase?.103:.081);
}

function fogAt(inverseDepth) {
  const fade=Math.max(0,Math.min(1,(1/inverseDepth-20)/18));
  return fade*fade*(3-2*fade);
}

function draw(batch,proj,render,shadow,shadowPoints,showcase=false) {
  const {width,height,depth,pixels} = render;
  const {index,shade,uv,color,tint,repeat} = batch;
  const modulate=batch.mesh.material.userData.modulateTexture;
  const texture=batch.mesh.material.userData.image;
  const src = texture?.data;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t+1], c = index[t+2];
    const ap = a*4, bp = b*4, cp = c*4;
    const aw = proj[ap+3], bw = proj[bp+3], cw = proj[cp+3];
    if (aw <= 0 || bw <= 0 || cw <= 0) continue;
    const fogA=showcase?fogAt(aw):0, fogB=showcase?fogAt(bw):0, fogC=showcase?fogAt(cw):0;
    const fog=fogA>0||fogB>0||fogC>0;
    const ax = proj[ap], ay = proj[ap+1], bx = proj[bp], by = proj[bp+1], cx = proj[cp], cy = proj[cp+1];
    const area = edge(ax,ay,bx,by,cx,cy);
    if (Math.abs(area) < .004 || (area > 0 && !batch.double)) continue;
    const left = Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5));
    const right = Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const top = Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5));
    const bottom = Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
    const inv = 1 / area;
    const xStepA = (by-cy)*inv;
    const xStepB = (cy-ay)*inv;
    const z0 = proj[ap+2], z1 = proj[bp+2], z2 = proj[cp+2];
    const aRed = color?.[a*3] ?? tint[0], bRed = color?.[b*3] ?? tint[0], cRed = color?.[c*3] ?? tint[0];
    const aGreen = color?.[a*3+1] ?? tint[1], bGreen = color?.[b*3+1] ?? tint[1], cGreen = color?.[c*3+1] ?? tint[1];
    const aBlue = color?.[a*3+2] ?? tint[2], bBlue = color?.[b*3+2] ?? tint[2], cBlue = color?.[c*3+2] ?? tint[2];
    for (let y = top; y <= bottom; y++) {
      let u = edge(bx,by,cx,cy,left+.5,y+.5)*inv;
      let v = edge(cx,cy,ax,ay,left+.5,y+.5)*inv;
      let out = y*width + left;
      for (let x = left; x <= right; x++,out++,u+=xStepA,v+=xStepB) {
        const w = 1-u-v;
        if (u < -.0002 || v < -.0002 || w < -.0002) continue;
        const z = z0*u + z1*v + z2*w;
        if (z <= depth[out]) continue;
        depth[out] = z;
        if (!pixels) continue;
        let light = shade[a]*u + shade[b]*v + shade[c]*w;
        let red, green, blue;
        if (src || shadowPoints) {
          const d = 1 / (u*aw+v*bw+w*cw);
          const ua = u*aw*d, ub = v*bw*d, uc = w*cw*d;
          if (src) {
            let texU=uv[a*2]*ua+uv[b*2]*ub+uv[c*2]*uc;
            let texV=uv[a*2+1]*ua+uv[b*2+1]*ub+uv[c*2+1]*uc;
            if(repeat) { texU-=Math.floor(texU); texV-=Math.floor(texV); }
            const tx = Math.max(0,Math.min(texture.width-1,Math.floor(texU*texture.width)));
            const ty = Math.max(0,Math.min(texture.height-1,Math.floor((1-texV)*texture.height)));
            const texel = (ty*texture.width+tx)*4;
            red = src[texel];
            green = src[texel+1];
            blue = src[texel+2];
            if(modulate) {
              red *= (aRed*u+bRed*v+cRed*w)/255;
              green *= (aGreen*u+bGreen*v+cGreen*w)/255;
              blue *= (aBlue*u+bBlue*v+cBlue*w)/255;
            }
          }
          if (shadowPoints) {
            const sx = shadowPoints[ap]*ua + shadowPoints[bp]*ub + shadowPoints[cp]*uc;
            const sy = shadowPoints[ap+1]*ua + shadowPoints[bp+1]*ub + shadowPoints[cp+1]*uc;
            const sz = shadowPoints[ap+2]*ua + shadowPoints[bp+2]*ub + shadowPoints[cp+2]*uc;
            light*=shadowFactor(shadow,sx,sy,sz,showcase);
          }
        }
        if (!src) {
          red = aRed*u+bRed*v+cRed*w;
          green = aGreen*u+bGreen*v+cGreen*w;
          blue = aBlue*u+bBlue*v+cBlue*w;
        }
        let litRed=Math.min(255,red*light*(showcase?1.075:1.024));
        let litGreen=Math.min(255,green*light);
        let litBlue=Math.min(255,blue*light*(showcase?.927:.978));
        if(fog) {
          const haze=fogA*u+fogB*v+fogC*w;
          litRed+=(84-litRed)*haze;
          litGreen+=(112-litGreen)*haze;
          litBlue+=(102-litBlue)*haze;
        }
        pixels[out]=0xff000000 | (litBlue<<16) | (litGreen<<8) | litRed;
      }
    }
  }
}

function drawContactShadow(actor,camera,frame,showcase) {
  const {width,height,depth,pixels} = frame;
  const {x,y,z} = actor.position;
  const surface=z>=5.27?(showcase?-.025:-.069):.013;
  const radius=(showcase?.40:.28)+Math.min(.10,Math.max(0,y-surface)*.13);
  const cx = x+.05;
  const cz = z-.04;
  const [sx,sy,sz,,xx,xy,xz,,zx,zy,zz] = project([
    cx,surface,cz, cx+radius,surface,cz, cx,surface,cz+radius,
  ],camera,width,height);
  const vx = xx-sx, vy = xy-sy, wx = zx-sx, wy = zy-sy;
  const area = vx*wy-vy*wx;
  const spanX = Math.hypot(vx,wx);
  const spanY = Math.hypot(vy,wy);
  if (Math.abs(area) < .1) return;
  for (let j = Math.max(0,Math.floor(sy-spanY)); j <= Math.min(height-1,Math.ceil(sy+spanY)); j++) {
    for (let i = Math.max(0,Math.floor(sx-spanX)); i <= Math.min(width-1,Math.ceil(sx+spanX)); i++) {
      const tx = i+.5-sx;
      const ty = j+.5-sy;
      const u = (tx*wy-ty*wx)/area;
      const v = (vx*ty-vy*tx)/area;
      const r = u*u+v*v;
      const offset = j*width+i;
      if (r >= 1 || sz + u*(xz-sz) + v*(zz-sz) < depth[offset]-.00010) continue;
      const amount=1-(1-r)**1.55*(showcase?.62:.38);
      const rgb = pixels[offset];
      pixels[offset] = 0xff000000
        | (((rgb >>> 16)&255)*amount << 16)
        | (((rgb >>> 8)&255)*amount << 8)
        | ((rgb&255)*amount);
    }
  }
}

export function createSoftwareRenderer({transparent=false,quality='high'}={}) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', {alpha:transparent});
  const light = new OrthographicCamera(-8.5,8.5,8.5,-8.5,.05,40);
  light.position.set(...LIGHT).multiplyScalar(18);
  light.lookAt(0,0,0);
  light.updateMatrixWorld();
  const shadow = new Float32Array(SHADOW_SIZE**2);
  let frame, statics, actors, effects, showcase, baseImage, baseDepth, background, output, width, height;

  return {
    canvas,
    width: () => width,
    quality(value) {quality=value;},
    prepare(model) {
      showcase=Boolean(model.rainforest ?? model.showcase);
      statics = [...meshData(model.scenery,showcase),...meshData(model.routes,showcase)];
      effects = [model.effects,model.snakeActors,model.liveEffects].filter(Boolean);
      actors = model.actors.children.map(actor => ({
        actor, origin:actor.position.clone(), data:meshData(actor,showcase),
      }));
      shadow.fill(-Infinity);
      const target = {width:SHADOW_SIZE,height:SHADOW_SIZE,depth:shadow};
      for (const data of [...statics,...(model.snakeActors?meshData(model.snakeActors,showcase):[])]) {
        if(!data.mesh.visible) continue;
        const points = project(data.vertices,light,SHADOW_SIZE,SHADOW_SIZE);
        if (data.casts) draw(data,points,target);
        if (data.receives) data.shadowPoints = points;
      }
    },
    resize(w,h) {
      // Bound the software pixel budget on large or high-density displays.
      const budget=quality==='high'?900_000:575_000;
      const ratio=Math.min(quality==='high'?1.12:1,Math.sqrt(budget/(w*h)));
      width = canvas.width = Math.max(1,Math.floor(w*ratio));
      height = canvas.height = Math.max(1,Math.floor(h*ratio));
      baseImage = context.createImageData(width,height);
      const pixels = new Uint32Array(baseImage.data.buffer);
      baseDepth = new Float32Array(width*height);
      frame = {pixels,depth:baseDepth,width,height};
      const fresh = context.createImageData(width,height);
      background = {pixels:new Uint32Array(width*height), depth:new Float32Array(width*height), width, height};
      output = {
        image:fresh, pixels:new Uint32Array(fresh.data.buffer),
        depth:new Float32Array(width*height),width,height,
      };
    },
    render(camera, staticChanged, effectsChanged = false) {
      if (!frame || !statics) return;
      if (staticChanged) {
        frame.depth.fill(-Infinity);
        frame.pixels.fill(transparent?0:0xff19201a);
        for (const data of statics) {
          draw(data,project(data.vertices,camera,width,height),frame,shadow,data.shadowPoints,showcase);
        }
      }
      if (staticChanged || effectsChanged) {
        background.depth.set(baseDepth);
        background.pixels.set(frame.pixels);
        for (const batch of effects.flatMap(root=>meshData(root,showcase))) {
          if(!batch.mesh.visible) continue;
          draw(batch,project(batch.vertices,camera,width,height),background,undefined,undefined,showcase);
        }
      }
      output.depth.set(background.depth);
      output.pixels.set(background.pixels);
      if(!transparent) for(const {actor} of actors) drawContactShadow(actor,camera,output,showcase);
      for (const {actor,origin,data} of actors) {
        const {x,y,z} = actor.position;
        const posed=actor.userData.posed;
        for (const batch of posed ? meshData(actor,showcase) : data) {
          if (batch.mesh.visible) {
            draw(batch,project(batch.vertices,camera,width,height,posed?0:x-origin.x,posed?0:y-origin.y,posed?0:z-origin.z),output,undefined,undefined,showcase);
          }
        }
      }
      context.putImageData(output.image,0,0);
    },
  };
}
