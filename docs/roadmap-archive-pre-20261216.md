# Yokai Delivery roadmap 歷史歸檔（2026-12-15 以前）

> M5-03（2026-12-16）自 `roadmap.md` 原文移出，逐字保留（sha256 body=41995e34d056f687343a4194b8b6ca1a2cf416bd3dab4a84e855154b8c0150a4）。現行進度請讀 `roadmap.md` 頂端；本檔僅供歷史查證。

## 2026-12-15｜M1 集中玩家驗收入口已整理（待真人驗收）
- 主入口沿用 http://127.0.0.1:9001/；A 主角 11 動作／76 幀逐幀、播放、鏡射、腳底及中心基準；B 八關王戰入口；C 99 候選音效；D 配送與效能驗收。未推廣候選音效。
- S1 新增精確 loopback DEV HD v06 入口 `?dev=1&oniTest=boss&hd2d=v06` 及 `?dev=1&bossLab=configure&hd2d=v06`，隔離存檔；實際 Chromium 第四波解除封印後觀測 telegraph、air、active，HD world 可見，三張王動畫圖集已上傳，零頁面錯誤。尚非逐幀真人美術或真機驗收。
- 補啟缺少的 8858 預覽；保留既有服務。iPad S2 私有 LAN 入口 http://192.168.50.107:8857/?dev=1&hd2d=v07，Windows 端 HTTP 已通，iPad 實機連線與效能仍待驗。未變更防火牆。
- 回歸 2,219 PASS／0 FAIL／1 TODO；素材清冊 1,979／145 PASS。集中頁 11 動作、76 幀、99 音效、195 個連結／媒體 URL 檢查成功，18 個 DEV 連結隔離正式存檔。Muse Free 實際短測回覆成功且成本 0；Gemini Free 路由存在，未呼叫。未派 Astra、未提交、未部署；主樹 7cf0737／551 筆變更，發布樹 83cc9e6 乾淨。
- 收據：`scratch/muse-night-20261214/A13-orca-boss-audio/25-perf-review-entry/m1-receipt.json`。


## 2026-12-15｜L3 切片 23：K3 三項 HD 未觀測取樣結案——蟹正向 recovery 雙幀與守護者三招 atlas 實證上傳、S1 正式 HD 管線實證（王戰 strike 精確受限、零程式碼變更、完整回歸 2218 PASS、未部署）

承接切片 21/22，只補已知缺口（合法 DEV fixture/現有 route gate、無自然長局，正式 S3 仍 Canvas）：(1) 雨港蟹 forward recovery：HD v07 lab（8857 唯讀、genericBasic）鍵盤驅動至保持距離帶，`tidalFan__recovery00/01` 雙幀實際上傳（與 reverse recovery 同場俱在）；程式路徑判讀為 genericBasicVisual recovery（hazard 雙掃 pass1 結束直接進 pass2 telegraph 跳過 recovery，`boss-ai.js:663-675`；`bossStagger` 捷徑不屬 universal lab 允許鍵會使 HD 閘失效，未採用）。(2) S3 守護者 strike：先前探針缺 exact trial 參數，改用合法入口 8858 `hd2d=v08&sakuraBoss=c1&sakuraMotion=1&bossLab=configure&bossMechanics=1`（`dev-mode.js:263-286`），輪替場上傳 `root-burst`/`root-spread` atlas、強制 `guardianSweep`（巨木重擊）場上傳 `wood-slam` atlas，皆 640×1280、三招齊（atlas 按招式分、幀相位不另分，故只宣稱招式幀組上傳）。(3) S1 大妖鬼 HD strike：正式公開路（自起 18925）開局 tex=18 證 HD 管線在夜行町上傳，但王波 strike 仍不可測——`hd2dLabVersion` 無 night-town 版本（v07 僅雨港 8857）、DEV 鬼 fixture（nightTownBossMotion）與公開 HD/HD lab 精確鍵互斥、正式路無跳波閘，抵達需自然長局（本切片禁止），不另開閘。靜態結案核對：主角 11 動作 76 幀 manifest/sha/bytes 全合；九王正式與 DEV manifest sha 對照 320 幀全等、正式檔在盤、回退 `<id>__sprite__idle` 9/9；`asset_registry --check` PASS（1979 files）；SW 含 knockdown/victory／蟹 recovery01 樣本；本切片重跑 `npm test` 2218 PASS／0 FAIL／1 TODO。本切片零 code/資產變更、截圖僅記憶體統計未留存（無本輪截圖可清）、自起 8858/18923–18925 已全數關閉驗證、8857 僅唯讀未重啟、發布樹仍 `83cc9e6` 乾淨、WebGL 為 SwiftShader 軟體渲染非真 GPU。可進下一階段（技術面）：L2 `stage_ready=true` 不變，本切片補齊蟹正向 recovery 與守護者三招兩缺口；S1 HD 王戰 strike 僅待玩家自然跑關在正式 HD 目視或未來另案授權 fixture。仍待玩家：真 iPad/GPU、逐幀美術/鏡射可讀性與手感、自然通關、音色；十三招專屬施法/大招與 99 候選音效續緩。可開入口（需玩家自起）：`$env:YOKAI_PREVIEW_PORT='18926'; node tools/serve-tilt.cjs` 後開 `http://127.0.0.1:18926/`（正式路）；守護者 DEV 需 8858 埠：`$env:YOKAI_PREVIEW_PORT='8858'; node tools/serve-tilt.cjs` 後開 `http://127.0.0.1:8858/?dev=1&hd2d=v08&sakuraBoss=c1&sakuraMotion=1&bossLab=configure&bossMechanics=1`，配置選妖櫻山道第 1 波。收據 `scratch/muse-night-20261214/L3-post-audit-verification/23-hd-gap-and-checkpoint/receipt.json`（`probe23.cjs`/`probe23b.cjs`/`probe23c.cjs` 及結果、`check23.py`/`check23-result.json`、`progress.json`）。

## 2026-12-15｜L3 切片 22：L1-01～04 真瀏覽器離場/重入回歸全過——九王 unload/重載、HD late decode 圍欄、Canvas fallback 重建、擊殺不卸載死亡幀（零程式碼變更、聚焦 108/108、軟體 WebGL 非真 GPU、未部署）

補 L2 收據明列未做的真瀏覽器驗證（不重做 Astra 審查）：自起 ephemeral 18922（跑後關閉驗證）行 Canvas 雨港 Boss Lab——lab「返回配置」真離場（gamepause+1、蟹/姬 frame=null、主角 readyActions=[]）後配置對話回來可同頁重入，manifest 計數在無任何 frame() 呼叫下停留 1、重入戰鬥由遊戲自身 draw 觸發 =2；1% 血擊殺波1（面板 HP 0 擊破）後死亡幀仍在（擊殺不卸載）；「相同配置重新挑戰」同關重開保留 attack 幀且舊 attack 鎖不被 serve。雪關 DEV 候選（wave4）同樣離場計數停 1、重入遊戲自觸發 =2 再出幀。8857 操作員 lab 唯讀行 HD v07：暫停→回旅路地圖 exit-confirm 後 releases 0→1、phase=overworld；SW-blocked 下真正 held 的 late decode 跨 release 仍 pending、放行後回 0 且 hold22 tex 上傳=0（圍欄成立、publisher 重建）、無 world 時 warm 回 0 且零上傳、lab 重開後 tex 續增、面板切 Canvas（releases=2）再切回 three 續增（fallback+重建成立）。公開路驗正式閘：蟹 load 8 clips、rainVortex 1024 寬幀、unload→null→重載出幀（正式 assets 路徑請求計數）。首跑三處假異常經判讀皆為探針方法缺陷（snapshot frame() 自行觸發重載污染、closure 序列化 poll、Service Worker 繞過 page.route）並以 22b/22c 修正重測通過，遊戲碼零變更；全程 0 console/page error、截圖僅記憶體統計未留存。WebGL 為 SwiftShader 軟體渲染（ANGLE 非真 GPU），不宣稱真 iPad/GPU/524MiB 節省；聚焦 108/108（boss-motion-unload/player-v3 雙檔/hd2d-final-day-perf/oni-combat/boss-trial-formal/rain-cropped/delivery-listening），完整 2218 沿用 L2 收據（同碼未重跑）；勝利分身不釋放仍靠既有接線單測、配送取消 callback 瀏覽器層僅經 returnHome 順序間接行使（語義靠 L1-03 VM 測）。待玩家：真 iPad、逐幀美術/手感、自然跑關、音色；十三招/大招/99 音效續緩。收據 `scratch/muse-night-20261214/L3-post-audit-verification/22-reentry-regression/receipt.json`（`probe22.cjs`/`probe22b.cjs`/`probe22c.cjs` 及結果、`progress.json`）。

## 2026-12-15｜L1 清理切片：Astra 剩餘 P1（L1-04 九王跨關快取）已修，清理僅 13 檔快取，可開新功能（未提交、未部署）

Astra `gpt-6.3-astra high` 已成功審查（supervisor completed、turn_completed、exit 0），L1-01/02/03 前次已修，本切片僅處理剩餘 L1-04：九王 motion 模組新增 `unload()`（`release` 同函式）——世代值隔離在途載入、清 `loaded`（蟹含 `loadedCanvas`）與 `loading`，`loadGateSeen` 保證 DEV Lab 重入經 `frame()` 重新 lazy 載入；雨港 cropped adapter 新增 `unloadBoss()` 同步世代隔離。`game.js releaseStageLabArt` 依關卡釋放九王子集（回主選單／進地圖／切關／錯誤復原），同關重開與Boss擊殺／勝利演出不釋放（死亡分身幀保留）；九支 import 版本釘同步＋1、adapter 1→2。驗證：新增 `boss-motion-unload` 5/5（逐王載入→離場→重入、晚到解碼隔離、DEV 重入、adapter 清除、game 接線），聚焦 307/307，完整 `npm test` 2218 PASS／0 FAIL／1 TODO（Astra 基線 2213＋5），`asset_registry --check` PASS（1979 files）；SW 為 media-only 未動。清理依極簡保留政策先列清單：僅刪可重製 bytecode 快取 12 檔＋Playwright `.last-run.json` 1 檔，共 13 檔／260,055 bytes（無 junction 跟隨、無 git clean/reset）；待玩家驗收或被收據引用之截圖（s4-v09-ab、overnight jpgs、r18 probes、根目錄舊診斷圖）、`pnpm-lock.yaml` 疑慮項、母帶／原稿／候選幀與歷史收據全數保留。主樹 HEAD 仍 `7cf0737`、porcelain 551（新增測試 1 筆）、staging 空；發布樹 `83cc9e6` 乾淨未動、remote HEAD 仍 `83cc9e6`，未 commit／push／deploy、無長駐 server。未驗證：真 iPad／Safari 解碼峰值與 GPU 實占、逐王逐幀美術與手感、自然跑關、音色（十三招／大招續緩、99 音效未動）。收據 `scratch/muse-night-20261214/L1-stage-audit/cleanup/receipt.json`。

## 2026-12-15｜L1 階段審查，主樹修正三項，九王跨關快取待處理

重開局清除主角 V3 舊動作鎖，離場釋放快取並忽略舊回呼。HD 釋放時清除雙緩衝、結束預熱等待並隔離延遲解碼。取消配送先於音訊清理，避免離場後修改舊貨物。尾刀、連爆、漫遊與返回結算的隔離回歸通過。聚焦 249/249，現行 2213 PASS、0 FAIL、1 既有 TODO，清冊通過。未部署。九王模組仍跨關保留圖像，真機影響未驗證，處理後再開新功能。見 `scratch/muse-night-20261214/L1-stage-audit/audit.json`。

## 2026-12-15｜K1-K3 切片 21：HD-2D 九王 strike/seal 真實 WebGL 繪製實證——既有 Boss Lab 路由逐王 windup/active/recovery＋封印走路＋蟹 reverse 逆向幀全上傳（零程式碼變更、完整回歸 2207 PASS、僅本機未部署）

補 J3/16–18 未觀測的 HD live draw：以既有 DEV Boss Lab（隔離存檔、公開路線零跳波、規則零改）逐王量測 texImage2D 上傳證據——潮甲蟹將封印 walk 六幀＋tidalFan 正/逆向（reverse）三相位、沉舟幽姬 rainVortex 三相位、竹甲山豬 bambooShoots、墨竹鬼姬 bambooCut、十字街鬼將 crossing（active01 取樣跳幀觀察）、雪嶺獅王 blizzardClaws 與言靈之核 eclipse（尾王 shipped-review 路）、渡河鎮岸獅 soulSplash、冥門骸武者 heavySlash 皆完整三相位上傳 texture；S1 正式路 HD 管線另證（tex 18）。8857/8861–8864 操作員 lab 僅唯讀使用未重啟，8858/8860/18975 自起 ephemeral 跑後已關閉驗證；截圖僅記憶體統計未留存。未見需修渲染缺陷、零 code/資產變更，正式 HD 白名單不變；完整 `npm test` 2207 PASS／0 FAIL／1 TODO、清冊 `--check` PASS、porcelain 仍 550。誠實未觀測：S1 鬼王 HD live 出招（v07 lab 路設計上不支援夜行町、正式路無跳波）、S3 守護者 strike paint 路未單獨隔離、蟹正向 recovery 取樣窗未上傳、貼身停止僅粗取樣（精確 hold 沿用切片 44）。待玩家：逐幀美術/鏡射可讀性、真 iPad 解碼與 96MiB 預算（單王上傳實測 <64.1MB、整組解碼蟹 ~94.9MB 含 slice19 加寬）、自然跑關；十三招施法/大招續緩、99 音效未動。收據 `scratch/muse-night-20261214/K1-K3-animation-repair/21-hd2d-boss-real-draw/receipt.json`（`probe21.cjs`/`probe21-result.json`、`probe21b.cjs`/`probe21b-result.json`）。

## 2026-12-15｜K1-K3 切片 20：主角剩兩動作接線——倒地（燈油耗盡）＋勝利（首秒一次）共用 pick 實接、原演出保留（完整回歸 2207 PASS、僅本機未部署）

僅用既有真實事件接線：倒地＝`loseRun` 燈滅演出，game 只讀透傳 `knockdownT=lampSeq.t`（state=lampout），V3-D 寬版 8 幀（1280×1024、center640、bottom989，母帶 BA19FB3D…、與候選 manifest sha 全合、alpha 無觸邊）1.0 秒倒下後保持末幀至既有 lost 結算，燈滅黑暗仍在最上層、不創造戰鬥擊倒機制；勝利＝既有 `victorySeq` 首 1.0 秒播一次（832×1024、center416、bottom989，母帶 6ED0932C…），之後沿用原 suppress/V2，尾刀連爆／破曉／和平自由漫遊與操作全不動、不重複觸發（下一局／下一序列才再觸發）。Canvas 與 HD 共用同一 `PLAYER_V3_LIVE.pick()`（live4）：同一狀態時鐘、同一 frameBox 錨點（989）、鏡射繞錨點；載入失敗整組 fail-closed 回 V2／現行演出不重試。16 幀 byte-identical 入正式 `assets/img/characters/player/`（共 76 幀），manifest production_actions 補兩動作、清冊 `--build/--check` PASS、SW 重生、index/game pin 同步。驗證：聚焦 33/33（含新 finale 時鐘／hold／reset／失敗回退／雙錨點測試）、完整 `npm test` 2207 PASS／0 FAIL／1 TODO（基線 2204＋3）、ephemeral 瀏覽器 probe PROBE20_PASS（卸載預載後 Canvas＋HD 受控 draw 雙朝向同 pick、0 錯誤、server 已關無長駐）。本切片未 commit／未 push／未部署、porcelain 仍 550、83cc9e6 發布樹與 9001/8961 未動；技能／題庫／配送／移速／傷害／時間／結算／存檔零改，十三招施法／大招續緩、99 音效未動。待玩家：逐幀美術與鏡射可讀性、燈滅／勝利首秒實際觀感（首次載入 <=~0.3 秒回退現行姿勢）、真 iPad（兩組 42MB＋27MB 解碼僅終局按需載入）、自然跑關。集中驗收入口（需玩家自行啟動）：`node scratch/muse-night-20261214/K1-K3-animation-repair/20-player-knockdown-victory/server.mjs` 後開 preview20.html。收據 `scratch/muse-night-20261214/K1-K3-animation-repair/20-player-knockdown-victory/receipt.json`（`progress.json`、`copied-frames.json`、`update-manifest20.py`、`browser-probe20.cjs`、`preview20.html`、`server.mjs`）。

## 2026-12-15｜K1-K3 切片 19：雨港蟹將 rainVortex 整組寬畫布修復——母帶強 alpha 未切（僅 faint fringe 觸邊）如實記錄、8 幀對稱加寬至 1024×576（完整回歸 2204 PASS、僅本機未部署）

依 J3/18「另案」處理潮甲蟹將 rainVortex active00/01/02＋recovery00 觸右邊界：定位母帶 `tide-crab-rainVortex-master.mp4`（sha 81b60636…、768×576，raw-frames 已清除故重抽 f24–102 至 WinTemp 檢視）與 A10 source manifest，親驗 raw f60 右爪輪廓完整在框內、 strong alpha 止於 x764（>245 止於 x761）、末欄為均一背景，確認母帶未切斷強主體像素、僅 rembg faint fringe（alpha>10）達 x767；幽姬 rainVortex 無觸邊未動。不生成、不假稱恢復像素：整組 rainVortex（windup3＋active3＋recovery2 共 8 幀、DEV＋正式 byte-identical）對稱墊寬 +128px/side 至 1024×576、anchorX 384→512，高/bottom_y/scale/錨相對位置不變（中心裁回與原圖像素精確相等驗證），其餘七 clip 維持 768 不動；兩份 manifest 加 clips.rainVortex.canvas 逐 clip 規格，loader `js/boss-tide-crab-motion.js` 改逐 clip 嚴格驗證＋frame()/box() 攜帶邏輯寬與中心（Canvas＋HD 共用、錯尺寸整 clip fail-closed 回退），game.js pin 升 motion-6，A15 cropped DEV 子矩形檔不變（fallback 原圖改寬幀）。清冊 `--build/--check` PASS、SW 戳重生；驗證：聚焦 35/35（含新寬畫布/錯規格 fail-closed 測試）、asset-registry 5/5、ephemeral 瀏覽器探針 PROBE19_PASS（DEV 載入 8 clip、rain 1024/anchor512、idle/tide 768、正式 active00 解碼 1024、0 錯誤、server 已關）、完整 `npm test` 2204 PASS／0 FAIL／1 TODO。本切片未 commit／未 push／未部署、porcelain 仍 550、83cc9e6 發布樹與 9001/8961 未動；待玩家：逐幀美術（含鏡射可讀性）、HD live 出招觀測、真 iPad（1024 幀解碼 2.36MB/幀）、自然通關；十三招施法／大招續緩、99 音效未動。收據 `scratch/muse-night-20261214/K1-K3-animation-repair/19-rain-vortex-crop/receipt.json`（`progress.json`、`evidence.json`、`widen19.py`、`check19.py`、`browser-probe19.cjs`）。

## 2026-12-15｜J3 切片 18 發布後收尾：監督 83cc9e6 已驗證線上（學生版已更新、本切片未二次 push）、發布樹腳手架精確清除仍乾淨、主樹 run 觸邊實修寬畫布（完整回歸 2203 PASS、未部署）

讀監督 `release-result.json`：`deployed_verified`（83cc9e6、push+live 驗證完成），本切片獨立 GET 正式 URL 200 並核對全部戳記與主角／九王樣本資產 200，故學生版已更新；本切片未再次 push/deploy。依切片 15/17 精確清單清除發布樹測試腳手架：3 條 junction（node_modules、art 兩條）僅刪連結、19 張 Stage3 本機複本、3 支試用字型複本（tracked MoonStars 兩支保留）；主樹來源完好、發布樹 tracked 乾淨仍 83cc9e6、主樹 porcelain 仍 550。發布後修復（僅主樹、未發布）：主角 run-r1 f06–f08 經查 alpha>10 真貼右緣裁損（187–343 border px），以既有 raw 切檔同參數（placed+224、LANCZOS）重置至 1280 寬畫布恢復像素，f01–f05 精確墊寬，整組 border=0、錨點／比例不變；anim/live 規格與版號同步 live3、清冊/SW 重生。驗證：聚焦 50/50、完整 `npm test` 2203 PASS／0 FAIL／1 TODO、`asset_registry --check` PASS、可重跑健檢 `health18.py` PASS（4 警告）。雨港 rainVortex active 觸邊（19–21px）經查載入器整組同尺寸驗證、單幀墊寬會整組回退，須整組寬畫布重切另案；擊倒／勝利候選幀在 scratch 已驗但無玩法觸發、維持安全回退（DEV 預覽接線另案）。待玩家：HD 九王 live 出招、真 iPad、自然通關、逐幀美術、99 音效聽驗；十三招施法／大招續緩。收據 `scratch/muse-night-20261214/J3-long-combined-release/18-post-release-followup/receipt.json`。

## 2026-12-15｜J2 學生回饋：聽辨浮牌統一「密封貨箱」＋四菱印（刪收藏數字/複習字）、帶貨擊殺最後正式王即勝利取消貨物（runtime fixture 實證、完整回歸 2203 PASS、本切片未 commit／未 push／未部署、`33e8ca5` 未動）

浮牌：`js/delivery-listening.js pickupProgress` 聽辨三階（2/3/4 印）統一標題「密封貨箱」、移除 `collected` 收藏文字欄（`marks/attempt` 語義與 `modeFor/marksAtDispatch` 不變）；`js/ui.js drawPickupOrder` 只畫必要標題（聽辨＝密封貨箱、0–1 印文字貨物＝貨物名）＋置中四枚原菱印（已得實填、下一枚原高亮框、4/4 全實不加提示），原貨箱小圖/剩餘時間條/建築標牌與浮牌高度不變（僅重排菱印），訂單列與持有 HUD 同步「密封貨箱」；`js/ui-delivery-listening.js` 狀態列改「密封貨箱・聆聽語音/前往收件處/本次不蓋印」，刪遊戲中可見「複習/聽辨複習/聽辨配送」（圖鑑/課程描述與內部 `review` 語義不改）。勝利：`checkVictoryCondition` 改為只看 `bossEncounterComplete()`（正式波次全倒、分身/召喚依既有 `isOfficialBoss` 排除），刪「送達最後一單」橫幅（`game.js`＋`night-town-boss-hud` 字型預覽清冊）與 tick 內 `oniDuel&&job` 免扣油分支；最後正式王當刻沿用既有 `startVictorySequence`（`job=null/orders=[]/inter=null`、`closeDeliveryDiagnostics("run-won")`、結算/尾刀圖/連爆時序不變，結束聽辨非同步回呼既有 `job===picked` 守衛），貨物直接取消、不送達不計錯配、不增送貨/XP/金幣/收藏、不重播單字，不同幀重複 `hurt` 由既有 HP/狀態守衛保證只啟動一段演出。驗證：聚焦三檔 58/58＋相關五檔 68/68、完整 `npm test` 2203 PASS／0 FAIL／1 TODO（J1 基線 2197＋新增 6）；新增 runtime fixture 以真 `game.js` VM 實證帶貨/無貨在正式決鬥擊殺尾王、讀題中＋尾刀前導、非最後波與分身不勝、無額外送貨/卡印寫入；短瀏覽器驗證（ephemeral server 跑後已關）Canvas＋HD 公開路浮牌探針 0–4 印文字僅密封貨箱/貨物名、0 錯誤。快取戳同步 `20261215-j2-sealed-pickup`／`20261215-j2-victory-clear`（含 `hd2d-v08-c2` game pin）。待玩家：由監督在會話外啟動 `node scratch/muse-night-20261214/J2-R1-delivery-victory/server.mjs` 後開 `http://127.0.0.1:18962/?dev=1&stageLab=1&listenLab=1` 驗浮牌，及自然帶貨打尾王手感、真 iPad（本切片未做自然長局）。收據 `scratch/muse-night-20261214/J2-R1-delivery-victory/receipt.json`（`check.mjs`、`server.mjs`）。

## 2026-12-15｜J1 學生回饋三選一精簡：四色分類帶＋真實進度格、刪槽位/層數/題籤贅字、HD 面板僅 DEV lab 可見（DEV 試卡頁已備、完整回歸 2197 PASS、本切片未 commit／未 push／未部署、`33e8ca5` 未動）

依學生正式版回饋集中實作（只改 main worktree 既有 painter，不換卡圖/金框）：`js/ui-upgrade-trial.js` 卡框下方加分類色帶列——主動靛青藍、被動紫、變異朱紅、補油翡翠綠（oil_heal／late_oil_heal=補油、oil_max 仍被動、shield 一次性=消耗），精進／御守／金幣另有短標色不混四主色；就近真實進度格（已擁有實色、此次增加亮色、未取得空格）——weapon 5 級、passive 3 層、mutation 每技能 2 槽（`js/game.js` 僅新增 currentStacks/mutationCurrent 欄位，無可靠槽數時單次菱格），consumable/精進/金幣無永久格。刪上方「主動技能 n/4・新招佔一格」、下方「重抽會換一批選項」、詳情區題籤與 levelText/需求限制長標、卡底裸序號（鍵盤序號併入色帶）；詳情只留名稱＋分類短標與簡明本次變化（`UI.cardBrief` 優先，crit 改百分點正確寫法＋×1.8/上限 50%、rate 補全適用名單，完整原文保留於遊戲資料/圖鑑），重抽只剩「重抽（n）」＋裝置提示。HD 面板：硬化為僅 exact DEV lab 版本（v07–v12/s4）掛載、公開/utm/手機/暫停情境 detached（內部 select 照常）、index/entry 版本戳同步 `20261215-j1-upgrade-ui`／`20261215-public-panel`。驗證：聚焦 64/64＋相關 79/79、完整 `npm test` 2197 PASS／0 FAIL／1 TODO；瀏覽器短驗（新 loopback 18951 試卡頁 5 情境：新習得/覺醒 Lv5/3 層被動/變異/補油/精進/金幣/御守/空選項＋鍵盤/觸控/手把提示，公開/utm/canvas 無面板、runtime 中斷走 Canvas 備援無面板、既有 8857 DEV lab 唯讀確認面板在）0 console errors，截圖視覺檢查後依政策刪除。待玩家：開 `http://127.0.0.1:18951/try-j1.html`（重啟 `node scratch/muse-night-20261214/J1-student-upgrade-ui/server.mjs`）逐情境確認可讀性、真 iPad/手把實機操作；發布待監督核對獨立發布範圍。收據 `scratch/muse-night-20261214/J1-student-upgrade-ui/receipt.json`（`try-cards.html`、`server.mjs`、`check.mjs`）。

## 2026-12-15｜V3-I 切片 14：發布後收尾確定性健檢 PASS——主角 11 動作＋九王共 380 正式幀全核對（sha／解碼／透明／錨點／路徑）、修鬼姬 frame_count 清冊一行、線上仍基線未發行（`33e8ca5` 待監督依切片 13 配方單次 push，本切片未 commit／未 push／未部署）

依切片 13 收據先行核對（發布 blocked、阻礙純環境、監督專屬重審配方不由本切片執行）：新增可重跑唯讀健檢 `scratch/muse-night-20261214/V3-I-long-student-release/14-post-release-closeout/audit14.py`→`audit14.json`，結果 PASS（0 失敗／6 警告）：主角 11 動作＝9 正式（idle6／walk8／run-r1 8／attack8／hurt-light8／hurt-heavy-r1 8／dash4／takeoff5／stop5，共 60 幀、磁碟 19,317,216 B、解碼 257,687,552 B 與 manifest 雙合）＋knockdown／victory 回退現行演出，cast／ultimate 依授權未開始；60 幀逐檔 sha256／bytes／解碼尺寸（832×1024 或寬畫布 1280×1024）／alpha 透明像素／bbox_gt10 與 manifest 逐一相符、bottom_y=989 與 center_x 合界、byte-identical 來源 sha 相符、磁碟與 manifest 零增減。九王正式／DEV／回退三態逐王相符：320 正式幀全 768×576 解碼通過、sha／bytes／bottom_y 合界、正式與 DEV manifest 檔名→sha 對照表 9/9 全等且 DEV 實檔 sha 逐檔相符（磁碟 62,300,300 B），原正式 `<id>__sprite__idle.webp` 9/9 保留並解碼在盤為回退，DEV 額外 sprite poses（後四王 action／windup）僅 DEV 不在正式清單，A17 cropped 正式目錄 9/9 不存在、DEV 蟹／姬各 51 幀維持 DEV-only 未推廣；程式接線文字核對（playerV3Motion／bossTrialFormalMotion／genericBasicAttack／FORMAL_TRIAL_BASIC_IDS／v3Pick／九王模組 STUDENT_TRIAL）全真、SW 含新幀樣本。首跑 133 項路徑警告經查為健檢腳本誤判既有 camelCase 幀名（bambooCut 等 A10–A11 命名由 loader／測試釘住）已修判準不改名，並抓到一明確清冊小缺陷：墨竹鬼姬 `frame_count` 45 與 46 唯一條目不符（total_bytes 7,577,162 雙合），已將正式＋DEV 兩份 manifest 同步修為 46（零幀異動）；其餘警告誠實保留：蟹 tide active01 同 file+sha 於 clips 與 regen3 provenance 重列（良性）、主角 run f05–f08 貼邊 margin≤1 與蟹 rainVortex active margin 0（manifest 已錄 bbox／touches_edge，未裁未重生）、V2 回退圖 5 檔貼邊屬既有正式圖。新鮮驗證：聚焦 91/91 PASS（player-v3 雙檔＋boss-trial-formal＋boss-basic 雙檔＋dev-mode gates＋asset-registry＋rain-cropped＋a16-seal＋harbor／night-town motion 86，再加鬼姬 motion 5 於清冊修正後）、`asset_registry --check` PASS（1963 檔）。發布狀態原樣保留：release 樹乾淨仍 `33e8ca5`、origin/master 仍 `7cf0737`、線上 `https://yorkwahaha.github.io/yokai-delivery/` GET 200（30,885 B、無 player-v3 標記）＝學生版尚未線上發行，本機實際新版本入口仍為主樹正式路（HEAD `7cf0737`＋543 筆未提交正式候選幀）與 release worktree，待監督按切片 13 配方補環境重跑 1834 通過後單次 push＋live 驗證；待玩家項目不變：主角／九王逐幀美術（含切片 10 四王旗標）、HD 正式 live 出招、真 iPad／Safari（解碼／lazy pop-in／96MiB）、自然通關、99 候選音效聽驗（未推廣）。收據 `scratch/muse-night-20261214/V3-I-long-student-release/14-post-release-closeout/receipt.json`（`progress.json`、`audit14.py`／`audit14.json`）。

