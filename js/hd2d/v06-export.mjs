// Attach only the download action. Keep a bounded log for the current run.
// M5-37-R1: natural HD play covers both formal HD stages (night-town and
// rain-port); a stage change starts a fresh run log.
const SUPPORTED_STAGES = new Set(['night-town','rain-port']);
export function mountV06Export(document, allowed, quantile, textureReport) {
  const button=document.createElement('button');
  button.id='hd2d-v06-export';button.type='button';button.hidden=true;
  button.textContent='匯出效能 JSON';
  document.body.append(button);
  const rows=[];
  // Keep raw intervals bounded without losing the full-run mean or the
  // start of a long run. Only foreground play contributes to the clock.
  const buckets=[];
  let cursor=0,intervals=0,playMs=0;
  let stage,phase,previous,worldFrames=0,canvasFrames=0;
  document.addEventListener('visibilitychange',()=>{previous=undefined;});

  button.onclick=()=>{
    if(!allowed()||button.hidden)return;
    const latest=cursor?rows.slice(cursor).concat(rows.slice(0,cursor)):rows;
    const json={
      revision:'v06-lan-export-v1',stage,phase,worldFrames,canvasFrames,
      frameTime:quantile(latest.map(row=>row.dt)),rows:latest,...textureReport?.(),
      ...(playMs>=10000&&{fullRun:{intervals,playMs,fps:1000*intervals/playMs,
        buckets:buckets.map(b=>({...b,fps:1000*b.frames/b.ms}))}})
    };
    const href=URL.createObjectURL(new Blob([JSON.stringify(json,null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=href;link.download='yokai-hd2d-v06-ipad.json';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  };

  return function record(nextStage,nextPhase,now,backend,counters) {
    if(!SUPPORTED_STAGES.has(nextStage)||nextStage!==stage||
        (nextPhase==='play'&&(phase==='won'||phase==='lost'))){
      rows.length=0;worldFrames=0;canvasFrames=0;previous=undefined;
      cursor=intervals=playMs=buckets.length=0;
    }
    stage=nextStage;phase=nextPhase;
    if(SUPPORTED_STAGES.has(stage)&&phase==='play'&&!document.hidden){
      if(backend==='HD-2D')worldFrames++;
      else canvasFrames++;
      if(previous!==undefined&&now>previous){
        const dt=now-previous;
        rows[cursor]={dt,backend,uploadBytes:counters?.uploadBytes,textureBytes:counters?.textureBytes};
        cursor=(cursor+1)%7200;
        const index=Math.floor(playMs/10000);
        if(buckets.at(-1)?.index!==index){
          buckets.push({index,frames:0,ms:0,canvas:0,uploadBytes:0});
          if(buckets.length>360)buckets.shift();
        }
        const b=buckets.at(-1);
        b.frames++;b.ms+=dt;b.uploadBytes+=counters?.uploadBytes||0;
        if(backend!=='HD-2D')b.canvas++;
        intervals++;playMs+=dt;
      }
      previous=now;
    }else previous=undefined;
    button.hidden=!allowed()||!SUPPORTED_STAGES.has(stage)||
      !['play','pause','won','lost'].includes(phase)||worldFrames+canvasFrames===0;
  };
}
