# 《妖怪快遞社》水墨 HD-2D Three.js 實驗及正式化（V0.1–V0.12／S4BR 現行收斂）

> 閱讀預算（M5-03）：Agent 日常只讀 2026-12-16 現行章節至「逐關 A/B checklist」止；其後 V0.x 章節為歷史收據，僅查證特定版本時讀取，錨點保留不移位。


<a id="m6-06a-sakura-hd2d-inventory"></a>
## 2026-12-21｜M6-06A 第三關 HD-2D 移植前盤點（唯讀，未升格）

盤點範圍：第三關妖櫻山道（`sakura-pass`）現行 Canvas 2D／偽 2.5D（tilt .60，正式公開試玩；DEV 隔離存檔 `?dev=1&s3play=1`）與既有 v08 DEV HD 候選。結論：**不需另建渲染架構**——v08 已走共用 `runtime.mjs` → `world.mjs`（`sakuraReview` 模式）、共用貼圖快取／96·160 MiB 預算／分原因上傳統計／MSAA 預設 OFF。正式 gate 未開，維持【已實作未驗收】分類（見下方現行收斂章）。

### (a) 現行繪製路徑與 Canvas 用途分類
- 入口：HD 僅 loopback、私網埠 8858、恰好 `dev=1&hd2d=v08`（`js/dev-mode.js`、`js/hd2d/runtime.mjs`）；公開／其他埠不載入 Three.js，context lost 自動回 Canvas。
- 地形：共用 `paintTerrainRegion(...,"sakura-pass")`，512 世界單位＋12px pad，HD 經 `sink.tile` 串流貼圖；Canvas 直接合成同一畫法。
- 場景物件：房屋（`sakuraHouseMetrics`，腳底 `h.y+48`）、森林、古櫻、道具皆真 raster 原圖 UV 腳底提交；招牌 raster 以 `upright` 直立、**不可鏡射**（森林沿用 Canvas 左右翻轉除外，B1/B2 已驗 mirrored 僅森林）。
- 動畫／粒子：櫻花瓣 Canvas 28 顆粒子合成（HD v08 改 `sakuraRasterPetals` raster，scale 1.2），螢火 Canvas-only；樹身微擺與 HD haze／景深霧為既有貼圖 shader 參數更新，不逐幀重繪靜態畫布，符合 M5-43 靜動分離。
- Boss／演員：Canvas painter 與 HD sprite 提交共用同一 hazard 資料（v08 `spatial` 路徑），警示形狀不另建管線。

### (b) 現役 raster 素材 vs 缺口
- Canonical runtime（`assets/img/stages/sakura-pass/`）：tiles 5 檔 7,518,324 B、objects（建築）5 檔 1,285,532 B、props 10 檔 1,545,898 B、`scene/` 為空（無場景底圖，地面由 tiles 組成）；`art/dev-runtime` 僅 props 4 檔 32,552 B，HD 候選主要重用 canonical runtime。
- 原稿：`art/stage3-sakura-pass/scene/` 18 檔 22,251,208 B、`characters/` 128 檔 85,699,927 B（Boss roster 已索引）。
- 缺口／待核：① S3 觸控貼圖常駐峰值真機未測（M5-05：S3–S7 待補測，僅 S8 入預算）；B4 玩家舊收據（2026-12-12，M5-43 前）長局 1,879 淘汰／620 重傳於 96 MiB 粗指標，現行共用架構下的穩態值待以 P1 量測刷新。② 大型櫻樹／古櫻透明 canopy 的 alpha-crop／分條資格需逐類核對（`contract.mjs` eligibility），不得預設全數適用。③ 建築透視未按第一關 M6-04A 新契約（正交 18°／yaw 32°）審核，屬【待人審】。④ 招牌文字字型（顏楷等本機子集）授權未釐清，不得發行（`GAME_DESIGN_MASTER.md`、`docs/agent-handoff.md`），只擋正式升格、不擋 DEV。

### (c) 風險與分階段移植方案（不施工，待玩家決策）
- P0 本盤點（唯讀）→ P1 DEV 量測基線：8858 v08 以 overrun 180 秒分桶＋Lv1 對照＋A/B/A（Canvas↔HD 同幀放置／像素差），觸控模擬 96 MiB；本機無頭結果≠iPad，升格須真機複驗。→ P2 缺口修復（僅 DEV 候選）：canopy 裁切資格、地形接縫（tile 邊界＋12px pad 已有，須目視 chunk 接縫）、overdraw（透明全批 `depthWrite:false`，先量測再談合批調整，不改合成順序）。→ P3 玩家 iPad 自然跑關＋10 分鐘後期衰退（<5% 硬門檻、基準漂移 <5%）。→ P4 正式 gate 由玩家定案。
- 驗收門檻：常駐 ≤96 MiB（觸控）／≤160 MiB（桌機）；`cold/update/resize/switch/reupload` 分開申報、穩態重傳趨近 0；0 context loss／0 fallback；招牌不鏡射且可讀；Boss 預警在 canopy 後仍可讀；Canvas⇄HD 腳線／遮蔽一致。

### (d) 與第一、二關母風格差異點
- 共用母風格（半水墨＋浮世繪、粗墨線、和紙、微 Q）不變；差異在：櫻粉大面積 canopy 與花瓣地表（軟邊 alpha，裁切收益與 S1 硬邊瓦頂不同）、石階＋神社／山宿木造建築（S3 canonical 5 棟）、晝夜光向偏暖暮色（S1 夜墨藍灰、S2 雨夜冷青）。上列差異屬配色與輪廓層級，非管線差異；移植不得借機改母風格或重繪已核准素材。

<a id="m6-06b-sakura-boss-inventory"></a>
## 2026-12-21｜M6-06B 第三關 Boss 唯讀盤點（未施工）

範圍：妖櫻山道 W1 千年櫻守（ancient-cherry）、W2 夜櫻鬼姬（night-princess）、W3 門櫻（gate-cherry）、W4 終王櫻鬼・花天狗（flower-tengu）。全程唯讀，未改正式平衡與已核准美術；改善提案須經玩家決策。

### (a) 招式、路由與繪製路徑清單
- 正式公開路徑：`BOSS_AI.step` 對 `sakura-pass` 全數轉交 `js/boss-sakura.js`（`SAKURA_BOSS_AI`）。四王共用同一三招池並依 `bossIndex` 輪序：`sakuraBloom`（地脈根，marks 依序脈衝，walkingExit 保證逃脫）、`sakuraRush`（直衝，長度依距離＋100 上限）、`sakuraFan`（扇形投射，5→rage 7 枚）。終王半血 rage：加速、枚數與 damage 上升，`sakuraRush` 後可追擊鏈。`c3aCandidate` 時 W1／W3 門／W4 rage 另有 feint→roots→blade 教學拍（正式未開）。
- DEV 試作路徑（loopback `sakuraBoss=c1/c2/c3a`＋`sakuraMotion`，正式關閉）：C1 Guardian（地脈突根／百根蔓延／正面橫掃，W1+W3）、C2 Princess（落櫻飛扇／返魂之舞／幻櫻瞬身，W2）、C3A Tengu（羽扇橫掃／妖風連斬，W4），各有專屬 motion atlas 與測試（`tests/hd2d-v08-c1/c2/c3a*`、`*-motion.test.cjs`）。
- C3A V2 signature 的 sakura patterns（roots／petal-orbit／feint+root-field／fan-crosswind-blade）存在但正式 `c3aBossVersion=null`，未啟用。
- 繪製：Canvas 正式以靜態 Boss sprite＋通用 pose；預警由 `renderer.js` 的 `sakuraWarningLanes` 與碰撞共用同一幾何，載入時用 raster warningArt（roots／wind），未載入走形狀備援。音效有專屬 cue（`sakuraBloomWarn/Impact`、`sakuraFanWarn/Cast`、`sakuraRushWarn/Cast`，`game.js` hazard 路由）。
- 移動：無招時 `boss-sakura.js::footwork`（60–540 距離帶側步：>310 前進 .86、160–310 .28、<160 後退 -.55，側向符號每 1.8 秒翻轉＋bossIndex 相位）；帶外或全阻擋時由共乘 `BOSS_PURSUIT`（正式 engage 44）接手。試作模組另有各自 engage/hold 遲滯（Guardian 82/102、Princess 256、Tengu pursuit）。

### (b) Raster／授權缺口
- 預警／命中：預警有真 raster 且與判定同幾何（合規主路徑）；缺圖備援仍為程式形狀，屬「最低安全備援」而非正式命中演出，移植驗收須以實際載入 raster 為準逐招核對。
- 本體動作：正式路徑無逐招 windup/active/recovery 身體動畫（僅靜態 sprite＋通用 pose），專屬 motion atlas 僅 DEV 試作開通——含字招牌不鏡射已在 M6-06A 核對；Boss 名牌／字型（顏楷等）授權未釐清只擋發行升格。

### (c) 既有問題判定（程式證據）
- 貼近玩家左右抖動：**成立（正式路徑）**。`footwork` 距離帶在 160／310 以硬門檻切換前進係數且無遲滯，側向符號 1.8 秒定時翻轉，<60／>540 又切換至 pursuit（engage=hold=44 無死區）；玩家在帶邊界附近橫移時可見進退＋左右擺動。
- 招式同質化：**正式路徑成立**。四王同一三招池，僅輪序／參數／rage 差異；各王專屬招式（Guardian 根系控制、Princess 返身＋瞬身、Tengu 橫掃連斬）只存在於 DEV 試作模組。
- 動畫不連貫：**正式路徑成立**。預警幾何已鎖定但身體無預備動作幀，招式起訖靠形狀特效與音效承接；DEV motion atlas 已有逐招身體動畫可供升格評估。

### 改善提案（僅提案，不改已核准玩法）
1. 走位平順化：距離帶改連續內插＋進出門檻遲滯（約 30px），近戰帶（<160）鎖定側向符號至脫離戰鬥才翻轉；正式施工前須玩家確認手感。
2. 王者識別（不新增招式）：在既有三招池內做王別參數側重（如 W1 blooms 延遲加深、W2 fans 提速＋rush 重定位、W4 維持 rage 鏈）；屬平衡變更，須玩家批准。
3. 動作升格：將 DEV 已驗證的 Guardian/Princess/Tengu motion atlas 納入正式 Canvas painter 基線（表現層），待玩家逐王人審後再定案。

### (d) P1 壓測建議
延續 M6-06A P1：8858 v08 與正式 Canvas 兩路徑各跑 overrun 180 秒分桶＋隔離＋A/B/A＋Lv1 對照，記錄四王 cast／texture `cold/update/resize/switch/reupload` 分類；本機無頭結果≠iPad，升格須真機複驗。待人審項目：各王水墨辨識、預警在櫻冠後可讀性、走位修正後手感。

<a id="m6-06c-sakura-p1-baseline"></a>
## 2026-12-21｜M6-06C 第三關 P1 DEV 量測基線（短基線，無頭≠iPad）

方法：live 8858 serve-tilt，入口恰好 `?dev=1&hd2d=v08`（多帶參數 gate 不開），DEV 選關點入第3關；1194×834、DPR2、touch（`any-pointer: coarse`=true）、新局預設構建（Lv1 起始，無升級、未打 Boss），方向鍵巡走 45s（HD-A）／30s（HD-A′ 複測）。探針為一次性 Playwright 腳本，量測後已刪除，不截圖、不寫正式存檔。

結果（HD 兩輪一致）：backend `HD-2D`、phase `play`、context losses 0、fallbacks {}、worldFrames 2732／複測同級；貼圖常駐 30,766,304 B（player 3,242,976／dynamic 10,912,000／scene 16,611,328／boss 0）四個 15 秒分桶全程持平，約 29.3 MiB，低於觸控 96 MiB 硬限。`resetMetrics` 後上傳：HD-A 首桶 player 1.03 MB、其餘三桶 0；HD-A′ 首桶 2.11 MB、其餘 0——短時巡走穩態重傳趨近 0。生命期 uploadEvents 合計約 22.23 MB（多為 cold 首次載入），events 本體未帶 reason 欄，本次未取得 cold/update/resize/switch/reupload 五分類細拆（需面板下載 JSON 口徑補測）。frameTime 16.7/16.8 ms 係無頭 vsync 上限，FPS 數字不具真機意義。

對照限制：Canvas 模式不建立 HD runtime，`HD2D_V04R.summary` 不可用，故 Canvas A/B/A 未能以同一 API 量測（僅 HD A/A′ 兩輪一致）；180 秒 overrun 分桶與 Lv1 專項對照未跑滿，列 P1 續測。B4 舊數值（2026-12-12 玩家長局：1,879 淘汰／620 重傳）與本次短基線條件不同，標記「方向已刷新（常駐 29.3 MiB、穩態上傳 0），長局與真機仍待複驗」，不宣稱等值比較完成。無頭 PASS 不構成升格依據；P3/P4 仍待玩家 iPad 自然跑關（衰退 <5%）與定案。

<a id="m6-07b-sakura-motion-integration"></a>
## 2026-12-21｜M6-07B DEV 專屬動作盤點與表現層接入（正式路徑未動）

既有 DEV 接線已存在且經本次複驗：`sakuraBoss=c1/c2/c3a`＋`sakuraMotion=1`（8858 精確參數）時，`game.js` 延遲載入三王 motion 模組並 `load()`；Canvas 與 HD 共用同一 `frame(e,elapsed)` pose 採樣（不推進戰鬥時鐘），圖集走共用 runtime 紋理路徑，無獨立快取／預算。正式路徑維持靜態 sprite，升格留玩家。

### (a) clip→招式對位表與資產清單
- Guardian（W1/W3，`ancient-sakura-guardian`，cell 320、atlas 640×1280、anchor [160,244]）：idle（3.2s 循環）、walk（1.55s）供待機／移動；`guardianRoots→root-burst`（第二拍重用首推）、`guardianSpread→root-spread`、`guardianSweep→wood-slam`，依 telegraph/active/recovery 切段；shield 時只供 idle/walk。5 clips×8 frames。
- Princess（W2，`night-sakura-princess`，anchor [160,268]）：idle、drift（移動）；fan 段 telegraph[0–5]→active[5–7]→return[6–7]→recovery[7–8]、blink 段 telegraph[0–4]→active[4–5]→recovery[7–8]。4 clips×8 frames。
- Tengu（W4，`sakura-tengu`，anchor [160,252]）：idle、chase（移動）；`tenguSweep` 與 combo 起手共用 fan clip 的 impact/recovery 幀位（依 `untilRelease` 切換）。3 clips×8 frames。
- 資產：`art/dev-runtime/img/enemies/<id>/*__motion__*.webp`（Guardian 5 檔約 3.10MB、Princess 4 檔約 1.35MB、Tengu 3 檔約 1.12MB）＋原 sprite 兩檔／王；manifest 狀態全數 `IN_GAME_TRIAL_PENDING_USER_REVIEW`（待人審），來源母帶在 `art/stage3-sakura-pass/characters/vfx/boss-motion/grok/`，未重生成任何美術。

### (b) 幾何對位與品質問題（待人審）
- Pillow 逐 cell 審核：12 檔圖集全 640×1280，所有非空 cell 的 alpha 底邊與 manifest anchor Y 偏差 **0**（無腳底漂移的源頭證據）；空 cell 與 manifest `excludedFrames` 完全一致（Guardian wood-slam [6] 煙霧幀、Princess drift [2,3,4] 轉頭幀／blink [1,2,5,6]、Tengu chase [4,5] 轉向幀／fan [3,5]）。
- 已知品質項（manifest 自述，屬人審範圍）：上述排除幀原因（轉頭、袖遮劍、煙霧、扇遮面具等）；blink 的消失／出現由既有花瓣 FX 承接。尺寸突變風險低（cell 固定 320、anchor 固定），但逐王與正式 sprite 的顯示寬高對位仍需玩家目視確認。
- 回退行為：`select()` 對非目標 Boss／hp≤0／reveal／freeze 回 null，painter 回正式靜態 sprite（無錯誤動畫）；atlas 未載入完成時同樣回 null。

### (c) 受控自檢
- `tests/hd2d-v08-guardian-motion`＋`princess-motion`＋`tengu-motion`＋`c1/c2/c3a`＋`stage3-boss-behavior`：65/65 PASS（含 M6-07A 新增 2 項）。
- 8858 DEV 演示探針（c1 入口進第3關巡走）：`SAKURA_GUARDIAN_MOTION.frame()` 對 idle／walk／guardianRoots 假 Boss 均回 pose 物件，backend HD-2D、losses 0，0 pageerror。

### (d) 對照 06C 基線的小樣量測
- 本次短演示 `textureClasses` 與 06C 無 motion 基線完全相同（30,766,304 B；boss 類 0）：探針未實際spawn到 Boss 繪製 motion 幀，atlas 僅 CPU 解碼未上傳 GPU，故 delta 0 是「未繪製」而非「零成本」。Boss 實際繪製時的 atlas 上傳（每 clip 640×1280 RGBA≈3.28MB 未裁切，經共用路徑 alpha 裁切後較小）留 P1 續測以 bossLab 實際接戰補量，不得以本次 delta 宣稱升格成本。

### (e) 升格建議與風險
- 建議路徑：玩家逐王人審 manifest clips（重點排除幀鄰接是否跳幀）→ 以 bossLab 實接戰量測 boss 類常駐與五分類 → 才談正式 Canvas painter 基線切換（僅表現層，不動 `boss-sakura.js` 招式幾何／平衡）。風險：192MB 母帶路徑在 `art/`（gitignore，本機權威）、待人審狀態未轉正式、blink/drift 排除幀造成動作省略感、HD 與 Canvas 雙路徑 pose 同源但上傳帳目須分別記。

<a id="m6-07c-sakura-boss-personalization"></a>
## 2026-12-21｜M6-07C 第三關 Boss 個性化提案（僅提案，待玩家批准，不施工）

原則：保留共用三招池骨架（`sakuraBloom/Rush/Fan`）、全部傷害數值（20/16/18）與解法幾何（r、reach、marks 位置、rush 長度公式、walkingExit 保證）不變；僅調整時序（前搖／後搖）、彈幕密度分佈與步速等節奏參數。下表所有「建議值」均為**建議，施工前須玩家批准**，未獲授權不得動工；超出參數側重（改幾何／傷害／新增招式）標「需玩家明示授權」並止步。

### (a) 每王側重對照表（現值→建議值）
現行共用參數（`boss-sakura.js::start`）：telegraph 1.02s（rage .9）、recovery .85s（rage .68）、cast 後 attackCd 非終王 .95／終王 .65；Bloom marks 3（rage 5）、delay .24、pulse .34；Fan 5 枚（rage 7）、spread .9（rage 1.0）、speed 495×1.75（rage 555×1.75）；Rush speed 860（rage 940）、active .62s；walkSpeed [130,140,150,165]（依 bossIndex）。

| 王 | 側重 | 建議（待批准） | 理由（對應 06B 同質化判定） |
|---|---|---|---|
| W1 千年櫻守＋W3 門櫻（Guardian） | 扎根壓制：慢而重 | Bloom delay .24→.32、Bloom 後 recovery .85→1.05；Rush telegraph 1.0→1.08；Fan 5→4 枚（密度降、單枚存在感升） | 三王中最慢節奏，與 Princess 拉開體感；根的壓迫靠節奏而非數量 |
| W2 夜櫻鬼姬（Princess） | 靈動扇舞：快而密 | Fan 5→6 枚、speed ×1.75→×1.85；Bloom delay .24→.18；Rush telegraph .88→.78、Fan 後 recovery .85→.70 | 移動頻率與扇幕密度為其識別；07B blink/fan 段位已具現身形 |
| W4 櫻鬼・花天狗（Tengu，終王） | 連段壓迫：緊湊追擊 | 非 rage telegraph 1.02→.95、recovery .85→.75；attackCd .65→.55；Fan spread .9→1.0（非 rage）；rage 既有鏈不變 | 終王 tempo 明顯高於前三王；半血 rage 後維持既有加速鏈，不另加新招 |

介面點：07A footwork 的初始側向符號本就依 bossIndex 奇偶，建議值不改 walkSpeed 表以外參數，兩案可獨立施工;07B motion 的 `select/sample` 以 hazard phase 與 `u=t/duration` 正規化切段，上述時序調整會自動縮放，無需改圖集。

### (b) 共用解法保留聲明
玩家已學會的應對不變：Bloom 以 walkingExit 保證逃脫點、Fan 以扇縫走位、Rush 以側向離線解；改參數不改變判定形狀與傷害，僅改變等待與密度。W3 門櫻維持 Guardian 變體（同參數側重，pool 輪序已與 W1 不同），其 candidate 教學拍（feint→roots→blade）屬需玩家明示授權的新增節奏，不在本提案施工範圍。

### (c) 風險與回退
- 風險：Fan 枚數變更使既有測試斷言（5 枚／rage 7 枚）須同步更新且重新驗證安全扇縫；telegraph 縮短壓縮反應時間，須以正常步速（230）留痕驗算（Bloom 既有 walkingExit 仍保證）。回退：全部集中於 `boss-sakura.js::start` 的 per-kind 分支參數，單檔還原即回原平衡，motion 與 footwork 不受影響。

### (d) 批准後切片拆分與驗收門檻
C1 Guardian 參數 → C2 Princess → C3 Tengu，各自：`stage3-boss-behavior` 維持全 PASS（傷害／marks／幾何斷言不動，僅枚數斷言隨批准值更新）、bossLab 單王對照巡檢（節奏體感由玩家試玩定案）、容量 Gate。本章不授權任何施工。

<a id="m6-08a-sakura-baseline"></a>
## 2026-12-21｜M6-08A 第三關完整效能基線（零碼量測＋兩項停止升級）

方法：8858 既有入口零碼量測（HD 恰好 `dev=1&hd2d=v08`；Canvas 同 picker 入關），新局預設構建（Lv1 起始、未買升級），1194×834/DPR2/touch。HD 180 秒巡走（方向鍵循環）＋Canvas 45 秒＋HD 複測 45 秒（A/B/A，探針側 rAF 同 API），一次性探針已刪除。無頭≠iPad。

判定表：
- 常駐貼圖 ≤96 MiB（觸控）：**PASS**。HD 兩輪 `textureClasses` 合計 30,766,304 B（player 3,242,976／dynamic 10,912,000／scene 16,611,328／boss 0），180 秒三個 60 秒分桶 texLast 全持平 30,766,304，無增長（衰退 0% 就常駐口徑）。後段分桶 rows 上傳 0；冷載入量級由複測首桶 kind 細拆：terrain 9.86MB、sakura-forest 7.32MB、sakura-house 4.18MB、player 3.09MB、sakura-ancient 2.14MB、sakura-prop 1.20MB、sakura-sign 0.54MB（合計 28.34MB，含入場）。
- context loss 0：**PASS**（losses 0、fallbacks {}、0 pageerror，三輪）。
- Canvas/HD A/B/A（探針 rAF）：HD 16.67ms mean（10873 frames/180s）→ Canvas 16.66ms（2853/45s）→ HD 16.66ms（2852/45s）。無頭 vsync 60 上限使 FPS 不具判讀力，僅證兩路徑幀循環皆持續推進；真機幀時間屬 P3。
- Lv1 專項：三輪皆新局預設構建（Lv1 起始），與 06C 同口徑，常駐/上傳數值與 06C 短基線一致（30,766,304 B），併軌成立。
- 五分類上傳細拆：**未取得（停止升級）**。證據鏈：`world.textureTelemetry()` 回傳 `worldLifetimeReasons`，但 `summary(raw)` 僅在 `portReview` 時併入 `deviceTextureReport()`；sakuraReview 的 `deviceTextureEnabled=false`（非 portReview、無 v06Record）且 `profiling` 在 runtime 無任何賦值路徑，`HD2D_V04R` API 亦未曝露 telemetry。既有面板 JSON 無此欄，取得需改 `runtime.mjs`（sakuraReview 併入 deviceTextureReport）——依契約升級監工，不擅改。
- 180 秒 overrun fixture（80 怪＋Boss）：**未執行（停止升級）**。`port-performance.js` 僅在 `perf=1`（或 v07 dev）載入，而 v08 試作 gate 為精確參數集合（多帶 `perf=1` 即不開 HD），零碼下互斥；本次 180 秒為巡走長時駐留，非 fixture 壓測，不得混稱。解法選項（待核准最小修改）：v08 expected 集合增列 `perf=1`，或 panel 內建 stress 入口。

結論：常駐與 loss 門檻 PASS（無頭口徑）；五分類與 fixture overrun 兩項因既有入口限制未完成，待監工核准最小修改後補測（歸 P2入線前置續測）。

<a id="m6-08b-sakura-fixture-baseline"></a>
## 2026-12-21｜M6-08B v08 perf gate 與真 fixture 補測（收口 06C 續測）

監工核准 A、否決 B：`js/dev-mode.js` 以單一 `exactPerf(p)` 條件讓 v08 gate 有條件接受恰好一組 `perf=1`（plain、c1/c2/c3a 試作、universal bossLab 三路徑口徑一致；值錯誤／重複／模糊參數／錯 port／公網主機／v07 皆拒絕）。回退方式：刪除該條件即回復原精確集合。`isV06LanExport` 未動，v08+perf 仍走隔離 DEV 存檔鍵 `yokai-hd2d-v08-sakura-pass-v1`（M5-63 護欄；新增 gate 測試於 `tests/dev-mode-hd-motion-gates.test.cjs`，相關 108 項全 PASS）。未採 sakuraReview 側另併 summary 的 B 方案（避免雙路徑）；五分類改由既有 `summary.lastCounters.uploadReasons` 帳本直接讀取——該帳本在 texture 上傳時無條件累計，不需 profiling 開關。

真 fixture 量測（8858 `?dev=1&hd2d=v08&perf=1` 進第3關，面板「一鍵壓力測試」選極限80怪+Boss，持續採樣 180 秒，探針已刪）：instances ~1900–2200（fixture 生效）、losses 全程 0、`textureBytes` 由入場 28.31 MiB 升至 t+30s 93.21 MiB 後持平 95.11–95.56 MiB（峰值 100,202,360 B < 觸控 96 MiB 硬限，餘裕僅約 0.44 MiB，屬 fixture 極限負載，須在 P2 前持續監控；自然巡走對照（M6-08A）為 29.3 MiB）。分桶常駐無單調衰退（t+60→180 在 99.73–100.20 MB 間持平）。

五分類（`uploadReasons` 生命期累計，44 kinds）：cold 152.77 MB、update 9,104.87 MB、resize 1.42 MB、reupload 0.38 MB、switch 0。reupload 僅 player 360KB＋glow/spark 各 16KB，穩態重傳趨近 0（PASS）；update 大宗為動態技能 sheet 的內容更新（ofuda 3,992 MB、needle 1,251 MB 等，屬 `update` 口徑，不得誤報為淘汰重傳），顯示 S3 fixture 下動態上傳頻寬仍為主要成本項，與 M5-43 `port-hazard` 反面案例同族，列 P2 優化追蹤。switch 為 0 表示量測期間無模式切換重建。

對 08A 一致性：巡走常駐 30,766,304 B 與 fixture 峰值差異由 fixture 本體（80 敵＋512 靈玉＋Boss＋Lv5 技能動態圖）解釋，非衰退或洩漏；兩口徑數字可併存引用，升格判定仍待 P3 真機。

<a id="m6-09a-dynamic-update-inventory"></a>
## 2026-12-21｜M6-09A 動態貼圖 update 根因盤點（唯讀，未改碼）

基線（M6-08B，180 秒 fixture）：update 累計 9,104.87 MB（50.6 MB/s）、reupload 0.38 MB、cold 152.77 MB。機制（`world.mjs::texture`）：entry 存在且 revision 變化即整張 `initTexture` 重傳（WebGL2 不可變儲存，無局部 subimage 路徑）；reason `update` 為同尺寸內容變更，`reupload` 僅指淘汰後重建，兩者不得混淆。`runtime.mjs::paint` 的 pooled sheet（無 cacheKey 且 contentRevision=null）在 `stable=false` 時每呼叫每幀重繪並遞增 revision。

依 08B 五分類帳本排序（180 秒）：
1. **ofuda update 3,992 MB（占 update 43.8%，22.2 MB/s）**。主因：第三關未開既有 sprite 重用路徑——`game.js` 的 `reuseSkillSprites` 僅 `night-town||rain-port`，S3 走 `centered()` pooled sheet。內容確實每幀變（`spin=elapsed*16`），但池中每並發投射物各一張 160×160 sheet（102,400 B）每幀重繪，約 39,000 次重繪＝多實例重複更新同一圖案；第一、二關既有 `ofudaProjectileSpec` 以同一 raster ＋ GPU 角度／縮放／alpha 參數呈現（Canvas 路徑 `drawOfudaProjectile` 同 spec），重繪次數為零，屬「可用參數替代逐幀重繪」而非內容未變。
2. **needle update 1,251 MB（13.7%，6.95 MB/s）**。主因同上：S3 未用既有 `needleSprite`（rank/frost 快取 176² canvas、GPU instance 旋轉），改走 `local()` fallback，revision 字串含 `ang`，槽位被新針以不同角度複用時整張 220×220 sheet 重繪；針身美術靜態、飛行角度恆定，重繪頻率由 spawn／槽位複用驅動而非動畫幀率，屬「未變內容仍上傳」與「角度已烘焙入 sheet」雙重浪費。
3. **sakura-warning update 13.58 MB（0.15%）**：revision 已量化（phase＋pending marks＋圖寬），僅階段／mark 切換時更新，屬每幀確實改變的合理更新，量級無礙。
4. 其餘：delivery-label 4.57MB（倒數文字，合理）、foxfire 0.69MB、katana-slash 0.98MB 等小項；ofuda/needle 合計占 update 57.5%，前二名即根因主體。

結構性放大器：整張上傳（無局部更新 API，sheet 越大單次代價越高）、pooled sheet 無 contentRevision 時每幀必重繪（`stable` 恆 false）、多實例各自一張池 sheet（內容相同仍各繪一次）。09B 優先序建議：先以單一變因在 S3 開啟既有 reuse 路徑（ofuda＋needle 同屬 `reuseSkillSprites` 條件，須確認 debris 次路徑的視覺一致性），再量測同條件 180 秒之 update／FPS／常駐變化；無收益即回退。

<a id="m6-09b-sakura-reuse-sprites"></a>
## 2026-12-21｜M6-09B S3 納入既有 reuse 路徑（單變因 A/B，主實作 GLM-5.3-Flash 接手 Ember）

變更：`game.js` 的 `reuseSkillSprites` 條件納入 `sakura-pass`（單一變因；ofuda／needle／debris 三類同旗標，復用既有 `ofudaProjectileSpec`／`needleSprite`／`ofudaDebrisAtlas`，未建第二路徑、未動 S1/S2 行為、傷害／平衡／幾何／美術零改動）。回退方式：還原該條件列即可。回歸測試併入 `tests/ofuda-raster.test.cjs`（旗標條件＋三類同旗標單路徑斷言）；聚焦 42/42 PASS（ofuda 10／needle followup 5／stage3-behavior 9／stage3-polish 7／dev-mode gates 11）。視覺等效由建構保證：Canvas fallback 的 `paint("boom")` 本身即經 `ofudaProjectileSpec` 生成內容（同一 raster／同一 sway 數學）；debris 兩路徑同源 `ofudaDebrisParticles`，atlas 圓 cell（直徑 60/64）× `rx*64/30` 精確還原 `rx`，色格 `u=p.color/5` 同 `debrisColors`；needle 本體靜態、角度改 GPU instance 參數。**正式視覺驗收待人審（依約未開截圖）**；全程 0 pageerror。

B 臂量測（8858 `?dev=1&hd2d=v08&perf=1`，面板「一鍵壓力測試」overrun 極限80怪+Boss，持續 180 秒＋20 隔離案＋Lv1 妖刀基準，方向鍵巡走，重用既有 8858 伺服器；一次性探針已刪）：`complete=true`、`valid=true`、`invalidReasons=[]`、load 驗證 enemies 81／Boss 出現／projectiles 17／gems 512、losses 0、releases 0、fallbacks `{}`、0 pageerror。

A/B 對照（**持續窗口口徑**：A 臂＝08B 持續期帳本 [switch 0 佐證未含隔離段]；B 臂＝`baseline.uploadReasons` 180 秒窗口差值 [不含隔離段]）：
- update 總量：**9,104.87 MB → 496.31 MB（−94.6%，50.6→2.76 MB/s）**
- ofuda：**3,992 MB → 0**；needle：**1,251 MB → 0**。施放證據（非未施放）：`skillLedger` boom fxEvents=1,172（activeObjects 3）、needle casts 1,492／fxEvents=40,722——投射物持續飛行而動態 sheet 更新位元組歸零，GPU 參數路徑生效。
- 窗口內殘餘 update：skill-art 477.36 MB（2.65 MB/s，thunder 等動態技能圖，P2 追蹤）、sakura-warning 13.58 MB（合理 revision 更新）、delivery-label 4.40 MB、sakura-sign 0.57 MB。
- 窗口 reuploadBytesDelta=**0**（穩態重傳 0）、evictionsDelta 36（96 MiB 預算內常規淘汰）。
- 常駐：`textureBytesEnd` 100,216,824 B（95.56 MiB，＜96 MiB 硬限，餘裕 0.43 MiB，fixture 極限口徑）與 A 臂峰值 100,202,360 B 同級——峰值由場景＋預算封頂決定，非本變因目標；自然巡走對照仍為 29.3 MiB（08A）。
- 衰退：18×10 秒分桶持平，trend verdict=stable（decayPct −0.14%、uploadChangePct −10.62%，無發散）。

口徑聲明：B 臂下載時點的 `hd.lastCounters` 生命期值（update 2,318.17 MB 等）已含 20 隔離段，與 08B 生命期口徑不可直接互比，故 A/B 一律取持續窗口差值；兩臂隔離段同流程存在。無頭≠iPad，本輪無頭 FPS（≈7.4）無判讀力，升格判定依舊以 P3 真機為準。回退條件未觸發（收益成立、無視覺不一致證據）。

<a id="m6-10a-sakura-motion-atlas-cost"></a>
## 2026-12-21｜M6-10A 三王 motion atlas 實際接戰成本（bossLab 量測，監工驗收 09B 後續派；主實作 GLM-5.3-Flash）

目標：回答 07B (d) 遺留——「frame() 三態回 pose 但 delta=0 屬未繪製，atlas 實上傳成本未知」。方法：8858 精確 gate（`dev=1&hd2d=v08&sakuraBoss=c1|c2|c3a`＋motion on 加 `sakuraMotion=1`，皆帶 `bossLab=configure&perf=1`）、`DEV_BOSS_LAB` 實際開戰（取消預設勾選的「先回答封印題」使 Boss 無盾開打；波次 c1→1 櫻守／c2→2 鬼姬／c3a→4 尾王天狗；招式「輪替」）、每 session 22 秒後以 `HD2D_V04R.summary()` 讀取生命期帳本。無截圖、無頭≠iPad、0 pageerror、losses 全程 0。

**量測前提（debug 收據）**：Ember 遺留的 8858 伺服器為 2026-12-16 舊程序，不認得後加的 motion 藝術 gate 規則（manifest 與 dev-runtime sprite 一律 403，遊戲靜默退回 canonical `assets/` 副本，故 07B (d) 以往 delta=0）；停止該程序改由現行磁碟碼啟動後即正常。此為量測環境修正，未改任何程式。

**每王 atlas 成本（boss kind cold 差值＝motion on − off；與 07B clip 數吻合）**：
| 王 | clips | off 常駐 boss | on 常駐 boss | atlas 增量 |
|---|---|---|---|---|
| Guardian（c1，波1） | idle/walk/root-burst/root-spread/wood-slam（5） | 4.41 MB | 15.63 MB | **+11.21 MiB**（boss kind cold 4,624,684→16,384,000 B） |
| Princess（c2，波2） | idle/drift/fan/blink（4） | 4.49 MB | 12.50 MB | **+8.01 MiB**（4,702,864→13,107,200 B） |
| Tengu（c3a，波4 尾王） | idle/chase/fan（3） | 4.46 MB | 9.38 MB | **+4.92 MiB**（4,673,132→9,830,400 B） |

- atlas 為**一次性冷上傳、無逐幀 update 回流**：各 session update 總量 on≈off（c1 18.71→23.17 MB、c2 25.85→23.75 MB、c3a 45.31→44.69 MB，餘為 sakura-warning／delivery／skill-art 等既有項）——符合「一 texture 多 cell、GPU 參數取樣」設計。
- losses 0、releases 0、fallbacks `{}`、0 pageerror；session 總常駐（含 scene/terrain）55.9–67.5 MB，遠低於 96 MiB 觸控限。
- **預算注意（P2 決策素材，非判定）**：F4 卸載契約是「stage exit 釋放、Boss 擊殺不釋放」——若三王先後登場且 atlas 不卸載，常駐增量可累積至約 +24 MiB（11.2+8.0+4.9）；與 08B fixture 峰值 100.2 MB 併算時需計入此項。是否在波次切換時釋放前任王 atlas 屬 P2 優化候選，本切片不動程式。
- 視覺：07B 已驗 clip 幾何對位與腳底錨點；本輪 0 pageerror 佐證運行期無異常；正式升格仍待玩家人審（未開截圖）。
- 探針為一次性暫存（`I:\WinTemp\opencode\m6-10a`），數據入本節後已刪。

<a id="m6-11a-test-environment-principles"></a>
## 2026-12-21｜M6-11A 測試環境驗證原則（文件-only；M6-10A stale-server 教訓）

任何功能或效能結論（尤其 DEV motion／atlas、gate、manifest 量測）先驗證測試環境，再判遊戲程式；環境未驗證的結果不成立。

1. **伺服器須對應現行磁碟碼**：量測前確認監聽程序的啟動時間與命令列，並以 HTTP 實際取得的關鍵靜態檔（至少 `js/dev-mode.js`、`tools/serve-tilt.cjs` 對應的 gate 檔案、目標 motion 模組與 manifest）與磁碟內容逐一比對（SHA-256 或等價逐位元比對）。程序早於相關檔案修改、或比對不一致，一律視為 stale：先停止舊程序、由現行磁碟碼重啟並重新比對，再量測；不得用舊程序的結果推論現行程式。
2. **目標資源須實際載入**：量測前逐一確認目標 manifest 與每個 atlas／sprite 的 HTTP 狀態為 200（非 403／404），且回應來自預期的 DEV 路徑而非 canonical `assets/` 副本；遊戲端須證實目標模組／clip 實際被引用（例如 `frame()` 回傳 pose、HD backend 實際建立）。僅有「0 pageerror」或「畫面有動畫」不足以證明目標資源已載入。
3. **靜默回落不算功能或效能驗收**：403 後退回 canonical 副本、Canvas 備援、`frame()` 回 null、atlas delta 為 0、或 fallback 計數非空，都使該次量測對目標功能／成本無效；`delta=0` 特別不得表述為「成本為零」或「無重傳」。量測須附 `fallbacks`、context loss 與 pageerror 證據，缺一不下 PASS 結論。
4. **先修環境、後改程式**：出現 403／gate 不開／manifest 缺失時，先按第 1–2 條修復伺服器（重啟、清快取、改用正確埠／URL）並重驗；環境修好仍失敗，才可視為程式問題並改遊戲碼。不得以改程式掩蓋 stale server 或 gate 參數錯誤。

<a id="m6-11b-wave-motion-release"></a>
## 2026-12-21｜M6-11B 波次間 Boss motion atlas 釋放（共用生命週期，單一變因 A/B）

盤點結論：既有 F4 `unload()` 只清 CPU `clips`（generation fencing 防 stale decode），GPU 圖集留在共用 `world.mjs` 快取、僅由預算修剪被動淘汰（`trimTextures`/`trimToReserve`，且僅在超預算時觸發）——under-budget 時三王 atlas（+24.14 MiB 累計）永不釋放。`world.mjs` 亦無按來源釋放單一圖集的公開 API。波次可三王並存（`maxConcurrent=3`、每波僅生成一次），故擊殺當下釋放不安全；`hurt()` 死亡時 hazard 已清除（Princess/Tengu），殘留 hazard 狀態綁在 `e.hazard`、不引用 motion 圖集。

實作（共用生命週期，不另建快取／預算）：
- `js/hd2d/world.mjs` 新增 `releaseTexturesForSourceSubstring(needle)`：僅釋放 key 含 needle（如 `night-sakura-princess__motion__`）且非當幀使用（`seen < frame`）的條目，經既有 `discardTexture`＋`evictedKeys` 標記（後續請求誠實計為 reupload）＋eviction 計數；經 `runtime.mjs::HD2D_V04R` 暴露。
- `js/game.js` 新增 `SAKURA_MOTION_KINDS`（Guardian 波次 [0,2]、Princess [1]、Tengu [3]）＋`queueSakuraMotionRelease`（官方 Boss 死亡、`recordDefeat` 後入列；須該 kind 全部波次皆敗才排程，Guardian W1 擊殺永不釋放）＋`processSakuraMotionReleases`（`update()` 入口；state 仍 `play`、寬限 1.2 秒過後、且無存活支持 Boss／同 kind hazard 才放行，否則保留待複查）＋釋放時沿用既有 `unload()` 清 CPU＋共用 world 釋放 GPU；`discardBattleObjects()` 重置生命週期。勝利演出（state≠play）不釋放，維持 F4 死亡分身契約。

A/B（單一變因：寬限 `elapsed+1.2` vs `elapsed+3600`，其餘相同；8858 現行磁碟碼、c2 動畫 Boss Lab、Boss HP 40%、katana Lv5、無截圖、無頭≠iPad）：ON 臂 boss 類常駐 9,830,400 B（3 張 atlas）→ 擊殺後 0（總常駐 81,605,608→72,781,048 B），重傳 0、losses 0、fallbacks {}、0 pageerror；OFF 臂 boss 類 40 輪全程維持 9,830,400 B。結論：釋放有效且無重傳 churn；Guardian 雙波保護與 victory 保留由聚焦測試鎖定。寬限已還原 1.2 並以 HTTP 比對確認伺服器服務現行碼。聚焦測試 `tests/sakura-motion-unload.test.cjs` 4/4 PASS（含新增 M6-11B wiring 測試）。探針為一次性 WinTemp 腳本，數據入本節後已刪；未部署。

<a id="m6-11c-stage3-stress-motion-on"></a>
## 2026-12-21｜M6-11C 第三關全關壓力測試（dedicated animation 開，M6-11B 後）

方法：8858 現行磁碟碼，`dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&perf=1`（Guardian 專用動畫開啟），開發選關進第 3 關，面板「一鍵壓力測試」選極限 80 怪＋Boss：持續採樣 180 秒＋20 隔離案＋Lv1 妖刀基準，方向鍵巡走，無截圖，探針一次性 WinTemp 腳本（數據入本節後已刪）。預算未調高（觸控 96 MiB）。

結果（`complete=true`、`valid=true`、`invalidReasons=[]`、load 驗證 enemies 81／projectiles 17／Boss 出現／gems 512；20/20 隔離有效、Lv1 基準有效）：
- 常駐：持續分桶均值峰值 **100,591,031 B（95.89 MiB）**，窗口末 `textureBytesEnd` 100,482,024 B，皆 < 96 MiB 硬限（餘裕約 0.1–0.2 MiB，fixture 極限口徑）；`textureBytesChangePct` +5.41% 為首桶入場爬升後持平，非單調衰退。
- 五分類（180 秒窗口差值）：cold 6.87 MB（player 6.84＋glow/spark）、**update 505.61 MB（skill-art 485.62 MB 主體；sakura-warning 15.76 MB 合理；delivery-label 4.40 MB）**、resize 0、**reupload 0（`reuploadsDelta`/`reuploadBytesDelta` 皆 0，`bossReuploadBytesDelta` 0）**、switch 0；evictions 53 為預算內常規淘汰。**ofuda／needle update 仍為 0，M6-09B 的 −94.6% 動態更新削減保持成立**（殘餘 update 幾乎全為 skill-art 動態技能圖，P2 追蹤項）。
- FPS／衰退：無頭 FPS 7.31（p95 150.1 ms）無判讀力（SwiftShader）；分桶首尾 7.08→7.39 fps，trend verdict=stable（decayPct +4.38% 為 FPS 上升，uploadChangePct −6.57%）。
- 波次切換釋放／重載成本：本 fixture 單一 Boss，未演練波次切換；釋放不 churn 之證據來自 M6-11B 單一變因 A/B（釋放後 boss 類 9,830,400→0、重傳 0、無同 kind 重生）。
- Context Loss／fallback／pageerror：losses 0、fallbacks `{}`、0 pageerror。

結論：M6-11B 後 dedicated animation 開啟下全關壓力仍在預算內、無重傳、無衰退發散；真機 FPS 與 5% 衰退門檻仍待 P3 驗收（本機無頭結果 ≠ iPad）。未部署。

<a id="m6-10b-sakura-personalization-candidates"></a>
## 2026-12-21｜M6-10B 第三關 Boss 個性化候選（DEV-only，可回退；正式升格待玩家試玩）

範圍：僅既有專用動畫／招式／音訊路徑上的時序覆寫，不動正式共用 `boss-sakura.js` 池、傷害、幾何與逃脫保證；未獲玩家批准前不升格。

機制：`js/dev-mode.js` 新增 `sakuraPersonal(loc)`——須 `sakuraBossTrial` 有效（loopback 8858、精確參數）加 `sakuraPersonal=1` 才為真，正式路由永不開啟；`game.js` 以 `bossOptions.sakuraPersonal` 傳入三個專用模組。各模組以 partial merge（`{...base, ...PERSONAL}`）覆寫，**傷害／範圍／active／速度／射程皆由 base 繼承**，覆寫鍵僅限 warning/recovery/cd（Princess 另加 fan 扇角）：
- **Guardian（慢而重，W1＋W3）**：warning roots .82→.94、spread 1.08→1.24、sweep 1.35→1.55；recovery +0.15（1.45→1.60／1.60→1.75／1.65→1.80）；結束 attackCd .70→.85。
- **Princess（快而密，W2）**：fan warning .85→.78、recovery 1.35→1.20、扇 5 枚→6 枚（角度 ±.14/.42/.70）；return warning .81→.75、recovery 1.50→1.35；blink warning .77→.70、recovery 1.65→1.50；結束 attackCd .78→.62。
- **Tengu（緊湊，W4 終王）**：combo warning 1.02→.95、extended 1.26→1.18、recovery 1.55→1.35；sweep recovery 1.15→1.0；結束 attackCd .72→.60。`windup`/`interval` 刻意不改——動畫 pass 以絕對值正規化，改動會造成姿態錯位。

驗證：`tests/sakura-personalization.test.cjs`（gate 精確性、覆寫僅 timing 鍵、Guardian roots 前搖＋cd、Princess 扇 6 枚＋前搖、Tengu combo 前搖＋sweep 傷害 10＋`motionTiming` 不變）與既有 c1/c2/c3a、dev-mode gates、unload、stage3-behavior 聚焦 **68/68 PASS**；瀏覽器冒煙（c2＋motion＋personal＋bossLab，HP 40%）進 HD-2D、boss atlas 常駐、0 pageerror。回退：刪 gate＋三模組 `PERSONAL` 區塊＋`bossOptions` 一行即回復原平衡。

**每王驗收入口（8858、現行磁碟碼啟動，Boss Lab 取消預設「先回答封印題」）**：
- Guardian：`/?dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&sakuraPersonal=1&bossLab=configure&perf=1`（波次 1 或 3，招式輪替）
- Princess：`/?dev=1&hd2d=v08&sakuraBoss=c2&sakuraMotion=1&sakuraPersonal=1&bossLab=configure&perf=1`（波次 2）
- Tengu：`/?dev=1&hd2d=v08&sakuraBoss=c3a&sakuraMotion=1&sakuraPersonal=1&bossLab=configure&perf=1`（波次 4，半血後 5 波連斬鏈不變）

驗收口徑：節奏體感（慢重／快密／緊湊）由玩家試玩定案；傷害與逃脫窗以行為測試鎖定，無須另驗。未部署、未升格。

<a id="m6-12-unified-acceptance"></a>
## 2026-12-21｜M6-12 統一桌面／iPad 驗收入口（Stage 3，文件-only；部署前置）

本章是 M6-09B～M6-11C、M6-10B 的唯一驗收入口彙總，不新增程式、gate 或素材。**學生版發行（commit／push／deploy）一律等玩家完成下方真機驗收後才可討論；Agent 不得自行部署。**

### 前置（兩端皆先做，依 M6-11A）
1. 由現行磁碟碼啟動伺服器：桌面 `$env:YOKAI_PREVIEW_PORT='8858'; node tools/serve-tilt.cjs`；LAN 另啟 `$env:YOKAI_PREVIEW_PORT='8857'; node tools/serve-tilt.cjs`（iPad 用本機私有 IP，如 `192.168.50.107`，以實際網卡為準）。啟動後以 HTTP 取得 `js/dev-mode.js`、`js/game.js` 與目標 manifest，逐檔與磁碟比對；舊程序一律停掉重啟，不得用 stale server 結論。
2. `python -B tools/project-size-guard.py` PASS（3 GB 硬限，2026-12-22 M6-CLEAN-3G 下修；常數見 `tools/project-size-guard.py`）。
3. 全程只用下方 URL；DEV 存檔與正式存檔隔離（v08／playtest 鍵），自然跑關不截圖。

### 桌面（loopback 127.0.0.1:8858，開發者選關點第 3 關）
| 驗收項 | URL | 判據 |
|---|---|---|
| 正式 Canvas 基線＋07A 走位手感 | `/?dev=1&s3play=1` | 自然走位無左右抖動；配送／答題正常 |
| HD-2D v08＋效能面板 | `/?dev=1&hd2d=v08&perf=1` | backend HD-2D；面板「一鍵壓力測試」選「極限80怪+Boss」後 valid、峰值 <96 MiB、reupload 0（見 M6-11C） |
| 三王專用動畫 | `sakuraBoss=c1\|c2\|c3a&sakuraMotion=1&bossLab=configure&perf=1`（加 `dev=1&hd2d=v08`） | 取消預設「先回答封印題」；逐王查 clip 對位、腳底錨點、排除幀無跳幀（見 07B） |
| 個性化候選 | 上列三王 URL 加 `&sakuraPersonal=1` | Guardian 慢重／Princess 快密／Tengu 緊湊體感（見 M6-10B）；傷害與逃脫窗不變 |

### iPad（私有 IP LAN，Safari 橫向）
| 驗收項 | URL | 判據 |
|---|---|---|
| 第三關自然跑關（正式 Canvas 路徑） | `http://<私有IP>:8858/?dev=1&s3play=1` | 自然一局：手感、Boss 三招可讀性、四波推進、勝敗結算；匯出效能 JSON 查 `fullRun` 後期 FPS 與衰退 |
| 第一、二關 HD 效能（既有唯一 LAN 診斷入口） | `http://<私有IP>:8857/?v06Export=1&perf=1` | `stressTest.valid`、81 敵＋Boss、512 靈玉、重傳 0、losses 0（見 M5-62/63） |

**限制（設計，非故障）**：v08／motion／`sakuraPersonal` gate 僅放行 loopback，LAN 會 fail-closed 回 Canvas——故 HD 動畫與個性化之 iPad 真機體感本輪不在驗收範圍，須另案決定是否開 LAN gate；Stage 3 iPad 驗收以 Canvas 自然跑關＋桌面 HD 候選為準。無頭 FPS 不代表 iPad，衰退門檻維持 5% 硬線。

### 部署門檻
玩家完成（1）桌面三王動畫與個性化候選人審、（2）iPad Stage 3 自然跑關與 S1/S2 效能 JSON、（3）07C 升格與 motion 正式化是否批准，三項皆有明確結論後，才進入 commit／部署討論；未結論前保持未提交工作樹與現行正式預設不變。

<a id="m6-1112-independent-review"></a>
## 2026-12-21｜M6-11～12 階段性獨立審查（唯讀＋受控測試；審查者 GLM-5.3-Flash，供新監工 Session 接續）

審查範圍：M6-11A/B/C、M6-10B、M6-12 的 diff、文件與測試證據；聚焦測試複跑 **51/51 PASS**（personalization 6／motion-unload 4／ofuda 10／stage3-behavior 9／stage3-polish 7／dev-mode gates 11／stage1-pursuit-cache 4）；容量 Gate PASS 4,484,612,370（exit 0）。

**已確認（證據齊）**
1. M6-11B 生命週期：`world.mjs::releaseTexturesForSourceSubstring` 走既有 `discardTexture`/`evictedKeys` 管道（後續請求誠實記 reupload，非 cold），無新快取／預算；`game.js` kind-gated（Guardian indices [0,2] 雙波全敗才排程）＋1.2s 寬限＋in-use（存活支持 Boss 或同 kind hazard）防誤放＋state≠play（勝利演出）保留；runtime 僅 1 行曝露。聚焦 4/4 含新 wiring 測試；單一變因 A/B（c2 擊殺：boss 類 9,830,400→0、重傳 0）成立。
2. M6-10B：gate 精確（正負例齊、僅 loopback 8858、重複／錯值／額外參數皆拒、正式路由不開）；三模組 PERSONAL 為 partial merge，**damage/range/active/speed 由 base 繼承**（正則＋行為雙鎖：sweep damage 10、`motionTiming` windup .18/interval .40 不變）；Guardian 警示拉長（更易）、Princess 6 扇＋緊湊、Tengu 緊湊——皆在 07C 核准方向內，DEV-only 可回退。
3. M6-11C：overrun 180s `complete/valid`、20/20 隔離、reupload 0、ofuda/needle update 仍 0（M6-09B 削減保持）、losses 0、trend stable；11A 環境驗證原則已文件化並在本輪執行（stale-server 教訓）。
4. `game-stage1-pursuit-cache-phase1` 修正屬**行為同步非削弱**：M6-09B 後 S3 合法納入共用快取，舊「排除」斷言過期；新斷言改為更強的「必須使用」檢查，同檔其餘三測試未動，4/4 PASS。
5. M6-12 驗收入口與 gate 事實一致：v08／motion／`sakuraPersonal` 僅 loopback（LAN fail-closed 回 Canvas 為設計）；`s3play` 允許私網（iPad Stage 3 Canvas 自然跑關可行）；8857 `v06Export=1&perf=1` 為 S1/S2 HD 唯一 LAN 診斷入口。Canvas 實測不得充當 HD-2D 實機驗收——章內已明示。

**待驗證（缺證據，非缺陷）**
1. **三王依序登場的波次切換釋放／累積實測未做**：11B A/B 為 c2 單王擊殺；11C 為單一 Boss（章內自認未演練波次切換）。建議 P3 前補一次三波依序 Lab 序列量測（一次性探針），驗證 kind 全敗排程在真實波次推進下的釋放時點與累積曲線。
2. 11C 峰值餘裕精值為 **72,265 B ≈ 0.07 MiB**（章內「0.1–0.2 MiB」略寬鬆）。fixture 極限口徑下貼線屬已知狀態（08B 已 100.20 MB）；實際風險為預算內行為（trim/eviction 常規淘汰），非破限崩壞，且 11B 釋放降低波次累積壓力；P3 真機以同 fixture 複核，預算不得調高。
3. Princess/Tengu personal 前搖縮短（−0.07s）的閃避窗走查由「幾何不變＋玩家試玩」背書，無自動化走查——屬候選性質，玩家體感定案。

**建議**
1. Glimmer 本輪自作切片（11A/B/C、10B、12）未走 watchdog claim——單 Agent 施工可接受，恢復多 Agent 派工時應回到 claim/heartbeat 紀律；watchdog 帳本現僅 M6-09B/10A 兩筆 done、無殘留鎖。
2. 11C 的面板自動回傳收據落在 `scratch/perf-reports/`（約 0.7 MB，屬必要驗收證據，保留）。
3. 玩家真機驗收完成後立即建立 commit 檢查點（現未提交檔案含 M6-02～M6-12 全鏈），部署前依 M6-12 三門檻走查。

<a id="m6-14-boss-wave-lifecycle"></a>
## 2026-12-21｜M6-14 四波 Boss 資源生命週期驗證（主實作 GLM-5.3-Flash；單王 Lab 限制誠實聲明）

目標：驗證第三關四波 Guardian→Princess→Guardian→Tengu 的 M6-11B 生命週期在真實擊殺流程中的行為——W1 擊殺保留（Guardian 雙波）、W2 擊殺釋放、W3 擊殺後釋放、W4 勝利保護——以及四波間常駐峰值與五分類。**誠實限制**：既有 Boss Lab 為單波戰鬥（`jumpToBossWave` 直跳該波），自然四波連續跑關需 10 分鐘以上實戰擊殺，無頭環境不可行；本節以「每波獨立 Lab session＋擊殺前後雙擷取」提供逐波證據，波次推進的連續累積曲線留待 P3 真機自然跑關。`jumpToBossWave` 的合成 `recordDefeat` 不觸發排程（未載入 atlas 的波不釋放）已由新測試鎖定。

方法（M6-11A 原則全程執行）：8858 由現行磁碟碼啟動，HTTP 取得 `js/dev-mode.js` 與磁碟 SHA 比對一致；`DEV_BOSS_LAB` 取消「先回答封印題」、Boss HP 5%、波次 select 逐波、招式輪替；每 session 戰鬥開始 10 秒預擷取（Boss 施放中、atlas 已上傳）→ 輪詢 `YOKAI_PERF.report()` 至 Boss 死亡（四波皆 `killed=true`，自動妖刀 5% 血擊殺）→ +2.5s（寬限 1.2s＋釋放 tick）後擷取生命期帳本。無截圖；一次性探針已刪。

**四波結果（boss kind cold 為生命期累計；textureClasses.boss 為當下常駐）**：
| 波 | 王（bossIndex） | 擊殺 | atlas 常駐 擊殺前→後 | 判定 |
|---|---|---|---|---|
| W1 | Guardian（0） | ✓ | 6,553,600 → 6,553,600 B | **保留**：defeatedWaves={0}，[0,2] 未滿不排程（雙波保護） |
| W2 | Princess（1） | ✓ | 帳本 6,553,600；常駐 **→ 0** | **釋放**：kind [1] 全敗，寬限後排程；帳本保留冷上傳紀錄 |
| W3 | Guardian（2） | ✓ | 6,553,600 → 6,553,600 B | **保留**：defeatedWaves={2}，[0,2] 仍未滿（W1 未在此 session 實戰擊殺）——雙波邏輯在真實流程成立 |
| W4 | Tengu（3, 尾王） | ✓ → victory | 8,747,620 → 8,747,620 B | **保留**：state≠play 勝利演出保護；gameState=victory |

- **反覆淘汰與重傳：零**。四 session `reuploadBytes` 皆 0、losses 0、fallbacks `{}`、0 pageerror——釋放後無同 kind 重生請求，無 churn。
- 五分類（各 session 生命期）：W1 cold 45.86/update 3.04/resize 0/reupload 0/switch 0；W2 53.94/2.64/0/0/0；W3 54.20/4.69/0/0/0；W4 58.28/6.57/**11.13**/0/0（W4 resize 11.13 MB 為勝利演出一次性尺寸變更，單次觀察值非 churn，列入 P3 觀察）。boss kind cold：W1/W3 6,553,600（2 clips）、W2 6,553,600（2 clips）、W4 8,747,620（2 clips＋靜態）。
- 常駐峰值：boss 類最高 8.75 MB（W4）；session 總常駐（player+boss+dynamic+scene）約 43–60 MB，遠低於 96 MiB。四波連續自然跑關的峰值與累積屬 P3 真機項（本節單波 Lab 限制如實聲明）。

**測試與回歸**：新增 `tests/m6-14-boss-wave-lifecycle.test.cjs` 3/3 PASS——(1) 真實死亡 `recordDefeat(e)` 後才 queue、`jumpToBossWave` 合成 recordDefeat 不 queue 且全檔僅一處 queue 呼叫點；(2) defeatedWaves 以 index 記帳、順序為記帳→全波檢查→寬限 set（Guardian W1 單殺不排程）；(3) 勝利演出區塊無 `releaseSakuraMotionKind`／`releaseTrialBossMotion` 呼叫（F4 契約維持）。聚焦複跑：m6-14 3＋motion-unload 4＋personalization 6＋ofuda 10＋stage3-behavior 9＋stage3-polish 7＋dev-mode gates 11＋stage1-pursuit-cache 4＝**54/54 PASS**。完整回歸 `npm test`：**2291 項／2290 PASS／0 FAIL／1 TODO**（0 FAIL 達標，基線維持）。**清單登錄缺口**：`m6-14-boss-wave-lifecycle`／`sakura-personalization`／`sakura-motion-unload` 三檔未被 current lane 清單（`tools/run-tests.cjs` currentExact）收錄，僅 standalone 執行——是否登錄（將使 lane 總數 +13）屬監工決策，本切片未動 `tools/run-tests.cjs`。

**容量 Gate**：結案前 4,484,616,020 PASS／結案後 PASS（exit 0）。未 commit／未部署；探針暫存已刪。

<a id="m6-15-gpu-budget-safety"></a>
## 2026-12-21｜M6-15 GPU 預算安全性審查（登錄＋唯讀審查；無異常不施工；審查者 GLM-5.3-Flash）

**登錄（監工決策落地）**：`tools/run-tests.cjs` currentExact 收錄 `sakura-motion-unload`／`sakura-personalization`／`m6-14-boss-wave-lifecycle` 三檔（M6-14 審查指出的清單缺口）。驗證：`node tools/run-tests.cjs current` **2304 項／2303 PASS／0 FAIL／1 TODO**（+13 精確；2291→2304），三檔測試實際出現在 lane 輸出（非靜默跳過；frozen/retired 無交集）。完整回歸數字即本次 lane 輸出（0 FAIL 達標）。

**GPU 預算安全性審查（唯讀；結論：無實際效能異常，不施工、不提高 96 MiB 預算）**：
1. **預算執行路徑（`world.mjs` 逐點核對）**：硬限常數 `textureBudget=(touch?96:160)*MiB`；準入時 `textureBytes+bytes>budget → trimToReserve(bytes)`，trim 後仍超額則**拒絕準入**（fail-closed）；每幀 `trimToReserve()`＋超限每 30 幀 `trimTextures()`（僅回修剪至預算內，M5-38 語意）；霧噪訊貼圖亦預算閘控。→ 11C 的 `evictionsDelta=53`（18 kinds，`evictionBytesByKindDelta` 逐 kind 記帳）是**預算執行中的常規 LRU 淘汰**，非破限：`textureBytesStart 94,240,424 → End 100,482,024` 全程 < 100,663,296（96 MiB），峰值餘裕 72,265 B 為執行結果而非違規。
2. **無 churn**：11C 收據（`scratch/perf-reports/2026-12-21T09-33-03-046Z-stress-overrun-msaa0-optimized.json`，complete/valid）獨立佐證 `reuploadsDelta=0`、`reuploadBytesDelta=0`、`bossReuploadBytesDelta=0`、`requestHitRate=1`、`uploadFreeRate=1`——被淘汰的 warm 條目（katana-slash/sakura-warning/player 等 18 kinds）在窗口內未被再次請求，淘汰→重傳迴圈不存在。
3. **M6-09B 削減保持**：11C 窗口 uploadReasons 中 **ofuda／needle kinds 缺席（update=0）**，update 主體為 skill-art 485.62 MB（既有 P2 追蹤項）；M6-14 四 session 同樣無 ofuda/needle update。
4. **W4 resize 11.13 MB 定性**：戰鬥窗口 session（11C 180 秒、M6-14 W1-W3）resize 皆 0（W3 僅 0.04 MB），resize 僅出現在含勝利演出的 W4 session——與勝利序列相關的**一次性**尺寸變更，非戰鬥迴圈循環重建。per-kind 來源定位（捕獲檔已隨探針清理）列 P3 真機複查時以帳本 resize 欄位核對，不構成本輪施工理由。
5. **P3 殘留風險（如實聲明）**：自然四波連續跑關的峰值/累積未直接觀測（單波 Lab 限制，見 M6-14）；fixture 極限口徑餘裕 0.07 MiB 屬已知貼線，新增常駐內容（如三王 atlas 並存 +24 MiB 級距）須在 P2/P3 決策時以帳本複核；預算維持 96/160 MiB 硬限不動。

**js/ 零改動確認**：本切片僅動 `tools/run-tests.cjs`（登錄三行）與本文檔；`git diff --stat js/` 與 M6-14 結案狀態一致，無新增 js 變更。容量 Gate PASS（見下）。未 commit／未部署。

<a id="m6-16-sakura-lan-hd"></a>
## 2026-12-21｜M6-16 iPad 第三關 HD-2D 驗收入口（sakuraLan gate；主實作 GLM-5.3-Flash）

背景：v08／motion／sakuraPersonal gate 僅 loopback，LAN 靜默退 Canvas（M6-12 限制）。本切片新增**受控 LAN HD-2D 驗收候選**：僅私網＋明確 DEV 參數、不開公網、正式學生版不受影響、存檔隔離、支援自然跑關＋perf 面板＋JSON 匯出，並以瀏覽器冒煙證明實際 HD-2D 非靜默退回。

**Gate 設計（全部照監工核定，無放寬）**：
- `js/dev-mode.js` 新增 `isSakuraLanHd(loc)`並匯出：`(isLoopback || isPrivateIPv4) && http: && port 8858 && pathname / 或 /index.html && 無 hash`；精確參數僅 `{dev:1, hd2d:v08, sakuraLan:1}`，可選 `perf:1`（單次、值 1，沿用 M6-08B `exactPerf`）。其餘一律 false：額外參數（sakuraBoss／sakuraMotion／sakuraPersonal／bossLab／bossMechanics）、重複、錯埠／錯值、https、公網 IP、hash、深路徑。
- `hd2dLabVersion`：`isSakuraLanHd` 回 `"v08"`（置於 sakuraBossTrial 之後，既有 loopback/private 前置通過）。→ `sakuraPreview` 對 LAN 自動成立（非 c2/c3a 試驗），dev-runtime 靜態 Boss 圖可服務。
- 三王 motion 函數加 `|| isSakuraLanHd(loc)`（自然跑關三王皆需）；**`sakuraPersonal` 維持僅 sakuraBossTrial，LAN 不開**。
- `sessionKey`：`isSakuraLanHd` 回獨立 **`yokai-hd2d-v08-sakura-pass-lan-v1`**（置於 v08 分支之前），絕不回 OFFICIAL_KEY／DEV_KEY；loopback v08 原鍵不變（測試鎖定）。
- `tools/serve-tilt.cjs`：`const sakuraLanHd=ref && devGate.isSakuraLanHd?.(ref)`；三個 motion 閘改為 `!((localRequest && ref && devGate.<gate>(ref)) || sakuraLanHd)`；其餘 motion 家族閘（tide-crab／shipwreck／bamboo-boar／ink-bamboo-witch／kyoto）**未放寬**（測試斷言）。perf 匯出 POST 走既有 `perf=1` referer＋privatePeer 檢查，實測 200。

**測試**：新增 `tests/m6-16-sakura-lan-hd.test.cjs` 4/4 PASS——正例（loopback／私網 192.168.50.107、perf 有無、/index.html）、負例全矩陣（五種外來參數、重複、錯值、https、公網 8.8.8.8、hash、深路徑、缺項）、`hd2dLabVersion=v08`、`isDevMode`／`usesStandardRules`、sessionKey 隔離且 ≠正式鍵≠loopback v08 鍵、motion 三函數 true 而 `sakuraPersonal` false、plain loopback v08 行為不變、serve-tilt wiring regex（三閘含 sakuraLanHd、其他嚴格閘未被放寬）。已登錄 `tools/run-tests.cjs` currentExact。

**瀏覽器冒煙（M6-11A 原則；`YOKAI_PREVIEW_HOST=0.0.0.0`＋port 8858；dev-mode.js HTTP/磁碟 SHA 一致）**：
- **LAN**（`http://192.168.50.107:8858/?dev=1&hd2d=v08&sakuraLan=1&perf=1`，1194×834/DPR2/touch，開發選關進第 3 關）：backend **HD-2D**、worldFrames 201→263 持續推進（非 Canvas 備援，canvasFrames 6）、**三王 motion-manifest HTTP 200 over LAN**（ancient-sakura-guardian／night-sakura-princess／sakura-tengu）、losses 0、0 pageerror。
- **Loopback 對照**（同參數）：backend HD-2D、worldFrames 183→244、三 manifest 200、losses 0——兩入口行為一致。
- **localStorage**：兩 session 皆寫入隔離鍵 `yokai-hd2d-v08-sakura-pass-lan-v1`（+journal），無正式鍵。
- **LAN perf 匯出 POST**：`POST /__perf-report?label=m6-16-smoke`（LAN referer 帶 perf=1）→ **200**，收據落 `scratch/perf-reports/`。
- 冒煙探針為一次性 WinTemp 腳本，數據入本節後已刪。

**驗收入口（玩家用）**：
- 桌機：`http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraLan=1&perf=1`（自然跑關去 `perf=1`）；啟動 `$env:YOKAI_PREVIEW_PORT='8858'; $env:YOKAI_PREVIEW_HOST='0.0.0.0'; node tools/serve-tilt.cjs`。
- iPad（Safari 橫向）：`http://192.168.50.107:8858/?dev=1&hd2d=v08&sakuraLan=1&perf=1`（IP 以實際網卡為準；自然跑關去 `perf=1`）。
- HD 判據：面板 backend=HD-2D、三王動畫為 dedicated atlas、JSON 匯出（`fullRun`／`stressTest`）後期 FPS 與衰退 <5% 硬線；180 秒極限壓測入口已開（面板「一鍵壓力測試」），**本輪未全跑，待玩家 iPad 實機驗收**。
- 限制（設計）：LAN 不開 `sakuraPersonal`／`bossLab`；正式路徑與公開站不受影響；sessionKey 與 loopback v08 分離，互不污染。

**回歸與容量**：聚焦 m6-16 4＋dev-mode gates 11＋motion-unload 4＋personalization 6＋stage3-behavior 9＝**34/34 PASS**；完整 `npm test` **2308 項／2307 PASS／0 FAIL／1 TODO**（m6-16 四測已入 lane，+4 精確）。容量 Gate PASS 4,496,003,107（exit 0）。未 commit／未部署。完成後停止施工，等待玩家 iPad 實機驗收。

<a id="m6-17a-skill-art-overrun-investigation"></a>
## 2026-12-21｜M6-17A iPad 180 秒 `skill-art` 3.81 GB 與 9.54% FPS 衰退調查（唯讀，未改程式）

**資料**：iPad `scratch/perf-reports/2026-12-21T11-39-49-002Z-stress-overrun-msaa0-optimized.json`（持續窗口 9,952 rows、55.20 FPS）對照桌機無頭 M6-11C `2026-12-21T09-33-03-046Z-stress-overrun-msaa0-optimized.json`（1,311 rows、7.28 FPS）。口徑一律持續窗口差值；`hd.lastCounters` 為終身值（含 20 隔離段），不與窗口互比。

**1. `skill-art` 來源（機制已證實）**：`world.mjs::textureInner` 僅在 `entry.revision !== revision` 時整張上傳（`uploadByKind[kind]` 以 plain kind 彙總，`uploadReasons` 以 `profileKind(kind, phase)` 拆 phase）。`runtime.mjs::paint` 的 `stable` 要求 `cacheKey || contentRevision !== null`；`game.js` 的 `artFx.raster()` 只傳 phase、未傳 `cacheKey`／`contentRevision`，故 pooled sheet `stable` 恆假、每幀重繪且 `revision++`、整張上傳。走 `drawImages`／`sprite()`（revision=0）的真圖路徑不重傳。`skillfx.js::drawArtFx` 的分流順序中，`ofudaImpact` 僅在 `present.ofuda` 存在時走 GPU 參數 sprite；但 `game.js` 以 `ofuda: !sakuraStage ? ... : null` 關閉 sakura 的該 handler——**boom 命中圖在第三關因此全部落入無 revision 的 `raster()`**，以 `min(410, radius*1.5)` 的 pooled sheet 逐幀重繪。M6-09B 的「ofuda update=0」只代表 kind `ofuda-impact` 歸零，命中成本改記為 `skill-art`，並非消除。`reuseSkillSprites`（含 sakura）只覆蓋符咒彈道／碎屑／靈針，未覆蓋命中圖。

**2. 桌機對照（LAN 路徑非差異源）**：桌機持續窗口 `skill-art` 485,621,760 B／1,311 rows ≈ **370 KB/frame**，iPad 3,814,981,632 B／9,952 rows ≈ **383 KB/frame**；每幀成本同級，總位元組差異主要來自 FPS（55 vs 7.3）。兩邊皆同碼、同 `raster()` 機制。`katana1Baseline` 桌機 skill-art 僅 25.8 KB/frame、iPad 仍 210 KB/frame（casts 僅 katana 4／needle 7）——iPad Lv1 基準不乾淨，無法作單一對照；逐技能歸因另受限制：分桶 `uploadByKindMean` 只給 plain kind，phase 僅在終身 `uploadReasons`，其中僅 `skill-art/thunder_ukiyoe` update 3,870,720 B 被拆出、其餘 5.74 GB 無 phase。故「thunder／符咒／靈針各自實際上傳量」在現行帳本無法分桶判定；已可判定靈針／符咒彈道走 GPU 參數路徑（終身 `ofuda`／`needle` 皆 cold-only），thunder raster 走 `present.thunder`（revision=0），而 `onmyo-vfx.js` 未載入正式頁、thunder 僅在 raster 未就緒時落回 ranked 真圖 `present.images`。

**3. 配送地板**：`delivery-floor` 僅 `barrier-original` 隔離觸發（正式預設 `layered`），持續窗口 `uploadByKind` 無此 kind；隔離段 158,146,560 B／約 180 rows ≈ 878 KB/row，來自 `paintOriginalDeliveryBarrier` 經 `local()` 未傳 revision 的 pooled sheet 逐幀重繪。非持續衰退源，但屬同類未穩定化路徑。

**4. FPS 衰退歸因（部分證實）**：18 分桶 skill-art 389,814→380,459 B/frame（−2.4%）、`uploadChangePct` −3.67%、textureBytes +0.61%、持續窗口 reuploadBytesDelta=0／evictionsDelta=17，而 `hdWorldMeanMs` 9.62→11.13 ms（+15.7%）、p95 21.74→23.45 ms、FPS 57.89→52.37（−9.54%）。**「上傳量增長造成衰退」被證偽**；衰退與 world CPU 時間增長相關，但 `gpuTiming.supported=false`（0 samples）、報告無溫度感測，CPU／GPU／熱降頻無法分離，`raster()` 逐幀 CPU 重繪成本在分桶未單列。桌機無頭 world 4.16→3.51 ms 持平，佐證衰退為 iPad 專屬（不排除熱）。

**結論與下一步**：根因機制證實（sakura `present.ofuda` 排除 → 命中圖逐幀重繪上傳），但逐技能主導量與衰退的 CPU/GPU/熱成分未證實，M6-17B 僅做單一變因：開啟 sakura 的既有 `present.ofuda` GPU 參數路徑（不另建路徑、不動美術／平衡），先以聚焦測試鎖定分流，再由玩家以 M6-16 iPad 入口 A/B 驗收；若 skill-art 歸零而衰退仍 ≥5%，另行診斷 worldMs 增長（熱／GC），不得以降低技能密度或怪數掩飾。未改程式、未 commit／部署。

<a id="m6-17r1-overrun-ab"></a>
## 2026-12-21｜M6-17R1 共用技能 GPU 路徑 180 秒 overrun A/B（無頭，B 已還原）

**方法**：現行碼 B 臂與單一變因反向補丁 A 臂（`present.ofuda` 恢復 `!sakuraStage ? … : null`，跑完立即還原並 `node --check`）各跑一次 8858 `dev=1&hd2d=v08&perf=1` 櫻 pass overrun（80 怪＋Boss、512 靈玉、18 桶、種子 543，含 20 隔離＋Lv1 基準）；另跑 8857 夜町 overrun B 臂。口徑＝持續窗口差值，`hd.lastCounters` 為終身值不與窗口互比。

**結果（櫻 A/B）**：A `skill-art` update **961,806,336 B**（命中圖逐幀重繪，首桶上傳均值 575,807 B、末桶 514,298 B、`uploadChangePct` −10.68%、`valid=false` 4 個隔離案無效）；B `skill-art` **0 B**（首桶 128,285 B、末桶 53,545 B、`uploadChangePct` −58.26%、`valid=true`）。兩臂 FPS 13.99／14.19、world P95 5.5／5.2 ms、趨勢 stable、losses 0、fallbacks {}。`ofuda-impact` 在 B 僅 lifetime `cold` 3,027,456 B、無 update/reupload；`ofuda`／`needle` 兩臂皆 cold-only。分類口徑未變（同 `uploadReasons` 帳本），成本由動態 sheet 轉為參數化 sprite，優化確實有效。

**保留限制**：無頭常駐約 167 MB、player／boss 重傳 churn 兩臂皆存（夜町 B 亦然），與 09-33 無頭收據（重傳 0）及 iPad 收據（52.48 FPS、重傳 0）不同，屬無頭暖機／常駐狀態差異，非本次改動（夜町路徑未變）。本機無頭不等於 iPad，衰退與真機 FPS 仍須玩家實機複驗。

<a id="current-hd2d-convergence-20261216"></a>
## 2026-12-16｜現行 HD-2D 收斂：S1/S2 正式 HD、S3–S8 僅 DEV HD（V0.9–V0.12／S4BR）

本節是現行規格入口，依 M3 切片「04-hd2d-gap」實際收據（`scratch/muse-night-20261214/M1-A-R1-locomotion/M3-engineering-20261216/04-hd2d-gap/receipt.json`、`gap-report.md`；hd2d 15 檔聚焦 134 PASS、dev-mode／boss-motion-unload 11 PASS、asset_registry PASS）及 2026-12-16 核對的現行 `js/dev-mode.js`、`js/hd2d-entry.mjs`、`js/hd2d/runtime.mjs`、`js/hd2d/contract.mjs`、`js/hd2d/world.mjs` 收斂。下方 V0.8–V0.1 章節保留歷史收據，不覆寫；歷史描述與本節或現行程式衝突時，以本節與現行程式為準。

**分類用語（不可混用）**：【正式】＝公開路徑實際採用；【已實作未驗收】＝DEV 程式與自動測試存在，但美術／手感／真機或升格未定案；【真缺失／刻意未開】＝正式入口、正式幀或 profile 不存在。本節新增文件不開啟任何正式 gate、不核准任何候選、不改遊戲規則。

### 現行總則

- **M5-43（2026-12-19，未部署）**：八關共用 `runtime.mjs` → `world.mjs`。原始幀、碰撞、畫面解析度及 M5-38 主角 full／half／auto 不變。主角、Boss 獨立幀、大圖集實際格與高流量透明特效僅在未命中時由 CPU Canvas 找非零 alpha，沿原投影軸裁切，不從 WebGL 回讀。觸控整幀圖若分條能再省至少 10%，則打包 20 列一組、含相鄰濾波列的圖集，透過同批實例還原；密集圖回到矩形。舊主角圖集保留解碼備援，按需上傳。預熱預留 10 MiB；實際繪製按新圖所需 bytes 在配置前修剪，仍受原 96／160 MiB 限制，當幀已用和保留建物不可淘汰。夜行町衝鋒／環形警示、風刃及龍火球走原圖變換；裁切疊圖及缺圖安全繪製仍走原路。碎石共用 12 格圖集，餘燼單獨用曲線參數；一般／加亮用預乘 RGB 與不同輸出 alpha 共批，依原順序合成。港口已有警示圖時可重用，正式路徑的動畫扇面、水柱、動態安全帶仍由 `port-hazard` 合成，不能把這些更新算成淘汰重傳。
<a id="global-render-norms-m543"></a>
### 全域渲染強制規範（M5-43 固化，2026-12-19）

下列規範由 M5-43 全域渲染優化成果固化，先於個別關卡／技能／Boss 工程；與本節衝突的舊描述以本節與現行程式為準。`AGENTS.md` 只保留精簡強制規則與本節索引。

- **透明裁切**：主角、Boss 獨立幀、大圖集實際格與高流量透明特效僅在未命中時由 CPU Canvas 找非零 alpha，沿原投影軸裁切；禁止從 WebGL 回讀像素求裁切。觸控整幀圖分條能再省至少 10% 才打包 20 列一組的稀疏條帶圖集（含相鄰濾波列，透過同批實例還原），密集圖回到矩形。舊主角圖集保留解碼備援、按需上傳。
- **GPU 資源按需配置與生命週期**：預熱預留 10 MiB；實際繪製在配置新貼圖前按所需 bytes 修剪（準入修剪），當幀已用與保留建物不可淘汰。貼圖必須有明確建立、重用、淘汰與釋放路徑；禁止無界累積、禁止以「先傳再說」掩蓋工作集超限。
- **靜態與動態分離**：靜態貼圖只上傳一次；動畫與演出以參數（位置、縮放、alpha、曲線、扇面角度等）在既有貼圖／圖集上更新，不逐幀重繪整張靜態畫布。碎石共用 12 格圖集、餘燼單獨曲線參數、夜行町衝鋒／環形警示與風刃／龍火球走原圖變換為既有範例。
- **保序合批與 Draw Calls**：一般／加亮以預乘 RGB 與不同輸出 alpha 共批並依原順序合成；合批不得改變合成順序、預警可讀性或遮蔽語意。新增特效須在既有批次架構內擴充，不得為單一特效另開渲染管線。
- **預算硬限**：觸控 96 MiB、桌機 160 MiB（`world.mjs` decoded w×h×4 累計 `textureBytes/textureBudget`）。不得以調高預算作為效能修復；常駐增加須以同負載量測證明總量、峰值與重傳代價仍合理。
- **統計口徑**：上傳必須分開統計——`cold` 首次上傳、`update` 內容變動、`resize` 尺寸重建、`switch` 模式切換、`reupload` 淘汰後重傳（面板 `texture.uploadReasons` 逐種類×原因，及 first／switch creations 計數）。`allUploadBytes` 含幀間預熱；逐幀紀錄合計與 `bufferMeanBytes`（實例資料）另計；`initTextureMs` 是 CPU 提交耗時，不是 GPU 完成時間。禁止混用口徑冒充穩態重傳或節省率。
- **八關共用**：S1／S2 正式 HD 與 S3–S8 DEV HD 共用 `runtime.mjs` → `world.mjs` 架構、快取與統計。新增技能、Boss、動畫及場景特效必須繼承共用路徑（裁切／條帶／合批／準入修剪／參數化），不得重複建立獨立 texture cache、獨立預算或繞過統計；S3–S8 正式 gate 未開前亦同此約束（見上表分類用語）。
- **反面案例 `port-hazard`**：正式路徑的動畫扇面、水柱、動態安全帶仍由 `port-hazard` 逐幀合成更新（M5-43 S2 量測約 543 KB/幀動態更新），列為尚待優化的反面案例。新的動態特效不得複製「整張畫布逐幀重繪上傳」模式；港口已有靜態警示圖可重用者除外。此類更新計入 `update`，不得誤報為淘汰重傳，也不得藏進更新掩蓋重傳。
- **M5-44 狀態（2026-12-20，未部署、未真機驗收）**：hazard warning sheet 的重繪輸入已量化為 30Hz（一般 hazard fallback revision 與港口 `port-hazard` flush revision：`t`／角度／`elapsed` 以 30Hz 採樣、`x`／`y` 以 4 世界單位量化；sprite 擺位仍逐幀）。`elapsed` 項不可再移除——fan／vortex／tide 的 pulse（`sin(7t)`／`sin(10t)`／`sin(12t)`）依賴全域 elapsed，去掉會凍結預警動畫；有核准警示圖的 fan／vortex telegraph 已走靜態路徑。港口 tile 另以 `hitsTile` 跳過無 hazard 觸及的 tile，rainVortex 逐渦流判定（`max(hitRadius,(r||32)+20)*1.2+64`，無 `vortexes` 時保留 800 保守半徑）。鎖定測試 `tests/m5-44-hazard-quantization.test.cjs`。玩家回報第一關極限壓測 41.78 FPS、重傳歸零（未在本 repo 驗證）；驗收目標極限 45+、正常 51+、後期 46–47+，須 iPad A/B/A 複驗。
- **填充率／overdraw 現況（程式查核證據）**：無後處理管線（單次 `renderer.render`）；成本在 fog、3 張 2320×760 世界 mist 平面、1024 shadow（僅相機 256 tile 變化時重畫）與全部 sprite 批次 `transparent`＋`depthWrite:false`（sprite 對 sprite 無遮蔽剔除，overdraw 存在；改 `depthWrite` 會破壞半透明合成，未採）。實例緩衝（instanceMatrix／atlasRect／uv／style）逐幀全量重寫。iPad backing 1723×1203 走桌面像素預算（`renderer.js` min 尺寸 <600 才用手機上限）；降 DPR 未採，屬畫質取捨待玩家 A/B。`gpu` 時間查詢已收集但未進面板判讀口徑，後續 A/B/A 以 `uploadByKind`／`uploadReasons`／`prepareMs`／`submitMs`／draw calls 為準。
- **驗證紀律**：新技能／Boss／動畫／特效入線前沿用既有壓力測試（overrun 180 秒分桶）、瓶頸隔離、A/B/A 與 Lv1 對照；判讀以 `uploadReasons`、穩態 `reupload`、常駐峰值、draw calls 與有效性旗標為準。本機無頭結果不等於 iPad，升格須真機複驗（見下「觸控資源預算與真機驗收」）。
- **M5-43 量化成果（本機驗證，非 iPad）**：Chromium 無頭觸控模擬 1194×834 DPR2、backing 1723×1203、種子 543；8857 隔離頁真實 overrun 巡邏，120 幀暖機後每段 180 秒，81 敵含 Boss、512 靈玉，有投射物與施放活動，非鎖步。S1 A/B/A：總量 478.82／10.16／538.90 MB（對兩 A 均值 −98.00%）、重傳 130.07／0／193.54 MB、淘汰 96／0／116、世界 P95 6.2／3.2／11.5 ms、平均 draw calls 159.46／61.81／159.48，B 常駐峰值 71,807,436 B。S2 最終：總量 3288.47／586.34／3391.29 MB（−82.44%）、重傳 2689.46／1.90／2797.67 MB（−99.93%；主角 0.72、Boss 1.18 MB）、淘汰 4403／45／4547、世界 P95 114.7／21.5／117.6 ms、平均 draw calls 135.93／34.38／131.96，B 峰值 100,632,136 B（接近觸控 96 MiB）。六組 A/B 像素平均絕對通道差 0.046～0.268/255，非逐像素一致。軟體 FPS 約 5.x 不代表 iPad。
- **M5-45（2026-12-20，隔離診斷，未升格）**：iPad S1 極限 180 秒平均 ≥51 FPS、最後 60 秒力求 ≥50、自然遊玩接近 60，另核對 P95/P99、重傳 0、HUD 與美術。Skydive 留下的 100→75→100% 短隔離保留；75% 超過 50 FPS 是玩家轉述，非已驗證收據。
  - 下列同一入口進第一關 HD-2D，展開「效能實驗」直接按「快速比較 A → E → A」或「完整測試 A → B → C → D → E → F → G → A」獨立按鈕；單組則選 A–G 並按「M5-45 單組壓測」。每組重開隔離局、120 幀暖機、180 秒採樣；保持前景橫向、勿操作，完成後按「下載診斷 JSON」。全組約 25 分鐘；分次單測注意散熱並各自下載。自然遊玩另重載開局，不混用壓測期間的自然匯出。
  - A–E 在既有 DPR／像素預算後同步縮放 WebGL 和透明 HUD，邊長 100/90/85/80/75%，理論單層像素 100/81/72.25/64/56.25%。F 只把地板光影繪入 75% RGBA8、無深度的目標，計入共用預算；原尺寸合成建物、角色、技能及 HUD，多一個背景合成步驟。G 是世界 75%、HUD 100%；與 E 對照 HUD 成本，與 A 對照世界像素成本，整數取整可差 1 px。未啟用動態縮放：先排除頻繁重設 backing、重新配置與畫質跳動。
  - 以 `renderTest.complete`、各 `runs[].valid` 及 `invalidReasons` 判讀；中斷、切背景、變更視窗、Canvas 備援、負載或尺寸異常不採信。固定第一關起點、四點路線、戰鬥種子 543、overrun 七招、80 怪＋Boss、512 靈玉，實時非鎖步。`avgFps`／`lateFps`／`intervalMs` 看 HD 幀，`sustained.buckets` 18 桶；`tail600` 僅末段 CPU/UI/RAF，幀外時間含垂直同步，不能當 GPU 等待。`gpu` 是每十幀嘗試一次的非阻塞計時，缺擴充、無樣本或 disjoint 時不下結論。`spriteQuadScreens` 每 30 幀估算裁切後精靈批次投影面積／視口，含畫外與透明部分，不是實際片段數。`cssAligned` 只驗畫布邊界；黑畫面、HUD 內容對位及畫質須人審。`baseline.texture` 看分原因上傳，不把目標佔用當成貼圖重傳。

- **M5-51（2026-12-20，隔離診斷，未升格）**：接續 M5-45 A–G（解析度已證非主因）與其八組實機 FPS（A 41.16、B 39.57、C 38.68、D 39.52、E 41.28、F 37.77、G 42.72、A 複測 39.18；貼圖重傳皆 0），新增十組渲染成本隔離，沿用種子 543、overrun 81 敵含 Boss、512 靈玉、四點巡邏、每組重開＋120 幀暖機＋180 秒：`baseline → overdraw → mist → buffer → sort → foreground → raster → shadow → logic → baseline-final`。操作：同一入口 `http://192.168.50.107:8857/?v06Export=1&perf=1` 進第一關 HD-2D，展開「效能實驗」，按「M5-51 完整隔離測試（10 組・約 30 分鐘）」、選組別按單組、或「續測未完成組別」；保持前景橫向勿鎖屏（切背景／旋轉／縮放／context loss／Canvas 備援皆使該組無效），完成或中斷後按「下載診斷 JSON」，以 `isoTest.complete`、`runs[].valid/invalidReasons`、`runs[].features`（實際停用以逐幀計數驗證，非只看設定）與 `comparison`（首尾基準差 >5% 記 `baseline-drift`，>10% 另加強烈警告）判讀。有效組即時保留並寫入本分頁 sessionStorage，中斷或重載同分頁後「續測」跳過已完成有效組；無效組只留在匯出證據，不寫入續測存檔、不進比較統計。2026-12-23 S4-PERF-02：面板追加「S4 短隔離 A/B/A」（`baseline → overdraw → shader → foreground → logic → baseline-final`，45 秒/組・約 5 分鐘，revision `m6s4p2-v1`），沿用同一有效性驗證與 5% 漂移門檻，供第四關 8857 HD 入口一次排序世界 fill／shader、Canvas 前景與純邏輯上限；同輪記錄 `glAttrs.playerHalfRes`（`playerTexture=auto` 在觸控裝置即 half），`terrainCache` 僅作用於 Canvas 地面路徑，HD-2D 隔離會標 `notApplicable`。2026-12-23 M6-NIGHT-GPU-P1：面板追加「M6 solid 剔除 A/B/A」（`cull-off → baseline → cull-off-final`，45 秒/組・約 2.5 分鐘，revision `m6cul-v1`；`cull-off`／`cull-off-final` 經 world.mjs isoCase 還原 pre-cull M5 路徑，正式 isoCase=null 不變），`compareIsoRuns` 以 run 自身 sequence 配對 A 首尾基準（texcache／既有序列行為不變），cull-off 需逐幀 `culledSolids===0` 交互證明。剔除保真以固定幾何 oracle 核對八關真實素材尺寸：可剔除類僅 building/scenery（S2/S3 無此類），共用光向 (380,−700,−230) 陰影水平位移 ≤0.4343·dh，全關最大 280.1（S4 牆際竹 337×962 @225.9 寬）＜320 邊距，up 軸近/遠側 culled ⇒ 陰影必同側越界；桌面 900×600 真機 A/B/A 三段 valid、culledSolidsMean 0↔35.23↔0、callsMean 122.85↔114.23↔124.14、reupload B 居中（無剔除引致重傳訊號）；M6-P1-R1 修正比較器為依 sequence 家族配對 A 首末（輸出 baselineId/finalId；A1 missing/invalid 或 B invalid 時 complete/performanceCredible 不得為真），以原始三段重算 A 漂移 ≈0.12%（≤5% PASS）、draw calls 相對 A1/A2 平均約 −7.5%；vsync 60 cap，FPS 因果待 iPad 同鈕複測。
  - 隔離定義與限制：`overdraw` 只隱藏透明 sprite 批次／portrait／配送環（solid、霧、陰影保留，遍歷、實例寫入與貼圖上傳照常，故差值為透明片段＋sprite draw）；`mist` 只關 3 張環境 mist 平面（`scene.fog` 距離霧保留）；`buffer` 首幀照常寫入捕捉後，停止 instanceMatrix／atlasRect／uv／style 寫入與 `needsUpdate` 上傳（portrait／solid 個別 mesh 不在此列）；`sort` 只停 `ordered.sort`——排序遍歷是建構實例／raster 所必需、無法安全跳過，遍歷成本改由 `publishMs` 與 `logic` 組差值判讀，不偽裝已停用；`foreground` 只跳過 HD 之後的 Canvas 前景／HUD 合成（`foregroundSkipped` 計數驗證）；`raster` 暖機首繪後凍結離屏 sheet 內容（內容修訂不再重繪或觸發動態上傳，尺寸改變仍重繪）；`shadow` 只停 1024 shadow map 更新（採樣保留）；`logic` 為空 presentation＋零計數 `world.render`＋跳過前景的純更新／巡邏／技能對照。指標含平均與最後 60 秒 FPS、`intervalMs` P50／P95／P99、1% Low、CPU update／world／ui／publish／prepare／submit 與 callback／outside-callback（outside 含 RAF 空轉與垂直同步，不得等同 GPU 耗時，GPU 只看計時擴充樣本）、實例 buffer 量、sprite 數量與覆蓋、raster 量、GPU 記憶／重傳與計時支援、Canvas fallback 與 context loss。Wake Lock：LAN HTTP 非安全上下文通常不支援，面板與 JSON 明示原因，測試時保持前景、接電源、關閉自動鎖定；螢幕鎖定／切背景以 visibility 中斷該組。本機驗證：聚焦測試 21/21、Chromium 短測九組實際計數皆命中預期（零 pageerror；軟體渲染非 iPad FPS，不作瓶頸結論）。

- **M5-71（2026-12-21，結案盤點，未部署）**：M5 有效優化整合盤點完成，S1–S8 共用效能基準以此項為準（不另立文件）。八關共用渲染器現行基準＝M5-43／52 alpha 裁切＋條帶打包（`spriteOpt=optimized` 正式預設）＋M5-59 單幀 texture lookup cache＋M5-64 全關 MSAA OFF（`samples=0`，DEV `?msaa=1` 對照；不加 FXAA/SMAA）＋M5-66 `pollRows` 增量量測＋M5-67 共用 64 KiB R8 霧貼圖（`mistMode='texture'` 正式預設）＋M5-68 傷害數字 Atlas（候選保留，正式預設原版）＋M5-43 貼圖生命週期（96／160 MiB 硬限、`uploadReasons` 分原因統計）。S3–S8 正式化時直接繼承此基準：不重調參數、不另建快取或預算、不繞過統計。實機數據分兩類，不得混同：**極限壓測**（`scratch/perf-reports/`，iPad Safari，三組 overrun 診斷，非自然跑關）——10 分鐘兩輪 `2026-12-20T16-48-42-857Z-m563-10m-msaa0-optimized.json`（avgFps 52.60）與 `2026-12-20T17-02-21-173Z-m563-10m-msaa0-optimized.json`（avgFps 48.00）、M5-69F 300 秒後期起跑 `2026-12-20T18-03-01-121Z-m569f-300s-e300-msaa0-optimized.json`（avgFps 48.58）——三組皆 `samples=0`、**context loss 0、`reuploads=0`（已核對的壓測結果）**、貼圖常駐 85.8–87.2MB＜96MiB 觸控預算；**自然跑關**（使用者上傳 JSON 併 M5-70A 分析，本機無原始檔）——S1 平均約 55 FPS、後期最低分鐘 47.4，S2 平均約 58 FPS、後期最低分鐘 53.7，兩關第七分鐘突發降幀均未重現。長局與壓測工具保留：`autorun=m563`（600 秒）、`autorun=m569f`（elapsed=300 起跑 300 秒）、M5-51 十組隔離、M5-66／M5-67／M5-68 A/B/A。結案清理移除 18 個未受引用的一次性 scratch 產物、2 個根目錄 log 及 7 個無引用實驗 patch（合計 145,457,837 B）；美術、收據、perf-reports 基準與工具全數保留。完整回歸 2281 PASS／0 FAIL／1 既有 TODO（S2 港王水系美術待人審）。

- **M6-CROSS-STAGE-PERF-FOUNDATION（2026-12-23，跨八關效能單一權威口徑，併入本節；階段1唯讀鑑識＋階段2口徑與量測，未施工）**：與 M5-71 基準併軌，衝突以本條為準。
  - **目標口徑（玩家目標，非既有 PASS 門檻）**：自然跑關 iPad 均值 ≥51、最低分鐘 ≥46–47；壓測固定 180 秒 overrun 80怪+Boss（現行欄位為 81 含 Boss，依實際欄位記錄）。三口徑分列不得混稱：自然跑關／壓測（overrun fixture）／桌面無頭（headless FPS 無判讀力，僅帳本與計數可用）。既有 5% 基準漂移門檻維持（M5-51/M5-63）；GPU 計時不支援的欄位（`gpu`）留空不填，不以 outside-callback 充當 GPU 耗時。
  - **參考錨點**：S1 iPad 180s overrun 56.31 FPS／穩態重傳 0／2,253 B/幀（`2026-12-23T05-43-18-261Z`，m537-r3-stress-v1）＝成熟直出形態；S2 同輪 43.88／decay −15.75%（degrading）／port-hazard 精確 3.796GB（~468KB/幀）＝逐幀 sheet 家族上界；S4 38–44 區間與剔除互相反轉（桌面 calls −7.5% vs iPad FPS −8.29%）——**反轉機制未解，不得以「平台差」結案**（outsideCallback 非純 GPU、GPU timer 不支援）。
  - **修正收據（單位與口徑）**：S2 sustained textureBytesMean 100,268,852 B＝**95.62 MiB，低於 96 MiB 硬限**（先前「100.3MB 超限」為 MB/MiB 換算錯誤）；S2 有界 raster 來源變異**僅為假說**（未做逐 op 定位，不得當結論）；S3 9.1GB（M6-08B 生命期五分類、PRE-09B）與 496.31MB（M6-09B 持續窗口差值）**窗口不同不可直接相比**；S5–S8 DEV 入口實際 port＝**8861（v09 kyoto）/8862（v10 snow）/8863（v11 ferry）/8864（v12 yomi）**（`dev-mode.js:388-395`，非 8857；2026-12-23 查核 8861–8863 監聽中、8864 未監聽）。
  - **分類架構（按效果歸位，不設憑空全域 byte 標準）**：(1) 靜態直出——`drawImages`/`spatial.sprite`，static raster＋GPU 參數（位置/角度/縮放/alpha），update=0；(2) GPU 參數重用——M6-09B ofuda/needle 模式（reuseSkillSprites）；(3) atlas——motion atlas 模式，一次性冷上傳＋GPU 幀索引參數（M6-10A）；(4) 必要 raster——逐幀內容確實改變且無參數化路徑者，須逐類記帳並列追蹤。計數一律 `uploadReasons` 五分類（cold/update/resize/switch/reupload）＋CPU draw calls／`bufferMeanBytes`／prepare/submit/tail；新效果入線須宣告所屬類別。
  - **共用 180s gate 珪狀**：S1/S2（8857 `?v06Export=1&perf=1`，iPad 12-23 兩份 valid）、S4（8857 `?dev=1&hd2d=s4br&perf=1`，iPad 12-22）、S3（8858 `?dev=1&hd2d=v08&perf=1`，僅桌面）；缺口＝現行樹 `perfStageAllowed`（port-performance.js:1175-1176）僅准 night-town/bamboo-LAN/rain-port（S3–S8 被未提交收窄擋住，12-21 sakura valid 證據早於收窄）、S5–S8 零 fixture 證據、iPad 口徑僅 S1/S2/S4。
  - **已知逐幀 sheet 家族（必要 raster 或待改造）**：S2 `port-hazard`（M5-43 反面案例，3.796GB/180s iPad；有界 raster **未過 oracle**——來源變異僅假說、根因未定位，不等於已證不可行）——現行樹最大的剩餘逐幀上傳家族；S4 bamboo remaining 驅動已優化不重做。S3 `skill-art` fallback（skillfx.js:305 → game.js:10420 contentRevision=null → pooled sheet 每幀重繪；帳本鍵 skill-art/<phase>）——**階段2 量測（2026-12-23，8858 v08-b3r2 短 fixture 76 秒、overrun 81+Boss、HD-2D、0 losses、fallbacks {}、暫時攔截僅注入直進 helper）：該窗口 `uploadReasons` 之 skill-art/* 為 0 bytes（15 樣本，其他類 6.65MB/76s）**——零僅證明該窗口該負載（非全遊戲唯一結論），M6-09B 時代殘餘 477.36MB 在現行樹該負載下未重現；候選閘門（非零且可鎖定單一可參數化分支）在該窗不成立，未提實作；此為資料保證（帳本無條件累計，零即該窗零）與失敗界線——日後新效果落入 fallback 時帳本會以 skill-art/<phase> 非零現形。

  - **階段3 port-hazard GPU-native proof 設計（2026-12-23，唯讀鑑識，未施工——依「無可靠成本即停於設計」邊界停止）**：port-hazard 成本結構＝`game.js:11076-11136` 以 `span=1500` 世界單位分 tile、每個有 hazard 觸及的 tile 一張 `[0,0,tw,th]` pooled sheet（pass.warning scale≈.55 → 單 tile 全幅 ~2.7MB）、30Hz 量化 `revision`（kind/phase/t30/x4/y4/angle30/elapsed30）驅動重繪＋整張 update 上傳、`hitsTile` 逐類剔除（tide 恆真、rainVortex 逐渦流、tidalFan 依 strip）。**關鍵事實：上傳單位是 tile sheet，不是個別 hazard**——(1) telegraph 預警已走靜態 ink（`HARBOR_WARNING_ART` ring/rail，`renderer.js:5090-5122`）；(2) active/recovery 繪製器**本就使用靜態源圖**（`rainVortex_v01`/`tidalFan_v01` 1254×1254 + 逐幀 alpha/幾何參數，`renderer.js:5393-5470`）——「重用靜態 art」在代碼中已成立，成本在 sheet 管線本身而非內容生成；(3) 因此單一子分支（如 rainVortex 地面漩渦層）改直出 sprite **無法可靠歸因收益**：混合 tile 仍整張重繪上傳，僅 tile 完全清空才省（tile 級組成無既有證據，需新診斷）；(4) 像素等價被源圖分層限制擋住——`renderer.js:5397-5400` TECH_LIMITATIONS 明載分層為 sh×0.55 估算、clip 外仍有不透明像素，直接矩形 sprite 會洩漏 → 必標人審且需美術先行乾淨分層重輸出。**給 High 的精確問題**：(a) 是否核准「per-tile 組成診斷」（DEV-only，記錄各 tile 內 hazard 構成與僅單一子分支 tile 的 468KB/幀佔比——既有報告無此粒度）；(b) 或是否改為整個 port-hazard 繪製器家族（tide/tidalFan/rainVortex/telegraph overlay）GPU 直出化的設計案（接受像素差人審＋美術分層重輸出前置）；(c) 美術前置：`rainVortex_v01`/`tidalFan_v01` 語義分層（地面漩渦/水柱/扇面掃掠）需乾淨重輸出才有像素可比轉換；(d) 是否先試更低風險的 per-tile revision（取代 batch revision）降低重繪頻率（pulse 依賴 elapsed 需複核不凍結）。
  - **per-tile 組成診斷工具已交付（2026-12-23，階段2）**：面板 toggle `hazardAttribution`（port-hazard 歸因，預設 off，port-performance.js comparisons；game.js flush 內 config-gated 觀察，off 時僅一次 config 讀取）——按 tile 記錄 hit set（kind:phase:ink狀態）、去 elapsed 的 own signature、pulse 依賴（tidalFan/rainVortex 全相位＋無 ink telegraph；tide 為 progress 驅動不計）、分類為 firstPaint／rectChanged（**estimated**：rect 位置變化不等於 GPU resize，實際 upload cause 以 uploadReasons 帳本為準）／justified／wasted，保守可免 bytes 為推估（estimatedBytes，僅計「rect 相同＋own signature 不變＋無 pulse 依賴」的重繪；bounded 1024 清除只會低估，保守）；OFF 路徑維持原 batch.some 早停（零配置，純觀察）。**兩次無人值守短窗（75s/150s）皆不足**：壓力重啟後 W4 王整窗無活動 port hazard（帳本凍結於 3 次重繪＝cold 1.11MB＋update 2.22MB；patrol keys 於 headless 未生效），僅捕得 rainVortex:telegraph:**noink** 3 幀——noink 即程序 pulse 路徑（shadowBlur+screen）之發現待 High 判讀。High 接手可用本 toggle 於人工驅動窗（自然跑關/巡走）量測，或先解無人值守驅動（王的有效觸發）。
  - **ROOT-CAUSE-HIGH 接線完成（2026-12-23，階段驗證通過）**：game.js flush 逐 tile 建構 tag `{tileRect, hitSetKey, ownSig, pulseDep}` 經 `local()`→`spatial.paint` 新增尾參傳遞，`runtime.mjs::paint` 於重繪點 `registerHazardTag(sheet.canvas,{tag,sheetRevision})` 綁定**實際 canvas+revision**（world.mjs 匯出；bounded 64），`world.mjs::textureInner` 在既有 uploadReasons 上傳點以 `attributeHazardUpload` 用**實際 entry.bytes** 歸因（分類 firstPaint/rectChanged(estimated——rect 位置變化≠GPU resize)/justified/wasted(estimated)；無 tag 列 unattributed；uploadReasons 本身未動；off 時零 metadata）。**接線驗證（8857 v06Export=1&perf=1、s2Enter 真實 overrun、60 秒窗、HD-2D、0 losses、僅 configure 不點一鍵重啟）**：187 updates／207,764,480 bytes **全部歸因、unattributed=0**，與帳本 port-hazard update 總量逐 byte 相符；逐 hit-set 實際成本——tidalFan 98.9MB（telegraph 35/active 32/recovery 22）、rainVortex 77.8MB（active 26/recovery 24/telegraph 20）、tide 31.1MB（telegraph 28），全部 noink（ink 藝術載入受 assets.js isStageLab 閘門，正式 LAN 非 stageLab，不改 art）；wasted=0（tile rect 隨視野錨定每幀移動，保守可免=0 與階段3 設計分析一致）；pendingTags=1（單一 pooled canvas，有界）。**先前兩次前置窗不足——校正（High 驗收指正）**：`port-performance.js:1470` 僅 renderCase/isoCase 走 `restartOverrun`，一般一鍵壓力**不重啟局**，先前低樣本（22-23 敵、王無施放）**不可歸因於一鍵重啟**；可記錄的只有「直接 configure 一次成功」，先前驅動與 High 驅動**不等價**、確切停施放原因**未證**。**High 獨立重現窗（權威樣本，與我方 60 秒窗分列）**：seed543 正常瀏覽器、42 秒 armed 窗，帳本累積 **135 update／149,990,400B**、單一 Canvas key、零 miss/ink/混合 tile、所有相鄰 update rect 均變動——**純 clock/異 tile 可省＝0 於該樣本**（非普遍 0）。我方 60 秒窗（187 update／207,764,480B、全部 rectChanged-estimated、wasted 0）與 High 42 秒窗同結構，兩樣本分列不混併。**設計首選（若後續票以重啟方式進行）**：tidalFan recovery 單一 source-over sector clip——將固定半徑/角度/來源與逐幀 alpha/transform 分離、沿既有 sprite 順序，需保範圍 mask 且不附加 c3a；現行 `drawImages` 不可用（忽略 Canvas clip）。反事實上界＝獨占 tile 全部更新 22×1,111,040＝**24,442,880B/60s（~11.8% 此窗 port update）**，扣新增 cold 上傳與額外 draw/CPU 才是候選收益；無 iPad 推算；若做原型需固定實際相位輸入對照，像素差僅 DEV 待人審。**per-tile revision 在 viewport 仍移動時無法避免這些重繪——不支持先做**。**GPU sector proof 原型結果（2026-12-23，兩階段）**：第一輪三輪止損——同相位同幀 painter 級 oracle 因 bake 雙重變換及 alpha 合成差 **未達逐幀等價**（23,605-26,348 diffPx）——候選未採。第二輪（SCENERY-PROOF-GATE）修正後重驗：gate PASS（真實 S4 HD-2D、solidComposition 診斷——scenery 147/building 5/terrain 9/casters 152/MSAA OFF/backing 1762×1177，與 Gemini 121/2/9/123 量級一致）；**同幀 painter 級等價 oracle：5 樣本全部 diffPx=0/maxDelta=0**（同一變換下 clip+drawImage 與 pre-transformed raster+alpha-only 數學等價）——painter 級可等價，但完整 tile sheet 管線仍需施工驗證（前次 resample/幾何 epsilon 為管線級差異，非 painter 級）。上界 24.44MB/60s 維持上界。S3/S5-8 僅證 180s 分支與 POST source/late 短窗，非端到端；不要求玩家同版測。

  - **GPU sector 止損與獨立審查交接（2026-12-23）**：維持正式 OFF，停止同方向微修。S1 iPad 180s 56.31 FPS、2,253 B/幀、0 重傳（`scratch/perf-reports/2026-12-23T05-43-18-261Z-stress-overrun-msaa0-optimized.json`）；S2 同口徑 43.88 FPS、首尾 −15.75%、`port-hazard.update` 3,796,423,680 B（`scratch/perf-reports/2026-12-23T06-04-08-804Z-stress-overrun-msaa0-optimized.json`）。桌面真實招式逐 byte 對帳：High 42s／135 次更新／149,990,400 B；GLM 60s／187 次／207,764,480 B，兩窗不得合併或外推為 iPad 收益。S4 iPad A/B/A 38.83／44.38／38.87，開啟 +14.23%；反序 B/A/B 42.82／43.78／39.41，端點 −7.96% 未過 5% 門檻（`2026-12-23T05-35-03-561Z-m6cul-v2`／`2026-12-23T05-38-04-005Z-m6cul-v3-bab`），剔除維持 OFF。追查入口：`js/game.js` 的雨港 flush → `js/hd2d/runtime.mjs` 的 paint/revision → `js/hd2d/world.mjs` 的 uploadReasons；扇浪恢復繪製見 `js/renderer.js::paintTidalFan`。同幀 oracle 修正雙重變換後仍差 23,605–26,348 像素（maxDelta 255），根因尚未隔離；未進 A/B/A，24.44 MB/60s 僅反事實上界。現有 8861–8863 的報表 POST 實測均 405，與磁碟上現行 server 有端點是兩件事。下一次唯讀審查先比較 S1／S2／S4 的共用直出、動態 raster、批次與生命週期；HoloCure／GameMaker 的貼圖重用、Hades 的預渲染分層僅供借鑑。

  - **跨關上傳↔FPS 證據整合（2026-12-23，FILL-RASTER-DISCRIMINATION，逐原始 JSON 核對；相關≠因果）**：同量級上傳、FPS 分歧——S2 180s port-hazard **3.796GB**（~468KB/幀）@ **43.88**（degrading −15.75%；`2026-12-23T06-04-08-804Z`）vs S3 舊（PRE-09B）持續窗 **3.84GB**（`2026-12-21T11-39-49-002Z` baseline.uploadTotalBytes=3,843,048,968）@ **55.2**——同量級上傳 iPad FPS 差 11+；S4 180s 上傳 995,966→51,945 B/幀（**−94.8%**，6.45GB→354MB；`2026-12-22T14-35-55-834Z` vs `16-54-16-798Z`）僅 **+1.98 FPS**（35.89→37.87）——上傳驟減未比例反映 FPS。結論：**上傳量跨關不構成 FPS 因果**（S3 高上傳高 FPS、S4 大減小增益），逐關逐原因歸因（hazardAttribution 工具已交付）才是因果路徑；不同窗口/口徑（生命期 vs 持續窗）與跨關關聯不得當因果。S4 overdraw 隔離 38.6→50.35（+11.75）因 baseline 漂移 9.87% **無效**（m6s4p2 12-22 17:26，performanceCredible=false）；**FILL-RASTER 重驗（2026-12-23，8857 s4br 現行樹、真實 m6s4p2 全套 6×45s、headless）**：全 6 段 valid、drift **3.63% ≤5% → performanceCredible=true**、baseline 5.24 → **overdraw 10.43（+99%）** → baseline-final 5.43、logic 60——透明 sprite overdraw 判別在現行樹以可信漂移重現（headless 量級非 iPad 口徑；先前 9.87% 窗的失效未重現）。缺口：M5-71 自然跑關 S1~55/S2~58 無原始檔（使用者上傳）；S2 raster 45s ABA 於現行閘**不可安全執行**——isoCase lane 限 perfStageAllowed（port-performance.js:1438-1441，rain-port 被排除）且 restartOverrun 僅支援 night-town/bamboo（game.js:13753-13755），兩者皆屬禁止放寬範圍，S2 該項停於唯讀。

  - **M6-S4-SCENERY-ISOLATION 止損**：Grok 的 S4 iPad m6s4p3 為 42.05／47.04／38.66 FPS，漂移 −8.06% 無效。Gemini 指出帶 key 的 scenery 走 solid mesh，既有 overdraw 不會隱藏這類 mesh；主因、熱降檔及改批次的畫質等價皆未證。桌面同局 50 秒暖機＋六窗流程完成，自動 POST 捕獲未實寫。兩基準漂移 −1.48%，但每窗均未量到目標景物，且試作分類含 building，不能判讀隔離效果。試作按鈕及接線已移除，停在先確認實際場景內容與繪製路徑，不安排 iPad 重測或景物遷移。
  - **M6-S4-SCENERY-PROOF 定向修正（2026-12-23，一輪定向修正通過；DEV-gated 預設關閉，正式路徑零行為變更）**：機制改 instance 逐幀——`world.mjs` gate＝`sceneryIsoDev`（s4ab/s4br DEV）且 MSAA off；`putSolid` 在實際 `row.kind` 點逐幀套用 shadow off/restore（castShadow 唯一寫點，其後 `shadowKey` 自動取有效 caster），solid 隔離在 seen-frame cleanup（visible 權威點）只藏 `lastKind==='scenery'`，flag 清除自動恢復，out-of-view stale casters 亦由 cleanup 正規化；`runtime.mjs` HD2D_V04R 透傳 `setSceneryIso`/`sceneryIsoEvidence`/`solidComposition`（含 per-kind visible）。短窗逐切（baseline/shadow/restore/base2/solid/base3，8857 s4br 真 S4 overrun 81 敵）：gate=true、scenery 139–146（≥100）、building 5（≥1）、terrain 9、MSAA samples=0；shadow：scenery casters 139→**0**、visible 117 不變（關影不藏圖）、`forcedRefreshes`/`lastShadowRefreshFrame` 前進（真 refresh 證據）；solid：scenery visible→**0**（meshesHidden 117/幀）、building/terrain/batches 不變；restore 全恢復。全輪（原契約同局 50s 暖機＋2 循環×15s baseline/shadow/solid 交錯、不 restart/invalidate、每窗丟首 1.5s）：drift **−0.37% ≤5% → credible**、正確性 7/7 窗、enemies 81 穩定、losses 0、0 pageerror。headless 桌面量級（非 iPad 口徑）：baseline 5.41/5.39 → shadow 5.52/5.62（+2.0/+4.3%）→ solid 6.95/7.22（**+28.5/+34%**）；calls 193→95（shadow −51%）→50（solid −74%，main+shadow pass 的 scenery 繪製同免）。POST 已攔截未實寫（harness 以 `YOKAI_PERF.report()` 負載觸發 124,113 bytes；panel 自動 POST 屬已回退 runner 未復活）。calls 恢復在長窗受敵人消耗單調下滑混淆，恢復以 A/B/A 狀態核對為準。
  - **M6-S4-SCENERY-PANEL-DELIVERY（2026-12-23，一輪定向修正後通過；玩家按鈕＋面板自動 POST）**：gate 收緊為精確 8857 s4br LAN 入口——`runtime.mjs` `sceneryIsoDev`＝`isBambooLanHd(location)===true` 且 `perf=1`（s4ab／正式／其他 DEV lane 一律拒），world 側加 MSAA off，面板按鈕再加動態 stage===bamboo-maze＋play＋HD-2D＋world gate 檢查（fail-closed）。`port-performance.js` 新增「S4 scenery 隔離（同局 50s 暖機＋15s×6：baseline/no-scenery-shadow/no-scenery-solid×2・約 3.5 分鐘）」按鈕（僅 `bambooLanPerf` 顯示）：初始一次合法 fixture restart（restartOverrun＋overrun preset configure），段內不 restart/invalidate，每窗丟首 1.5s 瞬態；逐窗記 pollRows 逐幀統計（fps/calls/batches/uploadBytes）＋sceneryIsoEvidence（casters/visible/meshesHidden/forcedRefreshes）＋solidComposition（building/terrain 可見）＋boss 相位＋hidden 樣記；兩基準原始漂移 ≤5%＋正確性 8 項（baseline 有目標、shadow casters=0 不藏圖、solid visible=0、restore 全恢復）＋無失焦才 credible；`finally` 無條件恢復隔離＋解鎖（不受失效門檻阻礙）；結果經 mountPanel 鏡像入 buildPayload `hd.sceneryIsolation` 並由面板自身 `reportUploaded("m6scen-v2")` 自動 POST。真實桌面完整點擊一次（8857 `?dev=1&hd2d=s4br&perf=1`）：**credible=true、漂移 4.16%、正確性 8/8、restartUsed=1、0 頁面錯誤、losses 0、MSAA samples=0**；面板自動 POST 已攔截未實寫（140,231 bytes，label `m6scen-v2-msaa0-optimized`；perf-reports 50 份輪替未觸發）。首輪曾因 runner 傳 `null` 給 `setSceneryIso`（null 不觸發預設參數、解構拋錯被吞、solid 旗標未復位致 baseline-2/restore 錯誤）被判不可信——已改 null-safe API（null=關）＋runner 明確傳物件，二輪通過。headless 桌面量級：baseline 5.29/5.51 → shadow 5.53/5.55 → solid 6.82/6.96 FPS（與 bench API 輪一致）。
  - **M6-S4-SAMPLING-FIX（2026-12-24，取樣合約修正，revision 升 m6scen-v3）**：v2 runner 誤存整個 pollRows 回傳為游標（`cursor=got` 而非 `got.cursor`），每次輪詢觸發全量重讀——真機報告 `2026-12-23T16-51-59-422Z`（原檔保留於 scratch/perf-reports）15s 窗重複至 13k–18k rows、統計不可信。修正沿 startM563 既有正確呼叫模式（port-performance.js:2267-2312）：存 `got.cursor`（epoch/nextIndex）、`lastSeenWallAt` 嚴格遞增防重（reset/dropped 後重交付的 row 不重計）、窗界過濾（`wallAt∈[t0+1500,t0+ms]` 且 dt>0）、空讀/reset/dropped 記入 sampling 來源（polls/emptyReads/resets/droppedTotal/rowsKept）；逐窗記整窗 Boss phase 分布（每次輪詢取樣累計，非僅窗尾）；shadow 證據區分——caster 旗標與 forced/lastShadowRefreshFrame 為真，實際 shadow pass 呼叫數與逐幀 shadowRefresh 於正式路徑不可取得（僅 renderCase/isoCase rows 有）→ 明確標 `actualShadowDrawCalls:null`＋unavailable 說明，不臆造；漂移改用未四捨五入 fpsMeanRaw 計算與儲存（`baselineDriftRawPct` 原始值＋`baselineDriftPctRounded` 僅顯示）。新增窄測以真合約驅動：mountPanel＋假時鐘＋合約忠實 pollRows mock（epoch/nextIndex/rowBase splice/reset/dropped/空讀），真按鈕點擊——斷言游標物件恆等（`received[k]===returned[k-1]`，僅窗首 null）、rowsKept≤2×polls（無全量重讀膨脹）、整窗覆蓋（暖機 rows 不洩漏、取樣窗 rowsKept>0）、未四捨五入漂移（dt 200/190.5 → 4.986876…% 非 4.99）、Boss 分布、shadow 不可用欄位、fixture configure 呼叫。真機 v2 報告之 15s 窗統計不可信，判讀一律以 v3 為準。
  - **M6-S4-SCENERY-BATCH-PROTOTYPE（2026-12-24，三輪止損：像素等價未達，已回退，負結果留證）**：目標為把已驗收 v3 真 iPad 報告（`2026-12-23T17-43-02-939Z-m6scen-v3-msaa0-optimized.json`：A 36.35/36.15、shadow 37.52/37.50、hidden 44.32/44.32 FPS、獨立幀 491/506/599/488/506/599、漂移 −0.545%、8/8、81 怪、零 loss）中「藏景」的增益部分轉為批次收益（監工明示：藏景數字不是批次收益）。原型設計：S4-only 精確 DEV 預設 OFF，把 traversal 連續段（contiguous run，任何夾入 row 即斷段）內 alpha===1、無 localFade 的 scenery rows 依 image 分組進 InstancedMesh pool（每 run 一 pool 保 renderOrder 序位），tint/depthHaze/保護以 shader 從 instance 位置重推（per-mesh drAnchor 對 scenery 恰為 row 世界 xz），raw row.z 走靜態 aRowZ instance attribute，原始 mesh 留駐隱藏、切回即復原；同幀固定輸入像素等價 oracle：world 內一次式 same-view 重繪（render A→readPixels→batch on→同一 view/meta 重繪＋強制 shadowMap.needsUpdate→readPixels→全幀 diff）。**結果：兩輪定向修正後仍不等價——首輪 diffPx 12-27%（root cause 1：cue/anchor 誤用 instance 世界 z 而非 raw row.z，修正後降至 2.5-6%）；次輪同 image 多 run 之 renderOrder 塌陷（per-image pool freelist 修正）後仍 3.5-7.4%、maxDelta 約 116-253**——殘差為結構性（透明排序與 instancing 光照交互，未繼續盲修）。按「不等價則停」停止：未做 A/B、未給 iPad 入口、未降畫質；本票 prototype 接線（world.mjs batch 函式/traversal hook/compare block、runtime.mjs 三透傳）已外科手術式移除，正式路徑零殘留。技術記錄供日後重議：(a) renderOrder=sequence++ 使全場透明繪製序＝traversal 序，批次須以連續段保序，同 image 多 run 須每 run 獨立 pool；(b) per-mesh cue/anchor 輸入是 raw row.z 非 instance 世界 z；(c) same-view 重繪 oracle（readPixels＋同一 view/meta）可作為任何批次候選的等價驗證工具模式。
  - **M6-S4-ALPHA-GEOMETRY-ORACLE（2026-12-24，實測達 30% 門檻、同幀 Oracle 通過、純幾何+UV 候選於嚴格逐 byte 零差下因硬體子像素頂點對齊止損並移除候選，未報 iPad 入口）**：實測 S4 實際載入 7 種 scenery 圖（`assets/img/stages/bamboo-maze/scenery/objects/bamboo-maze__*.webp`）有效 alpha 占比與 2px 雙線性保護可裁面積：`bamboo-column`（337×962，alpha>0 22.47%、1rect −37.55%、8band −52.75%）、`bamboo-fork`（391×962，23.38%、−33.20%、−48.38%）、`bamboo-thicket`（444×944，38.42%、−28.16%、−38.93%）、`bamboo-fence`（424×305，27.67%、−29.99%、−41.19%）、`stone-lantern`（285×437，34.98%、−30.05%、−48.88%）、`moss-rocks`（505×305，55.35%、−8.31%、−28.20%）、`shoot-baskets`（422×399，59.41%、−8.06%、−23.12%）。8857 `?dev=1&hd2d=s4br&perf=1` 真 S4 HD-2D 過載受控幀（81 敵＋1 Boss、MSAA OFF、backing 1762×1177、0 pageerror）：seen scenery 118（visible 32，占 2.79 屏／視口裁切 1.75 屏，高竹三種占 99.4% 可見面積），**可見加權投影面積縮減 1rect(g1/g2) 32.86%/32.30%（裁切 32.72%/32.16%）、8band(g2) 45.97%（裁切 45.86%）**，均跨過 30% 門檻；原 traversal 連續 run 數：全 seen 19 runs（均長 6.21，alpha=1 為 28 runs）、可見 8 runs（均長 4.0，長度 `[8,1,1,1,4,2,14,1]`，斷段為 enemy 5／building 2／lantern-glow 1）。同幀凍結 Oracle（同一 frozen view/meta/rows/ambientTime＋強制 shadowMap 更新＋1762×1177 `gl.readPixels`）於 SwiftShader 與 RTX 4090 D3D11 皆全過：`A/A` 0/0/0、`restore` 0/0/0、`negOrder`（重疊 `bamboo-fork`/`bamboo-column` 交換序）16,262–16,610 px / maxDelta 91–96、`negShadow`（關 scenery 陰影）634,184–659,964 px / maxDelta 64–65、`fullRect [0,0,1,1]` 對照 BufferGeometry 0/0/0。**候選止損根因（硬體光柵化子像素頂點對齊）**：縮減頂點位置後光柵化器把四頂點對齊至不同子像素格點（SwiftShader 4-bit `1/16px` → 1rect `diffPx=333,973`、mean `0.116/255`、maxDelta `34`；RTX 4090 D3D11 8-bit `1/256px` → 1rect `diffPx=54,995`（96.5% 為 ±1 LSB）、mean `0.0108/255`（去影 `0.0089/255`，優於 M5-52 既核可精靈裁切 `0.029/255`）、maxDelta `29` 為 37 顆 `alphaTest:.12` 邊緣二值翻轉；8band `diffPx=59,778`、mean `0.0191/255`、maxDelta `55`），主畫面（1762/900）與陰影圖（1024/2100）像素比例不可通約，**於本次所測兩 backend（SwiftShader 與 RTX 4090 D3D11）與七種 S4 scenery 幾何、1rect/8band 裁切方案下，未找到逐 RGBA byte 零差的裁切靜態幾何；子像素頂點對齊是該有限樣本的解釋，不構成對所有幾何/backend 的不可能性定理**。按嚴禁放寬 oracle 止損：已外科移除本次新增候選與 oracle 接線（`contract.mjs`/`world.mjs`/`runtime.mjs` 零殘留，原有 33 筆未提交更動完整保留）；後續若要啟用幾何裁切，須另案核准比照 M5-52 之子像素容差口徑（A/A=0、復原=0、雙負控制>0、meanChannelDelta 門檻＋人眼審核）。

  - **M6-NIGHT-GLIMMER N2（2026-12-24，跨關唯讀診斷；渲染程式零修改，前 Gate 2,566,311,501/3,000,000,000 bytes PASS exit 0，HEAD `58e236c`、33 筆未提交更動保護）**：方法只用既有收據／規格與唯讀程式查核，無啟動 server、無自然長局、無真實 POST、未動玩法／素材。**可證實**：HD 入口分層——8857 `?v06Export=1`（S1/S2）、8857 `?dev=1&hd2d=s4br`（S4 LAN）、8858 `v08`（S3），8861–8864 `v09`–`v12`（S5–S8）僅 loopback DEV 且 `hd2dLabVersion` 依埠／參數 fail-closed（`dev-mode.js:388-395,449-452`）；`perfStageAllowed` 僅 `night-town`＋LAN `bamboo-maze`（`port-performance.js:1179`），`generalStressStageAllowed` 另加 `rain-port` 與本機 devLab 自身關卡（1189-1190），故 iso/renderCase 不可外推 S3–S8。MSAA 共享預設 OFF（`world.mjs:260-268`，僅 DEV `?msaa=1`），`sceneryIsoGate=sceneryIsoDev && msaaOff`（284），runtime 門檻 `isBambooLanHd && perf=1`（`runtime.mjs:351`）；solid 剔除正式路徑 `isoCase=null` 不剔除，僅 DEV `cull-on`/`cull-on-final`（`world.mjs:1198`）。貼圖生命週期五類帳本 `cold/update/resize/switch/reupload`（`world.mjs:361,535-569`），`trimTextures` 只修到預算為止、保留 replacements/solids（1337-1355），96／160 MiB 預算維持；batch／裁切候選零殘留——`world.mjs`/`runtime.mjs` 查無 `sceneryBatch`/`batchPool`/`aRowZ`/`alphaGeometry`/`geometryCrop`/`sceneryCrop`/`setSceneryBatch`，`InstancedMesh` 僅既有共用 `batches.mjs:92`。透明 overdraw：S4 headless m6s4p2 漂移 3.63% 下 baseline 5.24→overdraw 10.43（見 441），屬 headless 量級且不含 solid scenery（443）；flush：`port-hazard` tile-sheet 整張重傳，hazardAttribution 60 秒窗 187 updates／207,764,480 B 全部歸因、`wasted=0`（rect 逐幀移動），painter 級 oracle 5/5 零差但完整 tile 管線未證（437）；連續 run：S4 seen 19 runs（均長 6.21）、可見 8 runs `[8,1,1,1,4,2,14,1]`（448），保序 batch 仍 diff 3.5-7.4%（447），run 長度本身無因果。**缺資料／僅真機可驗**：S3–S8 HD iPad FPS 與 S5–S8 180 秒 fixture、S1/S2 自然跑關原始檔、正式路徑實際 shadow pass 呼叫數（446 明標不可取得）、自然驅動下 per-tile hazard 組成、GPU 計時欄位；桌面 POST 僅攔截、8861–8863 實測 405，與 server 端點存在分列。**結論：無單一跨關因果同時具可證實性與零差條件，故本切片停於診斷、不修改渲染、不提出工程候選。** 下一切片契約（須監工另行獨占寫入交接）：N3 八關共用契約／入口與素材單一來源稽核，限既有文件與唯讀清冊查核、禁放寬 gate、禁未經 SHA／引用證明刪除；渲染方向僅得在人工驅動 per-tile hazard 窗預註冊門檻後另案，最多三輪止損。

  - **M6-NIGHT-GLIMMER N3（2026-12-24，八關共用契約稽核；正式程式／素材零修改，前 Gate 2,566,314,584/3,000,000,000 bytes PASS exit 0，HEAD `58e236c`、33 筆未提交更動保護）**：只用現行入口、權威清冊與既有收據查核，未執行自然長局、未啟動 server、未放寬 gate。**正式後端**：僅 S1 夜行町、S2 雨港正式 HD（公開閘 `isPublicHD2D`＋`supportedStage`，`?renderer=canvas` 明確回 Canvas）；S3–S8 正式一律 Canvas（見 490-491）。**DEV HD 入口**：S1 `v06`（loopback 審查）、S2 `v07`/8857、S3 `v08`/8858、S4 `s4ab`/`s4br`/8860（LAN 另有 8857 s4br 驗收入口）、S5 `v09`/8861、S6 `v10`/8862、S7 `v11`/8863、S8 `v12`/8864，皆 exact 參數集合＋固定埠＋專用 DEV 存檔鍵（502-511）；共用 `runtime.mjs → world.mjs`、五類 `uploadReasons`、96／160 MiB（494），S3–S8 正式化須直接繼承 M5-71 基準。**工具適用範圍**：自然跑關入口 S1/S2 正式 HD `fullRun` 匯出（489）、S3 Canvas `s3play`、S4 Canvas/LAN HD perf、S5–S8 僅正常 DEV HD＋Boss Lab 入口（本輪未跑自然長局）；極限短測／180 秒 `RENDER_RUN_MS=180000`（`port-performance.js:199`）的 iso/renderCase 僅 `perfStageAllowed`（night-town＋LAN bamboo-maze，1179），一般不重啟壓測另准 `rain-port` 與本機 devLab 自身關卡（1189-1190）——180 秒 gate 實證僅 S1/S2 iPad、S4 iPad、S3 桌面（432），S5–S8 零 fixture 證據。**iPad 佐證**：S1/S2 正式 HD（M5-63/M5-71 及 12-23 180 秒）、S4 scenery v3／cull（12-22/23）；S3 僅桌面 180 秒，S5–S8 無 iPad HD 佐證，屬真機阻塞。**素材單一來源**：`python tools/asset_registry.py --check` PASS exit 0（1,982 files、163 aliases/copies、19 歷史忽略本地原稿缺席、無缺失或未註冊媒體）；八關 runtime 皆 `assets/img/stages/<id>/` 且 `legacy_runtime=null`（`STAGE_PATHS.json`，其 HEAD 欄位為 2026-12-14 歷史快照不作現行依據）、共用 `assets/img/{ui,vfx,words,yokai}`＋`assets/audio/`，`art/` 僅原稿與未驗收候選、`art/dev-runtime/` 僅 DEV 閘門路徑，程式內 `art/` 引用皆落在既有 DEV 候選／來源索引用法，未以本輪稽核宣稱違規或廢案。**清理**：未發現本任務確證且可重製的廢案，刪除 0 檔，原始報告與原稿全數保留。**N4 收斂條件**：須以既有回歸（`npm test` 現行 lane）＋容量 Gate 前後＋清冊 `--check` 為基線，逐項結案 S3–S8 iPad HD 缺證據、S5 正式化試點是否定案、S4 AB/BR 收斂與正式 gate 是否由玩家另行授權；未達前不升格、不部署。

  - **M6-NIGHT-GLIMMER N4 結案（2026-12-24；僅本文件收據，未部署）**：前 Gate 2,566,317,256/3,000,000,000 bytes PASS exit 0，後 Gate 見 Orca DONE 收據；`npm run test:current` 2,344 tests、2,343 PASS／0 FAIL／1 既有 TODO exit 0；`git diff --check` exit 0（僅 LF/CRLF 警告）；HEAD `58e236ca91b900b51ee5784f736ce3f64636809f`、porcelain 33 筆（本切片未新增／刪除任何檔案）；素材清冊沿用 N3 同工作樹 `--check` PASS exit 0；`docs`／`js`／`tests`／`tools` 無空目錄，`js/hd2d` 查無已移除 batch／裁切候選殘留引用。**已修改**：N1–N4 僅改本文件（448 行收窄＋N2/N3 收據＋本收據）；**靜態**：入口、gate、五類帳本與清冊以讀碼／規格核對；**已測**：現行回歸如上，未自然長局、未啟動 server。**桌面 vs 真機**：桌面 headless 只證明帳本、計數與同幀 oracle，不代表 iPad FPS；真機證據仍限 S1/S2 正式 HD 與 S4 scenery v3／cull 既有報告。**iPad 診斷入口**：S1/S2 `http://192.168.50.107:8857/?v06Export=1&perf=1`（自然跑關匯出 `fullRun`、極限壓測）；S4 v3 `http://<LAN-IP>:8857/?dev=1&hd2d=s4br&perf=1`（面板「S4 scenery 隔離」，revision `m6scen-v3`）；幾何裁切候選**無入口**（已移除、未報 iPad）；S3（8858）與 S5–S8（8861–8864）為 loopback-only HD，**不宣稱 iPad 可連**，LAN 會 fail-closed 回 Canvas。**真機／升格／人審依賴（集中後停止）**：S3–S8 HD iPad 佐證、S5 正式化試點定案、S4 AB/BR 收斂與正式 HD gate、裁切候選若重議須另案核准子像素容差口徑與人眼審核；未經玩家授權不升格、不 commit/push/deploy，不再新開優化。

  - **M6-NIGHT-DEVICE-READINESS P1（2026-12-24；S5–S8 loopback HD 180 秒壓力，桌面 SwiftShader headless、非 iPad）**：**可重現操作**——各埠以 `YOKAI_PREVIEW_PORT=<8861..8864>` 啟動 `tools/serve-tilt.cjs`（僅 loopback），入口 `http://127.0.0.1:<port>/?dev=1&hd2d=<v09..v12>&perf=1`；driver `node scratch/p1-driver.cjs --stage=<id> --port=<p> --version=<v> --duration=<15000|180000>`，固定 seed 543、overrun 預設（81 敵＋Boss）、driver 側 `window.stressSustainedMs`／`stressCollectFrames=30`、MSAA 預設 OFF（`glAttrs.samples=0`）、Playwright 持久 profile 寫專案內 `scratch/` 後即刪；面板自動上傳被 driver 攔截，driver 下載單份報告至 `scratch/perf-reports/` 並寫 `<report>.verdict.json`。**接線（`js/dev-mode.js`）**：`hd2dLateStage`／`hd2dLabVersion` 容許 exact `perf=1` 三參數，鏡像 v08 先例，sessionKey 仍走 adapter 隔離鍵；`port-performance.js` hint 修正為此 URL。**驗收欄位**：verdict 檢查 stage／preset／duration／backend／samples／pollRows 逐幀 `textureBytes` 最大值 ≤ `lastCounters.textureBudget`（96 MiB）／pollRows dupes=0／sustained 桶（fromSec<sustainedMs）全覆蓋／pageErrors・http・console（僅 __perf-report 攔截 ERR_FAILED）／stressValid；報告另含 `hd.lastCounters.uploadReasons` 五類、heartbeat span、loadVerification。**結果（driver exit 0、valid=true）**：短測 15s——hyakki-kyoto peak 餘 54,080 B、snow-temple 餘 21,676 B、spirit-ferry 餘 21,788 B、yomi 餘 67,212 B；180s——hyakki-kyoto 100,659,304/100,663,296（餘 3,992 B）、snow-temple 餘 25,772 B、spirit-ferry 餘 13,556 B、yomi 餘 1,807,804 B；四關 180s heartbeat 均 180.3s、18 桶全覆蓋、losses 0。**誠實缺口**：S5–S7 peak 皆貼近 96 MiB 上限（eviction 勉強維持），真機是否同樣貼頂未驗；yomi 180s 全程 0 evictions／0 reuploads，故 `reupload` 類正確缺席（非帳本損壞）；SwiftShader FPS 6.4–7.5 不可外推 RTX／iPad。**Gate**：前 2,561,106,855／後 2,566,131,742 bytes PASS；focused tests 81/81 PASS；`git diff --check` exit 0。

  - **M6-NIGHT-DEVICE-READINESS P2（2026-12-24；S1/S2 Canvas 桌面自然長局 600 秒、非 HD、非 iPad）**：**可重現操作**——`node tools/lab/autoplay.cjs --stage 1,2 --seed 1201 --game-seconds 600 --jobs 1 --timeout-seconds 1080`（預覽埠 8792、入口 `?dev=1&deliveryTrial=1&autoplay=1&stage=<id>` 無 `hd2d` 參數故 Canvas、fresh `newContext`、不加 `--screenshots`）；`$env:TEMP/TMP` 指向專案內 `scratch/p2-temp`，結案後 profile 已清（0 檔）；輸出 `scratch/tool-lab-autoplay/<timestamp>/`（`result.json`／`summary.json`／`report.md` 保留）。**煙霧驗證**：`--smoke` stage 1 exit 0、smoke-pass（80.6s）、storageKeys 全 `yokai-delivery-dev-*`、errors `[]`、images `[]`，工具結尾亦自查 official keys。**結果（三輪止損內）**：stage 1 expert seed 1201——sample-complete 600s、Lv29、配送 9、Boss 3/4（最終 Boss wave 4 未擊倒）、技能 katana 696 kills／needle 391／wind_hole 163／fire 54、FPS 59.9、errors `[]`；stage 2 expert seed 1201——死亡 245.0s（`tidalFan`、wave 1 潮甲蟹將未擊倒，負結果保留，exit 1）；expert seed 1202——死亡 320.4s（`ghost`、wave 1 未擊倒）；normal seed 1202——sample-complete 600s、Lv36、配送 19、Boss 3/4（wave 4 港霧大妖未擊倒）、技能 katana 666／fire 470／hamaya 177／wind_hole 69、FPS 59.9、errors `[]`。**誠實缺口**：`result.json` 無 backend 明文欄位（Canvas 由無 `hd2d` 參數推得）、無截圖故無畫面觀測；sample-complete 僅表示走滿 600 秒非勝利；桌面 headless FPS ~59.9 不可外推 iPad；stage 2 expert 兩種子皆在 wave 1 Boss 前死亡、normal 才完成，屬機器人策略與關卡難度觀察，未改玩法／存檔。**Gate**：前 2,567,751,095／後 2,569,810,430 bytes PASS；`git diff --check` exit 0；未 commit/push/deploy、未擴 LAN。

  - **M6-AWAY-3H A1 整合收據（2026-12-24；scratch driver 整合為正式 DEV 工具，writer 釋放、交接 A2）**：**變更**——新增 `tools/lab/hd2d-stress.cjs`（`npm run lab:hd2d-stress`），復用 `tools/lab/preview.cjs`（自啟停 `serve-tilt`）與 Playwright 內建 Chromium，不另造框架；固定埠 8861–8864、精確 `?dev=1&hd2d=v09..v12&perf=1`、seed 預設 543、overrun（81 敵＋Boss）、`stressCollectFrames=30`、並行 `pollRows` 游標唯一性／覆蓋／逐幀 `textureBytes` 峰值 vs 96 MiB、MSAA OFF、錯誤與 losses、報告＋verdict 寫 `scratch/perf-reports/`，專案內 TEMP 自清；`docs/README.md` 本機開發工具表新增一行。`p1-readiness.cjs` 的 readiness 查核已併入 stress 預檢與 poller，故刪除 `scratch/p1-driver.cjs`、`scratch/p1-readiness.cjs`，原始 P1 報告全數保留。**驗證（同口徑）**——短測 yomi 15s exit 0：12/12 checks、peak 100,227,052、2,203 rows、dupes 0、losses 0；180s yomi exit 0：12/12 checks、peak 100,652,404、3,376 rows、dupes／dropped 0、heartbeat 180.36s、18/18 桶、生命期五類齊全；focused tests 85/85 PASS、`npm run test:current` 2,347 PASS／0 FAIL／1 TODO exit 0、`git diff --check` exit 0、前 Gate 2,569,827,677／後 Gate 2,571,210,993 bytes PASS。**限制**：僅驗證 yomi 一關（其餘三關同一工具路徑、舊 P1 報告已證），峰值具 run-to-run 變異（舊 yomi 180s 餘 1,807,804 B、本次餘 10,892 B 皆 ≤ 預算）；SwiftShader headless FPS 不外推共享 RTX／iPad；未改 LAN／正式 gate、玩法與渲染器；8861–8863 保留服務未動。

  - **M6-NIGHT-GLIMMER-20261225 A–D checkpoint（2026-12-25；Glimmer 唯一 writer；未 commit/push/deploy、未改正式 gate/玩法/渲染正式路徑）**：**A 合併候選（PASS，待實機）**——`startV1` 參數化為 `startV1(button, caption, combo)`：combo 臂同窗 `setC1aSkip(true)`＋`setV1MistOff(true)`（world 旗標獨立），正例要求 `c1aExact` 且 mid 臂 `offscreenBatchBreaksMean===0`、還原須霧開且 C1a 關；新按鈕「S4 V1+C1a 合併 A/B/A」＋revision `m6v1c1a-v1`＋buildPayload `hd.v1c1a`，各臂仍獨立可關、正式預設不變、未假設增益相加。**B V2 清理（PASS）**——V2 視覺否決且 <+2 FPS，正式保持 OFF 後刪除：`port-performance.js` 的 m6v2/m6v2Toggle 按鈕、`v2GateOk`/`startV2`、結果鏡像與守衛；`world.mjs` 的 `v2BgOn`/`setV2Bg`/`v2BgEvidence`/`oracleV2Bg`、kind 翻轉與 `bamboo-bg` haze 分支（`spriteAir` 改僅 sakura）；`renderer.js` 的 bamboo-bg 種類與 token 影子；`runtime.mjs` 的三個 V2 匯出與列 `v2BgOn`；刪 `tests/m6-s4-v2.test.cjs` 並從 `tools/run-tests.cjs` 必要清單移除，`m6-s4-v1`/`m6-s4-c1a` 的列出斷言改為 V1+C1a 列；原始 V2 JSON 與原稿保留，共用 sprite-haze 保留。**C 唯讀鑑識（PASS，無程式修改）**——V2「竹子稀疏」根因為渲染路徑非密度：`bamboo-lite` depth haze（far .32）在 sprite 批次對背景竹生效且 Lambert 光照／castShadow 遺失；密度資料未變（`bamboo-art.js` 每 chunk 上限 7＋路線／站點 clearance）。貼圖盤點：1,496 WebP／474 mp3／22 PNG／1 JPG／2 SVG；93 組重複 SHA 全為註冊 alias（78 組 romaji＋卡面共用、15 組 art↔dev-runtime 鏡像），無可刪重複；V2 原稿生命期 reupload 僅 5.2 MB／16 次（update 273 MB 為主、eviction 後才重傳），五類帳本完整，switch 缺席為無切換所致。**D 回歸（PASS）**——focused 66/66；`npm run test:current` 2,383 PASS／0 FAIL／1 TODO exit 0；`asset_registry.py --check` PASS exit 0；容量前 2,568,993,948／後 2,573,748,960 bytes PASS；`git diff --check` exit 0；清理僅本輪 `del-v2-block.py` 與 ack 臨時檔，原始報告全數保留。**待實機**：V1+C1a 合併臂 iPad A/B/A（<+1.2 FPS 或視覺否決即停）；4090 僅剩約 1,309 MiB 故本輪未跑重型 GPU 測試。

  - **M6-NIGHT-DEVICE-READINESS P5 結案（2026-12-24；唯一最終收據，writer 釋放、停止、不新開票）**：**命令與退出碼**——前 Gate 2,569,821,499／後 Gate 見 Orca 收據（皆 ≤ 3,000,000,000 bytes PASS exit 0）；`python -B tools/asset_registry.py --check` PASS exit 0（1,982 files、163 aliases/copies）；`npm run test:current` 2,348 tests、2,347 PASS／0 FAIL／1 既有 TODO exit 0（較 N4 新增 4 項 P1 gate 測試）；`git diff --check` exit 0（僅既有 LF/CRLF 警告）；HEAD `58e236c`、porcelain 由 33 筆增至 37 筆（本切片僅新增四份既有 gate 測試檔的 perf=1 測試與本收據，無新檔案）。**P1 gate 固定**：既有 `hd2d-v09/v10/v11/v12` 測試原無 `perf=1` 正例，今各補一項——loopback 正確埠 `dev+hd2d=vXX&perf=1` 得 lab 版本、lateStage 與 adapter 隔離鍵（非 OFFICIAL／DEV 鍵）、`shouldUseHD2D` true；負例：錯埠、私網、 `perf=0`、重複 `perf`、多餘 `x=1`、重複 `dev` 皆 null。**P1 原始報告與完整性**：四關短測＋四關 180s（`scratch/perf-reports/2026-12-23T19-51-30-845Z`…`20-33-21-869Z`）皆 exit 0、12/12 checks、dupes／dropped 0、losses 0、180s heartbeat 180.3s／18 桶全覆蓋；180s peak hyakki-kyoto 100,659,304（餘 3,992 B）、snow-temple 餘 25,772 B、spirit-ferry 餘 13,556 B、yomi 98,855,492（餘 1,807,804 B），皆 ≤ 96 MiB 觸控預算。**復現缺口（誠實）**：P1 報告由自建 `scratch/p1-driver.cjs` 產生（並行 pollRows 峰值與 verdict），現行 committed 工具與文件步驟尚不能單獨重現，故**保留 driver 與 `p1-readiness.cjs`**、不刪除；刪除僅限可重製暫存（server logs 8864 版、`p2-temp` 空目錄、ack 臨時檔）。**P2**：stage 1 expert 600s 完成、stage 2 三輪止損內 normal 完成，皆 sample-complete 非勝利（wave 4 未擊倒）；`result.json` 無 backend 明文欄位且無截圖，**黑畫面觀測缺口未補**（桌面 headless 僅 FPS／堆積欄位）。**P3**：獨立重核四份 180s 與 gate，無可復現 bug，程式零修改。**P4**：LAN 真機方案僅文件化、待玩家授權（bind／收緊／gate 設計／實跑），未執行。**服務所有權**：開工證據 8861–8863 已在聽（本輪曾重啟以套用 gate），依監工核對**保留** 8861（52260）／8862（15928）／8863（7004）與 8857／8858，僅停本輪新開且用途結束的 8864（59832）；8861–8863 的 201 B server log 因保留服務持有 handle 無法刪除（合計 603 B），其餘報告與原稿全數保留。未 commit／push／deploy、未擴 gate／bind、MSAA OFF／96 MiB／3 GB 全程維持。

  - **M6-NIGHT-DEVICE-READINESS P3–P4（2026-12-24；唯讀核對＋LAN 真機 DEV 驗收方案與未來測試契約，程式零修改）**：**P3 驗證**——引用 Grok `msg_e323248c398e`（唯讀審查）並獨立重核四份 180s verdict：四關皆 12/12 checks、peak hyakki-kyoto 餘 3,992 B／snow-temple 餘 25,772 B／spirit-ferry 餘 13,556 B／yomi 餘 1,807,804 B（皆 ≤ 100,663,296 B）、pollRows dupes 0／dropped 0（resets 28 為 epoch 計數、非缺口）、losses 0、heartbeat 180.3s／18 桶全覆蓋；五類帳本 cold／update 全關皆有、resize 共用一次尺寸重建 306,176 B、switch 僅生命期、reupload 僅淘汰後重建時出現（yomi 全程 0 evictions 故正確缺席）；預算驅逐（`world.mjs:1286` 超預算才 trim、`trimToReserve:1359`）為預期行為，未找到獨立可復現程式 bug，故**不改任何程式**。gate 獨立重核：私網 `http://192.168.50.107:8858/?dev=1&hd2d=v08`（含 `+perf=1`）`isSakuraLanHd=false` 但 `hd2dLabVersion=v08` 且用一般鍵 `yokai-hd2d-v08-sakura-pass-v1`——HD 會在私網無 `sakuraLan` 時載入，與「fail-closed 回 Canvas」不符，列為**開 LAN 前待收緊**（本切片僅記錄、未修）；`+sakuraLan=1` 才得隔離鍵 `yokai-hd2d-v08-sakura-pass-lan-v1`；S5–S8 私網 `dev+hd2d=v09..v12+perf=1` 皆 null、loopback 皆過且鍵隔離；目前 bind：8857 為 `0.0.0.0`/LAN/loopback，8858／8860／8861–8864 僅 `127.0.0.1`。**P4 LAN 真機 DEV 驗收方案（待授權，現行不得執行）**——優先序：① S1/S2 正式 HD（已可連）`http://<私網 IP>:8857/?v06Export=1&perf=1`，鍵 `yokai-delivery-v06-lan-export-v1`；② S4 `http://<私網 IP>:8857/?dev=1&hd2d=s4br&perf=1`，鍵 `yokai-hd2d-s4br-bamboo-maze-lan-v1`；③ S3 候選 `http://<私網 IP>:8858/?dev=1&hd2d=v08&sakuraLan=1&perf=1`（鍵 `...-lan-v1`，須先改 8858 為 LAN bind 且收緊無 `sakuraLan` 分支）；④ S5–S8 無 LAN gate，須另案設計 gate＋bind 後才得驗收（8861 `v09`／8862 `v10`／8863 `v11`／8864 `v12`，鍵沿用各 adapter）。共通契約：僅 `http:`、私網 IPv4 或 loopback、路徑 `/` 或 `/index.html`、無 hash、參數精確集合（`perf` 僅 exact `perf=1` 單次）、正式存檔鍵 `yokai-delivery-v1` 與 DEV/export/loopback 鍵全數隔離、MSAA 預設 OFF（僅 DEV `?msaa=1` 對照）、預算 96 MiB 觸控／160 MiB 桌機、面板按鈕 fail-closed（須遊玩中＋HD-2D 後端＋`generalStressStageAllowed` 自身關卡；iso/renderCase 僅 night-town＋LAN bamboo-maze）；報告必含 stage／埠／版本／URL／seed／preset 或策略／sustained 桶／heartbeat／pollRows 峰值與 dupes／dropped／resets／`glAttrs.samples`／sessionKey／backend／裝置（UA、viewport、dpr）／五類 `uploadReasons`／losses・releases／pageErrors・console・http／原始報告路徑與 wall 時間，缺欄位明列不回填；180s overrun（面板 preset、81 敵＋Boss、seed 543、driver `collectFrames=30` 僅桌面）與自然 600s（`autoplay.cjs`、sample-complete ≠ 勝利）分開判定；面板自動 POST `/__perf-report` 僅在 referer 帶 `perf=1` 時寫 `scratch/perf-reports/`，失敗（403／405／非 2xx）改人工下載、不阻塞測試；負例：錯埠、公網主機、https、hash、`perf=0`、重複／多餘參數、S3 缺 `sakuraLan`、S5–S8 私網皆須 fail-closed（Canvas 或拒絕）。**待授權提升**：玩家正式 gate 定案、S3–S8 iPad HD 實跑、8858／8861–8864 LAN bind、S3 無 `sakuraLan` 收緊、S5–S8 LAN gate 設計、S5 正式化試點；未授權不升格、不部署。**Gate**：前 2,569,927,454 bytes PASS；`git diff --check` exit 0；本切片僅改本文件。

  - **M6-AWAY-3H A3+A4（2026-12-24；A3 零渲染修改獨立重算，A4 獨佔 writer `tools/lab/hd2d-stress.cjs` 假綠／拆解修復，CLAIM `msg_118d7fbd4ad5`）**：**A3 重算四份 P1 180 秒原始報告**（`2026-12-23T20-10-12-403Z` hyakki…`20-33-21-869Z` yomi）——**window**（`stressTest.baseline.texture` 的 sustained 窗 Delta）evict／reupload／reupload bytes：S5 23／2／900,240、S6 0／0／0、S7 1／0／0、S8 0／0／0；**lifetime**（報告時 `hd.lastCounters` 累計，含 baseline 快照前的暖機）：S5 53／12／4,243,940、S6 24／1／100,724、S7 24／3／2,622,628、S8 0／0／0——口徑不同，S6／S7 lifetime＞window 非矛盾、不得混算。18 桶每桶只有 `uploadMeanBytes`（總量）＋`uploadByKindMean`，無 reason 分類、無逐桶計時淘汰，淘汰時點僅能由 window 的 `uploadReasons`／`evictionBytesByKindDelta` 歸因（S5 window 淘汰 bytes 合計 6,749,296、S7 單一 warm/fire_dragon_l5 3,145,728）。pollRows 峰值 S5 100,659,304（餘 3,992 B）／S6 100,637,524（25,772）／S7 100,649,740（13,556）／S8 舊跑 98,855,492（1,807,804），皆 ≤ 精確預算 100,663,296，貼頂與 trim-to-budget 一致，未見因果 bug、不需再加 fixture。A1 新 yomi 180 秒為獨立一跑（window 0／0／0、lifetime 31／1／100,724、peak 100,652,404 餘 10,892），不與舊 P1 S8 合併計算。**A4 修復**——純函式 `evaluateChecks`（可測）加嚴：實際 MSAA OFF（precheck 與最終 `samples===0 && msaaOff===true`）、精確預算 100,663,296（pollRows 與 lastCounters 兩處，寬報預算即 FAIL）、`dropped===0`、`losses===0`、`enemiesMax===81 && bossSeen`、連續 10 秒桶須全數有 rows（15 秒→2 桶、180 秒→18 桶，缺桶／跳號／空桶即 FAIL）、heartbeat 與全程差 ≤1 秒、`complete===true`；poller 於 `finally` 必停且逾時仍快照 verdict；`startPreview` 移入 try／finally、專案內唯一 `mkdtemp` 私有 TEMP、啟動前探測固定埠——已佔用即安全拒絕並明列前提（絕不殺 8861–8863 既有服務、絕不借用任意伺服器）；新增 `tests/hd2d-stress-verdict.test.cjs` 9 項負例（含埠探測）並納入 `test:current`。**活體驗證**（舊原稿全保留、新時間戳）：佔用埠 hyakki 8861 拒絕 exit 1（PID 52260 事後仍在聽）；yomi 15 秒 exit 0、19/19 checks、peak 100,642,556、heartbeat 15.15 秒、2,202 rows（`2026-12-24T01-50-35-263Z`）；yomi 180 秒 exit 0、19/19、peak 99,336,004、heartbeat 179.86 秒、18 桶、3,347 rows（`2026-12-24T01-55-49-994Z`）。**A2 註記（不重跑自然局）**：既有 A2 gate 僅對合法 loopback:8892（127.0.0.1／localhost 精確組合）有效，本票未加任何遊戲修正；不合法 LAN URL 依 CLI 與現行 server bind 維持排除（8857 LAN bind 不變、8858／8861–8864 僅 loopback），僅文件註記、不改公開行為。A2 先前 S1 600 秒 sample-complete 屬硬化前時長、S2 首跑 died 563.9 秒；最終硬化結果——S1 expert seed1201 died 576.73 秒 Lv30、62/62 centre samples，S2 normal seed1202 died 556.433 秒 Lv30、66/66 samples，皆 exit 1 自然死亡、無使用者輸入、無觀測取樣黑幀，目錄 `scratch/tool-lab-autoplay/away-a2r-s1-600-expert`、`away-a2r-s2-600-normal`。**CLI／入口現況**：`npm run lab:hd2d-stress -- --stage yomi --duration-ms 15000|180000`（固定埠須空閒，工具自啟停 loopback 預覽，細節見 `docs/README.md` 本機開發工具表）；真實既有 8857 入口不變——S1／S2 正式 HD（`?v06Export=1&perf=1`）與 S4（`?dev=1&hd2d=s4br&perf=1`）；S3（8858）與 S5–S8（8861–8864）仍 loopback-only，LAN／iPad 待玩家授權，不宣稱真 iPad、不開 LAN／公開 gate、未改玩法與渲染器、未 commit／push／deploy。**Gate**：前 2,575,038,663 bytes PASS；`asset_registry --check` PASS（1,982 files、163 aliases/copies）；`npm run test:current` 2,363 tests、2,362 PASS／0 FAIL／1 TODO exit 0；後 Gate 2,576,433,019 bytes PASS exit 0；`git diff --check` exit 0（僅既有 LF/CRLF 警告）。

  <a id="m6-s4-render-attribution-r1"></a>

  - **M6-S4-RENDER-ATTRIBUTION-R1（12/25，唯讀鑑識＋桌面 GPU 分桶，未施工，未部署）**　局部上傳候選維持 DEV OFF。無新無損候選。未改畫質、戰鬥、正式路徑或現役 8857／8858。桌面數字不外推 iPad。

    **局部上傳 iPad 原稿（未改寫）**　`scratch/perf-reports/2026-12-25T04-50-13-072Z-m6s4dirty-r1-iso-msaa0-optimized.json`，SHA256 `1c8432f92dd0c674346c2e7bb82a7b0372e356954af9d3dde8b172edc104f402`。Safari 1026×685 DPR2，backing 1762×1177，HD-2D，samples=0，revision `m6s4dirty-r1`，sequence baseline→bamboosub→baseline-final，各 45s，seed 543，overrun。三段皆 valid。比較：38.96／38.61／41.60 FPS，漂移 raw 6.776% ＞5%，`performanceCredible=false`。B 相對首基準 −0.35 FPS；兩端均值 40.28，B 低 1.67 FPS。不得宣判加速或減速。history 三段皆 81 敵＋Boss、fixtureGems 512。losses 0，reupload 0。峰值 100,440,000／85,886,696／85,141,224 B，皆 ≤96 MiB。B 窗 `bambooSub`：斬 129、筍 64、saved 55,815,960 B、errors 0、paint/submit/check 20/18/19 ms。上傳均值 55,895→22,892→51,386 B/幀（B 對首基準 −59.04%）。calls 136.70／138.87／135.06，submit p50 皆 3、p95 皆 4。world p50 12／13／13。outsideCallback p50 11／11／6。0–20s FPS 43.06／42.69／42.44，20–45s 35.81／35.43／41.56。三段都在 20s 附近掉速；末段 30s 後回到 44 FPS，漂移來自幀間等待而非 world。候選維持 OFF。不重跑此 A/B/A。

    **既有 iPad 分層（不重跑）**　S4 180s 原檔 `2026-12-25T03-55-55-812Z`：20–30s FPS 41.65→36.02，world 12.45→12.54，竹斬上傳 24,414→55,296 B/幀；50–60s world 才升到 15.24，當時 FPS 已在 35 附近。history 顯示 20s 附近玩家在東側巡邏點，但末段 A 在相近位置回到 44 FPS，鏡位不足以單獨定因。scenery v3 可信原檔 `scratch/2026-12-23T17-43-02-939Z` 漂移 −0.545%：基準 36.35／36.15、calls 139；關景物投影 37.52／37.50、calls 94／96；藏景 44.32／44.32、calls 51／50。關投影約 +1.2 FPS，藏景約 +8 FPS，但藏景同時拿掉 Lambert、投影與覆蓋，且改變畫面。12/24 同鈕漂移 −18.09% 排除。C1b／cull／V2／batch／alpha geometry 維持止損，不重做。

    **桌面真 GPU 聯合分桶**　Playwright 全攔截、不連現役埠。ANGLE RTX 4090 D3D11，觸控 1026×685 DPR2，backing 1762×1177，MSAA 0，預算 96 MiB，HD-2D，81 tagged＋512 玉，0 pageerror，0 loss。收據 `scratch/m6-s4-attr-r1-probe.json`。60s baseline：3,678 列，FPS 58.94（首桶 53.54 後鎖 60，不可比 iPad），world 8.5、prepare 1.61、submit 0.71 ms，calls 125.81，batches 34.02，陰影刷新 28.1%，onscreen/offscreen solid 35.13／85.02，spriteCoverage 5.372 屏，霧 3，上傳 57,682 B/幀，峰值 99,301,512 B。10s 桶內鏡頭掃過整條巡邏，calls 121–132、覆蓋 5.1–5.6、submit 0.65–0.82，未見單一鏡位或招式相位把 submit 拉開。8s 隔離（FPS 皆 ~60，只讀 calls／submit／world）：基準 calls 125.86；停陰影更新 95.67（刷新比 0）；藏透明 sprite 88.35、submit 0.37；關三層霧 123.64、mist 0；關景物投影 103.83、casters 137→0、visible scenery 仍 119；藏 scenery solid 70.30、visible 0、meshesHidden 120；還原 125.73。透明層主要吃 submit，Lambert 景物同時貢獻 calls 與投影。這些臂都改畫面或停更新，不是無損候選。

    **結論**　上傳下降已在 iPad 證實，FPS 不可信。20s 掉速早於 50s world 升高，且局部上傳未能阻止掉速。陰影、Lambert 景物、透明覆蓋、CPU submit、鏡位、招式相位都有觀測值，沒有一項同時具備「無損＋可逆＋iPad 可信收益」。不施工。正式路徑與 dirty-rect 預設仍關。未重跑 180s，未改程式，未 commit／push／deploy。

  <a id="m6-s2-wave2-r1"></a>

  - **M6-S2-WAVE2-R1（12/26，第二波雨港整體效能優化，本機全驗證通過，待 iPad 180s 實機驗收）**　第一波統一入口 iPad 180s 初驗結果：S1 54.76、S2 52.43、S3 59.50（+0.83%）、S4 53.73（+0.83%）。針對 S2 原檔 `scratch/perf-reports/2026-12-26T10-15-32-594Z-stress-overrun-msaa0-optimized.json`（SHA256 `2DDBA7F4826A5BD19AD18A85D10556185914E70839B050086D25B2096783D625`：52.43 FPS、衰退 −7.82%、末 10s 49.77 FPS、`prepareP95 18 ms`、淘汰 666／重傳 536 共 360.2 MB、Boss 重傳 187.15 MB／`port-wave` 113.10 MB／player 59.63 MB、`port-hazard` 動態更新 4.50 GB）執行三柱整合優化，不重做已止損的 `portsub` 路線、不改戰鬥判定與原美術：
    1. **第一柱：Boss 三招 GPU 靜態預焙直出＋結界深度修正（`js/renderer.js`、`js/game.js`）**：新增 `publishPortBossHazard(sink,h,elapsed,owner,beforePublish)`，依原圖 WeakMap 一次預焙 `tidalFan`（120° 扇面 `304×512`、30° 亮弧 `288×176` `blend:'lighter'`、預警框 `320×544`）、`rainVortex`（地面圓盤 `192×192`、雙倍水柱／水花 `256×256` `billboard:true`、世界比例 1:1 預警圈 `160×160` `tR=55`）與 `tide:telegraph`（沿用 `getTideBank`＋預焙 `624×64` 警戒線），於 `Pass.warning`（`depth=0`）直接送交 GPU；DEV `hazardAttribution==='on'`、`isoCase==='portsub'`、`c3a`、`bossMechanics` 與缺圖皆保原回退。同步修正 `game.js::drawSanctuaryCanopy` 在 `crowded` 時於 `pass.warning` 傳 `depth=0`（原誤傳 `sanctuary.y` 導致結界蓋過 `depth=0` Boss 預警）。
    2. **第二柱：`port-wave` 2×4 單格快取＋共用顯存淘汰優先級（`js/hd2d/world.mjs`）**：對 `1536×2048` 8 格 `port-wave` 圖集比照 `bossCell` 按 2×4 格獨立快取（每格 `768×512 ≈ 1.50 MiB`，同幀多浪互不覆蓋、常駐時 0 B/s 上傳、緊繃時僅釋放冷格，消除 12 MiB 整張淘汰雪崩）。重整共用 `trimToReserve`/`trimTextures`：`warm/*`／閒置 `preload`（`-2`）→ 過期動態畫布（`-1`）→ 逾 3s 冷 `port-wave`（`0`）→ 逾 6s 冷場景（`1`）→ 逾 20s 非當波 Boss／主角（`2`）→ 活躍 Boss（`3`）→ 活躍主角／常用技能（`4`），`trimTextures` 對 `player`/`boss` 保護窗延至 1,200 幀、`port-wave` 180 幀。
    3. **第三柱：雨港地形 Shader 嚴格零差精簡（`js/hd2d/world.mjs::terrainMaterial`）**：單次計算 `portD`，陸地跳海浪三角與海面／海霧，海域跳濕地與 `exp()`；實測 `d2<4.5` 截斷會引入 41 px（maxD 1），已移除以維持嚴格數學等價。
    4. **桌面 D3D11 真 GPU 驗證（工程驗證，不取代 iPad 180s 判定）**：
       - **地形 Shader 像素比對**：新舊 Shader 同場 512×512 實測 **`diffPx=0`、`maxD=0`、`glErr=0`**（0 errors）。
       - **三招直出 vs 舊 `port-hazard` 畫面比對**：5 態全數 `ok=true`、`allWarningDepth0=true`——`tidalFan-telegraph` IoU 90.6%（cov 1.08）、`tidalFan-active` 96.8%（1.03）、`rainVortex-telegraph` 94.1%（0.94）、`rainVortex-active` 94.1%（1.05）、`tide-telegraph` 98.2%（0.98）。
       - **雨港 22s 96 MiB overrun 實測（1,346 幀）**：`port-hazard` 更新 **0.000 MB**（三招首次冷上傳合計 2.08 MB）、`reuploadsDelta=0`（短期窗；結尾常駐 95.08 MB 仍近 96 MiB，長期零重傳以 iPad 180s 為準）、`port-wave` 8 格各 1.48–1.50 MB、`glErr=0`、`losses=0`、`ledgerMatch=true`、`calls=34`、`batches=25`、`bufKB=203.1`。
       - **跨關相容性（S1/S3/S4/S6/S8 overrun）**：五關全數 `within96=true`（44.64–63.64 MB）、`ledgerMatch=true`、0 淘汰、0 重傳、0 loss、0 GL err。
    5. **回歸與守門**：`tests/m6-port-isolation.test.cjs` 新增 Wave 2 接線守衛、`tests/hd2d-delivery-barrier.test.cjs` 保護窗斷言同步至 `<=1200`；`npm run test:current` **2,416 PASS／0 FAIL／1 既有 TODO**、`python -B tools/asset_registry.py --check` **1,982/163 PASS**、`git diff --check` exit 0、容量守門 PASS。未 commit/push/deploy。

  <a id="m6-unified-lan-dev-r1"></a>

  - **M6-UNIFIED-LAN-DEV-R1（12/26，統一 HD-2D LAN DEV 驗收入口＋單一權威 `STAGE_RENDER_PROFILES`，本機全驗證通過）**　玩家於第一波 iPad 初驗確認 S4 180s overrun **53.73 FPS（+0.83%）** 保住 R2，但原四關分散多埠且 S1–S3 壓測預設未統一，授權整合為單一 8857 伺服器 DEV 驗收網址 `http://192.168.50.107:8857/?dev=1&hd2d=lan&perf=1`（不加平行首頁或重複選關，可自然延伸至 S5–S8）。
    1. **單一權威關卡設定（`js/hd2d/contract.mjs`、`js/hd2d/runtime.mjs`）**：新增 `STAGE_RENDER_PROFILES` 與 `stageRenderProfile(stage)` 涵蓋 S1–S8，由 `runtime.mjs` 統一 `lan` 路徑與既有路徑共用。`runtime.mjs` 追蹤 `activeStage`，回首頁或跨關切換皆先 `stopShoreSound()`＋`release()`（完整 `world.dispose()`、清 `terrain`/`sheets`/`actorSheets`、重換 `worldCanvas`）再套用新關卡 profile，避免顯存累積或渲染狀態殘留。
    2. **精確閘門與隔離（`js/dev-mode.js`、`js/hd2d-entry.mjs`、`js/card-delivery-bridge.js`、`js/game.js`、`js/bamboo-art.js`、`js/assets.js`、`tools/serve-tilt.cjs`）**：`isHd2dLanDev(loc)` 僅接受 `http:`、port `8857`、loopback／私網 IPv4、精確 `dev=1&hd2d=lan[&perf=1]`，獨立存檔鍵 `yokai-hd2d-lan-dev-v1`（`:overworld.lastNode`、`:tutorial-v1` 與卡片鍵 `yokai-delivery-dev-cards-v1:hd2d-lan`），不觸碰正式 `yokai-delivery-v1`；`requestedStage=null` 停留既有首頁＋`#dev-stage-picker` 免解鎖直選任一關；同步接通 S2–S8 Boss 動作、S4 `formalHd`/`collectHd`、S3 `v08Sakura`/`refreshSakuraB3R2Art` 與 `serve-tilt.cjs` 單服 8857 供應 S3 資源。
    3. **統一 180s 極限壓測（`js/port-performance.js`）**：統一入口與既有 S1–S4 LAN 入口共用精簡面板主按鈕「`極限80怪+Boss（180秒）`」（固定 `overrun`、180,000 ms、18 桶、結界 A/B/A 收合進階），保留 S4 `s4br` 與 S5–S8 loopback `tools/lab/hd2d-stress.cjs` 契約不動。
    4. **玩家實操八關連切驗證（桌面 D3D11 Playwright，非 iPad FPS 宣稱）**：以單頁開 `/?dev=1&hd2d=lan&perf=1`，透過既有首頁 `#dev-stage-picker`→進關→`Escape`→返回主選單→放棄並回首頁，連續切換 S1→S2→S3→S4（含 81 敵＋Boss＋512 玉 overrun：calls 54、batches 25、solids 89、breaks `[8,0]`、buf 248.9 KB、tex 55.52 MB、mistLayers 0、`bamboo-r2`/`bamboo-lite`，保住 R2）→S5→S6→S7→S8→S1：0 pageerror／0 WebGL error／0 loss、`releases` 依序遞增 0→8、每次回首頁 `lastCounters=null`、S1 首末顯存均為 **5.07 MB（0.00 MB 累積）**、無 `portWet`/`sakuraVeil` 跨關殘留、9 步全 `within96=true`／`ledgerMatch=true`／`officialSavePresent=false`。
    5. **回歸與守門**：`tests/port-performance-diagnostics.test.cjs` 新增統一入口與 180s overrun 測試、`tests/hd2d-v08-b3.test.cjs` 保留 `v08Sakura` 契約並兼容 `isHd2dLanDev`；10 檔 `node --check`、`npm run test:current` **2,415 PASS／0 FAIL／1 既有 TODO**、`python -B tools/asset_registry.py --check` **1,982/163 PASS**、`git diff --check` exit 0、容量守門 PASS。未 commit/push/deploy。

  <a id="m6-shared-wave1-r1"></a>

  - **M6-SHARED-WAVE1-R1（12/26，第一波：八關共用無損管線＋靜態子框裁切＋`meshTexture` 修復，本機完成待真 iPad 驗收）**　依玩家授權將 S4 驗證通過之純無損基礎設施統一為八關共用預設，並補齊靜態子框裁切盲區（不改正式 WebP、不降畫質、不改戰鬥判定、保留 `sessionStorage.setItem('yokai.s4.renderer','reference')` 全關一鍵回退）。
    1. **共用無損管線（`js/hd2d/runtime.mjs`、`js/hd2d/world.mjs`）**：`runtime.mjs` 將 `layered=true` 設為八關共用預設，讓 S1–S8 統一啟用 `orderPasses`、`makeFrameLookup`、`makeDepthGroups`、`sceneryStripGeometry`（僅 `dw>0&&dh>0`）、畫外 `C1A_SHADOW_LAYER` 與 C2 無損微調；S4 核准專屬項（前景竹幹 `receiveShadow=false` 與背景竹群 `isInstancedGrove`）明確鎖定 `meta.stage==='bamboo-maze'`，不外推改動 S1 與 S5–S8 光影。
    2. **跨八關靜態子框裁切（`js/hd2d/contract.mjs`、`js/hd2d/world.mjs`）**：新增 `staticSubrectCropEligible(kind,box,staticSource,pixels,revision)`（不動既有 `spriteCropEligible`/`subrectCropEligible` 契約），讓帶固定子框（`sakuraSourceRect`、`stageFrame`、`FRAME_BOUNDS`）的靜態精靈走單張 `alphaWindow`（±1px 雙線性保護邊），避免 S3 27 棵高密度櫻樹落入細碎條帶導致動態實例暴增；`write()` 改為雙軸獨立防洩漏四邊形夾切，同時修補 `strips` 路徑原本寫死 `hazeArr[i]=0` 的 `sakuraSceneryKinds` 景深霧遺漏。
    3. **`meshTexture()` 既有缺陷修復（`js/hd2d/world.mjs`）**：`invalidateTextures()` 後重建地板貼圖時同步重設 `row.kind==='terrain'&&row.box?.u!=null` 的 `map.offset`/`map.repeat`，消除切換 `spriteOpt` 時的地板 gutter UV 偏移。
    4. **桌面 D3D11 真 GPU 跨八關驗證（本機驗證，不等於 iPad Safari FPS）**：
       - **正式靜態煙測**：`node tools/lab/hd2d-static-smoke.cjs` **6/6 PASS**（0 errors、0 missing；S1 桌機/分享/觸控、S2 公開 HD-2D、Canvas 與 blockedGL 備援全過）。
       - **全八關像素／帳本／回退驗證**（1026×685 DPR2、MSAA 0、96 MiB 預算；S1 採正式公開入口，S2–S8 採 overrun 81 含 Boss＋512 玉）：全八關 `layered=true`、`within96=true`、`ledgerMatch=true`、0 GL err、0 loss、`reference` 回退 `layered=false` 全 PASS；`restoreDiff` 除 S3 4 px（max 1）外全為 0 px。
       - **共用無損管線對照舊實心 (`pipelineDiff`)**：S1 **0 px**（Calls 30/39→28/36）、S2 5 px（max 1）、S3 **0 px**、S5 **0 px**（Calls 134/252→116/139，陰影幀 −113）、S6 **0 px**（96/146→92/109，−37）、S7 **0 px**（109/234→98/120，−114）、S8 1 px（max 2，86/175→81/100，−75），畫外斷批全歸零。
       - **子框裁切顯存與邊緣審計**：單幀常駐 VRAM 省 S3 **−4.33 MB**（命中全部 4 櫻林＋古櫻＋3 山道景物＋敵人）、S5 −1.71、S2 −1.16、S4 −1.11、S8 −0.52、S6 −0.46、S7 −0.45 MB。邊緣 vs 平坦區拆解證實局部像素差僅限高對比透明邊緣之亞像素雙線性取樣：**S3 平坦內區 `flatGt16=0`**（`maxFlatD=13`、`flatGt8=12` 僅佔 0.0006%，全屏均值 0.237/255，`gt16Pct=0.0297%` 全在高對比邊緣）、**S4 平坦內區 `flatGt8=0`/`flatGt16=0`**（`maxFlatD=4`，全屏均值 0.053/255，`gt16Pct=0.0049%` 全在邊緣），可見美術無移位或破損。
       - **S4 對已驗收 R2（53.74 FPS）零退化確認**：同場景 40 幀 A/B/A（`r2A` vs `w1B` vs `r2A2`）：`prepare` 0.7/0.8/0.7 ms、`submit` 0.4/0.4/0.4 ms、`bufKB` 250.9/250.9/250.9、`calls` 60、`batches` 32、`texMB` 32.34→**31.22**→32.34。
    5. **回歸與守門**：`tests/m5-52-sprite-crop.test.cjs` 新增 2 項跨關契約守衛；`npm run test:current` **2,413 PASS／0 FAIL／1 既有 TODO**、`python -B tools/asset_registry.py --check` **1,982/163 PASS**、`git diff --check` exit 0、容量守門 PASS，並啟動既有原生預覽服務 `0.0.0.0:8857`／`0.0.0.0:8858`（SHA256 吻合）待真 iPad 驗收。未 commit/push/deploy。

  <a id="m6-s4-grove-strips-r1"></a>

  - **M6-S4-GROVE-STRIPS-R1（12/26，方案 B＋A＋C，待真 iPad 驗收）**　目標解決 iPad S4（44.24 FPS，60s 後跳階 40.21 FPS，`resolution-75` +8.01 FPS 證實為 GPU 片元／填充率瓶頸）與 S3（56.00 FPS）差距。所有改動限定在既有 8857 S4 `layered && msaaOff` 路徑（`sessionStorage.setItem('yokai.s4.renderer','reference')` 重載即完整回退，零新增面板按鈕、不改正式 WebP 與玩法）。
    1. **方案 B（條帶幾何與畫外不中斷）**：`js/hd2d/contract.mjs::sceneryStripQuads(rgba,w,h,48,16)` 以 CPU 掃描 `alpha>0`＋±1px 雙線性保護邊，切出不重疊水平條帶四邊形（覆蓋 <85% 才啟用），快取為共用 `BufferGeometry` 供前景竹景與擴充後依 `(geometry,map)` 分組的 `makeDepthGroups` 共用，同時套用已驗證零差的畫外 `C1A_SHADOW_LAYER` 與 C2（`c2HazeAfter`/`c2ProtectFlat`/`FrontSide`+`shadowSide=DoubleSide`）。D3D11 同幀實測方案 B 對原版 **0 px 差（`maxDelta=0`）**，calls 89→71、offscreenBatchBreaks 11→0。
    2. **方案 A（背景竹群 8 槽 Instanced 條帶批次）**：`row.background===true` 且非 `localFade` 的背景竹群直接併入既有 `spriteMaterial` 8 槽實例批次（新增 `groveMul`/`groveAdd` 實例屬性與 `alpha<0.12` 裁切），`writeGrove` 逐條帶計算 `sun + sky + active PointLights`（固定法線 `(0,0.6,0.8)`）與 `sceneDepthCue`/`bamboo-lite` 淡青景深及玩家／Boss 保護圈，畫外直接跳過且不再建立 `THREE.Mesh`。無影純著色對照原 Lambert：全屏平均差 **0.132/255**、**0 px > 32**（`gt4Pct 0.21%`）。
    3. **方案 C（前景竹幹關 `receiveShadow`）**：僅前景 `scenery` 關閉 `receiveShadow`（地板、6 棟建築收影與前景竹幹對地面投影皆完整保留）；D3D11 實測較 B+A 全屏均值差 **0.065/255（0% > 16，maxD 10）**，GPU 均值再降 −17.8%。
    4. **本機驗證（非 iPad FPS 宣稱）**：離線 Playwright D3D11 新局（1026×685 DPR2、81 含 Boss＋512 玉、MSAA 0、96 MiB 預算）`layered=true` 對照 `reference`：calls **90→58**（無影）／**99→65**（含影）、獨立 Lambert scenery calls **39→15（−61.5%）**、solids **137→89**、offscreenBatchBreaks **12→0**、glErr/losses/reuploads/evictions 皆 0、帳本不變量 `ΣresidentKinds+mist+floor=textureBytes` 差 **0**（80,000,652 B）。新增 2 項單元測試於 `tests/hd2d-s4br-bamboo.test.cjs`；`node --check`、`npm run test:current` **2,411 PASS／0 FAIL／1 TODO**、`tools/asset_registry.py --check` **1,982/163 PASS**、`git diff --check`、容量守門與 8857/8858 服務 SHA（`contract.mjs` `77075150e939`、`world.mjs` `81784fc27b45`）全 PASS。未 commit/push/deploy。
    5. **R1 真機 iPad 驗收通過（12/26，玩家目視核准畫面）**：原件 `scratch/perf-reports/2026-12-26T01-21-53-620Z-stress-overrun-msaa0-optimized.json`（332,513 B，SHA256 `5EA09BA507BC92C8D8A62358FA7C8917D4EC251C43E524C8BE846BC683691163`），`complete=true`、`valid=true`、iPad Safari 27.3、1026×685 DPR2、1762×1177、MSAA 0、81 含 Boss＋512 玉、96 MiB、0 loss/fallback。180s 主窗 **hdFps 51.28**（對照舊版 44.24，**+7.04 FPS**）、尾 600 幀 **50.54 FPS**、首→末 10s **50.60→50.53（衰退 −0.14%）**、18 桶 `outsideCallback` p50 全程鎖定 **5 ms**（60s 跳階 10 ms 消除）、`callsMean 62.97`、`batchesMean 30.25`、`hdWorldMeanMs 11.04`、`submitP95 2 ms`、`shadowRefreshRate 21.8–27.6%`、`resolution-75` 增益縮回 +1.50 FPS（同 S3）、主窗重傳 0／驅逐 21、帳本不變量 MATCH（87,878,080 B）。主窗後 `player-full` 隔離臂為強制全解析主角撞 96 MiB 上限所致，非正式 `playerHalfRes` 路徑現象。
    6. **R2 路線 1（12/26，零畫質犧牲 CPU／Buffer 瘦身，真機 iPad 驗收大過關）**：針對 R1 `bufferMeanBytes 323 KB` 與 `prepareP95 7 ms` 瘦身，不動美術。(a) `spriteMaterial` 改雙材質共用 `maps`，`groveMul`/`groveAdd` 與 `groveMaterial` 僅在實際含背景竹批次延遲建立與上傳（23/29 批、1,295 實例維持純 `v05c-sprites-8`，零 24B/實例浪費與零分支）；(b) 背景竹實例條帶改 `sceneryGroveStripsFor(128,32)`（5–6 條/棵、實例 −68%，前景靜態幾何維持 `48,16`），新開竹群批容量保底 64；(c) `write`/`placeSprite`/`depthProtection`/`lightAtInner`/`flushInner` 消除每幀閉包、暫存陣列、`Math.hypot`、`angle=0` 三角函式與 range 配置，`putSolid` 跳過畫外陰影層 solid 之主視域 uniform 更新。本機 D3D11 新局驗證：`bufferBytes 230,700 B`、calls 58/69、batches 29（23 plain／6 grove）、`prepareMed 0.7 ms`、`submitMed 0.4 ms`、aaDiff/glErr/reuploads/evictions 皆 0、帳本 MATCH（81,617,180 B）。回歸 **2,411 PASS／0 FAIL／1 TODO**、清冊 1,982/163、`git diff --check`、容量守門與 8857/8858 服務 SHA（`contract.mjs` `78e2a208caae`、`world.mjs` `238d9f40afc2`）全 PASS。**真機 iPad 複驗**：原件 `scratch/perf-reports/2026-12-26T04-10-07-379Z-stress-overrun-msaa0-optimized.json`（316,849 B，SHA256 `671335B05C910A46111D0A43D28355C16AE0FBC379B21F6646D0642D28CF56EE`），`complete=true`、`valid=true`、iPad Safari 27.3、1026×685 DPR2、1762×1177、MSAA 0、81 含 Boss＋512 玉、96 MiB、0 loss/fallback。180s 主窗 **hdFps 53.74**（對舊版 44.24 **+9.50 FPS**、對 R1 **+2.46 FPS**）、尾 600 幀 **52.67 FPS**（追平 S3 52.53）、首→末 10s **53.53→52.42（衰退 −2.07%，18 桶全落於 52.42–54.76）**、妖刀 Lv1 **56.69 FPS**（高於 S3 55.59）；18 桶 `callback` p50 全面降至 **13 ms**（history p50 均 12.78 ms，低於 S3 12.86）、`prepare` **5/6 ms**、`outside` 鎖定 **5 ms**、`hdWorldMeanMs 10.41`（p95 11）、`p95IntervalMs 26`、`callsMean 62.04`、`batchesMean 29.39`、`bufferMeanBytes 238,305 B`（低於 S3 247,423 B）、主窗重傳 0／驅逐 22、帳本不變量 MATCH（89,339,404 B）。隔離尾基準 `53.57→53.85` 穩定。未 commit/push/deploy。

  <a id="m6-s4-night-ledger-r1"></a>

  - **M6-S4-NIGHT-LEDGER-R1（12/26 夜間，writer GLM-5.3-Flash RELEASE）**　iPad 新版（layered）基準判定：`scratch/perf-reports/2026-12-25T16-58-48-654Z-stress-overrun-msaa0-optimized.json`（SHA256 `968C70200F6F292773623B3A522391A8C506A6ED65317FD2702560D0AC1EF7C8`）44.24 FPS、首末 47.36→40.21、calls 94.34、world 11.11ms、callback p50 恆 14ms 而 outside p50 6→10ms、resident 96–99MB 貼頂 96 MiB——與 FRAME-WAIT-R1 一致，衰退仍無可施工單一成本；S4 FPS 候選依 R2/R3/ATTRIBUTION 止損，本輪不重做。**本切片**：`world.mjs` 貼圖帳本新增 `residentKinds`（逐 kind 常駐 bytes/count；create/discard/re-kind/invalidateTextures 同步維護），`mistTextureBytes`/`floorBytes` 改無條件匯出，`port-performance.js::copyCounters` 深拷貝隨報告上傳；無新按鈕、無畫面／玩法變更、正式路徑零行為差。**驗證**：yomi 15s 煙測 valid；yomi 180s `2026-12-25T18-13-05-772Z-hd2d-stress-yomi-180000ms-msaa0-optimized.json` valid/complete、peak 100,647,492（餘 15,804 B）、dupes/dropped/losses 0、33 evictions／5 reuploads（3.96MB）、帳本不變量 ΣresidentKinds+mistTextureBytes+floorBytes=textureBytes 真；S8 常駐前段 terrain 13.8MB／player 12.0MB／thunder 7.7MB／scenery 6.9MB 皆已 alpha 裁切且為關卡必需；boss 生命期 1.13GB 上傳為 overrun fixture 固定第二王（`frame()` null）既有契約現象，非回歸。**風險結論**：S8 本機峰值距上限僅 15.8KB；S5–S7 本機複測被既有保留服務 8861–8863 佔埠阻擋（未重啟、未擴 gate），真機風險仍未量測；現有數據內無可證的無損常駐縮減，不施工。回歸 2,406 PASS／0 FAIL／1 既有 TODO、聚焦 93/93、清冊 1,982/163 PASS、容量 2,572,838,431/3GB PASS、diff-check exit 0、8857/8858 服務 SHA 10/10（唯讀）、8864 已停無監聽。junk 空檔 `0` 已刪（60→59 dirty）。HEAD 58e236c、未 commit/push/deploy。

    **接力複驗（12/26，writer Muse Glimmer 1.5 30B，GLM `done` 後接任唯一 writer）**　8861–8864 埠已全空（8857/8858 未動），以 `tools/lab/hd2d-stress.cjs` 自有 loopback 埠跑 S5–S7 各 15s overrun（seed 543、MSAA OFF、預算精確 100,663,296 B）：kyoto `18-24-45-804Z` peak 100,540,728（餘 122,568 B）、snow `18-29-01-978Z` peak 100,657,396（**僅餘 5,900 B**）、ferry `18-32-47-603Z` peak 99,566,316（餘 1,096,980 B），三關 valid/complete/pass、dupes/dropped/losses 皆 0。四份報告（含 yomi 180s）`lastCounters` 不變量 ΣresidentKinds+mistTextureBytes+floorBytes=textureBytes 全 MATCH（71,602,220／67,156,100／65,541,308／69,136,148）。審查確認維護點齊全（唯一 `textures.delete` 在 `discardTexture`、建立/re-kind/invalidate 同步），大宗 terrain/player/thunder/scenery 皆已裁切且必需——**無可證無損常駐縮減，仍不施工**；snow 峰值僅餘 5.9KB 為真機風險，待玩家 8862 長測。新增 `tests/m6-s4-night-ledger.test.cjs`（3 項結構守衛，鎖定單一路徑）並納入 `currentExact`；不保留固定數字快照自證測試。回歸 2,410 PASS／0 FAIL／1 既有 TODO、清冊 1,982/163 PASS、容量 2,573,477,730/3GB PASS、diff-check exit 0、8861–8864 皆已停。未 commit/push/deploy。

  <a id="m6-s4-collect-hotpath-r1"></a>

  - **M6-S4-COLLECT-HOTPATH-R1（2026-12-26）**　**R3 裝置 NO-GO，停止該診斷**。原件 `scratch/perf-reports/2026-12-25T16-00-41-673Z-stress-overrun-msaa0-optimized.json`，544,878 B，SHA256 `BC23D0C9398E19BB530584E6473163EAC721235A719158BC82C3B8CBD4C1F898`。complete 與 criticalPath.valid 真，6,911 幀、6,909 HD 列、170 issued/deleted、lost/dropped/failures 皆 0。主窗約 38.39 FPS，首末桶 42.57 → 36.66（−13.88%）。依 180 秒原始和與計數獨立重算 46 項，唯一越線為關閉組 interval-late/early +9.05379578%。calibration.accepted 及 stressTest.valid 假，s4-critical-control。保留全件，不挑窗、不重測、不用拒收列推導任何 CPU 或 GPU 因果。R3 本機 GO 僅限原校準。

    **獨立來源及事前門檻**　僅從 publishBambooProp → propLayout → formalHd 與 backgroundForChunk → forestActive 的實際重複解析出發。離線攔截私網 8857 原網址，使用 withFixture 真遊戲迴圈、DPR2、1762×1177、seed 543、81 含 Boss、512 玉、原戰鬥、關飄霧、MSAA 0、96 MiB。先 360 幀進場，360 幀計數與估上限。以同數空計時對照；若平均每幀重複判斷 <0.30 ms 就停。通過才評估同步收集期間共用一次 formalHd，離開即還原，禁跨幀或改權限判定。先驗 URL、模式、重開、原序輸出與完整像素／戰鬥。正式量測另開隔離 fixture，暖 1,200 幀，A/B/A 各重設相同始態，進場 360 幀，連續量 720 幀。A2/A1 的平均 callback、World、rAF 間隔漂移各 ≤5%，B 相對兩 A 均值 callback 和 World 都至少省 0.30 ms，且 rAF 不惡化超過 5% 才保留。失配、畫面或戰鬥差異、超預算或任何門檻失敗即移除，不重跑。僅本機工程篩選，無裝置 FPS 換算。

    **完成（12/26，writer RELEASE）**　玩家追加授權完整架構後，保留上述門檻與全部歷史結果，將優化整合到同一套 HD-2D 世界。**本機工程 GO，iPad 51+、低點 46–47 與長局穩定未驗收**。同網段 8857 `/?dev=1&hd2d=s4br` 直接玩第四關，可選原 `&perf=1`，不開探針、不加按鈕。只在既有 S4 LAN 隔離入口且 MSAA 0 使用分層路徑，公開入口未升格。原繪製路徑保留，同頁籤 `sessionStorage.setItem('yokai.s4.renderer','reference')` 後重載可回退分層提交，移除該鍵後重載恢復。兩者共用已驗證的收集優化。讀不到 storage 保守回原繪製。可從 `HD2D_V04R.summary().lastCounters.layered` 區分。

    1. **收集與更新**　360 幀，每幀 111–124 件竹景，25 塊背景全命中仍重解 LAN，formalHd 平均 223.73 次，扣空計時約 1.012 ms。BAMBOO_ART.collectHd 只在同步收集內共用結果，finally 清除，模式仍即時讀取。角色陰影模式每次收集只取一次，版本檢查縮至原條件真正需要的雨港 Boss。真迴圈 A/B/A 各 720 幀，callback 6.334／5.162／6.442 ms、World 4.490／3.761／4.552，兩 A 漂移 +1.71%／+1.38%，rAF 0%，通過。無新正式 gate。
    2. **逐層建置**　離線 withFixture 攔截私網原網址，固定 25 ms 模擬步、相同 seed／巡邏／81 含 Boss／512 玉，保留完整更新與發布，在提交端依序加層再反向量一次，每層進場 44 幀量 96 幀。地表 → 竹林／屋／燈 → 完整光影 → 角色與 Boss → 玉和陰影 → 全特效，prepare 均值依序 0.072／0.244／0.218／0.361／0.980／1.466 ms。地表到竹景 GPU 均值約 0.27 → 2.30 ms，正反向有變動，無法單獨歸因。S3 和 S4 已共用 sprite 骨架。保留 S4 Lambert、透明、遮擋、順序、bamboo-lite、距離霧、全部竹林和原戰鬥。未借用降密度、八槽主畫面合批、剔除或改陰影刷新策略。
    3. **分層提交**　依現有七個 pass 分流，僅深度倒退的流需排序，平手沿用 order。每幀約 1,790 次貼圖查詢有約 1,720 次命中。以來源身分配對當幀 revision、kind、phase 和 UV，驗證在庫貼圖，重用首格，不累積歷史版本。仍由原 textureInner 負責配置、上傳與預算。僅日光深度圖刷新時，依原光源視錐及相同貼圖共用 makeBatch／flushBatch，以 CPU 原精度計算光源觀察矩陣後才上傳。滿 128 件的剩餘物件及非相容材質沿原路。主畫面合成完全保序，無新增貼圖。finally 還原投影及材質引用，dispose 釋放實例。靈玉、特效、妖毬拖尾維持原發布及節奏。
    4. **保真與限制**　同頁及跨頁重開 A/A 受配送結界、鏡頭等不同輸入影響，不能比較整局像素。首次在載入前暫停迴圈逾時，改正常載入，固定步長的 146 幀玩家／怪／Boss／敵彈／玉狀態相同。逐件原、新決策 53,808／19,680／19,035 次（竹景／陰影模式／追擊）無差異。強制多次重畫曾有 1–8 px 差，A/A 也出現差異，未據此驗收。固定當幀原生陰影後，重新發布竹景的 8 個世界畫面 0 px 差。分層版另驗 10 個 1762×1177 世界畫面，A/A、B 重刷、B 命中、還原 A 均 0 px 差，順序、實例數、批數和 shadowKey 相同，去影負控差 598,081–686,858 px。不代表逐局 HUD 像素、手感或 Safari 驗收。
    5. **整合量測**　RTX 4090 Chromium D3D11，暖 480 幀，原流程與完整候選交錯六組、反轉先後，各段進場 10 幀取 150 幀，共 1,800 幀。每組 callback 均下降，均值 6.316 → 4.418 ms（−30.1%），P95 8.5 → 6.0。World 4.425 → 3.106，其中 publish 2.383 → 1.410、prepare 1.331 → 1.019、submit 0.704 → 0.671。calls 119.44 → 93.22，刷新幀 202.45 → 100.68。原流程後／前半 callback −4.19%、World −4.45%。兩者 rAF 均約 16.667 ms。GPU 稀疏樣本均值 2.584 → 2.289 ms，但早期原型曾 2.731 → 2.878，無穩定加速結論。貼圖峰值 97,563,416 B，loss／release 皆 0。數據含前述收集收益，不相加。唯一壓縮收據 `scratch/perf-reports/m6-s4-collect-hotpath-r1-local.json.gz`，65,831 B，SHA256 `ebdb06755e6506561ba369cdbf0bf7b7c88207061f02a9e19a7809648098c8a7`，含獨立收集三窗與整合十二窗。
    6. **收尾**　一般入口實際進關與重開、分層及回退已本機驗證。初次回退腳本未寫入 storage，改在初始化直接寫鍵後確認 layered=false。整合量測後首輪全回歸 1 fail（C1a 限制 world 直接建立實例網格），改用既有批次工具，未改斷言。上述 10 畫面是修正後複驗，未重測效能。node --check、聚焦 103/103、npm run test:current 2,406 pass／0 fail／1 既有 TODO、asset_registry.py --check 1,982／163（19 歷史忽略）、git diff --check 通過。兩站 8857／8858 HTTP 200 且 SHA256 10/10，bamboo-art／game／runtime／world／port-performance 前綴 7a5e01b562c1／5fc360d7d447／44e70a5a4f0c／e648ae358b80／3ed1c27aa871。已清本輪暫存。容量 2,570,636,853 → 2,570,717,569 B，HEAD 58e236c、60 dirty，未發布。

  <a id="m6-s4-critical-path-r3"></a>

  - **M6-S4-CRITICAL-PATH-R3（2026-12-25，單次預註冊）**　R2 功能 GO、效能 NO-GO 不變。離線 withFixture 真遊戲迴圈，沿用 R2 的裝置設定及探針，固定 seed 543、四點巡邏、81 含 Boss、512 玉、技能、雙 backing 1762×1177、MSAA 0、96 MiB、S4 飄霧關。初始重開後一次暖機 36s，最後三個連續 6s 窗的 rAF 間隔、callback、World 各均值按後／前兩兩比較，任一偏離 ±5% 或證據缺失即 NO-GO，不延長、不另暖。

    通過才取 A、C 關與 B 開的六排列 ACB／CBA／BAC／BCA／CAB／ABC。每窗用 restartV1Overrun 核對相同 roster、玩家、起始時鐘、路線與設定。固定 6s 進場後取 6s，以 rAF 原生時間歸窗，區間左閉右開，對應該幀 callback 和至下個 rAF 的間隔。保留暖機、進場、所有窗與配對原列。每組及整體 C/A、B/兩關均值，另檢查前後半關閉基準，rAF 間隔和 callback 均採 ±5% 硬線。不得丟窗、重跑或以 RTX 替代 iPad。缺配對、負載偏離、失焦、context loss、未正常釋放或無可用 fence 訊號也拒收。

    **結案（writer RELEASE）**　僅 R3 本機校準 GO。R2 的 −5.8472% 拒收維持，無法回推當時漂移原因。一次暖機，最後三窗各 360 對，callback 10.5208／10.6300／10.3889 ms，World 8.3689／8.4631／8.2825 ms，rAF 約 16.667 ms。兩兩差最大絕對值依序 2.2682%、2.1335%、0.0017%。18 窗全數保留，無重試。run 3–21 含暖機，逐次重設核對同一 roster、起點、路線與負載，無失焦、loss、release 或 Canvas 增量。

    | callback 相對差 | ACB | CBA | BAC | BCA | CAB | ABC | 全部 |
    |---|---:|---:|---:|---:|---:|---:|---:|
    | C/A % | +1.4143 | +1.0790 | −0.7436 | +2.7199 | +4.6978 | −4.3818 | +0.7563 |
    | B/兩關均值 % | +3.3152 | −0.9075 | +2.1816 | +1.7476 | +3.3237 | +1.2817 | +1.8257 |

    關閉組後半／前半 callback −0.8791%，正式窗 rAF 差均在 ±0.003% 內。RTX 4090／Chromium D3D11 約 60 FPS。A／C／B 的 callback 均值 10.545／10.625／10.778 ms，World 8.448／8.480／8.623 ms。174/174 逐幀配對及釋放，124 signaled、50 pending。pending 與 signaled 的 callback 13.17／10.02 ms，診斷末到下次入口 3.14／6.73 ms，兩組 rAF 都約 16.66 ms。留給 GPU 完成的時間不同，fence 只能指示查詢時是否完成。

    **定位限制**　174 筆 World 開始到 prepare 前均值 6.661 ms，含相機、收集、發布等。prepare 內 sort 0.192、hint 0.053、traversal 1.082 ms，另有 submit 0.697 ms。關閉組刷新／不刷新陰影 1,139／3,185 幀，calls 203.00／90.53，submit 0.789／0.646 ms，World 8.452／8.469 ms。不可把含括區段重加，或從 calls 推導可省的毫秒。未找到足以支持直接修改的單一成本。iPad 42.16 → 51 FPS 尚差約 4.11 ms/幀，5% 衰退也未驗收。沒有新增效能候選。

    **一次實機契約（校準後加入，尚未跑 iPad）**　同網段用 8857 `/?dev=1&hd2d=s4br&perf=1`，第四關 HD-2D 遊玩中保留原設定（飄霧關、MSAA 0、原解析度、optimized、detail 關）。「S4 主窗關鍵路徑探針」按一次確認「開（同局交錯對照）」，再按一次「極限80怪+Boss（180秒）」。不切頁、不另按 A/B/A。120 幀暖機、180s 主窗後仍有隔離與 Lv1，等顯示已自動匯回 PC。沿用 `scratch/perf-reports/<時間>-stress-overrun-msaa0-optimized.json`。匯回失敗才按「下載診斷 JSON」保留同一次結果。拒收也會匯出，舊同名標籤須以 `stressTest.criticalPath.calibration` 辨別。

    以 callback entry 相對起點每秒歸窗，`ACBCBABACBCACABABC` 重複十輪。A/C 共用排程及 timing 對照，不建探針列或 fence。B 沿用每 9–15 幀稀疏抽樣，末 100 ms 禁發新 fence。只有一個 outstanding，次幀 clientWaitSync(…,0,0) 後釋放。跨秒拒收，停止清理，context loss 記 lost。無支援為 null 並拒收。每秒保留 [配對數, rAF 間隔總和, callback 總和] 及 hits。每 18s 和整體的 C/A、B/兩關均值，再加關閉組前後半，兩個指標共 46 項。恰 ±5% 通過，任一超線、缺秒、每秒少於 3 對、B 秒無樣本、配對或 fence 不完整即拒收。共同排程成本、自然場景演進和新時間戳的裝置干擾尚未獨立排除。

    **實機判別預註冊**　只收完整原負載及全部 18 桶，`stressTest.complete`、`stressTest.valid`、`criticalPath.valid`、`criticalPath.calibration.accepted` 必須全真。任何失敗保留原件和 reasons，NO-GO，不抽掉壞窗、不重試。全過才按 B 列分解 collectStart → gemsStart → gemsEnd → actorsStart → actorsEnd → collectEnd 及其前後、prepare 各子段、submit、HUD、診斷和下一入口。這些是程式區間，並非純物件或 GPU 計時。依 entry 先後，將 nextRaf−raf ≥25 ms 的幀配至同一輪、同投影格、同陰影刷新、同有無上傳、同百位物件量區間的最近 <25 ms 幀，同距取較早、不重用。列出未配對數、各段差的中位數和 P95。至少 30 對、涵蓋至少三輪，僅當單一非重疊 CPU 區段的差中位數 ≥2 ms 且至少三輪同方向，才查該段等價修改。pending 另按 submitEnd 到 nextEntry 的可用時間分層。僅有等待或配對不足就停，不據此推斷 GPU 根因。

    **收據**　預註冊時實驗文件 SHA256 `635949b44845350d2143eeb23644b9afa74f5d68968ca997304a27ecea1eeb7e`。Node 記憶體腳本經 `tools/lab/s4-ordered-gpu.cjs` 的 withFixture 使用真實迴圈。唯一原件 `scratch/perf-reports/m6-s4-critical-path-r3-local.json.gz`，546,736 B，SHA256 `f0d028900d8c48faa26ff23f4482cc37fe26e08f16b92e61db11543a06d28a6d`。Python 解壓獨立核對 19 records、15,127 列、6,485 正式間隔、18 contrasts，無錯配。校準後另以離線實際面板短驗，前六秒取樣 0/0/4/0/4/0，釋放 8/8，提前中斷如期拒收。完整 180s 交錯和匯出以模擬時鐘測試，未做完整實機匯回。

    `node --check` 三個改動 JS 與兩測試、`node --test tests/m6-s4-v1.test.cjs tests/port-performance-diagnostics.test.cjs` 57/57、`npm run test:current` 2,403 通過、0 失敗、1 既有 TODO、`python -B tools/asset_registry.py --check` 1,982 檔／163 aliases，19 歷史忽略、`git diff --check` 均 exit 0。8857/8858 HTTP 200 且四檔 SHA256 8/8 相符，依 game、runtime、world、port-performance 順序前綴 e1250af84cef／a7916f02d3ad／d20ee7f8e334／3ed1c27aa871。已清本輪暫存。容量守門 2,570,338,020 → 2,570,900,169 B。HEAD 58e236c，60 dirty，未發布。

  <a id="m6-s4-critical-path-r2"></a>

  - **M6-S4-CRITICAL-PATH-R2（2026-12-25，writer RELEASE）**　DEV 探針功能 GO，效能判讀 **NO-GO**。關／關 callback 基準漂移 −5.8472%，超過 5% 硬線。保留預設關閉的診斷，不據此推論 iPad 瓶頸，不派測、不新增優化候選。第四關世界飄霧仍預設關閉，距離霧、原美術／玩法、妖毬拖尾、解析度、其他關及 MSAA 設定不變。未部署。

    **入口及範圍**　僅既有 8857 `/?dev=1&hd2d=s4br&perf=1` 隔離入口。進第四關 HD play，面板「S4 主窗關鍵路徑探針」預設關，再按可切回關。開時由「極限80怪+Boss（180秒）」原主窗取樣，120 幀暖機後開始，隔離與 Lv1 前關閉。要求三層世界飄霧關閉、MSAA 0、resolution 1、無 detail、無其他候選、96 MiB 及原負載。V1 三局 A/B/A 不啟用。沿用原 JSON 的 `stressTest.criticalPath` 和原上傳標籤。停止、中斷、後端或條件偏離、時間缺口、漏桶、錯配均拒收。valid 只代表取樣契約，效能採信仍須獨立對照。

    **讀值**　`createCriticalPath` 每次從第 5 幀起，獨立固定序列間隔 9–15 幀，不取遊戲亂數。只在抽中幀配置數值列，最多 2,048 筆、180s，不留圖片、場景引用或物件清單。以 run、seq、presentation tick、worldFrame 和 rAF 時戳識別，窗後線性核對 HD now／wallAt、下一列 dt、投影格及提交計數。以 entry 相對 startAt 做 18 桶。raf、nextRaf 是瀏覽器時間戳，其餘時點同用 performance.now()。callbackEnd−entry 為原 callback，diagnosticEnd−callbackEnd 是回呼末診斷，nextEntry−diagnosticEnd 是剩餘間隔（仍含排程、合成等）。World 包含 prepare，依 prepareStart → sortStart → sortEnd → hintEnd → traversalEnd → ready 分段，再到 submitEnd、worldEnd、hudEnd。包含關係不重加。camX/Y 為遊戲鏡頭，x/z、width/height 為實際投影，tileX/Z 為原生 256 格。passes 依 floor／decal／warning／shadow／gem／actor／air 計提交列，另記主視域 solid 數、正 alpha 且視域相交的 sprite 數、portrait、instances、calls、批次、陰影刷新及貼圖／上傳量。視域相交不保證逐像素可見。

    **佇列訊號**　按 [WebGL2 fenceSync](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/fenceSync) 與 [clientWaitSync](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/clientWaitSync) 契約及實際能力檢查。提交後至多一個 sync，下一 rAF 入口只查一次 `clientWaitSync(sync,0,0)`，即釋放，不強制 flush、不回讀、不輪詢。pending 表示查詢時尚未得到完成訊號，signaled 表示已完成，均不能換算 GPU ms 或判定 compositor 狀態。不支援／建立失敗／WAIT_FAILED／例外留 null，失敗停發。中斷、切背景、重開、dispose 釋放待查項，context 遺失則棄失效 handle，末筆無下一幀只計 dropped。

    **原始收據**　`scratch/perf-reports/m6-s4-critical-path-r2-local.json`（36,594 B，SHA256 `65a05a5238d7e284225790de3cc5db52bb4ddccda8ea68c8e7f60d7cddc0526f`），含 24 窗原始加總、64 筆稀疏列、欄名、前後負載及未通過判定。從根目錄以 `node` 記憶體腳本使用既有 `s4-ordered-gpu.cjs:withFixture` 的離線路由與真實遊戲迴圈，無重播。Chromium／RTX 4090 D3D11，觸控、DPR 2，HUD／世界 1762×1177，MSAA 0、96 MiB，關霧，run 2、seed 543、81 含 Boss、512 玉、巡邏及技能固定配置。首輪驗收腳本 exit 1，誤要求終身 Canvas 計數為 0，實為進窗前後 7→7。一次修正為驗窗內零增加並逐幀 HD，另於量測外多收一次 rAF 以核對最後配對。返工後效能門檻拒收（Node 判定碼 2，PowerShell 包裝退出 1），未再重試。

    **固定條件**　暖 160 幀，四輪 A0 關／A1 關／B 開／A2 關／B 開／A3 關。每窗先略 6 幀、收 96 幀取內部 95 個完整間隔，合計 2,280。依原始加總重算，每項變動絕對值均須 ≤5%。B 對 A1/A2/A3 合併均值，A0 僅作前段 A/A。單局負載相同，畫面不逐幀相同。

    | 均值 ms | A0 | A1 | B | A2 | A3 | A1/A0 | A3/A1 | B/關 |
    | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
    | rAF 間隔 | 16.66658 | 16.66632 | 16.66684 | 16.66632 | 16.66684 | −0.0016% | +0.0032% | +0.0021% |
    | callback | 11.06237 | 10.41553 | 10.51039 | 10.29868 | 10.33605 | **−5.8472%** | −0.7630% | +1.5488% |

    **已測試**　獨立 Python 重算 exit 0，64/64 HD、timing 配對，跨 3 個投影格、14 次刷新、4 筆非零上傳。64 個 fence 皆釋放，47 signaled／17 pending。實際面板離線短測停止，留 2 對、3/3 釋放、interrupted 拒收。模擬時鐘驗 18 桶及 tick、時間、格、閘門、上限、失敗、context loss 負控。未執行真機或實時完整 180s。因漂移不合格，不能宣稱干擾可接受、GPU 積壓或主執行緒為主因。51 FPS 與長尾門檻仍未達標。

    **工程收尾**　`node --check` 六檔，聚焦 56/56，`npm run test:current` 2402 PASS／0 FAIL／1 既有 TODO，`python -B tools/asset_registry.py --check` 1982／163（19 個歷史本機來源依既有規則略過），diff-check 皆 exit 0。8857／8858 唯讀 GET 8/8 HTTP 200，完整 SHA256 同本機，前 12 碼 game 895c26616972、runtime a7916f02d3ad、world 0b5a7ead330f、port-performance 922156de7123。未重啟。HEAD 58e236c，60 dirty，容量 2,570,277,858 → 2,570,325,660 B。

  <a id="m6-s4-v1-long-device-closure"></a>

  - **M6-S4-V1-LONG-DEVICE-CLOSURE（2026-12-25，玩家核准「預設關閉」，writer RELEASE，未部署）**　第四關 HD 三層世界飄霧預設關閉。核准在報告之後，原檔 `approved:false` 與當時還原為開霧的狀態如實保留。以下取代舊收據的待審、預設及派測狀態。公開 S4 Canvas／HD 發行閘門不變。

    **已修改**　`world.mjs:createWorldMistPolicy` 依實際場景決定預設，僅精確 LAN 效能入口且 MSAA 0 可暫開。沿用原三平面可見性控制，不動 scene.fog、bamboo-lite、光照、投影、透明遮擋、竹林密度、其他關、戰鬥與妖毬拖尾。正常 start 清比較狀態，基準重開保留明確選擇。長測強制 3／0／3，結束或中斷還原進入前狀態。舊隔離基準仍需真三層，僅測試期間開啟，未放寬驗證。

    **已核對原件**　只讀 `scratch/perf-reports/2026-12-25T10-58-39-203Z-m6v1-long-aba-v1-msaa0-optimized.json`（台北 18:58 收件，1,673,952 B，SHA256 `365759bbb9fbf0121b0df0c304bd054f929cd84f1c5e6db37442500834218adb`）。createdAt 為開始時間，排除 10-49-01-450Z 中止件。Python 記憶體重算 exit 0。run 2／3／4、seed 543，elapsed／carry／routeIndex 皆 0，起點 2250,1800，四點路線、81 筆完整 roster（80 怪＋1 Boss）、技能、512 玉及 config 相等。暖機 120／126／121 幀。各 180s，HD 6,982／7,588／6,649，timing 各多一列。逐臂連續、逐幀霧層和開關正確，54 桶筆數、FPS、分位、投影刷新、均值與原件吻合。HUD／世界 1762×1177，CSS 1026×685，DPR 2，MSAA 0，playerHalf 一致，96 MiB，loss／release 0，隔離及還原通過。裝置、後端與逐次 gate 採匯出證據，未匯出的每次輪詢及後續亂數無法重建。

    | 臂／層 | HD FPS | 首→末 10s | 衰退 | World ms／calls | interval P95 全窗／末 600（ms） |
    | --- | ---: | ---: | ---: | ---: | ---: |
    | A／3 | 38.7973 | 42.43→42.53 | −0.24% | 12.48／136.42 | 33／37 |
    | B／0 | 42.1621 | 44.28→40.14 | 9.35% | 12.82／131.31 | 32／42 |
    | A2／3 | 36.9457 | 40.86→34.02 | 16.73% | 13.80／137.65 | 35／42 |

    **判定**　按 1000×幀數／Σdt，漂移 −4.772582% 距 ±5% 僅 0.2274 個百分點，credible 通過。B 對雙 A 算術均值 +11.329464%，單次配對有收益。三臂皆未達 51，僅 A 過衰退 ≤5%，B 的一般 trend「stable」不適用此門檻。A／B／A2 逐幀上傳合計 350,681,900／356,581,572／351,911,888 B，均與分項相符。A 另有 3 次驅逐，三臂重傳皆 0。A 快照差額比窗內多 710,304 B（player 360,096＋bambooCut 350,208），計數器取自前後快照，raw 按 wallAt 截窗，不把差額編入任一幀。B、A2 無差額。

    **時間對齊**　以各臂 startedAtMs 14131／198364／382950 為原點。HD 按記錄時 wallAt 分桶，timing 按 callback 入口 at 分桶。全部 21,219 筆 `frames[i].dt = timing[i].callback + outside = Δ(at−entryLag)`，`wallAt[i]` 落在 `timing[i+1]` 的 callback 內。因此本幀上傳、投影和 calls 對 i+1 的 callback 與後續等待，不能直接把同列 dt 當其成本。entryLag 最大 1 ms，outside 包含刷新等待，gpuTimer=false。

    | B 秒 | HD FPS | callback／outside 均值 ms（按 at） | World ms | calls／批 | 刷新率 | 上傳 B/幀 |
    | --- | ---: | ---: | ---: | ---: | ---: | ---: |
    | 70–80 | 44.53 | 15.81／6.67 | 12.51 | 135.07／33.88 | 39.69% | 35,886 |
    | 80–90 | 38.61 | 15.82／10.06 | 12.60 | 132.74／33.66 | 38.08% | 55,837 |
    | 90–100 | 36.51 | 15.92／11.49 | 12.55 | 136.27／32.64 | 41.64% | 59,050 |
    | 100–110 | 44.27 | 15.81／6.77 | 12.51 | 130.35／33.84 | 34.99% | 39,777 |

    **階梯**　探索性分段，70–90、90–110s 各以兩段常數擬合 outside，兩側至少 60 筆，最小平方誤差切點在 82.204／100.447s（at 280568／298811 ms）。切前／中／後 542／671／426 幀，等待 6.71／11.30／6.63 ms，callback 15.79／15.89／15.80。只取零上傳且未刷新投影重算切點相同，290／338／236 幀等待 6.25／10.95／6.58。另以 20–80／80–100／100–110s 同條件再按 calls、批次、callback 整毫秒精確分組，75 個共有組等權均值 6.19／10.13／6.98。仍可能有延遲效應。B 常駐量在 81.457、92.674、103.860、109.096s 各增 294,912 B，恢復時無下降，兩切點 ±130ms 皆無上傳。90–100s bambooCut 升至 55,649 B/幀，bambooShoots 降至 1,919，僅有桶級種類，不能歸因單招。

    **空間與對照**　B 兩切點鄰近玩家樣本 (2158,1921)／(2084,1724)，四桶均跨近全巡邏範圍，約 0.5s 抽樣，射彈均數 13.2／12.9／12.7／13.1，敵彈 0。鏡頭另有平滑與震動，投影鍵受 256 格和投影物件集合影響。缺逐幀相機、格鍵、可見物件 ID 與覆蓋率，不能由玩家座標還原。90–100s A 已回 42.70、A2 仍 34.63，100–110s A2 仍 35.06。未支持固定關卡秒數或單一物件觸發。

    **後期兩個現象**　B 20–80→150–180s，callback 15.74→17.29，update 2.80→3.16，World 12.49→13.68，內含 prepare 5.74→6.43、submit 2.59→2.61。calls 131.24→131.03。無上傳、未刷新、outside <20ms 子集 callback 仍 15.11→16.62，A 15.04→14.94，A2 15.95→17.55。不能把含括計時相加，也無法直接判為熱降頻。

    另以 outside ≥20ms 標示長等待，末 30s A／B／A2 有 75／72／70 次，其中相鄰間距 14–19 幀占 74/74、71/71、63/69。B 改用 ≥21 或 ≥22ms 仍 72 次。B 末三桶各 24 次，間距中位 420ms，長等待幀 callback 17.18、outside 26.83，其餘 17.30／6.34。39 次當幀無上傳也沒刷新投影，僅 5 次落在輪詢樣本附近（入口至次入口前後各加 5ms）。這個節奏可解釋部分 P95，不能指定為 GC、GPU 或系統調度。長窗 rowLimit 21,900，未觸發 300 列裁除。

    **下一步，未新增候選**　42.16→51 需平均省 4.11 ms/幀。固定幀數只將 671 幀階梯等待替換為兩鄰段均值，算術估計僅 42.90 FPS。即使處理長尖峰也需改善一般幀。先在後續已授權的正常取樣中，用同一時鐘稀疏記錄原生相機／投影格、可見量、HD 提交結束、HUD 結束、診斷結束，配對上次 WebGL fence 的非阻塞狀態與到達下一 rAF 的間距。探針開／關交錯，禁同步等待與讀回，漂移或探針干擾 >5% 即拒收。若長等待時 GPU 仍積壓，先定位實際 pass；若提交早已完成且主要成本為主執行緒準備，才評估把同一幀可獨立的場景準備與模擬並行，保留單一 renderer、順序、原解析度及同幀輸入。若訊號不足即停。未重做止損路徑，無立即派測。

    **本機驗證**　`node --check` 五檔、聚焦 54/54、`npm run test:current` 2400 PASS／0 FAIL／1 既有 TODO、`python -B tools/asset_registry.py --check` 1982／163（19 個歷史本機來源依原規則忽略）、diff-check 皆 exit 0。離線 Chromium 攔截全部請求，用記憶體測試鉤子呼叫原 start。一般 s4br／perf 入口進關、重開皆 0 層，非 perf 拒絕切換；三次基準重開為 3／0／3，還原 0。像素 A/A、A/B、還原、隱藏場景負控差 0／509331／0／1134034，scene.fog、主角位置及 solid 數核對通過，bamboo-lite、MSAA 0、loss/release 0。長鈕完整流程用模擬時鐘，未重跑實機或舊長短基準。修改後 SHA256 前 12 碼 game 2407002391cf、world 1a023b37bdd6、port-performance cd9a53a25af6。HEAD 58e236c，60 dirty。容量 2,570,266,222 → 2,570,265,498 B。

  <a id="m6-s4-v1-long-aba-closure"></a>

  - **M6-S4-V1-LONG-ABA-CLOSURE（12/25，DEV 量測就緒，未跑實機長測，writer RELEASE）**　現有 8857 `/?dev=1&hd2d=s4br&perf=1` 精確隔離入口，將來進第四關 play、MSAA 關，展開面板按一次「S4 V1 三層世界霧面 A/B/A（重開三局・180s×3・約 10 分鐘）」，保持前景且不操作。會取代當前 DEV 對局，退出恢復原霧開關、面板與壓測設定，不回溯遊戲進度。替換獨立短測，不動主鈕及合併測試。預設 V1 OFF、三層霧。舊短窗 +4.71%、長跨局 +12.93% 及衰退 12.23% 仍只按原收據解讀。

    **預註冊**　`game.js:restartV1Overrun` 僅 S4 LAN，三臂各清壓測、清貼圖快取、restartOverrun。同步重開與初始化敵群各用 543，finally 立即恢復 Math.random。核對 run 連號、實際 seed、起始 elapsed／carry／位置／路線索引、81 個單位類別位置血量速度相位與標記（80 怪＋1 Boss）、四點路線、技能、512 玉。固定起始條件與巡邏路線，不保證不同幀率下的逐幀畫面或後續亂數相同。沿用主窗 120 幀暖機門檻、180s×3，A／B／A2 各 3／0／3 層，不跑後續隔離或 Lv1。每臂 18 個 10s 桶及原始 HD、callback／outside／entryLag 列，outside 包含刷新等待。核實兩 backing、CSS、裝置 DPR、MSAA 0、96 MiB、其他候選關、loss／release 無新增。隱藏、中止、缺證、條件偏離或未四捨五入的 A2 對 A HD FPS 漂移超過 ±5% 即拒收。B 與兩 A 均值比較。可信 iPad、B 正收益與玩家美術簽核為採用必要條件。各臂首末桶衰退 ≤5% 與均值 ≥51 FPS 各自判定，無自動升格。

    **匯出與驗證**　恢復後自動回傳 `m6v1-long-aba-v1` 至 scratch/perf-reports，超過 8 MiB 先按臂每 5000 列分件，最後回傳含檔名的索引。失敗保留完整手動下載 `hd.v1Mist`。離線 Chromium 受控短測 run 3／4／5 初始敵群與路線相符、霧 3／0／3、亂數還原；實際按鈕進 A 主窗後提前停止，設定恢復。模擬時鐘驗完整三臂、分件還原、漂移／錯配／漏桶／中止／上傳失敗等，未執行完整自動長局或 iPad。只讀 GET 8857／8858 兩 JS 均 200 且 SHA-256 前 12 碼與本機相符（game 8450a4b02e84，port-performance b13d62e3c668），未重啟。聚焦 53/53，`npm run test:current` 2399 PASS／0 FAIL／1 既有 TODO，清冊 1982／163、語法與 diff-check 通過。HEAD 58e236c，60 dirty，容量 2,569,382,890 → 2,574,014,412 B（含 CodeGraph WAL）。

  <a id="m6-s4-world-only-causal-gate-r1"></a>

  - **M6-S4-WORLD-ONLY-CAUSAL-GATE-R1（12/25，一次定向返工，NO-GO，writer RELEASE）**　`node tools/lab/s4-world-replay.cjs`（SHA-256 前 12 碼 b3c620f04c2f）唯一一次本機驗證 exit 1。錄製前 frame 630 有 213 個貼圖快取鍵。首個符合原投影刷新及竹招式條件的 tick 631 起錄，tick 632 即出現 `["player","cold",360096,0]`。固定預熱未涵蓋此次主角來源。未改選窗口、未補數字或重跑。上一輪 tick 285 兩筆 cold 與漂移拒收仍有效，兩輪不得合併。

    **預註冊與停止點**　只改離線 lab 及聚焦測試。S4 同局 seed 543，V1 固定關飄霧、MSAA 0、96 MiB。先經 600 次 rAF 自然預熱，依 world.textureInner 最終鍵逐筆記錄首次實傳、尺寸、revision 與錄製前常駐表，以真實原始列驗證 11 幀，任何新鍵或 cold／switch／reupload 即拒收。原訂像素及負控通過後排空回讀，校準 CPU 時鐘與 22 個 GPU query，A／G／A2 每臂暖 10 圈、量 24 圈（各 240 筆，另逐圈配對起始幀），窗後取回 query，各項漂移門檻 5%。本次於錄製中止，未執行像素比對、負控、校準或計時，無性能結論。此路徑關閉，不接真機，無派測。

    **結案**　`node --test tests/hd2d-stress-verdict.test.cjs` 11/11，`npm run test:current` 2398 PASS／0 FAIL／1 既有 TODO。清冊 1982／163、差異檢查通過。HEAD 58e236c，60 dirty。容量 2,569,376,042 → 2,569,370,530 B。

  <a id="m6-s4-world-only-causal-gate"></a>

  - **M6-S4-WORLD-ONLY-CAUSAL-GATE（12/25，僅本機 DEV，NO-GO，writer RELEASE）**　`node tools/lab/s4-world-replay.cjs` 從專案根執行，沿用 s4-ordered-gpu 的離線 Playwright fixture，不載入合批補丁。只用 runtime 的 G 取整規則，三臂都不啟用 renderCase 額外 profiling。獨立 Chromium RTX 4090 D3D11、seed 543、S4 81＋Boss＋512、MSAA 0、96 MiB、V1 固定關三層霧，其餘候選關。HUD 1762×1177、兩層 CSS 1026×685、DPR 2 不變。截取同局連續 presentation、相機、時間、招式與原尺寸可變 sheet，保留來源身分，以同尺寸 copy 避免低 alpha 回寫誤差。原遊戲在隔離頁暫停，重播原 HUD 像素，callback 包含還原及核對，不含遊戲更新和 HUD 繪製。outside = max(0, rAF 間隔 − callback)。GPU query 只包 renderer.render，未涵蓋全部上傳或瀏覽器呈現。

    **路徑已測，計時拒收**　tick 278–288，首幀重建投影及循環前態，後 10 幀依序重播，每臂暖 2 圈、量 4 圈共 40 筆。原幀對 A、原幀對回復 A2 各 11/11 WebGL RGBA 零差，HUD／sheet 逐像素相符。相機 x＋12 負控 2,058,217 px 差。三臂逐幀核對相機、投影順序／刷新／draw、提交、緩衝及上傳分類。紋理 91,342,560 B，CPU 快照像素 199,877,664 B。每次新執行重新錄製，僅同一次內配對。

    | A／G／A2 | world backing | interval 平均／P95 ms | outside 平均／P95 ms | prepare／submit 均 ms | GPU 均 ms |
    |---|---|---|---|---|---|
    | A | 1762×1177 | 16.663／16.7 | 14.008／14.5 | 1.650／0.830 | 2.605 |
    | G | 1322×883 | 16.665／16.8 | 13.635／14.7 | 1.770／1.090 | 1.046 |
    | A2 | 1762×1177 | 16.668／16.8 | 14.040／14.8 | 1.575／0.885 | 1.494 |

    **拒收證據**　exit 1。序號 7（tick 285，指紋前綴 aa862c77）原局 glow／spark 各 cold 16,384 B，三臂暖快取皆 0，缺 32,768 B。首尾 interval +0.03%，submit +6.63%、GPU −42.66% 超過 5%。禁止依此推估收益或 Safari 因果。停在本機，未接 iPad、未改遊戲或 8857／8858，無派測。若重開，須先證明能重建錄製前紋理常駐與首次上傳狀態，且桌面首尾穩定。75% 僅為探針。

    **結案**　實測後收緊收據檢查（含循環首幀上傳、分位數與原始列），未再挑跑 GPU。最終 lab SHA-256 前 12 碼 6e4ba81c60d4。`node --test tests/hd2d-stress-verdict.test.cjs` 11/11，含漏欄、負控、錯序、冷上傳及 5% 邊界。`npm run test:current` 2398 PASS／0 FAIL／1 既有 TODO，資產清冊 1982／163、diff-check 通過。容量 2,569,352,659 → 2,569,932,242 B。

  <a id="m6-s4-v1-device-r2"></a>

  - **M6-S4-V1-DEVICE-R2（12/25，V1 量測有效，未過長局門檻，writer RELEASE）**　原檔 `scratch/perf-reports/2026-12-25T{03-55-55-812,07-14-12-558}Z-stress-overrun-msaa0-optimized.json`，SHA-256 前 12 碼 5b176478a3f0／8e2204e4590f。兩局 complete、valid、同四點名義路線，DPR 2、MSAA 0。新局 v1LongRun.valid，暖機 123 列、18 桶 7,213 列全 0 層，81 tagged＋1 Boss＋512 玉，loss／release 0，96 MiB。舊→新 HD FPS 35.49→40.08（+12.93%）、末桶 33.56→38.38、world 15.07→12.44 ms、首尾 −19.96%→−12.23%。皆未過 5%／51 FPS。舊局無逐桶霧證據，末次計數 3 層。非配對因果，V1 預設 OFF，無新候選。

    **解析度短窗只供定位**　`port-performance.js:runStressTest` 每段以 base 覆蓋本段 patch，回套 playerTexture，解析度段各暖機 ≥180 幀再重設兩個計數窗。沒有累加前段關燈、關 UI 陰影等設定，但保留同局時鐘、敵群、招式相位及快取。`game.js:applyPerfStress` 同名也重新 initPerfStress，自當時玩家位置重選路線並重置巡邏索引。新局 history 245.70–345.99s 的各快照均停在 [2065,1507]、moving=false，路線首點約 [2255,1507]，已離開主窗路線。只能證明取樣點，不能推斷逐幀鏡位相同。V1 逐桶驗證只涵蓋主窗。

    | 07:14 隔離 | HD 列／FPS | interval P95 | world ms／calls | 上傳 B/幀 | 350,208 B 招式更新 |
    |---|---:|---:|---:|---:|---:|
    | full-a | 186／38.91 | 39 | 12.23／100.09 | 64,677 | 竹斬 34 |
    | 75% | 187／44.24 | 41 | 12.28／101.50 | 30,490 | 竹筍 16 |
    | full-b | 187／38.76 | 39 | 12.20／100.84 | 54,967 | 竹斬 29 |

    A 漂移 −0.39%，B 比 A 均值 +13.92%，P95 未改善。三段另有配送標籤 5／4／5 次，結束時飛行物 11／9／11。舊局同三段 32.91／35.17／31.06 FPS，漂移 −5.62% 作廢。新局 315.92／320.95／325.96s 快照顯示只有 resolution 設定變化，`renderer.js:resize` 有效 dpr 1.717685→1.288264→1.717685，裝置 DPR、CSS 1026×685、zoom 1 不變。透明 HUD 1762×1177→1322×882→原尺寸，面積減 43.8%。`runtime.mjs` 一般路徑把相同 backing 傳給 world，並非只改 WebGL 的 renderCase G。light 648×432、terrain 2233×2431 不動，HD 跳過 Canvas 2D 夜色遮罩。PCF 陰影圖不隨此倍率縮放。警示 sheet 依世界框與 pass，角色倍率獨立。竹屋招牌特例跟 ui.width，384×192→288×144，每張少 129,024 B，三段常駐 83,448,112／83,190,064／83,448,112 B 的差恰為兩張量級，無法由總量確定張數。三個採樣窗內皆無新建、重傳或招牌上傳，暖機切換成本未計。

    **合成查核**　沿用既有 lab 本機攔截，RTX 4090 Chromium 觸控 DPR 2、同 CSS、V1 關霧、81＋1＋512，短測三段各 22 幀證實兩層 backing 及招牌尺寸。每幀一次主場景 render、一次預設 framebuffer clear、一次 HUD clear，無世界畫布拷回 HUD，穩態無重設。另查大圖 drawImage 命中進場標題 760 光暈（ui.js:drawTitleCard，限 3 秒），無常駐重複合成證據。桌面只驗路徑，無法量 Safari 合成成本。

    **按主窗秒數對齊**　history 每約 5s 留快照，frame 最多回看 600 筆。用暖機重設後首筆未滿環的 wallSeconds−samples/fps 估主窗起點，舊約 11.10s（遊戲 elapsed 約 9s），新約 45.37s（elapsed 約 24s）。新 150–170s 對應 history 約 195.37–215.37s。不能把檔名時間、遊戲 elapsed 或滑動中位數當桶界。舊局 20–30s 降至 36.02 FPS，50–60s world 升至 15.24 ms。新局 10–40s outside 中位 6／7／7 ms，30–40→40–50s FPS 43.45→38.58、outside 7→10、calls 132.62→140.83、投影刷新率 .3594→.4275。50–60s 刷新率降回 .366，outside 仍 10，50–150s world 12.35–12.48 ms，未重現舊 CPU 階梯。

    | 新局秒 | FPS | outside P50／P95 ms | world ms | calls／批次 | 投影次數／率 | B/幀 | 貼圖 MB |
    |---|---:|---:|---:|---:|---:|---:|---:|
    | 140–150 | 38.05 | 10／21 | 12.38 | 135.79／34.07 | 151／.3963 | 45,540 | 94.89 |
    | 150–160 | 42.55 | 7／23 | 12.32 | 127.56／33.92 | 138／.3247 | 50,019 | 95.01 |
    | 160–170 | 43.02 | 6／24 | 12.36 | 134.42／35.09 | 164／.3805 | 40,257 | 95.28 |
    | 170–180 | 38.38 | 10／25 | 12.37 | 132.04／32.84 | 146／.3812 | 44,243 | 95.62 |

    回升只見典型幀等待縮短，長尾繼續變差。四桶 callback／update／prepare 中位均 16／3／6 ms、submit 3／2／3／2、entryLag P95 均 0。第二個快桶投影反而最多，刷新率與末桶近同；首個快桶上傳最高。貼圖均值早在 110–130s 已由約 100 降至 94 MB，兩局重傳皆 0。起訖 texture.uploadReasons 的竹斬更新皆 239,892,480 B、竹筍更新皆 90,703,872 B；新局裁窗 uploadByKind 竹斬 238,841,856 B，少 3 次，舊局未同樣裁窗（180.09 vs 179.94s）。不能把每幀平均下降當縮傳。playerBounds 重疊，無逐幀相機、覆蓋或 GPU timer，outside 包含呈現等待，無法拆出 GPU、Safari 排程與合成份額。

    **下一次最小因果驗證，非本輪派測**　若再開診斷，先固定同一份 S4 動態畫面序列、同招式／鏡位／投影刷新與原尺寸 sheet，V1 狀態固定。只做全尺寸 A → 僅 world backing 75% B → A，HUD 全尺寸不動；必要時才獨立量 HUD 軸。逐窗記兩 backing、上傳分類、camera、shadow、interval／outside 分布與 CPU，A 漂移 >5% 或內容不配對即作廢。縮放僅為歸因探針，不能據此降低交付解析度，也不能把 world 輸出敏感度直接指認為 GPU 時間。

    **收據**　HEAD 58e236c、59 dirty，完整回歸 2397 PASS／0 FAIL／1 TODO，資產清冊與 diff-check 通過，容量 2,573,808,041 → 2,569,340,299 B。本輪暫存已清，僅更新文件，未改服務、未部署。

  <a id="m6-s4-v1-mist-longrun-gate"></a>

  - **M6-S4-V1-MIST-LONGRUN-GATE（12/25，僅 DEV 量測就緒，writer RELEASE）**　重讀 `scratch/perf-reports/2026-12-24T17-34-23-486Z-m6v1-v1-msaa0-optimized.json` 的 hd.v1Mist，單獨 V1 15s A/B/A 34.6384／36.1535／34.4137 FPS，漂移 −0.6488%，4/4、credible、81＋1＋512、DPR 2、MSAA 0、96 MiB、loss 0。相對 A 均值 +1.6274 FPS（+4.71%），只限短窗。未混入 V1+C1a，無正式美術核准或長局／51 FPS 結論。

    **既有兩鈕**　iPad 重新載入 [8857 S4](http://192.168.50.107:8857/?dev=1&hd2d=s4br&perf=1)，開發選關 → 直接進關 → 遊玩中開「效能實驗」。進階保持預設。點「S4 V1 世界霧面」至「目前關（3 層飄霧 OFF）」→ 點「極限80怪+Boss（180秒）」。主鈕不重開，保持前景等 120 幀暖機、180 秒採樣及既有後續隔離／Lv1 對照全結束。確認自動匯回，失敗才下載診斷 JSON。再點世界霧面恢復 3 層。不要按兩個短窗 A/B/A。只做一次 B 即可查持續狀態與幀等待。若未來需量化長局差異，另以同裝置、相同條件、新進關的 180s A/B/A 核對路線與負載，首尾 A 漂移及局內後期衰退各守 5%，不採一般 trend 的 10% 標籤作驗收。

    **判讀**　只改 `js/port-performance.js` 與診斷測試。保留預設 V1 關、3 層開、scene.fog、bamboo-lite、投影及遊戲規則。只讀本次 `stressTest`，確認 complete、valid、v1LongRun.valid 皆 true、requestedOff=true、lossDelta／releaseDelta 0、warmup.ok 及 sustained.buckets 全 18 桶 mist.ok、v1MistOff=true、mistLayers=0（A 為 false／3）。逐列檢查 C1a／C1b／C2、無剔除／隔離、MSAA 0、96 MiB，暖機與採樣結束另核個別 C2 與景物隔離狀態。缺桶、換局、旗標混雜等拒收。對照 10–20／20–30／50–60s 的 outsideCallbackMs、callbackMs、rafEntryLagMs、updateMs、prepareMs、submitMs、shadowRefreshRate、callsMean、playerBounds。outside 是殘差，無法單獨歸因 GPU。

    **收據**　隔離 Chromium 觸控短測 3→0→明確 restartOverrun 後 0→手動恢復 3，重選 0 後主鈕沿同局暖機，採樣中檢視 177 列均 0，81＋1＋512，無 loss／release。模擬 180s 正反例含保存、重新切換後下載、缺欄及單幀異常。聚焦 52/52、完整回歸 2397 PASS／0 FAIL／1 既有 TODO，語法、清冊、diff-check 通過。8857／8858 唯讀 GET 的 port-performance.js 均匹配工作樹 SHA-256 前 12 碼 ebac6fbfe2da，no-store。HEAD 58e236c，59 dirty，容量 2,569,520,299 → 2,573,992,435 B。未重啟、未部署、未實跑 iPad 長局。

  <a id="m6-s4-alpha-coverage-r1"></a>

  - **M6-S4-ALPHA-COVERAGE-R1（12/25，既有幾何止損適用，無新候選，writer RELEASE）**　HEAD `58e236c`，59 dirty。現役 7 張圖尺寸與非零 alpha 占比逐張符合上方 M6-S4-ALPHA-GEOMETRY-ORACLE。當時 RTX 4090 同幀全矩形對照零差，但 1rect／8band 改了 54,995／59,778 px，最大通道差 29／55。縮短頂點後子像素對齊與 UV 插值可能改變保留區的取樣，透明邊外擴無法保證逐 byte 等價。依止損不重做幾何、八槽或舊隔離，未開 A/B/A、未變更遊戲、素材、服務或 DEV 入口。

    **取樣邊界**　`renderer.js:publishBambooProp` 供應有 key 的景物，`contract.mjs:SPRITE_CROP_EXCLUDED_KINDS` 排除 scenery。實測七圖均原圖、單位 UV 矩陣、無 window／strips，放大縮小都是 Linear、ClampToEdge、anisotropy 1、無 mip，只有 level 0。雙線性必須顧及四個相鄰 texel。主 pass 是 Lambert DoubleSide 單趟、透明不寫深度，haze 改 RGB，alpha 經遮擋／遠景倍率及可能的 localFade 後以 .12 discard。PCF 投影使用 MeshDepthMaterial、原圖、.12、opacity 1，不套用主畫面 fade。主畫面未過門檻不能推論為所有視角、投影都透明。即使四鄰 alpha 皆零，也只證明該取樣為零，不能排除新頂點改變其他取樣。

    **真 GPU 基準**　沿用 s4-ordered-gpu.cjs 本機攔截、載入與 fixture，診斷只在記憶體中執行，不載入八槽原型。Chromium ANGLE D3D11 RTX 4090，1280×800，MSAA 0，seed 543，81 tagged＋1 Boss＋512 玉，三個 tick 41／59／79，鏡心 (2480.63,1897.03)／(2581.08,1923.12)／(2584.05,2001.31)。同幀保留原始頂點、UV、取樣、fade、主 pass 深度與裁切，在 alphatest_fragment 處以 RGB 加法累計片段、alpha>0、alpha≥.12。各圖總和對全景物、原 discard 後獨立計數逐幀吻合。共 4,943,275／1,761,460／1,309,495，取樣後 64.37% 為零、73.51% 低於門檻。下表以每幀像素數換算累加屏數，重疊重複計，不等同 GPU 硬體 invocation 或可節省比例。與舊 CPU 路線代理不同鏡位，不相減。

    | 類型 | 全部 | 非零 | 通過 | 主畫面 GPU 中位 ms，快取／刷新 |
    |---|---:|---:|---:|---:|
    | column | .40982 | .13409 | .08889 | .01434／.01638 |
    | fork | .62005 | .18832 | .12784 | .02458／.04608 |
    | thicket | .55903 | .24049 | .19974 | .02560／.03379 |
    | rocks | .01037 | .00598 | .00559 | .00205／.00205 |
    | fence | .00529 | .00162 | .00142 | .00410／.00307 |
    | baskets | .00457 | .00289 | .00278 | 低於可辨精度 |
    | lantern | 0 | 0 | 0 | 未進主畫面 |
    | 合計 | 1.60914 | .57339 | .42627 | .06758／.12186 |

    **成本限制**　另以原畫面材質計時，4 幀暖機，24 幀交替沿用／強制更新投影，每類 12 幀。用 EXT_disjoint_timer_query_webgl2 包住連續同類 renderBufferDirect，逐幀先加總再取中位，無 disjoint。快取／刷新 CPU prepare 中位 1.1／1.1 ms，submit .6／.8 ms（含測鉤）；刷新時另有 105 次景物投影，中位 .04813 ms。三種高竹占主畫面景物覆蓋 98.74%。細分 query 有額外開銷與解析度限制，時間涵蓋整個 draw，不能拆成透明取樣的獨立成本。三個覆蓋樣本貼圖最高 95,151,484／100,663,296 B。無 iPad FPS 結論。

    **供應與下一次真機**　僅 loopback GET 比對現役 8857（PID 48996，S4 入口、10 份 JS／模組、七圖）18/18、8858（PID 41616，S3 sakuraLan 入口與同十檔）11/11 SHA-256 等於工作樹，均 no-store。SHA 前 12 碼 port-performance 1225893dad22、world d6e3fd8952ff、runtime 683f55e9d898、dev-mode 24f724942da5。只證明當下 HTTP 供應。無須重跑。日後若有 S4 真機基準需求，只用 8857 `/?dev=1&hd2d=s4br&perf=1` 既有極限 180s 主鈕，候選全關。先核 81＋1＋512、MSAA 0、96 MiB、無 loss，再比 10–20／20–30／50–60s 的 outside、callback、entryLag、update、prepare、submit、calls、shadowRefreshRate、playerBounds。outside 單獨上升 ≥3 ms 只標幀間等待，缺值保留 null，不作 GPU 歸因。8858 不需陪跑。

    **結案**　npm run test:current 2396 PASS／0 FAIL／1 既有 TODO；asset_registry.py --check 1982 檔／163 aliases，git diff --check 通過。本輪測試暫存已清，容量 2,569,515,223 → 2,569,507,939 B。未 commit／push／deploy。

  <a id="m6-s4-s3-render-backbone"></a>

  - **M6-S4-S3-RENDER-BACKBONE（12/25，保真通過，效能 NO-GO，writer RELEASE）**　HEAD `58e236c`，開工 58 dirty。只新增 [隔離 GPU 驗證工具](../tools/lab/s4-ordered-gpu.cjs)，遊戲零接線，候選 OFF，不提供 iPad 入口。未動 8857／8858、玩法、美術、MSAA OFF 或觸控 96 MiB。無 commit／push／deploy。

    **重跑**　專案根執行 `node tools/lab/s4-ordered-gpu.cjs`，加 `--s3` 只查 S3 基準，加 `--pixels` 只驗保真。Playwright 攔截全部請求，從工作樹讀取，僅記憶體替換連接埠、插入測鉤和原型，不開 server。Chromium ANGLE D3D11 RTX 4090、1280×800、觸控模擬、seed 543、overrun 81 tagged＋1 Boss＋512 fixture gems。S3 不提供 restartOverrun，直接 configure。S3 抽樣 33 筆 sakura-forest，26 精靈批、0 固體斷批；S4 抽樣 120 筆 scenery，45 次主畫面景物提交、35 精靈批、16 次固體斷批。兩關只對照架構。共用 world 的 isSolid 把有 key 的 scenery 送 putSolid，只有已有精靈批才會斷批。

    **保真**　沿用 S3 八槽與 textureGrad 選圖方式，保留 S4 MeshLambertMaterial、原始矩陣、tint、raw anchor、haze、alpha、localFade、原網格投影。只對相鄰竹景依原序提交，每組最多 12 件，遇異類即斷，不按圖片重排。實測每組最多用到 5 槽。6 個不同 tick 的真 S4 畫面（含 alpha 1／.85／.36），每組同 presentation、camera、ambientTime。全畫布 RGBA 比對 A/A、強制刷新 B、快取 B、還原 A 全部 0 px。首幀負控改變像素數依序為逆序 18,519、減光 821,000、去竹影 276,858、改透明度 273,899、移動環境時間 13,733。只驗 WebGL 畫布，不含獨立 HUD 或人眼驗收。

    **配對短測**　首版同一 callback 連畫三次，GPU A 0.4123／2.0863 ms 漂移超標作廢。原型未改，改為 12 組暖機＋120 個不同 live tick，各暫停模擬重播同一幀，三臂分開 rAF、六種順位均衡，每組沿用同一刷新條件（82 組刷新）。本次四點路線 x=2346.477／2498.477，z=1855.159／1911.159／1967.159。跨次啟動鏡位會變，配對限同次。GPU 以 EXT_disjoint_timer_query_webgl2 圈住 world 重播，查 disjoint，不回讀畫面。下表為平均，時間單位 ms。

    | 項目 | A | B | A2 |
    |---|---:|---:|---:|
    | draw calls 含刷新 | 179.59 | 146.13 | 179.59 |
    | 精靈批／竹景合批 | 38.825／0 | 38.825／6.633 | 38.825／0 |
    | CPU prepare／submit | 1.4067／0.8450 | 1.5200／0.7508 | 1.3900／0.8333 |
    | world CPU 平均／P95 | 2.2592／3.2 | 2.2783／3.2 | 2.2350／3.2 |
    | GPU 平均／P95 | 1.2726／3.3516 | 1.1875／3.9260 | 1.2108／3.0310 |
    | 重播 rAF 間隔／P95 | 16.6758／16.8 | 16.6625／16.8 | 16.6658／16.8 |

    **止損**　分項另抽同幀強制刷新，竹景 44→4 單件＋6 批，投影 120、地板 9、精靈 37、建物 3、其他 5 均不變。重播前 live 共上傳 23,866,256 B，重播三臂額外貼圖上傳／重傳／驅逐均 0，原 bufferBytes 均值 224,451.2 B（不含新增 uniform），貼圖峰值 94,249,872／100,663,296 B。calls −18.6%，提交省 0.088 ms，準備增加 0.122 ms，world 無改善。GPU 平均降 4.37% 小於 A/A2 漂移 4.86%，P95 更高。無穩定淨收益，停在實驗室。重播間隔不代表整局 FPS，未測 iPad 或 51 FPS。

    **驗證**　Ember R1-FIX 三項獨立複驗通過。49/49 含一般與 iso resetMetrics 例外、解鎖、停止及重跑。另用起點 7777 ms、50 Hz、延至 +50s 才 drain，30s 含端點 500／500／501 筆，outside 16／11／6 ms，shadow 有效分母 2/3、無值 null，stop 後零筆。只確認診斷。node --check、npm run test:current 2396 PASS／0 FAIL／1 既有 TODO、asset_registry.py --check 1982 檔／163 aliases、git diff --check 通過。容量 2,573,900,441 → 2,569,502,863 B，含 .codegraph 自行縮小。自動審核拒絕刪除回歸建立的 `scratch/yokai-lab-resume-8w1JN1`（3 個 JSON 共 525 B），保留原處。

  <a id="m6-s4-frame-wait-r1"></a>

  - **M6-S4-FRAME-WAIT-R1（12/25，唯讀鑑識＋最小 DEV 診斷補欄，未部署）**　只追查 ATTRIBUTION-R1 未解的兩步現象：20s 附近幀間等待先升、50s World 才升、末段 A 恢復 44 FPS。局部上傳候選維持 OFF、不重做止損、不做新渲染優化。未改畫質、戰鬥、存檔、MSAA OFF、96 MiB 或現役服務；唯一程式修改為 `js/port-performance.js` DEV 分桶診斷（見下），正式路徑零行為變化。

    **計時定義（程式核對，非推測）**　`game.js:13077-13086` 每幀 `begin(now, clock())`→`runFrame`→`end(clock())`；`port-performance.js` diagnostics `end()` 以 `callback=exit-entry`、`interval=本幀rAF時間戳−前幀時間戳`、`outside=interval−前幀callback`、`rafEntryLag=entry−timestamp` 逐幀入 600 幀滾動窗。`outside` 是定義上的殘差（含 rAF 等待／VSync／呈現管線讓幀），**不是純 GPU 時間**；本機三份 iPad 報告 `hd.gpuTiming.supported=false, samples=0`，GPU 計時讀不到，不得以 outside 冒充。update 以 `game.js` perfUpdateStart 到 simulation 段計時、world 為 `spatial.draw` 段、HD 逐幀列另含 update/publish/prepare/submit（`runtime.mjs` record）。sustained 分桶為採樣相對每 10 秒（暖機 120 幀後起算），與遊戲 elapsed offset 約 +5 秒（45s iso）／約 +8 秒（180s 一般壓測，含進關）；`history` 快照為每 5 秒的 600 幀滾動窗，會 lag 於真實轉折，只能定方向不能定秒。

    **對齊結果（原始檔：dirty 45s×3 `2026-12-25T04-50-13-072Z`、S4 180s `03-55-55-812Z`、S3 180s `03-31-16-558Z`）**　dirty 三段採樣桶 FPS：段0 `43.92/42.20→35.41/35.56/36.47`、段1 `43.05/42.33→35.19/35.30/35.80`、末段 A `42.85/42.03→35.73→44.22/44.74`，三段 world 均值全程 12.3–13.4 ms 無階梯；全段 cpu p50 callback 16/16/16、update 3/3/3、prepare 6/6/6（p95 7）、submit 3/3/3（p95 4）、outside 11/11/6。歷史快照三段同形：outside p50 在遊戲 elapsed 8–23 秒為 6、第 28 秒升至 8–9、第 33 秒 10、第 38 秒起 11（callback p50 恆 16、world 12–13、entryLag p95 恆 0）；末段 A outside 第 39 秒 10→44 秒 7→49 秒 6，FPS 滾動值 38.49→41.63→44.27，採樣桶第 3 桶（30–40s）44.22 與此恢復一致。**同鏡位反證**：末段第 49 秒玩家 `[2138,1681]` outside 6／44.27 FPS，對照首段第 38 秒 `[2121,1677]` outside 11／36.25 FPS——玩家位置幾乎相同、outside 與 FPS 相反，鏡位不能單獨定因（相機未逐幀記錄，玩家位置為代理）。S4 180s 兩步分明：桶 0–1 FPS 41.93/41.65 world 13.18/12.45，桶 2（20–30s）36.02 而 world 12.54，桶 3–4 維持約 35.7 world 約 12.5，**桶 5（50–60s）world 才升至 15.24** 後穩在 15.6–16.9、FPS 仍約 35→33.5；快照同步顯示 elapsed 73 秒起 callback p50 16→19→20–21、world 12→15→16、outside 11→6、interval p50 恆 27–28——第二步是 JS callback 上升被 outside 殘差下降抵銷，interval 不變。S3 對照不同簽名：無 20 秒懸崖，桶 0–5 為 58–60、桶 6 起緩降至 52.6，world 9.2→11.2 緩升，callback p50 12→14、outside 5→4，玩家靜止；S3 與 S4 的路線（單點靜止 vs 四點巡邏）、calls（33.8 vs 138.8）、上傳（2,535 vs 54,593 B/幀）皆不同，不得以 S3 解釋 S4 懸崖。

    **可證**　(1) 第一步（20s）是 interval 上升且 JS callback／update／world／prepare／submit 分位不變、entryLag 為 0，即幀間殘差等待上升，不是同步 JS 段變慢；上傳在 bamboosub 段已降 59% 仍掉速、texture 常駐在 85–100.4M 兩種水準都掉速且 reupload 皆 0、losses 0。負載計數在掉速前後無階梯：enemies 恆 81、tagged 81、fixtureGems 512、projectiles 9–20 浮動、粒子第 13 秒已觸頂 460、skillObjects 穩定、Boss phase 快照在掉速兩側皆循環。calls 全段 135–139、shadowRefreshes 671/686/683。快照 wallSeconds 連續，iso 三段自動背靠背（僅暖機間隔），掉速在每段採樣第 20–30 秒桶重現，末段（累積熱量最高）反而 30 秒後恢復最快——**累積單調熱降檔與此不符**；第二步（world 升高）也只在單段連續越過 50 秒時出現，45s×3 即使工作階段累積 150 秒以上，末段 world 仍平。固定負載未因敵數／投射物／特效計數改變，但敵人／Boss 空間分佈與畫面內數量不在既有欄位。

    **不可證（缺欄位／無感測器）**　GPU／合成執行時間與時鐘（timer 不支援、Safari 無溫度 API、device 僅 UA／viewport／dpr）、JS heap（Safari null）、longtask（不支援）、逐幀相機（快照僅 player）、逐桶 prepare/submit/update/calls/shadowRefresh/畫面內敵人數與 Boss 距離（逐幀列有但舊分桶未彙總；歷史窗為滾動窗）、轉折確切秒（10 秒桶＋500ms drain 歸桶＋滾動 lag）。outside 不得當 GPU 耗時結案。

    **既有診斷盤點**　iso A/B/A：每段重開＋暖機、同路線／種子／81＋512＋Boss 有效性閘，固定負載與同路線成立，熱態為三段循序非同段交錯（漂移 >5% 由既有閘拒絕）；scenery 同段交錯窗（15s×6、丟首 1.5s、不重開）能分離時間漂移但各臂改畫面，只適合隔離不是基準對照；longRun 600 秒桶本有 callback/outside/prepare/submit/playerBounds，但閘限夜行町 S1；三者皆無 S4 180s／45s 的真分桶計時——即缺證據處。

    **最小 DEV 診斷（本次僅此程式修改）**　沿用 longRun 既有 drain 模式：`createDiagnostics` 的 longRunTiming 新增 `entryLag` 一陣列（僅啟動中收集，停用時零推入）；`summarizeSustainedStress` 桶新增 callback/outside/entryLag p50/p95（無 drain 時 null 不捏造）、既有 HD 逐幀列的 update/prepare/submit p50/p95、calls/batches 均值、shadowRefresh 幀數／率、500ms 輪詢樣本的 playerBounds；`runStressTest`（iso 與一般壓測共用）暖機後啟動 drain、每輪詢歸桶、結束 flush 並 stop，樣本新增 player。無新按鈕、無渲染／品質／戰鬥／存檔路徑變更、正式播放不啟動該收集。主要改檔 `js/port-performance.js`、測試 `tests/port-performance-diagnostics.test.cjs`。

    **下一個最小測試設計（不要求本輪重測）**　沿用既有「S4 竹斬／竹筍局部上傳 A/B/A」鈕（45s×3、約 2.5 分鐘）或 S4 極限 180 秒主鈕即可讀新分桶，預註冊判讀：桶 2 outside p50 較桶 1 升 ≥3ms 且 callback/update/prepare/submit/entryLag 平穩、playerBounds 覆蓋全路線、calls/shadowRefreshRate 無階梯 → 幀間等待步驟成立（仍不稱 GPU 時間）；末段桶 3 恢復須見 outside 回落而非 callback 下降；若 calls 或 shadowRefreshRate 在桶 2 階梯，改查負載／鏡位相位。三段背靠背重現同採樣時刻，屬同段 elapsed 關聯（fixture 演化或單段加熱）而非累積熱態。證據不足以支持任何無損渲染優化，本輪不施工優化、不開新候選。

    **驗證**　`node --check js/port-performance.js` exit 0；聚焦 `node --test tests/port-performance-diagnostics.test.cjs` 45/45 PASS（含新增分桶與 drain 兩項），`npm run test:current` 2393 項 2392 PASS／0 FAIL／1 既有 TODO。三份原始報告未改寫；本輪暫存分析檔已刪。容量見結案守門（開工 2,569,451,058／3,000,000,000 PASS）。未 commit／push／deploy、未啟動現役服務、未要求玩家重測。

    **R1-FIX（12/25，Astra 獨立複驗 NO-GO 三項定向修正，待再次獨立複驗，未部署）**　先以現行程式重現三證據後才修改（重現腳本已刪，數值留此）：shadowRefresh 缺欄位被彙總為 0 次／0%；50Hz 延遲 drain 整批歸入輪詢桶，前兩桶 outside 為 null、第三桶混值；`startLongRunTiming` 後注入 `resetMetrics` 例外時無 stop，異常後 3 幀仍收 3 筆。修正只動 `js/port-performance.js` 與其測試：(1) diagnostics 每筆 timing 附 `at`（前一幀 entry 的同一單調 `performance.now` 時鐘，與 HD 列 `wallAt` 同域），新增純函式 `assignTimingDrain` 逐筆按樣本時間歸桶並裁至 `[startedAtMs, startedAtMs+sustainedMs]`（與 iso HD 列過濾窗一致；無時間戳的外來 mock 才回退 drain 時刻），不再以 500ms 輪詢時刻整批歸桶；timing 筆數與 HD rows／heartbeat 本就不等量——pair 在次幀結束時為前幀發出、inspected 與 invalidate（hidden／模式切換）配對被排除、HD 列受 retention 修剪、heartbeat 為 reset 窗全部列而分桶另按秒分組，不以任何縮放假造相等。(2) sustained 採樣段包 `try/finally`：`timingStarted` 守衛下 finally 先 flush 窗內筆再 stop（單一 stop，原始例外仍向外拋不吞錯）；一般壓測主鈕 handler 改 `try/finally` 解鎖（iso 既有 finally 解鎖不變），例外兩路徑皆 stop、不再收集、重跑可完成。(3) `shadowRefresh` 只以布林讀數為分母，混合缺值正確計算、無有效讀數回 null。正式播放不啟動此收集，DEV gate／存檔／畫質／戰鬥／既有候選 OFF 不變，未做 WebGL fence。新測試走實際執行路徑（真 diagnostics 逐幀→drain→`assignTimingDrain`→summarizer 驗跨 10s 邊界／尾端裁切／跳桶為空；面板注入 `resetMetrics` 例外驗一般與 iso 兩路徑 start/stop 配平、解鎖、異常後零收集與重跑完成；shadow 混合缺值）：聚焦 49/49 PASS，`npm run test:current` 2397 項 2396 PASS／0 FAIL／1 既有 TODO，`node --check` exit 0。狀態：已修正待獨立複驗 GO，GO 前不要求玩家重測、不升級候選。容量開工 2,569,478,120／3,000,000,000 PASS（結案守門見 Orca 收據）。



  - **M6-S4-DIRTY-RECT-R1（12/25，58e236c＋既有工作樹，DEV 預設關，未部署）**　桌面真 GPU 保真通過。只驗出傳輸量下降，尚無 iPad 速度證據。未改正式路徑的畫質、尺寸、UV、頻率、戰鬥或存檔。主機服務未重啟。

    **入口**　8857 的 `/?dev=1&hd2d=s4br&perf=1`，第四關 HD 遊玩中、MSAA 0、預設霧面，效能實驗 →「S4 竹斬／竹筍局部上傳 A/B/A」。使用既有 overrun、種子 543、相同四點路線，三組各 45 秒，每組重開與暖機。順序為 baseline → bamboosub → baseline-final，結束還原。JSON `isoTest.revision=m6s4dirty-r1`，B 看 `runs[1].bambooSub` 與 `baseline.texture.uploadReasons`。兩招都須實際縮傳、errors=0、各組有效且起訖漂移 ≤5%。同路線未保證逐幀同鏡位，鏡位或招式分布不配對時不可歸因。不要求重跑 180 秒基準。

    **範圍**　`game.js` 的 local 仍以 e＋kind 持有 sheet，h.x/y、相對框、fontRevision 與原 hazardRevision 決定重畫。僅 B 的 warning pass 在 `runtime.mjs` 原清屏後觀察實際 drawImage 的矩陣與四角。含斬擊旋轉、反向、飛屑、ring、土、多區，向外取整加 2 texel，再與 GPU 駐留的前一 revision 聯集。相機與震動在投影端。HD 預設 foreground，斬 recovery 空幀仍清舊，筍只有 telegraph 送此 sheet，ground 另驗。無法確認的繪法、兩空幀、缺標記、跳號、換 owner、cold／resize／switch／reupload 都整張。僅同尺寸連續 update 用 WebGL2 Canvas 子區，來源 skip 與目的 y 均為 H−y1，沿 renderer.state 綁定與歸零 skip，GL 錯誤整張回退。五類上傳依實傳記帳，駐留仍算整張。沒有在運行時讀回像素。

    |桌面原始觀測（Chromium ANGLE NVIDIA RTX 4090 D3D11）|結果|
    |---|---|
    |304×288，單橫／直／雙直／筍，半開 texel 框|[32,117,272,197)／[111,40,193,275)／[111,40,272,275)／[109,115,195,199)，框外非透明 0。288 次非空聯集 26,720,976／100,859,904 B，非實機比例|
    |截取探針，288 次合計|整張提交 12.8、檢錯 261.2 ms，二次畫布截取 10.2、提交 7.7、檢錯 167.8 ms。直接 Canvas 子區免二次截取。錯用 y0 差 29,614 通道，H−y1 零差|
    |獨立 oracle，GPU 原始 texel＋線性取樣震動畫面|366 正例含 A/A、A/B、回 A 零差，跨軸、反向、雙區、重鎖、各階段、空幀與 ground，13 次整張守衛。故意漏上次範圍，3,807 texel／6,004 畫面像素殘影。初次測具對照貼圖未隨 resize 重建，修正測具後通過，未放寬斷言|
    |原 `bamboo-combat.js` 兩份狀態，僅一份繪製|595 tick、2,145 次 contains、4 次筍重鎖，逐 tick 狀態／hit／傷害／時序零差。三斬各 tick 64 扣 16，筍 tick 22/57/92/127/162 各扣 18|
    |實際 S4 HD 短測，Playwright 全本地攔截，無連線現役埠|觸控 1762×1177，MSAA 0，峰值 81,693,792／100,663,296 B，GL error／loss 0，僅 s4br LAN 隔離鍵。A/B/A 約 1.9/11.2/1.9 秒，局部次數 0/40/0。另於 B 各取 3 張竹斬、竹筍完整場景，同幀重繪整張對照與復原皆零差|
    |B 窗原始計數（未加場景回讀）|21 斬＋19 筍局部送 2,167,704 B，另 9 張整傳，共 5,319,576／17,160,192 B，省 11,840,616 B（69.00%）。paintMs 3.1（含繪製）、submitMs 18.6、checkMs 27.9。檢錯可能同步等待，正式全傳無此額外檢查。不可換算 GPU 耗時或 FPS|

    **只讀 calls 拆解與下一片**　下方 12/23 17-43-02 原檔（漂移 −0.545%）兩輪 baseline 139/139、關景物投影 94/96、藏景 51/50 calls，batches 34/34、33/35、35/34。關投影少 45/43，接著藏景再少 43/46 是分窗差值，未直接量 shadow pass。藏景仍走 putSolid、斷批，連 Lambert 主繪、透明裁切、投影一起消失。S4 投影框 1.545 屏、過 alpha 0.383 屏是覆蓋估值，不能換算 calls。S3/S4 submit p95 1/4 ms 是 CPU 提交段。後續分桶見 [ATTRIBUTION-R1](#m6-s4-render-attribution-r1)：iPad 局部上傳漂移超標，候選 OFF；無新無損項。

    **收據**　`node tools/lab/s4-bamboo-gpu.cjs` exit 0，SHA256 `8a2339a81c0e92b836e2f1ffbb69438f865508fe7e02aca9895bfed11c1c8061`。語法 4 檔、`node --test` 聚焦 port-performance-diagnostics、hd2d-s4br-bamboo、stage4-bamboo-maze-20261119、m5-54-isolation、m6-port-bbox、m6-port-isolation、m6-s4-c1a、m6-s4-v1 共 112/112，`npm run test:current` 2390/0/1 既有 TODO，`python -B tools/asset_registry.py --check` 1982 檔／163 alias（19 歷史本機來源缺，正式缺件 0），皆 exit 0。短測初次攔截器誤讀 method，ERR_FAILED，修正後通過，未載外部 CSS 與音訊審查清單。完整 45s×3 僅模擬面板流程，真 iPad／Safari、長局衰退改善與手感未驗證。`git diff --check` 與 `python -B tools/project-size-guard.py` exit 0，容量開工 2,569,229,832 B、清理後（補此收據前）2,569,246,380 B。兩次組合清理命令遭政策攔截，核實單一路徑無連結後以固定絕對路徑刪除本次暫存，已確認不存在，無新增廢棄引用／空目錄。未 commit／push／deploy。

  <a id="m6-s3s4-180s"></a>

  - **M6-S3S4-180S-ROOT-CAUSE（12/25，iPad，同規格長窗）**　原始檔在 `scratch/perf-reports/`，S3 `2026-12-25T03-31-16-558Z-stress-overrun-msaa0-optimized.json`，S4 `2026-12-25T03-55-55-812Z-stress-overrun-msaa0-optimized.json`。兩份 stressTest.valid／complete，180000ms，18 桶均 81 敵含 Boss、512 玉，CSS 1026×685 DPR 2，backing 1762×1177，MSAA 0，96 MiB，loss 0。GPU timer 不支援。數字依序 S3／S4。

    |欄位|S3|S4|
    |---|---:|---:|
    |baseline.hdRows／hdFps|10106／56.00|6392／35.49|
    |baseline.fps（600 samples）|52.53|33.40|
    |sustained.trend 首→尾|58.41→52.61，−9.93%|41.93→33.56，−19.96%|
    |callsMean／batchesMean|33.80／22.80|138.81／33.15|
    |hdWorldMeanMs／p95|10.23／12|15.07／18|
    |prepare／submit p95 ms|7／1|8／4|
    |uploadMeanBytes／驅逐／重傳|2535／35／5，均 player 1800480 B|54593／20／0|
    |katana1Baseline hdFps／calls|55.59／22.30|37.99／86.27|

    **判讀**。兩關衰退都超過 5%。S4 每幀約 28.18 ms，S3 約 17.86 ms，World 均值差 4.84 ms，不能將剩餘差額或 submit p95 當 GPU 時間。S4 calls +311%、submit p95 +300%，Lv1 仍相差 63.97 calls。分層結界短窗首尾都 33.39 FPS，calls 卻 140.01→105.46；關結界 35.92／88.90，受鏡位與招式階段混淆。原解析度 A/B/A 兩端 32.91→31.06（−5.62%）排除。沒有降質依據。

    **時間序列**。S4 依 sustained.buckets 每 10s 等權，0–20／20–50／50–120／120–180s 的 FPS 為 41.79／35.84／35.08／33.70，World 均值 12.81／12.54／15.86／16.38 ms，上傳 54327／51289／55565／55014 B/幀。首次掉速早於 World 升高，上傳、熱態及同步等待各自影響未分離。S4 的 heartbeat 6392 列、180.09s，18 桶合計 6387 列。總量取 baseline，不以桶均反推。

    **場景**。用下方 P1 的現役圖片與腳點框 CPU 算法，改取 stressTest.route 當鏡心，非實際逐幀相機。S3 (1177.27,1123.70) 林木 0.693 屏，S4 (2440,1800)、(2440,1940)、(2060,1940)、(2060,1660) 各 1.396／1.359／1.724／1.701 屏。四點平均 1.545（路景 0.768、背景 0.776、牆 0.001），約 2.23 倍。原圖過各自 alpha 門檻僅 0.363／0.383 屏。S3 Basic 合批與 S4 Lambert 投收影差異仍值得拆分。末幀 solids 9／128 是池內數量。缺逐幀位置、陰影刷新、材質與投影直方圖，無法把路線或透明覆蓋單獨定因。

    **唯一下一項，先證可行再施工**。baseline.uploadByKind 竹斬 239892480、竹筍 91054080，共 330946560／348956840 B（94.84%），texture.uploadReasons 僅竹筍 350208 B 為 cold，其餘 update。總上傳/幀是 S3 的 21.5 倍，沒有 FPS 換算關係。`game.js:10982–11065` 以 e、h.x/y、相對 rect、hazardRevision 送 local；預設單區半徑下限 110 推得 374×363，`hd2d/runtime.mjs:532–628` 以 .78 向上取 16 倍數得 304×288 RGBA，350208 B/張，恰為 685／260 張等值。actorSheets 依 owner＋kind 重用，尺寸、相對框、fontRevision、contentRevision 參與重畫。既有 remaining 分段、phase、strike、zones、direction 不改。相機與震動在投影端，與 S2 cam+view+shake 的 tileRect 不同。

    1. 只評估原尺寸 sheet 內局部上傳。先以實際 painter 追蹤本地 texel 外框，保留原清屏、繪製、UV 和頻率。warning WebP 原圖 alpha=0 占 65.73%／85.15%，不代表合成框。單區 145×46.8 半徑竹斬、半徑 50 筍，外擴 2 texel 後理論框約占 22%／8.25%，未含多區、碎片或切軸。`bamboo-art.js:paintHazard/paintCut` 的 HD local 傳 undefined 走 foreground 預設，並非 Canvas ground。筍僅 telegraph 走這張圖，斬 recovery 可能為空，仍須清掉前幀，不能改 pass。
    2. 僅對同 sheet、連續 revision、已知前後完整 bounds 的 update 試聯集，含 ring、土、旋轉、飛屑、濾波邊。cold、resize、重傳、換 owner、遺失紀錄或不確定範圍整張回退。沿用 renderer.state、flipY、五類帳本，另量截取與提交成本。真 GPU 同幀 A/A、A/B、回復逐像素 0，涵蓋橫直轉換、重鎖、震動、空幀及全部階段；故意漏清舊區須抓到殘影。以 `bamboo-combat.js:269` 原 contains／hit、傷害與時序逐 tick 對照。任一差異即停，通過才做同路線同鏡位 iPad A/B/A。未執行 GPU，未改程式，舊止損方案不重開。

  <a id="m6-5h-astra-20261225"></a>

  - **M6-S4-OVERRUN-ENTRY-FIX（12/25，DEV）**　精簡面板藏起場景選單後，主鍵讀到 off 會退到 late。僅 8857 私網或 loopback 精確 `/?dev=1&hd2d=s4br&perf=1` 的主鍵改「極限80怪+Boss（180秒）」，要求第四關 play、HD-2D、samples=0。沿用 general stress，固定 overrun、preset、512 玉、rank 5，持續 180000 ms，驗 81 個 tagged 敵人（含 1 Boss），再做隔離與妖刀 Lv1。8857 no-store 腳本 SHA256 與工作樹一致。實際 DOM 點按採模擬時鐘與負載，未量 iPad FPS。

  - **12/25 iPad 原檔（UTC，scratch/perf-reports）**　03-34-36-592Z `hd.v1c1a` 4/4，漂移 +0.1246%，35.9233／35.2550／35.9680 FPS。B 較兩端均值 −0.6907 FPS（−1.92%），低於 +1.2 FPS，合併臂停止，保留程式與 V1、C1a 個別紀錄。03-24-37-807Z 漂移 +11.667% 排除。03-31-16-558Z S3 `stressTest.sustained.trend` 首尾 58.41→52.61（−9.93%），舊 stable 門檻 −10%，未過現行 5%。不與 S4 15 秒窗直接比較。

  - **M6-5H-ASTRA-20261225｜P1–P4（12/25，HEAD 58e236c＋既有工作樹）**。本輪只修 DEV 面板、測試與交接。合併臂後續已止損，V2 已淘汰。以下校正先前「.32 造成稀疏」的推論。

    **P1｜可比範圍**。舊 iPad 180s 的 S3 55.20 與 S4 約 37.9 FPS 只可作背景。12/21 11-39-49 與 12/22 16-54-16 UTC 原檔已不在 50 檔內，版本、技能上傳、鏡位均未配對。現存 `scratch/m6-17r1-sakura-overrun-{A,B}.json` 是桌機 HeadlessChrome，calls 37.04／37.34、batches 26.04／26.34、末幀 solids 均 9，forest 僅 cold 7,673,856 B，不能與 Safari 相減。下表重算 S4 Safari、1762×1177、MSAA 0，A 取兩個基準均值，毫秒為 1000/FPS 的差。GPU timer 無樣本。

    原檔位於 `scratch/perf-reports/`，唯一例外是最早的有效隔離報告。為避開下次上傳的 50 檔輪替，原檔單份移至 `scratch/2026-12-23T17-43-02-939Z-m6scen-v3-msaa0-optimized.json`，移動前後 SHA256 均為 `30ce50e319c658249e0791c554b9663d85e4d9a208c84f69032843c695af6516`。

    |UTC 檔名前綴|A → B FPS|差值|判讀|
    |---|---|---|---|
    |12/23 17-43-02 m6scen|36.25 → 37.51／44.32|關景物投影 +3.5%／藏景 +22.3%|兩輪同序，漂移 −0.545%。藏景仍執行 putSolid、斷批，連投影一起消失，沒有分離 GPU 與提交成本。3s restore 44.15 不作基準。12/24 08-52-21 漂移 −18.09% 排除|
    |12/24 14-24-32 C1a|35.161 → 35.897|+0.736，約省 0.58 ms|calls 138.90→121.38，保留畫外投影|
    |12/24 17-34-23 V1|34.526 → 36.154|+1.627，約省 1.30 ms|僅關三層霧，world p50 13→13→13 ms，視覺待簽|
    |12/24 18-18-27 V2|35.049 → 36.256|+1.207，約省 0.95 ms|calls 139.13→101.87，batches 33.27→40.33，world p50 都 16 ms。未達 +2 且視覺否決，不重建|

    **逐路徑核對**。對照 Git 11ad907、HEAD 與工作樹。以下均指 HD 診斷路徑。

    1. `js/world.js:getChunk`、`stage-route-layouts.js:bamboo` 與 `game.js` 的 routeProps 包含障礙物外觀、牆與小景。`bamboo-art.js:backgroundForChunk` 額外產生不碰撞的背景，按座標和高度快取，每塊最多 7 件，避開站點與路徑。牆不等於 background。舊 V2 的 50 件是桌機凍結樣本，iPad JSON 沒有逐件身分或前後覆蓋，無法認定每窗數量或單一美術成因。
    2. `renderer.js:sakuraForestActors/publishSakuraScenery` 雙側格點、樹寬 350–490，接地陰影另送，答題區避讓，每幀可微擺。櫻屋、林、古樹、小景不命中 `hd2d/world.mjs:isSolid`。spriteMaterial 用 Basic、8 紋理槽、textureGrad、alphaTest .025、預乘混色、depthWrite 關。c-lite 預設開，.72 乘呼吸，腳點算 haze，三層霧預設關。S3 仍有地板 solid。兩關 `publish*Floor → runtime.tile` 依 stamp 變更重繪，有邊界留白，地面 Lambert 收影、寫深度。
    3. `publishBambooProp` 每幀依 propLayout 校正寬與腳點，答題 .16、遮玩家或 Boss .36、遠背景再乘 .85。前後景同為 keyed scenery。putSolid 重用 mesh/map，更新透明度、色調和保護，Lambert DoubleSide＋forceSinglePass、alphaTest .12、透明不寫深度、投影且收影。`scratch/m6-s4-c2-proof.json` 三幀 visible 124/121/121 均 singlePass，hazeOn 66/63/60。256 格相機或有序 caster key 變更才要求刷新，非每幀全刷。兩關依 pass、depth、order 保序，非地面 solid 中斷批次，sprite 則看 ember、容量與新貼圖是否超槽。C1a 僅讓確定畫外主 pass 不中斷，保留 shadow layer。
    4. `contract.mjs:sceneDepthCue/depthProtection` 與 world 的 sceneryMaterial/atmosphereMaterial 顯示 S4 原本就有遠色混合最高 .30 和光照後的 bamboo-lite .32，另含近景與側緣調整。玩家 165–300、Boss 195–340 保護大氣效果。sprite 在腳點混色，與逐片元世界深度、光照、投收影、alpha 門檻及合成次序同時改變，.32 只混 RGB。V2 已刪，缺獨立消融，不把明暗差或消失感歸給單項。V1 僅隱藏霧面，保留 scene.fog。
    5. **CPU 投影代理**。取現役圖 alpha、world seed 587／719，spacing 1.2、tilt .60、900×600.877，兩關 z=1080/1800/2520，S3 x=1125/1350/1575，S4 x=1350/2250/3150。每 2 單位以腳點直立框最近鄰取樣，重疊累加。S3 林＋古樹平均 12.2 框、0.866 屏，原圖 alpha 過門檻 0.405 屏；S4 路景／額外背景／牆 0.874/0.802/0.245，共 35.9 框、1.921 屏，過門檻 0.440 屏。過門檻 ≥2 層面積 S3 11.9%、S4 8.9%。優先量取樣至 discard 前成本。未計房屋、S3 小景、動態避讓、翻轉擺動、濾波、裁切條帶與實際光柵，非 GPU overdraw 實測。scenery 排除在擴充 sprite 裁切外，不直接套用 atlas。

    **P2｜合併臂歷史契約，已止損**。8857 私網 `/?dev=1&hd2d=s4br&perf=1` → 第四關遊玩中 → 效能實驗 → S4 V1+C1a 合併 A/B/A。90s 暖機＋15s×3，81 tagged＋1 Boss＋512 玉，霧 3/0/3、C1a 關/開/關，中窗畫外斷批逐列 0，丟樣／重設／新增 loss 皆 0、觸控 ≤96 MiB、漂移絕對值 ≤5%。低於 +1.2 FPS 或視覺否決即停。以單臂 +0.74 至 +1.63 作觀察尺度，合併可能無益或負收益，不相加。通過再做同裝置同版本兩關 180s overrun＋Lv1，同 backing、隔離存檔、路線分桶，核對 camera、每類覆蓋、shadowRefresh、五類上傳和 CPU 分位。S3 使用 8858 `/?dev=1&hd2d=v08&sakuraLan=1&perf=1`，兩埠本輪均未監聽。應對齊量測、保序、生命週期與預算，保留各關光影、霧、碰撞、遮擋，不移植整套材質。無新無損候選，不重試 C1b、C2、solid cull 或舊合批。

    **P3｜S5–8**。12/23 `p1-<stage>-180000ms` 四份桌機 HeadlessChrome、18 桶、MSAA 0、96 MiB，取 sustained baseline，非生命期。依序為 S5/S6/S7/S8。第一優先查 `game.js` Boss crop 與 kyotoCrossing/snowTemple/lateStage 的 local raster，boss 佔上傳 64.13/63.47/63.82/63.89%，招式 34.05/34.75/34.77/34.72%。先核內容 revision 與世界錨點，再決定是否能重用，不能據此斷定 FPS。其次 S5、S7 的最高桶均 95.97/94.77 MiB，S6、S8 為 83.14/83.34，均值不能驗證瞬時峰值。持續窗驅逐 23/0/1/0，僅 S5 重傳 2 次共 900,240 B。沿用 trimToReserve，保護本幀及 solid，換王釋放舊 atlas，分 cold/update/resize/switch/reupload。再查 publishKyoto/Snow/Ferry/YomiProp 共用 scenery，依 0–2 行列 routeProps 的 terrain WebP 抽樣 16/11/15/12 種，原圖 alpha <.12 面積 38.0/45.8/42.3/46.5%，另 7 種在 houses，未納入。逐鏡量投影再排序，不依檔案數降畫質。

    S2 `game.js` 的 1500 單位 tile 起點含 cam、view、shake，runtime.local 將起點與尺寸寫入取樣，30Hz revision 仍會變更。`scratch/gpu-oracle-portsub-result.json` 證明固定網格 subimage 位元相等且負控有效，不能推到世界網格。世界固定格只可重定位顯示，保持原判定物件、tide 全域 lateral、警告順序、前後髒區聯集與 gutter。分數相機／震動／跨格／縮放改變取樣相位，未證可保真。先驗同幀 A/A、A/B、回復逐像素 0、判定與受傷時序一致，故意漏前幀或錯一 texel 必須檢出，再看移動時實際 update 節省，否則停止。未改 S2 程式。

    **P4｜已測試**。修正 `js/port-performance.js` 漏登合併鈕 caption、窗內停止、取樣缺欄及還原證據。初次掛載測試先重現 undefined，修後模擬面板涵蓋三窗、缺斷批／預算、無還原證據、中止。node --check、聚焦 107/107、npm run test:current 2384 PASS／0 FAIL／1 既有 B16 TODO、asset_registry.py --check 1982 檔／163 aliases 通過。未改戰鬥、資產、正式預設或部署，未做 GPU／iPad／美術驗收。

  - **M6-5H-RESUME-20261225｜R1–R4（12/25，Glimmer 唯一 writer；未 commit/push/deploy、未改正式 gate 預設／美術／戰鬥／妖毬）**。**R1 LAN 恢復**：開工前 8857／8858 均未監聽；以 Orca 可見獨立 terminal（8857 `term_9a656264`、8858 `term_719bb830`，`YOKAI_PREVIEW_HOST=0.0.0.0`）以現行碼重啟，兩 exact URL（`192.168.50.107` 與 loopback）GET 200、index byte-identical（33,563 B）、`js/dev-mode.js` SHA256 與磁碟相符；gate 逐行核對：8857 `isBambooLanHd`→`s4br`／鍵 `yokai-hd2d-s4br-bamboo-maze-lan-v1`，8858 `isSakuraLanHd`→`v08`／鍵 `yokai-hd2d-v08-sakura-pass-lan-v1`，皆隔離於正式鍵。**R2 合併臂**：`startV1(...,combo)` 同窗 `setC1aSkip(mistOff)`＋`setV1MistOff(mistOff)`、中窗須 `offscreenBatchBreaksMean===0`、finally 還原並以 `v1MistEvidence`／`c1aEvidence` 證還原、停止鈕經 `panelRunAbort` 於窗內檢查，聚焦 52/52 PASS，保留待 iPad、正式未開。量測口徑已完備不新增按鈕：共用面板「一鍵壓力測試」overrun 180s、seed 543、81 tagged＋Boss＋512 玉、Lv1 妖刀基準、MSAA 預設 OFF、觸控 96 MiB（`world.mjs` `touchDevice?96:160`）、10 秒桶、五類 `uploadReasons`、逐幀 `shadowRefresh`／`textureBudget`、`reportUploaded` 自動 POST；S3 經 v08 lab、S4 經 bambooLanPerf，`perfStageAllowed` 不放寬。**R3 S5–S8**：重算 p1 sustained 窗，boss update 63.5–64.1%、招式 kind（kyotoCrossing／snowTemple／lateStage）34.1–34.8%、每幀恆定 372,736 B。根因：五個 late-stage motion gate 皆需額外參數（如 `kyotoCrossroads=1`），plain `dev+hd2d=v09..v12[+perf=1]` exact 集合不容、且 DEV 下 `bossTrialFormalMotion` 為 false，故 `frame()` 永回 null，`game.js:11715` fallback `local("boss")` 以 `contentRevision=null` 致 `runtime.mjs:585-595` `stable` 永 false、每幀重繪 revision++。修復（同 M6-S4-PERF-01）：五 gate 以 `hd2dLateStage(loc)` own-stage 准入 plain HD lab 入口，版本／埠／存檔鍵不變、LAN 與多餘參數 fail-closed；serve-tilt 檔案閘同用此 gate，game.js 預載鏈不變。新 `tests/m6-s5s8-late-stage-boss-motion.test.cjs` 3 項＋既有 motion／lab 測試 110/110 PASS。景物 sustained 窗僅 cold、非持續上傳來源；S5 桶峰 100,635,828 B 為 trim-to-budget 貼頂；招式 kind generic revision 含 `elapsed*30`（`game.js:11042`），painters 混用 h.t／remaining，未以 CPU／oracle 證明可量化故不動。**待實機**：8861–8864 各重跑 180s 驗證 boss update 歸零（本機不跑重型 GPU 壓測）。**R4 統一守則**：前四／後四只統一量測與生命週期（單一 `world.mjs`／`runtime.mjs`、預算、五類帳本、exact 入口、隔離存檔、MSAA OFF、trimToReserve、波次生命週期既有測試），不統一美術材質；未發現可安全清理的失效入口／廢代碼，未刪原始報告／原稿／alias；無空目錄。驗收：`npm run test:current` 2388 項、2387 PASS／0 FAIL／1 既有 TODO；`asset_registry.py --check` PASS（1982 檔／163 aliases）；`git diff --check` exit 0；容量後 2,569,806,127／3,000,000,000 PASS。**R5**：無待實機可驗的下一個切片，結案。

  - **M6-S5S8-MOTION-VERIFY（2026-12-25，獨立驗收；僅 DEV，未 commit/push/deploy）**：五 gate 經 `hd2dLateStage` own-stage 准入 plain `dev+hd2d=v09..v12[+perf=1]`；LAN／公網／多餘參數 fail-closed；隔離鍵不變。五王 atlas 檔齊、SHA 相符，狀態仍為 STUDENT_TRIAL，非正式／美術核准。CPU：新測試 3/3、late lab＋motion 78/78。執行期 SwiftShader（4090 餘約 1.5 GiB，未跑硬體 GPU）：四關 exact URL 上 gate true、motion 模組載入、manifest／幀 200、`frame()` 對本王 idle 768×576 成功、對 wave-1 王回 null。`spawnPerfStressBoss` 固定 `waveIndex=1`：S5 錦幡伶、S6 雪衣姬、S7 水鏡巫女、S8 灰火祭姬，皆非 motion `supports()` 對象。故 15s overrun（seed 543、81＋Boss、512 玉、MSAA0、96 MiB）四關 valid，但 sustained `boss` 仍 372,736 B/幀；招式 kind 仍約 17–24 萬 B/幀。180s 未重跑：同一 fixture 不能讓 motion 王出場，無法驗證「boss update 歸零」。未改戰鬥／spawn／美術。另修 `tools/lab/hd2d-stress.cjs`：面板改 `<details>` 預設收合後，舊驅動找「效能實驗」按鈕會卡在隱藏的壓力場景 select；改直接 `panel.open=true`。失敗原稿 `2026-12-25T00-55-58-985Z-…FAILED.json` 保留。15s 收據：S5 `2026-12-25T00-58-08-205Z`、S7 `01-04-39-461Z`、S6 `01-08-47-773Z`、S8 `01-12-47-656Z`。軟體 FPS 不外推 iPad。驗收：`npm run test:current` 2389 項、2388 PASS／0 FAIL／1 既有 TODO；`asset_registry.py --check` PASS（1982 檔／163 aliases）；容量 2,571,096,854／3,000,000,000 PASS；`git diff --check` exit 0。

  - **M6-S5S8-WAVE1-RASTER-FORENSICS（2026-12-25，僅 DEV 鑑識，未施工、未 commit/push/deploy）**：overrun 第二王錦幡伶／雪衣姬／水鏡巫女／灰火祭姬走 `game.js:11715-11736` `local("boss")`，`contentRevision=null`，rect 固定 `[-394,-285-foot,788,370]`。`bossCrop` 只裁夜行町鬼，這四王不裁。`runtime.mjs` actor 0.55 倍：448×208×4＝**372,736 B**，與 15s 每幀 `uploadByKind.boss` 相符。`drawMonster` 在 `allowsMotion()` 下對 Boss 施加連續 bob（`sin(elapsed*5+wob)*2`）與呼吸縮放（`sin(time*2.6)*0.04`），並依 telegraph／active 切 windup／action 原圖；flash 另加白剪影。SwiftShader 短窗：四關各 35 對相鄰幀，**0 對像素相同**；同相位仍 29/29 全變，diffPx 最少 1216／2323／2424／2940。故「相同內容無損重用」不成立。改 GPU 靜態原圖會拿掉 bob／呼吸／pose，屬移除動畫，不做。局部上傳或有 dirty 區，但尚無同幀零差＋負控，不施工。15s 峰值皆 ≤96 MiB（S5 餘 152 B、S8 4020 B、S7 133004 B、S6 約 10.9 MiB），baseline 窗 eviction／reupload 0、losses 0；生命期淘汰見於暖機／隔離，重傳為 katana-ward（S8 另有 player），未證預算 guard 缺陷，不改上限。未重跑 180s、未換 fixture、正式未開。回歸 2388/0/1、清冊 PASS、容量 2,571,099,384／3,000,000,000 PASS、`git diff --check` exit 0。

  - **M6-S4-PERF-PANEL-CLEANUP + PARITY-V2-DEV（2026-12-25；Grok 4.7 xHigh 唯一 writer；歷史測試，V2 已否決移除）**：V1 iPad 34.6384／36.1535／34.4137，+1.6274 FPS，漂移 −0.6488%，credible；美術未簽核。面板收合且狀態仍可見；M5-45／51 長套件移出進階區。V2 僅 background 竹改 bamboo-bg＋既有 sprite-haze；前景／建物／角色維持 Lambert。凍結 oracle A/A 0、回復 0、A/B 364,239 px／maxDelta 137；overrun 移動後 A/B 309,261／maxDelta 243，可見投影 128→78。桌面面板 m6v2-v1 credible，calls 120.16→95.16，FPS 不外推。回歸 2386/0/1。實機 <+2 FPS 或視覺否決即停。
  - **M6-S4-PARITY-V1-DEV（2026-12-25；Grok 4.7 xHigh 唯一 writer；可逆 DEV 診斷，待 iPad／視覺簽核）**：C2 iPad `2026-12-24T16-44-40-049Z` 43.1015／43.2240／40.9010，漂移 −5.1054% 不可信，不宣判收益或下降；無損 Lambert 停止。C2 OFF、C1a 暫候選、C1b 停損。無既有 S4 mist 隔離報告。V1 複用 isoCase mist 藏層，DEV 閘精確 s4br+perf=1+MSAA OFF，預設 3 層霧仍開。保留 scene.fog、bamboo-lite、光影戰鬥。桌面凍結 oracle：A/A 0、回復 0、關霧 405,953 px、藏景 591,254 px；player／solids 不變。面板 `m6v1-v1` credible 漂移 +0.0007%，mistLayers 3→0→3，calls 122.12→120.28；桌機 60 FPS／160 MiB、`withinTouch96=false` 不外推。回歸 2383/0/1。實機 <+1.2 FPS 或視覺否決即停。V2 未做。
  - **M6-S4-C2-LOSSLESS（2026-12-24；Grok 4.7 xHigh 唯一 writer；合格組合 DEV OFF，可交 iPad）**：先源碼與真場景證明。S4 預設 bamboo-lite；Lambert 序為 map→alphatest→lights。真場景可見 scenery 121–124、hazeOn 60–66、drAnchor.z=1、DoubleSide。獨立子項：depthHaze 後置 alphatest（localFade 仍在 discard 前）、flat vertex drProtect、平直竹景 FrontSide 且 shadowSide=DoubleSide；各凍結＋40 幀 A/A・A/B・A/B/A 全 0，藏景負對照 >49 萬 px。點光：cutoff 外貢獻為 0，真場景 anySkip 全可見竹景、allSkip 92–96；候選 shader 即使強制 mask=31 仍 345,750 px／maxDelta 248，排除並刪除候選。組合三合格項 oracle 全 0。桌面有頭 `m6c2-v1`（`2026-12-24T15-03-04-786Z`）credible 漂移 +0.124%、4/4、81＋Boss、512 玉、MSAA 0、loss 0；calls 122.82→123.13，FPS≈60 不外推。預設 OFF。C1a 暫候選保留；C1b 停損 OFF。C3 未做。回歸 2381/0/1。
  - **M6-S4-C1 iPad 原始報告（2026-12-24，未改寫）**：C1a `2026-12-24T14-24-32-470Z-m6c1a-v2`：35.232／35.897／35.089，+0.736 FPS／+2.09%，calls 138.90→121.38、batches 32.77→26.45，漂移 −0.406%；4/4、81＋Boss、512 玉、MSAA OFF、零 loss、96 MiB。C1a 保留 DEV OFF 暫候選，不宣稱長局達標。C1b `2026-12-24T14-28-11-986Z-m6c1b-v2`：38.285／36.074／37.588，−1.862 FPS／−4.91%，影刷新 39.52%→42.51%，漂移 −1.821%；同樣 4/4 與 96 MiB。C1b 停損保持 OFF；依賴深故先留程式，不刪報告。
  - **M6-S4-C1-R2（2026-12-24；Grok 4.7 xHigh 唯一 writer；候選維持 DEV OFF，待 iPad）**：修正 C1 驗收缺口。`startC1` 每窗 exact 81 tagged＋Boss＋512 玉、preset、HD-2D、MSAA OFF、零新增 context loss、隔離存檔、可見性全程、樣本／臂活性；C1a/b 互斥，finally 雙關。GPU 預算讀 `textureBudget`，未知不可假過；桌機實值 160 MiB、觸控 96 MiB 分列。C1b 每窗記 `shadowRefresh` 計數／比率，不以 FPS 當正確性。`oracleC1b` 不再先刷 cache：自然 cache hit 對同幀 forced reference；覆蓋跨 256 格、順序反轉、同集合陰影變化；stale 負對照 322,467 px。真 GPU D3D11：C1a 同幀全 0；C1b 90 幀 cache-hit diff 0。桌面有頭面板 `m6c1a-v2`／`m6c1b-v2` 上傳 credible，漂移 0.0005%／−0.12%；C1a batches 31.49→26.16、calls 122.05→102.89、畫外斷批→0。桌機峰值貼 160 MiB、`withinTouch96=false`、FPS≈60 不外推。C1b 本窗 refresh 比率 22.6%→23.0%，未見下降。預設 OFF。C2／S2 未動。回歸 2379/0/1。
  - **M6-S4-C1-LOSSLESS（2026-12-24；Grok 4.7 xHigh 唯一 writer；候選維持 DEV OFF，待 iPad）**：先獨立驗證 Neon C1a。舊 C1b oracle 每次 redraw 強制 `shadowMap.needsUpdate=true`，零 diff 只證明重建後畫面一致。R2 修訂見上條。
  - **M6-S2-PORTSUB-R2（2026-12-24；GLM-5.3-Flash Nvidia 免費路線唯一 writer；定向修正一輪，證據式止損）**：接續 R1，修監工查核指出的 `world.mjs` GL state bug 並建置真 GPU oracle。**已修（真 WebGL2 重現→修正→gl.getError()==0 驗證）**：R1 的 `gl.getParameter(gl.TEXTURE_2D)` 非合法 pname（實測 INVALID_ENUM＋null），其 null「還原」會把 unit 綁到 null 造成 Three state cache 錯位——改為**全部經 `renderer.state.bindTexture`/`state.pixelStorei`**（Three cache 一致，無需還原），UNPACK_ALIGNMENT/ROW_LENGTH/SKIP_PIXELS/SKIP_ROWS/FLIP_Y/PREMULTIPLY/COLORSPACE_CONVERSION 全顯式設定，texSubImage2D 後 `gl.getError()` 閘門（非 0 即退整張上傳並記 `__PORT_HAZARD_SUB.glErrors`），全函式 try/catch（失敗不假報 savings）。**真 GPU oracle（scratch/gpu-oracle-portsub.cjs＋result JSON，真 WebGL2＋真 painters＋真 GAME_GEOMETRY bounds/聯集）**：同 source canvas/幾何/鏡頭時間，full（texImage2D）vs sub（texSubImage2D 聯集區）同畫面逐位元比較——**flip 錨定（紅方塊 y→H−1−y 實證）、telegraph/active/recovery alpha 漸變、tide 帶推進（騰空區域重上傳）、多 hazard 聯集、A/B/A、錨點位移、tag loss、resize 全部 maxD=0／diffPx=0；負控制三枚全被咬住**（故意縮小 dirty rect 53,629px、錨點位移 naive 4,825px、tag loss naive 5,911px）——oracle 有牙。**過程中 oracle 抓到並修掉 R2 自身真 bug**：`portSubTexelRect` 只回 {x0,y0,sw,sh} 而 `world.mjs` 仍取 `H−y1`→NaN→INVALID_VALUE 靜默整張退回（helper 改回含 y1）。**新增守衛（live trail 實測驅動）**：tag record 遺失後（bounded 64／>60 幀閒置清除）fresh record 首次 update 強制整張（否則舊 cast texel 殘影——naive 對照 5,911px 實證）；**核心發現（誠實）**：live overrun fixture 的 bail trail 顯示 **`anchor-moved` 每幀觸發**——port-hazard tile 的世界錨點（tileRect）內嵌相機＋view＋shake，相機/暴風搖動每幀位移→聯集每幀失效→整張退回——**portsub 的節省只存在於相機完全靜止時；live 實況（相機跟隨玩家＋暴風搖晃）下節省≈0**（v3 live 窗口 −3~−9% 波動即殘餘靜止段）。**結論（止損）**：機制位元等價已由真 GPU oracle 證實，但「相機錨定 tile 網格」使候選在實況下無淨收益——**候選維持 DEV OFF，不得宣稱可交玩家驗收**；有效方向（世界對齊 tile 網格，使 sheet 錨點與相機解耦）屬架構變更，另案決策，證據（oracle＋trail）留存供 Neon/Grok 獨立鑑識。**驗證**：聚焦 64 PASS、`npm run test:current` 2,372 PASS／0 FAIL／1 既有 TODO、容量 2,570,661,352／3GB PASS、`git diff --check` exit 0；live 桌面 m6port-v3（headless 非 iPad）：portsub 窗口無殘影、0 fallback/0 pageerror、MSAA OFF、losses 0。R1 的「面板 −5.6%/−10.6% 上傳下降」解讀撤回：該下降來自殘餘靜止段與跑次變異，非穩定節省。S4 Neon 已結案不併行。
  - **M6-S2-RASTER-LOSSLESS-R1（2026-12-24；GLM-5.3-Flash Nvidia 免費路線唯一 writer；HEAD `58e236c`、50 dirty 起接，全數疊加於既有 dirty 檔＋新增 1 檔聚焦測試；容量後 2,573,425,360 PASS）**：S2 `port-hazard` 根因定位＋無損部分上傳候選。**根因（iPad `2026-12-24T09-09-12-187Z` 原始檔＋逐行查核）**：port-hazard update 3,887,528,960B＝全程上傳 99.8%；視野 <span=1500 → 單一 tile=全視野 sheet、每 update 恰 1,111,040B（496×560 含大量 alpha-0）；相機全程靜止且 rect [0,0,tw,th] 與相機無關——驅動是 flush batch revision 尾端 `@elapsed30`（`game.js` flush），cast 期間 30Hz 重繪為 noink pulse 內容必需，每次整張上傳；凍結 −95% 上傳僅 +5.5~8.5% FPS，與 FILL-RASTER 上傳非比例因果一致。**候選 portsub（DEV isoCase，預設 OFF）**：`world.mjs::textureInner` 對 port-hazard 的同尺寸 UPDATE 改以 `texSubImage2D` 只上傳「前次∪當前 painted-content bounds」texel 區，sheet quad/canvas 尺寸/texel 格不變。**驗證**：聚焦 24 PASS、`npm run test:current` 2,372 PASS／0 FAIL／1 既有 TODO、容量 PASS；桌面真面板 m6port-v2（headless 非 iPad）credible 漂移 −1.50%、正確性 13/13。**R2 修訂**：R1 的 `getParameter(TEXTURE_2D)` 為非法 pname（監工查核指正，R2 已修）、「面板上傳下降」解讀已撤回（見 R2 條）——位元等價與 live 節省以 R2 的真 GPU oracle 與 bail trail 為準。
  - **M6-AWAY-PERF-PREP（2026-12-24；writer `opencode/muse-ember-1.1-free` 唯一 writer；HEAD `58e236c` 不變，原 45 dirty 全保留，本輪僅疊加於既有 dirty 檔並新增 3 檔測試相關變更至 48；容量前 2,576,433,019 PASS）**：
    - **B1 S2 同局交錯隔離面板（桌面驗證，iPad 未測、不外推）**：新增「S2 雨港隔離」按鈕（`m6port-v1`），僅於既有精確白名單入口 `8857 ?v06Export=1&perf=1`（`isV06LanExport`＋`perf=1` 單次）掛載，點擊時再驗 `rain-port`／play／HD-2D／MSAA OFF，fail-closed；預設 OFF。fixture 以一般壓測 `configure(overrun)` 一次套用（rain-port 無 `restartOverrun`，面板明示不呼叫、`restartUsed:false`），50s 暖機（丟棄）＋2 循環×15s 同局交錯 `baseline/raster-freeze/port-terrain-off/rain-off`（每窗丟首 1.5s、未四捨五入漂移）、`warning-diagnosis` 僅觀察窗、`restore` 3s；`finally` 無條件還原點擊前 config。機制：raster 凍結重用既有 isoCase raster（`runtime.mjs` 閘門僅放行 `rain-port`＋v06 LAN perf＋`msaa≠1`＋`raster|portterrain` 兩值）；濕地 shader 臂新增 world isoCase `portterrain` 僅歸零 wet `strength/water/night/mist`（lamp/bank 不動，正式路 `isoCase=null` 零行為變更）；雨臂用既有 `rain:false` config。**warning art 臂跳過**：兩素材清冊狀態均 `legacy_unmigrated`（未核准），依授權僅診斷不切美術——`HARBOR_WARNING_ART` 全程未載入／未指派，正式美術路徑零變更，歸因以既有 hazardAttribution 觀察窗記錄（本輪桌面窗有歸因資料回傳）。**桌面真面板驗證（8857 現行碼重啟後、LAN IP、SwiftShader，非 iPad）**：負控（S1 點擊拒絕「請先進入第二關」且 config 未變）；主跑 `credible=true`、兩基準漂移 **−1.35% ≤5%**、正確性 11/11（含 rasterFrozen／四 wet uniform 歸零實證與 restore）、`losses=0`、`samples=0`、0 pageerror、面板自動 POST **200** 落檔 `scratch/perf-reports/2026-12-24T04-04-32-328Z-m6port-v1-msaa0-optimized.json`（保留為收據）；桌面量級 baseline 上傳 ~431–625 KB/幀 vs raster-freeze ~0–2 KB/幀（方向證據，FPS ~13.4 係軟體渲染，不作瓶頸結論）。存檔僅 `yokai-delivery-v06-lan-export-v1` 隔離鍵。**已驗證 S2 入口按鈕**：`http://<LAN-IP>:8857/?v06Export=1&perf=1` 進第二關 → 效能實驗 →「S2 雨港隔離（同局 50s 暖機＋15s×8…）」；真 iPad 結果待玩家同鈕複跑（漂移門檻同上）。
    - **B2 S4 `routePropMargin 650→320`：未實作（無保真證據不施工）**。前提證據存在（M6-NIGHT-GPU-P1 幾何 oracle：全關最大陰影水平位移 280.1px＜320，見上文 M5-51 條），但授權要求的保真證據為「真移動＋跨陰影邊界＋最壞地圖逐幀像素對照」尚未取得，前提不等於像素證明；`shadowKey` 穩定依授權另立獨立臂不得合併判因，本輪亦未啟動。剩餘契約（下次另案）：DEV-only 可逆開關（預設 OFF，僅 s4br LAN perf 入口）→ 桌面真移動跨陰影邊界逐幀 readPixels 對照（margin 650 vs 320、A/A 與負控同前例規格）→ 通過才談 iPad 入口；未通過即移除候選。禁重做 batch／alpha geometry／world cull 三輪止損方向。**S4 入口按鈕本輪無變更**：既有「S4 scenery 隔離（m6scen-v3）」按鈕與 8857 s4br 入口維持原樣，未重驗、未新增。
    - **B3 S3 私網閘口：確證漏洞並最小收緊**。原 `hd2dLabVersion` 對私網 `8858 ?dev=1&hd2d=v08`（無 `sakuraLan`）回 `v08` 且用 loopback 隔離鍵（fail-open，與 M6-16 設計不符；8858 目前僅 loopback bind，故現行暴露面受限但閘門本身有洞）。修法單行：plain v08 加 `isLoopback` 限制，私網僅 `isSakuraLanHd`（`sakuraLan=1`＋專用 `-lan-v1` 鍵）可入，loopback 入口與 `sakuraBossTrial`（本就 loopback-only）不變；v07 同型 plain 分支本輪不在授權範圍，未動（其存檔鍵本就隔離，另案處理）。測試同步：`tests/hd2d-public-entry.test.cjs` 期望改為 loopback-only、`tests/m6-16` 新增 B3 負例（私網 plain／plain+perf 均 null 且非 v08 鍵；loopback 與 sakuraLan 正例不變）。
    - **Boss atlas 軟保護（僅證據／優先序，未改 production）**：Neon 報告 S2 180s 窗 boss 重傳 4.35MB、`contract.mjs coldTextureCandidates` 僅認 S1 夜町 Boss atlas。結論僅排序建議：若後續另案擴及 S2–S4 bosses atlas 路徑，須先以同口徑 iPad 窗證明確有重傳再改 LRU 順序（96 MiB 硬限不動）；本輪零 eviction 邏輯變更。
    - **B4 收尾**：探針腳本與 2 張診斷截圖、驗證腳本已刪（可重製暫存不留存）；原始 perf 報告（含 S2 3.796GB 原檔）與本輪 m6port 桌面收據保留。`npm run test:current` **2369 tests／2368 PASS／0 FAIL／1 TODO exit 0**（+5 B1 新測＋1 B3 新測，含 1 項 comparisons 清單形狀同步）；`asset_registry --check` PASS exit 0；容量後 **2,570,482,062／3,000,000,000 PASS exit 0**；`git diff --check` exit 0；`js/tests/tools/docs` 無空目錄。本輪程式變更僅 `dev-mode.js`（B3 單行＋註解）、`port-performance.js`（B1 comparisons 加 `portterrain`、面板 runner 與 POST 鏡像）、`hd2d/runtime.mjs`（B1 isoCase 窄閘）、`hd2d/world.mjs`（B1 portterrain 歸零），全數疊加於原 dirty 檔，未改玩法／碰撞／戰鬥／已驗收素材。服務註記：8857 舊程序三枚（12/20–12/22 啟動，M6-11A 判定 stale）已停並以現行碼重啟單一 `0.0.0.0:8857` 服務供桌面驗證。未 commit／push／deploy、未開新 LAN、未改公開 gate、MSAA OFF／96 MiB 維持。

<a id="m568-final"></a>


- **M5-68 傷害數字 Atlas（待 iPad）**：沿用既有 Canvas Atlas 比較模式，正式預設維持原版。Atlas 只快取適合的全不透明數字，淡出、超出格子和非數字提醒仍走原描邊與填色。每頁最多 96 格，單張 1024×768 RGBA backing 為 3 MiB，字型載入完成或驗收結束時釋放。
  - [iPad 自動 A/B/A](http://192.168.50.107:8857/?v06Export=1&perf=1&msaa=0&autorun=m568)。進入第一關 HD-2D，固定種子 543、81 敵含 Boss、512 靈玉、MSAA 關閉、霧氣貼圖啟用及相同 backing。原版／Atlas／原版各暖機後量測 45 秒，以實際 Atlas 繪製與命中驗證模式，A2 相對 A1 的 FPS 漂移超過 5% 判無效。JSON 自動匯回 `damageTest`。繪圖 JS 沿用診斷的 world＋UI 計時，包含 HD 提交等同步呼叫時間。前景計時沿用 UI 合成區段，傷害數字另有獨立計時。
  - Playwright 從 DEV 逐一進入八關 Canvas，抽驗原字型、一般與暴擊尺寸、白／金色、上浮與淡出。八關原版複測與淡出對照皆逐像素一致，Atlas 不透明文字邊界與原版最大相差 1 px，筆畫抗鋸齒有差異。每關以 200 種數字測到 106 次淘汰（含暖機留存的兩格），峰值維持 96 格，清除後 backing 與格數歸零。
  - 最終 Chromium HD-2D A1／B／A2 實跑 45.01／45.00／45.00 秒，各 10 桶、0 pageerror、POST 200。平均 FPS 59.96／60.00／60.00，1% Low 55.44／59.43／59.47，P95/P99 均為 16.8 ms，基準漂移 +0.07%。繪圖 JS 均值 3.84／3.78／3.76 ms，UI 前景 0.49／0.48／0.48 ms，傷害數字通過計時區段 0.07／0.07／0.06 ms。Atlas 組有 12,050 次實際繪製、12,045 次命中、5 次建格、32,415 次回原路徑、峰值 16 格。三組 pollCost 為 90／91／91 次、總 6.6／6.1／4.7 ms。JSON SHA256 `3093b54efed58cc195b5a74b445e0e64f872912d18412c0790f8a157e6843212`。聚焦 74 PASS，完整回歸 2280 PASS／0 FAIL／1 TODO。

<a id="m567-final"></a>

- **M5-67（待 iPad）**：三層環境霧共用一張 256×256 R8 循環噪訊，單一 WebGL world 配置 65,536 bytes。兩個取樣保留原版頻率與權重。配置前從既有 GPU 預算修剪，首次上傳記為 `mist-noise/cold`。切換霧氣模式及重建 sprite 快取時沿用貼圖，釋放 world 時一併釋放。正式入口使用貼圖模式，`misttex=0` 只在 DEV 或精確通過白名單的 LAN 診斷網址生效。
  - [iPad 自動 A/B/A](http://192.168.50.107:8857/?v06Export=1&perf=1&msaa=0&autorun=m567)。進入第一關 HD-2D 後，暖機後依序跑原版程序／貼圖／原版程序，各 45 秒。固定種子 543、81 敵含 Boss、512 靈玉、MSAA 關閉、相同 backing。以 M5-66 增量輪詢量測，每幀核對實際霧氣、三層霧、MSAA 與尺寸，A2 相對 A1 的 FPS 漂移絕對值超過 5% 判整組無效。JSON 自動匯回 `mistTest`。
  - 八個 stage ID 的共用 WebGL 場景各實測一次 R8 上傳、一次釋放，重複繪製與 sprite 快取失效均為零霧氣上傳。定格 A1/A2 像素一致，A/B 平均通道差為 5.91/255，櫻花關專用霧為 7.555/255。噪訊兩軸跨邊界的相鄰值最大差 9/255，定格未見接線或明顯重複。這組檢查覆蓋共用渲染器與霧氣差異，第三至八關正式 Canvas 路徑維持原樣，完整場景與 iPad 觀感待人審。
  - 最終 Chromium 實跑 45.01／45.00／45.01 秒，三組各 10 桶、0 pageerror、JSON POST 200。A1／B／A2 實際模式各有 2697／2699／2699 幀，平均 FPS 59.96／60.00／60.00，三組 P95 幀距均 16.8 ms，基準漂移 +0.07%。貼圖總上傳量為 15,555,436／15,244,932／15,302,276 bytes，霧氣量測區間均 0 bytes，三組共用已暖機的 65,536 bytes 霧氣貼圖。各輪詢 91 次，總耗時 6.0／5.8／5.6 ms。JSON SHA256 `66412819b561102134ded33476540d27ecccc85127604ac687003f6c960d4507`。聚焦 69 PASS，`npm run test:current` 2280 PASS／0 FAIL／1 TODO，退出碼均為 0。

<a id="m566-final"></a>

- **M5-66（2026-12-20，待 iPad）**：第一關 HD-2D 進入遊玩後，自動執行同一套 overrun 診斷。[`autorun=m566` 跑 120 秒](http://192.168.50.107:8857/?v06Export=1&perf=1&autorun=m566)，[`autorun=m563` 跑 600 秒](http://192.168.50.107:8857/?v06Export=1&perf=1&autorun=m563)。兩組皆為 10 分桶。iPad 使用 LAN HTTP 時請保持前景並避免鎖屏。
  - 每 500 ms 透過 `pollRows` 只複製和處理新增的 HD 幀，負載快照只讀取壓測所需欄位，保留敵群標記與 Boss 的逐隻驗證。完整報告於邊界與匯出時組裝。JSON 自動回傳至 `scratch/perf-reports/`，`longRunTest.pollCost` 記錄輪詢次數、總時間、平均、最大值及取樣處理總時間，毫秒不含等待。
  - 本機 Playwright／Chrome 經現行 8857 入口，以 Canvas 鍵盤操作進關並等候實際時長，退出碼 0。兩組 `valid:true`，各 10 桶、POST 200 且確認落檔，0 pageerror、0 重傳。
    - 120 秒實跑 120.01 秒、6,199 幀，51.66 FPS，後段對前段 +17.76%，超過 5% 漂移門檻。輪詢 231 次，總 16.7 ms、平均 0.07 ms、最大 0.6 ms、取樣處理 5 ms。JSON SHA256 `4be9ece01e4afa634d3e393864b84fd89530e6ef84c69a6dd3eb402aa4be01e5`。
    - 600 秒實跑 600 秒、35,990 幀，59.99 FPS，後段對前段 +0.10%，首尾桶 +0.22%，通過 5% 門檻。輪詢 1,188 次，總 63.4 ms、平均 0.05 ms、最大 0.5 ms、取樣處理 13 ms。JSON SHA256 `8c8b2c508121567d8d8cbf39aaffcaaf114089c49c983421c08ae9360eaef0e4`。
- **M5-62／M5-63（2026-12-20，DEV 診斷與驗收已就緒，正式版預設未改、未部署）**：
  - **實機 2×2 交互證據（iPad Safari、1026×685 DPR2、backing `1762×1177`、overrun 81 敵含 Boss＋512 靈玉、30 秒/組、貼圖重傳 0）**：
    - `MSAA ON (samples=4)`（`scratch/perf-reports/2026-12-20T10-26-09-038Z-m551-v1-iso-optimized.json`）：`baseline` 39.01、`foreground` 57.64、`mist` 43.39、`shadow` 43.91、`baseline-final` 41.28 FPS（雙基準均值 40.14 FPS、漂移 +5.82%）。
    - `MSAA OFF (samples=0)`（`scratch/perf-reports/2026-12-20T10-55-36-954Z-m562-v1-iso-msaa0-optimized.json`）：`baseline` 54.85、`foreground` 58.89、`mist` 57.47、`shadow` 54.16、`baseline-final` 51.77 FPS（雙基準均值 **53.31 FPS、+32.8%**，1% Low 18.9→26.77，over25ms 553→46，漂移 −5.62%）。
    - **交互機制**：單開 MSAA 關前景僅 17.35 ms（57.64 FPS）、單開前景關 MSAA 僅 18.76 ms（53.31 FPS），但兩者同開跳升至 24.91 ms（40.14 FPS），存在 **+5.78 ms/幀非線性交互懸崖**（Apple TBDR 4x MSAA resolve 與全螢幕 1762×1177 透明 2D Canvas 疊層合成疊加突破 16.67 ms VSync，造成 `outsideCallback` P50 17→5 ms 落差）。關閉 MSAA 後，`shadow` 幾乎無額外收益（54.16 FPS），`mist` 仍可再省約 1.36 ms（57.47 FPS）。
    - **基準漂移 5% 硬門檻**：兩輪 30 秒實機漂移皆略超 5%（+5.82%／−5.62%），`compareIsoRuns` 與 10 分鐘驗收已統一鎖回嚴格 5% 門檻（`BASELINE_DRIFT_THRESHOLD = 0.05`），不得放寬；需靠 10 分鐘實機確認是否熱衰退或穩態收斂。
  - **DEV 畫質對比與本機量測（非 iPad 人眼替代）**：`HD2D_V04R.setMsaa(bool)`（僅限 DEV／LAN perf 路由，公開路徑無效）以既有 `release()`＋`create()` 原地重建 WebGL 上下文，於同一畫面即時切換 MSAA 開／關，面板頂部提供定格對比、巡邏移動對比與即時 `glAttrs` 讀數。本機 Chromium 靜止暫停幀 `#hd2d-world` 像素對照（1762×1177，排除動畫噪訊）：全畫面均差 `0.557/255`（>12 僅 0.456%）；**角色與技能**均差 `0.016/255`（>12 僅 0.0002%，與對照組同級）；**地形**均差 `0.069/255`（>12 僅 0.02%）；唯一可測差異集中於**建築區**（均差 `1.392/255`，>12 約 1.18% 對照 0.15%，主因斜向實心建物 quad 邊界）。移動四幀高頻邊緣梯度（23.68–24.83 vs 23.52–25.95）未見顯著閃爍放大；實際觀感須以 iPad 實機人審為準。
  - **八關共用 MSAA 設定可行性評估**：八關 HD-2D 全部共用單一 `world.mjs::createWorld()` 的 `WebGLRenderer`，且全場景只用正交 `PlaneGeometry`（無 3D 模型幾何、無 `LineSegments`），所有角色／技能／特效與建築外輪廓主要由 RGBA raster 貼圖＋雙線性濾波抗鋸齒，非依賴硬體 MSAA；`floorTarget` 本身 `samples=0`。因此技術上八關共用同一 MSAA 開關**高度可行、零架構重構**，僅須人審確認以下高對比／細邊關卡風險：S1（屋簷斜邊／燈籠邊）、S2（濕地／碼頭直邊／礁岩）、S3（細櫻枝／花瓣）、S4（細竹幹群，最需防移動閃爍）、S5（高密京都屋瓦）、S6（白雪×深色屋頂高反差邊）、S7（棧橋／岸線）、S8（暗墨高對比邊緣）；桌機 DPR=1 與觸控 DPR=2 畫質容忍度不同，正式升格前不得逕改正式預設，須先通過 iPad 畫質人審與 10 分鐘 5% 衰退驗收，未來若升格建議優先採觸控（DPR≥2）或逐關驗收後統一配置。
  - **iPad 驗收入口（LAN 8857 隔離 QA 存檔，不改正式版）**：
    - 畫質即時對比（免捲動，面板自動展開）：`http://192.168.50.107:8857/?v06Export=1&perf=1&compare=msaa`（或初始關 MSAA：`&msaa=0&compare=msaa`）
    - MSAA=0 一鍵 10 分鐘完整跑關驗收（進第一關自動開跑、10 分桶、5% 衰退門檻、自動匯回）：`http://192.168.50.107:8857/?v06Export=1&perf=1&msaa=0&autorun=m563`
    - 手動按鈕（面板頂部同時提供 M5-62、M5-63 10 分鐘與 MSAA 切換）：`http://192.168.50.107:8857/?v06Export=1&perf=1&msaa=0`

- **M5-52（2026-12-20，未部署、待 iPad A/B/A）**：M5-51 實機 baseline 42.24／overdraw 57.35／mist 37.68／buffer 37.77／sort 40.40／foreground 約 45／logic 60（原工具以 hud-offset 誤判無效，M5-51-A-R1 已修；05–51 順序熱漂移未排除，baseline-final 未跑）→ 透明 sprite 繪製路徑為主因，實例寫入與排序非主因。先量測後改：本機 overrun 採樣 full quad 7.54 屏、既有裁切後 7.10 屏、畫外僅 0.4%、alpha-0 為 0（剔除不值得做）；大戶為 sanctuary-canopy 1.45、gem 1.17、needle 0.73、skill-art 0.59、sanctuary 0.57、enemy 0.57 屏。優化僅擴大既有 alpha 裁切：不可變來源（HTMLImage，或 revision-0 從未重繪的 Canvas／ImageBitmap）full-frame sprite 納入裁切（128²–4096×1024 px；terrain／building／shop／shrine／scenery／boss／cargo／player-detail／actor-detail／port-house-art／delivery-ring／preload 與任何 `warm/` 種類排除，repaint sheet 因 revision≥1 自動排除），gem／gem-shadow 子矩形走既有 cell 裁切路徑；strip 打包沿用「省 ≥10% 才生效」。透明像素內容、合成順序、動畫與戰鬥判定不變，不刪任何正式內容、不降解析度、不加貼圖預算。面板「Sprite 優化」`optimized`（正式預設）／`original` 可做 A/B/A；切換時作廢已建貼圖並於暖機重建（不計 reupload）。本機 Chromium（軟體渲染，非 iPad）：A/B/A quad 7.04／4.66／6.76 屏（約 −33%）、貼圖常駐 77.2／73.2／78.7 MB、重傳 0、hold 畫面像素均差 0.029/255（>8 差異佔 0.001% channels、0 pageerror）；toggle 即時切換 quad 5.02→6.59→4.79 亦無錯誤。iPad 驗收：同一入口於面板選「Sprite 優化」original／optimized／original 各跑一組 M5-51 baseline（或完整隔離），比較 `avgFps`／最後 60 秒與 quad，不得以本機軟體 FPS 宣稱 iPad 改善。剩餘瓶頸：sanctuary dome fills 與 512 靈玉（fixture 集中、自然遊玩分散）屬內容本身、solid 建物 quad 不適用 sprite 裁切、sprite 片段的 atmosphere 深度運算、約 37 batches／66 calls 的提交量。

- **同一 iPad 入口**：`http://192.168.50.107:8857/?v06Export=1&perf=1`。自然跑 S1、S2 分別「匯出效能 JSON」；`fullRun` 為前景遊玩累計及 10 秒桶（最近 360 桶），`frameTime` 僅最近 7,200 筆。壓測另開新局，選「極限80怪+Boss」→「一鍵壓力測試」→ 等隔離組完成後「下載診斷 JSON」。核對 `stressTest.valid`、81 敵、Boss、512 靈玉、技能帳本、18 桶、`baseline.hdFps`、`hdWorldP95Ms`、`texture.reuploadBytesDelta`。`texture.uploadReasons` 逐來源分 `cold` 首用／`update` 內容變動／`resize` 尺寸重建／`switch` 模式切換／`reupload` 淘汰再用；`allUploadBytes` 含幀間預熱。`uploadTotalBytes` 只加總逐幀紀錄，`bufferMeanBytes` 另計實例資料，均非驅動層匯流排實測。`initTextureMs` 是 CPU 提交耗時，不是 GPU 完成時間。
- **正式 HD 只有 S1 夜行町、S2 雨港**：公開閘 `isPublicHD2D` 要求非 DEV、無 `dev`／`hd2d` 參數，`renderer` 不得有歧義（缺省或恰一次 `hd2d`）；`supportedStage` 公開路只放行 `night-town` 與（publicMode 時）`rain-port`。`?renderer=canvas` 是明確 Canvas 入口，不應載入 Three.js。實際發布版本仍以 Git／部署查核為準，本節不宣稱線上版次。
- **S3–S8 正式一律 Canvas**：HD 只存在於下表 exact loopback DEV lab（版本＋固定埠＋參數集合＋專用 DEV 存檔）。公開路不會因本文件或 DEV 連結而升級；診斷面板也只掛 exact DEV lab，公開路 detached。正式入口試點須另案經玩家定案、資產升格、清冊／SW 同步與 gate 測試後才可研議（M3 建議候選為 S5，**尚未定案**）。
- **投影與備援**：正式 tilt=.60（contract `K=.60`）。非 .60、非支援關卡、WebGL context lost／unsupported 一律釋放 GL 回 Canvas；地圖、規則、存檔不因 renderer 切換而改。
- **DEV 存檔隔離**：各 lab 用專用鍵（下表「正常入口」鍵）。注意 `sessionKey` 優先序：`bossMechanics=1`、`allBossDuel`、`miniBossDuel`、`genericBasic`、`playerV3` 等層會覆寫基礎 adapter 鍵（如 bossMechanics 層用 `yokai-delivery-dev-bossmechanics-v1`）；驗收時先核對實際鍵序再判定是否寫入正式進度。DEV 一律不得冒充正式進度。
- **紋理預算（程式碼值，非真機結果）**：`world.mjs` 以 `(any-pointer: coarse)` 判觸控，觸控預算 **96 MiB**、桌面 **160 MiB**（decoded w×h×4 累計的 `textureBytes/textureBudget`）。冷紋理逾 120 幀 LRU 淘汰（每 120 幀、超預算時每 30 幀修剪）；預設 terrain sheet 與 actor sheet 保留 180 幀。`gpuOpt` 僅 V0.9–V0.12 DEV opt-in（面板勾選或 `#gpuOpt=1` hash，default off），只延長動態紋理與 terrain sheet 保留（1800 幀／48 張上限），**不提高 byte 預算**。壓縮檔案 bytes 不可推估解碼峰值。
- **已知小型缺口**：冷紋理 atlas 優先保留只認夜行町大妖鬼 atlas 路徑（`contract.mjs` 的 `coldTextureCandidates`），S3–S8 Boss 圖集走一般 LRU；S5–S8 景深 profile 為 `off`；S3／S4 建物無 viewer `localFade`（是否需與 Canvas 對照補齊屬待確認項，不宣稱缺陷）。

### Exact DEV 入口（參數集合須精確；多／少／重複參數會 fail-closed 回 Canvas）

啟動範例（專案根目錄，埠依下表；已在跑的預覽可能已佔用，勿盲目重啟）：
`$env:YOKAI_PREVIEW_PORT='8861'; node tools/serve-tilt.cjs`。

| 關 | 正式後端 | DEV HD 版本／埠（code gate） | 正常 DEV HD 入口（可點開） | Boss Lab／特殊 exact 入口 | 正常入口存檔鍵 | 狀態摘要 |
| --- | --- | --- | --- | --- | --- | --- |
| S1 夜行町 | **正式 HD**（公開路） | `v06` 審查（loopback，不鎖埠） | 正常遊玩審查：[127.0.0.1:8961 `?dev=1&playerV3=1&hd2d=v06`](http://127.0.0.1:8961/?dev=1&playerV3=1&hd2d=v06)（範例埠，實際以啟動埠為準） | 大妖鬼審查：`?dev=1&oniTest=boss&hd2d=v06` 或 `?dev=1&bossLab=configure&hd2d=v06`（恰 3 參） | `yokai-delivery-dev-playerv3-hd-v1`（正常審查）；`yokai-hd2d-v06-oni-review-v1`（boss 審查） | 正式 HD 管線的 DEV 審查入口，非正式入口本身；正式路見總則 |
| S2 雨港 | **正式 HD**（公開路） | `v07`／8857 | [127.0.0.1:8857 `?dev=1&hd2d=v07`](http://127.0.0.1:8857/?dev=1&hd2d=v07) | [127.0.0.1:8857 `?dev=1&hd2d=v07&bossLab=configure`](http://127.0.0.1:8857/?dev=1&hd2d=v07&bossLab=configure)（可依 universal lab 規則加單一 motion 參數，如 `tideCrab=1`） | `yokai-hd2d-v07-rain-port-v1` | 公開 HD 已正式；v07 面板為 DEV 審查工具 |
| S3 妖櫻山道 | Canvas | `v08`／8858 | [127.0.0.1:8858 `?dev=1&hd2d=v08`](http://127.0.0.1:8858/?dev=1&hd2d=v08) | 候選：`?dev=1&hd2d=v08&sakuraBoss=c1`（`c2`／`c3a` 同式，可加 `bossLab=configure`）；動畫：再加 `&sakuraMotion=1`。Boss Lab：`?dev=1&hd2d=v08&bossLab=configure` | `yokai-hd2d-v08-sakura-pass-v1`（`c2`／`c3a` 為 `…-c2-v1`／`…-c3a-v1`） | 【已實作未驗收】場景 publisher、sakura profile（光影／墨霧預設 off、動態／景深預設 on、`c-lite`）、C1/C2/C3A 機制候選、三王動畫 atlas 僅 `art/dev-runtime/` 且標 `IN_GAME_TRIAL_PENDING_USER_REVIEW`；【真缺失】正式 motion 幀／manifest 與正式 motion gate |
| S4 竹影迷宮 | Canvas | `s4ab`／`s4br`／8860；BR Boss Lab 另准 8960 | AB：[127.0.0.1:8860 `?dev=1&hd2d=s4ab`](http://127.0.0.1:8860/?dev=1&hd2d=s4ab)；BR：[127.0.0.1:8860 `?dev=1&hd2d=s4br`](http://127.0.0.1:8860/?dev=1&hd2d=s4br) | BR Boss Lab（僅 s4br）：`?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1`，可加恰一的 `bambooBoar=1` 或 `inkBambooWitch=1`（8860 或 8960） | `yokai-hd2d-s4ab-bamboo-maze-v1`／`yokai-hd2d-s4br-bamboo-maze-v1` | 【已實作未驗收】AB/BR 場景候選待玩家一次總驗收（2026-12-13 起未定案）；兩王 STUDENT_TRIAL 幀已在正式 assets 供公開 Canvas，**不等於逐幀核准或 HD 正式授權** |
| S5 百鬼京都 | Canvas | `v09`／8861 | [127.0.0.1:8861 `?dev=1&hd2d=v09`](http://127.0.0.1:8861/?dev=1&hd2d=v09) | [127.0.0.1:8861 `?dev=1&hd2d=v09&bossLab=configure&bossMechanics=1`](http://127.0.0.1:8861/?dev=1&hd2d=v09&bossLab=configure&bossMechanics=1) | `yokai-hd2d-v09-hyakki-kyoto-v1` | 【已實作未驗收】`kyoto`／`kyoto-r2`、publisher、蜘蛛正式＋DEV 幀；R2 default-off 待 A/B 定案；景深 off |
| S6 雪燈山寺 | Canvas | `v10`／8862 | [127.0.0.1:8862 `?dev=1&hd2d=v10`](http://127.0.0.1:8862/?dev=1&hd2d=v10) | Boss Lab：`?dev=1&hd2d=v10&bossLab=configure&bossMechanics=1`；**shipped-review**：`?dev=1&hd2d=v10&bossLab=configure&hdShippedReview=1&snowBear=1`（埠 8862、恰 5 參、無 `bossMechanics`） | `yokai-hd2d-v10-snow-temple-v1`（shipped-review 為 `yokai-hd2d-v10-snow-temple-shipped-review-v1`） | 【已實作未驗收】`snow`／`snow-r2`、雪獅正式幀；尾王 `blizzardClaws` 在 bossMechanics 路徑依設計 fail-closed，須 shipped-review 才畫得出（設計如此，非缺陷）；景深 off |
| S7 幽世渡口 | Canvas | `v11`／8863 | [127.0.0.1:8863 `?dev=1&hd2d=v11`](http://127.0.0.1:8863/?dev=1&hd2d=v11) | [127.0.0.1:8863 `?dev=1&hd2d=v11&bossLab=configure&bossMechanics=1`](http://127.0.0.1:8863/?dev=1&hd2d=v11&bossLab=configure&bossMechanics=1)（鎮岸獅 shipped 招式在此路可畫，無 shipped-review 專路） | `yokai-hd2d-v11-spirit-ferry-v1` | 【已實作未驗收】`ferry`／`ferry-r2`、鎮岸獅正式幀；不重用雨港水域機器，船／水面 HD 專屬動態刻意不做；景深 off |
| S8 黃泉境 | Canvas | `v12`／8864 | [127.0.0.1:8864 `?dev=1&hd2d=v12`](http://127.0.0.1:8864/?dev=1&hd2d=v12) | Boss Lab：`?dev=1&hd2d=v12&bossLab=configure&bossMechanics=1`；**shipped-review**：`?dev=1&hd2d=v12&bossLab=configure&hdShippedReview=1&yomiFinalLord=1`（埠 8864、恰 5 參、無 `bossMechanics`） | `yokai-hd2d-v12-yomi-v1`（shipped-review 為 `yokai-hd2d-v12-yomi-shipped-review-v1`） | 【已實作未驗收】`yomi`／`yomi-r2`、骸武者＋言靈之核正式幀；尾王 `eclipse` 同 S6 須 shipped-review，半血 fault-line 追擊 lane 依設計 fail-closed；景深 off |

> S4 Canvas 對照候選（非 HD）：AB `?dev=1&stage=bamboo-maze&s4ab=1`、BR `?dev=1&stage=bamboo-maze&s4br=1`，兩參數不可同時使用；8858 為 S3 專用埠，勿與 S4 混用。可加 `&bossMechanics=1` 的正常 DEV 入口以各關 gate 允許者為準，且存檔鍵改走 bossMechanics 層。

### S4BR（竹影迷宮 s4ab／s4br 並存期規格）

- 兩版並存是刻意 A/B 設計：`s4ab` 入口固定 AB 賞（`bamboo-art.js` 在非 brcde revision 強制 `ab`；面板雖在，模式不放大到 BR）；`s4br` 入口（revision `brcde`）預設 `full`，可在 HD 面板免重整切 `ab`／`br`／`brc`／`full`，亦可在 Canvas BR 候選入口以預設 full 對照。
- 模式語意：`ab`=AB 原版；`br`=宅地接地修正；`brc`=再加背景竹林確定性無碰撞與竹青景深 `bamboo-lite`；`full`=BR＋C＋D 光影提亮（profile `bamboo-r2`，只在 `full` 且面板光影勾選時）。景深勾選只在 `brc`／`full` 生效。BR 依玩家回饋移除人工接地橢圓影。
- 未定案前兩版都不代表正式場景；正式化前須先由玩家在下述 S4 checklist 二選一（或退件），再收斂為單一版本與單一 gate。M3 收據曾記 BR `textureBytes` 大幅下降之切片值，本節不重述為現行保證，逐關峰值以本節驗收程序實測為準。

### V0.9–V0.12 與 R2 開關（全部 default-off 候選）

R2 不是 URL 參數：在各關 DEV HD 面板切「R2 候選」下拉（A=原始版本 profile／B=R2），即時生效、未定案前不寫正式預設。`gpuOpt` 亦不可用 search 參數加掛（gate 恰參），只能用面板勾選或 `#gpuOpt=1` hash。

| 版本 | 關 | A（預設） | B（R2 候選，面板值 `on`） | 景深 | Boss／特殊註記 |
| --- | --- | --- | --- | --- | --- |
| V0.9 | S5 百鬼京都（8861） | `kyoto` | `kyoto-r2`：冷衡光影、建物 localFade（final-day 加強級）、wideFade 接地影、地面預警；原 profile 不變 | `off`（無 kyoto depth profile） | 十字街蜘蛛 HD crossing 三相位已有切片實測；其餘波次無專屬 motion 模組 |
| V0.10 | S6 雪燈山寺（8862） | `snow` | `snow-r2`：再深一階冷衡（final-day 候選）、冰預警與遮擋淡化、鳥居 wideFade、燈籠接地影；更深 ground/key/ambient 專為白雪對比 | `off` | 尾王 shipped 招式須 shipped-review 專路（見上表），Boss Lab bossMechanics 路徑「無攻擊幀」不得誤判為未實作 |
| V0.11 | S7 幽世渡口（8863） | `ferry` | `ferry-r2`：冷衡 profile ＋ fog ×.55（預警可讀）、船／棧板接地影；原 tiles 不動、不重用雨港 sea/wave | `off` | 鎮岸獅 `soulSplash` 已在 bossMechanics HD 路實測三相位 |
| V0.12 | S8 黃泉境（8864） | `yomi` | `yomi-r2`：冷暖分離、R3 暖壇、血月補光 .58（候選值，預設 .48）、建物 localFade、fog ×.65 | `off` | 言靈之核 `eclipse` 須 shipped-review；第 2／3 波無 motion 模組 |

### 逐關驗收表（已實作 ≠ 已核准；壓縮 bytes 為 M3 盤點，非解碼峰值）

| 關 | 已實作（DEV／正式 Canvas 共用部分） | 待玩家人審 | 真缺失／刻意未開 | 資產盤點（壓縮，2026-12-16 M3 實掃） |
| --- | --- | --- | --- | --- |
| S1 | 正式 HD publisher／備援、v06 大妖鬼審查、面板匯出 JSON | 逐幀美術、手感、真 iPad 複驗（本節不重判主角動畫核准） | 無（HD 已正式） | 本表不重列；以 ASSET_REGISTRY 為準 |
| S2 | 正式 HD（公開路）、v07 B0–B4 DEV 面板、濕地／水域／海霧等 DEV 對照 | 正式畫面逐幀與真機複驗；`dev-runtime` 候選不得自動升格 | 無（HD 已正式） | 本表不重列；以 ASSET_REGISTRY 為準 |
| S3 | `publishSakuraFloor/House/Scenery`、`sakura` profile＋`c-lite`、C1/C2/C3A＋`sakuraMotion`、三王 atlas（DEV 證據皆在測試） | C1/C2/C3A 機制、三王動畫逐幀、光影／墨霧預設、建物 localFade 是否需要（Canvas 對照） | 正式 motion 幀組／manifest、正式 motion gate、正式 HD 入口 | canonical 21 檔／10.38 MB；DEV 花瓣 4 檔；正式三王各 2 靜態圖，DEV 三王共 18 webp／9.77 MB（待審） |
| S4 | AB/BR publisher、面板四段模式、BR Boss Lab exact 路、兩王正式 STUDENT_TRIAL 幀供公開 Canvas | AB vs BR 一次總驗收、BR 模式預設、建物 localFade 對照 | AB/BR 二選一收斂、正式 HD 入口；兩版 gate 並存不得直接轉正 | canonical 16／1.54 MB；DEV 24／6.76 MB（AB/BR）；正式兩王 85 webp／16.60 MB（STUDENT_TRIAL，非逐幀核准） |
| S5 | `publishKyotoFloor/House/Prop`、`kyoto(-r2)`、蜘蛛正式幀、gpuOpt 候選 | **R2 A/B 定案**、景深是否維持 off | 正式 HD 入口；第 1/2/4 波無專屬 motion 模組 | canonical 34／4.21 MB；DEV 33／4.18 MB；正式蜘蛛 23／5.99 MB |
| S6 | `snow(-r2)`、floor/house/prop、雪獅正式幀、shipped-review 專路、無限 chunk 串流 | **R2 A/B 定案**、景深 off 是否定案 | 正式 HD 入口；其餘三波無 motion 模組 | canonical 23／3.75 MB；DEV 22／3.73 MB；正式雪獅 26／5.43 MB |
| S7 | `ferry(-r2)`、floor/house/prop、鎮岸獅正式幀 | **R2 A/B 定案**、降霧與接地影可讀性 | 正式 HD 入口；船／水 HD 動態刻意不做；其餘波次無 motion 模組 | canonical 32／3.94 MB；DEV 31／3.91 MB；正式鎮岸獅 26／5.44 MB |
| S8 | `yomi(-r2)`、血月排序／透明度、骸武者＋言靈正式幀、shipped-review 專路 | **R2 A/B 定案**、景深 off、言靈 shipped／半血 lane 觀測 | 正式 HD 入口；第 2/3 波無 motion 模組 | canonical 25／3.34 MB；DEV 24／3.32 MB；正式 26＋34 webp／15.21 MB |

### 觸控資源預算與真機驗收（不得以桌面模擬代替）

- 程式預算見總則（觸控 96 MiB／桌面 160 MiB）。逐關驗收須以面板「匯出效能 JSON」或既有 HD summary 記錄 `textureBytes` 峰值、淘汰／重傳次數、draw calls、上傳量、context loss 與 fallback；短測場景應含最密建物區＋目標 Boss 波，並分 PC 與真正觸控各記一組。桌面 coarse-pointer 模擬只證明程式分支觸發，不證明真 iPad Safari 的解碼、GPU 實占或 FPS。
- **真機項目（S1/S2 複驗、S3–S8 尚無逐關證據）**：實體 iPad＋Safari 自然跑關至最密區與 Boss、觸控搖桿／衝刺／技能按鈕、長時間熱與記憶體、context loss 後 Canvas 接續、離場重入後幀組重載。FPS／frame-time 只記錄實測值；是否通過的門檻由玩家／supervisor 在試點前另定，本節不杜撰數值或門檻。

### 逐關 A/B checklist（可點開執行；勾選不代表核准，判定由玩家填寫）

共通前置（每關先做一次）：

- [ ] 以正確埠啟動預覽（見上節範例），開該關 exact DEV HD 連結，確認右上面板「水墨 HD-2D」且畫面非 Canvas；瀏覽器另外存／清 DEV 存檔，避免與正式進度混淆。
- [ ] 同一場景、同一 Boss Lab 配置（或同一自然地點）只切面板 A/B（免重整）並切回 Canvas 對照；觀察：地面接縫、預警／命中可讀性、建物遮蔽淡化是否誤淡玩家／Boss、招牌與含字素材不鏡射、腳底錨與接地影、暫停／封印／死亡回退。
- [ ] 記錄：`textureBytes` 峰值／預算、evictions、reuploads、draw calls、短測期間 frame time（只記實測，不以模擬值推定）、0 pageerror（主控台）、context loss／fallback 次數。判定欄由玩家填 `核准／退件／保留候選`，並註明日期；未填即維持未驗收。
- [ ] 負例抽測：改錯埠或多加一參應 fail-closed 回 Canvas（不得建立 HD GL）；離場回選單再重入應釋放並可重載，不得用舊世代幀。

逐關：

- [ ] **S1（正式 HD 複驗）** 開[正常審查](http://127.0.0.1:8961/?dev=1&playerV3=1&hd2d=v06)與大妖鬼審查版，對照 Canvas：Boss 三相位、玩家錨點／鏡射、預警層次。判定：____。真機：____。
- [ ] **S2（正式 HD 複驗）** 開 [v07 入口](http://127.0.0.1:8857/?dev=1&hd2d=v07)，切面板濕地／水域／海霧／光影同場比較（DEV 選項不反寫正式預設）。判定：____。真機：____。
- [ ] **S3** 開 [v08 入口](http://127.0.0.1:8858/?dev=1&hd2d=v08)：A 預設（光影／墨霧 off、景深 on）vs B 光影／墨霧 on；再以 `sakuraBoss=c1/c2/c3a`＋`sakuraMotion=1` 逐王對照三招與未解封狀態。判定（機制／動畫分開填）：____。真機：____。
- [ ] **S4** 開 [BR 入口](http://127.0.0.1:8860/?dev=1&hd2d=s4br)：面板依序 `ab → br → brc → full` 同場比較，含 D 光影／C 景深勾選開關；另以 [AB 入口](http://127.0.0.1:8860/?dev=1&hd2d=s4ab)確認純 AB。判定（AB 或 BR，二選一）：____。真機：____。
- [ ] **S5** 開 [v09 入口](http://127.0.0.1:8861/?dev=1&hd2d=v09)：A 原始 `kyoto` vs B `kyoto-r2`，到蜘蛛波核對三相位與遮蔽。判定：____。真機：____。
- [ ] **S6** 開 [v10 入口](http://127.0.0.1:8862/?dev=1&hd2d=v10)：A `snow` vs B `snow-r2`（白雪上冰預警、燈籠池）；尾王招式另開 shipped-review 連結逐字核對五參後觀測。判定：____。真機：____。
- [ ] **S7** 開 [v11 入口](http://127.0.0.1:8863/?dev=1&hd2d=v11)：A `ferry` vs B `ferry-r2`（fog×.55、棧板接地影）；確認水面以 Canvas painter 燒入地形、不期待雨港式波浪機器。判定：____。真機：____。
- [ ] **S8** 開 [v12 入口](http://127.0.0.1:8864/?dev=1&hd2d=v12)：A `yomi` vs B `yomi-r2`（冷暖、血月、fog×.65）；言靈 `eclipse` 另開 shipped-review 連結觀測，半血 lane 依設計 fail-closed 須與預期一致。判定：____。真機：____。

<a id="v08-tengu-motion"></a>
## 2026-12-12｜V0.8 櫻鬼・花天狗本體動畫

花天狗本體已接入 C3A 隔離候選，素材為 `IN_GAME_TRIAL_PENDING_USER_REVIEW`。`sakuraMotion=1` 只在精確的 C3A 入口為花天狗啟用，由第 4 波解封後開始取樣。動態與靜態入口共用原 C3A DEV 存檔。

1. **8858 IPv4 已更新。** C3A 動畫入口請求花天狗清冊與三張圖集均 200，櫻守與鬼姬清冊仍 200；C1/C2、靜態及無來源的花天狗私有素材請求均 403，8857 未變。開 [C3A 動畫 Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure&sakuraMotion=1)，選第 4 波、取消「先回答封印題」，逐一選羽扇橫掃、妖風連斬。連斬血量設 100%／50% 對照三連／五連。
2. 右上「畫面模式」切 HD-2D／Canvas。[B3R2 靜態 Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure) 可比對同一套 C3A-R1 招式。[一般山道動畫入口](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&sakuraMotion=1) 沿用原出場、HP、配送及成長條件。

| 動作 | 兩後端共用取樣，格號從 0 起算 |
| --- | --- |
| 待機、追擊 | 依實際位移旗標切換，3.2／1.55 秒循環。追擊第 4、5 格轉向相反，兩格排除。 |
| 羽扇橫掃 | .18 秒本體前搖依序使用 0、1、2、4，生效時切第 6 格，進入原 1.15 秒收招才切第 7 格。地面無預警。 |
| 妖風連斬 | 原預警一次。第一次及每個實際後續拍點前 .18 秒取同一組前搖，每 .40 秒發射切第 6 格。最後一拍維持在第 6 格，直到所有風刃飛完、進入原 1.55 秒收招才切第 7 格。 |

兩後端使用同一圖集、朝向、B3R2 125 px 開場身高、腳底及陰影。遮擋使用投影前的腳底世界深度，地面 tilt .60 套用一次。暫停、封印、死亡、冰凍、揭露、停用動畫、未就緒與缺圖使用 B3R2；受擊沿用既有閃白。地面提示與遠距風刃各由原有效果繪製，C3A-R1 判定、動態瞄準及音效沿用原路徑。

以 SHA256 核對並保留 3 支 MP4、3 張 1024×2048 WebP、24 張透明 PNG、3 份動作 JSON、3 張接觸圖及參考。三支皆為 720×720、24 fps、97 幀。Grok 批次記錄 3 次訂閱生成、0 重試，剩餘額度未知。逐格核對 alpha、有效幀差、尺寸與來源腳底，依原腳底錨點和共同 0.49 比例縮圖。三張 640×1280 lossless WebP 共 1,119,882 bytes，來源圖集共 3,720,428 bytes，解碼 RGBA 從 24 降至 9.375 MiB。

原片追擊 1.50 秒的變臉格已於抽 PNG 前避開；現役再剔除 1.75／2.25 秒的反方向格。揮扇剔除第 3 格的重複舉扇及第 5 格的明顯遮面，留下的第 2 格仍會短暫部分遮面。追擊原片是原地展翼，待機呼吸幅度小。真 iPad 與玩家視覺仍待驗收。[私有清冊](../art/dev-runtime/img/enemies/sakura-tengu/motion-manifest.json) · [素材收據](../scratch/hd2d-v08-sakura/tengu-motion/assets.json) · [逐格對照](../scratch/hd2d-v08-sakura/tengu-motion/source-review.jpg)

**已靜態檢查／已測試。** 圖集與清冊重製 SHA256 一致，正式素材清冊通過。聚焦 56 PASS，`npm.cmd test` 1884 PASS／0 FAIL／1 既有 TODO，較 1878 基準新增 6 項。Chrome 159 用獨立 IPv6 跑雙後端 6 組單招短測，逐拍檢查發射與畫格、動態瞄準、風刃飛行層、單次預警、朝向、腳底、遮擋、循環及受擊。C1／C2／無候選 V0.8 的第 4 波維持舊招，C3A 靜態版維持 C3A-R1，各候選櫻守及鬼姬另有抽測。未載入與揮扇圖 404 回到 B3R2，WebGL context loss 後 Canvas 接續同一待機格。私有素材門禁 23 案通過，受 Service Worker 控制時仍為 `no-store`，Cache Storage 無花天狗私有素材，0 pageerror。IPv6 短測程序已關閉。[Chrome 收據](../scratch/hd2d-v08-sakura/tengu-motion/chrome.json) · [聚焦測試](../scratch/hd2d-v08-sakura/tengu-motion/focused.log) · [現行回歸](../scratch/hd2d-v08-sakura/tengu-motion/current.log)

Chrome 固定種子 3817、1200×800、DPR 1、RTX 4090。動畫／靜態各在雙後端暖機量測約 2.15 秒，四組約 60 FPS，p95 16.8 ms，量測期間 GPU 上傳 0 bytes。三個圖集首次上傳各 3.125 MiB、6.7–7.3 ms。[圖集重製雜湊](../scratch/hd2d-v08-sakura/tengu-motion/determinism.log)

<a id="v08-princess-motion"></a>
## 2026-12-12｜V0.8 夜櫻鬼姬本體動畫

已接入本機隔離候選，素材標記 `IN_GAME_TRIAL_PENDING_USER_REVIEW`。只有 8858 loopback 的 `sakuraBoss=c2` 或 `c3a` 加 `sakuraMotion=1` 時，第 2 波鬼姬才會取樣動畫。兩組沿用各自的 C2／C3A DEV 存檔。C1 第 2 波仍用舊招及 B3R2 靜態圖。櫻守第 1／3 波沿用原動畫入口。

1. **8858 IPv4 已更新。** 鬼姬清冊與四張圖集均 HTTP 200、櫻守清冊 200；C1、靜態及無來源鬼姬私有請求仍 403，8857 未變。開 [C2 動畫 Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c2&bossLab=configure&sakuraMotion=1) 或 [C3A 動畫 Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure&sakuraMotion=1)。受控短測使用獨立 IPv6 `http://[::1]:8858/`，測後已關閉。
2. 選「第 2 波」，取消「先回答封印題」，以「夜櫻鬼姬招式」逐一選落櫻飛扇、返魂之舞、幻櫻瞬身。可將四格技能設空槽，再按「相同配置重新挑戰」。看返程有無重新起手，以及花瓣散開後原地是否清空、聚攏處是否只有一個本體。
3. 右上「畫面模式」切 HD-2D／Canvas。同設定可用 [C2 B3R2 靜態 Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c2&bossLab=configure) 對照。一般山道可用 [C2 動畫入口](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c2&sakuraMotion=1)。

| 動作 | 兩後端共用取樣 |
| --- | --- |
| 待機、移動 | 依實際位移旗標，使用 3.2／1.65 秒循環。移動剔除原片轉向相反的 2–4 格（從 0 起算）。 |
| 落櫻飛扇、返魂之舞 | 共用太刀揮擊。預警 0–4、射出 5、延伸至 6，返魂立即折返時維持第 6 格，收招第 7 格。 |
| 幻櫻瞬身 | 消失階段只畫既有花瓣。合法現身後預警用 0、3，射出用 4，收招用 7。剔除 1、2 跪姿及 5、6 遮刀或刀向不穩的畫格。落點失效時原處收招使用站姿。 |

兩後端沿用櫻守的圖集繪製、125 px B3R2 開場身高、腳底與陰影。使用投影前的腳底世界座標排序，地面 tilt .60 套用一次。暫停、封印、死亡、冰凍、揭露、停用動畫、未載入及缺圖回到 B3R2。C2R1 的四段速度 1020／950／860／1240、預警／油傷／受擊無敵、合法落點、花瓣及音效照原規格執行。

本機核對四支候選、一次待機退件、四張 1024×2048 WebP、32 張透明 PNG、四份動作 JSON 和四張接觸圖。原稿與退件保留並記錄 SHA256，逐格核對 alpha、有效幀差、來源尺寸及錨點。四張 640×1280 透明 WebP 共 1,349,586 bytes，來源圖集共 5,527,180 bytes。解碼 RGBA 從 32 降至 12.5 MiB。跨片使用相同原片腳底軸與縮放。原畫是太刀，待機髮飾會大幅揚起，移動源片是原地滑步且片內掉頭，瞬身源片是原地跪起揮刀。待玩家判斷剪接、持刀一致性及真 iPad 表現。[私有 runtime 清冊](../art/dev-runtime/img/enemies/night-sakura-princess/motion-manifest.json) · [素材收據](../scratch/hd2d-v08-sakura/princess-motion/assets.json) · [逐格對照](../scratch/hd2d-v08-sakura/princess-motion/source-review.jpg)。

**已靜態檢查／已測試**　重製四張圖集的 SHA256 一致，正式素材清冊驗證通過。聚焦 50 PASS，`npm.cmd test` 1878 PASS／0 FAIL／1 既有 TODO，較 1872 PASS 基準新增 6 項。Chrome 159 雙後端三招共 6 組，核對發射、花瓣、單一本體、實際落點、腳底、方向、屋遮擋及受擊。返魂站定只扣 12 油，獨立回程扣 13 油，折返時沒有第二次預警。C1 第二波維持舊招，第 1／3 波櫻守回歸通過。兩後端在載入中及飛扇圖 404 時回到 B3R2；WebGL context loss 後 Canvas 接續同一待機格。私有素材門禁 16 案、0 pageerror，受 Service Worker 控制時回應仍為 `no-store`，Cache Storage 無鬼姬私有檔。[Chrome 收據](../scratch/hd2d-v08-sakura/princess-motion/chrome.json) · [聚焦測試](../scratch/hd2d-v08-sakura/princess-motion/focused.log) · [完整回歸](../scratch/hd2d-v08-sakura/princess-motion/current.log)。

Chrome 固定場景種子 3817、1200×800、DPR 1、RTX 4090，動畫／靜態與 HD-2D／Canvas 四組暖機短測各約 2.15 秒，約 60 FPS、p95 16.8 ms。四張圖集首次 GPU 上傳各 3.125 MiB，實測 5.8–7.7 ms，暖機量測期間上傳 0 bytes。

<a id="v08-c3a"></a>
<a id="v08-c3ar1"></a>

<a id="v08-guardian-motion"></a>
## 2026-12-12｜V0.8 千年櫻守本體動畫

本機候選，素材清冊標記 `IN_GAME_TRIAL_PENDING_USER_REVIEW`。8858 IPv4 預覽已重啟，動畫頁面、manifest、五張圖集 HTTP 200，靜態入口及未授權來源的私有圖請求仍 403，第二關 8857 未重啟。可開 [動畫 Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure&sakuraMotion=1) 或 [B3R2 靜態 Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&bossLab=configure)。選第 1／3 波，取消「先回答封印題」，選「千年櫻守招式」。右上「畫面模式」可切 HD-2D／Canvas。[一般山道動畫候選](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a&sakuraMotion=1) 使用同一動畫開關，移除 `sakuraMotion=1` 即可回到靜態版。三組 `sakuraBoss=c1/c2/c3a` 可各自切換，沿用各自 DEV 進度。

| 動作 | 播放條件與取樣 |
| --- | --- |
| 待機、行走 | 依實際走動旗標選片，以原片選幀時間重映射至 3.2／1.55 秒循環 |
| 地脈突根 | 每拍對各自的預警與生效重新取樣。兩個推根姿勢交替，第三波第 3 拍複用第一姿勢 |
| 百根蔓延 | 前搖、張開命中、維持與回復依當下機制階段取樣 |
| 巨木重擊 | 低伏格對齊生效起點，乾淨站姿接收招。全圓半徑 288，圓心在腳下 |

兩後端共用圖集、選幀、朝向和 125 px 的 B3R2 開場身高基準。排序採投影前的腳底世界座標，警示與陰影用同一腳底；圖像保持直立，地面 tilt .60 套用一次。暫停、封印結界、死亡、冰凍、揭露、停用動畫、圖未就緒或缺圖均使用現有 B3R2 畫法。正式警示、命中特效、音效與 C1R1／C2R1／C3A-R1 模擬沿用原路徑。

Grok `BATCH.json` 自報 5 次 GenerateVideo、0 重試。本機核對 5 部 MP4、5 張 1024×2048 WebP、40 張透明 PNG、5 份 JSON、5 張接觸圖及參考圖雜湊。以共同原片座標校正樹根落點，維持比例並轉成 5 張 640×1280 透明 WebP。7,627,996 → 3,103,264 bytes，解碼 RGBA 40 → 15.625 MiB。每張圖集、片段與來源雜湊列在 [私有 runtime 清冊](../art/dev-runtime/img/enemies/ancient-sakura-guardian/motion-manifest.json)，逐格來源時間、尺寸、透明邊界及幀差見 [素材收據](../scratch/hd2d-v08-sakura/guardian-motion/assets.json)。行走源片為近正面的原地換步，兩側重心位移經錨點校正後仍可見。巨木重擊最低姿勢會遮住臉、燈籠和胸前櫻紋，4.00 秒回升格仍帶黑煙，已剔除，轉接到站姿較快。地脈突根腳旁仍可見零星脫離花瓣。玩家已明確核准千年櫻守動畫；保留五種動作，真 iPad 效能仍待測。

已靜態檢查並獨立重轉 5 張圖集，SHA256 全部一致。聚焦 54 PASS，現行 1872 PASS／0 FAIL／1 既有 TODO。Chrome 159 在獨立 `http://[::1]:8858/` 驗證兩後端第 1／3 波的五種動作、12 組實際招式與 8 組循環／朝向、全圓 288、腳底／遮擋、暫停及各種 B3R2 回退，0 pageerror。強制 WebGL context loss 後，Canvas 接續顯示同一張待機畫格。同源門禁 13 案通過，Service Worker 控制頁中私有清冊回應 `no-store`，Cache Storage 無私有素材。測試用 Lab 固定走動場景各約 2.3 秒，1200×800、DPR 1、RTX 4090。動畫與靜態版雙後端分別約 60 FPS，p95 16.8 ms。每張圖集實測首次 GPU 上傳 3.125 MiB、8.6–9.7 ms，暖機後量測期間上傳 0 bytes。[Chrome 收據](../scratch/hd2d-v08-sakura/guardian-motion/chrome.json) · [雙後端遮擋與 B3R2 靜態對照](../scratch/hd2d-v08-sakura/guardian-motion/lab-comparison.jpg) · [現行回歸](../scratch/hd2d-v08-sakura/guardian-motion/current.log)。

## 2026-12-12｜V0.8-C3A-R1 櫻鬼・花天狗

[C3-A Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c3a) 選第四波與「花天狗招式」。取消「先回答封印題」可直接練習，HP 設 100%／50% 可對照三連／五連。右上「畫面模式」可切換 HD-2D 與 Canvas。[C3-A 山道](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a) 沿用累進候選存檔與正常出場條件。

| 招式 | 起手與收招（秒） | 世界範圍與油傷 |
| --- | --- | --- |
| 羽扇橫掃 | .18 本體前搖，.16 揮擊，1.15 收招；只有揮擊音 | 啟動 132 內，半徑 148、半角 1.02 rad；10 油 |
| 妖風連斬 | 起手預警與提示音各一次，1.02 秒，可達性檢查必要時延至 1.26 秒；每 .40 秒射出一發，全部飛完後收招 1.55 秒 | 啟動 180 內，完整開角 45°／60°／90°，起手 HP ≤50% 時追加 120°／150°；對應射程 400／440／475／510／550 |
| 飛行與末擊 | 760 世界單位／秒，弧帶起點半徑 42、厚度 28 | 非末擊 8 油，末擊 13 油並向外擊飛 104／.25 秒，遇牆截停；每發至多命中一次，沿用玩家護盾與受擊無敵 |

連斬地面的琥珀色圓環（外半徑 112）提示起手與腳邊空隙。每發以射出當刻的玩家站位定向，飛行方向固定。起手須有可步行到達的近身空隙或遮蔽，之後依節奏射完。可進入半徑 42 內的近身空隙、利用遮蔽或射程拉開，也可用既有 .35 秒衝刺無敵穿過來刃。正面站在射出方向中心時，普通橫移的效果取決於距離、角度及射出後的剩餘時間。

兩後端共用弧帶位置與地形裁切，以既有 `sakura-tengu__wind-blade.webp` 沿弧疊繪，預警在地面、風刃在影響物層，tilt .60 投影一次。追擊 138、距離 96 停步／126 恢復、額外施法冷卻 .72 秒沿用 C3-A。只作用於 `sakuraBoss=c3a` 已解封的第四波。尾王維持 9:00 與前王擊殺門檻、1400 HP、35 掉落油。第一／三波用 C1R1、第二波用 C2R1。

**已測試**　聚焦 82 PASS，`npm test` 1866 PASS／0 FAIL／1 既有 TODO。Chrome 159 以相同 IPv4 Lab 入口、種子 3817，分別在 HD-2D 與 Canvas 跑 60／120 Hz 短測，0 pageerror。兩後端均以普通步行移動 72 世界單位至半徑 33，完整避過五連；正面衝刺移動 169，與首刃交會時分別尚有 .250／.258 秒無敵，兩種走法均零油傷。受控開闊場地的 90°／150° 末刃均有 64／64 個角向樣本畫到原圖，預警在地面層、飛刃在影響物層。末擊位移實測 104，遇牆截至 25.88；暫停、護盾、封印解答、死亡清場、繞牆和 9:00 前王門檻通過。C1R1、C2R1 與舊第四波另有六組對照。[C3A-R1 Chrome](../scratch/hd2d-v08-sakura/c3ar1/chrome.json) · [聚焦測試](../scratch/hd2d-v08-sakura/c3ar1/focused.log) · [現行回歸](../scratch/hd2d-v08-sakura/c3ar1/current.log)

玩家手感、候選圖音與真 iPad 待驗。本機短測範圍為單招、機制與排程探針。

## 2026-12-12｜V0.8-C3-A 櫻鬼・花天狗（R1 前歷史收據）

8858 loopback 的累進試作使用精確的 `dev=1&hd2d=v08&sakuraBoss=c3a`，可另加 `bossLab=configure`。第 1／3 波沿用玩家已驗收的 C1R1，第 2 波沿用工程完成、待玩家驗收的 C2。獨立的 `sakuraBoss=c2` 仍使用原第 4 波。C3-A 只替換解封後的妖櫻山道正式尾王，維持 9:00 起且至少擊敗任一前王才可登場、1400 HP、掉落 35 油及既有結界解封。遊戲進度用 `yokai-hd2d-v08-sakura-pass-c3a-v1`，Lab 配置及摘要用 `yokai-hd2d-v08-sakura-pass-v1:boss-lab-v1:c3a`。

1. [C3-A Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c3a) 選第四波與「花天狗招式」，可輪替、單練羽扇橫掃或妖風連斬；初始 HP 設 100%／50% 可對照 3／5 連。取消「先回答封印題」可直接練招，保留妖刀可練收招反擊。從右上「畫面模式」切換 HD-2D／Canvas。
2. 地面扇面每擊重新亮起。向扇區兩側或後方走可避開，金邊扇面是帶擊飛的末擊。連段按起手 HP 鎖定段數及起手方向，後續扇面按固定角度偏移。每段警示開始時以當下步速（估算上限 230）、地形與 .14 秒反應時間檢查可達出口。無出口時，第一段延 .65 秒重試，續段提前收招。判定只在各段預警結束時發生，房屋會擋住傷害。
3. [C3-A 山道](http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c3a)、[現有 C2 Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c2)、[無旗標舊招 Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&bossLab=configure)。C3-A 原短測使用獨立 IPv6 預覽，已關閉；IPv4 8858 現已重啟，C1/C2/C3-A 頁面與花天狗高清圖均 HTTP 200，無 DEV 來源仍 403。請使用本段 IPv4 C3-A 網址。

| 招式 | 啟動距離／扇面（世界單位、rad） | 預警／揮擊／收招（秒） | 中心角偏移（rad）與油傷 |
| --- | --- | --- | --- |
| 羽扇橫掃 | 132 內，半徑 148、半角 1.02 | .88–1.12／.16／1.15 | 0，傷害 10 |
| 妖風連斬前段 | 180 內，半徑 204、半角 .52 | 每擊 .92–1.16／.18 | 3 連 −.34、+.34；5 連 −.42、+.42、−.21、+.21，每擊傷害 8 |
| 妖風連斬末擊 | 半徑 230、半角 .60 | 1.10–1.34／.22／1.55 | 0，傷害 13，向外擊飛 104／.25 秒，由地形截停 |

追擊上限 138 世界單位／秒，距玩家腳底 96 停步、超過 126 再追，障礙遮擋時沿既有 Boss 尋路繞行。出招／收招時停步，收招後另有 .72 秒施法冷卻。兩招使用既有玩家護盾與受擊間隔。B3R2 高清本體與 tilt .60 照舊。兩後端使用同一世界座標扇區，預警在角色下；用 `assets/img/vfx/enemies/sakura-tengu/sakura-tengu__wind-blade.webp` 試作手繪刃，地面色帶及邊線標示碰撞範圍。一般擊借用 `sakura-tengu__feather-{warn,cast}.mp3`，末擊借用 `sakura-tengu__rush-{warn,cast}.mp3`。

| 待供稿 | 建議路徑 |
| --- | --- |
| 透明羽扇預警／掃刃、連斬風刃、末擊重刃 | `art/stage3-sakura-pass/characters/sakura-tengu__{fan-tell,fan-sweep,combo-slash,combo-finisher}.png`。核准後輸出到 `art/dev-runtime/img/vfx/enemies/sakura-tengu/`。 |
| 揚扇、橫掃、連斬重擊、收招的本體姿勢 | `art/stage3-sakura-pass/characters/sakura-tengu__{fan-windup,fan-swing,combo-finisher,recover}.png`，沿用 B3R2 透明裁切及腳底錨點。 |
| 羽扇前搖／橫掃、連斬提示／出刃、末擊預警／擊飛 | `art/stage3-sakura-pass/characters/audio/sakura-tengu__{fan-warn,fan-sweep,combo-warn,combo-cut,finisher-warn,finisher-hit}.wav`。 |

**已驗證**　語法與 diff 檢查通過。聚焦 62 PASS，現行 `npm test` 1863 PASS／0 FAIL／1 既有 TODO。Chrome 159 固定種子 3817，HD-2D／Canvas 各完成三組逐擊命中、走位避開、反擊，合計 18 段各驗證預警與出圖；另有 8 組 C1R1／C2／舊招對照。30／60／120 Hz 受控步進通過，實測開放地面末擊位移 104、矩形牆前 25.88，追擊繞牆每步合法且停步後距離擾動無漂移。封印同樣只留下原 10 油近擊，解封才用新招；暫停、玩家護盾、擊殺清場通過。排程於 540 秒且無前王擊殺時保持前三王，受控擊殺後 540.03 秒出現封印尾王。六張 Boss 高清圖和四張花瓣均 HTTP 200 `no-store`，違規來源／網址回 403，0 pageerror。首輪排程探針未生成前王，等待開場素材並略過教學後重跑通過。收據見 [Chrome](../scratch/hd2d-v08-sakura/c3a/chrome.json)、[現行回歸](../scratch/hd2d-v08-sakura/c3a/current.log)。待玩家驗收手感、正式圖音及真 iPad。未跑自動自然長局、未提交或部署。幻櫻分身、百櫻風暴與半血換向留後續。

<a id="v08-c2"></a>

## 2026-12-12｜V0.8-C2 夜櫻鬼姬

累進候選限 8858 loopback，僅妖櫻山道 6:00 正式出場的第 2 波使用鬼姬三招。第 1／3 波沿用玩家已驗收的 C1R1，第 4 波沿用舊招。進度用 `yokai-hd2d-v08-sakura-pass-c2-v1`，Lab 配置用 `yokai-hd2d-v08-sakura-pass-v1:boss-lab-v1:c2`。出場條件、650 HP、35 掉落油、成長、配送及小怪規則沿用現值。解封後鬼姬在中距離施法，接近速度上限 92，追近到 256 後停步，超出 306 才再追近。低於 146 可沿合法路徑後撤至 188，上限 78，每次施法及收招期間停步。三招承接既有玩家護盾、受擊間隔和 Boss 封印。

1. 開 [C2 Boss Lab](http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c2)，選「第 2 波」及「夜櫻鬼姬招式」下的單招或輪替。可取消「先回答封印題」，將四格主動技能設為空槽，使用「相同配置重新挑戰」。需要練反擊時保留妖刀，等收招靠近。
2. 飛扇走出粉色扇形路線。C2R1 返魂出程抵達終點立即沿原路折返（冷色風刃），無停留與二次預警；離開粉色初始預警路線後，須等風刃完成往返再踏回。瞬身先看散開及聚攏的花瓣，再往側方離開新出現的三道預警。右上「畫面模式」可切 HD-2D／Canvas。
3. [C2 山道入口](http://[::1]:8858/?dev=1&hd2d=v08&sakuraBoss=c2)、[C1R1 Lab](http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c1)、[未帶候選旗標的舊招 Lab](http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure)。此輪原驗收使用 IPv6 loopback；已重啟持續運作的 IPv4 8858 預覽並確認 C2 頁面、高清鬼姬與花瓣均 HTTP 200，非 DEV 私有圖仍 403。[IPv4 C2 Boss Lab](http://127.0.0.1:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c2)。

| 招式 | 啟動距離／有效範圍（世界單位） | 預警／飛行速率／收招（秒、世界單位／秒） | 油傷 |
| --- | --- | --- | --- |
| 落櫻飛扇 | 336 內啟動，5 路等分 ±.64 rad，最長 424、路線半徑 24 | .85–1.09／1020（最長 .42 秒）／1.35 | 每輪至多 14 |
| 返魂之舞 | 340 內啟動，單路最長 412、半徑 26，從實際終點立即反向沿原路返回 | 初始 .81–1.05／950（最長 .43 秒），直接折返 860（最長 .48 秒），無停留或二次預警，末段後收招 1.50 | 出程 12、回程 13，各至多一次碰撞命中，仍受玩家既有無敵限制 |
| 幻櫻瞬身 | 308 內啟動，預選距玩家 176 的側方，位移上限 338；現身仍須距玩家 120–224。現身後 3 路 ±.31 rad，最長 224、半徑 24 | 花瓣消失 .24，現身預警 .77–1.01／1240（最長 .18 秒）／1.65 | 每輪至多 16 |

風刃按地形截短，預警與判定共用同一地面路線，飛行時仍檢查障礙。初始預警及瞬身現身前用當下步速、.14 秒反應餘裕和地形碰撞確認可走到安全點。返魂抵達終點直接折返，沿實際飛行路線按地形重新截短；返程無合法路線時直接收招。瞬身前後檢查腳底與角色碰撞錨點的完整路徑，重新檢查落點與出口。遇到阻擋或玩家進入落點內圈就原地收招；隱身期間仍可受傷。三招收招後另有 .78 秒冷卻。所有傷害都由遊戲既有護盾與燈油管線結算。

B3R2 高清待機／攻擊裁切、tilt .60 及角色深度排序照舊。路線落在地面預警 pass，風刃及現身／消失花瓣獨立出圖。試作借用 `assets/img/vfx/enemies/sakura-tengu/sakura-tengu__{wind-blade,bloom-warning}.webp`、B3R2 的四款手繪花瓣，以及 `assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-{warn,cast}.mp3`。鬼姬原稿為 `art/stage3-sakura-pass/characters/night-sakura-princess__poses.png`。

| 待供稿 | 建議路徑 |
| --- | --- |
| 粉色前行刃、冷色返刃、方向帶、折返動態與現身揮扇 | `art/stage3-sakura-pass/characters/night-sakura-princess__{fan-blade,return-blade,lane-tell,return-anchor,blink-slash}.png`。透明原畫核准後輸出至 `art/dev-runtime/img/vfx/enemies/night-sakura-princess/`。 |
| 消失／聚合的花瓣畫格與專用施法身段 | `art/stage3-sakura-pass/characters/night-sakura-princess__{petal-out,petal-in,fan-windup,blink-swing,recover}.png`。本體沿用既有腳底錨點，核准後輸出至 `art/dev-runtime/img/enemies/night-sakura-princess/`。 |
| 三招獨立提示及出手音 | `art/stage3-sakura-pass/characters/audio/night-sakura-princess__{fan-warn,fan-cast,return-lock,return-cast,blink-out,blink-in,blink-swing}.wav`。優先讓回程鎖定與現身揮扇聽感分開。 |

**C2R1 現行驗證**　聚焦 65 PASS，`npm test` 1864 PASS、0 FAIL、1 既有 TODO。Chrome 159 雙後端 6 組命中／躲避與 6 組舊招比較，折返無第二次預警，單獨回程命中實扣 13 油；站定出程中招後受既有 1 秒無敵保護，未連續扣油。收據 [Chrome](../scratch/hd2d-v08-sakura/c2r1/chrome.json)、[現行回歸](../scratch/hd2d-v08-sakura/c2r1/current.log)。

**原 C2 歷史驗證**　語法／diff 檢查通過，聚焦 51 PASS，`npm test` 當時 1850 PASS、0 FAIL、1 既有 TODO。Chrome 159 在 HD-2D／Canvas 共完成 6 組命中、躲避與反擊，另有 6 組 C1R1／舊招對照。返魂站定實扣 12 和 13，瞬身在 25% HP 使用同招；另驗暫停、護盾、封印保留 10 油近擊、飛扇截牆、瞬身落點被擋、消失中擊殺與清場。聚焦時間步進 30／60／120 Hz，Chrome 受控步進 60／30 Hz。HD-2D 預警為地面貼圖，角色晚一層，風刃及花瓣分開出圖。六張 Boss 圖與四款花瓣均 HTTP 200，私有圖為 `no-store`；錯誤網址／來源回 403，Chrome Service Worker 啟用時 Cache Storage 也無私有圖命中。收據見 [Chrome](../scratch/hd2d-v08-sakura/c2/chrome.json)、[現行回歸](../scratch/hd2d-v08-sakura/c2/current.log)。待玩家驗收走位、手感、正式圖音及真 iPad。自然長局、C3 與發布留待後續。

<a id="v08-c1"></a>

## 2026-12-12｜V0.8-C0/C1 千年櫻守

候選限 port 8858 的 loopback、精確的 `dev=1&hd2d=v08&sakuraBoss=c1`，可另加 `bossLab=configure`。遊戲沿用 `yokai-hd2d-v08-sakura-pass-v1`；候選 Lab 配置以 `:boss-lab-v1:c1` 隔離。只有妖櫻山道正式出場的第 1、3 波千年櫻守進候選。3:00／8:00 的時間、300／1100 HP、35／20 掉落油及 130／150 基礎走速沿用現值。封印題與結界內共用近身攻擊沿用原規則。解封後只由有預警的招式造成 Boss 傷害；近身追擊用 82／102 世界單位的接敵／恢復追擊距離。

1. 開 [C1 Boss Lab](http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure&sakuraBoss=c1)。選「第 1 波」或「第 3 波」，再從「千年櫻守招式」選輪替或單招循環。可取消「先回答封印題」，把主動技能設為空槽，並用「相同配置重新挑戰」複測。
2. 地脈突根看到圈就離開，下一圈鎖在下一拍開始時玩家已到過的位置。百根蔓延往未染紅的寬扇區或相鄰空隙移動。巨木重擊須退到以王腳底為中心的圓形範圍外，待收招再進身（C1R1）。第三波可把血量設 25% 比對同一套招式。
3. 右上「畫面模式」切 HD-2D／Canvas，比對預警與角色遮擋。可另開 [候選山道](http://[::1]:8858/?dev=1&hd2d=v08&sakuraBoss=c1) 或 [舊招對照 Lab](http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure)。本機重啟預覽用 `$env:YOKAI_PREVIEW_PORT='8858'; $env:YOKAI_PREVIEW_HOST='::1'; node tools/serve-tilt.cjs`。

| 招式 | 3:00／8:00 | 啟動距離與範圍（世界單位） | 預警／生效／收招（秒） | 單次傷害 |
| --- | --- | --- | --- | --- |
| 地脈突根 | 2／3 次 | 王腳底 390 內逐次鎖定，圈半徑 62 | 每次 .82–1.06／.24，末次後 1.45 | 16 |
| 百根蔓延 | 最多 5／7 根 | 330 內啟動。根從王腳底外 64 開始，沿路徑最長 288、膠囊半徑 29，共用警示／碰撞，遇地形截短。兩端根軸間留約 120° 寬口 | 1.08–1.32／.32／1.60 | 16 |
| 巨木重擊 | 1／1 次 | 124 內啟動，王腳底為圓心、全向半徑 288（直徑 576，原直徑 288），建築仍擋住打擊與玩家擊退 | 1.35–1.59／.26／1.65 | 18，向外擊退 96／.24 秒 |

警示線即玩家地面中心的判定邊界。每次施放至多命中一次，收招後另有 .70 秒冷卻。離開 390 或找不到可達出口時停止接續突根；初次找不到安全空間時放棄該次並延 .75 秒重試。可走出口用遊戲碰撞、當下步速（計算上限 230）和 .14 秒反應餘裕檢查。百根蔓延以留白顯示寬扇區，旋轉根陣找可達出口。

預警沿用 B3R2 地面 pass 與 tilt .60。Canvas／HD-2D 共用已鎖定的地面座標、形狀與命中；高清本體沿用 B3R2 原圖裁切，生效後另畫地裂／根系。借用 `assets/img/vfx/enemies/sakura-tengu/` 的 `__bloom-warning`、`__earth-break`、`__root-bloom` WebP，與 `assets/audio/sfx/enemies/sakura-tengu/` 的 `__root-warn`、`__root-impact` MP3。原稿在 `art/stage3-sakura-pass/characters/`。缺圖時地面仍畫同範圍安全警示。

| 待供稿 | 建議檔名及路徑 |
| --- | --- |
| 樹根連段與放射的原畫 | `art/stage3-sakura-pass/characters/ancient-sakura-guardian__root-{tell,eruption,lane}.png`。透明俯視警示、細長根路徑、底部落地爆發各一份。核准後出到 `art/dev-runtime/img/vfx/enemies/ancient-sakura-guardian/`。 |
| 巨木橫掃弧與本體時間序列 | `art/stage3-sakura-pass/characters/ancient-sakura-guardian__branch-sweep.png` 和 `ancient-sakura-guardian__{windup,swing,recover}.png`。掃擊弧用獨立透明層，本體三姿勢沿用現有 `ancient-sakura-guardian__poses.png` 的腳底錨點，核准後出到同名 DEV VFX／`art/dev-runtime/img/enemies/ancient-sakura-guardian/`。目前橫掃生效只借地裂與既有攻擊姿勢。 |
| 三招獨立音效 | `art/stage3-sakura-pass/characters/audio/ancient-sakura-guardian__{root-lock,root-pop,spread-warn,spread-erupt,sweep-windup,sweep-impact}.wav`。分離木質前搖、低頻土裂與枝幹橫掃，便於逐招試聽。 |

夜櫻鬼姬（6:00）見 [C2 試作](#v08-c2)。C3 花天狗（9:00）保留妖風連斬、幻櫻分身、百櫻風暴，待定半血節奏、分身辨識與換區時機。

Chrome 159 機制短測與圖層取樣使用真 Boss Lab 開戰，在已出場場景定點、以遊戲更新步進控制截圖。六組候選命中、三招出口避開、玩家護盾、封印、暫停、牆面截停及三組舊招對照通過。HD-2D 預警 pass 2，角色 pass 5；生效後只見獨立地裂／樹根 raster。 [Chrome 收據](../scratch/hd2d-v08-sakura/c1/chrome.json) · [HD-2D 放射預警](../scratch/hd2d-v08-sakura/c1/w3-guardianSpread-warning-hd2d.png) · [Canvas 放射預警](../scratch/hd2d-v08-sakura/c1/w3-guardianSpread-warning-canvas.png)。

<a id="v08-b0"></a>

## 2026-12-12｜V0.8-B0 妖櫻山道隔離 DEV

第三關 HD-2D 只存在於 loopback 或私網 IPv4、port 8858、查詢恰好 `dev=1` 與 `hd2d=v08`。公開站、其他 port、多參數都不載入 Three.js。存檔鍵 `yokai-hd2d-v08-sakura-pass-v1`，不寫 `yokai-delivery-v1`。此 URL 的 `supportedStage` 只有 `sakura-pass`；夜町與雨港的 public／v07 判斷不變，也不建立雨港 wet、礁岩或岸浪。

地面呼叫既有 `paintTerrainRegion(..., "sakura-pass")`，512 世界單位加 12px pad，經 `sink.tile` 串流。泥土未載入時先空著，確認缺檔才 `unsupported` 回到 Canvas。房屋、森林、古櫻與道具用原圖 UV 與 `{dx:-w/2, dy:-h}` 腳底；森林可沿用 Canvas 的左右翻轉，招牌、道具與房屋不鏡像。WebGL context lost 沿用既有釋放並改畫 Canvas。tilt 仍是 0.60。

本機 Chrome 桌機：HD-2D、約 60 FPS、1% low 約 59.5、0 pageerror、步行後石階、神社與櫻樹仍在。Context lost 1 次後 backend 為 Canvas。同機 `?dev=1&stage=sakura-pass` 不建立 HD-2D。模擬觸控有進 HD-2D，截圖時暫停選單蓋住場景。沒有真 iPad。現行回歸 1818 PASS／0 FAIL／1 TODO。B2 起的遮擋、可切換光影與效能預算尚未做。未提交、未部署。

B1/B2 接地與遮擋核對（2026-12-12，B0 之後）：沒有找到需要修的腳底錨點或排序錯誤，故未改執行檔。房屋仍是 `h.y+48` 腳底與 `sakuraHouseMetrics`；招牌 raster 以 `upright(h.x,h.y+46)` 畫在 `h.y+59`，換算約腳底上 7.4px，Canvas 為 6.6px，差 <1px；先前 v08/Canvas 50% overlay 的高度差是兩次相機取景不同。真 Chrome 1280×720、v08 入口 0 pageerror、0 fallback、兩段 2 秒 59.997／60.000 FPS（1% low 59.52／57.80）。`sakura-house` 2、`sakura-sign` 2、mirrored 0；森林 35–37、mirrored 11–14（沿用 Canvas 的左右翻轉）。`b2-desktop.png` 有石階、神社與「神社」招牌、山宿與「山宿」招牌；`b2-tree-front/back.png` 用同一棵右側櫻樹證明 larger-y 前景與北側背景。`?dev=1&stage=sakura-pass` 仍是 Canvas。現行回歸 1819／1818 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/t1-b1b2.json`。未提交、未部署。

B3（2026-12-12）：v08 面板可各自開關光影、墨霧、櫻花動態與局部景深。預設前三項開、景深關，以便角色、招牌與石階維持可讀。開關只進 `sakura-pass` v08，不建立雨港 wet、海霧、礁岩、岸浪或港町光影，也不新增 URL。花瓣沿用既有 28 顆粒子，樹用原 raster 微擺。真 Chrome 1280×720、0 pageerror、約 60 FPS。現行回歸 1824／1823 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/t2-b3.json`。未提交、未部署。

B4（2026-12-12）：沒有改效能路徑。玩家匯出不在專案內，沿用給定的 v08-b0：HD-2D、won、最近 7200 幀 59.958 FPS、1% low 55.693、0 context loss、fallbacks 空、貼圖 71,541,648／100,663,296 B、1879 evictions、620 reuploads。預算正好是粗指標 96 MiB；結束時約 71%，最後兩分鐘不是卡頓。淘汰每 120 幀（超預算則 30 幀）只處理超過 120 幀沒看到的冷貼圖，超過預算或動態 sheet 超過 360 幀沒看到才釋放；重傳只計同一張 key 再被要到。真 Chrome 1280×720 桌機短測 119 幀 59.995 FPS、1% low 59.52、貼圖 40,199,056／167,772,160 B、0 eviction、0 pageerror。右移後 3 evictions、0 reuploads、約 60 FPS。回旅路地圖 `releases` 0→1 且貼圖計數清空；同一 v08 網址的夜町維持 Canvas。再進山道是新的 33,908,992 B。手動 Canvas 不計 loss；loseContext 恰好 1 次並回到 Canvas。模擬觸控 coarse pointer、phase 仍是 play：148 幀 59.596 FPS、1 幀超過 25ms、貼圖 40,199,056／100,663,296 B、0 eviction、離開後同樣釋放。`?dev=1&stage=sakura-pass` 不建立 HD-2D。無真 iPad。現行回歸 1824／1823 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/t3-b4.json`。未提交、未部署。

## 2026-12-10｜V0.7 視覺收尾決策

玩家授權收尾現有雨港畫面，轉入 C4 尾王機制；不增加 B5 等大型特效，不再任意更換已核准建築、礁岩、浪花、B3 光影與 B4 海霧候選。保留 B3／B4 比較及 Canvas 備援，B4-R1 修正後的真 iPhone FPS、iPad 十分鐘後續浪、實機混音與畫面閱讀仍待本人複驗。C4-B1 先使用獨立通用 Boss Lab，避免污染 V0.7 視覺基準；HD-2D 新海嘯效果與長局效能另於機制通過後驗收。未提交／部署。

<a id="v07-b4-device-r1"></a>

## 2026-12-10｜V0.7-B4 真機回報修正

真機收據 `yokai-hd2d-v07-b25.json`（iPhone）與 `yokai-hd2d-v07-b25 (2).json`（iPad）分析。iPhone 遊戲 4:59 的區間 36.11 FPS，後段 HD-2D play 4,838 幀平均 24.30 FPS。靈針占後段上傳 51.6%，港王 hazard 20.2%，Boss 立繪 9.6%。iPad 未錄到 WebGL loss 或運行錯誤回退，遊戲時間達 956 秒。海面 shader 和拍岸效果原共用日出視覺時間，達 600 秒後在延長戰鬥固定於 552 秒。

本機 DEV 修正改讓海面、船、拍岸及同步浪聲沿用既有雨景時鐘，保留日出控制與定格行為。雨港 HD-2D 靈針依等級與冰霜狀態快取原畫法，再在 GPU 旋轉實例。素材未就緒仍走既有備援。全新診斷匯出為 `yokai-hd2d-v07-b4-device-r1.json`，會記錄最後一幀的海面時鐘。

受控 Chrome 觸控視窗用相同場景重現。固定日出時間時海面像素差由 0 變為 17.35，定格時海面時間保持固定。12 枚 Lv4／Lv5（兩種冰霜狀態）在 90 個暖機後畫格，上傳 133,816,320 B → 0 B，單幀 1.42 MiB → 0 B，繪製呼叫 16 → 15；常駐紋理增加 495,616 B。前後 12 枚皆可見，定格 Chrome p95 幀間隔均 16.8 ms。專項 44/44、0 pageerror、0 shader error。真機 FPS、過 10 分鐘續浪、實機混音及港王重傳待進一步驗證。未部署。

<a id="v07-b4"></a>

## 2026-12-10｜V0.7-B4 近岸薄霧與遠景層次

玩家認為六格手繪浪花改善明顯，授權接續 B4，先保留目前浪花基準。雨港 v07 預設 B4，可在「雨霧與遠景」切回 B3 原畫面。北海與外側水面局部加低對比冷青薄霧，沿固定世界座標緩慢流動，越遠越淡化海面筆觸。較遠礁岩同步降低對比，遠方屋頂帶少量冷色，近岸、陸地、暖窗與招牌保持清楚。沿用 C-lite 的玩家與 Boss 保護半徑，減少動態時停住霧的移動。沿用 B3 光影、雨勢與暴雨規則。

GPU 合成沿用現有材質與實例批次。真 8857 Chrome 定格測試桌機／模擬觸控 2/2，每模式 54 幀間隔，均約 60 FPS、p95 16.8 ms。繪製呼叫桌機 14／觸控 15，常駐貼圖 30,562,960／32,584,336 B，B3、B4 皆相同，末幀上傳 0 B。北海取樣每色道平均差 6.53／6.11，中央陸地及切回取樣差 0。獨立 GPU 測試確認南北外海有效，岸邊、玩家／Boss 保護區、非雨港場景像素差 0。兩視窗的三術預警與招牌繪製通過，桌機通過 Canvas 切回 HD-2D。專項 37/37，0 pageerror、0 shader error。本輪未跑全套、長局及真 iPad。待玩家確認遠景明暗、霧量、實戰與答題閱讀。

<a id="v07-b3-shore-splash"></a>

## 2026-12-10｜V0.7-B3 北岸拍岸水花

玩家確認長條浪花通過美術驗收。接續 B4 霧量、實戰閱讀、實機混音與真 iPad 整體驗收。

玩家指出首版畫格太窄、近似塊狀。現行候選重新畫六格橫長帶狀白沫，世界寬度 492–542 單位，為首版兩倍。中段有數道較高浪脊，兩端隨輪廓降成薄白沫。破浪格不透明輪廓約 481×52 px，兩端高度 11／15 px，六格邊框皆透明。沿用約一秒的拍岸節奏、世界錨點及近岸浪聲，鏡頭剔除以新寬估算。成品 `art/stage2-rain-port/scene/b3-shore-candidate/rain-port__shore-wave-long.webp`（1536×144、73,398 B，SHA256 `96cbd0a2811baf71935b078173052981d8f7f4f2d209675a0a332e15544c143e`），生成母稿 `exec-030e4493-92e7-4238-a356-72a0aee0e770.png`（SHA256 `49d0ed34e9555412619f1892b53ce4aec3ee069c09a61d6294dd38e77278e0e4`）。專項 26/26，Chrome 真 8857 載入與缺圖 2/2、0 pageerror、0 shader error。觀感與真機待玩家確認。

首版依玩家要求改用六格墨線木刻風浪花。基於雨港原海面作風格參照，由 ImageGen 產生透明六格，等比整合至 1152×336 WebP，底沿輕羽化。每波維持固定比例及世界位置，透過畫格表現捲浪、破浪、泡沫散開，約一秒。缺圖時略過整組。首版素材在 `art/stage2-rain-port/scene/b3-shore-candidate/rain-port__shore-wave.webp`（125,660 B，SHA256 `09c85e5d0c63e117488a6bf8e702e32af051c6426929f51de2576ce44ed32ce0`）。生成母稿 ID `exec-e454d743-222f-4545-a2d5-acf226e80514.png`，SHA256 `cbebd76a1a7f8b540f704189502f68b32c120427f943475b5a1a97862429bb06`。

「拍岸浪聲」是隔離 DEV 可關閉的非循環環境音。玩家靠岸且接近浪位時，按距離降低單次音量。日語開始時淡出，答題中、港王活躍、近處至少三個敵人或剛有打擊聲時保留音訊優先權。聲源是 Luftrum 的現場錄音，從 58.25 秒剪出 1.03 秒，轉單聲道、濾波與淡入淡出，候選 MP3 6,716 B，SHA256 `2d53269c23e5047c3b9fb84135ffa01ebdc46305411099f61950348cc85ec71c`。本機候選待玩家聽審。[Oceanwavescrushing.ogg](https://commons.wikimedia.org/wiki/File:Oceanwavescrushing.ogg) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

驗證 54/54，含畫格、世界定位與既有音訊迴歸。Chrome 桌機真 8857 短測 2/2，開場遠處靜音、靠岸實際 Web Audio 播放一次、詞語開始時停止、關閉浪聲後白沫繼續繪製，另模擬圖檔 404 時安全略過且無浪聲。0 pageerror、0 shader error。實際裝置混音與真 iPad 待驗。

### 歷史版本

玩家肯定 C＋B3 的畫面，追加偶爾打上岸的水花。雨港 v07 自然試玩沿北岸固定世界位置錯開出現，白沫由海面推上岸、揚起短水花，約 0.95 秒退去。取樣自原高礁圖的手繪白沫，兩層共用 70×142 的記憶體貼圖。定格、原始水域及系統減少動態時停用。專項 15/15。真 8857 Chrome 桌機短測 419 幀，水花峰值 2 張、首次上傳 39,760 B，減少動態後完整取樣週期水花 0 張，0 pageerror、0 shader error。真 iPad 與實際觀感待複驗。本輪僅本機 DEV。

玩家回饋原水花太小。三倍縮放版本通過技術短測，玩家回饋放大使浪花偏離原海面畫風，已採用六格手繪風候選接續。

<a id="v07-b26r3-b3"></a>

## 2026-12-09｜V0.7-B2.6R3 混合礁岩與 B3 雨夜光影

隔離 DEV [8857](http://127.0.0.1:8857/?dev=1&hd2d=v07) 預設 C＋B3。A 使用原高礁原分布，B 保留 B2.6R2 的低礁遮縫，舊版「新礁岩・原分布」仍可選。C 以 512 世界格線定位北海主要接縫，錯開高礁的寬度和腳底，低礁分散至次要縫及格線之間。五棟及三礁沿用各組完整解碼、自動載入和手動替代。缺檔該組回原圖。

B3 可獨立切回 R2 光影。建築暖光依五棟窗門與燈籠的水平位置落在近處濕地，加入窄暖反射及基座接觸陰影，合成進既有地面分塊快取。石板及木面沿用濕地亮度遮罩，暗面偏冷、亮面保留濕光，岸線陸側有窄陰影。高礁使用較深青灰，低礁保留較亮濕邊。光影作用在地面與礁岩，角色、怪物、配送和答題、招牌、HUD 沿用各自繪製路徑。海浪取樣、船、水域規則、正式 S1 與 Canvas 路徑沿用既有設定。

專項 14/14，語法與 diff 檢查通過。真 8857 的 Chrome 桌機／模擬觸控 2/2，驗證 A/B/C、舊分布、B3 開關及定稿 5＋3 自動載入。另以各組一檔 404 驗證回原圖，桌機也通過 Canvas 切回 HD-2D。三個瀏覽器情境均為 0 pageerror、0 WebGL shader error。定格 B／C＋B3 各取 54 幀間隔，兩視窗約 60 FPS、p95 16.7–16.8 ms。兩模式常駐紋理桌機 31,595,152 B、觸控 33,616,528 B，均在上限內，穩定取樣末幀上傳 0 B。

用實際礁圖 alpha ≥128 取樣北海縱縫，開場視窗 B 182/632（29%）→ C 344/632（54%），0–6144 世界範圍 B 1135/3792（30%）→ C 1436/3792（38%）。這是覆蓋抽樣。待玩家比對接縫殘留、礁岩疏密、暗部反光及實戰字樣、敵我辨識，並在真 iPad 複驗。技術上可接 B4，建議先固定本輪玩家核准的光影基準。未提交、推送或部署。

## 2026-12-09｜V0.7-B2.6R2 定稿自動載入

v07隔離DEV限定runtime mount後由既有stage2 scene同源HTTP載入b25r34-approved五棟、b26-approved三礁（cache no-store），各組完整解碼才啟用，手動新選檔優先。預設建築定稿＋融合B、礁岩seams＋水域on、既有B1濕地；原圖/A/B及手選保留。未改serve白名單或正式素材。八檔實際HTTP SHA與本機相同。Chrome真8857 PC/touch短測2/2：自動5+3、HD-2D、建築body 2/3、礁岩3/4、texture30431888/32453264 B均預算內、0 pageerror；模擬兩組各缺一檔，均保持原圖。專項13/13、node語法/diff及新版HTTP200通過。非真iPad或完整長局、未宣稱海面無縫。正式玩法與部署不動，接B3/B4。

## 2026-12-09｜V0.7-B2.6R1 礁岩遮接縫

玩家實機圖顯示礁岩較低、海浪圖案仍有接縫，要求礁岩遮擋。查核實際sea 512×512，tileImage scale=1、世界原點週期；三張礁岩已在b26-approved且SHA符合先前交付。新增 DEV A/B：A新礁原分布、B遮接縫（載入三圖預設B）。B以原始海面縱縫x=slot*tw為中心±24固定hash偏移，岸外foot=minY−12…50、寬300–354，跳過部分槽；額外稀疏外海列在floor((minY−140)/th)*th橫縫與縱縫交會，約1/3槽、寬260–314，橫縫穿過礁群bbox內部。保留長寬比例、原圖及A分布、無鏡像、不隨鏡頭或時間重抽；僅北海，南碼頭船隻不改。單元新增格線/海域/跨鏡頭穩定/橫縫交會/A/B測試，13/13；node語法、git diff check、8857新runtime及renderer HTTP200。幾何bbox不等於所有不透明像素都遮住縫；海面原圖與shader不變、不能宣稱整海無縫，真畫面仍待玩家確認。未提交部署。

## 2026-12-09｜V0.7-B2.6 三礁岩美術核准、DEV接線

玩家核准最後一批礁岩，採最後一張原畫generation 0171bae3-93c9-47c7-a93d-df6dad3a5c7c切片（透明間隙，等比768寬WebP q94），shelf 768×101 SHA 6d9bcd2a46e5a5d6801b0ab763f18d032ee60e5334555b2bce96d5a5c0581a3c、fault 768×260 SHA 492e13508d16808e403e68256e20482f4f6c2c4a957ad3d67e5a62367ef497d0、islets 768×235 SHA 6c1bb16f816bc81ea5654777febac2c5ee6ff7ef6f2bc03aee059bc19135d106；alpha 0–255，ZIP 225249 bytes CRC通過。MCP1匯入來源驗證拒絕，尚未落本機；目錄b26-approved供玩家放檔。DEV限定完整三圖原子載入、SHA、原圖/試作切換，自動開B2R1水域，舊slot/寬/foot不變，候選依真aspect ratio且無鏡像，正式Canvas/S1不改。專項12/12，node語法/diff檢查通過；8857曾拒絕連線，啟動呼叫outcome_unknown後以獨立HTTP核實200、新runtime已供應，PID23364。尚未跑真礁岩同場或新完整回歸。五棟B2.5R3.4已在本機指定目錄，SHA全部與交付ZIP一致，sharp WebP/alpha檢查通過：魚768×636、酒705×768、茶768×701、倉768×607、商768×576；正式圖未覆蓋。未提交部署。

## 2026-12-09｜V0.7-B2.5R3.4 玩家核准／B2.6 礁岩接續

R3.3 兩棟真Three.js白模18°/yaw32°，同軸最大誤差<1e-8°、背坡遮擋、透明PNG960×720、無pageerror。五棟初版同場玩家認為過亮過乾淨；R3.4 船具店與倉庫改冷灰雨夜、濕瓦濕石、局部暖光；魚市工坊依玩家指定較早期格局改雨夜色，避免與船具店類似。玩家最新回覆「可以通過了」，記錄同場視覺核准；非精密成品角度量測或效能測試。ZIP五圖待玩家放入 `art/stage2-rain-port/scene/b25r34-approved/`（已建目錄），尚未驗證本機實際五圖，正式資產未覆蓋、未提交部署。B2.6 原礁岩已查核 `assets/img/stages/rain-port/scene/rain-port__cliff-north-rock.webp` SHA256 22f3455c7b8fcfa4d7a4919de892d59777108f516d04cac92c6ff5acb3546cff。下一步生成真不同形狀濕礁變體，保留原圖與既有水域位置/腳底；不得增加岸上碰撞或遮蔽，A/B通過後再做B3/B4。

<a id="v07-b25r32"></a>

## 2026-12-09｜V0.7-B2.5R3.2 船具店美術核准

MCP1匯出真正18°無線白模PNG（960×720、36165 bytes、SHA256 8cd6aec5e16738a1ce635c44fc13817bef77acfa3a4bf725c624da0b2ac5e329），ChatGPT圖像工具依其覆繪單層船具店（generation id 1a01f426-2a3c-421a-9d13-40c0dce2bb68）。玩家明確「可以 這版通過」，記錄視覺核准；成品尚未落專案、alpha及疊圖平行誤差未驗，不冒稱正式素材核准。接續魚市工坊低矮開放棚、港町倉庫挑高貨門及裝卸設備，固定同相機、各建築白模後再覆繪。五棟同場HD-2D A/B仍待驗；正式圖、玩法不變，不提交部署。

<a id="v07-b25r31"></a>

## 2026-12-09｜V0.7-B2.5R3.1 白模18°玩家定案

R2 三棟自由生成圖功能外形過於相似，後續低層重畫仍有船具店屋脊／屋簷／基座方向偏差，不核准。R3 以實際Three.js正交白模取代只寫角度的生圖提示；初版36.87°看見背側屋面，被玩家否決。R3.1 保留yaw32°、屋面坡度23.8864999°，幾何背坡可見臨界20.5843786°；六個角度12/16/18/20/24/36.8699°測試同軸最大角差<1e-8°，Chrome無pageerror。玩家比較圖後明確接受16–20°並選18°。18°無線透明960×720 PNG `scratch/hd2d-v07-b0/wharf-shop-guide-18deg.png`，比較 `house-perspective-r31-compare.png`，源 `house-perspective-guide.html`。只做製稿幾何，不改引擎tilt=.60。白模未覆繪；下一步須實際白模引導船具店美術、驗成品平行/遮擋/接地/辨識，不把之前自由生成當作白模覆繪。MCP1圖片匯入仍有來源限制，保留既有核准圖與正式版；未提交部署。

<a id="v07-b25r1"></a>

## 2026-12-09｜V0.7-B2.5R1 結案

玩家七項全通過，無其他意見。雨港隔離DEV新增獨立融合開關：原 raster／native building sprite＋分離招牌、雙層接地墨影、保留原圖的墨線紙感與局部冷暖／遠近空氣色；既有透視、尺寸、腳底、屋頂淡化及排序不變。非完整 Lambert 光照或語意屋簷遮罩。專項11/11、PC/touch短測2/2，既有原畫交換檔名僅驗技術流程，PC59.97/touch59.99 FPS、1%low59.52、穩態上傳0；現行1766 PASS/0 FAIL/1 TODO。玩家確認實際候選視覺，候選母稿未落專案，SHA待實際檔案；不等於正式替換核准。

<a id="v07-b25r2"></a>

## 2026-12-09｜V0.7-B2.5R2 五棟統一準備

目標魚市工坊 `building_fish_workshop`、港町倉庫 `building_port_warehouse`、碼頭商屋 `building_wharf_shop`，保留原建築身份與位置。正式原畫皆存在；核准番所茶屋768×701、海潮酒肆705×768實際候選仍 MISSING，不能以既有正式圖代替。DEV 增同時選兩張或完整五張 WebP，缺件/異名不取代上次完整選圖，來源SHA、尺寸及記憶體載入沿用；R1融合、Canvas及正式素材不動。技術fixture：11/11專項、PC/touch五檔短測2/2（交換既有原畫檔名，非重繪）；原兩檔與五檔可切換、三檔拒收保留上次完整組、五檔SHA皆存在、前兩檔SHA與雙圖模式一致、場景相機不變、可回原圖、0 pageerror。畫面內native body/sign各PC 2/touch 3，常駐紋理29,234,352/31,522,192 bytes未超預算；8857 HTTP200供應新版，語法及diff check通過。未驗真實五張新圖、未跑完整新回歸或真iPad。待實際母稿與三張重繪後人審；本輪不進礁岩/B3/B4，不提交部署。

### B2.5R2 實際候選製作補記

玩家已提供核准兩張參考母圖，原位元保留；ChatGPT image generation 參考兩張原畫生成三棟1254×1254 RGBA PNG，透明邊裁切、等比縮至768px上限並轉WebP（quality94、alpha100），不改原兩張。五圖均RGBA含透明、ZIP五檔完整，未驗精確角度或實際引擎同場。MCP1附件匯入因 trusted MCP host-file provenance 拒絕；五圖仍在ChatGPT端，玩家解壓並選取五檔，不假稱已落本機。以下皆為實際交付候選 SHA256：

| 檔名 | 尺寸 | SHA256 |
| --- | --- | --- |
| rain-port__building-port-teahouse.webp | 768×701 | 34fa63028ff33f84592655dc6395dddedcef1294a2e6d9ef45bb578b8debbeae |
| rain-port__building-port-tavern.webp | 705×768 | e89aeba319aebf23c699ea4791af3d294078cbd5f9ea6291667939c7fb049bab |
| rain-port__building-fish-workshop.webp | 762×768 | e3d79df78ea7d1197467c841008086d5fdc0aa22a4c4f67df599fc5c9ddc7e39 |
| rain-port__building-port-warehouse.webp | 759×768 | 0b92b143a13e6d15bf0cb0b2faa37d0a3488886f044f1bf55e4d9d61b520828f |
| rain-port__building-wharf-shop.webp | 750×768 | 2f70796af54fcf8abd605e9b8128d7b1c473998c04f49ff1c22531be5640a788 |

三張新圖為待審，不聲稱角度精確量測或已達美術核准；原場景及玩法不變。下載ZIP名稱 rain-port-b25r2-five-buildings.zip，五檔合計約1.23MB。原母稿來源為玩家上傳，三張PNG來源SHA依序為 8dd4355d49f17a7c42f50610a9d026cf562a4afe109be9f34ea104a4679c1e6e、ff8d4f4f80bad35ae1db641f583c64d84c9ab8133a563008aaee334d53a789f3、52a1cbdcd6793875eb5d3a197cec0253fb442d43d119fa2106e92704983343cc。暫不進礁岩/B3/B4。

<a id="v07-b25"></a>

## 2026-12-09｜V0.7-B2.5 建築投影試作

**玩家追加驗收：透視通過，HD-2D 風格整合待做。** 玩家實際選入兩圖，確認兩棟視角相同且自然，可作統一角度基準；截圖顯示60.0 FPS/1% low59.5，非完整效能回歸。未核准正式替換，未聲稱精確量測AI圖角度。共同規格已寫入 ART_STYLE §3、ART_PROMPTS A4、ASSET_CONVENTIONS。B2.5R1 優先查建物 raster/actor lighting/shadow/depth，保留透視、原寬與腳底，做同場可逆 A/B；需要實際候選檔與 SHA，不將上輪本機選圖誤稱已入庫。瀏覽器複驗仍有暖機逾時，保留失敗證據。下一輪不重做前階段，不自動發布。

玩家同意兩棟番所茶屋/海潮酒肆候選，目標同一約37°斜俯視、30–35° yaw、垂直柱、相近基座及受光；生成圖不宣稱精確量測角度。透明候選拆為768×701/705×768 WebP，MCP1 host import 拒絕 provenance，故未落專案資產路徑。8857 v07 DEV 增加雙 WebP 本機選圖與原圖/候選 A/B；只在頁面記憶體保存，兩圖皆解碼成功才啟用，圖片ID保持原世界槽位，原圖模式、Canvas、S1及正式關卡不使用候選。保留顯示寬、底部錨點、黑描邊標籤、配送判定與碰撞，cache revision 隨切換/重選更新。針對性單元10/10、8857首頁及runtime HTTP200。首次 `--rain-port-dev --house-review` 暖機45秒逾時（僅2 HD幀，無pageerror），實際新圖未能進入本機自動測試，待玩家選圖驗收。未提交部署。

<a id="v07-b2r1"></a>

## 2026-12-09｜V0.7-B2R1 船隻水線／海浪動態

B2 玩家圖：海面縱向交叉墨線、海水太靜、礁岩同造型且過亮/高、船稀少且擱岸。船從land prop輪轉移至獨立420世界單位槽位，位置抖動固定hash、116/122/128px寬、原畫鏡向、以ph及tilt計算最上端在maxY之外（14px留白含±2.8px bob）；影子落水、視界及答題避讓保留；spatial不再提交舊boat actor。Canvas維持原樣。B2R1 on時浮動；off仍保留修正船位。礁岩原畫縮放.86/1/.94、錨點偏移及鏡向，取消統一+10%高度；目前僅核准一張礁岩，非三張新畫，真正變體待人審。海面原圖邊緣融合由3.5%縮至.6%（約3源像素），減少重疊墨線；位移7.5/5.5、速度1.85/1.55、岸線8–42平滑、12px gutter。石木原畫及B1不改。單元新增投影完整在水面、密度、無重複船、浮動測試（固定正式tilt .60）；9/9；第一輪瀏覽器抓到礁岩slot參數漏接已補，重跑通過。PC/touch 2/2，源邊差3.14→0，GPU跨片.00322/255、地板0、1.6秒時間差16.56（B2 7.27），實際A/B/A差5.40/5.83、還原.25/.53、穩態上傳0。PC定格截圖目視船完全在海面、3艘提交（部分HUD遮擋）；完整1764 PASS/0 FAIL/1 TODO；港王預警56.13/56.14、命中60/60 FPS，1257單位跨區短測。無新原畫、未改碰撞或正式入口、未提交部署，玩家仍需確認動態與接縫，真iPad待驗。

<a id="v07-b2"></a>

## 2026-12-09｜V0.7-B2 水域與碼頭深度

玩家已核准 B1/B1R2，地板幾乎無縫；海浪仍有些接縫。B1預設on；新增B2水域深度獨立選單預設off，只有v07雨港生效。原512×512海面雙軸快取柔化，初次8.5%出現少許墨線重疊，收窄至3.5%（18源像素），不改石板/木板的既有8.5%及原稿；兩模式均用修正海面。B2 on將礁岩自地形分離為原透明圖sprite、原world slot/腳底不變、投影高度+10%；港灣原海面以世界位置及遊戲時間做1.65/1.25世界像素UV振幅、4px gutter內取樣、距岸12–65平滑啟用，岸緣及遠水輕微壓暗，走地不套用；碼頭船圖±1.8px隨時間浮動（保留答題避讓）。無新圖、無反射target、無玩法/碰撞改動，Canvas/S1維持。

實際源畫海面邊界3.14→0、石板27.88→4.67不變、貼片重疊0；隔離GPU四片/單張動態海面邊界RGB差.00161/255，B2相對off海面差7.738、1.6秒時間差7.268、純走地差0。真合成定格 off/on/off PC/touch A/B差3.512/3.711，還原.186/.490；2/3礁岩row，texture26,412,512/26,928,608 B，較B1增加1,163,264 B（1.11 MiB），末幀上傳0；切換時會重繪既有terrain但不增加持續上傳。三術預警52.74/56.14 FPS、命中60.00/60.00 FPS（29幀間隔），1253.52單位短移通過、貼圖未超預算。PC/touch隔離短測2/2、現行1763 PASS/0 FAIL/1 TODO，git diff --check、8857 HTTP200。局部真畫面待玩家確認海浪線條及礁岩/船動態；短測非真iPad長局。未提交推送部署。

<a id="v07-b1r2"></a>

## 2026-12-09｜V0.7-B1R2 局部亮暗矩形根因修復

玩家 JSON v07-b1r1，player 899.267/302.042、camera 899.267/302.042，width1042.571、height600，CSS1649×949，worldRevision 0,0|1,0;3,0，FPS60.00、1% low59.41、texture29,983,408B、0 fallback/loss/eviction。`--rain-port-dev --left-seam --capture` 重現開局往左上及左移（x898.94/y301.12），凍結後 Canvas/HD往返，單獨顯示 HUD / WebGL 實際截圖：舊 Canvas `drawStageWeather` haze 的 viewport-local fillRect 在 world transform 下形成半透明矩形，非貼片光照/缺畫/快取失效。修前 HUD 實際 alpha>3 取樣覆蓋100%、mean22.158，斷言失敗；`legacyFog` 僅 spatial 路徑 false，保留原 Canvas 默認 true、雨絲與水花、濕地 B1、B1R1 邊緣柔化。修後 PC x898.92/y301.10 覆蓋0.741%、mean0.401，touch 0.725%、mean0.257；兩組短測通過，同畫面切換座標保持，修後截圖目視矩形消失。現行1763 PASS/0 FAIL/1 TODO。B4 將以 spatial fog 取代，玩家待確認；不將此次修復誤認為所有原畫拼接全消失。未提交部署。

## 2026-12-09｜B1R1 局部接縫補充診斷

玩家回報修後仍有一格明顯直線，但左右走動其他位置自然。暫停全域柔化，不將局部現象誤判為 B1 shader 或整個 GPU 分片故障。新增 `tools/lab/hd2d-static-smoke.cjs` GPU 單張1024 vs 四張512 的相同材質及燈光像素對照：實色邊界差0、原圖邊界平均差0.00126/255，PC/touch 相同；未重現分片本身光照跳變。`--rain-port-dev --north-seam --capture` 北岸自然移動三處（PC x1350、1741、2136，y約200）與模擬觸控開局，36組相鄰貼片重新繪製8px重疊區差0；此非原先玩家座標或已快取 GPU 貼圖的完整驗證。B1R1 保持，沒有再改正式渲染或原圖。若再見異常，請玩家原地匯出效能 JSON，以 camera/player/chunks 定位單格，勿因未重現就宣告修復或繼續全域磨圖。B2–B4 未做。

<a id="v07-b1r1"></a>

## 2026-12-09｜V0.7-B1R1 雨港地板接縫

玩家截圖在 B0 已有可見直線，不能歸因於 B1 濕潤 shader。原始石板左右邊緣平均 RGB 絕對差 25.87，內部中心相鄰差 9.99；木棧道也有邊緣差。HD-2D 專用 portSeamTile WeakMap 快取，雙軸成對柔化約 8.5% 源圖邊緣，石木過渡僅左右柔化；保留原始畫面尺寸及中央，不改正式 Canvas。512 世界單位 port-floor 加 4px gutter 並用 UV inset 取樣，原始素材不改、S1 不加 gutter、B1 shader 不改。實際原石板1254px/世界週期627 的繪製邊界差 27.8815→4.6741（-83.2%），兩個獨立繪製貼片的8px重疊區 RGB/A 平均差0。PC/touch B1 畫面 A/B 差2.86/3.24、關閉還原0/.33、末幀上傳0；貼圖容量25,249,248/25,765,344 B，較 B1 各增加297,216 B。港王預警54.37/54.37 FPS、命中60.00/60.01 FPS（短測，不代表真 iPad），1253.48 單位跨區串流通過。隔離瀏覽器2/2。仍需玩家目視確認原截圖場景；未提交部署。

<a id="v07-b1"></a>

## 2026-12-09｜V0.7-B1 濕地反光及 B0 港王／串流技術驗證

玩家核准 B0.1。B1 使用原石木 raster 亮度作濕潤遮罩，深色材質略暗、高光偏冷、玩家提燈局部暖反射；岸界 min/max 180/780、石木 seam 600，海面不受影響。僅 v07 隔離 runtime 建立帶 `wet` uniform 的 shader，第一關 shader 保持原樣。B0 預設 off，可選 B1 on，Canvas 不套用；無新增素材、鏡面反射 target、貼圖預算。定格 off/on/off 實際合成圖 RGB 絕對平均差 PC 2.96/touch 3.05（0–255），關閉還原0/.26；貼圖容量相同 24,952,032/25,468,128 B、末幀上傳0、同玩家與相機。美術強度仍待玩家驗收。

港王原先每 hazard × 全視區 tile 會成倍增 raster，潮浪各片依各自 lateral extent 重拉伸。改共用有界可見區 raster（最大1500×1500 world），各潮浪 clone presentationLateral 共用整視區，不修改 AI。右上新增三術預警／命中＋512靈玉及Lv5靈陣定格：純 presentation fixture，沿用真 hazard painters、原地面層與後置潮浪頂/預警 rails，未加入 enemies/AI/傷害/音訊。PC/touch 三術兩相4/4，原 hazard art ready、1片，中心非黑100%、texture 26,820,160/28,282,432 B；raster及末幀上傳1,182,720/1,612,800 B（動態上傳尚未消除）。29幀間隔短測預警54.38/56.13 FPS、命中59.99/60.00 FPS；不代表長局效能、真機或玩家對齊驗收。7秒短移1257.34單位 worldRevision 1,0→3,0、texture30,805,840 B，合成像素檢查通過。完整現行1763 PASS/0 FAIL/1 TODO，雨港隔離瀏覽器2/2，正式靜態6/6（S1 mask11/c-lite、S2 Canvas 0 GL、追蹤參數正常、零pageerror/404），語法和 git diff --check 通過，8857 HTTP200。未提交推送部署。下一步 B2/B3/B4，B1 人審及真 iPad 待驗。

<a id="v07-b01"></a>

## 2026-12-09｜V0.7-B0.1 玩家回饋：招牌描邊／答題區避讓

玩家認可 B0 基準畫面，回報 S2 建物名缺黑邊及繫船柱蓋住答案。`paintHouseSign` 共用 S1 21px/400、#f4e5c5、#19130f 3px round 描邊；S2/S3 名稱不變，S4–8 原先直接返回 raster 未繪名稱者依現有角色補招牌。`coversAnswerPads` 將 upright 真圖寬高及 tilt 投影與答題文字保護範圍比較；S2 兩套碼頭裝飾衝突不畫（不改世界／碰撞），S3 非碰撞裝飾於答題可見時避讓，S4–8 路線物件衝突時 alpha .16，保留碰撞與全部題目座標。3 新測試通過，現行1763/0/1，PC/touch雨港短測2/2、定格512玉+Lv5靈陣仍正常，開局非黑99.13%/99.12%、定格100%，固定負載貼圖37.19/35.43 MiB；無 pageerror。此測試不等於實際回報場景或所有建物已人眼驗收。未做港王固定測試及B1–B4；未提交部署。

<a id="v07-b0"></a>

## 2026-12-09｜V0.7-B0 雨港技術基準（開局及定格短測通過）

正式 runtime 限精確本機/私網 `:8857/?dev=1&hd2d=v07`；主進度、教學、地圖位置使用 v07 獨立 key，正式規則保留。原地形 painter、512 世界錨定 tile / readiness stamp、原五建物 raster 與招牌、碼頭道具、ripple / rain、港王預警 painter 接線。B0 不啟用 S1 視覺 mask，不增素材或貼圖預算。共用 runtime 修正 GL render-time loss 搶先 DOM 事件時的診斷計數，備援流程不變。

集中 panel 沿用既有 PORT_PERF：自然／定格當前場景／512 玉／512 玉+Lv5 靈陣，v07 定格凍結遊戲及天氣時間，模式往返相同玩家座標、相機、遊戲時間；JSON 附 portPerformance。PC preview `http://127.0.0.1:8857/?dev=1&hd2d=v07` 已啟動、首頁/runtime/音訊 catalog HTTP 200；目前僅 loopback，LAN 尚未確認。

驗證：現行回歸 1760 PASS/0 FAIL/1 既有 TODO；正式靜態六組 6/6、公開 S2 0 GL、S1 mask 11/c-lite，分享追蹤參數正常，0 pageerror/404。B0 靜態 PC/touch 2/2：開局中央非黑 99.22%/99.18%；PC WASD 130.34；GL loss 1、手動備援/恢復；官方 best sentinel=1234 不變。靜態 DEV 音訊 catalog 404（loopback optional fetch；實際 server HTTP 200）。定格 512 gem+512 shadow+靈陣底及3 canopy rows，HD/Canvas 非黑均約99.98–100%；texture 37.40/160 MiB PC、35.64/96 MiB touch。初次40幀含資產暖機 PC 42.54/touch 50.87 FPS，非穩態/真 iPad 結論；開局前一輪 51.15/53.07 FPS 含切換。截圖已存 scratch/hd2d-v07-b0，圖片回傳 RPC 失敗，尚未完成肉眼圖層審查。尾王潮扇/雨渦多 hazard、長距離串流、B1–B4、真 iPad 皆待驗；不可當成公開候選。無長局、未提交推送部署。

<a id="v07-a"></a>

## 2026-12-09｜V0.7-A 雨夜港町接手與適配盤點（B 尚未實作）

基線 master / origin/master `26f82be`、開始時乾淨；Pages API latest build status=built，commit=26f82beed328cd0b1ce299c629bbc69bd10de79c，2026-12-08 17:44:24 UTC；Herdr agent list 空、CodeGraph 530 files / 10689 nodes，索引最新。V0.6 正式入口非 loopback 靜態六組重跑均通過、0 pageerror/404，正常夜行町與分享追蹤參數合成中央非黑 99.59%/99.59%，觸控 99.59%；雨港仍 Canvas、0 GL。既有 smoke 新增雨港合成中央非黑 >65% 門檻後再跑六組全通、雨港實測100%（僅非黑檢查，非美術驗收），0 pageerror/404；PC 99.59%、touch 99.60%。未自然長局、未部署。

### 現行場景及適配邊界

- `js/world.js:84` 雨港為橫向串流，Y 180–780，石板到碼頭接縫約 Y=600（600 高戰鬥帶的南側 30%=180），兩側不可行走；碰撞、房屋、配送點不變。renderer 的 `paintPortBoundedTerrain` / `paintTerrainRegion` 擁有北界、石板、木棧、南海、世界錨定連續鋪圖及過渡帶，不能改用 night-town 單圖 publishNightFloor。
- canonical manifest 20 張正式選用場景：5 建物、5 道具、2 海岸、4 石、3 木、1 接縫；另 4 核准敵人圖見 ASSET_CONVENTIONS，3 歷史 blocked 水系候選不可自動升格。維持現役 loader/alias。泥地副本在目錄存在不等同現役核准。港町已禁止石燈籠/路燈/燈塔道具，不能為 B3 照搬第一關燈位；優先提燈與原畫窗光。
- `game.js:9021` spatial 一律 publishNightFloor；`game.js:9640+` house spatial 路徑讀 night-town ART，跳過 renderer.drawHouse 的五種 S2 決定性分派（houseSlot）、尺寸、招牌與遮蔽；drawPortSceneLayers/drawS2BuildingsAndProps 的沿岸道具、actor.port 仍原 Canvas。直接解除 runtime 的 night-town gate 會漏圖/錯圖/錯排序，不能視為低風險。
- 共用 cameraFrame / Pass / sprite batches / texture lifetime / fog depth protection / actor & skill submission / fallback / HUD alpha / diagnostic JSON 可重用。runtime sink.tile 現按 image identity 快取，雨港多圖非同步需完整 readiness/revision key（現有 drawGroundBase 的 portStamp/kitStamp/s2Stamp 可作參考）；512 tile 僅 1 MiB RGBA/張，實際張數與畫質先量測，不提高 touch 96 MiB / desktop 160 MiB，不盲降貼圖。
- game.js 的地面 ripple 仍直接畫 ctx，drawStageWeather 在 spatial 時略過；drawAtmosphere 原有 24/22 兩層雨線及18個水花保留。潮汐/扇形/雨渦的地面 VFX、10120+ 的潮頂及預警補畫（在靈陣上）和配送文字必須檢查實際 pass 順序，不能只看 GPU 計數。Boss raster bounds、透明 HUD 合成與遠端/DEV gate 都需受控測。
- 11/24 真 iPad Canvas 確認最低肉眼46–47、末段51+、512玉54–55 FPS、無背景閃爍；文件摘要約55.6 FPS 快照均值，非逐幀平均。舊主要實機瓶頸空中粒子/混色（隔離 A/P 35.6–37.8→55.2–58.1）、terrain backing/self-blit、HUD陰影、靈玉、雨、全視口光罩、水柱/海嘯即時遮罩。背景消失根因未證實。保留已核准 Canvas 路徑；本輪未重新取得真機數據，不宣稱 HD-2D 效能改善。

### B 工程路線與門檻

B0 先隔離正式 runtime 的 rain-port adapter（不套 scratch server patch），精確 loopback/private LAN + dev=1 + 專用 hd2d token，獨立 save key、標準技能規則、初建透明 HUD；非 DEV / 其餘關 / 原 Canvas / S1 B11 C11 D0 c-lite 不變。共用真圖 terrain painter，按海/石/木/過渡保留世界座標、穩定 tile 與 readiness key，核對負 X、接縫、北南界與地形串流；抽取同一份 S2 建築/道具描述供兩 backend 消費，保留 anchor/裁切/原尺寸/alpha/招牌與道具排除。先確認 VFX 排序、雨勢、輸入、備援；B0 不通過不得交玩家當成 B 全開。

| 候選 | 初輪方案（全用現有圖，先不生成新稿） | 不採用 |
|---|---|---|
| B1 濕地 | 既有石木 raster 的局部亮度浮紋＋低對比濕潤光斑，按地面類型限制反光，提燈照亮地面；若現圖無法表達水窪再提新稿 | 全地圖鏡面、全屏高光、SSR |
| B2 水岸 | 原海面與石木接縫，船/錨/貨堆分層；海面局部低幅 UV 波紋，只作用於海區，不改碰撞，若有必要才做稀疏破碎倒影 | 額外反射 render target、水面整片移動、重建地圖 |
| B3 雨夜 | 關卡專屬冷青墨環境與暖提燈/原畫窗光，保護敵人、配送與預警；沿用現有 point light / shader | 照搬夜行町石燈籠、全局藍濾鏡、增大量動態光 |
| B4 雨霧 | 維持 GAME_WEATHER 雨勢和現有細雨前後層、ripple，海上局部淡霧，沿用 c-lite 的戰鬥保護；不改暴雨增幅 | 第二套天氣模擬、重霧、全屏 blur |

只有現圖不足才提人工核准的新 raster 草案：512×512 可平鋪石板局部積水 mask、512×256 透明碎光/波紋圖（可重用同圖），必要時 1024×256 海面低霧；以上尺寸均為候選規格，尚未製作、未增預算。不要在通過 B0 前生成。

集中 DEV 擬沿用 runtime 畫面選單 + JSON，B1/2/3/4 = 1/2/4/8，0/15、Canvas 對照，固定相機/同 seed/同畫格，使用現有 PORT_PERF hold 能力或既有固定框架，檢查石板街、石木接縫/船、北界、Boss 預警與靈陣/512玉；30+180 幀短測，PC/觸控各記實際 composite pixels、p50/p95/p99、上傳量、常駐、draw calls、fallback/loss、正式 sentinel。0→15→0 可復原；GL 失效回 Canvas、手動恢復；普通雨港 0 GL、第一關核准配置不變。真 iPad 平均>=45 FPS、實際流暢及完整自然跑關留玩家。B0 是實質適配工程而非低風險參數切換，本輪不直接開 gate 或提供未驗證的試玩網址。第一關 Boss 重傳延後，待雨港測量指出共用瓶頸才做。

<a id="v06-release"></a>

## V0.6 第一關正式發布

2026-12-08 玩家確認 C2 黑畫面修正後 PC 約四分鐘正常，C1 iPad 完整跑關使用實體手把亦正常，授權第一關獨立正式發布。普通網址第一關預設 HD-2D；`?renderer=canvas` 為不載入 Three 的純 Canvas 入口，`?renderer=hd2d` 保留；第 2–8 關仍 Canvas，WebGL 不支援／失去時自動回退。正式存檔鍵與學習內容不變，實驗/DEV 門禁保留。發布門檻：1759 PASS／0 FAIL／1 既有 TODO、1745 素材清冊、非 loopback 靜態 6/6（純 Canvas、預設 HD、明確 HD、雨港、GL 不支援、模擬觸控），合成畫面中央非黑比例約 99.6%、切換與故障恢復、存檔相容通過。未宣稱第二至八關已 HD-2D 化，亦未重跑整局。iPad Boss 貼圖重傳與預算峰值列後續共用優化。部署以 GitHub Pages 實際查核為準。

## V0.6-C2 黑畫面定向修正

PC RTX4090 ANGLE D3D11 真實8856重現：正常draw calls但中央幾乎全黑；隱藏HUD後99.7%可見，2D context alpha=false。正式opt-in漏接原DEV專用透明HUD初始化，是合成缺失而非GPU材質或場景。新增共用 `DEV_MODE.isPublicHD2D`，初次建HUD透明、普通Canvas不透明；runtime拒絕不透明HUD、world hidden CSS與入口script版本修正。靜態smoke加入context alpha及中央合成像素>65%檢驗，5/5通過；實際8856 1600×945桌機/模擬touch中央99.72%/99.71%非黑，211幀各0loss及回退。現行1759/0/1，未提交部署。iPad C1原收據won/53.99FPS/68654 worldFrames/0loss與回退，玩家感受流暢；舊收據不證明合成，修後短看確認，PC手把待實機。

<a id="v06-b"></a>

## 2026-12-08｜V0.6-A2/B：正式架構候選，GO C 真人驗收／NO-GO 發布

A2 只改穩定完整石柱光暈：原 `sin(now*4)` 振幅量化成17相位並依柱owner、hit、相位、素材／字型修訂重用原完整 raster，保留1.1s撞擊碎屑窗口、破柱、原取樣格、原圖與原文字。blur偏差≤0.525px；Chrome 144組同原生painter的premultiplied像素比對109完全同、最大平均0.127085/255、最大通道3.09412/255、>8/255比例0。`scratch/hd2d-v04r/v06a-a2-pillar.json`：同原30+180幀、DPR1、layout 7f1038b/e60f4e6e、6/97敵與512玉，compound 15.82MiB不變，late 69.26→16.729MiB，石柱58.01→5.479，餘燼11.25未改，PC與touch均60 FPS，late觸控常駐73.70/96MiB；兩場景0淘汰/重傳/loss/回退。特殊40幀33.18→20.61MiB，Boss body仍14.91MiB。原iPad自然LRU未重現，不等同真機改善。契約＋壓測21/21。

B 正式11共用接點進JS原檔（非server patch），`js/hd2d-entry.mjs` 嚴格單參數 ?renderer=hd2d，不授DEV權限、共用正式save key；Canvas預設僅小loader、不下載Three/不建GL；選用也只於night-town/tilt .60實際繪製才建GL，選Canvas或離開關卡釋放GL及CPU raster，失敗/丟失Canvas備援。`js/hd2d/{runtime,contract,world,environment,batches,random}.mjs`、CSS/alpha-worker及vendor相對路徑，Three 0.187.0/MIT exact package/lock，vendor獨立visual RNG，`npm run build:hd2d`可由固定node_modules重製（此次以既有scratch同版本來源建立），三張 player__hd2d-* WebP與原核准preview生成相同衍生尺寸，正式清冊/SW加入。無fixed fixture/實驗預設UI，保留畫面切換與效能JSON。`tools/lab/hd2d-static-smoke.cjs` 在非loopback Pages子路徑只供應git tracked及新非忽略正式檔，5組0 pageerror/404：預設Canvas 0 GL/0 HD模組；opt-in夜行町WASD x1350→1476.5、切Canvas、context loss、手動復原；雨港0 GL；模擬GL不支援Canvas；觸控tap進關。保留save key與best1234、rain-port解鎖；一次context loss等待逾時，定向重測過。3個舊字面繪圖oracle初失敗，修正實際等價呼叫不改斷言。新增4契約，現行1759 PASS/0 FAIL/1 TODO，資產1745檔、diff check通過。8855遷移後R3尾刀HD-2D113幀/1960ms、Canvas119幀/1959ms、0loss/fallback、正式sentinel不變。

正式結構預覽：[PC](http://127.0.0.1:8856/?renderer=hd2d) / [iPad LAN](http://192.168.50.107:8856/?renderer=hd2d)，Canvas用8856無query；8855保留原隔離Lab（legacy runtime-source偵測正式接點後不重複套patch；舊patch與Git 30b56b7為原還原基準）。只完成本機工程門檻，C需真人iPad平均≥45 FPS、自然通關、PC及實體手把、尾刀及相容性確認；未自跑長局、未提交推送部署，學生版仍R3 Canvas。

<a id="v06-a"></a>

## 2026-12-08｜V0.6-A 紋理生命週期（A 未過門檻，B 未開始）

iPad 自然通關末 7200 幀「56.27 FPS、1% low 約 22.39、P99 約 27ms」只見於交接摘要。樹內沒有該次原始 JSON，本輪不把它和 Chrome 短測相加。學生版仍是 Canvas。預覽與還原基準仍是 `scratch/hd2d-v04r`，8855 以 runtime.patch／r4.patch 供應。沒有提高 96MiB 預算，沒有降低畫質或怪量。

同一套腳本 `scratch/hd2d-v04r/check-v06-a.cjs`，Chrome、DPR 1、30 幀預熱＋180 幀。觸控頁 844×390 並強制 `any-pointer: coarse`（預算 96MiB）；PC 頁 1280×800（預算 160MiB）。compound layout `7f1038b`（6 敵、512 玉）。late layout `e60f4e6e`（97 敵、512 玉）。兩段都是世界幀 180、Canvas 0、context loss 0、淘汰 0、淘汰後重傳 0。

| 短測 | 修前上傳 | 修後上傳 | 修後仍在重畫 |
| --- | ---: | ---: | --- |
| compound 觸控 | 71.19 MiB | 15.82 MiB | 貨物 15.82（bob 畫進圖裡） |
| late 觸控 | 69.26 MiB | 69.26 MiB | 石柱 58.01、灼地餘燼 11.25 |
| 衝刺充能地面，40 幀 | 8.03 MiB | 0.20 MiB | 身體仍 14.91 MiB（每幀 373KiB） |

late 常駐 68.55MiB。另把衝刺充能連畫 150 幀再切回待機：常駐 72.64MiB，仍低於 96，動作圖 16MiB／39–48ms 只在第一次上傳，回來沒有重傳。所以這組固定畫面重現的是「每幀重畫動態圖」，不是 LRU 來回。完整石柱的光暈跟 `sin(now)` 走，框一收窄畫面就變，已撤回。`pose()` 對 kind `charge` 直接沒有動作格，身體不能改走 atlas。貨物上下 3px 寫在同一張圖裡，時鐘在走時不能靠「內容相同」省掉。

修的是靜止內容：砸地碎石以 hazard 時間為修訂、答題圓墊各自一張快取、active 衝刺充能地面在角度與長寬不變時不重傳。late 的主要上傳沒有減少，A 門檻不成立，不進 B，不發布。iPad 實機仍待玩家。回退這輪只須還原 `scratch/hd2d-v04r/runtime.patch` 與 `r4.patch` 裡 centered 那兩行，並重啟 8855。

<a id="v05-e"></a>

## 2026-12-08｜V0.5-E：核准渲染整合與比較入口（DEV；正式遷移暫 NO-GO）

玩家 DR1 最終美術核准不再重做。E1 自然遊玩入口預設 B11/C11/D0/c-lite（七效果），只提供完整核准方案及全零原版比較，保留 Canvas 選擇、JSON 診斷、隔離存檔；fixed Lab 保留核准 B/C 子項診斷及舊 #space-b/c 相容，原版及 stress/profile 三零/off 鎖不變。入口仍嚴格兩參數 dev=1&hd2d=v04r，Canvas 選擇用 #canvas 或固定場景 #.../space/canvas，避免破壞門禁。正式公開學生版仍為 Canvas。E2 刪除 B3 開關、reliefVertex、setReliefDepth、頂點副本與動態幾何變形分支；舊 B3 位元4 fail-closed 遮掉，不再可啟用；原 V0.3 核准建築幾何、原樹木、素材、光影、C1/C2/C4/C-lite 不改。C3/D1–D4/舊景深候選已於 DR/DR1 退役，本輪未再施工。沒有清除仍可能用於回歸、來源或還原的歷史資料；未另建完整備份。

- 修改隔離 `scratch/hd2d-v04r/{main,contract,environment,world,fixed-lab}.mjs`、`contract.test.mjs`；新增現役有界檢查 `check-v05-e.cjs`，無正式玩法/素材/音效/題庫修改。CodeGraph 語義 probe timeout，直接精讀 overlay；單 writer、未派其他模型。8855 模組即時供應，LAN 192.168.50.107:8855 首頁/固定頁/新 main 均 200，未重啟正式服務。Git HEAD 8e0bf27，master 與 origin/master 同步，原 8 個未提交 tracked 修改保留；scratch 為忽略路徑，尚未進 Git。未提交/推送/部署。
- 契約17/17＋壓測3/3＝20/20，完整現行1752 PASS/0 FAIL/1 TODO（20.77s）。原 check-visual-dr.cjs 四場景 C-lite/精簡/原版像素恢復差0；calls34/30/31/41，triangles416/294/294/2618，無 pageerror/loss/fallback，sentinel不變；stress 三零/off。首批交易精確定位重疊被拒絕，無寫入，合併 import 修改後通過。B3 歷史幾何 oracle 改為明確退役位元遮罩與整合設定契約，現役原圖投影契約照舊。
- E3 新增 compound 與 late 的 30 幀預熱＋180 幀渲染短測，late 按固定畫格索引推進相同尖峰，兩後端同固定遊戲負載、同視口/DPR、同初始 layout hash、分開新頁初始化；JSON 含 rAF FPS/1%low/P95/P99、CPU paint、可用 GPU timer、shader/preload/nav、上傳與回收、末幀 calls/triangles/sprite batches/紋理估算、負載指紋、fallback/context loss。隱藏/尺寸改變/20 秒逾時中止。Canvas 指標無 WebGL 量測視為 N/A，不是0；固定短測不是完整遊戲 FPS 或冷網路載入，Canvas 冷入口仍在隔離 overlay 內但無 GL context；獨立 raw JSON 保留真機證據。Chrome/RTX4090 D3D11 三組等負載 A/B：

| 固定短測 | Canvas / HD-2D FPS | 1%low | P95/P99 ms (Canvas → HD-2D) | CPU paint ms | HD-2D GPU ms | HD-2D 末幀 calls/triangles/batches | 紋理估算 MiB |
|---|---|---|---|---|---|---|---|
| PC 1280×800 compound, 6敵/512玉 | 60.00 / 60.00 | 59.52/59.52 | 16.8/16.8 → 16.8/16.8 | 5.37/3.16 | .76 | 43/2464/18 | 26.83 |
| PC 1280×800 late, 97敵/512玉 | 60.00 / 60.00 | 59.00/57.80 | 16.8/16.8 → 16.8/16.9 | 5.43/4.06 | 2.15 | 43/2872/23 | 68.40 |
| PC Chrome touch 模擬 844×390 late | 60.00 / 60.00 | 59.52/58.31 | 16.8/16.8 → 16.8/16.8 | 3.64/4.07 | 1.43 | 53/3008/29 | 68.55 |

三組 HD-2D 180 幀累積上傳約71.19/69.26/69.26 MiB、evictions0、loss0、fallback0；Three 預載約131/107/124ms；另次受控初始化 compileAsync 17.4ms、預載118.5ms，並非全部網站首載或真機保證。首輪面板 button 未回傳導致匯出初始化錯誤，修正；次輪 compound fixture 有 Chromium 未授權震動政策訊息、手機按鈕超出 viewport，新增有界捲動與44px觸控按鈕，僅將特定政策訊息另記且不吞 pageerror/其他 console error；失敗兩組定向重測均通過（最終 warnings=[]）。原 PC late 與自然入口已通過，不重跑。匯總腳本修正 compileAsyncMs 欄名，使用 raw 開場資料。觸控模擬 CPU paint 反較 Canvas 高約12%，不能外推 iPad。

- E4 真正非 fixture 自然入口 PC Chrome 42 HD-2D 幀/0 Canvas；WASD x1350→1465.023，無 pageerror；人為 WebGL context loss 1 次自動回 Canvas，手動切回 HD-2D 成功。Canvas #canvas 41幀/0世界幀、0 GL context；手機 touch 模擬 11 世界幀/0回退、觸控點按進關。三組隔離 key yokai-hd2d-v04r-v1、學生 sentinel不變。另受控兩後端同種子取貨「はこ」/讀題/答題配送1次完整 gameplay snapshot 相同；石柱完整80%減傷/0.3%秒回血/原傷100實扣20，倒地實扣65、破後站立50，無回血，兩後端結果相同；6次受控小怪擊殺第6次掉1油、拾取45→50、剩0，兩後端同值。未自行跑完整自然長局；13招、抽卡、碰撞、Boss普攻/特殊攻擊/三撞石柱/破城/狂宴/圍觀、BGM/SFX、勝敗與實體手把仍須玩家整局核對；現行程式回歸與舊 V0.4R 證據不能代替 E 自然真人驗收。
- 玩家同區網入口（橫向、同尺寸，按開始短測後匯出 JSON）：[第一關 HD-2D](http://192.168.50.107:8855/?dev=1&hd2d=v04r)、[第一關 Canvas](http://192.168.50.107:8855/?dev=1&hd2d=v04r#canvas)；[512玉 HD-2D](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#compound/space)／[Canvas](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#compound/space/canvas)；[大妖鬼 HD-2D](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space)／[Canvas](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space/canvas)。PC 將主機替換為127.0.0.1；iPad Safari 真機平均≥45 FPS 為硬門檻、穩定60為目標，須另檢查自然局冷啟動、慢幀及長局；實體手把/手機真機未驗。先 iPad BOSS A/B，再依證據做自然跑關，不改美術。
- E5：**GO 隔離玩家驗收／NO-GO 正式遷移與發布**。目前只支援 night-town/tilt .60，其他關卡安全走 Canvas。實際 Three 0.187.0 在 scratch/hd2d-lab/node_modules，不在根 package/lock；8855 server 以 runtime.patch/r4.patch 套 11 個共用 JS overlay、替換 HTML/停用 ServiceWorker、供應 Three/批次/RNG/CSS/worker/atlas。正式 GitHub Pages 不能依賴本機 server patch、忽略 scratch 或 DEV fixture。若通過真機及整局驗收，下一切片先將最小世界 renderer 模組/資源、11個接點及 feature gate 以可審查的正式模組與固定依賴/授權落地；維持 RNG 隔離、Canvas 立即可用且低效能不預熱 GL、資產清冊、版本 cache/SW 與存檔相容、靜態部署驗證；不要將固定場景、測試 hook 或舊候選混入學生版。先做第一關可選 HD-2D，第二至八關須逐關地形/遮蔽、獨有 boss/技能/UI、負載、觸控及結算驗收，成本尚未量化，不先切換。保留 Canvas 長期相容備援。未獲玩家授權不提交部署。

<a id="v05-dr1"></a>

## 2026-12-08｜V0.5-DR1 C-lite 收尾（玩家最終美術核准）

玩家最終驗收：通過，其他意見無。B11/C11/D0/c-lite 為最新核准美術組合，草木維持移除；DR1 美術結案，不再重複精修。後續進入 V0.5-E 整體整合與實機效能驗證；本次僅更新紀錄，不改程式預設，不提交推送部署。

玩家選C，但要求上方霧量降至A；草木僅在近乎免費時保留。C-lite沿用A的遠景強度.72、起止.14/.52、線性RGB[.34,.43,.47]，保留C近景.64/邊緣.35及原戰鬥核心保護。唯一景深選項off/c-lite，舊#space、#space-b、#space-c均指向C-lite，#candidate為B11/C11/off精簡基線。舊A/B/C候選定義移除。原版及壓測仍三零/off。
- 草木單獨對照舊C，四場景各48次固定同步畫格：夜景calls34→35、triangles416→432、耗時.8→.7ms；店前30→32、294→326、.6→.6；店後31→33、294→326、.6→.6；touch戰鬥41→43、2618→2634、2.2→2.3。穩態upload/instances/programs不變。因效益有限且有額外呼叫及iPad未驗證，採保守判定移除微擺、試作樹木、開關、shader及相關測試；原圖及原地圖樹木不改。舊D mask一律0。
- 最終check-visual-dr.cjs四場景通過，C-lite單開calls/triangles/instances/upload/programs均同精簡基線，夜景34、店前30、店後31、戰鬥41 calls；與基線平均通道差9.20/10.09/10.20/8.08，兩基線恢復均0通道差；無error/fallback/context loss，存檔sentinel不變。16次交錯同步中位.9→.6/.6→.6/.6→.6/2.3→2.4ms，非真機FPS。舊入口及壓測鎖定通過；契約17/17，完整回歸1752 PASS/0 FAIL/1 TODO（20.78s）。兩次交易因重複匹配/版本過期拒絕，重新定位後成功，無部分寫入。未自然長局、未改正式Canvas、玩法、碰撞、音效、題庫，未提交推送部署。
- [夜景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space)、[店前](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#front/space)、[店後](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#behind/space)、[戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space)。玩家已確認霧量通過，iPad真機效能仍待驗；下方DR為歷史收據。

<a id="v05-dr"></a>

## 2026-12-08｜V0.5-DR 精簡與三種空氣透視候選（待玩家驗收）

依玩家同意執行後續修正。實際刪除 C3 角色融景 shader、D1 細分地面網格、D2 UV 拆層/放大、舊 D3 兩片局部弱霧、D4 四點貼圖柔焦與相應開關、快取及舊 D 測試腳本。保留草木微擺及其獨立開關；舊 D 位元僅保留 motion=4，舊 C3 位元遮掉，防止舊遮罩重啟落選效果。B11/C11/D0、景深 off 為精簡核准基線，原版/壓測三零且景深 off；原 B3 試驗開關仍保留。未改正式 Canvas、原始美術素材、碰撞、戰鬥規則、題庫、音效；未部署。
- DR3/4：地面及屋舍/景物材質依世界座標和相機深度，在光照後做空氣透視混色；保留原有貼圖取樣、輪廓、alpha、比例，無貼圖柔焦、全螢幕 postprocess、額外 draw pass 或相機位移。保護玩家165–300、Boss195–340 世界單位漸變區；景物採落腳錨點判斷保護，角色/怪物/技能/HUD不進新 shader。A 淡墨遠景（far .72/near .18），B 濃墨霧境（.91/.33），C 劇場式濃淡（.83/.64、edge .35），均為候選；實際屬空氣透視而非光學散景。C2/B4 原有核准效果保留。草木沿用既有櫻樹及根部固定微擺，未加花瓣/落葉等新特效，集中驗收景深。
- 入口：[夜景 A](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space)、[夜景 B](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space-b)、[夜景 C](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space-c)、[店前](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#front/space)、[店後](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#behind/space)、[戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space)。同場景可切換「霧化景深」關閉/A/B/C及草木；切換場景保存景深方案；#candidate 精簡基線。
- check-visual-dr.cjs：PC夜景/店前/店後、touch模擬戰鬥均獨立比較A/B/C；與精簡基線平均色彩通道差 A 6.04–8.10、B 10.88–15.03、C 9.25–12.39（0–255），候選彼此平均差3.34–6.92；此為工程差異證據，非美術核准。兩基線最終恢復0通道差，無error/loss/fallback，存檔sentinel不變。關閉C4及景深、730ms獨立樹冠動態12531–24657通道變化。B/C入口、stress鎖定亦通過（未開始壓測戰鬥）。景深單開 calls/triangles/instances/upload/programs 與基線一致；A+樹夜景34→35、店前30→32、店後31→33、戰鬥41→43 calls；16次固定畫格同步中位0.6→0.6、0.6→0.6、0.5→0.6、2.7→2.2ms（波動，非真機FPS或速度提升證明）。契約17/17、完整回歸1752 PASS/0 FAIL/1 TODO（21.31s）。初次載入因C3選項殘留引號超時，定位後修正，重測通過。未跑自然長局、未提交推送部署。
- 下一步：玩家在正常遊戲尺寸比較 A/B/C，僅保留有明顯水墨空間感且不影響戰鬥的方案；iPad效能待真機。舊D.5及早期收據為歷史，不再作當前入口/遮罩規格。

## 2026-12-08｜D.5 玩家實戰否決與方向修正

玩家最新回饋優先於早期靜態驗收及工程測試：D1僅陰影角度改變，可有可無；D2上層放大意義不明；D3草木微擺尚可，無樹時無感、局部霧流完全看不出；D4是最想要的功能，但目前像近視失焦（玩家截圖），不像霧化景深；C3角色融景實際遊戲亦看不出差異。D.5工程通過不等於美術核准，C3先前核准須撤回/重新評估。當時尚未批准刪除程式；後續玩家已同意，施工見上方 DR 收據。
- 下一輪提案：淘汰C3、D1、D2、D3現有霧流及D4貼圖柔焦，保留可見的草木微擺；先以B11/C11（C1+C2+C4）為建議保留基線，不自動修改預設或遮罩契約。原測試版本暫供追溯。
- 高優先：重做水墨霧化空間景深，以世界距離/相機深度、遠景空氣透視、前中後景清楚分界、近景遮擋及戰鬥焦點保護，避免整張建築貼圖模糊或變形。避免重複堆疊弱色調效果。先做少量明顯不同的A/B方案，正常遊戲尺寸一眼可辨才保留；玩家實戰回饋優先，不以像素差或測試數量替代美術價值。
- 本次僅記錄玩家回饋與提案，不修改程式、預設、素材、碰撞，不提交推送部署。後續清理與新原型待玩家確認。

<a id="v05-d5"></a>

## V0.5-D.5｜D1～D4 集中整合（2026-12-08，待玩家一次驗收）

依玩家要求一次完成D2～D5，不逐項停工；D1/D2沿用既有候選，D3/D4新增，D5是整合驗證而非第五個視覺效果。D獨立mask 1/2/4/8，全開15；B11/C15/D0仍為最新玩家核准版、B11/C15/D15新候選；原版與stress/profile三0。#candidate核准對照、#space D1～D4全開。獨立overlay，正式Canvas、規則、碰撞、音效、素材檔、題庫不改。
- D3：原街區取景沒有原生櫻樹，因此僅在D3啟用時於第一街區選擇少量固定錨點、避開已發佈屋舍與景物，沿用prop_sakura，寬82，純渲染不加碰撞；後方重疊時降低透明度。上端以雙正弦頂點變形（最大約6.1%局部寬度），下端固定；D2開啟時也可拆層。陰影維持靜態近似，不每幀重算。兩片360×138局部墨霧靠近燈籠、沿用原霧shader及玩家/Boss安全區；獨立視覺時鐘，不推進遊戲；關霧仍可單獨看樹冠。
- D4：遠近非戰鬥景物才做貼圖內部四點透明度加權柔化，最多5世界單位取樣偏移；保留alpha輪廓，不處理玩家、敵人、Boss、技能、HUD、石燈籠及玩家190/Boss220單位內景物；不做全屏景深、額外render pass或相機位移。屬物件選擇式柔焦原型，不是真正光學景深。
- D5：Chrome PC夜景/店前/店後及touch戰鬥四場景D1/D2/D3/D4獨立測試、夜景16種mask全部通過、四場景D3關霧且C4關閉時730ms純樹冠動態12920–24616色彩通道改變，開霧及樹冠13105–98629通道改變；2–3棵樹、2片霧、D4單開5–6物件柔焦。固定畫格最終原版及B+C回復均0差異；追加初測店後基線自身連續重繪2通道微差，測試改為以實測基線噪聲上限（最多4通道且每通道最多1級）比較，末次仍全部精確0。零fallback/loss/page error、學生sentinel與玩家相機不變。街道向右12幀由1462→1508，D15維持；stress A只驗三0入口不開戰。
- D0→D15最終固定畫格：calls夜景34→50、店前30→42、店後31→43、touch戰鬥41→56；triangles 416→1252、294→1492、294→1492、2618→3454。D4不增calls，instances及穩態upload/programs不增；首次使用櫻樹可能需紋理上傳。16次交錯paint+gl.finish中位0.7→0.6、0.5→0.6、0.6→0.6、2.1→2.4ms；非iPad FPS，不能保證效能。契約17/17、完整回歸1752 PASS/0 FAIL/1 TODO（19.28s）。未跑自然長局，未新增完整備份、未提交推送部署。
- [夜景（觀察動態5秒）](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space) · [街道](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#walk/space) · [店前](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#front/space) · [店後](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#behind/space) · [戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space)。一次集中驗收D1～D4及整體效果；iPad真機效能待驗。下方D1/D2收據屬歷史版本，舊D3數值代表mask=3，而非D3效果。

<a id="v05-d12"></a>

## V0.5-D.1／D.2｜場景立體化小原型（2026-12-08，待玩家驗收）

隔離 overlay contract/main/world/fixed-lab、契約與 check-visual-d.cjs；D 獨立 mask1/2，核准B11/C15/D0、新候選B11/C15/D3、原版及 stress/profile 三遮罩0。#candidate 保持已核准，#space 開新候選。正式 Canvas、碰撞、玩法、技能、素材、音效、題庫不改。
- D1：第一街區最多9張512地面 tile，8×8細分、81頂點/128三角形，邊緣0、內部負高度最多40；沿相機射線補償投影，保地面貼圖接縫、角色/警示/地面貼花原座標，重算法線呈現受光。這是真實渲染網格而非C1亮度浮紋，但非可行走高度、石階或完整地形重製；若人審無感不硬做。
- D2：商店／神社採既有 relief 的原貼圖UV分段，酒屋／櫻樹採細分plane；屋頂/樹冠與下半部獨立material group，共用原貼圖，上段外展、抬升與深度位移，下段保留落腳錨點；玩家在後方時只上段額外漸淡，仍保原遮蔽排序，B3未採用且互斥。不宣稱已有原畫語意分割或完整3D模型。幾何及材質按既有生命週期快取釋放。
- 受控Chrome PC lantern/front/behind、touch late，固定C4視覺時鐘做像素比較：4場景原版、B+C往返逐像素一致，D1/D2獨立均有可見像素差，0回退/loss/page error，學生存檔sentinel、玩家及相機不變。D1 6–9張 tile、486–729頂點，D2 6–9個物件；店後與戰鬥各有1個上層淡化，店前0。stress A僅入口三0鎖定，不開戰。
- B11/C15/D0→D3穩態：夜景calls34→42、triangles416→1200；店前30→36、294→1456；店後31→37、294→1456；戰鬥41→47、2618→3402。D1 calls不增；D2增加6–8。各場景 instances/texture upload/programs不增（戰鬥1173/387072bytes/6）。各16次交錯 paint+gl.finish 中位數夜景0.7→0.6ms、店前0.6→0.6、店後0.6→0.6、touch戰鬥2.8→3.6；非GPU獨立耗時或iPad實機FPS，不宣稱免費。
- 契約16/16，四場景瀏覽器短測及stress入口鎖定通過；現行回歸1752 PASS/0 FAIL/1 TODO（18.70s）。前輪兩次多重匹配均交易拒絕未寫入，本輪以唯一呼叫錨點與版本圍欄成功，未派額外Agent、未新增完整備份。8855實際載入新候選，不重啟、不提交推送部署。
- [夜景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/space) · [街道](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#walk/space) · [店前](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#front/space) · [店後](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#behind/space) · [戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/space)。此為D1/D2當時施工收據；後續D3/D4/D5見上段，iPad全開效能仍待實機驗證。

<a id="v05-c1"></a>

## V0.5-C.1｜四項視覺效果（2026-12-08，玩家核准 5/5）

2026-12-08 玩家集中實機驗收：C1 地面材質與浮紋、C2 前中後景、C3 角色融景、C4 燈火動態、全開整體水墨 HD-2D 與戰鬥辨識度，全部通過；其他意見無。C.1 美術階段結案，B11/C15 為最新玩家核准組合，B11/C0 保留上一階段核准對照，B0/C0 保留原版與壓測基線。既有 candidate URL／開關保留相容，不改程式預設、不發布正式 Canvas。iPad 全開效能仍待實機確認；不因美術通過宣告效能結案。

只改隔離 overlay：contract/main/world/fixed-lab 與契約、短測腳本；B核准 mask11、B3不採用、C獨立mask 1/2/4/8（全開15）。原版B0/C0，核准B11/C0，新候選B11/C15；stress/profile鎖雙0。正式 Canvas、遊戲規則、數值、素材、音效、題庫不改。
- C1：既有512地面 raster 亮度差分、每片段額外兩次取樣，局部浮紋明暗；不改幾何高度、碰撞、UV或原材質。C2：依景物落腳深度作遠景青灰融色、前景色階壓深，保留原遮蔽排序及建築幾何；初版平均通道差0.077/255偏弱，一次修正後夜景0.697、店前0.818、戰鬥0.684，仍非新建模或真正景深；若玩家無感停止。C3：角色下緣漸進冷墨色融合，批次與獨立角色 portrait 同步，不改透明度、技能、HUD；單角色改變區域小，待近看。C4：既有石燈籠 point light 與燈暈以獨立視覺時間及位置相位微動；夜景新增3秒純渲染觀察，不推進遊戲。未加入草木／新粒子，先驗燈火。
- Chrome固定 PC lantern/front、touch 模擬 late：B11/C15初始入口與四單獨C開關正常，C關閉回B11及原版B0皆逐像素恢復；玩家、相機不變，零page errors/fallback/context loss，學生存檔sentinel不變。C1全畫面平均通道差2.43–3.22/255，C2 0.68–0.82，C3戰鬥178242通道改變；C4靜止夜景370ms兩次畫格293401通道改變。不是美術人審。stress A 只查入口鎖定，未開戰。
- B11→B11/C15：夜景calls34、instances13、triangles416、programs5、上傳0；店前30/10/294/5/0；戰鬥41/1173/2618/6/387072 bytes，全部不增加。同次交錯固定畫格各16次 paint+gl.finish 中位數0.8→0.6、0.7→0.6、2.0→2.1ms；非實機FPS、GPU單獨耗時或完整戰鬥保證。C1額外片段取樣成本仍需iPad實機驗收。
- 專項 contract 15/15、check-visual-c.cjs 三場景及stress鎖定通過；現行回歸1752 PASS/0 FAIL/1 TODO（18.38s）。首輪瀏覽器臨時腳本因ESM require失敗，改createRequire後通過，未更動既有oracle。CodeGraph未索引scratch，改局部原碼。8855已實際載入新候選，未重啟、提交、推送、部署；不增完整備份。單writer未派額外Agent。
- 玩家入口 [夜景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/candidate) · [街道](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#walk/candidate) · [店前](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#front/candidate) · [戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/candidate)。本組已獲玩家5/5核准；停止重複微調 C1–C4。後續可另評估真正前中後景素材拆層及局部立體地形，但非本次核准範圍，不自動啟動。

<a id="v05-district-label-removal"></a>

## 共用地圖浮字清理（2026-12-08）

玩家截圖在靜止時可見淡地區字樣。根因為 `drawDistrictLabels(activeChunks)`：地名 alpha .18、帶破折號副標題 alpha .14，原先探索地面有意繪製；Three.js 另透過 district decal 提交。移除 js/game.js 呼叫、js/renderer.js 函式及匯出、runtime.patch 對應分支，不改素材、地區資料或其他文字 UI。11模組重建及兩套語法檢查通過。隔離8855 PID62000→26204，HTTP200、實際供應程式無浮字、A.2a/A.3/A.4保留。PC/touch Chrome 夜景先 Three.js 再 Canvas：無 district、函式 undefined、Three.js label/lantern-glow/player/shadow保留、mask11、無錯誤/loss、正式存檔sentinel不變。完整1752 PASS/0 FAIL/1 TODO（18.27s）。本機共用正式原始碼已修，尚未提交部署；玩家實機視覺確認待刷新。無新增備份。

<a id="v05-b-approved"></a>

## V0.5-B.5｜玩家美術驗收 4/5／核准組合

2026-12-08 玩家 B1、B2、B4、整體通過，B3 不通過：「建築物深度只是影子的角度稍微不同 其他沒變化，是最看不出效果的。其他幾個有把層次加強 但建築深度感覺不需要」。B3 不採用、不再追加精修；僅保留原獨立開關作標記實驗對照。原建築幾何保留。核准效果全開 mask11（1|2|8），原版0，手動實驗組合可至15，既有 #lantern/all、#walk/all、#late/all 現在開核准組合。壓測仍鎖0。專項17/17；Chrome PC/touch UI 11→15→11→0→11，核准組合各次像素完全相同、B3自動關閉、0 context loss/page error。正式學生版不變、未提交部署、未重啟。B 階段美術結案；核准組合 iPad 真機效能待複驗，開場慢幀仍是技術債。

<a id="v05-b5"></a>

## V0.5-B.1a～B.4｜獨立開關與 B.5 集中驗收（候選）

玩家認可 B1 夜晚方向，但怪太多看不到石燈籠；授權四項一起施工、獨立開關、B5 一次人審。
- B1：保留冷暖光，既有四點光源半徑 320→350；接回 native FX.glow 的 64×64 共用 raster，alpha .44、46×46 世界尺寸，至多四個可見燈暈依石燈籠深度排序。隔離 LAN 診斷兩座燈籠共享 16 KiB 紋理，3016 非透明像素。
- B2：既有 shadow 寬×1.10、深×1.18、alpha×1.23（上限.55），不增加影子實例或改碰撞。B3：既有店家／神社 relief 負深度增加20%，相機射線上的頂點保持投影輪廓、地面夾限；切換才重算頂點／法線、更新陰影，無新建築素材。B4：三張既有霧層遠中近倍率1.35/.83/.48、青墨 tint，排序移到角色和戰鬥貼圖之前；不新增全螢幕 pass。
- Visual mask 1/2/4/8，可任意組合。全部關閉0、全部開啟15；原版預設，stress/profile 鎖0並隱藏控制，未知值安全回0。所有候選只在隔離 overlay 生效。#lantern/all 無怪近燈固定場景；#walk/all 方向按鈕每次12模擬幀、總300幀受控短步（非完整自由漫遊），店前／店後按鈕比較遮蔽，重開重置；#late/all 大妖鬼固定戰鬥畫格。
- Chrome PC/touch 各 lantern/front/late，實際 UI 四獨立開關及全開/全關六組均通過。穩態 draw calls 32→34、28→30、39→41（兩裝置相同），instances各+2、triangles各+4、shader programs 不增；四個效果獨立均有可見差異，回0逐像素一致、camera/player不變、零 page errors/context loss/fallback，正式存檔 sentinel 不變。LAN walk 玩家座標 [1462,1041.6]→[1508,1087.6]、0敵、遮蔽按鈕可用；stress未開始且鎖原版。非 iPad Safari 真機 FPS 證明。首輪擷取在不同 WebGL 畫格導致黑圖，修正同呼叫擷取；第二輪 same-document hash 未重載導致逾時，改獨立頁面完成；保留失敗原因。初始編輯因 environment 混合換行被整批拒絕，read revision fenced write 正規化，無其他改動。
- 專項17/17、完整1752 PASS/0 FAIL/1 TODO（20.02s）。直接單 writer，無額外 Agent 派工。8855 即時供應，不重啟、不提交推送部署。原 Final.1 還原包留存；候選僅技術驗證，等玩家集中視覺／手感。B3 只增強現有浮雕，不宣稱全場景3D重製。開場慢幀仍為技術債。
- [PC 夜景](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/all) · [PC 街道](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#walk/all) · [PC 戰鬥](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late/all) · [iPad 夜景](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#lantern/all)。

<a id="v05-b1"></a>

## V0.5-B.1｜墨夜暖燈（候選，待玩家美術驗收）

2026-12-08 玩家同意先進入視覺階段。V0.5-A 階段性結案而非完整效能達標：最新 iPad B 60s 實測 54.73 FPS（原52.77）、前10秒44.04（原42.93）、後50秒56.87（原54.74）、1% low24.26（原24.24）、最大間隔75ms（原68），總上傳1885686960 bytes（原4868142768，−61.3%），0 fallback/context loss。實機操作路徑、戰況不同且版本欄沿用，不能視為嚴格配對；保留開場慢幀技術債、不強制重跑 A/C/D。不宣稱玩家已核准全部視覺手感。
- B1 只用現有光源與霧層，冷環境、暖燈籠與提燈，角色受光略增冷暖反差，保留原貼圖、墨線、和紙材質、tilt=.60、深度與物件投影、技能/UI、正式 Canvas。新增共享 actor tint uniforms 並同步 painted portrait 色調；沒有新增 mesh、光源、霧層、後製 pass 或紋理素材。原版預設，未知 style 回原版，固定 stress/profile 永遠使用原版（不改既有測量契約）。
- 固定場景入口採既有兩 query 參數門禁與 #compound/ink、#late/ink、#front/ink、#behind/ink、#player/ink 等 hash；光影選單可即時比較原版／墨夜暖燈。初次 query visual=ink 被既有 gate 307 去掉，定向改 hash，不放寬門禁。第一次 exact edit 多重匹配被 transactional 拒絕、無寫入，改唯一位置後完成。
- Chrome 固定 compound 同畫格 original→ink→original：PC 41 calls、1062 instances、2464 triangles、5 programs、70 textures 均不變；touch 41 calls、1061 instances、2462 triangles、5 programs、69 textures 均不變。色彩通道平均差 4.26/255、回原版 0 changed channels（兩裝置）。相同 camera、placement、無錯誤/context loss、正式存檔 sentinel 不變。LAN late/ink 確認使用候選、操作實際選單往返成功，stress B 入口原版鎖定且不啟動戰鬥。這是固定畫格技術驗證，不是 Safari FPS 或美術人審。
- 來源 scratch/hd2d-v04r/{contract.mjs,world.mjs,main.mjs,fixed-lab.mjs,contract.test.mjs}。15/15 專項、1752 PASS/0 FAIL/1 TODO（23.65s）；現行 8855 即時供應模組，不需重啟。保留唯一 Final.1 還原包，未提交、推送、部署。直接單 writer，無額外 agent 派工。先讓玩家檢視光影方向、墨線、敵我及技能辨識；下一候選 B2 場景深度/接地陰影，依玩家回饋再決定，不同時堆疊未核准的視覺變更。

<a id="v05-a4"></a>

## V0.5-A.4｜大妖鬼有界合成圖層裁剪（候選，已整合 DEV）

- Boss 常態動作已直接使用 atlas，剩餘 boss raster 需保留原 native painter 與人物 anchor。初版保守排除破甲/恐懼/冰凍，固定 A 300 幀對照 47128576→47128576 bytes，未達改善門檻；診斷顯示 118 個 raster 全有額外效果、無冰凍，分布 recover_slam 33、idle 1、run_start 17、run 22、telegraph_basic 27、active_basic 14、recovery_basic 4。查核 native paintMarks 破甲圖示最多寬 36，位於本體 256 的範圍內。
- 單次定向修正：只在 coarse pointer 對 night-town-oni 已審核、無冰凍/恐懼的有界 atlas pose 裁剪左右透明邊，保留原 anchor、top、全高370、原採樣格與4 texels gutter/16 texels 對齊；允許破甲小圖示；dash/recover_dash/spin/recover_spin/windup_spin、未知 pose、素材未就緒回原幅。沒有修改 native painter、人物動作、技能數值、場景美術、正式 Canvas 或 PC 路徑。
- 固定 A 300 模擬幀，151 entities（含王）、512 玉、四招 Lv5，六組 geometry hash 完全相同；boss raster active 118/118、draw calls 55438/55438。Boss 紋理 47128576→18853888 bytes（−60.0%），全體 533124812→504850124（−5.3%），boss raster pixels 10995712→3927040（−64.3%）。118 張合成 raster 逐張還原到原取樣格，560268 個可見像素，alpha exact、premult RGB exact、0 lost pixels、0 affected pixels；零 fallback/context loss/page error，學生 sentinel 未變。非整局或 Safari FPS 證明；未測全體動態 pose，所以不推廣裁剪至複雜動作。
- 來源 scratch/hd2d-v04r/{contract.mjs,main.mjs,runtime.patch,contract.test.mjs,check-boss-crop.cjs}。14/14 專項、1752 PASS/0 FAIL/1 TODO（21.86s），重建 runtime 11 模組及語法驗證通過。受核准集中重啟隔離 8855，最終 PID 62000，LAN 200、main/contract/world SHA256 與本機相同，served fixed-game 含 A.2a/A.3/A.4 最終呼叫（新版 guard 已確認）。未提交推送部署；HEAD 8e0bf27，六個既有 dirty tracked paths 保留，唯一 Final.1 還原包仍 442453427 bytes。直接單 writer、無額外 agent 派工。
- 實機門檻：優先 iPad [B 組](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/B) 60秒（妖毬主改善），有餘力再 [A 組](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) 複驗 Boss/開場；不要求 PC 或 C/D 重跑。舊 V0.4R.4 版本欄沿用，需刷新重開，非同路徑/同 layout 不視為嚴格配對。待實機確認後決定是否進入 V0.5-B 水墨視覺階段，開場慢幀仍未確證修復。

<a id="v05-a3"></a>

## V0.5-A.3｜妖毬殘影透明區裁剪（候選）

- B 組 iPad 原始 ice-trail 約 55.8% 紋理流量；native singleColorIceBand/iceBand 已快取，瓶頸是 wideTrail 將全體 runs 的聯集分成至多 640 world-unit 原 raster tiles，每幀重畫及全幅 GPU upload。僅 coarse pointer 使用 cropIceTrailTile，保留原 raster pixel lattice、原生裁牆/evenodd/alpha/接縫及 draw order，依原 painter 最大 clip bounds 加 4 texels gutter、對齊 16 texels；每舊 tile 最多一個 crop、空 tile 省略，invalid bounds 回原 tile。PC 原路徑、正式 Canvas、技能機制不變。
- Chrome 固定六案例：horizontal 270336→143360 bytes，vertical 236544→138240，diagonal 382976→291840，1-unit wall 159744→78848，multiple 839680→485376，corner 470016→337920。五案例重建原 tile 逐像素相同；水平案例 15730 非透明像素中 1 個 RGB channel straight 差8，premult 差1/255、alpha 完全同一、0遺失像素。原 strict byte-exact 新驗證 5/6、座標精度定向修正後仍 5/6；明確保留該失敗，不宣稱六組 byte-exact。新增候選視覺條件 alpha exact、premult 最大1、受影響可見色彩通道不超過 ceil(非透明像素×0.0001)、無 lost pixels，六組通過；此候選條件屬技術判斷，待玩家最終視覺驗收。均無 fallback/page error。
- Chrome touch backing 1762×1177，固定 B 組 180 模擬畫格，同一四招 Lv5、151 entities（含大妖鬼）、512 玉，四個 geometry hash 一致、ice-trail active 175/175；殘影 129551360→34826240 bytes（−73.1%），全體 230629068→135903948（−41.1%），raster pixels 32387840→8706560，draw calls 23674→23656，0 fallback/0 context loss，學生 sentinel 不變。非自然長局、非真機 FPS 證明。
- 來源：scratch/hd2d-v04r/{contract.mjs,main.mjs,runtime.patch,contract.test.mjs,check-ice-crop.cjs}；最後的 check-ice-crop.cjs 供重製固定案例及 --profile 收據，舊 8855 runtime 啟動時快取，測試在隔離 Playwright route 注入相同呼叫位置，未改服務。13/13 專項，現行回歸 1752 PASS/0 FAIL/1 TODO（20.88s）。ChatGPT 單 writer 無額外 agent 派工、未提交推送部署。A.2a 與 A.3 累積後可集中更新 8855 並驗收 iPad B，不需重跑所有組；開場慢幀仍未結案，A.4 Boss 圖層待研究。保留唯一 Final.1 還原包，不新增完整備份。

<a id="v05-a2"></a>

## V0.5-A.2a｜破柱後靜態 actor-detail 快取（候選）

玩家 A.1 iPad A 組實測：FPS 54.11→54.27，前10秒 44.44→44.52，後50秒 56.04→56.22，1% low 20.00→19.42，P99 37→39ms，最慢 246→206ms，0回退/0 context loss。移動、場景 layout、戰況不同，版本標記仍 V0.4R.4，不能確證容量策略改善 Safari；停止盲調，不要求重跑 A.1。
- 查明 actor-detail 含石柱、破城牆、spectator、特殊怪等，不可一概視作靜態敵人。原生完整柱含脈動光暈、文字與撞擊震動；破柱落石至 age 1.1s，之後本體固定。只對 coarse pointer 的實際三撞破柱且 elapsed-impactAt>=1.1 開啟 contentRevision（含 imageRevision）；同 owner、尺寸及 fontRevision 仍由原快取契約檢查，回到動態時使暫停快取失效。完整柱、落石中、無有效 impactAt 的 fixture、其他 actor-detail 保留原 painter；正式 Canvas、玩法、素材、PC 正常路徑不改。
- 來源：scratch/hd2d-v04r/{main.mjs,contract.mjs,contract.test.mjs,runtime.patch}。Chrome touch 固定油壺 Lab 以隔離 route 注入與 patch 相同的候選呼叫及受控實際破柱時間；單畫格 raster byte-exact dataURL 相同，原連續三幀每幀 337920 bytes/84480 pixels，候選首次相同，後兩幀 0 bytes/0 pixels；完整柱與落石各兩幀仍每幀原量。0 fallback、0 page error，正式存檔 sentinel 不變。首次用重建 fixed-game 的 harness 等待場景逾時，改用伺服器實際 fixture 加精確 route 修改後通過；未更改原測試門檻。契約 12/12，現行回歸 1752 PASS/0 FAIL/1 TODO（20.13s）。
- 這只消除破柱落石結束後的重複流量，未證明開場或整局 FPS 改善，不能視為所有敵人細節完成。依上一輪 Qwen4 逾時結果，ChatGPT 小幅直接施工，無額外 agent 派工。8855 runtime.patch 於服務啟動讀取，本輪未獲重啟明確授權，因此現行服務尚未載入新遊戲呼叫；需重啟隔離 DEV 後才可真人驗收。未提交/推送/部署。下一步優先治理 B 妖毬殘影，或在完整石柱保持逐像素契約下另外研究光暈重用；避免讓玩家反覆跑 A 組。

<a id="v05-a1"></a>

## V0.5-A.1｜觸控裝置 instance 容量估算（候選，待 iPad）

2026-12-08 玩家上傳四組 PC、四組 iPad 實機 60 秒收據，核准集中平板效能優化。PC 59.83–59.90 FPS、1% low 46.48–51.09；iPad A/B/C/D FPS 54.11/52.77/56.81/54.17、前 10 秒 44.44/42.93/51.16/47.31、1% low 20.00/24.24/25.09/20.06；八組無回退/context loss。iPad A 第二個 RAF 間隔 246ms，前一幀 246 draw calls、9216 allocated slots、world 86ms，尚不能確定 Safari 卡頓根因；D 有一次 atlas 戰鬥重傳 16MiB/22ms。B ice-trail 55.8% 上傳流量，待下一獨立切片。四組實機 layout 與 PC/歷史基線不同、收據版本欄仍 V0.4R.4，不用作嚴格配對比較。

- 局部修正 `contract.mjs` / `world.mjs`：僅 any-pointer coarse 採前向容量 hint，按 8 texture keys、blend、透明 solid/portrait 邊界及 2048 cap 分段；opaque terrain 不截斷，異常分批可用 32 fallback。保留真實提交順序和分批守門、PC 舊 hint、材質、畫質、玩法、紋理預算及正式 Canvas。
- 新增兩項契約：11/11，現行回歸 1752 PASS/0 FAIL/1 TODO（19.42s）。Chrome 同次配對 5s A 組觸控 backing 模擬（舊 hint 以 in-memory route 關閉新分支，未改存檔/基線），累計觀測 allocated slots 93184→83776（−10.1%），單幀峰值 9280→9184（−1.0%）；相同 1894 instances 的開場畫格 draw calls 263→265。兩次 285/283 個觀測畫格，均 0 回退、0 context loss、0 page error，學生 sentinel 未變。不同 RAF 序列、非實機 Safari，不視為幀率改善或 P0 結案。首個短測因自寫檢查誤用後端名稱 Three.js 失敗，依現行程式確認名稱 V0.4R 後更正檢查通過；既有 oracle 未更動。8855 served world/contract 內容與本機一致。
- 本機 Qwen4 單次 OpenCode 150s 逾時、exit -1，未進入寫入；核對來源雜湊仍為 A 版後，ChatGPT 直接小幅施工；未派其他雲端施工 Agent。可見 CLI cost=0，完整 token/呼叫及訂閱差值未知。未重啟 DEV、提交、推送或部署。保留唯一 Final.1 還原點。
- 待玩家只複驗 [iPad A](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A)，觀察前 10 秒與 1% low；若沒有改善不繼續盲調容量。下一獨立候選：B 妖毬殘影/共通 actor-detail raster 流量，保留像素與裁牆契約。PC 不另跑真人四組。

<a id="v05-a"></a>

## V0.5-A｜大妖鬼動作 atlas 冷紋理淘汰優先度（候選，待 iPad 複驗）

**2026-12-07：首輪已施工、技術驗證通過；尚未取得整體效能或玩家驗收。** 只改 DEV overlay `scratch/hd2d-v04r/{contract,world}.mjs` 並新增 2 項契約測試。一般冷紋理先淘汰，目標 atlas 後淘汰；不硬 pin、不增加紋理預算、不改近期使用/retained 保護、不改遊戲行為、素材、音效與正式 Canvas。Final.1 唯一完整還原包保留原狀。

- 單 Agent：Herdr 清單已核對，MCP1 不在 Herdr pane；Grok 額度未確認，改用既有 OpenCode 本機 Qwen4（`unsloth/unsloth/Qwen4-35B-A3B-GGUF:UD-IQ4_XS`），1 次成功啟動、0 次施工返工、0 次新增雲端施工 Agent 派工。第一個 CLI 提交在啟動前被參數限制拒絕；改用相容參數後啟動成功。可見 OpenCode step cost=0；完整 export 失敗，內部模型呼叫數、token 合計、精確施工耗時與訂閱額度差值未取得，不以估算補填。
- 獨立驗證：現行回歸 1,752 PASS／0 FAIL／1 TODO（19.32s）；HD-2D 原 7/7、新 2/2、總 9/9；2 個來源檔逐一對照 Final.1 與 8855 served SHA；既有六個未提交檔案在施工完成時雜湊未變，隨後僅追加現行三份工程交接紀錄。桌機及區網 8855 HTTP 200。
- A 組 60.0165s Chrome 受控測試：同歷史 R.4 A 基線（`scratch/hd2d-v04r/r4/final/r4-A.json`），seed 20261206、layout 74cd19e3、150 怪、512 玉、妖刀/狐火/風穴/式神 Lv5、1762×1177。atlas 戰鬥中重傳 1→0；上傳 bytes 3658568368→3358782128（−8.2%）；淘汰 245→221；FPS 59.77→59.65；1% low 42.87→37.66；後 50 秒 55.56→57.38；P99 16.8→16.8ms；兩版均無 Canvas 回退及 context loss；候選 3,580 幀全 GPU。手把/觸控、學生存檔 sentinel 與頁面錯誤檢查通過。執行單組腳本初次因 CRLF 字串匹配失敗（未啟動瀏覽器），修正 harness 後通過；原測試及基線收據未覆蓋。
- 限制：單次候選與歷史基線比較，不足以確認普遍收益；開場 atlas 預熱 53.7→118ms，1% low 下降，尚需 V0.5-A.1 冷啟動上傳/慢幀治理與 iPad 實機複驗；未執行完整自然長局、未提交、未推送、未部署。既有 v04r URL gate 不改名。
- 驗收：[桌機 A 組](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) · [iPad A 組](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A)。


<a id="v04r4-final1"></a>

## V0.4R.4-Final.1｜勝利演出玩家複驗

**2026-12-07 玩家複驗三項全部通過，累計 8/8，V0.4R 階段結案。** 保留 R.4 原有效能技術債，不把未達標的 1% low 或自然戰鬥 FPS 認作通過；V0.5 前僅進行資料整理。

**現行還原點：** `scratch/hd2d-v04r-checkpoints/v04r4-final1-verified.zip`（442,453,427 bytes，4,499 個來源檔；CRC、完整解壓 SHA-256、還原後 11 個 overlay、勝利 fixture 與 7/7 契約均通過）。五個已淘汰的歷史 ZIP 不再提供還原；原始 SHA 清冊留在 `scratch/cleanup-audit/retired-checkpoint-manifests/`，刪除收據為 `scratch/cleanup-audit/mcp1-archive-cleanup.json`。舊段落的歷史 ZIP 路徑不代表現行可用入口。還原包包含現行程式、執行素材、DEV overlay 與必要收據；美術母稿及 Git 歷史另保留原處。清理後現行回歸 1,752 PASS／0 FAIL／1 TODO。

上一版玩家驗收 5 項通過、2 項未通過、1 項待測。本輪修正妖刀收尾、雙狼遊蕩與狐火驗收入口。 [iPad 同區網 8855](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#victory) · [桌機 8855](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#victory)

1. 進入 Lab 可在同一畫格查看正式 Lv5 妖刀金青風刃、狐火、風穴及白狼與黑狼。按「擊倒大妖鬼」播放勝利演出。Lab 拉遠鏡頭以保留整段風刃射程。
2. 結算後按「繼續漫遊」，分別停留與移動觀察雙狼。展開 Lab 可切換 Three.js 或 Canvas。「重新準備場景」可再觸發一次，免重跑關卡。

| 項目 | Chrome 受控證據 |
| --- | --- |
| 妖刀 | 原版畫面重現朱墨近刃停在第一格，原因是它用勝利後凍結的戰鬥時鐘。真正 Lv5 金青風刃在原版 `victory` 仍有位置和像素位移。受控提早進入 `won` 才重現遠程物件、渲染座標均停止。修後近刃完成剩餘畫格，遠程風刃保持原方向、速度與剩餘射程，雙後端均拍到消失前一格及消失；風刃打出致死一擊也測過。Three.js 貼圖可維持快取，世界提交座標仍逐幀更新。擊倒後無新風刃或額外傷害。 [修前 Three.js](../scratch/hd2d-v04r/r4/final1/before-ward/three.json) · [修後 Three.js](../scratch/hd2d-v04r/r4/final1/after/three.json) · [修後 Canvas](../scratch/hd2d-v04r/r4/final1/after/canvas.json) · [跨結算 Three.js](../scratch/hd2d-v04r/r4/final1/after/three-won.json) · [跨結算 Canvas](../scratch/hd2d-v04r/r4/final1/after/canvas-won.json) |
| 雙狼 | 沿用 V3.2 各自的遊蕩、停留、轉向、避障及追趕遲滯。和平開始時取消攻擊、突進與狼嚎，保留原物件與位置。用相同種子記錄雙後端各 900 幀靜止及 900 幀移動，移動含五次轉向。單元測試另外提供實際拒絕路徑的牆體及存活敵人，確認和平雙狼未穿牆且未攻擊。 [Three.js 逐幀](../scratch/hd2d-v04r/r4/final1/after/three-wolves.json) · [Canvas 逐幀](../scratch/hd2d-v04r/r4/final1/after/canvas-wolves.json) |
| Lab | 擊倒前四招同時可見，擊倒後狐火持續繞行，風穴沿原流程收尾。 [擊倒前畫面](../scratch/hd2d-v04r/r4/final1/after/three-before.png) · [區網入口與重播](../scratch/hd2d-v04r/r4/final1/player-entry.json) |

畫面像素用同一時點的正式合成畫面與只關閉風刃的重繪相減，結算測試取結果板右側。正常勝利依原時點結算，跨 `won` 測試刻意讓仍在飛的正式風刃跨過狀態邊界。四格畫面依序為擊倒前、擊倒後第 12、24、25 幀。雙後端的雙狼逐幀軌跡一致，最小中心間距 30.01 世界單位。 [風刃四格畫面](../scratch/hd2d-v04r/r4/final1/wind-frames.webp) · [逐幀摘要](../scratch/hd2d-v04r/r4/final1/summary.json)

Grok 4.7 XHigh 施工雙狼遊蕩，本機 Qwen 核對原始逐幀收據，Codex 審查、拍攝雙後端畫面與整合。Qwen 與摘要的白狼靜止路徑差異來自首步 2.813 世界單位，摘要從靜止段起點起算。初次移動路線有一段被牆擋住，改走可連續移動 900 幀的路線後由 Codex 重驗。

現行回歸 1,752 PASS、0 FAIL、1 既有 TODO，R.4 世界／診斷契約 7/7。另驗雙後端 60 秒受控漫遊、回結算及重開或離場。最後一單答完才結算一次，學生存檔哨兵保留。真 iPad 與實體手把交由玩家複驗。 [現行回歸](../scratch/hd2d-v04r/r4/final1/current.log) · [世界／診斷契約](../scratch/hd2d-v04r/r4/final1/contracts.log) · [60 秒收據](../scratch/hd2d-v04r/r4/final1/victory-independent.json) · [尾單收據](../scratch/hd2d-v04r/r4/final1/final-delivery.json)

<a id="v04r4-final"></a>

## V0.4R.4-Final｜上一版勝利後自然收招與自由漫遊

玩家已在 iPad 自然通關 R.4，回報大妖鬼倒下時劍氣停在半空、雙狼消失。8855 專項場景使用四招 Lv5 的正式出手及尾王擊殺流程，免重跑關卡。原版受控畫格在擊殺前有 1 道劍氣、1 枚靈針、20 筆風穴繪製資料與 2 隻狼，勝利切換當下只剩劍氣。 [原版重現收據](../scratch/hd2d-v04r/r4/final/victory-before.json)

此段記錄上一版靈針配裝與原始驗收。現行入口及操作見 [Final.1](#v04r4-final1)。

1. 按「擊倒大妖鬼」，觀察劍氣、靈針、風穴與雙狼。按原時點顯示結算後，選「繼續漫遊」。
2. 用方向鍵、觸控或左搖桿移動，以空白鍵、觸控衝刺鈕或手把 B 衝刺。可從「返回結算」、Esc 或手把 Start 回結算，再選重開或離開。
3. 展開 Lab 可切換 Three.js 或 Canvas，或按「重新準備場景」再驗一次。

Grok 4.7 XHigh 施工勝利主迴圈與結算入口。Codex 接上式神、風穴與其他技能的演出步進，清除待發攻擊，延續已在場彈道的位移、動畫和剩餘時間。白狼與黑狼保有原物件、等級外觀與原位置，既有動作收尾後沿現有碰撞路徑跟隨。兩個後端共用狀態更新。漫遊可隨時回原結算，保留原記分時點與最後一單配送規則。

Chrome 受控測試以實際尾王擊殺帶入勝利，Three.js、Canvas 各走完整演出與 60 秒漫遊。各自保留原本兩隻狼，劍氣、靈針與風穴自然消散，通關、分數、燈油、最後一單及學生存檔哨兵符合預期。另驗觸控結果入口與返回、模擬手把移動與衝刺、離場與重開清理。正式 Canvas 受控結算及世界／診斷契約通過。現行完整回歸 1,752 PASS、0 FAIL、1 既有 TODO。真 iPad、實體手把、畫面與手感待驗。本輪為本機候選。[雙後端 60 秒收據](../scratch/hd2d-v04r/r4/final/victory-independent.json) · [末單與輸入收據](../scratch/hd2d-v04r/r4/final/victory-inputs.json) · [完整回歸](../scratch/hd2d-v04r/r4/final/victory-current-final.log)

另以飛行中的妖刀劍氣打出致死一擊，令同幀已就緒的靈針保持原有一枚，驗證武器更新立即停止發招。OpenCode 本機 Qwen 核對並彙整兩後端和末單收據。 [致死畫格](../scratch/hd2d-v04r/r4/final/victory-lethal-frame.json) · [Qwen 收據摘要](../scratch/hd2d-v04r/r4/final/victory-qwen.json)

<a id="v04r4"></a>

## V0.4R.4 本機工程｜2026-12-07

| 接手狀態 | 工作項目 |
| --- | --- |
| 已完成且有收據 | Astra 封存 R.3-G 還原包與 iPad 原始檔，建立四組桌機修前基準與 300 幀逐招同格對照，完成靈陣貼圖重用、罩頂分層快取、部分素材預熱及逐幀診斷。備份 ZIP 與五份真機 JSON 均重新核對 SHA-256。 |
| 已修改，當時尚缺同版收據 | 第一批 R.4 四組桌機收據跨過 8855 重啟，最後一版 patch 晚於像素與完整回歸收據。 |
| 接手後補齊 | 依實測上傳事件提前準備天狐雷核准圖與大妖鬼動作 atlas。60 秒 Lab 開打前等待現有解碼、驗圖與預熱佇列，最多 1.5 秒，並分別記錄首畫格、候場時間、預熱上傳、開打後前 10 秒及後 50 秒。 |
| 待玩家驗收 | R.4 iPad Safari 的四組 FPS、1% low、P99、回退、context loss，以及實機畫面與操作。 |

[iPad 四構築 60 秒集中驗收](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) · [桌機相同入口](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) · [單招同格診斷](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#profile/C) · [R.3-G 還原包與 SHA-256](../scratch/hd2d-v04r-checkpoints/v04r3g-before-r4.sha256)

使用同一個 Safari 分頁與橫向尺寸依序跑 A–D。每組可匯出 JSON，四組完成後可匯出比較。維持前景，分頁離開前景或畫質變動的樣本會作廢。壓測初始種子、150 圍觀怪、512 靈玉、Boss、石柱與四招 Lv5 沿用 R.3-G。

### P0｜同格逐招歸因

Chrome 以 1762×1177 backing 跑各 300 個固定模擬畫格。五種配置共用怪群、靈玉、Boss、種子、攝影機與玩家路徑，每 60 幀核對幾何簽章。表中上傳含共同場景成本。prepare 與 submit 為 CPU 計時。

| 配置 | R.3-G → Astra R.4 上傳 MiB/幀 | prepare ms/幀 |
| --- | ---: | ---: |
| 妖刀 | 0.606 → 0.531 | 2.35 → 2.25 |
| 靈陣 | 5.124 → 0.539 | 8.00 → 2.08 |
| 紫藤毒香 | 0.565 → 0.530 | 1.98 → 2.09 |
| 妖絲 | 0.575 → 0.542 | 2.05 → 2.11 |
| C 組 | 5.168 → 0.574 | 8.72 → 2.21 |

C 組修前的靈陣地印、罩頂、核心圖合計 4.549 MiB/幀，約佔 88%。修後每幀重新光柵的像素由約 130 萬降到 11 萬，submit 由 1.03 降到 0.77 ms，平均繪製呼叫 98.1 → 98.2。靈陣地印與核心改共用原圖，罩頂的填色、亮邊及地面輪廓分層預繪，只逐幀更新變換與透明度。紫藤毒香、蛛網與怪物狀態維持既有繪法。怪物狀態仍有約 0.322 MiB/幀的共同上傳。像素對照的 15 個可見樣本保有 89.4%–96.2% 光效重疊，亮度總量比 96.0%–103.3%。[逐招修前](../scratch/hd2d-v04r/r4/before/attribution.json) · [逐招修後](../scratch/hd2d-v04r/r4/after/attribution.json) · [光效取樣](../scratch/hd2d-v04r/r4/parity.json)

### P1｜開場與淘汰

Astra 第一批 R.4 中，靈陣暖紋理 CPU 上傳最高 42 ms，天狐雷首張符印近 44 ms。跨四組的大妖鬼 motion atlas 首次各上傳 16 MiB，CPU 約 33–37 ms。C、D 最慢間隔仍為 150 ms，個別工作與開場慢幀重疊。已量到的工作未能解釋全部間隔。候選版將這些圖片提早解碼並請現有暖機佇列上傳，仍由 96 MiB 觸控預算決定能否常駐。診斷保留前一畫格的工作以對照 RAF 間隔，同時留存編譯、解碼、上傳與淘汰資料。冷啟動需合看頁面載入、預覽與預熱時段。前 10 秒統計從按開始後算起。

最新版四組均完成開打前的佇列，預覽後多花 267–425 ms。大妖鬼 motion atlas 於開打前 0.41–0.61 秒先上傳，D 組三張天狐雷圖也在開打前上傳。四組 Shader 程式數從起跑至結束均為六。A 組該 atlas 在開打約 18.7 秒後仍有一筆 16 MiB 重傳，CPU 32.3 ms。各組合計淘汰／重傳為 A 245／61、B 64／29、C 116／18、D 90／30。C 組開場仍有 150.1 ms RAF 間隔，當段未記到冷紋理重傳、Shader 程式數變化或足以解釋整段的 CPU 工作。快取預算維持原值。

C 組以新分頁短測兩次。打開 Chrome Tracing 時出現 200 ms 間隔，與 GPU 行程的 Dawn worker 任務重疊，該段 Lab 主執行緒腳本約 15 ms。關閉 Tracing 再測的最大間隔是 50 ms。GPU 路徑有時間上的關聯，個別 GPU 工作和 iPad Safari 根因仍待確認。[開場追蹤](../scratch/hd2d-v04r/r4/final/c-opening-recheck.json)

### 最新版 60 秒桌機重測

Chrome 60 Hz，1762×1177 backing。修前與修後使用相同起始配置 `74cd19e3`、相同種子與相同輸入測試方式。交戰中的剩餘怪量與補怪隨接戰時序改變，逐招固定畫格對照提供相同數量的歸因證據。

| 組別 | 平均 FPS | 1% low FPS | P99 ms | 最慢 ms | 上傳 MiB/幀 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 59.38 → 59.77 | 29.46 → 42.87 | 16.8 → 16.8 | 216.7 → 66.5 | 0.982 → 0.973 |
| B | 59.77 → 59.88 | 42.99 → 49.80 | 16.8 → 16.8 | 83.4 → 66.6 | 1.478 → 1.478 |
| C | 59.67 → 59.75 | 38.29 → 42.08 | 16.8 → 16.8 | 83.5 → 150.1 | 5.092 → 0.521 |
| D | 59.87 → 59.95 | 48.68 → 54.77 | 16.8 → 16.8 | 83.4 → 33.3 | 1.093 → 1.091 |

四組共 14,364 個 GPU 畫格，零 Canvas 回退及零 context loss。C 組桌機上傳減少 89.8%，開打前 10 秒／後段為 58.70／59.96 FPS。R.3-G iPad C 組原為 38.16 FPS、1% low 14.57 FPS、P99 52 ms、5.106 MiB/幀。R.4 真機成績待測。[同 backing 三組數據與慢幀](../scratch/hd2d-v04r/r4/final/results.json) · [最新版四組匯出](../scratch/hd2d-v04r/r4/final/r4-comparison.json) · [iPad R.3-G 原始收據](../scratch/hd2d-v04r/r4/ipad-r3g/)

### 最新版驗證

現行完整回歸 1,750 PASS、0 FAIL、1 既有 TODO。另有世界契約 4/4、診斷契約 3/3、十三招 Lv1／Lv5 共 26 組像素、四組混裝 600 幀、Boss atlas alpha 邊界、觸控與手把模擬、區網中斷與匯出、故障回退和復原。純 Canvas 受控結算到 `won`，含正式配送、四波 Boss 與學生存檔哨兵。正式 Canvas 由 8849 受控入口測試。8855 的 loopback 與區網回應其 21 份執行檔均符合本機 SHA-256。真 iPad、實體手把及自然跑關由玩家驗收。[完整回歸](../scratch/hd2d-v04r/r4/final/current.log) · [技能](../scratch/hd2d-v04r/r4/final/skills.json) · [混裝](../scratch/hd2d-v04r/r4/final/mixed.json) · [Canvas 結算](../scratch/hd2d-v04r/r4/final/verify-canvas-finish.json) · [回退與復原](../scratch/hd2d-v04r/r4/final/verify-lifecycle.json) · [區網入口](../scratch/hd2d-v04r/r4/final/verify-device-entry.json) · [執行檔雜湊](../scratch/hd2d-v04r/r4/final/served-sources.json)

8855 保持執行。若主機重啟，從專案根目錄在 PowerShell 執行下列預覽設定。R.4 改動留在 DEV overlay 與現有工程文件，發布狀態維持本機。

```powershell
$env:YOKAI_PREVIEW_PORT='8855'
$env:YOKAI_PREVIEW_HOST='0.0.0.0'
$env:YOKAI_PREVIEW_HD2D='v04r'
node tools/serve-tilt.cjs
```

<a id="v04r3"></a>

## V0.4R.3 本機工程收據｜2026-12-07

玩家已用 iPad Air M4 Safari 自然通關 V0.4R.2。原始 JSON 已逐位元核對，SHA-256 為 `d51158684de84e5d3a462d198dfa99dfbce5a55682ebec6a576de1ced447ee70`。開工前封存的 V0.4R.2 含工作樹來源、預覽 overlay、啟動依賴與 R.2 收據，5,033 個項目通過 ZIP CRC。[原始真機檔](../scratch/hd2d-v04r/r3/yokai-hd2d-v04r%202.json) · [分段重算](../scratch/hd2d-v04r/r3/ipad-summary.json) · V0.4R.2 ZIP 已於 Final.1 驗證後移除 · [封存 SHA-256](../scratch/hd2d-v04r-checkpoints/v04r2-before-r3.sha256)

### 8855 集中驗收

| 入口 | 玩家操作 |
| --- | --- |
| [iPad 四構築連續戰鬥 R.3-G](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#stress/A) | 在同一分頁橫向選 A–D、按「開始 60 秒」。戰鬥中可用觸控或手把移動，展開右上角面板可看效能。各組可下載 JSON，四組同畫質完成後可匯出比較。 |
| [iPad 後期固定場景](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#late) · [桌機同格](http://127.0.0.1:8855/fixed-lab.html?dev=1&hd2d=v04r#late) | 「尖峰畫格」帶出 96 隻圍觀怪、三片灼地、狼嚎標記、狐火、風穴與刀氣。可在同一張畫格切換兩個後端，比較大妖鬼和地板。 |
| [石柱與續命燈油](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#oil) | 選完整、已破倒地、已破站立，各按「測試玩家打王」。畫面列出原傷 100 的實扣。擊殺小怪後，可用「靠近第一瓶」看回血提示。 |
| [iPad 自由試玩](http://192.168.50.107:8855/) · [桌機自由試玩](http://127.0.0.1:8855/) | 開發選關 → 夜行町 → 直接進關。右上角匯出診斷 JSON 可讀 `revision: v04r.3`。真 iPad 正常戰鬥至少 45 FPS、理想 55～60 FPS、亮度及手感待玩家複驗。 |

R.3-G 每組從獨立場景起跑。種子為 20261206，使用淡霧、0.60 投影、四招 Lv5、150 隻圍觀怪、512 顆靈玉、大妖鬼與完整石柱。正式決戰上限 160 包含大妖鬼，後續由正常擊殺與補怪改變場上數量。為支援原地量測，Lab 起始燈油及容量為 1,000，升級選卡於壓測中暫停。開打前的準備幀排除於統計之外。分頁切到背景、解析度變動或戰鬥提前結束時，該次須重測。

單組收據含前景逐幀間隔、每秒戰況、燈油、Boss 實傷及補怪數。P99 為幀間隔第 99 百分位，1% low 取最慢 1% 幀的平均間隔換算。上傳依世界紋理的 RGBA 位元組計數，回退同時列出 Canvas 幀數與連續區段數。比較摘要以本分頁各組最近完成的相同初始配置及畫質為準。[桌機四組測試收據](../scratch/hd2d-v04r/r3g-comparison.json)

### 真機瓶頸與修正

V0.4R.2 原檔為 52,968 GPU 幀、60 Canvas 幀、0 次 context loss。每次自動回退都命中 1,800,000 個當幀重畫像素總額。首次越線時正處理 actor-detail 50 次、風穴 6 次、狐火 3 次、刀氣 1 次。單張寬高上限 1,500 與每幀 128 個光柵項目走另一個錯誤分支。原始計數只能辨識越線時的類別。V0.4R.3 額外記錄最近一次撞限種類、已用量及本次請求量。

最後 7,200 幀為 43.40 FPS、P99 48 ms、1% low 16.86 FPS。5,633 個 play 幀平均 40.91 FPS，上傳平均 2.096、中位 2.087 MiB/幀。update、publish、prepare、submit 與 world 中位數分別為 1、1、11、2、14 ms。

| 來源 | R.2 play 平均 MiB/幀 | R.3 的繪製與失效條件 |
| --- | ---: | --- |
| 狐火 | 0.659 | 舊版三顆環身狐火每幀各重畫一張。現在直接共用原圖與光暈素材，逐顆傳朝向、呼吸縮放、殘影和透明度，保留玩家前後景順序。缺圖仍走原 painter。 |
| 黑龍灼地 | 0.441 | 共用地面原圖，GPU 每幀更新呼吸、位置與淡入淡出。六枚流火各用小框繪出原來的曲線和火星。 |
| 大妖鬼 | 0.355 | 單格姿態直接取正式 atlas 的 256×256 UV。煞車交疊、衝刺尾流、旋斬、特殊光暈與複合狀態沿用原 painter。 |
| actor-detail | 0.286 | 狼嚎恐懼、破甲原先讓整隻普通怪改用大光柵。現在本體仍用原 atlas，抖動寫進位移，標記另外依原動畫播放。發光石柱、凍結及誤配名牌仍可按需重畫。 |
| c3aSignature | 0.238 | 飛鬼墜地與旋狩的固定預警依相位、標記及來源相對位置、半徑、裁框與素材載入狀態重用。原 painter 無可見內容的階段跳過。追蹤預警、旋斬和有變化的收尾持續更新。 |

五項約佔真機 play 上傳的 94.4%。R.2 累計淘汰 3,759 張，最後 play 樣本的最高紋理估算為 84.79 MiB；96 MiB 是觸控預覽的軟預算。引擎會在壓力下依最後使用幀淘汰冷紋理，也會回收超過 360 幀未用的動態圖。該數包含兩者，舊 JSON 無法回推各有多少重新上傳。R.3 保留原預算和釋放策略，新增淘汰後再次上傳的累計張數與位元組。

換守和已結算畫面的戰鬥時間停止。R.2 仍重畫技能，won 的 544 幀全部上傳狐火，每幀 0.659 MiB。R.3 在靜止階段重用光柵，考慮畫面、相機、素材、字型、owner 與相位，換狀態即失效。觸控設定 Chrome 實測 charmswap 與 won 各 12 幀，尾四幀均為 0 bytes。victory 保留崩解、移動及黎明演出。配送結界只有在倒數、動畫時間、傾角、動態設定相同時才能重用大裁框。96 個時間樣本四邊 alpha 皆為 0，六個 Canvas 狀態與舊基準光效像素相同。[階段與文字驗證](../scratch/hd2d-v04r/r3/scenes.json) · [結界邊緣](../scratch/hd2d-v04r/r3/ring/receipt.json)

### 同種子後期比較

種子 20261206，Chrome 158、1440×900、DPR 1。四招 Lv5，兩隻式神、大妖鬼起跳預警、受擊一次的石柱、96 隻圍觀怪、23 隻帶恐懼、512 顆靈玉。固定位置、演出時間、物件數與各畫格索引；每 60 幀的末 10 幀把後半群怪移入視野，灼地由一片增加至三片。每輪暖機 60 幀後取 240 個 RAF 間隔，各三輪取統計量中位數。為量測畫面成本，戰鬥時序由 fixture 指定。R.2 來源取自本次封存。[重現腳本](../scratch/hd2d-v04r/r3/late-perf.cjs) · [逐輪摘要](../scratch/hd2d-v04r/r3/comparison.json)

| 指標 | Chrome 原速 R.2 → R.3 | Chrome CPU 4 倍降速 R.2 → R.3 |
| --- | ---: | ---: |
| 每輪回退 | 40 → 0 | 40 → 0 |
| 相同 GPU 畫格上傳均量 | 3.770 → 0.369 MiB/幀 | 3.770 → 0.369 MiB/幀 |
| 相同 GPU 畫格 prepare 中位 | 3.40 → 1.20 ms | 18.70 → 7.85 ms |
| 全部畫格平均 FPS | 60.00 → 60.00 | 26.97 → 47.68 |
| 全部畫格 P99 | 16.8 → 16.8 ms | 66.8 → 33.5 ms |
| 全部畫格 1% low | 59.52 → 59.52 FPS | 13.83 → 29.85 FPS |

每輪 40 個尖峰畫格在 R.2 都由 Canvas 繪製，原因皆為 actor-detail 超過累計像素預算。上傳與 prepare 只比較兩版同為 GPU 的 200 個對應畫格；R.3 全部 240 個 GPU 畫格平均上傳 0.385 MiB。FPS、P99、1% low 均含尖峰畫格，1% low 取最慢 1% 畫格平均時間的倒數。原速以 60 Hz 顯示封頂。CPU 降速不能模擬 iPad GPU、Safari 或長局記憶體壓力。[原速修前](../scratch/hd2d-v04r/r3/before.json) · [原速修後](../scratch/hd2d-v04r/r3/after.json) · [降速修前](../scratch/hd2d-v04r/r3/before-cpu4.json) · [降速修後](../scratch/hd2d-v04r/r3/after-cpu4.json)

### 文字、破柱與回歸

地板抓到實際的 `夜行町・町屋用品` 與 `— 町屋用品 —`。區塊取自詞包主題，分別以 18%、14% 透明度繪在區塊中心及其下方。GPU 將它存為地面 district 貼圖，建築招牌則是獨立的 actor 圖層。兩後端現在只在大妖鬼獨立決戰略過區域題字。固定場景已驗地板未提交 district、仍有建築牌；Canvas 仍畫夜行商店、稻荷社、宵待酒屋。玩家當時右側的確切構圖待實機複驗。

續命燈油移除數值插值前的反斜線。已驗滿油保留、97/100 時顯示「續命燈油 ＋3」、95/100 時顯示「續命燈油 ＋5」，並補登接手時已有的油壺 WebP，狀態為待人審。V0.4R.3-F 將三擊破柱後七秒的額外受傷改為 ×1.3。正式受傷入口和區網 Lab 的原傷 100 均實扣 **20／65／50**；完整柱每秒回 0.3%，破柱後永久停止。[三態 Lab 實扣](../scratch/hd2d-v04r/r3/oil-lab.json) · [針對性測試](../scratch/hd2d-v04r/r3/focused.log)

現行回歸 1,750 PASS、0 FAIL、1 既有 TODO（基線 1,749 PASS，新增實扣血量測試）。世界渲染契約 4/4。十三招 Lv1、Lv5 的 26 組均有可見 GPU 像素，四組混裝 600/600 幀使用 GPU。Context loss 同局回退與復原、純 Canvas 受控結算、DEV／學生存檔隔離通過。桌機與同網路 8855 已驗，真 iPad R.3 FPS、長局尾幀、亮度、視覺與手把手感待玩家確認。本輪僅本機修改。[完整回歸](../scratch/hd2d-v04r/r3/current-final.log) · [世界契約](../scratch/hd2d-v04r/r3/contract.log) · [技能像素](../scratch/hd2d-v04r/r3/skills.json) · [混裝](../scratch/hd2d-v04r/r3/mixed.json) · [回退與復原](../scratch/hd2d-v04r/r3/verify-lifecycle.json) · [純 Canvas 結算](../scratch/hd2d-v04r/r3/verify-canvas-finish.json) · [區網診斷匯出與入口](../scratch/hd2d-v04r/r3/verify-device-entry.json)

<a id="v04r2"></a>

## V0.4R.2 本機候選｜2026-12-07

8855 驗收入口沿用 V0.4R 存檔隔離。固定 Lab 可在同一畫格切換 Three.js／Canvas。真 iPad 的 V0.4R.2 效能、耳聽與自然跑關待玩家複驗。 [桌機自由試玩](http://127.0.0.1:8855/) · [iPad 自由試玩](http://192.168.50.107:8855/) · [iPad 驗收 Lab](http://192.168.50.107:8855/fixed-lab.html)

| 項目 | 操作與通過條件 |
| --- | --- |
| [文字答案](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#pad)／[圖片答案](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#pictures) | 分別踩入、踩出、衝刺進墊，再切 Canvas。三個答案各留在地墊，角色可遮住自己的地墊，配送提示與建築名稱照常。 |
| [大妖鬼補血](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#oil) | 用兩個擊殺按鈕累積掉落。固定種子供重現。比較 5%、7.5%、10%、滿油保留與 25 秒到期。切換石柱狀態後按「測試玩家打王」，兩種狀態均能造成傷害。 |
| [黑狼 Lv5](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#howl) | 點播放，三波畫面配一次長嘯。切 Canvas 再比較。 |
| [十三招](http://192.168.50.107:8855/fixed-lab.html?dev=1&hd2d=v04r#skills) | 選技能及等級，用「前進 6 幀」觀察技能，按「試聽技能音效」聽該等級的代表聲。 |
| [自然試玩](http://192.168.50.107:8855/) | 開發選關 → 夜行町 → 直接進關。以一場正常操作驗收配送、選卡、黑狼和大妖鬼決戰。用右上「診斷 JSON」匯出整局計數與末段逐幀資料。iPad 戰鬥目標至少 45 FPS、理想 55～60 FPS。 |

**配送。** P0-G 近距離分支另在 UI 畫布上將同一答案往上重畫。已移除此呼叫，兩後端的字和圖均在地表繪製。文字與圖片各驗三個位置、兩個後端共 12 組。原倍率畫面來自還原包中的修前執行檔與同一套驗收場景。 圖片修前（歷史圖已精簡，保留文字／數據結論） · 圖片修後（歷史圖已精簡，保留文字／數據結論） · 文字修前（歷史圖已精簡，保留文字／數據結論） · 文字修後（歷史圖已精簡，保留文字／數據結論）

<a id="delivery-ring-clip"></a>

**配送結界裁切補修。** Three.js 的 `delivery-floor` 用固定離屏裁框繪製藍環。向上飄升的羽化霧抵銷地面傾角後，超出該框並在光柵化時出現直邊。8855 的 `runtime.patch` 現按傾角換算垂直範圍，把霧柱升幅、羽化半徑、橫向飄移及環線一併納入。沿用既有判定、色彩和動畫。 文字原倍率對照（歷史圖已精簡，保留文字／數據結論） · 圖片原倍率對照（歷史圖已精簡，保留文字／數據結論）

Chrome 固定畫格取樣三段倒數、96 個動畫時間點。修前紋理上緣最高 alpha 為 126／255，修後四邊皆為 0。文字及圖片的踩入、踩出、衝刺共六個狀態，原生 Canvas 結界光效像素的雜湊修前後一致。淨化靈陣 Lv1／Lv5 的光圈及罩頂紋理邊緣皆透明，黑狼三波狼嚎以完整圖幅繪製。含 512 顆靈玉及配送結界的綜合場景連續 12 個受控畫格由 GPU 繪製。實機 iPad 與自然跑關待驗。 [修前取樣](../scratch/hd2d-v04r/r2/ring-check/before/receipt.json) · [修後取樣](../scratch/hd2d-v04r/r2/ring-check/after/receipt.json) · [相關環效及 Labs](../scratch/hd2d-v04r/r2/ring-check/related-and-lab.json) · [綜合場景](../scratch/hd2d-v04r/r2/ring-check/compound.json)

**續命燈油。** 第一關決戰由正式模擬管理。玩家傷害 10%、大妖鬼直殺 25%，各 4,000 次固定種子分別掉 438、1,035 瓶。每瓶預設回最大燈油 5%，距離小於 42 世界單位時拾取，滿油保留，最多 5 瓶，25 個有效戰鬥秒到期。保留既有靈玉與配送回油。兩後端讀同一份掉落狀態。完整石柱的 80% 減傷及每秒 0.3% 回血與破柱後 50% 減傷、停止回血均已對照。固定 Lab 可讀取兩狀態，擊殺收尾另由真實遊戲函式測試。 [掉落、拾取及石柱收據](../scratch/hd2d-v04r/r2/after/acceptance.json)

**正式美術覆蓋路徑。** `assets/img/stages/night-town/props/night-town__life-oil.webp`。單張 256×256 的 sRGB WebP，真透明，水平居中，壺底約在 y=240，外緣留少量透明像素。遊戲繪製 48×48 世界單位，底部以地面錨點對齊。兩後端使用同一素材。2026-12-07 玩家核准現用油壺美術，正式採用原 WebP，不需重新製作；原被替代的備援圖才標示暫用圖。實際錨點（歷史圖已精簡，保留文字／數據結論）

**音效。** 正式狼嚎直接使用原核准 MP3，修正遊戲的 localhost 路徑門禁和預覽伺服器的私人試音分流。正式 V3.2 維持一次音效事件配三波。另核對 13 招、41 個現役音檔／相容路徑，普通本機入口、8855 本機及區網均回 HTTP 200、雜湊一致。13 個 Lv5 試音按鈕各呼叫一次對應音效 API。紫藤毒香三個未提供錄音仍靜音，四個擴充技能的六個候選沿用 loopback 試音門禁，正式入口沿用原 fallback。 [HTTP、別名與音效空缺](../scratch/hd2d-v04r/r2/after/skill-audio.json) · [試音事件](../scratch/hd2d-v04r/r2/after/skill-audio-events.json)

**效能。** 妖刀風刃及針體保留原光柵畫法，外觀參數未變時重用像素。選卡使用凍結的戰鬥光柵，HUD、飄字與輸入照常更新。依圖片 URL 重用已載入的 GPU 紋理，記憶體壓力下按最後使用幀淘汰冷資源。診斷增加逐類上傳位元組與紋理預算。角色解析度、敵人、靈玉上限、技能效果與 DPR 沿用已驗收設定。 [修前戰鬥收據](../scratch/hd2d-v04r/r2/before/battle-perf.json) · [修後戰鬥收據](../scratch/hd2d-v04r/r2/after/battle-perf.json)

Chrome 受控戰鬥修前後同為 150 隻壓測敵、512 顆靈玉、四技能、同移動時序。三輪各 360 幀，實際選卡與擊殺後狀態有差異。以下取三輪各統計量的中位數。 [固定 500 敵對照](../scratch/hd2d-v04r/r2/after/verify-fixed-timing.json)

| 指標 | V0.4R.1 | V0.4R.2 |
| --- | ---: | ---: |
| 戰鬥平均 FPS | 58.7 | 58.8 |
| 戰鬥 P99 | 33.3 ms | 33.3 ms |
| 戰鬥 1% low | 21.8 FPS | 20.0 FPS |
| 戰鬥平均每幀紋理上傳 | 0.65 MiB | 0.13 MiB |
| 戰鬥每幀紋理上傳中位數 | 0.59 MiB | 0 MiB |
| 選卡每幀紋理上傳中位數 | 0.59 MiB | 0 MiB |

固定 500 敵與 512 玉的 GPU 場景仍約 60 FPS、P99 16.8 ms。玩家較早的 iPad Air M4 Safari 自然通關資料為 46,097 GPU 幀、200 Canvas 幀、0 次 context loss、最後 7,200 幀平均 42.6 FPS。本機未取得該原始 JSON，戰鬥分段、Canvas 手動切換與逐幀上傳基準待原檔複核。 [Chrome 觸控模擬及診斷匯出](../scratch/hd2d-v04r/r2/after/verify-device-entry.json)

**回歸。** 現行 1,749 PASS、0 FAIL、1 既有 TODO，世界契約 4/4。十三招 Lv1／Lv5 共 26 個像素樣本通過，四組混裝共 600/600 GPU 幀。Context loss 同局回退與復原、封鎖 WebGL 和 Three.js 的純 Canvas 受控結算、DEV 存檔隔離均通過。本機與區網各 14 份執行檔的 HTTP 輸出符合本機 SHA-256。 [現行回歸](../scratch/hd2d-v04r/r2/current.log) · [技能像素](../scratch/hd2d-v04r/r2/after/skills.json) · [混裝](../scratch/hd2d-v04r/r2/after/mixed.json) · [Context loss](../scratch/hd2d-v04r/r2/after/verify-lifecycle.json) · [純 Canvas 結算](../scratch/hd2d-v04r/r2/after/verify-canvas-finish.json) · [HTTP SHA-256](../scratch/hd2d-v04r/r2/after/runtime-check.json)

**還原包。** 解壓至獨立位置可取得原工作樹、現役 overlay、啟動依賴與收據。兩份清冊共 4,929 筆，ZIP CRC 與逐檔 SHA-256 均已驗證。 V0.4R.1 完整 ZIP 已於 Final.1 驗證後移除。現行還原點是 [v04r4-final1-verified.zip](../scratch/hd2d-v04r-checkpoints/v04r4-final1-verified.zip)。 [SHA-256 收據](../scratch/hd2d-v04r-checkpoints/v04r1-complete-20261206T221133Z.json)

## V0.4R.1 本機候選｜2026-12-07

兩王本體直接取用正式 WebP，保留 UV 裁框、腳點、衝鋒光及護盾。世界渲染在進關前編譯材質，分幀上傳素材。GPU 批次可同時繪製受光及未受光的角色／特效，首次揮刀直接取樣刀弧紋理。十三招 Lv1、Lv5 的 26 個實際技能畫格均通過像素與同局切換檢查。真 iPad Safari 清晰度、長局及手感待玩家驗收。[實機入口、十三招清冊、效能及回歸](#v04r1-retired-handoff)

## V0.4R 夜行町世界渲染重建｜2026-12-07

**本機 DEV，玩家 P0-A～G 驗收 7/7 通過。** 兩王清晰度已列 V0.4R1，獨立審查及真 iPad 長局效能待驗。從「開發選關」選夜行町，再按「直接進關」。右上面板可在同局切換 V0.4R／Canvas、調整霧氣及下載診斷。標準 tilt 為 .60。C4、V0.5 暫停。 [V0.4R1 交接](#v04r1-retired-handoff) · [桌機 8855](http://127.0.0.1:8855/) · [iPad 同區網 8855](http://192.168.50.107:8855/) · [Astra 架構依據](HD2D_V04_ASTRA_ARCHITECTURE_AUDIT.md)

| 範圍 | 實作 |
| --- | --- |
| 正式模擬 | 原 runFrame 保有時鐘、輸入、技能、敵人、解題與存檔。預覽使用獨立 `yokai-hd2d-v04r-v1`，切換與回退發生在同一局的畫面接點。 |
| 座標與繪序 | 遊戲 X/Y 依原值進 Three.js 世界 X/Z，Y 留作離地高度。正式鏡頭、震動、世界縮放和視口進正交鏡頭。每幀交替使用兩份有界資料列，傳遞圖源、UV、腳點、姿勢、alpha、phase、穩定物件 ID 和 pass。 |
| 世界美術 | 正式石地用原圖與世界平面，沿網格移動時重用紋理。商店／神社重用 V0.3 浮雕輪廓與法線。酒肆保留原畫平面。半球光、方向光 PCF 陰影、四盞附近暖點光、提燈局部光及三張世界霧片都在 Three.js。屋後沿用正式重疊淡化公式。 |
| 角色與效果 | 正式玩家與普通敵共用既有姿勢及裁圖，以 GPU billboard 顯示。靈玉與接地影連續批次。答案墊／字面、結界、普通砸地、風穴本體進地表 pass。站近答案時另顯示抬高標籤。躍擊落石、碎屑、雷雲、刀氣與飛行效果走各自空間層。 |
| 過渡繪法 | Boss 本體／盾、貨物、部分既有技能與演出由正式 painter 繪入有界的世界小圖，記錄 revision 和上傳量。固定 HUD、螢幕閃光、環境游光、額外可讀標籤沿用 Canvas。未轉譯技能世界段、超出局部圖預算、WebGL 故障或其他關卡整幀回退 Canvas。 |
| 冷資源與量測 | 玩家 idle／run／attack 由核准原始圖集生成 256 px 高的 DEV 圖集，保留格序及 UV。GPU 上傳分到選單幀。天狐雷透明邊檢查移至 Worker，支援不足時用既有驗證。收據有 rAF、CPU 階段、GPU timer、disjoint 及長動畫幀。 |

<a id="v04r-p0"></a>

### P0-A～G 接手與驗收

**2026-12-07 玩家驗收結論。** 下表的 A 物件入地、B 左右色差、C 過亮、D 玩家消失、E 妖毬改變全場色調、F Boss／貨物變形或跳位、G 配送答案圓圈均通過，共 7/7。

**新增缺失。** 玩家回報狛犬石將、燈籠法師本體解析度偏低。P0-F 的腳點與輪廓收據量測位置及形狀；兩王的墨線、五官與邊緣清晰度留待 V0.4R1 在同姿勢、同倍率下與 Canvas 對照，再交玩家複驗。本輪僅登錄。 狛犬石將現有畫格（歷史圖已精簡，保留文字／數據結論） · 燈籠法師現有畫格（歷史圖已精簡，保留文字／數據結論）

Sol 在 `wM:p1` 的原生 session `01a24c9c-3bc0-7ad0-a45f-d89a92291c21` 因五小時額度停止。終端 1,000 行及原生紀錄保有 A～C、七條 Canvas 安全規則和第二輪跑關命令。Sol 已處理腳點、UV、受光、答案墊拆層及可變畫布紋理尺寸；中斷時尚缺 D～G 原始觀察、逐項像素驗證及最後效能收據。第二輪舊版在 645.9 秒燈油耗盡，送達 8 單，四王出現、二王擊倒，記錄 6,763 幀待支援世界繪製回退。Astra 在 `wM:p2` 接續，其他 pane 閒置。玩家補上的四張截圖依原始 SHA-256 保存在本機。[玩家觀察](../scratch/hd2d-v04r/player-observations/) · [Sol 第二輪](../scratch/hd2d-v04r/p0-live.json)

| 問題 | 本版修正及同狀態檢查 |
| --- | --- |
| A 物件入地 | tilt=.60，遊戲 X/Y 對應世界 X/Z。貼地物用微小高度差，直立圖四角沿鏡頭射線補足離地高度，螢幕腳點保持原位。修正浮雕頂點下界，地面保留深度寫入。綜合場景含夜行町五種普通敵、512 顆靈玉、三類建物、樹、答案、砸地、風穴與接地影。 |
| B 左右色差、C 過亮 | 左右共用正幾何，以 UV 翻面。角色保留有上限的暖光，兩向使用同一光照。固定燈下玩家平均亮度差從約 110 降至 0.04 以下，普通敵從約 117 降至 0.17 以下，Boss 小於 0.1。三者修後比較範圍內近白比例為 0。已保留 Canvas、V0.3 及修前後圖供玩家判讀墨線與暖色。式神技能沿用整幀 Canvas 退路。 |
| D 玩家消失 | 普通、替代圖格、攻擊、衝刺、受擊及無敵閃爍沿用原生角色姿勢。特例繪入玩家專屬圖面；建築、樹與角色按原腳點穿插，保留屋後避擋淡化。單人與混戰各六姿勢逐幀去除角色量像素。 |
| E 妖毬改變全場色調 | 舊版把妖毬列為未支援效果，發射時整幀回到 Canvas。接入原有發射、飛行、碰撞、碎裂與覺醒拖尾繪法。相同位置與時鐘下，修前妖毬五階段均切換後端；修後五階段皆 V0.4R，遠處 44,200 像素區域沒有變色像素，建築 alpha 相同，技能區有可見變化。 |
| F Boss、貨物變形或跳位 | 局部畫布變更尺寸時重新分配 WebGL 紋理。Boss 本體、衝鋒光效及貨物分開，依擁有者保存圖面，使用原始裁框與一次投影。舊版真實 GPU 讀回兩次出現錯色及 `INVALID_VALUE`，修後四次都讀到指定顏色。兩王各 12 個連續移動狀態跨越待機、預警與攻擊，量測腳點與原生 Canvas 的偏差。玩家截圖缺少模擬座標，無法回推出該局每次跳位的軌跡。 |
| G 配送答案圓圈 | 將地墊本體、地面字面及近距離抬高標籤分層。移除字面因素單獨量地墊，修前三處為 0，修後三處皆超過 3,700 像素。移走站在第一墊的玩家後，露出約 600 個地墊像素，另兩墊維持相同。 |

**世界繪製契約。** 地形使用原圖並寫入深度。地面貼花、答案、風穴與 Boss 預警在地表，接地陰影位於角色下方；靈玉獨立於陰影。玩家、普通敵、Boss、樹和浮雕建築依投影腳點排序，浮雕繼續投射方向光陰影。飛行物與空中特效依高度及前景語義繪製，加色光使用自己的混色狀態。所有空間圖元保留深度測試，正式模擬決定無敵閃爍、屋後淡化與拾取判定。承接時發現的局部畫布上傳錯誤可以獨立重現，渲染收據與遊戲勝負分別記錄。[共通契約](../scratch/hd2d-v04r/contract.mjs) · [修前](../scratch/hd2d-v04r/original-scenes/receipt.json) · [修後](../scratch/hd2d-v04r/fixed-scenes/receipt.json)

**玩家入口。** 固定 Lab 可在同一畫格換 Canvas／V0.4R。妖毬場景切換發射或碎裂時看店面和遠處石地；兩王場景切換動作，拖動「移動逐幀」查看腳點；配送場景看第一個答案墊被玩家局部遮住。自由試玩和固定 Lab 分別使用 `yokai-hd2d-v04r-v1` 與 `yokai-hd2d-fixed-v1`。[桌機固定 Lab](http://127.0.0.1:8855/fixed-lab.html) · [同網路固定 Lab](http://192.168.50.107:8855/fixed-lab.html) · [同狀態三版比較](../scratch/hd2d-v04r/comparison.jpg) · [V0.3 已核准光影參照](../scratch/hd2d-lab/e1-arch-v03-6.png)

**實際運動與紋理。** 在受控夜行町分別讓兩王的正式 AI 推進 900 幀，經過待機、預警、攻擊與恢復。逐幀比較模擬座標、可見性與提交給 GPU 的矩陣。狛犬石將可見 900 幀，燈籠法師可見 656 幀，其餘 244 幀位於正式視野邊界以外。兩王各使用一個實體 ID 和一張專屬畫布，可見幀位置誤差均小於 0.001 邏輯像素。另一組 48 個姿勢、位置和貨物的影像對照中，兩王輪廓寬高相對 Canvas 最多差 3 個實體像素，腳點水平差至多 1.5、垂直差至多 1。一般貨物、文字貨物及兩側聽辨貨箱皆有對照。[AI 軌跡](../scratch/hd2d-v04r/verify-boss-motion.json) · [同畫格輪廓](../scratch/hd2d-v04r/fixed-scenes/receipt.json)

**夜行町地圖。** 正式場景使用 `ground_dirt`。先前預熱了不同的地圖鍵，鏡頭內 6～9 塊地板各上傳一份相同像素。現在從原始 512×512 地圖共用一張 GPU 紋理，其他尺寸仍沿用正式地板繪法。三個鏡頭位置各比對 720×310 像素，地圖區逐像素一致。[修前取樣](../scratch/hd2d-v04r/floor-share-before.json) · [修後取樣](../scratch/hd2d-v04r/floor-share-after.json)

**Canvas 及移除範圍。** 8855 專用路由在記憶體套用八份渲染適配；清冊核對正式檔與 V0.4R 前 A2 基線。手動切換、強制 WebGL context loss、接回後的遊戲 hash 相同。封鎖 Three 匯入仍可送達；另在原 Canvas 入口攔下全部 WebGL、WebGPU 與 Three 請求，用正式取貨、答題、四波排程、妖刀命中及破曉結算驗到 `won`。該項固定測試快轉出王時間並設殘血解盾，學生存檔哨兵保留。[檔案清冊](../scratch/hd2d-v04r/file-inventory.json) · [切換與故障回退](../scratch/hd2d-v04r/verify-lifecycle.json) · [純 Canvas 受控結算](../scratch/hd2d-v04r/verify-canvas-finish.json) · [本機還原點](../scratch/hd2d-v04r-checkpoints/)

**完整自然跑關。** Chrome 使用真正鍵盤事件、正式時鐘、正式題目與卡池。純 Canvas 在 8849 封鎖 Three 模組及 WebGL／WebGPU，種子 2501、既有 A6 `v1-range` 策略送達 14 單、擊倒四名正式 Boss，996.9 遊戲秒後走到 `won`。共 62,886 個 Canvas 幀、WebGL 請求 0、Three 載入 0，學生存檔保留。較早的 V1 配裝在 707.2 秒燈油耗盡。V0.4R 種子 20261206 的妖毬 Lv3 局送達 12 單、擊倒兩王，673.0 秒燈油耗盡，42,130 個世界幀，技能回退 0。共用地圖後另一局種子 2501 送達 12 單、擊倒一王，676.0 秒燈油耗盡。該局得到紫藤毒香後沿用現有 Canvas 退路，17,822 個 V0.4R 幀、24,570 個 Canvas 幀。三局皆無執行錯誤。兩種配裝的後端覆蓋率與勝負分列。[純 Canvas 自然通關](../scratch/hd2d-v04r/canvas-range.json) · [結算畫面](../scratch/hd2d-v04r/canvas-range-end.png) · [妖毬局](../scratch/hd2d-v04r/ag-live.json) · [紫藤毒香局](../scratch/hd2d-v04r/floor-live.json)

另外用 60 Hz 固定時鐘逐幀繪製、只送按鍵的純 Canvas 跑關，種子 1202 送達 19 單、擊倒三王，600.7 秒落敗。現行回歸 1,743 通過、0 失敗、1 個既有 TODO；四項世界契約測試通過。8855 的桌機與同區網 Chrome 觸控模擬均實際切換過固定場景及 Canvas；仍需真機驗收。[固定時鐘鍵盤局](../scratch/hd2d-v04r/verify-canvas-keyboard.json) · [現行回歸](../scratch/hd2d-v04r/current-handoff.log) · [玩家入口操作](../scratch/hd2d-v04r/lab-entries.json)

### 桌機效能

Windows Chrome 158、RTX 4090／ANGLE D3D11、1440×900、DPR 1。以下幀時間取瀏覽器 rAF，1% low 使用最慢 1% 幀平均毫秒數的倒數。受控效能測試在自然跑關及其他瀏覽器檢查結束後依序執行。兩場自然跑關的部分期間同機另有 Canvas 或固定場景測試，其尖峰無法全部歸因於渲染器。

| V0.4R 場景 | 平均 FPS | 1% low FPS | P99 ms | 最長 ms |
| --- | ---: | ---: | ---: | ---: |
| 第一次直接進關後 2.2 秒 | 55.0 | 9.2 | 16.8 | 200.1 |
| 同次進關 5.5 秒以後 | 60.0 | 59.5 | 16.8 | 16.8 |
| 首次妖毬 Lv1 發射前 100 ms 至後 950 ms | 56.2 | 15.0 | 66.7 | 66.7 |
| 固定 150 敵＋512 玉，鏡頭平移，三輪 | 60.0 | 58.6～59.5 | 16.8 | 17.6 |
| 固定 500 敵＋512 玉，鏡頭平移，三輪 | 60.0 | 59.4～59.5 | 16.8 | 16.9 |
| 正式更新、移動及選卡，同狀態三輪 | 58.4～58.5 | 17.1～18.5 | 33.3～33.4 | 83.3 |
| 妖毬自然局，41,350 個 play 間隔 | 59.7 | 38.9 | 16.8 | 450.0 |
| 紫藤毒香混合局，含 Canvas 回退 | 59.7 | 38.8 | 16.8 | 216.6 |

固定負載每輪 240 幀、凍結模擬並平移鏡頭，V0.4R 各輪均 240 個 GPU 世界幀。500 敵組世界繪製 CPU 中位數 2.2 ms，Canvas 對照 5.9～6.0 ms。正式更新組則從 149 敵打至 78 敵，同步選卡後進入封印釘 Canvas 退路；各輪記錄 223 個世界幀、202 個 Canvas 幀（含預備幀），起訖狀態 hash 跨三版一致。相較接手前的 33.3～33.4 ms，此組 P99 持平。首次發射視窗包含相關素材載入與同幀工作，不能視為單一技能函式耗時。自然妖毬局的第一刀與第一次雷擊視窗最長各 66.6 與 100.1 ms，GPU 計時緩衝保留 3,000 筆有效樣本，disjoint 0。最長幀、動態 P99 與長局 1% low 仍有缺口。真 iPad 的 45 FPS 下限及玩家目測待驗。[冷啟動與動態對照](../scratch/hd2d-v04r/verify-timing.json) · [固定負載與首次妖毬](../scratch/hd2d-v04r/verify-fixed-timing.json) · [妖毬局逐窗](../scratch/hd2d-v04r/performance-receipt-ag-live.json) · [混合局逐窗](../scratch/hd2d-v04r/performance-receipt-floor-live.json)

### 重跑

自然跑關的收據保留當時的 `world pass pending` 累計。交付版診斷會附技能 ID，並在擴充技能第一次正式 cue 記錄事件。封印釘回退及妖毬首次發射另有針對性測試。可用 `remove-v04r-server.patch` 在接手基線移除 8855 入口；副本實套後與原 A2 伺服器逐位元一致（換行正規化）。[回退收據](../scratch/hd2d-v04r/verify-lifecycle.json) · [移除演練](../scratch/hd2d-v04r/rollback-check.json)

1. 專案根執行 `node scratch/hd2d-v04r/build-textures.cjs` 可重建三份 DEV 玩家圖集。
2. 設定 `$env:YOKAI_PREVIEW_PORT='8855'`、`$env:YOKAI_PREVIEW_HOST='0.0.0.0'`、`$env:YOKAI_PREVIEW_HD2D='v04r'`，執行 `node tools/serve-tilt.cjs`。8855 首頁導向精確 DEV 入口。8851–8854 保留各自入口。
3. 執行 `node --test scratch/hd2d-v04r/contract.test.mjs`、`node scratch/hd2d-v04r/verify.cjs visuals`、`node scratch/hd2d-v04r/verify.cjs lifecycle`。設 `$env:V04R_HEADED='1'` 後執行 `node scratch/hd2d-v04r/verify.cjs timing`。實時鍵盤策略跑關使用 `node scratch/hd2d-v04r/live.cjs`。原圖與 JSON 保存在本機 `scratch/hd2d-v04r/`。
4. `node scratch/hd2d-v04r/verify.cjs p0` 比較左右受光與綜合狀態；`node scratch/hd2d-v04r/verify-player.cjs` 對照角色、妖毬、貨物與地墊，附加 `--original` 可重播修前繪法。純 Canvas 結算用 `verify.cjs canvas-finish`。固定 150 或 500 敵＋512 玉的正式瀏覽器平移測試用 `V04R_HEADED=1` 執行 `verify.cjs fixed-timing`。獨立執行兩種效能測試，排除測試間爭用 GPU。
5. 純 Canvas 自然通關收據使用 `live.cjs`，其環境為 `V04R_LIVE_BACKEND=canvas`、`V04R_LIVE_SEED=2501`、`V04R_LIVE_POLICY=v1-range`、`V04R_LIVE_SECONDS=1400`。使用新的 `V04R_LIVE_PREFIX` 可保留既有收據。正式 AI 移動對位使用 `verify.cjs boss-motion`。

## V0.4／A2 夜行町正式狀態接入｜2026-12-07

**獨立 DEV，待玩家驗收。** [桌機 8854](http://127.0.0.1:8854/) · [iPad 同區網 8854](http://192.168.50.107:8854/)。點「開發選關 → 第 1 關夜行町 → 直接進關」，右上「HD-2D V0.4・開發比較」可在同局切換 Three.js／Canvas、調整四級霧氣、顯示碰撞輪廓與下載診斷。霧氣預設淡。正式發布基準 `352ef7c`，C4 雨夜港町暫停。

| 階段 | 實作 |
| --- | --- |
| A2-A 場景 | 正式夜行町 `WORLD_STATE` 提供區塊、建物、植栽、燈與碰撞。沿用正式地形快取，僅在快取重畫時重新上傳；地面取樣及角色沿用相同正式鏡頭與 tilt 0.60。夜行町是串流區塊，實測 25 塊、每塊 900×720，這關正式 `runBounds` 為空，沒有額外畫出有限地圖。碰撞診斷讀取實際矩形。 |
| A2-B 角色 | 採用正式繪圖路徑當幀所選的玩家、敵人及 Boss 原畫、圖格、變換、透明度、受擊遮罩、尺度與腳底順序。使用 V0.3 的 InstancedMesh／動態緩衝，最多 12 張原圖一組並保持提交順序，接地陰影使用共用圖磚。WASD、觸控、手把、衝刺、生成、追擊、受傷與死亡均由正式程式處理。 |
| A2-C 靈玉與配送 | 正式 `gems` 狀態由既有掉落、吸附、拾取、升級處理，GPU 批次讀取兩種既有靈玉圖磚。取貨、貨箱、目標、作答結界與選項沿用現有 Canvas 路徑，HUD、油量、經驗與選卡維持同一套介面。 |
| A2-D 切換 | `game.js` 仍執行唯一的遊戲更新與畫面排程。切換只改繪製去向。Three.js 模式把支援的世界貼圖提交給 GPU，Canvas 繪製 HUD、題目與保留特效。Canvas 模式停送 GPU 幀，約 4 秒後釋放 WebGL 資源。WebGL 失效可在同一局回到 Canvas。 |

唯讀快照位於正式繪圖與 Three.js 之間。快照以可重用 typed arrays 儲存像素仿射變換、原圖 UV、alpha、地形版本與圖層順序。Three.js 讀取的是圖像及繪圖數值，遊戲實體留在正式閉包。鏡頭與碰撞資料由正式世界提供。夜行町的分區標記與學習文字仍走原版路徑。Three.js 資源 ID、DEV 鏡頭震動與殘影使用獨立視覺 RNG，存檔鍵為 `yokai-hd2d-a2-v1`。8854 限 loopback／私有 IPv4 與精確 DEV 標記，啟用同一套正式玩法、掉落和技能池。一般正式入口仍使用 Canvas，V0.4 啟動腳本由預覽伺服器明確注入。

### 留待後續驗收或 V0.5

- 十三招的貼地陣、光暈、拖尾、飛行圖層、伴靈、前景粒子，以及大妖鬼的完整預警、光環、衝撞／落地、破防／恢復及其前後景合成，仍由現有 Canvas 路徑繪製。V0.4 捕捉可用的正式 Boss 本體與圖格。技能和 Boss 數值／行為照正式遊戲。
- 配送結界、貨箱、文字、夜色光罩與不支援的特殊混色／濾鏡繼續在舊繪製層。混合合成下，未轉譯的貼地特效或濾鏡畫面可能顯示在 GPU 角色前面，與原版遮蔽有差異。選擇 Canvas 可核對原版順序。
- V0.4 場景沿用正式立面原畫投影。V0.3 的側視定格與浮雕實驗保留在 8853，尚未接入正式地圖的三維建築與光影。
- iPad Air M4 Safari 的完整正式戰鬥、真手把、完整自然長局及實體裝置資源上限待驗。既有目標為長局至少 45 FPS、理想 55–60 FPS。

### Windows Chrome／RTX 4090 驗證

Chrome 158、1440×900、DPR 1、種子 20261206。每個短測先預熱 2.4 秒，再讀 4.5 秒真實 rAF。前者由正式排程自然生成，後者從正式生成與掉落函式布置 180 敵與 512 玉，使用正式妖刀、追擊、傷亡與拾取更新。壓測固定玩家免傷以量同一帶的主場景，實際量測區間兩條路徑都是 149→144 敵、512 玉。四窗皆全程在實際戰鬥更新，選卡暫停的早期量測已剔除。

| 場景 | 路徑 | 平均 FPS | 1% low | P95／P99 ms | 更新 P50 ms | 快照 P50 ms | 批次準備／提交 P50 ms | 世界繪製 P50 ms | GPU calls／實例 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 排程 8→11 敵 | Canvas | 60.0 | 59.2 | 16.8／16.8 | 0.1 | — | — | 0.6 | — |
| 排程 8→11 敵 | Three.js | 60.0 | 59.5 | 16.8／16.8 | 0.1 | 0.0 | 0.0／0.1 | 0.6 | 1／30 |
| 149→144 敵＋512 玉 | Canvas | 59.1 | 25.7 | 16.8／17.1 | 0.5 | — | — | 4.1 | — |
| 149→144 敵＋512 玉 | Three.js | 59.3 | 29.8 | 16.8／16.9 | 0.5 | 0.2 | 0.1／0.1 | 1.5 | 2／1,171 |

快照成本每八幀抽一次素材指令打包，批次準備與提交以 CPU 牆鐘計。整段世界繪製另含正式投影、排序、保留的場景特效與光罩。Three.js 壓測結束幀的 1,171 個實例包含 144 張敵圖與 868 筆靈玉本體／影子。該幀更新實例資料約 105 KiB，Texture 底層原始 RGBA 估計約 47.8 MiB，瀏覽器 GPU 駐留量未取得。短測平均接近 60 Hz，壓測 1% low 仍有明顯慢幀。

連續 60 秒壓測以四個 15 秒視窗記錄，平均 59.8–60.0 FPS，1% low 44.5–59.2，512 玉全程保留，尾幀敵人數 40／24／26／24。WebGL 紋理數尾幀皆 22，沒有自發 context loss。另強制 WebGL context loss 一次，證實在事件期間遊戲狀態相同，Canvas 續跑，重選 Three.js 可建立新 context。切回 Canvas 後驗證 GPU 畫布移除及累計兩次資源釋放。

同種子與輸入下，全 Canvas、全 Three.js、Canvas→Three.js→Canvas 的三個檢查點逐項相同。正式戰鬥時鐘到 5.1 秒，三路均為 Lv2、燈油 57.807、RNG 5,549 次。各路正式繪圖 331 幀的 gameplay RNG 增量均為零。另跑正式取貨、結界、答題及配送成功，寫入 A2 journal，預植學生存檔完全一致。模擬觸控和手把分別讓玩家右移約 49.3 與 55.2 世界單位。兩種渲染畫面均有傷害數字、靈玉及原圖場景。這組截圖含 A2 霧與合成差異，未宣稱逐像素一致。 [行為收據](../scratch/hd2d-lab/a2-check.json) · [效能／資源收據](../scratch/hd2d-lab/a2-performance.json)

正式首波 Boss 通過排程生成與本體取圖快測。普通入口 8849 由主選單走旅路進夜行町，確認未載入 A2 且 Canvas 保持不透明。8851–8854 路由皆回應，8853 舊偏好的紙紋欄位遷移已驗，保留霧量及獨立歷史版。完整 `npm test` 為 **1,743 PASS／0 FAIL／1 既有 TODO**。早期畫面驗證曾因原 Canvas 不透明而遮住 GPU 世界，已在 A2 專用透明 Canvas 路徑修復。早期壓測曾停在升級選單，已改用分散位置與實際戰鬥幀驗證。 [相容收據](../scratch/hd2d-lab/a2-entry-compat.json) · [完整回歸](../scratch/hd2d-lab/a2-current.log)

### 重現

1. 專案根 PowerShell 設定 `$env:YOKAI_PREVIEW_PORT='8854'`、`$env:YOKAI_PREVIEW_HOST='0.0.0.0'`、`$env:YOKAI_PREVIEW_HD2D='1'` 後執行 `node tools/serve-tilt.cjs`。8851／8852 仍用原伺服器，8853 已有現役與和紙歷史路徑。
2. `node scratch/hd2d-lab/a2-check.cjs` 跑正式入口、固定時鐘、配送、存檔、輸入及畫面。 `node scratch/hd2d-lab/a2-performance.cjs` 另用瀏覽器的真實 rAF 間隔量兩組負載及持續運行。 `HD2D_A2_URL` 可換到 loopback。測試期間請保留前景、同一尺寸與畫質。

## V0.3／E1 GPU 渲染結案｜2026-12-06

**玩家結案。** iPad Air M4 Safari 實機最高畫質回報無掉幀。100／200／300 敵＋0 玉，及 200／300／500 敵＋512 玉，六組均回報 60 FPS。遮蔽與墨線、靈玉散落／吸附、紙紋可辨識、淡霧／關閉、左右 6° 和 Boss／技能流暢度全部通過。正式遊戲長局另待 V0.4 驗證。

**美術決議。** 玩家移動時感到螢幕紙紋與世界分離，定案取消螢幕空間和紙覆蓋與設定。保留原畫、地板中的和紙質感。8853 保留霧氣四級及淡霧預設，[和紙歷史版](http://127.0.0.1:8853/history/washi) 保留舊畫面。以下 V0.3 測試為取消覆層之前的歷史收據。

**各代獨立入口。** [桌機 8853](http://127.0.0.1:8853/) · [iPad 同區網 8853](http://192.168.50.107:8853/) · [V0.1](http://127.0.0.1:8851/) · [V0.2](http://127.0.0.1:8852/)。V0.3 原驗收時，V0.1／V0.2 六個入口、程式與伺服器檔案的 SHA-256 檢查一致。正式基準 `352ef7c`，C4 雨夜港町暫停。

### E1 渲染路徑

| 項目 | 實作與比較 |
| --- | --- |
| 敵人 | 預設以 InstancedMesh 連續批次繪製原畫。CPU 每幀先剔除視錐外實例，按腳點世界深度排序。同一整數深度用相機深度穩定排序，遇玩家、Boss 或其他透明道具切成相鄰批次，讓透明混色可穿插。建築浮雕沿用深度測試。共用幾何與 Lambert／Basic 材質，保留 V0.2 的 alpha 門檻、深度測試及半透明，實例傳入位置、尺寸、朝向和動畫幀。雙面單趟只用在同平面的敵人批次。 |
| 敵人取樣 | 預設「原圖」在同一材質中選取六張來源紋理，保留每張圖本來的 mip 和插值，UV 翻面維持 billboard 法線。另提供 1,536×1,024 圖集候選（每格 16 px 邊緣延伸），取樣範圍可換。首輪圖集測得 3.23–3.49% 像素的任一 RGB 通道差超過 8／255，主要沿敵人墨線及柔邊，採原圖批次後五個定格場景的最重一幀降至 0.00104%。 |
| 陰影 | V0.2 普通敵人已有軟邊接地貼圖，V0.3 合併為單一材質、紋理與 InstancedMesh，保留每隻腳下的寬度、扁率及透明度。可單切逐物件接地影，另用「接地＋即時投影」量方向光 shadow map 的增量。玩家、Boss、地面、建築與其他物件的陰影維持 Lab 原路徑。 |
| 靈玉 | 0／128／256／512 顆共用材質與幾何。由正式 Canvas 靈玉畫法烘焙青色切面、墨邊、金環與青光；由固定種子生成位置、大小及浮動相位，按鈕重放散落與吸附。靈玉在地面與人物之間的獨立繪製層，沒有逐顆光源，沒有拾取判定或經驗值。 |
| 對照方式 | 集中入口的「V0.2 逐物件」保留逐 mesh、逐敵材質與透明雙趟，與 V0.3 使用相同動畫、場景、靈玉資料和共用幾何。三個批次開關可獨立切換，不會重建場景時鐘。8852 是原樣 V0.2，沒有新增的靈玉壓力場。牆鐘提交、批次寫入、顯示幀時間與 GPU timer 分開記錄。 |

實例緩衝使用可重用的 typed arrays，只標記當幀有效區段。JSON 中的 `instanceUpdateBytes` 是各區段理論傳輸大小，首次建立緩衝可能上傳完整容量。透明序維持 V0.2 腳點語意。新靈玉是單一地面繪製層，吸附段仍低於角色圖層。 [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [BufferAttribute 更新範圍](https://threejs.org/docs/pages/BufferAttribute.html)

### Windows Chrome 158 實測

V0.2 原入口先量 1.2 秒預熱及 2.4 秒提交抽樣，1440×735、DPR 1。50／100／200／300／500 敵人依序為 176／302／557／806／1,295 calls，CPU 提交中位數 1.2／1.8／3.4／4.9／8.5 ms。隨敵人數增加，逐物件角色、貼圖陰影和雙面透明的提交成本一起上升。原入口沒有靈玉，畫質／霧設定及畫布尺寸與下一組矩陣不同。

V0.3 矩陣用同一台 Windows／RTX 4090、Chrome 158 headless（ANGLE D3D11），1440×900 視口，實際畫布 1440×739，DPR 1。種子 20261206，C、淡霧、細緻和紙、Medium、接地陰影、原圖取樣。每組預熱 1 秒，Boss 4.35 秒；量 120 個畫面間隔，合成動畫固定每步 1/60 秒，同一組交替先量原路徑或批次。統計以三角形及 draw calls 的樣本中位數計，包含 shadow map 與主繪製。1% low 以最慢 1% 幀時間的平均換算。GPU 時間為查詢非同步樣本的中位數，每約 12 幀一筆，適用於同場景比較。

| 敵人 | 0 玉 calls | 128 玉 calls | 256 玉 calls | 512 玉 calls |
|---:|---:|---:|---:|---:|
| 50 | 179 → 68 | 296 → 69 | 408 → 69 | 627 → 69 |
| 100 | 308 → 68 | 425 → 69 | 538 → 69 | 757 → 69 |
| 200 | 565 → 68 | 682 → 69 | 794 → 69 | 1,013 → 69 |
| 300 | 822 → 69 | 939 → 70 | 1,051 → 70 | 1,270 → 70 |
| 500 | 1,308 → 69 | 1,425 → 70 | 1,538 → 70 | 1,756 → 70 |

| 敵人＋靈玉／演出 | Calls 降幅 | 平均 FPS | 1% low FPS | P95／P99 ms 原 → 新 | CPU 提交 P50 ms | GPU P50 ms |
|---|---:|---:|---:|---:|---:|---:|
| 200＋512 | 93.2% | 60.0 → 60.0 | 59.5 → 59.5 | 16.8／16.8 → 16.8／16.8 | 3.6 → 0.4 | 2.15 → 1.98 |
| 300＋512 | 94.5% | 60.0 → 60.0 | 59.5 → 59.5 | 16.8／16.8 → 16.7／16.8 | 5.5 → 0.4 | 4.49 → 2.01 |
| 500＋512 | 96.0% | 60.0 → 60.0 | 59.5 → 59.5 | 16.8／16.8 → 16.8／16.8 | 9.0 → 0.4 | 8.38 → 1.90 |
| 300＋512／Boss 砸地 | 94.5% | 60.0 → 60.0 | 59.5 → 59.5 | 16.8／16.8 → 16.7／16.8 | 5.5 → 0.4 | 4.27 → 1.85 |
| 300＋512／妖刀 | 94.5% | 60.0 → 60.0 | 59.5 → 59.5 | 16.7／16.8 → 16.8／16.8 | 5.5 → 0.4 | 4.05 → 1.98 |
| 300＋512／風穴 | 94.0% | 60.0 → 60.0 | 59.5 → 59.5 | 16.8／16.8 → 16.7／16.8 | 5.4 → 0.4 | 4.54 → 2.52 |
| 300＋512／妖毬 | 94.0% | 60.0 → 60.0 | 59.5 → 57.8 | 16.8／16.8 → 16.7／16.9 | 5.5 → 0.4 | 5.13 → 2.16 |

桌機平均接近 60 Hz 的更新上限，主要可見收益在渲染提交和高負載 GPU 時間。測得的畫面延遲、GPU 計時與 iPad Safari 的實機 FPS 是不同資料。

在 300 敵＋512 玉場景，逐物件為 1,270 calls。只開敵人批次為 767，只開影子批次為 1,019，只開靈玉批次為 823，全開為 70。單項測試重跑時固定接地模式，收據記錄生效設定。300 敵＋0 玉且逐物件時，原接地影與加開即時投影為 822 → 1,079 calls，CPU 提交中位數 5.5 → 5.8 ms。GPU 中位數同為約 4.8 ms。Lab 預設採接地影，保留角色腳下的影子並省去普通敵人的方向光重畫。

| 512 玉巡場 | 三角形原 → 新 | 結束幀實例（敵／影／玉） | 上傳中位數 | 批次整理與寫入 CPU P50 | 已上傳紋理原 → 新 |
|---|---:|---:|---:|---:|---:|
| 200 敵 | 2,374 → 2,034 | 169／169／448 | 51.8 KiB | 0.1 ms | 19 → 19 |
| 300 敵 | 2,888 → 2,374 | 255／253／448 | 63.8 KiB | 0.1 ms | 19 → 19 |
| 500 敵 | 3,860 → 3,018 | 417／412／448 | 86.5 KiB | 0.2 ms | 19 → 19 |

冷開三次均繪出場景，停用 HTTP 快取。從導覽到自動化觀測成功為 508／202／201 ms，從 Lab 模組開始到首幀提交結束為 441／137／135 ms。記憶體收據含 WebGL 紋理與幾何計數、實例配置與更新 bytes，以及 CDP 的 JS used heap。A/B 同頁累積載入部分紋理，JS heap 快照受回收週期影響，GPU 實際駐留用量未取得。 [WebGL 記憶體量測限制](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)

500 敵＋512 玉及循環 Boss 演出，預熱 3 秒後連跑六窗共約 180.1 秒。每窗平均約 60 FPS，1% low 為 58.6–59.4 FPS，P95／P99 均 16.8 ms，自發 WebGL context loss 0。六窗紋理數維持 39，實例陣列配置維持 504,768 bytes。另以 WebGL 擴充模擬一次 context loss，切入 Canvas 備援並成功回到 WebGL。20 分鐘持久測試及 iPad Safari V0.3 效能未驗證。

### C3 霧氣與紙紋歷史候選

- 霧氣四級為關閉、淡（預設）、標準、濃，沿用世界座標層霧和玩家／Boss 減霧。Low 仍使用兩層，Medium／High 三層。畫質與 A/B/C 切換後保留霧氣選值。
- 紙紋為關閉、細緻和紙、明顯和紙。使用內建 ImageGen 生成平光俯視、自然楮纖維與不規則紙漿的和紙掃描候選，縮至 1,024² 後灰階置中編碼。兩檔共用 `scratch/hd2d-lab/washi-v03.webp`，以不同透明度覆於場景，控制項與診斷文字在紋理層外。遊戲內日語題目仍需在正式 UI 接入階段實測。完整生圖提示見本節末尾。
- Lab 以 `yokai-hd2d-v03-prefs` 保存 `fog` 與 `paper`。儲存被瀏覽器拒絕時仍可使用當頁設定。未來正式設定頁可沿用枚舉 `off/light/standard/dense` 和 `off/fine/strong`，只在缺值時用 `light/fine`，將明確選值交給渲染偏好，紙紋合成在 HUD 和日語題目之前。正式 Canvas 路徑需先作同場像素與效能對照，再決定接線。

### B3 建築側視角

原圖內已有屋頂後退、前屋簷和一側牆面的透視。現有網格以圖像橫向及屋頂／屋簷／牆面分帶配置實體深度，並按 `Yscreen = 0.80Y − 0.60Z` 回算高度，地面腳點仍錨定在零高。V0.3 正面採與 V0.2 相同網格，固定鏡頭逐像素相同。左右 6° 候選將原浮雕 Z 振幅改用 56%，同步回算 Y，縮短原圖側帶被拉開的距離。左右 15° 用 30% 並標為診斷，仍可能看出單張透視原畫的壓扁與切面。保留同角度 V0.2 浮雕及平面比較，正式 tilt 始終 0.60。

左右 6° 是目前可試的提案，需玩家核准。完整轉視需每棟建物同尺寸光向的正面、左側、右側與背面原畫，及分層屋頂前／後坡、簷底與側牆，另附門窗、招牌方向、接地錨點、屋脊高度和遮蔽遮罩。現有素材只有繪入單張原畫的部分方向資訊。正面和左右截圖保留在 `scratch/hd2d-lab/e1-arch-*.png`。

### 重現與收據

1. 專案根 PowerShell 執行 `node scratch/hd2d-lab/server-b3.cjs`。預設 8853，可用 `HD2D_PORT` 單次覆蓋。原 8851、8852 沿用各自伺服器。
2. 桌機點 [V0.3](http://127.0.0.1:8853/)，iPad 同一 Wi-Fi 點 [區網入口](http://192.168.50.107:8853/)。相同畫質及場景先測 200、300 敵人＋0 靈玉，接著 512 靈玉，切逐物件／批次。各次切換後等穩定，再下載診斷 JSON。記錄 iPadOS、瀏覽器、畫質、DPR、量測時長，目標為 200 敵穩定 55–60 FPS、300 敵至少 45 FPS。
3. `node scratch/hd2d-lab/e1-baseline.cjs` 量 8852 原版。`e1-smoke.cjs`、`e1-visual.cjs` 和 `e1-bench.cjs --soak` 重現保留紙紋時的歷史收據，預設進 8853 的 `/history/washi`。
4. 收據存於 `scratch/hd2d-lab/` 的 `e1-baseline.json`、`e1-matrix.json`、`e1-smoke.json`、`e1-visual.json`。實驗程式及收據沿用既有 Git 忽略的 Lab 目錄。

最終 smoke 與視覺測試從 Windows 區網入口通過。Chrome 模擬觸控、1194×834 CSS viewport 時，三畫質依序得到 DPR 1／1.5／2 及霧層 2／3／3。早期 smoke 在重繪前讀到上一幀的霧層數，改為等待重繪後通過。512 顆靈玉可散到定點、吸附完畢歸零，場景重置可回到 512。JSON 下載、偏好重新整理、正面建築及 WebGL 復原均已檢查。

和紙生圖提示

> Generate a single square 1024x1024 seamless tileable material scan, an authentic hand-made Japanese kozo washi paper texture for a game compositing overlay. Orthographic directly top-down, lighting absolutely flat. Pale neutral warm off-white, finely dispersed short mulberry fibers that vary independently in angle, tiny strands occasionally crossing, tiny natural pulp flecks, fine uneven pulp clouding with very subdued variations, no big obvious lines, no visible repeated marks, no vignette, shadow, fold, illustration, text, border, subject, crease or book. Full bleed. Natural scanned paper, neutral enough for a soft light blend over painted dark ukiyo-e ground. The sheet must look quietly textured at half resolution.

## V0.2 B2／C2 候選｜2026-12-06

- V0.1 桌機 5/5 美術驗收通過；B/C 均獲認可，C 霧氣較具空間感。V0.2 入口 http://127.0.0.1:8852/，保留 8851 比較；同區網 iPad http://192.168.50.107:8852/。
- 3 棟原畫浮雕網格，各 42 頂點，深度約 164–211 世界單位，可切回平面。三層世界座標霧、三段濃度、角色／Boss 局部減霧、左右 15° 檢視，Low 兩層；不替換原畫及正式 runtime。並非完整封閉式 3D 建築，尚未實作景深。
- Chrome smoke 通過：C 浮雕層霧 52.5 FPS／78 calls、C 平面原霧 60／84、B 浮雕層霧 60／78、C 無霧 57.2／77、C 側視濃霧 60／77；100 敵短測 60 FPS／306 calls。WASD、Canvas 切換與平板尺寸 Low 兩層皆核對，無瀏覽器錯誤。短測不可推論真實 iPad 或正式戰鬥效能。
- V0.2 建築立體感、分層墨霧、濃霧下戰鬥辨識度、整體水墨光影及 iPad Safari 流暢度通過，左右側視角需修改。玩家偏好淡霧，現有紙紋開關差異不明顯。

- iPad Air M4 Safari 實機回饋：200 敵約 52 FPS，300 敵約 35 FPS。畫質、DPR、量測時長未完整記錄。

日期：2026-12-06。正式發布基準：352ef7c950e7edcd76c71cc676539cac11271ac2。狀態：V0.1 玩家桌機五項美術及演出 5/5 通過；B/C 均獲認可，C 霧氣更有立體感。V0.2 的 iPad 實機回饋如上，正式玩法適配未開始。

## 1. 正式版與隔離邊界

- C3-B6 正式提交與 GitHub Pages 建置成功，正式入口 https://yorkwahaha.github.io/yokai-delivery/ 已確認 HTTP 200，包含新 Build 及音效門禁修正。完整現行回歸 1,741 PASS / 0 FAIL / 1 既有 TODO；修正後聚焦 41/41。核准素材與清冊檢查通過。尚待實體 iPad、手把及完整自然跑關。
- C4 雨夜港町暫停。
- 原型位於 Git 忽略的 scratch/hd2d-lab/，不修改正式 runtime、根 package.json、學生存檔或正式素材。原型未部署。
- 本機：http://127.0.0.1:8851/；同區網：http://192.168.50.107:8851/（Windows 防火牆與 iPad 實際連線待驗證）。8850 已占用，因此改用 8851，未停止原服務。
- 重啟：專案根 PowerShell 執行 `$env:HD2D_PORT='8851'; node scratch/hd2d-lab/server.cjs`。

## 2. 架構與投影

原 renderer 的 VIEWPORT.projectPoint 使用 k=0.60 的地面 Y 壓縮、獨立 worldZoom 與 camera offset，玩家與敵人的 upright sprite 又有各自腳點、姿勢、遮蔽與補償。正式引擎的動畫、更新、碰撞與繪製仍耦合，首輪不強行拆分。

Three.js npm 穩定版查詢為 0.187.0，鎖在原型自己的 package-lock.json。採 WebGLRenderer、OrthographicCamera；地面 X/Z，垂直 Y。攝影機仰俯角 asin(0.60)=36.8698976°，地面投影與原 k=0.60 一致，billboard 使用攝影機朝向與腳點位移。原型自己的攝影機平滑追蹤、代理碰撞及 Canvas 同場景參考，不等於正式世界、zoom 或 gameplay snapshot。沒有接觸 localStorage。

參考：[WebGLRenderer 官方文件](https://threejs.org/docs/pages/WebGLRenderer)、[WebGL 2 iOS 實作資訊](https://wikis.khronos.org/webgl/Implementations/SafariiOS)。iPad 真實 GPU、Safari 版本、context loss 仍須實機測試。

## 3. 素材及空間

沿用 19 個公開圖檔：夜行町石板地面、商店、稻荷社、櫻樹、鳥居、石燈籠、封印石柱；玩家 idle/walk/dash；大妖鬼 idle 與 motion atlas；鬼火及跑怪；大妖鬼 impact、妖刀、風穴、妖毬 raster。素材 URL 明列於 lab.mjs。新圖、正式資源覆寫均為零。腳點與尺寸是原型近似，尚未逐幀對齊正式 renderer。

地面使用真正 X/Z 平面，場景物件與人物是有空間位置及高度的 raster billboard；建築低底座屬可逆代理幾何，不是完成的 3D 建築。前後遮蔽以深度測試及 z 排序初版；代理碰撞不是真實地圖碰撞。建築原圖本身有透視，仍保留整張，缺正面、側面、屋頂等可重組正式美術。未宣稱全地圖已移植。

## 4. 美術及演出

A 忠實原畫（無光照、霧、陰影）；B 暖點光、冷環境光、接地／方向性陰影、薄霧；C 加強光影及空氣感、紙紋候選。光影、霧、陰影、紙紋可獨立調整；Low/Medium/High 為 DPR 上限 1/1.5/2 的原型畫質設定。未做景深與高成本後處理。Canvas 參考使用同位置、相同場景素材與排序，但不實作 Three.js 光影或霧，屬基礎對照；不是正式 Canvas renderer 的效能比較。

WASD、空白衝刺、觸控方向鍵；玩家姿勢、Boss atlas 跳躍及砸地、妖刀/風穴/妖毬獨立演出。所有展示是合成視覺場景，不執行 Boss AI、血量、傷害、正式技能判定、配送或題目，不可視為 C3 行為移植。尚缺完整技能與 Boss 演出、妖毬殘影、四技能同時運行及靈玉 instancing。

## 5. 短測及收據

Chrome 158 headless / Windows，1440×900 視口（渲染區 1440×735），DPR 1。首次驗證：全部指定資產成功載入、畫面三種預設/Canvas 切換、WASD 向右移動約 95.8 世界單位、Boss 展示、844×390 橫向 viewport。無 pageerror 或 HTTP 資源失敗。第二次短測含底座修整、敵人計數切換、妖刀/風穴/妖毬切換，全部無 pageerror，context loss=0。每組約 1.2 秒，不是 20 分鐘持久測試。

| 敵人 | FPS | P95 ms | P99 ms | Draw calls |
|---:|---:|---:|---:|---:|
| 50 | 60.0 | 16.8 | 16.8 | 185 |
| 100 | 60.0 | 16.8 | 16.8 | 316 |
| 200 | 60.0 | 16.8 | 16.8 | 572 |
| 300 | 59.2 | 16.8 | 33.3 | 829 |
| 500 | 58.4 | 16.8 | 50.1 | 1316 |

收據：scratch/hd2d-lab/short-test.json。截圖：scratch/hd2d-lab/three-b.png（底座修整後）、canvas.png 與 three-c-boss.png（首次短測）。非完全同一幀、非嚴謹畫面或效能 A/B，後續應固定時間及攝影機狀態再截圖。未實測 Safari/實體 iPad、20 分鐘長局、GPU 記憶體、載入時間、四技能同時與 512 靈玉。原型診斷 JSON 含目前幀樣本 FPS、1% low、P95/P99、calls、triangles、texture count、DPR、context loss；沒有可靠的 GPU 記憶體數值。

既有 Canvas 2D iPad 基準（docs/IPAD_PERFORMANCE_OPTIMIZATION_PHASES.md）：雨港完整自然局最低目視約 46–47 FPS、後期平均 51 FPS 以上、512 靈玉約 54–55 FPS，無背景消失。與本次合成渲染短測不可直接比較。

## 6. 下一輪驗收

第一優先：玩家評價 A/B/C 美術、水墨質感、光照與遮蔽。確認 B 或 C 的方向後，拆分屋頂/側面素材，建立有高度的少量正式場景物件；在不更動 gameplay 的前提下以唯讀 snapshot 適配實際世界座標、攝影機、動畫 frame 與事件。正式 Canvas 繼續保留。對照相同種子/物件數/實際 framebuffer、固定攝影機及時間；增加透明批次、texture atlas、靈玉 instancing、視錐剔除、陰影品質與更新頻率，再做 20 分鐘持久與真 iPad Safari。

全面移植：潛力最高，耦合、素材、透明排序與行動效能風險最高，現階段不可承諾。局部導入：優先推薦，以獨立 DEV 逐步接入現有唯讀狀態，可逆並保護學習規則。維持現況：保有已驗收遊戲與學生存檔，若 iPad 效能或風格不成立則仍可用。未經玩家核准，不替換正式 renderer 或發布原型。

<a id="v04r1-retired-handoff"></a>

### V0.4R.1 歷史交接摘要（已退役，非現行指令）

兩王本體改用原圖正式格，兩王各 900 幀 AI 軌跡、13 招 Lv1/Lv5 共 26 組實際 GPU 像素、四組混裝共 600 幀 GPU 世界繪製通過；當時現行回歸 1,743 PASS／0 FAIL／1 TODO，世界契約 4/4。以下清冊保留 R1 的實作分類供後續研究，現行行為以 Final.1 及實際程式為準。舊交接中的待驗收、啟動順序、還原包和工作樹數量已失效；舊截圖多已退休。現行入口 8855、overlay、最終還原包及玩家驗收見本文件頂部。

| 技能 | 夜行町 V0.4R.1 主要繪法 | 局部合成或條件退路 |
| --- | --- | --- |
| 妖刀斬 | 原圖刀弧、玩家短刀光、Lv5 陣印 | 風刃與未就緒的刀弧 painter 走局部畫布 |
| 淨化靈陣 | 靈陣、衝擊環、Lv5 地陣與穹頂分層 | 原 painter 使用局部畫布，受像素預算限制 |
| 狐火炎 | 狐火依玩家腳點分前後，飛彈與焦土獨立合成 | 狐火與焦土走局部畫布，黑龍上層沿用正式前景 |
| 陰陽符 | 符紙、命中及雙段爆破 | 彈道、碎屑和命中畫入局部畫布 |
| 天狐雷 | 雲、印、落雷直接提交原圖 | 素材未就緒時沿用正式特效 painter |
| 天狐靈針 | 靈針彈道與命中按世界位置合成 | 針體走局部畫布 |
| 紫藤毒香 | 毒霧貼地，感染與混亂圖在空中，直接提交正式素材 | 讀題透明度、動畫與原圖裁框沿用正式 painter |
| 距爆・封印釘 | 釘、標記、預警、破裂及延遲二段直接提交正式素材 | 覺醒火柱與餘燼沿用前景 Canvas |
| 白狼式神 | 白黑狼本體、咬擊及殘影依腳點提交原圖 | 狼嚎波紋沿用前景 Canvas，恐懼及破甲標記隨敵人合成 |
| 破魔・神弓 | 弓、箭、蓄力與覺醒長箭按原圖方向提交 | 覺醒染色重用正式快取 |
| 絡新婦・妖絲 | 發射、絲線、束縛及切割按實際端點與長度合成 | 大網按正式範圍繪入局部圖或重用已建立的網圖 |
| 冰魄・妖毬 | 發射、飛行、撞擊、碎裂直接提交 | 寬拖尾依可見區分塊並保留實際障礙裁切 |
| 冥風・風穴 | 風場、收束與飛刃直接提交 | 浮動數字走局部畫布 |
