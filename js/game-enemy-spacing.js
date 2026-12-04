"use strict";

(() => {
  const cellSize=96, sample=10;
  const body=e=>Math.max(16,Math.min(40,e.r || (e.type==="boss" ? 40 : e.type==="tank" ? 26 : 16)));
  const contact=e=>e.type==="tank" ? 34 : 25;
  const eligible=e=>e.hp>0 && !e.dying && !e.done && !e.vanish && !e.revealT && e.type!=="mis";

  function frame(enemies) {
    const cells=new Map(),points=new Map();
    for (const e of enemies) {
      if (!eligible(e)) continue;
      const x=Math.floor(e.x/cellSize),y=Math.floor(e.y/cellSize),key=x+","+y;
      let bucket=cells.get(key);
      if (!bucket) cells.set(key,bucket=[]);
      const p={x:e.x,y:e.y,cx:x,cy:y,r:body(e),index:points.size};
      points.set(e,p);bucket.push(p);
    }
    return (e,player,blocked,dt,weight=1)=>{
      const p=points.get(e);
      if (!p || (e.type==="boss" || e.type==="shiome" || e.speed===0) || !eligible(e) || e.displacementImmune || e.knockbackImmune) return;
      let vx=0,vy=0;
      for (let y=p.cy-1;y<=p.cy+1;y++) for (let x=p.cx-1;x<=p.cx+1;x++) {
        const bucket=cells.get(x+","+y);
        if (!bucket) continue;
        const start=bucket.length>sample ? p.index*7%bucket.length : 0;
        for (let i=0;i<Math.min(bucket.length,sample);i++) {
          const q=bucket[(start+i)%bucket.length];
          if (q===p) continue;
          const gap=(p.r+q.r)*.83;
          let dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy);
          if (d>=gap) continue;
          if (d<1e-5) {
            const phase=(Math.min(p.index,q.index)+Math.max(p.index,q.index)*13)*2.399963;
            const sign=p.index<q.index ? 1 : -1;
            dx=Math.cos(phase)*sign;dy=Math.sin(phase)*sign;d=1;
          }
          const force=(gap-d)/gap;
          vx+=dx/d*force;vy+=dy/d*force;
        }
      }
      const distance=Math.hypot(vx,vy);
      if (!distance) return;
      const step=Math.min(2.4,dt*65)*weight*Math.min(1,distance);
      const x=e.x+vx/distance*step,y=e.y+vy/distance*step;
      const r=contact(e),wasInside=(e.x-player.x)**2+(e.y-player.y)**2<r*r;
      if (wasInside!==((x-player.x)**2+(y-player.y)**2<r*r) || blocked(x,y,16)) return;
      e.x=x;e.y=y;
    };
  }

  const api={frame};
  if (typeof module==="object" && module.exports) module.exports=api;
  else window.GAME_ENEMY_SPACING=api;
})();
