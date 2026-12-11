# Yokai Delivery｜統一生圖 Prompt 模板（版本 A）

## 第二關雨夜港町｜尾王決勝瞬間 Cut-in（候選）

沿用第一關已核准的全屏橫幅構圖規格（16:9，優先高解析 2720×1530）；主角參考 `assets/img/player_idle_v2.webp`、`assets/img/player_attack_v2.webp`，港霧大妖參考 `art/stage2-rain-port/characters/boss-roster/ikari-umibozu__sprite__idle.png`、`art/stage2-rain-port/characters/boss-roster/ikari-umibozu__sprite__attack.png`；第一關風格參考 `assets/img/stages/night-town/scene/night-town__finisher.webp`。畫面是雨夜石板港町的最後一刀，棕短髮狐耳女快遞、深藍短和服白浪紋袖、紅繩腰帶、狐面、金鈴、木貨箱、提燈與短刀，臉神艱辛而堅決，持短刀單手解剖與指數正確，另一手自然持燈或被衣袖遮蔽。灰藍水體港霧大妖遭斬後失衡崩解成浪，原巨錨落下，水花與橫斜刀光強烈但不擋主角面部；不畫血、不改巨錨或服裝、不畫多手、多刀、字、HUD。水墨浮世繪粗細墨線與和紙肌理、暖燈冷雨，戲劇性透視，動作與第一關不同，避免重複構圖。重要臉、手、刀與巨錨離畫框各邊至少8%，配合既有1.13倍滑動演出。候選原稿保留 `art/stage2-rain-port/`，試播 WebP `art/dev-runtime/img/stages/rain-port/scene/rain-port__finisher.webp`；核准後才遷入 `assets/img/stages/rain-port/scene/rain-port__finisher.webp`，同步清冊與SW。未有實際圖檔時禁止冒稱完成。

版本 1.0｜2026-10-21｜遵守 `docs/ART_STYLE.md`、`docs/ART_STAGES.md`；**此為直接送圖模型的可複製文字，不是付費生成授權。**

## 0. 提交前讀與填變數
每張圖必須填：
- `STAGE`：八關 stageId、名稱、氛圍／主材與副材（見版本 B）
- `TYPE`：G 地板、T 過渡、D 地面貼花、H 建築、O 物件、E 小怪、B Boss、P QA
- `SUBJECT`：**單一**要畫的材質或物件；每張不超量
- `REFERENCE`：已核准／候選比照原圖的實際檔案與 SHA；**沒有來源標 MISSING，不得謊稱已帶圖**
- `LIGHT`、`PALETTE`、`SCALE`、`VIEW`、`OUTPUT`，皆需跟 Stage 對應
- `USER_APPROVED`、`WAITING_HUMAN` 只寫 manifest，不寫入檔名；沒有預算批准只能準備 prompt/dry-run。

**共用 style prefix**（每張 prompt 都要帶，不要只寫在規格外）：

> 2D hand-painted Japanese dark-fantasy game asset for Yokai Delivery. A consistent fusion of expressive sumi-e ink wash and ukiyo-e woodblock print, bold purposeful black ink outlines, visible washi paper grain and woodcut pigment, restrained saturation, painterly broad brushwork, subtle organic asymmetry, coherent scale and lighting across eight stages. Authentic illustration, not 3D, not photograph, not vector/SVG, not UI mockup.

**共用負向約束**：

> No text, captions, logos, border, panels, collage, concept-art poster, photorealism, 3D plastic gloss, thick Western oil painting, vector/SVG icon style, generic cartoon, geometric/procedural tile patterns, repeated identical decals, inconsistent lighting, arbitrary perspective. Do not replace missing artwork with geometric primitives.

## C4-B2｜港霧大妖本體動作影片（Grok／AGY 分工）

玩家已核准四方海嘯 R5，接續 B2／B3。兩席各自只負責獨立影片與切幀，不寫共用遊戲程式。參考 `art/stage2-rain-port/characters/boss-roster/ikari-umibozu__sprite__idle.png`、`art/stage2-rain-port/characters/boss-roster/ikari-umibozu__sprite__attack.png`；先核對目前遊戲實際尾王姿態（灰墨水體、巨錨、原輪廓與朝向）。不可換角色造型、加肢體或另造武器。使用已授權影片工具，禁止未授權付費 API。優先先各做一支，驗收造型及運動再擴批。