## 2026-12-15｜V3-I 切片 13：發布仍阻塞但阻礙證實純環境——監督獨立回歸 5 項失敗全為本機 gitignore 輸入＋缺 node_modules，暫存腳手架補測完整 1834 PASS、樹已還原乾淨、學生版未發（未 push／未部署）

讀監督 `release-result.json`：狀態 blocked、`push_attempted=false`、`verified_live=false`（commit `33e8ca5` 未發布，學生版不得標已發；本切片不二次發布、不改 commit、不 pull 主髒樹）。監督獨立回歸 5 項失敗逐項分類：絲線擴展（`game-balance-silk-d23`）、Phase42 字型、Stage3 原稿（`stage3-art-batch`）為乾淨樹缺 gitignored 本機輸入（與切片 12 首跑相同，含 Stage3 三張已遷移至 `characters/boss-roster/` 的 pre-move 路徑）；`stage78-dev`（sharp）與 `tool-lab-properties`（fast-check）為 release 樹無 `node_modules`。以切片 12 相同條件暫存（node_modules junction、相關 art junction、19 張 Stage3 複製、3 支授權未清試用字型僅本機補測絕不發行）於原 release 樹重跑：聚焦 5 檔 50/51→Phase42 補字型後 23/23、完整 `npm test` 1834 PASS／0 FAIL／1 TODO（exit 0，與切片 12 第二跑一致），證實零程式缺陷。腳手架全數移除後 release 樹乾淨、HEAD 仍 `33e8ca5`、`origin/master` 仍基線 `7cf0737`、主樹 543 筆未動。安全重審配方（監督專屬）：`npm ci` 或暫時 junction＋精確 gitignore 輸入→`npm test` 預期 1834/0/1→移除並驗乾淨→監督單次 push＋live 驗證；九王正式子集、後續 fallback／iPad／音效 QC 與十三招依授權續緩。收據 `scratch/muse-night-20261214/V3-I-long-student-release/13-post-release/receipt.json`（`progress.json`）。

## 2026-12-15｜V3-I 切片 11：九王完整幀組正式學生試玩接線——新增公開正式閘（DEV 閘／存檔隔離不動）、lazy 載入正式 assets、普攻僅九王 id；A17 cropped 維持 DEV（HD 未實觀測）、完整回歸 2191 PASS（玩家逐幀／iPad／自然通關待驗、本切片未 commit／未部署）

延續 V3-I-10（四王普攻幀全接、2186 PASS）與 A16 封印 locomotion／2-3 比例／預警地面層序、A18 停貼身＋出招瞬間單次判定、A17 裁剪 DEV 接線：新增 `DEV_MODE.bossTrialFormalMotion`（僅公開正式入口、無 dev 參數時 true；任何 DEV/lab 路由維持逐王精確閘、sessionKey 存檔隔離不變），九王 motion 模組 `validateManifest` 接受 STUDENT_TRIAL、`load()` 依閘選正式 `assets/img/enemies/<id>/` 或 DEV base、`frame()` 首次見到自家王才 lazy 一次載入（解碼前回 null 走正式原 idle、失敗閉鎖不重試）；`game.js` 正式普攻以 `FORMAL_TRIAL_BASIC_IDS` 限定九王 id（傷害 10、windup .38／判定一次／recovery .45／cooldown 1.10 原合同不變，封印仍 sealedBasic、普通怪與其餘正式王不變）。320 張 manifest 幀 byte-identical（SHA 雙驗）複製至 canonical 正式路徑＋9 份正式 manifest，原正式 idle 全保留為回退；A17 cropped 因 HD 未實觀測＋濾波外觀差維持 DEV-only 未推廣；音效零改（99 檔未聽驗不推廣）。驗證：新增 `boss-trial-formal` 5/5、聚焦 38/38＋42/42、自起 ephemeral 瀏覽器短測正式路九王 idle（768×576）／封印 walk／basicWindup 全對且 DEV 路零正式請求（PROBE11_OK、0 錯誤、伺服器已關）、完整回歸 2191 PASS／0 FAIL／1 TODO；清冊 `--build/--check` PASS、SW 已重生。誠實缺口：HD 正式 live 出招未觀測（同 frame/box 鏈，Canvas 證據）、九王逐幀可讀性（含切片 10 四王旗標）與手感、真 iPad（lazy 解碼 pop-in 與 96MiB 預算）、自然通關全待玩家；HEAD 仍 `7cf0737`、staging 空、工作樹 543 筆（含本切片新增正式幀），發布切須乾淨 worktree 選擇性 stage 並重生清冊。收據 `scratch/muse-night-20261214/V3-I-long-student-release/11-boss-release-integration/receipt.json`（`progress.json`）。

## 2026-12-15｜V3-I 切片 10：四個未接普攻王實接——雪獅修幀、鬼姬／言靈新定向短片、渡船使複用身體幀（DEV genericBasic 限定、傷害時刻不變；live 試玩幀未觀測、本切片未 commit／未部署）

延續 A18 44–47（genericBasic 閘／時序／五王已接，未重做）：雪獅 blizzardClaws active01 經像素查證非 magenta（A45 的 magenta 是其 contact sheet 背景透出半透明塗抹爪），真缺陷為同母帶 f64 中段鬼影，改以同母帶乾淨 f66（rembg、bottom_y 563 與 active02 一致）修復並接線 blizzardClaws，舊幀封存於切片 inspect/rejected；墨竹鬼姬竹切母帶為旋轉施法 swirl 無乾淨重選幀，本機 ComfyUI H3 INT8 定向一支 basicSlash（seed 2026121501、36.2 秒、queue 空閒才送、禁旋轉：袖蓄勢→單次橫掃爪袖→回復，母帶 sha f02b23a5…），抽 windup 24/34/48、active 53/58/64、recovery 80/94 八幀接線；言靈之核 eclipse active 帶紫焰環（特招 VFX 入幀）不複用，定向一支 basicSwipe（seed 2026121502、36.3 秒：爪蓄勢→單次向下爪擊→回復、無環，sha d38e356d…），八幀 bottom_y 全 538 接線；渡船使複視幀確認 soulSplash 身體幀即舉掌→壓掌實擊且無水花 VFX（hazard 圖另繪），直接複用接線不生成。四個 motion 模組 select() 新增 genericBasicVisual 分支（hazard／封印優先權不動），manifest／FRAME_PLAN／serve-tilt 圖閘 regex（新幀原遭 403，擴充後鬼姬 7/7、言靈 6/6 載入）同步，game.js import 版號 -2→-3。驗證：聚焦 33/33（九王接線＋逐王 manifest sha 全對）、瀏覽器短 fixture 四王 trial 本體正確＋0 錯誤但 strike 窗未在短窗觸發（施法距離壓制，同 A45 已知缺口，誠實未觀測）；同路線守護者場實測 windup→active→recovery＋boss 靜止 24/24＋單次命中，證明 A18 機制、非四王新幀畫面。完整回歸 2186 PASS／0 FAIL／1 TODO（同 09 基線）；玩法／平衡／題庫／存檔／技能傷害冷卻零改，assets/ 未動，HEAD 仍 7cf0737、工作樹 213 筆。待玩家：四王 strike 幀可讀性（鬼姬橫掃、言靈壓擊埋臉、雪獅 f66 跳切、渡船壓掌）＋真 iPad＋自然通關；操作員 pinned 預覽子程序重啟前新幀於該埠回退（不影響）。收據 `scratch/muse-night-20261214/V3-I-long-student-release/10-boss-missing-strike/receipt.json`（`progress.json`）。

## 2026-12-15｜V3-I 切片 09：主角其餘基礎動作補齊接線——attack／hurt 雙級／dash／takeoff／stop 實接（寬畫布修復觸邊、0.22s 重取幀、真實強度分流；knockdown／victory 安全回退、本切片未 commit／未部署）

延續 V3-H 07 已接 idle／walk／run-r1（未重做）；本切片以既有母帶與 rembg 原切檔修復觸邊：attack（orig f03–f07 越界 845–927px）、hurt-light（f03 右緣）、hurt-heavy-r1（s03 兩側約 16px）、stop（f06／f07 右緣）整組改同比例寬畫布 1280×1024（高 1024 決定世界比例、bottom_y=989、center 640，未縮小角色；未裁損幀為原 832 候選像素精確墊寬，9 張裁損幀由 raw 切檔同 scale／同置位 +224dx 重置、解碼驗證零觸邊），dash 取既有候選 src[29,37,49,65] 四幀依現行 dashT 0.22s 時序播放（衝刺速度／距離／冷卻未動）、takeoff 取 G04 修復版 src[25,33,37,40,48] 五幀（本切片親驗母帶 f042 為柔焦空中幀不潔、未插入，src40→48 微缺口誠實保留：f041 鬼影／f043–47 袖 stub，無乾淨推蹬幀不捏造）、stop 取 src[17,21,25,29,33] 五幀。狀態機仍 Canvas／HD 共用同一 `PLAYER_V3_LIVE.pick()`：attack 沿既有攻擊 pose 上升緣（不發明普通攻擊玩法）0.56s 鎖、hurt 沿既有受傷訊號上升緣輕傷 0.44s（同現行 pose 窗）／重傷僅當真實 `lanternHitStrength=actualDamage/20≥0.75`（game→renderer→live 只讀透傳）0.6s，未達閾值由輕傷候選呈現（非捏造強度）、dash 上升緣 0.22s、takeoff 需 idle 停留 ≥0.7s 且轉場冷卻 ≥1.0s 後於起步緣播 0.45s、stop 需移動 ≥0.5s 於停步緣播 0.4s（方向翻轉不改變 moving 布林、不重觸發，短 taps 不觸發）；按需載入、整組失敗閉鎖回 V2 不重試、suppress／dead／won 不載入，knockdown（無玩家擊倒事件）與 victory（13.1s 勝利序列＋和平世界自由移動為權威）安全回退現行演出、cast／ultimate 依玩家指示暫緩未做。正式素材新增 38 幀至 canonical `assets/img/characters/player/`（manifest 22→60 幀、清冊與 SW 已重生；母帶／scratch 未上傳），速度／傷害／冷卻／存檔零改。驗證：聚焦 25/25、asset-registry PASS、自起 ephemeral 瀏覽器短測雙後端同幀 BROWSER_OK（0 錯誤、埠已關）、完整回歸 2186 PASS／0 FAIL／1 TODO（07 基線 2181）。未自然通關、未逐幀玩家驗收（學生試玩授權僅含技術門檻）、未真 iPad 驗證；工作樹維持 213 筆、HEAD 仍 `7cf0737`，發布須依 08 稽核僅選擇性 stage 本切片清單。收據 `scratch/muse-night-20261214/V3-I-long-student-release/09-player-all-actions/receipt.json`（`progress.json`）。

## 2026-12-15｜V3-H 切片 08：正式發布審查——範圍無法以整檔安全切分、無既有乾淨發布環境，fail-closed 未 commit／未 push／未部署（學生站維持 7cf0737 基線）

依玩家授權做條件式發布審查後停止：07 ready 且主樹完整回歸本切片重跑 2181 PASS／0 FAIL／1 TODO、HEAD 與 origin 同為 `7cf0737`、正式站 `https://yorkwahaha.github.io/yokai-delivery/` HTTP 200 仍是舊版戳（無 player-v3），部署目標確認為 GitHub Pages 以 master 分支建置（repo 無 workflows/wrangler 設定）。但 `js/renderer.js`（+1534/−93）與 `js/game.js`（+1280/−251）對 HEAD 混有大量 A10–A18 九王／cue-router／預警層序變更，07 的 v3Pick／liveOpts 簽名、paintPlayer suppress 僅為其中小 hunks；`index.html`、`tools/run-tests.cjs` 的 07 行與 A 切片 script／測試註冊同 hunk；`docs/ASSET_INVENTORY.json` 與 `service-worker.js` 是由髒樹重生的版本，整檔 stage 會一併發布未核准素材增刪。現無既有乾淨發布 worktree（僅主樹，213 筆既有未提交變更，staging 為空），在 1080 秒切片內無法完成「乾淨樹＋hunk 級抽取＋重生 inventory/SW＋該樹完整回歸與雙後端短測＋commit/push/Pages 驗證」並安全收尾；依切片停損條件（範圍分不開／時間不足）不提交、不推送、不部署，學生存檔與正式站未動。精確的下一步切片計畫（乾淨 worktree 或 `git apply --cached` 選取式 stage、逐檔 hunk 清單、重生與驗證步驟、push 後主樹對帳警告）見收據 `scratch/muse-night-20261214/V3-H-student-release/08-release-audit-once/release-audit.receipt.json`。未測：選擇性 HEAD+07 樹（不存在）、真 iPad、自然通關、idle/walk 逐幀玩家驗收、push 後 Pages 建置驗證；13 招專屬施法／大招未開始。

## 2026-12-15｜V3-H 切片 07：主角基礎動作正式候選接線——idle／walk／run-r1 實接兩後端、其餘狀態全數回 V2／現行演出（學生試玩發布候選、真 iPad 未驗、本切片未 commit／未部署）

玩家本輪明確授權暫緩 13 招專屬施法／大招，先發布主角基礎動作供學生體驗；本切片只實作與測試、不提交不部署。延續 V3-G 06 純狀態模組（`js/player-v3-anim.js`，未重做，僅加 IIFE 隔離修復瀏覽器全域 `const api` 重名 SyntaxError）與 DEV 閘（`playerV3Motion` 及隔離鍵不變），新增共用載入／取幀模組 `js/player-v3-live.js`，實際接入 `RENDERER.drawPlayer` 兩分支：Canvas 直繪與 HD `present.sprite` 共用同一 `pick()`、同一 `frameBoxV3` 錨點（832×1024、center 416、bottom 989、poseHeight 114；鏡射由既有 flipX 繞錨點，未改 dx）。只用既有訊號（`elapsed`、`isMoving`、`moveSpeed`、`isDashing`、`isSlashing`、`isHurt`），移速／傷害／冷卻零改；走／跑依真實速度（基值 230、`getEffectiveMoveSpeed`）沿用 06 遲滯（≥300 跑、≤255 回走），非虛構分級。正式素材 22 幀（idle 6＋walk 8＋run-r1 8）byte-identical 複製至 canonical `assets/img/characters/player/` 並建 manifest（逐幀 SHA 對 05 清冊、logical canvas／錨點不變、不裁切不縮小、scratch 母帶未上傳），清冊經 `asset_registry --build/--check` 登錄 canonical 22 幀、SW media revisions 已更新。安全清單：實接僅 idle／walk／run-r1；attack（多幀觸右緣、f07 近左緣）、hurt-light（f03 觸右緣）、hurt-heavy-r1（s03 兩側觸邊）整組回 V2；dash（候選 0.65s 與既有 dashT 0.22s 窗不合）回 V2；takeoff／stop／knockdown／victory／cast／ultimate 無對應接線事件，尊重 V2／既有終局演出（game 呼叫點以 `suppress` 傳遞 victory/won/lost）。按需載入：動作首次被選中才載該組，全部幀解碼至 832×1024 才 ready，錯誤／錯尺寸整組 fail-closed 回 V2 不重試；最壞三組全載解碼約 74.9 MB（實載依觸發動作），HD GPU 上傳仍受既有 96 MiB 觸控預算治理，真 iPad 未驗。驗證：聚焦 20/20（anim 11＋live 9，含同 context 載入回歸）、asset-registry 通過、自起 ephemeral 瀏覽器短測雙路由（DEV opt-in `?dev=1&playerV3=1` 與正式 `/`）皆 BROWSER_OK（Canvas 與 HD 兩分支同幀、hurt／suppress 回 V2、0 錯誤、server 已關）、完整 `npm test` 2181 PASS／0 FAIL／1 TODO。發布就緒與選擇性 staged 範圍見 `scratch/muse-night-20261214/V3-H-student-release/07-live-wiring/release-readiness.json`；工作樹另有 213 筆既有未提交變更（A10–A18 等），下一部署切片必須只 stage 本切片清單，不得連同未核准九王／音效一併發布。未自然通關、未逐幀玩家驗收（run-r1 美術除外）、未真 iPad 驗證。

## 2026-12-15｜A18 切片 46：燈籠武者玻璃幀修復——windup02 由塗抹過渡幀 f52 換同母帶乾淨 f51（待玩家驗收、iPad 未驗、未推廣未部署）

玩家截圖回報武者手杖／帽／身體呈玻璃化塗抹，本切片逐幀檢視 S8 W1 全 25 張 runtime 幀＋特寫＋A11 粗／細掃描＋A12 慢速候選＋兩支母帶原始幀（ffmpeg f44–62），確認唯一 staged 壞幀為 heavySlash windup02＝母帶 f52：原始幀證實 f44–51 銳利、f52 起首現鬼影（燈籠杖頭熔化、帽與袍菱格紋重影）、f53–54 災難性塗抹、f58 才恢復壓擊姿勢；其餘 24 幀（idle／walk／hurt／death／active／recovery）特寫皆乾淨。修復採同母帶、同 768×576 畫布、同 bottom_y 537 的最後乾淨舉杖定格 f51（scan051）入同一 windup 槽，序列改為 f24→f36→f51→f58 乾淨切換；不新生成（A12 慢速母帶復核仍是鞭打扭轉＋出框，無乾淨中段揮擊幀，誠實保留此缺口）。舊 f52 webp 與修復前 manifest 封存於 `46-inspect/rejected/` 供回退；A15 備援裁切 windup02（源自 f52）明記 superseded、未來接線須由 f51 重生，不得沿用舊偏移（燈籠本無 cropped 接線、無活路徑風險）。loader cache 版號 motion-2→3、manifest/hash 測試補 f51 釘子與 f52 不得入列斷言。實測：聚焦 18/18＋HD 閘門 11/11＋完整回歸 2161 PASS／0 FAIL／1 TODO；Canvas ephemeral 實況觀測 heavySlash 三相位且新幀以新 sha 請求、HD 8864 只讀路線模組選幀與供檔一致（HD 活體 hazard 畫面未在本切片錄得，待玩家於 8864 目視確認）。收據 `scratch/muse-night-20261214/A18-orca-basic-attacks/46-lantern-glassy-frame-repair.receipt.json`（`progress.json`）。

## 2026-12-15｜A18 切片 44：通用王基本攻擊 DEV 候選——追擊停在保持距離不再貼身抖動、傷害只在出招瞬間（待玩家驗收、iPad 未驗、未推廣未部署）

玩家回報多王貼太近左右抖動、站著就扣血且無基本攻擊動畫。P0 稽核證實：通用王追擊 engage=44 且 holdRange=engage 無遲滯，`chaseStep` 追到玩家點 gap→0 再被間距推回形成抖動；接觸傷害在距 <52 即時扣 10（同幀才設 attackT，無起手），靠玩家無敵 0.85 秒節流。新增純邏輯模組 `js/boss-basic-attack.js`（DEV 閘 `genericBasic=1`＋Boss Lab、獨立隔離存檔）：依碰撞半徑 52 與名冊身高逐王算 hold/resume（遲滯 +34）/reach（例：黃泉骸武者 hold72/resume106、蟹將 hold100/resume134/reach140），追擊/clampStep 到保持距離即停（waypoint 路線亦不得跨入保持圈、牆擋線保留既有繞路），windup .38 秒鎖定出招線→出招瞬間判定一次（射程＋角度＋牆線三檢）→recovery .45＋cooldown 1.10；站立接觸在此路線零傷害。封印 sealedBasic、鬼 engage78/resume120、守護者／公主／天狗、BossMechanics 尾王、港霧尾王專屬路線與普通小怪接觸傷害全保留；預設遊戲（閘關）行為不變。實測：新增 `boss-basic-attack` 8/8（gate、逐王 profile、遲滯、單次命中、三種 miss、抖動模擬 minGap≥52 且翻向 ≤1），完整回歸 2156 PASS／0 FAIL／1 TODO（2148＋8；回歸抓到並修正一處 Boss Lab 白名單優先級 bug 並補未知鍵拒絕斷言）。自起 ephemeral Canvas Boss Lab 短測：S8 W1 骸武者 minGap=72（恰 hold）全程未入 52 接觸圈、曾觀測無 hazard 的 10.9 扣油（出招命中，間隔特殊招判定分明）；S2 W1 蟹將 minGap=136（140 射程施法線施放，武器擊殺前未入 hold，蟹將出招未現場觀測、僅單元證據）；對照組（閘外預設追擊）蟹將 minGap 16.1 即玩家回報的貼身。未觀測誠實明列：HD 實機（未動 pinned 埠）、各王出招幀可讀性（沿用既有 attack pose、無新幀）、玩家手感與真 iPad；燈籠玻璃幀修復不在本切片。收據 `scratch/muse-night-20261214/A18-orca-basic-attacks/44-basic-range-and-strike.receipt.json`（`progress.json`）。

## 2026-12-15｜A17 切片 43：最終回歸交接——2148 PASS 重跑對盤、新鮮 ephemeral 閘門 10/10、HD 仍待操作員重啟 8857／8999（待玩家驗收、iPad 未驗、未推廣未部署）

A16 之後相關變更僅切片 40 一組（14:35–14:38：新 adapter、兩雨港 motion、`dev-mode` rainCrop 閘、`game.js` 串接、`serve-tilt` cropped 閘、`run-tests`＋3 測試），`assets/` 零變更、14:39 後無相關檔（41／42 純 scratch），本切片以mtime 實掃＋102 張候選／原圖 SHA 複驗（51/51＋51/51，解碼蟹 63,045,624 B −30.14%、姬 32,234,676 B −64.28%）對盤，並依條件完整回歸重跑一次：2148 PASS／0 FAIL／1 TODO，與切片 40 一致。自起 ephemeral 18943（跑後已關並驗證空閒）閘門 10/10：cropped manifest 無 referer／僅王閘 403、rainCrop referer 兩王皆 200（各 51 幀）、原 manifest 照常。操作員程序全未動且 PID 不變：9001 索引 200（167,871 B）、8961 200、8857／8999 cropped 仍 403（12:26 子程序早於切片 40，`serve-tilt.cjs:7` 於啟動時 require devGate 且路由為程序生命期碼）——須操作員僅重啟 8857 與 8999 的 serve-tilt 子程序（`$env:YOKAI_PREVIEW_PORT='8857'; node tools/serve-tilt.cjs`，8999 同理），9001 serve25 與 8961 無需重啟；重啟前 HD／操作員 Canvas cropped 連結正確回退原幀（0 錯誤，切片 40／41 已證）、原始審查連結全保留。品質缺口全數明列：濾波縮放渲染非像素一致（九王 pmMax 57–83、雪獅 idle 135；1:1 精確、幾何／抖動 0）、HD cropped 未實觀測、其餘七王未接線、死亡幀／HD 快取未在活路徑觀測、真 iPad 與玩家視覺驗收（尺寸／轉向／封印／邊緣外觀）待辦；精確 A/B 連結與檢查清單見收據 `scratch/muse-night-20261214/A17-orca-live-crop-ab/43-final-regression-handoff.receipt.json`（`progress.json`）。

## 2026-12-15｜A17 切片 40：雨港蟹／姬裁切幀 DEV-only 可逆接線——Canvas 實測全幀 cropped、HD 待操作員重啟 8857（待玩家驗收、iPad 未驗、未推廣未部署）

使用者授權之獨立 loopback DEV opt-in：新增精確閘門 `?dev=1&rainCrop=1`（疊加既有 `tideCrab=1`／`shipwreckPrincess=1`，`js/dev-mode.js rainCropMotion`，同 DEV 隔離存檔、公開模式永不解析），共用 adapter `js/boss-rain-cropped-adapter.js`（manifest 嚴格驗證：768×576 邏輯畫布、原 ref 高 450.75／409、crop 界內、candidate 與 original SHA256 欄、bottom_y、anchorInCrop 一致）。兩 motion 模組最小接線：`load()` 閘開時經 adapter 載入裁切集（逐幀 decode+自然尺寸驗證），`frame()` 僅在 entry 的 bottom_y 與原幀相同時連圖帶 entry 換入，`box()` cropped pose 委派 adapter（比例只由原 ref 高決定、絕不以裁切尺寸重正規化，(384,bottom_y) pivot 與裁切角點在雙朝向皆與原框同世界位置，姬以 A16 新高 155 與模組預設 232 雙測）；缺圖／不符一律回原圖＋原框（不混 offset）。Canvas renderer 與 HD spatial 消費端零改動（原即用 pose.img＋box()）。伺服器 `tools/serve-tilt.cjs` 新增 `cropped/` 路徑雙閘（rainCrop＋逐王 referer，否則 403），原 path 閘門不變、原 DEV 連結照常。候選 102 張複製至 `art/dev-runtime/img/enemies/<boss>/cropped/`（gitignore、非 assets）並產生逐王 manifest，SHA 對 A15 manifest31 102/102、原圖 102/102 未動。驗證：新增 `rain-cropped-motion` 6/6、聚焦 23/23＋57/57、完整回歸 2148 PASS／0 FAIL／1 TODO；自起 ephemeral 18931 Canvas 實測蟹 120/120、姬 126/126 封印幀皆 cropped（姬雙朝向）、請求 52/52 200、無 crop 對照 0 請求、HTTP 閘門 7/7、0 錯誤（伺服器跑後已關）。HD 唯讀 8857：新 adapter 已由伺服器新鮮串流，但既有 serve-tilt 子程序快取舊路由，cropped manifest 回 403 後正確回退原幀（61 幀、9 GPU 上傳、0 錯誤）——cropped HD 實觀測待操作員以 `$env:YOKAI_PREVIEW_PORT='8857'; node tools/serve-tilt.cjs` 重啟該子程序（本切片未動任何操作員程序、未繞 pinned 埠），其餘七王依契約待此閘門通過後才擴。其餘風險照舊：A15 已揭露之濾波縮放外觀差（Canvas pmMaxDiff 68／WebGL 26，texel 1:1 精確）待玩家同姿勢實看、真 iPad 未驗。收據 `scratch/muse-night-20261214/A17-orca-live-crop-ab/40-rain-port-dev-wiring.receipt.json`（`progress.json`）。

## 2026-12-15｜A16 切片 39：最終整合複核——36–38 修正全數通過、9001 子程序免重啟（待玩家驗收、iPad 未驗、未推廣未部署）

基線對盤：A15 2124→切片36 2132→37 2135→38 與本切片 2142 PASS／0 FAIL／1 TODO（聚焦 81/81＋完整回歸本切片跑一次，與切片 38 完全一致，本切片零源碼變更）。範圍以基線時間（12:28）mtime 實掃＋三切片收據對盤：基線後僅 36–38 的 20 js＋15 tests＋`tools/run-tests.cjs` 變更，`assets/`（含音訊）與 `art/dev-runtime/` 零變更、無任何戰鬥／平衡模組入列；A15 裁剪 adapter 在 `js/`、`tools/`、`index.html` 零引用、四場瀏覽器零 A15 路徑請求（唯一 "crop" 字串為 2026-12-11 既有 `boss-harbor-tsunami.js` 的 `wave-crop` 版本標籤，與 A15 無關），裁剪圖未接線、未動。逐項結果：封印銳利＋行走（36）本切片實測——ephemeral 姬 164 幀／巫 127 幀皆 idle+walk、8999 姬 155 幀、8857 HD 姬 76 幀＋10 GPU 上傳、0 錯誤；左轉不跳（36）沿用切片 36 雙朝向實測＋本切片 pivot 測試重跑通過（未重拍）；人形 2/3（37）實測 heightArg 姬 155／巫 147 全呼叫一致＋截圖檢視後刪除；預警在角色下（38）沿用切片 38 S2 Canvas×12／HD×8 實測＋本切片 pass-order 測試通過，並以 SHA 證明審查子埠送出者即現行磁碟版（未重拍）。路由全通：9001 索引 200（167,871 B）＋harness/gate/mapping/summary 全 200、10 條已知連結全 200（完整 URL 見收據；Canvas 合併 `http://127.0.0.1:8999/?dev=1&bossLab=configure&tideCrab=1&shipwreckPrincess=1&bambooBoar=1&inkBambooWitch=1&kyotoCrossroads=1&snowBear=1&ferryLion=1&yomiLantern=1&yomiFinalLord=1`，HD 固定埠 8857 v07 蟹／姬、8960 s4br 豬／巫、8861 v09 蜘蛛、8862 v10 雪熊、8863 v11 鎮岸獅、8864 v12 武者／言靈，入口 `http://127.0.0.1:9001/`）。9001 子程序免重啟且未停止任何程序：serve25＋7 個 serve-tilt 子程序於 12:26 啟動時快取 `js/dev-mode.js` 閘門與啟動集合，但該兩檔 mtime（09:57／08:55）皆早於啟動且 A16 未動、檔案本體逐請求新鮮串流（8999／8857 的 game.js 等 5 檔伺服器位元組 SHA 與 14:02–14:18 磁碟版全合、閘門無 referer 403／正確 referer 200 實測）；僅未來切片若改 `dev-mode.js`／`serve-tilt.cjs`／stage-art 資產清單才需操作員重啟 serve25。剩餘待玩家：A16 四項視覺驗收（封印行走、蟹左轉、十四人形比例、S2 水龍捲＋兩側浪／S3 起手／S4 切線預警在腳下）、未現場觀測之 S4 鬼姬切線與 S1/S3/S5–S8 預警幀、夜町鬼 pilot 縮放專屬切片、真 iPad（96MiB 觸控預算／長戰回收／解碼保留）與 99 檔＋3 變體聽驗；未推廣未部署。收據 `scratch/muse-night-20261214/A16-orca-player-visual-fixes/39-review-regression.receipt.json`（`progress.json`）。

## 2026-12-15｜A16 切片 38：八關 Boss 預警地面圖層修正——預警一律在角色下方（Canvas／HD，待玩家驗收、iPad 未驗、未推廣未部署）

