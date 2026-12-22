// C4-B6 approved public body animation receiver. No synthetic frames; absent clips
// retain the current renderer. Source master/metadata must be reviewed first.
(() => {
  const root=typeof window!=="undefined"?window:globalThis;
  const BASE="assets/img/stages/rain-port/bosses/ikari-umibozu/";
  const MOVES=Object.freeze(["idle","walk","sweep","slam","charge","tsunami","chase","pillars","tidal-fan","tide","submerge","stalk","emerge","hurt","exhausted","death"]);
  const clips=new Map();
  let loading=null;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function validate(row){
    if(!row||!MOVES.includes(row.move)||!["grok","agy"].includes(row.agent)||
      !Number.isInteger(row.frames)||row.frames<6||row.frames>8||
      !Array.isArray(row.anchor)||row.anchor.length!==2||!row.anchor.every(n=>Number.isFinite(n)&&n>=0&&n<=512)||
      typeof row.source!=="string"||!row.source.endsWith(".mp4")||
      !/^[a-f0-9]{64}$/.test(row.sha256||""))return null;
    const size=Number.isFinite(row.size)?clamp(row.size,180,360):256;
    const fps=Number.isFinite(row.fps)?clamp(row.fps,4,16):8;
    const file="ikari-umibozu__motion__"+row.move+".webp";
    const impact=Number.isInteger(row.impactFrame)?clamp(row.impactFrame,1,row.frames-2):Math.floor(row.frames/2);
    const recovery=Number.isInteger(row.recoveryFrame)?clamp(row.recoveryFrame,impact+1,row.frames-1):Math.min(row.frames-1,impact+2);
    return {...row,size,fps,file,impact,recovery};
  }
  function load(){
    if(loading)return loading;
    if(typeof root.fetch!=="function"||typeof root.Image!=="function")return Promise.resolve(0);
    loading=root.fetch(BASE+"motion-manifest.json",{cache:"no-store"})
      .then(r=>r.status===200?r.json():null)
      .then(m=>{
        if(!Array.isArray(m?.clips))return 0;
        const rows=m.clips.map(validate).filter(Boolean);
        const unique=new Set();
        for(const row of rows){
          if(unique.has(row.move))continue;unique.add(row.move);
          const image=new root.Image();image.decoding="async";
          image.onload=()=>{if(image.naturalWidth===1024&&image.naturalHeight===2048)clips.set(row.move,{...row,image});};
          image.src=BASE+row.file+'?v='+row.sha256.slice(0,12);
        }
        return unique.size;
      }).catch(()=>0);
    return loading;
  }
  function select(e,elapsed){
    if(!e?.harborMotion||!e.umibozu||!e.final)return null;
    const h=e.hazard,t=h?.t||0;
    if(e.dying)return {move:"death",u:clamp(1-(e.vanish??1),0,1)};
    if(!e.shield&&h?.kind==="harborDive"){
      if(h.phase==="submerge")return {move:"submerge",u:t/(h.submerge||.6)};
      if(h.phase==="stalk")return {move:"stalk",time:elapsed};
      if(h.phase==="warn"){
        const duration=h.warn||.65,lead=Math.min(.25,duration);
        return t<duration-lead?{move:"stalk",time:elapsed}:{move:"emerge",phase:"telegraph",u:(t-duration+lead)/lead};
      }
      // M6-03-R2: burst is a 1.5s emergence presentation; the emerge clip
      // plays its full impact->recovery span over that duration.
      if(h.phase==="burst")return {move:"emerge",phase:"active",u:t/(h.burst||1.5)};
      if(h.phase==="recovery")return {move:"emerge",phase:"recovery",u:t/(h.recover||1.5)};
      return null;
    }
    const moves={harborTsunami:"tsunami",harborChase:"chase",rainVortex:"pillars",tidalFan:"tidal-fan",tide:"tide",slam:"slam",charge:"charge"};
    if(!e.shield&&moves[h?.kind]){
      const duration=h.phase==="telegraph"?(h.warning||h.duration||1):
        h.phase==="recovery"?(h.recovery||h.duration||1):
        (Number.isFinite(h.to)&&h.speed>0?(h.to-h.from)/h.speed:h.duration||1);
      return {move:moves[h.kind],phase:h.phase,u:t/duration};
    }
    if(e.harborHidden)return null;
    // Sealed: candidate locomotion only, no attack clips (A16 slice 36).
    if(e.shield)return {move:e.walking?"walk":"idle",time:elapsed};
    if(e.attackT>0||e.pose==="attack")return {move:"sweep",u:clamp(1-(e.attackT||0)/.24,0,1)};
    if(e.flash>0)return {move:"hurt",u:clamp(1-e.flash/.2,0,1)};
    if(!e.walking&&e.slamRecoverT>0)return {move:"exhausted",time:elapsed};
    return {move:e.walking?"walk":"idle",time:elapsed};
  }
  function sample(clip,pose){
    const n=clip.frames,u=clamp(pose.u||0,0,1);
    if(Number.isFinite(pose.time))return Math.max(0,Math.floor(pose.time*clip.fps))%n;
    if(pose.phase==="telegraph")return Math.min(clip.impact-1,Math.floor(u*clip.impact));
    if(pose.phase==="active")return Math.min(clip.recovery-1,clip.impact+Math.floor(u*(clip.recovery-clip.impact)));
    if(pose.phase==="recovery")return Math.min(n-1,clip.recovery+Math.floor(u*(n-clip.recovery)));
    return Math.min(n-1,Math.floor(u*n));
  }
  function frame(e,elapsed){
    let pose=select(e,elapsed),clip=clips.get(pose?.move);
    // No dedicated charge movie was delivered. Reuse approved-candidate
    // locomotion only for active travel; keep sweep anticipation/recovery.
    if(!clip&&pose?.move==="charge"){
      pose=pose.phase==="active"?{move:"walk",time:elapsed}:{...pose,move:"sweep"};
      clip=clips.get(pose.move);
    }
    if(!clip)return null;
    const i=sample(clip,pose);
    // Center the stalk puddle on the gameplay position instead of the body foot.
    const anchorY=pose.move==='stalk'?424:clip.anchor[1];
    return {...pose,img:clip.image,index:i,col:i%2,row:Math.floor(i/2),
      size:clip.size,ax:clip.anchor[0]*clip.size/512,ay:anchorY*clip.size/512};
  }
  const api={MOVES,validate,select,sample,load,frame};
  root.HARBOR_BOSS_MOTION=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
