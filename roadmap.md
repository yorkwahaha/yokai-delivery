# Yokai Delivery｜現行進度與最近收據

## 2026-12-09｜V0.6 正式分享網址修正

玩家確認刪除 `utm_source=chatgpt.com` 後恢復 HD-2D，根因為公開入口過度限制 query 數量。普通分享、版本追蹤參數不再停用 HD-2D；明確 Canvas、DEV/實驗參數及歧義 renderer 仍保持原門禁。新增模組載入狀態/失敗原因提示，不改存檔、戰鬥及素材。1759 PASS/0 FAIL/1 TODO、靜態 6/6（含追蹤參數、合成像素、備援）。部署以 Pages 實際查核為準。

## 2026-12-08｜V0.6 第一關 HD-2D 正式發布門檻通過

玩家確認 PC 修後約四分鐘正常（59.93 FPS、1% low 52.89、16436 worldFrames、0 loss／異常回退、兩次手動切換），iPad 完整局接實體手把亦正常（末段 53.99 FPS）。玩家明確授權先發布第一關蒐集回饋，不等八關。普通入口第一關預設 HD-2D；第二至八關仍 Canvas；`?renderer=canvas` 完全不載入 Three、不建 GL，仍可用畫面模式手動切換及故障回退。正式存檔不變，DEV 不外洩，素材與玩法不改。發布前現行 1759 PASS／0 FAIL／1 TODO、1745 檔清冊、非 loopback 靜態短測 6/6（預設、明確 HD、純 Canvas、雨港、模擬不支援 GL、觸控），合成像素約 99.6%，0 pageerror/404；故障與恢復及正式存檔相容通過。部署是否已生效以 GitHub Pages 查核為準。後續 V0.7 雨夜港町；iPad 長局 Boss 紋理重傳與短暫預算超出列共用渲染器後續改善，不阻擋本次發布。

## 2026-12-08｜V0.6-C2 HUD alpha 黑畫面修正

玩家 PC 截圖證實 HD-2D 世界全黑、HUD 正常，切 Canvas 恢復。RTX4090 Chrome ANGLE/D3D11 重現（1600×945 中央區可見像素0–0.16%），隱藏HUD後世界可見99.7%，HUD context alpha=false 是根因；先前 B 只驗繪圖計數未驗合成像素，不能證明畫面。正式 opt-in 與初始化共用 DEV_MODE.isPublicHD2D 精確門禁，HUD首次建立 alpha=true；一般Canvas仍false、DEV隔離不變；runtime拒絕不透明HUD並保留Canvas，hidden CSS明確隱藏世界。更新3個入口script版本。靜態5/5、實際8856 RTX4090 PC及模擬觸控中央可見99.72%/99.71%、各211 HD幀、0loss/回退；現行1759 PASS/0 FAIL/1 TODO，diff check通過。iPad C1回報流暢、v06-b won、末7200幀53.99FPS、68654 worldFrames、0loss/異常回退；舊收據未含合成像素，須短看修後畫面確認，無須重跑整局除非異常。C2真人複驗及手把仍待，未提交推送部署。

## 2026-12-08｜V0.6-A2／B 本機工程完成，待 C 真機驗收

Grok A 後 GPT 接手。A2 完整石柱在原撞擊／落石1.1秒後以17個光暈相位重用 actor raster，保留原取樣格、原圖、字、震動與破柱；halo最大0.525px blur誤差。144組原始／快取 premultiplied 像素比較109完全同、最大平均0.127/255、最大單通道3.095/255、>8/255為0。固定30+180幀同 layout late 上傳69.26→16.729MiB（石柱58.01→5.479、餘燼11.25不改），觸控紋理68.55→73.70/96MiB，0淘汰／重傳／意外回退／loss；compound仍15.82，PC/觸控各60FPS，Boss特殊40幀總33.18→20.61MiB（身體14.91未改）。A2通過本機工程門檻，真iPad長局LRU未重現。B 把11個共用overlay接點落到正式JS，js/hd2d-entry.mjs 僅精確 ?renderer=hd2d 載入 js/hd2d runtime，Canvas預設且0 GL，第一關才建立GL；其他七關Canvas，取消選用/回地圖釋放GL及CPU raster。Three 0.187.0固定package/lock、MIT vendor scoped visual RNG、可重製 tools/build-hd2d-runtime.cjs，三張核准衍生atlas與SW清冊。獨立Pages子路徑靜態測試僅允許tracked/新正式檔，5/5無missing/pageerror，WASD 1350→1476.5，觸控進關、雨港0 GL、WebGL不支援/手動切換/loss復原、舊存檔best/unlock相容；loss事件曾逾時一次，定向重測通過。3個舊繪圖字面斷言初失敗，保留原oracle修程式等價路徑，現行1759/0/1、A2契約21/21、素材1745檔、git diff --check通過。遷移後8855隔離R3尾刀113/119幀約1.96s、學生sentinel未動。8856無overlay正式驗收入口 ?renderer=hd2d（預設首頁Canvas），有畫面模式與JSON診斷，8855留固定Lab，舊patch留還原基準。C待真人iPad/PC/手把長局與最終發布授權；不提交推送部署。

## 2026-12-08｜V0.6-A 紋理重傳短測（Grok 初輪未過門檻）

學生版仍是 Canvas。HD-2D 仍只在 8855 的 scratch overlay。iPad 自然通關末 7200 幀的 56.27 FPS 只有 roadmap／交接摘要，樹內沒有那份原始 JSON，不與本輪 Chrome 短測混算。本輪同 seed、同畫面、DPR 1：compound 6 敵／512 玉 layout `7f1038b`，late 97 敵／512 玉 layout `e60f4e6e`，觸控預算 96MiB。180 幀內淘汰與重傳都是 0，常駐 27／68.6MiB，沒有重現 LRU 來回。late 上傳 69.26MiB 裡石柱 actor-detail 58.01、灼地餘燼 11.25，修後相同。衝刺充能的身體沒有動作圖格，仍每幀 373KiB。綜合場景把靜止的砸地碎石與答題圓墊改為同內容不重傳，上傳 71.19→15.82MiB，剩下貨物每幀重畫。收窄石柱會改到畫面，已撤回。A 未過「主要瓶頸實質改善」，不進 B、不發布。iPad 仍待玩家後驗。

## 2026-12-08｜V0.5-E R3 學生版發布

玩家 R3 核准速度線與封印釘，九項追加玩法全部通過，授權提交推送部署。學生版仍為 Canvas 2D，正式共用玩法、去除淡區名、第一關尾刀圖與音效納入，HD-2D overlay/實驗素材仍留本機。尾刀素材轉 canonical，更新八個已修改 JS 的 URL 版本與媒體快取。發布前完整回歸與正式入口驗證為門禁。

## 2026-12-08｜V0.5-E 追加驗收 R3

玩家 R2 核准封印普攻、燈籠 V2、尾刀滑動節奏；上下速度線要求更濃密，封印釘仍待測。R3 僅速度線：上下各15→36條，快段整體 alpha .78→.94、慢段 .42→.72；維持原圖、兩秒時間曲線、音效、速度線帶寬與既有玩法。10/10 專項、11 overlay 重建及 git diff --check 通過；8855 已重啟確認供應新版。尚待速度線實機美感及封印釘驗收；未提交推送部署。

## 2026-12-08｜V0.5-E 追加驗收 R2

玩家通過 BGM、店招、Boss擊飛、補油音、尾刀音及爆散（5項）；封印釘待測；Boss答題、燈籠、尾刀移動不通過。R2：封印尾王沿用狼牙橫掃/直劈與78單位停距、禁止特殊招式/石柱至解封；其他封印王62單位停距，0.42s起手、10傷害、1.5s攻擊冷卻；解封清除封印普攻狀態，配送安全讀題不變。燈籠按實扣20封頂，最大0.55rad、0.65–1.8秒衰減，以2.2Hz擺動。尾刀2秒仍為0.25/1.5/0.25，中央段橫移11%視寬，13%放大補邊，上下獨立程式速度線；不改核准原圖、音效。受控大小王普攻實傷且未生成特殊招式、未貼身；44/44專項、1755 PASS/0 FAIL/1 TODO、11 overlay模組，8855已重啟。畫面及手感待玩家驗收；未提交部署。

## 2026-12-08｜V0.5-E 玩家真機回饋及玩法追加

iPad 自然通關，最後7200幀平均56.27 FPS，75417 Three幀，Canvas回退/丟失0；玩家表示後期小怪多略卡但可接受，效能有條件通過。前七項本機施工：八關尾王答對解封才換BGM、大小Boss讀題不停戰（配送安全讀題不變）、夜行町店招深色3px描邊、HUD受傷晃動依實扣油量（20封頂）、第一關Boss命中含普攻與妖火彈至少90世界單位擊退且保留碰撞與護盾、封印釘部署當幀即判定中心內合法敵人、成功拾續命油播放短上行鈴音。原血量傷害、釘爆域與冷卻不變。專項104/104及油/擊退8/8、現行1753 PASS／0 FAIL／1 TODO，11 overlay模組重建通過。8855快取須重啟才供應新版，未重啟/提交/推送/部署；待玩家集中短驗。第八項尾王2秒Cut-in 已本機接入；玩家核准跪地大妖鬼、短刀及乾淨水墨圖。0.25s滑入、1.5s停留、0.25s滑出，期間停止模擬、BGM採既有pause混音、低頻下行音，延後死亡音及原爆散；缺圖直接沿用原流程。僅第一關正式尾王，其他王不觸發。玩家已人工放入 assets/img/stages/night-town/scene/night-town__finisher.webp（1670×942、456610 bytes、SHA256 6f05b449593f5805dc6bd74cb9abf15f3d677e53d748a6f2fccfd7090d2d6680）；清冊標記 trial_pending_review、1742 檔檢查通過。8855 已重啟（先前七項亦生效）。隔離 DEV #finisher 受控 Chrome 真圖試播 HD-2D 118畫格/1959ms、Canvas 120畫格/1974ms，零錯誤/丟失/回退，學生存檔 sentinel 未改；玩家實際畫面及音效仍待驗。專項9/9、現行1754/0/1、11 overlay模組重建通過。正式HD-2D遷移仍待工程化。

## 2026-12-08｜HD-2D V0.5-E 整合與自然入口準備（待真機）

E1 核准 B11/C11/D0/c-lite 已作 8855 正常 DEV 預設；Canvas 比較 #canvas，原版/stress 三零保留。E2 實際退役 B3 幾何變形、頂點副本及開關，C/D 落選不重做；現役固定診斷保留。契約＋壓測20/20、現行1752/0/1，DR1四場景像素復原0。E3 PC Chrome 三組同負載 A/B 512玉短測均60 FPS，PC late CPU paint5.43→4.06ms、touch模擬3.64→4.07ms，非iPad實機；新增30+180幀短測/JSON及LAN入口。E4 兩後端配送/石柱/掉油拾取狀態一致、自然入口 WASD/觸控進關、context loss回退再切回、存檔隔離通過；未自然長局。E5 **GO 玩家隔離驗收、NO-GO 正式遷移**，iPad真機≥45FPS及第一關完整自然跑關/實體手把待驗；Three依賴/overlay/靜態部署遷移尚未施工。既有工作樹保留，未提交推送部署。 [詳見 E 收據與入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-e)

## 2026-12-08｜HD-2D V0.5-DR1 C-lite 最終美術驗收通過

玩家驗收通過，其他意見無。B11/C11/D0/c-lite 為最新核准美術組合；DR1 美術結案，不再重複精修。下一階段 V0.5-E 整體整合與實機效能驗證。僅更新紀錄，不改程式預設、不提交推送部署。

玩家選C，遠景改A的強度/起止/色調，保留C近景/邊緣對比；唯一候選off/c-lite，舊入口相容導向C-lite。草木四場景各48次量測，戰鬥41→43 calls、2.2→2.3ms，效益低採保守移除微擺及試作櫻樹，原素材不變。B11/C11/D0精簡基線；四場景C-lite單開calls/triangles/instances/upload/programs不增，雙基線0差、零error/loss/fallback、學生sentinel不變；17/17、1752/0/1。8855上方霧量已核准，iPad實機仍待驗，未改正式Canvas/玩法、未提交推送部署。[收據與入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-dr1)

## 2026-12-08｜HD-2D V0.5-DR 清理＋霧化景深三候選

已刪除C3/D1/D2/舊D3弱霧/D4貼圖柔焦執行程式與開關，保留草木微擺，B11/C11/D0/off精簡基線，D4位元僅表示草木（非舊D4效果）。A淡墨、B濃墨、C劇場式空氣透視依世界深度混色，不模糊貼圖，不處理角色/技能/HUD；草木獨立。四場景A/B/C差異6.04–15.03、彼此3.34–6.92（平均通道差），雙基線恢復0、零error/loss/fallback、學生sentinel不變；景深單開不增calls/triangles/instances/upload/programs，草木全開戰鬥41→43 calls。17/17、1752/0/1。8855待玩家比較、iPad真機效能待驗；未新增花瓣落葉，未改正式Canvas、未提交推送部署。[收據與入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-dr)

## 2026-12-08｜D.5 玩家實戰回饋／美術方向修正

D1陰影角度無感、D2放大上層無意義、D3草木微擺尚可但霧流無感、D4像近視模糊且需重做；C3實戰無感，撤回其早期美術核准。D.5工程通過、美術未核准。下一輪提案淘汰弱效果、保留草木微擺，集中重做霧化空間景深，正常遊戲尺寸明顯A/B、保護戰鬥可讀性，避免貼圖失焦及不必要開關。僅記錄，未修改程式或部署；清理與重做待玩家確認。

## 2026-12-08｜HD-2D V0.5-D.5 一次整合

依玩家要求D2～D5一次完成，D1/D2保留，D3新增候選路邊既有櫻樹上端微擺及兩片局部流霧、D4非戰鬥遠近景物四點柔焦；D5整合驗證非第五效果。B11/C15/D0核准、D15候選、原版及壓測三0，D1～D4各自開關。PC夜景/店前/店後、touch戰鬥、16遮罩組合、關霧樹冠動態、街道12幀短步通過；最終雙基線零差異、0error/loss/fallback、學生sentinel不變。戰鬥calls41→56、triangles2618→3454、同步中位2.1→2.4ms（非真機FPS）；D4不增calls。契約17/17、1752/0/1。8855待一次玩家驗收及iPad實機，未改正式Canvas、未提交推送部署。[收據及入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-d5)

## 2026-12-08｜HD-2D V0.5-D.1/D.2 小原型

D1局部6–9地面tile實際8×8細分負高網格，保投影接縫與碰撞；D2原屋舍/櫻樹貼圖UV分段兩材質，上段外展抬升/局部淡化、非原畫語意分割。B11/C15/D0核准、D3候選、原版與壓測三0。PC夜景/店前/店後與touch戰鬥固定畫格兩基線逐像素恢復、零fallback/loss/error、學生sentinel不變；店後1上層淡化。D1 calls不增、D2+6–8，instances/upload/programs不增；戰鬥固定同步中位2.8→3.6ms，非真機FPS。16/16、1752/0/1、8855已供應；前輪多重匹配拒絕未寫、本輪成功。待玩家驗收及iPad實機，不改正式Canvas、不提交推送部署。[收據及入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-d12)

## 2026-12-08｜HD-2D V0.5-C.1 玩家美術驗收 5/5

C1/C2/C3/C4及全開全部通過，無其他意見。C.1 美術結案，最新玩家核准 B11/C15；上一階段對照 B11/C0、原版與壓測 B0/C0 保留。iPad 全開效能待驗，不改程式預設、不提交推送部署。停止重複精修已核准效果。[驗收與入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-c1)

## 2026-12-08｜HD-2D V0.5-C.1 四項候選施工收據

C1原地面貼圖亮度浮紋；C2遠景青灰融色／近景壓深，保留原遮擋與建築幾何；C3角色下緣冷墨融合；C4原燈光燈暈獨立視覺時鐘微動。B11保留，C獨立1/2/4/8全15，原版雙0、stress/profile雙0。PC夜景/店前與touch戰鬥固定畫格往返原版、核准組合像素一致，無新增calls/instances/triangles/programs/upload，零fallback/loss/page error，正式存檔sentinel不變。15/15契約、3場景及stress入口短測、1752/0/1。8855已供應候選，施工時待玩家集中人審與iPad真機（玩家美術已於上段核准）；C1非實際地形起伏，C2非建築重製，C3/C4局部，未新增草木粒子、未提交推送部署。[收據與入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-c1)

## 2026-12-08｜移除舊地圖地區浮字

玩家靜止時看見淡淡區塊字樣。根因為 renderer.drawDistrictLabels 原生地名／副標題（alpha .18/.14），game.js 探索地面呼叫及 HD2D district decal。已移除共用函式/匯出/呼叫及 runtime.patch 對應貼花，地圖資料、地面美術、店招及配送提示保留。11模組重建通過，隔離8855重啟 PID26204；PC/touch固定夜景雙後端無district、核准mask11與燈暈仍在、零page error/context loss、學生sentinel不變。1752 PASS/0 FAIL/1 TODO。共用正式原始碼已本機修正，未提交推送部署。

## 2026-12-08｜HD-2D V0.5-B 美術驗收 4/5

玩家核准B1/B2/B4及整體，B3僅陰影角度差異、不採用且停止精修。核准全開 mask11，B3僅保留未採用實驗開關。原版0、壓測鎖0，#all 入口為核准組合。17/17專項，Chrome PC/touch 11→15→11→0→11核准像素一致，零loss/page error。8855即時供應，待iPad真機效能確認；未提交部署。[玩家驗收](docs/HD2D_THREEJS_EXPERIMENT.md#v05-b-approved)

## 2026-12-08｜HD-2D B.1a～B.4 整合／B.5 集中驗收

四項獨立開關、全開/全關；新增無怪近燈場景、300幀上限短步漫遊、既有大妖鬼實戰。B1 native glow共用16KiB；B2既有墨影加強；B3店家/神社浮雕深度+20%保投影；B4既有霧層提前排序減少遮擋。PC/touch六組各開關可見、全關像素恢復，穩態draw calls各+2，programs不增；LAN移動/燈暈/壓測鎖0通過。17/17、1752/0/1。8855即時供應，待玩家集中美術驗收，未提交部署。[證據及入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-b5)

## 2026-12-08｜HD-2D V0.5-A 階段性結案／B.1 墨夜暖燈

玩家同意進入視覺階段；iPad B 60s 52.77→54.73 FPS、後50秒54.74→56.87、總上傳−61.3%、零 fallback/context loss；前10秒44.04、1% low24.26、開場最慢75ms，技術債保留。B1 為 opt-in 冷暖光影候選，現有光源/霧/角色色調調整，無新增 pass 或素材。Chrome PC/touch 固定原版→候選→原版逐像素恢復、draw calls/instances/triangles/textures/programs 不增加；15/15、1752/0/1。8855 即時供應，原版預設、stress/profile鎖原版。待玩家視覺驗收，再做 B2 深度與接地陰影。未提交部署。[證據及入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-b1)

## 2026-12-08｜HD-2D V0.5-A.4 Boss 有界合成圖層裁剪／集中 DEV 更新