玩家反映 S2 三柱水龍捲與兩側波浪、S3 王者起手、S4 鬼姬危險邊框壓過角色。本切片逐 pass 稽核 `game.js` 地面危害迴圈（Canvas 在 y 排序角色迴圈之前）／三條 actor 後 overlay／`renderer.js` 各 painter／`bamboo-art`／HD `Pass`（floor0＜decal1＜warning2＜shadow3＜gem4＜actor5＜air6，world.mjs 以 pass 再 depth 排序）並複現三個確證根因：(1) 雨港 `drawPortBossTelegraphOverlay` 原在角色後重合成——`HARBOR_WARNING_ART` 僅 DEV stage-lab 載入（正式畫面必缺）且 tide 依建構恆 false，故潮汐預警軌道與 fan/vortex 缺圖時全部壓在玩家／Boss 身上；現改在 Canvas 地面迴圈（角色前）與 HD port-hazard warning sheet 內合成同一 painter，角色後僅保留 active 潮 crest 與洗寶石。(2) 竹切線 `paintCut` 地面 pass 原只畫色帶，墨框僅存在於前景 pass 且由角色後 route-lab overlay 繪製（「邊界在角色上方」舊註解），現地面 pass 同步畫 telegraph 墨框／軌道（同圖、同 alpha），active 掃擊維持前景；rush lane 與 stage-lab 缺圖 telegraph fallback outline 同步移入地面 pass，route-lab overlay 改 active-only 並排除 DEV bossMechanics 診斷區（snowLion 維持正式 snowTemple raster 路徑）。(3) S3 姬回程腿 telegraph 風刃原走 impact overlay 壓角色，現 impact 僅 active/vanish，warning pass 的膠囊＋風刃印記不變。八關逐 kind 路由表（S1 slam/charge/ring、oni 系列；S2 tide/fan/vortex/shiome/slam/harbor 波浪/dive；S3 三王＋sakura 通用招；S4 cut/shoots/charge/rush＋竹魅 draft；S5 kyotoCrossing＋shuten；S6 snowTemple＋snowLion；S7 lateStage＋ferryman 六招；S8 lateStage＋yomiCore）見收據；預警時長、安全區幾何、命中傷害與核准圖全未動，active 衝擊（潮 crest、切線掃擊、櫻 active、天狗弧／橫掃、oni leap、slam 碎石、預警文字／HUD）刻意維持前景。瀏覽器實測（自起 ephemeral Canvas 8938＋既有 8857 HD 唯讀）：S2 姬 Canvas 未封印 rainVortex 預警 ×12 全在同幀首位角色繪製之前、截圖見水圈在地、玩家與王身在上方；HD v07 同招 ×8 於 warning sheet 內合成（Pass 排序鎖定）、0 錯誤，截圖檢視後刪除。未現場觀測誠實明列：S4 鬼姬切線（短窗內未施放，靠 stage4＋pass-order 確定性測試）、S2 tide 兩側軌（同 call site 同路徑、本窗未施放）、S1/S3/S5–S8 各招與 DEV 診斷招的 live 幀；DEV 天狗 lab active 診斷區仍 Canvas impact overlay（非預警）。新增 `a16-telegraph-ground-order` 7/7，完整回歸 2142 PASS／0 FAIL／1 TODO。玩家驗收：雨港水龍捲／兩側浪、櫻花起手與竹林切線在任一角色站上去時應只見腳邊地面警告、身體完整在上；真 iPad 與自然跑關仍待，未推廣未部署。收據 `scratch/muse-night-20261214/A16-orca-player-visual-fixes/38-telegraph-ground-order.receipt.json`（`progress.json`）。

## 2026-12-15｜A16 切片 37：人形 Boss 視覺縮小至舊高 2/3（Canvas／HD，待玩家驗收、iPad 未驗、未推廣未部署）

玩家反映人形王在玩家旁過大，本切片稽核實際名冊（roster-trial／sakura／bamboo／kyoto／snow／late-stage 來源＋十三個 motion 模組＋兩後端分支）與核准 idle 圖剪影後，以 roster height 為單一來源（motion `box()` 與靜態 height 標籤同源，封印／未封印／攻擊／死亡與 Canvas／HD 一致、只縮放一次，碰撞／命中／數值未動）將明確人形王縮至 `round(舊×2/3)`：燈籠法師 222→148、沉舟幽姬 232→155（玩家截圖主訴）、墨竹鬼姬 220→147（主訴）、太鼓門將 219→146、錦幡伶 230→153、酒吞 252→168、霜鐘石將 226→151、雪衣姬 232→155、冰柱法僧 226→151、水鏡巫女 234→156、渡船使 258→172、骸武者 231→154（優先項）、灰火祭姬 235→157、言靈之核 276→184；`1/2` 無一使用（無證據需要且會低於玩家 114）。野獸（蟹／山豬／蜘蛛／雙獅／墓蛇／石獅）未縮；模糊／遞延未改並明列：港霧大妖（浪怪剪影）、竹影魅妖（已 154）、沉鐘鬼將（實畫約 103）、櫻花三王（已 125、約玩家 1.1 倍）、大妖鬼（pilot 固定 256 cell 路徑需專屬切片，否則封印／解封不一致）。瀏覽器實測：Canvas 姬／巫／武者封印 box heightArg 全為 155／147／154，姬 HD-2D 同為 155 且候選 GPU 上傳成立，0 錯誤（武者 HD 入口未暴露 configure selects，未宣稱觀測）；截圖檢視後刪除。完整回歸 2135 PASS／0 FAIL／1 TODO。玩家驗收：DEV 任一人形王應明顯較舊圖小約三分之一、與玩家比例接近 1.3–1.6 倍，野獸大小不變；真 iPad 與自然跑關仍待，未推廣未部署。收據 `scratch/muse-night-20261214/A16-orca-player-visual-fixes/37-humanoid-visual-scale.receipt.json`（`progress.json`）。

## 2026-12-15｜A16 切片 36：封印前模糊靜止＋左轉橫跳修正（Canvas／HD，待玩家驗收、iPad 未驗、未推廣未部署）

根因與修正：九王候選 motion 的 `select()` 原對 `e.shield` 一律回 null、HD spatial 分支亦以 `!e.shield` 排除，封印期間改畫舊待機圖（靜止；HD 另經 0.55× raster 化而模糊），解封後才切回銳利候選幀——現封印期間改回候選 idle／walk（依 `e.walking`，不給攻擊／受擊幀，reveal／freeze／clone 維持 fail-closed），Canvas 與 HD 皆保留封印環（Canvas 候選分支補 `drawBossSeal`、HD 新增 `sealDetail` local paint）。左轉橫跳（HD）：`game.js` 九王＋海坊主分支原於左向傳 `dx+dw` 又設 `scaleX=-1`，`placeSprite` 對 `(dx+dw/2)` 施加 scaleX 使中心恰移一幀寬（蟹 354.4px）；現 dx 不變僅由 scaleX 單次翻轉，pivot／腳點不動（Canvas 原即中心錨正確，未改幾何）。櫻花三王與海坊主同型封印閘門一併修正（夜町鬼 pilot 既有 sealedBasic 邏輯與正式閘門未動）。瀏覽器實測六場（自起 ephemeral Canvas：蟹／沉舟姬／白熊封印＋白熊未封印；既有 8857 HD 蟹、8862 HD 白熊封印，唯讀未動操作員伺服器）：封印幀全為 idle／walk、左右朝向幀俱在、HD 後端與候選 GPU 上傳成立、0 錯誤；截圖檢視後依政策刪除。聚焦 71/71＋新增 `a16-seal-facing-motion` 4/4，完整回歸 2132 PASS／0 FAIL／1 TODO。玩家驗收：DEV 任一王未答封印題時應已是銳利候選圖且會走路，轉左不跳格；真 iPad 與自然跑關仍待，未推廣未部署。收據 `scratch/muse-night-20261214/A16-orca-player-visual-fixes/36-seal-and-facing.receipt.json`（`progress.json`）。

## 2026-12-15｜A15 紋理優化最終審計（切片 35：292 幀與 99 檔證據對盤、零相關變更沿用 2124 基線，待玩家驗收，iPad 未驗、未推廣未部署）

切片 35 以獨立可重跑腳本（`35-final-audit/audit35.py`→`audit35.json`）複核切片 31–34 實際產物：292 張裁剪候選（Slice31 蟹 51＋沉舟 51、Slice33 其餘七王 190）逐檔 SHA256 對 manifest 292/292、0 alpha／0 可見-RGB 規範重建不合；解碼總量 516,685,824→250,530,064 B（−51.51%）、磁碟僅 −2.12%。Slice32 fixture＋`cropped-adapter.js`、Slice33 `bounded-adapter33.js`＋快取／解碼結果皆在盤、皆未接線（現行無活路徑畫裁剪幀）。音訊 QC 原始＋分析表各 99 列、3 支音量變體（幻影警告 +2.0 dB／霜鐘警告 +1.5 dB／渡船衝擊 +2.0 dB）SHA 對 `variants34.json` 全合；聚焦日誌 5/5、6/6、5/5、6/6、18/18。變更範圍：基線（切片 26，2026-12-15 12:28）之後 js／tests／assets／tools／art/dev-runtime＋index／service-worker／package 零檔變更（mtime 實掃），故依條件不重跑完整回歸、沿用 2124 PASS／0 FAIL／1 TODO（Git 對 HEAD 的大量未提交檔為基線前累積工作、非 A15 變更，A15 未 stage/commit）。9001 審查頁於本切片以單次 GET 實測 200、167,871 B（與切片 30 一致）可達，但未含 3 支變體（變體僅本機檔）；本切片未啟動任何伺服器。發布阻礙照舊：九王 DEV 玩家視覺驗收、99 檔＋3 變體玩家聽驗、真 iPad（觸控預算／長戰回收）三項未過；裁剪接線須另開授權切片並於活路徑複驗濾波縮放外觀（切片 32 已揭露），不得逕行推廣。收據 `scratch/muse-night-20261214/A15-orca-texture-optimization/35-final-audit.receipt.json`（`progress.json`）。

玩家 A/B（簡）：畫面——裁剪幀尚未接線、無活 A/B，先在仍可達時開 http://127.0.0.1:9001/ 判九王 DEV 本體（朝向／接地／比例）；音訊——於 9001 聽原版三檔，再以同音量播 `34-audio-qc/variants/` 同名變體逐支判太靜／剛好／太吵（幻影警告 +2 dB 後 RMS 仍低於警告中位數約 5.4 dB，多半屬波形密度問題而非再加增益）。

## 2026-12-15｜最終複核交接（A14 切片 30，含切片 29 試聽頁分組）：9001 預覽與 99 檔完整、零源碼變更不重跑回歸（待玩家驗收，iPad 未驗）

切片 29 已把 9001 索引音訊區自 mapping24 嚴格重組為關卡→主王→招式／角色（預警／出招命中／轉階段）99 卡（120 事件、13 共用檔徽章）、單一共享播放器（無 autoplay、逐檔手動、上一／下一檔）、僅 sessionStorage 的備註與可複製驗收摘要、動畫優先檢查清單與明列缺口（瀏覽器 34/34、實際播放＋解碼抽樣通過；只改 scratch builder 並重生 index25 至 167,871 B、serve25 未重啟、零正式路由變更）。切片 30 最終複核：切片 26 完整回歸（2026-12-15 12:28，2124 PASS／0 FAIL／1 TODO）之後 js／tests／assets／tools／index／service-worker／package 零檔變更（mtime 實掃），切片 27–29 亦只動 roadmap 與 scratch，故依條件不重跑完整回歸、沿用切片 26 基線；聚焦 gate24＋freeze＋cue-router 重跑 23/23、builder 語法 OK。操作員獨立 9001 實測：index 200（167,871 B）、10 條遊戲連結（Canvas 8999 九王合併＋九條固定 HD：8857×2、8960×2、8861、8862、8863、8864×2）全 200、99 支互異 mp3 路徑、harness24／mapping24／summary25／gate24 全 200、不存在音訊 404、四切片抽樣音訊 SHA 對盤；99 候選（18＋29＋31＋21）WAV／MP3／dev-runtime 副本 SHA 全數對回 synth 收據、99 支互異、mapping24 120 事件不變。未遇新缺陷、無推測性工作、未部署未推廣（HEAD、正式音訊凍結、平衡／時序／存檔皆未動）。未解決缺口照舊明列：玩家視覺驗收九王＋聽驗 99 檔、其餘七王未逐王真擊殺勝利、真 iPad（96 MiB 觸控預算選擇、蟹／姬長戰回收、解碼預載保留）、mapping24 不支撐 5 項、非最終波無倒地幀、蜘蛛 f72／f74 待拍板、>0 dBFS 正式峰值與 A6 另議；整合須玩家核准後另開授權切片。收據 `scratch/muse-night-20261214/A14-orca-review/30-final-check.receipt.json`（`progress.json`）。

## 2026-12-15｜真擊殺勝利倒地：雪獅＋言靈之核 Canvas／HD 四場真實終局演出實證（A14 切片 28，待玩家驗收，iPad 未驗）

切片 28 補切片 20 遺留的「真結局擊殺勝利序列畫倒地幀未觀測」：可行性查核先行——Boss Lab 尾王波次進入時 `jumpToBossWave` 已記錄前三波 defeated（`js/game.js:2819`），殺尾王即湊滿四波、`checkVictoryCondition` 成立，`startVictorySequence` 真實觸發；Boss Lab 既有「Boss 初始血量 %」（驗證範圍 1–100，`js/dev-boss-lab.js:73`）設 1%（母體 1400→起始 14）＋封印題取消＋玩家以既有 DEV 狀態 `read()` 回報的 Boss 座標 WASD 操縱接敵，武器以正式傷害路徑擊殺（面板證據：實扣 14、原始傷害 14.87–19.11、妖刀斬／天狐靈針／淨化靈陣，戰鬥 0.45–1.03 秒），全程未改機制、未碰學生存檔（瀏覽器僅 DEV／HD 審查命名空間鍵，新情境跑後丟棄），非最終波收尾行為未動。四場真實終局（雪嶺獅王 S6W4、言靈之核 S8W4，各 Canvas＋HD）皆達 `won`：每場 dying 呼叫 173–269 次、實體皆勝利分身本體（isClone、hp=1、final），collapse00 於勝利開始即畫（vanish=1、u=0 撐滿前 4.1 秒）、collapse01–04 依 vanish 由 1→0.04 在爆炸前約 1.1 秒依序畫出（HD：五檔 texSubImage2D 上傳各 1,769,472 B 與 summary gpu 事件一致；Canvas：269／259 次 drawImage 逐一對應 frame() 回傳），dying 跨度 5,172–5,240 ms 與 `VICTORY.explode=5.2` 相符，0 錯誤、0 null。截圖已檢視後依政策刪除（JSON 逐呼叫紀錄保留）：中段 vanish≈0.4–0.5 時倒地身影在爆炸特效與玩家重疊下偏淡（雪獅 Canvas 可見淡影），畫面可讀性屬玩家驗收項目，本切片只證「真實畫出」。切片 20 合成證據保留不取代：合成證五檔曾畫、本切片四場真擊殺畫同一批幀＋走完勝利→won 狀態機。其餘七王真擊殺勝利仍未逐王實跑（同路徑同 supports 邏輯，未宣稱）。收據 `scratch/muse-night-20261214/A14-orca-review/28-victory-path-short-check.receipt.json`（`progress.json`）。玩家驗收照舊：9001 入口逐王看畫面並聽 99 檔；iPad 驗證仍待，未推廣未部署。

## 2026-12-15｜觸控 96 MiB 紋理預算：Chromium 觸控模擬實證選擇＋預載解碼／延遲上傳分離（A14 切片 27，模擬限定，待玩家驗收，iPad 未驗）

切片 27 只查剩餘的行動效能風險（不用桌面掃描重跑）：以操作員 9001 既有 HD 路由唯讀＋短程 Chromium 觸控模擬實跑蟹將（iPad 裝置描述＋觸控 1100 雙情境）、沉舟幽姬（觸控 1100，同為 51 幀／90,243,072 B 解碼最大集）與言靈之核（觸控 1100，25 幀後期代表），桌面同視口同路線對照一場。五種情境的 `(any-pointer: coarse)` 探針（media-probe）證明治具可觸發觸控模式：四種觸控情境皆 true、桌面 false；`summary` 回讀預算觸控四場皆 100,663,296（96 MiB）、桌面對照 167,772,160（160 MiB）——96 MiB 選擇是實證而非程式推定（`js/hd2d/world.mjs:251`）。預載與上傳已分離：各王 `load()` 皆請求＋decode 全部計畫幀（蟹／姬 51 幀解碼影像常駐於模組 `loaded`，不受 GPU 96 MiB 治理；請求數在真實窗口結束時已達全數），GPU 上傳則只在實際畫出的姿勢延遲發生（真實窗口 8–20 支唯一上傳、全程每檔 ≤1 次）。觸控預算下 warm() 准入僅蟹 3–4／姬 8（其餘為常駐命中或預算跳過，已用上傳紀錄逐檔分類；桌面對照 29 全准入），言靈之核全計畫常駐 95.3–95.4 MiB 仍在預算內（淘汰 1、重傳 0）；畫圖路徑無准入閘門使常駐位元組在蟹／姬運行中衝過 96 MiB（取樣峰值蟹 123.6–124.9 MiB、姬結尾 116.5 MiB 仍超），trim 淘汰蟹 23–33／姬 33／言靈 1 後回落或再升，惟全部窗口 `reuploads=0`、逐檔上傳次數 ≤1——淘汰幀未在窗口內被重畫，長戰回收重傳成本仍屬未觀測。判定無 DEV 安全隔離缺陷、未改碼未動預算（軟預算行為位在正式 HD 共用路徑，改准入或預算屬明確禁止之生產效能變更；延遲解碼需生產渲染／遊戲同步呼叫端非同步化，非孤立 DEV 修復）：零錯誤、零 null hazard；聚焦 HD 閘門測試 4/4。收據 `scratch/muse-night-20261214/A14-orca-review/27-touch-budget-preflight.receipt.json`（`progress.json`）。玩家驗收照舊：9001 入口逐王看畫面並聽 99 檔；真 iPad 僅剩三項待驗——玩家 Safari 的 coarse 選擇、蟹／姬長戰回收淘汰幀的重傳頓挫與常駐超量（模擬觀測 116–125 MiB）壓力、51 幀解碼預載在裝置上的保留。本切片為 Chromium 模擬數據，不宣稱 iPad 表現、無 FPS 宣稱；未推廣未部署。

## 2026-12-15｜複驗收尾：切片 20–25 收據對盤＋9001 操作員預覽實測（A14 切片 26，待玩家驗收，iPad 未驗）

切片 26 補完 A13 未執行的切片 26（不重跑已完成工作、不新生成）：切片 20–25 六份收據與全部引用證據檔在盤齊全；99 支候選音效（18＋29＋31＋21）WAV／MP3 與 dev-runtime 副本 SHA256 全數對回各切片 synth 收據、99 支全互異；mapping24 的 120 事件（eventKey 全唯一）對回 99 支互異檔、21 項明載共用槽、0 盤漂移、unsupported 5 項照舊。正式音訊凍結未動：assets/audio、js/audio.js、director-audio-freeze 工具對 HEAD 乾淨且 mtime 早於切片 20，cue-router 為舊有未追蹤檔（mtime 12-14、切片 21–26 未改）；聚焦 gate24＋freeze＋cue-router 23/23（閘關零請求、120 連射去重、聲部上限、靜音／音量、壞檔備援一次皆在內），DEV 隔離存檔閘門測試於完整回歸內通過。9001 為操作員於 Orca 獨立啟動（12:26、非 Agent 子程序）：index 200、10 條遊戲連結（Canvas 合併＋九王固定 HD）全 200、99 支 audio 元素、harness24／mapping24／summary25／gate24 全 200、不存在音訊 404；Range 抽樣四檔（a21–a24 各一）serve25 回 200 全檔 audio/mpeg 且 SHA 對盤（此 scratch server 不支援 206、不影響播放），瀏覽器實播 s3-tengu-half-phase 至 ended（0.66 秒、0 錯誤）。自切片 20 回歸完成（10:37:38）起 js／tests／assets／tools 零檔變更（僅 roadmap 11:07），惟切片 20 未留源碼雜湊基線，依容錯分支完整回歸重跑一次：2124 PASS／0 FAIL／1 TODO，與切片 20 完全一致。收據 `scratch/muse-night-20261214/A14-orca-review/26-recover-final-regression.receipt.json`（`progress.json`）。玩家驗收照舊：9001 入口逐王看畫面並聽 99 檔；iPad 驗證仍待，九王與音效皆未推廣未部署。

## 2026-12-15｜九王候選動畫效能短測量＋綜合審查入口上線（A13 切片 25，待玩家驗收，iPad 未驗）

切片 25 以既有短程 HD Boss Lab 治具（自有固定埠 serve-tilt，跑後全關、使用者 8961 未動）量測九王：全幀 768×576、每幀解碼 1,769,472 B；runtime 幀數蟹／沉舟 51、山豬／鬼姬 34、蜘蛛 22、雪獅／鎮岸獅／骸武者／言靈 25（全幀解碼 38.9–90.2 MB／王、plan WebP 磁碟 4.34–13.23 MB）。真實短窗上傳每王 9–17 張且全唯一（重複上傳 0、null hazard 0、錯誤 0）；標記合成 sweep 對全部 292 幀走真實 `HD2D_V04R.warm`，第二 warm 全回 0（常駐重用、無重傳）。快取：HD 紋理 URL 鍵 w×h×4、桌面預算 160 MiB（觸控 96 MiB 見程式碼），觀測逐出／重傳全程 0、全幀熱載後場景常駐 104.8–163.2 MB；蟹將達桌面預算 97% 僅記錄為旗標（未改預算，觸控行為待真機資料）。frame() cadence p50 53–68 ms 為 headless 桌面治具數，不宣稱 iPad 效能；未發現缺陷、未改碼。綜合審查入口已上線：`http://127.0.0.1:9001/`（scratch serve25，代起 Canvas 8999 合併入口＋固定 HD 埠子程序，關閉 serve25 即全收尾），含九王合併 Canvas、九條 HD 固定連結、效能表與 99 檔音效試聽＋harness24；index／Canvas／HD 抽樣／音訊全 HTTP 200 驗證。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/25-perf-review-entry.receipt.json`（`progress.json`）。玩家驗收：開 9001 入口逐王看畫面並聽 99 檔；iPad 驗證仍待，九王與音效皆未推廣未部署。

## 2026-12-15｜S3–S8 攻擊音效整合驗證：120 事件對應 99 檔＋21 段缺口專屬警告／相位（A13 切片 24，待玩家聽驗）

切片 24 補齊切片 21–23 留在共用槽的缺口（runtime 有 warnOnce(beat)／phaseOnce 支撐處）：以確定性腳本（種子 2026122401–421，CC0/PD 實錄 SHA 對 A6＋竹林收據＋合成疊層）產出 21 段 DEV-only 候選（S3 半血相位；S4 十字／貫刺／封印警告＋封印爆發；S5 酒吞太鼓／十字／亂舞／夜行警告；S6 獅王冰爪／鐘環／風暴／雪崩／踏破警告；S7 渡船漲潮／魂燈／渡河警告；S8 之核陰陽／裂界／刻印／審判警告），峰值 −3.42～−3.34 dBFS、RMS −22.59～−15.00、0.54–0.66 秒、21 支 SHA 全異。建立精確對應表 `mapping24.json`：120 個 runtime 事件（逐列標 hook 與 beat 語意）→99 支互異候選檔（18＋29＋31＋21，SHA 對各切片收據全數驗證、0 未對應），21 項為收據明載的共用槽（保留招式／承載提案），其餘事件各有專屬檔；counter-window 鎖定靜音、風暴滑尾、牽引拉動、sakuraBloom 明列為來源不支撐。以隔離閘控 harness（scratch `gate24.js`，預設關、精確 opt-in，比照 cue-router warnOnce／impactOnce／phaseOnce 與 audio.js 0.12 秒冷卻／6 聲部＋P1 上限 3／靜音／音量夾限／壞檔備援一次）驗證：Node 聚焦 14/14、既有 freeze＋cue-router 9/9；瀏覽器（自有 8998 已關，請求／啟動／分析峰分開計）閘關 60 次火力＝0 音訊請求 0 啟動、120 rAF 同事件＝1 請求 1 啟動 1 結束（峰 0.6111）、8 並發上限 3 聲部（5 丟棄且 0 請求）、靜音 0/0 與零增益峰 0.0016 對照正常 0.5499、備援 404 只試一次、解碼抽樣 5/5。依 director-audio-freeze 不繞過：正式音訊／接線零改動、預設聲音不變，僅隔離 harness＋gitignored 新目錄 `a13-s3s8-boss24/`；未整合未推廣，待玩家聽驗後另行授權接線。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/24-audio-integration.receipt.json`（`progress.json`）。

## 2026-12-15｜S7 幽世渡口＋S8 黃泉攻擊音效候選 31 段 DEV 試聽（A13 切片 23，待玩家聽驗）

切片 23 續切片 21／22 模式稽核實際名冊：S7 鎮岸獅龜（soul-splash 序列三點）／水鏡巫女（spirit-tide 同步雙浪）／沉鐘鬼將守門（大沉鐘震波＋外擴環＋泥濘殘留，與岸獅共用 soul-splash 一對，鬼將目錄只有 arrival 檔）／渡船使（oar-sweep）；候選尾王 ferryman 六招（橫掃／引渡／漲潮／魂燈／牽引／渡河）在 cue-router 全塌進 c3a-v2-ghost-ferryman 一對，legacy 只補橫掃／漲潮，引渡／魂燈／牽引／渡河無 router 即靜音。S8 骸武者燈武士（game.js heavy-slash 特別路線，非其 cinder-burst 檔，實測 RMS −25.87 偏輕）／灰火祭姬（fault-line 同步十字）／玄巖墓蛇守門（四點序列追擊，與武者共用 cinder-burst 一對，墓蛇目錄只有 arrival 檔）／言靈之核人形尾王（eclipse 偏心環）；候選 yomiCore 六招（陰陽／裂界／刻印／幻影／血月／審判）全塌進 c3a-v2-language-core 一對，legacy 只補血月／審判。實測 33 支現行檔峰值渡口 −1.80～+0.95、黃泉最高 +1.48 dBFS、c3a −4.48～−8.05。以確定性腳本（種子 2026122301–331，CC0/PD 實錄 SHA 對 A6＋竹林收據＋水聲／滴聲／鏡鳴／悶鐘／玄武磨／刃刮合成，逐王色板分開）產出 31 段 DEV-only 候選（四渡逐王警告＋爆發破除沉鐘別名、逐招渡船爆發＋半血相位，橫掃沿用渡船使正式槽；四黃逐王警告＋爆發破除墓蛇別名、逐招之核爆發＋幻影警告＋半血相位，血月沿用 eclipse 槽），WAV 母帶＋MP3 鏡像，峰值 −3.41～−3.29 dBFS、RMS −15.43～−25.04、0.48–0.72 秒、31 支 SHA 全異；警告皆於預警起點播放、不拉長至預警秒數。依 director-audio-freeze 不繞過：未改正式音訊／接線，僅隔離試聽頁（自有 8997 已關）＋ gitignored 新目錄 `a13-s7s8-boss/`，瀏覽器 31/31 播至結束、0 錯誤，待玩家聽驗；未整合未推廣（切片 21／22 與 A6 待審項不取代）。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/23-s7-s8-boss-audio.receipt.json`（`progress.json`）。

## 2026-12-15｜S5 京都＋S6 雪寺攻擊音效候選 29 段 DEV 試聽（A13 切片 22，待玩家聽驗）

切片 22 續切片 21 模式稽核實際名冊：S5 四王（太鼓門將／錦幡伶／十字街鬼將／酒吞）正式共用 kyotoCrossing 逐 lane 警告／爆發，十字街以 audioId 別名太鼓檔（無自有檔）；候選尾王 shutenDraft 六招（鬼酒烈焰／百鬼太鼓／鬼祭十字／醉鬼亂舞／百鬼夜行／逢魔大祭）在 cue-router 全塌進 c3a-v2-shuten-doji 一對（大祭 counter-window 在 intro 相位鎖後靜音）。S6 霜鐘石將（內圈＋外環）與冰柱法僧守門（三段推進冰柱）共用 frost-bell 一對、雪衣姬 ice-gale、雪嶺獅王 blizzard-claws；候選 snowLion 六招（冰爪／霜鐘冰環／冰柱崩裂／白夜風暴／雪崩／冰獄踏破）全塌進 c3a-v2-snow-lion 一對或正式 blizzard 對。實測 18 支現行檔峰值正式 −2.32～+1.34 dBFS、c3a −5.38～−7.27（雪獅 impact RMS −25.45）。以確定性腳本（種子 2026122201–229，CC0/PD 實錄 SHA 對 A6＋竹林收據＋太鼓膜／鐘體模態／冰裂／布帛合成）產出 29 段 DEV-only 候選（四王逐王警告＋爆發破除十字街別名、逐王 shuten 爆發＋火焰警告＋大祭相位；四抗逐王警告＋爆發破除冰柱別名、逐招獅王爆發＋半血相位，冰柱崩裂沿用冰柱槽），WAV 母帶＋MP3 鏡像，峰值 −3.26～−3.50 dBFS、RMS −15.89～−23.01、0.40–0.72 秒、29 支 SHA 全異；警告皆於預警起點播放、不拉長至預警秒數。依 director-audio-freeze 不繞過：未改正式音訊／接線，僅隔離試聽頁（自有 8996 已關）＋ gitignored 新目錄 `a13-s5s6-boss/`，瀏覽器 29/29 播至結束、0 錯誤，待玩家聽驗；未整合未推廣（切片 21 與 A6 待審項不取代）。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/22-s5-s6-boss-audio.receipt.json`（`progress.json`）。

## 2026-12-15｜S3 花天狗＋S4 山豬／鬼姬／魅妖攻擊音效候選 18 段 DEV 試聽（A13 切片 21，待玩家聽驗）

