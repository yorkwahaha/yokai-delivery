# 妖怪快遞社｜宅配單字正式圖片與語音的唯一檔案規則

2026-11-28：S5–7 各 20 組圖／音公開課堂試玩；S8 重用前七關 140 組。語音與圖片仍待使用者回饋，不冒稱最終核准。

## 2026-12-01｜發單印記、取貨與圖鑑剪影

| 發單時已取得 | 配送 | 取貨牌 |
| --- | --- | --- |
| 0/4 | 第一次文字配送 | 貨物名稱、目前收藏 0/4 |
| 1/4 | 第二次文字配送 | 貨物名稱、目前收藏 1/4 |
| 2/4 | 第三次聽辨配送 | 聽辨貨箱・第 3 印、目前收藏 2/4 |
| 3/4 | 第四次聽辨配送 | 聽辨貨箱・第 4 印、目前收藏 3/4 |
| 4/4 | 聽辨複習 | 聽辨貨箱・複習、目前收藏 4/4 |

每筆委託以發單時該詞的印記固定題型與取貨牌。收藏用正規化的日文詞共用，跨局、跨關卡保存在同源收藏存檔，跨分頁以事件 ID 去重並合併。舊收藏存檔的有效印記沿用，熟練度不換算印記。第二關的首單若抽中已有至少兩印的詞，可直接出聽辨。黃泉境共用前七關的詞與進度。

舊詞庫的 `はし`（橋樑）、`あめ`（雨）、`さけ`（日本酒）、`は`（牙齒）曾和後來的筷子、糖果、鮭魚、葉子共用印記鍵。舊事件能由事件 ID 確認來源時，保留在 `legacy:` 鍵，現役詞照自己的印記發單。缺乏來源證據的舊彙總值原樣保留。現役 140 個不同單字沒有重複的正規化收藏鍵，黃泉境沿用同一份詞條。

取貨牌沿用 196×58 邏輯像素與既有貨物圖。實心印記是已有收藏，暖褐空心印記是本次挑戰。答錯不蓋印；前兩次文字配送沿既有資格計算，第三、四印須聽到題音並獨立答對。文字備援及已揭露答案的聽辨委託不蓋聽辨印記。

