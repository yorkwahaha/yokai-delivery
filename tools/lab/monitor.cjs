"use strict";

const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { parseArgs } = require("node:util");

const root = path.resolve(__dirname, "../../scratch/tool-lab-autoplay");
const safePart = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$/;
const ui = {
  "/": ["monitor.html", "text/html; charset=utf-8"],
  "/monitor.css": ["monitor.css", "text/css; charset=utf-8"],
  "/monitor.js": ["monitor.js", "text/javascript; charset=utf-8"]
};
const read = async file => JSON.parse(await fs.readFile(file,"utf8"));

function createMonitor(port) {
  const host = "127.0.0.1:" + port;
  const origin = "http://" + host;
  function send(res,status,body,type="application/json; charset=utf-8") {
    res.writeHead(status,{ "Content-Type":type, "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'" });
    res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
  }
  async function list() {
    const dirs = await fs.readdir(root,{withFileTypes:true});
    return (await Promise.all(dirs.filter(d=>d.isDirectory() && safePart.test(d.name)).map(async d=>{
      try {
        const data=await read(path.join(root,d.name,"live.json"));
        return { name:d.name, status:data.status, startedAt:data.startedAt, total:data.total, variant:data.variant };
      } catch (e) {
        if (e.code!=="ENOENT") throw e;
        return null;
      }
    }))).filter(Boolean).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  }
  return http.createServer(async (req,res)=>{
    try {
      if (req.headers.host!==host) return send(res,403,{error:"僅接受本機監控來源"});
      const url = new URL(req.url,origin);
      const route = url.pathname;
      if (req.method==="GET" && Object.hasOwn(ui,route)) {
        const [file,type] = ui[route];
        return send(res,200,await fs.readFile(path.join(__dirname,file)),type);
      }
      if (req.method==="GET" && route==="/api/batches") return send(res,200,await list());
      const batch = url.searchParams.get("batch") || "";
      if (!safePart.test(batch)) return send(res,400,{error:"無效的批次名稱"});
      const batchDir = path.join(root,batch);
      const batchInfo = await fs.lstat(batchDir);
      if (!batchInfo.isDirectory() || batchInfo.isSymbolicLink()) return send(res,404,{error:"找不到批次"});
      const data = await read(path.join(batchDir,"live.json"));
      if (req.method==="GET" && route==="/api/state") return send(res,200,data);
      if (req.method==="GET" && route==="/api/result") {
        const run = url.searchParams.get("run") || "";
        if (!safePart.test(run.replace(/-v1\.1$/, "-v1-1")) || data.finished[run]?.artifact!==run)
          return send(res,404,{error:"找不到已結算局"});
        const dir = path.join(batchDir,run);
        const info=await fs.lstat(dir);
        if (!info.isDirectory() || info.isSymbolicLink()) return send(res,404,{error:"找不到已結算局"});
        return send(res,200,await read(path.join(dir,"result.json")));
      }
      if (req.method==="POST" && route==="/api/stop") {
        if (req.headers.origin!==origin || req.headers["x-autoplay-batch"]!==data.id) return send(res,403,{error:"批次識別已失效"});
        if (!["running","stopping"].includes(data.status)) return send(res,409,{error:"批次已結束"});
        await fs.writeFile(path.join(batchDir,"stop-request"),data.id,{flag:"wx"}).catch(error=>{
          if (error.code!=="EEXIST") throw error;
        });
        return send(res,202,{status:"stopping"});
      }
      return send(res,404,{error:"找不到功能"});
    } catch (error) {
      const status = error.code==="ENOENT" ? 404 : 500;
      if (status===500) console.error(error);
      return send(res,status,{error:status===404 ? "資料尚未出現" : "監控資料讀取失敗"});
    }
  });
}

if (require.main===module) {
  const { values }=parseArgs({options:{port:{type:"string",default:"8796"}}});
  const port=Number(values.port);
  if (!Number.isInteger(port) || port<1024 || port>65535) throw new Error("Invalid monitor port");
  createMonitor(port).listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+port));
}
module.exports = { createMonitor };
