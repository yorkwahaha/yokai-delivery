# Yokai Delivery｜全遊戲圖片與音檔正式資產規範

2026-11-28：S5–8 與新四招已公開課堂試玩，現役 canonical 圖音位於 assets/；標記 PUBLIC_PLAYTEST_PENDING_FEEDBACK，不冒稱最終核准。私有候選、原稿與未核准字型仍不上傳。

**版本：2026-11-27**　**適用：場景、地面、建築物、敵人、Boss、角色、技能卡、技能圖示、技能特效、UI、BGM、SFX、配音、宅配單字。**

## 唯一規則

- DEV 現役圖片使用 `art/dev-runtime/img/`，其下分類和 `assets/img/` 完全一致：`stages/<id>/scene/`、`tiles/`、`props/`、`enemies/<id>/`、`vfx/enemies/<id>/`。原畫目錄 `art/stageN-ID/` 只保留生成來源／審核資料，不再輸出遊戲使用的 WebP 到該處。第五至八關 loader 與試玩清冊已遷移；前四關既有相容路徑仍須逐一驗證後才移除。
- 未使用圖片統一封存至 `.cleanup-archive/images/<原始相對路徑>`，記錄 SHA256 及復原位置；大量歷史 QA 圖片、影片或完整備份可移至專案外 `I:/Projects/_yokai-delivery-archive/<批次>/<原始相對路徑>`，專案內只留清冊索引與必要收據，不重複複製。不得納入 Git／部署或遊戲 URL。清理前須檢查動態檔名、fallback、清冊、生成工具與測試。過期且無引用的文件、可重製測試輸出可移除；現役及歷史測試契約保留。
- 2026-12-11：已被玩家選定新版取代的舊畫風不得留作載入備援。主角六種 V2 姿勢只保留現役 WebP，待機為核心預載；其餘姿勢未就緒時使用同角色現役姿勢。旅路背景只保留 `overworld_approved_v2.webp`，缺圖時維持原有互動底圖與重試，不再請求舊旅路。勝利／敗北／休息及兩張雙幀旅路地標仍現役；保留 WebP，淘汰原 PNG 備援。現役場景物件／地面 WebP 不回退至舊 PNG。保留舊版本時必須能指出仍有實際用途，不因檔名歷史版本號而一律刪除。

- **正式可執行資產：`assets/img/`、`assets/audio/`；候選／種子／試音／退件／歷史原稿：`art/`。** 已存在的舊路徑因相容保留時，稱為「legacy」，不得因此將它們解釋成新規範。不得因路徑看起來舊就刪除。
- 所有正式 `id` 為 **英文小寫 kebab-case**；不可有空白、漢字、假名。檔名使用 `<id>__<role>[__<state>][__lvNN][__fNN].<ext>`，順序固定，無須的欄位省略。等級與 frame 補零（`lv01`、`f01`）。
- **正式路徑不能帶生成工具、種子、聲線或「final、final2、draft、candidate、v3」等製作資訊**；資料來源、模型 ID、聲線、版本、SHA256、尺寸請寫 `manifest.json`／`docs/ASSET_REGISTRY.json`。合法的物件名稱例外：`fish-workshop` 是建築物，不是 Fish Audio 工具。
- 宅配單字沿用例外：每關 `01.webp…20.webp` 與 `01.mp3…20.mp3` 同號，同關同單字，以 `js/delivery-lexicon.js` 的序號為準。
- 未經使用者核准的替代圖、語音、合成 VFX，**不可**冒稱正式核准。使用者明確指示「先接入本機試玩」者得以 `IN_GAME_TRIAL_PENDING_USER_REVIEW` 標記並在獨立 `trial` 路由啟用，待驗收後才升級為 `APPROVED_BY_USER`。第八關 `yomi` 直接復用前七關可用素材。
- 音效、BGM、場景與 UI 的舊路徑**過渡期間會保留**，不做覆寫或刪除。通過雜湊核對後，可以讓 loader 將該舊 URL 指向新正式檔案。相容 alias 只能存在一處，不許散落在 renderers。
- 2026-12-10：`assets/img/words` 舊教材圖片已由玩家核准退役，現行八關全部使用 `assets/img/delivery`，第八關複用前七關；不再設舊詞圖 fallback。原圖移至 `.cleanup-archive/images/assets/img/words/`，清冊記錄雜湊，禁止正式引用。`assets/audio/words` 舊教材音檔另依實際引用審核，不在本次清理範圍。主角／Boss 等已有動畫圖片仍按原圖使用，待資產語意審核後才轉新的統一分類。

