import * as T from './vendor/three.js';
import { createModels, fitCamera, fitSnowCamera, fitVolcanicCamera, ladderPoint, LIGHT, mix, pawnPlacement, slidePoint } from './scene.js';
import { squareCenter } from './rules.js';
import { createSoftwareRenderer } from './raster.js';
import { fitRainforestCamera, rainforestSnakePoint } from './rainforest-art.js';
import { loadRainforestPhotos } from './rainforest-materials.js';
import { forestReflection } from './rainforest-table.js';
import { FOOTFALL, walkProgress } from './figure-motion.js';
import { snakeSequence } from './route-motion.js';
import { effect } from './audio.js';
import { createVolcanicAtmosphere } from './volcanic-atmosphere.js';
import { createSnowfall } from './snowfall.js';
import { diagnosticsText, errorText, openWebGL2 } from './renderer-debug.js';

const ANGLE = .225;
const ELEVATION = .82;
const SHOWCASE_AZIMUTH=.19;
const SHOWCASE_ELEVATION=.67;
const TOP = Math.PI / 2 - .018;
const MIN_ZOOM=1;
const MAX_ZOOM=1.65;
const ease = t => t * t * (3 - 2 * t);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function createHardwareRenderer(canvas, context, quality, softGpu = false) {
  const renderer = new T.WebGLRenderer({canvas,context});
  let shaderFailure='';
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
    shaderFailure=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)]
      .filter(Boolean).join(' · ') || 'A WebGL2 shader failed to compile or link.';
  };
  renderer.outputColorSpace = T.SRGBColorSpace;
  const maxDpr=softGpu?1:(quality==='high'?1.5:1);
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,maxDpr));
  renderer.setClearColor('#142d29');
  renderer.shadowMap.enabled = !softGpu;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  // The vendored renderer consumes this linear-fog descriptor through its
  // built-in fog uniforms. The software renderer mirrors the same range.
  const mist={isFog:true,near:20,far:38,color:new T.MeshBasicMaterial({color:'#547066'}).color};
  const volcanicMist={isFog:true,near:21,far:43,color:new T.MeshBasicMaterial({color:'#7a5968'}).color};
  const winterMist={isFog:true,near:21,far:42,color:new T.MeshBasicMaterial({color:'#a1b6cb'}).color};
  const solid = new T.Group();
  const fill=new T.HemisphereLight('#fff1cc','#477d6a',1.65);
  scene.add(solid,fill);
  const sun = new T.DirectionalLight('#fff3d6',2.30);
  sun.position.set(...LIGHT).multiplyScalar(18);
  sun.castShadow = true;
  const shadowDim=softGpu?512:(quality==='high'?1024:768);
  sun.shadow.mapSize.set(shadowDim,shadowDim);
  Object.assign(sun.shadow.camera,{left:-8.5,right:8.5,top:8.5,bottom:-8.5,near:.05,far:40});
  sun.shadow.bias = -.00028;
  sun.shadow.normalBias = .02;
  sun.shadow.radius = 3;
  scene.add(sun);
  const bounce = new T.DirectionalLight('#a8eee2',.47);
  bounce.position.set(4,3,-6);
  scene.add(bounce);
  let reflection;

  return {
    canvas:renderer.domElement,
    dispose(){renderer.dispose();reflection?.dispose();},
    resize(width,height) { renderer.setSize(width,height,false); },
    quality(value) {
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,softGpu?1:(value==='high'?1.5:1)));
      const size=softGpu?512:(value==='high'?1024:768);
      if(sun.shadow.mapSize.x===size) return;
      sun.shadow.map?.dispose();
      sun.shadow.map=null;
      sun.shadow.mapSize.set(size,size);
    },
    prepare(models) {
      fill.intensity=models.rainforest?1.18:models.winter?1.81:1.65;
      fill.color.set(models.winter?'#d9ebff':models.volcanic?'#f8e4d5':'#fff1cc');
      fill.groundColor.set(models.winter?'#829fb7':models.volcanic?'#918999':'#477d6a');
      sun.intensity=models.rainforest?3.05:2.30;
      sun.color.set(models.rainforest?'#ffd29b':models.winter?'#eef5ff':models.volcanic?'#ffdfbb':'#fff3d6');
      sun.shadow.radius=models.rainforest?3.4:3;
      sun.shadow.normalBias=models.rainforest?.012:.02;
      bounce.intensity=models.rainforest?.72:.47;
      if(models.rainforest&&!reflection&&!softGpu)reflection=forestReflection();
      scene.environment=models.rainforest?reflection:null;
      scene.environmentIntensity=models.rainforest?.35:1;
      scene.fog=models.rainforest?mist:models.winter?winterMist:models.volcanic?volcanicMist:null;
      solid.children.forEach(mesh => mesh.geometry.dispose());
      solid.clear();
      const batches = new Map();
      for (const root of [models.scenery,models.routes]) {
        root.updateWorldMatrix(true,true);
        root.traverseVisible(mesh => {
          if (!mesh.isMesh) return;
          const attributes = Object.keys(mesh.geometry.attributes).sort().join(",");
          const id = `${mesh.material.id}-${mesh.castShadow}-${mesh.receiveShadow}-${Boolean(mesh.geometry.index)}-${attributes}`;
          if (!batches.has(id)) batches.set(id,{mesh,copies:[]});
          batches.get(id).copies.push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
        });
      }
      for (const {mesh,copies} of batches.values()) {
        const geometry = copies.length === 1 ? copies[0] : T.mergeGeometries(copies);
        if (copies.length > 1) copies.forEach(copy => copy.dispose());
        if(!geometry) throw new Error("Could not batch the board geometry.");
        const batch = new T.Mesh(geometry,mesh.material);
        batch.castShadow = mesh.castShadow;
        batch.receiveShadow = mesh.receiveShadow;
        solid.add(batch);
      }
      if (models.actors.parent !== scene) scene.add(models.actors,models.effects,models.snakeActors,models.liveEffects);
    },
    render(camera) {
      renderer.render(scene,camera);
      if(shaderFailure) throw new Error(shaderFailure);
    },
  };
}

