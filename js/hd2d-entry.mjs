// Public night-town HD-2D release. Explicit Canvas never imports Three.js or creates GL.
export function shouldUseHD2D(loc,devMode) {
  return devMode?.isPublicHD2D?.(loc)===true;
}
if(typeof window!=='undefined'&&shouldUseHD2D(location,window.DEV_MODE)){
  import('./hd2d/runtime.mjs').then(({mountHD2D})=>{
    const link=document.createElement('link');link.rel='stylesheet';
    link.href=new URL('./hd2d/runtime.css',import.meta.url).href;
    document.head.append(link);
    mountHD2D();
  }).catch(error=>console.warn('[HD2D] Canvas fallback:',error.message));
}
