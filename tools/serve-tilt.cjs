// Interactive game preview for loopback or an explicitly selected private address.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=fs.realpathSync(path.resolve(__dirname,'..'));
const port=Number(process.env.YOKAI_PREVIEW_PORT||8788);
const host=process.env.YOKAI_PREVIEW_HOST||'127.0.0.1';
const devGate=require('../js/dev-mode.js');
const oniB4LanEnabled=process.env.YOKAI_PREVIEW_ONI_B4_LAN==='1';
const hd2dEnabled=process.env.YOKAI_PREVIEW_HD2D==='1' && port===8854;
const v04rEnabled=process.env.YOKAI_PREVIEW_HD2D==='v04r' && port===8855;
const v04rRuntime=v04rEnabled?require('../scratch/hd2d-v04r/runtime-source.cjs')(root):null;
let fixedGame;
const hd2dRoot=path.join(root,'scratch','hd2d-lab');
const hd2dModules=new Map([
  ['/hd2d-dev/a2.mjs','a2.mjs'], ['/hd2d-dev/a2-snapshot.mjs','a2-snapshot.mjs'],
  ['/hd2d-dev/a2-renderer.mjs','a2-renderer.mjs'], ['/hd2d-dev/a2-panel.css','a2-panel.css'],
  ['/hd2d-dev/random.mjs','a2-random.mjs'], ['/hd2d-dev/e1-batches.mjs','e1-batches.mjs'],
  ['/three/three.module.js','node_modules/three/build/three.module.js'],
  ['/three/three.core.js','node_modules/three/build/three.core.js'],
]);
const v04rModules=new Map(['main','contract','world','environment','fixed-lab','stress-lab','frame-profile','skill-profile'].map(name=>
  ['/hd2d-v04r/'+name+'.mjs',path.join(root,'scratch','hd2d-v04r',name+'.mjs')]));
v04rModules.set('/hd2d-v04r/alpha-worker.js',path.join(root,'scratch','hd2d-v04r','alpha-worker.js'));
const v04rAtlases=new Set(['player-idle','player-run','player-attack'].map(name=>'/hd2d-v04r/'+name+'.webp'));
const oniMediaAliases=new Map(require('../assets/img/stages/night-town/boss-finale-manifest.json').assets
  .filter(({source})=>source.startsWith('art/dev-runtime/'))
  .map(({source,path:target})=>['/'+source,'/'+target]));
const stageAudio=require('../js/stage58-audio.js');
const skillExpansion=require('../js/game-skill-expansion.js');
const stageAudioPaths=new Set(stageAudio.entries.map(row=>'/'+row.path));
// Only exact selected DEV art from the generated review index is served.
const devStageArtIndex = path.join(root,'docs/stage-art-review/assets.json');
const devStageArtPaths = new Set(fs.existsSync(devStageArtIndex) ? Object.values(JSON.parse(fs.readFileSync(devStageArtIndex,'utf8'))).flat().map(row=>'/'+row.path).filter(p=>p.startsWith('/art/dev-runtime/img/')) : []);
const extraAudioPaths=[
  'assets/audio/bgm/stages/night-town/night-town__parade.mp3',
  'assets/audio/bgm/stages/night-town/night-town__battle.mp3',
  'assets/audio/bgm/stages/night-town/night-town__boss.mp3',
  'assets/audio/bgm/stages/rain-port/rain-port__battle.mp3',
  'assets/audio/bgm/stages/rain-port/rain-port__boss.mp3',
  'assets/audio/bgm/stages/sakura-pass/sakura-pass__battle.mp3',
  'assets/audio/bgm/stages/sakura-pass/sakura-pass__boss.mp3',
  'assets/audio/bgm/stages/bamboo-maze/bamboo-maze__battle.mp3',
  'assets/audio/bgm/stages/bamboo-maze/bamboo-maze__boss.mp3',
  'assets/audio/bgm/boss/boss__encounter.mp3',
  ...Object.values(skillExpansion.sfxCatalog||{}).map(row=>row.path)
];
const privateHost=hostname=>devGate.isSakuraPlaytest({hostname,search:'?s3play=1'});
if(host!=='0.0.0.0'&&!privateHost(host))throw new Error('Preview host must be loopback or private IPv4');
const localHosts=['127.0.0.1','localhost'].map(name=>port===80?name:name+':'+port);
const hostHeader=host==='::1'?'[::1]':host;
const boundHost=port===80?hostHeader:hostHeader+':'+port;
const previewReferrer=(referer,requestHost)=>{
  if(!referer || !URL.canParse(referer))return null;
  const ref=new URL(referer);
  return ref.origin==='http://'+requestHost && (ref.pathname==='/' || ref.pathname==='/index.html') ? ref : null;
};
const reviewPath='/docs/first-four-stages-phase-e-20261125/';
const audioReview='/stage-audio-review/';
const repairReview='/a6-b3/';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg',
  '.woff2':'font/woff2','.ttf':'font/ttf','.ico':'image/x-icon','.mp4':'video/mp4'};
