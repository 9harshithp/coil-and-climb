const width=512;
const length=1536;

function canvas(w,h) {
  const image=document.createElement('canvas');
  image.width=w;
  image.height=h;
  return image;
}

function makeLayer(photo, period, coarse) {
  const layer=canvas(width,period);
  const ctx=layer.getContext('2d');
  ctx.fillStyle=coarse?'#65867a':'#899c93';
  ctx.fillRect(0,0,width,period);
  const cuts=coarse?[0,.15,.29,.44,.58,.77,.91]:[0,.10,.19,.32,.43,.55,.65,.76,.84,.96];
  const patch=canvas(width,512), p=patch.getContext('2d');
  for(const [index,position] of cuts.entries()) {
    const span=.50+(index*17%7)*.057;
    const source=photo.width*span;
    const x=(photo.width-source)*((index*13%11)/11);
    const y=(photo.height-source)*((index*7%13)/13);
    const height=Math.round(period*(coarse?.22:.15)+(index%3)*28);
    p.setTransform(1,0,0,1,0,0);
    p.globalCompositeOperation='source-over';
    p.clearRect(0,0,width,512);
    p.translate(width/2,256);
    p.rotate(((index*37)%13-6)*.067);
    p.scale(index%2?-1:1,index%3===0?-1:1);
    p.drawImage(photo,x,y,source,source,-width*.68,-355,width*1.36,710);
    p.setTransform(1,0,0,1,0,0);
    p.globalCompositeOperation='destination-in';
    const fade=p.createLinearGradient(0,0,0,512);
    fade.addColorStop(0,'#0000');
    fade.addColorStop(.30,'#000');
    fade.addColorStop(.67,'#000');
    fade.addColorStop(1,'#0000');
    p.fillStyle=fade;
    p.fillRect(0,0,width,512);
    const center=position*period;
    for(const offset of [-period,0,period]) {
      ctx.drawImage(patch,0,Math.round(center+offset-height/2),width,height);
    }
  }
  return layer;
}

function paintStrip(ctx,layer,scroll,span) {
  const start=((scroll%layer.height)+layer.height)%layer.height;
  const first=Math.min(span,layer.height-start);
  const split=first/span*length;
  ctx.drawImage(layer,0,start,width,first,0,0,width,split);
  if(first<span) ctx.drawImage(layer,0,0,width,span-first,0,split,width,length-split);
}

export function createRiverTexture(photo,imageMaterial) {
  const image=canvas(width,length);
  const ctx=image.getContext('2d',{willReadFrequently:true});
  const current=makeLayer(photo,2713,true);
  const ripples=makeLayer(photo,2371,false);
  const base=ctx.createLinearGradient(0,0,width,0);
  for(const [at,tint] of [[0,'#62846e'],[.14,'#3e776e'],[.48,'#326d69'],[.83,'#367971'],[1,'#76927b']]) {
    base.addColorStop(at,tint);
  }
  const bank=ctx.createLinearGradient(0,0,width,0);
  for(const [at,tint] of [[0,'#677958a6'],[.15,'#547a5800'],[.83,'#54908200'],[1,'#82926aad']]) {
    bank.addColorStop(at,tint);
  }
  let material, next=0;
  function flow(time) {
    if(time<next) return;
    next=time+75;
    ctx.fillStyle=base;
    ctx.fillRect(0,0,width,length);
    ctx.globalCompositeOperation='soft-light';
    ctx.globalAlpha=.70;
    paintStrip(ctx,current,750-time*.025,1390);
    ctx.globalAlpha=.40;
    paintStrip(ctx,ripples,170-time*.048,2130);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=1;
    ctx.fillStyle=bank;
    ctx.fillRect(0,0,width,length);
    if(material) {
      material.userData.image=ctx.getImageData(0,0,width,length);
      material.map.needsUpdate=true;
    }
  }
  flow(0);
  material=imageMaterial(image,{roughness:.37});
  material.userData.disposeWithMesh=true;
  return {material,flow};
}