圖鑑用同一圖路徑顯示 Alpha 剪影，第四印才顯示原圖、日文、假名、中文與再聽。素材缺失時，未完成卡顯示原封印圖案。圖鑑分頁、字型與實拍見 [介面規格](UI_COMPENDIUM_BUILD_REWORK_20261126.md#2026-12-01單字圖鑑剪影)。

### 第四關 DEV 重現與診斷

1. 開啟[竹影迷宮 DEV](http://127.0.0.1:8052/?dev=1&deliveryTrial=1&stage=bamboo-maze)，點「開發選關」→「直接進關」。此入口用正式發單規則及隔離的 DEV 收藏。`listenLab=1` 是指定印記測試，匯出會標為 `fixture-memory`。
2. 遇到異常時記下取貨牌的收藏數。可以先完成配送，再從暫停離開本局。留在同一分頁，從「開發選關」下載「配送診斷 JSON」。
3. JSON 保留該分頁最近 64 筆委託，含關卡、訂單與詞包識別、發單印記、本次挑戰、存檔來源與命名空間、實際取貨題型和備援、配送前後印記、寫入結果及載入的 JS 版本。重新整理會開始新的紀錄。圖鑑讀目前收藏，取貨牌沿用發單值，所以其他分頁在運送途中取得印記時，兩處可短暫顯示不同的值。

## 2026-12-01｜聽辨配送素材檢查

現役目錄的 140 張 WebP 已解碼、檢查透明邊及 SHA256，無相同雜湊。140 段 MP3 均通過 FFmpeg 解碼與現行語音訊號檢查。逐張檢視圖片，未發現直接標出答案的字樣。下列三張現役圖的語義需要重繪，暫時從聽辨正解及干擾池排除。

| 單字 | 需重繪的完整路徑 | 圖像問題 |
|---|---|---|
| くすり（藥） | `I:/Projects/yokai-delivery/assets/img/delivery/sakura-pass/20.webp` | 深色藥罐和兩顆無特徵圓粒容易看成容器或食材。 |
| はみがきこ（牙膏） | `I:/Projects/yokai-delivery/assets/img/delivery/snow-temple/13.webp` | 單一無標籤軟管也可解讀為藥膏。 |
| おみやげ（伴手禮） | `I:/Projects/yokai-delivery/assets/img/delivery/spirit-ferry/20.webp` | 泛用包裝只能看出是禮物。需要能辨認出旅途中帶回的在地紀念品。 |

聽辨題音在取貨時自動播放一次。完成踩踏作答後才顯示正解並播放發音。公平選項不足、題圖無法解碼或題音無法播放時，委託自動轉為文字配送且不取得聽辨印記。運送時重用 `assets/img/delivery/spirit-ferry/20.webp` 作為單件封閉布包，該圖仍從聽辨正解及干擾池排除。第八關沿用前七關原位的圖音，重繪後同步受益。音色、發音自然度和圖像辨識仍待玩家試聽、試看。

**最後整理：2026-10-31。** 本文件只規範每關的「單字貨物圖片與單字發音」，不包含場景、Boss、BGM、技能音效或過場動畫。它們維持各自的正式資產規則。

## 1. 兩個完全對稱的正式目錄

```text
assets/
  img/delivery/<stage-id>/
    01.webp
    02.webp
    ...
    20.webp
    manifest.json
  audio/delivery/<stage-id>/
    01.mp3
    02.mp3
    ...
    20.mp3
    manifest.json
```

- `<stage-id>` 必須使用下面表格指定的固定英文代碼。
- **編號必須為 01–20（兩位數）**。例如同一關的 `09.webp` 和 `09.mp3` 一定是同一個日語單字。**不要**把魚種、日文假名、模型、聲線、版本、種子加到正式檔名或正式目錄。
- 正式順序一律對應 `js/delivery-lexicon.js` 的該關 `words[0..19]`；每個資料夾的 `manifest.json` 列出日文 `jp`、漢字、中文、`index`、`file`，以及來源／發音元資料。
- 使用者已正式核准的圖音可標記 `APPROVED_BY_USER`；若使用者**明確要求先接遊戲試玩**，可以在同一套統一路徑放置已驗證的 01～20 素材，但 manifest 必須標記 `IN_GAME_TRIAL_PENDING_USER_REVIEW`，前端也須與核准清單分開。其他未經允許的候選不可進入正式遊戲路由。
- 第八關黃泉境複習前七關的單字，**不新增第八組重複檔案**，而是沿用對應單字的原關卡圖片及音訊。

## 2. 固定關卡 ID 與目前核准狀態

| 關卡 | stage-id | 正式圖片 | 正式語音 |
|---|---|---|---|
| 1 夜行町 | `night-town` | 20 張重繪已接正式模式 | 20 段核准（Fish A） |
| 2 雨夜港町 | `rain-port` | 20 張重繪已接正式模式 | 20 段 Fish A 試用，待聽 |
| 3 妖櫻山道 | `sakura-pass` | 20 張重繪已接正式模式 | 20 段 Fish A 試用，待聽 |
| 4 竹影迷宮 | `bamboo-maze` | 20 張核准圖已接本機開發關卡 | 20 段 Fish A 已接本機開發關卡，待聽 |
| 5 百鬼京都 | `hyakki-kyoto` | 20 張 DEV 候選 | 20 段 Fish A DEV 候選 |
| 6 雪燈山寺 | `snow-temple` | 20 張 DEV 候選 | 20 段 Fish A DEV 候選 |
| 7 幽世渡口 | `spirit-ferry` | 20 張 DEV 候選 | 20 段 Fish A DEV 候選 |
| 8 黃泉境 | `yomi` | 前七關共 140 張 | 前七關共 140 段 |

**目前實際遊戲載入的統一路徑：**

- 圖：`assets/img/delivery/night-town/01.webp` ～ `20.webp`
- 音：`assets/audio/delivery/night-town/01.mp3` ～ `20.mp3`
- 第二關字圖 `assets/img/delivery/rain-port/01.webp` ～ `20.webp`，語音 `assets/audio/delivery/rain-port/01.mp3` ～ `20.mp3`。 [審核紀錄](../.cleanup-archive/history/20261127/docs/RAIN_PORT_DELIVERY_TRIAL_20261031.md)
- 第三關字圖 `assets/img/delivery/sakura-pass/01.webp` ～ `20.webp`，語音 `assets/audio/delivery/sakura-pass/01.mp3` ～ `20.mp3`。 [審核紀錄](../.cleanup-archive/history/20261127/docs/SAKURA_PASS_DELIVERY_TRIAL_20261116.md)
- 第四關字圖 `assets/img/delivery/bamboo-maze/01.webp` ～ `20.webp`，語音 `assets/audio/delivery/bamboo-maze/01.mp3` ～ `20.mp3`。本機使用 `?dev=1&stageLab=1&stage=bamboo-maze`；一般模式的地圖開放狀態仍為關閉。
- 2026-11-19 更新。前三關 60 張原圖及其 manifest保留在 `art/delivery-icons/<stage-id>/` 的來源與重繪對照。新版圖片 manifest 指向單張重繪來源，音檔順序及位元不變。 [交接檔](agent-handoff.md)
- `js/delivery-media.js` 是前端**唯一**用來核准及產生正式單字素材路徑的路由；`js/delivery-icon-art.js`（圖片）與 `js/delivery-fish-audio.js`／`js/audio.js`（語音）皆使用它。
- 語音無法載入時維持 `ja-JP` TTS 後備，Chrome 有 Google 日本語聲線時優先。
- 第五至七關候選需要私有 Stage Lab。`python tools/audit-delivery-media.py --report <檔名>` 能重查圖片與音檔，`--copy-dev` 用於本輪無覆蓋複製。索引、SHA256、透明邊、PCM 解碼、峰值及靜音檢查已通過，共 140 詞無同假名重複，詞義與發音仍待逐條聽看。
- 使用者核准的第一關語音：Fish Audio A 聲線 `97eda32449cf443bbc4b8782853ca554`、`s2.1-pro-free`、常用漢字優先，`はさみ`／`せっけん` 保留假名，無 pitch 標記。聲線及模型**只寫在 manifest，不會寫在正式 URL**。

## 3. 歷次候選與備份另行管理

| 用途 | 目錄 |
|---|---|
| 初稿與各次 ComfyUI／Qwen Image 重繪 | `art/delivery-icons/<stage-id>/` |
| Fish Audio 舊 A／B 與 A 漢字版來源（全部保留） | `art/audio/fish-night-town/archive/legacy/` |
| Fish Audio A／C 漢字對照 | `art/audio/fish-night-town/kanji-voices/` |
| Fish Audio 重音比較 | `art/audio/fish-night-town/accent-tests/` 與 `ja-phoneme-trial/` |
| 兩組舊聲線試聽頁 | `art/audio/fish-night-town/preview.html` |

候選版本可以用 `seed-`、`v3`、`a-kanji` 等詳細名稱；只有使用者核准，或明確授權接進本機試玩且**標示待審**的選定版本，才能複製到 `assets/{img,audio}/delivery/`。舊版是原始資料，不直接用於遊戲。

## 4. 後續每關接入時的一致流程

1. 先在 `art/` 產生、試聽及審核候選；確認每個 `01..20` 都符合對應詞彙。
2. 使用者批准正式使用，或明確要求先接本機試玩時，才將選定 20 個編為 `01..20`；試玩版必須以 `IN_GAME_TRIAL_PENDING_USER_REVIEW` 與正式 `APPROVED_BY_USER` 區隔。
3. 使用 `python tools/publish_delivery_media.py --stage rain-port --kind audio --source <暫存目錄> --dry-run` 檢查，正式批准後才使用 `--approved`。圖片把 `--kind` 改成 `image`。
4. 更新 `js/delivery-media.js` 內**對應 kind** 的 `approved` 或 `trial` 清單；圖片與音訊可分開試玩／核准。未核准也未授權試玩的素材不可開放。
5. 重新執行 `node tools/build-media-cache.cjs`，跑 `tests/delivery-media-routes.test.cjs`、`tests/media-cache.test.cjs` 與遊戲音訊測試。
6. 未收到提交／部署指令，不推送線上。

**切勿在其他每關檔案寫死 `/fish/`、`/a-kanji/`、`/rerender-v4/` 等正式路徑，也不要讓生成程式直接覆蓋已核准目錄。**
