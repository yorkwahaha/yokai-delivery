"use strict";

// The skill runtime owns the control area, exposure and lifetime.
const YOKAI_SILK_ART=(()=>{
  const id="spider_silk";
  const fieldRules=typeof module==="object" && module.exports ? require("./game-skill-fields.js") : window.GAME_SKILL_FIELDS;
  const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const clamp=t=>Math.max(0,Math.min(1,t));

  function physicalAnchors(area,solids,blocked) {
    if (!solids || typeof blocked!=="function") return [];
    const points=new Map();
    // The D2.2 clear rectangle ends three world units before a solid face.
    // Collect actual face contacts, including the ends of a long wall beside a lane.
    function offer(x,y) {
      if (x<area.x0 || x>area.x1 || y<area.y0 || y>area.y1 || blocked(x,y,2)) return;
      points.set(x+","+y,{x,y});
    }
    for (const wall of solids) {
      if (wall.x1<area.x0-3 || wall.x0>area.x1+3 || wall.y1<area.y0-3 || wall.y0>area.y1+3) continue;
      const left=Math.max(wall.x0,area.x0),right=Math.min(wall.x1,area.x1);
      const top=Math.max(wall.y0,area.y0),bottom=Math.min(wall.y1,area.y1);
      if (top<=bottom) for (const y of [top,(top+bottom)/2,bottom]) {
        offer(wall.x0-3,y);offer(wall.x1+3,y);
      }
      if (left<=right) for (const x of [left,(left+right)/2,right]) {
        offer(x,wall.y0-3);offer(x,wall.y1+3);
      }
      // A D2.2 perimeter vertex can sit anywhere along an actual face.
      for (const p of area.nodes) {
        if ((p.x===wall.x0-3 || p.x===wall.x1+3) && p.y>=top && p.y<=bottom ||
            (p.y===wall.y0-3 || p.y===wall.y1+3) && p.x>=left && p.x<=right) offer(p.x,p.y);
      }
    }
    const sites=[...points.values()].sort((a,b)=>a.x-b.x || a.y-b.y);
    if (sites.length<3) return [];
    function maximum(score) {
      let best=sites[0],value=-Infinity;
      for (const p of sites) {
        const n=score(p);
        if (n>value) {best=p;value=n;}
      }
      return best;
    }
    const a=maximum(p=>distance2(sites[0],p)),b=maximum(p=>distance2(a,p));
    const cross=p=>Math.abs((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x));
    const c=maximum(cross);
    return cross(c)>1e-6*Math.sqrt(distance2(a,b)) ? [a,b,c] : [];
  }

  function create({variant,area,castFrom,level,solids,blocked}) {
    const anchors=variant==="E2" ? physicalAnchors(area,solids,blocked) : [];
    const awakened=level>=5,hub={x:area.x,y:area.y},nodes=area.nodes;
    const spokeCount=Math.min(nodes.length,awakened ? 10 : level===4 ? 8 : 6);
    const spokes=Array.from({length:spokeCount},(_,i)=>nodes[Math.floor(i*nodes.length/spokeCount)]);
    const stages=[[],[],[],[]];
    function strand(stage,a,b,width) {
      if (distance2(a,b)>1e-8) stages[stage].push({a,b,width});
    }
    // The fine perimeter telegraphs the full active D2.2 footprint from frame one.
    for (let i=0;i<nodes.length;i++) strand(0,nodes[i],nodes[(i+1)%nodes.length],13);
    for (const p of spokes) strand(1,hub,p,awakened ? 36 : 27);
    for (let i=0;i<anchors.length;i++) {
      const a=anchors[i],b=anchors[(i+1)%anchors.length];
      strand(1,hub,a,awakened ? 48 : 39);
      const mid=mix(mix(a,b,.5),hub,.15);
      strand(2,a,mid,24);strand(2,mid,b,24);
    }
    const rings=awakened ? [.17,.32,.49,.67,.84] : level===4 ? [.22,.43,.63,.83] : [.26,.52,.78];
    for (const radius of rings) {
      const ring=spokes.map((p,i)=>mix(hub,p,radius*(1+.045*Math.sin(i*2.2+radius))));
      for (let i=0;i<ring.length;i++) {
        const a=ring[i],b=ring[(i+1)%ring.length],mid=mix(mix(a,b,.5),hub,.11);
        const stage=radius<.55 ? 2 : 3;
        strand(stage,a,mid,awakened ? 24 : 20);strand(stage,mid,b,awakened ? 24 : 20);
      }
    }
    for (let i=0;i<nodes.length;i++) strand(3,nodes[i],nodes[(i+1)%nodes.length],awakened ? 39 : 31);
    // Separate render areas allow the native webArea painter to cache each reveal.
    // Never lend it the gameplay area's layer slot or overwrite its strands.
    const layers=stages.map((_,i)=>({x:area.x,y:area.y,x0:area.x0,y0:area.y0,x1:area.x1,y1:area.y1,w:area.w,h:area.h,
      nodes,strands:stages.slice(0,i+1).flat()}));
    const tips=anchors.length ? anchors : spokes.filter((_,i)=>awakened || i%2===0);
    const ties=anchors.map(anchor=>({anchor,node:nodes.reduce((a,b)=>distance2(a,anchor)<=distance2(b,anchor) ? a : b)}));
    return {variant:anchors.length ? "E2" : "E1",area,castFrom:{x:castFrom.x,y:castFrom.y},
      awakened,layers,tips,ties,lastStage:-1};
  }

  // Approximate a hanging thread with continuous segments of the registered
  // thread raster. Sag is in screen units; both world endpoints remain exact.
  function cable(draw,a,b,reach,sag,width,opacity,tilt) {
    if (distance2(a,b)<1e-6 || reach<=0 || opacity<=0) return;
    let previous=a;
    for (let i=1;i<=4;i++) {
      const t=Math.min(reach,i/4),p=mix(a,b,t);
      p.y+=4*t*(1-t)*sag/tilt;
      const dx=p.x-previous.x,dy=p.y-previous.y;
      draw.push({id,event:"launch",foreground:true,lift:0,x:previous.x,y:previous.y,
        angle:Math.atan2(dy,dx),length:Math.hypot(dx,dy),threadWidth:width,opacity});
      if (t>=reach) break;
      previous=p;
    }
  }

  function visuals(plan,age,actors,tilt=1) {
    const {area,awakened}=plan;
    const stage=age<.12 ? 0 : age<.32 ? 1 : age<.52 ? 2 : 3;
    // Release the previous stage's offscreen Canvas on a phase transition.
    if (plan.lastStage!==stage && plan.lastStage>=0) delete plan.layers[plan.lastStage].layer;
    plan.lastStage=stage;
    const draw=[{id,event:"webArea",ground:true,x:area.x,y:area.y,area:plan.layers[stage]}];
    if (age<.72) {
      const a={x:plan.castFrom.x,y:plan.castFrom.y-25/tilt};
      for (const [i,b] of plan.tips.entries()) {
        const t=age-i%3*.055;
        if (t<0) continue;
        const reach=clamp(.06+t/.29),pull=clamp((t-.25)/.22);
        const sag=Math.min(26,Math.hypot(b.x-a.x,(b.y-a.y)*tilt)*.14)*(1-.85*pull);
        cable(draw,a,b,reach,sag,awakened ? 55 : 41,clamp((.72-age)/.16),tilt);
      }
    }
    if (plan.variant==="E2" && age>=.29) for (const {anchor,node} of plan.ties) {
      cable(draw,anchor,node,clamp((age-.29)/.18),3,awakened ? 35 : 27,.86,tilt);
    }
    const review=fieldRules;
    for (const e of actors) {
      if (!review.targetable(e) || !review.insideWeb(area,e)) continue;
      const boss=e.type==="boss",heavy=e.type==="tank" || e.type==="shiome" || e.elite || e.isElite;
      const radius=e.r || (boss ? 33 : heavy ? 24 : 17);
      const width=Math.max(radius*2.6,boss ? 90 : heavy ? 64 : 44)*(awakened ? 1.12 : 1);
      draw.push({id,event:"bind",foreground:true,x:e.x,y:e.y,lift:boss ? 29 : heavy ? 20 : 14,
        visualWidth:width,visualHeight:width*(boss ? .46 : heavy ? .57 : .64),opacity:boss ? .67 : .94});
    }
    return draw;
  }
  return Object.freeze({create,visuals});
})();

if (typeof module==="object" && module.exports) module.exports=YOKAI_SILK_ART;
else window.GAME_SILK_ART=YOKAI_SILK_ART;