function sendFile(req,res,file,size){
  const contentType=types[path.extname(file).toLowerCase()]||'application/octet-stream';
  const headers={'content-type':contentType,'cache-control':'no-store',
    'content-length':size,'x-content-type-options':'nosniff'};
  const media=/^(audio|video)\//.test(contentType);
  if(media)headers['accept-ranges']='bytes';
  const range=media&&req.method==='GET'&&/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
  let status=200,streamOptions;
  if(range&&(range[1]||range[2])){
    const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
    const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
    if(start>end)return res.writeHead(416,{...headers,'content-range':`bytes */${size}`,'content-length':0}).end();
    headers['content-range']=`bytes ${start}-${end}/${size}`;
    headers['content-length']=end-start+1;
    status=206;
    streamOptions={start,end};
  }
  res.writeHead(status,headers);
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(file,streamOptions).on('error',()=>res.destroy()).pipe(res);
}
async function stageAudioFiles(req,res) {
  const metadata=await fs.promises.readFile(path.join(root,stageAudio.base,'production.json'),'utf8')
    .then(JSON.parse).catch(()=>({}));
  const expMeta=await fs.promises.readFile(path.join(root,'art/audio/skill-expansion-10-13/production.json'),'utf8')
    .then(JSON.parse).then(doc=>doc?.files||{}).catch(()=>({}));
  const allPaths=[...stageAudio.entries.map(row=>row.path), ...extraAudioPaths];
  const entries=await Promise.all(allPaths.map(async rel=>{
    const stat=await fs.promises.lstat(path.join(root,rel)).catch(()=>null);
    if (!stat?.isFile() || !stat.size) return null;
    const info=metadata?.[rel] || expMeta?.[rel];
    return [rel,info?.bytes===stat.size ? info : {bytes:stat.size}];
  }));
  const available=entries.filter(Boolean);
  const body=JSON.stringify({files:available.map(([file])=>file),metadata:Object.fromEntries(available)});
  res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'content-length':Buffer.byteLength(body),'x-content-type-options':'nosniff'});
  res.end(req.method==='HEAD' ? undefined : body);
}
const server=http.createServer((req,res)=>{
  const requestHost=req.headers.host?.toLowerCase()||'';
  const peer=req.socket.remoteAddress?.replace(/^::ffff:/,'');
  const privatePeer=privateHost(peer);
  if(!privatePeer)return res.writeHead(403).end('Forbidden');
  const hostParts=requestHost.split(':');
  const lanHost=host==='0.0.0.0' && hostParts.length<3 &&
    (hostParts[1]||'80')===String(port) && privateHost(hostParts[0]);
  const localRequest=localHosts.includes(requestHost) && peer==='127.0.0.1' ||
    host==='::1' && peer==='::1' && requestHost===boundHost;
  const boundRequest=host!=='0.0.0.0' && requestHost===boundHost;
  if(!localRequest&&!boundRequest&&!lanHost)return res.writeHead(403).end('Forbidden');
  // Perf reports auto-return from iPad/desktop runs into scratch/perf-reports.
  // Private-peer + host checks above already passed; cap size, require JSON.
  if(req.method==='POST'&&req.url.startsWith('/__perf-report')){
    // Server-side DEV gate: only the perf panel page (same-origin referer
    // carrying perf=1) may upload; private-peer/host checks already passed.
    const ref=previewReferrer(req.headers.referer,requestHost);
    if(!ref||ref.searchParams.get('perf')!=='1')
      return res.writeHead(403).end('DEV perf entry required');
    const chunks=[];let size=0;
    req.on('data',chunk=>{size+=chunk.length;if(size>8*1024*1024){res.writeHead(413).end('Too large');req.destroy();}else chunks.push(chunk);});
    req.on('end',()=>{
      let label='report';
      try{label=new URL(req.url,'http://localhost').searchParams.get('label')||label;}catch{}
      label=label.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,48)||'report';
      const body=Buffer.concat(chunks);
      try{JSON.parse(body.toString('utf8'));}catch{return res.writeHead(400).end('Bad JSON');}
      const dir=path.join(root,'scratch','perf-reports');
      fs.mkdirSync(dir,{recursive:true});
      const stamp=new Date().toISOString().replace(/[:.]/g,'-');
      // Atomic no-overwrite: wx flag + sequence suffix on collision.
      let file=null;
      for(let n=0;n<100&&!file;n++){
        const candidate=path.join(dir,stamp+'-'+label+(n?'-'+n:'')+'.json');
        try{fs.writeFileSync(candidate,body,{flag:'wx'});file=candidate;}
        catch(err){if(err.code!=='EEXIST')return res.writeHead(500).end('Write failed');}
      }
      if(!file)return res.writeHead(409).end('Name collision');
      // Capacity control (project 5GB hard cap): keep newest 50 reports
      // and at most 64MiB total, pruning oldest first.
      try{
        const rows=fs.readdirSync(dir).filter(name=>name.endsWith('.json'))
          .map(name=>{const st=fs.statSync(path.join(dir,name));
            return {name,mtime:st.mtimeMs,size:st.size};})
          .sort((a,b)=>b.mtime-a.mtime);
        let total=rows.reduce((sum,row)=>sum+row.size,0);
        for(const row of rows.slice(50)){fs.unlinkSync(path.join(dir,row.name));total-=row.size;}
        for(let i=Math.min(50,rows.length)-1;i>=0&&total>64*1024*1024;i--){
          if(rows[i].name===path.basename(file))continue;
          fs.unlinkSync(path.join(dir,rows[i].name));total-=rows[i].size;
        }
      }catch{}
      res.writeHead(200,{'content-type':'application/json'})
        .end(JSON.stringify({ok:true,file:path.basename(file)}));
    });
    return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end('Method not allowed');
  let url;
  try { url=new URL(req.url,'http://localhost'); }
  catch { res.writeHead(400).end('Bad request');return; }
  if(!req.url.startsWith('/')||req.url.startsWith('//')||url.origin!=='http://localhost')
    return res.writeHead(400).end('Bad request');
  let name;
  try { name=decodeURIComponent(url.pathname); }
  catch { res.writeHead(400).end('Bad path');return; }
  if(name==='/')name='/index.html';
  const fixedLab=v04rEnabled && name==='/fixed-lab.html';
  if(v04rEnabled && name==='/hd2d-v04r/fixed-game.js') {
    if(!fixedGame)try {
      const {instrumentSource}=require('../scratch/hd2d-lab/a2-check.cjs');
      const {addFixture}=require('../scratch/hd2d-v04r/fixed-source.cjs');
      fixedGame=addFixture(instrumentSource(v04rRuntime.get('/js/game.js').toString('utf8')));
    } catch(error) {
      console.error('V0.4R fixed scene',error.message);
      return res.writeHead(500).end('Fixed scene unavailable');
    }
    res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});
    return res.end(req.method==='HEAD'?undefined:fixedGame);
  }
  if (v04rRuntime?.has(name)) {
    res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
    return res.end(req.method==='HEAD'?undefined:v04rRuntime.get(name));
  }
  if (v04rEnabled && v04rAtlases.has(name)) {
    return fs.readFile(path.join(root,'scratch','hd2d-v04r',path.basename(name)),(error,body)=>{
      if(error)return res.writeHead(404).end('Not found');
      res.writeHead(200,{'content-type':'image/webp','cache-control':'no-store','x-content-type-options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:body);
    });
  }
  if ((hd2dEnabled || v04rEnabled) && (fixedLab || name==='/index.html' || hd2dModules.has(name) || (v04rEnabled && v04rModules.has(name)))) {
    const page=fixedLab||name==='/index.html';
    const gate=new URL(req.url,'http://'+requestHost);
    const variant=v04rEnabled?'v04r':'a2';
    const routeParams=devGate.searchParams(gate);
    const explicitV04R=routeParams.size===2&&routeParams.get('dev')==='1'&&routeParams.get('hd2d')==='v04r';
    if (page && (v04rEnabled?!explicitV04R:!devGate.isHd2dLab(gate)))
      return res.writeHead(307,{location:(fixedLab?'/fixed-lab.html':'/index.html')+'?dev=1&hd2d='+variant,'cache-control':'no-store'}).end();
    const source=page?path.join(root,'index.html'):v04rModules.get(name)||path.join(hd2dRoot,hd2dModules.get(name));
    return fs.readFile(source,'utf8',(error,body)=>{
      if (error) return res.writeHead(404).end('Not found');
      if(fixedLab)body=body.replace(/src="js\/game\.js\?[^"]+"/,'src="/hd2d-v04r/fixed-game.js"');
      if (page) body=body.replace(/<script>\s*if \('serviceWorker' in navigator\)[\s\S]*?<\/script>/,
        '<link rel="stylesheet" href="/hd2d-dev/a2-panel.css"><script type="module" src="'+
        (fixedLab?'/hd2d-v04r/fixed-lab.mjs':v04rEnabled?'/hd2d-v04r/main.mjs':'/hd2d-dev/a2.mjs')+'"></script>');
      // Three.js UUIDs use Math.random. Bind only these preview modules to an independent RNG.
      if (name.startsWith('/three/')) body='import { visualRandom } from "/hd2d-dev/random.mjs";\n'
        +'const Math=Object.create(globalThis.Math); Math.random=visualRandom;\n'+body;
      const type=page?'text/html':name.endsWith('.css')?'text/css':'text/javascript';
      res.writeHead(200,{'content-type':type+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:body);
    });
  }
  const combatReview=/^\/c3a-review\/(?:index\.html|v2-review\.js|v2-evidence\/(?:night-town|rain-port|sakura-pass|bamboo-maze|hyakki-kyoto|snow-temple|spirit-ferry|yomi)-w[1-4](?:-(?:comparison|sequence)\.webp|\.json)|v2-replay\/(?:night-town|sakura-pass)-w[1-4]\.(?:mp4|webp))?$/.test(name);
  if(combatReview) {
    if(!localRequest)return res.writeHead(403).end('Forbidden');
    const asset=name.slice('/c3a-review/'.length)||'index.html';
    name=asset.startsWith('v2-replay/')
      ? '/scratch/balance-round2/c3a-v2-seat2-shots/'+asset.slice('v2-replay/'.length)
      : '/scratch/balance-round2/c3a-playtest/'+asset;
  }
  if(name===repairReview.slice(0,-1))
    return res.writeHead(307,{location:repairReview,'cache-control':'no-store'}).end();
  const repairAsset = /^\/a6-b3\/(?:index\.html|review\.js|fonts\/YokaiKaiSupplement-(?:Bold|Regular)\.ttf|images\/[a-z0-9_-]+\.(?:png|webp)|audio\/[a-z0-9-]+\.mp3)$/.test(
    name===repairReview ? repairReview+'index.html' : name);
  if(repairAsset) {
    if(!localRequest)return res.writeHead(403).end('Forbidden');
    name='/scratch'+(name===repairReview ? repairReview+'index.html' : name);
  }
  if(name===audioReview+'files.json') {
    stageAudioFiles(req,res).catch(()=>res.writeHead(500).end('Audio catalog unavailable'));
    return;
  }
  if(name===audioReview.slice(0,-1))
    return res.writeHead(307,{location:audioReview,'cache-control':'no-store'}).end();
  const localAudioReview=name===audioReview || name===audioReview+'review.js';
  if(localAudioReview) {
    if(!localRequest)return res.writeHead(403).end('Forbidden');
    name='/docs/stage-audio-review/'+(name===audioReview ? 'index.html' : 'review.js');
  }
  if(name==='/phase-f'||name==='/phase-f/')name='/docs/phase-f-playtest-20261127.html';
  const phaseFReview=name==='/docs/phase-f-playtest-20261127.html';
  if(name==='/c3b5-hud'||name==='/c3b5-hud/')name='/docs/c3b5-hud.html';
  const oniHudReview=name==='/docs/c3b5-hud.html';
  if(name==='/phase-e'||name==='/phase-e/')
    return res.writeHead(307,{location:reviewPath+'index.html','cache-control':'no-store'}).end();
  if(name==='/font-v2'||name==='/font-v2/')
    return res.writeHead(307,{location:'/font-v2/index.html','cache-control':'no-store'}).end();
  const fontReview=/^\/font-v2\/(?:index\.html|preview\.(?:js|css)|coverage\.json|missing-glyphs\.md|captures\/[a-z0-9-]+\.webp|fonts\/[a-z]+\.woff2|sources\/ofl-[a-z]+\.txt)$/.test(name);
  if(fontReview)name='/scratch'+name;
  const review=name.startsWith(reviewPath)&&/^(?:index\.html|[a-z0-9-]+\.jpg)$/.test(name.slice(reviewPath.length));
  const lateReview=/^\/docs\/stage-art-review\/(?:index\.html|assets\.json)$/.test(name);
  const expansionReview=/^\/art\/skill-expansion-10-13\/(?:manifest\.json|(?:cards|icons|vfx)\/[a-z0-9_-]+\.webp)$/.test(name);
  if (name==='/stage-art-review'||name==='/stage-art-review/')
    return res.writeHead(307,{location:'/docs/stage-art-review/index.html','cache-control':'no-store'}).end();
  const stageTrial=(
    /^\/art\/stage5-hyakki-kyoto\/scene\/hyakki-kyoto__(ground(?:-grid|-[0-5])?|perimeter-ground|grocery|sweets-house|noodle-house|tea-house|three-tier-pagoda|stall|crate-stack|stone-lantern|double-lantern|block-frontage|block-wall|maple|footbridge|festival-kiosk|festival-banners|red-railing|maple-leaves|perimeter-gate|cloth-merchant|market-shrine|rear-townhouses|stone-basin|lantern-stand|komainu|maple-shrub)\.webp$/.test(name)
    || /^\/art\/stage5-hyakki-kyoto\/characters\/poses\/kyoto-(straw-sandal|crow-bell-courier|rice-bale-oni|box-bellows|taiko-warden|brocade-puppeteer|procession-marshal)__sprite__(idle|windup|action)\.webp$/.test(name)
    || /^\/art\/stage5-hyakki-kyoto\/characters\/poses\/kyoto-(straw-sandal|crow-bell-courier|rice-bale-oni|box-bellows)__sprite__walk\.webp$/.test(name)
    || /^\/art\/stage5-hyakki-kyoto\/characters\/vfx\/kyoto-(taiko|pennant|procession)__(warning|impact)\.webp$/.test(name)
    || /^\/art\/stage5-hyakki-kyoto\/characters\/vfx\/kyoto-(shooter__projectile|boss__arrival)\.webp$/.test(name)
    || /^\/art\/stage6-snow-temple\/scene\/snow-temple__(ground-[0-5]|shrine|temple|torii|stone-lantern|steps|bridge|boulders|pine|ice-cliff|offertory|paper-lantern|cedar-fence|ice-patch|snowdrift|octagonal-shrine|juniper)\.webp$/.test(name)
    || /^\/art\/stage6-snow-temple\/characters\/poses\/snow-(rabbit|kamaitachi|ice-badger|lantern-monk|frost-bell-guardian|white-kimono|mountain-lion)__sprite__(idle|windup|action)\.webp$/.test(name)
    || /^\/art\/stage6-snow-temple\/characters\/vfx\/snow-(frost-bell|ice-gale|blizzard-claws)__(warning|impact)\.webp$/.test(name)
    || /^\/art\/stage6-snow-temple\/characters\/vfx\/snow-(shooter__projectile|boss__arrival)\.webp$/.test(name)
    || /^\/art\/(?:stage7-spirit-ferry\/scene\/spirit-ferry|stage8-yomi\/scene\/yomi)__[a-z0-9-]+\.webp$/.test(name)
    || /^\/art\/(?:stage7-spirit-ferry\/characters\/(?:poses|vfx)\/ferry|stage8-yomi\/characters\/(?:poses|vfx)\/yomi)-[a-z0-9-]+__(?:sprite__(?:idle|windup|action)|warning|impact|projectile|arrival)\.webp$/.test(name)
  );
  const metaAudio=localRequest && /^\/art\/dev-runtime\/audio\/sfx\/meta\/(?:ready|cast)\.mp3$/.test(name);
  const ref=previewReferrer(req.headers.referer,requestHost);
  const oniB4Lan=oniB4LanEnabled && !!ref && devGate.isNightTownOniB4Lan(ref);
  const oniRecoveryArt=(localRequest || oniB4Lan) && /^\/art\/dev-runtime\/img\/enemies\/night-town-boss\/night-town-boss__(?:c3b3-(?:exhaust|down|sweep|cleave))\.webp$/.test(name) ||
    localRequest && /^\/art\/dev-runtime\/img\/enemies\/night-town-boss\/night-town-boss__c3b-(?:smash-exhausted|pillar-break)\.webp$/.test(name);
  const oniPillarAndMotion=(localRequest || oniB4Lan) && (
    /^\/art\/dev-runtime\/img\/enemies\/night-town-boss\/night-town-boss__(?:motion|pursuit|gait)\.webp$/.test(name) ||
    name === '/art/dev-runtime/img/stages/night-town/props/night-town__seal-pillar.webp'
  );
  const oniB4LanMedia=oniB4Lan &&
    /^\/art\/dev-runtime\/(?:img\/vfx|audio\/sfx)\/enemies\/(c3a-(?:night-stone|oni-(?:spin|rush)|v2-(?:oni|stone-lion|lantern-monk|gate-statue)))\/\1__(?:warning|impact|phase)(?:__f\d\d)?\.(?:webp|mp3)$/.test(name);
  const c3aMedia=oniPillarAndMotion || oniB4LanMedia || localRequest && (
    /^\/art\/dev-runtime\/img\/vfx\/enemies\/(c3a-[a-z0-9-]+)\/\1__(?:warning|impact)(?:__f\d\d)?\.webp$/.test(name) ||
    /^\/art\/dev-runtime\/audio\/sfx\/enemies\/(c3a-[a-z0-9-]+)\/\1__(?:warning|impact|phase)\.mp3$/.test(name)
  );
  const devFont=/^\/art\/ui-font-trials\/YokaiTrial(?:BakudaiTC|MasaTC|WenKaiTC|Xuandong)\.woff2$/.test(name);
  const privateCue=/^\/assets\/audio\/sfx\/skills\/(hamaya\/hamaya__draw|ice-ball\/ice-ball__(?:enemy-hit|wall-hit)|wind-hole\/wind-hole__slice|spider-silk\/spider-silk__(?:bind|tick))\.mp3$/;
  const cueMatch=privateCue.exec(name);
  if(cueMatch && !localRequest)return res.writeHead(403).end('Forbidden');
  if(cueMatch)name='/art/dev-runtime/audio/sfx/c2-local/'+cueMatch[1]+'.mp3';
  const harborPreview=localRequest || (!!ref && devGate.hd2dLabVersion(ref)==='v07');
  const harborTsunamiArt=harborPreview && /^\/art\/dev-runtime\/img\/vfx\/enemies\/ikari-umibozu\/ikari-umibozu__(?:four-way-tsunami|tsunami-loop-(?:grok|agy))\.webp$/.test(name);
  const harborMotion=harborPreview && /^\/art\/dev-runtime\/img\/enemies\/ikari-umibozu\/(?:motion-manifest\.json|ikari-umibozu__(?:idle|walk|sweep|slam|charge|tsunami|chase|pillars|tidal-fan|tide|submerge|stalk|emerge|hurt|exhausted|death)__(?:grok|agy)\.webp)$/.test(name);
  const harborFinisherArt=harborPreview && name==='/art/dev-runtime/img/stages/rain-port/scene/rain-port__finisher.webp';
  const sakuraTrial=ref && devGate.sakuraBossTrial(ref);
  const hd2dLanDev=!!ref && devGate.isHd2dLanDev?.(ref);
  const sakuraLanHd=ref && devGate.isSakuraLanHd?.(ref); // M6-16: iPad stage-3 HD acceptance entry
  const sakuraPreview=(port===8858 && !!ref && devGate.hd2dLabVersion(ref)==='v08' &&
    (sakuraTrial!=='c2' && sakuraTrial!=='c3a' || localRequest)) || hd2dLanDev;
  const sakuraB3R2Art=sakuraPreview && (
    /^\/art\/dev-runtime\/img\/enemies\/(sakura-tengu|night-sakura-princess|ancient-sakura-guardian)\/\1__sprite__(?:idle|attack)\.webp$/.test(name) ||
    /^\/art\/dev-runtime\/img\/stages\/sakura-pass\/props\/sakura-pass__petal__f0[1-4]\.webp$/.test(name)
  );
  const guardianMotion=/^\/art\/dev-runtime\/img\/enemies\/ancient-sakura-guardian\/(?:motion-manifest\.json|ancient-sakura-guardian__motion__(?:idle|walk|root-burst|root-spread|wood-slam)\.webp)$/.test(name);
  const princessMotion=/^\/art\/dev-runtime\/img\/enemies\/night-sakura-princess\/(?:motion-manifest\.json|night-sakura-princess__motion__(?:idle|drift|fan|blink)\.webp)$/.test(name);
  const tenguMotion=/^\/art\/dev-runtime\/img\/enemies\/sakura-tengu\/(?:motion-manifest\.json|sakura-tengu__motion__(?:idle|chase|fan)\.webp)$/.test(name);
  if(!hd2dLanDev){
    if(guardianMotion && !((localRequest && ref && devGate.sakuraGuardianMotion(ref)) || sakuraLanHd))
      return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
    if(princessMotion && !((localRequest && ref && devGate.sakuraPrincessMotion(ref)) || sakuraLanHd))
      return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
    if(tenguMotion && !((localRequest && ref && devGate.sakuraTenguMotion(ref)) || sakuraLanHd))
      return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  }
  const tideCrabMotionArt=/^\/art\/dev-runtime\/img\/enemies\/tide-crab\/(?:motion-manifest\.json|tide-crab__(?:idle|walk|tidalFan|tidalFan-reverse|rainVortex|tide|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse)\d\d\.webp)$/.test(name);
  if(tideCrabMotionArt && !(localRequest && ref && devGate.tideCrabMotion(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const shipwreckPrincessMotionArt=/^\/art\/dev-runtime\/img\/enemies\/shipwreck-princess\/(?:motion-manifest\.json|shipwreck-princess__(?:idle|walk|tidalFan|tidalFan-reverse|rainVortex|tide|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(shipwreckPrincessMotionArt && !(localRequest && ref && devGate.shipwreckPrincessMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  // A17 slice40 cropped sub-rects: separate exact opt-in — loopback DEV
  // referer must carry BOTH rainCrop=1 and the per-boss motion gate.
  // Without it (incl. public mode) these paths are never served; the
  // original full-frame files above keep their existing gate unchanged.
  const tideCrabCroppedArt=/^\/art\/dev-runtime\/img\/enemies\/tide-crab\/cropped\/(?:motion-cropped-manifest\.json|tide-crab__(?:idle|walk|tidalFan|tidalFan-reverse|rainVortex|tide|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse)\d\d\.webp)$/.test(name);
  if(tideCrabCroppedArt && !(localRequest && ref && devGate.rainCropMotion?.(ref) && devGate.tideCrabMotion(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const shipwreckPrincessCroppedArt=/^\/art\/dev-runtime\/img\/enemies\/shipwreck-princess\/cropped\/(?:motion-cropped-manifest\.json|shipwreck-princess__(?:idle|walk|tidalFan|tidalFan-reverse|rainVortex|tide|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(shipwreckPrincessCroppedArt && !(localRequest && ref && devGate.rainCropMotion?.(ref) && devGate.shipwreckPrincessMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const bambooBoarMotionArt=/^\/art\/dev-runtime\/img\/enemies\/bamboo-boar\/(?:motion-manifest\.json|bamboo-boar__(?:idle|walk|bambooCut|bambooShoots|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(bambooBoarMotionArt && !(localRequest && ref && devGate.bambooBoarMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const inkBambooWitchMotionArt=/^\/art\/dev-runtime\/img\/enemies\/ink-bamboo-witch\/(?:motion-manifest\.json|ink-bamboo-witch__(?:idle|walk|bambooCut|bambooShoots|basicSlash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:bambooCut|bambooShoots|basicSlash|idle|walk|hurt|death)\/ink-bamboo-witch__(?:idle|walk|bambooCut|bambooShoots|basicSlash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(inkBambooWitchMotionArt && !(localRequest && ref && devGate.inkBambooWitchMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const kyotoCrossroadsMotionArt=/^\/art\/dev-runtime\/img\/enemies\/kyoto-crossroads-boss\/(?:motion-manifest\.json|kyoto-crossroads-boss__(?:idle|walk|crossing|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:crossing|idle|walk|hurt|death)\/kyoto-crossroads-boss__(?:idle|walk|crossing|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(kyotoCrossroadsMotionArt && !(localRequest && ref && devGate.kyotoCrossroadsMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const snowBearMotionArt=/^\/art\/dev-runtime\/img\/enemies\/snow-mountain-lion\/(?:motion-manifest\.json|snow-mountain-lion__(?:idle|walk|blizzardClaws|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:blizzardClaws|idle|walk|hurt|death)\/snow-mountain-lion__(?:idle|walk|blizzardClaws|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(snowBearMotionArt && !(localRequest && ref && devGate.snowBearMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const ferryLionMotionArt=/^\/art\/dev-runtime\/img\/enemies\/ferry-shore-lion\/(?:motion-manifest\.json|ferry-shore-lion__(?:idle|walk|soulSplash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:soulSplash|idle|walk|hurt|death)\/ferry-shore-lion__(?:idle|walk|soulSplash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(ferryLionMotionArt && !(localRequest && ref && devGate.ferryLionMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const yomiLanternMotionArt=/^\/art\/dev-runtime\/img\/enemies\/yomi-grave-samurai\/(?:motion-manifest\.json|yomi-grave-samurai__(?:idle|walk|heavySlash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:heavySlash|idle|walk|hurt|death)\/yomi-grave-samurai__(?:idle|walk|heavySlash|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(yomiLanternMotionArt && !(localRequest && ref && devGate.yomiLanternMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  const yomiFinalLordMotionArt=/^\/art\/dev-runtime\/img\/enemies\/yomi-word-soul-core\/(?:motion-manifest\.json|yomi-word-soul-core__(?:idle|walk|eclipse|basicSwipe|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp|(?:eclipse|basicSwipe|idle|walk|hurt|death)\/yomi-word-soul-core__(?:idle|walk|eclipse|basicSwipe|hurt|death)__(?:loop|windup|active|recovery|hurt|collapse|neutral)\d\d\.webp)$/.test(name);
  if(yomiFinalLordMotionArt && !(localRequest && ref && devGate.yomiFinalLordMotion?.(ref)))
    return res.writeHead(403,{'cache-control':'no-store'}).end('Forbidden');
  // S4 V0.9-AB DEV candidate art: only with the exact s4ab DEV referer
  // (Canvas ?s4ab=1 or HD-2D ?hd2d=s4ab on 8860); never public.
  const bambooABPreview=localRequest && !!ref && devGate.isBambooAB?.(ref);
  // Tiles/props are canonical assets since R2; only buildings (scene/objects)
  // remain dev-runtime candidates.
  const bambooABArt=bambooABPreview && (
    /^\/art\/dev-runtime\/img\/stages\/bamboo-maze\/(?:scene|objects)\/bamboo-maze__[a-z0-9-]+\.webp$/.test(name) ||
    name==='/art/dev-runtime/img/stages/bamboo-maze/manifest-s4ab.json');
  // S4 V0.9-BR/C/D/E downscaled buildings + manifest: only the exact s4br
  // DEV referer (Canvas ?s4br=1 or HD-2D ?hd2d=s4br on 8860); never public.
  const bambooBrArt=localRequest && !!ref && devGate.isBambooBRCDE?.(ref) && (
    /^\/art\/dev-runtime\/img\/stages\/bamboo-maze\/(?:objects\/br|scene-br)\/bamboo-maze__[a-z0-9-]+\.webp$/.test(name) ||
    name==='/art/dev-runtime/img/stages/bamboo-maze/manifest-s4br.json');
  // R4 B12 omamori candidate: only the six DEV-gated cards, only from the
  // exact ?dev=1&omamori=b12 loopback referer; never public.
  const omamoriB12Art=localRequest && !!ref && devGate.omamoriB12?.(ref) &&
    /^\/art\/dev-runtime\/img\/ui\/charm-passive\/b12\/omamori_(?:power|step|gather|cadence|reach|guard)\.webp$/.test(name);
  const publicPath=name==='/index.html'||name==='/service-worker.js'||!!cueMatch||harborTsunamiArt||harborMotion||harborFinisherArt||sakuraB3R2Art||guardianMotion||princessMotion||tenguMotion||tideCrabMotionArt||shipwreckPrincessMotionArt||tideCrabCroppedArt||shipwreckPrincessCroppedArt||bambooBoarMotionArt||inkBambooWitchMotionArt||kyotoCrossroadsMotionArt||snowBearMotionArt||ferryLionMotionArt||yomiLanternMotionArt||yomiFinalLordMotionArt||bambooABArt||bambooBrArt||omamoriB12Art
    || /^\/(?:js|assets|art\/(?:stage2-rain-port\/scene|fusion\/candidates|delivery-icons))\//.test(name)
    || metaAudio || c3aMedia || oniRecoveryArt || stageTrial || devStageArtPaths.has(name) || review || phaseFReview || oniHudReview
    || lateReview || expansionReview || localAudioReview || fontReview || devFont || repairAsset || combatReview || stageAudioPaths.has(name);
  if(!publicPath||/[\\:\x00]/.test(name)||name.split('/').some(part=>part.startsWith('.'))){
    res.writeHead(403).end('Forbidden');return;
  }
  if ((localRequest || oniB4Lan) && oniMediaAliases.has(name) && !fs.existsSync(path.resolve(root,'.'+name))) {
    name=oniMediaAliases.get(name);
  }
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end('Forbidden');
  fs.realpath(file,(error,real)=>{
    if(error){
      if((cueMatch || oniRecoveryArt || harborMotion || harborTsunamiArt && name.includes("tsunami-loop-")) && error.code==="ENOENT")return res.writeHead(204,{"cache-control":"no-store"}).end();
      return res.writeHead(404).end('Not found');
    }
    if(path.relative(file,real)!=='')return res.writeHead(403).end('Forbidden');
    fs.stat(file,(err,stat)=>{
      if(err||!stat.isFile()){res.writeHead(404).end('Not found');return;}
      sendFile(req,res,file,stat.size);
    });
  });
});
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
server.listen(port,host,()=>{
  const url='http://'+boundHost+'/';
  console.log('YOKAI_LOCAL_PREVIEW_READY '+url);
  console.log('0.60 + 20% Y spacing: '+url);
  console.log('0.60 without spacing: '+url+'?tilt=0.6&spacing=1');
  console.log('Original 2D: '+url+'?tilt=1');
});