**共用影片 prompt：** Animate the supplied exact Harbor Mist Umibozu boss, preserving the same giant anchor, ink-wash woodblock silhouette, proportions, palette and three-quarter game-facing direction (left). Fixed orthographic camera and constant scale; keep the water-base contact anchor fixed at the same position, no baked ground, environment, text, screen shake or camera zoom. Authentic hand-painted animation, not a morph into another monster; avoid extra limbs, extra weapons and temporal identity drift. Clean alpha or uniform removable matte outside the silhouette. Clear anticipation, action and recovery, not sliding a still image. Separate spell effects from the body; existing Grok sea-wave atlas is used in game.

- **Grok A（進攻）**：第一支巨錨普通橫掃（蓄力拉錨→有重量的揮擊→收招回待機）；後續巨錨直砸、四方海嘯施法（提錨／抬手引潮→釋放→收招）、左右奔流施法、水柱施法、潮扇／潮浪。每招獨立短片，不把所有動作塞在同一張圖。
- **AGY B（移動／水遁）**：第一支從正常待機沉入水面→化為一灘翻動的水（不保留浮在水上的錨或身體）→出水復原，固定錨點，沉入及出水可分段；後續待機呼吸循環、左右移動水體循環、水灘高速潛行循環、破水攻擊、受擊、疲憊及死亡。潛水無敵及出水傷害尚待 B3 工程，不在素材任務改玩法。

**交付：** 每個動作保留原 MP4，擷取 6–8 真實連續關鍵幀，RGBA 512×512 每格，固定腳底／水底接觸錨點，原生朝左；2 欄×4 列 WebP（1024×2048，八格；不足八格留透明空格並在回報標幀數，不重複假幀）。候選原稿與 atlas 存 `art/stage2-rain-port/characters/vfx/boss-motion/` 下各自 `grok/` 或 `agy/`，命名 `ikari-umibozu__<move>__<agent>.mp4/.webp`，回報每格 anchor、幀序、蓄力／命中／收招分界、影片來源、尺寸與 SHA。先只做各自第一支，待玩家核准再擴充；不覆蓋已核准海浪，不部署。

**2026-12-10 狀態：** Grok 進攻七支候選在 `art/stage2-rain-port/characters/vfx/boss-motion/grok/`（sweep、slam、tsunami、chase、pillars、tidal-fan、tide；各含 MP4、8 格 WebP、JSON）。尚未審核、未併入 `motion-manifest.json`，遊戲仍用既有後備，不當作 B6 完成。AGY 移動／水遁組仍缺。

**B6 接收器補充（2026-12-10）：** `js/boss-harbor-motion.js` 已接 DEV Canvas 與 HD-2D；交付各自來源目錄，不讓兩席同寫共用 manifest。片段 ID：Grok `sweep`, `slam`, `tsunami`, `chase`, `pillars`, `tidal-fan`, `tide`；AGY `submerge`, `stalk`, `emerge`, `idle`, `walk`, `hurt`, `exhausted`, `death`。每份候選附各自 JSON metadata（move, agent, frames, anchor:[x,y] 以512px格為基準, source 原MP4路徑, sha256 為圖集雜湊, fps, impactFrame, recoveryFrame 以0開始）；由整合者審核後才放入 `art/dev-runtime/img/enemies/ikari-umibozu/`，合併 `motion-manifest.json` 的 `clips` 陣列。先各做第一組，使用現有訂閱內已授權影片功能，不新增付費 API 或帳號權限；若不可用即回報。Herdr 外部 runner 不可直接控制 pane，玩家可在各既有席貼指令。

## C4-B1-R3｜港霧大妖海嘯影片／關鍵幀候選（Grok／AGY 獨立比較）

原始參照（本機）：`art/dev-runtime/img/vfx/enemies/ikari-umibozu/ikari-umibozu__four-way-tsunami.png`（1536×1024 RGBA）。兩席只產出各自候選，不改共用程式、正式素材或其他 Agent 檔案。不啟用未授權付費 API；無可用影片工具則回報限制，不冒稱影片生成。

**共用影片生成 prompt（兩組相同基準，方便 A/B）：**