切片 21 先稽核實際來源：S3 正式 sakuraRush／sakuraFan／sakuraBloom 與候選 tenguSweep／tenguCombo／Phantom／Storm／Dash 全共用 feather 命名的預警／發動對（game.js）或 c3a-v2-flower-tengu 一對（cue-router），而 VFX 實際是風刃；S4 山豬／鬼姬／尾王魅妖共用 bamboo-warden cut／shoots，bambooCharge 完全別名 cut 檔，尾王候選 prison／cross／pierce／seal 全塌進 cut 對且 phase 靜音。另實測現行 sakura／bamboo-warden 檔解碼峰值 +0.82～+3.20 dBFS（未動原檔）。以確定性腳本（種子 2026122101–118，CC0/PD 實錄來源 SHA 對 A6 收據 + 模態敲擊／風壓／碎土合成疊層）產出 18 段互不相同的 DEV-only 候選（風刃非羽毛、橫掃／突進／分身／風暴；斬擊分山豬重擊與鬼姬雙擊、筍冒分載體、prison／cross／pierce／seal 與 charge 各自獨立），WAV 母帶＋MP3 鏡像，解碼峰值 −3.30～−3.40 dBFS、RMS −16.3～−23.6、0.36–0.72 秒，無削波；逐招覆蓋與缺口（S3 半血相位、S4 cross/pierce 預警槽）見收據。依 director-audio-freeze 守門不繞過：未改任何正式音訊／接線，僅隔離試聽頁（自有 8995）＋ gitignored 新目錄 `a13-s3s4-boss/`，瀏覽器 18/18 播至結束、0錯誤，待玩家聽驗；未整合未推廣（A6 風刃 A/B 與山豬重踏仍為另一待審選項）。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/21-s3-s4-boss-audio.receipt.json`（`progress.json`）。

## 2026-12-15｜山豬攻擊 Canvas／HD 真實驗證＋九王死亡坍塌勝利分身缺陷修正（A13 切片 20，待玩家視覺驗收）

切片 20 以既有短程 Boss Lab 探針（自有埠 preview、使用者 8961 未動、截圖檢視後刪除）真實驗證切片 19 山豬修正：Canvas（8994）bambooCut／bambooShoots 三相位全畫出（280 次 frame＝280 次候選 drawImage、0 null、0 錯誤），HD s4br（8960）同三相位全畫出（250 次 spatial frame/box、25 張 texture、0 null、0 錯誤）；bambooCharge lane 無候選幀依設計回正式圖（窗口未觀測）。另實證新缺陷並修正：遊戲唯一的 dying 狀態是勝利演出分身（`dying:true`＋`isClone:true`），九王 motion 的 `supports()` 皆先拒絕 clone 使死亡坍塌幀在正式流程永不畫出——修正前 HD 合成治具勝利形狀九王全 null、理想對照正常坍塌；修正後 `supports()` 放行 dying 姿態（活體 clone／召喚／gatekeeper 仍 fail-closed），九王合成治具坍塌序列與 real HD texture 上傳（WebGL＋gpu 事件一致）皆成立。死亡證據為 synthetic fixture（精確勝利分身形狀），真實尾王擊殺勝利演出畫面仍未觀測，不宣稱自然通關驗證。聚焦 58/58、完整回歸 2124 PASS／0 FAIL／1 TODO。收據 `scratch/muse-night-20261214/A13-orca-boss-audio/20-boar-and-collapse.receipt.json`（`progress.json`）。玩家驗收：先看山豬攻擊幀（Canvas 合併入口選竹影第 1 波或 HD 8960 s4br），九王 HD 入口見 A12 切片 19 收據；蜘蛛 f72/f74 延伸仍待拍板，未推廣未部署，iPad 未驗。

## 2026-12-15｜複核交接：山豬 remaining 形狀缺陷實證修正＋合併 Canvas 新 preview 驗證（A12 切片 19，待玩家視覺驗收）

切片 19 複核 A11 切片 15 基線與 A12 切片 16–18 收據（不重跑已驗證工作、未新生成）：切片 16 標記的山豬同型疑似缺陷已實證並修正——正式 `BAMBOO_COMBAT` 的 bambooCut/bambooShoots hazard 全為 remaining 制（telegraph=warningDuration、active cut .28／shoots .22、recovery .72、boarCut .32、c3a shoots 1.20），無 t/duration；修正前 select() 對正式形狀全回 null（攻擊候選幀在 Canvas／HD 從未畫出，切片 06／14 窗口未觀測施放而遮蔽），與切片 16 鬼姬同型。修正比照鬼姬適配 remaining 形狀（保留 t/duration 備援），cache 升 -motion-2、測試補 shipped-shape 斷言；修正後單元證據正確選幀，瀏覽器攻擊重畫待玩家首觀（不宣稱已畫）。合併 Canvas 入口於自有新 preview（8993，跑後關閉、使用者 8961 未動）實測：九王合併參數 universal＋九閘全開＋非 HD、頁面 200、九 manifest 正確 referer 200／無 referer 403、山豬 active 幀 200。聚焦 58/58、完整回歸 2115 PASS／0 FAIL／1 TODO（源碼有變更故重跑一次）。逐王 HD 精確連結與證據／缺口表見收據 `scratch/muse-night-20261214/A12-orca-hd-continuation/19-review-handoff.receipt.json`（`progress.json`）。玩家驗收：合併 Canvas `?dev=1&bossLab=configure&tideCrab=1&shipwreckPrincess=1&bambooBoar=1&inkBambooWitch=1&kyotoCrossroads=1&snowBear=1&ferryLion=1&yomiLantern=1&yomiFinalLord=1` 逐王選波（先看山豬攻擊幀是否畫出），再依收據固定埠 HD 入口逐王判定；iPad 仍未驗、九王皆未推廣未部署，蜘蛛 f72/f74 延伸候選仍未整合待拍板。

## 2026-12-15｜客觀運動缺口定向處理：蟹將 reverse 峰值／骸武者中段揮擊新策略退件、蜘蛛死亡重挑候選（A12 切片 18，待玩家視覺驗收）

切片 18 只處理客觀破損／不完整相位（先讀 A11 收據與退件證據，優先重挑既有母帶）：蟹將 tidalFan-reverse 精確峰值在原母帶 src62–86 爪出左界（margin 0），已驗收幀以 src56/59/89 鄰幀遞進替代；查明兩次退件策略（66% 寬掃→正面漂移＋margin 15；55% 緊湊＋停格姿→凍結 f52–92＋回縮後 margin 7）後，以全新策略生成一次可逆候選（45% 參考右偏 +70px、連續掃擊無停頓段、seed 2026121801）：源邊距 ≥139px 且無正面漂移，但延伸段 f54–81 再度凍結（MAD 0.47–1.77），且回原尺寸需 2.42× 放大使延伸寬 1066px 超出 768 畫布——退件保留證據、已驗收幀不變，三策略已耗盡不再盲試。骸武者 heavySlash 無乾淨中段揮擊幀（A11 f53–54 重影塗抹，A12 親查）；新慢速策略（揮擊拉長至 1.9–3.1s＋斜向停格，seed 2026121802）生成後掃描 f48–62 出現扭轉鞭打姿與觸邊（margin 0、銳度 352–388）——退件，已驗收幀不變。京都蜘蛛死亡改採重挑（不生成）：母帶 f64–100 掃描得 f72（margin 9）／f74（margin 7）為 collapse02 之後乾淨遞進幀（f80+ 為母帶裁切尾段），候選封存在 A12 `18-spider-death-scan/`，未整合（FRAME_PLAN／清冊／測試變更待玩家拍板）。本機 ComfyUI H3 僅 2 次序行作業、聚焦測試三王 15/15 通過、佇列清空；未推廣未部署，收據 `scratch/muse-night-20261214/A12-orca-hd-continuation/progress.json`（`18-objective-motion-gaps.receipt.json`）。玩家驗收：看蜘蛛 f72/f74 候選決定是否延伸死亡序列；蟹將 reverse 峰值與武者中段揮擊建議維持現行已驗收幀，或另行指示不同製作法。

## 2026-12-15｜雪獅／鎮岸獅／骸武者／言靈 HD-2D 實瀏覽器繪製驗證＋尾王 shipped-review 路線（A12 切片 17，待玩家視覺驗收）

切片 17 以切片 16 探針流程（`A12-orca-hd-continuation/hd17-run.cjs`：包裝 motion frame()/box()、WebGL 候選 texture 上傳、HD summary gpu boss events）自有固定埠實跑四王（使用者 8961 未動）：鎮岸獅 8863 v11——現行入口 formal soulSplash 三相位全畫出（moveId=null、15 texture、0 null、0 錯誤），骸武者 8864 v12 W1 同理 heavySlash 三相位全畫出（15 texture），此二非尾王在 bossMechanics 入口下仍發正式招式，無缺陷、未改動。雪獅（S6 尾王）與言靈之核（S8 尾王）在 bossMechanics 入口下攻擊全為候選招式（雪獅 snowTemple moveId 624 次 null、言靈 yomiCore 598 次 null，依設計 fail-closed 回正式待機圖，攻擊候選幀在 HD 原本不可達），故新增窄域 loopback shipped-review 路線（`js/dev-mode.js lateStageShippedReview`：精確五參數、無 bossMechanics、專屬隔離 DEV 存檔，機制/時序/正式與預設路線不變）：雪獅 8862 `?dev=1&bossLab=configure&hd2d=v10&hdShippedReview=1&snowBear=1`、言靈 8864 `?dev=1&bossLab=configure&hd2d=v12&hdShippedReview=1&yomiFinalLord=1`，重跑後 blizzardClaws／eclipse 三相位全於 HD 畫出（16／15 texture、0 null、0 錯誤）。負例（LAN／錯埠／值 2／重複／參數不符／review+bossMechanics 並存等）全 fail-closed 已鎖測試。聚焦 56/56、完整回歸 2115 PASS／0 FAIL／1 TODO。截圖檢視後依政策刪除，收據 `scratch/muse-night-20261214/A12-orca-hd-continuation/progress.json`（`17-hd-s6-s7-s8.receipt.json`）。玩家驗收：四王固定埠 HD 入口逐王看朝向／色彩／接地與比例（鎮岸獅攻擊幀被自身特效環遮擋部分）；四王 death 幀瀏覽器皆未觀測（單元已覆蓋），言靈半血 fault-line 追擊 lane 依設計仍 fail-closed。切片 16 標記的山豬同型 select() 疑似缺陷仍待後續切片實測修正。未推廣未部署。

## 2026-12-15｜沉舟／鬼姬／蜘蛛 HD-2D 實瀏覽器繪製驗證＋鬼姬攻擊相位缺陷修正（A12 切片 16，待玩家視覺驗收）

切片 16 以 A11 gap14 流程加強探針（`A12-orca-hd-continuation/hd16-run.cjs`：包裝 motion frame()/box()、攔截 WebGL 候選圖 texSubImage2D 上傳、讀 HD summary gpu boss events），在自有已確認空閒的固定埠實跑三王（使用者 8961 未動、跑後已關）：沉舟幽姬 8857 v07 雨港 W2——HD-2D backend、487 次 spatial frame/box 呼叫、41 張候選 texture 上傳、rainVortex／tidalFan／tidalFan-reverse／tide 三相位齊（tidalFan recovery 與 death 未觀測）、雙朝向、ground anchor bottom_y 記錄齊、0 錯誤；京都蜘蛛 8861 v09 W3——466 次呼叫、crossing 三相位、14 張 texture、雙朝向、攻擊截圖見蜘蛛腳爪接地於十字圈、0 錯誤，無缺陷。墨竹鬼姬 8960 s4br W2 實測發現已驗證缺陷並修正：官方 bambooCut／bambooShoots hazard 是 remaining 制（無 t/duration），舊 `select()` 要求 duration>0，實跑 204 次攻擊相位回 null、候選攻擊幀從未畫出（切片 08 因窗口未觀測施放、單元測試用捏造 t/duration 形狀未發現）。修正依 `js/bamboo-combat.js` 實際時序適配 remaining 形狀（warningDuration、cut 1.05/.28/.72、shoots .34/.22/.72、c3a recovery 1.20），保留 t/duration 備援，cache 升 -motion-2，測試補 shipped-shape 斷言；同埠重跑 cut/shoots 三相位全畫出、24 texture、0 錯誤。聚焦 17/17（三王 motion＋HD 閘門）。截圖檢視後依政策刪除，收據 `scratch/muse-night-20261214/A12-orca-hd-continuation/progress.json`（`16-hd-s2-s4-s5.receipt.json`）。玩家驗收：三王固定埠 HD 入口逐王看朝向／色彩／接地（沉舟截圖被自身特效遮擋，朝向待實機）；三王 death 幀瀏覽器皆未觀測（單元已覆蓋）。同型 t/duration 寫法亦存在於山豬 motion（僅程式碼推定、未實測），建議後續切片同法實測再修；雪獅／鎮岸獅／骸武者／言靈 HD 瀏覽器繪製仍缺。未推廣未部署。

## 2026-12-15｜九王 DEV 候選集中複驗＋驗收清單交付（A11 切片 15-review，待玩家視覺驗收）

切片 15 複驗（不重跑已驗證工作、未新生成美術、未改程式）：聚焦 56/56（九王 motion＋HD 閘門＋review-fixes）、完整回歸 2113 PASS／0 FAIL／1 TODO。新增實測（`review15/probe-review15.cjs`，自有 serve-tilt 8991 已關閉）：九王 Canvas 組合 `?dev=1&bossLab=configure&<王>=1` 皆 universal＋motion gate，九參全開的單一 consolidated Canvas 入口亦成立（同一 preview 切波次即可），LAN／值 2／重複參數／缺 dev 負例全 fail-closed；九王 manifest 幀與磁碟檔全數存在且經 serve 以正確 referer 回 200、無 referer／錯 referer 回 403。唯一「異常」是四王（雪獅／鎮岸獅／骸武者／言靈之核）dev-runtime 目錄內各 3 張未被任何程式引用的 `__sprite__` 複本（idle/action/windup，正式圖在 `assets/img/`）恆 403——正確 fail-closed，非缺陷，原樣保留。HD 入口維持逐王固定埠：蟹將／沉舟 8857 v07、山豬／鬼姬 8960（或 8860）s4br＋`bossMechanics=1`、蜘蛛 8861 v09、雪獅 8862 v10、鎮岸獅 8863 v11、骸武者／言靈 8864 v12（後三者＋雪獅需 `bossMechanics=1`，其下候選招式依設計 fail-closed 回待機圖）；HD 實瀏覽器只驗過山豬／蟹將（切片 14），其餘六王僅閘門單元＋本次 serve 實測。玩家驗收（完整逐王表：波次、contact sheet 主要判定點、幀數見 `progress.json` 切片 15）：自起 preview（勿用既有舊程序，如 8961）以空閒埠 `node tools/serve-tilt.cjs`，Canvas 開 `?dev=1&bossLab=configure&tideCrab=1&shipwreckPrincess=1&bambooBoar=1&inkBambooWitch=1&kyotoCrossroads=1&snowBear=1&ferryLion=1&yomiLantern=1&yomiFinalLord=1` 逐王選波（雨港1/2、竹影1/2、京都3、雪燈4、渡口1、黃泉1/4），先看各王目錄 contact sheets 再進場判定；HD 另依上列固定埠逐王開。蟹將 reverse 精確峰值幀仍缺（兩次退件保留）、iPad 未驗、九王皆未推廣未部署。

## 2026-12-15｜HD 閘門缺口修正＋山豬／蟹將 HD-2D 實瀏覽器驗證（A11 切片 14-gap-check，待玩家視覺驗收）

切片 14 盤點 A10+A11 收據後發現並修正一項已驗證的整合缺陷：S4 HD Boss Lab 的 s4br 精確組合（`p.size===4`）不容忍 `bambooBoar`／`inkBambooWitch` 動作參數，該兩王的 HD spatial 分支在任何 HD 入口皆不可達（探針實測 `hd2dLabVersion=null`，其餘七王正常）。修正 `isBambooBRBossLabHD2D` 容忍恰一個動作參數（值 1、單次、同綁 8860/8960），新增 `tests/dev-mode-hd-motion-gates.test.cjs` 鎖定九王 HD 閘門組合與 s4br 負例。實瀏覽器驗證（自有 preview 已關閉、8961 未動）：竹甲山豬 8960 s4br Boss Lab 實際掛載 HD、35 個候選幀請求、0 錯誤、截圖檢視見候選山豬精靈於 HD 竹林場景；潮甲蟹將 8857 v07 實際掛載、52 個候選請求、0 錯誤、精靈已於 HD 雨港場景畫出（該幀受擊白閃偏白，待玩家實機判定色彩）。其餘七王 HD 組合僅單元閘門驗證未瀏覽器畫出；雪獅／言靈之核 BossLab HD 入口強制 bossMechanics，尾王候選招式依設計 fail-closed。未重生任何退件美術（蟹將 reverse 精確峰值幀仍缺，兩次退件策略保留），正式待機圖（如山豬 09a8e7c6）未變。驗證：聚焦閘門 23/23、完整回歸 2113 PASS／0 FAIL／1 TODO；截圖依政策檢視後刪除，收據 `scratch/muse-night-20261214/A11-orca-continuation/progress.json`（gap14/）。玩家驗收：山豬開 8960 `?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1&bambooBoar=1` 選竹影第 1 波；蟹將開 8857 `?dev=1&bossLab=configure&hd2d=v07&tideCrab=1` 選雨港第 1 波，判定朝向與受擊色彩。

## 2026-12-15｜黃泉邪神・言靈之核（人形最終魔王）實錄動作 DEV 整合（A11 切片 13-final，待玩家視覺驗收）

切片 13-final（A11 最終王，契約六王全數完成）以本機 ComfyUI H3 為言靈之核（`yomi-word-soul-core`，S8 黃泉 W4 尾王，高度 276，正式招式 `eclipse` 赤月環：`late-stage-combat` lane.art=eclipse，warning 1.34（半血第二環 .98）、active .32、recovery .54）用核准母圖 `underworld-final-lord.png`（SHA256 `9f95942b…`）生成實錄母片並 DEV 整合（gate `?dev=1&yomiFinalLord=1`，新模組 `js/boss-yomi-word-soul-core-motion.js`，REF_VISIBLE_H 436）：金角、花髮飾、巨白毛領、金念珠、紅結流蘇、紫焰鬼火全程附著，bottom_y 同比例對齊。五段皆首試成功；eclipse/hurt 自同一母片重挑（收據保留）：active 改用 f64 壓入起勢扭身（臉可見）→f68/f72 壓地持幀（最乾淨 semi .0295/.0412）、recovery f99 起身、hurt f36 回縮起勢；f62 重影手／f65 塗抹袖口排除封存（active 無乾淨中段壓擊幀，壓地幀臉埋入長髮且紫焰圍成大環為主要玩家判定點）。半血 fault-line 追擊 lane、地形 fallback lane 與 bossMechanics 候選招式（moveId）fail-closed 回核准待機圖——僅正式 eclipse lane 對映。25 幀入用（flat 清冊 5,981,436 bytes）。驗證：聚焦 5/5、完整回歸 2111 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（黃泉第 4 波、未勾封印題，8982 自有 preview 已關閉）Canvas 畫出 idle／walk／hurt01 與 eclipse windup00–02→active00–02→recovery00–01 全序列共 81 draws、0 pageerror（未觀測 idle01–03／walk02／hurt00／death，單元選擇已覆蓋），serve 門禁無／錯 referer 403、正確 200。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖 SHA256（66721bba…）與五段母片未變，候選未推廣、未部署，收據 `yomi-final-lord-motion/integration-slice13-receipt.json`。玩家驗收：看 `yomi-final-lord-motion/contact-eclipse.png`（壓地幀 f68/f72 臉埋髮＋紫焰環）／`contact-eclipse-scanfine.png`（排除的 f62／f65 塗抹幀）／`contact-hurt.png`／`contact-death.png`，並以自由埠啟動 serve-tilt 後開 `?dev=1&bossLab=configure&yomiFinalLord=1` 選黃泉第 4 波。A11 六王（墨竹鬼姬、京都十字蜘蛛、雪嶺獅王、靈河鎮岸獅、冥門骸武者、言靈之核）實錄動作 DEV 整合至此全數完成，皆待玩家視覺驗收，無一推廣。

## 2026-12-15｜冥門骸武者（提燈武者）實錄動作 DEV 整合（A11 切片 12，待玩家視覺驗收）

切片 12 以本機 ComfyUI H3 為冥門骸武者（`yomi-grave-samurai`，S8 黃泉 W1，高度 231，正式招式為前向長條重斬 `heavy-slash`：`cinder-burst` 非圓形 lane `round===false && rx!==ry`，warning 1.04s、active .32s、recovery .54s）用核准母圖 `underworld-lantern-warrior.png`（SHA256 `e180f760…`）生成實錄母片並 DEV 整合（gate `?dev=1&yomiLantern=1`，新模組 `js/boss-yomi-grave-samurai-motion.js`，REF_VISIBLE_H 358）：寬笠、念珠、金色三巴徽、爪手、雙石燈 staff 全程附著，bottom_y 同比例對齊。heavySlash 自同一母片重挑 windup f24／f36／f52（舉起→高舉峰值→持幀）與 active f58／f66／f81（撞擊抵達→壓地→持幀），恢復沿用 f92／f117；f53–57 掃描確認為塗抹／重影過渡幀，已排除封存（active 無乾淨中段揮擊幀，f58 為撞擊抵達姿，玩家主要判定點），未重生。圓形 cinder-burst、bossMechanics 候選招式（moveId）、同招式 gatekeeper 墓蛇 fail-closed 回核准待機圖。25 幀入用（flat 清冊 5,033,482 bytes）。驗證：聚焦 5/5、完整回歸 2106 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（黃泉第 1 波、未勾封印題，8981 自有 preview 已關閉）Canvas 畫出 idle／walk／hurt01 與 heavySlash windup00–02→active00–02→recovery00–01 全序列共 82 draws、0 pageerror（未觀測 idle01–03／walk02／hurt00／death，單元選擇已覆蓋），serve 門禁無／錯 referer 403、正確 200。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖與五段母片未變，候選未推廣、未部署，收據 `yomi-lantern-motion/integration-slice12-receipt.json`。玩家驗收：看 `yomi-lantern-motion/contact-heavySlash.png`（含 f58 撞擊姿與排除的 f53–57 塗抹幀見 `contact-heavySlash-scanfine.png`）／`contact-hurt.png`／`contact-death.png`，並以自由埠啟動 serve-tilt 後開 `?dev=1&bossLab=configure&yomiLantern=1` 選黃泉第 1 波。

## 2026-12-15｜靈河鎮岸獅（河龜獅）實錄動作 DEV 整合（A11 切片 11，待玩家視覺驗收）

切片 11 以本機 ComfyUI H3 為靈河鎮岸獅（`ferry-shore-lion`，S7 幽世渡口 W1，顯示高度 240——`late-stage-art` 的 stageSpriteHeight 覆寫值而非 roster 213，正式招式 `soul-splash` 三點靈水柱；與 drowned-turtle 小怪嚴格區分，`gatekeeper`／沉鐘鬼將同招式亦 fail-closed）用核准母圖 `river-turtle.png`（SHA256 `d196fff4…`）生成實錄母片並 DEV 整合（gate `?dev=1&ferryLion=1`，新模組 `js/boss-ferry-lion-motion.js`，REF_VISIBLE_H 350）：idle 首版比例飄移（~536px 對其餘各段 ~350px）與 hurt 首版轉正面直立兩段退件保留、改用各一次定向重生（idleV2 同比例框定、hurtV2 鎖側面四足回縮）；soulSplash 自同一母片重挑 f30 緊縮／f36–39 舉爪峰值（bottom_y 519）／f54 砸下／f63–72 壓地（掃描收據保留）。25 幀入用（flat 清冊 4,466,268 bytes）：相位配接正式 hazard remaining 制（telegraph=lane.warning 1.04/.76/.76、active .32s、recovery=lane.recovery ?? .54s）；bossMechanics 候選招式（帶 moveId）fail-closed 回核准待機圖，背上鳥居／石燈／楓葉／青焰／繩結流蘇全程附著隨 bottom_y 同比例對齊。驗證：聚焦七王 35/35、完整回歸 2101 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（幽世渡口第 1 波、未勾封印題，8980 自有 preview 已關閉）Canvas 畫出 idle／walk／hurt01／soulSplash windup→active00–02→recovery00–01 共 85 draws、0 pageerror（未觀測 idle01–03／walk02／hurt00／death，單元選擇已覆蓋），serve 門禁無／錯 referer 403、正確 200。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖 SHA256（c79927bd…）與七段母片（含退件兩段）未變，候選未推廣、未部署，收據 `ferry-turtle-motion/integration-slice11-receipt.json`。玩家驗收：看 `ferry-turtle-motion/contact-soulSplash.png`（active 幀頭縮入鬃毛、獅面側profile不如原稿清晰是主要判定點）／`contact-hurt.png`（v1 退件）／`contact-hurtV2.png`（採用）／`contact-idle.png`（v1 比例退件），並以自由埠啟動 serve-tilt 後開 `?dev=1&bossLab=configure&ferryLion=1` 選幽世渡口第 1 波。

## 2026-12-15｜雪嶺獅王（雙足白熊）實錄動作 DEV 整合（A11 切片 10，待玩家視覺驗收）

切片 10 以本機 ComfyUI H3 為雪嶺獅王（`snow-mountain-lion`，S6 W4 尾王，高度 259，正式招式 `blizzard-claws`）用核准母圖 `snow-bear-biped.png`（SHA256 `847a0445…`）生成 5 段實錄母片（blizzardClaws／idle／walk／hurt／death，種子與 SHA256 收據保留），並以 DEV gate `?dev=1&snowBear=1` 依蜘蛛 fail-closed 模式接入 Canvas／HD-2D（新模組 `js/boss-snow-bear-motion.js`，REF_VISIBLE_H 402）：相位配接正式 hazard 的 remaining 制（telegraph=lane.warning 1.19/.91/.84 逐 lane、active .32s、recovery=lane.recovery ?? .50s）；bossMechanics 候選招式（帶 moveId）在此 gate 下 fail-closed 回核准待機圖，不冒稱正式相位。25／28 幀入用（flat 清冊 4,337,742 bytes）：active 從同一母片重挑 f56 舉爪峰值／f64 揮擊中段／f72 下壓、hurt 重挑 f36 起勢／f40 峰值（margin 皆 42）；一次定向重生 v2（單爪＋側面鎖頭）因 active 轉四足爬姿遭退件，母片完整保留。驗證：聚焦六王 30/30、完整回歸 2096 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（雪燈山寺第 4 波、未勾封印題，8979 自有 preview）Canvas 畫出 idle／walk／hurt01／blizzardClaws windup→active00–02→recovery00–01 共 76 draws、0 pageerror（早退出口未觀測 hurt00／death，單元選擇已覆蓋），serve 門禁無／錯 referer 403、正確 200。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖 SHA256（fa176863…）與六段母片未變，候選未推廣、未部署，收據 `snow-bear-motion/integration-slice10-receipt.json`。玩家驗收：看 `snow-bear-motion/contact-blizzardClaws.png`（舉爪幀臉轉正面微笑與核准側面獠牙不符是主要判定點）／`contact-death.png`，並以自由埠啟動 serve-tilt 後開 `?dev=1&bossLab=configure&snowBear=1` 選雪燈山寺第 4 波。

## 2026-12-15｜京都十字街蜘蛛 DEV 整合（A11 切片 09，待玩家視覺驗收）

切片 09 完成切片 08 未整合的京都蜘蛛（`kyoto-crossroads-boss`，S5 W3 gatekeeper，高度 219，實際招式 `kyotoCrossing`）：以 DEV gate `?dev=1&kyotoCrossroads=1` 依沉舟／山豬／鬼姬 fail-closed 模式接入 Canvas／HD-2D（新模組 `js/boss-kyoto-crossroads-motion.js`，REF_VISIBLE_H 438）。相位配接實際 hazard 的 remaining 制（telegraph=lane.warning 1.12s 逐 lane、active .32s、recovery .50s），不抄 t/duration。22／28 幀入用（flat 清冊 5,173,772 bytes）：hurt 不重新生成，改從同一母片重挑 frame32/36（真 alpha margin 46/33px，峰值回縮）取代觸邊的 slice08 hurt01/recovery00；death 只用 collapse00–02（03/04 觸邊 cropped 排除、02 已全攤平持幀）；crossing active01 俯視漂移排除，active 用 active00＋active02。腳爪接地與背上絲網／紫藤隨本體同比例 bottom_y 對齊，不逐幀拉伸。驗證：聚焦五王 25/25、完整回歸 2091 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（百鬼京都第 3 波、未勾封印題，8978 自有 preview）Canvas 畫出 idle／walk／hurt01／crossing windup→active00→active02→recovery00 共 74 draws、0 pageerror（早退出口未觀測 recovery01／death，單元選擇已覆蓋），serve 門禁無／錯 referer 403、正確 200。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖 SHA256（dc8361e8…）與五段母片未變，候選未推廣、未部署，收據 `kyoto-spider-motion/integration-slice09-receipt.json`（註：8977 當時被另一 node 程序占用未動，本切片用 8978 並已關閉）。玩家驗收：看 `kyoto-spider-motion/contact-crossing.png`／`contact-hurt-repick.png`／`contact-death.png`，並以自由埠啟動 serve-tilt 後開 `?dev=1&bossLab=configure&kyotoCrossroads=1` 選百鬼京都第 3 波。

## 2026-12-15｜墨竹鬼姬 hurt v2 採納＋DEV 整合＋京都蜘蛛母片開工（A11 切片 08，待玩家視覺驗收）

切片 08 先完成墨竹鬼姬整合：hurt 一次定向重生（violent snap-back、種子 2026171011、母片 `070bf739…`）經代理看 contact sheet 明顯優於 v1 近靜止幀，已取代 runtime hurt 三幀（v1 母片保留）；bambooShoots v2（低位前壓策略）仍 overhead＋側蹲漂移，退件保留 v1。隨後以 DEV gate `?dev=1&inkBambooWitch=1` 依沉舟／山豬 fail-closed 模式接入 Canvas／HD-2D（新模組 `js/boss-ink-bamboo-witch-motion.js`，34／37 幀入用，flat 清冊由切片 07 收據重建，總 6,252,808 bytes），serve 門禁實測無／錯 referer 403、正確 200。驗證：聚焦 20/20（四王）、完整回歸 2086 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（竹影迷宮第 2 波、未勾封印題）Canvas 畫出 idle／walk／hurt 共 981 draws、0 pageerror（50 秒窗口未觀測 bambooCut／bambooShoots 施放，單位選擇邏輯已覆蓋）。HD spatial 已接線未瀏覽器驗證、iPad 未驗，正式待機圖 SHA256（fe865e8f…）未變，候選未推廣、未部署，收據 `ink-bamboo-witch-motion/integration-slice08-receipt.json`。同切片續啟京都蜘蛛（`kyoto-crossroads-boss`，S5 W3 gatekeeper，實際招式 `kyotoCrossing` 十字封街，高度 219）5 段母片＋28 幀 staging 至 `art/dev-runtime/img/enemies/kyoto-crossroads-boss/`：idle／walk 可用，crossing active01 俯視漂移、hurt01／death 末幀觸邊＋death 攤平漂移皆已標記缺口，未整合，母片全保留於 `kyoto-spider-motion/`。玩家驗收：墨竹鬼姬看 `contact-bambooShoots.png`／`contact-hurt-v2.png` 並以 `?dev=1&bossLab=configure&inkBambooWitch=1` 選竹影迷宮第 2 波；蜘蛛看 `kyoto-spider-motion/contact-*.png` 決定 hurt／death 是否以小比例參考重生。

## 2026-12-15｜墨竹鬼姬實錄動作母片＋抽幀（A11 切片 07，未整合，待玩家視覺驗收）

A11 切片 07 以本機 ComfyUI H3 複用 A10 沉舟幽姬腳本，為墨竹鬼姬（`ink-bamboo-witch`，母稿 `bamboo-princess.png`）生成 6 段實錄母片（bambooCut／bambooShoots／idle／walk／hurt／death，各首試成功、種子與 SHA256 收據保留於 `ink-bamboo-witch-motion/`），抽出 37 張透明 WebP 置於 gitignore 的 `art/dev-runtime/img/enemies/ink-bamboo-witch/`。代理初看 contact sheets：idle／walk／death 可用，bambooCut 追擊幀可讀，bambooShoots 動作幀有側身蹲姿漂移、hurt 近靜止可讀性弱，皆待玩家判定；本切片未接遊戲（DEV 整合留待下切片）、未推廣、未部署，正式待機圖未變。收據 `scratch/muse-night-20261214/A11-orca-continuation/progress.json`。

## 2026-12-15｜竹甲山豬 bambooCut 第三策略生成＋DEV 整合（切片 06，待玩家視覺驗收）

切片 06 以新策略重生竹甲山豬 bambooCut：改「橫掃」為同側面低頭前刺（種子 2026126601、39.1s、母片 `37694a71…`），active 四幀全程側面三-quarter、不再轉正面（代理看 contact sheet，非玩家驗收；動作讀感較原橫掃更像下刺），十幀取代 runtime 舊幀、`missing_states`/`excluded_frames` 清空（37 幀／7,144,962 bytes）。隨後以 DEV gate `?dev=1&bambooBoar=1` 依沉舟幽姬 fail-closed 模式接入 Canvas／HD-2D（新模組 `js/boss-bamboo-boar-motion.js`，34／37 幀入用），serve 門禁實測無 referer 403、正確 200。驗證：聚焦 15/15（含蟹／姬）、完整回歸 2081 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（竹影迷宮第 1 波、未勾封印題）Canvas 畫出 idle／walk／hurt 共 1008 draws、0 pageerror（50 秒窗口內未觀測 bambooCut／bambooShoots 施放，單位選擇邏輯已覆蓋）。HD spatial 已接線未實測、iPad 未驗，正式待機圖 SHA256（09a8e7c6）與退件 v2 母片未變，候選未推廣、未部署。收據 `bamboo-boar-motion/integration-slice06-receipt.json`。玩家驗收：8975 Canvas `?dev=1&bossLab=configure&bambooBoar=1` 選竹影迷宮第 1 波，並看 `contact-bambooCut-v3.png` 判定前刺讀感是否可接受。

## 2026-12-15｜沉舟幽姬實錄動作 DEV 候選整合＋A10 夜間批次收尾（切片 04–05，待玩家視覺驗收）

A10 切片 04 以本機 ComfyUI H3 實錄生成沉舟幽姬 8 段母片（tidalFan／tide／rainVortex／tidalFan-reverse／idle／walk／hurt／death，母片與 prompt／seed 收據保留於 `shipwreck-motion/videos/`），抽幀 56 張置於 gitignore 的 `art/dev-runtime/img/enemies/shipwreck-princess/`；竹甲山豬 6 段母片同法抽幀 32 張暫存 `bamboo-boar/`，惟 bambooCut active 兩次嘗試皆正面漂移，該相位明確缺件（manifest `missing_states`／`excluded_frames` 記錄，退件母片保留為證據），未盲目第三試、未整合。切片 05（收尾）將沉舟幽姬以 DEV gate `?dev=1&shipwreckPrincess=1` 接入既有 Canvas／HD-2D loader（新模組 `js/boss-shipwreck-princess-motion.js`，沿用潮甲蟹將 fail-closed 模式：gate 關閉／缺圖／shield／clone 回已核准待機圖；51／56 幀入用，4 neutral 與 1 hurt recovery 依計畫不使用），serve-tilt referer 門禁實測無／錯 referer 403、正確 200。驗證：聚焦測試新增 5/5（含潮甲蟹將共 10/10），現行完整回歸 2076 PASS／0 FAIL／1 TODO；瀏覽器 Boss Lab（雨港第 2 波、未勾封印題）Canvas 實際王身連續畫出 idle→walk→hurt→rainVortex windup／active／recovery，0 pageerror（觀察窗口內未見 tidalFan，單位選擇邏輯已覆蓋）。HD-2D spatial 分支已接線但未瀏覽器驗證，朝向鏡射待玩家實機核對；三位 Boss 正式待機圖 SHA256 與全部母片經核對未變，潮甲蟹將 reverse 精確峰值幀與竹甲山豬 bambooCut active 仍缺，iPad 未驗，玩家視覺驗收未做，候選未推廣、未部署。收據 `shipwreck-motion/integration-slice05-receipt.json`、playability 見 progress.json。玩家集中驗收：8974 Canvas `?dev=1&bossLab=configure&shipwreckPrincess=1`；HD-2D 需先以正確 port 的 v07 Lab 開啟並加 `shipwreckPrincess=1`。下一步優先：玩家看 contact sheets 後決定沉舟幽姬是否保留、竹甲山豬 bambooCut 是否換策略重生（例如小比例參考），其餘九王候選（墨竹鬼姬等）尚未開始生成。

## 2026-12-15｜潮甲蟹將實錄動作 DEV 候選整合（Canvas 已實測，HD 待玩家核對）

A10 切片 02：切片 01 的實際影片抽幀（51 張可用幀、13,228,748 bytes）置於 gitignore 的 `art/dev-runtime/img/enemies/tide-crab/`，新模組 `js/boss-tide-crab-motion.js` 以既有 hazard phase／sweepPass 驅動（tidalFan 正掃→反掃含 `.25s` 間隔預警、tide、rainVortex、walk/idle、flash→hurt、dying→death），全畫布同比例、每幀 bottom_y 只平移對齊腳底，不逐幀縮放。DEV gate `?dev=1&tideCrab=1`（迴環限定，Boss Lab configure 可容忍該參數）；gate 關閉、缺圖、shield/clone 一律 fail-closed 回已核准待機圖，正式入口與平衡未動。serve-tilt 對候選檔採 referer 門禁（無／錯 referer 403、正確 200）。切片 01 標記不可用的 4 張峰值幀（強 alpha margin 0px，源片即被裁）未能補回：改自同一母片重抽相鄰完好幀（tide src58、reverse src56/src59/src89，margin 9–36px）填補槽位，峰值瞬間仍缺，見 runtime manifest `missing_states`，不宣稱完整。驗證：聚焦 5/5、現行完整回歸 2071 PASS／0 FAIL／1 TODO 兩輪；瀏覽器 Boss Lab（雨港第 1 波、未勾封印題）Canvas 實際王身連續畫出 idle→walk→hurt→tidalFan windup/active→reverse windup/active，0 pageerror。HD-2D spatial 分支已接線並有來源／單元斷言，但無頭 HD Lab 戰鬥未推進到王身 texture 上傳，未驗證，待玩家實機（8857 v07 HD Lab）核對朝向後再議推廣；玩家視覺驗收亦未做，候選未推廣、未部署。收據 `scratch/muse-night-20261214/A10-orca-night/tide-crab-motion/integration-receipt.json`。

切片 03（同日）：tide active01 以 66% 小比例參考重生之完整過頭峰幀（源 margin 118px、最終 47px）替換切片 02 相鄰幀填補；reverse 兩次重生（正面漂移、靜止全展）均退件，保留 src56/59/89 推進幀，精確峰值瞬間仍缺。修正 manifest 兩處 phase 排序缺陷（reverse active 00/01 對調、hurt）。聚焦 5/5、完整回歸 2071 PASS／0 FAIL／1 TODO；Canvas Boss Lab 與 decode/selection smoke 實測通過、0 pageerror。HD 無頭診斷顯示戰鬥可啟動但王身 8.8 秒即被預設 Lab 建築擊破且 texture 插樁無結論，spatial 朝向／錨點仍待玩家實機（8857 v07）核對，未推廣。玩家驗收：8973 Canvas `?dev=1&bossLab=configure&tideCrab=1`、8857 HD 加 `hd2d=v07`。收據 `tide-crab-motion/regen3-integration-receipt.json`。

## 2026-12-15｜實錄音效 A6 與第一位動畫試作契約

A1/A3 退件後不再從零合成。由既有竹棍實錄、土石撞擊、礫石與破岩四份 CC0／公有領域原檔重算 SHA256 後剪輯、疊層，A6 交付花天狗風刃 A/B 及山豬重踏共三段；MP3 解碼、峰值及 Chrome 原生播放器 3/3 播放結束通過。待玩家聽感，不接正式；獸吼及和風樂器尚缺實錄來源。`scratch/muse-night-20261214/A6/receipt.json`、`serve.cjs`（8979）。第一個動畫 pilot 選潮甲蟹將（S2 W1/W3），已鎖核准原稿、208 世界高度、腳底錨點及各現役招式 phase 驅動，交件規格見同目錄 `tide-crab-motion-contract.json`；幀數是候選製稿預算，尚未繪製動畫圖。ComfyUI API 本輪未連通，不用假動作或未授權付費模型替代。

## 2026-12-15｜Boss 新造型待機圖採用（本機，未部署）

玩家核准新造型並指定 snow-bear-biped；九張採用圖由原始 PNG 重建高解析無損 WebP，舊待機/動作共 23 檔保留於 `art/boss-style-candidates/20261214/retired-runtime/`。S2 潮甲蟹將、沉舟幽姬；S4 竹甲山豬、墨竹鬼姬；S5 十字街鬼將改土蜘蛛（接地微降 8）；S6 雪嶺獅王槽採雙足白熊；S7 河龜暫放 W1 鎮岸守衛槽（Boss 視覺高度 240，普通小怪不變）；S8 冥門骸武者槽用提燈武者、尾王用人形最終魔王。S7 渡船使保留原貌；上述 S7/S8 槽位依最初設計順序推定，待遊戲實機核對。未選白熊四足版與未指定獸形留在原候選。保持既有 ID、碰撞、招式、戰鬥數值及保護王；新圖暫以單一待機姿態跨攻擊狀態使用，不混播舊角色，後續才重畫動作。收據 `scratch/muse-night-20261214/A5/promotion-receipt.json`。素材 registry、media cache、stage-art-review 已重建；聚焦 42/42、完整 2066 PASS/0 FAIL/1 TODO；Chrome 8961 實際 loader 9/9 解碼、合法 crop 與攻擊同一新圖、0 pageerror；保護 7 張待機 SHA256 不變。未跑真人實機或雙後端完整戰鬥。B 席原批在第 13 份有效結果後協作停止，保留舊基準，不混入新版本。

音效 A/A3 共 19 段玩家不通過：過度合成、不夠擬真、不搭水墨和風畫面，整批不接入。下一輪以真實自然錄音／擬音（刀風、布帛、竹木、碎冰、足音、水流、獸吼等）及實錄和太鼓、鈴、梵鐘、尺八等和風音色為主，少量效果只用於潤飾，先逐王小批盲聽，保留可商用來源與授權，不使用未授權付費 API。

## 2026-12-14｜Boss 畫風統一精修啟動

玩家要求各關 Boss 與小怪/場景統一畫風，S1、S2尾王、S3小王已大量動畫先不動；S3花天狗本體已有動畫亦保守暫鎖，五連風刃 VFX 獨立。已實讀現行各關 roster、28個不同角色待機圖與16個同關小怪代表；`scratch/boss-style-unify-20261214/roster-{1,2}.jpg`、`roster-index.json` 提供實際素材對照（不是新稿或原世界尺寸）。鎖7、可審21，優先7：潮甲蟹將、沉舟幽姬、竹甲山豬、墨竹鬼姬、十字街鬼將、冰柱法僧、冥門骸武者；其他14先保留，避免為一致而重畫已協調圖。以S3同關小怪與王的微Q水墨浮世繪作母畫風，具體製作守門已寫 `docs/ART_STYLE.md` §4。先完成待機角色設計候選，再依定稿製作逐招動作與特效，避免大批動畫重工；本輪只盤點與制定優先序，尚未生成新畫/替換/提交部署，玩家仍可延後集中驗收。

## 2026-12-14｜R3-C 音效接入與第二種子配對

玩家驗收延後；A席 Muse Free Max 完整正常退出（346.1s、reported cost 0，非帳單證明），B席本機實際隔離配對，均未逾時。A 產出 `scratch/muse-recovery-20261214/polish/A/` 收據及候選；整合審查修正候選 ownership（去重後空 cue 仍阻止舊 cue、限定活著的 final/排除 clone summon）、保留天狗招式與半血 banner，僅預載實際音效，不預載無關圖。已接入 `js/boss-mechanics-cue-router.js`、game/index（cache key 20261214-cuerouter1）及7項測試，嚴格沿用 DEV bossMechanics gate，正式與舊 mini 不改；S3–8 35種尾王招式皆實際模組跑完，警告/命中按拍去重，天狗半血五連擊1警告5命中1階段 cue，保留原全血三擊機制。17個尾王既有真實 MP3 依角色使用，S4 無專屬 phase 檔仍靜音；非新製音效，不宣稱主觀音色差異。瀏覽器 8/8（六尾王實際 cue、S4 mini、正常入口 gate-off），19個 MP3 HTTP 200+AudioContext decode（含兩 mini），0 pageerror/MP3 HTTP fail；未驗收聽感。首次回歸單一舊精確 cache key 預期失敗，僅同步該版本字串、保留 oracle，最終 2066 PASS/0 FAIL/1 TODO。新五連風刃原圖實為三羽毛月牙，無合適替代真 raster；`A/blade-motion-briefs.md` 已明確資產規格。新圖、特殊招式 motion sheets 尚未製作，不拿幾何或錯誤既有姿勢當成品。S1/S2 已批准素材未動。

B1 第二種子47119三關各一對，與26123合計12份有效收據、每關 n=2 配對、6對360s或自然死亡、同策略單一 XP need 因子。第二種子原→候選：S3 Lv180 7→9、配送13→7、受傷334→130、終點油77.998/190→155.878/190；S5 Lv180 6→9、配送13→12、受傷297→302、終點油151.885/190→120.694/190；S7 Lv180 6→9、配送11→8、受傷220→149、終點油43.751/100→161.090/190。6局均到360s，無錯。兩種子 S3 受傷均改善但配送均降低；S5 .65 候選未改善生存/油；S7 混合。數值受不同構築和實際時間擾動，保持正式原版，不再把升級加快等同難度改善。收據 `polish/B/runs`、`polish/cue-browser.json`、`polish/integrated-regression-final.log`；無提交部署。下一重點實際風刃與專屬 motion/audio 資產製作、玩家實機驗收、必要的真實地形和 iPad 驗證。

## 2026-12-14｜R3 雙席整批續工：A2/C 與 B1/B2 實測

A 席 Muse Free Max 完整正常退出（274.81s，CLI reported cost 0，非帳單證明）；B 席沿用前批已實測的確定性 A/B 腳本，兩席不同寫入根，B 不另調模型。前批 S6–8 27/27 已進現行集合；本輪 `tests/s4-w2-escape.test.cjs` 新增4/4（230u/s、0.14s反應、東/北方向兩段步行無傷，站樁及安全縫停留各有16傷，封閉出口抑制，S4 bossMechanics=true 尾王全/半血 trace parity）；現行 2059 PASS/0 FAIL/1 TODO。仍是開闊地模組測試，真人地形與觀感待驗。A 席 `scratch/muse-recovery-20261214/continuation/A/art-sfx-spec.md` 完成 S3–8 現役路由、22種 DEV 媒體 ID、110 檔雜湊與 P0/P1/P2 動畫音效交件規格，未製作或換圖換聲。S3 五連風刃非羽毛、各王可辨識聲音優先；S5 W2 雙軌原地安全屬待玩家決定，未改共享幾何。

B1 同種子26123、expert、360s封頂，S3/S5/S7各一對（6份有效隔離 DEV 收據，無 browser error/截圖；單一 XP need 因子，無正式數值變更）。原→候選：S3 1.05→.70，Lv180 6→8、終點Lv14→18、存活360s兩者、配送15→10、傷378→216；S5 1→.65，Lv180 8→9、死亡324.48→251.42s、配送13→7、死亡原因 delivery-timeout→damage；S7 1→.60，Lv180 6→8、終點Lv13→15、存活360s兩者、配送12→13、油55.59→47.33、傷301→338。每關 n=1 配對、不同構築與實際時間擾動，成長提高不等於生存改善；不採用任何候選為正式平衡。S3 原始收據 full-r3/B/runs，S5/S7 continuation/B/runs。

B2 S5 HD-2D 桌面 Chrome，8861 隔離 off/on 依序各188s有效壓測，固定起點(1350,1080)、8個遠端位置、8輪回訪、每輪離開至少500 world frames、73樣本/臂且標籤序列相同；兩臂全程抽樣 HD-2D、0 context loss/頁錯/HTTP失敗。off→on 估算紋理峰84.638→159.949MiB（桌面上限160）、結尾54.789→158.917MiB，evictions 722→423、reuploads 6→1、重傳2.133→1.0MiB；upload event 36.125→37.221MiB，未證明總上傳節省。抽樣回看 rows max publish 3.1→2ms，非全程峰。GPU opt-in 降低重傳與淘汰但近上限，保留預設 off，不宣稱 iPad 96MiB、實測 VRAM、強制 context restore 或無洩漏。收據 `scratch/muse-recovery-20261214/continuation/B/gpu-pair-receipt.json` 及 gpu-results/s5-{off,on}/gpu-receipt.json；壓測腳本僅 scratch 修正有效時鐘、實際 gate/backend 與位置檢查。8961保留，專用8971/8861已釋放。未提交部署、無正式遊戲數值或美術變更。下一決策為真人 Boss 集中驗收與 P0 風刃/音效製作；多種子難度實驗與 GPU 真 iPad 驗證另排。

## 2026-12-14｜R3-A2 S5 小王公平性

Muse 免費 Max 第二次恢復切片完整結束（exit 0、final reason stop、28 steps、CLI reported cost 0，非帳單證明），只寫隔離 `scratch/muse-recovery-20261214/a2-s5/`，工作樹狀態清單不變。S5 W1 太鼓守衛原生四向回音、W2 錦幡過街雙軌、W3 十字返煞→裂印，實際 state-machine 開闊地無鞋/無衝刺步行模擬均無傷；全/半血招式、死亡清理、無出口抑制、clone/summon 排除、原生 final 相容性通過。W2 在測試鎖點兩條攻擊軌之間原地安全，並非站樁命中已通過；暫不擅改共用 shifting-rail 幾何，列玩家手感驗收。新增 `tests/s5-mini.test.cjs` 10/10，現行回歸 2028 PASS/0 FAIL/1 TODO。模組模擬非瀏覽器/真實街道走位/完整 Boss 候選尾王/iPad 驗收。S6–8 待下一切片；S3/S5/S7 A/B 及 GPU 壓測尚未啟動。8961 不變，無提交部署。

## 2026-12-14｜Muse 恢復實測／R3-A2 S4 小王公平性

玩家授權關閉舊 8860，PID 11824 已停止、8961 PID 46248 保留。以 OpenCode `opencode/muse-ember-1.1-free#max` 單席短切片，原監工 R3 不重跑。180s 外層命令逾時、事件尾端不完整，實際收到 `scratch/muse-recovery-20261214/a2-s4/receipt.json` 與測試，確認子程序已退出；可解析事件 reported cost 0（非帳單證明）。獨立重跑 47/47（新增 8、既有 39），測試遷入 `tests/s4-boar-mini.test.cjs` 並註冊現行集合；全回歸 2018 PASS/0 FAIL/1 TODO。S4 W1 竹甲山豬衝撞→爆筍、W3 同王側合→衝撞；開闊地 230u/s、0.14s 反應的步行模擬無傷、站樁各段命中一次；W2 墨竹鬼姬 inkGate 關縫命中與清理；W1/W3 gate-off、clone/summon 排除、無出口抑制、死亡清理、既有 W4 原生行為全/半血對照。無需改戰鬥程式。此證據非實機地形路徑、W2 步行躲避、尾王新候選完整對照或玩家驗收；S5–8 後續定向測試、S3/S5/S7 A/B 及 GPU 壓測仍待。原始 receipt、精簡回歸證據保留；未提交部署。

