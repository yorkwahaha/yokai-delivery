// Execute the actual HD tile publisher against a recorded 2D texture source.
// No main-canvas world blit or WebGL dependency in unit tests.
const fs = require('node:fs'), vm=require('node:vm');
const source=fs.readFileSync('js/hd2d/runtime.mjs','utf8');
const tile=source.slice(source.indexOf('    tile(key,'),source.indexOf('    bossCrop('));
const names={'night-town':'Night','rain-port':'Port','sakura-pass':'Sakura','bamboo-maze':'Bamboo','hyakki-kyoto':'Kyoto'};
exports.floorProbe = (env) => {
  const renderer=env.RENDERER, terrain=new Map(), rows=[], issues=[], surfaces=[];
  const Pass={floor:0,actor:5}, sprite=(...args)=>rows.push(args);
  const globals={terrain, sprite, Pass, frameId:0,currentIsoCase:null,
    newSheet(){const canvas=env.document.createElement('canvas');surfaces.push(canvas);return {canvas,revision:0};},
    context(sheet,w,h){sheet.canvas.width=w;sheet.canvas.height=h;return sheet.canvas.getContext('2d');}};
  const sink=vm.runInNewContext('({'+tile+'})',globals);
  Object.assign(sink,{Pass,sprite,shadow(){},unsupported:reason=>issues.push(reason)});
  return {rows,issues,surfaces,terrain,sink,
    draw(stage,chunks=[],view=null){
      const {x,y}=renderer.getCam();
      globals.frameId++;
      renderer['publish'+names[stage]+'Floor'](sink,view||{left:x,top:y,right:x+900,bottom:y+1000},
        'ground_dirt',chunks,0);
    }
  };
};