> Use the supplied tsunami texture as the art and geometry reference. Create a 3–4 second 2D hand-painted Japanese dark-fantasy game VFX animation, expressive sumi-e and ukiyo-e woodblock ink, visible washi grain, deep ink-navy and indigo water, icy white foam. Fixed orthographic camera, no panning, zoom, perspective drift or camera shake. A continuous full-height advancing breaker faces RIGHT; dark turbulent water fills the left and center, white curling crest at the right. The wave must visibly roll: overlapping curls rise, fold and break, foamy streaks move through the body, spray bursts and dissipates. Keep the front at a stable horizontal anchor, keep the body width and silhouette coherent across frames; motion comes from internal rolling water, not sliding the whole still image. No characters, buildings, terrain, text, logos, HUD, artificial safe lanes, rectangular opaque matte at the crest, hard chopped outer edges. Transparent background outside water if available; otherwise flat uniform chroma matte only outside the water, never baked scenery. Left trailing edge should taper naturally into scattered foam. Produce a cyclic usable section with no visible reset. Preserve ink linework and color consistency.

**交付契約：**保留影片母稿至 `art/stage2-rain-port/characters/vfx/` 各自命名，從連續翻滾段擷取 8 個等間距畫格（不是八張同一圖位移），清除背景、統一浪頭右邊錨點及尾端 alpha 羽化。每格 768×512 RGBA，按列從左到右、由上到下組成 2 欄×4 列，1536×2048 透明 WebP；輸出 `art/dev-runtime/img/vfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-loop-grok.webp` 或 `ikari-umibozu__tsunami-loop-agy.webp`。8 FPS 循環，驗證尺寸、alpha、幀間真實翻滾差異、循環銜接及實際生成來源；不以幾何位移冒充影片。候選優先小於 2 MB（不為體積犧牲邊緣）。無素材時 DEV 安全回退至 R3 六格拍岸泡沫＋既有水體。比較入口 `?dev=1&bossLab=configure&harborWaveArt=grok` 或 `agy`，只限雨港第四波候選。後續另做撞屋專屬短爆浪素材，使用真正碰撞位置。

## A1｜主地板 G：**平面／正投影，不要烘進攝影機 45°**
```text
Create one standalone hand-painted TOP-DOWN ORTHOGRAPHIC ground material texture for [STAGE] in Yokai Delivery. Subject: [SUBJECT]. Ground lies completely flat on a horizontal world plane; uniform physical scale everywhere; NO vanishing point, NO camera tilt, NO near/far size change, NO simulated isometric camera baked into the image. Flat overhead material view only. Its eventual Hades-like oblique 2.5D view will be applied by the GAME RENDERER (tilt 0.60), not painted here.

Texture: [PALETTE], [LIGHT], [MATERIAL DETAIL]. Compose naturally irregular [stone slabs/wood planks/earth etc] with bold expressive black hand-inked separations, large ink-wash brush patches, paper/woodblock grain and restrained contrast. Do not overemphasize a distinctive isolated hero rock or highlight. Avoid round cobblestones if making Stage2 flat flagstone. Surface illumination should be spatially even with small local weathering only; avoid giant bright/dark masses that repeat as checkerboard.

This is a single source material intended for later offline seam correction and 4–8 variants; DO NOT claim the output is perfectly seamless just because it was requested. Fill edge-to-edge with ground pixels. No buildings, figures, sky, horizon, shoreline wall, props, text, captions, UI, borders or triptych.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**QA**：先看整體地面是否真正俯視、石板尺寸一致；再作 offset/互拼實測。不要把暫時漂亮但自帶斜透視的 stone_v3 直接拿來多次平鋪。

## A2｜地板過渡 T：雙材質交界，保持地表平面
```text
Single TOP-DOWN ORTHOGRAPHIC game-ground TRANSITION asset for [STAGE], from [MATERIAL_A] to [MATERIAL_B], transition direction [HORIZONTAL or VERTICAL] defined in world coordinates. Both surfaces have matching physical scale, lighting, washi ink texture and hand-drawn edge treatment. Irregular natural boundary, not a straight vector line, not a hard-edged framed panel. Leave enough area of both materials to blend into their separate neighboring base ground tiles. Overhead flat texture, no camera perspective baked in, no object protruding upward, no characters, no text.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**QA**：對兩張 G 母材檢查雙邊和四角相容；記錄 h/v 實際使用方向。

