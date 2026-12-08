import { mkdir, readdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

const textPaths=(await readdir('dist')).filter(path=>/^[\w-]+\.(html|js|css|json|svg)$/.test(path));
const audioPaths=(await readdir('dist/audio')).filter(path=>/^[a-z-]+\.mp3$/.test(path)).map(path=>'audio/'+path);
const paths=[...textPaths,'vendor/three.js','vendor/LICENSE',...audioPaths];

if(process.argv.includes('--static')) {
  await rm('static',{recursive:true,force:true});
  for(const path of paths) {
    const target='static/'+path;
    await mkdir(dirname(target),{recursive:true});
    if(path==='index.html') {
      const html=(await readFile('dist/index.html','utf8'))
        .replace('<html ', '<html data-api="https://coil-and-climb-preview.coil-and-climb.workers.dev" ');
      await writeFile(target,html);
    } else await copyFile('dist/'+path,target);
  }
  await writeFile('static/_headers',`/vendor/*\n  Cache-Control: public, max-age=604800, immutable\n/audio/*\n  Cache-Control: public, max-age=604800, immutable\n/*.js\n  Cache-Control: public, max-age=3600\n/*.css\n  Cache-Control: public, max-age=3600\n`);
} else {
  const mime={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/manifest+json; charset=utf-8',svg:'image/svg+xml',mp3:'audio/mpeg'};
  const assets={};
  for(const path of paths) {
    const extension=path.split('.').at(-1);
    const binary=extension==='mp3';
    assets['/'+path]=[mime[extension]??'text/plain; charset=utf-8',await readFile('dist/'+path,binary?'base64':'utf8'),binary];
  }
  const modules=await Promise.all(['dist/rules.js','dist/layout.js','dist/play.js','worker/rooms.js','worker/index.js'].map(path=>readFile(path,'utf8')));
  const strip=source=>source.replace(/^import [^\n]+\n/gm,'').replace(/^export (?!default |class )/gm,'');
  await mkdir('dist/server',{recursive:true});
  await mkdir('dist/.openai',{recursive:true});
  await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
  await writeFile('dist/server/index.js',"import { DurableObject } from 'cloudflare:workers';\nconst assets = "+JSON.stringify(assets)+';\n'+modules.map(strip).join('\n'));
}
