'use strict';
// Reproduce the pinned browser build and the three approved downscaled atlases.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const root=path.resolve(__dirname,'..');
const source=path.resolve(root,process.argv[2]||'node_modules/three');
const info=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8'));
if(info.version!=='0.187.0'||info.license!=='MIT')throw Error('Unexpected Three.js version/license');
const target=path.join(root,'js/hd2d/vendor');
fs.mkdirSync(target,{recursive:true});
const prefix="import { visualRandom } from '../random.mjs';\nconst Math=Object.create(globalThis.Math); Math.random=visualRandom;\n";
for(const name of ['three.module.js','three.core.js']){
  fs.writeFileSync(path.join(target,name),prefix+fs.readFileSync(path.join(source,'build',name),'utf8'));
}
fs.copyFileSync(path.join(source,'LICENSE'),path.join(target,'LICENSE'));
(async()=>{for(const name of ['idle','run','attack']){
  const dir=path.join(root,'assets/img/player-actions');
  await sharp(path.join(dir,name+'.webp')).resize({height:256}).webp({lossless:true}).toFile(path.join(dir,'player__hd2d-'+name+'.webp'));
}})().catch(error=>{console.error(error);process.exitCode=1;});
