# 現行交接卡｜2026-12-09

- V0.6 分享網址修正：玩家實證移除 `utm_source=chatgpt.com` 即恢復 HD-2D；公開 gate 不再因一般追蹤參數切 Canvas，保留明確 Canvas/DEV/歧義 renderer 門禁，模組載入失敗顯示原因。1759/0/1、靜態6/6；部署查 Pages。

- V0.6 第一關正式發布：玩家 PC 修後四分鐘正常（59.93 FPS、0 loss／回退），iPad 完整局手把正常；已授權第一關先上線。普通入口預設 HD-2D（僅夜行町），純 Canvas `?renderer=canvas`，其餘七關 Canvas，存檔不變。發布門檻 1759/0/1、1745 素材、靜態 6/6 含合成像素；部署狀態查 GitHub Pages。後續 V0.7 雨港，保留 iPad Boss texture churn 為共用效能待辦。

- C2 alpha fix：PC黑畫面根因HUD Canvas首次alpha=false、蓋住正常WebGL，統一公開opt-in門禁與透明HUD，普通Canvas仍opaque；RTX4090實際8856桌機/模擬觸控中央可見99.72/99.71%、0loss/回退，靜態5/5含合成像素門檻，1759/0/1。iPad先前流暢通關53.99FPS，但舊收據未含畫面合成驗證，修後短看畫面即可；PC/手把仍待真人。原8856網址Ctrl+F5重進第一關；未提交推送部署。

- V0.6-A2/B：GPT 接手 Grok A。17相位石柱halo快取保留撞擊／落石逐幀；同late上傳69.26→16.729MiB，石柱58.01→5.479、餘燼11.25不改，觸控73.70/96MiB、0淘汰/重傳/回退/loss；144光暈比較109完全同、最大差3.095/255。正式11接點及 js/hd2d runtime、Three 0.187.0/MIT/固定lock、三張衍生atlas已落地，非loopback靜態5/5、WASD實移126.5、觸控進關、雨港0 GL、GL故障回退/恢復、正式save key不變；現行1759/0/1，A2 21/21，清冊1745通過，遷移後雙renderer R3尾刀約1.96s。8856正式結構 opt-in http://127.0.0.1:8856/?renderer=hd2d 或LAN http://192.168.50.107:8856/?renderer=hd2d；8855舊隔離比較仍可用。C實機效能、手把與自然局未驗，iPad原長局LRU未重現；未提交推送部署。

