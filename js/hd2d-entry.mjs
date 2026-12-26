// Public night-town HD-2D release. Explicit Canvas never imports Three.js or creates GL.
export function shouldUseHD2D(loc,devMode) {
  const lab=devMode?.hd2dLabVersion?.(loc);
  return devMode?.isPublicHD2D?.(loc)===true || lab==='lan' || lab==='v06' || lab==='v07' || lab==='v08' || lab==='v09' || lab==='v10' || lab==='v11' || lab==='v12' || lab==='s4ab' || lab==='s4br';
}
if(typeof window!=='undefined'&&shouldUseHD2D(location,window.DEV_MODE)){
  import('./hd2d/runtime.mjs?v=20261215-public-panel-l1-20261216-lan-and-reefs').then(({mountHD2D})=>{
    const link=document.createElement('link');link.rel='stylesheet';
    link.href=new URL('./hd2d/runtime.css?v=20261216-lan-and-reefs',import.meta.url).href;
    document.head.append(link);
    mountHD2D();
    if(!window.HD2D_V04R)throw new Error('渲染器初始化未完成');
    window.HD2D_BOOT_STATUS?.();
  }).catch(error=>{
    console.warn('[HD2D] Canvas fallback:',error.message);
    window.HD2D_BOOT_STATUS?.(error.message||'渲染模組載入失敗');
  });
}