export async function createBoard(host,initialQuality='high') {
  let quality=initialQuality;
  const models = createModels(await loadRainforestPhotos());
  const rendererName=document.getElementById('renderer-name');
  const rendererReport=document.getElementById('renderer-report');
  const canvas=document.createElement('canvas');
  const {context,facts,release}=openWebGL2(canvas);
  const softGpu=/swiftshader|llvmpipe|software/i.test(facts.adapter||'');
  let hardware=false;
  let renderer;
  if(context) {
    try {
      renderer=createHardwareRenderer(canvas,context,quality,softGpu);
      hardware=true;
    } catch(error) {
      facts.status='WebGL2 setup failed';
      facts.detail=errorText(error);
    }
  }
  renderer ??= createSoftwareRenderer({quality});
  function showRenderer() {
    host.dataset.renderer=hardware?'webgl':'software';
    rendererName.textContent=hardware?'WebGL2':'Software';
    rendererReport.textContent=diagnosticsText(facts);
    const box=rendererName.closest('.renderer-debug');
    if(box) box.hidden=hardware;
  }
  showRenderer();
  host.append(renderer.canvas);
  if(!context) canvas.addEventListener('webglcontextcreationerror',()=>{showRenderer();release();},{once:true});
  const camera = new T.PerspectiveCamera(37,1,.5,100);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height;
  let azimuth = ANGLE;
  let elevation = ELEVATION;
  let renderFrame = 0;
  let cameraFrame = 0;
  let stale = true;
  let paintIn = 0;
  let initialized = false;
  let drag;
  let positions = [];
  let atmosphereChanged = true;
  let animating = false;
  let top = false;
  let zoomFactor = 1;
  let targetZoom = 1;
  let panX = 0;
  let panZ = 0;
  let targetPanX = 0;
  let targetPanZ = 0;
  let zoomFrame = 0;
  const activePointers = new Map();
  let pinchStart = null;
  const zoomButton=document.getElementById('zoom');
  function maxPanFor(z) {
    return z <= 1.001 ? 0 : 4.8 * Math.min(1, (z - 1) / (MAX_ZOOM - 1));
  }
  function clampPan(x, z, zLevel) {
    const limit = maxPanFor(zLevel);
    return [clamp(x, -limit, limit), clamp(z, -limit, limit)];
  }
  function boardPointAt(clientX, clientY) {
    if (!width || !height) return null;
    const rect = host.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const near = new T.Vector3(ndcX, ndcY, -1).unproject(camera);
    const far = new T.Vector3(ndcX, ndcY, 1).unproject(camera);
    const dy = far.y - near.y;
    if (Math.abs(dy) < 1e-6) return null;
    const t = -near.y / dy;
    return t >= 0 ? { x: near.x + (far.x - near.x) * t, z: near.z + (far.z - near.z) * t } : null;
  }
  function updateZoom() {
    zoomButton.hidden=!(models.rainforest||models.winter||models.volcanic);
    const zoomed = targetZoom > 1.02;
    zoomButton.setAttribute('aria-pressed',String(zoomed));
    zoomButton.textContent=zoomed?'Reset zoom':'Zoom in';
  }
  function stepZoom() {
    zoomFrame = 0;
    const dz = targetZoom - zoomFactor;
    const dx = targetPanX - panX;
    const dzp = targetPanZ - panZ;
    if (motion.matches || (Math.abs(dz) < 0.002 && Math.abs(dx) < 0.002 && Math.abs(dzp) < 0.002)) {
      zoomFactor = targetZoom;
      panX = targetPanX;
      panZ = targetPanZ;
      queue(true);
      return;
    }
    const factor = host.dataset.renderer === 'webgl' ? 0.24 : 0.42;
    zoomFactor += dz * factor;
    panX += dx * factor;
    panZ += dzp * factor;
    queue(true);
    zoomFrame = requestAnimationFrame(stepZoom);
  }
  function setZoomTarget(nextZoom, nextPanX = targetPanX, nextPanZ = targetPanZ, immediate = false) {
    targetZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    [targetPanX, targetPanZ] = clampPan(nextPanX, nextPanZ, targetZoom);
    updateZoom();
    cancelAnimationFrame(zoomFrame);
    if (immediate || motion.matches) {
      zoomFactor = targetZoom;
      panX = targetPanX;
      panZ = targetPanZ;
      queue(true);
    } else {
      zoomFrame = requestAnimationFrame(stepZoom);
    }
  }
  zoomButton.addEventListener('click',()=>{
    if (targetZoom > 1.02) setZoomTarget(1, 0, 0);
    else setZoomTarget(MAX_ZOOM, targetPanX, targetPanZ);
  });
  let spotlight=null, focused=0, environment=true, ambientTimer=0, ambientStart=0, jungle=true, activeIndex=0;
  let lastFollowFrame=0, followBlocked=false;
  const marker=document.createElement('div');
  marker.className='tile-focus';
  marker.hidden=true;
  host.append(marker);
  const snowfall=createSnowfall(host);
  const volcanicAtmosphere=createVolcanicAtmosphere(host);
  function paintWeather(time) {
    if(!width||!height) return;
    const visible=environment&&!motion.matches;
    snowfall(camera,width,height,time,models.winter&&visible);
    volcanicAtmosphere(camera,width,height,time,models.volcanic&&visible);
  }
  function ambient(delay=0) {
    clearInterval(ambientTimer);
    clearTimeout(ambientStart);
    if(document.hidden||motion.matches) return;
    const start=()=>{
      ambientTimer=setInterval(()=>{
        if(document.hidden || !initialized) return;
        const time = performance.now();
        const idle = models.idle(activeIndex,time/1000);
        if(models.winter||models.volcanic) paintWeather(time);
        const scenery = environment && (jungle||models.winter||models.volcanic) && (hardware || !animating) && models.ambient(time,activeIndex);
        const spray=models.updateSpray(time);
        if (scenery||spray) atmosphereChanged = true;
        if (idle||scenery||spray) queue();
      },softGpu?220:(hardware?(quality==='high'?85:115):(quality==='high'?115:150)));
    };
    if(delay>0) ambientStart=setTimeout(start,delay);
    else start();
  }
  motion.addEventListener('change',()=>{ambient();paintWeather(performance.now());});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {
      cancelAnimationFrame(renderFrame);
      renderFrame=0;
    } else queue(true);
    ambient();
  });
  function positionMarker() {
    marker.hidden=!focused;
    if(!focused) return;
    const [x,z]=squareCenter(focused);
    marker.style.clipPath='polygon('+[[-.46,-.46],[.46,-.46],[.46,.46],[-.46,.46]].map(([dx,dz])=>{
      const point=new T.Vector3(x+dx,.025,z+dz).project(camera);
      return `${(point.x+1)*50}% ${(1-point.y)*50}%`;
    }).join(',')+')';
  }

  function render() {
    renderFrame = 0;
    if(document.hidden||!initialized||!width||!height) return;
    if (stale) {
      camera.zoom=1;
      if(models.rainforest) fitRainforestCamera(camera,width,height,azimuth,elevation);
      else if(models.winter) fitSnowCamera(camera,width,height,azimuth,elevation);
      else if(models.volcanic) fitVolcanicCamera(camera,width,height,azimuth,elevation);
      else {camera.clearViewOffset();fitCamera(camera,width,height,azimuth,elevation);}
      if(spotlight&&!top) {
        const {x,z,strength,rise}=spotlight;
        const target=models.rainforest?[-.10,-.32,.49]:[0,-.25,.55];
        camera.position.y+=rise*strength*.47;
        camera.zoom*=1+strength*.28;
        camera.lookAt(mix(target[0],x,strength*.55),target[1]+strength*.17,
          mix(target[2],z,strength*.55));
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
      }
      if(!spotlight && zoomFactor > 1.001) {
        if(panX || panZ) {
          camera.position.x+=panX;
          camera.position.z+=panZ;
          camera.updateMatrixWorld();
        }
        camera.zoom*=zoomFactor;
        camera.updateProjectionMatrix();
      }
      positionMarker();
      paintWeather(performance.now());
    }
    try {
      renderer.render(camera,stale,atmosphereChanged);
      atmosphereChanged = false;
      if(hardware&&facts.status!=='WebGL2 active') {
        facts.status='WebGL2 active';
        showRenderer();
      }
    } catch(error) {
      if(!hardware) throw error;
      fallback('WebGL2 frame failed',errorText(error));
      return;
    }
    stale = false;
  }
  function queue(cameraChanged = false) {
    stale ||= cameraChanged;
    if(!document.hidden&&!renderFrame) renderFrame=requestAnimationFrame(render);
  }
  function resize() {
    ({width,height} = host.getBoundingClientRect());
    if (!width || !height) return;
    try {
      renderer.resize(width,height);
    } catch(error) {
      if(!hardware)throw error;
      fallback('WebGL2 resize failed',errorText(error));
      return;
    }
    queue(true);
  }
  function fallback(status,detail) {
    if(!hardware)return;
    hardware=false;
    facts.status=status;
    facts.detail=detail;
    try { renderer.dispose(); } catch(error) {
      console.warn('WebGL2 cleanup failed after fallback.',error);
    }
    renderer=createSoftwareRenderer({quality});
    host.querySelector('canvas').replaceWith(renderer.canvas);
    showRenderer();
    if(initialized)renderer.prepare(models);
    resize();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  if(context)canvas.addEventListener('webglcontextlost',event=>{
    fallback('WebGL2 context lost',event.statusMessage||'The browser lost the graphics context during play. Reload the page to retry WebGL2.');
  },{once:true});

  function orbitChanged() {
    if (!top) return;
    top = false;
    spotlight=null;
    models.labelView(false);
    host.dispatchEvent(new Event('orbit'));
  }

  host.addEventListener('pointerdown', event => {
    activePointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
    if (activePointers.size === 2) {
      drag = undefined;
      host.classList.remove('dragging');
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStart = {dist: Math.max(dist, 1), zoom: targetZoom, midX, midY, panX: targetPanX, panZ: targetPanZ};
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    if(spotlight) {followBlocked=true;spotlight=null;queue(true);}
    const panMode = (event.button === 2 || event.shiftKey) && targetZoom > 1.02;
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY,a:azimuth,e:elevation,pan:panMode,px:targetPanX,pz:targetPanZ};
    try { host.setPointerCapture(event.pointerId); } catch {}
  });
  host.addEventListener('pointermove', event => {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
    }
    if (activePointers.size === 2 && pinchStart) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = clamp(pinchStart.zoom * (dist / pinchStart.dist), MIN_ZOOM, MAX_ZOOM);
      const scale = 12 / (Math.min(width || 400, height || 400) * nextZoom);
      const dx = (midX - pinchStart.midX) * scale;
      const dy = (midY - pinchStart.midY) * scale;
      const cosA = Math.cos(azimuth), sinA = Math.sin(azimuth);
      const nextPanX = pinchStart.panX - (dx * cosA + dy * sinA);
      const nextPanZ = pinchStart.panZ - (-dx * sinA + dy * cosA);
      setZoomTarget(nextZoom, nextPanX, nextPanZ, true);
      return;
    }
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX-drag.x;
    const dy = event.clientY-drag.y;
    if (Math.abs(dx)+Math.abs(dy) < 5 && !host.classList.contains('dragging')) return;
    cancelAnimationFrame(cameraFrame);
    host.classList.add('dragging');
    if (drag.pan) {
      const scale = 12 / (Math.min(width || 400, height || 400) * targetZoom);
      const cosA = Math.cos(azimuth), sinA = Math.sin(azimuth);
      const nextPanX = drag.px - (dx * cosA + dy * sinA) * scale;
      const nextPanZ = drag.pz - (-dx * sinA + dy * cosA) * scale;
      setZoomTarget(targetZoom, nextPanX, nextPanZ, true);
      return;
    }
    orbitChanged();
    azimuth = clamp(drag.a+dx*.004,-.67,.67);
    elevation = clamp(drag.e+dy*.004,.57,1.45);
    queue(true);
  });
  function releasePointer(event) {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) pinchStart = null;
    if (drag && event.pointerId === drag.id) {
      drag = undefined;
      host.classList.remove('dragging');
    }
  }
  host.addEventListener('pointerup', releasePointer);
  host.addEventListener('pointercancel', releasePointer);
  host.addEventListener('lostpointercapture', () => {
    drag = undefined;
    host.classList.remove('dragging');
  });
  host.addEventListener('contextmenu', event => {
    if (targetZoom > 1.02) event.preventDefault();
  });
  host.addEventListener('wheel', event => {
    if (!(models.rainforest || models.winter || models.volcanic)) return;
    event.preventDefault();
    if (spotlight) { followBlocked = true; spotlight = null; }
    const delta = clamp(-event.deltaY, -180, 180);
    if (!delta) return;
    const oldZoom = targetZoom;
    const nextZoom = clamp(oldZoom * Math.exp(delta * 0.0018), MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(nextZoom - oldZoom) < 0.0005) return;
    const hit = boardPointAt(event.clientX, event.clientY);
    let nextPanX = targetPanX;
    let nextPanZ = targetPanZ;
    if (hit && nextZoom > oldZoom) {
      const ratio = 1 - oldZoom / nextZoom;
      nextPanX += (hit.x - targetPanX) * ratio;
      nextPanZ += (hit.z - targetPanZ) * ratio;
    } else if (nextZoom < oldZoom) {
      const shrink = (nextZoom - 1) / Math.max(0.001, oldZoom - 1);
      nextPanX *= shrink;
      nextPanZ *= shrink;
    }
    setZoomTarget(nextZoom, nextPanX, nextPanZ);
  }, { passive: false });
  host.addEventListener('keydown', event => {
    const directions = {ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]};
    const delta = directions[event.key];
    if (!delta) return;
    if(spotlight) {followBlocked=true;spotlight=null;}
    event.preventDefault();
    orbitChanged();
    cancelAnimationFrame(cameraFrame);
    azimuth = clamp(azimuth+delta[0],-.67,.67);
    elevation = clamp(elevation+delta[1],.57,1.45);
    queue(true);
  });

  function arrange(nextPositions) {
    animating = false;
    positions = nextPositions;
    positions.forEach((_, index) => {
      const {point, scale} = pawnPlacement(positions,index,models.showcase);
      models.place(index,point,scale,!positions[index]);
      models.pose(index,'idle',0);
    });
    queue();
  }

  return {
    quality(next) {
      quality=next;
      renderer.quality(quality);
      resize();
      ambient(initialized?0:1600);
    },
    reset(mode,players,layout) {
      animating=false; atmosphereChanged=true;
      spotlight=null; followBlocked=false; focused=0; jungle=!layout||layout.theme==='jungle';
      const priorRainforest=models.rainforest;
      positions = players.map(player => player.position);
      host.querySelectorAll('.board-emote').forEach(el=>el.remove());
      models.reset(mode,players,layout);
      cancelAnimationFrame(zoomFrame);
      zoomFactor=1; targetZoom=1; panX=0; panZ=0; targetPanX=0; targetPanZ=0;
      updateZoom();
      models.labelView(top);
      host.dataset.unresolvedLabels=JSON.stringify(models.unresolvedLabels);
      if(!top&&priorRainforest!==models.rainforest) {
        azimuth=models.rainforest?SHOWCASE_AZIMUTH:ANGLE;
        elevation=models.rainforest?SHOWCASE_ELEVATION:ELEVATION;
      }
      ambient(initialized?0:1600);
      initialized = true;
      try {
        renderer.prepare(models);
      } catch(error) {
        if(!hardware)throw error;
        fallback('WebGL2 board setup failed',errorText(error));
      }
      queue(true);
    },
    sync(players) { arrange(players.map(player => player.position)); },
    relocate(index,square) {
      const next = positions.slice();
      next[index] = square;
      arrange(next);
    },
    follow(point,strength,rise=0) {
      if(!strength) followBlocked=false;
      if(top||motion.matches||followBlocked) return;
      spotlight=strength?{x:point[0],z:point[2],strength,rise}:null;
      const now=performance.now();
      if(hardware||!strength||now-lastFollowFrame>=100) {
        lastFollowFrame=now;
        queue(true);
      }
    },
    routePose(from,t) {models.routePose(from,t);atmosphereChanged=true;queue();},
    spray(point,color,count=12) {
      if(motion.matches) return;
      models.spray(point,color,count,performance.now());
      atmosphereChanged=true;
      queue();
    },
    token(index,point,scale) { animating=true; models.place(index,point,scale,false); queue(); },
    finish(index,kind) { models.finish(index,kind); },
    positionFor(square,index) {
      const next = positions.slice();
      next[index] = square;
      return pawnPlacement(next,index,models.showcase);
    },
    slidePath(from,to,t,mode) { return models.showcase?rainforestSnakePoint(from,to,t):slidePoint(from,to,t,mode); },
    active(index) { activeIndex=index; models.active(index); queue(); },
    ambient(next) { environment=next; ambient(); paintWeather(performance.now()); },
    pose(index,kind,t,yaw,travel) { models.pose(index,kind,t,yaw,travel); queue(); },
    clearEmotes() {
      host.querySelectorAll('.board-emote').forEach(el=>el.remove());
    },
    emote(point,symbol,duration=1400) {
      if(!width||!height) return;
      const projected=new T.Vector3(point[0],(point[1]??0)+.95,point[2]).project(camera);
      const xPct=clamp((projected.x+1)*50,8,92);
      const yPct=clamp((1-projected.y)*50,10,88);
      const badge=document.createElement('span');
      badge.className='board-emote';
      badge.setAttribute('aria-hidden','true');
      badge.textContent=symbol;
      badge.style.left=`${xPct}%`;
      badge.style.top=`${yPct}%`;
      badge.style.setProperty('--emote-ms',`${duration}ms`);
      host.append(badge);
      setTimeout(()=>badge.remove(),duration);
    },
    focus(square,strength=0) {
      focused=square;
      if(strength&&square&&!top) {
        const [x,z]=squareCenter(square);
        spotlight={x,z,strength,rise:0};
      } else if(!square) spotlight=null;
      queue(true);
    },
    figure(color,host) {
      const preview=createSoftwareRenderer();
      const scene=models.preview(color);
      const camera=new T.PerspectiveCamera(34,1,.05,20);
      const width=Math.max(120,host.clientWidth),height=Math.max(120,host.clientHeight);
      preview.resize(width,height);
      preview.prepare(scene);
      host.replaceChildren(preview.canvas);
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
      return angle=>{
        const target=new T.Vector3(0,.55,0);
        camera.position.set(Math.sin(angle)*2.55,1.37,Math.cos(angle)*2.55);
        camera.lookAt(target);camera.updateMatrixWorld();
        preview.render(camera,true);
      };
    },
    view(overhead) {
      if(spotlight) {followBlocked=true;spotlight=null;}
      top = overhead;
      models.labelView(top);
      cancelAnimationFrame(cameraFrame);
      const startA = azimuth;
      const startE = elevation;
      const endA=overhead?0:models.rainforest?SHOWCASE_AZIMUTH:ANGLE;
      const endE=overhead?TOP:models.rainforest?SHOWCASE_ELEVATION:ELEVATION;
      if (motion.matches) {
        azimuth = endA;
        elevation = endE;
        queue(true);
        return;
      }
      paintIn = 0;
      const started = performance.now();
      function tick(now) {
        const t = Math.min((now-started)/360,1);
        if (host.dataset.renderer === 'webgl' || now-paintIn > 29 || t === 1) {
          azimuth = mix(startA,endA,ease(t));
          elevation = mix(startE,endE,ease(t));
          paintIn = now;
          queue(true);
        }
        if (t < 1) cameraFrame = requestAnimationFrame(tick);
      }
      cameraFrame = requestAnimationFrame(tick);
    },
  };
}

