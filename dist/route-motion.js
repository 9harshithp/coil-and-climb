const clamp=t=>Math.max(0,Math.min(1,t));
const between=(t,a,b)=>clamp((t-a)/(b-a));
const smooth=t=>t*t*(3-2*t);

export function snakeSequence(t) {
  const strike=Math.sin(Math.PI*between(t,.13,.45));
  const swallow=between(t,.28,.46);
  const carry=smooth(between(t,.40,.86));
  const spit=between(t,.82,1);
  return {
    notice:Math.sin(Math.PI*between(t,0,.31)),
    strike,
    jaw:Math.max(strike*.97,Math.sin(Math.PI*between(t,.21,.54))),
    carry,
    spit,
    pawnScale:1-.96*swallow+.96*smooth(spit),
    bulge:Math.sin(Math.PI*between(t,.35,.93)),
  };
}