A.4 初版固定 A 300 幀無效，依 118 個帶破甲標記的 raster 證據定向收窄至有界 pose 並允許小圖示，衝刺/旋斬/冰凍/恐懼/未知 pose 原幅。相同 geometry：boss 紋理 −60.0%、全體 −5.3%、118 張 raster 共560268可見像素 alpha/預乘 RGB 完全一致，無 fallback/context loss；14/14 專項、1752 PASS／0 FAIL／1 TODO。隔離 DEV 8855 已重啟整合 A.2a/A.3/A.4，LAN 200、供應模組雜湊吻合。先驗 iPad B 60秒，有餘力 A；不重跑 PC/C/D，不宣稱 Safari FPS 已改善。未提交部署。[收據](docs/HD2D_THREEJS_EXPERIMENT.md#v05-a4)

## 2026-12-08｜HD-2D V0.5-A.3 妖毬殘影裁剪（候選）

僅觸控裝置裁掉原 tile 外圍透明像素，不改原取樣格、裁牆、殘影美術/玩法。固定 B 180幀同 geometry：ice-trail 129551360→34826240 bytes（−73.1%），全體 −41.1%，0 fallback/context loss。六場景五組逐像素相同，水平一邊緣色彩通道 premult 差1/255、alpha 不變；strict 5/6，候選可視條件6/6。13/13 專項、1752 PASS／0 FAIL／1 TODO。8855 runtime 尚未重啟，未提交部署；集中更新後只需 B 組實機，A.4 Boss 特效待研究。[證據](docs/HD2D_THREEJS_EXPERIMENT.md#v05-a3)

## 2026-12-08｜HD-2D V0.5-A.2a 破柱靜態快取（候選）

A.1 iPad A 複驗 54.11→54.27 FPS、1% low 20→19.42、最慢 246→206ms，停止容量微調。actor-detail 包含石柱等非敵人物件；先只快取實際三撞破柱且 1.1 秒落石結束後的原始 raster。Chrome 固定場景逐像素相同，337920 bytes/幀→首次後 0，完整柱/落石逐幀不變；12/12 專項、1752 PASS／0 FAIL／1 TODO。尚未重啟 8855，需授權後才會載入新 runtime.patch；非整局效能結案。下一步 B 妖毬殘影。未提交部署。[證據](docs/HD2D_THREEJS_EXPERIMENT.md#v05-a2)

## 2026-12-08｜HD-2D V0.5-A.1 平板專項候選（待複驗）

玩家 PC 四組通過，iPad 平均 52.77–56.81 FPS、開場 A/B 44.44/42.93 FPS，A 孤立 246ms；四組無 GPU 回退/context loss。只改 coarse pointer 的 instance 容量估算；Chrome A 組 5s 觀測配置總量 −10.1%、峰值 −1.0%，尚未證明 Safari 慢幀改善。11/11 專項、1752 PASS／0 FAIL／1 TODO。Qwen4 150s 逾時無寫入，ChatGPT 小幅接手，不再派其他 Agent。不降低美術、怪物、靈玉或特效品質，PC 路徑及正式 Canvas 不變。先複驗 iPad A，再視證據治理 B 殘影與共通細節；不提交部署。[實機與短測證據](docs/HD2D_THREEJS_EXPERIMENT.md#v05-a1)

## 2026-12-07｜HD-2D V0.5-A 首輪候選（待 iPad）

本機 Qwen4 單 Agent 完成大妖鬼 atlas 軟保留淘汰策略，現行回歸 1,752 PASS／0 FAIL／1 TODO，HD-2D 契約 9/9。A 組 60 秒壓測重傳 1→0、上傳量 −8.2%、淘汰 245→221，無回退／context loss；整段 1% low 42.87→37.66，開場預熱 53.7→118ms，仍須治理冷啟動慢幀與實機複驗。唯一 Final.1 還原包保留，正式 Canvas 不變，C4 暫緩，不提交、不部署。[收據與驗收入口](docs/HD2D_THREEJS_EXPERIMENT.md#v05-a)


## 2026-12-07｜正式 Canvas 發布交付（使用者已授權）

本次提交 Final.1 共用遊戲邏輯、第一關續命燈油及破柱 ×1.3、勝利後漫遊與技能自然收招、正式狼嚎、清理規範、相關測試及文件；正式公開入口維持 Canvas、八關逐關解鎖、13 招原權重與學生存檔規則不變。更新入口 JS 版本與媒體內容雜湊。續命燈油原 WebP 已於 2026-12-07 獲玩家美術核准（canonical），狼嚎使用玩家核准錄音；來源授權待確認事項不視為商用授權核准。Three.js V0.4R Final.1 overlay、母稿、還原包與 A/B 原始收據保留本機，不上傳 scratch/art；V0.5 尚未開始。以實際 GitHub Pages 建置及公開回應查核為準。

跨 Agent A/B Phase 1～9 已完成試行選型。使用者確認額度優先、時間次要，採 AGENTS.md「額度優先協作」：Grok／本機 Qwen4 可任主實作，單工優先，確定性驗收與限次返工，必要才升級並集中高階審查；E 為獨立任務調度，C Claw 選配，D Augani 暫不採用。T4 各 63/63；Phase 8 直接與委派 input 25,880／52,619，額度顯示各 +1pp；Phase 9 F 加強規格首輪 23/23、72.386s、零雲端施工呼叫。尚未證明普遍省額比例。後續改用實際工程累積數據，不再重複同類 A/B；V0.5 待新對話接手。必要收據：`scratch/agent-orchestration-bench/PLAN.md`。

## 2026-12-07｜V0.4R.4-Final.1 玩家驗收 8/8，階段結案

玩家核准妖刀自然收招、雙狼自然遊蕩及狐火環繞，連同前輪五項累計 8/8；R.4 自然長局已完成。既有完整回歸 1,752 PASS／0 FAIL／1 TODO，世界與診斷契約 7/7。R.4 iPad 四構築平均 FPS 51.83／52.80／55.91／55.84，C 組上傳量下降約 88.9%；1% low、自然戰鬥略低於 45 FPS 及孤立慢幀列非阻塞技術債。進入 V0.5 前進行資料瘦身，不開始新功能、不提交、不部署。

**V0.4R 結案後極簡瘦身完成。** 保留唯一 Final.1 完整驗證還原點、最新學生發布 ZIP、現役執行依賴、核准母稿／母帶、必要測試與來源。舊發布包已改用 Git 與小型差異恢復清冊；退役測試圖、候選圖、重複解包、C1 隔離副本與 R1 舊交接已清理。現行回歸 1,752 PASS／0 FAIL／1 TODO，HD-2D 契約 7/7，84 份歷史測試來源查核通過，素材清冊通過，8855 八項 HTTP 檢查 200。清理收據：`scratch/cleanup-audit/mcp1-final-cleanup-summary.json`。**此處原定的多 Agent A/B 實驗已完成 Phase 1～9**；後續依頂端現行選型進 V0.5，本輪不提交、不部署。

朱墨近刃在勝利後續播並消散。Lv5 金青風刃用雙後端逐幀像素驗到照原方向飛完，另核對跨入結算的受控情境。雙狼沿用 V3.2 自然遊蕩並停止戰鬥。8855 專項 Lab 固定妖刀、狐火、風穴、式神 Lv5，可直接擊倒大妖鬼再重播。 [iPad 8855](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#victory) · [工程與逐幀收據](docs/HD2D_THREEJS_EXPERIMENT.md#v04r4-final1)

## 2026-12-07｜V0.4R.4-Final 前一版工程收據

R.4 已由玩家在 iPad 自然通關。Final 新增「繼續漫遊」，Chrome Three.js 與 Canvas 各完成 60 秒受控漫遊，當時回歸 1,752 PASS、0 FAIL、1 既有 TODO。玩家後續驗收為 5 項通過、2 項未通過、1 項待測，由 Final.1 接續。 [上一版工程與收據](docs/HD2D_THREEJS_EXPERIMENT.md#v04r4-final)

## 2026-12-07｜V0.4R.4 本機候選，待 iPad 驗收

C 組靈陣地印、罩頂與核心圖佔同格修前上傳約 88%。重用貼圖後，桌機四構築 60 秒的 C 組上傳由 5.092 降至 0.521 MiB/幀，四組共 14,364 幀皆由 GPU 繪製。另補天狐雷與大妖鬼開場預熱、冷啟動與逐幀成本匯出。C 組仍有一個 150.1 ms 開場慢幀，R.4 真機效能待測。[iPad 集中驗收](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) · [修前後數據與驗收收據](docs/HD2D_THREEJS_EXPERIMENT.md#v04r4)

## 2026-12-07｜V0.4R.3-G 四構築 60 秒壓測，待 iPad 驗收

8855 集中 DEV 可切換四組 Lv5，用相同種子、150 隻圍觀怪、512 玉、大妖鬼與石柱連續實戰。單組 JSON 保留逐幀間隔與每秒戰況。在同一分頁完成四組可下載比較摘要。[iPad 壓測入口](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) · [桌機四組收據](scratch/hd2d-v04r/r3g-comparison.json)

## 2026-12-07｜HD-2D V0.4R.3 與 R.3-F 本機修正，待 iPad 複驗

玩家已在 iPad Air M4 Safari 自然通關 R.2，原始診斷已封存。R.3 修正續命燈油提示與尾王地面「町屋用品」；破柱七秒改為 ×1.3，原傷 100 在完整、倒地、站立各扣 20、65、50。固定後期四招 Lv5 場景每輪 40 → 0 次 Canvas 回退，相同 GPU 畫格平均上傳 3.770 → 0.369 MiB，桌機 prepare 中位 3.40 → 1.20 ms。三輪 Chrome CPU 4 倍降速 P99 66.8 → 33.5 ms、1% low 13.83 → 29.85 FPS。現行 1,750 PASS、0 FAIL、1 TODO；世界契約 4/4。真機 FPS、畫面與手感留待玩家驗收。[8855 固定場景](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#late) · [完整工程紀錄與原始收據](docs/HD2D_THREEJS_EXPERIMENT.md#v04r3)

## 2026-12-07｜HD-2D V0.4R.2 本機候選，待玩家驗收

配送／答題藍色結界的 Three.js 離屏裁框已補足外緣薄霧。Chrome 96 個取樣的四邊皆透明，六個對照狀態的 Canvas 結界光效像素一致。 [補修與原倍率截圖](docs/HD2D_THREEJS_EXPERIMENT.md#delivery-ring-clip)

配送頭頂的重複答案已移除。第一關大妖鬼獨立決戰加入續命燈油，初版每瓶回最大燈油 5%。黑狼三波狼嚎使用同一支核准錄音，已驗本機、區網資產及播放事件。Chrome 受控戰鬥平均每幀紋理上傳 0.65 → 0.13 MiB。現行回歸 1,749 PASS、0 FAIL、1 既有 TODO。正式油壺美術與真 iPad Safari 複驗待完成。C4、V0.5 暫緩。 [驗收入口、工程證據與還原包](docs/HD2D_THREEJS_EXPERIMENT.md#v04r2)

## 2026-12-07｜HD-2D V0.4R.1 本機工程完成，待 iPad 複驗

狛犬石將與燈籠法師改用 640×512 原圖的正式格。兩王各 900 幀 AI 軌跡通過。十三招 Lv1／Lv5 共 26 組驗到實際 GPU 像素，四組四招混裝共 600 幀均由 GPU 世界繪製。現行回歸 1,743 通過、0 失敗、1 既有 TODO。玩家下一步在 8855 同格看兩王，並於夜行町自由試玩複驗首次進關、選卡及長局。正式入口使用 Canvas，C4 暫停，發布狀態維持本機。[效能對照、十三招退路與實機入口](docs/HD2D_THREEJS_EXPERIMENT.md#v04r1-retired-handoff)

- **新 Session 交接點。** V0.4R.1 停在本機可驗收狀態，V0.4R.2 待使用者另行提供完整提示詞。沿用同一份本機工作樹。HEAD 為 `352ef7c`，6 個追蹤檔有修改、10 個未追蹤檔，暫存區空白。8855 的本機與區網入口均回應，12 份執行檔符合現行收據。兩份 Astra ZIP 屬 V0.4R 基線，現行 V0.4R.1 overlay 與收據在 Git 忽略的 `scratch/hd2d-v04r/`。[工作樹、服務、還原點與接手順序](docs/HD2D_THREEJS_EXPERIMENT.md#v04r1-retired-handoff)

## 2026-12-07｜HD-2D V0.4R 玩家驗收 7/7 通過，V0.4R1 待接續

**玩家已確認 P0-A～G 七項全數通過。** 另回報狛犬石將、燈籠法師的本體解析度偏低。兩項列入 V0.4R1；玩家驗收的是原七項，新缺失與效能另行追蹤。本輪交接停在文件與收據核對，待額度恢復後由新 Session 接續。 [V0.4R1 交接、還原包與測試入口](docs/HD2D_THREEJS_EXPERIMENT.md#v04r1-retired-handoff)

- **玩家 P0-A～G 已修改、已測。** 固定 Lab 可逐項切換玩家姿勢、妖毬階段、Boss 動作與移動幀、貨物及答案地墊；綜合場景含五種普通敵與 512 玉。修正前後具同狀態圖、原生 Canvas 輪廓對照及 GPU 紋理讀回。四張玩家原圖留在本機。[固定 Lab](http://127.0.0.1:8855/fixed-lab.html) · [同網路 Lab](http://192.168.50.107:8855/fixed-lab.html) · [P0 報告與圖片](docs/HD2D_THREEJS_EXPERIMENT.md#v04r-p0)
- **渲染與退路。** 妖毬五階段的遠處場景像素與建築透明度穩定。兩王各 900 個正式 AI 更新的出入鏡和可見位置均符合模擬。八份正式執行檔符合接手前基線，移除預覽路由已在獨立副本實際還原並核對 SHA。[Boss 動態軌跡](scratch/hd2d-v04r/verify-boss-motion.json) · [像素證據](scratch/hd2d-v04r/fixed-scenes/receipt.json) · [移除演練](scratch/hd2d-v04r/rollback-check.json)
- **已自然跑關。** 封鎖 Three 與 WebGL 的純 Canvas 以實際鍵盤輸入完成第一關，14 單、四王、996.9 秒。V0.4R 兩種配裝各完成 12 單，分別在 673.0、676.0 秒燈油耗盡。妖毬局無技能回退，另一局取得紫藤毒香後沿用 Canvas。[Canvas 通關](scratch/hd2d-v04r/canvas-range.json) · [妖毬局](scratch/hd2d-v04r/ag-live.json) · [混合配裝局](scratch/hd2d-v04r/floor-live.json)
- **效能尚未整體達標。** RTX 4090 上固定 500 敵＋512 玉為 60.0 FPS、P99 16.8 ms。正式更新移動組 P99 33.3～33.4 ms，冷進關最長 200.1 ms，首次妖毬測試視窗最長 66.7 ms。妖毬自然局 1% low 38.9 FPS。桌機玩家目測與真 iPad 效能仍待驗。[效能分項與條件](docs/HD2D_THREEJS_EXPERIMENT.md#桌機效能)
- **已接入。** 8855 從正式夜行町遊戲狀態繪製 X/Z 世界。商店／神社浮雕、燈光、方向陰影與世界霧沿用 V0.3。右上可同局切換 Canvas。正式入口預設仍為 Canvas。
- **後續驗收。** 獨立審查、兩王清晰度複驗及真 iPad 正式長局仍待完成。C4、V0.5 暫停。 [桌機 8855](http://127.0.0.1:8855/) · [iPad 同區網 8855](http://192.168.50.107:8855/) · [實驗報告](docs/HD2D_THREEJS_EXPERIMENT.md#v04r-p0)

## 2026-12-07｜HD-2D V0.4 獨立審查・玩家桌機驗收未通過

- 同狀態重現答案墊、普通砸地、風穴蓋過玩家。受控移動時 V0.4 P99 為 50 ms，首次跑步與攻擊 atlas 上傳各佔 50.1／42.1 ms。建議以 V0.3 空間場景實作統一世界繪序。夜行町隔離原型有截圖與效能收據，真 iPad 正式長局待驗。正式預設 Canvas，C4 與 V0.5 暫停。[審查與 Sol 工程提示詞](docs/HD2D_V04_ASTRA_ARCHITECTURE_AUDIT.md)

## 2026-12-07｜HD-2D V0.4／A2 夜行町正式狀態接入（待玩家驗收）

- **已開放本機 DEV。** [桌機 8854](http://127.0.0.1:8854/) · [iPad 同區網 8854](http://192.168.50.107:8854/)。以「開發選關 → 夜行町 → 直接進關」試玩，右上可同局切換 Canvas／Three.js。正式遊戲模擬、輸入、配送、題目與存檔流程沿用。A2 隔離存檔，正式入口預設 Canvas，C4 暫停，未提交、推送或部署。
- **已接入。** 正式地圖、攝影機、碰撞、角色、敵人與靈玉由唯讀快照輸出批次繪製。取貨、結界、作答、選卡與 HUD 沿用現有介面。局部 Canvas 特效與 GPU 角色的遮蔽差異、十三招完整 HD-2D、大妖鬼完整演出均列於 V0.5 缺失。淡霧四級獨立，現役版已移除螢幕紙紋。
- **已測。** 固定種子三條渲染路徑在三個檢查點的戰鬥狀態一致，繪製耗用 gameplay RNG 共 0。正式取貨、答題、配送成功且只寫 A2 journal。Chrome 模擬觸控／手把已驗。桌機 149→144 敵＋512 玉的 GPU 結束幀為 2 calls／1,171 實例，世界繪製 P50 為 Canvas 4.1 → Three.js 1.5 ms。連跑 60 秒無自發 context loss，通過強制 context loss 後同局續跑、重新接回與資源釋放。 [實驗報告](docs/HD2D_THREEJS_EXPERIMENT.md) · [行為收據](scratch/hd2d-lab/a2-check.json) · [效能收據](scratch/hd2d-lab/a2-performance.json)
- **完整回歸。** 1,743 PASS／0 FAIL／1 既有 TODO。普通 8849 從主選單走旅路進夜行町，維持 Canvas。8851–8854 入口與 8853 和紙歷史版已驗。 [回歸](scratch/hd2d-lab/a2-current.log) · [入口收據](scratch/hd2d-lab/a2-entry-compat.json)
- **真機待驗。** iPad Air M4 Safari 的長局目標至少 45 FPS、理想 55–60 FPS。實體手把與自然正式戰鬥長局留待玩家驗收。

## 2026-12-06｜HD-2D V0.3／E1 玩家驗收結案

- **iPad Air M4 Safari 實機全通過。** 100／200／300 敵＋0 玉與 200／300／500 敵＋512 玉全為 60 FPS。玩家回報最高畫質也不掉幀。遮蔽／墨線、靈玉、霧氣、紙紋辨識、左右 6°、Boss／技能特效通過。正式戰鬥長局待驗。
- **美術決議。** 取消現役 HD-2D 的螢幕空間和紙覆層及設定，保留原畫內建紙質。霧氣預設淡，獨立四級。 [V0.3 和紙歷史版](http://127.0.0.1:8853/history/washi)

- **獨立 DEV。** [桌機 8853](http://127.0.0.1:8853/) · [iPad 同區網 8853](http://192.168.50.107:8853/) · [V0.2](http://127.0.0.1:8852/) · [V0.1](http://127.0.0.1:8851/)。教室正式版基準 `352ef7c`，這輪僅改獨立 Lab 與文件。C4 雨夜港町暫停，未提交、推送或部署。
- **已修改。** 普通敵人以保序 GPU 實例繪製，預設沿用原圖取樣，圖集保留為候選。接地陰影和 512 顆靈玉各有批次與原路徑。可重放靈玉散落／吸附、Boss、妖刀、風穴、妖毬。新增獨立霧氣與紙紋存偏好、左右 6° 浮雕候選、15° 診斷、三畫質與 JSON。
- **桌機已測。** Chrome 158／RTX 4090，24 組受控 A/B。200／300／500 敵＋512 靈玉 draw calls 分別 `1,013 → 69`、`1,270 → 70`、`1,756 → 70`。原圖批次五組同幀最大畫面差比例約 0.001%（RGB 任一通道差 >8／255）。正面浮雕逐像素相同。區網入口由 Windows 透過實際 LAN 位址驗證。 [實驗報告](docs/HD2D_THREEJS_EXPERIMENT.md) · [效能收據](scratch/hd2d-lab/e1-matrix.json) · [畫面收據](scratch/hd2d-lab/e1-visual.json)
- **穩定性。** 500 敵＋512 靈玉＋Boss 連跑約 180 秒，平均約 60 FPS，無自發 context loss。Chrome 模擬一次 WebGL 中斷後，Canvas 備援與 WebGL 復原通過。20 分鐘長測未執行。
- **接續 A2。** 玩家已授權在隔離 DEV 接入第一關的正式遊戲狀態。

## 2026-12-06｜HD2D-B2／C2 V0.2 玩家驗收

- **玩家驗收。** V0.1 桌機五項全通過。V0.2 建築立體感、分層墨霧、濃霧下戰鬥辨識度、整體水墨光影及 iPad Safari 流暢度通過，左右側視角需修改。玩家偏好淡霧，現有紙紋開關差異不明顯。
- **iPad Air M4 Safari 實機回饋。** 200 敵約 52 FPS，300 敵約 35 FPS。品質、DPR、量測時長未完整記錄。
- [桌機 V0.2](http://127.0.0.1:8852/) · [iPad 區網](http://192.168.50.107:8852/) · [V0.1 比較](http://127.0.0.1:8851/)。獨立實驗，未覆蓋正式美術或 runtime，未提交／推送／部署。
- 原畫建築浮雕網格：3 棟、各 42 頂點，深度 163.6–210.9 世界單位；可回切平面建築。三層世界座標薄霧（Low 兩層），淡／標準／濃，玩家與 Boss 周圍減霧，原霧可比較；攝影機左右各 15° 檢視。仍非完整封閉式 3D 建築。
- Chrome 煙霧測試通過，無 console／page error；五組候選約 52.5–60 FPS，100 敵短測約 60 FPS，306 draw calls；WASD 右移約 80.45 單位，1194×669 viewport Low 兩層霧，Canvas 切換正常。頭less 短測非 iPad 或正式戰鬥基準。收據與截圖：`scratch/hd2d-lab/b2-smoke.cjs` 及同目錄測試輸出。
- 接續獨立 V0.3／E1，先做批次渲染與靈玉壓測，再調整霧、紙紋與側視角。A2 正式狀態適配留待後續授權。景深尚未實作，C4 維持暫停。

## 2026-12-06｜C3-B6 發布完成；HD-2D Three.js V0.1 獨立原型

- 正式版 commit `352ef7c` 已推送，GitHub Pages 建置完成，正式頁 HTTP 200 且含新版 Build；核准素材雜湊一致。發布前修正大妖鬼正式網域音效門禁，聚焦 41/41。實體 iPad、手把與完整自然跑關仍待玩家驗收。C4 雨夜港町暫停。
- [桌機 HD-2D Lab](http://127.0.0.1:8851/) · [同區網 iPad](http://192.168.50.107:8851/)（待真機確認）。獨立 Three.js 0.187.0 原型，合成場景、tilt=.60、A/B/C、三畫質、原畫/光影、WASD/衝刺、Canvas 參考與代表性演出。正式 runtime 未修改，原型未發布。
- Chrome 158 short smoke：50/100/200/300/500 敵人平均約 60.0/60.0/60.0/59.2/58.4 FPS；500 敵人 P99 50.1 ms，calls 1316。不是正式戰鬥或 iPad 數據。V0.1 玩家桌機五項美術／演出 5/5 通過；B、C 都獲認可，C 霧氣更有立體感。iPad Safari 尚待實測。尚未完成景深、完整 3D 建築、正式狀態接入、512 靈玉 instancing 及 20 分鐘長測。
- [實驗報告](docs/HD2D_THREEJS_EXPERIMENT.md) · [短測 JSON](scratch/hd2d-lab/short-test.json)。下一輪先驗收 A/B/C 美術方向，再決定唯讀正式狀態適配及 3D 美術需求，禁止未驗收取代 Canvas 2D。

## 2026-12-06｜C3-B6 第一關大妖鬼核心戰鬥結案

**玩家核准，工程結案。** C3-B5.2 實機 5/5 通過，核准十三招正式技能池、Boss Lab 自由配置、技能／變異／被動、直達／重開及石柱完整時 80% 減傷。C3-B6 已完成玩家指定的破柱後 50% 減傷調整。2026-12-06 玩家已授權本輪正式發布。實體 iPad、手把及完整自然跑關仍待玩家驗收；發布不代表以上實測已完成。

| 本機入口 | 用途 |
| --- | --- |
| [最終 Boss Lab](http://127.0.0.1:8849/?dev=1&bossLab=configure) | Build `20261206-c3b6-1`。第一關第四波預設完整 80%／破柱 50%，可自訂完整時 50%／80%／90%。 |
| [正式自然跑關](http://127.0.0.1:8849/) · [隔離存檔自然跑關](http://127.0.0.1:8849/?dev=1&oniTest=run) | 從 0:00 開始，正式入口沿用學生存檔。 |

| 石柱／尾王狀態 | 總減傷 | 傷害倍率 | 原傷 100 實扣 HP |
| --- | ---: | ---: | ---: |
| 完整，0.3%／秒回血 | 80% | ×1 | 20 |
| 第三次有效重擊後七秒，停止回血 | 50% | ×2 | 100 |
| 復起後直至擊殺，持續停止回血 | 50% | ×1 | 50 |

- **Chrome 已測。** 無參數正式入口從首頁進夜行町，再由測試將時鐘推至第四波。Boss Lab 從配置頁開戰。兩次都實際答封印題、由 Boss 第三擊破柱、等完整破防自然結束。兩路的 HUD、字型、HP 差值一致。Boss Lab 仍與學生存檔隔離。十三招在三狀態共 901 筆命中，另驗固定傷害與添油被動。 [正式入口](scratch/balance-round2/c3b6-chrome-official.json) · [Boss Lab](scratch/balance-round2/c3b6-chrome-lab.json) · [十三招傷害](scratch/balance-round2/c3b6-armor-sources.json) · [月星楷字形](scratch/balance-round2/c3b6-font-coverage.json)
- **已跑回歸。** 聚焦 292/292，完整現行 1,741 PASS／0 FAIL／1 既有 TODO。正式暈眩、倒地與復起、其他招式及技能的數值沿用原驗收。 [聚焦](scratch/balance-round2/c3b6-focused.log) · [完整現行](scratch/balance-round2/c3b6-current.log) · [設計總綱](docs/GAME_DESIGN_MASTER.md#c3-b6-第一關大妖鬼最終規格與結案)
- **發布交接。** 基準 `97c6483`，工作樹 40 個已追蹤檔修改、42 個未追蹤檔、0 暫存。待發布清單列出六個 B6 runtime 檔、前輪共用相依及正式資產，附現有工作樹檔案和資產雜湊。原工作樹包含前輪未提交更動；發布審查逐檔核對 82 筆，核准資產雜湊一致，正式 runtime 相依完整。發布前修正正式網域大妖鬼專屬音效門禁，現行回歸 1,741 PASS／0 FAIL／1 既有 TODO；新增音效及公開版聚焦 41/41 通過。DEV 預覽與本機產物不納入正式發布。 [工作樹與待部署檔案清單](scratch/balance-round2/c3b6-release-inventory.json)
- **下一階段（玩家改訂）：** C4 雨夜港町 Boss 改造暫停。正式發布 C3-B6 後，以已發布版本為基準，另立本機水墨 HD-2D Three.js 原型。保持正式 Canvas 2D、玩法和學生存檔不變；原型未驗收不得發布。

## 2026-12-06｜C3-B5.2 正式入口排查與通用 Boss Lab，DEV 8849

| 入口 | 用途 |
| --- | --- |
| [Boss Lab](http://127.0.0.1:8849/?dev=1&bossLab=configure) | 從配置直接進八關任一 Boss 波次，支援重開、改護甲、三連／五連／破柱快測。 |
| [正式自然跑關](http://127.0.0.1:8849/) · [隔離存檔自然跑關](http://127.0.0.1:8849/?dev=1&oniTest=run) | 正式規則，從 0:00 開始。隔離入口右上可看 Build、技能池、模式及實際減傷，並下載抽卡紀錄。 |
| [減傷 50%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=50) · [減傷 80%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=80) · [減傷 90%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=90) | 同一尾王與靈針／靈陣／符咒構築。進旅路再進夜行町也套用同一比較模式。 |

- **執行版本。** 8849 為 Node PID 72064，程序工作目錄為 `I:\Projects\yokai-delivery`。8844–8850 的七份 `game.js` 皆與同一工作樹一致，回應 `no-store`。Chrome 冷、熱載入時 HTML、腳本及字型皆與磁碟相符，Service Worker 處理字型媒體。現行 8849 未重現舊「−50%」字串。已重現兩個入口缺口。附加參數會讓比較被整段拒絕並回到預設護甲；從主選單經旅路啟動也曾繞過直達配置。現行保留已知展示與追蹤參數，讓比較模式從共用開始流程套用，無效組合有明示。玩家當時頁面載入的版本未取得。 [程序與工作目錄](scratch/balance-round2/c3b52-server-roots.json) · [修正前](scratch/balance-round2/c3b52-p0-before.json) · [快取和版本](scratch/balance-round2/c3b52-cache-ui.json)
- **抽卡根因與頻率。** 舊 DEV 解鎖分支在僅完成夜行町時可精確重現「新七招只出紫藤毒香」的候選組合。一般本機 DEV 即使帶展示或追蹤參數也用正式池，明示的歷史玩法實驗仍保留舊規則。無參數正式入口及隔離自然跑關都抽到全十三招。走原 XP 升級、選卡與重抽流程，共 41,472 組正常發卡及 2,304 次重抽。每條路徑 384 種子，同一種子保留一空槽和一般選卡各走到 Lv19。各招首抽及保留一槽頻率見總綱，技能權重沿用原值。 [頻率與逐級統計](scratch/balance-round2/c3b52-draft-frequency.json) · [規格與頻率表](docs/GAME_DESIGN_MASTER.md#c3-b52-通用-boss-lab-與實際版本)
- **實際扣血。** Chrome 原入口用鍵盤進關、走近並答封印題。三候選的實際畫布提示與 HP 命中相符。50% 原傷 8.2944 → 扣 4.1472，80% 原傷 9.0000 → 扣 1.8000，90% 原傷 2.4000 → 扣 0.2400。減傷後仍有傷害，從 2% 初始血量的 Lab 配置確認 80% 保柱可擊殺，並核對完整傷害摘要。三種比例保留為候選，正式預設 50%。 [原入口 Canvas／HP](scratch/balance-round2/c3b52-p0-live.json) · [保柱擊殺摘要](scratch/balance-round2/c3b52-lab-finished.json)
- **Boss Lab。** 配置讀取現行技能、被動、變異和精進規則。戰鬥共用原 Boss 生成、AI、碰撞、傷害及繪製。已驗八關 32 波次、JSON 匯入／匯出、四槽限制、配置重開和保存、護甲與階段快測、戰鬥摘要及學生存檔隔離。聚焦 291/291，完整現行 1,740 PASS／0 FAIL／1 既有 TODO。自然手感待玩家驗收。未提交、推送或部署。 [32 波入口](scratch/balance-round2/c3b52-stage-smoke.json) · [配置及重開](scratch/balance-round2/c3b52-lab.json) · [抽卡診斷下載收據](scratch/balance-round2/c3b52-draft-ui.json) · [聚焦](scratch/balance-round2/c3b52-focused.log) · [完整現行](scratch/balance-round2/c3b52-current.log)

## 2026-12-06｜C3-B5.1 正式抽卡與尾王石柱平衡

**玩家自然跑關 85 分。** 回報新七招未出卡，以及靈針＋靈陣＋符咒可保柱輕鬆擊殺尾王。其餘七項發布前驗收均為未測試。第二關改造、部署暫停。

| 本機試玩 | 內容 |
| --- | --- |
| [正式自然跑關](http://127.0.0.1:8849/) · [隔離存檔完整跑關](http://127.0.0.1:8849/?dev=1&oniTest=run) | 從 0:00 開始，十三招依權重隨機發卡。 |
| [A 減傷 50%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=50) · [B 減傷 80%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=80) · [C 減傷 90%](http://127.0.0.1:8849/?dev=1&oniTest=boss&oniArmor=90) | 同一全血尾王、原封印題、靈針／靈陣／符咒 Lv5，隔離 DEV 存檔。 |
| [護甲 HUD 樣張](http://127.0.0.1:8849/c3b5-hud) | 比較三個即時減傷提示和原月星楷字型。 |

- **已修改。** 裸 `?dev=1` 的清空存檔曾走舊技能解鎖，只剩六招。正式無參數入口原有十三招，隔離尾王跑關原有十三招資格但仍走舊發卡保底。現共用標準技能池及加權發卡，式神載入依標準技能池開放。搭配原有四槽、變異、重抽和精進規則。
- **已測試。** Chrome 正式入口的新舊存檔皆自然抽齊十三招、各升到 Lv5、實際命中與成交每招兩張變異。八關皆抽齊首輪樣本，新舊存檔均驗至 Lv1000，逐級三張不同有效卡。聚焦 290 PASS／0 FAIL，完整現行 1,739 PASS／0 FAIL／1 既有 TODO。 [工程報告](scratch/balance-round2/c3b51-report.md) · [聚焦](scratch/balance-round2/c3b51-focused.log) · [完整現行](scratch/balance-round2/c3b51-current.log)
- **建議 B（80%），正式入口暫用 50%。** 七套構築共 168 場。回報構築 Lv5 保柱在 B 為 70.4–71.5 秒，誘導第三擊 17.3 秒，總擊殺 22.8 秒。C 在同一比較中沒有 Lv5 保柱擊殺。石柱回血、三擊、七秒 ×2 和尾王招式沿用，本輪候選待玩家驗收。未提交、推送或部署。 [逐場戰鬥](scratch/balance-round2/c3b51-balance.json)

## 2026-12-06｜C3-B5 夜行町尾王本機正式整併

**本機預設已整併。** C3-B3 的 12/12 核准動畫與 D3 圍觀、C3-B4 智慧追擊與雷達已進入夜行町第四波預設。解封後獨立決戰並停止派新單，保留 210 追擊、兩招狼牙普攻、三招特殊攻擊、三連／五連重砸、柱破防、雙角色鏡頭及小怪波及掉落。第二關 Boss 改造留待第一關最終驗收。

| 本機試玩 | 內容 |
| --- | --- |
| [完整自然跑關](http://127.0.0.1:8849/?dev=1&oniTest=run) | 正式規則，從 0:00 開始，隔離 DEV 存檔。 |
| [尾王直達](http://127.0.0.1:8849/?dev=1&oniTest=boss) | 全血第四波，照常解封，左下可重置或切換快測。 |
| [繞屋快測](http://127.0.0.1:8849/?dev=1&oniTest=chase) · [雷達破柱快測](http://127.0.0.1:8849/?dev=1&oniTest=pillar) | 分別從房屋兩側及石柱受擊 2/3 開始。 |
| [字型與 HUD](http://127.0.0.1:8849/c3b5-hud) | 必殺、普攻、階段、石柱、反擊、雷達與封印文案。 |
| [iPad／手把區網尾王](http://192.168.50.107:8850/?dev=1&oniTest=boss) · [區網完整跑關](http://192.168.50.107:8850/?dev=1&oniTest=run) | 同一區網使用。左下可切換完整跑關、尾王與兩項快測。 |

- **字型與石柱。** 本機顏楷子集的缺字包括「墜」「劈」。夜行町 Boss HUD 改用單一月星楷字型，44 筆固定樣張與題庫選詞均通過 cmap 覆蓋檢查。護甲顯示「妖力護甲・減傷 50%・回血中」，「石柱受擊 1/3」表示三擊中已受一擊。50% 減傷、每秒 0.3% 回血、三擊破柱與七秒 ×2 沿用。 [字型覆蓋](scratch/balance-round2/c3b5-font-coverage.json)
- **封印音訊。** 共用建題原先會在近身時執行生詞教讀。現以既有熟練盒第 3 格判定聽辨題資格，播放一筆錄音並在播畢開放選詞義。錯答仍走原反噬，答對後才朗讀與顯示翻譯。缺音、播放失敗或中途離開時回到讀圖。Chrome 逐一驗證八關 32 波推送順序，另讓第一關四波與雨港一波實播 MP3。 [音訊驗證收據](scratch/balance-round2/c3b5-quiz-audio.json)
- **舊版清理。** 現役選單已移除 A/B/C、R1～R4.1 與 D1/D2 舊入口。破城、街牆與舊三拍只由隔離的歷史測試使用。已封存 15 份由正式資產取代的 DEV 副本及 2 份來源 WAV，保留 SHA256、核准母帶及歷史瀏覽器工具。京都共用牆、通用備援圖及其他關卡素材仍供原有呼叫端使用。 [清理清冊](scratch/balance-round2/c3b5-cleanup.json) · [正式素材清冊](assets/img/stages/night-town/boss-finale-manifest.json)
- **已測試。** 聚焦 175/175，完整現行 1,737 PASS／0 FAIL／1 既有 TODO。Chrome 實跑三連、五連、破柱、橫掃及直劈，另驗證窄通道繞行、雷達破壞與重開，以及區網畫面與模擬手把。自然全關操作、實體 iPad／手把由玩家驗收。未提交、推送或部署。 [聚焦](scratch/balance-round2/c3b5-focused.log) · [完整現行](scratch/balance-round2/c3b5-current.log) · [尾王 Chrome 收據](scratch/balance-round2/c3b5-chrome.json)

## 2026-12-06｜C3-B4 夜行町尾王繞屋與石柱雷達

**已鎖定 C3-B3 玩家驗收 12/12。** 正式核准疲憊收勢與喘氣、破防倒地與復起、狼牙橫掃及狼牙直劈，以及新舊動作造型一致性、流暢度和 D3 百鬼圍觀距離、數量、補充速度。以 `oniB3=all&oniRefill=3` 保留核准版供比較。 [遊戲設計主規格](docs/GAME_DESIGN_MASTER.md#c3-b3-大妖鬼四組動作與-d3-已核准)

| DEV 入口 | 操作 |
| --- | --- |
| [B4 集中試玩](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all&oniB4=all) | 按「開始／重置 Boss」，答題解封。全血開戰，兩項改動一起開啟。 |
| [繞屋快測](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all&oniB4=chase) | 解封後從現役房屋兩側開始，可站定觀察或沿屋移動。 |
| [雷達破柱快測](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all&oniB4=radar&oniPhase=2&oniPillarQuick=1) | 解封後從第二階段與石柱 2/3 開始。拉開觀察邊緣指向，再誘導一次重擊。 |
| [區網 iPad／手把試玩](http://192.168.50.107:8848/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all&oniB4=all) | 同一區網使用。左下「尾王候選與階段入口」可切換兩項快測。 |

**已修改。** 尋路只接到夜行町尾王普通追擊。採既有地形資料、移動碰撞半徑 16 與逐段掃掠，直路沿用速度 210 及普攻停止距離 78。遇阻搜尋附近障礙角點，保留有效的下一個角點，重算最短間隔 0.42 秒。金色雷達石柱沿用現役石柱點陣、原雷達投影及破壞狀態，超距附方向箭頭。玩家後續確認兩項整體行為正常，納入 C3-B5。

**已測試。** 聚焦 146/146，完整現行 1,728 PASS／0 FAIL／1 既有 TODO。Chrome 158 固定種子 1206，現役房屋兩側的 B4 與 B3 起始距離皆為 236，結束為 78 與 183.5。另以牆角、多棟建築、窄通道與持續移動的受控地形驗證，逐幀碰撞皆通過，位移最多每 1/60 秒 3.5 單位。雷達已測近、中、四向超距、破壞當幀、重開、標記共存、三種雷達樣式、四種遊戲畫面尺寸及模擬手把。區網素材門禁已驗證。B4 自然手感、實體 iPad 與實體手把待玩家驗收。未提交、推送或部署。 [Chrome 數據](scratch/balance-round2/c3b4-chrome.json) · [平板畫面](scratch/balance-round2/c3b4-radar-1180.png) · [聚焦](scratch/balance-round2/c3b4-focused.log) · [完整現行](scratch/balance-round2/c3b4-current.log)

**Chrome 戰鬥複驗。** B4 集中入口的三連與五連每擊均實際落地，疲憊 67／67 幀。誘導第三擊破柱後，倒地與復起 124 幀維持 ×2，橫掃與直劈各 51 幀覆蓋預警、有效與收招。 [三連](scratch/balance-round2/c3b4-b4-exhaust-three-1170-1206.json) · [五連](scratch/balance-round2/c3b4-b4-exhaust-1170-1206.json) · [破柱](scratch/balance-round2/c3b4-b4-down-1170-1206.json) · [橫掃](scratch/balance-round2/c3b4-b4-sweep-1170-1206.json) · [直劈](scratch/balance-round2/c3b4-b4-cleave-1170-1206.json)

**結案後整併盤點。** 可先固定 B3／D3 加上驗收後的 B4 設定，明確遷移核准圖集與索引。再逐一核對 R2、R3、R4、R4.1、D1／D2 與舊動畫開關的呼叫端及測試用途。舊候選圖按清冊與 SHA256 封存，待正式回歸通過後收斂 DEV 入口。本輪只有盤點。

## 2026-12-06｜C3-B3 大妖鬼玩家驗收 12/12，DEV 8847

已整合疲憊、破防倒地、橫掃及直劈。角色參考直接取自現役站姿、跑步、跳砸、旋轉及衝刺圖集的實際畫格。沿用既有跳砸的 ImageGen、去背、局部變形補間、腳點校準及 WebP 圖集流程。R4.1 留下的 `oni-idle.png` 和 `slam-03.png` 經核對為舊版素材。 [新舊動作造型並排](art/stage1-night-town/boss-motion/c3b3/live-and-c3b3-comparison.png) · [生成紀錄、現役取樣和獨立動畫](docs/GAME_DESIGN_MASTER.md#c3-b3-大妖鬼四組動作與-d3-已核准)

| 本機入口 | 試玩內容 |
| --- | --- |
| [B3 全動作](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=all) | 全血起戰，四組新動作一起啟用，使用 R4.1 D3。 |
| [A 疲憊收勢](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=exhaust&oniPhase=3) | 完成五連後，觀察 2.5 秒內跪下、喘息及復起。 |
| [B 破柱倒地](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=down&oniPhase=2&oniPillarQuick=1) | 石柱已有兩擊，誘導重擊破柱，觀察七秒側倒、喘息及復起。 |
| [C 狼牙橫掃](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=sweep) | 近身引出第一招橫掃。 |
| [D 狼牙直劈](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3&oniB3=cleave) | 近身引出第一招直劈。 |
| [R4.1 D3 原版](http://127.0.0.1:8847/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3) | 原戰鬥、原動作及相同圍觀密度。 |

**已在 Chrome 測試。** 使用真實出招與畫布 RGB 像素讀取。三連後疲憊 65/65 幀，五連後 66/66 幀，第三擊破柱後 120/120 幀且全段 ×2，橫掃 47/47 幀，直劈 51/51 幀。普攻快測停用玩家武器以隔離畫布像素；重疊屋面沿用虛弱時的淡出方式。集中入口的四份圖集皆載入成功，R4.1 原版維持原圖集。 [三連](scratch/balance-round2/c3b3-b3-exhaust-three-1170-1206.json) · [五連](scratch/balance-round2/c3b3-b3-exhaust-1170-1206.json) · [破柱](scratch/balance-round2/c3b3-b3-down-1170-1206.json) · [橫掃](scratch/balance-round2/c3b3-b3-sweep-1170-1206.json) · [直劈](scratch/balance-round2/c3b3-b3-cleave-1170-1206.json) · [入口隔離](scratch/balance-round2/c3b3-entry-check.json)

**B3 工程基準。** 聚焦 137/137（包括尾王、C3-A 相鄰簽名、隔離和索敵），完整現行 1,719 PASS／0 FAIL／1 既有 TODO。 [聚焦](scratch/balance-round2/c3b3-focused.log) · [完整現行](scratch/balance-round2/c3b3-current.log)

## 2026-12-06｜C3-B2-R4.1 百鬼圍觀收尾與正式動作母帶，DEV 8846

**R4 人驗 5/6 通過。** 五連後 Boss 可見、鏡頭自然、小妖避開玩家、補怪與圍觀氛圍的方向已核准。R4.1 把 Boss 理想距離擴為 480–780、玩家避讓距離擴為 270–420。個別延遲、原速、地形避讓及尾王戰鬥參數沿用。補充安全上限由原普通難度的 80 調為此決戰限定 160 個總實體，保留慢幀延後。常規出怪與其他關卡仍用原難度設定。 [R4.1 規格](docs/GAME_DESIGN_MASTER.md#c3-b2-r41-百鬼圍觀收尾與大妖鬼正式動畫)

| 入口 | 用途 |
| --- | --- |
| [R4 原版／D1](http://127.0.0.1:8846/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniRefill=1) | 原距離及補怪速度。 |
| [R4.1 基準／D2](http://127.0.0.1:8846/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=2) | 2–4 秒間隔，每批 1–3 隻。 |
| [R4.1 快補／D3](http://127.0.0.1:8846/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniRefill=3) | 增加一批補兩至三隻的機率，2.2–3 秒間隔。 |
| [疲憊動畫整合入口](http://127.0.0.1:8846/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniPhase=3&oniRecoveryArt=1) · [倒地動畫整合入口](http://127.0.0.1:8846/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniR41=1&oniPhase=2&oniPillarQuick=1&oniRecoveryArt=1) | 五連後疲憊或第三次柱擊倒地。暫用現有畫面，待指定 WebP 圖集。 |

**定點六分鐘及十分鐘壓測。** 同一種子 1206、32 隻起始小妖、1170×720 Chrome。下列定點數量與距離中位數在兩時點一致。距離從 Boss 腳點或玩家座標計算，畫面數量以視野內的怪物座標計。

| 模式 | 首分鐘補入／達上限 | Boss 900 內／畫面內 | 實際距 Boss／距玩家中位數 | 峰值／FPS／p95 |
| --- | ---: | ---: | ---: | ---: |
| R4 D1 | 20／183.4 秒 | 79／67 | 430.8／409.1 | 80／60.0／16.7–16.8 ms |
| R4.1 D2 | 30／342.6 秒 | 159／79 | 636.1／587.0 | 160／60.0／16.7–16.8 ms |
| R4.1 D3 | 47／291.8 秒 | 159／85 | 637.1／594.8 | 160／60.0／16.7–16.8 ms |

**移動誘敵測試。** 保持相同基本移速與固定走位，讓尾王實際出招，關閉玩家武器以辨識波及來源。D2、D3 六分鐘均由尾王擊殺 13 隻；十分鐘分別擊殺 15、17 隻，掉落 30、34 XP，實拾 24、22 XP。D3 六分鐘已有 159 隻在 Boss 900 單位內，D2 為 153 隻。定點有效圍觀數約兩倍，鏡頭同時可見量約 1.18–1.27 倍。受控規格下推薦優先試 D3，保留 D2 作為基準。 [壓測數據](scratch/balance-round2/c3b2r41-stress.json) · [R4.1 D3 定點畫面](scratch/balance-round2/c3b2r41-d3-360s.png)

**素材準備。** 已定位現役角色參考和跳砸最後一格，交付兩個完整 Gemini 提示詞、原始 MP4 存放路徑、抽幀去背及腳點合約。兩支正式母帶尚未取得。整合入口只在明確選擇時請求兩份 DEV 圖集，逐格查 alpha；缺圖或有透明空格便使用現有暫代姿勢。 [參考、提示詞與檔名](docs/GAME_DESIGN_MASTER.md#gemini-上傳參考圖片)

**已測試。** 聚焦 119/119，完整回歸 1,718 PASS／0 FAIL／1 既有 TODO。Chrome 原頁完整五連後 64/64 幀有 Boss 像素，第三次柱擊後七秒 ×2 期間 120/120 幀有 Boss 像素。兩份圖集尚缺，整合入口收到 204 並正確回落，另以測試圖集驗證最後一格透明會拒絕載入。第一輪擴距測試在原誘敵路線未命中；R4.1 改用接地位置反應並在兩版都用相同的較廣誘敵路線重跑，實際波及和靈玉拾取通過。正式動畫、實機效能與自然圍觀密度尚待玩家驗收。本輪未提交、推送或部署。 [五連原頁](scratch/balance-round2/c3b2r41-r41-phase3-retreat-1170-1206.json) · [破柱原頁](scratch/balance-round2/c3b2r41-r41-phase2-pillar-1170-1206.json) · [聚焦](scratch/balance-round2/c3b2r41-focused.log) · [完整回歸](scratch/balance-round2/c3b2r41-current.log)

## 2026-12-06｜C3-B2-R4 動作修復與百鬼雙向避讓，DEV 8845

**R3 人驗回報為 8 項通過、3 項需修改。** 已具名核准三連重砸及波及傷害、擊退、擊殺掉落、拾取經驗。其餘三項通過的名稱未隨回饋提供。五連反擊消失、破柱倒地演出與圍觀行為仍待 R4 玩家複驗。波及機制已鎖定。 [R4 設計與動畫製作規格](docs/GAME_DESIGN_MASTER.md#c3-b2-r4-動作修復與百鬼雙向避讓隔離-dev)

| 尾王入口 | 操作 |
| --- | --- |
| [R3 原版](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR3=1) | 答對封印，由全血開始。 |
| [R4 尾王直達／D1](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniRefill=1) | 預設候選。每 3–5 秒補 1–2 隻。 |
| [R4 尾王直達／D2](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniRefill=2) | 比較每 2–4 秒補 1–3 隻。 |
| [R4 五連快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniPhase=3) | 答對後開五連，最後一拍閃開後可持續撤退或貼近反擊。 |
| [R4 破柱快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR4=1&oniPhase=2&oniPillarQuick=1) | 答對後石柱已有兩擊，誘下一次實際落地擊破。正式倒地動畫待母帶。 |

**五連消失根因。** R3 原頁實際五拍落地後，撤離令鏡頭把 Boss 帶出畫布。可見問題出在取景，即使該幀的收招圖格有效。R4 用原 Boss 實體與畫格同時取景兩個角色，保留 2.5 秒與七秒 ×2，重疊屋面只在虛弱期間降低遮擋。 [R3 實際畫布重現](scratch/balance-round2/c3b2r4-r3-phase3-retreat-1170-1206.json) · [R4 畫面](scratch/balance-round2/c3b2r4-r4-phase3-retreat-1170-1206.png)

**動畫交付。** 兩組獨立的 Gemini 提示詞、連續抽幀規格、圖集與按戰鬥狀態計時的接線已備妥。正式疲憊與倒地母帶尚缺，等待玩家選片後再加工；本機目前顯示既有收招姿勢及破防暫代姿勢。

**已測試。** 聚焦 116/116。完整現行回歸 1,715 PASS／0 FAIL／1 既有 TODO。Chrome 原頁使用遊戲鍵盤事件與原幀迴圈走完整連砸，從最終畫布驗證 Boss 圖像像素。1170×720 三連 64 幀、五連撤離 63 幀、五連貼近反擊 64 幀均有可見像素；反擊時實際妖刀命中也保留畫面。破柱逐幀 123 幀，完整走完七秒 ×2。 [R4 三連](scratch/balance-round2/c3b2r4-r4-phase2-retreat-1170-1206.json) · [R4 五連撤離](scratch/balance-round2/c3b2r4-r4-phase3-retreat-1170-1206.json) · [R4 反擊受傷](scratch/balance-round2/c3b2r4-r4-phase3-approach-1170-1206.json) · [R4 破柱](scratch/balance-round2/c3b2r4-r4-phase2-pillar-1170-1206.json) · [聚焦](scratch/balance-round2/c3b2r4-focused.log) · [完整回歸](scratch/balance-round2/c3b2r4-current.log)

**壓測。** 使用相同種子 1206、32 隻起始小妖及 1170×720 Chrome。定點不殺的累積測試兩版都限在 80 個實體，D1 首分鐘補 20 隻、183.4 秒達上限，D2 補 27 隻、134.1 秒達上限。達上限後，六與十分鐘都保留 79 隻小怪及尾王；畫面實際範圍內分別約 67／64 隻。定點兩版均 60 FPS、p95 16.7–16.8 ms。下表另用等速固定路徑誘敵，保留實際尾王攻擊、靈玉及拾取。每次效能取樣 120 個 Chrome rAF 間隔。 [壓測原始數據](scratch/balance-round2/c3b2r4-stress.json) · [D1 畫面](scratch/balance-round2/c3b2r4-d1-360s.png) · [D2 畫面](scratch/balance-round2/c3b2r4-d2-360s.png)

| 補怪／誘敵時間 | 峰值實體／當下可見小妖 | 累計靈玉／地面剩餘 | 掉落 XP／實拾 XP | 平均 FPS／p95 |
| --- | ---: | ---: | ---: | ---: |
| D1／6 分鐘 | 79／66 | 38／31 | 76／14 | 59.5／16.8 ms |
| D2／6 分鐘 | 80／67 | 42／31 | 84／22 | 59.5／16.8 ms |
| D1／10 分鐘 | 80／68 | 41／34 | 82／14 | 60.0／16.8 ms |
| D2／10 分鐘 | 80／71 | 43／32 | 86／22 | 60.0／16.8 ms |

D1 先作預設，保留 D2 切換。D1 補怪爬升較慢；在這組控制下，兩版滿載表現接近，D2 較早達安全上限且產出較多經驗。980×720 原生 2D 追加核對的兩局分別在兩拍、三拍後提前收招，反擊畫布 92/92、91/91 都有 Boss 像素，2D 完整五連未驗證。自然密度、手感、長局經驗及實機效能仍待玩家複驗。此輪本機 DEV，未提交、推送或部署。 [原生 2D 兩局](scratch/balance-round2/c3b2r4-r4-phase3-retreat-980-1206-flat.json) · [第二局](scratch/balance-round2/c3b2r4-r4-phase3-retreat-980-1207-flat.json)

## 2026-12-06｜C3-B2-R3 百鬼自然圍觀與波及傷害，DEV 8845

**R3 試作紀錄。** R2 C 的三連與五連節奏已獲玩家實機確認。R3 修正 2.5 秒反擊期間讀到全透明圖格的問題，暫借原圖集的有效收招姿勢；玩家後續仍發現五連撤離時有取景問題。百鬼依個別距離、反應時間與原速度圍觀，視野外低頻補充。尾王的兩種普攻、跳砸、每拍連砸、旋轉和衝刺可沿實際傷害判定波及小妖，靈玉可正常拾取。 [R3 設計](docs/GAME_DESIGN_MASTER.md#c3-b2-r3-百鬼自然圍觀與波及傷害隔離-dev)

| 入口 | 操作 |
| --- | --- |
| [R3 尾王直達](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR3=1) | 按「開始／重置 Boss」，答對封印。從全血開始，可誘尾王打小妖。 |
| [R3 三連快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR3=1&oniPhase=2) | 答對後立刻試 50% 三連與 2.5 秒反擊。 |
| [R3 五連快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniR3=1&oniPhase=3) | 答對後立刻試 25% 五連與 2.5 秒反擊。 |
| [R3 第一關完整跑關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&c3aRun=1&oniR3=1) | 按「開發選關 → 直接進關」，從 0:00 開始。 |
| [R2 C 原版比較](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniRing=24&oniSmash=1) | 保留原版的 24 隻圍陣及收招畫格。 |

**已測試。** 聚焦 111/111。現行回歸 1,710 PASS／0 FAIL／1 既有 TODO。Chrome 原頁五個入口皆可啟動，學生頁分流通過。受控 Chrome 三連與五連各取樣 151 個反擊更新幀，每幀畫出有效圖格，反擊結束恢復追擊。五連的第三次柱擊切入完整七秒 ×2。已測全部傷害型招式、一次命中與一次掉落、落點與衝刺截斷、重甲存活、其他首領排除、技能統計不受波及、拾取靈玉升級、讀題暫停、保留最後一單、尾王死亡停止補充、結算及重開。 [聚焦](scratch/balance-round2/c3b2r3-focused.log) · [完整回歸](scratch/balance-round2/c3b2r3-current.log) · [Chrome 收據](scratch/balance-round2/c3b2r3-chrome.json) · [五連收勢](scratch/balance-round2/c3b2r3-five-fatigue.png)

**受控壓測。** Chrome 1170×720、種子 1206，完整入口以排程夾具前進到尾王。固定王位及油量做 360 秒人口壓測。解封保留 37 隻圍觀怪，補入 41 隻，最高 80 個敵人實體（含兩位首領）。主要補充間隔約 4–8 秒，額外散入約 1 秒；量到 19 個不同的首次移動幀。達上限時的 120 個 rAF 間隔為平均 49.3 FPS、p95 16.8 ms。這是桌面受控條件。自然跑關、實際刷經驗效率、手感及實體 iPad／手把未驗證。此輪本機 DEV，未提交、推送或部署。 [滿載場景](scratch/balance-round2/c3b2r3-full-crowd.png)

## 2026-12-06｜C3-B2-R2 百鬼圍陣與連續重砸，DEV 8845

玩家 PC 試玩肯定獨立決戰，可專心對付尾王。街牆變化感受不明顯，半透明旁觀怪像異常，跳砸則得到正面回饋。C 候選以全不透明、可擊敗的外圈小怪，以及三連和五連重砸回應。正式版與早期 A.1、B 對照依各自入口保留。 [玩法設計](docs/GAME_DESIGN_MASTER.md#c3-b2-r2-百鬼圍陣與連續重砸隔離-dev)

| 候選 | 尾王直達 | 第一關完整 |
| --- | --- | --- |
| A.1 原獨立決戰 | [尾王](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full) | [完整](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&c3aRun=1) |
| B 破城＋鬼神狂宴 | [尾王](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniFinale=1) | [完整](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&c3aRun=1&oniFinale=1) |
| C 圍陣＋連砸 | [尾王與集中對照](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniRing=24&oniSmash=1) | [完整](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&c3aRun=1&oniRing=24&oniSmash=1) |

尾王直達按「開始／重置 Boss」並答對封印。完整入口按「開發選關 → 直接進關」。左下「A/B/C 對照與階段入口」可切換。 [三連快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniRing=24&oniSmash=1&oniPhase=2) · [五連快測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniRing=24&oniSmash=1&oniPhase=3) · [圍陣單測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniRing=24) · [連砸單測](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&bossHp=full&oniSmash=1)

| 同場圈量比較（1170×720 Chrome） | 16 隻 | 24 隻 | 32 隻 |
| --- | ---: | ---: | ---: |
| 全不透明實際畫出 | 16 | 24 | 32 |
| 覆蓋八個 45° 方位 | 8 | 8 | 8 |
| 平均 FPS／p95 幀間隔 | 54.8／17.1 ms | 57.6／16.8 ms | 58.2／16.8 ms |

**24 隻是視認候選。** 16 隻較疏，32 隻在街角及 HUD 周邊較擠。同一種子每組量 95 個無頭 Chrome 幀間隔，樣本供桌面受控參考。尾王移動後，實測 22 隻存活怪的目標跟著移動。圍陣最大移動速率與原速度相同，無普通敵彈、接觸扣油或增援。擊殺實際掉一顆原有寶石，拾取 2 XP。技能實測十三招可打合法尾王，其中風穴已修正外圈聚團搶走合法尾王爆點的情況。 [三種密度與連砸畫面](scratch/balance-round2/night-town-oni-c3b2-r2/contact-sheet.webp) · [C Chrome 收據](scratch/balance-round2/night-town-oni-c3b2-r2/probe.json)

**重砸驗證。** C 直達與完整入口在基礎步速 230、無衝刺下各走過三加五拍、零扣油。快測亦各自完成三拍與五拍，實測每次在固定點落地。額外用真落地打出第三擊破柱，立即中斷餘拍並進 7 秒 ×2。最後一單與讀題停戰實測通過。完整入口的尾王片段使用排程夾具前進。

**固定策略 A/B/C。** 種子 1206–1208，各 3 場尾王直達，沿用固定構築和誘柱走位。三組均 3/3 擊倒、3/3 破柱，受傷與死亡皆 0。尾王平均耗時 A 98.58 秒、B 96.23 秒、C 94.78 秒。C 三局均進入 50%／25% 技能階段。此組結果供候選比較。 [逐場紀錄](scratch/balance-round2/night-town-oni-c3b2-r2-abc/abc.json)

**測試。** 聚焦 88/88，完整現行回歸 1,703 PASS／0 FAIL／1 既有 TODO。舊 A.1、B 兩入口、C 六個原頁入口及學生分流皆以 Chrome 檢查。本輪限本機，維持既有 Git HEAD。 [聚焦](scratch/balance-round2/c3b2r2-focused.log) · [完整回歸](scratch/balance-round2/c3b2r2-current.log) · [A](scratch/balance-round2/night-town-oni-c3b2-r2-a-recheck/probe.json) · [B](scratch/balance-round2/night-town-oni-c3b2-r2-b-recheck/probe.json) · [C 原頁](scratch/balance-round2/c3b2r2-native.log)

**玩家待驗。** 建議先用五連快測感受落地及反擊節奏，再完整跑關試帶貨解封、誘柱，以及穿越百鬼圍陣時的視認。完整自然跑關和真機效能仍待確認，正式普攻／倒地連續動畫沿用母帶選片與抽幀流程。

## 2026-12-06｜C3-B2-B 鬼神狂宴，DEV 8845 待玩家驗收

**已實作、已測試。** 尾王 25% 觸發「鬼神踏進 → 飛鬼墜地 → 狼牙終斬」。三拍各自鎖定，若原處無合法出招路徑，衝刺及終斬會嘗試沿地形短步調位一次；仍無命中路徑或無鞋退路才略拍。收勢 2.5 秒維持當時倍率，第三次柱擊立即切為完整七秒 ×2。保留不鎖血、破城撞牆判定、原石柱、原 BGM 切換。此版使用既有 raster 及暫代動作。

| A/B 切換 | 尾王直達，按「開始／重置 Boss」 | 第一關完整，按「開發選關 → 直接進關」 |
| --- | --- | --- |
| A：C3-B2-A.1 | [原版尾王決戰](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=2&oniDuel=1) | [原版第一關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=2&oniDuel=1) |
| B：C3-B2-B | [三階段尾王直達](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=2&oniDuel=1&oniFinale=1) | [完整第一關與三階段尾王](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=2&oniDuel=1&oniFinale=1) |

| 驗收階段 | 玩家確認事項 |
| --- | --- |
| 完整跑關 | 前三波試配送、升級、生存。帶最後一件貨答對尾王封印，確認圍觀、敵彈淡出、前波首領及安全配送。可留貨到四王全倒，試交貨後結算。 |
| 100%–50% 大妖鬼降臨 | 護甲及回血可讀。誘三次重擊破柱，確認七秒 ×2、收招後可近身。 |
| 50%–25% 鬼神破城 | 讀題或破防跨門檻，確認轉階排在收招後；用原牆位置繞行反打，確認實體捷徑。 |
| 25%–0% 鬼神狂宴 | 無鞋逐拍側走、離開重鎖落點、再走出窄斬帶。屋角確認先調位或合理略拍。確認青色收勢提示與金色破防提示可區分，直打高輸出可提前擊殺。 |
| 特殊路徑 | 保留兩次柱傷進第三階段，讓任一拍命中石柱。中斷後保留七秒破防，連段不重開。分別試暫停、讀題、死亡、重開及結算。手感及 iPad／手把由玩家驗收。 |

**A.1 修復。** 四王擊倒時保留已取貨物，等答題結束再結算。解封後維持停止派單，最後一單等候期在四王皆倒時停止被動耗油。結算、失敗及尾王擊殺清理相應戰鬥狀態。Chrome 驗證 16 隻圍觀、敵彈淡出零傷、前波 Boss 保留、最後一單入帳、破城開路、石柱與真實 13 招傷害入口，學生頁零候選素材請求。A、B 四入口使用原頁開局與 Canvas 繪製另驗；全流程的尾王短測以排程夾具前進至第四波。 [A.1 Chrome 收據](scratch/balance-round2/c3b2b-a1-recheck/probe.json) · [B Chrome 收據](scratch/balance-round2/night-town-oni-c3b2-b/probe.json) · [原頁四入口](scratch/balance-round2/c3b2b-native-chrome.log) · [三拍及疲憊畫面](scratch/balance-round2/night-town-oni-c3b2-b/contact-sheet.webp)

**固定種子 A/B。** 1206–1215、每版 10 場尾王直達，使用同一套誘柱／走位策略與無鞋、無衝刺的固定構築（妖刀 4、落雷 3、靈針 3、結界 3，攻擊被動 1）。沿用 Chrome 探針、遊戲實際戰鬥更新與武器傷害，每步 1/60 秒。粒子是 `FX.stats()` 的共享池峰值。FPS 是每版 seed 1206、25% 以下的 149 個 Chrome 桌面無頭 rAF 間隔。 [逐場 JSON](scratch/balance-round2/night-town-oni-c3b2-ab/ab.json)

| 指標 | A.1 | B |
| --- | ---: | ---: |
| 擊倒尾王／死亡 | 10/10／0 | 10/10／0 |
| 平均戰鬥秒數（範圍） | 98.04（93.70–101.50） | 96.24（91.22–100.48） |
| 三擊破柱率 | 10/10 | 10/10 |
| 解封至第一／二／三次柱擊，平均秒數 | 2.20／6.08／17.62 | 2.20／6.08／17.62 |
| 半血／高潮開始／收勢 | 10／未啟用／未啟用 | 10／10／10 |
| 破防內平均實收傷害 | 204.16 HP | 204.16 HP |
| 平均 FPS／p50、p95 幀間隔 | 49.1／16.7、33.3 ms | 49.1／16.7、33.4 ms |
| 共享池粒子峰值 | 236 | 236 |

| 招式實際扣油／出招次數 | A.1 | B |
| --- | ---: | ---: |
| 橫掃／直劈 | 0/40、0/40 | 0/51、0/41 |
| 平時跳砸／旋狩／衝刺 | 0/80、0/71、0/20 | 0/69、0/62、0/21 |
| 半血坍落 | 0/10 | 0/10 |
| 高潮衝刺／跳砸／終斬 | 未啟用 | 0/10、0/10、0/10 |

固定策略會誘柱，全部取到七秒窗；出招扣油率受預警幾何、構築及策略影響。受控靜止命中測試另驗三拍 20／20／18。開地 Chrome 過三拍實際退路約 208／168／48 世界單位，基本步速 230，零扣油。調位前短測常因屋角略掉衝刺與終斬，調位後這批十局各拍皆成立。長局自然路線、廣泛構築、真人死亡分布與實體裝置效能待驗。

**素材與後續。** 已整理 Gemini 提示詞、合法來源錨點、按自然時間連續抽幀、檔名、去背／圖集與畫面驗證，以及其他七關的各自攻略、停追、三波教學與地形方案。正式動畫缺新母帶與玩家選片，其餘七關僅設計。 [動畫製作與時序](docs/GAME_DESIGN_MASTER.md#正式動畫母帶與接線準備) · [其他七關](docs/GAME_DESIGN_MASTER.md#其他七關決戰規劃唯讀待逐關立項)

**回歸。** 聚焦 49/49，完整現行回歸 1,697 PASS／0 FAIL／1 既有 TODO。DEV 8845 維持運作，本輪範圍為本機 DEV。 [聚焦收據](scratch/balance-round2/c3b2b-focused.log) · [現行回歸收據](scratch/balance-round2/c3b2b-current.log)

## 2026-12-06｜C3-B2-A.1 尾王獨立決戰 DEV

- 第一關尾王答對解封即停止小怪生成、百鬼夜行、伏擊與派單。最多 16 隻小怪退到外圍圍觀，退出索敵、碰撞和掉落。普通敵彈無傷淡出。前波首領仍在戰鬥與通關名單內。已取委託可照常送達、讀題與領獎，未取委託收起。只在 loopback `c3b=2&oniDuel=1` 啟用。[獨立決戰設計](docs/GAME_DESIGN_MASTER.md#b2-a1-尾王獨立決戰隔離-dev待玩家驗收)
- 完整石柱試行 50% 減傷及原每秒 0.3% 回血，三次重擊破柱後永久解除兩項效果。七秒 ×2 保留，半血破城會等完整破防結束。原普攻、三招特殊攻擊、追擊和半血破城均沿用。B2-B 高潮連段暫停。
- 聚焦 43/43，完整現行回歸 1,691 PASS／0 FAIL／1 既有 TODO。Chrome 兩入口用種子 1206 驗小怪抽離、普通敵彈零傷、天狐落雷索敵、護甲 20→10、三擊破柱、七秒 ×2 及破城開路。直達測無貨、死亡及重開。完整入口驗解封前補單、生成、百鬼夜行、耗油與升級，並以快轉前三波的夾具驗最後一單、讀題、前波首領及通關後重開。兩入口均驗暫停。原 B2-A 兩入口及學生入口隔離也驗證通過。未提交、推送、部署。[聚焦測試](scratch/balance-round2/c3b2-a1-focused.log) · [現行回歸](scratch/balance-round2/c3b2-a1-current-test.log) · [Chrome 收據](scratch/balance-round2/night-town-oni-c3b2-a1/probe.json) · [圍觀畫面](scratch/balance-round2/night-town-oni-c3b2-a1/contact-sheet.webp) · [B2-A 對照](scratch/balance-round2/night-town-oni-c3b2-a-after-a1/probe.json)

| 尾王直達 DEV | 第一關完整跑關 DEV |
| --- | --- |
| [開始／重置 Boss](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=2&oniDuel=1) | [開發選關 → 直接進關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=2&oniDuel=1) |

| 玩家驗收 | 觀察重點 |
| --- | --- |
| 解封前後 | 前段照常配送、升級及生存。解封後小怪與敵彈退出戰鬥，圍觀清楚，走位與索敵不受干擾。 |
| 最後一單 | 帶貨解封後可走到目的地安全讀題。送達或答錯後能回到決戰，沒有新委託。無貨時可直接打王。 |
| 石柱與破城 | 護甲與回血提示清楚，三擊破柱後輸出回報明顯。破防中壓過半血時，先用完七秒，再躲破城。 |
| 前波首領、結算與裝置 | 若還有前波首領，確認仍可攻略。檢查暫停、重試、結算，以及自然跑關與實體 iPad 效能。 |

## 2026-12-06｜C3-B2-A 半血破城 DEV 試作

- 夜行町的配送屋腳印與取貨共用 `houseId`，現有鳥居沒有碰撞。試作採獨立街牆，新增可繞行的障礙，倒塌時移除該牆實體碰撞並開通捷徑。既有牆圖與動作圖集暫代，正式怒吼、破城及倒地連續影片待製作。僅在 loopback `c3b=2` 第四波啟用。[候選比較與設計](docs/GAME_DESIGN_MASTER.md#b2-a-半血破城本機待玩家驗收)
- 50% 初次扣血觸發鎖存。保留當前收招、破柱七秒 ×2 和讀題停戰。1.45 秒固定預警後倒塌，沿用三招獨立特殊攻擊。無鞋退路檢查無解時仍開路，當次坍落零傷害。無合格牆址時只播放怒吼。
- 聚焦 40/40。完整回歸 1,688 PASS／0 FAIL／1 既有 TODO。Chrome 兩入口量到無鞋 230 世界單位／秒、閃避零傷，牆前停在相對座標 −35.5、破城後走到 +91。保留石柱回血與完整破防，讀題凍結待發及進行中的轉階，學生入口零試點請求。另複驗舊版 R4.1 兩入口。完整跑關入口短測以排程夾具快轉前面三波。未提交、推送、部署。[聚焦測試](scratch/balance-round2/c3b2-a-focused.log) · [完整回歸](scratch/balance-round2/c3b2-a-current-test.log) · [Chrome 收據](scratch/balance-round2/night-town-oni-c3b2-a/probe.json) · [破城四態](scratch/balance-round2/night-town-oni-c3b2-a/contact-sheet.webp) · [R4.1 對照](scratch/balance-round2/night-town-oni-c3b1-after-b2a/probe.json)

| 尾王直達 DEV | 第一關完整跑關 DEV |
| --- | --- |
| [開始／重置 Boss](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=2) | [開發選關 → 直接進關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=2) |

| 玩家驗收 | 觀察重點 |
| --- | --- |
| 怒吼與撤離 | 無鞋在紅圈內看到固定預警後走出，確認危險邊界和 1.45 秒節奏。 |
| 地形與反打 | 牆前可繞路。倒下後從原牆位穿過，確認捷徑能用來回身貼近 Boss。 |
| 半血與石柱 | 帶柱打過半血並觀察回血。另在七秒破防內打過半血，確認倍率、完整窗口及破柱狀態。 |
| 讀題與自然跑關 | 讀題能完整停戰，配送屋仍可達。確認自然跑關、實體 iPad 畫面與效能，以及手把操作。 |

B2-A 待玩家驗收，B2-B 高潮連段仍是設計候選。

## 2026-12-05｜C3-B1 R4.1 石柱玩家驗收結案

- **玩家六項全部通過，機制及現有視覺定案。** 跳砸、旋轉、衝刺皆可傷單柱，三次獨立有效重擊破壞，各段只記一次。完整柱每秒回最大 HP 0.3%，累計上限 200%，取代原時間回血；破柱永久停止回血，破防 7 秒且玩家傷害 ×2。核准雙層金色光暈、幅度 8／0.40 秒受擊震動、前兩擊各 14 顆及最後 22 顆碎石與既有塵屑。正式倒地影片及實體 iPad 效能仍待驗。
- DEV 8845 聚焦 26/26，Chrome 尾王直達及完整跑關入口均通過受控短測，學生入口零試點載入。完整現行回歸 1,685 PASS／0 FAIL／1 既有 TODO。未提交、推送、部署。[Chrome 收據](scratch/balance-round2/night-town-oni-c3b1-r41/probe.json) · [完整回歸](scratch/balance-round2/c3b-b1-r41-current-test.log)

## 2026-12-05｜C3-B1 R4 妖力石柱候選

- 玩家提出發光、逐擊受損、完整柱供應回血及破柱後停止回血。R4 單柱三次獨立特殊攻擊破壞，每擊震動落石並顯示進度；每招每段最多一次，前兩擊保持原攻擊流程。完整柱每秒恢復最大 HP 0.3%，沿用既有累計上限 200%，取代而非疊加原時間回血；無柱或破柱後為零。破防 7 秒、玩家傷害 ×2；正式倒地動畫仍待製作。多柱／護甲機制先保留為進階候選。
- R4 聚焦 26 PASS；Chrome 兩入口以受控跳砸→旋轉→衝刺實際完成三擊、回血約 14.742 HP、破柱後全程停止回血、無鞋側閃衝刺零傷、原 5 點傷害變 10 點；學生入口無試點請求。完整回歸初次舊測試缺少 DEV mode fixture，補齊並保留既有斷言，重跑 1,685 PASS／0 FAIL／1 既有 TODO。自然誘導、美術發光與落石手感、正式倒地動畫、真機效能待驗，無提交推送部署。[R4 Chrome 收據](scratch/balance-round2/night-town-oni-c3b1-r4/probe.json) · [R4 回歸](scratch/balance-round2/c3b-b1-r4-current-test.log)

## 2026-12-05｜C3-B1 R3 破防回報候選

- 玩家回饋倒地旋轉站姿不自然，破柱回報不明顯。R3 移除旋轉站姿，暫以原收招姿態表示失衡；真正倒地影片尚待選片。破防候選 3.2→5 秒，玩家傷害 ×2，HUD 常駐倒數，傷害數字橙金色。未變更 C3-A/B0 數值，待玩家驗收。

## 2026-12-05｜C3-B1 R2 石柱引導與三招破柱

- B0 玩家實機七項全部通過，行為定案。B1 玩家尚未核准；依回饋加入常駐提示、跳砸落點與旋轉有效掃掠破柱、衝刺破柱距離 52→90。普通攻擊、玩家傷害範圍、追擊、特殊招式原時序及倒地 3.2 秒不改。
- R2 沿用 8845 B1 入口，重新整理即可。聚焦 26 PASS；Chrome 兩條入口受控短測三招均破柱、錯位衝刺不破柱、無鞋側閃衝刺零傷害、倒地 3.2 秒且可受傷；學生入口零試點請求。完整現行回歸 1,685 PASS／0 FAIL／1 既有 TODO。旋轉及跳砸自然走位手感、石柱提示閱讀性、完整自然跑關、正式美術與真機待玩家驗收。未提交、推送、部署。[R2 Chrome 收據](scratch/balance-round2/night-town-oni-c3b1-r2/probe.json) · [R2 回歸](scratch/balance-round2/c3b-b1-r2-current-test.log)

## 2026-12-05｜C3-B 夜行町近身普攻與封印石柱

| 本機 DEV | 尾王直達 | 第一關完整跑關 |
| --- | --- | --- |
| C3-B0 普攻 | [開始／重置 Boss](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=0) | [開發選關 → 直接進關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=0) |
| C3-B1 普攻＋單柱 | [開始／重置 Boss](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&bossLab=1&bossWave=4&bossHp=full&c3b=1) | [開發選關 → 直接進關](http://127.0.0.1:8845/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3aRun=1&c3b=1) |

- **B0 行為玩家驗收七項全通過、定案。** 正式普攻連續影片仍待製作；不得重調已核准近身距離與普攻數值。 尾王解封後按腳點控制距離，78 停步、102 內可出招、120 重新追擊，58 身體間距。狼牙橫掃與直劈各有鎖向、前搖、命中窗口、收招及冷卻。兩條 Chrome 入口均量到 78 單位停步、橫掃命中扣油 7／擊退 38、無鞋走出直劈零傷害。其他七關 28 波的固定近身短測，都重現零距離抖動和無普攻預警的接觸傷害；何時修復留各關方案驗收。[B0 Chrome 收據](scratch/balance-round2/night-town-oni-c3b0/probe.json) · [逐波盤點](scratch/balance-round2/c3b-near-range-audit.json)
- **B1 首版技術收據（歷史）。** 玩家回饋石柱外觀醒目但用途不明、跳砸與旋轉不能破柱、衝刺難誘導；修訂候選改為三招特殊攻擊皆可破柱、衝刺碰柱容許距離 52→90，柱上常駐短提示。倒地 3.2 秒不變，待新一輪玩家驗收。 無鞋側走可引鬼神踏進撞碎單柱，兩條 Chrome 入口均驗到錯位衝刺未破柱、正確誘導零傷害、倒地 3.2 秒、倒地期間可扣 Boss 血。石柱為待人審候選 raster，倒地暫用既有圖集演出。[B1 Chrome 收據](scratch/balance-round2/night-town-oni-c3b1/probe.json) · [實際畫面](scratch/balance-round2/night-town-oni-c3b1/contact-sheet.webp)
- **B2 原始設計。** 前三王各教一個走位習慣，尾王組合普攻、誘導、地形變化與收尾節奏。B2-A 以卷首半血破城收據為準。B2-B 與其他關卡仍待後續設計。[設計與分階段實作計畫](docs/GAME_DESIGN_MASTER.md#phase-c3-b-夜行町魔王攻略)
- **技術驗證。** 聚焦 25 通過。B0 里程碑現行回歸 1,680 通過，B1 最終 1,684 通過，兩次均為 0 失敗、1 既有 TODO。完整入口從正式 0:00 起始狀態進場，Chrome 以受控排程抵達第四波，正式入口零試點請求，正式存檔標記相同。另用 C3-A 原入口複驗三招、擊退與 Gemini 步態，核對已核准程式、圖音及原片雜湊。無提交、推送或部署。[B0 回歸](scratch/balance-round2/c3b-b0-current-test.log) · [B1 回歸](scratch/balance-round2/c3b-b1-current-test.log) · [C3-A 對照短測](scratch/balance-round2/night-town-c3a-control-after-c3b/probe.json)

## 2026-12-05｜C3-A 夜行町大妖鬼玩家驗收結案

- 玩家確認 R3 七項實機驗收全部通過。鎖定跳砸半徑 148、旋轉半徑 132／最高追擊 254／擊飛 220、衝刺寬 384／路徑長 320–424／越過鎖點 80／擊飛 280，以及現有攻擊圖音、時序與反擊窗口。
- Gemini 影片版六項實機驗收全部通過，玩家核准起跑 8 格、奔跑 24 格、煞停 8 格。後續 Boss 動畫標準流程為影片生成 → 玩家選片 → 從同一連續影片正向抽幀 → 統一去背與錨點 → 圖集整合。已淘汰的繪稿圖集、原稿、清單與產圖腳本封存。[原片](art/stage1-night-town/boss-motion/run-gemini-master.mp4) · [核准圖集](assets/img/enemies/night-town-boss/night-town-boss__gait.webp) · [封存清冊](.cleanup-archive/history/20261205-night-town-gait/SHA256.json)
- 玩家確認普通追擊 210 的四項實機驗收全部通過，夜行町尾王 C3-A 本機規格結案。步態依碰撞後位移推進，210 時一圈 0.70 秒。Chrome 開路直線退跑一秒，無鞋速度 230、拉開 20；一層神足草履速度 265、拉開 55。聚焦 16/16、完整回歸 1,675 通過、0 失敗、1 既有 TODO。兩入口完成 Chrome 受控短測，完整入口採跳波，學生入口零試點請求。[C3-A 收據](scratch/balance-round2/night-town-boss-pursuit-210/probe.json)
- C3-A 核准對照入口。[尾王直達](http://127.0.0.1:8844/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&bossLab=1&bossWave=4&bossHp=full&oniMoves=1) · [第一關完整跑關](http://127.0.0.1:8844/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&c3aRun=1&oniMoves=1)

## 2026-12-05｜夜行町尾王跳砸與旋轉追擊

- R3 複驗版將跳砸半徑 114→148、衝刺寬度 128→384、旋轉擊飛 88→220、衝刺擊飛 116→280。沿用旋轉半徑 132，衝刺保留越位與地形截停，無步行出口會略過。B13 手繪箭頭帶重新接入地板預警，起步補鬼氣、風線及獨立破風音。玩家實機驗收見本頁首節。[實際畫面](scratch/balance-round2/night-town-boss-pursuit-r3/contact-sheet.webp) · [Chrome 收據](scratch/balance-round2/night-town-boss-pursuit-r3/probe.json)

- 判定修訂已接入同一組 DEV 入口。跳砸半徑 76→114，旋轉 86→132 並沿身體移動路徑掃掠。衝刺寬 90→128，長 288→320–424，按鎖點加 80 後受上下限與實牆限制。實際受傷時旋轉向外推 88、衝刺向前推 116，保留護盾與無敵。聚焦 50 通過，Chrome 兩個入口實測位移與薄牆截停，學生入口無試點請求。完整入口採受控跳波，真人跑關、手感與真機待驗。[Chrome 收據](scratch/balance-round2/night-town-boss-pursuit-impact/probe.json) · [衝刺命中畫面](scratch/balance-round2/night-town-boss-pursuit-impact/rush-hit.png)

- 演出修訂已接入同一組 DEV 入口。跳砸落地用原手繪裂岩 WebP 在落點直立合成，往前景移到角色與屋頂上方。旋轉主弧光由腳底移到胸口及武器高度，手繪弧光跨過身前與身後。腳邊細圈保留實際接觸範圍。Chrome 兩入口驗到立起的裂岩、加寬的旋轉弧光與原命中同步，學生入口無試點請求。[修正前後](scratch/balance-round2/night-town-boss-pursuit-visual/before-after.png) · [複驗收據](scratch/balance-round2/night-town-boss-pursuit-visual/after/probe.json)

- 飛鬼墜地改為固定落點、實體跳躍與落地重砸。狼牙旋狩新增八向旋轉、限速轉向、接觸間隔與煞停窗口。聚焦 41 通過，現行回歸 1,668 通過、0 失敗、1 既有 TODO。Chrome 兩入口各驗新技、4 格空中、8 格旋轉、重擊、畫面與音效觸發，學生入口無候選請求。完整入口使用受控排程抵達第四波，真人跑關、難度、圖音與真機待驗。[試玩收據](scratch/balance-round2/night-town-boss-pursuit/probe.json) · [畫面對照](scratch/balance-round2/night-town-boss-pursuit/contact-sheet.webp)

## 2026-12-05｜夜行町尾王多幀動畫 DEV 試點

- [尾王直達](http://127.0.0.1:8842/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&bossLab=1&bossWave=4&bossHp=full)按「開始／重置 Boss」，[第一關完整跑關](http://127.0.0.1:8842/?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&c3aRun=1)按「開發選關」→「直接進關」。兩個入口保留讀題封印與隔離存檔，33 幀候選僅用於第四波大妖鬼。
- 三段 512×512、24 fps 白底母帶及抽幀清單位於 [本機原稿](art/stage1-night-town/boss-motion/)。Colab L4 分配回覆 503，改用 ImageGen 姿勢稿作逐格 raster 動畫。素材已驗透明、逐格與腳底錨，待玩家美術驗收。[序列對照](scratch/night-town-boss-motion/motion-comparison.png) · [遊戲畫面](scratch/night-town-boss-motion/in-game-comparison.png)
- 最終整合複驗聚焦 37 通過。現行回歸 1,664 通過、0 失敗、1 既有 TODO。Chrome 從兩個入口各驗八列全 33 格、打擊首格、突進與煞停、半血轉階段、左右朝向及爪裂回用原角色。學生入口無試點素材請求。完整入口以受控探針推進到第四波。待驗項目為自然跑關、難度手感、長局效能、實體 iPad／手把。未提交、推送或部署。[Chrome 收據](scratch/balance-round2/night-town-boss-motion/probe.json) · [十張實圖對照](scratch/balance-round2/night-town-boss-motion/contact-sheet.webp)

## 2026-12-05｜C3-A V2 八關本機候選

- [集中 DEV](http://127.0.0.1:8841/c3a-review/)可在三版本選完整跑關或 Boss 直達。八關 V2 從 0:00、妖刀 Lv1、空白波次排程進入，使用正式配送、讀題、十三招隨機抽卡及隔離存檔。另以第一關受控探針走過取貨、答題、選牌、正常排程出王及解封出招。[八關機制對照](docs/GAME_DESIGN_MASTER.md#v2-本機試玩)
- 32 波逐一複查，31 波有新空間或移動機制，竹影第四波沿用已核准雙斬、五筍、殘留與 B 音。29 組待人審候選圖音接入遊戲。全 32 波各留原版/V2 並排與 V2 時序，第一、三關加錄相同位置的原版/V1/V2 短片。[集中影像](http://127.0.0.1:8841/c3a-review/#v2-evidence) · [第二席覆核](scratch/balance-round2/c3a-v2-seat2.md)
- 獨立視讀已確認優先八波的主要機制可從受控演出辨識。鬼燈貼圖與碰撞圈、裂地的移動傷害前緣、蔓根 1／2／3 爆發順序均經覆核。現行回歸 1,659 通過、0 失敗、1 既有 TODO。自然跑關、難度、美術與音色，及實體 iPad／手把待玩家驗收。無提交、推送或部署，`HEAD`、遠端 master 和 Pages 建置均核實為 `97c6483`。[技術收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-v2-完整跑關逐王圖音與獨立視讀)

## 2026-12-05｜C3-A 八關集中 DEV 候選

- [集中 DEV](http://127.0.0.1:8839/c3a-review/) 已開放本機八關四波，支援原版／候選、正常／半血、診斷及開始／重置。保留答題封印，候選尾王解封後於半血顯示第二階段。Chrome 完成 128 組直達的出場、重置及正式存檔隔離檢查。
- A 批候選沿用夜行町雙拍與大妖鬼衝撞回身，調整石將收招與燈籠法師的直衝停點。雨港守門新增回掃換線，半血港霧大妖返掃後重新鎖定腳點起單柱漩渦。Grok 工程 PASS，16 組 Chrome 受控短測通過。守門重擊與鎖點漩渦共 4 張透明 WebP、6 支 MP3，已驗 Canvas 繪製、遊戲實際起播與集中頁逐支試聽。返潮沿用潮道圖音。自然走位、音色、圖像及真機待玩家驗收。[工程與圖音收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-a-批與八關直達)
- B 批候選上線本機。妖櫻首王根系鎖點、守門假鎖→真根→側向花刃、半血尾王錯峰根系→受地形限制的衝刺；竹甲山豬首波直衝，守門波切後接突進，第四波的半血雙斬、五筍、四秒殘留及 B 音維持既有候選與核准設定。44 聚焦、16 Chrome 短測，新增 4 張透明 WebP、6 支 MP3 已驗 Canvas 與遊戲起播。[B 批收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-b-批)
- C 批候選上線本機。京都守門十字拆兩次獨立預警，中間重新鎖腳；雪寺獅王半血追爪後追加雪崩，保留步行退路與 1.35 秒收勢。30 聚焦、16 Chrome 短測，4 張透明 WebP、6 支 MP3 已驗繪製與起播，Grok 獨立 PASS。另以 Chrome 實際扣血驗過前六關第二階段。[C 批收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-c-批)
- D 批候選上線本機。渡口巫女新增魂火浮標，半血渡船使雙浪後再鎖魂火。黃泉灰火雙裂線分拍，半血尾王新增偏心赤月收束。32 聚焦、16 Chrome 短測，Grok 獨立 PASS。AGI 交付 4 張透明 WebP、6 支 MP3，Qwen 影像保留於本機研究／評估用途。[D 批收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-d-批)
- 四批共 64 組受控短戰、8 個實際扣血過半探針、16 張透明 WebP、24 支 MP3。現行回歸 1,637 通過、0 失敗、1 既有 TODO。正式 HEAD 與遠端 master 俱為 `97c6483`。自然走位、難度、圖音、真 iPad／手把待玩家驗收。[逐波對照與評分](docs/GAME_DESIGN_MASTER.md#集中-dev-候選逐波對照) · [彙總收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-八關彙總)

## 2026-12-05｜C3-A 夜行町守門王與尾王本機候選

- 本機隔離第三王雙拍砸地：首拍維持 1.10 秒預警、150 半徑及 20 傷害；間隔 .35 秒後重新鎖腳，第二拍預警 1.10 秒，必要時延至 1.30 秒，無連通退路則略過；收招 1.65 秒。尾王衝撞維持原速度、距離、傷害和地形截斷，收招 1.35→1.80 秒，.55 秒後原地轉身一次，不追加傷害。第一、二王與圓環不變。
- [守門王](http://127.0.0.1:8838/?dev=1&stageLab=1&stage=night-town&bossLab=1&c3a=1&bossWave=3) · [半血尾王](http://127.0.0.1:8838/?dev=1&stageLab=1&stage=night-town&bossLab=1&c3a=1&bossWave=4)。開發選關→直接進關；c3a=baseline 可對照原版。兩入口均保留讀題封印。第三王正常血量，尾王半血。
- 聚焦 52 PASS，完整回歸 1,598 PASS／0 FAIL／1 既有 TODO。Chrome 兩個真實選關入口各只生成指定波次，封印與先前波次紀錄正確、無瀏覽器例外。詳細戰鬥以受控 AI 測試驗證；自然走位、第二拍壓力與收招手感待玩家驗收。未提交、推送、部署，學生試玩版維持 97c6483。

## 2026-12-05｜學生試玩版：素材整理及發布

- 八關正式場景、配樂與配送圖音使用統一目錄；夜行町原路徑保留相容 alias，刪除 8 張重複圖、25 支重複舊 SFX、5 張不再引用的妖櫻舊圖，共 38 檔／2,264,291 bytes。清冊留存原路徑與 SHA256；雨港仍有實際 fallback 的素材保留。
- 正式接上已驗收的竹影半血尾王行為及 B 破土音，移除音效 A/B 試播切換；京都先導仍為本機隔離。妖毬 1488、妖刀每次紅近刃及 0.40 秒演出、配送結界滑退、竹筍 4 秒留場與 DEV 診斷修復一起納入學生試玩版。
- 未有再散布證據的私人錄音維持本機，不納入新公開音檔。發布驗證以本輪 Git 與 Pages 建置收據為準。

## 2026-12-05｜C3-A 玩家實機追加三項修正

- 竹影尾王走位、追擊壓迫感與反擊窗口已通過玩家實機驗收。這輪保留雙斬、五拍追擊、退路檢查、0.22 秒傷害及 1.20 秒收招。配送結界先停戰，普通怪以 0.42 秒連續移出。妖刀 Lv5 每次出手同播紅色近刃與金色風刃，六張近刃 raster 延為 0.40 秒。竹筍獨立留場 4 秒，最後 0.5 秒淡出。
- [集中 DEV 試玩與音效比較](http://127.0.0.1:8838/c3a-review/)。包含配送、遠距妖刀、竹影半血及京都先導。AGY 音效席交付 A 本機 Stable Audio 3 Foley、B CC0／公有領域來源剪輯，均 0.45 秒。玩家已選定 B，已覆蓋正式路徑並更新媒體快取與音檔清冊；不需試音參數即可使用。A 與舊音保留本機歷史，不部署本輪變更。
- 聚焦 119 PASS，現行回歸 1,591 PASS／0 FAIL／1 既有 TODO。提交與部署均未執行。[驗收收據與 Chrome 畫面](scratch/balance-round2/c2-c3a-receipt.md#c3-a-實機追加三項修正)

## 2026-12-05｜C3-A 竹影迷宮半血尾王本機候選

- [竹影候選](http://127.0.0.1:8837/?dev=1&stageLab=1&stage=bamboo-maze&bossLab=1&c3a=1)／[竹影原版對照](http://127.0.0.1:8837/?dev=1&stageLab=1&stage=bamboo-maze&bossLab=1&c3a=baseline)／[京都酒吞先導](http://127.0.0.1:8837/?dev=1&stageLab=1&stage=hyakki-kyoto&bossLab=1&c3a=1)。各自按「開發選關」→「直接進關」，保留半血尾王封印讀題。
- 竹影保留雙重裂地斬及五連追筍。逐拍檢查有界地形退路，確認原地仍承受威脅。五筍預警由 0.34 秒改為 0.44 秒，需繞行可到 0.60 秒。第五拍後收招由 0.72 秒改為 1.20 秒。沿用現役圖音、血量、傷害、回油與波次契約。[設計規格](docs/GAME_DESIGN_MASTER.md#第二階段-竹影迷宮竹影魅妖)
- 聚焦 82 PASS，現行回歸 1,590 PASS／0 FAIL／1 既有 TODO。Chrome 驗四處實圖地形、雙斬與五拍、警示與傷害幾何、封印與配送停戰、DEV 隔離以及京都先導的第三拍。另抽查實圖障礙物邊緣 8,160 次鎖定，無缺拍。Grok 唯讀獨立審查 5 PASS，無 P0／P1／P2，通過本機候選。竹影走位、追擊壓迫及反擊窗口後經玩家驗收。工作樹保留，未提交或部署。[技術收據](scratch/balance-round2/c2-c3a-receipt.md#c3-a-第二階段竹影迷宮)

## 2026-12-04｜C3-A Boss 八關盤點及京都酒吞本機先導

- 完成八關四波盤點、扣分、構築取捨與優先順序。京都街口可逃性列首案，其次竹影迷宮的追筍與狹巷。[盤點與設計](docs/GAME_DESIGN_MASTER.md#phase-c3-a-八關-boss-個性化與戰鬥機制重製)
- [本機酒吞](http://127.0.0.1:8837/?dev=1&stageLab=1&stage=hyakki-kyoto&bossLab=1&c3a=1)，開發選關→直接進關。半血尾王先讀題，兩道封街照舊。最後點震保留可達出口或略過，完成點震後收招 1.20 秒。
- 40 段短測及 Boss 聚焦 30 PASS。Chrome 驗幕後波次隔離、京都第三拍與收招。自然走位、遮擋、近戰反擊、音色、美術及實體 iPad 待驗。本機先導未納入公開快照。

## 2026-12-04｜C2 十三招技能精修暫時結案

- 本輪停止全面技能平衡與視覺重製。正式與 [集中 DEV 技能演練](http://127.0.0.1:8837/?dev=1&stageLab=1&skillLab=expansion) 共用規格及戰鬥入口，保留十三招、八關、等級、變異、固定種子、診斷、四技能構築、自動試玩和平衡量測。另有 [商城、秘傳奧義與收藏](http://127.0.0.1:8837/?dev=1&stageLab=1&meta=1)。
- 妖刀採 V2 近刃 82%、Boss 近刃 ×0.5、金青風刃及放大近刃。白狼式神採 V3.2，Lv3 起雙狼，Lv5 白狼群攻、黑狼破甲及三波狼嚎。靈針採 B3 補針及八向加雙聚針，封印釘採 B2 踩心、留釘、覺醒二段與前景火星。
- 風穴 Lv3 起按敵計八刀，Lv5 一主兩副且自然消散。妖毬 Lv3 起穿敵、遇牆最多八次反彈。普通怪側推 130、重甲 13、Boss 免疫。尾帶使用單色半透明藍。玩家已選定 1488 候選，本機 Lv3／4 基礎球速 1296、Lv5 1488（原候選 2.4 倍），Lv1／2 540、疾轉飛毬變異 +25% 不變；待下一次正式發布。妖絲採固定網域、入網緩速及分段展網，先沿用兩案共用的開地展網，狹巷實體繫索待選。其餘狐火、靈陣、天狐雷、陰陽符、紫藤毒香、神弓延用現行規格。
- 風穴、妖毬、妖絲個別命中音和黑狼原聲的再散布授權待證，採 loopback 本機路徑。靈針 WAV 母檔／專案 DSP 腳本與採用 MP3 雜湊相符。清除歷代版本選項與試音服務，原始檔與收據保留於 `.cleanup-archive/history/20261204-c2/`。[音效來源](docs/SFX_SOURCE_AUDIT_20261107.md) · [在地收據](scratch/balance-round2/c2-close-audio.md)

## 2026-12-04｜D2.4 手感、分離與命中音候選

- 妖毬新增 [1116 雙側擊飛](http://127.0.0.1:8836/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=ice_ball&mode=combat-d24-1116-side&hitAudio=a&spacingTrial=1)／[1488 雙側擊飛](http://127.0.0.1:8836/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=ice_ball&mode=combat-d24-1488-side&hitAudio=a&spacingTrial=1)。空地神弓 Lv5／妖毬普通怪實移 260／130；重甲 13、Boss 免疫。聚焦 48 PASS、Chrome 兩檔短測通過、完整現行 1,624 PASS／0 FAIL／1 既有 TODO。[擊飛收據](scratch/balance-round2/report.md#d24-妖毬雙側擊飛)

- [集中 DEV 8836](http://127.0.0.1:8836/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=ice_ball&mode=combat-d24-1116-2&hitAudio=a) 提供妖毬 1116／1488 × 擊退 2／3 四組與單色尾帶。風穴沿用戰鬥浮字字型、描邊及最多一位小數，保留貼敵漂移與八刀。
- 柔性分離可獨立切換。96 怪頭對頭短測，兩種子一般追擊的 12 單位內敵對從 599／614 降到 202／216，風穴從 78／65 到 11／4。桌面 Chrome 分離新增耗時 p95 約 0.30 ms。未驗 iPad、真人穿行與長局。
- [三招 A/B 試聽](http://127.0.0.1:8836/scratch/balance-round2/d24-listen.html) 及遊戲內命中音選擇皆可用。AGI 十二檔 48 kHz mono，Chrome 已解碼，受控聲部上限 3 個 P1／共 6 個。Grok 唯讀無 P0／P1。候選待耳聽與手感選定。[測試與截圖](scratch/balance-round2/report.md#d24-手感分離與傷害音效)
- 聚焦 46 PASS，Chrome 本輪 14 場短測與聲部檢查通過，歷代 D2.2／D2.3 Chrome 10 PASS。完整現行 1,622 PASS／0 FAIL／1 既有 TODO。尚未提交、推送或部署。

## 2026-12-04｜D2.3 三招視覺候選

- [風穴 D2.3](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=wind_hole&mode=combat-d23) 用貼敵浮字與短切痕。40／96／110 敵逐刀傷害與 D2.2 相同。Chrome 密群峰值 82 個逐敵浮字，150 ms 內淡出。
- [妖毬 D2.3](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=ice_ball&mode=combat-d23) 以現役球體紋理合成厚尾，Chrome 實測球徑 55 px、尾帶主要區間及短尾 54 px。合成 90 度轉角連續且牆後零 alpha，掃掠與八次反彈沿用。
- 妖絲 [E1 地縛](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=spider_silk&mode=combat-d23-e1)／[E2 縛界](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=spider_silk&mode=combat-d23-e2) 分段張網與依體型纏縛。京都驗到三個場景錨點，開地走 E1。兩案共用既有控場與數值。
- 聚焦 76 PASS，Chrome 10 PASS，現行 1,614 PASS／0 FAIL／1 既有 TODO。Astra 完成 E1／E2，AGI 快審截圖，Grok 唯讀未發現 P0／P1。正式模式維持既有戰鬥演出。真機及三招視覺取捨待玩家。[本機詳細收據](scratch/balance-round2/report.md#d23-三招視覺精修)

## 2026-12-04｜秘傳奧義與夜行町收藏本機 DEV

- [商城／出戰](http://127.0.0.1:8834/?dev=1&stageLab=1&meta=1)提供破曉斬、續燈印與獨立裝備欄，滿量表按 U、觸控按鈕或手把 Y。首次 100 DEV 金幣，送達 +10，兩招售價 60／50。錢包與進度僅在此隔離入口保存。
- 夜行町四印收藏達成可領 40 金幣與「夜町識語」。受控 Chrome 已驗一次領取、重整與佩戴，並驗購買、裝備、回油及模擬手把施放。真機、自然收藏、正式定價與特效仍待驗；C3-A 依現行設計待 C2 定案後開始。[測試與限制](scratch/balance-round2/report.md#秘傳奧義與夜行町主題收藏)
- 整合驗證聚焦 39 PASS、現行 1,600 PASS／0 FAIL／1 既有 TODO。AGI 試音可用 [Meta 8835](http://127.0.0.1:8835/?dev=1&stageLab=1&meta=1&trialAudio=1) 與 [風穴 8835](http://127.0.0.1:8835/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=wind_hole&trialAudio=1)。三檔已解碼，玩家耳聽待驗。[來源與收據](scratch/balance-round2/director-audio-receipt.md)

## 2026-12-04｜D2.2 三招本機候選

- [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance) 選風穴、妖毬或妖絲，選 Lv5 與 D2.2，與同種子 D2.1 比較。風穴兩種子各 40 隻完整留穴敵人各八刀、八浮字；妖毬尾寬取球徑 92%、長五球徑；妖絲加強射絲、弧形環絲與前景捆綁，沿用 D2.1 控場與傷害。
- Astra 工程交件聚焦 29 PASS、Chrome 3 PASS、現行回歸 1,590 PASS／0 FAIL／1 既有 TODO。待玩家檢查密群遮蔽、牆角軌跡、空地與有錨點網形、真機幀距及音色。尚未提交、推送、部署。[逐敵數據、驗收方法](scratch/balance-round2/report.md#d22-三招玩家驗收候選) · [素材規格](scratch/balance-round2/media-spec.md#d22-玩家比較用畫面規格)
- 總監補 36 場雙種子移動短測，修正妖毬碰撞半徑隔薄牆扣血及斜擦牆角尾跡越線。貼牆回歸與 Chromium 透明畫布均通過。[再驗收](scratch/balance-round2/director-d22-chrome.log)

## 2026-12-04｜三招 D2.1 玩家複驗候選

- D2.1 已加入集中 DEV，歷代比較保留。副穴單怪及 40 怪各八刀，每敵實扣 7.74；妖毬球速提高 20%，八次牆撞，殘影按實際折返保留五個顯示球徑；妖絲換附著地形的朱絲網與前景纏繞，兩種子密群八秒扣血為 D2 的 46.7%／47.3%。聚焦 23/23、Chrome 4/4、現行回歸 1,584 PASS／0 FAIL／1 既有 TODO。真機、網形與手感待玩家。[試玩](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance) · [隔離夾具、數據與畫面](scratch/balance-round2/report.md#第二輪玩家驗收修正-d21)

## 2026-12-04｜D2 已接集中 DEV，待 Grok 審查與玩家試玩

- 三招保留 A/B/C/D，Lv3–5 新增 D2。兩種子各 40 隻完整留穴敵人均吃滿八刀，妖絲實測普通走速 60 → 10.8 → 60，妖毬京都 8 牆撞版錄到 30／26 次真牆面反射。已完成 48 場八秒量測與四場獨立控制組。[試玩入口](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance) · [工程報告](scratch/balance-round2/report.md#第三輪-d2-玩家驗收候選)
- 聚焦 18/18、Chrome 4/4、現行回歸 1,579 PASS／0 FAIL／1 既有 TODO。風穴 AGI 交件節奏為 200 ms 一拍、完整八拍 1.4 秒。三招手感、音色、真機仍待玩家驗收。[音效交件](scratch/balance-round2/media-spec.md#d2-風穴八拍交件給-agi)

## 2026-12-04｜第三輪 D 玩家驗收與 D2 派工需求

- 玩家核准：封印釘 B2 Lv5 火星與靈針 B3 Lv5 新連射音效，視覺／音色待驗收項結案；正式規格合併、發布及音檔授權仍須各自核對，不自動部署。風穴 D 的輕怪旋轉、重怪向心、自然消散通過；妖絲 D 定身通過但網形／穿線／區控未核准；妖毬 D 的碰撞手感、擊退、8 撞優於 6 撞通過，但輸出過低。
- 風穴 D2：每個實際入穴的合法敵人獨立八刀，入穴即首刀、短間隔連斬，禁止全場八刀、隨機抽敵或每拍只給少數敵人。三穴同輪同敵不得重置／疊加八刀；保持每敵原 C 對應傷害預算及 Boss 抗性，解除全域傷害名額造成的漏敵問題（因此密群總輸出可增加，須量測）。持續在穴內完整受擊者須 8/8；提前死亡、離開、免疫及收尾入穴各自記錄，不追打穴外；維持已通過的旋轉與消散。逐敵收據至少覆蓋 30 怪，驗證命中分布、重疊與同拍多敵。
- 妖絲 D2：不依敵人位置或綁定端點成網。改為固定世界座標、多角形蛛網面域；合法普通敵人進入整個面域（包括網格空白）立即減速至原速度 20% 以下，留在面域每秒持續扣血，離開即解除本技能減速；Boss／特殊免疫及重甲例外分開設計、測試，不無限疊加或穿牆。檢查多角形實際面域與 raster 蛛網可見範圍一致、密群／狹路／空地／單王、離場解除及自然跑關區控。數值為 DEV 候選，不擅自正式化。
- 妖毬 D2：保留 Lv5 三毬、八次牆面反彈及既有真實地形掃掠；敵人不造成反射、不消耗牆撞次數。每段真實移動路徑上的合法敵人皆受傷及擊退，防重複逐幀命中、無限貼牆刷傷；同敵合理分離再入可重新命中，Boss 抗擊退與傷害上限。加入沿實際分段反射路徑的短暫 raster 殘影（劍氣般、牆角清楚轉折），不要用穿牆直線或大型爆炸。測試空曠／密群／京都／竹林、高速穿敵、牆角多反射、有效傷害及物件／幀耗。
- 派工計畫：Cortex-Astra 主工程（獨占共享技能／移動檔）；Grok 唯讀獨立審查；Codex Sol 短修、整合與回歸（待 Astra 釋放 writer）；AGI 在切割節奏確定後製作音效。現行 AGENTS.md 最多兩名 Agent 同時作業、同檔單 writer，保留 A/B/C/D；D2 獨立 DEV、固定種子 1201/2524、聚焦及現行回歸、未提交推送部署。本輪由 Herdr Bridge 任務 yokai-d2-001 的唯一 writer 完成工程，後續由 Grok 獨立審查。

## 2026-12-03｜第三輪技能機制 D，等待玩家試玩

- 集中 DEV 已提供旋風絞殺、定身殺陣、冰魄撞球（8／6 撞）。可在 Lv3–5 切換 A/B/C/D，初次載入預選 A。[試玩入口](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance)
- 種子 1201、2524，共 42 場原生八秒短測。Chrome 切換與正式入口隔離 4/4，聚焦 14/14，現行回歸 1,575 PASS、0 FAIL、1 既有 TODO。圖音、手感、自然跑關與真 iPad 交由玩家驗收。[數據與限制](scratch/balance-round2/report.md#第三輪-d-機制驗收)

## 2026-12-03｜玩家再驗收：封印釘火星、靈針音檔及三招機制重製

- 封印釘 B2 火星移至前景層，18 道、0.40–0.62 秒、同幀預算 42；Lv3/4/5 的透明邊界補償沿用。受控前景測試確認新舊傷害一致，真實畫面待玩家再驗收。
- 靈針 B3 隔離 DEV 預設讀取玩家新放置的正式路徑 burst MP3，原合成試音以 `needleAudio=trial` 比較；新檔 480 ms，素材清冊標記待核准。現行回歸 1,570 PASS、0 FAIL、1 既有 TODO；聚焦 14/14，素材清冊通過。仍待耳聽，不擅自正式化 B3。
- 三招新增 D 候選需求（實作見上方第三輪收據）：Lv5 風穴改為入穴起連續 7–10 刀（初案 8 刀），總傷害預算保持 C 基準，輕怪外圈旋轉、重怪緩慢向中心；妖毬以真實地形及敵人碰撞反射 6–8 次、命中擊退；妖絲普通端點敵定身、固定蛛網、穿線傷害與緩速，Boss 保留抗性。保留 A/B/C、隔離 DEV、候選待玩家，不提交部署。

## 2026-12-03｜玩家驗收後第二輪戰鬥精修，本機 DEV

- [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance) 的風穴、妖絲、妖毬都可切 A/B/C，預選 A 現行。風穴另有 C＋衰減終爆。正式三招仍走原路徑。
- 兩種子 220 場。密群風穴由 84.28 增至 B 264.28／C 315.68 牽引或維持怪物秒，京都 B 比 C 少受擊扣油。妖絲 C 的單王有效傷由 45.29 升至 74.91。妖毬 C 的密群平均擊倒由 0 升至 7，京都由 1 升至 11。 [候選設計與逐招收據](scratch/balance-round2/report.md#玩家驗收後第二輪戰鬥精修2026-12-03)
- 聚焦 9/9、Chrome Lab 13/13。現行回歸 1,569 PASS、1 既有 TODO、1 FAIL，新增的靈針 MP3 尚未列入正式清冊。實體 iPad、自然跑關及最終手感仍待玩家。 [回歸](scratch/balance-round2/combat-refinement-regression.log) · [Chrome](scratch/balance-round2/combat-refinement-chrome.log)

## 2026-12-03｜玩家回饋複查，本機

- 靈針 B3 Lv5 每輪改播一次獨立 burst 試音，缺檔退回一次單發音。桌面／觸控 Chrome 實際重疊峰值 1，滑動一秒峰值 2。高精進仍每輪出 10 支。結算沿用內附楷體，字形複核後改用「新高分！」。 [圖音規格](scratch/balance-round2/media-spec.md#玩家複查靈針-b3-與封印釘-b2)
- 封印釘 B2 完成 Lv3 三釘、Lv5 偏移預警與次爆的 16 幀交件規格，以及待人審的現役素材構圖。風穴近敵優先／副穴偏群只在量測夾具比較。妖絲與妖毬完成唯讀短測。 [構圖](scratch/balance-round2/player-feedback-seal-composition.png) · [診斷及候選](scratch/balance-round2/report.md#玩家回饋複查2026-12-03)
- 固定兩種子共 36 場，聚焦 20／20、現行 1,561 PASS／0 FAIL／1 既有 TODO、Chrome 11／11。真機、正式音檔及封印釘正式新幀待驗收。未暫存、提交、推送或部署。

## 2026-12-03｜全技能隔離精修與構築研究，等待玩家驗收

- [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=balance) 提供十三招、關卡、等級、變異、種子、四技能與戰鬥摘要。封印釘預設 B2「按敵留釘」，靈針 B3 維持候選。其餘九招 A/B 可比較，妖毬優先保留現行。正式技能平衡及已核准妖刀、雙狼沿用。
- B3 14 種子獨立核對密群差異、京都重甲扣油及高精進排程。封印釘 1,800 場完整矩陣，其餘九招 12,312 場。完成十三招定位、兩規格各 220 構築與 17 組深入、八關原生壓力 384 場。 [工程總報告](scratch/balance-round2/report.md) · [量測表](scratch/balance-round2/results.md) · [構築明細](scratch/balance-round2/builds-final-summary.log)
- 修正離場殘留投射物、特效及靈玉。聚焦 21／21、現行 1,559 PASS／0 FAIL／1 既有 TODO、Chrome Lab 17／17。 [圖音製作清單](scratch/balance-round2/media-spec.md) 待手感確認後打樣。真實裝置及自然配送／跑關待玩家，未提交、推送或部署。

## 2026-12-03｜C2-C 靈針精修完成工程驗收，B3 待玩家

- [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2c) 預設 **B3 疾輪聚針**。同頁保留現行、C1、A、B 與節奏較緩的 B2 35%。Lv3／4 補針 35%，Lv5 八向加兩支 72% 聚針，發射當下重新選方向，整輪約 1.10 秒。正式模式仍用既有靈針與天狐雷。
- 八種子完整矩陣與診斷共 2,904 場／39,780 模擬秒。B3 停走單王 109.4→142.2，持續移動密群平均 0.4→83.1 殺，360 距離 30 秒 375.3（現行 Lv4 為 236.9）。京都折返多扣 23 點油，由玩家確認操作取捨。 [工程報告](scratch/c2-c/report.md#c2c-refinement) · [完整對照](scratch/c2-c/refinement-tables.md)
- 聚焦 16／16，現行回歸 1,554 PASS／0 FAIL／1 既有 TODO，Chrome Lab 12／12。完成 [圖音規格與提示詞](scratch/c2-c/design.md#c2c-media)，玩家驗收戰鬥後才打樣。實體 iPad／手機、自然跑關及耳聽待驗。未提交或部署。
- 依原優先順序唯讀預研封印釘，重跑 60 場現行基準，保留 0.32 秒與偏移 76 兩案給後續比較。 [基準及候選提案](scratch/c2-c/report.md#seal-nail-preflight)

## 2026-12-03｜C2-C 靈針隔離候選 A/B 初測

- [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2c) 四模式、Lv1–5、四變異、三套四技能、100／240／360 王距離。僅 loopback 隔離演練有效，正式靈針及天狐雷不變。
- [414 場量測與分析](scratch/c2-c/report.md) 共 5,724 模擬秒。A 清群走位較穩，但遠王仍不及原 Lv4；B 遠王改善、Lv3/4 聚針過強且 Lv5 退步，移動王傷下降。兩者暫不定案。推薦 B2 降低中階延遲針傷、修正移動時的聚針瞄準，再量測；未實作 B2。
- C2-C 新聚焦6/6、Chrome 專項1/1；加入新測試後完整現行回歸1,544 PASS／0 FAIL／1 既有 TODO。實體及自然通關待玩家，未生成圖音、不提交部署。

## 2026-12-03｜C2-A／C2-B 正式入口驗收（本機）

- 無參數首頁的受控戰鬥已驗到雙狼成長、V3.2 放大狼嚎、妖刀 82% 近刃與獨立風刃、Boss 近刃 ×0.5、八向腳點及夜行典籍。保留集中 DEV 的各版比較。 [式神規格](docs/LATE_SKILL_MUTATIONS_20261121.md#c2-a-v32黑狼三波長嘯) · [妖刀規格](docs/GAME_DESIGN_MASTER.md#c2-b-妖刀-lv5-雙段斬擊)
- 正式新增 62 份圖音，逐檔核對 SHA256。八張覺醒黑狼跑步及撲咬圖使用獨立檔名，保留既有通常動作。既有金青風刃重用，近刃重音沿用命中備援，錄音列後續製作。 [正式清冊](assets/img/skills/skill-refinements-manifest.json) · [音效待辦](docs/SFX_SOURCE_AUDIT_20261107.md#妖刀近刃音效待辦)
- 本輪聚焦 73 PASS，現行回歸 1,538 PASS／0 FAIL／1 既有 TODO，Chrome Lab 8／8，清冊 1,746 檔／151 aliases/copies 通過。另以啟用 Service Worker 的 Chrome 驗證正式快取及離線圖音回應。實體 iPad／手機及自然通關待驗，尚未部署。 [測試收據](docs/TEST_SUITE_STATUS.md)

## 2026-12-03｜C2-A／C2-B 玩家核准，正式路徑整合；C2-C 設計啟動

- 玩家正式核准雙狼 Lv3 成長及 Lv5 V3.2 放大狼嚎、妖刀 V2 82%／Boss 近刃 ×0.5／large 比例。本機正式模式已接入，不須 review URL；舊比較方案與原收據保留。
- 正式清冊 62 項（式神 43 張、妖刀 10 張、8 張覺醒黑狼動作及狼嚎原聲），逐檔 SHA256 相符。專屬近刃重擊音效列入集中音效批次，現有 fallback 不阻塞。
- 本輪重跑專項 45 PASS／0 FAIL、完整 1,535 PASS／0 FAIL／1 既有 TODO、Chrome Lab 7／7，資產清冊 1,746 檔／151 aliases/copies 通過；無 DEV URL 的 VM 驗到 Lv3 雙狼及近／遠刃分段命中。實體 iPad／手機效能與自然通關仍待驗。Chrome Lab 為 DEV 比較，不視為正式入口實機長局驗收。
- [C2-C 靈針現況與候選設計](scratch/c2-c/design.md)：先比較八方疾輪及疾針雙段輪射；尚未實作新候選或重新量測，不修改正式靈針或天狐雷。沒有提交、推送、部署。

## 2026-12-03｜C2 狼嚎持續擴張與妖刀近刃 ×1.5（本機 DEV，待玩家驗收）

- **黑狼 V3.2** 可切換原聲浪／放大修正版。三波在約 0.62 秒內持續外擴並同步淡出，畫面半徑上限從 280 擴至約 370。Chrome 在桌面、平板及手機橫向視窗驗證逐幀外擴，首波恐懼判定維持半徑 280 與 0.36 秒擴散，後兩波純演出。 [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v32) · [驗收紀錄](scratch/c2-a/report-v31.md#v32-連續擴張)
- **妖刀** 可切換原比例／目前新版／紅色近刃 ×1.5。放大基準為目前新版，金青風刃同為 160×442。八方向、腳點、tilt=.60 與 Boss 預警經 Chrome 檢視，66 組三方案逐場戰鬥量測一致。 [近刃 ×1.5 試玩](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2b&katanaArt=1&katanaRatio=large) · [驗收紀錄](scratch/c2-b/report.md#近刃-15-倍)
- 聚焦 78 PASS、完整現行 1,535 PASS／0 FAIL／1 既有 TODO、Chrome Lab 7／7。實體裝置及玩家美術手感待驗。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-03｜C2-A 狼嚎與式神成長、C2-B 近身特化（本機 DEV，待玩家驗收）

- **黑狼 V3.2** 三道墨波 alpha 提至 0.96／0.8256／0.7008，以 0.26 秒二次曲線淡出。三波出現於 0.30／1.05／1.80 秒，2.65 秒動作鎖定。首波原 280 半徑與 0.36 秒擴散，普通怪／重甲恐懼 2／1 秒；後兩波純演出。Chrome 三波實繪通過，改前改後 52 筆量測逐筆一致。 [集中 DEV](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v32) · [驗收紀錄](scratch/c2-a/report-v31.md#v32-透明度微調)
- **式神成長** 兩狼自 Lv3 各自撲咬、遊蕩與分流，Lv4 強化，Lv5 才覺醒 V3.2。集中 DEV 提供五個等級、新舊成長與三套構築。五種單招固定敵群、兩個種子，Lv2→5 有效傷害逐級上升，擊殺與扣油無倒退。三套四技能的部分短窗結果仍受敵人站位與暴擊波動影響。 [技能規格](docs/LATE_SKILL_MUTATIONS_20261121.md#式神成長精修本機-dev待玩家驗收) · [172 場量測](scratch/c2-a/report-v31.md#式神成長曲線)
- **妖刀近身特化** 紅色近刃沿出刀方向放大 24%、另一軸放大 8%，金青風刃保留 160×442。Chrome 驗證八向、腳點、tilt=.60、Boss 預警降亮及缺圖備援。66 組新舊比例戰鬥結果逐場一致。 [妖刀新舊比例](http://127.0.0.1:8834/?dev=1&stageLab=1&skillLab=expansion&review=c2b&katanaArt=1&katanaRatio=new) · [驗收紀錄](scratch/c2-b/report.md#近身特化微調)
- 聚焦 76 PASS、完整現行 1,533 PASS／0 FAIL／1 既有 TODO、Chrome Lab 7／7。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-03｜C2-A 黑狼 V3.2、C2-B 妖刀視覺比例（本機 DEV，待玩家驗收）

- [集中 DEV 比較](http://127.0.0.1:8832/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v32) 提供黑狼 V3.1／V3.2、妖刀原比例／新比例。玩家已核准的 V3.1、妖刀 V2 82% 戰鬥數值與十幀美術列為比較基準。
- 黑狼完整長嘯 2.65 秒，0.25 秒播放一次原聲，0.30／1.05／1.80 秒各出一波，僅首波恐懼。七秒冷卻與白狼獨立作戰沿用。固定種子 26 組短窗顯示撲咬下降，純 Boss 傷害一致，群怪結果依敵群及構築而異。 [規格](docs/LATE_SKILL_MUTATIONS_20261121.md#c2-a-v32黑狼三波長嘯本機-dev待玩家驗收) · [量測](scratch/c2-a/report-v31.md#v32-長嘯候選)
- 妖刀近刃向內加厚，風刃依實際前緣與世界投影收窄。八向與 Boss 預警受控實繪通過，66 組固定種子戰鬥資料逐場一致。專屬近刃音效待補檔。 [規格](docs/GAME_DESIGN_MASTER.md#c2-b-妖刀-lv5-質變本機-dev) · [量測](scratch/c2-b/report.md#近大遠小候選)
- 聚焦 38 PASS、完整現行 1,528 PASS／0 FAIL／1 既有 TODO、Chrome Lab 6／6 且零瀏覽器錯誤。密群中狼嚎墨波維持單幀最多 1 圈，妖刀特效峰值增加 1 次 raster 繪製。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜資產回歸修復（本機）

- 清除已退役覺醒印的圖片請求及 HUD／升級畫面殘留。恢復 32 張仍有載入／備援用途的同雜湊原圖，記錄 42 張退役資產及原始 SHA256。B12／B13 契約核對現役真圖，Worker 資產版本和清冊已同步。 [六項根因與初現時間](scratch/c2-b/regression-root-causes.md)
- 完整現行 1,525 PASS／0 FAIL／1 既有 TODO，聚焦 138 PASS，Chrome Lab 5／5，退役 SVG 請求 0。原 R8 覺醒印三項列為歷史案例，原斷言保留。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜C2-B 妖刀 V2 美術整合（本機 DEV）

- 玩家五項戰鬥手感驗收全數通過，鎖定 V2 82% 與 Boss 近刃 ×0.5。近刃六幀及命中四幀已按供稿雜湊接入，中心錨點、八向投影、出刀與扣血同幀均已驗證。玩家後續核准十幀美術，既有金青風刃沿用。 [核准比例試玩](http://127.0.0.1:8832/?dev=1&stageLab=1&skillLab=expansion&review=c2b&katanaArt=1) · [驗收與量測](scratch/c2-b/report.md#v2-美術整合)
- 同揮最多兩處候選命中，相距至少 48 世界單位。第 3／4 幀的合成 alpha 為 0.72／0.82，疊加於供稿本身的透明度。專屬重音槽待音檔，目前用既有命中聲，同揮最多一個重音。
- 整合前後 315 場量測逐欄相同。完整回歸與接手基準同為六個素材相關 FAIL，既有 Chrome Lab 受已移除 SVG 的 404 影響。 [測試與阻塞證據](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜C2-B 妖刀 Lv5 雙段斬擊 V2（本機 DEV）

- 貼身近刃與主風刃獨立記帳，重疊可各命中一次。近刃基準 193、約 140°，可測 82%、90%、100%，沿用暴擊及被動。近刃自帶擊退在主風刃碰撞後放行，普通／重甲 32／18，同敵至少間隔 1.05 秒。Boss 能吃近刃，試玩係數 0.5，免疫擊退。 [戰鬥與量測](scratch/c2-b/report.md#雙段斬擊-v2)
- 建議先試 82%。96 密群站定從 V1 的 38.5 殺增至 71 殺，京都站定扣油由 110 增至 158。固定 100 距離單王由 99.2 增至 131.6，360 距離仍為 99.2。315 場主比較另加 12 場無 Boss 近刃減傷對照。 [含四張變異與構築的明細](scratch/c2-b/report.md#v2-量測)
- [C2-B DEV](http://127.0.0.1:8829/?dev=1&stageLab=1&skillLab=expansion&review=c2b) 增加三檔 V2、100／360 單王和累計近刃／主風刃／雙段／十字命中。V2 82% 與 Boss 近刃 ×0.5 的五項戰鬥手感已由玩家通過。初版聚焦 90 PASS，完整回歸 1,523 PASS／0 FAIL／1 既有 TODO，Chrome 5／5。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜C2-B 妖刀 Lv5 近刃護身（本機 DEV，待玩家試玩）

- 歷史 C1 密群與京都結果重現，53 筆可配對樣本的數值吻合。Lv4 逐體掃近身扇區，現行 Lv5 改為每道六體的飛斬，因此京都及密群的近身傷害下滑。精修保留飛斬，加入 193 半徑前扇護刃，普通／重甲擊退 32／18，單敵擊退至少隔 1.05 秒。 [根因與歷史核對](scratch/c2-b/report.md#根因與-c1-重現)
- 214 場比較中，精修的 96 密群定點有效傷由現行 477.5 升至 4,171.2，京都定點扣油由 126 降至 110。360 距離單王傷害同為 101.2。密群及重甲移動扣油仍高於現行，兩套含式神 V3.1 的四技能在京都各有取捨。 [量測、變異與美術音效交接](scratch/c2-b/report.md)
- [C2-B 集中 DEV](http://127.0.0.1:8829/?dev=1&stageLab=1&skillLab=expansion&review=c2b) 可重置比較 Lv4、現行 Lv5、C1、精修，支援斬擊診斷、四張變異與兩套四技能。聚焦 85 PASS，完整回歸 1,518 PASS／0 FAIL／1 既有 TODO，Chrome 5／5。候選等待玩家手感、美術與音效驗收。正式版本維持現行妖刀。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜C2-A V3.1 狼嚎波前（本機 DEV，戰鬥實機七項通過）

- 三批九組共 43 張透明 WebP 已整合並通過 Chrome 實繪。白狼尾焰左右方向、黑狼狼嚎畫格、薄墨波與恐懼同步、原聲單次播放皆有驗收收據。保留原清冊 12 筆，另記 43 筆來源、錨點與 SHA256。47 場美術整合前後量測逐筆相同。 [集中 DEV 試玩](http://127.0.0.1:8827/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v31) · [美術整合驗收](scratch/c2-a/report-v31.md#美術整合驗收)

- 白狼普通怪傷害降至最大 HP ÷4、重甲 ÷8，Boss 係數仍為 2.25。黑狼前搖 0.25 秒，隨後播放玩家提供的原聲與展開蒼紫墨波，0.36 秒到 280，敵人於波前交會時才受恐懼。 [V3.1 演練](http://127.0.0.1:8827/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v31) · [技能規格](docs/LATE_SKILL_MUTATIONS_20261121.md)
- 單招密群 12 秒擊殺 92.5 → 91.5、扣油 62 → 93；京都清場 8.08 → 9.97 秒、扣油 35 → 40。三套四技能的密群擊殺均降低，扣油有升有降。Chrome 驗到波前和恐懼同步及原聲單次播放。回歸 1,512 PASS／0 FAIL／1 既有 TODO。 [47 場對照與驗收](scratch/c2-a/report-v31.md)

## 2026-12-02｜Phase C3-A 八關 Boss 個性化與戰鬥機制重製（未來待辦）

- 排程為 **C2 十三招技能精修 → C3-A 八關 Boss 重製 → C3-B 全關卡平衡**。C3-A 啟動時先盤點各關現況與已核准的 Boss 招式、素材，保留已核准內容，再逐關重製。
- 尾王各有專屬性格、招牌技能、核心機制與應對方式，以及專屬出場、階段轉換及擊敗演出。前三波可共用基礎架構，各自仍有辨識度。
- 難度以可讀的前搖、連段、收招硬直、反擊窗口及走位為主。招式配合各關地形、氣候與妖怪主題，不同構築可在不同 Boss 戰中各有優劣。 [Boss 設計原則](docs/GAME_DESIGN_MASTER.md#phase-c3-a-八關-boss-個性化與戰鬥機制重製)

## 2026-12-02｜Phase C4 長期養成（候選待辦）

- 啟動條件為完成十三招主動技能平衡、Lv5 質變與關卡平衡。第十四招強化型主動技能暫緩。養成循環為日語學習 → 單字收藏 → 成就獎勵 → 金幣消費 → 奧義解鎖 → 關卡挑戰。
- 秘傳奧義以遊戲金幣永久解鎖，出戰前裝備一招。奧義欄位、專屬量表與局內四槽、御守、抽卡池各自運作。量表暫列時間、配送成功及 Boss 擊殺，滿後手動施放。商城價格、充能及各奧義強度待 C4 設計。
- 以圖鑑 4/4 印記建立主題收藏及關卡全收藏、聽辨精通、全圖鑑成就。可領金幣及稱號，稱號顯示於主選單與結算。跨關同詞只計一次，永久存檔每項限領一次，新增題庫保留既得印記與獎勵。 [長期養成規格](docs/GAME_DESIGN_MASTER.md#phase-c4-長期養成候選需求)

## 2026-12-02｜構築相性設計原則

- 玩家四技能實測發現，淨化靈陣推散敵群，降低白狼每次穿梭的命中數及清場效率。保留這類由技能作用和敵人站位形成的取捨。後續平衡同步比較單招強度、構築相性與關卡適性，組合收益與取捨沿用既有戰鬥機制。 [遊戲設計總綱](docs/GAME_DESIGN_MASTER.md#構築相性與平衡)

## 2026-12-02｜C2-A V3 迅雷／冥牙（本機 DEV，待複驗）

- 白狼獨力穿梭群攻，黑狼單體撲咬、破甲與狼嚎。共用傷害入口只套一次破甲，非 Boss 的兩狼比例傷照原公式；恐懼實測停走與停射，保留外力擊退。無敵人時兩狼按獨立種子在玩家周圍遊蕩、停留和追趕。 [V3 演練](http://127.0.0.1:8826/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v3) · [技能與九組美術交接](docs/LATE_SKILL_MUTATIONS_20261121.md)
- 同種子單招 96 密群，V2 9.12 秒清完，V3 12 秒擊殺 92.5、恐懼覆蓋 26.4%。京都 6.55 → 8.08 秒，敵方扣油 25 → 35；單王傷 25.20 → 88.74。三套四技能各測密群與京都，護身與清場取捨因構築而異。 [67 場固定敵群及瀏覽器收據](scratch/c2-a/report-v3.md)
- 完整回歸 1,510 PASS／0 FAIL／1 既有 TODO，聚焦 65 PASS，Playwright Lab 4／4。Chrome 驗 22 秒遊蕩、試作畫面、四方案切換、三套構築與存檔隔離。

## 2026-12-02｜C2-A V2 流星雙狼（本機 DEV，待複驗）

- 普通怪／重甲每趟按最大 HP 結算約 V1 的三分之一，首領係數 0.75。兩狼對同一敵人的擊退至少間隔 0.65 秒。密群平均清場 4.42 → 9.12 秒、京都 2.90 → 6.55 秒；兩者仍在 12 秒內清完。 [V1／V2 量測](scratch/c2-a/report-v2.md)
- 本體寬 168，正常 alpha 1。尾焰延至 220，三道淡殘影、獨立逐敵命中閃光。護衛點橫向各 120，以 42／12 遲滯跟隨，窄巷可採縱向。V1、V2、現行撲咬可切換。 [V2 演練](http://127.0.0.1:8826/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v2) · [技能規格](docs/LATE_SKILL_MUTATIONS_20261121.md)
- 完整回歸 1,503 PASS／0 FAIL／1 既有 TODO，聚焦 58 PASS，Playwright Lab 4／4。Chrome 驗過 22 秒跟隨、本體與動作繪製及存檔隔離。

## 2026-12-02｜C2-A 流星雙狼（本機 DEV，待玩家驗收）

- 秘術演練可即時切換現行 Lv5 撲咬與流星穿梭。兩狼獨立移動、蓄勢、掃過實路並連續轉向；每趟每敵一次，無命中上限。四張變異與六個雙卡搭配通過。 [本機演練](http://127.0.0.1:8826/?dev=1&stageLab=1&skillLab=expansion&review=c2a) · [技能及美術音效交接](docs/LATE_SKILL_MUTATIONS_20261121.md)
- C1 同條件下，96 密群擊殺 21.5 → 96，受傷扣油 126 → 10；京都街口擊殺 21 → 36，受傷扣油 110 → 0；單王有效傷 64.8 → 75.6。72 個聚焦樣本含 40 秒重召，34 筆舊制樣本與 C1 相符。 [量測對照](scratch/c2-a/report.md)
- 玩家提供的四張黑狼攻擊原圖移入 DEV，SHA256 相符。B3 黑狼跑步只在穿梭候選使用。白金／蒼紫鬥氣及音效先用現役素材製成試作，定稿待人審。 [原版／候選連續動畫](http://127.0.0.1:8826/c2-a/)
- 共用工作樹完整回歸 1,497 PASS／0 FAIL／1 既有 TODO；聚焦 52 PASS、既有 Playwright Lab 4／4，清冊 1,726 檔／151 別名通過。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜C1 十三招技能健檢（本機，待驗收）

- 以 12 秒固定窗、七種敵群、兩個種子比較十三招 Lv4／Lv5，另測移動、360 距離單王及 52 張變異。妖刀由近身群掃轉六體飛斬，密群護身落差最明顯。靈陣的地面緩速、陰陽符的濺射、毒香的混亂對京都密群有不同優勢。 [評分與逐招定位](scratch/c1/report.md) · [量測對照](scratch/c1/comparison.md)
- 現有 DEV 秘術演練新增十三招單招與妖刀 Lv1 基線。Lv5 可切妖刀近刃護身、靈針八方補針、封印釘迅速二重破封。正式難度、抽卡與成長沿原規格，AutoPlay V1 為預設，其餘策略保留研究證據。 [本機驗收入口](http://127.0.0.1:8015/?dev=1&stageLab=1&skillLab=expansion&review=c1)
- 落雷可見命中、音效與扣血同幀；修正靈針、天狐雷說明及封印釘正式二段規格回報。B3 素材候選仍待驗收，第五、六關四首 BGM 來源維持 USER_INPUT_REQUIRED。
- 聚焦 93 PASS、Playwright 4／4。共用工作樹因四張新到的未登錄黑狼候選而有 1 個資產 FAIL；隔離排除該資料夾後，完整回歸 1,491 PASS／0 FAIL／1 既有 TODO，1,726 檔／151 別名通過。 [測試狀態](docs/TEST_SUITE_STATUS.md)

## 2026-12-02｜A6 戰鬥診斷、B3 素材候選（本機）

- 玩家約三局通關一局，確認百鬼京都定位為「群體火力與敵群控制檢定」。保留街口匯流、多方向包圍、原普通怪血量／傷害／密度與帶隊強化。構築優劣可依關卡而異，Bot 用於重現及評估策略。玩家另指出首個 Lv5 是護身的重要成型點，已增記首 Lv3／4／5、首醒技能、前後 30 秒清怪／受傷／拾玉／淨燈油，以及集中或分散投入。舊收據缺少逐秒清怪、撿玉的時間窗。 [遊戲設計總綱](docs/GAME_DESIGN_MASTER.md#百鬼京都的難度定位)
- 幽世渡口固定 120／180／240／360 遊戲秒追 XP、掉落、地上與過距移除、燈油、構築、配送及擊殺。收支相符。兩個配對 seed 的安全拾玉在後段均多取得 XP，效果隨局況變動。候選為獨立旗標，現行 V1 為預設，V1.1／V2 原策略保留。 [A6 報告與固定時間表](scratch/a6-b3/a6-report.md)
- A6 共 12 局有效定點試玩，7 局達 360 秒、5 局死亡，52 個 XP 固定點核對一致。沒有進行新增完整長局。京都 V1 歷史勝局首 Lv5 為妖刀 431.40 秒，本輪定點局均未達 Lv5。撤退與集中候選有局部改善，也有相反結果或升階較慢。無候選升為預設。排程切換時曾短暫超過八局並行，停止及未結算資料已保留，補跑採獨立程序。 [逐策略結果](scratch/a6-b3/a6-report.md)
- B3 原版與候選集中預覽。五支高峰值音訊候選實測 −1.6 至 −1.1 dBTP，四首循環附原版／候選接點試聽。雨港木板、水壺透明、潮目頭頂、黑白狼錨點／黑狼殘片及四字月星楷補字都可比較。正式資產保留現況。 [集中預覽](http://127.0.0.1:8815/a6-b3/) · [B3 數據](scratch/a6-b3/b3-report.md)
- 京都／雪寺現役四首 BGM SHA256 確認與 HEAD 一致，舊製作紀錄對應前版。四首來源狀態均為 USER_INPUT_REQUIRED，京都戰鬥曲另需 Cover 底曲權利證據。 [四首來源清冊](docs/STAGE58_AUDIO_PRODUCTION_20261126.md#2026-12-02第五六關現役配樂來源核對)
- 現行回歸 1,483 PASS／0 FAIL／1 既有 TODO，Playwright Lab 3／3、B3 桌面與 390 px 檢查、資產清冊 1,726 檔／151 別名通過。實機試玩、音樂循環、讀圖與美術仍交玩家驗收。

## 2026-12-02｜A5 精準診斷與 B2 素材健檢（本機）

- A4 第五關 14／20 局死於 180–360 秒。正式碰撞重建，九個街口、18 個取貨點、54 個答案墊均連通；各策略重跑合計 322 段持續輸入樣本無低位移。主要見普通怪接觸與多方向追蹤匯流。玩家驗收重點為街口讀圖、遮擋與擁擠時的逃路。
- 第七關 A4 的 10 局零升階中，7 局沒出現 Lv2–5，3 局各有一次讓給生存被動。9 局仍有新武器。零升階組撿玉 XP 中位 298、技能擊殺每分鐘 23.5，有升階組為 720／47.7，取貨至答對的遊戲秒中位近似。正式抽卡規則維持原樣。
- A4 的 46 局皆到 1080 秒牆鐘上限。13 局沒擊倒前王而未出終王，33 局終王仍活著，其中 32 局還有前王。初版 V1.1 在第五、七關四組均比 V1 早死，低壓夜行町對照提早約 25 秒通關。縮窄版 2／4 局達 360 秒，V1 為 4／4，維持 V1 預設。共 10 個完整有效終局和 6 個 360 秒診斷。CLI 可脫離 Codex、以 `--resume` 逐局續跑並跳過有效 seed、以 `--quiet` 減少日誌。 [A5 診斷及配對表](scratch/a5-b2/a5-report.md) · [工具操作](docs/README.md#autoplay-lab-v2-與平衡分析)
- B2 唯讀解碼 1,229 張圖及 492 段 MP3，驗 5 個隨附字型；八關桌面／模擬觸控與直式樣本共 17 份、611 條成功素材 URL。高優先為第 5、6 關四首配樂的來源雜湊及現役高真峰值 SFX。另有雨港木板接縫、潮目邊緣、狼幀底線及雪寺水壺去背疑點。清冊 1,726 檔／151 別名通過。 [問題排序及縮圖](scratch/a5-b2/b2-report.md)
- 本機現行回歸 1,479 PASS／0 FAIL／1 既有 TODO，Playwright 3／3。正式數值與資產原樣保留。待實體 iPad／手把、自然跑關、聽感、美術及商用來源驗收。

## 2026-12-02｜A4 AutoPlay Lab V2 與平衡分析

- 重建 A3 的 40 局末段資料。第五關五局最後一擊皆為普通妖怪，四局死於 294–333 遊戲秒。第七關為兩局受擊、兩局燈油耗盡、一局配送超時，合計零 Boss 擊殺。舊資料只有稀疏位置與燈油、輸入變更及最後一擊，密度、逐次傷害與碰撞仍無法回推。三局超時遊戲時鐘均前進，約 59.9 FPS。第六關第三波未擊倒，另兩局第八關終王仍存活。
- V2 已接入敵群與移動預測、逃逸、衝刺落點、技能距離與選卡，保留 V1。新收據增加受擊、實際選卡與末段密度、碰撞地形、結界及燈油資訊。
- 第五關 75 秒基準完成 1／2／4／8／16 無頭與獨立可見單局。建議 8 Bot，合計每牆鐘秒 7.20 遊戲秒，每局遊戲秒／牆鐘秒 0.928；16 Bot 每局 0.877。單一可見 Chrome 59.54 FPS。監控頁已驗證停止一局並保留結果，下一局佇列取消。 [實驗工具](docs/README.md#autoplay-lab-v2-與平衡分析) · [監控頁](http://127.0.0.1:8796/)
- 初版六組同 seed 比較中，V2 在第五、七關四組皆延長存活，第一關兩局均超時。調整低壓走位、交戰距離與主武器取卡後重驗三組。九組合計 V1 四勝、V2 零勝，維持 V1 為工具預設。修訂版 V2 八關各 20 局，共 43 勝、71 死、46 超時、0 卡死。原批第二關 seed 2531 一次 Chrome 資源錯誤，保留原收據，單 Bot 同條件補跑通關後納入有效樣本。160 局均核對隔離 DEV 存檔。現行回歸 1,477 通過、0 失敗、1 既有 TODO，Playwright 3/3。 [分析報告](scratch/tool-lab-autoplay/a4-audit/report.md) · [JSON](scratch/tool-lab-autoplay/a4-audit/summary.json) · [批次監控](http://127.0.0.1:8796/?batch=a4-batch)
- 第五關 20 死，僅一局擊倒第一波 Boss。死亡時間中位 313.68 秒，末段 220 世界單位內的峰值敵數中位 35.5。建議優先切分 180–360 秒的普通怪接觸與出口路線，用相同 seed 比較現行通道與可繞行候選。第七關兩勝，10/20 局沒有主動武器升級，建議先比較取貨路線、首升成型率、逃逸路線及讀題結界逾時。46 局超時中，33 局終王仍存活，13 局終王未出場，先驗證先王門檻的提示及戰鬥目標選擇。這些是實驗候選，正式數值維持原樣。
- 十三招與各被動、變異卡的觀察資料已產生。精進卡無自然實戰樣本，技能組合的同條件分層沒有達到四組樣本門檻，僅保留共現傷害與 Boss 表現。可用相同種子與預設武器取卡策略做後續受控比較。
- V2 新手、普通各完成第一關 75 遊戲秒樣本，均達 Lv3 並成功配送一次，零瀏覽器錯誤。160 局平衡樣本使用高手策略。

## 2026-12-02｜開發工具鏈 A2＋AutoPlay Lab V1

- A2 已驗證 Knip 6.49.0、Tween.js 25.0.0、隔離的 CPython 3.12.14／rembg 2.0.88 CPU 推論。Codex 與 Codex-Friend 均為 0.172.0，從同一 repo 使用工具、15 項專案 Skills、AGENTS 與 CodeGraph。Mechflow 暫緩。
- 現有神弓六檔、冰毬三檔通過 FFmpeg 解碼，僅同步九筆資產雜湊與媒體快取修訂。現行回歸 205 檔，1,474 通過、0 失敗、1 既有 TODO。四個字型缺字已定位並查核同義文案的隨附字型覆蓋。 [工具與字型結果](docs/README.md#本機開發工具)
- A3 短測完成移動、衝刺、取貨、配送與升級。第一關 Chrome 可見視窗 seed 1201 正常結算，653.03 遊戲秒、Lv35、25 次配送全對、四位 Boss 全數擊倒、59.84 FPS、0 JS 錯誤。使用標準規則 DEV 及隔離存檔。 [逐局結果](scratch/tool-lab-autoplay/a3-stage1/night-town-1201/result.json) · [通關截圖](scratch/tool-lab-autoplay/a3-stage1/night-town-1201/won.png)
- 第一關無頭平行 seed 1202、1203 均正常結算，分別 634.13／568.42 遊戲秒，四位 Boss 全數擊倒，兩局均無 JS 錯誤。普通與新手短測也完成取貨配送。新手初次 100 秒內先答錯，延長短測後通過。第二至第八關依序 7/7 短測通過。 [多 seed 報告](scratch/tool-lab-autoplay/a3-stage1-multiseed/report.md) · [第二至八關操作相容性](scratch/tool-lab-autoplay/a3-stage-compat/report.md) · [執行命令](docs/README.md#autoplay-lab-v1)
- 八關各五局，seed 1301–1305，平行 16 Bot，共 13 勝、24 死、3 牆鐘超時、0 卡死、0 執行錯誤。各關勝局 5／1／1／2／0／3／0／1。40 局均驗到靈玉拾取與 DEV 存檔隔離。第五、七關尚無 Bot 通關證據，19 次受擊死亡的最後一擊均來自普通妖怪。第六關一局與第八關兩局到達 1080 秒牆鐘上限。批次自然流程未出現精進卡，該類選擇由策略測試涵蓋。 [批次報告](scratch/tool-lab-autoplay/a3-batch/report.md) · [JSON](scratch/tool-lab-autoplay/a3-batch/summary.json)

## 2026-12-01｜本機開發工具 A／B

- 固定 Playwright／Test 1.64.1、fast-check 4.10.2、sharp 0.35.5，Windows x64 以本機快取從 lockfile 乾淨安裝並驗證。現有 fontTools／FFmpeg 接入唯讀素材報告。八關平衡報告用同種子 1201 各抽 256 次，兩份 JSON 雜湊一致，換種後分布有變化。 [工具與上游來源](docs/README.md#本機開發工具)
- Chrome 158 的 DEV 鍵盤／妖絲束縛與靜態畫面各三次通過，人工置入像素差異時驗出 1,443 像素。現行回歸 1,469 PASS、2 個接手前已失敗的音檔清冊／媒體修訂檢查、1 既有 TODO。字型報告列出正式字型集合缺「濘蒼衛踢」。
- Knip、Tween.js 待專案能取得固定套件，rembg 待相容 Python 及權重來源確認，Codex-Friend 待確認本機入口。完整自然試玩、美術、聽感與實體裝置驗收仍待人審。

## 2026-12-01｜神弓聚氣定案與候選清理

- 玩家選定 Lv1–4 聚氣 C、Lv5 聚氣 C。本機正式路徑、清冊與媒體修訂已同步兩檔。玩家已找到替代音效，會自行放入正式路徑。已清理流星、穿透及其他未採用候選、對應連播與未使用的原始錄音，關閉候選試聽。保留原版備份和已採用聚氣的候選及來源。[正式聚氣來源授權](docs/SFX_SOURCE_AUDIT_20261107.md#2026-12-01破魔神弓蓄弦)

## 2026-12-01｜配送印記追查與第四關診斷（本機）

- 本機基於 `0b7f6e7`。確認舊詞庫改義後的同音詞共用收藏鍵，舊雨夜港町的兩枚「雨」印記會讓百鬼京都「糖果」首單誤出聽辨。可確認來源的舊印記保存在 `legacy:` 鍵，未能歸屬的彙總原樣保留。第四關 20 詞未命中這四個舊詞；原版及修正後 Chrome 正式流程皆未重現竹影迷宮回報。
- [竹影迷宮 DEV](http://127.0.0.1:8052/?dev=1&deliveryTrial=1&stage=bamboo-maze) 使用正式發單規則與隔離存檔。開發選關可下載最近 64 筆委託的 JSON，含發單快照、取貨題型、收藏來源、完成前後印記與 JS 版本。操作見[配送規格](docs/DELIVERY_MEDIA_PATHS.md#第四關-dev-重現與診斷)。
- 現行完整回歸 203 檔，1,469 PASS／0 FAIL／1 既有 TODO。正式發單覆蓋八關 1,400 個詞與印記組合。Chrome 受控驗過第四關逐印、跨局跨關與跨分頁、取消、錯答、逾時、重取、圖鑑及快取。實體 iPad 與玩家原始存檔未驗。未提交、推送或部署。

## 2026-12-01｜前六關新版配樂及圖鑑發布

- 使用者授權發布目前成果及前六關已更新的 MP3，含第四關竹影迷宮及第六關雪燈山寺各兩首新曲；第一、二、三、五關新版配樂已在 a73cf81。第七、八關維持既有曲目。
- 單字剪影已獲玩家驗收；發單印記與貨箱提示、戰鬥暫停圖鑑、八關 Boss 相對戰鬥曲 +4.5 LU 混音納入正式版。神弓全部正式 SFX 保持 a73cf81 原檔；武俠兵器候選等待下一批核准，不發布候選素材。
- 重建資產清冊及媒體快取，完整現行回歸 203 檔、1,465 PASS／0 FAIL／1 既有 TODO；原始 BGM 雜湊前後一致，正式 SFX 與前版無差異。



## 2026-12-01｜神弓武俠兵器音效候選（本機）

- 當時試聽提供四種音效各 A／B／C 三版、現行對照和 Lv5 三段連播。以可商用錄音分層剪輯，繩索與皮革模擬蓄弦，實錄弓弦、刀鋒和風切用於發射，木材、拳擊與金屬撞擊用於重擊。來源清單與 FFmpeg 剪輯資料保存在 Git 忽略的 scratch/hamaya-wuxia。
- Fish Audio MCP 已連線並搜尋弓弦、刀風與金屬撞擊。候選使用現成可商用錄音製作，未消耗付費生成點數；帳號餘額不記入公開 repo。
- Lv1–4 放箭已逐位元還原至裁剪前的 0.150 秒，清冊和媒體修訂只同步該檔，與 a73cf81 相符。Boss BGM +4.5 dB 設定保留。四個待選音效等使用者確認後再接入正式路徑。
- FFmpeg 解碼及峰值檢查通過。12 個單段真峰值 −18.6 至 −6.6 dBTP。Chrome 桌機播完 20 個入口，375px 視口驗過三版連播與單段播放。Boss 音樂 3 項聚焦測試通過。

## 2026-12-01｜神弓低階發射音及 Boss 混音修正（歷史試作；發射音已還原）

- 使用者確認單字剪影 OK。更正發射音需求為 Lv1–4：`hamaya__release.mp3` 裁掉開頭 45ms，4ms 淡入，.150→.1056s，原檔在 scratch/hamaya-release-trim/lv1-4-original.mp3。Lv5 從上一輪備份逐位元還原。更新單檔清冊與 SW，未納入製作中 BGM 變更。聽感待玩家確認。
- 依使用者回饋取消戰鬥／決戰等響的設計，八關現有音軌依 EBU R128 校準 Boss 相對戰鬥曲 +4.5 LU，保留 ±1 LU 容差及至少 1 dBTP 單軌餘裕；黃泉終戰亦增益，結算／一般戰鬥及 SFX 音量不變。維持語音／暫停 ducking 比例、交叉淡入淡出。63 項聚焦音訊測試通過，八關實測均 +4.50 LU、Boss 單軌峰值 −9.87～−6.17 dBTP。混音聽感與實體 iPad 待人審。第四、六關 BGM 尚製作中，未修改原音檔，換曲後須重測增益、清冊及快取。未提交部署。


## 2026-12-01｜戰鬥暫停圖鑑複驗與神弓發射音裁剪（歷史試作；發射音已還原）

- 公開站 a73cf81 尚未含剪影版本，本機 8052 已含。新增 Chrome 真實戰鬥→暫停→單字圖鑑→暫停回歸，桌面及模擬觸控均通過：0–3 印剪影、4 印彩圖、已知有圖項目不顯示封印。未修改收藏邏輯。
- 神弓 Lv5 發射音 `hamaya__release__lv05.mp3` 剪除開頭 .30s 降頻音，保留 .46s 並加入 8ms 淡入；原檔備份在 scratch/hamaya-release-trim/original.mp3，FFmpeg 解碼及單檔清冊／快取版本更新完成。其他神弓音效與待換 BGM 原樣保留，聽感仍待玩家確認。
- 工作樹完整回歸 1,462 PASS／3 FAIL／1 既有 TODO，失敗仍為第四、六關製作中 BGM 的清冊、快取與第四關響度，未放寬測試。本輪未提交部署。


## 2026-12-01｜配送貨箱印記與單字圖鑑剪影（本機）

- 核實雨夜港町首單。抽到已有 2–4 印的詞可立即出聽辨，0–1 印走文字。舊熟練度不會補印，既有收藏跨局、跨關及跨分頁保存。發單快照一直用到取貨，核心計數沿用原規則。沒有該次試玩的發單與存檔紀錄，無法判定玩家當時是哪一種情況。
- 取貨牌維持 196×58，明列目前收藏與第 3 印、第 4 印或複習。暖褐空心印記代表本次挑戰。聽辨貨箱在作答前仍遮住貨物內容，取貨只播一次題音。圖鑑未滿 4 印顯示墨黑 Alpha 剪影，缺圖才顯示「封」。第 4 印揭露原圖和詞義。見 [配送規格](docs/DELIVERY_MEDIA_PATHS.md#2026-12-01發單印記取貨與圖鑑剪影)及[圖鑑規格](docs/UI_COMPENDIUM_BUILD_REWORK_20261126.md#2026-12-01單字圖鑑剪影)。
- [PC 配送 DEV](http://127.0.0.1:8052/?dev=1&deliveryTrial=1&listenLab=1&stage=rain-port&marks=2&uiFont=hanwang)／[同區網 iPad 配送 DEV](http://192.168.50.107:8052/?dev=1&s3play=1&deliveryTrial=1&listenLab=1&stage=rain-port&marks=3)。[PC 貨箱實拍](scratch/delivery-marks-review/pickup-listening-pc.png)／[iPad 視口貨箱實拍](scratch/delivery-marks-review/pickup-listening-ipad.png)／[PC 圖鑑實拍](scratch/delivery-marks-review/compendium-pc.png)／[iPad 視口圖鑑實拍](scratch/delivery-marks-review/compendium-ipad.png)。
- 118 項聚焦通過。Chrome 驗過八關聽辨、錯答與缺圖音備援、鍵盤、模擬手把、觸控、顏楷與網頁字型停用、圖鑑篩選及跨分頁揭露。iPad 視口在兩頁測得 16 個不同的原圖快取項目，畫面同時只留 8 張。實體 iPad Safari、實體手把與介面美術待玩家確認。
- 工作樹現行完整回歸 1,462 PASS／3 FAIL／1 既有 TODO。三項分別為製作中的第四、六關 BGM 清冊與媒體修訂，以及第四關決戰曲的相對響度（3.9 LU）。獨立副本用 a73cf81 已核准的 BGM 重跑同一套完整回歸，1,465 PASS／0 FAIL／1 既有 TODO。成果留在本機，待介面確認。

## 2026-12-01｜配送結界與絡新婦・妖絲（發布候選）

- 恢復配送讀題排斥：原排斥位於 `!safeRead`，凍結後無法進入。同步地形後立即推出普通怪，含身體半徑、障礙備援，讀題期間維持結界內無小怪；不傷害、不發獎勵、不位移 Boss。八關、兩視角、文字／聽辨／備援與結界結束均有回歸。
- 妖絲 Lv1–5 初縛、每 .50 秒束縛傷害、50–65% 減速、分散端點及死亡錨點；保留原冷卻、穿線與收束，四變異同步驗證。Lv1 單體全程基礎係數 2.625→7.497，詳細五級見 [技能規格](docs/ACTIVE_SKILLS_10_13_DESIGN.md#妖絲--絡新婦妖絲)。白狼或神弓擊殺端點不提前拆線。
- 接續中斷工程，重建現役影音清冊及媒體快取，依 EBU R128 量測校準 S1／S2／S3／S5 決戰曲播放增益（不重編碼）；未引用 `night-town__parade2.mp3` 保留於本機 `scratch/bgm-candidates/`，不發布。完整現行 203 檔，1,462 PASS／0 FAIL／1 既有 TODO。實體 iPad、自然局平衡與聽感待人審。


## 2026-12-01｜配送與暫停畫面修正（本機）

- 聽辨配送改用單件封閉布包，角色背側掛點和 42 邏輯像素尺寸在結界內外共用。配送讀題仍凍結受擊無敵秒數，角色在讀題期間以完整不透明度繪製。
- 暫停的「本局構築」「返回主選單」校準垂直墨跡中心。離場確認文字錨定畫在版圖上的兩枚按鈕中心。共用繪字使用當前字型的字墨邊界，保留按鈕熱區。
- Chrome 已實測入圈前後的貨物與角色繪製，以及一般及封鎖網頁字型後的四個按鈕。聚焦 84 項通過。完整回歸 1,452 通過、3 個既有 BGM 素材檢查失敗、1 既有 TODO。沿用[本機 DEV](http://127.0.0.1:8052/?dev=1&deliveryTrial=1&listenLab=1&stage=night-town&marks=2)，實體 iPad 待玩家複驗。

## 2026-12-01｜四階段單字收藏與聽辨配送（本機）

- 每筆委託依發單印記選定題型。前兩印沿用文字配送。後兩印及集滿複習在取貨時播放一次題音，攜帶封閉貨箱到收件處後踩三選一圖片地墊。取消提示與重播入口。答對或答錯會顯示正解圖、日文、假名、中文並播放發音，照原規則結算。題音與回饋沿用目前音量，跳過語音壓低。素材缺失或播放失敗自動走文字備援，該筆不蓋聽辨印記。
- 八關沿用既有圖音，137 個不同單字可出聽辨題。三個待重繪單字走文字備援，完整路徑見[配送素材檢查](docs/DELIVERY_MEDIA_PATHS.md#2026-12-01聽辨配送素材檢查)。
- [PC DEV](http://127.0.0.1:8052/?dev=1&deliveryTrial=1&listenLab=1&stage=night-town&marks=2)／[同區網 iPad DEV](http://192.168.50.107:8052/?s3play=1&dev=1&deliveryTrial=1&listenLab=1&stage=night-town&marks=2)。可選關卡、單字、0–4 枚起始印記及故障模式，測試印記只留當頁。
- Chrome 八關受控通過，包含舊快捷鍵、踩圖正誤回饋、素材載入與播放被拒的備援及跨局存檔。聚焦 105 項通過，涵蓋題音及回饋音量與印記資格。現行全套 1,450 通過、3 個既有 BGM 相關檢查失敗、1 既有 TODO。實體 iPad Safari、手把及圖音人審待驗。成果留在本機。

## 2026-11-29｜通關存檔、黃泉抽詞與正式模式配送連擊

- 四王全倒時即存戰果，修正黃泉 140 詞的大池權重、永久賞金寫入失敗仍消耗升級、長期答題紀錄每次整批重播、外部字型阻塞首頁。崩壞片段、跨分頁亂序及舊存檔保留完整回放路徑。狐火 Lv5 卡面已說明三發落地範圍攻擊與焦土。
- 本機正式模式已接入配送開路、風穴與神弓貫穿提示、勝利高光與「再玩這關」。空單時等原排程選出下一個取貨點，再開路一次。舊 DEV 試玩入口保留獨立存檔。[遊戲設計總綱](docs/GAME_DESIGN_MASTER.md#配送開路神弓連擊與同關重玩2026-11-29)
- 本次 100 項聚焦通過。全套 1,442 通過、3 個 BGM 相關檢查失敗、1 既有 TODO。Chrome 由首頁以舊存檔進入雨夜港町，驗證鍵盤、模擬觸控及模擬手把可重玩同關。實體裝置、難度與自願重玩率待真人驗收。本機改動，未提交部署。

## 2026-11-29｜八關尾王決戰 BGM（本機）

- 前三王（含多王同場）維持通關曲；尾王實際生成時切換決戰曲，不等破封，也不因其他王死亡切回。保留既有交叉淡化、暫停與黃泉結局音樂。未提交部署。

## 2026-11-29｜後期精進卡（本機）

- 普通技能、被動和變異優先，合法候選不足三張才抽精進與金幣。Lv55 附近的原症狀是 19 次技能、最多 28 層被動與 8 張變異耗盡後的單張金幣備援。
- 後期加成只在當局，遞減收益與實際命中規格見[遊戲設計總綱](docs/GAME_DESIGN_MASTER.md#後期精進2026-11-29-本機試玩)。固定種子前期 2,048 組選卡逐張同序，兩組流程驗至 Lv1000。
- DEV「秘術演練」新增「測試後期發卡」，從滿配 Lv60 開啟五連升。PC 用 loopback，iPad 同區網帶 `?dev=1&s3play=1&skillLab=expansion&upgradeFont=hanyan`。Chrome 已驗鍵盤、模擬手把、觸控及王漢宗顏楷實際載入。實體裝置、長局平衡及精進專屬美術待人審。未提交部署。

## 2026-11-28｜神弓 Lv5 擊退漏判修復（本機）

- 真人發現整條路徑僅兩敵震飛。根因 hurt 回傳 contactCue（影音節流），並非成功扣血。改以實際 hp 下降判定；Boss／位移免疫／死亡與地形規則保留。真實遊戲 update() 20 隻高血量敵固定位置受控對照：傷害 20→20，實際位移超過 250 單位 2→20；32 聚焦全通過。未提交部署。

## 2026-11-28｜神弓全路徑震飛、雙狼待機修復（本機）

- 神弓 Lv5 移除 24 敵命中上限及 96 查詢限制，181 個有效目標測試全命中一次；側向偏前震退 115→260、主箭 330→380、命中圖放大，Boss 與位移免疫不推。原創 DSP 聚氣／破空／震爆 MP3 已接入，保留低階音效。
- 黑狼原 f02 有兩塊獨立殘尾且主體寬度不一致。新生成的兩張圖未獲 host import 授權，改由原乾淨 f01 同源局部呼吸變形，白狼新增 f02、黑狼替換 f02；512×352、同源 alpha 外框及腳底完全一致，雙狼都切換待機，保留跑步／撲咬。舊黑 f02 及舊重擊音備份在 scratch/wolf-idle-refresh。
- 44 聚焦測試通過，資產登錄與媒體快取重建；實際聽感、動畫及真人長局待驗，未提交部署。

## 2026-11-28｜神弓 Lv5 蒼雷破魔矢與七招 DEV（本機）

- 取代上一版天降四箭：聚氣 .55s、青玉色巨箭、速度 2200、射程 760、碰撞半寬 60、最多 24 敵；主箭寬 330、光痕 .26s，活小怪向兩側偏前震退 115（沿用地形碰撞）；Boss／位移免疫不受推。雙弦追射仍為單箭。Lv1–4 不變。
- DEV 面板第7–13招、各5級4變異；實測毒香/封印釘/雙狼同場、六變異與四槽限制。Chrome 重甲場景確認聚氣與殘影事件，raster 青色像素讀回通過；30 聚焦、完整 1,398 PASS／0 FAIL／1 既有 TODO。實際爽感待真人，先前修復保留，未提交部署。

## 2026-11-28｜神弓、妖絲 Lv5 質變（本機）

- 保留妖絲既有飛絲／纏絲前景修復。神弓 Lv5 巨箭 205、射程 680、半寬 24、重擊圖 230；四道天降箭各半徑 105、傷害 .55、至多二敵且落箭共用去重，不傷 Boss 或主目標；變異追射不複製落箭。
- 妖絲 Lv5 六分散端點、至多 15 線，索敵 500、線長 380、前景飛絲／粗線／大纏絲、同步縮線終爆；質心 200／線周 65 範圍，終爆上限 20、穿線上限 48。低階戰鬥規則保留；沿用現有 raster 與音效。
- 30 聚焦、完整 1,398 PASS／0 FAIL／1 既有 TODO。Chrome DEV 固定高密度怪群驗證巨箭加四落箭、六飛絲六端點及實際九條合法連線，無頁面例外／素材 404。畫面體感及平衡待真人驗收，保留先前所有未提交修復，不提交部署。

## 2026-11-28｜妖絲前段特效（本機）

- 施放補上飛絲。單端點纏絲與多端點網線、纏絲和穿線切割移到角色前景，沿用既有 raster。線段依投影後的整段範圍裁切。傷害、控制與收束流程沿用原判定。
- Chrome 2.5D 關閉診斷，Skill Lab 與公開 hostname 的本機正式戰鬥各驗單、多端點。完整回歸 1,396 PASS／0 FAIL／1 既有 TODO。

## 2026-11-28｜妖毬與風穴 Lv5 質變（本機）

- 妖毬紫晶三毬 120° 同發，Lv5 每顆五撞、連珠七撞，跳距 300，起點限制 650，速度 620、壽命 4.8s，原副毬倍率與 Boss 共享命中上限保留。紫色 raster 快取一次烘焙，不逐幀 filter。
- 風穴 Lv5 一大兩小，安全隨機落點；小穴半徑 .58、傷害 .50、吸力 .72，吸引／命中數取半。旋轉 6.5／8.5 rad/s、漂移 52／70、離生成點最多 190；地形障礙轉向、同怪每幀一穴牽引、同批 Boss 終爆去重；二重風穴只追加一穴。狹窄地形不足合法點則少生成。追加調整 Lv3／Lv4 旋轉速度 2.4／3.5 rad/s（原 1.45），仍低於 Lv5 主穴 6.5；低階移動、傷害及其他技能不變。
- Chrome 實際 DEV 驗證妖毬／風穴三個投射體／風穴無例外；26 聚焦、完整 1,394 PASS／0 FAIL／1 既有 TODO。真人體感待驗，S3–8 配送修正保留，尚未提交部署。

## 2026-11-28｜第四至八關配送距離同步修正（本機）

- 同一受控情境各關 240 張、共 1,200 張路線：S4–8 原屋取貨分別 31/5/13/7/4 次，修正後全部為 0；450 世界座標單位內取貨由 33/22/18/18/10 次降為 0。京都取消同街短單優先。
- 按地圖設定距離門檻：S4、6–8 取貨 600–2100、送達 850–1700、距上次送達屋至少 550；S5 取貨 550–1750、送達 800–1550、距上次送達屋至少 500。送達後重排不合格的待取貨路線，保留單字、剩餘時間及事件 ID；預留各委託兩端及手上包裹目的地。
- 原／新平均取貨距離（相對剛送達屋）S4 1132/1394、S5 983/1167、S6 1394/1466、S7 1539/1444、S8 1440/1393；平均取貨至送達 S4 985/1294、S5 619/1158、S6 953/1304、S7 955/1309、S8 915/1305。
- 兩種世界間距受控驗證 1,200 張路線，無缺單、端點重複、距離違規；另檢查 4,800 個取貨及答案點，0 被障礙物阻擋。35 項聚焦及完整 1,390 PASS／0 FAIL／1 既有 TODO。S3 修正保留，S1–2、戰鬥及獎勵不變。真人長局待驗；未提交部署。

## 2026-11-28｜第三關配送路線（真人回饋修正，本機）

- 妖櫻山道取貨與送達優先跨兩個垂直區塊；候選不足時可跨三個。取貨離玩家 750–2450 世界座標單位，取貨至送達至少 900。完成配送後排除剛送達屋及相鄰區塊，重新安排太近／太遠或折返的待取貨委託，保留詞彙、剩餘時間及事件 ID；重開清除上次送達紀錄。其他關卡、戰鬥及獎勵不變。
- 32 固定種子、128 受控送達事件、320 張待取貨路線；260 張重排，平均取貨／送達距離 1667／1442，範圍 1158–2433／1289–1607。1,385 PASS／0 FAIL／1 既有 TODO；真人路程體感待複驗，尚未提交部署。

## 2026-11-28｜全碼深度盤點、漏洞修復與 iPad 效能最佳化（發布版）

- 盤點全案 74 份 JS、52 張變異卡與 13 招成長曲線：修復 `UI.drawLevelUp` 重複 `ctx.restore()`、`FX` `foot` 雙重 `upright` 與 `NaN` 保護、`SKILLFX` 延遲特效提前扣命、`AUDIO` Final Boss 語音閃避 `NaN` 與 BGM 暫停鎖定、公開主機 `window.devSpawnCharm` 外洩、`VIEWPORT.is2D()` 缺漏、`GAME_ATTACK_SPECS` 變異歸屬與 `critLvl`、`ui-compendium.js` 巢狀對話框與多處空值防禦。
- 刪除未引用原型 `js/sakura-terrain-plan.js` 並清除 `renderer.js`/`ui.js`/`ui-upgrade-trial.js`/`game.js` 確認死碼與首載未用圖請求。
- 針對 iPad Safari 完成景物與靈針離屏去濾鏡烘焙、`fixedUiRasterCache` 8 筆 LRU 上限、旅路 `3000×2200` 備援畫布即時釋放、配送結界噴霧／御守光球精靈快取、預設雨絲批次與預警預烘焙、熱迴圈零配置與快取鍵同步更新。正式戰鬥平衡公式維持鎖定，五項結構性數值觀察列入審計報告供後續專題核定。 [完整盤點與數值報告](docs/NEON_PUBLIC_RELEASE_AUDIT_20261128.md#九全碼深度盤點漏洞修復死碼精簡與效能最佳化2026-11-28)

## 2026-11-28｜八關深度複查與發布

- 修復圖鑑跨頁壓縮讀取、舊印記資料及 SW 媒體鍵辨識，降低旅路與圖鑑讀存檔開銷，移除未使用開發依賴與重複選單計算。
- 核對八關節奏、十三招 65 階及 390 雙變異組合，修正被動與御守說明。熟練度、關卡資格、戰鬥平衡與正式抽卡沿用現行規格。
- 複查前正式版已核驗為 `8dda84e`。本次由使用者授權提交部署，仍待師生自然難度及實體 iPad。 [完整複查和技能成長](docs/NEON_PUBLIC_RELEASE_AUDIT_20261128.md#八全專案再審與十三招數值核對2026-11-28)


## 2026-11-28｜十三招自第一關全部開放（發布版）

- 使用者決策：技能不再由通關解鎖，全部十三招從第一關即可抽取；關卡仍逐關解鎖，妖刀起手、四槽、Lv5、每技能最多兩種變異、融合關閉及原戰鬥數值均不變。
- 正式模式沿用原 rank-weighted 隨機抽卡，未持有技能同權重 2.4；不強制介紹、五次保底或通關專屬優先。隔離 DEV 舊試驗保持原行為，不污染正式存檔。圖鑑不再顯示七招通關鎖定。
- 128 個固定種子第一關實際升級驗證：十二個未持有技能均曾出現在三選一且可習得；四槽、無融合、無重複卡與正常關卡進度核實。現行 1,373 PASS／0 FAIL／1 既有 TODO，素材 1,723 筆、83 份退役來源及 diff check 通過。
- 使用者授權本次提交部署；發布前完整回歸 1,373 PASS／0 FAIL／1 既有 TODO，Chrome 970 筆資源請求零缺檔、零錯誤、零私有路徑。前次發布基準 `772a10c`；實際部署狀態以 GitHub Pages 為準。

## 2026-11-28｜Neon 八關公開版修復（獨立複查通過，授權發布）

- 式神正式美術、S4–S7 解鎖後的四招介紹與保底、歷史存檔下一關資格、公開參數門禁、BGM 音量節點及跨關回收已接通。前四關 Boss BGM 播放差值由 5.6–7.4 LU 縮至 0.3–0.6 LU。已備份四首原音。
- 現行 200 檔，**1,372 PASS／0 FAIL／1 既有 TODO**，83 份退役來源雜湊核驗。Chrome 與 Windows WebKit 受控載入八關，零同源 404、私有請求與 console error。Chrome 音訊與 SW 實測通過，Windows WebKit 無 AudioContext，iPad 原生音訊待驗。
- 正式資產 285.38 → 273.86 MiB，SW 1,720 筆內容版本與 Git 跟蹤檔相符。雨港三張舊地板已比對 SHA256 並封存，不再納入本次發布。
- ChatGPT 獨立複查：1,372 PASS／0 FAIL／1 既有 TODO、83 份歷史來源、1,723 份素材與 1,720 筆 SW 雜湊通過；公開 hostname Chrome 970 筆請求無缺檔、console error 或私有路徑。使用者授權提交部署修復版；仍待實體 iPad 音訊與長局、師生自然試玩及 Stable Audio 3 實際用途／資格確認。前次發布基準 `0f57926`。 [逐項修復狀態與量測](docs/NEON_PUBLIC_RELEASE_AUDIT_20261128.md#七本機修復與驗證2026-11-28)

## 2026-11-28｜八關公開課堂試玩發布

- 使用者授權提交部署八關乾淨版；正常逐關解鎖，S4–7 解鎖新四招。四槽、融合關閉、正式抽卡及錯峰規則不變。
- S5–8 239 張新同步圖、41 張新技能圖及 70 支音訊納入 canonical assets；來源清冊留存，原稿不公開。
- 下一步：師生自然試玩，按回饋逐項修正。公開入口 https://yorkwahaha.github.io/yokai-delivery/ 。既有下方開發紀錄中的公開鎖定狀態為歷史。


更新：2026-11-27。舊完整 roadmap 已原樣封存，查 docs/HISTORY_INDEX.json。日常只讀頂端及當輪必要段落。

## 2026-11-27｜文件與歷史測試整併完成

- docs Markdown 130→29；101 份舊文件移出、8 份核心文件更新，109 份原文 SHA256 已驗。roadmap 595,774→約 25,248 bytes；歷史索引 docs/HISTORY_INDEX.json。
- 原 197 份現行測試全保留，新增納管兩份近期測試（15/15 PASS）；83 份歷史測試原樣退役，完整 SHA256 與固定 Git 來源皆驗證。現行 199 份，完整回歸 1,360 PASS／0 FAIL／1 既有 TODO。
- 271 份歷史證據／工具 77,516,678 bytes 封存；artifacts 188→63、scratch 1,256→1,116。保留待人審證據與字型來源。未提交、推送、部署。

## 2026-11-27｜發布前本機試玩（歷史）

F12 的區網集中試玩與音訊試聽屬發布前紀錄。當時後四關與新四招限 DEV。

## 2026-11-27｜scratch、tests、tools 補充整理

- 刪除 103 個確認退役或可重建檔案（9,156,121 bytes），含 13 支未被引用且由 Stage78 正式生成流程取代的黃泉地板候選腳本；9 張 SpriteCook 舊候選圖（16,236,242 bytes）集中封存 `.cleanup-archive/images/`，清除 19 個空目錄。清理收據 `.cleanup-archive/20261127-scratch-tools-cleanup.json`。
- 保留現行 197 份與歷史 85 份 `.test.cjs`（歷史稽核要求原測試可重跑，未掩蓋失敗）、現行生成工具、Phase D/F 待人審證據、font-v2 字型原稿與授權。聚焦測試 14/14、資產清冊 1,371 檔／151 映射、Git diff --check 通過；未重跑全套、未提交推送部署。

## 2026-11-27｜docs 與 artifacts 補充整理

- 再刪除 10 份無現行引用、已被新版取代的 10 月交接／測試報告；docs 剩 130 份 Markdown。移出 artifacts 中 20 張歷史概念／截圖（27,964,957 bytes），統一封存 `.cleanup-archive/images/`，復原清冊 `20261127-artifacts-docs-receipt.json`，其中 2 張原 Git 追蹤。保留地圖原稿與生成來源、仍有引用的測試證據。
- 資產清冊 1,371 檔／151 映射、素材載入與清冊 31/31、Git diff --check 通過。另查歷史測試：E15 舊 evidence.json 原路徑缺失、第三關舊規格 3 個斷言不符現況；不是本輪搬移的項目，未修改測試掩蓋。未提交或部署。

## 2026-11-27｜素材路徑統一與退役清理

- S5–S8 的 239 張現役 WebP（21,151,580 bytes）移至 Git 忽略 `art/dev-runtime/img/` canonical 分類；SHA256 不變，loader、四份清冊與試玩圖索引同步，24/24 聚焦測試通過。前四關仍保留 legacy 相容及 fallback，未改公開門禁。
- 152 張確定歷史／未採用圖片（109,764,686 bytes）集中移至 `.cleanup-archive/images/`；復原清冊 `20261127-archive-receipt.json`。刪除 13 份無現行引用的過期 QA／交接文件。其餘有動態引用、生成來源、備援或未確認用途的圖未移除。未提交或部署。

## 2026-11-27｜Phase F8–F11 試玩前收尾

- F8 前四關多王錯峰 DEV `bossStagger=1`：不同王起手 .75s、爆發 .35s；不改同王原始連擊設定、正式數值或冷卻。四關三王 30s 受控驗證通過。配送讀題 HP 條避開答案，無安全位置時暫隱；PC／tablet／phone × 2D／2.5D Chromium 受控 6/6、零例外／缺檔。實體 iPad 仍待驗。
- F9 泥濘及冥門重斬前搖／命中 3 個獨立 DSP MP3，原音保留、缺檔 fallback。神弓及妖絲以本機 Illustrious 與 Qwen 2.1 各生成兩張獨立稿，前者有文字背景，後者神弓過細、妖絲小圖線條偏弱，皆保留為未採用候選，現役 F4 精修圖不變。四首前關 Boss BGM 以本機 ACE-Step 1.5 XL Turbo 製作，約 66–70 秒、44.1kHz stereo MP3、解碼/音量/靜音檢查通過；填入空白 DEV 槽，原共享曲與正式 provided set 不變。原稿/流程/QA 於 art/audio/early-boss-candidates/。
- F10 退出面板與升級框 RGBA 無損轉 WebP，節省 1,817,894 bytes 實際請求，PNG 原稿與備援留存。58,406,400-byte Phase42 ZIP 同雜湊移到 art/archive/2026-11-27-f10/，25 份解壓本保留，未釋放磁碟容量。修復 retired barrier alias 及歷史 optional masters 清冊重建問題；原工作樹其他變更保留。
- F11 新入口 [集中驗收](http://192.168.50.107:8048/phase-f)；[PC 音訊試聽](http://127.0.0.1:8049/stage-audio-review/)。新版 HTTP、Range 與私有文件拒絕檢查通過。未提交、推送、部署、開啟融合或公開 DEV。待真人八關自然局、實體 iPad 長局、主觀美術與音色、抽卡/錯峰候選定案。

## 2026-11-27｜Phase F 獨立複驗與區網集中試玩

- 本輪獨立重跑發現 MCP1 Windows Runner 的 Microsoft Store Python alias 回傳 9009；`tests/asset-registry.test.cjs` 增加辨識 alias 並回退 `py -3`，不吞真實清冊錯誤。聚焦 5/5，完整現行回歸 1,337 PASS／0 FAIL／1 既有 TODO，素材登錄 1,365 檔／151 aliases、月星楷 1,464 字語料零缺字；`git diff --check` 通過。
- F4 六個現役候選素材與交付清冊 SHA256 一致；逐張檢視六姿態及京都、雪寺、墓蛇場內截圖，角色辨識特徵一致、圓爆未見原矩形硬邊，保留候選待真人審核。F6 既有 24 筆矩陣（PC／tablet／phone 各八）結構、勝負、四王及錯誤欄核對一致，未另自動重跑全關卡。獨立重跑 F5 A/B 40,000 抽：現行取得 24.3–26.1%、guided 33.7–36.9%，短牌面 743→763，兩組零空牌、上限四槽；B 仍只 DEV。
- 新增 `docs/phase-f-playtest-20261127.html` 及 `tools/serve-tilt.cjs` 專用 allowlist 路由 `/phase-f`。區網專用預覽 192.168.50.107:8047，PC／iPad 共用入口 [Phase F 集中驗收](http://192.168.50.107:8047/phase-f)，本機經 LAN IP HTTP 200、DEV 門禁與公開網域負向檢查通過，任意文件／Git 路徑 403。保留既有 8046 PC 預覽與 loopback 音訊試聽；未變更防火牆或公開部署，實體 iPad 連入及真人長局待驗。
- 前四關多王錯峰未接共用介面（涉及正式戰鬥節奏，未自行調整）、多王 HUD 極端重疊、HUD 獨立重繪、音色與自然走局仍待玩家驗收；F7 封存提案維持不動。`USER_PLAYTEST_PENDING`，未提交、推送或部署。

## 2026-11-27｜Phase F6 整合驗收與 F7 發版準備

- 八關 × 三視口 24/24 受控通過。四波 Boss、配送與封印、勝負、黃泉結尾、DEV 存檔隔離已驗證。十三招 65 等級、52 變異、390 同技能雙變異等級案例及 1,246 跨技能組合通過。雨港 30 秒真實 RAF 保持 512 靈玉、128 小怪及 3 王，p95 16.8 ms，0 次超過 50 ms。
- 完整回歸 **1,337 PASS／0 FAIL／1 既有 TODO**。素材登錄 1,365、Worker revisions 1,362、DEV 圖片 41/41、MP3 解碼 85/85。Chrome Worker 圖音與 Range 驗證通過。前四關共用錯峰尚未接入，實體 iPad、連續自然走局及美術／音色由玩家驗收。 [F6 報告與實際試玩入口](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F6_20261127.md)
- F7 量測工作目錄 2,963.55 MiB、執行目錄約 213.28 MiB。確認 58.44 MiB 的候選封存項已有同位元副本，原稿及工作樹既有成果保留。 [F7 盤點與分組提案](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F7_PREP_20261127.md) · `USER_PLAYTEST_PENDING`

## 2026-11-27｜Phase F5 字型、卡圖快取、DEV 抽卡候選

- 月星楷兩字重補齊現行掃描語料 420 個缺字。典籍、暫停和結算使用同一公開 OFL 字型。擴充卡圖採觸控 10／桌面 26 張 LRU，處理典籍與素材請求競態。
- 1000 seeds／組，40,000 次實際抽卡，保留現行與 DEV `draft=guided`。候選增加新招出現與取得率，兩組均無空選項。修正工作樹原有舊特效刪除造成的素材驗證漂移。 [F5 報告與 A/B 入口](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F5_20261127.md)

## 2026-11-27｜Phase F4-A／B 第三王與墓蛇（待實機）

- 京都、雪寺第三王接入新版動作。雪寺 action 以鞋底定位，維持足部比例及畫框。墓蛇環狀預警淡化原硬邊，爆發採新版 512×512 候選。Chrome 驗兩種投影和第一王重斬，聚焦 37 通過。 [工程紀錄與截圖](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F4_20261127.md) · `USER_PLAYTEST_PENDING`

## 2026-11-27｜Phase F4-C／D 新四招視覺精修（本機工程）

- 神弓蓄弦朝瞄準方向偏移並在角色之前繪製；妖絲單端點束縛按體型放大、改為目標身體上層；冰毬以初始方向開始旋轉；非地面 raster 保留直立比例及投影方向，風穴終爆按現有圖 alpha 範圍補償，地面投影僅一次。戰鬥數值、碰撞、抽卡及正式門禁不變。
- 新四招兩個低對比 HUD 候選圖以一次性 96px raster gamma 提亮快取，無逐幀濾鏡；長卡名縮排僅限擴充候選，典籍四招使用既有藍色題籤及技能分類。原始候選圖保留；碎冰硬邊與正式 HUD 重繪仍待美術人審。
- 聚焦及相關回歸共 **59/59 PASS**（含兩項新增視覺幾何測試）；五支 JS 語法、差異檢查、素材基線 1,376 檔通過。8015／8037／8038 首頁 HTTP 200 且回傳 F4 版號。未做完整回歸、真人／iPad 實機及主觀美術驗收。`USER_PLAYTEST_PENDING`；未提交、未部署。
- [PC Skill Lab](http://127.0.0.1:8015/?dev=1&skillLab=expansion)；下階段優先冰晶／HUD 原畫與 F4-A/B 候選動作、墓蛇圖人審接線，再處理後續整合。
- F4 美術續作：ChatGPT 已生成獨立朝右冰晶候選，輸出 256×72 RGBA WebP（SHA256 `be10474a852c7e1a68cd36d3b79fd996947bcfef923ac8854bb86c42bfdbe440`），使用者已手動放置至 `art/skill-expansion-10-13/vfx/ice-ball__shard__f4-redraw.webp`，雜湊一致、RGBA 透明範圍 [6,9,250,62)、四邊 alpha 均為零；已切換 DEV manifest `ice_ball:shard`，原圖及回退紀錄保留，待實機美術驗收。HUD 獨立重繪仍待完成；F4-D 先切換離線提亮的 96×96 RGBA WebP 候選（神弓 gamma .58、妖絲 .55，原 alpha 逐像素不變），保留舊圖及清冊回退資料，移除重複執行期像素處理。32px 深藍底平均亮度神弓 54.10→60.69、妖絲 52.02→67.88（前一輪 runtime 模擬 59.34／63.30）。本輪為原圖精修，非重繪。44/44 相關回歸及 41/41 DEV 素材 HTTP 200／SHA256 通過；8015 已回傳 `20261127-f4-hud-r2`。待玩家確認畫面。
- F4-A/B preflight：五張 prepared 候選圖外圈 alpha 為零；京都兩動作有效輪廓寬 460–478 px，待機 414 px；雪寺 action 像素底達 380（現役腳錨 360），保留待機備援。墓蛇舊預警 390×357、舊爆發 490×368 上下硬邊確認，512×512 新候選外圈全透明，但須辨認預警／命中語意與圖層後才啟用；不改碰撞，不自動替換。素材登錄基線 1,376 檔通過。

## 2026-11-27｜Phase F3 音訊製作與整合收尾

- 五首超標後四關 BGM 已完整備份至 `art/audio/stage58/backups/20261127-f3-original-bgm/` 並以純線性增益調降至 −1.10～−1.49 dBFS（保留原動態與黃泉結尾 176.853 秒原長），同步更新 `production.json`、素材登錄（1,376 檔）與 Service Worker（1,369 筆）。
- 前四關獨立 Boss BGM 路由（`assets/audio/bgm/stages/<stage>/<stage>__boss.mp3`）已接入既有 `js/audio.js`，未放檔前零 404 自動沿用 `boss__encounter.mp3`；後四關 57 事件與 F2 第三王 `audioId` 接線全數驗證通過。
- 新四招 14 支專屬音效（`assets/audio/sfx/skills/{hamaya,spider-silk,ice-ball,wind-hole}/`）已以 Sonniss GDC 2026 授權素材經 FFmpeg DSP 完成製作與接線，導入 6 聲部上限、同鍵替換與備援節流。擴充 DEV 試聽頁涵蓋全八關 BGM、57 事件與 14 新招音效（`http://127.0.0.1:8041/stage-audio-review/`）。
- 完整回歸恢復零失敗：**1,334 通過／0 失敗／1 既有 TODO**（另新增 Phase F3 聚焦測試 3/3 通過）。[Phase F3 音訊報告](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F3_AUDIO_20261127.md) · `USER_PLAYTEST_PENDING`

## 2026-11-27｜Phase F2 第三王角色與戰鬥收尾

- 京都第三王 `kyoto-crossroads-boss`、雪寺第三王 `snow-ice-pillar-boss` 已各自預載並接入正式波次的本機 Stage Lab。四張動作候選的外觀和待機圖有漂移，三個戰鬥狀態暫用各自待機圖。十字封街與三連冰柱維持。
- 黃泉重斬四向預警與爆發已在 Chrome 2D／2.5D 驗證。玄巖墓蛇保留圓爆，原圖上下硬邊待補繪。妖絲收束優先命中有效端點，質心半徑與 12 人上限維持。300 px 雙端點夾具由 0 次命中改為 2 次。
- 完整回歸 1,333 通過、1 個既有 BGM 峰值失敗、1 既有 TODO。 [工程紀錄、截圖及試玩入口](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F2_20261127.md) · 本機回送 8038 · `USER_PLAYTEST_PENDING`

## 2026-11-27｜Phase F1 整合修復與回歸基線

- 風穴與妖絲傷害回饋共用全域節流。Chrome 的 16／32 敵案例每筆傷害與最終 HP 一致，單組命中粒子由 125～220 降至 10。風穴只在終爆扣血。三種視口確認地面技能在 Boss 預警下，配送答題字在空中技能上，手機 DEV 面板讓開暫停鍵。
- 前四關雙／三王可同幀起手。受控雨港、竹影高壓案例有無傷衝刺路徑，維持現行排程。妖絲長線命中結果符合現有質心規格，是否保證端點吃到收束留待設計決議。
- Windows Python 啟動回退已修。十首 BGM 已量測並同步純技術清冊，五首未低於 −0.5 dBFS。現行回歸 1,331 通過、1 失敗、1 既有 TODO。黃泉 176.853 秒結尾曲保留，交 Neon 音訊驗收。
- [PC 試玩](http://127.0.0.1:8037/?dev=1&s3play=1&skillLab=expansion) · [Phase F1 工程紀錄與截圖](.cleanup-archive/history/20261127/docs/INTEGRATION_POLISH_PHASE_F1_20261127.md) · 實體 iPad／LAN 未驗證 · `USER_PLAYTEST_PENDING`

## 2026-11-26｜第五至八關 Boss 戰鬥打磨 Phase B / B.1（待玩家實機驗收）

- 修正多王錯峰時鐘與真爆發錯峰（Phase B + B.1）：移除 `kyoto-procession.js`、`snow-temple-combat.js`、`late-stage-combat.js` 模組級時鐘與舊 Boss 物件參照，改由 `game.js` 每幀單次推進共享 `elapsed` 與 `bossCastStagger`；`lastActiveAt` 改記實際 `telegraph -> active` 時間，涵蓋第 2～4 段追加與冰凍／答題恢復，需延後爆發時同步維持預警不縮短。四關三王實測最小起手間隔 `0.76s`、最小實際爆發間隔 `0.36s`，無餓死。
- 區分序列攻擊與同步多區攻擊（`lane.zones`）：S5 W2 錦幡雙平行夾道、S5 W3 守門十字、S7 W2 水鏡雙橫浪、S8 W2 爐灰交叉裂縫皆同步預警與爆發、交點單次命中去重並留明確安全區；S7 預警加高對比深墨暖金邊框；S7 W3 沉鐘鬼將新增 2.5s `0.78×` 泥濘減速池（不疊加、不斷衝刺）；S8 W4 偏心赤月升級 8 方位真實行走逃生檢查，失敗時只接受通過逃生驗證之安全替代招，真無逃生路則取消／延後施法，半血縮圈與裂線亦即時重檢地形；Boss 登場／等待提示移至頂部中央 `bossBanners` 佇列（最多 3 條）。
- 16 波次於開闊點與狹巷／橋岸／障礙旁皆通過 190 px/s 完整多段真實行走逃生（16/16）；真實 `update()` 主迴圈整合驗證多王錯峰與重玩歸零；S8 合法尋路 2D/2.5D 皆為 0 卡頓幀；確認 S8 W1 重斬沿用圓形 `yomi-cinder-burst` 拉伸變形，已列入美術補圖清單。現行全量回歸 `npm run test:current` **1,326 通過 / 0 失敗 / 1 既有 TODO**（195 檔，含 Phase A/B/B.1 新測試）；`asset_registry.py --check` 通過（1,360 檔）；30 秒非 `hold` 真實 RAF 壓測（512 靈玉）0 長任務。實體 iPad Safari 與主觀手感待驗。 `USER_PLAYTEST_PENDING` · [Phase B / B.1 完整報告](.cleanup-archive/history/20261127/docs/STAGE58_COMBAT_POLISH_PHASE_B_20261126.md)

## 2026-11-26｜第十至十三招隔離 DEV 試玩

- 破魔・神弓、絡新婦・妖絲、冰魄・妖毬、冥風・風穴完成五級玩法及十六張變異。妖刀固定起手，最多四槽。正式資格回算與發布旗標分開，四招暫限本機 Skill Lab。
- 聚焦 13/13。現行回歸 1,317 通過、0 失敗、1 既有 TODO。Chrome 驗單首領、三首領、96 隻密群、停火、雙層卡名、種子及正式進度隔離。
- 41 份 ComfyUI raster 候選與提示詞已保留，視覺未達接入標準。DEV 使用碰撞診斷和既有音效備援，待美術重製、人審及 iPad 長局。 `USER_PLAYTEST_PENDING`
- [PC Skill Lab](http://127.0.0.1:8015/?dev=1&skillLab=expansion) · [同區網 iPad](http://192.168.50.107:8015/?dev=1&s3play=1&skillLab=expansion) · [數值設計](docs/ACTIVE_SKILLS_10_13_DESIGN.md) · [實作與驗證](docs/ACTIVE_SKILLS_10_13_IMPLEMENTATION.md)

## 後續候選｜HUD 第五個主動技能欄

- 候選條件為通過第八關「黃泉境」後永久解鎖五秘術構築，作為通關後的重玩獎勵。暫不實作，目前維持四個可用主動技能欄。待前八關的玩法、抽卡平衡及效能驗收完成後，再由玩家決定正式開放條件。

## 2026-11-26｜夜行典籍 V2、首頁封面及控制設定（本機候選）

- 典籍依原開啟畫面繪圖。首頁開典籍時保留封面參照，13 次進出共增加 0 封面請求，結算回首頁也通過。放大秘術右欄成長文字及變異插圖，封印匿名並隱藏其變異，單字改用置中的和紙題籤。
- 「操作與自定義」改為鍵盤、滑鼠與觸控、手把三頁，與典籍共用方向焦點及材質。改綁、取消、預設、自動儲存及震動選項均經 Chrome 驗證。實體 iPad Safari／手把和美術留玩家驗收。
- 聚焦 97 通過，現行完整回歸 1,302 通過、0 失敗、1 既有 TODO。雙 Boss 觸控行為已驗證，舊源碼斷言更新為確認繪圖與命中共用判定。 [V2 工作紀錄與七張實拍](docs/UI_COMPENDIUM_BUILD_REWORK_20261126.md#v2首頁修復典籍細修操作與自定義) · [PC 驗收](http://127.0.0.1:8012/) · [同區網 iPad](http://192.168.50.107:8013/?dev=1&s3play=1) · `USER_PLAYTEST_PENDING`

## 2026-11-26｜夜行典籍與本局構築（本機候選）

- 秘術卡片、單字圖鑑及本局構築共用深墨書衣與朱漆書籤。沿用核准直卡、和紙、被動／御守及現行單字插畫。暫停選單可直達構築，四個技能與實際變異齊列。單字沿用四枚配送印記，支援關卡、詞包交集篩選及再聽。
- Chrome 五種視口、鍵盤、觸控與標準 Gamepad API 模擬通過，單字語音與暫停 BGM 已量測。聚焦 109 通過。完整現行回歸 1,299 通過、1 個改造前已重現的 Boss 點擊源碼斷言失敗、1 個既有 TODO。實體 iPad Safari、實體手把與美術人審待驗。 `USER_PLAYTEST_PENDING`
- [本機集中驗收](http://127.0.0.1:8012/?dev=1&stageLab=1&compendiumReview=1) · [同區網 iPad 入口](http://192.168.50.107:8013/?dev=1&s3play=1&stageLab=1&compendiumReview=1) · [設計、實際截圖、測試與自評](docs/UI_COMPENDIUM_BUILD_REWORK_20261126.md)

## 2026-11-26｜第五至八關專屬音訊（本機候選）

- 已接入 10 首配樂、4 支環境循環與 53 支事件音效。頭目曲依正式同場名單轉換，黃泉增加尾王破封曲與赤月淡出終章曲。四關公開門禁照舊。 [集中試聽與提示詞](http://127.0.0.1:8008/stage-audio-review/) · [製作、授權與接線紀錄](docs/STAGE58_AUDIO_PRODUCTION_20261126.md)
- 67／67 檔完成解碼檢查。桌面 Chrome 量到 31 個關卡音訊訊號，測試期間候選音訊 404 與頁面例外均為 0。現行完整回歸 1,295 通過、1 個既有 Boss 點擊測試源碼斷言失敗、1 個既有 TODO。
- 待玩家試聽和實體 iPad Safari 驗收。Stable Audio 候選商用依 Stability AI 模型使用資格與條款確認。`USER_PLAYTEST_PENDING`

## 2026-11-26｜全專案程式、平衡與效能盤點（待玩家驗收）

- 修正高磁吸靈玉來回穿越角色、Boss 答題觸控位置與畫面不一致、離開判題範圍仍能破封，以及多王共用詞時漏記輔助。按鍵設定只接受合法字串；旅路編輯器在瀏覽器暫存受限時仍可編輯與套用。預覽伺服器核對實際連線來源，只接受 loopback 或支援的私有 IPv4 網路。
- 旅路每幀同步一次進度。Node 受控重播的 320 幀存檔讀取由 352,000 降至 16,000 次。竹影 100 個碰撞物、192,000 次碰撞查詢結果一致，三次測量的時間中位數約 4.57 → 1.88 秒。新啟動的 loopback 預覽首頁與遊戲腳本均回應 HTTP 200。
- 相關回歸 123／123 通過，改動檔案語法與 Git 差異檢查通過。未提交、未部署。
- 雨港首兩王 300／650 HP，夜行町為 150／325 HP，雨港也有普通怪經驗、磁吸與擊殺回油補償。是否調整曲線仍需同版本的真人首兩王擊殺時間、剩油和升級步調。高密度百鬼波及 iPad Safari 長局幀率也待實機確認。`USER_PLAYTEST_PENDING`

## 2026-11-26｜幽世渡口、黃泉境及八關 DEV 串接（待玩家驗收）

- 幽世渡口沿冷青靈河串流，木渡橋連接可通行河岸。黃泉境以暗紅赤月、黑石地標與環形安全區呈現終章。兩關四波各有不同候選造型，沿用共用封印、三王上限、尾王補位及勝利判定。第八關勝利時赤月淡出，進入八夜結算。第五至八關只在 DEV 按通關進度開放。
- 前七關共 140 個詞，圖片與 MP3 各 140，黃泉境共用。新接入第五至七關候選各 60 圖音，既有路徑照常可用。式神 DEV 加入黑狼動畫、兩色咬擊、主卡及召退特效。 [工作日誌與驗收入口](docs/STAGE78_DEV_COMPLETE_20261126.md)
- 聚焦 137 通過，完整現行回歸 1,281 通過、0 失敗、1 既有雨港美術 TODO。Chrome 跑八關入口，第七／八關另驗兩種投影、觸控視口、封印反噬與結算。 [五至八關集中預覽](http://127.0.0.1:8007/stage-art-review/)

## 2026-11-26｜第五、六關 DEV 場景與王戰（可試玩，待玩家驗收）

- 百鬼京都為 3×3 有限街區，茶舖、三重塔、封閉木門、秋楓與市集物件已入場，四種小妖補走姿，太鼓、錦幡、酒吞使用各自的封街圖。雪燈山寺為無限雪山，六款共邊雪徑、雪寺／神社／冰岩、四種雪妖與三王均已入場，三招含雪嶺獅王半血追加預警。兩關合計新增／整理 86 張候選 WebP。
- PC 2D 和同區網觸控視口 2.5D 均實際驗過短程進關、出怪、首王出招、扣油與王受擊。四個情境媒體 404、頁面例外皆為 0。聚焦 64 通過，現行 1,274 通過、0 失敗、1 既有 TODO。實體 iPad Safari 與多王長局待驗。 [工作日誌、入口與截圖](.cleanup-archive/history/20261127/docs/STAGE56_DEV_ART_20261126.md)

## 2026-11-26｜式神跟隨與咬擊手感／封印釘踩踏觸發（本機待驗）

- 雙狼鬆散跟隨隊形、42/12px 遲滯距離及追趕速度調整，咬擊原地停留 .75 秒、覺醒攻擊間隔 1 秒；點陣咬擊姿態加大並前移，判定及體型不變。其他攻擊、生命、吸怪、普通怪秒殺與坦克兩口維持；Boss 理論雙狼 DPS 4.5（未計變異）。
- 封印釘由玩家離位改為有效妖怪中心距釘位 <=36px 時立即引爆，近距引爆變異 +20px；第二段朝觸發妖怪方向（重合則沿埋釘方向），其他 V2 數值維持。待玩家確認手感，未提交／部署。

## 2026-11-26｜第七至九招 V2（本機，待實機驗收）

- 紫藤毒香按 .25 秒分攤新版每秒傷害，Boss 倍率 .60。Lv5 有同伴時 85% 轉攻，無目標時減速迷走並停火。封印釘最多三枚各自計時，主爆／第二段首幀貼圖使用各自的判定半徑，每段上限 15 隻。
- 白狼 Lv1 起主動索敵。Lv5 黑白雙狼分頭追擊，合計吸引至多八隻小怪，對 Boss 持續命中的合計 DPS 係數 9.0。黑狼沿用九格圖的快取調色，正式黑狼及獨立主卡待補。四種變異圖沿用原稿。HUD 顯示在場狼數／已布釘數。 [V2 數值與變異](docs/LATE_SKILL_MUTATIONS_20261121.md)
- [第四關 Lv1](http://127.0.0.1:8002/?dev=1&s3play=1&perf=1&stage=bamboo-maze&skillLab=1) · [第四關 Lv5＋三王](http://127.0.0.1:8002/?dev=1&s3play=1&perf=1&stage=bamboo-maze&skillLab=5&bossLab=1)。開發選關後按「直接進關」。PC／iPad 實機長局、清怪效率、Boss 攻略及畫面待驗收。未提交、未推送、未部署。
- 聚焦 105／105，現行完整回歸 1,265 通過、0 失敗、1 既有 TODO。Chrome 驗過 PC 與 LAN 出場、正式存檔隔離及 15 款圖鑑條目。獨立複查確認輪掃保留鎖定、卡牆換目標及釘陣首幀足徑的修正。

## 2026-11-26｜第七至九招 DEV 直接試玩（本機）

- 本機／家用 LAN 的隔離 DEV 存檔可加 `skillLab=1` 或 `skillLab=5`，開局四槽為妖刀＋紫藤毒香＋封印釘＋式神（白狼），可搭配 `bossLab=1` 快速進入王戰。重開仍按網址配置，不寫技能解鎖、不改正式抽卡及融合門禁。
- 式神目前主卡仍借白狼待機圖；四張變異中心圖已存在且標記 trial_pending_review，獨立主卡及美術實機審核待辦。未部署。

## 2026-11-26｜竹林切線寬度 1.3 倍（本機，待實機驗收）

- 依玩家指定，主線 290×72 → 290×93.6、副線 230×60 → 230×78；副線偏移仍 105，雙線間隔 39 → 19.2。傷害 16、預警 1.05s、命中 .28s、收招 .72s、冷卻及五連竹筍維持。預警／命中共用 zone 尺寸；更新載入版號及邊界測試。不提交、不部署。
