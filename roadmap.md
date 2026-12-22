# Yokai Delivery｜現行進度與最近收據

- **發布（2026-12-22，`944f0d8` 已推 origin/master，Pages 線上 SW 已含新 revision）**：GLM `M6-ABSENCE-01` 完成（asset-loader-urls T1–T3 守門＋media-revision 證明＋BGM 換檔 SOP）；六首 BGM 原位換檔＋清冊/SW 重建，S1–S4 Boss trim 重校至 4.5 LU 領先。本地 HEAD（ahead 2）與遠端 student-trial 四筆合併（`d368ab4`）：30 個衝突皆取 canonical HEAD 版（遠端版為前身，含 390 個舊路徑重複/舊版素材已捨棄，內容在 canonical 路徑與遠端歷史保留）。驗收：`npm test` 2320 PASS／0 FAIL／1 TODO、清冊 PASS、legacy-check 84、容量 2.56GB／3GB PASS。階段 D 本地驗證：asset-loader 守門、音訊重複僅 9 組長音別名（註冊內）、m6-17 測試納回 current lane 並修正 `vfx/shikigami` 路徑、watchdog-v3＋Bridge 離線 39 PASS。第四關正式入口為 Canvas＋新正式房屋；HD-2D s4br 仍 DEV-only。iPad 實機驗收待玩家；Watchdog 真實派工驗證待操作員重啟 Bridge（互動式 slots 授權）。

- **M6-NIGHT-04-R1（2026-12-22，工程完成，未 live 驗收）**：director 已接上本機直接 Google Gemini API（`gemini-3.5-flash-lite`、固定 HTTPS、無工具、`x-goog-api-key` 只存記憶體、每 event 一次 15 秒請求、intent/decision 持久化）與真實 Bridge V2.3 檔案 transport：固定 worker `agent1`、inspect 精確 footer（含行首 `┃` 正規化與 reasoning）→ dispatch `mode=review` → read → 原生 session export 核對 prompt_signature/idle+succeeded/零工具 → API 決策 → release；穩定 ID、pending/receipt 去重、單一 lock、5 秒狀態檢查、180 秒上限。Live 僅內建兩個算數只讀 smoke，未驗收真實工程 gate/queue；自動化測試以 fake Bridge + mock HTTP 覆蓋 NEXT→STOP 與反例（聚焦 19/19）。實際 live 驗證由總監啟動。
- **M6-NIGHT-04（2026-12-22，離線實作）**：`python -B tools/watchdog-v3.py director --offline` 執行固定雙 smoke，模擬完成、讀取、分類、釋放、NEXT 到 STOP。失敗及非 NEXT 決策交人工。真實 Bridge 佇列入口安全停，待可驗證的模型身分與工具隔離，未授權自動工程寫入。

