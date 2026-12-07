// The meshes form a rigid toy rig. Both joints solve to the same ankle
// target, so the boot can keep its position while the hips move over it.
export const THIGH = .166;
export const SHIN = .155;
export const BOOT_HEIGHT = .046;
export const FOOTFALL = .88;
export const stepDuration = (fast,color) => fast ? (color===0 ? 80 : 109) : 450;
const TAU = 2 * Math.PI;
const unit = t => Math.max(0,Math.min(1,t));
const smooth = t => t*t*(3-2*t);

export function walkProgress(t) {
  const stride = unit(t/FOOTFALL);
  return stride + .11*Math.sin(TAU*(stride-.25))*(4*stride*(1-stride));
}

export function walkCycle(t, distance, parity) {
  const progress = walkProgress(t);
  const swing = unit(t/FOOTFALL);
  const lift = .13 * Math.sin(Math.PI*swing)**1.35;
  const start = distance*.5;
  // The stance boot references the midpoint of the world-space step.
  const planted = start - distance*progress;
  const moving = -start + 2*distance*smooth(swing) - distance*progress;
  const reach = .255;
  const front = offset => Math.max(-reach,Math.min(reach,offset));
  const release = Math.min(.105,Math.max(0,Math.abs(planted)-reach)*.50);
  const stance = [front(planted),release];
  const raised = [front(moving),lift];
  const stride = parity ? -1 : 1;
  return {
    progress,
    ankles: parity ? [raised,stance] : [stance,raised],
    count: stride * Math.cos(Math.PI*t),
  };
}

export function legAngles(forward, down) {
  const reach = Math.max(.015,Math.min(Math.hypot(forward,down),THIGH+SHIN-.001));
  const hipBend = Math.acos(Math.max(-1,Math.min(1,(THIGH**2+reach**2-SHIN**2)/(2*THIGH*reach))));
  const knee = Math.PI-Math.acos(Math.max(-1,Math.min(1,(THIGH**2+SHIN**2-reach**2)/(2*THIGH*SHIN))));
  const hip = -Math.atan2(forward,down)-hipBend;
  return {hip,knee};
}

export function animateFigure(figure, color, style, t, travel = 0, parity = 0, onTray = false) {
  const {arms,legs,body,head} = figure.userData;
  const lift = Math.sin(Math.PI*t);
  const rhythm = Math.sin(TAU*t);
  let ankles = [[.032,0],[.032,0]];
  let hips = .324;
  let armSwing = 0;
  let lean = 0;
  let sway = 0;
  let reach = 0;
  let jump = 0;
  let yaw = 0;
  let gaze=0;
  let nod=0;
  if(style==='move') {
    const stride = walkCycle(t,travel,parity);
    ankles = stride.ankles;
    hips = .304 + .017*lift - .017*Math.sin(Math.PI*unit((t-FOOTFALL)/(1-FOOTFALL)));
    lean = .075;
    sway = stride.count*.045;
    armSwing = stride.count*.69;
  } else if(style==='ladder') {
    const cycle = Math.sin(TAU*3*t);
    ankles = [[.094,.10+.09*cycle],[.094,.10-.09*cycle]];
    hips = .325;
    lean = .24;
    reach = 1.52;
    armSwing = cycle*.70;
  } else if(style==='slide' || style==='spring' || style==='shortcut') {
    ankles = [[.12,.10+rhythm*.036],[.17,.087-rhythm*.04]];
    hips = .288;
    lean = -.29;
    reach = 1.74;
    armSwing = rhythm*.36;
    sway = rhythm*.16;
  } else if(style==='win'||style==='cheer') {
    jump = lift*[.24,.15,.32,.42,.26,.48][color];
    yaw = [2,-1,1,0,-2,1][color]*Math.PI*t;
    reach = (1.15+color*.105)*lift;
    sway = lift*[.36,-.24,.14,0,-.32,.45][color];
    ankles = [[.055,.03*lift],[.055,.03*lift]];
    nod=-lift*.26;
  } else if(style==='sulk') {
    hips-=lift*.041;
    lean=lift*.16;
    nod=lift*.43;
    gaze=-lift*.14;
    reach=-lift*.21;
  } else if(style==='fight') {
    const phase=TAU*4*t+(parity?Math.PI:0);
    const strike=Math.sin(phase);
    const hit=Math.max(0,strike);
    const recoil=Math.max(0,-strike);
    const kickBeat=Math.max(0,Math.sin(TAU*2*t+(parity?Math.PI:0)));
    jump=Math.abs(Math.sin(TAU*2.5*t+(parity?Math.PI/2:0)))*.16;
    hips=.292;
    lean=.28*hit-.22*recoil;
    yaw=strike*.42;
    armSwing=strike*1.55;
    reach=1.18+hit*.55;
    sway=strike*.22;
    gaze=-strike*.25;
    ankles=[
      [.12+kickBeat*.28,.04+kickBeat*.24],
      [.08,.05*recoil],
    ];
  } else if(style==='kick') {
    const snap=Math.sin(Math.PI*Math.min(1,t*1.25));
    jump=snap*.16;
    hips=.29;
    lean=-.38*snap;
    yaw=-.35*snap;
    reach=1.1*snap;
    armSwing=snap*1.2;
    ankles=[[.06+snap*.44,.04+snap*.36],[.03,0]];
  } else if(style==='knocked') {
    jump=Math.sin(Math.PI*t)*.55;
    hips=.27;
    lean=-.65*t;
    yaw=TAU*1.2*t*(parity?-1:1);
    reach=1.6;
    armSwing=Math.sin(TAU*3*t)*1.3;
    sway=Math.sin(TAU*2*t)*.35;
    ankles=[[.22,.18],[.14,.22]];
  } else {
    const breath = Math.sin(t*2.7);
    hips += breath*.006;
    lean = breath*.023;
    reach = breath*.035;
    gaze=Math.sin(t*1.4)*.09;
    nod=breath*.033;
  }

  const maxReach = THIGH+SHIN-.004;
  const maxHip = Math.min(...ankles.map(([forward,rise])=>
    BOOT_HEIGHT+rise+Math.sqrt(Math.max(.006,maxReach**2-forward**2))));
  hips = Math.min(hips,maxHip);
  figure.position.y = (onTray ? .135 : 0)+jump;
  figure.rotation.y = yaw;
  body.position.y = hips-.324;
  body.rotation.x = lean;
  body.rotation.z = sway;
  head?.rotation.set(nod,gaze,-sway*.30);
  arms.forEach((arm,index)=>{
    arm.rotation.x = -reach + armSwing*(index ? 1 : -1);
    arm.rotation.z = style==='win' || style==='cheer' || style==='slide' ? (index?1:-1)*lift*.43 : 0;
  });
  legs.forEach(({hip,knee,boot},index)=>{
    const [forward,rise] = ankles[index];
    const {hip:upper,knee:lower} = legAngles(forward,hips-BOOT_HEIGHT-rise);
    hip.position.y = hips;
    hip.rotation.x = upper;
    knee.rotation.x = lower;
    boot.rotation.x = -upper-lower;
  });
}
