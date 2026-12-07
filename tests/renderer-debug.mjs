import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnosticsText, openWebGL2 } from '../dist/renderer-debug.js';

class Canvas extends EventTarget {
  constructor(request) {
    super();
    this.request=request;
    this.calls=[];
  }
  getContext(type,options) {
    this.calls.push([type,options]);
    return this.request(this);
  }
}

test('the real game canvas requests WebGL2 only once and reports the adapter',()=>{
  const context={
    VERSION:1,
    getExtension:()=>({UNMASKED_RENDERER_WEBGL:2}),
    getParameter:key=>key===1?'WebGL 2.0':'Example GPU',
  };
  const canvas=new Canvas(()=>context);
  const result=openWebGL2(canvas);
  assert.equal(result.context,context);
  assert.equal(canvas.calls.length,1);
  assert.equal(canvas.calls[0][0],'webgl2');
  assert.match(diagnosticsText(result.facts),/Adapter · Example GPU/);
});

test('software fallback preserves the browser creation failure message',()=>{
  const canvas=new Canvas(target=>{
    const event=new Event('webglcontextcreationerror');
    Object.defineProperty(event,'statusMessage',{value:'Graphics disabled'});
    target.dispatchEvent(event);
    return null;
  });
  const result=openWebGL2(canvas);
  assert.equal(result.context,null);
  assert.equal(diagnosticsText(result.facts),'WebGL2 unavailable\nGraphics disabled');
  result.release();
});

test('a null context without a browser explanation is reported as unknown',()=>{
  const result=openWebGL2(new Canvas(()=>null));
  assert.match(diagnosticsText(result.facts),/supplied no reason/);
  result.release();
});
