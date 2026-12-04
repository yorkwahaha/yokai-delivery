"use strict";

const byId = id => document.getElementById(id);
const batch = byId("batch"), stop = byId("stop"), dialog = byId("confirm");
const labels = { running:"執行中", starting:"啟動中", stopping:"停止中", stopped:"已停止", complete:"已完成",
  failed:"失敗", play:"遊玩", pause:"暫停", levelup:"升級選卡", victory:"勝利演出", lost:"死亡",
  lampout:"死亡演出", won:"通關", died:"死亡", timeout:"超時", stuck:"卡住", error:"錯誤",
  "sample-complete":"樣本完成", "smoke-pass":"短測通過", damage:"受擊", "delivery-timeout":"配送超時",
  "oil-depleted":"燈油耗盡", runner:"快妖", ghost:"幽靈", tank:"重型妖怪", shooter:"射手" };
const names = { "night-town":"夜行町","rain-port":"雨夜港町","sakura-pass":"妖櫻山道","bamboo-maze":"竹影迷宮",
  "hyakki-kyoto":"百鬼京都","snow-temple":"雪燈山寺","spirit-ferry":"幽世渡口","yomi":"黃泉境" };
const skills = { katana:"妖刀", barrier:"靈陣", fire:"狐火", boom:"陰陽符", thunder:"天狐雷", needle:"靈針",
  ink_trail:"紫藤毒香", seal_nail:"封印釘", shikigami:"白狼式神", hamaya:"破魔神弓", spider_silk:"妖絲", ice_ball:"冰毬", wind_hole:"風穴" };
const display = value => labels[value] || value || "—";
const num = value => Number.isFinite(value) ? Math.round(value) : "—";
const title = r => [names[r.stage] || r.stage,r.seed,r.variant?.toUpperCase()].filter(Boolean).join(" · ");
const initialBatch = new URLSearchParams(location.search).get("batch");
let current, stopTarget, queued = false, listAt = 0, finishedKey = "";
function toUrl(route, values) { return route+"?"+new URLSearchParams(values); }
async function api(url, options) {
  const response=await fetch(url,options);
  const body=await response.json();
  if (!response.ok) throw new Error(body.error || "監控連線失敗");
  return body;
}
function table(id, entries, fieldCount, render) {
  const target=byId(id);
  const rows=entries.map(render);
  if (!rows.length) {
    const row=document.createElement("tr"), cell=document.createElement("td");
    cell.colSpan=fieldCount;
    cell.textContent=id==="active" ? "目前無執行中的 Bot" : "等待第一份結算";
    row.append(cell);
    rows.push(row);
  }
  target.replaceChildren(...rows);
}
function row(fields, color="") {
  const tr=document.createElement("tr");
  for (const [index,value] of fields.entries()) {
    const cell=document.createElement(index===0 ? "th" : "td");
    if (index===0) cell.scope="row";
    if (index===1 && color) cell.className=color;
    if (value instanceof Node) cell.append(value);
    else cell.textContent=value ?? "—";
    tr.append(cell);
  }
  return tr;
}
function show(data) {
  const active=Object.values(data.active), finished=Object.entries(data.finished).reverse();
  const wins=finished.filter(([,r])=>r.outcome==="won").length;
  const dead=finished.filter(([,r])=>r.outcome==="died");
  const scored=finished.filter(([,r])=>["won","died","timeout","stuck"].includes(r.outcome)).length;
  const causes=new Map();
  for (const [,r] of dead) {
    const cause=display(r.cause==="damage" ? r.deathSource || r.cause : r.cause);
    causes.set(cause,(causes.get(cause)||0)+1);
  }
  byId("connection").textContent=display(data.status)+(data.error ? " · "+data.error : "");
  byId("done").textContent=finished.length+" / "+data.total;
  byId("running").textContent=active.length;
  byId("win").textContent=scored ? (100*wins/scored).toFixed(1)+"%" : "—";
  byId("deaths").textContent=dead.length;
  byId("causes").textContent=[...causes].map(([cause,count])=>cause+" "+count).join("　");
  byId("progress").max=data.total;
  byId("progress").value=finished.length;
  stop.disabled=data.status!=="running" || queued;
  table("active",active,7,r=>row([title(r),num(r.elapsed)+" s",num(r.level),
    Number.isFinite(r.oil) ? num(r.oil)+" / "+num(r.maxOil) : "—",num(r.delivered),display(r.state),
    Object.entries(r.weapons || {}).map(([id,rank])=>(skills[id] || id)+" Lv"+rank).join("　") || "—"]));
  const nextKey = batch.value + ":" + finished.length;
  if (nextKey!==finishedKey) {
    const focused = byId("finished").contains(document.activeElement) ? document.activeElement.href : null;
    table("finished",finished,7,([id,r])=>{
      const link=document.createElement("a");
      link.href=toUrl("/api/result",{batch:batch.value,run:id});
      link.target="_blank";
      link.rel="noopener";
      link.textContent="查看 JSON";
      return row([title(r),display(r.outcome),num(r.elapsed)+" s",num(r.level),num(r.delivered),
        display(r.cause==="damage" ? r.deathSource || r.cause : r.cause),link],r.outcome==="won"||r.outcome==="died"?r.outcome:"");
    });
    if (focused) [...byId("finished").querySelectorAll("a")].find(link=>link.href===focused)?.focus({preventScroll:true});
    finishedKey=nextKey;
  }
}
async function poll() {
  try {
    if (Date.now()-listAt>5000) {
      const list=await api("/api/batches");
      const previous=batch.value;
      const selected=list.some(item=>item.name===previous) ? previous :
        (list.find(item=>item.name===initialBatch) || list.find(item=>item.status==="running") || list[0])?.name;
      if (list.length && list.map(item=>item.name).join()!==[...batch.options].map(option=>option.value).join()) {
        batch.replaceChildren(...list.map(item=>new Option(item.name,item.name)));
        batch.value=selected;
      }
      listAt=Date.now();
    }
    if (!batch.value) { byId("connection").textContent="尚無批次"; return; }
    const selected=batch.value;
    const data=await api(toUrl("/api/state",{batch:selected}));
    if (selected===batch.value) { current=data; show(data); }
  } catch (error) {
    byId("connection").textContent=error.message;
  } finally { setTimeout(poll,1300); }
}
batch.addEventListener("change",()=>{ current=null; stop.disabled=true; });
stop.addEventListener("click",()=>{
  stopTarget={batch:batch.value,id:current.id};
  dialog.showModal();
});
dialog.addEventListener("close",async ()=>{
  if (dialog.returnValue!=="stop" || !stopTarget) return;
  queued=true;
  stop.disabled=true;
  try {
    await api(toUrl("/api/stop",{batch:stopTarget.batch}),{
      method:"POST",headers:{"x-autoplay-batch":stopTarget.id}
    });
    byId("connection").textContent="停止中";
  } catch (error) {
    byId("connection").textContent=error.message;
  } finally { queued=false; }
});
poll();
