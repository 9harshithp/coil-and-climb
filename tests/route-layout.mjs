import assert from 'node:assert/strict';
import { LADDERS, SLIDES, SPRINGS, resolveRoll, squareCenter } from '../dist/rules.js';
import { ladderPoint, slidePoint } from '../dist/scene.js';

function trace(start,end,kind) {
  if (kind === 'ladder') {
    return Array.from({length:61},(_,index) => {
      const [x,,z] = ladderPoint(start,end,-.06+index/60*1.12);
      return [x,z,.29];
    });
  }
  const body = Array.from({length:61},(_,index) => {
    const {x,z} = slidePoint(start,end,index/60,kind);
    return [x,z,kind === 'chutes' ? .26 : .22];
  });
  if (kind === 'classic') {
    const head = slidePoint(start,end,0,kind);
    const front = head.clone().sub(slidePoint(start,end,.035,kind));
    front.y = 0;
    front.normalize();
    const heading = Math.atan2(front.x,Math.abs(front.z)*.8+.34);
    for (const [length,radius] of [[.14,.33],[.34,.24],[.52,.14]]) {
      body.push([head.x+Math.sin(heading)*length,head.z+Math.cos(heading)*length,radius]);
    }
  }
  return body;
}

for (const mode of ['classic','chutes']) {
  const routes = [
    ...Object.entries(LADDERS).map(([start,end]) => [+start,end,'ladder']),
    ...Object.entries(SLIDES).map(([start,end]) => [+start,end,mode]),
  ].map(([start,end,kind]) => {
    assert.equal(resolveRoll(start-1,1,mode).end,end);
    return {name:`${start} to ${end}`,samples:trace(start,end,kind)};
  });
  for (let i=0;i<routes.length;i++) {
    const route=routes[i];
    const springs=mode==='classic'
      ? SPRINGS.map(square => ({name:`spring ${square}`,samples:[[...squareCenter(square),.24]]}))
      : [];
    for (const other of [...routes.slice(0,i),...springs]) {
      for (const [x,z,radius] of route.samples) {
        for (const [ox,oz,otherRadius] of other.samples) {
          assert(Math.hypot(x-ox,z-oz) > radius+otherRadius+.12,
            `${mode}: ${route.name} too close to ${other.name}`);
        }
      }
    }
  }
}
console.log('Snake, chute, ladder, and spring footprints have clearance.');
