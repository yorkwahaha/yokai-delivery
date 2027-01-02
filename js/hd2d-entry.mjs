// All game routes share the same scene. DEV gates only select review controls and saves.
if(typeof window!=='undefined'){
  import('./hd2d/runtime.mjs?v=20261215-public-panel-l1-20261216-lan-and-reefs-m7r2-m7-class-20270102').then(({mountHD2D})=>{
    const link=document.createElement('link');link.rel='stylesheet';
    link.href=new URL('./hd2d/runtime.css?v=20261216-lan-and-reefs',import.meta.url).href;
    document.head.append(link);
    mountHD2D();
    if(!window.HD2D_V04R)throw new Error('渲染器初始化未完成');
    window.HD2D_BOOT_STATUS?.();
  }).catch(error=>{
    console.warn('[HD2D]',error);
    window.HD2D_BOOT_STATUS?.(error.message||'渲染模組載入失敗');
  });
}