- 2026-12-10：被動 HUD 唯一現役 B13 `assets/img/ui/b13/passive_*.webp`（9）；御守 B11 `assets/img/ui/charm-passive/b11/`。原始、normalized、warm、B9、washi-v2 與 B7/B9/B10/clean 舊御守合計83張封存；washi-v2 `hud_passive_oil_heal.webp` 仍為續命油錯誤備援，保留。清理歷史測試須驗證現役圖及退役紀錄，不需將舊圖還原到正式路徑。

## 八關一致路徑與清理守門（2026-12-14）

- 八關共用 `docs/STAGE_PATHS.json` 的 `stage_layout_policy` 與每關 `boss_roster_index`、`canonical_buildings`、`current_buildings`。每關本機原稿查找入口固定為 `art/stageN-ID/characters/boss-roster/manifest.json`，列既有來源、SHA256、大小，不另複製原圖；新製 Boss 立繪直接入同層。已將索引內所有現存原稿實體歸位，S4 補入竹林守衛原稿；索引不代表每波王的原稿、完整動畫或玩家核准。
- 新建築一律放 `assets/img/stages/<id>/objects/` 或 DEV 同構路徑；S1–S8 建築已遷至 `objects/`；S4 DEV 建築縮圖在 `objects/br/`，非建築的 player 縮圖仍為獨立歷史路徑。移檔須同步動態 loader、清冊、service worker、Canvas/HD-2D 和測試，先核對來源與目的 SHA256，通過才移除舊路徑，不以清理之名換圖。
- 玩家 2026-12-14 明確指定：遊戲截圖、瀏覽器測試截圖及其可重製比較圖預設不封存，完成診斷後直接刪除，留精簡 JSON、測試計數與必要失敗文字證據；僅正在處理的視覺問題可暫存截圖。`lab:autoplay`、`lab:boss-duel` 預設不截圖，特定美術驗收才明確使用 `--screenshots`。舊版美術原稿、素材元件圖、影片母帶及必要來源仍按原路徑與 SHA256 封存，不得混入截圖清理。`.cleanup-archive/20261214-screenshot-purge-receipt.json` 記錄此次刪除（含上輪外部封存的測試截圖）及退役素材復原位置；舊截圖連結可能失效。技能候選包放 `art/skills/<skill-id>/`，禁止在專案根解包長期堆放。

## 建築與大型物件的 HD-2D 交付契約（2026-12-09）

