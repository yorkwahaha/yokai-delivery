# 專案檔案地圖

2026-11-27｜唯一根 I:/Projects/yokai-delivery。精確八關路徑以 STAGE_PATHS.json 為準。

| 路徑 | 用途 |
| --- | --- |
| js/、index.html、service-worker.js | 正式遊戲程式及快取 |
| assets/img/、assets/audio/、assets/fonts/ | 正式媒體及已登錄備援 |
| art/dev-runtime/img/ | 私有 DEV 現役圖片，Git 忽略 |
| art/stageN-ID/ | 原畫、生成來源、manifest，不直接新增 runtime 圖 |
| art/audio/、art/skill-expansion-10-13/ | 現行 DEV 音訊／技能候選及來源 |
| docs/ | 現行規格、機讀清冊、集中試玩頁 |
| tests/ | 現行測試、共用夾具及少量獨立工具 |
| tools/ | 現行生成、驗證與服務工具 |
| scratch/、artifacts/ | 近期驗收／仍被依賴的輸出，非正式素材根 |
| .cleanup-archive/images/ | 所有退役圖片，Git 忽略，保留原相對路徑 |
| .cleanup-archive/history/ | 歷史文件、測試及證據，Git 忽略 |

正式及 DEV 根下採同類別：stages/<stage-id>/{scene,tiles,props,objects}/、enemies/<id>/、vfx/enemies/<id>/、delivery/<stage-id>/。八關公開場景統一 `assets/img/stages/<stage-id>/`；八關戰鬥／Boss 配樂統一 `assets/audio/bgm/stages/<stage-id>/`，配送圖音統一 `assets/{img,audio}/delivery/<stage-id>/`。2026-12-05 退役已證實重複的夜行町圖、舊 SFX 與妖櫻舊場景。雨港仍有真正的載入失敗 fallback 及舊版開發入口，保留相容實體；不因 canonical 規格移除仍在使用的檔案。2026-12-11：第一、二關建築正式圖均為 `assets/img/stages/<stage-id>/objects/`，雨港五棟 B2.5R3.4 定稿由 Canvas、HD-2D 共用，不再以舊版房屋作備援。兩關 Boss 原稿一律先查 `art/stageN-ID/characters/boss-roster/`；夜行町 `night-town-oni__poses.png`，港霧大妖 `ikari-umibozu__sprite__idle.png`、`ikari-umibozu__sprite__attack.png`，影片動作來源仍在各自動作目錄。第一關五類小怪現役圖統一在 `assets/img/enemies/<id>/`。其餘雨港地板、海岸、道具、敵人舊實體待逐一退役驗證；不可將本批視為全部遷移。共通 UI／技能／音訊不複製成八套。原始資料與退役路徑查 HISTORY_INDEX.json；現役清冊查 ASSET_REGISTRY.json、ASSET_INVENTORY.json、各關 manifest。
