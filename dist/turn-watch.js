export const TURN_TIMEOUT = 5000;
export const CPU_DELAY = 600;

export function idleRollLabel(remote, control, pending) {
  if (!control) return remote ? 'Waiting for other player' : 'CPU turn…';
  return pending ? 'Choose an option' : 'Roll';
}

export function createTurnWatch({status, dispatch, recover, now=Date.now,
  later=setTimeout, cancel=clearTimeout}) {
  let timer, eligibleSince, snapshot, progress;
  function touch() { if (snapshot) progress=now(); }
  function suspend() {
    cancel(timer);
    eligibleSince=undefined;
  }
  function fire() {
    eligibleSince=now();
    if (status()==='cpu') dispatch();
  }
  function schedule() {
    suspend();
    if (status()!=='cpu') return;
    eligibleSince=now();
    timer=later(fire,CPU_DELAY);
  }
  function check() {
    const state=status();
    if (snapshot) {
      if (now()-progress>=TURN_TIMEOUT) {
        const next=snapshot;
        snapshot=undefined;
        recover(next);
      }
      return;
    }
    if (state!=='cpu') { suspend();return; }
    eligibleSince??=now();
    if (now()-eligibleSince>=TURN_TIMEOUT) {
      cancel(timer);
      fire();
    }
  }
  return {
    schedule,suspend,check,touch,
    begin(next) { suspend();snapshot=next;touch(); },
    finish() { snapshot=undefined; },
  };
}