幾何／視角／風格唯一現行規格見 [ART_STYLE.md §3](ART_STYLE.md#3-房屋h與物件o)；生圖用 [ART_PROMPTS.md A4/A5](ART_PROMPTS.md)。B2.5 兩棟雨港候選透視獲玩家核准，B2.5R1 整合7/7亦已核准；B2.5R3.1 玩家已定案新製稿白模正交18°／yaw32°，遊戲 tilt .60 不變；兩棟核准候選母圖已上傳但 MCP1 匯入失敗，正式替換仍未核准。先保存白模、無線透明參考與覆繪來源；成品另驗平行與遮擋。保留原圖、來源與 SHA256（缺檔標 MISSING），記錄 camera reference、角度目標、世界尺寸、透明圖 bbox、foot anchor、光源、圖層、透視／風格／runtime 分項驗收。使用 `art/stageN-ID/` 原稿、`art/dev-runtime/img/` 隔離候選，未完整核准不改正式 canonical asset 或清冊狀態；不把本機選圖暫存視作已入庫。角色、碰撞、配送、招牌及正式渲染入口不隨換圖改動。

2026-12-11 更新：玩家已授權五棟 B2.5R3.4 雨港定稿升為正式圖。兩關建築一律 `assets/img/stages/<stage-id>/objects/`，禁止把舊版建築作為載入備援；Canvas 與 HD-2D 共用同一圖檔及位置契約，HD-2D 另施既有光影。五張定稿保留逐位元原圖，總 1066060 bytes；雨港二十張場景包新上限 5.4 MB（其餘 <4.3 MB、五建築 <1.1 MB），明確因核准高解析圖調整，不降低畫質。Boss 參考立繪統一於 `art/stageN-ID/characters/boss-roster/`。

## Boss 影片動畫

以影片生成同一角色的連續動作，先由玩家選片，再從選定母帶按原始順序抽取完整週期。統一去背、尺寸與腳底錨點後整合成透明圖集。保留母帶、原片幀號、圖集雜湊與遊戲內循環驗證，供後續同角色動畫比對。

## 正式分類（全遊戲唯一）

| 類型 | 正式資料夾 | 正式範例 |
|---|---|---|
| 關卡場景 | `assets/img/stages/<stage-id>/scene/` | `night-town__finisher.webp` |
| 關卡建築 | `assets/img/stages/<stage-id>/objects/` | `night-town__house-shop.webp` |
| 關卡地面／石板 | `assets/img/stages/<stage-id>/tiles/` | `night-town__ground-dirt.webp` |
| 關卡物件 | `assets/img/stages/<stage-id>/props/`、`objects/` | `night-town__lantern.webp` |
| 普通敵人與 Boss | `assets/img/enemies/<enemy-id>/` | `water-spirit__sprite__idle.webp` |
| 玩家與 NPC | `assets/img/characters/<character-id>/` | `player__sprite__walk__f01.webp` |
| 技能卡／技能 icon | `assets/img/skills/<skill-id>/cards/`、`icons/` | `foxfire__card__lv05.webp` |
| 技能特效 | `assets/img/vfx/skills/<skill-id>/` | `foxfire__burst__lv05__f01.webp` |
| 敵人特效 | `assets/img/vfx/enemies/<effect-id>/` | `water-tornado__warning.webp` |
| UI | `assets/img/ui/{hud,menu,map,dialog,buttons,badges,icons}/` | `ui__lantern-oil.webp` |
| BGM | `assets/audio/bgm/{stages/<stage-id>,menu,boss,event}/` | `night-town__battle.mp3` |
| 技能 SFX | `assets/audio/sfx/skills/<skill-id>/` | `fire__cast__lv05.mp3` |
| 敵人 SFX | `assets/audio/sfx/enemies/<enemy-id>/` | `boss__death.mp3` |
| UI／系統／世界 SFX | `assets/audio/sfx/{ui,system,world}/` | `system__level-up.mp3` |
| 語音劇情 | `assets/audio/voice/<speaker-or-purpose>/` | `mentor__greeting.mp3` |
| 宅配圖片／配音 | `assets/{img,audio}/delivery/<stage-id>/` | `09.webp`、`09.mp3` |

固定 `stage-id`：`night-town`、`rain-port`、`sakura-pass`、`bamboo-maze`、`hyakki-kyoto`、`snow-temple`、`spirit-ferry`、`yomi`。

**名稱只表用途，不表來源：** 例如 `assets/audio/sfx/skills/fire/fire__ball__lv05.mp3` 不會因 Fish Audio、Google 或其他製作工具而換名稱。

## 現有素材的安全遷移（進行中）

本輪首次建立 `docs/ASSET_REGISTRY.json`（正式分類、路徑模板、從哪搬去哪、SHA256、是否生效）與 `docs/ASSET_INVENTORY.json`（全部現有影音清單；標記 canonical、legacy、需審核候選）。

`tools/asset_registry.py --build` 已按可確認的對應進行**同位元複製**：
- 3 段 BGM、25 段既有 SFX、第一關 8 張場景／道具 WebP、4 張正式 HUD 圖，以及上列 12 張敵人和 23 張技能 raster VFX → 新統一路徑、原檔保留；共 **75 筆**有第一輪 loader 的相容接線（不含第二關此次新增的 21 筆）。
- 另外將第一關既有的 **12 張敵人 WebP**、**23 張技能 raster VFX** 搬出無用途層級的舊目錄，透過相同路由表安全改接；原圖、動作圖皆位元不變。
- **2026-10-31 第二關正式接入**：依較新的 `assets/img/runtime-art-manifest.json` 選用清單，核對 SHA256 後，將 **17 張正式場景（泥地、木地、接縫、5 建築、5 道具、2 海岸）與 4 張已核准敵人／Boss 本體圖** 正式接上統一路由；保留舊圖作載入後備。四張遭泥土版取代的石地副本隔離至 `art/stage2-rain-port/archive/replaced-stone-copies-20261031/`。**Boss 水系特效 3 張仍為 BLOCKED，不在本次核准名單**。詳細 [第二關整理收據](../.cleanup-archive/history/20261127/docs/STAGE2_APPROVED_MEDIA_MIGRATION_20261031.md)。
- 整理後共 **141 筆正式路徑映射，其中 96 筆已生效**（前輪 75 ＋ 第二關 21）。不覆寫、不刪除任何原始素材；另仍有 root 玩家圖、部分 UI 變體、SVG、舊 word 圖音等列入 inventory，標為 legacy 或 review-required。**未經語意核對的圖沒有擅自重新命名或宣稱已正式接入**。尤其存在於 `assets/` 的歷史候選，不可當成已批准素材。

**2026-11-01 更新（以上 10/31 數量保留作歷史紀錄）：** 依現行第二關 Runtime Manifest，正式清單包含 **20 張場景圖（含新核准石板 `g_stone_01–04`）與 4 張敵人圖**。重新產生 Registry 與唯一 alias resolver 後，現況為 **151 筆映射、99 筆生效別名、855 個盤點媒體檔**。四張新石板補入相容 alias；不在 Runtime 核准選用清單的 `ground_mud_slab` 不再強制別名改接，原圖及正式副本仍保留。先前已刪除的三張舊 `ground_stone` 路徑從盤點移除，但未再對硬碟作任何刪除。另依使用者指示，以檔案最後修改時間選定的雨港四建物、兩道具最新版，已同步到正式路徑；被取代版保留在 `art/stage2-rain-port/archive/mtime-selection-20261101-six-pairs/`。未經審核的其他 UI 圖仍按原試用狀態盤點，不因同步清冊自動升格。

`js/asset-paths.js` 是**由 Python 腳本生成**的路由表，正式程式的 `js/assets.js` 會在 BGM、SFX、第一關場景、第一關敵人、技能 raster VFX、HUD 的主要載入處使用，沒有匹配時原網址保持不變。音訊無法載入依原遊戲音效後備處理；宅配詞音仍使用 `js/delivery-media.js` 和 Google 日語 TTS 後備。

## 主角影片動畫製程（2026-12-16，M1-A-R3 玩家核准）

- 原生生成解析度基準 1024×768、24 fps、固定鏡位及角色比例；沿用已核准 V2 角色參考圖與 R3 本機 ComfyUI workflow，洋紅色鍵去背並保護白色狐耳、面具、衣紋。相關連續動作優先同一母帶，完整步態、首尾相位、原始時序與透明邊緣皆需真人驗收。不得以放大插值冒稱原生高解析度。
- 主角首輪 seed 固定 **202612161**；記錄模型、參考圖 SHA256、prompt、seed、解析度、幀數、fps、sampler/scheduler/steps 與 workflow SHA256。固定 seed 是控制變因與重現起點，不保證不同 prompt／尺寸得到相同畫面。需要玩家選擇動作時，僅改 seed 做有界 A/B/C（普通攻擊已授權 202612161／202612162／202612163），其他生成參數固定；選定後記錄該動作自己的核准 seed，不自動覆蓋主角基準。原稿、核准母帶與必要來源證明保留；遊戲輸出解析度、幀數與記憶體預算另驗。
- R3 來源 `scratch/muse-night-20261214/M1-A-R1-locomotion/R3/`（母帶、workflow、submission、keyed-manifest），尚未接入正式遊戲。走路、衝刺、戰鬥／終局動作仍待逐項驗收。

## BGM 對照與同名換檔 SOP（2026-12-22，M6-ABSENCE-01）

**載入規則（`js/audio.js`，全部經 `window.audioAsset()` alias 解析）：** 各關平時走 `STAGE_BGM_FILES`（lazy、`loop=true`、`preload="none"`、音量 0.27、duck 0.10），檔案載入失敗自動退回 `window.BGM`（首頁共用 `assets/audio/BGM.mp3` → alias `night-town__battle.mp3`）。Boss 走 `STAGE_BOSS_BGM_FILES` 槽位，缺檔或載入失敗退回 `window.BOSS_BGM`（共用 `boss__encounter.mp3`，+4.5dB lead，`STAGE_BOSS_TRIM_DB` 逐關微調）。S5–S8 走 `js/stage58-audio.js`（DEV 源 `art/audio/stage58/`，正式路徑 `assets/audio/`），`assets/audio/stage58-manifest.json` 為其驗收帳本。

| 用途 | 正式路徑 | 現況 |
|---|---|---|
| 首頁／旅路 | `assets/audio/BGM.mp3`（alias）→ `bgm/stages/night-town/night-town__battle.mp3` | 在檔 |
| S1 平時主用 | `bgm/stages/night-town/night-town__parade.mp3`（181s） | 在檔 |
| S1 battle fallback | `bgm/stages/night-town/night-town__battle.mp3`（244s） | 在檔 |
| S1 Boss 槽 | `bgm/stages/night-town/night-town__boss.mp3`（165s） | 在檔 |
| S2–S4 平時／Boss 槽 | `bgm/stages/{rain-port,sakura-pass,bamboo-maze}/<id>__{battle,boss}.mp3` | 全在檔 |
| Boss 共用 fallback | `bgm/boss/boss__encounter.mp3`（90s，320kbps） | 在檔 |
| S5–S7 battle/boss | `bgm/stages/{hyakki-kyoto,snow-temple,spirit-ferry}/<id>__{battle,boss}.mp3` | 在檔（S5–S7 無 final/ending，屬設計） |
| S8 battle/boss/final/ending | `bgm/stages/yomi/yomi__{battle,boss,final,ending}.mp3`（final=言靈之核、ending=八夜歸燈） | 全在檔 |

**同名 MP3 換檔 SOP（不新增副本、不誤改 `art/` 原稿、禁止 deploy）：**
1. 以玩家核准的新音檔**原位覆蓋** canonical MP3（同名同路徑）；`art/` 內原稿與 Git 歷史即回復來源，不另存備份。
2. 更新該檔所屬驗收帳本的 `sha256`（S5–S8 為 `assets/audio/stage58-manifest.json`；S1–4 BGM 現無專屬 manifest，換檔時在 `docs/ASSET_REGISTRY.json` 對應 alias/inventory 記錄新 SHA256 與核准註記）。
3. `python tools/asset_registry.py --build`（會逐檔核對 hash；帳本未更新會 **fail-closed**，不會覆寫）→ `--check` PASS。
4. `node tools/build-media-cache.cjs` 重生成 `service-worker.js` 的 `MEDIA_REVISIONS`（sha256 前 24 碼）。**同名內容改變 ⇒ revision 改變 ⇒ cache key 改變 ⇒ activate 刪除舊快取**（證據：`tests/media-revision.test.cjs`）。注意：未 git add 的音訊不會納入 SW 快取映射。
5. Safari 需重新開啟頁面（SW activate 後 `clients.claim()`）；真機驗證：平時 loop 接縫、進 Boss 切曲與 +4.5dB lead、duck 音量、ending 不 loop。
6. 換檔不經 `--build` 複製流程（--build 對已存在且不同位元組的目標會 raise `refusing overwrite`）；量測基準：全 BGM MP3 48kHz（battle 44.1kHz）立體聲 148–242kbps、156–244 秒、3.2–5.1MB，20 檔約 75MB。省容量應走「縮短時長或重編位元率後重新核准」，不得以降質冒充優化。

## 日後修改的唯一流程

1. 在 `art/` 製作新稿／試音並取得使用者批准，記錄詞彙、狀態、原稿及版號；**先搜尋 registry 與清單，再選檔案**。
2. 決定類型／ID／role／state／lv／frame，固定到 `ASSET_REGISTRY.json` 的模板。不可使用 `final2` 或模型名字當正式檔名。
3. 驗證來源和目標 SHA256，相同才能安全複製並更新 loader 映射；**不覆蓋內容不同的已核准檔案**。需要替換正式圖時，以獨立審核與小範圍修改處理。
4. 執行 `python tools/asset_registry.py --check`（檢查 影音檔未被意外新增或刪除、已映射兩端 SHA256 一致）、`node --test tests/asset-registry.test.cjs` 及相關窄測試。
5. 更動正式影音檔後執行 `node tools/build-media-cache.cjs` 更新快取版號，再由玩家試玩驗收。
6. **未獲要求不 commit / push / deploy / clean / reset。** 不可直接刪除舊 assets 或 art；等所有引用都已改接且驗收，才列入獨立清除清單。

文檔入口：`README.md`、`docs/PROJECT_FILE_MAP.md`、`docs/STAGE_PATHS.json`；宅配詞的特別規則詳見 `docs/DELIVERY_MEDIA_PATHS.md`。
