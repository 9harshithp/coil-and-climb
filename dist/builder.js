import { BOARDS, SPECIALS, squareCenter, slideCoordinates } from './rules.js';
import { decodeBoard, layoutIssues } from './layout.js';

export { decodeBoard };
const byId=id=>document.getElementById(id);
const pack=board=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(board)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function connectBuilder(onUse) {
  const dialog=byId('builder'), base=byId('builder-base'),kind=byId('builder-kind'),name=byId('builder-name');
  const code=byId('builder-code'),status=byId('builder-status'),errors=byId('builder-errors');
  const play=byId('builder-play'),share=byId('builder-share'),grid=byId('builder-grid'),canvas=byId('builder-paths');
  const ctx=canvas.getContext('2d');
  let layout,selected=null;
  const cells=[];
  for(let row=9;row>=0;row--) for(let col=0;col<10;col++) {
    const square=row*10+(row%2?10-col:col+1);
    const button=document.createElement('button');
    button.type='button';button.textContent=square;
    button.addEventListener('click',()=>place(square));
    grid.append(button);
    cells[square]=button;
  }
  for(const board of Object.values(BOARDS)) base.add(new Option(board.name,board.id));
  function reset(id) {
    layout=structuredClone(BOARDS[id]);
    layout.id='custom';layout.name='My '+layout.name;
    name.value=layout.name;
    selected=null;render();
  }
  function drawPaths() {
    const size=canvas.clientWidth;
    if(!size) return;
    canvas.width=canvas.height=Math.ceil(size*(devicePixelRatio||1));
    const scale=canvas.width/10;
    for(const [routes,color,slide] of [[layout.ladders,'#5d4526',false],[layout.slides,'#9c302d',true]]) {
      ctx.strokeStyle=color;ctx.lineWidth=scale*.085;ctx.lineCap='round';
      for(const [start,end] of Object.entries(routes)) {
        const [x,z]=squareCenter(+start),[ex,ez]=squareCenter(end);
        ctx.beginPath();
        for(let i=0;i<=24;i++) {
          const t=i/24;
          const [px,,pz]=slide ? slideCoordinates(+start,end,t,layout.slideStyle||'classic') : [x+(ex-x)*t,0,z+(ez-z)*t];
          ctx[i?'lineTo':'moveTo']((px+5)*scale,(pz+5)*scale);
        }
        ctx.stroke();
        ctx.fillStyle=color;ctx.beginPath();ctx.arc((ex+5)*scale,(ez+5)*scale,scale*.10,0,Math.PI*2);ctx.fill();
      }
    }
  }
  function render() {
    const issues=layoutIssues(layout);
    errors.replaceChildren(...issues.map(message=>Object.assign(document.createElement('li'),{textContent:message})));
    play.disabled=share.disabled=Boolean(issues.length);
    status.textContent=selected ? `Start square ${selected} selected. Choose the destination.` : issues.length ? 'Fix the flagged placements to use or share this board.' : 'Ready to play or share.';
    cells.forEach((cell,i)=>{
      const feature=layout.ladders[i]?'Ladder':layout.slides[i]?'Snake or chute':layout.springs.includes(i)?'Spring':SPECIALS[layout.specials[i]];
      if(feature) cell.dataset.feature=feature; else delete cell.dataset.feature;
      cell.setAttribute('aria-label',`Square ${i}${feature?', '+feature:''}`);
      cell.classList.toggle('selected',i===selected);
    });
    drawPaths();
  }
  function place(square) {
    if(square<2||square>=100) {status.textContent='Squares 1 and 100 are reserved.';return;}
    const tool=kind.value;
    const remove=start=>{
      delete layout.ladders[start];delete layout.slides[start];delete layout.specials[start];
      layout.springs=layout.springs.filter(value=>value!==start);
    };
    if(tool==='erase') remove(square);
    else if(tool==='ladder'||tool==='slide') {
      if(selected===null) selected=square;
      else {
        if(selected===square) {selected=null;render();return;}
        const [from,to]=[selected,square].sort((a,b)=>tool==='ladder'?a-b:b-a);
        const routes=tool==='ladder'?layout.ladders:layout.slides;
        if(Object.keys(routes).length>=16&&!routes[from]) {status.textContent='This route type is full. Erase one route first.';return;}
        remove(from);routes[from]=to;selected=null;
      }
    } else {
      if(square>96){status.textContent='Special tiles go on squares 2–96.';return;}
      if((tool==='spring'?layout.springs.length:Object.keys(layout.specials).length)>=16){status.textContent='Erase a special tile before adding another.';return;}
      remove(square);
      if(tool==='spring') layout.springs.push(square); else layout.specials[square]=tool;
    }
    render();
  }
  function named() {return {...layout,name:name.value.trim()||'Custom board'};}
  base.addEventListener('change',()=>reset(base.value));
  kind.addEventListener('change',()=>{selected=null;render();});
  share.addEventListener('click',async()=>{
    const url=new URL(window.location.origin);
    url.pathname=window.location.pathname;
    url.hash='board='+pack(named());
    code.value=url.href;
    try{await navigator.clipboard.writeText(url.href);status.textContent='Share link copied.';}
    catch{code.select();status.textContent='Select and copy the share link below.';}
  });
  byId('builder-import').addEventListener('click',()=>{
    try {layout=decodeBoard(code.value);base.value=layout.theme;name.value=layout.name;selected=null;render();}
    catch(error){status.textContent=error.message;}
  });
  play.addEventListener('click',()=>{dialog.close();onUse(named());});
  new ResizeObserver(drawPaths).observe(grid);
  reset('jungle');
  return ()=>{
    if(location.hash.startsWith('#board=')) {
      try {layout=decodeBoard(location.hash);base.value=layout.theme;name.value=layout.name;}
      catch(error){code.value=location.href;}
    }
    dialog.showModal();render();
  };
}
