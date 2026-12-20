// Approved Phase42 raster upgrade cards, now wired directly into the game.
// The card centers and the single shared frame live in /assets.
(() => {
  if (!window.UI) return;
  const params=new URLSearchParams(typeof location!=="undefined"?location.search||"":"");
  const host=String(typeof location!=="undefined"?location.hostname||"":"");
  const local=/^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(host) ||
    window.DEV_MODE?.isDevMode?.(window.location) === true;
  const UI=window.UI, cache=Object.create(null);
  // Card centers are 820x1230 RGBA bitmaps (~3.8 MiB decoded each).
  // Every card ever offered used to stay strongly referenced for the entire
  // run; >40 distinct offers can retain well over 150 MiB on iPad Safari.
  // Keep only recent centers, not all previously seen cards. Shared frame
  // and HUD/panel art remain permanently cached.
  const touchDevice=(Number(window.navigator?.maxTouchPoints)||0)>0 ||
    !!window.matchMedia?.("(pointer: coarse)")?.matches;
  const maxCardCenters=touchDevice?10:26;
  const cardCenterUse=new Map();
  const touchCardCenter=src=>{
    if(!src.startsWith("assets/img/skills/")||!src.includes("/cards/"))return;
    cardCenterUse.delete(src);
    cardCenterUse.set(src,true);
    while(cardCenterUse.size>maxCardCenters){
      const oldest=cardCenterUse.keys().next().value;
      cardCenterUse.delete(oldest);
      delete cache[oldest]; // release decoded bitmap reference for GC
    }
  };
  const palette={gold:"#d8b173",light:"#ffe4ad",paper:"#f2dfbb",dim:"#baa58c"};
  // The Japanese Yuji Syuku face lacks several Taiwan Traditional Chinese glyphs.
  // DFKai-SB is present on Windows; keep a Japanese brush face for kana fallback.
  const fontFamilies={
    kai:"'Yokai Trial MoonStars Kai T','DFKai-SB','標楷體','BiauKai','Noto Serif TC',serif",
    yuji:"'Yokai Brush JP','DFKai-SB','BiauKai','Noto Serif TC',serif",
    readable:"'Yokai Noto JP','Noto Sans JP','Microsoft JhengHei',sans-serif",
    bakudai:"'Yokai Trial Bakudai TC','DFKai-SB',serif",
    masa:"'Yokai Trial Masa TC','DFKai-SB',serif",
    wenkai:"'Yokai Trial WenKai TC','DFKai-SB',serif",
    moonstars:"'Yokai Trial MoonStars Kai T','DFKai-SB','標楷體','BiauKai',serif",
    moonstarsbold:"'Yokai Trial MoonStars Kai T Bold','DFKai-SB',serif",
    xuandong:"'Yokai Trial Xuandong','DFKai-SB',serif",
    arphicsun:"'Yokai Local Arphic Sun','DFKai-SB',serif",
    arphicmao:"'Yokai Local Arphic Mao','DFKai-SB',serif",
    hanyan:"'Yokai Trial HanWang YanKai','DFKai-SB','標楷體','BiauKai',serif",
    cwtexkai:"'Yokai Trial cwTeX QKaiZH','DFKai-SB',serif",
    chillkai:"'Yokai Trial ChillKai Big5','DFKai-SB',serif"
  };
  const trialWebFonts={
    bakudai:"Yokai Trial Bakudai TC",
    masa:"Yokai Trial Masa TC",
    wenkai:"Yokai Trial WenKai TC",
    moonstars:"Yokai Trial MoonStars Kai T",
    moonstarsbold:"Yokai Trial MoonStars Kai T Bold",
    xuandong:"Yokai Trial Xuandong",
    hanyan:"Yokai Trial HanWang YanKai",
    cwtexkai:"Yokai Trial cwTeX QKaiZH",
    chillkai:"Yokai Trial ChillKai Big5"
  };
  // Commercial families are intentionally NOT embedded or distributed.
  const licensedLocalFonts={
    arphicsun:"Yokai Local Arphic Sun",
    arphicmao:"Yokai Local Arphic Mao"
  };
  // The approved HanWang trial is available on the user's local development
  // machine. Do not make its GPL subset part of a public release without
  // reviewing source-distribution obligations. Public clients use DFKai-SB.
  const requested=params.get("upgradeFont");
  // Public and LAN/iPad play use the same embedded OFL Traditional Chinese
  // Kai face. OS-dependent DFKai/BiauKai and the old local HanWang subset
  // lacked 藤/毒 and produced mixed-font glyphs within the same name.
  // The locally selected ?upgradeFont=hanyan remains available for comparison.
  const fontMode=local&&Object.hasOwn(fontFamilies,requested)&&
    !Object.hasOwn(licensedLocalFonts,requested)?requested:"kai";
  const textFont=(size,role="label")=>fontMode==="readable"
    ?UI.readableFont(size,role==="body"?"700":"900")
    :`400 ${size}px ${fontFamilies[fontMode]}`;
  const approvedActive=new Set(["katana","fire","needle","barrier","boom","thunder","ink_trail","seal_nail"]);
  const passiveCards=new Set(["shield","oil_max","oil_heal","dmg","rate","crit","spd","dash","mag"]);
  const mutationCards=new Set([
    "mut_ink_bloom","mut_ink_razor","mut_ink_linger","mut_ink_echo",
    "mut_seal_nail_wide","mut_seal_nail_deep","mut_seal_nail_near","mut_seal_nail_swift",
    "mut_shikigami_guard","mut_shikigami_life","mut_shikigami_quick","mut_shikigami_fang",
    "mut_boom_fan","mut_seek","mut_boom_seek","mut_frost","mut_boom_frost",
    "mut_pierce","mut_return","mut_crosscut","mut_pulse","mut_branch",
    "mut_orbit","mut_splitblast","mut_iaicharge","mut_armorbreak","mut_longblade",
    "mut_bindseal","mut_widecircle","mut_repulse","mut_rapidfire","mut_flamebind",
    "mut_furyfire","mut_thunderfocus","mut_thunderstun","mut_thunderoverload"
  ]);
  // Existing 39 approved centers remain unchanged. Six new skill centers are
  // deployed as replaceable raster trial artwork with the same approved frame.
  const approvedSharedCards=new Set([...approvedActive,...passiveCards,...mutationCards]);
  const sharedCards=approvedSharedCards;
  const framePath="assets/img/ui/menu/ui__upgrade-card-frame.webp";
  const frameFallback="assets/img/ui/menu/ui__upgrade-card-frame.png";
  const trialCenters={ink_trail:"incense",seal_nail:"ritual"};
  const centerPath=(id,refreshed=true)=>{
    const slug=String(id).replace(/_/g,"-");
    const variant=refreshed&&Object.hasOwn(trialCenters,id)?"__"+trialCenters[id]:"";
    return "assets/img/skills/"+slug+"/cards/"+slug+"__art"+variant+".webp";
  };
  const artworkBox={x:102,y:65,w:820,h:1230,clipX:112,clipY:216,clipW:802,clipH:868};
  const titlePoint={x:512,y:1158,w:560,h:160},classPoint={x:512,y:1341,w:400,h:86};
  const skillClasses={katana:"斬擊",fire:"火焰",needle:"穿刺",barrier:"陣法",boom:"符咒",thunder:"雷擊",
    ink_trail:"粉紫毒霧",seal_nail:"踩踏陷阱",shikigami:"召喚夥伴"};
  window.__YOKAI_UPGRADE_PHASE42={framePath,centerPath,artworkBox,titlePoint,classPoint,
    sharedCardIds:[...approvedSharedCards],
    choiceCategory,choiceProgress,shortEffectText,
    cardCacheStats:()=>({retained:cardCenterUse.size,limit:maxCardCenters})};
  UI.upgradeTrialEnabled=()=>true;
  const image=(src,fallback)=>{
    if(!src || typeof window.Image!=="function")return null;
    if(!(src in cache)){
      const im=new window.Image();im.decoding="async";
      cache[src]=im;
      im.onerror=()=>{
        if(cache[src]!==im)return;
        if(!fallback || fallback===src)return;
        im.onerror=null;
        im.src=fallback;
      };
      im.src=src;
    }
    touchCardCenter(src);
    return cache[src]?.complete!==false && cache[src]?.naturalWidth ? cache[src] : null;
  };
  const round=(ctx,x,y,w,h,r=10)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};
  const paint=(ctx,x,y,w,h,color,r=10)=>{ctx.fillStyle=color;round(ctx,x,y,w,h,r);ctx.fill();};
  const tracking=(ctx,amount)=>{if("letterSpacing" in ctx)ctx.letterSpacing=amount+"px";};
  // Reduce actual font size before falling back to Canvas maxWidth squashing.
  // Horizontal glyph compression makes calligraphic strokes hard to recognize.
  const write=(ctx,str,x,y,w,size=18,align="center",color=palette.paper)=>{
    const value=String(str??"");
    ctx.font=textFont(size);tracking(ctx,size>=16?.35:.2);
    const measured=ctx.measureText(value).width;
    if(w>0&&measured>w){
      const min=Math.min(size,Math.max(12,size*.70));
      const fitted=Math.max(min,Math.floor(size*w/measured*2)/2);
      ctx.font=textFont(fitted);tracking(ctx,fitted>=16?.35:.2);
    }
    ctx.textAlign=align;ctx.textBaseline="middle";
    ctx.fillStyle=color;ctx.fillText(value,x,y,w);
  };
  const writeMutationPlaque=(ctx,value,r,point,color)=>{
    const sx=r.w/1024,sy=r.h/1536;
    const width=point.w*sx;
    const size=Math.min(point.h*sy*.88,width/Array.from(value).length-.35);
    write(ctx,value,r.x+point.x*sx,r.y+point.y*sy,width,size,"center",color);
  };
  // Long skill names get two balanced rows inside the SAME approved raster
  // plaque. Keep short names anchored at its exact fixed center.
  const writeCardTitle=(ctx,title,x,y,width,mutation=false,color="#34251c",compact=false)=>{
    const chars=Array.from(String(title||""));
    if(chars.length<6){
      write(ctx,title,x,y,width,mutation?18:20,"center",color);
      return;
    }
    const mark=chars.indexOf("・");
    const split=mark>=1&&mark+1<=5&&chars.length-mark-1>=2
      ?mark+1:Math.ceil(chars.length/2);
    const top=chars.slice(0,split).join("");
    const bottom=chars.slice(split).join("");
    const lineSize=compact ? 15 : mutation ? 16 : 17;
    const rowOffset=compact ? 7 : 8;
    write(ctx,top,x,y-rowOffset,width,lineSize,"center",color);
    write(ctx,bottom,x,y+rowOffset,width,lineSize,"center",color);
  };
  // Selected skill details must show the FULL description, never add "..."
  // after an arbitrary two-line cutoff. Reflow every CJK character and word
  // into the real paper area; shrink gracefully only when required.
  const paragraphFitCache = new Map();
  const paragraphFit=(ctx,value,x,y,width,rows=3,initial=18,minSize=11,color="#362016",lineHeight=18)=>{
    const text=String(value??"");
    const cacheKey=`${text}\0${width}\0${rows}\0${initial}\0${minSize}`;
    let cached=paragraphFitCache.get(cacheKey);
    if(!cached){
      const tokens=text.match(/[A-Za-z0-9.+%×/→−]+|\s+|./gu)||[];
      let lines=[],size=initial;
      for(;size>=minSize;size--){
        ctx.font=textFont(size,"body");tracking(ctx,.2);
        lines=[];let line="";
        for(const token of tokens){
          if(!token.trim()&&!line)continue;
          if(line&&ctx.measureText(line+token).width>width){
            lines.push(line.trim());line="";
          }
          if(ctx.measureText(token).width>width){
            for(const ch of Array.from(token)){
              if(line&&ctx.measureText(line+ch).width>width){
                lines.push(line.trim());line="";
              }
              line+=ch;
            }
          }else line+=token;
        }
        if(line.trim())lines.push(line.trim());
        if(lines.length<=rows)break;
      }
      cached={lines,size:Math.max(minSize,size)};
      if(paragraphFitCache.size>=64)paragraphFitCache.clear();
      paragraphFitCache.set(cacheKey,cached);
    }
    ctx.font=textFont(cached.size,"body");tracking(ctx,.2);
    ctx.textAlign="left";ctx.textBaseline="alphabetic";ctx.fillStyle=color;
    cached.lines.forEach((line,i)=>ctx.fillText(line,x,y+i*lineHeight,width));
    return cached;
  };
  // ── J1 分類色帶＋真實進度格（顯示層）──────────────────────────────
  // 不改卡池/選擇資格/數值：只依既有 type/id 與 game 提供的真實 stacks 呈現。
  // 主動靛青藍・被動橘紅・變異紫・補油翡翠綠；類別移至卡面原有銘牌。
  // 辨識不只靠顏色（短標文字＋進度格形狀共同傳達）。
  const CATEGORY_STYLE={
    weapon:{label:"主動",bg:"#1d4ed8",fg:"#ffffff",pip:"#2563eb",nextFill:"#bfdbfe"},
    passive:{label:"被動",bg:"#b74622",fg:"#ffffff",pip:"#d65c32",nextFill:"#fed7aa"},
    consumable:{label:"消耗",bg:"#b74622",fg:"#ffffff",pip:"#d65c32",nextFill:"#fed7aa"},
    mutation:{label:"變異",bg:"#6d28d9",fg:"#ffffff",pip:"#7c3aed",nextFill:"#ddd6fe"},
    oil:{label:"補油",bg:"#047857",fg:"#ffffff",pip:"#059669",nextFill:"#a7f3d0"},
    late:{label:"精進",bg:"#92400e",fg:"#fff8e1",pip:"#b45309",nextFill:"#fde68a"},
    charm:{label:"御守",bg:"#9d174d",fg:"#ffffff",pip:"#be185d",nextFill:"#fbcfe8"},
    coins:{label:"金幣",bg:"#a16207",fg:"#ffffff",pip:"#ca8a04",nextFill:"#fef08a"},
    duo:{label:"共鳴",bg:"#334155",fg:"#ffffff",pip:"#475569",nextFill:"#cbd5e1"},
    fusion:{label:"合武",bg:"#7f1d1d",fg:"#ffffff",pip:"#991b1b",nextFill:"#fecaca"},
    fallback:{label:"修行",bg:"#475569",fg:"#ffffff",pip:"#64748b",nextFill:"#cbd5e1"}
  };
  function choiceCategory(c){
    const id=String(c?.id||"");
    const base=id.startsWith("late_")?id.slice(5):id;
    let key="fallback";
    if(c?.type==="coins"||id==="night_coins"||c?.choiceId==="coins:postcap")key="coins";
    else if(id==="oil_heal"||id==="late_oil_heal"||base==="oil_heal"&&c?.type==="late"||c?.choiceId==="late:oil_heal")key="oil";
    else if(c?.type==="weapon")key="weapon";
    else if(c?.type==="mutation"||mutationCards.has(id))key="mutation";
    else if(c?.type==="late")key="late";
    else if(c?.type==="charm"||id.startsWith("charm_"))key="charm";
    else if(c?.type==="duo")key="duo";
    else if(c?.type==="fusion"||id.startsWith("fusion_"))key="fusion";
    else if(c?.type==="passive"){
      key=(c.consumable||id==="shield")?"consumable":"passive";
    }
    else if(passiveCards.has(id))key=(id==="shield")?"consumable":"passive";
    return {key,...CATEGORY_STYLE[key]};
  }
  // 真實進度：主動 5 級（lv-1/currentStacks）、常駐被動 current/max（通常 3）、
  // 變異每技能 2 槽（game 提供 mutationCurrent）。其餘類別無永久格→null；
  // 變異若無可靠槽數資料→single 單次菱格標記，絕不假畫多格。
  function choiceProgress(c){
    const finite=v=>Number.isFinite(v)?v:null;
    if(c?.type==="weapon"){
      const max=finite(c.maxStacks)??5;
      const current=finite(c.currentStacks)??(finite(c.lv)!=null?Math.max(0,c.lv-1):null);
      if(current!=null&&max>0)return{current:Math.max(0,Math.min(max,Math.round(current))),max:Math.round(max)};
      return null;
    }
    if(c?.type==="mutation"||mutationCards.has(String(c?.id||""))){
      const current=finite(c.mutationCurrent)??finite(c.currentStacks);
      const max=finite(c.mutationMax)??finite(c.maxStacks);
      if(current!=null&&max!=null&&max>0)return{current:Math.max(0,Math.min(max,Math.round(current))),max:Math.round(max)};
      return{current:0,max:1,single:true};
    }
    if(c?.type==="passive"&&!c.consumable&&String(c.id)!=="shield"&&String(c.id)!=="oil_heal"){
      const current=finite(c.currentStacks),max=finite(c.maxStacks)??3;
      if(current!=null&&max>0)return{current:Math.max(0,Math.min(max,Math.round(current))),max:Math.round(max)};
    }
    return null;
  }
  // 三選一簡明顯示層：優先既有 UI.cardBrief（被動）/UI.cardShort（變異・御守），
  // 主動與精進用卡上既有的本次變化文字（c.d）。去除重複的目前層數後綴；
  // 完整原文仍留在 game 資料與圖鑑，不任意截斷。
  function shortEffectText(c){
    if(!c)return"";
    const baseId=String(c.id||"").replace(/^late_/,"");
    const brief=typeof UI.cardBrief==="function"?UI.cardBrief(baseId):null;
    const short=typeof UI.cardShort==="function"?UI.cardShort(c.id,c.n):null;
    let text="";
    if(c.type==="weapon"||c.type==="late")text=String(c.d||brief?.e||short?.s||"");
    else if(brief?.e)text=String(brief.e);
    else if(short?.s)text=String(short.s);
    else text=String(c.d||"");
    if(choiceProgress(c))text=text
      .replace(/（目前\s*[\d/ ]+層）/g,"")
      .replace(/\(目前\s*[\d/ ]+層\)/g,"")
      .replace(/（最多\s*\d+\s*層）/g,"")
      .replace(/\(最多\s*\d+\s*層\)/g,"");
    return text.replace(/\s*個百分點/g,"%").trim();
  }
  function criticalNote(c){
    // 只保留影響決策且無法由分類/格子傳達的一行短注；其餘限制查圖鑑。
    const meta=window.GAME_CATALOG?.MUTATION_CONFIG?.[c?.id];
    if(meta?.family)return"同類效果擇一";
    return"";
  }
  UI.levelUpLayout=(count=3)=>{
    const n=Math.max(0,Math.min(3,Math.round(Number.isFinite(count)?count:3)));
    const scale=window.VIEWPORT?.get?.().scale||1;
    // 卡框維持原插畫與金框比例區；分類列（caption）位在卡框下方，
    // 計入整張卡的命中矩形，讓觸控/鍵盤/手把點列也能選卡。
    const w=168,frameH=222,captionH=30,gap=36,y=100;
    const h=frameH+captionH;
    const x=Math.round((900-(w*n+gap*Math.max(0,n-1)))/2);
    const cards=Array.from({length:n},(_,i)=>({x:x+i*(w+gap),y,w,h,frameH,captionH,index:i}));
    const bh=Math.min(88,Math.max(50,Math.ceil(44/scale)));
    return {
      trial:true,scale,count:n,pad:8,cards,
      card:{x,y,w,h,frameH,captionH,gap,count:n},
      panel:{x:26,y:20,w:848,h:557},
      titleBar:{x:254,y:12,w:392,h:80},
      summaryBar:{x:240,y:96,w:420,h:0},
      details:{x:110,y:y+h+10,w:680,h:122},
      reroll:{x:345,y:Math.min(518,599-bh),w:210,h:bh},
      footer:{y:492,h:66}
    };
  };
  function backdrop(ctx,L,activeCount){
    const bounds=window.VIEWPORT?.bounds?.()||{left:0,top:0,width:900,height:600};
    ctx.fillStyle="rgba(6,9,18,.86)";ctx.fillRect(bounds.left,bounds.top,bounds.width,bounds.height);
    const p=L.panel,boardSrc=window.__YOKAI_UPGRADE_BOARD_SRC;
    const board=image(typeof boardSrc==="string"?boardSrc:"");
    if(board)ctx.drawImage(board,p.x,p.y,p.w,p.h);
    else{
      const bg=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
      bg.addColorStop(0,"#171a2a");bg.addColorStop(.55,"#282538");bg.addColorStop(1,"#171826");
      ctx.shadowColor="rgba(0,0,0,.58)";ctx.shadowBlur=18;
      paint(ctx,p.x,p.y,p.w,p.h,bg,24);ctx.shadowBlur=0;
      ctx.strokeStyle=palette.gold;ctx.lineWidth=2;
      round(ctx,p.x,p.y,p.w,p.h,24);ctx.stroke();
      ctx.strokeStyle="rgba(234,190,120,.32)";ctx.lineWidth=1;
      round(ctx,p.x+9,p.y+9,p.w-18,p.h-18,17);ctx.stroke();
    }
    const t=L.titleBar;
    // High-resolution approved plate may be swapped without altering the
    // geometry/text layer. Existing plaque remains a safe raster fallback.
    // Original crop contained the mockup's dark rectangular screenshot background.
    const approvedTitle=image("assets/img/ui/upgrade/approved_title_clean.webp");
    const titleArt=approvedTitle;
    if(titleArt)ctx.drawImage(titleArt,t.x,t.y,t.w,t.h);
    else{
      const plume=ctx.createLinearGradient(0,t.y,0,t.y+t.h);
      plume.addColorStop(0,"#363147");plume.addColorStop(1,"#121523");
      paint(ctx,t.x,t.y,t.w,t.h,plume,15);
      ctx.strokeStyle=palette.light;ctx.lineWidth=2;round(ctx,t.x,t.y,t.w,t.h,15);ctx.stroke();
    }
    // Figure-2 approved title crop already contains the gold calligraphy.
    // The older blank plaque still needs its dynamic text fallback.
    if(!approvedTitle)write(ctx,"能力提升",450,t.y+t.h/2+2,240,38,"center",palette.light);
    // J1：上方不再顯示主動槽數說明（分類與進度改由卡下色帶列傳達）。
  }
  const formalArt=new Set(["katana","fire","needle","barrier","boom","thunder",
    "shield","dmg","rate","crit","spd","dash","oil_max","oil_heal","mag",
    "mut_return","mut_pulse","mut_seek","mut_frost","mut_pierce",
    "mut_crosscut","mut_branch","mut_orbit","mut_splitblast"]);
  function drawCaption(ctx,c,r,num){
    const captionH=r.captionH||0;
    if(!captionH)return;
    const frameH=r.frameH??r.h;
    const cy=r.y+frameH+2,ch=Math.max(18,captionH-4);
    const cat=choiceCategory(c);
    ctx.save();
    // Only the keyboard shortcut and real progression belong below the card.
    if(num) write(ctx,String(num),r.x+13,cy+ch/2,22,15,"center",palette.light);
    const prog=choiceProgress(c);
    const midY=cy+ch/2;
    if(prog?.single){
      const cx=r.x+r.w-9;
      ctx.beginPath();
      ctx.moveTo(cx,midY-8);ctx.lineTo(cx+8,midY);ctx.lineTo(cx,midY+8);ctx.lineTo(cx-8,midY);
      ctx.closePath();ctx.fillStyle=cat.pip;ctx.fill();
      ctx.beginPath();ctx.arc(cx,midY,2.6,0,6.2832);ctx.fillStyle="#fff8e1";ctx.fill();
    }else if(prog){
      const pipW=16,pipH=12,gap=4;
      const total=prog.max*pipW+(prog.max-1)*gap;
      let px=r.x+(r.w-total)/2+(num?10:0);
      const py=midY-pipH/2;
      for(let i=0;i<prog.max;i++,px+=pipW+gap){
        if(i<prog.current)paint(ctx,px,py,pipW,pipH,cat.pip,3);
        else if(i===prog.current){
          paint(ctx,px,py,pipW,pipH,cat.nextFill,3);
          ctx.strokeStyle=cat.pip;ctx.lineWidth=2;round(ctx,px,py,pipW,pipH,3);ctx.stroke();
        }else{
          paint(ctx,px,py,pipW,pipH,"rgba(255,248,225,.10)",3);
          ctx.strokeStyle="rgba(255,248,225,.55)";ctx.lineWidth=1.2;round(ctx,px,py,pipW,pipH,3);ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  function drawChoice(ctx,c,r,focused,num,time=0){
    const f={x:r.x,y:r.y,w:r.w,h:r.frameH??r.h};
    ctx.save();ctx.shadowColor=focused?"#f6bd58":"rgba(0,0,0,.65)";
    ctx.shadowBlur=focused?22:7;
    const companion=c.id==="shikigami";
    const expansion=window.GAME_SKILL_EXPANSION;
    const expansionCard=expansion?.cards[c.id] || expansion?.mutations[c.id];
    const candidate=expansionCard && (expansion.releases[expansionCard.skillId || c.id]?.published || expansion.lab(window)) && expansionCard;
    const artId=c.artId||c.id;
    const shared=c.type==="late"||sharedCards.has(artId)||companion||candidate;
    const frame=shared?image(framePath,frameFallback):null;
    const center=candidate ? expansion.artImage(c.id) :
      shared?(c.artPath?image(c.artPath):image(centerPath(artId),centerPath(artId,false))):null;
    const cat=choiceCategory(c);
    const cardClass=c.type==="late" ? (choiceCategory(c).key==="oil"?"補油 ":"精進 ")+c.amountText : skillClasses[c.id] ||
      (candidate && c.type==="weapon" ? candidate.category :
        cat.label);
    if(c.type==="coins"){
      // Post-cap reward is currency, not an uncapped passive. Reuse the
      // approved card base and lettering, without fake pictorial artwork.
      const board=image("assets/img/ui/upgrade/card_dark.webp");
      if(board)ctx.drawImage(board,f.x,f.y,f.w,f.h);
      else paint(ctx,f.x,f.y,f.w,f.h,"#1c2436",10);
      ctx.shadowBlur=0;
      write(ctx,"夜行賞金",f.x+f.w/2,f.y+f.h*.28,f.w-24,20,"center",palette.light);
      write(ctx,"金幣",f.x+f.w/2,f.y+f.h*.49,f.w-20,36,"center",palette.paper);
      write(ctx,"+100",f.x+f.w/2,f.y+f.h*.65,f.w-20,30,"center",palette.light);
      write(ctx,"永久留存",f.x+f.w/2,f.y+f.h*.86,f.w-24,16,"center",palette.dim);
    }
    else if(shared && frame && center){
      // The center image sits beneath the shared raster frame.
      // Crop only the illustration opening specified by the approved manifest.
      const sx=f.w/1024,sy=f.h/1536,a=artworkBox;
      ctx.save();
      ctx.beginPath();
      ctx.rect(f.x+a.clipX*sx,f.y+a.clipY*sy,a.clipW*sx,a.clipH*sy);
      ctx.clip();
      if (candidate) {
        const w=a.clipW*sx,h=a.clipH*sy;
        const scale=Math.max(w/center.naturalWidth,h/center.naturalHeight);
        const iw=center.naturalWidth*scale, ih=center.naturalHeight*scale;
        ctx.drawImage(center,f.x+a.clipX*sx+(w-iw)/2,f.y+a.clipY*sy+(h-ih)/2,iw,ih);
      } else if (companion) {
        const bw = a.w * sx, bh = a.h * sy;
        const scale = Math.min(bw / center.naturalWidth, bh / center.naturalHeight);
        const w = center.naturalWidth * scale, h = center.naturalHeight * scale;
        ctx.drawImage(center, f.x + a.x * sx + (bw - w) / 2, f.y + a.y * sy + (bh - h) / 2, w, h);
      } else ctx.drawImage(center,f.x+a.x*sx,f.y+a.y*sy,a.w*sx,a.h*sy);
      ctx.restore();
      ctx.drawImage(frame,f.x,f.y,f.w,f.h);
      ctx.shadowBlur=0;
    }
    else if(shared){
      // A missing shipped asset is a build error, not a ZIP import prompt.
      paint(ctx,f.x,f.y,f.w,f.h,"#192236",10);
      if(frame)ctx.drawImage(frame,f.x,f.y,f.w,f.h);
      ctx.shadowBlur=0;
      if(!companion)write(ctx,candidate ? "候選插畫待審" : "卡片素材載入中",f.x+f.w/2,f.y+f.h*.4,f.w-12,14);
    }
    else{
      const card=image("assets/img/ui/upgrade/card_dark.webp");
      if(card)ctx.drawImage(card,f.x,f.y,f.w,f.h);
      else{
        paint(ctx,f.x,f.y,f.w,f.h,"#192236",10);
        ctx.strokeStyle=palette.gold;ctx.lineWidth=2;round(ctx,f.x,f.y,f.w,f.h,10);ctx.stroke();
      }
      const src=formalArt.has(c.id)
        ?"assets/img/ui/upgrade/illustrations/"+c.id+".webp"
        :(c.id||"").startsWith("charm_")
          ?(window.UI?.charmCardSrc?.(c.id)||"assets/img/ui/charm-passive/b11/omamori_"+c.id.slice(6)+".webp"):"";
      const art=image(src);
      if(art){
        const a={x:f.x+13,y:f.y+26,w:f.w-26,h:136};
        ctx.save();round(ctx,a.x,a.y,a.w,a.h,5);ctx.clip();
        const z=Math.max(a.w/art.naturalWidth,a.h/art.naturalHeight);
        ctx.drawImage(art,a.x+(a.w-art.naturalWidth*z)/2,
          a.y+(a.h-art.naturalHeight*z)/2,art.naturalWidth*z,art.naturalHeight*z);
        ctx.restore();
      } else if(UI.drawEmblem) {
        // Only a fallback marker, never presented as final painted art.
        UI.drawEmblem(ctx,c.id,f.x+f.w/2,f.y+95,36);
      }
      ctx.shadowBlur=0;
      paint(ctx,f.x+12,f.y+172,f.w-24,36,"rgba(247,232,204,.95)",6);
      writeCardTitle(ctx,c.n||"",f.x+f.w/2,f.y+190,f.w-31,
        mutationCards.has(c.id));
      // J1：卡內不再重複類型字（改由卡下色帶列顯示）。
    }
    if(shared && c.type!=="coins"){
      const sx=f.w/1024,sy=f.h/1536;
      const plaqueKey=cat.key==="consumable"?"passive":cat.key;
      const plaque=["passive","mutation","oil"].includes(plaqueKey)?image(`assets/img/ui/menu/ui__upgrade-plaque-${plaqueKey}.webp`):null;
      if(frame&&plaque)ctx.drawImage(plaque,f.x+275*sx,f.y+1290*sy,475*sx,110*sy);
      const names=window.GAME_CATALOG?.mutationCardNames(c.id);
      const titleX=f.x+titlePoint.x*sx,titleY=f.y+titlePoint.y*sy;
      const classX=f.x+classPoint.x*sx,classY=f.y+classPoint.y*sy;
      if(names){
        writeMutationPlaque(ctx,names.title,f,titlePoint,"#34251c");
        writeMutationPlaque(ctx,names.subtitle,f,classPoint,palette.light);
      }else{
        writeCardTitle(ctx,c.n||"",titleX,titleY,f.w*.66,mutationCards.has(c.id),"#34251c",!!candidate);
        write(ctx,cardClass,classX,classY,f.w*.42,16,"center",palette.light);
      }
    }
    ctx.restore();
    drawCaption(ctx,c,r,num);
    if(c.type==="weapon" && c.lv===5 && typeof ctx.createLinearGradient==="function"){
      // Short mirror sweep over the Lv5 artwork, preserving the approved card.
      // It repeats every 4.8s, never as a permanent opaque overlay.
      const phase=((Number(time)||0)%4.8+4.8)%4.8;
      if(phase<.82){
        const a={x:f.x+f.w*.11,y:f.y+f.h*.15,w:f.w*.78,h:f.h*.61};
        const sweep=a.x-75+(a.w+150)*(phase/.82);
        ctx.save();
        ctx.beginPath();ctx.rect(a.x,a.y,a.w,a.h);ctx.clip();
        ctx.globalCompositeOperation="screen";
        const mirror=ctx.createLinearGradient(sweep-57,a.y,sweep+57,a.y+a.h);
        mirror.addColorStop(0,"rgba(255,247,211,0)");
        mirror.addColorStop(.39,"rgba(255,247,211,0)");
        mirror.addColorStop(.49,"rgba(255,248,221,.64)");
        mirror.addColorStop(.55,"rgba(255,255,255,.84)");
        mirror.addColorStop(.65,"rgba(255,235,156,0)");
        mirror.addColorStop(1,"rgba(255,235,156,0)");
        ctx.fillStyle=mirror;
        ctx.fillRect(a.x,a.y,a.w,a.h);
        ctx.restore();
      }
    }
    if(focused){
      ctx.save();ctx.shadowColor="#f3af39";ctx.shadowBlur=15;
      ctx.strokeStyle=palette.light;ctx.lineWidth=3;
      round(ctx,f.x-4,f.y-4,f.w+8,f.h+8,10);ctx.stroke();ctx.restore();
    }
    // 卡下僅保留鍵盤序號與進度格（見 drawCaption）。
  }
  UI.drawMutationCard=(ctx,card,rect)=>drawChoice(ctx,{id:card.emblem,n:card.name,type:"mutation"},rect,false,0);
  function drawDetails(ctx,L,c){
    const d=L.details;
    // Real gilded frame extracted from the user-approved design; its demo
    // text was replaced with blank washi, while actual copy is dynamic.
    const approved=image("assets/img/ui/upgrade/approved_details_quiet.webp","assets/img/ui/upgrade/approved_details_blank.webp");
    if(approved){
      ctx.save();
      ctx.shadowColor="rgba(0,0,0,.50)";ctx.shadowBlur=12;
      ctx.drawImage(approved,d.x,d.y,d.w,d.h);
      ctx.restore();
    }else paint(ctx,d.x,d.y,d.w,d.h,"rgba(243,228,200,.98)",9);
    const ink="#362016",muted="#45271d";
    if(!c){write(ctx,"目前沒有可選技能",450,d.y+d.h/2,300,22,"center",ink);return;}
    // J1：詳情區不再畫「選定技能/術式效果」題籤，也不重複層數（levelText）；
    // 左欄只留名稱，右欄顯示簡明本次變化，完整說明仍在圖鑑/原始資料。
    // Name only: the category is already indicated on the card plaque.
    write(ctx,c.n||"",d.x+57,d.y+d.h/2,189,24,"left",ink);
    ctx.strokeStyle="rgba(119,75,46,.40)";ctx.lineWidth=1.1;
    ctx.beginPath();ctx.moveTo(d.x+260,d.y+14);ctx.lineTo(d.x+260,d.y+d.h-14);ctx.stroke();
    const desc=shortEffectText(c)||"技能效果";
    const x=d.x+280,w=d.w-310;
    const note=criticalNote(c);
    paragraphFit(ctx,desc,x,d.y+38,w,note?3:4,19,11,ink,note?18:19);
    if(note)paragraphFit(ctx,note,x,d.y+104,w,1,14,10,muted,16);
  }
  function drawReroll(ctx,L,amount,mode,hovered){
    const r=L.reroll;
    const formal=image("assets/img/ui/menu/result__button.webp");
    const bg=formal||
      image("assets/img/ui/upgrade/reroll_"+(amount>0?"normal":"disabled")+".webp");
    if(bg){
      if(formal){
        ctx.save();if(!amount)ctx.globalAlpha=.67;
        ctx.drawImage(formal,r.x,r.y,r.w,r.h);ctx.restore();
      }else{
        const side=Math.round(bg.naturalWidth*.18);
        const dest=Math.min(r.w*.25,side*r.h/bg.naturalHeight);
        ctx.drawImage(bg,0,0,side,bg.naturalHeight,r.x,r.y,dest,r.h);
        ctx.drawImage(bg,side,0,bg.naturalWidth-2*side,bg.naturalHeight,
          r.x+dest,r.y,r.w-2*dest,r.h);
        ctx.drawImage(bg,bg.naturalWidth-side,0,side,bg.naturalHeight,
          r.x+r.w-dest,r.y,dest,r.h);
      }
    }else{
      paint(ctx,r.x,r.y,r.w,r.h,amount>0?"#863a34":"#47434c",12);
      ctx.strokeStyle=palette.gold;ctx.lineWidth=2;round(ctx,r.x,r.y,r.w,r.h,12);ctx.stroke();
    }
    if(amount&&hovered){
      ctx.strokeStyle=palette.light;ctx.lineWidth=2;
      round(ctx,r.x,r.y,r.w,r.h,12);ctx.stroke();
    }
    write(ctx,"重抽（"+amount+"）",r.x+r.w/2,r.y+r.h/2,r.w-20,22,
      "center",amount?palette.light:"#aaa0a0");
    const hint=mode==="gamepad"?"← → 選卡 · A 確認 · Y 重抽":
      mode==="touch"?"輕觸預覽・再點選取":"← → 選卡 · Enter 確認 · R 重抽";
    // J1：只留重抽按鈕（重抽（n））與裝置操作提示，不再說明重抽效果。
    write(ctx,hint,r.x+r.w+18,r.y+r.h/2,274,L.scale<.8?17:15,"left",palette.dim);
  }

  // Browser/game now loads approved raster paths directly. No ZIP picker,
  // font dropdown or calibration badge is needed in normal play.
  if(typeof document!=="undefined" && document.fonts?.load) {
    const selectedFont=fontMode==="kai"?"Yokai Trial MoonStars Kai T":trialWebFonts[fontMode];
    if(selectedFont)void document.fonts.load(`400 24px "${selectedFont}"`,'能力提升 選卡 靈針 長明燈油').catch(()=>{});
  }
  image(framePath,frameFallback);
  // Preload approved full-raster layers before the first upgrade offer.
  for(const path of ["assets/img/ui/upgrade/approved_title_clean.webp",
    "assets/img/ui/upgrade/approved_details_quiet.webp",
    "assets/img/ui/menu/ui__upgrade-plaque-passive.webp",
    "assets/img/ui/menu/ui__upgrade-plaque-mutation.webp",
    "assets/img/ui/menu/ui__upgrade-plaque-oil.webp",
    "assets/img/ui/menu/result__button.webp"])image(path);

  UI.drawLevelUp=(ctx,level,choices,WL,WI,rerolls=0,time=0,focus=0,mode="keyboard",awakening=null,rerollHovered=false)=>{
    const L=UI.levelUpLayout(choices.length),i=Math.max(0,Math.min(choices.length-1,focus));
    ctx.save();
    let activeCount=0;
    for(const id in WI)if(WL[id]>0)activeCount++;
    backdrop(ctx,L,activeCount);
    L.cards.forEach((r,k)=>drawChoice(ctx,choices[k],r,k===i,mode==="keyboard"?k+1:0,time));
    drawDetails(ctx,L,choices[i]||null);
    drawReroll(ctx,L,rerolls,mode,rerollHovered);
    ctx.restore();
  };
})();
