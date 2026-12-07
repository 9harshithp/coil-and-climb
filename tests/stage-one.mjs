import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../dist/vendor/three.js';
import { animateToken } from '../dist/board.js';
import { BOOT_HEIGHT, FOOTFALL, legAngles, SHIN, stepDuration, THIGH, walkCycle, walkProgress } from '../dist/figure-motion.js';
import { BOARDS, slideCoordinates, squareCenter } from '../dist/rules.js';
import { fitSnowCamera, fitVolcanicCamera, ladderPoint, pawnPlacement } from '../dist/scene.js';
import { lavaHeat } from '../dist/volcanic-temple.js';
import { buildIceChute } from '../dist/snow-fortress.js';
import { fitRainforestCamera, rainforestSnakePoint, showcaseStart, snakeLook } from '../dist/rainforest-art.js';

test('Rainforest snakes retain their assigned squares and clear the ladders',()=>{
  for(const [start,end] of Object.entries(BOARDS.jungle.slides)) {
    const from=+start;
    for(const [t,square] of [[0,from],[1,end]]) {
      const at=rainforestSnakePoint(from,end,t);
      assert.deepEqual([at.x,at.z],squareCenter(square));
    }
    for(const [other,top] of Object.entries(BOARDS.jungle.ladders)) {
      for(let i=0;i<=24;i++) for(let j=0;j<=24;j++) {
        const point=rainforestSnakePoint(from,end,i/24);
        const [x,,z]=ladderPoint(+other,top,j/24);
        assert(Math.hypot(point.x-x,point.z-z)>snakeLook(from).radius+.36);
      }
    }
  }
});

test('angled and top cameras retain the board, tray and both starting figures',()=>{
  const frame=[];
  for(const x of [-5.64,5.64]) for(const y of [-1.21,.04]) for(const z of [-5.64,5.64]) frame.push([x,y,z]);
  for(const x of [-5.51,-1.60]) for(const z of [5.36,6.89]) frame.push([x,-.42,z]);
  for(let i=0;i<2;i++) {
    const [x,,z]=showcaseStart(i);
    frame.push([x,1.67,z]);
  }
  assert(showcaseStart(1)[0]-showcaseStart(0)[0]>1.4);
  for(const [width,height] of [[975,670],[368,378],[320,370]]) {
    for(const [azimuth,elevation] of [[.19,.67],[0,Math.PI/2-.018],[-.55,.76],[.55,.76]]) {
      const camera=new PerspectiveCamera(37,1,.5,100);
      fitRainforestCamera(camera,width,height,azimuth,elevation);
      for(const point of frame) {
        const projected=new Vector3(...point).project(camera);
        assert(Math.abs(projected.x)<.99&&Math.abs(projected.y)<.99);
      }
    }
  }
});

test('a lone figure is centred and shared positions keep full-size pawns on distinct tile anchors',()=>{
  for(const showcase of [false,true]) {
    for(let square=1;square<=100;square++) {
      const [x,z]=squareCenter(square);
      for(let index=0;index<6;index++) {
        const positions=Array(6).fill(0);
        positions[index]=square;
        const {point}=pawnPlacement(positions,index,showcase);
        assert.equal(point[0],x);
        assert.equal(point[2],z);
      }
      for(let count=2;count<=6;count++) {
        const slots=Array.from({length:count},(_,index)=>pawnPlacement(Array(count).fill(square),index,showcase));
        for(const [index,{point,scale}] of slots.entries()) {
          assert.equal(scale,pawnPlacement([square],0,showcase).scale);
          assert(Math.abs(point[0]-x)<.5 && Math.abs(point[2]-z)<.5);
          for(const other of slots.slice(index+1)) {
            assert.notDeepEqual(point,other.point);
          }
        }
      }
    }
  }
  assert.deepEqual(pawnPlacement([0,0],1,true).point,showcaseStart(1));
});

test('walk has a planted foot, an alternating swing foot and a landing hold',()=>{
  for(const parity of [0,1]) for(const t of [.25,.40,.55,.69]) {
    const {progress,ankles}=walkCycle(t,.59,parity);
    assert.equal(ankles[parity][1],0);
    assert(Math.abs(ankles[parity][0]+progress*.59-.295)<1e-9);
    assert(ankles[1-parity][1]>0);
    const [forward,rise]=ankles[parity];
    const down=.25-BOOT_HEIGHT-rise;
    const {hip,knee}=legAngles(forward,down);
    assert(Math.abs(-THIGH*Math.sin(hip)-SHIN*Math.sin(hip+knee)-forward)<1e-9);
    assert(Math.abs(THIGH*Math.cos(hip)+SHIN*Math.cos(hip+knee)-down)<1e-9);
  }
  let previous=0;
  for(let i=0;i<=100;i++) {
    const next=walkProgress(i/100);
    assert(next>=previous);
    previous=next;
  }
  assert.equal(walkProgress(FOOTFALL),1);
  assert.equal(walkProgress(1),1);
});