- **M6-NIGHT-03-R1（2026-12-22，工程完成，未部署）**：`bridge-observe` 安全收尾——inspect 收據嚴格驗 version/run/id/role/binding、target idle/done 與同 generation、0–120 秒新鮮度、status fresh 0–600 秒與 fixed_slots；模型只認最後一行 Codex footer 精確匹配，歷史/回覆子字串命中一律 fail closed；read 完成才出 review 計畫；review ID 僅由 run+job 穩定雜湊導出，並查 Bridge status/receipts/pending 去重（刪本地 state 亦不重派）。plan 模式不宣稱自動送出/防重播已實測，真實 `--once` 對已釋放監工 job 回 `no-op`。聚焦 14/14 PASS。6–8 小時常駐僅通知方案待總監另行真實授權，本輪未新增自動送出或 writer 接管。
- **M6-NIGHT-03（2026-12-22，工程完成，未部署）**：Watchdog 安全硬化——`rescue-check` 預設 stale 600 秒且只告警、不轉 `active→ready`、不輸出 `takeover-allowed`，僅同 session 自報 done/failed/quota 能移動任務；核對證據：現役 `herdr-bridge`（V2.3）程式/README/測試無任何 watchdog/rescue-check 呼叫，02:30 事件收據僅見 read→inspect 固定槽位流程，02:42/02:45 無對應收據，無法歸因於舊 watchdog。新 `bridge-observe` 唯讀觀察指定 Bridge run/job：settled 後才出 inspect→read→review 計畫（120 秒 inspect、同 generation、visible 模型、額度確認），600 秒異常／bridge stopped／run 或身分不符即安全停、單次去重、uncertain/quota 不重派；只輸出計畫不寫 Bridge 請求、不直接 herdr prompt、不 release、不接管。聚焦 11/11 PASS（離線 fake status/receipts，未實際送 Bridge 請求、未啟動長時 observer）；Bridge 實機相容仍待人工以真 status/receipts 試跑。
- **M6-09B～M6-12（2026-12-21，工程完成，未部署、待玩家桌面／iPad 驗收）**：M6-09B S3 reuse 動態 update −94.6%；M6-10A 三王 atlas 成本盤點；M6-11A 測試環境驗證原則（文件）；M6-11B 波次間共用生命週期釋放（單一變因 A/B：boss 類 9,830,400→0、重傳 0）；M6-11C dedicated animation 開啟全關 overrun 180 秒 valid（峰值 95.89 MiB <96 MiB、reupload 0、ofuda/needle update 仍 0、20/20 隔離）；M6-10B 三王個性化候選 DEV-only（`sakuraPersonal=1`、partial timing 覆寫、聚焦 68/68、冒煙 PASS）；M6-12 統一驗收入口見 [M6-12 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-12-unified-acceptance)。**學生版部署等玩家真機驗收，Agent 不得自行 commit/push/deploy。**
- **M6-05A～08B（2026-12-21，清理／盤點／走位修正／P2 決策包齊備，未部署、待玩家決策）**：M6-05A 安全清理刪 6 個零引用 M5 切片目錄 >200KB run-dump 109 檔（259,642,429 B），容量 4,742,292,022→4,481,854,433 PASS；M6-05B 文件無輪詢判據、README 新增協作索引指向全域單一權威。M6-06A/B 盤點見 [06A 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-06a-sakura-hd2d-inventory)／[06B 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-06b-sakura-boss-inventory)：v08 已走共用管線、正式維持 Canvas；正式四王共用三招池，抖動／同質化／動作不連貫三判定成立。M6-07A 已施工（待玩家自然跑關驗收）：`boss-sakura.js::footwork` 前進係數改距離連續內插（錨點保留原三段值）、側向符號鎖定（d>=170 才翻轉），新增連續性／鎖定測試，stage3 9/9 PASS。M6-07B 已盤點＋DEV 接入複驗：三王 motion atlas（12 檔 640×1280、逐 cell 底邊偏差 0、排除幀與 manifest 一致）DEV c1/c2/c3a 表現層可用，正式路徑未動，升格待人審，見 [07B 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-07b-sakura-motion-integration)。M6-07C 個性化僅提案（傷害／幾何不變、時序與密度側重，待批准），見 [07C 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-07c-sakura-boss-personalization)。M6-08A/B 效能基線齊備：巡走常駐 30,766,304 B（29.3 MiB）；真 fixture 180 秒峰值 100,202,360 B（<96 MiB 觸控限，極限口徑餘裕 0.44 MiB）、losses 0、五分類帳本（cold 152.77MB／update 9,104.87MB 動態更新大宗／resize 1.42MB／reupload 0.38MB／switch 0），見 [08A 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-08a-sakura-baseline)／[08B 章](docs/HD2D_THREEJS_EXPERIMENT.md#m6-08b-sakura-fixture-baseline)（無頭≠iPad）。
  - **待玩家決策（批准前不施工）**：① Boss 手感——footwork 修正已入、驗收中；07C 個性化提案待批准；motion atlas 升格待人審；② M6-04B 解鎖方式（本機 ComfyUI 或授權單次付費生成）；③ 未提交工程 commit 檢查點是否建立（現 22 檔未提交）；④ S3 人審項（建築透視、素材待人審、顏楷授權釐清）；⑤ P3/P4 iPad 真機自然跑關與定案 gate。
  - **P2 入線前置續測：已完成**（五分類帳本、真 fixture 180 秒分桶、Canvas/HD A-B/A、Lv1 對照，見 08A/08B 章）。
- **M6-02-R2／M6-03-R2／Watchdog V3（2026-12-21，工程完成，未部署、待玩家驗收）**：M6-02 oni `body-rush`（正式分支 `js/c3a-v2-signature.js` 的 oni 路徑，經 `NIGHT_TOWN_ONI_COMBAT`／`BOSS_AI.step` 轉交）：固定 0.20s 預備（`windup_dash` 前半）後才顯示地面警示，警示 0.65s（walkingExit 只延長警示段，總 0.85–1.10s）；需求長度 clamp 520–1050、牆截短低於 480 不施放、速度 1240、`rushDuration` 以實際 lane 長計算，預警終點＝實際終點，傷害仍 20；動作前半／後半分段、殘影取樣加密（.025s／.22s）、衝刺停止瞬間 `rushStopped` 單次旗標觸發腳下揚塵＋短震。M6-03-R3 真目標 `harborDive`（正式入口 `stepHarborTsunami`，非 DEV 學生版或 v07 預覽／統一 Lab 才啟用 harbor duel）：玩家澄清為原攻擊直徑兩倍，橢圓改 radius 378×189（189×2／94.5×2，非 puddle 基準），警示環／burst 地面橢圓／命中判定共用同一橢圓；閃避驗算：鎖定至命中 1.05s（warn .65＋hitAt .4），最短垂直逃脫 189px 需 0.82s（步速 230）仍可行。`burst` 1.5s 僅演出、命中 `hitAt` 0.4s 單次 20 傷害（大 dt 不跳過、hitAt 後進入不扣），`burst` 起不無敵，`recover` 0.5s；`tide`／`harborLock`（rainVortex）未冒充修改。`harborChase` 同步候選強化：步速倍率 1.15→1.30、距離 ×1.25（一畫面寬→1.25 寬），傷害與兩次命中間隔 1.05s 上限不變。Canvas／HD-2D 共用 `paintHarborDive` 與 `HARBOR_BOSS_MOTION` emerge。Watchdog V3-R1：`tools/watchdog-v3.py` 確定性狀態機（Agent 自報完工／失敗，Watchdog 只 rescue 停滯心跳、額度耗盡、Session 變更與無效回報；同檔單 writer 含額度接手、禁重複派工、三輪止損；失敗須附證據，遲到回報不得改寫已完成紀錄），已完成真實 Herdr 雙 Agent 驗證（Ember pane wP:p3 → GLM-5.3 pane wP:p5，三路徑：done→dispatch-next 並由 GLM 獨立復跑測試派發下一項、failed→directed-debug 由 GLM 決定以證據結案、quota→safe-takeover 由 GLM 親自 claim 接手 attempt 保留）；正常完成不經 Watchdog 輪詢，事件由 Ember 以 `herdr agent prompt --wait` 主動送達。驗證通過後事件驅動規則已納入全域 `~/.config/opencode/AGENTS.md`（Agent 協作事件規範段）；工具級 `tests/watchdog-v3.test.cjs` 6 項維持 PASS。probe 狀態檔驗證後已清理。**M6-04B 夜行商店首樣：未生成（阻塞）**——本機無 ComfyUI 服務、OpenCode 圖像工具餘額為空、MCP 圖像模型屬付費 API 而本輪禁止付費；正式提示詞、參考圖與驗收門檻已備妥於 [M6-04A 規格](docs/M6-04A_STAGE1_BUILDING_PERSPECTIVE.md) §4，待啟動本機 ComfyUI 或授權單次生成後補做，未取代任何正式素材。完整回歸 2286 PASS／0 FAIL／1 TODO（2287 項）；容量門檻見結案收據。Boss Lab 入口：oni 用正式夜行町 W4（`?dev=1&bossLab=configure&hd2d=v06` 或 stageLab `oniMoves=1`，cast 循環第三招為 body-rush）；harbor 用 `?dev=1&bossLab=configure&harborMove=dive`（HD 加 `&hd2d=v07`，埠 8857）及 `harborMove=chase`。
- **M5-71（2026-12-21，結案工程完成，未部署）**：M5-70A 實機驗收後的效能工程結案盤點。六項已驗證成果（GPU 貼圖生命週期、MSAA OFF、共用霧貼圖、增量量測、Texture lookup cache、Alpha-crop／strip-pack）核對全部在現行程式與正式入口（`world.mjs` 預設 `samples=0`／`mistMode='texture'`、`spriteOpt=optimized`）；學生版（無 dev 參數）不掛開發工具，LAN 診斷白名單不授予 DEV。實機數據分兩類，不得混同：**極限壓測**（M5-70A，iPad Safari，三組 overrun 診斷）——10 分鐘兩輪 avgFps 52.60／48.00、M5-69F 300 秒後期起跑 48.58——皆 `samples=0`、**0 貼圖重傳、0 context loss（已核對的壓測結果，非自然跑關收據）**、貼圖常駐 85.8–87.2MB＜96MiB；**自然跑關**（數據來自使用者上傳 JSON 併 M5-70A 分析，本機無原始檔、不另稱已有收據）——S1 平均約 55 FPS、後期最低分鐘 47.4，S2 平均約 58 FPS、後期最低分鐘 53.7，兩關第七分鐘突發降幀均未重現。清理 18 個未受引用的一次性 scratch 產物、2 個根目錄 log 及 7 個無引用實驗 patch（合計 145,457,837 B）；perf-reports 基準、一鍵壓測工具、美術與收據全數保留。S1–S8 共用效能基準已收斂至 HD2D 規範現行總則 M5-71 項，不新增重複文件。完整回歸 2281 PASS／0 FAIL／1 既有 TODO；容量 Gate PASS。未 commit、未部署、未新增效能實驗。

- **M5-68（2026-12-20，本機驗收完成，待 iPad）**：將舊補丁轉接至 M5-66 增量量測。Chromium 三組 45 秒有效，Atlas 組 12,050 次實際繪製，兩原版組皆 0，基準漂移 +0.07%。八關 Canvas 目視與容量測試通過，正式預設仍為原版。聚焦 74 PASS，完整回歸 2280 PASS／0 FAIL／1 TODO。[驗收收據與 iPad 入口](docs/HD2D_THREEJS_EXPERIMENT.md#m568-final)

- **M5-67（2026-12-20，本機驗收完成，待 iPad）**：三層霧共用一張 64 KiB 循環噪訊貼圖，八關共用渲染器各驗證一次上傳與釋放。Chromium 45 秒 A/B/A 三組有效、基準漂移 +0.07%、量測區間霧氣上傳 0。聚焦 69 PASS，完整回歸 2280 PASS／0 FAIL／1 TODO。iPad 入口與收據見 [M5-67 驗收](docs/HD2D_THREEJS_EXPERIMENT.md#m567-final)。

- **M5-66（2026-12-20，本機驗收完成，待 iPad）**：補上長壓測專用負載快照，500 ms 輪詢只複製增量 HD 幀並核對壓測敵群。Chrome 經第一關正式診斷入口完成 120 秒、600 秒，各 10 桶，全程 0 pageerror，JSON 自動匯回。聚焦 49 PASS／0 FAIL。收據與 iPad 入口見 [HD-2D 驗收](docs/HD2D_THREEJS_EXPERIMENT.md#m566-final)。

- **M5-62／M5-63（2026-12-20，未改正式預設、未部署、待 iPad 畫質人審＋10 分鐘實機）**：修復 `isV06LanExport` 阻擋 `msaa=0` 導致 `restartOverrun` 缺失與面板無按鈕的根因，清理無用 R1～R3 臨時補丁並將 M5-62 移至面板頂部＋新增 `autorun=m562`。iPad 兩輪實機（`2026-12-20T10-26-09` vs `10-55-36`）證實 MSAA=0 使基準由 39.01→54.85 FPS、最終基準 41.28→51.77 FPS（雙基準均值 +32.8%）、`foreground` 57.64→58.89 FPS、`samples=0`、重傳 0，並確認 4x MSAA 與全螢幕透明 Canvas 前景疊層存在 +5.78 ms/幀非線性交互懸崖；兩輪 30 秒基準漂移各為 +5.82%／−5.62%，已於 `compareIsoRuns` 與 10 分鐘驗收嚴格鎖回 5% 門檻（不放寬）。新增 DEV 原地即時 MSAA 切換（`HD2D_V04R.setMsaa`＋定格／巡邏對比＋`compare=msaa`）與一鍵 10 分鐘（600 秒、10 分桶、5% 後期衰退判定、`autorun=m563`）驗收工具；本機暫停幀純 `#hd2d-world` 像素對照角色／技能均差 0.016/255、地形 0.069/255、建築區 1.392/255（>12 佔 1.18%）；八關共用 `world.mjs` 技術可行，待 iPad 實機畫質人審（特別關注 S4 細竹與 S6 高反差屋頂）與 10 分鐘熱衰退驗收。Playwright 實測全入口 0 pageerror，詳見 `docs/HD2D_THREEJS_EXPERIMENT.md` M5-62／M5-63 項。
- **M5-52（2026-12-20，未部署、待 iPad A/B/A）**：依 M5-51 實機（baseline 42.24／overdraw 57.35／mist 37.68／buffer 37.77／sort 40.40／foreground 約 45／logic 60）判透明 sprite 繪製為主因；本機量測 full quad 7.54 屏、畫外僅 0.4%、alpha-0 為 0。僅擴大既有 alpha 裁切：不可變來源 full-frame sprite（solid/portrait/warm 種類與 repaint sheet 排除）＋gem 子矩形 cell 裁切，面板「Sprite 優化」optimized（預設）/original 可 A/B/A（切換作廢貼圖快取、暖機重建，不計 reupload）；不刪內容、不降解析度、不加預算、順序與判定不變。本機 Chromium A/B/A quad 7.04／4.66／6.76 屏、hold 像素均差 0.029/255、0 pageerror（軟體渲染，非 iPad FPS）；聚焦與完整回歸結果見收尾。入口與判讀見 `docs/HD2D_THREEJS_EXPERIMENT.md` M5-52 項。
- **M5-51-A-R1（2026-12-20，DEV 測試修正，未提交／部署）**：使用者已跑完測試；八組有效，`logic` 因預期黑畫面觸發不適用的 `hud-offset`，導致 `baseline-final` 未執行、complete=false。現已讓 logic CSS 對齊檢查標為不適用（仍保留尺寸、負載、context loss、實際停用驗證），非致命無效組不阻擋最終基準；同分頁有效紀錄仍可續測，只補 logic + baseline-final。聚焦 22/22、全回歸 2256 PASS／0 FAIL／1 TODO、容量 4.883GB／5GB PASS；未改正式玩法或部署。
- **M5-51-A（2026-12-20，隔離 DEV，未部署、待 iPad 實機）**：接續 M5-45 八組實機（A 41.16／B 39.57／C 38.68／D 39.52／E 41.28／F 37.77／G 42.72／A 複測 39.18 FPS，重傳皆 0；降解析度未顯著改善，不再視為已確認主因）與 M5-50-A／B 盤點方向，新增十組渲染成本隔離（基準、透明 Sprite overdraw、三層霧、Instance Buffer 寫入/上傳、排序、Canvas 前景/HUD、動態 raster、陰影更新、純戰鬥邏輯、基準複測），沿用種子 543／overrun 81 敵含 Boss／512 靈玉／四點巡邏／每組 180 秒；獨立一鍵按鈕、單組、續測（有效組即時保留＋同分頁 sessionStorage）、Wake Lock 支援偵測（LAN HTTP 明確提示）、背景/鎖屏作廢、逐組實際啟停用計數驗證與 JSON 匯出（`isoTest`）。排序遍歷無法安全跳過，只停 `ordered.sort` 並以 publishMs 與 logic 組差值量測遍歷，不偽造停用。正式畫質、技能、怪物、碰撞、配送與難度未改；本機聚焦 21/21、Chromium 短測九組計數命中且 0 pageerror（非 iPad FPS）。操作與判讀見 `docs/HD2D_THREEJS_EXPERIMENT.md` M5-51 項，入口 `http://192.168.50.107:8857/?v06Export=1&perf=1`。
- **M5-45（2026-12-20，隔離 DEV，未部署、待 iPad）**：工作樹最後可核對停點為 `js/port-performance.js` 與其測試的 100→75→100% 短隔離；未找到獨立 Skydive 實機 JSON。保留原隔離／Lv1，新增第一關重開 A–G 與 A→E→A，匯出 `renderTest`；入口及口徑見 `docs/HD2D_THREEJS_EXPERIMENT.md`。正式解析度、戰鬥及畫質預設未改。
  - iPad 操作修正：快速 A→E→A、完整 A→B→C→D→E→F→G→A 改為獨立按鈕；單組 A–G 與原診斷匯出保留。未變更壓測負載及口徑。
  - 本機 Chromium 無頭觸控模擬 1194×834 DPR2，隔離 LAN 路由、本機工作樹資源，HD-2D、四點巡邏、戰鬥種子 543、81 敵含 Boss、512 靈玉、七招有活動；每組 120 幀暖機＋180 秒。A/B/C/D/E/F/G/A 平均 FPS 59.99/59.99/60/60/60/60/60/60，後 60 秒 59.98–60，幀距 P95 均 16.8 ms；GPU P50 2.23/2.20/2.33/1.94/1.43/2.08/2.13/2.25 ms，P95 3.89/3.71/3.98/3.68/3.66/3.87/3.83/3.92 ms。每段 1080 次 GPU 樣本、disjoint 0。8/8 有效、144 桶、畫布邊界一致、未遇 Canvas 備援、淘汰／重傳 0，常駐採樣峰值 91,525,908 B（F）。首 A 仍有冷上傳，非鎖步。
  - 精靈四邊形估算 6.83–6.94 屏、實例 223.5–224.3 KB/幀、提交 P95 0.8–0.9 ms；E 比兩 A 均值 GPU P50 −36.2%、P95 −6.3%，G 僅世界縮放 P50 −4.9%。陰影刷新 376–1279 次／段，非等量；不能單憑桌機飽和 FPS 或單次 E/G 差判定 iPad fill rate、合成或同步瓶頸。未採動態解析度。`node --test` 聚焦面板、HD、M5-44、renderer、viewport 等 9 檔 132 PASS，瀏覽器矩陣及匯出退出碼 0。清除舊測試瀏覽器快取與自動擴充副本、M5-26 可重製逐幀壓縮輸出共 218,282,206 B，保留各摘要與失敗證據。

- **M5-44 GPU 渲染與幀同步優化（2026-12-20，接續未完，未部署；真機驗收未做）**：前任工程僅落 `js/game.js` 兩處 hazard warning sheet 的 30Hz 量化（一般 hazard fallback revision 與港口 `port-hazard` flush revision，`t`／角度／`elapsed` 以 30Hz 採樣、`x`／`y` 以 4 世界單位量化，sprite 擺位仍逐幀），外加 `hitsTile` 跳過無 hazard 觸及的 1500 tile；無文件、無測試、未做 A/B/A。現況補完：新增鎖定測試 `tests/m5-44-hazard-quantization.test.cjs`（5/5），並把 `hitsTile` 的 rainVortex 改為逐渦流判定（半徑 `max(hitRadius,(r||32)+20)*1.2+64`，涵蓋全部 vortex painter；無 `vortexes` 時保留保守 800）。證據結論（程式查核，非量測）：無後處理管線（`world.mjs` 單次 `renderer.render`，成本僅 fog／3 張 2320×760 mist 平面／1024 shadow 且 shadow 只在相機 256 tile 變化時重畫）；全部 sprite 批次 `transparent`＋`depthWrite:false`，sprite 對 sprite 無遮蔽剔除，overdraw 存在但改 `depthWrite` 會破壞半透明合成，未動；實例緩衝（instanceMatrix＋atlasRect＋uv／style）逐幀全量重寫；iPad backing 1723×1203（2.07M px）走桌面像素預算（`renderer.js` min 尺寸 <600 才用手機 1.28M 上限），降 DPR 未採（視為畫質取捨，待玩家 A/B）；fan／vortex／tide 的 pulse 依賴全域 elapsed，故 30Hz 量化不得再去掉 elapsed 項。玩家回報（未在本 repo 驗證）：第一關極限壓測平均 41.78 FPS、貼圖重傳已歸零。驗收目標未變：極限 45+、正常 51+、後期 46–47+ FPS，須 iPad A/B/A（overrun 180 秒分桶＋Lv1 對照）複驗，本機無頭軟體 FPS 約 5 不代表真機。

- **M5-43 規範固化（2026-12-19，僅文件，未改程式、未部署；M5-43-D 即此項，已完成）**：全域渲染優化已寫入強制規範——`AGENTS.md` 新增精簡規則與索引，`docs/HD2D_THREEJS_EXPERIMENT.md` 現行總則新增「全域渲染強制規範」專章（透明裁切／稀疏條帶、按需配置與淘汰、靜動分離、保序合批、96／160 MiB 硬限、分原因統計、八關共用、新增技能／Boss／動畫／特效從規；`port-hazard` 列待優化反面案例）。M5-43 量化成果保留於專章，本機無頭數字與待完成 iPad 驗收明確分開。

- **M5-43（2026-12-19，整合 M5-40-R1～R4／42，未部署）**：共用 HD 透明裁切、稀疏條帶圖集、按需準入、混合保序合批、技能及 Boss 動態參數化。詳見 `docs/HD2D_THREEJS_EXPERIMENT.md` 現行總則。Chromium 無頭觸控模擬、1194×834 DPR2、backing 1723×1203、亂數種子 543；8857 隔離頁以真實 overrun 巡邏，120 幀暖機後每段 180 秒，81 敵含 Boss、512 靈玉、投射物與施放有活動；非鎖步，非 iPad。A 為修改前工作樹腳本重播（world/runtime/contract/game/renderer/port-performance SHA256 前綴依序 `50e9538da32a/68d6a3a10b10/ddb1a0809cdf/2f81962b3116/7801a8db9937/8f0dd32e1ba8`）。以下 A/B/A 的 MB 為逐幀 RGBA 貼圖估算，重傳為淘汰後重新上傳的累計差。
  - S1：總量 478.82／10.16／538.90 MB（對兩 A 均值 −98.00%）、重傳 130.07／0／193.54 MB、淘汰 96／0／116、世界 P95 6.2／3.2／11.5 ms、平均 draw calls 159.46／61.81／159.48、軟體 FPS 5.25／5.77／5.51。B 首尾 5.77→5.83，常駐峰值 71,807,436 B。餘燼、砸地、衝鋒、風刃、碎石、火球採樣段皆無上傳，剩主角等首次使用及配送倒數。早期合批版 FPS 4.76，分離餘燼 shader、縮透明面積後回升。
  - S2：初版 60 秒重傳 906.75 MB（劣於 A），追至船姬獨立幀＋技能互擠，補條帶打包與配置前修剪。最終總量 3288.47／586.34／3391.29 MB（−82.44%）、重傳 2689.46／1.90／2797.67 MB（−99.93%；主角 0.72、Boss 1.18 MB）、淘汰 4403／45／4547、世界 P95 114.7／21.5／117.6 ms、平均 draw calls 135.93／34.38／131.96、軟體 FPS 4.99／5.81／4.87。B 首尾 5.86→5.72，峰值 100,632,136 B，已接近觸控 96 MiB。`port-hazard` 動態更新 568.47 MB，約 543 KB/幀，仍為主瓶頸；雷、刀、符命中與潮浪 B 段重傳 0。
  - 驗證：`npm run test:current` 283 檔 2243 PASS／0 FAIL／1 既有 TODO（港王水系美術），八關 HD 短測與 S3–8 DEV 切 Canvas 通過；六組 A/B 像素平均絕對通道差 0.046～0.268/255，非逐像素一致。未見 GL 錯誤或 context loss。修復暖機誤當採樣及隔離無效仍報通過；LAN 一鍵實跑 179.84 秒跨度、11 隔離及 Lv1 全有效，穩定、重傳 0。命令與探針最終退出碼 0，暫存已清。唯一 iPad 驗收 `http://192.168.50.107:8857/?v06Export=1&perf=1`，自然平均 51+、後期 46–47+、極限 45+、長局重傳及視覺待真機。

- M5-40 真實高負載貼圖快取優化（待玩家 iPad 複驗，未部署）：使用者自然遊玩摘要顯示第一關主角重傳約 977MB、第二關約 4,976MB、第二關 Boss 約 890MB（短時固定場景未重現，主因是移動換圖與長時間循環）。既有面板新增「極限80怪+Boss」預設（80 隻標記怪＋真實 Boss＋完整技能組），持續段預設 180 秒並按 10 秒分桶（18 桶）；新增逐類淘汰/重傳位元組與主角／Boss／動態／場景常駐量測。本機同場比較現行 LRU 與分區保留後，正式修剪改為冷幀→場景→動態 sheet→Boss→主角的類別優先序（仍以同一預算目標為界、冷幀一律先淘汰，常駐不放大），週期修剪同步給 Boss 360 幀寬限。本機 overrun 與縮短版完整一鍵測試皆 `valid`：81 敵＋Boss 在場、基準段主角與 Boss 重傳 0、常駐峰值約 89.9MB 未超預算（本機無頭 FPS 不代表 iPad）。聚焦 56 項相關測試、完整回歸 2234 PASS／0 FAIL／1 TODO；iPad 驗收目標：後期平均 51+、持續 46–47+ FPS，穩態重傳對照 977MB／4,976MB／890MB 降至少 95%。

- M5-38-R1／M5-39 切換污染修復與八關 Boss 快取盤點（待玩家 iPad 複驗，未部署）：M5-38 後期 60 秒六桶 51.91／51.50／51.93／52.99／54.39／53.93 FPS、短測 55.64、持續段主角重傳 0、總上傳 20.13MB 為使用者實測摘要（本機無原始診斷檔可核對），`auto` 修復保留。R1：全／半切換改於切換當下主動淘汰主角條目，並分開計數冷啟首次上傳、刻意切換建立與穩態重傳（不放寬門檻掩蓋）；面板主角相位先預熱完整動畫循環再採樣至少 120 幀，全解析對照段只豁免穩態重傳門檻（數據照常記錄），測後還原 `auto` 已驗證。本機縮短版完整測試（後期＋11 隔離＋Lv1 組）`complete` 且 `valid`，兩主角相位皆有效、基準段主角重傳 0。M5-39 先量測後結論：Boss 場景 20 秒窗 Boss 種類重傳 0 bytes（總重傳 5.5MB）、極限場景 11.5MB（主角最大宗），八關 HD 共用同一紋理快取與預算、Boss 存活期間逐幀使用而受保護——無 Boss 瓶頸證據，本輪不改 Boss 快取／畫質／幀數。10 分鐘自然遊玩診斷已備妥：同一入口自然遊玩第一／二關保持前景，下載 JSON 現含 HD 摘要（backend／context loss／frame time／逐類重傳）與 5 秒週期負載歷史。聚焦 56 項相關測試通過、完整回歸 2234 PASS／0 FAIL／1 TODO。

- M5-38 主角貼圖反覆淘汰／重傳修復（待玩家 iPad 複驗，未部署）：根因是主角逐幀圖（832×1024／1280×1024）總量約 437MB 遠超 96MiB 觸控預算，動畫循環幀被常態淘汰後逐張重傳（玩家上傳佔 99.96%），且動態 sheet 不可淘汰、靜態圖獨扛修剪壓力。修復：HD 路徑主角幀於 GPU 上傳時降至半解析度（觸控自動，桌機全解析，面板「主角貼圖」可切全／半做 A/B/A；不新增資產檔、不減幀、幾何位置不變，沿 M5-34 iPad 已驗證方向：玩家當時評畫質 PASS、重傳 -95.12%）；修剪改全域 LRU（冷幀→動態 sheet→新鮮靜態）、週期修剪只修到預算為止並給主角幀 360 幀寬限；新增累計建立數與逐類重傳位元組，`requestHitRate` 改用建立／請求計算並新增主角重傳門檻（`player-reupload-high`）。同負載本機 A/B/A：全解析淘汰 327 次／主角重傳 43.5MB（16 秒）、半解析淘汰 0 次／6.5MB、常駐峰值 90.2→71.6MB，再切回全解析恢復抖振；縮短版完整一鍵測試（後期＋11 隔離含主角全／半＋Lv1 組）`valid`、基準段主角重傳 0。聚焦 56/56、完整回歸 2234 PASS／0 FAIL／1 TODO；iPad 60 秒後期目標平均 51+ FPS 待玩家同入口實測確認。

- M5-37-R3 實驗室雙 Bug 修復與技能驗證（待玩家以同一入口複驗，未部署）：入口仍 `http://192.168.50.107:8857/?v06Export=1&perf=1`。進關前選場景改延遲初始化——技能／怪／靈玉／路線在每局首次 play tick 才套用且同場景重配會重套（修 Lv1 妖刀誤判有效）；測試期間僅實驗模式抑制升級選卡、Boss 答題呈現、死亡結算、自然波次／Boss 生成。負載固定化：初始化移除未標記小怪、自然生成停用、標記怪精確補滿（本機後期 22 隻恆定）、路線改固定矩形路點並驗證無遮擋、怪生成環拉近並設追速下限使近戰可施放。有效性加入預設技能等級核對、核心技能施放活動、投射物存在與既有心跳條件，不符即 `skill-level-mismatch`／`skill-inactive` 作廢。自動新增 Lv1 妖刀基準組（≥120 幀）與完整技能組對照；13 技能逐項帳本（等級／施放／特效事件／作用中物件）加每段上傳種類、淘汰／重傳／請求免上傳率，60 秒分桶新增上傳種類均值、貼圖體積與成長種類，供定位衰退（本機無頭分桶顯示 `player` 種類佔上傳大宗，待 iPad 60 秒實測確認）。本地驗證：進關前 Boss／後期、進關後啟用、固定怪數、縮短版完整一鍵測試（含隔離與 Lv1 組）皆 `valid` 且無中斷、關閉場景還原。本輪未改正式渲染行為（`world.mjs` 僅新增紋理請求計數欄位）。聚焦 48/48、完整回歸 2234 PASS／0 FAIL／1 TODO。

- M5-37-R2 真實戰鬥壓力場景（待玩家實機一鍵驗收，未部署）：沿用同一入口 `http://192.168.50.107:8857/?v06Export=1&perf=1` 與既有 Performance Lab，新增五種固定負載（前期／中期／後期／極限／Boss 戰），以真實 `addSpawnEnemy` 生成怪、真實 Boss 藍圖、`keys` 巡邏輸入與真實技能更新驅動 AI／碰撞／投射物／Boss 動畫／結界／靈珠，未加人工延遲；正式難度、美術、viewport 不變，關閉場景即移除標記怪並還原技能等級。面板「一鍵壓力測試」先持續採樣 60 秒並分 6 桶判衰退，再自動跑 9 項基準／隔離短測（含結界原版／隔離），逐項記錄 FPS、P95、世界耗時、GPU 上傳、實際負載與 HD 心跳有效性，同一下載 JSON 匯出；結界 A/B/A 在選定壓力場景下亦可直接跑。本機 Chromium 驗證：後期 25 怪、6 秒內投射物峰值 6、Boss 現身、HD rows 持續推進、關閉後還原（無頭軟體 FPS 約 5 不代表 iPad；怪種組成依真實 elapsed 門檻，敵方遠程需後期時間帶入）。聚焦 49/49、完整回歸 2234 PASS／0 FAIL／1 TODO。

- M5-37-R1 單一 iPad 測試入口（待玩家實機一鍵驗收，未部署）：入口收斂為同一網址 `http://192.168.50.107:8857/?v06Export=1&perf=1`（gate 只放行此精確參數組合，沿用 QA 存檔、不授予 DEV）。自然跑關恢復「匯出效能 JSON」鈕（夜行町／雨夜港兩關正式 HD 皆可）；效能面板新增「一鍵結界 A/B/A 測試」，自動原版→分層→原版、每段暖機 60 幀後採樣 240 幀，固定負載 512 靈玉＋Lv5 靈陣＋配送結界，逐段記錄 FPS、P95、世界渲染耗時、GPU 上傳量及樣本有效性，下載診斷 JSON 即含 `barrierABA`，不再手動切三個網址。本機 Chromium 無頭驗證三段 valid：原版上傳 878,592 B/幀、HD 世界均值約 2.95 ms，分層 2,742 B/幀、約 1.74 ms（無頭軟體渲染 FPS 不代表 iPad）。聚焦 55/55、完整回歸 2231 PASS／0 FAIL／1 TODO；未改 viewport／美術，未正式部署。

- M5-37 配送結界渲染：根因是 HD 結界 `contentRevision` 每幀含倒數與動畫時間，整張離屏畫布重繪並上傳。分層後光環貼圖只在傾角改變時上傳，霧／光絲／火花改用固定貼圖，倒數文字每秒更新。本機 Chromium 1194×834 DPR2、A/B/A 各 150 幀：原版結界額外世界渲染 1.092 ms、每幀上傳 878,592 B；分層額外 0.181 ms、上傳均值 1,475 B（僅文字），額外成本降 83.5%。中心畫面均值差 1.34。未改 viewport、未部署。iPad 入口見本機 Performance Lab `?perf=1&barrier=original|layered|off`。

- M5-13/14 主角 GPU 實驗：S1／S2 的本機 Chromium 觸控探針，裁切候選分別減少 47.1%／93.8% 重傳 bytes，兩組峰值低於 96 MiB。S1 觸控 1% low 下降，候選保留在 scratch、正式停用。既有 V06 LAN／V07 效能匯出已補 canonical 主角版本與逐類紋理統計，待真機取證。收據 `scratch/muse-night-20261214/M5-cleanup-release-20261216/13-14-player-gpu-long/receipt.json`。

> 歷史歸檔（M5-03，2026-12-16）：2026-12-15 以前章節全文已移至 `docs/roadmap-archive-pre-20261216.md`（保留原文，僅特定查證時讀取）。現行待辦以本檔頂端章節、M5 收據與 `docs/HD2D_THREEJS_EXPERIMENT.md` 現行章節為準；既有 12-15 待驗收項已於 M4/M5 章節與收據 carry-forward。

## 2026-12-16｜M5-01～07 專案清理與發布準備：盤點完成、安全清理僅快取 14 檔、roadmap 歷史歸檔（預設閱讀 143k→6.8k 估算 tokens）、死碼唯讀審查、八關效能分級、563 筆提交批次規劃、完整回歸 2224 PASS（玩家 iPad 驗收中，凍結現役程式/素材，未部署）

- M5-01：目錄盤點（assets 2059/375MiB、art 5156/1670MiB 含母帶、scratch 25829/5424MiB）；引用掃描 assets/img 零未引用、dev-runtime 310 候選經第二輪驗證多為樣板/gate 圖樣路徑（用途不明，禁刪）；SHA 重複 713 組（609 組正式↔DEV 故意複本 96.6MiB、104 組舊名 alias 23.5MiB，均保留）。
- M5-02：僅刪可重製快取 14 檔／15,333 B（__pycache__＋Playwright .last-run，皆 scratch/gitignored）；刪後 iPad LAN 8857 等入口只讀探測全 200。約 570MiB 大型 scratch 輸出（tool-lab/balance/a6-b3）與候選集列玩家決策表，未在驗收期刪。
- M5-03：roadmap 2026-12-15 以前 293 章節全文逐字歸檔至 `docs/roadmap-archive-pre-20261216.md`（sha 41995e34…），roadmap 只留今日 18 章節＋歸檔指標（429,923→20,391 B）；HD2D 規格加閱讀預算註記（現行章節僅約 18.5KB）。跨檔逐行重複 0。
- M5-04（唯讀）：3 個零遊戲引用模組（onyo-vfx／game-ink-trail／p42-camera-model，僅測試引用）、10 個零引用 export（batches/contract）、DEV gate 26 項經核均為內部/API 表面非死碼；fusion 與 fallback 鏈依政策保留。Knip 本機不可用，已以靜態分析替代。
- M5-05（唯讀）：正式 S1/S2 HD、S3–S8 Canvas；M4-08 前探針顯示觸控預算 96MiB 八關全超（109–166MiB），M4-08 後僅 S8 實測入預算（85.78MiB），S3–S7 待凍結解除後補測；分級方案 P1 補測、P2 區域裁切/冷紋理泛用化、P3 深度/遮蔽一致化（玩家定案項）。
- M5-06（僅規劃）：564 筆（-uall 688 檔）分類為 B0 工具基底～B9 文件共 10 批次，SW/清冊同步 B8 殿後；game.js（1622 行）／renderer.js（1650 行）需 hunk 分段或整合批次二選一；pnpm-lock 與 packageManager pin 建議排除待決。
- M5-07：`npm test` 2224 PASS／0 FAIL／1 TODO、清冊 PASS（2011/145）、legacy-check PASS（84 來源）；伺服器未重啟、staging 空、HEAD 7cf0737；發布阻塞見收據（iPad 驗收未完、S3–S7 觸控峰值未測、玩家決策項、字型授權）。收據 `scratch/muse-night-20261214/M5-cleanup-release-20261216/`（01～07 各 receipt.json＋最終彙總）。

## 2026-12-16｜M4-11～15 續行：過期 DEV 全數重啟＋8860 恢復、夜城 w1 duel 補測 won、重傳 A/B 無合格變體（現行政策保留）、八關集中入口補頁、完整回歸 2224 PASS 待 iPad 真機（未部署）

- M4-11：經本輪明確授權重啟過期 serve-tilt（8857 loopback＋LAN、8858、8861–8863、8960、8961；各 PID 命令列先核實，8864 已於同日較早重啟且 gate 現行故保留），並新啟 S4 8860。9 綁定全 HTTP 200、dev-mode hash 與磁碟一致；8860 gate 實測 plain 403／exact referer 200（yomi windup 與 s4ab manifest），S4 AB/BR 入口恢復。
- M4-12：夜城（第一關）w1 Boss duel 補測 won（7.939s；舊跑 120s timeout），`targetBossDefeatedObserved=true`、0 errors、僅 DEV duel 存檔；M4-09「夜城待補跑」結案（lab 分類，非自然通關）。
- M4-13：HD-2D 重傳開銷同 session A/B（S8 wave4 desktop＋touch）：現行（A）重傳總量 271.48 MiB、峰值 149.70/156.33 與 85.78/92.40 MiB（預算 160/96 內）；B 遲滯觸發降 16.2% 但 maxHigh 166.20/102.48 超預算、C 寬限總量反升、D 保護 motion 反升 32%——無變體通過預註冊門檻，`world.mjs` 未改（SHA 前後一致）。
- M4-14：9001 index25 既有 22 連結全 200 但缺 8860 與多關 play 入口；新增八關集中頁 `http://127.0.0.1:9001/eight-stages.html`（9001 serve25 重啟掛載、新 PID 14704），頁內 23 連結全 200。
- M4-15：`npm test` 2224 PASS／0 FAIL／1 TODO、`asset_registry --check` PASS（2011 files/145 aliases）、porcelain 563 與 staging 空不變、未 commit／push／deploy、未改已核准美術與平衡。iPad 驗收僅準備完成：正式路走 LAN `192.168.50.107:8857`（無參數，S1/S2 正式 HD）；S4–S8 DEV HD gate 限 loopback hostname、LAN 會 fail-closed 回 Canvas（設計，非故障），清單見收據目錄 `ipad-acceptance-checklist.md`。收據 `scratch/muse-night-20261214/M1-A-R1-locomotion/M4-engineering-20261216/11-15-continue/receipt.json`。

## 2026-12-16｜M4-06～10 續行：DEV 埠核對、主角 manifest 容量與 walk 契約修正、HD-2D 安全紋理回收落地、Boss 缺席確認為 lab 分類缺陷並修（完整回歸 2224 PASS、清冊 PASS、563 筆不變、未部署）

- M4-06（僅檢查未重啟）：8857/8858/8861–8864/8960/8961 均 HTTP 200 且靜態檔與磁碟一致，但 12/15 12:26 前啟動的程序持有早於 serve-tilt.cjs 17:33 更新的 gate 邏輯（8864 已於 12/16 重啟驗證現行 gate）；8860 未監聽，S4 HD 待操作員啟動。
- M4-07：主角 manifest 容量統計錯誤已修正（total 24,239,732→36,676,596 B、decoded 341,573,632→436,994,048 B，104 幀逐檔 sha/bytes/size 全驗並附逐動作表）；walk/runOnly 契約明文化——正式 renderer 恆傳 runOnly:true 且只預載 idle/attack/run-r1，walk 為保留的 dormant 集（非正式可達移動動作），無美術/行為變更。聚焦 40/40。
- M4-08：依 S8 B 探針將安全紋理回收原生落地於 `js/hd2d/world.mjs`（每幀朝預算−10MiB 回收，保護當幀/替代圖/固體/動態畫布，hurt 優先）；同場量測桌面峰值 239.34→149.84 MiB、模擬觸控 178.23→85.92 MiB（均低於 160/96 預算，306 圖、0 錯誤），重傳開銷如實記錄；C 區域裁切維持探針未採用。聚焦 34/34。
- M4-09：京都 w2／夜城 w1 Boss 缺席根因為 lab 分類缺陷而非正式缺陷——目標 Boss 已被擊殺（HP 單調下降至 ≤0 樣本間隔消失）、下一波尚未到 bossTimes（京都至 478.95s 未達 480、夜城 298.97s 未達 360），且 lab 以全波次 encounterComplete 結束單波 duel 結構上不可達。修正僅限 exact duel route（遙測加 schedule 快照、runner 以目標波次 defeated 判定結束，正式語意不變）；京都 w2 重跑 won（23.759s，修前 120s timeout，0 錯誤），聚焦 43/43；夜城同機制未重跑。
- M4-10：`npm test` 2224 PASS／0 FAIL／1 TODO；`asset_registry --check` PASS（2011 files/145 aliases）；porcelain 仍 563、staging 空，未 pull/reset/clean/add/commit/push/deploy，未改已核准美術或數值。待操作員：重啟舊 DEV 埠並啟動 8860；監督可補跑夜城 w1 duel 確認。收據 `scratch/muse-night-20261214/M1-A-R1-locomotion/M4-engineering-20261216/06-10-continue/receipt.json`。

## 2026-12-16｜M4 切片01 HD-2D 規格收斂（文件完成，正式 gate 未開）

- 依 M3 `04-hd2d-gap` 收據收斂現行 HD-2D 規格至 `docs/HD2D_THREEJS_EXPERIMENT.md` 頂端現行章節（#current-hd2d-convergence-20261216）：補 S4BR、V0.9–V0.12、逐關驗收表與可點開逐關 A/B checklist。明列 S1/S2 正式 HD、S3–S8 僅 exact loopback DEV HD（8857–8864，S4=8860／BR Boss Lab 另准 8960），含實際參數／埠／DEV 存檔鍵、R2 面板開關（全 default-off）、S6/S8 shipped-review 五參專路、96 MiB 觸控／160 MiB 桌面程式預算與真機驗收項。
- 已實作未驗收與待人審已分開標示：S3 三王 atlas 與 C1/C2/C3A、S4 AB vs BR、S5–S8 R2 皆未核准，正式幀（STUDENT_TRIAL）不等於逐幀核准；S3 正式 motion 幀／gate、S5–S8 景深（off）、S3/S4 建物 localFade 對照仍待決策。本次僅改規格文件，未改程式、未開正式 gate、未動已核准素材；聚焦測試結果見 M4 切片01收據。

## 2026-12-16｜升級卡精簡與委託氣泡收窄（待玩家驗收）
- 玩家圖一：百分點於顯示層縮寫為 %，原暴擊加算規則、上限及倍率不變。保留原金框及插畫，新增局部銘牌 raster 色層（主動原藍、被動橘紅、變異紫、補油綠），添燈香油顯示補油。變異保留母技能名稱；卡下僅鍵盤序號及真實進度格，詳情左欄只留名稱。和紙閱讀區降低紋理，裝飾原稿保留。
- 玩家圖二：委託氣泡寬 196→156，icon 42→38 且往中心移，文字／四格集中、時間條等比收窄；保留密封貨箱及學習資格判定。
- 聚焦 40 PASS；完整 2221 PASS/0 FAIL/1 TODO；asset_registry PASS 2011 files/145 aliases，media revisions 1993。Chrome 直接呼叫正式升級 UI 目視確認卡面橘紅/綠、無重複分類及精簡說明；四張新資產 HTTP 200、0 pageerror。氣泡實機視覺及 iPad 待玩家驗收。未部署。

## 2026-12-16｜R3/S HD-2D 正常跑關入口
- 玩家指出原 `?dev=1&playerV3=1` 為 Canvas；新增 exact loopback `?dev=1&playerV3=1&hd2d=v06`，獨立 DEV 存檔 `yokai-delivery-dev-playerv3-hd-v1`，正式規則。選「開發選關」→第1關→「直接進關」。原 Canvas 保留對照。既有 HD Boss Lab `?dev=1&bossLab=configure&hd2d=v06` 亦可用。
- 真 Chrome / Three.js 短測兩入口均進入 play、backend HD-2D、worldFrames 3（初始 Canvas 6）、idle/attack/run-r1 ready、0 pageerror；正常入口初次僅停在選關畫面，實際點選進關後通過。6 項 gate tests 通過，未做長局或 iPad 實機效能，不部署。

## 2026-12-16｜R3/S 共用錨點與長刀閃幀修復（待玩家複驗）
- 玩家反映攻擊腳底下移、跑步變大；R3 已核准母帶取 idle 9/run 23/takeoff 7/stop 7 幀，與 S 14 幀同固定尺度及世界地面錨點，正常移動暫用 R3 run（獨立走路待重製）。舊幀備份保留，現役清冊 104 幀。Chrome 受控 Canvas 與 HD sprite stub 驗證共用地面線及尺度。
- 玩家反映兩刀之間必閃舊長刀；根因 S 0.56 秒 visual lock 先結束但 attackPose 仍 true，回傳 null 導致舊 atlas/V2 攻擊。現在保留 S 末幀直到既有 pose 訊號解除，11 處既有攻擊事件同步重啟 S（即使訊號未歸零）；新版載入失敗則退無刀待機/移動而非舊長刀。未變更傷害、冷卻、碰撞、劍氣。
- Chrome 受控重現跨 0.56s、連擊重啟與普通復位，Canvas/HD sprite stub 均 f01→f14→f14→f01，模擬缺圖退 idle atlas，0 pageerror。完整回歸 2220 PASS/0 FAIL/1 TODO。真玩家與 iPad 手感複驗待做；未部署。

## 2026-12-16｜R5-S 普攻玩家選定、接入本機（遊戲手感待驗）
- 玩家選 S（seed 743433280035605）。原 124 幀母帶保留；取 f51/53/55/57/59/61/65/99/103/107/111/115/119/124 共 14 幀，壓縮近靜止停留與復位至既有 0.56s 攻擊姿態窗（25fps），單一全局尺度及底部錨點 640/989，1280×1024，5,692,008 B。舊 8 幀 byte-identical 備份 `R5-attack/S/pre-integration/`，原母帶與製程保留；末幀仍持短刀，回待機的收刀細節另驗。現役 82 幀。
- Canvas/HD 共用 live 選幀，實測發現舊 SpriteCook atlas ready 會覆蓋 V3，已針對 attack 提升 S 優先權，原 atlas 保留 fallback，避免疊加舊 atlas 刀光；其他動作維持既有路徑。開局預載 S，失敗仍回退；沿用共享 attackPose 訊號與既有劍氣、傷害／冷卻，不調戰鬥。既有事件先觸發劍氣，S 動畫配合 0.56s，未做精確新命中時序。初次回歸的 preload 期望及 cache stamp 已修正。
- 聚焦測試及完整回歸 2219 PASS/0 FAIL/1 TODO；asset_registry --check PASS 1985 files/145 aliases，SW media revisions 更新。真 Chrome 受控 renderer：舊 atlas ready 仍 Canvas 14/14、HD present.sprite stub 14/14，左鏡射與新攻擊 edge 重觸發通過；另真 Canvas Boss Lab 短戰 27 次 S draw、觀察 12 個不同幀（含 f14），Boss HP 150→133.42，0 pageerror。未做真 HD GPU、真 iPad、自然通關、劍氣手感驗收。正式 release worktree 不動、未提交／部署。
- 本機玩家入口 http://127.0.0.1:8961/?dev=1&playerV3=1 或 http://127.0.0.1:8961/?dev=1&bossLab=configure 。R3 其他移動動作仍未接入。

## 2026-12-16｜普通攻擊 R5 最終輪 R/S/T 待選
- 玩家核准 Q 短刀武器、姿態接近完美；要求 K 的伸展感、攻擊手臂更直、後腳踮起發力。沿用 Q knife-only 雙參考與 R3 生成規格，OS 隨機 seed R 5890853615765672／S 743433280035605／T 480531334527068。
- 三段完成 372 幀，白色保護指標損失 0、外框不透明殘留 0。接觸表可見短刀維持、前膝屈曲與後跟抬起的弓步延展；三段伸臂程度略異，S 較明顯，仍待真人比較完整劈砍軌跡。收勢持刀與正式動作節奏須另驗。
- http://127.0.0.1:9002/R5-attack/?set=RST ，Chrome 三段同步、原片切換及透明逐幀通過，零 pageerror；K/Q 與其他候選全保留，未接入、未部署。

## 2026-12-16｜R5-Q Knife 用詞控制試驗（待玩家驗收）
- 玩家建議使用 knife／短剣而非 katana。Q 沿用 P 雙參考、K seed 4384887880812005、1024×768、24fps、124幀、6 steps；改以 pocket-sized knife 及手臂由高至低弧形掃動描述，完全移除 sword/katana/tanto/dagger/blade 及劍氣語彙（含否定描述）。
- 生成及色鍵完成 124 幀，白色保護指標損失 0、外框不透明殘留 0；接觸表可見刀身明顯縮短、未見突出刀鍔及長劍氣殘影，仍待玩家確認完整動作與收刀銜接。單次對照不證明唯一原因。
- K/Q 同步比較 http://127.0.0.1:9002/R5-attack/Q-knife/ ，Chrome 播放與參考圖載入通過，零 pageerror。未替換現役、未部署。

## 2026-12-16｜R5-P 短刀視覺參考驗證（未通過）
- 玩家退件 MNO：刀身未明顯縮短且仍有刀鍔，應優先可藏於懷中的短刀，特色化長刀僅備援。K 仍為目前首選、非正式核准。停止同 prompt 無限抽卡。
- 本機 Qwen 圖編輯首稿角色漂移，獨立道具首稿噪點，均不使用；UC 道具圖 `P-shortblade/prop-uc.png` 成功呈現短刃、無外凸刀鍔、深藍柄及紅繩。以原 R3 角色＋此獨立道具雙參考、K seed 4384887880812005 生成 P，124 幀、1024×768；白色保護指標 0 損失，外框峰值 120。影片中刀仍變長並出現鍔／劍氣殘影，不達要求。未替換任何現役。
- K/P 同步比較及道具圖 http://127.0.0.1:9002/R5-attack/P-shortblade/ ，Chrome 通過、零 pageerror。下一步若保留短刀方向，採更強的持刀參考控制或角色動作與武器分層，而非無限抽 seed；長刀改特色設計須另核准。所有候選及母帶保留，未部署。

## 2026-12-16｜普通攻擊 R5 第五輪 M/N/O 待選
- 玩家評 K 目前最佳但刀太長。第五輪以 K 原 prompt 僅替換武器描述為無刀鍔合口式短刀；OS 隨機 seed M 7702146971508071／N 4369204330586784／O 3280544778810289。其餘 R3 參考、模型、1024×768、24fps、124幀、6 steps、色鍵不變。
- 三段完成 372 幀，白色保護指標 0 損失；M 外框殘留 0，N/O 峰值 1628/496。接觸表顯示模型仍未穩定遵循短刀及無刀鍔約束，M/N 仍生成劍氣殘影，O 刀明顯長且有鍔；K 保留為玩家目前首選，尚未正式核准。
- http://127.0.0.1:9002/R5-attack/?set=MNO 為第五輪，前四輪保留。Chrome 同步播放、原片切換、透明逐幀及 JKL 路由通過，零 pageerror；未替換現役、未部署。若仍不合格，改採含正確短刀的參考圖控制，而非反覆抽同 prompt。

## 2026-12-16｜普通攻擊 R5 第四輪 J/K/L 待選
- 玩家要求由上往下弧形劈砍而非突刺，以配合妖刀斬圓弧劍氣。第四輪 J 6691731557242958／K 4384887880812005／L 8204817289872624，OS 隨機 seed；同 R3 參考、模型、1024×768、24fps、124幀、6 steps、色鍵。
- 三段生成及去背完成，新增 372 幀；白色保護指標 0 損失。接觸表顯示高位預備到低位劈斬，但模型仍自行生成劍氣殘影且刀長偏長，三段外框觸邊峰值 J 3753／K 1980／L 3148；未達直接接入標準，需玩家選動作後另處理特效分層、裁切及收刀銜接。
- http://127.0.0.1:9002/R5-attack/?set=JKL 為第四輪；前三輪保留。Chrome 同步播放、原片切換、透明逐幀及前三輪路由通過，零 pageerror。未替換現役、未部署。

## 2026-12-16｜普通攻擊 R5 第三輪 G/H/I 待選
- 玩家要求屈膝弓箭步、戰鬥態勢、短刀約前輪半長及完全隨機 seed。第三輪以 OS `secrets.randbelow` 抽出 G 7157021011352695／H 4997012551533468／I 6722458544480479，非流水號；同 R3 參考、模型、1024×768、24fps、124幀、6 steps、色鍵。
- 三段完成 372 幀，白色保護指標 0 損失；G/H 外框殘留 0，I 峰值 108。接觸表顯示屈膝、前後腳分開、低重心前踏斬擊明顯改善；刀長仍有變化且 I 觸邊，收勢持刀待處理，不等於正式核准。
- http://127.0.0.1:9002/R5-attack/?set=GHI 為第三輪；ABC/DEF 保留。Chrome 同步播放、原片切換、透明逐幀及前兩輪路由通過，零 pageerror。未替換現役、未部署。

## 2026-12-16｜普通攻擊 R5 第二輪 D/E/F 待選
- 玩家認為第一輪 C 較佳但揮刀向天空，第二輪修正 prompt 為面向地面近身敵人腰腹高度的橫斬／略向下斬。D/E/F seed 202612164／202612165／202612166，同 R3 參考圖、模型、1024×768、24fps、124 幀、6 steps、色鍵。
- 三段均生成及去背完成；新增 372 幀，白色保護指標 0 損失，外框觸邊峰值 D 396／E 264／F 532 像素。接觸表三段的出刀末端較接近水平或向下，但仍存在高舉蓄力、長刀與可能裁切，不冒稱完全符合；收刀銜接待處理。
- http://127.0.0.1:9002/R5-attack/?set=DEF 為第二輪；?set=ABC 保留第一輪。Chrome 同步播放、逐幀、原片切換及 ABC 路由通過，零 pageerror。母帶未替換現役、未部署，待玩家選擇。

## 2026-12-16｜主角動畫 seed 規範與普通攻擊三選一
- 玩家指定主角 seed 固定、普通攻擊例外用不同 seed 三段供選。R3 基準 202612161；攻擊 A/B/C 202612161／202612162／202612163，同參考圖、模型、prompt、1024×768、124 幀、24fps、6 steps、洋紅色鍵。規範更新 `docs/ASSET_CONVENTIONS.md`；不同 prompt/解析度即使同 seed 也不保證同姿勢。
- 攻擊候選集中頁 http://127.0.0.1:9002/R5-attack/；候選來源 `scratch/muse-night-20261214/M1-A-R1-locomotion/R5-attack/`。本機 ComfyUI 三段皆生成及色鍵完成，372 幀；白色保護指標 0 損失，A/B 有觸邊（A f45、B f25/26/29/41–44/51），C 外框殘留 0；接觸表 A/B 刀尖可能截斷、B 刀身偏長，三段收勢仍持刀，銜接待機需另處理。Chrome 三段同步播放、原片切換、逐幀透明圖通過，零 pageerror。未替換現役、未部署，待玩家選擇後再決定正式取幀與接線。

## 2026-12-16｜M1-A-R3 原生高解析度動畫（玩家畫質與動作核准）
- 玩家確認「R3畫質跟動作都過關」。R3 母帶、原生 1024×768、色鍵白色保護及單一母帶四段製程定案；保留母帶、參考圖、workflow 與 SHA 清冊。此核准僅涵蓋候選影片／動作，不等於遊戲內接線及效能驗收。後續走路、衝刺、攻擊、輕重傷、擊倒、勝利沿用此製程；正式幀組、共享錨點、相位接續、Canvas/HD-2D 與 iPad 資源預算另驗。
- 玩家核准 R2 同一母帶及色鍵去背方法；五官模糊需提高原生解析度。R3 本機 ComfyUI 同模型、提示詞、seed、6 steps、175 幀／24fps／7.29 秒，1024×768（相較 768×576 像素 1.78 倍），從原始 V2 立繪重新配高解析度參考圖，非插值放大。生成成功；重生動作相位不同，不宣稱與 R2 同幀姿勢等同。
- 175 幀色鍵處理白色像素 alpha 損失 0、外框不透明殘留 0；候選切片起跑 f29–40、跑步 f41–127（3.63 秒）、跑步循環 f50–95（與 f96 比對）、急停 f128–140、待機 f141–175。臉部放大比較及完整影片待玩家驗收；無語意品質自動核准。
- http://127.0.0.1:9002/R3/ ：R2/R3 影片、臉部放大、逐幀透明背景切換；Chrome 六段 seek/播放與原尺寸圖通過，零 pageerror。原始母帶與候選在 `scratch/muse-night-20261214/M1-A-R1-locomotion/R3/`。未接入遊戲、未部署；正式輸出幀數、壓縮與 iPad 記憶體另驗。

## 2026-12-16｜M1-A-R2 單一母帶＋色鍵去背候選（待真人驗收）
- 玩家退件 R1：白狐耳與面具被誤刪、腳間淡綠殘留、獨立母帶接續斷層。改為本機 ComfyUI 同一 7.29 秒／24fps／175 幀影片，以原主角 V2 立繪與高飽和洋紅背景生成；原始影片保留。無付費 API。
- 使用色鍵及白色保護，而非 rembg 全局遮罩；175 幀檢測定義白色像素 alpha 損失 0、外框不透明殘留 0。數值不等於完整語意去背或玩家驗收。初選起跑 f39–48、跑步 f49–125（3.21s）、跑步循環 f81–114（與 f115 相位比對）、急停 f126–136、待機 f137–175；同畫布同尺度，不逐幀拉伸。
- 預覽 http://127.0.0.1:9002/R2/，原片、去背合成及透明圖逐幀對照。候選在 `scratch/muse-night-20261214/M1-A-R1-locomotion/R2/`；未替換現役、未部署；仍待完整步態、色鍵邊緣、停步及循環人審。走路和戰鬥動畫尚未重製。

## 2026-12-16｜M1-A-R1 移動取幀返工候選（待真人驗收）
- M1-A 玩家整體退件：走路單腳踏步、待機倒帶重置、起跑／急停比例不一致、攻擊不順、勝利不明顯。既有母帶不刪、不重新生成。
- 本機隔離比較 http://127.0.0.1:9002/（9001 集中頁亦有入口）：原影片、舊版、新版，待機 20／走路 15／跑步 17／起跑 13／急停 16，合計 81 幀。候選保留來源時間差及共用腳底線，起跑／急停單組統一尺度、以畫布無裁切為硬門檻；待驗完整步態、循環、比例與過渡，非最終修復。起跑跳過既知瑕疵 f041–47，仍有時間間隔，可能需重製母帶。縮小版僅供比較。
- Chromium 六模式載入成功，零 pageerror；未改遊戲資產、未接入、未部署。候選路徑 `scratch/muse-night-20261214/M1-A-R1-locomotion/manifest.json`。下一步待人審後處理戰鬥／勝利動畫。
