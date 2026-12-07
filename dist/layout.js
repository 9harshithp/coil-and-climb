import { BOARDS, SPECIALS, squareCenter, slideCoordinates } from './rules.js';

function trace(from,to,kind) {
  const [x,z]=squareCenter(from),[ex,ez]=squareCenter(to);
  if(kind==='ladder') return Array.from({length:47},(_,i)=>{
    const t=-.06+i/46*1.12; return [x+(ex-x)*t,z+(ez-z)*t,.28];
  });
  const points=Array.from({length:47},(_,i)=>{
    const [cx,,cz]=slideCoordinates(from,to,i/46,kind); return [cx,cz,kind==='chutes'?.25:.22];
  });
  if(kind==='classic') {
    const [nx,,nz]=slideCoordinates(from,to,.035,kind);
    const direction=Math.hypot(x-nx,z-nz);
    const angle=Math.atan2((x-nx)/direction,Math.abs((z-nz)/direction)*.8+.34);
    for(const [distance,radius] of [[.14,.33],[.34,.24],[.52,.14]]) points.push([x+Math.sin(angle)*distance,z+Math.cos(angle)*distance,radius]);
  }
  return points;
}

export function layoutIssues(board) {
  const issues=[];
  const occupied=new Set();
  const validSquare=n=>Number.isInteger(n)&&n>=1&&n<=99;
  const entries=[
    ...Object.entries(board.ladders).map(([a,b])=>[+a,b,'ladder']),
    ...Object.entries(board.slides).map(([a,b])=>[+a,b,'slide']),
  ];
  for(const [a,b,kind] of entries) {
    if(!validSquare(a)||!validSquare(b)||a===1||b===1||(kind==='ladder'?a>=b:a<=b)) issues.push(`Check ${kind} ${a}–${b}. Use squares 2–99 and the correct direction.`);
    if(occupied.has(a)) issues.push(`Square ${a} starts more than one feature.`);
    occupied.add(a);
  }
  for(const [a] of [...board.springs.map(square=>[square]),...Object.entries(board.specials).map(([square])=>[+square])]) {
    if(!validSquare(a)||a<2||a>96||occupied.has(a)) issues.push(`Square ${a} cannot hold this special tile.`);
  }
  for(const [a,b,kind] of entries) {
    if(occupied.has(b)||board.springs.includes(b)||Object.hasOwn(board.specials,b)) {
      issues.push(`${kind==='ladder'?'Ladder':'Snake'} ${a}–${b} cannot end on another feature.`);
    }
  }
  if(issues.length) return issues;
  for(const style of ['classic','chutes']) {
    const paths=entries.map(([a,b,kind])=>({label:`${a}–${b}`,points:trace(a,b,kind==='slide'?style:kind)}));
    const special=[...new Set([...board.springs,...Object.keys(board.specials).map(Number)])];
    const tiles=special.map(a=>({label:`tile ${a}`,points:[[...squareCenter(a),.20]]}));
    for(let i=0;i<paths.length;i++) {
      const first=paths[i];
      for(const other of [...paths.slice(0,i),...tiles]) {
        if(first.points.some(([x,z,r])=>other.points.some(([ox,oz,or])=>Math.hypot(x-ox,z-oz)<r+or+.08))) issues.push(`${first.label} overlaps ${other.label} (${style==='chutes'?'chutes':'snakes'}).`);
      }
    }
  }
  return [...new Set(issues)];
}

export function decodeBoard(input) {
  if(typeof input!=='string') throw new Error('Enter a valid board code or share link.');
  const code=input.trim().split('#board=').at(-1);
  if(code.length<10||code.length>3500||!/^[-_A-Za-z0-9]+$/.test(code)) throw new Error('Enter a valid board code or share link.');
  let raw;
  try { raw=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)))); }
  catch { throw new Error('This board code could not be read.'); }
  const records=[raw?.ladders,raw?.slides,raw?.specials];
  if(typeof raw?.name!=='string'||!raw.name.trim()||raw.name.length>36||!Object.hasOwn(BOARDS,raw.theme)
    ||!Array.isArray(raw.springs)||raw.springs.length>16
    ||records.some(record=>!record||typeof record!=='object'||Array.isArray(record)||Object.keys(record).length>16)
    ||Object.values(raw.specials).some(value=>!Object.hasOwn(SPECIALS,value))) throw new Error('This code has an invalid board layout.');
  const board={id:'custom',name:raw.name,theme:raw.theme,ladders:raw.ladders,slides:raw.slides,springs:raw.springs,specials:raw.specials};
  if(raw.theme==='snow') board.slideStyle='chutes';
  const issues=layoutIssues(board);
  if(issues.length) throw new Error(issues[0]);
  return board;
}