## 2026-12-14｜八關實體素材路徑遷移與最終清理

共 69 檔按 SHA256 原樣歸位（50 張正式/DEV 建築、5 張 S4 DEV 縮圖、14 張 Boss 原稿），S1–8 建築統一 `objects/`、S4 DEV 縮圖 `objects/br/`，現存已索引 Boss 原稿統一 `art/stageN-ID/characters/boss-roster/`；共 25 筆原稿索引，不代表八關 32 波均有完整原畫。同步 loader、生成工具、DEV serve gate、清冊、cache URL、現役測試路徑；1597 資產、145 aliases/copies 核對通過。首次回歸發現 S3 歷史批次來源索引漏改，補正路徑而非降低測試後 2010 PASS/0 FAIL/1 TODO。8964 獨立八關短測 8/8，34/34 正式建築自然請求 HTTP 200 且解碼成功，0 pageerror、0 建築 HTTP 失敗；未作長局或 iPad 驗收。額外刪除 72 張過期遊戲截圖 125,361,977 bytes、封存 3 張 S5 已退役市集器物圖 4,564,822 bytes；保留仍由舊 replay route 使用的 QA 圖、必要音頻/字型母稿、現役候選及測試契約。CodeGraph sync/status 已確認最新。收據 `.cleanup-archive/20261214-layout-migration-plan.json`、`20261214-layout-browser.json`、`20261214-layout-final-cleanup.json`、`20261214-layout-regression-final.log`。既有 8961 PID 46248 未重啟；既有 8860 舊程序仍用舊 DEV 私有路徑守門，新 S4 objects/br URL 實測 403，須用新版 serve-tilt 重新啟動該預覽才可驗收私有縮圖；未擅停該程序。無提交部署。

## 2026-12-14｜共用 rembg 工具環境遷移

玩家指定共用去背工具放 `I:/rembg_env`，H 槽留給 ComfyUI 模型。以 uv 離線重建現行 CPU 環境，87 個套件版本完全相同；Python 3.12.14 / rembg 2.0.88 / ONNX Runtime 1.32.0。`uv pip check`、CLI、本機 U²-Net CPU 推論均通過，120×96 RGBA、alpha 0–255。保留共用環境 requirements-lock.txt；模型快取仍為使用者 `.u2net`，不改 ComfyUI。H 舊 GPU 環境因 Python 3.11.9 已缺失而失效；未重建 GPU，不宣稱 GPU 加速。後續各專案使用共用 I 槽環境，不另建 rembg venv。

## 2026-12-14｜截圖直接清理與技能候選包歸位

玩家補充：舊美術/素材元件圖、影片應封存；遊戲測試截圖可直接刪除。已刪 1275 張已分類測試截圖（1,618,295,215 bytes，其中專案內 679,270,421、先前外部封存 939,024,794），保留原 JSON/數值/收據；35 張明確歷史美術移至 `I:/Projects/_yokai-delivery-archive/20261214-retired-art/`（10,760,797 bytes），逐檔 SHA256 核對。根目錄兩包移至 `art/skills/shikigami/black-wolf-v31-howl/` 和 `art/skills/seal-nail/seal-nail-b2-candidate/`，32 張 WebP 與現役 DEV 版本完全相同，兩包完整保留；更新 16 筆來源清冊引用與 .gitignore。`lab:autoplay`、`lab:boss-duel` 預設不截圖，可明確 `--screenshots` 開啟；舊 `--no-screenshots` 仍相容。原封存清冊為歷史紀錄，刪除/移動收據 `.cleanup-archive/20261214-screenshot-purge-receipt.json` 為後續現況，已刪歷史截圖不再可復原。未改正式玩法及原稿；R2 runner 歷史雜湊與本次新版本不同屬明確變更，不修改舊收據。

## 2026-12-14｜開發前容量清理與八關路徑盤點

盤點專案約 7027.5 MiB，主要為 scratch 4104.7 MiB（大批 QA PNG、歷史 ZIP），不是正式資產（274.4 MiB）。已將 617 個舊 QA 圖像/影片與兩份歷史 checkpoint（共 1,716,188,981 bytes）按原相對路徑移至 `I:/Projects/_yokai-delivery-archive/20261214-cleanup/`，逐檔移前移後 SHA256 驗證；刪除 21 個無現役引用、已有逐位元相同留存件的過期測試日誌（12,863 bytes）。原圖母稿、目前 R2/A0 收據、現役資產與測試契約不動；歷史截圖連結需依 `.cleanup-archive/20261214-external-archive-receipt.json` 查封存，舊 ZIP 可原路徑復原。`docs/STAGE_PATHS.json` 新增八關同構路徑政策和 `boss-roster/manifest.json` 本機原稿索引，不另複製圖；S1/S2 建築已在 objects/，S3–S8 仍在 scene/（S4 有 DEV scene-br/），正式搬移須另做 loader/清冊/cache/雙後端驗證，尚未搬動。保護生成工具及動畫母帶，未改正式玩法。

## 2026-12-14｜R3-A0 小王共用門禁整合＋Hydrogen 監工離線修正（DEV）

新增精確 loopback 五參數 `?dev=1&bossLab=configure&bossMechanics=1&bossDuel=1&bossMini=1`，獨立存檔 `yokai-delivery-dev-bossmini-v1`（含 Boss Lab、journal），僅 S4–S8 官方非尾王 index 0–2 重用既有 C3-A v2 招式、對應 raster 預載與音效；clone/summon/dying 排除，正式入口與既有 Boss Duel 行為保持。先於 8964 隔離 overlay 驗證 7/7，再單 writer 整合 `js/dev-mode.js`、`js/game.js`、新增一項門禁回歸至 `tests/boss-mechanics-integration.test.cjs`。canonical 與 overlay 正規化文字一致（換行位元不同）；canonical 8964 瀏覽器 17/17：五關 15 波小王各觀測指定 hazard kind（11 個 c3aSignature、4 個既有專用 hazard），S4 舊門禁 W1 bambooShoots 與新門禁 W4 bambooDemonDraft 對照通過；0 pageerror、0 c3a-v2 HTTP 資產失敗、無正式存檔。完整回歸 2011 tests／2010 PASS／0 FAIL／1 TODO。僅證明入口與實際施放，尚未證明所有個性化分支、全血半血公平性、傷害、動畫音效、人審或 iPad；不改正式平衡/素材/部署。8961 原 PID 46248 保留。收據 `scratch/hydrogen-small-slices-20261214/a0-canonical-browser.json`、`a0-overlay-browser.json`、`a0-full-regression.log`。

Hydrogen 13:09:41 因 RPD 20/20 停止，9 attempts/7 HTTP200/0 有效 JSON，七次 MAX_TOKENS 無回答（原輸出 4096 多由思考消耗）。保留原監工與收據；另建 scratch `supervisor-v2.py`、`response_guard_v2.py`、`test_supervisor_v2_offline.py`，輸出 16384、第一個有效 STOP JSON 才續跑、無效回答即停、限額與截止守門、獨立新 run-id 和新 baseline、不重作 A0；無 --run 只離線測試，6/6 mock 路徑通過，真實供應商參數/品質須額度重置後驗證。不呼叫任何模型。GLM 5.3 Flash 本機列名 `nvidia/z-ai/glm-5.3-flash`，先前 01:57 單 writer 失敗（exit 4294967295／24.09s／reported_cost 0），目前免費計費未獨立證實，不盲目派工。R2 autoplay 測試雜湊原收據抄錄差異已以 R3 與 Hydrogen 歷史 baseline 雙重確認；原始收據未改。下一步：先做小王差異與無鞋逃生定向測試，S3/S5/S7 同 seed 成長曲線 A/B、GPU 長時間壓測，未獲玩家驗收前只作 DEV 候選。

## 2026-12-14｜Final-day R2 整合（C 單一 writer）：HD 候選精修＋GPU 保留 opt-in、Boss Duel 遙測與 32 波驗證（DEV，待玩家驗收）