## A3｜地表裝飾 D：俯視透明貼花
```text
One small isolated TOP-DOWN painted ground decal for [STAGE]: [MOSS / WET INK / PUDDLE / PETALS / LEAVES / FISSURE]. True transparent RGBA background, irregular organic silhouette with natural feathered alpha from real painted pixels, visually calm, no built-in scene floor and no white matte. No strong perspective or floating object, no text, no hard rectangular box. Scale to existing Stage ground tiles.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**QA**：單件透明、無白暈，貼花稀疏分布；粒子只作輔助。

## A4｜建築 H：B2.5R3.1 固定白模正交 18°／yaw32°、單件透明（2026-12-09）
```text
Create ONE standalone building sprite for [STAGE]: [SUBJECT] in Yokai Delivery. Use the actual attached Three.js orthographic guide as the geometry reference, and player-approved B2.5 teahouse and tavern art as material and brushwork references. Fixed orthographic elevated 3/4 view, 18 degrees above the horizontal, yaw 32 degrees, front facing lower left and right side visible. Preserve the guide's silhouette, projected parallel ridge/eaves/foundation and vertical columns; do not expose the far roof plane where the guide occludes it. Do not invent a different camera or add floors. Preserve the subject's original identity and physical scale, readable roof and both facades. NOT top-down, flat frontal, wide-angle or vanishing-point perspective. No arbitrary mirroring, skewing or stretching. Match the supplied reference by eye in a same-scene comparison; numeric angles are targets rather than certified measurements.

Hand-painted sumi-e and ukiyo-e with bold ink lines and washi print grain, [STAGE PALETTE], shared light from [LIGHT DIRECTION]. Preserve roof, column and foundation contours, restrained color, intrinsic eave shadows and warm window details where appropriate. Scene lighting, cast/contact shadow, mist, depth cues and lantern reflections belong to the renderer; do not bake these into the sprite. Isolate the ENTIRE building on real transparent RGBA, ample clean contour; bottom-center foot/ground anchor visible; no terrain tile, no large baked shadow, no character, no label, no panel, no alternate angle sheet.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**QA**：白模與成品疊圖核對輪廓、同軸平行、遠側屋面遮擋；α邊緣、腳底錨點、B2.5 同框透視、屋頂及立面可讀性、比例、Y-sort、原配送地墊及招牌；2D與.60 都須驗。角度與 HD-2D 整合分別取得人審；缺實際參考圖則標 MISSING，不擅自產圖當作母版。

## A5｜立體道具 O：跟建築共享方位
```text
One isolated environmental prop sprite for [STAGE]: [SUBJECT]. Orthographic 3/4 camera matching the approved 18-degree elevation / 32-degree yaw building guide for large upright props; true transparent RGBA; a clear bottom contact point for Y-sorting, natural hand-drawn ink contours and washi woodblock texture. Scale [SIZE RELATIVE TO PLAYER], material [MATERIAL], light [LIGHT]. No ground floor, no extra decoration, no text, no props sheet, no photo/3D/vector style.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**注意**：漁港主體不再用不合時宜的石燈籠；地面貼花改用 A3 而非 A5。

## A6｜小怪／Boss E/B（**目前 HOLD，不自動付費**）
```text
Single Japanese yokai character asset, [ENEMY OR BOSS] for [STAGE], with restrained super-deformed proportions about 2.5–3 heads tall, not toddler chibi and not realistic horror. Match approved player character's sumi-e/ukiyo-e strong ink outlines, washi print grain and consistent shallow 3/4 viewing direction. [UNIQUE SILHOUETTE], [ROLE], [ACTION: idle or attack or walk left/right], full body, readable facing and contact point. True transparent RGBA, no floor, no text, no pose grid unless specifically requested, no extra appendages. Keep identity, colors and body proportions consistent between sprite poses.
[SHARED STYLE PREFIX]
[SHARED NEGATIVE CONSTRAINTS]
```
**QA**：先定正確母版，再逐姿態畫，不把歷史場景三聯上的過度Q妖怪當核准角色。

## A7｜操作／儲存規格
1. 優先先做 **單張母圖** 並且人審，再做透視合規／無縫化／4–8 混鋪變體；勿一次批量重做八關全套。
2. 實際生成請附帶已知真參考 image input；`model`、`source SHA`、`prompt id`、`request id`、`output SHA`、實際尺寸、預留/實付費（unknown 記 null）、`review_status` 寫在 `art/sN/manifest.json`。
3. 新候選短檔名，例如 `art/s2/g_stone_01.png`、`art/s2/h_shop_01.png`；同一張 PNG 派生 WebP 可同基名。不要把模型名、日期、候選狀態寫進檔名。
4. 預覽可 `p_stone_3x3.png`、`p_stone_6x6.png`、`p_stone_10x10.png`，但不以任何色差閾值自動 ART_PASS。
5. 沒有獨立新費用批准、原始圖未確定或碰到 runtime owner 時停該條路；本文件**不授權**付費 API、production、git 發布。