test('normal and fast retain distinct timing, and zero motion still relocates',async()=>{
  assert.equal(stepDuration(false,0),450);
  assert.equal(stepDuration(false,5),450);
  assert.equal(stepDuration(true,0),80);
  assert.equal(stepDuration(true,5),109);
  const placements=[];
  const board={positionFor:square=>({point:[square,.015,0],scale:1.70}),
    relocate:(index,square)=>placements.push([index,square])};
  const controller=new AbortController();
  await animateToken(board,0,9,10,'move',0,'snakes',controller.signal);
  controller.abort();
  await animateToken(board,0,10,11,'move',450,'snakes',controller.signal);
  assert.deepEqual(placements,[[0,10]]);
});

test('each ice trough stays centred on the original Snow chute and descends to its assigned exit',()=>{
  for(const [start,end] of Object.entries(BOARDS.snow.slides)) {
    const from=Number(start);
    let mesh;
    const curve=t=>new Vector3(...slideCoordinates(from,end,t,'chutes'));
    buildIceChute(null,{
      add(_root,geometry) { mesh=geometry;return {userData:{}}; },
      bar(){},
      solid(){},
    },curve);
    const vertices=mesh.getAttribute('position');
    for(const [row,expected] of [[0,from],[32,end]]) {
      const [x,z]=squareCenter(expected);
      const first=row*13+4, second=first+1;
      assert(Math.abs((vertices.getX(first)+vertices.getX(second))/2-x)<.00001);
      assert(Math.abs((vertices.getZ(first)+vertices.getZ(second))/2-z)<.00001);
    }
    assert(vertices.getY(4)>vertices.getY(32*13+4));
  }
});

test('Snow framing retains the board and occupied start tray in both default views',()=>{
  const points=[];
  for(const x of [-5.64,5.64]) for(const z of [-5.64,5.64]) {
    points.push([x,0,z],[x,-1.2,z]);
  }
  points.push([-4.69,-.43,6.32],[-4.66,1.2,5.95],[-3.6,1.2,5.95],[-1.05,-.43,6.32]);
  for(const [width,height] of [[975,670],[368,378],[320,370]]) {
    for(const [azimuth,elevation] of [[.225,.82],[0,Math.PI/2-.018]]) {
      const camera=new PerspectiveCamera(37,width/height,.5,100);
      fitSnowCamera(camera,width,height,azimuth,elevation);
      for(const point of points) {
        const projected=new Vector3(...point).project(camera);
        assert(Math.abs(projected.x)<.99 && Math.abs(projected.y)<.99);
      }
    }
  }
});

test('Volcanic framing fits the board and start tray in angled and overhead presets',()=>{
  for(const [width,height] of [[975,670],[368,378],[320,370]]) {
    for(const [azimuth,elevation] of [[.225,.82],[0,Math.PI/2-.018]]) {
      const camera=new PerspectiveCamera(37,width/height,.5,100);
      fitVolcanicCamera(camera,width,height,azimuth,elevation);
      for(const x of [-5.64,5.64]) for(const z of [-5.64,5.64]) for(const y of [0,-1.21]) {
        const p=new Vector3(x,y,z).project(camera);
        assert(Math.abs(p.x)<.99 && Math.abs(p.y)<.99);
      }
      for(const [x,y,z] of [[-4.69,-.43,6.33],[-4.66,1.2,5.95],[-3.6,1.2,5.95],[-1.05,-.43,6.33]]) {
        const p=new Vector3(x,y,z).project(camera);
        assert(Math.abs(p.x)<.99 && Math.abs(p.y)<.99);
      }
    }
  }
});

test('lava illumination varies along the banks and over time',()=>{
  const offsets=[0,.13,.37,.51,.82,1];
  const timeline=Array.from({length:12},(_,index)=>offsets.map(offset=>lavaHeat(index*230,offset)));
  assert(timeline.flat().every(value=>value>=0 && value<=1));
  for(const [first,...later] of timeline) assert(later.some(value=>Math.abs(first-value)>.07));
  for(const [index,initial] of timeline[0].entries()) {
    assert(timeline.slice(1).some(row=>Math.abs(row[index]-initial)>.07));
  }
});


test('the die keeps all six engine faces and both animation lengths',async()=>{
  const {settledDie,FACE_NORMALS,dieDuration}=await import('../dist/die.js');
  for(let value=1;value<=6;value++) {
    for(const [index,face] of FACE_NORMALS.entries()) {
      const up=new Vector3(...face).applyQuaternion(settledDie(value)).y;
      assert.equal(up>.999,index===value-1);
    }
  }
  assert.equal(dieDuration(false),1000);
  assert.equal(dieDuration(true),400);
});