A 候選（scratch overlay 與 canonical 雜湊逐檔核對後）整合至 `js/hd2d/contract.mjs`（snow-r2 再深一階）、`world.mjs`（yomi-r2 暖壇 1.45×＋gpuOpt 預設關）、`runtime.mjs`（v09–v12 DEV 面板 GPU 保留勾選／`#gpuOpt=1` hash、sheet 48 張/1800 幀上限、blade 預熱 2 秒上限；`?gpuOpt=1` 不可用）與 `renderer.js`（S5 候選 localFade ru96/.85、wideFade 接地影）；僅候選 profile／opt-in，正式預設、tilt .60 與平衡未動。B 遙測整合至 canonical `js/game.js`（僅 exact `allBossDuel` 路由暴露 frozen 只讀 `BOSS_DUEL_TELEMETRY`，256 筆上限、hurtPlayer 五路解析＋loseRun terminal＋start reset；gate 關閉時語意不變）；runner/core 搬入 `tools/lab/boss-duel-{autoplay,core}.cjs`（ROOT 修正、移除 game.js 路徑攔截、`--overlay` 降為舊別名、固定 8963），新增測試 `boss-duel-autoplay`／`boss-duel-telemetry`／`hd2d-final-day-perf` 並註冊現行回歸，`package.json` 加 `lab:boss-duel`。

驗證：整合後完整回歸 2010 tests／2009 PASS／0 FAIL／1 TODO；8963 solo gate 1/1（S4 w4 bambooPrison 12 casts、retry 通過、遙測油傷 64 與 LAB 對帳、8961 未動）；HD 8861 配對（自有 preview 已關）：gpuOpt off 回訪上傳 10,883,328 B／最大 publish 4.2ms，on 0 B／0.8ms，0 errors；32 波（hp100 no-shoes 60s jobs4）4 won／8 died／20 timeout，六個候選關尾王全數 verified-candidate-cast，其餘為 shipped-hazard-observed（非勝利結論）；八關尾王 50% realistic 6 won（六候選關全 verified cast）／2 died（S1/S2 shipped 尾王）。未跑自然長局、未改正式素材／平衡／存檔、未提交部署。待玩家：八關自然驗收、R2 是否升預設、S7 接縫羽化人手美術、S3 真風刃、S3–S8 候選正式美術與各 Boss 獨特音效。收據：`scratch/muse-final-day-r2-20261214/C/receipt.json`。

## 2026-12-14｜Boss 機制 Lab Sol High 審查定向修正＋S4 HD-2D 實機驗證（DEV gate，待監工完整回歸）

依 `scratch/boss-mechanics-night-20261214/continuation/accepted-review.json` 逐條修正（4 high／5 medium）：S3 預警邊界改以候選世界形狀與端點計算有限包圍盒（storm 以 reach、lane 以 endX/endY），HD 預警幀不再因 NaN 觸發 Canvas 備援；`bossMechanics=1` 優先使用獨立存檔鍵，Boss Lab 配置／摘要同步隔離至該命名空間；S4 竹牢牆納入玩家步行／衝刺／擊退的實際碰撞（與退路驗證共用 `wallBlocked`）；S5 醉鬼亂舞重鎖無剩餘步行出口時保留原已驗證預警形狀、刪除未驗證備援膠囊；S6 候選更新與推力消費同採 reading/frozen 凍結；S7 危險圓形／矩形繪圖外擴與判定一致（圓盤＋18、矩形圓角）；AutoPlay 改依尾王擁有者與 LAB 施放事件驗證並分開記錄接觸／實扣／護盾／無敵，`hazardRisk` 尊重 safe/preview/decoy/wallOnly 與膠囊端點。S4 新增精確 loopback 測試入口 `?dev=1&hd2d=s4br&bossLab=configure&bossMechanics=1`（8860 或專屬 8960，舊 s4br gate 不變，serve-tilt 私有圖沿用同一 referer gate）：獨立 8960 瀏覽器受控案例證實竹影魅妖 bambooPrison 真 HD-2D 施放、爆發期按住方向停在竹牆邊界外、0 錯誤（`continuation/s4-hd2d.json`）。聚焦測試新增 `tests/boss-mechanics-review-fixes.test.cjs` 9/9 並註冊現行回歸；完整回歸與四席 AutoPlay 由本機監工獨立執行；未提交部署、未動 8860/8899 與正式素材／存檔。

## 2026-12-14｜S3–S8 Boss 機制 Lab 整合（DEV gate，待玩家驗收）

六席候選實際整合至共用 runtime `js/boss-mechanics.js`＋`js/boss-mechanics-s3-tengu.js` 至 `s8-yomi-core.js`，只在 DEV gate `?dev=1&bossMechanics=1`（loopback、`yokai-delivery-dev-bossmechanics-v1` 獨立存檔）啟用；正式入口、S1/S2、正式 HP/平衡/資產不動。Boss Lab 第四波新增「Boss 機制候選招式」下拉；Canvas/HD-2D 共用同一世界判定與 DEV 診斷形狀（`renderer.drawBossMechanicsHazard`，非正式美術）。`tools/lab/autoplay.cjs` 新增 `--boss-mechanics`，run plan 與每局 receipt 記錄頁面 gate 探針、六模組載入與候選危害種類（非候選種類直接判定錯誤）。另修正候選 S8 試煉 id 假設（正式 id 為 `yomi-word-soul-core`）。

