export const FINISH = 100;
export const LADDERS = {2:22,6:26,10:30,40:60,61:82};
export const SLIDES = {24:4,33:13,49:32,56:34,58:38,68:48,70:50,84:63,85:66,92:69,95:74};
export const SPRINGS = [25,36,57,88];
export const MODES = {
  classic:'Classic', chutes:'Chutes', switchback:'Switchback', expedition:'Expedition', party:'Party',
  cup:'Expedition Cup', daily:'Daily Trail',
};
export const SPECIALS = {swap:'Swap places',split:'Split next roll',shortcut:'Shortcut'};
export function squareCenter(square) {
  const index = square - 1;
  const row = Math.floor(index / 10);
  const column = index % 10;
  return [((row % 2) ? 9 - column : column) - 4.5, 4.5 - row];
}

const flip = square => Math.floor((square-1)/10)*10 + 11 - ((square-1)%10+1);
const reflect = entries => Object.fromEntries(Object.entries(entries).map(([start,end]) => [flip(+start),flip(end)]));
export const BOARDS = {
  jungle:{id:'jungle',name:'Rainforest',theme:'jungle',ladders:LADDERS,slides:SLIDES,springs:SPRINGS,specials:{25:'shortcut',36:'swap',57:'split',88:'shortcut'}},
  snow:{id:'snow',name:'Snow Fortress',theme:'snow',slideStyle:'chutes',ladders:reflect(Object.fromEntries(Object.entries(LADDERS).filter(([square])=>square!=='10'))),slides:reflect(SLIDES),springs:[28,35,54,83],specials:{28:'shortcut',35:'swap',54:'split',83:'shortcut'}},
  lava:{id:'lava',name:'Volcanic Temple',theme:'lava',ladders:{2:22,5:26,10:30,40:60,61:82},slides:{24:4,34:9,49:29,58:38,65:45,68:48,70:50,84:63,87:66,92:69,95:76},springs:SPRINGS,specials:{25:'split',36:'shortcut',57:'swap',88:'shortcut'}},
};
export const getBoard = board => typeof board === 'string' ? (BOARDS[board] ?? BOARDS.jungle) : (board ?? BOARDS.jungle);
export const slideStyle = (board,mode) => mode === 'chutes' || getBoard(board).slideStyle === 'chutes' ? 'chutes' : 'classic';

export function slideCoordinates(from,to,t,style) {
  const [x,z] = squareCenter(from), [ex,ez] = squareCenter(to);
  const dx=ex-x,dz=ez-z,length=Math.hypot(dx,dz);
  const envelope=Math.sin(Math.PI*t);
  const wiggle=style==='chutes' ? envelope*.45 : Math.sin(t*Math.PI*2.48)*envelope*.52;
  return [x+dx*t-dz/length*wiggle,style==='chutes' ? .70-.55*t : .115+.56*Math.exp(-t*9)+.12*envelope,z+dz*t+dx/length*wiggle];
}

export function resolveRoll(position,roll,mode,layout) {
  const board=getBoard(layout);
  const landing=position+roll;
  if(landing>FINISH) return {landing:position,end:position,kind:'overshoot'};
  if(landing===FINISH) return {landing,end:landing,kind:'win'};
  if(board.ladders[landing]) return {landing,end:board.ladders[landing],kind:'ladder'};
  if(board.slides[landing]) return {landing,end:board.slides[landing],kind:'slide'};
  if(mode==='switchback' && board.springs.includes(landing)) return {landing,end:Math.min(100,landing+3),kind:'spring'};
  return {landing,end:landing,kind:'move'};
}