export function animateToken(board,index,from,to,kind,duration,mode,signal,{camera=false,skip=()=>false,react=()=>{}}={}) {
  const start=board.positionFor(from,index);
  const end=board.positionFor(to,index);
  const [x,y,z]=start.point;
  const [ex,ey,ez]=end.point;
  const distance = Math.hypot(ex-x,ez-z);
  const yaw = Math.atan2(ex-x,ez-z);
  const slideStart = kind === 'slide' ? squareCenter(from) : null;
  const slideEnd = slideStart ? squareCenter(to) : null;
  const swallow=slideStart&&mode!=='chutes';
  let nextSpray=.22;
  if (signal.aborted) return Promise.resolve();
  if (duration === 0) {
    if(kind==='move') effect('footfall');
    board.relocate(index,to);
    return Promise.resolve();
  }
  const started = performance.now();
  let landed = false;
  return new Promise(resolve => {
    function frame(now) {
      if (signal.aborted) { resolve(); return; }
      const t = skip()?1:clamp((now-started)/duration,0,1);
      const phase=swallow?snakeSequence(t):null;
      const progress = phase?phase.carry:kind==='move'?walkProgress(t):ease(t);
      const point = [mix(x,ex,progress),mix(y,ey,progress),mix(z,ez,progress)];
      const scale = mix(start.scale,end.scale,progress);
      let heading = yaw;
      if (slideStart) {
        const onRoute = board.slidePath(from,to,progress,mode);
        const before = board.slidePath(from,to,Math.max(0,progress-.025),mode);
        const after = board.slidePath(from,to,Math.min(1,progress+.025),mode);
        heading = Math.atan2(after.x-before.x,after.z-before.z);
        point[0] = onRoute.x+mix(x-slideStart[0],ex-slideEnd[0],progress);
        point[1] += phase
          ? onRoute.y*(1-phase.spit)*Math.min(1,t/.28)+Math.sin(Math.PI*phase.spit)*.31
          :(onRoute.y+.11)*Math.sin(Math.PI*t);
        if(phase) board.routePose?.(from,t);
        if(!phase&&t>=nextSpray&&t<.92) {
          board.spray?.([onRoute.x,onRoute.y+.08,onRoute.z],'#c1edf4',5);
          nextSpray+=.19;
        }
        point[2] = onRoute.z+mix(z-slideStart[1],ez-slideEnd[1],progress);
      } else if (kind==='ladder') {
        const rung=ladderPoint(from,to,progress)[1];
        point[1] += rung*Math.sin(Math.PI*t)**.42+Math.abs(Math.sin(t*Math.PI*6))*.045;

      } else if (kind==='spring' || kind==='shortcut') {
        point[1] += Math.sin(Math.PI*t)*(kind==='spring'?1.5:.38);
      }
      if(camera&&t<1) {
        const edge=Math.min(t/.21,(1-t)/.25,1);
        board.follow?.(point,ease(edge),kind==='ladder'?progress:0);
      }
      if (kind==='move' && t>=FOOTFALL && !landed) {
        effect('footfall');
        landed = true;
      }
      react(t);
      if (t < 1) {
        board.token(index,point,scale*(phase?.pawnScale??1));
        board.pose(index,kind,t,heading,distance/scale);
        requestAnimationFrame(frame);
      } else {
        if(camera) board.follow?.(end,0);
        if(phase) {board.routePose?.(from,1);board.spray?.([ex,.18,ez],'#efce82',9);}
        else if(slideStart) board.spray?.([ex,.18,ez],'#c1edf4',10);
        else if(kind==='ladder') board.spray?.([ex,.25,ez],'#ffe098',18);
        board.finish(index,kind);
        board.relocate(index,to);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}