驗證（獨立 8940，未動 8899／8860）：整合測試 10/10（33 招全走派工）、六席候選原測試 193/193、瀏覽器 Boss Lab 受控案例 13/13（Canvas 8 案含 S4 相同配置重開、S5／S8 半血大祭與赤月、S8 全血強制池外 judgment；HD-2D 5 案 S3/S5/S6/S7/S8；截圖與 `browser-receipt-consolidated.json`）、autoplay `--boss-mechanics --game-seconds 40` 六關 6/6 sample-complete，每局 receipt 均斷言頁面 gate、Lab gate、六模組載入與候選 kind 白名單，無旗標對照組 receipt 不含 bossMechanics 欄位且頁面探針 4/4 證實 gate 關閉、存檔 key 回落（`browser-gate-off.json`）、完整現行回歸 1957 PASS／0 FAIL／1 TODO（1958 tests，整合完成後重跑）。短場未達尾王 540 秒，自動 receipt 的 candidateHazardsSeen 為 0，候選施放證據以 Boss Lab 為準。S4 HD-2D 因 8860 既有預覽占用未跑（Canvas＋Node 牆體/碰撞已覆蓋）。[Boss Lab 預覽](http://127.0.0.1:8940/?dev=1&bossLab=configure&bossMechanics=1)；真人手感、候選數值、正式美術/音效與真 iPad 待玩家驗收；未提交部署。收據：`scratch/boss-mechanics-night-20261214/integration/integration.json`。

## 2026-12-14｜R4 最後一批：御守 B12 候選合成與 DEV gate（待玩家核准，B11 不動）

已驗 ZIP 並解壓至 `art/dev-runtime/img/ui/charm-passive/b12-source/`（六張 320x768 RGBA 無字 PNG＋manifest＋compose.py，未覆蓋任何既有檔）。Python 缺 brotli，改以本機瀏覽器 FontFace+canvas 載入既有正式 UI 王漢宗顏楷體（assets/fonts/YokaiUIHanWangYanKai.woff2，字型本體不入交付）按 compose.py 版式（75px、行距 89、逐字 ink bbox 置中於 manifest label_center）合成：13 個唯一字全覆蓋、無需標楷體備援。產出六張一致 320x768 RGBA lossless WebP 與來源／字體／SHA manifest 於 `art/dev-runtime/img/ui/charm-passive/b12/`（art/ 仍 Git 忽略的本機候選）；正式 B11 素材與備援原封不動，未經玩家核准不封存退役。隔離 DEV gate `?dev=1&omamori=b12`（獨立存檔 key）接共用御守 loader：HUD／交換／圖鑑（含升級試作）同吃六圖，gate 關閉時正式路徑維持 B11；serve-tilt 私有白名單只認正確 loopback referer（無 referer 直取 403、正確 referer 200），Service Worker 不含 B12。

驗收（獨立 8899，未動既有預覽，仍運行中供集中驗收）：[http://127.0.0.1:8899/?dev=1&omamori=b12](http://127.0.0.1:8899/?dev=1&omamori=b12) 18/18 項通過——六圖 200、交換畫面新版「放棄」按鈕、圖鑑詳情關閉真滑鼠點擊、單字圖鑑點圖發音（隔離存檔以遊戲 journal API 種一字 4/4）、手機尺寸載入、公開入口共用 loader 預設 B11；收據與預覽圖在 `scratch/omamori-b12/`。缺正式視覺快照基準未重造。聚焦含新增 B12 測試 3/3，完整回歸 1947 PASS／0 FAIL／1 TODO（1948 tests，上輪 1944/0/1 加新測試）；B15 一項字面斷言改核共用 resolver 的等價正式路徑。未改正式資產、未提交部署、未改 Boss；既有預覽需重啟 serve-tilt 才認得新 gate 白名單。

## 2026-12-13｜V0.9-R4 發卡收尾（七常駐三層、油盾消耗卡；待玩家自然跑關驗收）

基準重跑為 1923 PASS／21 FAIL／1 TODO（1945 tests），非較早 S4 的 1944 PASS 收據；原 64 筆未提交變更全數保留。發卡修正：七種常駐被動各 3 層，油（oil_heal）與盾（shield）改為無常駐層數的可重抽消耗卡，資格只看效果（滿盾存量、滿油且附近無目標時排除）；短缺填補順序改為有限成長（武器／常駐被動／變異，保留近期與稀有保護）→精進→消耗卡最後，滿配與 Lv1000 每次三張不同有效卡；Boss Lab 被動配置排除消耗卡（原 Infinity 層數會生成無限選項）。舊 2/3/4 層、B12/B13 HUD、御守數字文案（疾奏改「技能攻擊頻率提升・Lv2」）與 Phase38 測試改按新規格等價驗證，未刪／跳過／放寬斷言。獨立 C2 gate 失敗僅快取版本戳已隨 C3A／R4 累進，測試改釘現行各檔精確版本，index 與 S3/S4 工作未動；御守交換／圖鑑關閉鈕、單字圖鑑再聽標籤移除與簡明說明文查證屬實（畫布圖鑑停用的再聽鈕為既有 audio-frozen 契約，保留）。未畫圖、未換御守資產（ChatGPT 另出圖），未進 Boss 工程、未提交部署。

驗證：聚焦 75/75 PASS；隔離瀏覽器 seeded DEV encounter 短測通過、0 browserErrors、官方存檔未碰（Visual 基線在 Chrome 159 環境缺少快照，未生成基線）；完整現行回歸 1944 PASS／0 FAIL／1 TODO（1945 tests）。玩家自然跑關、手感與真 iPad 仍待驗收。

## 2026-12-13｜S4 竹影迷宮 V0.9-BR/C/D/E DEV 候選（s4br，待玩家一次總驗收）

玩家 AB 實機回饋「房屋騰空、蓋在路上」後的一次完成候選：新 revision `s4br`（Canvas `?dev=1&stage=bamboo-maze&s4br=1`／HD-2D `?dev=1&hd2d=s4br`，8860 隔離存檔），舊 `s4ab` AB 入口原樣保留、HD 面板可一鍵切 AB／BR／BR＋C／全開。BR 只改視覺地表：pattern 對齊的 forest-duff 宅地羽化蓋過穿屋土路＋門前短土路接主路＋兩後端寬＋核心接地陰影，站位／碰撞／道路拓撲不變；C 為確定性無碰撞背景竹林（淨空斷言）＋HD bamboo-lite 淡青景深；D 為 HD bamboo-r2 提亮光影與 Canvas 石燈暖光。E 將五棟在 s4br 限定等比縮至 640 寬（原稿保留），同場景短測 textureBytes 70.2MB→42.6MB（觸發行駛距離有別，逐棟 GPU 尺寸差約 24.5MB 為確定值）。20 站閉環巡場全到達截圖、雙後端 0 錯誤。現行回歸 1944 PASS／0 FAIL／1 既有 TODO。未碰正式 assets／預設、未提交部署；玩家只需用下方網址一次總驗收。[收據](scratch/s4-v09-brcde/receipt.json)

## 2026-12-12｜玩家新回饋：第三關風刃與音效；Astra 試審計畫

花天狗妖風連斬現有效果看起來像羽毛，玩家明確要求改為真正向外射出的風刃（3/5 連，完整開角 45/60/90/120/150 度及動態瞄準等 C3A-R1 機制不變）。羽扇仍是本體武器，不代表彈體應是羽毛。三位 Boss 現有各招音效過於相似且有不搭者，需依千年櫻守／夜櫻鬼姬／花天狗性質分別設計前搖、施放、命中及必要預警音，普攻和後續連斬及返魂折返不新增預警；先核對音效映射、來源及共用情況，再供稿與實機聽驗，未核准不替換既有正式音檔。櫻守本體動畫已核准，不因音效回饋重做。C3-B 幻櫻分身、C3-C 百櫻風暴、前兩關小王動畫仍待。玩家另提出 GPT-6.3 Astra 對第一／二關的限定深度檢查、清理與視覺優化建議試驗；保留原有 AGENTS.md 常態協作規則，試驗單次明確授權、先盤點再低風險清理，不改正式平衡、已核准美術或直接部署。新回饋尚未實作，Astra 試驗尚未啟動。

## 2026-12-12｜V0.8 花天狗本體動畫整合

第 4 波解封後在 `sakuraBoss=c3a&sakuraMotion=1` 隔離候選使用待機、追擊及羽扇三張圖集。Canvas／HD-2D 共用腳底、世界深度及 B3R2 身高。羽扇橫掃與妖風連斬逐拍跟隨既有發射相位，最後風刃飛完才收招。原稿保留，剔除兩格反向追擊和兩格重複舉扇或明顯遮面。花天狗美術與真 iPad 待玩家驗收；8858 IPv4 已安全重啟，清冊及三張圖集 HTTP 200。[驗收網址與素材收據](docs/HD2D_THREEJS_EXPERIMENT.md#v08-tengu-motion)

已靜態檢查，聚焦 56 PASS、現行 1884 PASS／0 FAIL／1 既有 TODO。Chrome 159 雙後端 6 組招式、23 案私有素材門禁、缺圖、WebGL 回退及櫻守與鬼姬抽測通過。暖機約 60 FPS，p95 16.8 ms，圖集首次各上傳 3.125 MiB。IPv6 程序已關閉。IPv4 8858 已更新，三王清冊均 200，花天狗在 C1/C2、靜態及無來源請求均 403；8857 程序未變。[Chrome 收據](scratch/hd2d-v08-sakura/tengu-motion/chrome.json)

## 2026-12-12｜V0.8 夜櫻鬼姬動畫整合

第 2 波鬼姬已接入 `sakuraBoss=c2/c3a&sakuraMotion=1` 本機隔離候選，待玩家驗收。Canvas 與 HD-2D 以相同畫格接飛扇、返魂與瞬身的各相位。C2R1 的 1020／950／860／1240 速度、初始預警、油傷、無敵和音效沿用現值。返魂立即折返只維持揮刀後姿勢，瞬身消失只畫既有花瓣。C1 第 2 波沿用舊招、靜態 B3R2。[驗收網址、操作與素材清冊](docs/HD2D_THREEJS_EXPERIMENT.md#v08-princess-motion)。

已靜態檢查，聚焦 50 PASS、現行 1878 PASS／0 FAIL／1 既有 TODO。Chrome 159 雙後端 6 組招式、16 案私有素材門禁，缺圖、WebGL 回退及櫻守抽測通過。暖機短測約 60 FPS，首次 GPU 上傳每張 3.125 MiB。IPv6 短測程序已關閉，8858 IPv4 已重啟，鬼姬清冊與四張圖集 HTTP 200、櫻守清冊 200，C1／靜態／無來源私有鬼姬請求均 403，8857 程序未變。鬼姬素材視覺及真 iPad 待驗收。[Chrome 收據](scratch/hd2d-v08-sakura/princess-motion/chrome.json)。

## 2026-12-12｜V0.8 千年櫻守動畫整合

第 1／3 波千年櫻守的待機、行走、地脈突根、百根蔓延與巨木重擊已接入隔離候選。8858 loopback 的 `sakuraBoss=c1/c2/c3a` 加 `sakuraMotion=1` 啟用，拿掉該參數使用 B3R2 靜態圖。五張圖集共 3.10 MB，原稿與來源雜湊保留。兩後端依同一機制相位播放，圖像連接既有腳底、陰影與遮擋。已於 19:46 後核對無現存 TCP 連線並重啟 8858 IPv4 預覽；動畫頁面、manifest、五張圖集均 HTTP 200，靜態入口與無來源私有圖請求仍 403；8857 程序未變。玩家已明確核准千年櫻守動畫，保留現行五種動作，不重製；真 iPad 效能仍待測。[入口、素材清冊及驗收收據](docs/HD2D_THREEJS_EXPERIMENT.md#v08-guardian-motion)。

已靜態檢查，聚焦 54 PASS、現行 1872 PASS／0 FAIL／1 既有 TODO。Chrome 159 IPv6 短測完成雙後端 12 組招式、8 組循環／朝向、B3R2 回退及 13 案私有素材門禁。四組暖機短測約 60 FPS，各圖集首次 GPU 上傳 3.125 MiB。[Chrome 收據](scratch/hd2d-v08-sakura/guardian-motion/chrome.json)。

## 2026-12-12｜第三關 Boss 動畫並行與前兩關小王補強計畫

Grok 第一批千年櫻守五支影片／40 幀已交候選（`art/stage3-sakura-pass/characters/vfx/boss-motion/grok/BATCH.json`，五次訂閱影片生成、零重試、剩餘額度未知）。玩家同意接續；櫻守隔離 DEV 動畫整合已完成。Grok 夜櫻鬼姬第二批已交四支合格候選、32 張關鍵幀（`art/stage3-sakura-pass/characters/vfx/boss-motion/grok/princess/BATCH.json`，五次訂閱影片生成、其中一次待機重試，保留拒用原片，剩餘額度未知）。飛扇與返魂共用揮刀素材，瞬身候選為原地跪起而非完整消失，太刀方位偶有變化；已接入隔離 Lab，待視覺審查。兩席同檔單 writer，AGY 週額度剩 3% 不動用。素材仍待玩家視覺驗收。依現行 `js/boss-roster-trial.js`，前兩關第 1／3 波共用同一小王，後續動畫補強共有四個獨立角色：第一關狛犬石將（slam）、燈籠法師（charge/slam）；第二關潮甲蟹將（tidalFan/tide）、沉舟幽姬（rainVortex/tidalFan/tide）。第三關機制與本體動畫完成後再安排補強，以待機、移動及各角色主要施法身段為基本規格，能共用的動作重用、特效獨立，優先保護效能與額度，不重做既有尾王或改戰鬥數值。花天狗第三批已交 fan/idle/chase 三支影片、24 幀（`art/stage3-sakura-pass/characters/vfx/boss-motion/grok/tengu/BATCH.json`，三次訂閱生成、零重試、剩餘額度未知），已接入 C3A 隔離候選。羽扇高舉遮面，追擊變臉格已避開。前兩關補強尚未施工，未提交部署。

## 2026-12-12｜V0.8-C3A-R1 花天狗飛行連斬

限 8858 loopback 的 `sakuraBoss=c3a` 第四波已解封尾王。羽扇橫掃改 .18 秒本體起手，取消地面預警和預警音，保留近身傷害與反擊窗口。妖風連斬只在起手提示一次，之後每 .40 秒按最新玩家方向射出風刃，扇面依序 45°／60°／90°，半血起手再追加 120°／150°，速度 760、射程 400／440／475／510／550 世界單位。弧帶沿地形截斷，末擊保留擊飛，全部飛完才開始 1.55 秒收招。[C3-A Lab、完整數值與 R1 收據](docs/HD2D_THREEJS_EXPERIMENT.md#v08-c3ar1)。

已靜態檢查，聚焦 82 PASS，現行 1866 PASS／0 FAIL／1 既有 TODO。Chrome 159 的 HD-2D 與 Canvas 均驗證步行進近身空隙避完整套五連、既有衝刺無敵正面穿刃、實際 raster 覆蓋、末擊與牆面截停、繞屋及 9:00 出場門檻，0 pageerror。玩家手感、候選圖音及真 iPad 待驗。[R1 Chrome 收據](scratch/hd2d-v08-sakura/c3ar1/chrome.json)

## 2026-12-12｜V0.8-C2R1 夜櫻鬼姬風刃節奏調整

依玩家回饋，落櫻飛扇、返魂之舞出程／回程、幻櫻瞬身風刃速度均為原先 2 倍（1020、950／860、1240 世界單位／秒）。三招初始預警各減 .15 秒；返魂出程抵達實際終點立即沿原路折返，無停留、無二次預警，仍受地形與既有受擊無敵約束。招式範圍、油傷、收招、瞬身及其他王不變。聚焦 65 PASS，現行 1864 PASS／0 FAIL／1 TODO；Chrome 雙後端 6 組命中／躲避、6 組舊招比較、折返單獨命中 13 油，0 錯誤。收據 `scratch/hd2d-v08-sakura/c2r1/chrome.json`、`current.log`。C2 與累進 C3-A 共用新版鬼姬；C2R1 待玩家驗收，C3-A 已完成工程但尚未玩家驗收。未提交、未部署。

## 2026-12-12｜V0.8-C3-A 櫻鬼・花天狗第一機制切片（R1 前歷史收據）

8858 loopback 的獨立累進候選 `sakuraBoss=c3a` 開放第四波羽扇橫掃與妖風連斬。追擊沿既有合法路徑繞屋，接敵 96 停步、超過 126 再追；每擊先顯示扇形地面預警，半血起手鎖定 5 連，其餘 3 連，末擊擊飛遇牆截停。第 1／3 波承接已驗收 C1R1，第 2 波承接待玩家驗收 C2；C2 獨立候選仍保有原第四波。尾王 9:00 與前王擊殺門檻、1400 HP、35 掉落油、解封、配送、成長及小怪照舊。[驗收網址、招式數字與供稿清單](docs/HD2D_THREEJS_EXPERIMENT.md#v08-c3a)。

已靜態檢查。聚焦 62 PASS，現行 1863 PASS／0 FAIL／1 既有 TODO。Chrome 159 的 HD-2D／Canvas 共 6 組命中與步行閃避、8 組舊招對照；通過暫停、護盾、解封、繞牆、擊飛截牆、殺王清場、9:00 前置擊殺及十張私有圖白名單驗證。[Chrome 收據](scratch/hd2d-v08-sakura/c3a/chrome.json)。IPv6 獨立短測已關閉；玩家詢問 C3-A 新招後已重啟 IPv4 8858，實查 C1/C2/C3-A 頁面及花天狗高清圖均 HTTP 200，無 DEV 來源仍 403。使用 `sakuraBoss=c3a` 而非 `c2`，第 4 波選花天狗招式。自然長局、真 iPad、正式圖音及玩家手感待驗。幻櫻分身、百櫻風暴及半血換向留後續。未提交、未部署。

## 2026-12-12｜V0.8-C2 夜櫻鬼姬機制候選

8858 loopback 的 `sakuraBoss=c2` 已接入 6:00 第二波夜櫻鬼姬。落櫻飛扇有五道截地形的預警風刃，返魂之舞從停點預警折返且兩段獨立命中，幻櫻瞬身在合法側方現身後才預警揮扇。第 1／3 波保留 C1R1 全圓半徑 288、預警 1.35–1.59 秒，第 4 波舊招、650 HP、35 掉落油及其他波次／戰鬥條件照舊。C2 使用獨立存檔與 Lab 配置。[驗收網址、數值、操作及缺圖音](docs/HD2D_THREEJS_EXPERIMENT.md#v08-c2)。

已靜態檢查。聚焦 51 PASS，現行 1850 PASS／0 FAIL／1 既有 TODO。Chrome 159 在 HD-2D／Canvas 完成 6 組命中／躲避／反擊與 6 組 C1R1／舊招對照；私有圖白名單、隔離存檔與 Cache Storage 查核通過。[Chrome 收據](scratch/hd2d-v08-sakura/c2/chrome.json)。已確認 C2_EXIT=0；8858 IPv4 預覽已重啟，C2 頁面、鬼姬高清圖與花瓣 HTTP 200，非 DEV 直接請求仍 403。玩家尚未驗收 C2 手感、真 iPad 與專屬圖音；依玩家接續指示，C3-A 可在獨立累進候選施工，保留 C2 驗收入口與既有機制。未提交、未部署。

## 2026-12-12｜V0.8-C1R1 巨木重擊圓形擴大

玩家回報原扇形範圍太小；第 1／3 波巨木重擊改為王腳底圓心、半徑 144→288、直徑 288→576、360° 圓形。為維持可達出口，預警 .88–1.12→1.35–1.59 秒（可達性仍由原安全出口檢查決定）。啟動距離、傷害、擊退、收招及另外兩招不變。兩後端沿用共用地面預警與碰撞；聚焦 12 PASS，Chrome 六組候選與三組舊招對照通過、0 錯誤，兩波巨木重擊均驗證圓形半徑 288。重啟 8858 修復 C1 私有素材舊白名單 403。收據 `scratch/hd2d-v08-sakura/c1r1/chrome.json`。玩家已確認 C1R1 通過，千年櫻守機制候選結案；專屬美術／音效仍留後續集中精修。接續 C2 夜櫻鬼姬機制候選。未提交、未部署。

## 2026-12-12｜V0.8-C0/C1 千年櫻守隔離候選

8858 loopback 的 `sakuraBoss=c1` 已接入山道與 Boss Lab，沿用 v08 隔離進度。第 1／3 波千年櫻守可輪替或指定地脈突根、百根蔓延、巨木重擊。8 分鐘版只將突根 2→3 次、放射 5→7 根上限，兩波傷害、反擊窗口共用。公開與其他波沿用原招式。成長、配送、小怪、Boss HP、出場秒數、燈油及 B3R2 核准視覺沿用現行規則與素材。[驗收網址、完整數字及供稿清單](docs/HD2D_THREEJS_EXPERIMENT.md#v08-c1)。

靜態語法與 diff 檢查通過。聚焦 35 PASS，現行 1839 PASS／0 FAIL／1 既有 TODO。Chrome 159 受控短測兩波三招共 6 組，另驗三招避開、暫停、答題結界、玩家護盾與撞牆擊退截停（96 單位推力實走 24.81）。第 3 波 25% 血量仍使用櫻守招式。HD-2D／Canvas 8 張同場景收據，0 頁面／遊戲迴圈錯誤，B3R2 六張本體與四款花瓣均 HTTP 200。非候選與重複參數請求私有花瓣均 403。收據見 [Chrome](scratch/hd2d-v08-sakura/c1/chrome.json) 與 [現行回歸](scratch/hd2d-v08-sakura/c1/current.log)。待玩家驗收走位、手感、正式招式美術與音色。C2、C3 僅保留短規格。未跑自然長局、未提交、未部署。

## 2026-12-12｜V0.8-B3R2 妖櫻山道視覺修正

限 8858 的 v08 山道 DEV。山道樹、屋與道具現在依腳底世界深度吃到與地面一致的呼吸霧，保留招牌與戰鬥前景。三位 Boss 的待機、攻擊改用透明原稿裁切，HD-2D 直接取樣，Canvas 備援共用。突進、羽扇、樹根預警先畫到 tilt .60 的地面，爆發仍單獨繪製。v08 的程序花瓣已關閉；玩家選定四款手繪風透明 raster 並放入 DEV 素材目錄，現已整合。成長、配送、Boss 戰鬥規則與正式存檔保持既有行為。

同鏡位霧對照、三王雙姿勢、三招重疊與故障備援見 [B3R2 清單與收據](scratch/hd2d-v08-sakura/B3R2-ACCEPTANCE.md)。聚焦 54 PASS，完整回歸 1828 PASS／0 FAIL／1 既有 TODO。B3R 玩家 PC 通關基準為最近 7,200 幀 59.64 FPS、1% low 37.31、0 context loss／fallback、貼圖 66,496,400／100,663,296 B。B0 為不同場次。8858 IPv4 預覽已重啟，新 Boss 及四款花瓣請求 HTTP 200、非 DEV 直接請求 403。四張 96×96 RGBA WebP 合計 32,552 bytes，v08 HD-2D 與 Canvas 真 Chrome 短測均實際繪製四款、34 片、0 幽火、0 pageerror；聚焦 10/10，完整回歸 1828 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/b3r2/petals-live.json`。玩家已確認 B3R2 視覺通過（霧氣融合、Boss 清晰度、預警圖層、手繪花瓣）；真 iPad 與耗電仍未驗收。C0 Boss 個性化提案獲玩家同意先試作：C1 千年櫻守（3/8 分鐘）地脈突根、百根蔓延、巨木重擊；C2 夜櫻鬼姬（6 分鐘）落櫻飛扇、返魂之舞、幻櫻瞬身；C3 花天狗（9 分鐘）妖風連斬、幻櫻分身、百櫻風暴與半血節奏強化。以 FFXIV 式清楚預警、動態安全區、反擊窗口為方向，先完成隔離 DEV 機制候選、逐招驗收，不改公開戰鬥、成長、配送或已核准視覺。未提交、未部署。

## 2026-12-12｜V0.8-B3R 妖櫻山道四項視覺精修

第三關 v08：招牌 raster 由 actor 0.9 的 176×96 改為對齊背板的 352×176（LinearFilter、無 mipmap，不每幀重建）。光影與墨霧在 1280×720、DPR 2 的真 Chrome 上被 60 FPS 鎖住，GPU timer 有讀數但不足以宣稱零成本，兩者改為可選且預設關；墨霧多 3 個 draw call，暖機後無持續上傳。櫻花改畫 34 片並關掉 v08 幽火。局部景深預設開，遠景霧峰值低於原 c-lite 0.72，並以低頻目標平滑起伏。tilt 仍 .60。現行回歸 1826 PASS／0 FAIL／1 TODO。無真 iPad，不宣稱耗電改善。收據 `scratch/hd2d-v08-sakura/b3r.json`。未提交、未部署。

協調審查（Grok，實作終端已釋放）：複跑現行回歸仍是 1827 tests／1826 PASS／0 FAIL／1 TODO。神社裁切在景深關與 Canvas 都讀得清，邊緣強度 12.5 對 12.42，與 352×176 快取相符。整張告示牌仍用 LinearFilter，這是既有取樣，沒有再拆出一項局部修正。真 iPad、耗電與玩家美術仍待本人看。審查收據 `scratch/hd2d-v08-sakura/b3r-review.json`。

## 2026-12-12｜V0.8-B3R 玩家精修需求（待實作／驗收）

玩家回報：HD-2D 建築名比 Canvas 模糊；光影／墨霧差異不明顯，僅在效能成本極低時保留；櫻花數量與辨識度提高，移除一般空氣粒子，改用櫻花動態；保留局部景深，但上方霧氣過濃，參考雨港做緩慢、非週期感的隨機淡入淡出。限第三關 v08 隔離 DEV，保持 Canvas／其他關卡、戰鬥／成長／配送／素材原畫不變。以同場景開關 A/B 證據評估光影與墨霧成本，未測實機 iPad 不宣稱耗電改善；玩家集中驗收後再進 Boss 個性化。

## 2026-12-12｜V0.8-T4 妖櫻山道 Boss 個性化契約（未改戰鬥）

只讀盤點四波與尾王。契約在 `scratch/hd2d-v08-sakura/t4-boss-contract.md`：現行是同一套突進／羽扇／樹根，只換起點，尾王半血才加大；目標是按身份拆開招式表，對齊前兩關「第三波回到第一波、尾王另有專招」。該目標尚未生效。沒有改 Boss 戰鬥、數值、AI、動畫播放或音效路由，沒有生圖，沒有長局 AutoPlay。

## 2026-12-12｜V0.8-B4 妖櫻山道長局貼圖與觸控穩態

B4 沒有改效能路徑。玩家 v08-b0 匯出不在專案內，沿用給定數字：HD-2D、won、最近 7200 幀平均 59.958 FPS、1% low 55.693、0 context loss、fallbacks 空、最後貼圖 71,541,648 B、budget 100,663,296 B（正好是粗指標 96 MiB）、累計 1879 evictions 與 620 reuploads。結束時貼圖約為預算的 71%，最後兩分鐘不是卡頓。淘汰每 120 幀（超預算則 30 幀）只處理超過 120 幀沒看到、且不是目前實體在用的貼圖；超過預算，或動態 sheet 超過 360 幀沒看到，才釋放。重傳只在同一張 key 再被要到時加一，620／1879 是被用回來的比例。真 Chrome 1280×720 桌機：119 幀 59.995 FPS、1% low 59.52、0 幀超過 25ms、貼圖 40,199,056／167,772,160 B、0 eviction、0 pageerror、0 context loss。右移約 8 秒後 599 幀仍約 60 FPS、貼圖 42,296,208 B、3 evictions、0 reuploads。回旅路地圖 releases 0→1、貼圖計數清空、losses 仍 0；同一 v08 網址進夜町維持 Canvas。再進山道是新的 33,908,992 B，沒有疊在離開前的 42 MB 上。手動改 Canvas 只增加 release、不計 loss；切回後 loseContext 恰好 1 次，fallback 為 WebGL context lost，畫面改 Canvas，0 pageerror。模擬觸控 1280×720、coarse pointer、phase 仍是 play：148 幀 59.596 FPS、1 幀超過 25ms、1% low 39.76、貼圖 40,199,056／100,663,296 B、0 eviction、0 pageerror、0 context loss；離開後 releases 1、貼圖計數清空。`?dev=1&stage=sakura-pass` 不建立 HD-2D。正式第三關仍關，tilt 仍 .60。成長、配送、戰鬥數值、尾王 HP 與原畫都沒改。現行回歸 1824 tests／1823 PASS／0 FAIL／1 TODO。無真 iPad。收據 `scratch/hd2d-v08-sakura/t3-b4.json`。未提交、未部署。

## 2026-12-12｜V0.8-B3 妖櫻山道可切換光影、墨霧、櫻花與景深

v08 面板四個獨立開關：光影、墨霧、櫻花動態預設開，局部景深候選預設關。只作用 `sakura-pass` 的 `?dev=1&hd2d=v08`，不新增 URL 參數，不套雨港濕地、海霧、礁岩、岸浪或港町光影。其他關卡畫面不跟這些開關走。正式第三關 HD-2D 仍關，tilt 仍 .60。成長、配送、戰鬥數值與尾王 HP 未改，也沒有替換原畫。真 Chrome 1280×720：backend HD-2D、0 pageerror、約 60 FPS（119 幀、1% low 59.52、無 >25ms）。預設畫面角色、「神社」招牌與石階可讀；四個開關的截圖都有像素差。專項 5/5。現行回歸 1824 tests／1823 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/t2-b3.json`。B4 效能與觸控穩態還沒做。未提交、未部署。

## 2026-12-12｜V0.8-B1/B2 妖櫻山道接地與遮擋核對（無執行檔變更）

B1/B2 只核對，沒有找到需要修的腳底或遮擋錯誤，所以未改 js/ 或正式平衡；工作樹原有未提交 B0 變更全部保留。入口仍恰好 `?dev=1&hd2d=v08`（2 個參數；多一個 compare 參數即失效），`?dev=1&stage=sakura-pass` 仍是 Canvas 且不建立 `HD2D_V04R`。真 Chrome 1280×720：backend HD-2D、tilt 0.60、0 pageerror、0 fallback、0 context loss；兩段 2 秒 59.997／60.000 FPS，1% low 59.52／57.80，無 >25ms 幀。`sakura-house` 2、`sakura-sign` 2、mirrored 0；森林 35–37 棵。招牌基線與 Canvas 差 <1px；先前 overlay 的高度差是相機取景不同。桌機截圖 `b2-desktop.png` 同時有石階、神社＋「神社」招牌、山宿＋「山宿」招牌與森林前後層；`b2-tree-front/back.png` 用同一棵樹證明 larger-y 前景／北側背景。回歸 1819 tests／1818 PASS／0 FAIL／1 TODO。收據 `scratch/hd2d-v08-sakura/t1-b1b2.json`。未提交、未部署。

## 2026-12-12｜V0.7.2 E／1400HP 對照結案；V0.8 妖櫻山道 HD-2D 僅 B0

E：12 局、10 勝 2 死、0 錯誤，FPS 約 59.2–59.9，3 分鐘 Lv7.75、8 分鐘 Lv27.5，尾王 10 場平均 101.88 秒。現行回歸當時 1816 PASS／0 FAIL／1 TODO。1400HP 對照兩批各 4 局皆有效、8/8 勝、0 錯誤；A（2543–2546）尾王平均 131.4 秒，對上同種子 E 的 128.89 秒；B（2547–2550）尾王平均 69.12 秒，同種子 E 為 3 勝 1 死、尾王平均 89.33 秒。樣本仍小，不改正式尾王、不自動選定倍率。收據 `scratch/tool-lab-autoplay/v072-overnight/status.json`。

V0.8 只做隔離 DEV B0，未開正式第三關 HD-2D，未套雨港 shader，未改碰撞、平衡、題庫、音樂與原畫。入口僅 loopback／私網、port 8858、恰好 `?dev=1&hd2d=v08`，存檔 `yokai-hd2d-v08-sakura-pass-v1`。地面沿用既有泥土與石階 painter，以 512 世界單位串流；房屋、森林、道具用原圖與腳底錨點，招牌不鏡像。缺圖才回 Canvas，載入中不鎖死。WebGL context lost 後回到 Canvas。真 Chrome 桌機短測 backend HD-2D、tilt 0.60、約 60 FPS、0 pageerror、0 缺圖；步行後神社、石階與櫻樹仍在。無 `hd2d=v08` 的第三關維持 Canvas。模擬觸控有進 HD-2D，但暫停選單蓋住畫面，FPS 樣本 32，不算穩態。無真 iPad。現行回歸 1818 PASS／0 FAIL／1 TODO。B1 沒有另寫一套地形；B2 遮擋精修、B3 可切換光影／墨霧／櫻花／景深、B4 效能與觸控穩態都還沒做。常駐貼圖約 41–44MB，留待後續。預覽 [本機](http://127.0.0.1:8858/?dev=1&hd2d=v08)、[區網](http://192.168.50.107:8858/?dev=1&hd2d=v08)。未提交、未部署。

2026-12-12 玩家 PC 瀏覽器實際自然通關 B0：整體無問題，途中成長曲線暫可接受，Boss 個性化未完成。玩家匯出 v08-b0：phase won、HD-2D、最近7200幀平均59.958 FPS／1% low55.693、0 context loss、fallbacks空、最後貼圖71,541,648B／budget100,663,296B、累計1879 evictions與620 reuploads（需在B4針對長局釋放/重用分析，不能直接斷言卡頓）。玩家試玩通過B0，非iPad或最終美術核准；暫保留S3成長與配送數值，優先B1/B2場景精修、B3環境演出、B4長局效能，再設計C階段Boss個性化，正式發布仍待授權。夜間Grok單次agent launch於B0結束後閒置，下一輪改驗證Orca原生Run/Task DAG與完成事件喚醒。

## 2026-12-11｜V0.7.2 AutoPlay A 策略收據／B 參數實驗

A：真 Chrome 5分鐘，固定 seeds2531–2538、V1／V2／雨港 V1-port-core 各8局，24份有效收據、20存活／4死亡／0錯誤／0卡死；退出碼1為短測死亡。3分鐘平均Lv7.63／7.50／7.38，5分鐘存活者Lv13.83／13.29／14.00，首王擊殺2／2／3，最高技能Lv3／3／4，全部無Lv5。雨港 Core 三場達Lv4，暫選主策略（V2留作對照），原京都 Core 不適用雨港。原策略8/8、新策略獨立4/4斷言通過，既有混合換行測試檔未改。收據 scratch/tool-lab-autoplay/v072-a-strategies。B固定配送C、Boss/XP/怪數不變，三組普通怪HP曲線：控制100/95/90/90/95%、B1 100/93.33/86.67/86.67/95%、B2 100/92.5/85/85/95%（120/180/240/360/480秒）；同一Lab以隔離Chrome context 的 config.js response overlay 供應B1/B2，正式檔不改。先驗證曲線及其他profile隔離，再跑24局5分鐘。B結果：24/24、22存活／2死亡／0錯誤／0卡死，B0/B1/B2 3分鐘平均Lv7.75/7.50/7.25，5分鐘存活者Lv14.38/14.00/13.71，存活8/7/7，首王擊殺6/3/4，擊殺者平均耗時88.68/72.79/85.65s，Lv5取得1/1/0，平均橫向跨度9135.62/8742.54/7422.06。B0暫勝；樣本有限且同seed非逐幀重現，不宣稱降血因果。收據 scratch/tool-lab-autoplay/v072-b-hp。保留正式候選不變，C以雨港Core、B0、seeds2531–2542跑12完整局，觀測3/5/6/8分鐘等級、首次Lv5、尾王耗時與結局；C結果：12/12有效完整局、11勝1死、0錯誤／0超時／0卡死，3/5/6/8分鐘平均Lv7.33/13.58/17.67/26.33，3分鐘5/12達Lv8–10，8分鐘10/12達Lv25–30；11勝局均四技Lv5，首次Lv5約301–515秒，尾王11殺平均64.98秒、38–120秒，5場<60秒、4場60–90秒、2場>90秒（以未四捨五入時間判定）。收據 scratch/tool-lab-autoplay/v072-c-full。中後段Bot成長達標，前段偏慢且仍非真人等價。D固定B0/Core，以seeds2531–2538配對三組尾王Normal HP1400/1750/2100，各8完整局；只在隔離Chrome game.js response overlay替換陣列第四值，三組均走同一載入路徑，紀錄倍率及overlay送達次數，正式game.js不變；精確差異與語法驗證通過。D首批：24份收據、10勝3死8壁鐘超時1卡住2啟動錯誤。D0/D1/D2分別3/3/4勝、2/1/0死、1/4/3超時、2/0/1卡住或錯誤；各組均有尾王前極低FPS，最低平均0.833、部分2–6 FPS，不能據此選定倍率。所有收據保留 scratch/tool-lab-autoplay/v072-d-boss，overlay送達各1次。八路並行降至三路，先用相同seeds2531–2533重跑九局，三組同時一seed、仍1080s單局壁鐘上限，不減畫質、不修改遊戲規則；若仍異常需排查測試環境。D-R結果：9/9有效、8勝1死（D1死於202秒、尾王未出現）、0超時／0卡住／0錯誤，各局59.84–59.92 FPS；D0/D1/D2勝3/2/3，尾王耗時（秒）52/86/159、177/108、106/77/74，平均約99/143/86，60–90秒達標1/0/2。玩家回報D首批同期另跑模型、疑似VRAM/RAM競爭；未直接量測當時資源，故首批不納入倍率決策。D2暫選候選（僅3場，D1亦有早期構築落差，不宣稱倍率因果）。E使用獨立seeds2543–2554、D2隔離覆蓋、B0/Core、四路並行12局；開跑前RAM可用33.4GiB、4090 VRAM使用2595/24564MiB。E驗收後才決定是否將尾王2100寫入正式檔，仍須真人驗收。未修改正式尾王、未部署。

2026-12-12 夜間批次：E仍執行時已建立並啟動 scratch/tool-lab-autoplay/v072-overnight/queue.cjs（status.json為進度），待12份E收據完整後執行現行回歸及相同新種子的D0對照，每批4局、最多2批，依剩餘執行預算與RAM≥12GiB／VRAM空餘≥8192MiB門禁，異常即停，不改正式程式、不提交部署。V0.8妖櫻山道素材前置檢查已完成：manifest 39筆、約11.99MB、0缺檔／SHA不符／尺寸不符／清冊缺漏／metadata解碼錯誤，詳 v08-stage3-assets.json；非實際HD-2D適配或視覺驗收。Grok CLI當前MCP1環境未登入，Ollama list逾時，未啟動兩模型以避資源競爭。

## 2026-12-11｜V0.7.2 雨港配送與成長候選（未達集中驗收門檻）

接續未提交 V0.7.1（HEAD 7cf0737、原18個未提交檔案），保留海浪、符咒 GPU 貼圖重用與畫質。配送 A/B/C 受控沙箱各24 seeds×8次，三組均192/192、0越界／缺單；平均不同房屋6.8／8.1／9.5，橫向跨度4188.4／5510.7／6312.1，近期重複8.7／7.5／5.8，平均合計路程1540.8／1975.6／2020.4。選C作候選：取件400–1400、送達≤1500、合計≤2600、近程15%，最近8次造訪重複權重1/(1+3×次數)，保留詞匹配優先、合法路線及無替代保留原單，新局清空。Normal新生成普通怪HP 0–120s 100%、180s 95%、240–360s 90%、480s起95%（區間線性），怪量、技能、XP、Boss不改。聚焦22/22，完整1816 PASS／0 FAIL／1既有TODO。真Chrome AutoPlay V2 Expert隔離3分鐘配對 seeds2531–2533：原版Lv8/8/8、配送5/3/4；候選Lv8/7/7、配送5/4/4，均無錯誤、未取得Lv5，非真人Lv13的等價基準。候選橫向跨度6839/6396/5870；舊版僅最大離起點距離2224/3602/6973，不能直接比較跨度。新增 AutoPlay 首次Lv5、探索包圍盒及配送規則雜湊。加速VM以原V2策略的2531兩場部分診斷：A 392s敗Lv13，C 480s Lv10、前兩王104/110s；其餘種子因沙箱缺 setTimeout 中止，未視為完整證據。收據 scratch/tool-lab-autoplay/v072-baseline-short、v072-candidate-c-short。成長尚未達標，完整局及尾王1/1.25/1.5未比較，保留Boss原HP。未提交、部署或要求真人重複長局；未量測新增耗電改善。

## 2026-12-11｜V0.7.1 雨港平衡與 GPU 上傳優化（待玩家驗收）

Normal 新生成普通小怪 HP：0–60s 100%、120s 90%、180s 80%、240s 起 75%，怪量、速度、傷害、XP、Boss 不改。配送以當下玩家位置的二維直線距離選完整路線，取件 250–1100、送達≤1250、合計≤2000，近程選擇率30%，相鄰屋可配送；交貨後重驗未取件委託，保留已取貨與互動中委託、無合法替代時保留原單。24 seeds 連續8次交貨回歸，360筆抽查無越界或完全缺單，允許少於三張。Shiome HD-2D 原圖直立投影、正常寬高比及左右朝向。核准海浪圖集裁切 UV、保留五級羽化安全通道、超過裁切預算用原 painter；飛行符咒直接圖集、Lv5碎片沿用17火星5煙塵的幾何與色彩，以320×64快取貼圖重用。固定35幀 A/B/A：潮浪41,108,480→0→41,108,480 bytes；8符咒28,672,000→0→28,672,000；碎片17,346,560→0→17,346,560；混合三術仍41,108,480 bytes，未宣稱全局耗電改善。觸控Chrome隔離短測 A/B 無 pageerror，合成測試僅非必要 stage-audio-review/files.json 未提供。完整1816 PASS／0 FAIL／1既有TODO；正式入口桌面HD-2D（含故障回退）、Canvas、觸控3/3，0 pageerror、0缺圖。保持原FPS/畫質設定。DEV 8857 本機及 LAN HTTP200，待真iPad長局、難度與視覺驗收；未提交部署。無關 package 與 pnpm lock 保留。

## 2026-12-11｜V0.7 小王兩側潮浪正式修正

玩家回報第二關小王兩側潮浪仍使用舊圖。將新版 safe-lane tide 的啟用條件由尾王決戰改為全雨夜港町，進關即預載核准八幀 Grok 圖集，Canvas／HD-2D 共用羽化安全通道及移動淡出，避免舊 crest 疊畫。四波共用渲染測試驗證未改安全通道、傷害、速度、AI 與原預警；舊 tide_v03 仍供其他水系地面招式及載入失敗備援，保留。完整1809 PASS／0 FAIL／1既有TODO；公開靜態入口桌機HD-2D、Canvas、觸控3/3，0缺圖、0 pageerror；尚待玩家實戰美術與真機效能確認。

## 2026-12-11｜V0.7 雨夜港町正式發布整合

玩家指定尾刀圖已接入正式 `assets/img/stages/rain-port/scene/rain-port__finisher.webp`（1672×941、909574 bytes、SHA256 8b9e8dd5fa51531b07030962da986125cc4ce1c266b8e9d804b4fdab9eeb6082）。15組核准港王動畫、Grok海浪定稿及靜態備援、三礁岩、拍岸六幀及音效共22媒體已轉正式，候選/影片不發布。港王正式尾戰解封後啟用C4機制及50%防禦，強制招式僅限Lab；兩關尾刀沿用2秒、缺圖不中斷。公開HD-2D按關卡選擇第一關V0.6或第二關V0.7，第三至八關Canvas，保留正式存檔、逐關解鎖和Canvas回退。素材清理同步提交。公開靜態子路徑短測3/3（桌機HD-2D含故障回退/純Canvas/觸控），0缺圖、0 pageerror，完整回歸初驗1806 PASS／0 FAIL／1既有TODO；港王正式決戰與動畫聚焦另驗。真iPad/iPhone長局尚未驗證。

## 2026-12-11｜第三批：主角、場景物件與旅路舊圖退役

玩家授權舊主角、物件及旅路圖片清出正式資產目錄。本批封存22張／17,114,476 bytes：第一版主角站立／兩走路／衝刺PNG+WebP及走路raw共9張；兩套舊旅路背景PNG+WebP共4張；地面／三場景物件舊PNG共5張；結算勝敗與兩旅路地標PNG共4張。逐檔SHA驗證，retired索引與SW同步；主角V2待機升為地圖及戰鬥核心、五動作仍低優先背景下載；同角色待機備援，取消第一版及舊旅路下載。勝敗WebP為900×1200完整圖，舊原稿裁切表移除；地標現役640×320 WebP保留。正式根目錄剩18張圖（含仍有用途的Boss／封面備援）。素材工具同步現役路徑；聚焦91/91、完整1806 PASS／0 FAIL／1既有TODO；盤點1574現存／145映射／4歷史local-only合法缺席，SW1556媒體。未做真人跑關、未提交或部署。

## 2026-12-11｜第一二關建築／小怪素材整理（第一批）

五棟雨港 B2.5R3.4 核准 WebP 原位元升為 canonical objects，Canvas／HD-2D 共用載入圖，HD-2D保留融合、不再從原稿路徑重複載入；三棟夜行町房屋由 scene 移到 objects，位元不變；40張舊圖（8700914 bytes）封存，含五類小怪30張第一版及同位元重複圖、舊建築10張（其中5張舊canonical bytes與封存legacy相同）。第一關五類小怪取消第一版PNG回退、保留正式WebP及重試；港霧大妖四個原稿PNG/WebP移到 `art/stage2-rain-port/characters/boss-roster/ikari-umibozu__sprite__{idle,attack}.*`，同步來源索引及生圖工具。兩關路徑索引已更新。清冊146映射/94相容alias、1628現存/4歷史local-only合法缺席；快取重建1610媒體。新版雨港20圖包5344544 bytes，五建築1066060 bytes，保留原畫並獨立預算限制；聚焦70/70，Canvas／HD-2D Chrome短測2/2載入同一5圖且未請求舊建築、零pageerror。其餘非建築雨港舊地面／道具／敵人及其他共用資產仍有相容實體，未冒稱全目錄遷移。未提交／部署，待玩家實機及後續清理。

## 2026-12-10｜被動／御守素材退役及第二關尾刀演出預備

核對 UI 實際路由：releasedUiArt 固定 true，現役 B13 九被動及 B11 御守。刪除不會執行的 B7/warm 分支，保留 washi-v2 補油錯誤備援；83張舊圖（5226752 bytes）與3份舊 manifest 移至 `.cleanup-archive/images/`，逐張 SHA 核對、inventory retired 與SW同步。歷史測試改驗現役圖與退役紀錄，舊 normalized 生成器改從 archive 讀、scratch 輸出；前輪詞圖退役測試加入 current，保留原混合換行。聚焦36/36，完整1806 PASS／0 FAIL／1 TODO（含新增尾刀路由測試）；隨後將第二關候選路徑調整到 DEV runtime，尾刀聚焦11/11、serve-tilt語法通過。

第一關既有2秒演出保留，第二關原無尾刀圖且 loader/official kill 只限第一關。現已改 stage-specific，換關清除前圖、缺圖原勝利流程不阻塞；雨港暫僅 DEV `?dev=1&hd2d=v07&finisherStage=rain-port#finisher` 明確試播，精確 whitelist `art/dev-runtime/img/stages/rain-port/scene/rain-port__finisher.webp`，正式版及自然跑關不請求未交付圖。生圖構圖及來源見 ART_PROMPTS.md 首節；尚未有本機候選 WebP，需完成圖片、實際試播核准，再升級正式路徑。未提交、部署，未變更戰鬥玩法。

## 2026-12-10｜玩家素材選擇確認及九張舊詞圖正式退役

玩家確認九張詞圖是有意清理，第一關 2720×1530 尾刀圖為本人選擇的新版本，核准保留，不需再次美術驗收。上一輪暫時復原詞圖僅為確保缺失不破壞 fallback；本輪核對公開八關所有 280 筆關卡詞圖（前七關各20、第八關複用140），全部現行 delivery URL 存在。移除 DEFAULT_WORD_ART 舊圖片 fallback、更新 index script cache key；九張原圖逐一核對 SHA 後移入既有 Git 忽略封存 `.cleanup-archive/images/assets/img/words/`，清冊由現役移入 retired，重建 SW 移除九個舊 URL。舊教材音檔不在本次範圍。新增全八關路由回歸，不放寬既有資產檢查。聚焦16/16，資產盤點1751現存/151 alias，4歷史 local-only 合法缺席。今後玩家有意退役的素材先查現役引用、移除舊路由並同步清冊／快取，不因缺檔測試而無條件復原。仍待自然跑關與真 iPad 驗收；未提交部署。

## 2026-12-10｜C4-Final P0 回歸歸零，發布仍暫停

Codex 週額度僅剩4%，改 ChatGPT 透過 MCP1 直接施工，未呼叫其他 Agent。9 張仍被 delivery-icon-art.js 作教材備援的詞圖由 HEAD 原始 bytes 取回，逐一核對既有清冊 SHA/大小，不覆寫其他變更。15 組 Git 忽略的港王 DEV 圖集由盤點器明確白名單掃描，驗證 manifest 完整集合及各檔 SHA，乾淨公開 checkout 可整組不存在、本機部分缺失/錯 hash 不允許，仍禁止提升為公開 alias。第一關工作樹既有較大尾刀圖（2720×1530，HEAD 1670×942）保留，同步清冊 bytes/SHA 及重建 SW，Worker 僅該圖一行雜湊變更；清晰度版本是否為最終核准仍應於發布審查確認。資產/快取13/13，DEV bundle 缺整組/完整/錯hash/部分缺失四種探針通過，完整現行 1804 PASS／0 FAIL／1 TODO，沒有改測試 oracle 或玩法。

重查自然跑關2531原始收據：有視窗 Chrome 至120.1遊戲秒耗633.4牆鐘秒，之後至500秒各約0.81–1.00倍遊戲進度/牆鐘時間；無頭至120.1遊戲秒耗125.6秒。異常主要在第一波180秒以前，不能歸咎尾王動畫；根因仍未定位，兩次構築分岔。兩組尾段主動等級僅1–2、偏多被動，頭less 533秒油盡前最後跑怪命中10油，兩組均未抵達尾王，尚不能判定正式平衡。未新增長局測試或修改策略、未實施紋理預熱（15張全駐120MiB超觸控預算）。保留 R8 最佳化及既有真機入口；待自然跑關與 iPad 驗收、公開資產/入口發布審查。未提交、推送、部署。

## 2026-12-10｜C4-R8 第二關收尾候選，發布暫停

水遁出水警示、命中及爆發足跡共用 189／94.5 世界半軸，為水灘兩軸各 1.5 倍。Canvas 與 HD-2D 桌機及觸控模擬一致。修正雨港只限制 Y 的海岸邊界導致 Boss 追擊停住，八關第一／第四波受控追擊、潛行穿屋和致命扣油通過。奔流作用期 HD-2D 上傳 1.92→0.61 MiB／幀，四方海嘯 1.85→1.54 MiB／幀，兩者約 59 FPS。滿血港王以 Lab 續航配裝在桌機／模擬觸控皆完成擊殺，0 非預期回退。正式入口與第一關靜態回歸 6/6。現行 1,802 PASS／2 FAIL／1 TODO，仍有詞圖／清冊範圍及第一關尾刀快取問題，維持正式 V0.6。第二關 [iPad 區網 DEV](http://192.168.50.107:8857/?dev=1&hd2d=v07) 已驗證載入，真機待驗。自然跑關、完整效能數據與素材證據見 [C4-R8 驗證報告](docs/C4_B3_B6_REVIEW.md#c4-r8-收尾與效能回歸2026-12-10)。

三次自然跑關在 264 秒被擊倒、504 秒碰到牆鐘上限、533 秒油盡，均未到尾王，0 非預期回退。第二次可見視窗 24.94 FPS，第三次同種子策略無頭 Chrome 59.83 FPS，低平均 FPS 根因未定位。未達發布門檻，未提交或部署。正式站實測仍供應 `20261209-v06-entryfix`。

## 2026-12-10｜C4-B6 港霧大妖本體動畫整合（待玩家驗收）

Herdr 確認 Grok／AGY 已閒置，從各自專案交付路徑核對15支MP4及15組八格透明WebP（Grok進攻7、AGY移動／水遁8，120幀、6723682 bytes）；SHA、alpha、尺寸、幀差、影片可讀、逐格接觸表核對。原稿保留，複製至 DEV enemies/ikari-umibozu，manifest與inventory新增15筆。Grok按中性姿態約215世界單位身高縮放（圖格295–343），AGY保留280；各自錨點保留。動作依實際戰鬥相位，水遁前搖最後.25秒起出水蓄力、破水命中同步、收招恢復；消除重複水灘；Canvas真動畫優先於既有roster美術，潛行不顯示本體影子。無專屬charge影片，衝撞移動共用walk、前後搖sweep；不宣稱新獨立影片。61/61聚焦回歸，manifest及15圖集HTTP 200。Canvas與HD-2D實際水遁短測2/2通過（沉水、水灘、出水實際繪製／WebGL紋理上傳、零pageerror）。HD-2D另測海嘯、奔流、水柱均觀測到8格及預警／active／recovery，但額外紋理探針未捕捉到上傳，等待條件逾時，未標完整通過；實際攻擊動畫觀感、其他招式／疲憊／死亡、真機效能待玩家驗收。不改R7傷害／平衡、不重生成、不提交部署。

## 2026-12-10｜C4-B2／B6 Grok 進攻動作候選

Grok 訂閱內影片工具產出港霧大妖七支進攻候選，目錄 `art/stage2-rain-port/characters/vfx/boss-motion/grok/`：sweep、slam、tsunami、chase、pillars、tidal-fan、tide。各含原 MP4、8 格 1024×2048 透明 WebP 與 JSON。未併 manifest、未改遊戲程式、未當 B6 完成。AGY 水遁組仍缺。

## 2026-12-10｜C4-R7 奔流畫外進場／雙命中／追蹤水柱

依玩家 R6 回饋，奔流預警末採當下未加邊距視野，從迎浪側邊界外48單位開始，方向不變，波前終點至少越過對側48單位且延至施放時玩家前方一個視野寬；速度保持115%預警起始正常走速。水體與四方海嘯共用全視野上下 overscan、足夠長的浪身，無房屋安全通道；單次施放最多2次接觸，間隔至少1.05秒、尊重既有無敵、每次原24傷害及180擊飛、收招移動淡出不變。及早逃跑可累積領先，不再保證每次都需衝刺。密集水柱仍18–20／21–23，約1/3（四捨五入）最近的柱在前搖以88%走速（最低120）追蹤活玩家，餘2/3採獨立種子非週期隨機遊走，速度160–240、每0.16–0.48秒重新抽方向，地形掃掠檢查、前搖末鎖定，不改傷害。聚焦61/61（雙向釋放視野、最大2次/間隔/無敵、30種子、追蹤與游走差異、地形）。HD-2D Chrome 短測2/2：奔流進場波前仍在畫外、繪製垂直1360對視野1000、八格全播、完整收招實際1次命中；水柱23根=8追蹤+15隨機，移動與鎖定已觀測，零錯誤。第二次實際命中與自然戰鬥手感待實機。未改B1/B3/B6、未提交部署。

## 2026-12-10｜C4-R6 玩家回饋：奔流與強化水柱

B1 保持金紅全邊粗箭頭，B2 使用青白雙短箭頭從畫面中央快速推進，不再顯示兩招文字提示，保留警示音。B2 速度為預警起始實際正常走速（含裝備及當時地面修正）的 115%，不再限230；施放瞬間沿已鎖方向從玩家後方42單位起浪，總行程仍一視野寬、原傷害擊飛及淡出不變。B4 50%以上仍5柱；25–50%（不含50%）18–20、低於25% 21–23，增加8根；內中外分布最外約470單位（加隨機偏移），獨立隨機相位與速率漂移，預警1.8秒末鎖定實際傷害點。不特意保留安全區，玩家起點有中心柱；地形阻擋不足時減量／少於5跳過。B3機制未改，B6仍缺真正影片圖集，前輪已接收器待素材。Herdr 官方 skill 要求 HERDR_ENV=1，MCP1 外部 runner 未符合，未派工、未重試逾時 CLI、無付費API。聚焦59/59，30種子檢查水柱分布及移動、奔流步行命中及定時衝刺逃離。待玩家實際觀感與真機驗收。未提交、未部署。

## 2026-12-10｜C4-B3～B5 港王 Lab／B6 影片未完成

DEV Boss Lab 雨港第四波接上水遁、強化水柱與三段節奏。正式雨港、學生版、B1／B2 招式數值不改。沉水 0.6 秒仍可打；潛行、預警與破水無敵且不可鎖定，出水後 1.5 秒可打。水灘為基礎移速 150／165／180%。水柱在 50% 與 25% 以上沿用較高段：5 柱、10–12 柱、13–15 柱；密集柱先留可走缺口，無缺口就跳過。B1 重複 28 秒、B2 重複 22 秒三段都保留。HP 1400、固定減傷 50% 不變。B6 沒有新影片或 atlas，潛水畫面是既有水柱圖與警示環的後備。聚焦測試與 Chrome 短測通過；現行回歸 1798／1801，兩筆失敗是工作樹原本缺少的詞圖與尾刀圖雜湊，不是這次戰鬥改動。玩家尚未驗收。詳見 [交付報告](docs/C4_B3_B6_REVIEW.md)。未提交、未部署。

## 2026-12-10｜C4-B1 R5 玩家核准／C4-B2 左右奔流追擊

玩家核准 R5，四方海嘯機制／美術結案。B2 雨港尾王隔離 DEV：左右擇一，方向鎖定，從玩家後方 160 單位起浪，橫跨道路、前進當下視野一個寬度，無屋後安全通道；1.8 秒箭頭預警，速度為當下可走速度（上限230）的94%（標準216.2），120 命中厚度，24 傷害一次、180 向浪行進方向擊飛，.8 秒繼續前進淡出，收招後22秒候選間隔；施放前使用當前碰撞資料檢查預警內可走到的水平逃跑路線，找不到則換向或跳過。B1 原靈玉沖失維持，不擴展至B2。港王決戰全部實際受傷命中（含普通接觸、潮浪、潮扇、水柱、衝撞及 Boss 彈）共用第一關逐幀碰撞擊飛，保留盾／無敵、原傷害、原防禦。第一關程式不改。聚焦106/106；Chrome WebGL受控短測強制排程B2、原規則施放：左向923.08單位、八格Grok完整、命中一次、180擊飛佇列、實測位移176.81、完整收招、仍HD-2D、零錯誤／警告。自然跑關及地形多種子未驗，待玩家核准。影片分工規格見 docs/ART_PROMPTS.md C4-B2，Grok先揮錨橫掃、AGY先沉水／出水；Herdr兩席idle但MCP1不在pane內，未派送、未生成本體影片。其餘待機、移動、施法、受擊、疲憊、死亡與B3潛行／破水後續按同角色規格擴充。未提交／部署。

## 2026-12-10｜C4-B1-R5 可見房屋遮蔽／移動淡出

依玩家 HD-2D 實機回饋，四方海嘯於預警開始快照未加邊距的當前視野，僅收錄與視野相交的房屋碰撞 footprint，畫面外屋不參與掩護、逃生檢查或裁切；不隨鏡頭移動改變同次掩護。沒有可用掩護時維持跳過施放。原安全走廊潮浪 recovery 視覺再前進 280 單位，於 min(.8秒,原收招時長) 內同步淡至零，不延長傷害窗口、原安全走廊或 AI 時序。Grok 主浪、既有警示／傷害／減傷與 780 長度不變。HD-2D 合併 Boss Lab 入口 `?dev=1&bossLab=configure&hd2d=v07&harborWaveArt=grok`；Canvas 入口亦保留。聚焦 103/103；Chrome WebGL 受控短測完整四方海嘯與注入舊潮浪：7 筆畫面外候選全部排除、八格全用、淡出 21 樣本，front 340→620、alpha 1→0，HD-2D 244 幀、啟動期間 Canvas 6 幀，結束仍 HD-2D、零錯誤／警告。實際美術、自然戰鬥及裝置效能待玩家驗收。未提交部署。

## 2026-12-10｜C4-B1-R4 Grok 海浪主體／裁切邊柔化

玩家選定 Grok 主體，移除主浪前端額外浪花及異風格拍岸補邊。雨港第四波 Boss Lab 預設 Grok，AGY 顯式比較仍保留；兩組影片母稿與八格 1536×2048 RGBA WebP 已生成並驗證讀取，Grok 1191164 B、AGY 985286 B。R3 的 A/B 入口白名單及撞屋 nearView 作用域錯誤已修復。R4 不再載入舊拍岸浪花供 Boss 使用；房屋背浪、安全走廊只在受水側 24 世界單位內以四段透明度羽化原浪像素，安全區不變，主浪天然前端不再疊圖。舊雙側潮浪改同一連續來源裁切通道，而非各自拉伸；保留 780 長度、收招淡出及既有傷害／掩護／警示。異風格撞屋貼花移除，本版先以分流邊柔化呈現，不另生成專用撞屋浪花。聚焦 99/99；Chrome 受控短測預設 Grok 四方海嘯完整一次及注入舊潮浪完整一次，兩招各八格實際繪製、羽化及收招淡出 alpha 記錄、舊泡沫繪製 0、遊戲迴圈錯誤 0。真實美術、效能與自然戰鬥待玩家驗收。不新增影片、未派其他 Agent、未提交／部署。

## 2026-12-10｜C4-B1-R3 動態泡沫／影片動畫候選契約

玩家指出靜態海浪平移、裁切硬邊、舊潮浪過短且驟消、水平掩護偏窄及撞屋缺浪花。R3 DEV 先重用已核准 6 格拍岸浪花（1536×144 atlas，73398 bytes）作動態浪脊、背浪邊緣與撞屋接觸浪花；舊潮浪水體 300→780（2.6×）、尾端預快取羽化、收招最長 .8 秒淡出（連招按原 recovery）。不改舊潮浪傷害、走廊及 AI；新海嘯原 760／24 不變。水平背浪帶依 tilt .60 對 Y 補償 1/.60，物理建築 footprint 不變，掩護、逃生檢查和繪製共用擴展 footprint；四方海嘯期間房屋取消角色遮擋透明化。聚焦回歸 88/88；兩次 Chrome 受控短測未完成整次海嘯（第二次戰鬥 5.12 秒、0 pageerror、六格全用、630 次浪花繪製、零命中、撞屋未觀測），不得標完整通過，舊潮浪淡出及撞屋需再驗。Herdr 清單已見 Grok／AGY idle，但 MCP1 Runner HERDR_ENV 未設，依 Herdr skill 不從外部 pane 發送指令；未派送、未生成影片。共用影片→8 幀 RGBA WebP atlas 規格見 docs/ART_PROMPTS.md，已預留顯式 grok/agy 兩個 DEV 入口，缺素材回退 R3；兩候選尚不存在，未驗收。保留未提交成果、不部署。

## 2026-12-10｜C4-B1-R2 海嘯與舊潮浪視覺精修

依玩家圖一至三：保留已核准 64–86px 動態大小與 2.8 秒／三聲警示，改粗短 `➡` 文字樣式並旋轉四向；移除綠框。四方海嘯以真建築 footprint 背浪側整條通道遮蔽，免傷與繪製同方向延伸至掃掠終點，不再限 260；水體置於房屋／角色深度排序前，保留建築本體。橫跨全方向側軸，固定世界波前，掃掠邊界預留 500、繪製依當下視野外擴至少 180，水體加長，避免鏡頭移動露邊。保留 760 速度、24 傷害、120 命中厚度、50% Lab 減傷；移除新海嘯矩形藍底與疊加舊浪頭。原 PNG 保留，清除微弱 alpha 邊緣並轉 WebP 1536×1024 RGBA，3701213→601110 bytes（−83.76%），本機 allowlist 精確允許 WebP、HTTP 200。舊安全走廊潮浪在雨港第四波 DEV 使用同一素材浪頭裁切成兩側連續水體，不再疊四個獨立直立浪頭，原命中及走廊不變。聚焦 87/87；真 HTTP Chrome 四方海嘯受控短測：三聲預告、1670 次箭頭繪製、195 次新 WebP 繪製、336 次遮蔽裁切、零綠框／藍底、掩護零命中、0 pageerror。舊潮浪尚未單獨瀏覽器視覺驗證，兩招實際美術仍待玩家驗收；僅 DEV，不部署。

## 2026-12-10｜C4-B1-R1 海嘯視覺／警示修正

玩家核准原速度、傷害、尾王防禦及圍觀；方向警示、遮蔽判讀、沖失靈玉待修，小怪沖刷未測。本機 DEV 保留既有碰撞、2.8 秒預告與平衡，箭頭改 64–86 px 金黃粗紅邊、0.9 秒向內推進／脈動；依遊戲時計在 0／0.9／1.8 秒三次嗶聲，最後音高上升。預警綠色背浪範圍以玩家半徑內縮計算；海嘯由上層連續水體＋原始 120 單位命中波前合成、掩護區裁切，水體收招淡出。靈玉沖刷 1.05 秒、殘影與消失提示。專用美術候選入口 `art/dev-runtime/img/vfx/enemies/ikari-umibozu/ikari-umibozu__four-way-tsunami.png`，缺圖仍沿用舊水浪 raster 裁切；新圖尚未整合。聚焦 86/86；真 HTTP Chrome 短測三次預警、約 80px 箭頭、1120 次綠區繪製、132 次連續水體、265 次裁切、合法掩護零命中、0 pageerror。實際聽感、完整畫面及靈玉殘影、小怪沖刷待玩家核准；不改正式、不部署。8857 預覽服務已恢復。

## 2026-12-10｜V0.7 視覺收尾／C4-B1 四方海嘯 DEV

玩家授權停止第二關大規模美術擴充，轉入尾王機制。B4-R1 保留現有畫面與效能修正；真 iPhone FPS、iPad 超過十分鐘續浪、實機混音與霧量仍須本人複驗，未宣告正式驗收。C4-B1 已接入通用 Boss Lab 的雨夜港町第四波，正式與 V0.7 自然跑關維持原玩法。四向箭頭、固定世界座標掃掠、建築碰撞 footprint 背浪遮蔽、保證預警內有可走掩護（否則跳過），波前可沖擊圍觀小怪、永久沖失靈玉。尾王決戰停止新配送、保留已接最後一單，共用第一關 D3／R4.1 雙向圍觀與續命燈油（玩家擊殺 10%、Boss 擊殺 25%）。Normal 原 HP 1400，Lab 預設固定減傷 50%，可比較 80/90%，不照搬石柱／回血。預警 2.8 秒、候選 760 單位／秒、120 寬波前、260 深掩護、傷害 24、收招 1.5 秒、28 秒再放均待玩家調整。暫用既有水浪 raster、箭頭提示與幾何遮蔽作 DEV 機制驗收，非正式美術。專項及第一關／HD-2D 聚焦 85/85。真 HTTP Chrome 兩次受控單招：未掩護命中一次；合法掩護點零命中、57 次背浪區裁切、2 名圍觀小怪、注入測試靈玉被沖走並永久移除；50% 減傷設定、兩次均完成收招及 0 pageerror。未跑真人自然戰鬥。[Boss Lab](http://127.0.0.1:8857/?dev=1&bossLab=configure)。後續 C4-B2 左右奔流、B3 水遁、B4 強化水柱；未提交／推送／部署。

## 2026-12-10｜V0.7-B4 真機回報修正

iPhone 約第 5 分鐘 36.11 FPS、後段戰鬥 24.30 FPS，靈針占後段貼圖上傳 51.6%。iPad 在延長戰鬥遇到海面停住，定位到日出視覺時鐘固定。本機 DEV 改用雨景時鐘帶動海浪，靈針改快取。專項 44/44，Chrome 受控 12 枚靈針暖機後上傳 1.42 MiB／幀→0。真機 FPS 和 10 分鐘後續浪待複驗。[配置與驗證](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b4-device-r1)

## 2026-12-10｜V0.7-B4 近岸薄霧與遠景層次

雨港 v07 隔離 DEV 已加 B4 冷青海霧與遠景分層，可切回 B3。近岸和戰鬥區使用 C-lite 保護，陸地與角色沿用既有畫面。專項 37/37、真 HTTP 桌機／模擬觸控 2/2、0 pageerror。定格約 60 FPS，B3／B4 繪製呼叫與貼圖量相同。待玩家確認霧量、畫面層次及實戰閱讀。[配置與驗證](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b4)

## 2026-12-10｜V0.7-B3 北岸拍岸水花

8857 v07 北岸浪花依玩家回饋重畫為六格長條，寬度為首版兩倍，中段浪脊、兩端低薄白沫。玩家已核准長版浪花。近岸拍岸實錄可在面板開關，實機混音待驗。長版專項 26/26，Chrome 真 HTTP 2/2，0 pageerror。[配置與驗證](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b3-shore-splash)

## 2026-12-09｜V0.7-B2.6R3 混合礁岩與 B3 雨夜光影

8857 v07 隔離 DEV 預設 C＋B3。高礁優先遮北海主要接縫，低礁分散於次要縫與開闊水面。A 原礁、B R2 遮縫及舊低礁分布可比較。B3 可切回舊光影，作用於建築鄰近濕地、基座、岸邊與礁岩。五棟／三礁定稿自動載入及缺檔回退保留。專項 14/14，Chrome 桌機／觸控模擬 2/2、缺檔 1/1，0 pageerror、約 60 FPS、兩模式常駐貼圖量相同。實際礁圖開場縱縫遮覆 29%→54%。待玩家確認自然岸線、雨夜光影及實戰可讀性後續 B4。未提交、推送或部署。[完整驗證](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b26r3-b3)

## 2026-12-09｜V0.7-B2.6R2 定稿自動載入

玩家要求不再手動選檔。沿用既有8857 stage2 scene供應路徑，精確v07 DEV gate自動讀b25r34-approved五棟及b26-approved三礁，兩組分別全數解碼後原子啟用；預設建築融合B、礁岩遮接縫B、水域B2R1、濕地B1。保留原圖/A/B及手動替代；缺檔該組保留原圖。八檔HTTP與本機SHA一致；實際Chrome PC/模擬觸控2/2未選檔即5+3載入並繪製HD-2D（建築2/3、礁岩3/4、紋理30431888/32453264 bytes、無pageerror、預算內）。缺檔雙組回退通過，專項13/13、語法/diff/HTTP200。正式素材/玩法不動，未提交部署；接續B3光影/B4雨霧。

## 2026-12-09｜V0.7-B2.6R1 礁岩遮海浪接縫

玩家已實機看到三種低矮礁岩，要求利用其遮海浪接縫。核實 canonical 海面512×512、tileImage 世界原點格線；新礁岩三檔已在b26-approved且SHA符合交付包。DEV礁岩A原分布/B遮接縫（選檔預設B）；北岸優先貼海面縱縫，中心固定世界格線±24、寬300–354、腳底岸外12–50；稀疏外海礁群在近岸140以外的最近橫縫交會處，寬260–314、保持原長寬、固定hash、無鏡像及重抽。只遮局部接縫、非貼圖完全無縫；不改海浪shader、船、碰撞、正式S1/Canvas。專項13/13、語法/diff、8857 runtime/renderer HTTP200通過；真畫面遮蔽程度待玩家A/B，未提交部署。後續B3/B4。

## 2026-12-09｜V0.7-B2.6 礁岩美術核准、DEV 接線

玩家核准新三礁岩（低矮橫礁/斷層/散礁）。由末張真手繪透明圖拆分成768×101/260/235 WebP，ZIP完整；MCP1 host provenance拒絕，待玩家放置於art/stage2-rain-port/scene/b26-approved/並在DEV一次選三張。runtime三檔原子載入、自動開水域深度、原圖/候選切換、來源SHA記錄；renderer原槽位/寬/腳底不變，新圖保持比例且不鏡像。專項12/12，8857已重新啟動HTTP200。未測實際礁圖同場/效能。五棟B2.5R3.4已在指定目錄，SHA與交付ZIP完全一致，WebP/尺寸/alpha均通過，正式圖尚未覆蓋。未提交部署。下一步實圖同場後B3/B4。

## 2026-12-09｜V0.7-B2.5R3.4 五棟雨夜建築玩家核准

玩家確認最新版雨夜色調、濕潤材質及指定魚市工坊格局的同場效果通過。交付包 rain-port-b25r34-rainy-night-five-buildings.zip，五張WebP待使用者解壓至已建立的 art/stage2-rain-port/scene/b25r34-approved/；收到檔案後核對SHA/尺寸/alpha，保留原正式五圖再安排替換。不假稱已落本機或已部署。B2.6 接續礁岩：現有 rain-port__cliff-north-rock.webp 保留，新增真正不同輪廓的2–3種低矮濕礁變體，不靠鏡像縮放冒充新圖，延用水域槽位、不侵入岸上可走區。後續B3光影、B4雨霧景深。未提交部署。

## 2026-12-09｜V0.7-B2.5R3.2 船具店美術核准

以實際Three.js 18°／yaw32°無線白模（SHA256 8cd6aec5e16738a1ce635c44fc13817bef77acfa3a4bf725c624da0b2ac5e329）引導單層碼頭商屋 AI 覆繪，玩家明確「可以，這版通過」。核准本次視覺候選，非正式替換或遊戲內驗收；成品透明通道、來源SHA、疊圖量測及實際HD-2D A/B仍待核實。下一步沿用相機分別製作魚市工坊低矮開放加工棚、港町倉庫單層挑高裝卸建築白模，再覆繪、同場驗收。保留核准兩棟及正式素材、玩法；未提交部署。

## 2026-12-09｜V0.7-B2.5R3.1 建築白模俯角18°玩家定案

玩家指出自由生成三棟港口功能相似、樓層/屋頂透視扭曲；原36.87°白模因看見背屋面被否決。實際Three.js白模固定yaw32°，六個俯角12/16/18/20/24/36.87°同軸角差近0（<1e-8°）、Chrome無pageerror；屋坡23.8865°、背坡可見臨界20.5844°。玩家比較後接受16–20°、定案18°。ART_STYLE v2.2、A4/A5、資產契約更新；遊戲tilt=.60與既有核准兩棟不變。白模位於scratch/hd2d-v07-b0/house-perspective-guide.html，無線960×720 PNG為wharf-shop-guide-18deg.png，六方案house-perspective-r31-compare.png。下一步只做船具店白模引導的美術覆繪，核對成品平行與遮擋、透明度、同場效果，通過才擴至另外兩棟。此前自由生成圖不視為核准；未提交部署。

## 2026-12-09｜V0.7-B2.5R2 五棟候選已製作，待玩家同場驗收

玩家已提供實際核准兩張母圖（原位元不變，SHA 已核對）；據其重繪魚市工坊、港町倉庫、碼頭商屋三張透明 PNG，等比裁切/縮至最大768px WebP。五圖透明度及ZIP完整性通過。MCP1 import_host_files 仍拒絕可信附件來源驗證，未落專案，已備五圖ZIP供玩家解壓後於8857 v07選入（建築透視五棟候選＋融合B）。原五圖與正式玩法未改；本機自動測試仍是先前原畫fixture，不是本次五張實圖。待玩家比較透視、接地、比例與識別度；通過才進礁岩、B3/B4。未提交部署。詳見實驗紀錄 B2.5R2。

## 2026-12-09｜V0.7-B2.5R1 玩家結案／B2.5R2 接續

玩家 B2.5R1 7/7 全通過（墨線和紙、接地、屋簷石基、冷暖光、遠近、招牌角色清晰、整體HD-2D），無其他意見。原角度與整合效果結案，不重做。R1 針對性11/11、PC/touch受控短測2/2（原畫交換檔名的技術fixture，不是新圖），現行1766 PASS/0 FAIL/1 TODO，瀏覽器暖機複測通過。R2 目標魚市工坊、港町倉庫、碼頭商屋；原五張 canonical SHA已查核。核准的兩張候選母稿尚未入庫，專案與本機預設下載目錄未定位、標 MISSING；不以舊原圖冒充，不生成無參考母稿的候選。隔離DEV雙圖／五圖載入已擴充，沿用R1融合，專項11/11、PC/touch五圖技術fixture 2/2、HTTP200、語法與diff check通過；未改正式圖或玩法。真實三棟重繪與同場人審待取得兩張核准母稿。B3/B4及礁岩暫不進行；未提交部署。

## 2026-12-09｜V0.7-B2.5 透視核准、B2.5R1 待續

玩家實機載入兩張候選，確認視角相同、同場自然，可作全遊戲後續建築共同角度基準；反映尚無 HD-2D 濾鏡感，故僅透視通過，整合及正式替換未核准。已將約37°正交3/4、同一朝向、接地／素材／分項驗收規格寫入 ART_STYLE §3、ART_PROMPTS A4、ASSET_CONVENTIONS；先查兩棟實際 raster bridge/actor lighting/shadow/depth 路徑，再以 B2.5R1 局部 A/B 整合，通過才做雨港其餘三棟及真正礁岩變體，接續 B3/B4。候選未入庫，需核實玩家下載檔及 SHA；自動瀏覽器暖機逾時仍未解，玩家截圖 60 FPS/1% low59.5 為單次實機畫面而非完整回歸。此次文件限定，無程式／圖改動、未提交部署。

## 2026-12-09｜V0.7-B2.5 建築透視統一試作

玩家接受 B2R1 整體水域效果及殘餘輕微海浪接縫；指出番所茶屋與海潮酒肆原畫俯視/朝向不一致，HD-2D 下特別明顯。先兩棟候選，同一正交斜俯視（tilt .60 對應約36.9°仰俯角，先試正面偏左/右側可見的共同約30–35° yaw），垂直線一致、光源一致、保留各自原建築特色。兩棟候選已生成並拆成透明 WebP（茶屋768×701、酒肆705×768）。MCP1 host import 缺可信 provenance 未傳入專案，改 v07 DEV 專用本機雙選圖 A/B，圖只在頁面記憶體中；核准原圖不覆蓋，原寬/腳底/招牌/碰撞不變。10/10針對性單元通過，8857 HTTP200；第一輪瀏覽器暖機45秒逾時（僅2 HD幀、無 pageerror），待複驗及實際候選圖人審。礁岩真正不同造型仍待美術；B3/B4 暫後。未提交部署。

## 2026-12-09｜V0.7-B2R1 小船水線與海浪動態

玩家回報 B2 海面交叉墨線、流動弱、礁岩單一且偏亮偏高、小船稀少且擱在碼頭。雨港 HD-2D 小船獨立420單位槽位、固定世界分布、依整張船圖高度/tilt計算水線下方錨點，B2R1 ±2.8px浮動，跳過舊岸上船且保留答題避讓；定格實際截圖同時提交3艘、船身位於海面。海面邊緣柔化縮到約3源像素以降低交叉墨線，B2R1 世界錨定位移7.5/5.5、12px gutter、純地板不變。礁岩原圖三種尺寸/位置/鏡向暫代，取消統一加高，真正新造型仍待美術。PC/touch短測2/2，動態單張/四片邊界差.00322/255、地板差0、1.6秒水面時間差16.56（B2 7.27），末幀上傳0；完整現行1764/0/1。待玩家目視接縫、流動及船，B3/B4未做，未提交部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b2r1)

## 2026-12-09｜V0.7-B2 水域與碼頭深度試作

玩家核准 B1/B1R2：地板近乎無縫，僅海浪輕微接縫。B1 濕地預設開；B2 獨立選單預設關。HD-2D 雨港海面原圖雙軸3.5%邊緣柔化（不改石木與原圖），B2 海水 GPU 世界錨定位移<2px、岸沿水側明暗、獨立礁岩+10%投影高度、船身±1.8px 浮動；無新素材、無反射 target、Canvas/S1/碰撞不變。海面源邊差3.14→0，動態四片/單張邊界差.00161/255，純地板差0；PC/touch定格A/B/A差3.51/3.71、還原.19/.49、穩態上傳0，新增礁岩貼圖1.11MiB。隔離短測2/2，港王預警52.74/56.14、命中60/60 FPS（29間隔），短移1253.52跨區通過，完整回歸1763/0/1。8857 HTTP200。待玩家美術及真iPad驗收；B3/B4未做，未提交部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b2)

## 2026-12-09｜V0.7-B1R2 局部亮暗矩形根因修復

玩家 JSON x899.27/y302.04，60 FPS、1% low59.41。實際開局往左上再左重現 x898.94/y301.12，分離 HUD/WebGL 截圖證實舊 Canvas 天氣霧矩形覆蓋，非地形缺畫。HD-2D 路徑停用 legacyFog，保留雨絲／水花／B1；Canvas 原規則不變，後續 B4 使用 spatial fog。原地 HUD alpha>3 覆蓋100%→0.74%，模擬觸控0.72%，`--rain-port-dev --left-seam` 2/2，現行1763 PASS/0 FAIL/1 TODO。修後截圖已目視矩形消失，玩家待確認。未提交部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b1r2)

## 2026-12-09｜V0.7-B1R1 地板接縫修正

玩家回報 B0/HD-2D 可見石板直線拼接、Canvas 較不明顯。雨港 HD-2D 專用快取柔化原始石木週期邊緣與石木過渡圖左右邊緣；512 世界單位貼片增加 4px gutter、UV 裁切採樣。未覆蓋素材、不改 Canvas、S1、B1 濕地 shader。PC/touch 共同石板實測邊緣平均色差 27.88→4.67（-83.2%），8px 相鄰重疊區色差 0；B1 開關仍有效且無額外切換貼圖上傳。雨港隔離短測 2/2，三術及串流回歸通過。8857 B1R1 待玩家原位置目視確認；尚未提交部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b1r1)

## 2026-12-09｜V0.7-B1 濕地材質與港王短測

玩家已核准 B0.1。8857 `?dev=1&hd2d=v07` 增 B0/B1 濕地開關、港王三術預警／命中＋512玉/Lv5靈陣定格（純演出，不插入 enemies 或戰鬥判定）。B1 只在雨港隔離 DEV 用原圖亮度控制石木濕潤反光，玩家燈光局部暖反射；世界岸界遮罩180/780、石木600，無新增圖或 render target。B0/B1/B0 PC/touch 合成像素平均差2.96/3.05（0–255），還原0/.26，末幀無額外貼圖容量/上傳。三水術原畫合成共用有界 raster，潮浪跨片共享側向範圍；PC/touch 預警與命中4/4，1合成片，末幀1.18/1.61 MB 動態上傳，短測預警54.38/56.13、命中59.99/60.00 FPS，尚非長局真iPad。PC短程1257單位跨2 chunk、無超預算。現行1763 PASS/0 FAIL/1 TODO，隔離瀏覽器2/2。B1 待玩家美術確認；B2–B4未做；未提交部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b1)

## 2026-12-09｜V0.7-B0.1 招牌描邊與答題區淨空

玩家確認雨港 HD-2D 基準視覺 OK，回報建物名缺黑邊及繫船柱遮住答案。八關共用第一關 21px 暖白字／3px 深墨描邊；保留 S2/S3 原名，S4–8 原先未繪獨立招牌的配送屋依現有建物類型補名。雨港兩套道具繪製都檢查 upright 投影是否碰到附近房屋答題區，衝突裝飾不畫；S3 非碰撞裝飾於答題期間避讓，S4–8 路線物件衝突時淡化至16%，保留碰撞。未改答題座標、內容、判定或素材。新增測試3/3、現行回歸1763 PASS/0 FAIL/1 TODO，雨港 PC/模擬觸控短測2/2，零 pageerror、定格512玉+Lv5靈陣兩模式往返正常。截圖原場景與各關真機效果待玩家確認；B0 港王與串流、B1–B4 尚未結案。未提交／部署。

## 2026-12-09｜V0.7-B0 雨港技術基準

開局與定格短測 PC/touch 2/2、正式靜態6/6、現行1760/0/1。正式仍 S1 HD-2D/S2–8 Canvas；v07 獨立存檔、原港地形/房屋/道具/雨、Canvas A/B、512玉+Lv5靈陣定格、效能 JSON。GL loss 診斷競態修正，無新增美術及預算。固定負載 37.40/35.64 MiB（PC/touch），初次40幀42.54/50.87 FPS 含暖機。8857 loopback 已啟動。圖片 RPC、港王多 hazard 與真 iPad 待驗，B1–B4 未做；未長局/提交/部署。[技術紀錄](docs/HD2D_THREEJS_EXPERIMENT.md#v07-b0)

## 2026-12-09｜V0.7-A 雨夜港町 HD-2D 盤點

MCP1 核實 master/HEAD 26f82be、初始 clean、origin/master 一致，Pages 26f82be built（台灣01:44:24）、Herdr 無 agent、CodeGraph 最新。第一關正式靜態 smoke 重跑6/6，合成中央約99.59%，雨港 0 GL／Canvas，新增合成像素門檻重跑6/6（雨港中央非黑100%，非美術驗收），零 pageerror/404。雨港 Y180–780 橫向帶、石木接縫 Y600、20 核准場景圖可用；現有 spatial 固定夜行町 floor/house、漏港道具及部分 weather pass，不能直接放行。B0 先 stage adapter／多圖 readiness tile／五建物與港道具及潮扇雨渦順序，B1濕地、B2水岸、B3雨夜光、B4雨霧依實測切換。先用原 raster，不搬第一關石燈籠，不提高預算。不改正式玩法、渲染預設或素材；尚未有 B 版可試玩。 [盤點及下一輪門檻](docs/HD2D_THREEJS_EXPERIMENT.md#v07-a)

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
