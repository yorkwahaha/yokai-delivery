# 現行文件索引

更新：2026-12-07。這是日常文件的唯一入口。先讀根目錄 AGENTS.md 與 roadmap.md，依任務查下表，不批次讀取所有報告。

| 主題 | 現行入口 |
| --- | --- |
| 遊戲及玩法 | [GAME_DESIGN_MASTER.md](GAME_DESIGN_MASTER.md)、[PRODUCTION_PLAN.md](PRODUCTION_PLAN.md) |
| 當前交接及待辦 | [agent-handoff.md](agent-handoff.md)、[roadmap.md](../roadmap.md) |
| Agent 協作（事件驅動） | 全域規範 `~/.config/opencode/AGENTS.md`「Agent 協作事件規範」段為單一權威（主動送事件、禁輪詢完成判據、三輪止損、單 writer）；專案調度與額度原則見根目錄 `AGENTS.md`「額度優先協作」段；確定性狀態機為 `tools/watchdog-v3.py`，僅處理停滯／無效回報／Session 變更／額度耗盡等異常路徑，正常完成不經 Watchdog。`rescue-check` 預設 stale 600 秒且只告警、不轉狀態、不放行接管；`bridge-observe --once --status-file … --bridge-dir …` 只唯讀驗證 Bridge 指定 run/job（status fresh 0–600 秒、fixed_slots、inspect 0–120 秒、同 generation、只認最後一行 Codex footer 精確模型、額度須人確認）並依序輸出 inspect→read→review 計畫供人經 Bridge 佇列執行，不送請求、不釋放、不接管 writer，Bridge 仍是唯一派工權威。review/read ID 由 run+job 穩定雜湊導出，並以 Bridge status/receipts/pending 檔去重——此為 plan 模式界限，未經另行真實授權不宣稱自動防重播已實測；V2.3 read 收據不含 job 欄位，read 與 dispatch 須分兩次核對。歷史文件中的舊表述僅供查證，現行以本列三處為準。 |
| 現行 HD-2D／V0.7-B2.5、V0.8-B0 DEV | [妖櫻山道 B0](HD2D_THREEJS_EXPERIMENT.md#v08-b0)、[建築投影試作](HD2D_THREEJS_EXPERIMENT.md#v07-b25)、[小船與海浪修正](HD2D_THREEJS_EXPERIMENT.md#v07-b2r1)、[水域與碼頭深度](HD2D_THREEJS_EXPERIMENT.md#v07-b2)、[局部亮暗矩形修復](HD2D_THREEJS_EXPERIMENT.md#v07-b1r2)、[地板接縫修正](HD2D_THREEJS_EXPERIMENT.md#v07-b1r1)、[濕地材質與港王短測](HD2D_THREEJS_EXPERIMENT.md#v07-b1)、[雨港技術基準](HD2D_THREEJS_EXPERIMENT.md#v07-b0)、[第二關盤點](HD2D_THREEJS_EXPERIMENT.md#v07-a)、[第一關正式 V0.6](HD2D_THREEJS_EXPERIMENT.md#v06-release)、正式 `js/hd2d/` 與 `js/hd2d-entry.mjs`；scratch overlay 僅為歷史比較 Lab。V0.8 僅 8858 隔離 DEV。 |
| 八關及素材路徑 | [PROJECT_FILE_MAP.md](PROJECT_FILE_MAP.md)、[STAGE_PATHS.json](STAGE_PATHS.json)、[ASSET_CONVENTIONS.md](ASSET_CONVENTIONS.md)、ASSET_REGISTRY.json、ASSET_INVENTORY.json |
| 美術 | [ART_STYLE.md](ART_STYLE.md)、[ART_STAGES.md](ART_STAGES.md)、[ART_PROMPTS.md](ART_PROMPTS.md)；有衝突以當前母風格、核准清冊及 AGENTS 為準 |
| 詞庫及配送語音 | [DELIVERY_MEDIA_PATHS.md](DELIVERY_MEDIA_PATHS.md)、js/delivery-lexicon.js |
| 第 7–9 招 | [LATE_SKILL_MUTATIONS_20261121.md](LATE_SKILL_MUTATIONS_20261121.md) |
| 第 10–13 招 | [ACTIVE_SKILLS_10_13_DESIGN.md](ACTIVE_SKILLS_10_13_DESIGN.md)、[ACTIVE_SKILLS_10_13_IMPLEMENTATION.md](ACTIVE_SKILLS_10_13_IMPLEMENTATION.md) |
| 八關整合／音效 | [STAGE78_DEV_COMPLETE_20261126.md](STAGE78_DEV_COMPLETE_20261126.md)、[STAGE58_AUDIO_PRODUCTION_20261126.md](STAGE58_AUDIO_PRODUCTION_20261126.md)、[SFX_SOURCE_AUDIT_20261107.md](SFX_SOURCE_AUDIT_20261107.md) |
| iPad／UI | [IPAD_PERFORMANCE_OPTIMIZATION_PHASES.md](IPAD_PERFORMANCE_OPTIMIZATION_PHASES.md)、[UI_COMPENDIUM_BUILD_REWORK_20261126.md](UI_COMPENDIUM_BUILD_REWORK_20261126.md) |
| 試玩／未核准美術 | [FIRST_FOUR_STAGES_POLISH_PHASE_E_20261125.md](FIRST_FOUR_STAGES_POLISH_PHASE_E_20261125.md)、[FIRST_FOUR_STAGES_ART_AUDIO_BACKLOG.md](FIRST_FOUR_STAGES_ART_AUDIO_BACKLOG.md)、[FIRST_FOUR_STAGES_QUALITY_BALANCE_AUDIT_20261125.md](FIRST_FOUR_STAGES_QUALITY_BALANCE_AUDIT_20261125.md)、[NEON_INTEGRATION_AUDIT_20261127.md](NEON_INTEGRATION_AUDIT_20261127.md)、[八關公開版 Neon 審查與修復](NEON_PUBLIC_RELEASE_AUDIT_20261128.md) |
| 測試與歷史查證 | [TEST_SUITE_STATUS.md](TEST_SUITE_STATUS.md)、[HISTORICAL_TESTS.json](HISTORICAL_TESTS.json)、[HISTORY_INDEX.json](HISTORY_INDEX.json)、TEST_TRIAGE_20261104.json |

必要歷史來源與測試保存在 `.cleanup-archive/history/20261127/`，少量保留的退役圖在 `.cleanup-archive/images/`，均不上傳。HISTORY_INDEX.json 及 scratch/cleanup-audit/ 記載歷史索引與退役收據；已結案的易重製原圖和舊副本可能已刪除，歷史路徑不保證存在，也不作現行指令。舊融合與委託路線企劃暫停，僅保留歷史。其他根目錄少數 Markdown 為既有生成／測試／技術契約，按需查閱。

## 本機開發工具

M6-NIGHT-04 離線總監驗收使用 `python -B tools/watchdog-v3.py director --offline`。它執行兩個固定算數 smoke，依模擬收據和原生終止證據驗證 Gemini 決策，第一題 NEXT 後模擬釋放兩席並進第二題，第二題 STOP 後交回人工。省略 `--offline` 時只做 dry-run。M6-NIGHT-04-R1 已接上本機直接 Google Gemini API 決策（`gemini-3.5-flash-lite`、無工具、單次有界請求、`GEMINI_API_KEY` 只存記憶體）與真實 Bridge V2.3 檔案 transport（inspect→dispatch `mode=review`→read→原生 session export 核對→API 決策→release）。Live 只支援內建兩個算數只讀 smoke，須顯式 `--live --operator-confirmed --quota-confirmed` 加 `--bridge-dir/--run-id/--worker-pane/--worker-session/--worker-binding/--worker-model/--worker-reasoning`，並由總監在驗收後啟動；M6-NIGHT-05 的 `--pilot`（v2 queue/state）在同一 run 上以獨立 queue/state 執行兩個固定唯讀檢查命令（asset_registry `--check`、project-size-guard），worker 須回報 `PASS 0` 且總監本機獨立重跑驗證，仍由總監實機啟動；真實工程寫入自動 gate/queue 尚未驗收，自動化測試僅用 fake Bridge 與 mock HTTP。M6-NIGHT-06 新增顯式 `--writer-pilot`（versioned queue/state、共用 `director.lock`、`--worker-role agent1/agent2` 預設 agent1，寫一步後由總監本機核對允許差異再接固定唯讀確認）；本輪僅 fake/mock 驗證且未改 `AGENTS.md`，真實 live 由總監執行。

在專案根目錄執行 `npm ci --ignore-scripts`。版本與套件完整性固定在 `package-lock.json`。本機驗證環境為 Node 24.22.3、npm 12.2.3、Chrome 158、系統 Python 3.15.2、FFmpeg／ffprobe 9.0。專案內 npm 命令也可供從這個目錄啟動的其他 CLI 使用。

| 用途 | 命令與證據 |
| --- | --- |
| AutoPlay／Game Feel | `npm run lab:browser -- --grep AutoPlay` 檢查既有秘術演練與 AutoPlay 遙測門禁。完整關卡請用下方 AutoPlay Lab。兩者啟動並關閉 loopback 預覽、使用獨立瀏覽器 context、停用 Service Worker。可用 `YOKAI_LAB_CHROME` 指定 Chrome，或以 `YOKAI_LAB_PORT` 改預設埠 8792。 |
| Visual | `npm run lab:browser -- --grep Visual`。以 Playwright 內建 pixelmatch 比對靜態 DEV 表單，固定視口、DPR 與 locale，等待字型並移除 caret／動畫。初次與換瀏覽器版本後，可先用 `--grep Visual --update-snapshots=all` 產生並審查候選，再執行比對。基準依 OS／瀏覽器版本存於 `scratch/tool-lab-baselines/`，差異圖存於 `scratch/tool-lab-browser/`。 |
| Boss Duel（32 波驗證） | `npm run lab:boss-duel -- --stage all --wave all --hp 100 --build no-shoes --jobs 4 --seconds 60 --out <新目錄>`。固定自有埠 **8963**（拒絕其他埠）、真鍵盤/UI、每局新 context、SW 阻擋，只讀 `BOSS_MECHANICS_LAB` 與 duel-gate 限定只讀遙測 `BOSS_DUEL_TELEMETRY`（canonical `js/game.js`，僅 exact `allBossDuel` 路由）。輸出 plan/summary/逐局 result/inputs；`--resume` 只補缺失或無效一次，源碼 hash 漂移即全批停止。`--overlay` 為舊別名（遙測已整合，不再攔截路徑）。coverage 分開 entry／verified-candidate-cast／shipped-hazard-observed，不以 boss 消失誤判勝利。 |
| HD-2D 壓力（S5–S8） | `npm run lab:hd2d-stress -- --stage hyakki-kyoto --duration-ms 15000`（短測）或 `--duration-ms 180000`（180 秒）。固定 loopback 埠 8861–8864、精確 `?dev=1&hd2d=v09..v12&perf=1`、seed 543、overrun 預設（81 敵＋Boss）、MSAA OFF、逐幀 `pollRows` 游標唯一性、dropped／losses、81 敵＋Boss、連續 10 秒桶與 heartbeat 完整性、精確 100663296 B 預算峰值；輸出 `scratch/perf-reports/` 報告＋`.verdict.json`，啟停自有 loopback 預覽並以專案內唯一 TEMP 自清。前提：該關固定埠須空閒，工具拒絕已佔用埠、不殺不借用既有伺服器。僅 loopback DEV，不外推真機 FPS。 |
| 屬性／Balance | `node --test tests/tool-lab-properties.test.cjs`（也納入 `npm test`）。`npm run --silent lab:balance -- 1201 256` 輸出八關正式配送選詞函式在固定印記策略下的 JSON 分布，可用同一種子重跑。瀏覽器逐幀時序、自然通關率與難度仍須另驗。 |
| Asset | `npm run lab:assets -- assets/img/delivery/night-town/01.webp assets/audio/sfx/skills/hamaya/hamaya__draw.mp3`。檢查圖片解碼、格式、尺寸與透明像素，輸出音訊 codec、取樣率、聲道及 dBTP。 `npm run --silent lab:fonts` 沿用現行 fontTools 缺字報告。正式清冊仍用 `python tools/asset_registry.py --check`。 |
| Agent CLI | `npm run lab:cli -- --help` 使用現有的 `playwright cli`。Windows 上的 `codex-friend` 是 PowerShell profile 的函式，呼叫同一支 Codex CLI，切換到 `~/.codex-friend`，並停用 `node_repl`。從專案根啟動 `codex` 或 `codex-friend`，兩者使用同一套 `AGENTS.md`、`.agents/skills/`、CodeGraph 索引與下表 npm 工具。登入和各自的全域設定仍由各自的 profile 管理。 |

上游與採用決策

| 工具 | 採用版本、依賴與狀態 |
| --- | --- |
| Playwright／CLI | `playwright`、`@playwright/test` 固定 1.64.1，Apache-2.0，Node ≥20，同版 `playwright-core`。獨立 CLI 0.1.25 帶較新的 Playwright alpha，現有內建 CLI 已足夠。 [Playwright](https://github.com/microsoft/playwright/tree/v1.64.1) · [CLI 安裝與本機用法](https://github.com/microsoft/playwright-cli#local-installation) |
| fast-check／pixelmatch | `fast-check@4.10.2`（MIT，Node ≥12.17.0，lock 固定 pure-rand 8.4.2）取自本機 npm 快取。pixelmatch 獨立版 8.0.0（ISC，依賴 pngjs 7）已核實，在本專案由 Playwright Test 內建並隨其版本固定。 [fast-check](https://github.com/dubzzz/fast-check) · [pixelmatch](https://github.com/mapbox/pixelmatch/releases/tag/v8.0.0) · [Playwright 比對](https://playwright.dev/docs/test-snapshots#maxdiffpixels) |
| sharp／fontTools／FFmpeg | 沿用 sharp 0.35.5（Apache-2.0，現機 libvips 8.18.7）、fontTools 4.69.1（MIT，Python ≥3.11）及既有 FFmpeg 9.0 Gyan full build（本機輸出 GPL-3.0-or-later）。上游有 sharp 0.35.6／FFmpeg 9.0.3。字型環境未備妥時可在專案 venv 安裝 `fonttools==4.69.1`。 [sharp](https://github.com/lovell/sharp/releases) · [fontTools](https://pypi.org/project/fonttools/) · [FFmpeg](https://ffmpeg.org/download.html) |
| Tween.js／Knip | 開發依賴固定 Tween.js 25.0.0（MIT）與 Knip 6.49.0（ISC，Node ^20.19 或 ≥22.12，含 Oxc 原生套件）。Tween.js 明確呼叫 `start()` 才會開始。用 `npm exec --no -- knip --include files,dependencies,unlisted --no-exit-code` 產生候選清單，逐項對照 HTML script、動態載入及資產清冊。 [Tween.js](https://github.com/tweenjs/tween.js/releases/tag/v25.0.0) · [Knip](https://github.com/webpro-nl/knip/releases/tag/knip%406.49.0) |
| rembg | 2026-12-14 起跨專案共用 `I:/rembg_env`，CPython 3.12.14、rembg 2.0.88、ONNX Runtime 1.32.0（CPU）。直接使用 `I:/rembg_env/Scripts/rembg.exe` 或 `I:/rembg_env/Scripts/python.exe`，不再於各專案建立 venv。重建用 `uv venv --python 3.12.14 I:/rembg_env` 及 `uv pip sync --python I:/rembg_env/Scripts/python.exe I:/rembg_env/requirements-lock.txt`（先備份 lock）。87 個套件版本一致、uv pip check、CLI 及既有 U²-Net 權重的 CPU 去背驗證通過（120×96 RGBA，alpha 0–255）。模型快取維持 `%USERPROFILE%/.u2net`；不佔用 H 槽。ComfyUI 內嵌 Python 不變；舊 H 槽 GPU 環境原本已失效，本次未重建 GPU 版本。 [rembg](https://pypi.org/project/rembg/2.0.88/) · [模型授權說明](https://github.com/danielgatis/rembg#models) |
| 平衡與遊戲開發技能 | Headless Game Balance 的固定策略、種子與報告方式已接入。Mechflow 暫緩，遊戲數值維持單一來源。共用 15 個專案技能使用既有 Canvas 架構。 [Headless Game Balance](https://github.com/nitzangames/headless-game-balance) · [Mechflow](https://github.com/Yalton/mechflow) · [Awesome Gamedev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) |

### AutoPlay Lab V2 與平衡分析

| 用途 | 命令 |
| --- | --- |
| 顯示視窗，短測鍵盤、取貨、配送、升級 | `npm run lab:autoplay -- --stage 1 --seed 1201 --headed --smoke` |
| 顯示視窗，單一 Bot 效能基準 | `npm run lab:autoplay -- --variant v2 --stage 5 --seed 2411 --headed --game-seconds 75` |
| 同種子比較 V1 和 V2 | `npm run lab:autoplay -- --variant both --stage 1,5,7 --seed 2501 --runs 2 --jobs 8` |
| A5 同種子比較 V1 與候選 V1.1 | `npm run lab:autoplay -- --variant a5 --stage 5,7 --seed 2524 --runs 2 --jobs 4 --game-seconds 360 --quiet --out scratch/tool-lab-autoplay/a5-replay` |
| V2 八關各二十局 | `npm run lab:autoplay -- --variant v2 --stage all --seed 2521 --runs 20 --jobs 8` |
| 啟動本機監控 | `npm run lab:monitor`，開啟 [AutoPlay Lab](http://127.0.0.1:8796/) |

預設維持已驗收的 V1。用 `--variant v2` 執行平衡研究策略。V2 以觀察的敵人位移推估壓力，檢查衝刺落點和退路，追蹤短期反覆走位，並依已取得的技能調整交戰距離。兩個版本使用相同的正式規則 DEV 關卡、原生遊戲時鐘、鍵盤事件與隔離存檔。A/B 以關卡與 seed 配對，兩側的輸入節奏及隨機事件仍可能分岔。

可指定關卡代號、序號或逗號清單。預設 `expert`，可用 `--strategy beginner` 或 `--strategy normal`；`--config` 接 JSON 物件覆蓋答題正確率 `accuracy`、熟悉詞加成 `learnedBonus`、反應毫秒 `reactionMs`、危險權重 `caution`、補油閾值 `deliveryOil` 與是否保留衝刺 `reserveDash`。例如 `{"accuracy":0.9,"reactionMs":110}`。全局預設牆鐘時限 1080 秒，可用 `--timeout-seconds` 調整；短測預設 100 秒。

Bot 從標準規則 DEV 選關，以 WASD、空白鍵、E、數字鍵和暫停鍵遊玩。只有 loopback 的明確 DEV 試玩組合會掛載唯讀 `YOKAI_AUTOPLAY.snapshot()`。每局使用新的 Chrome context 及 DEV 存檔。種子固定頁面的隨機數起點與 Bot 選擇，真實幀時序、音圖載入與系統排程可能使同種子走向不同。

輸出預設在 `scratch/tool-lab-autoplay/`，內含 `plan.json`、`summary.json`、`report.md` 和逐局 `result.json`／`inputs.json`。新批次使用新的 `--out`。有 `plan.json` 的批次可用同一組關卡、seed、策略、秒數、視窗設定、程式雜湊及預覽埠，加上 `--resume` 和原 `--out` 重啟。每關、seed、策略各自判定，已有無錯誤的終局或短測收據會跳過。中斷、缺失、無效的局從同 seed 重新開始，舊嘗試保留在 `.attempts/`。這是逐局續跑。單局內沒有可還原的戰鬥存檔。安全停止會釋放按鍵並保存已開始的局。

第五、七關記錄實際按住的按鍵、移動意圖、實際走過的距離、碰撞擋下的分軸位移、近敵方位、Boss 及地形。第五關另記 180–360 秒的生成嘗試與相對位置。所有關卡記錄抽出的整組卡、成交卡、取件及作答時間，以及終局前 30 遊戲秒的表現。`--quiet` 僅輸出批次總結與局級錯誤。監控頁在開啟時更新，可查看逐局證據。

AutoPlay 自行啟動 loopback 預覽與 Chrome，並管理子程序，可從專案根目錄的 PowerShell 或排程獨立執行。Windows 背景執行範例

```powershell
Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -ArgumentList 'tools/lab/autoplay.cjs --stage 5,7 --variant a5 --seed 2524 --runs 2 --jobs 4 --game-seconds 360 --quiet --out scratch/tool-lab-autoplay/a5-background'
```

V1.1 沿用 V1 配送與貼身交戰，在一般怪從至少三個方位接近且有迫切接觸風險時，才嘗試 V2 避險。Boss 限正式波次，可追距離較近或血量已低的目標，終王仍有優先權。燈油至少 60% 且尚無 Lv3 武器時，候選優先選擇可見的既有武器升級卡。V1 仍為預設。

本機平行基準固定第五關前 75 遊戲秒，依序比較 1、2、4、8、16 個無頭 Bot，並獨立驗證單一可見 Chrome。8 個是本次通過時序與幀耗門檻的最高吞吐設定，16 個雖有更高總吞吐，每局遊戲秒／牆鐘秒較單局掉幅超過 5%。此選擇以實測場景與本機負載為準。平行數據用於邏輯與平衡分析，單一可見視窗用於效能驗收。

```powershell
npm run lab:audit -- --legacy scratch/tool-lab-autoplay/a3-batch --perf scratch/tool-lab-autoplay/a4-perf --paired scratch/tool-lab-autoplay/a4-paired --paired scratch/tool-lab-autoplay/a4-recheck --batch scratch/tool-lab-autoplay/a4-batch --out scratch/tool-lab-autoplay/a4-audit
```

分析輸入可單獨使用。若原批次出現環境錯誤，可補跑同關同 seed，加入 `--replacement <該局輸出目錄>`。分析核對策略、設定與遊戲／策略原始碼雜湊後採納補跑，原錯誤紀錄仍可查閱。A3 缺少敵群密度、逐次受傷和局部地形的原始取樣，報告以未知標示。技能觀察值以實際持有或實際看見卡面作分母，報告列出分關樣本、構築組別和勝率區間。協同估計要求同關卡、策略、其餘構築分層與四個持有組的樣本覆蓋，樣本不足時保留共現數與缺少證據的標記。

A4 完整分析已納入 160 局，第二關 seed 2531 的正式研究報告使用單 Bot 補跑收據。監控下拉選單可個別查看原批次與補跑批次。 [人類可讀報告](../scratch/tool-lab-autoplay/a4-audit/report.md) · [分析 JSON](../scratch/tool-lab-autoplay/a4-audit/summary.json)

### B2 八關素材健檢

唯讀逐檔掃描及瀏覽器驗收可由本次本機收據重跑。掃描包括清冊與相容副本。瀏覽器以八關開場、實際載入路徑及卡面 fixture 核對，另記未在短測中觸發的動態資產。以清冊、渲染器與來源文件交叉檢查 Knip 候選。 [B2 問題排序與縮圖](../scratch/a5-b2/b2-report.md) · [A5 診斷](../scratch/a5-b2/a5-report.md)

```powershell
node scratch/a5-b2/asset-scan.cjs
npm run --silent lab:fonts
python -X utf8 tools/asset_registry.py --check
node scratch/a5-b2/browser-audit.cjs
npm run lab:browser -- --grep Visual
npm exec --no -- knip --include files,dependencies,unlisted --no-exit-code
node scratch/a5-b2/provenance.cjs
node scratch/a5-b2/contact-sheets.cjs
```

### A6／B3 比較

V1 仍為預設。可用 `--variant v1-gems`、`v1-range`、`v1-retreat`、`v1-build` 或 `v1-core` 單獨測試拾玉、王戰距離、高壓撤退、京都群攻取卡或核心武器養成。配對群組 `a6-ferry` 為 V1 與拾玉，`a6-kyoto` 為 V1、距離、撤退與群攻，`a6-core` 為 V1、撤退、群攻與集中培養。固定遊戲秒的取樣含靈玉收支、XP 成交、命中與帶隊加速。另每秒記錄清怪、拾玉、受傷與燈油，便於回推首個 Lv5 前後，短局的截尾資料明示缺失。

本機 [B3 集中預覽](http://127.0.0.1:8815/a6-b3/) 提供原版與候選音樂接點、音效、圖像、同畫法連續狼動畫及四字補字。候選只由 loopback 預覽供應。重啟方式

```powershell
$env:YOKAI_PREVIEW_PORT='8815'
node tools/serve-tilt.cjs
```

[A6 戰鬥診斷](../scratch/a6-b3/a6-report.md) · [B3 峰值、素材及授權核查](../scratch/a6-b3/b3-report.md)

### 字型缺字檢查

正式內附字型聯集缺「濘、蒼、衛、踢」。保留命名與現有美術，以下替代文字均通過本機 cmap 檢查。

| 字 | 使用處 | 可行調整 |
| --- | --- | --- |
| 濘 | 第七關泥濘池音效的試聽標籤、戰鬥註解 | 試聽頁可用「泥池」。 |
| 蒼 | 神弓 Lv5 的「蒼雷破魔矢」說明與試聽標籤 | 「青雷破魔矢」有字形，會改招式命名色調，建議保留原名。 |
| 衛 | 狐火 Lv5 說明「三顆狐火留身護衛」 | 可用「三顆狐火環繞護身」，保留玩法含義。 |
| 踢 | 紫晶冰毬 Lv5 說明「三方向同時踢出」 | 可用「三方向同時擊出」，會弱化踢擊動作。 |
