const MAX_DETAIL = 760;

export function errorText(error) {
  return String(error?.message ?? error).trim().slice(0, MAX_DETAIL);
}

// Request the exact context that Three.js will use. A probe canvas can succeed
// while a second getContext call fails or exceeds the browser's context limit.
export function openWebGL2(canvas) {
  const facts = {status:'Context requested', detail:'', adapter:'', api:''};
  function creationError(event) {
    if (facts.status === 'WebGL2 unavailable' || facts.status === 'Context requested') {
      facts.detail = errorText(event.statusMessage || 'The browser reported a context creation failure without details.');
    }
  }
  canvas.addEventListener('webglcontextcreationerror', creationError);
  let context;
  try {
    context = canvas.getContext('webgl2', {
      alpha:false, antialias:true, powerPreference:'default', failIfMajorPerformanceCaveat:false,
    });
  } catch (error) {
    facts.detail = errorText(error);
  }
  if (!context) {
    facts.status = 'WebGL2 unavailable';
    facts.detail ||= 'The browser returned no WebGL2 context and supplied no reason.';
    return {context:null, facts, release:()=>canvas.removeEventListener('webglcontextcreationerror',creationError)};
  }
  facts.status = 'WebGL2 context created';
  try {
    const info = context.getExtension('WEBGL_debug_renderer_info');
    facts.adapter = info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL) || '') : '';
    facts.api = String(context.getParameter(context.VERSION) || '');
  } catch {
    // Some browsers restrict adapter information for privacy.
  }
  canvas.removeEventListener('webglcontextcreationerror',creationError);
  return {context, facts, release:()=>{}};
}

export function diagnosticsText(facts) {
  const lines=[facts.status, facts.detail];
  if (facts.api) lines.push('API · '+facts.api);
  if (facts.adapter) lines.push('Adapter · '+facts.adapter);
  else if (facts.status === 'WebGL2 active') lines.push('Adapter information is unavailable.');
  return lines.filter(Boolean).join('\n');
}
