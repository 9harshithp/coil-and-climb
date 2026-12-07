import { photos } from './rainforest-textures.js';

export async function loadRainforestPhotos() {
  const entries = await Promise.all(Object.entries(photos).map(async ([name, source]) => {
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + source;
    await image.decode();
    return [name, image];
  }));
  return Object.fromEntries(entries);
}

const imageSize=image=>Math.min(image.width,image.height,512);

const finishes = {
  wood: {tone:'#8f603c', blend:.46, depth:.65, repeat:true},
  stone: {tone:'#485748', blend:.51, depth:.96, repeat:true},
  floor: {tone:'#313f2c', blend:.65, depth:1, repeat:true},
  leaf: {tone:'#467442', blend:.62, depth:.8, repeat:false},
  water: {tone:'#347e77', blend:.77, depth:.29, repeat:true},
};

export function rainforestMaterials(images, imageMaterial, side) {
  const cache = new Map();
  return function material(kind, tint, double = false) {
    const key = [kind,tint,double].join('/');
    if (cache.has(key)) return cache.get(key);
    const spec = finishes[kind];
    const canvas = document.createElement('canvas');
    const size=Math.max(imageSize(images[kind]),256);
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle=tint||spec.tone;
    ctx.fillRect(0,0,size,size);
    ctx.globalAlpha=.88-spec.blend*.62;
    ctx.drawImage(images[kind],0,0,size,size);
    ctx.globalCompositeOperation='color';
    ctx.globalAlpha=.69;
    ctx.fillRect(0,0,size,size);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=kind==='water'?.42:.20;
    ctx.fillRect(0,0,size,size);
    const result=imageMaterial(canvas,{roughness:spec.depth,...(double?{side}:{})},spec.repeat);
    cache.set(key,result);
    return result;
  };
}