- V0.6-A：Chrome DPR 1 固定短測。late 97 敵／512 玉上傳仍 69.26MiB（石柱 58.01、餘燼 11.25），淘汰 0、重傳 0、常駐 68.6／96MiB。綜合場景 71.19→15.82MiB（砸地碎石與答題圓墊同內容不再重傳；貨物 bob 仍每幀重畫）。衝刺充能地面圖 40 幀 8.03→0.20MiB，身體仍每幀 373KiB。150 幀切換沒有把 16MiB 動作圖淘汰。iPad 56.27 的原始 JSON 不在樹內。A 未過門檻，不進 B、不發布。預覽仍是 8855 `dev=1&hd2d=v04r`。[收據](HD2D_THREEJS_EXPERIMENT.md#v06-a)

- R3 最終玩家驗收：速度線與封印釘皆通過，九項追加全數核准，授權正式學生版提交部署；維持 Canvas 2D、HD-2D 實驗留本機。發布前門禁與線上部署查核須實際確認。

- R3：R2 封印普攻、燈籠、尾刀滑動皆核准。只將速度線上下各15→36條、快/慢 alpha .94/.72，其他不動。10/10專項、11 overlay通過，8855已重啟；待驗速度線及封印釘，未提交部署。

- R2：玩家通過 BGM/店招/擊飛/補油音/尾刀音與爆散五項，封印釘待測，三項定向返工：封印尾王狼牙普攻與78停距、其他封印王62停距+起手收招，解封才特殊招式；燈籠最大31.5°、0.65–1.8s/2.2Hz；尾刀快速進慢滑11%視寬快速出、上下速度線獨立合成，不改圖音。44/44、1755/0/1、11 overlay通過，8855已重啟，實機待驗；未提交部署。

- 最新：iPad E 自然通關，末7200幀56.27 FPS、75417 Three幀、0回退/丟失，玩家後期略卡但可接受（有條件通過）。玩法追加七項已本機修改：尾王解封換曲、八關Boss讀題不停戰（配送照舊）、首關店招深邊、燈籠依實扣油晃動、首關Boss命中擊退、封印釘新部署當幀中心判定、續命油成功拾取短鈴音。1753/0/1、11 overlay重建通過。8855 已重啟供集中驗收；未提交部署。尾王2秒Cut-in 已寫入共用game/audio及overlay，玩家核准最後水墨跪地圖；0.25/1.5/0.25秒滑入停留滑出、凍結模擬、低頻慢動作音、延後死亡音，缺圖正常退回。玩家已放入 WebP，清冊檢查1742檔通過，8855重啟，#finisher Chrome受控試播 HD-2D 118幀/1959ms、Canvas 120幀/1974ms，零錯誤/回退/丟失且學生存檔未改。專項9/9、現行1754/0/1，11 overlay通過；玩家實機畫面與音色待驗、未提交部署。

- V0.5-E：E1/局部E2 完成，正常8855 DEV 預設 B11/C11/D0/c-lite，Canvas #canvas、fixed 原版/壓測三零保留；退役 B3 開關/變形/頂點副本，原建築不變。E3 兩固定場景有界30+180幀A/B、PC與手機Chrome touch模擬三對均60 FPS、late CPU5.43→4.06ms、touch3.64→4.07ms；同負載同指紋、無回退/丟失；20/20、1752/0/1。E4 自然PC WASD與觸控進關、Canvas無GL、loss回退再切回、配送與石柱/掉油受控雙後端一致、隔離存檔通過，完整自然局尚未驗。E5 GO 隔離玩家驗收、NO-GO 正式發布；優先iPad Safari真機512玉/大妖鬼對照與完整自然局、實體手把，≥45FPS，不重做美術；正式 Three 0.187.0 依賴/11模組 overlay 及靜態部署尚須工程化。現行入口[收據](HD2D_THREEJS_EXPERIMENT.md#v05-e)，未提交推送部署。

- 最新玩家驗收：V0.5-DR1 通過，其他意見無；B11/C11/D0/c-lite 最新核准美術組合，草木維持移除。美術結案，後續 V0.5-E 整體整合及 iPad 真機效能驗證；本次僅記錄，不改程式預設、不提交推送部署。

- V0.5-DR1 8855已供應C-lite：玩家選C，上方遠景採A全部遠景參數，保留C近景/邊緣及戰鬥保護；唯一off/c-lite，舊#space-b/c導向C-lite。草木獨立48次×4場景量測有+1～2 calls、戰鬥2.2→2.3ms，效益低採保守移除微擺、試作樹、開關、shader，原圖不改，D mask恆0。四場景新景深calls/triangles/instances/upload/programs不增、雙基線0恢復、零error/loss/fallback；17/17、1752/0/1。玩家最終霧量已核准，iPad真機待驗；未改正式Canvas/玩法，未提交推送部署。[收據/入口](HD2D_THREEJS_EXPERIMENT.md#v05-dr1)

- V0.5-DR 已供應8855：依玩家同意實際清除C3/D1/D2/舊D3弱霧/D4柔焦，B11/C11/D0/off精簡基線；草木mask4獨立，霧化景深off/A/B/C，#space、#space-b、#space-c；原版/壓測三0/off。世界座標空氣透視只處理地面與景物、保戰鬥核心、無模糊取樣。四固定場景三候選明顯像素差、雙基線0復原、獨立草木、B/C入口與壓測鎖通過；景深單開不增calls，A+草木戰鬥41→43；17/17、1752/0/1。待玩家實戰美術選擇、iPad真機，無新增花瓣/落葉、未改正式玩法/Canvas、未提交部署。[收據/入口](HD2D_THREEJS_EXPERIMENT.md#v05-dr)

- 最新玩家回饋覆蓋早期驗收：D1/D2無價值、D3草木微擺尚可但局部霧流無感、D4像近視模糊（最想要功能需重做）、C3實戰無感撤回核准。D.5美術不通過，工程通過。下一輪建議清理弱效果，以明顯世界空間霧化景深為主、保戰鬥清晰、不要貼圖失焦或新增一堆微差開關。僅記錄，未改程式/預設、未刪除，待玩家確認方案；不得把舊收據當美術核准。

- V0.5-D.5已供應8855，依玩家要求D2～D5一次完成：D1/D2沿用，D3候選2–3棵原素材櫻樹微擺與2片局部霧，D4遠近非戰鬥景物局部柔焦，D5整合驗證。B11/C15/D0核准對照，D15全開，獨立1/2/4/8，原版與壓測三0。4場景及夜景16mask、關霧樹冠動態、街道12幀、雙基線最終0像素差通過；戰鬥calls41→56、中位2.1→2.4ms（非iPad FPS）；17/17、1752/0/1。待集中玩家美術及iPad實機，未提交推送部署。[收據/入口](HD2D_THREEJS_EXPERIMENT.md#v05-d5)

- V0.5-D.1/D.2 原型已供應8855：D1局部8×8地面網格、D2屋舍/櫻樹UV兩組材質與後方上層漸淡；B11/C15/D0核准對照、D3候選、原版與壓測三0。PC夜景/店前/店後、touch戰鬥兩基線像素恢復、店後淡化1、零error/loss/fallback、學生sentinel不變；D1 calls不增、D2+6–8，戰鬥2.8→3.6ms同步中位（非真機FPS）。16/16、1752/0/1。歷史D1/D2收據，D3/D4及D5已於上段完成，待集中驗收及iPad效能；未提交推送部署。[收據/入口](HD2D_THREEJS_EXPERIMENT.md#v05-d12)

- V0.5-C.1 玩家集中驗收5/5全通過，無其他意見，美術階段結案。最新核准B11/C15，原B11/C0保留對照，原版與壓測雙0。既有candidate入口保持相容，iPad全開效能待驗；不再重複精修C1–C4，不改程式預設、不提交推送部署。[驗收](HD2D_THREEJS_EXPERIMENT.md#v05-c1)
- V0.5-C.1 四項效果已在8855隔離DEV供應：C1亮度浮紋、C2遠近景融色、C3角色下緣冷墨、C4燈火微動（夜景3秒純渲染）。B11/C0核准基線、B11/C15候選、雙0原版與壓測鎖；PC lantern/front、touch late各開關及雙基線像素往返一致，calls/programs等不增、零fallback/loss/error、學生sentinel不變；contract15/15、1752/0/1。C1/C2非幾何重製，C2首輪偏弱經一次修正，玩家已核准；iPad效能待驗。未提交推送部署。[收據／入口](HD2D_THREEJS_EXPERIMENT.md#v05-c1)

- V0.4R.4-Final.1 已獲玩家 8/8 驗收，正式公開版仍使用 Canvas；HD-2D 留在本機隔離 DEV。現行規則見 AGENTS.md、roadmap 頂端及 HD2D_THREEJS_EXPERIMENT.md 結案段落。不要照已退休交接重新執行 R1～R4。
- 最新地區浮字修復：移除 js/game.js 探索地面 drawDistrictLabels 呼叫、js/renderer.js 函式/匯出及 overlay runtime.patch district decal；保留區塊資料、店招、配送、地板素材。11模組重建、PC/touch雙後端驗證、1752/0/1；8855已重啟，mask11仍有效。正式共用原始碼僅本機修改、未提交部署。
- V0.5-B 美術驗收4/5：B1/B2/B4/整體通過，B3僅影子角度變化、不採用且停止精修。核准全開mask11，B3標記實驗、原版0、壓測鎖0。17/17，PC/touch核准組合往返像素一致，8855即時供應。iPad核准組合實機效能待驗，未提交部署。[驗收](HD2D_THREEJS_EXPERIMENT.md#v05-b-approved)
- V0.5-B.1a～B.5：四獨立開關 mask1/2/4/8、全開15/全關0，壓測鎖0。石燈籠共用native glow 16KiB、既有墨影、店家神社浮雕深度、既有遠近霧層；PC/touch六組全關像素恢復、draw calls各+2、programs不增，17/17、1752/0/1。8855即時供應，集中 [夜景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/all)／[短步街道](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#walk/all)／[大妖鬼戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/all)，待玩家集中美術核准；不是Safari FPS證明，未提交部署。[收據](HD2D_THREEJS_EXPERIMENT.md#v05-b5)
- V0.5-B.1：玩家同意效能階段暫結案，B 實機54.73 FPS／後50秒56.87、上傳−61.3%，保留開場慢幀。墨夜暖燈候選只調現有光源/霧色/角色受光，原版預設，stress/profile鎖原版，無新增 pass/貼圖；PC/touch 原版切換往返0像素差、繪製量不增。15/15、1752/0/1。8855 現役 [綜合場景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#compound/ink)、[iPad Boss](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#late/ink)，光影選單比較。待玩家美術方向，後續 B2 深度/接地陰影，未提交部署。[收據](HD2D_THREEJS_EXPERIMENT.md#v05-b1)
- V0.5-A.4：初版固定 A 無改善，定向收窄裁剪至有界 night-town-oni pose 並允許36px破甲標記；複雜特效回原幅。固定 A 300幀同 geometry，boss 紋理−60.0%、總−5.3%，118張 raster/560268可見像素 alpha/預乘RGB完全一致，14/14、1752/0/1。隔離8855已重啟，A.2a/A.3/A.4 全部載入、LAN 200、供應模組 SHA256 吻合。待 iPad B 60秒，必要再 A，不重跑 PC/C/D；依實機決定 V0.5-B，不把開場慢幀視為已修。未提交部署，唯一 Final.1 還原包留存。[收據](HD2D_THREEJS_EXPERIMENT.md#v05-a4)
- V0.5-A.3：coarse pointer wide ice-trail 裁剪透明邊，原取樣格/裁牆/美術不變；固定 B 180幀相同 geometry，殘影上傳−73.1%、總−41.1%，零 fallback/context loss；六場景 strict 5/6（水平1色彩通道 premult差1/255、alpha exact），候選視覺6/6；13/13 專項、1752/0/1。A.2a/A.3 runtime 已寫入 overlay，但 8855 尚未重啟，隔離 route 測試通過。集中更新後 iPad B 優先，不重跑全組；A.4 Boss 特效待研究，勿宣稱 Safari FPS 已改善。重製腳本 check-ice-crop.cjs [收據](HD2D_THREEJS_EXPERIMENT.md#v05-a3)。
- V0.5-A.2a：A.1 iPad 實測無穩定改善，停止盲調。破柱落石結束後原 raster 快取候選已通過 Chrome 像素同一、337920 bytes/幀→首次後 0、完整柱/落石照舊、12/12 專項及1752/0/1回歸。8855 runtime 啟動時快取，尚未重啟；待授權後更新隔離 DEV，不需重跑 A.1。下個獨立切片 B 妖毬殘影，勿視所有 actor-detail 或開場慢幀已解決。[收據](HD2D_THREEJS_EXPERIMENT.md#v05-a2)
- V0.5-A.1：PC 四組實機通過，iPad 仍有開場與慢幀技術債。觸控容量 hint 候選已完成，11/11、現行回歸 1752/0/1；Qwen4 150s 逾時未寫入，ChatGPT 局部施工。Chrome 5s 總配置 −10.1%、峰值 −1.0%，無回退但非 Safari 效能驗收。先複驗 [iPad A](HD2D_THREEJS_EXPERIMENT.md#v05-a1)，再按證據做 B 妖毬殘影及共通 actor-detail；PC 不必重跑四組。
- V0.5-A 已完成首輪候選，單 Agent Qwen4 實作大妖鬼 atlas 軟保留；現行回歸 1,752 PASS／0 FAIL／1 TODO，契約 9/9，A 組戰鬥重傳 1→0、上傳 −8.2%，但 1% low 下降、預熱變慢。先依 [V0.5-A 收據](HD2D_THREEJS_EXPERIMENT.md#v05-a) 複驗 iPad、治理冷啟動慢幀（V0.5-A.1），不視為正式結案。跨 Agent A/B Phase 1～9 已完成，沿用 AGENTS.md 額度優先；Grok 可任主實作，Qwen4 處理明確低風險工作，Codex 不作常駐總監。C4 暫緩，不重做 A/B 或 R1～R4。
- 公開部署基線 `8e0bf27` 已查核 GitHub Pages；第一關石柱及續命燈油正式上線，油壺原圖已獲玩家核准（canonical）。本機核准紀錄與協作規則尚未提交。DEV 8855 使用現行 overlay；唯一 Final.1 完整還原包為 scratch/hd2d-v04r-checkpoints/v04r4-final1-verified.zip。舊歷史報告只供查證，部分原始截圖已清理。
- 公開課堂版八關正常逐關解鎖、十三招第一關起依原權重抽卡、融合關閉。現行素材、存檔與正式版本保護規則不變；發行、提交、部署需另獲授權。Stable Audio 3 商業授權及字型授權仍須確認。
- 測試及素材入口：TEST_SUITE_STATUS.md、ASSET_REGISTRY.json、ASSET_INVENTORY.json、HISTORICAL_TESTS.json。
