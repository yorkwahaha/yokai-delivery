# M6-04A｜夜行町建築透視與樣本交付規格

2026-12-21｜已完成磁碟盤點及程式靜態查核。夜行町 **3 檔**，雨港 **5 檔**。先以夜行商店驗證新製稿的正交 18°／yaw 32°，再做宵待酒屋與稻荷社。**本方案尚未重繪。後續每張候選均須標記「待人審」。**

## 1. 正式建築實測

以 Python 3.15.3／Pillow 13.0.0 從專案根目錄唯讀執行一個 Python 腳本，逐一解碼兩個目錄的直屬檔案，計算原檔位元組及 SHA256。座標以左上為原點，bbox 採 `(左, 上, 右, 下)`，右、下不含。`A>0` 包含微弱邊緣，`A≥128` 用於輪廓剖面。

| 路徑 | bytes | SHA256 前 16 字 | RGBA 尺寸 | bbox `A>0` | bbox `A≥128` |
| --- | ---: | --- | --- | --- | --- |
| `assets/img/stages/night-town/objects/night-town__house-shop.webp` | 60,570 | `dd584fee0c1cb0cb` | 384×355 | (1,1,384,351) | (3,3,384,349) |
| `assets/img/stages/night-town/objects/night-town__house-shrine.webp` | 58,326 | `3698802dfa7d8e40` | 384×401 | (3,5,382,401) | (4,7,380,399) |
| `assets/img/stages/night-town/objects/night-town__house-tavern.webp` | 68,148 | `81e3465f890cd7b3` | 384×385 | (1,1,384,385) | (3,2,382,383) |
| `assets/img/stages/rain-port/objects/rain-port__building-fish-workshop.webp` | 225,922 | `c87865d068669b49` | 768×636 | (0,0,768,636) | (1,1,767,636) |
| `assets/img/stages/rain-port/objects/rain-port__building-port-tavern.webp` | 226,992 | `e89aeba319aebf23` | 705×768 | (0,0,705,768) | (2,1,704,767) |
| `assets/img/stages/rain-port/objects/rain-port__building-port-teahouse.webp` | 206,060 | `34fa63028ff33f84` | 768×701 | (0,0,768,701) | (1,1,765,698) |
| `assets/img/stages/rain-port/objects/rain-port__building-port-warehouse.webp` | 196,186 | `3cafe958e4104257` | 768×607 | (0,0,768,607) | (1,1,768,606) |
| `assets/img/stages/rain-port/objects/rain-port__building-wharf-shop.webp` | 210,900 | `1982b4a0f7dc48ff` | 768×576 | (0,0,768,576) | (1,1,767,575) |

剖面以 `A>0` bbox 高度等分十段，依序記每段 `A≥128` 像素占該段矩形的百分比。末欄記第一個達 bbox 半寬的列在 bbox 高度內的位置 `(y−上緣)÷bbox 高度`，可比較屋頂候選區由窄到寬的速度。中下段可觀察牆／基座候選區的輪廓密度。屋簷可能只改 RGB，屋頂與牆可以共用同一片實心 alpha，因此實際屋頂／牆面比例和屋脊方向均需對圖標線。

| 建築 | 上緣 0–30%（三段） | 中段 30–70%（四段） | 下緣 70–100%（三段） | 初達半寬 |
| --- | --- | --- | --- | ---: |
| 夜行商店 | 11.0 / 35.9 / 68.1 | 83.8 / 84.6 / 91.9 / 91.6 | 88.4 / 91.7 / 60.2 | 20.0% |
| 稻荷社 | 8.9 / 30.2 / 44.2 | 79.1 / 84.7 / 70.9 / 73.8 | 83.2 / 78.9 / 39.4 | 27.5% |
| 宵待酒屋 | 14.3 / 50.0 / 72.5 | 84.1 / 82.5 / 88.8 / 87.9 | 88.3 / 91.7 / 58.7 | 13.8% |
| 雨港魚市工坊 | 18.0 / 63.4 / 79.3 | 95.0 / 94.4 / 92.7 / 95.7 | 98.2 / 82.9 / 32.7 | 11.8% |
| 雨港海潮酒肆 | 22.6 / 68.0 / 83.2 | 78.7 / 88.2 / 90.1 / 82.4 | 95.0 / 85.9 / 35.5 | 9.1% |
| 雨港番所茶屋 | 9.0 / 35.9 / 61.6 | 86.9 / 82.2 / 82.1 / 95.9 | 97.6 / 81.0 / 32.8 | 21.5% |
| 雨港港町倉庫 | 22.6 / 67.3 / 89.7 | 92.6 / 90.5 / 90.5 / 90.5 | 95.2 / 90.7 / 40.2 | 10.4% |
| 雨港船具店 | 18.2 / 63.3 / 87.7 | 94.6 / 89.6 / 89.6 / 91.0 | 96.3 / 77.9 / 26.9 | 12.0% |

- 夜行町三圖同寬，頂部展寬位置差 13.7 個百分點。最下段商店與酒屋仍保有 60.2%／58.7% 覆蓋，稻荷社為 39.4%，落在雨港的 26.9–40.2% 範圍內。商店 `A≥128` 下界離畫布底 6 px，另兩棟各 2 px。這些差異足以列入同場比對，屋頂走向、俯視感及實際屋頂／牆面比例均為**未目視，待人審**。
- 夜行町合計 187,044 B，原尺寸 RGBA 合計 1,752,576 B。雨港為 1,066,060 B／9,907,200 B。雨港五圖的 `A>0` bbox 皆為整張畫布，僅裁外圍全透明邊不會縮小矩形。檔案壓縮大小與 RGBA 尺寸是兩項不同的量，以上皆無場景 GPU 峰值含義。
- 依 `canonical_buildings` 確認路徑，逐檔完整 SHA256／bytes 與全域清冊相符。雨港另外核對關卡清冊及來源清冊的五檔路徑、完整 SHA256、來源路徑和已列尺寸／bytes。五棟的來源標籤是 `ART_CANDIDATE`，正式選用是 `USER_SELECTED_RUNTIME`，來源均指向 `b25r34-approved`。雨港清冊 `footAnchor` 為圖底中央（奇數寬取整），夜行町三筆未列 `footAnchor`，實際定位見 §2。B2.5R3.4 記錄同場美術核准，12/11 交付契約補記五棟正式升格。[關卡路徑](STAGE_PATHS.json) · [全域清冊](../assets/img/runtime-art-manifest.json) · [雨港清冊](../assets/img/stages/rain-port/manifest.json) · [來源清冊](assets/rain-port/source-inventory.json) · [素材規範](ASSET_CONVENTIONS.md#建築與大型物件的-hd-2d-交付契約2026-12-09) · [HD-2D 紀錄（2026-12-09 B2.5R3.4）](HD2D_THREEJS_EXPERIMENT.md)

## 2. 放置、遮擋與貼圖契約

| 項目 | 現行程式 |
| --- | --- |
| 夜行町放置 | `getChunk` 依種子挑三套錯位布局，前兩棟靠北、第三棟靠南。`x=baseX+localX`、`y=baseY+localY×spacingScaleY`。市場／酒屋主題選酒屋，其餘依 `buildingType`，夜行町另有 `phaseHash % 5 === 0` 選稻荷社。美術槽位沿用世界座標與詞彙規則。[world.js](../js/world.js#L11) · [類型](../js/world.js#L48) · [放置](../js/world.js#L424) · [分組](../js/words.js#L517) |
| 接地、入口與碰撞 | 房屋地腳 `(h.x,h.y+48)`，資料內配送門前點 `(h.dx,h.dy)=(h.x,h.y+60)`。移動碰撞使用 `solids`，S1 預設 `x±48`、`y−25…y+45`。取件實際以離對應 solid 最近點小於 44 世界單位判斷。送件答題位置為 `(x±110,y+125)` 與 `(x,y+190)`，現行接近判定另檢查答題狀態與距離。門前畫法須保留通路，取件圈與答題墊直接沿用。[world.js](../js/world.js#L444) · [足跡](../js/world.js#L590) · [移動](../js/game.js#L219) · [取件](../js/game.js#L8685) · [答題點](../js/world.js#L18) · [答題](../js/game.js#L8731) |
| Canvas | `viewport` 對世界地面 Y 用 `k=.60`，`upright` 於 `(x,y+46)` 反縮放直立畫。影像框底是 `h.y+48`，高為 `round(寬×圖高÷圖寬×1.06)`（.60 途徑）。角色與房屋以 Y 排序，房屋排序腳線為 `y+48`。角色／復原中的 Boss 在後方且與房屋重疊時調低整張圖的 opacity，Batch C 候選用局部漸退。招牌由程式另畫。[viewport.js](../js/viewport.js#L102) · [upright](../js/viewport.js#L164) · [排序](../js/game.js#L11138) · [Canvas 畫屋](../js/game.js#L11599) · [尺寸與遮蔽](../js/renderer.js#L3177) · [招牌](../js/renderer.js#L2765) |
| HD-2D 夜行町 | `runtime.mjs` 透過 `cameraFrame` 提交位置，遊戲 X/Y 對應世界 X/Z；鏡頭相對目標高 1200、後方 1600，正交俯角 36.87°（`K=.60,C=.80`）。`game.js` 提交同一真圖、寬與 `1.06` 高度，錨定 `y+48`。`world.mjs` 用店舖／神社各自的 relief 格線，酒屋用斜置受光平面；地面寫深度，透明屋身依 pass／depth／order 合成並受光投影。角色／Boss 重疊沿用對應 alpha，Batch C 候選可傳 `localFade` 給材質。新圖要疊查舊 relief 的屋簷、牆及地基位置，並檢查兩後端腳線。[V0.6](HD2D_THREEJS_EXPERIMENT.md#v06-release) · [runtime.mjs](../js/hd2d/runtime.mjs#L877) · [鏡頭](../js/hd2d/world.mjs#L1005) · [送圖](../js/game.js#L11311) · [合成](../js/hd2d/world.mjs#L596) · [relief](../js/hd2d/environment.mjs#L22) |
| HD-2D 雨港對照 | Canvas 以同一份核准 RGBA 貼圖做 Y 排序。雨港 HD 若啟用 `portHouseFinish`，屋身可提交 `port-house-art`，保留舊 `upright` 腳線補償，招牌另走 raster。未拆層時，`port-house` raster 沿用 Canvas 畫屋與遮蔽。兩種支線分開檢查上傳帳目。 [Canvas／拆層](../js/renderer.js#L3157) · [雨港提交](../js/game.js#L11217) · [材質](../js/hd2d/world.mjs#L788) |

**GPU 貼圖**　`runtime.mjs` 提交圖片及 revision，`world.mjs` 共用紋理快取。符合條件的圖在 cache miss 用 CPU 2D scratch 讀像素，按非零 alpha 裁邊並保留取樣 gutter。觸控完整圖若符合條件，先試稀疏橫條打包，面積須小於裁切矩形的 90% 且符合條帶數與高度限制，否則使用矩形。現行 S1 `shop/shrine/building` 與 S2 `port-house-art` 明列於擴展裁切排除集合，S1 的三棟須按全圖 RGBA 估算。[貼圖與裁切](../js/hd2d/world.mjs#L385) · [適用類型及條帶](../js/hd2d/contract.mjs#L320) · [條帶門檻](../js/hd2d/contract.mjs#L368) · [M5-43](HD2D_THREEJS_EXPERIMENT.md#global-render-norms-m543)

`(any-pointer: coarse)` → **96 MiB**，桌機 **160 MiB**。以實際上傳尺寸 `w×h×4` 計帳，配置前先嘗試清出容量，保護本幀使用及現役 solid；實測峰值仍須過硬門檻。靜態屋身每次建立常駐貼圖只上傳一次，同一 entry 的 revision 不變即重用。淘汰後需重用才計 `reupload`，其餘另記 `cold/update/resize/switch`。保持共用快取、保序合批、固定預算及參數化演出；候選禁止逐幀重繪靜態屋身。[預算](../js/hd2d/world.mjs#L312) · [配置、上傳及計帳](../js/hd2d/world.mjs#L464) · [配置前修剪](../js/hd2d/world.mjs#L1251)

## 3. 統一透視及製作順序

1. **統一相機。** 製稿採正交 3/4、地平線上 18°、yaw 32°，正面朝畫面左下、可見右側面，無消失點，垂直柱維持垂直。正交鏡頭距離只供取景。若以水平視距 `D` 表達相機高度，視線目標設於地腳且高差約 `0.325D`（`tan 18°`）；取景比例依建築地基尺寸鎖定。遊戲鏡頭仍用 .60。這套方向及角度取自雨港已核准的製稿契約。可用船具店已存在的 960×720 透明參考校相機，Pillow／SHA256 核對為 36,165 B、`8cd6aec5e16738a1c`；屋頂遮擋依各棟白模驗證。船具店參考坡度約 23.89°，背坡可見臨界約 20.58°，稻荷社等異形屋頂須依自己的幾何查核。[美術規格](ART_STYLE.md#3-房屋h與物件o) · [雨港製稿紀錄](HD2D_THREEJS_EXPERIMENT.md#v07-b25r31) · [既有船具店參考](../scratch/hd2d-v07-b0/wharf-shop-guide-18deg.png)
2. **固定屋脊與地腳。** 主屋脊沿正面長軸，正面屋簷與同軸基座平行，右側屋簷與右側基座也如此。曲線屋簷以兩端弦線比對，異形屋頂的可見遠坡遵循當棟參考。所有圖保留原身分與樓層量感，維持局部簷影和統一受光。地腳用圖框底部中央的虛擬 pivot `A`，實際兩條基座線沿斜軸在地面相接，圖底附近須落在承重基座，門前朝既有配送側。短陰影、霧、地板及字牌由遊戲合成。只可整體等比縮放、平移並輸出，避免拉扁或逐棟旋轉。 [既有生圖規格 A4](ART_PROMPTS.md)
3. **以夜行商店做唯一首樣。** 它是 `buildingType` 的預設型與找不到同型圖時的 fallback，有最直接的商店／配送辨識，還能先驗 HD relief 這條較敏感的路徑。幾何可與核准的雨港船具店同框比較，夜行町原圖供角色身分、筆觸與色調參考。夜行商店通過人審後，再做同為店面類型但走 HD 平面的宵待酒屋，最後處理有獨立 relief 且上緣較窄的稻荷社。

| 順序／建築 | RGBA PNG 母稿 → RGB+A WebP 候選 | 以像素邊界表示地腳 `A`（母稿 → 候選） | .60 既有顯示寬×高 |
| --- | --- | --- | --- |
| 1 夜行商店 `house_shop` | 768×710 → 384×355 | (384,710) → (192,355)，以商店正面基座接地、門前留通路 | 166×163 |
| 2 宵待酒屋 `house_tavern` | 768×770 → 384×385 | (384,770) → (192,385)，基座接地，門檻與檐下暖光維持可讀 | 175×186 |
| 3 稻荷社 `house_shrine` | 768×802 → 384×401 | (384,802) → (192,401)，以最下級承重基座／階台接地 | 158×175 |

兩倍母稿供審稿與重製，WebP 起案維持現役每棟尺寸和顯示比例。三張若直接改用兩倍母稿當上傳來源，僅未裁切 RGBA 就多 5,257,728 B。幾何參考與原始來源按素材規範記錄角度、原畫／參考 SHA256、尺度、bbox、錨點和光源，後續有授權才落到 `art/stage1-night-town/scene/` 或隔離 `art/dev-runtime/img/stages/night-town/objects/`。首樣底部承重像素距候選畫布底 ≤2 px，外輪廓完整且邊緣抗鋸齒乾淨。允許在白模參考上保留標線，交付候選必須是透明 raster 單棟圖。

```text
製稿標線（畫面 X 向右、Y 向下，箭頭標方向）
正面長軸 / 主屋脊 / 同軸簷線與基座     ↘  約 10.9° 偏水平
右側深度軸 / 同軸簷線與基座            ↗  約 26.3° 偏水平
柱線                                 │  垂直
                                     A  圖框底部中央 → 地面腳線
                                 y + 60 正面配送側的既有世界點
```

兩軸的畫面角是 18°／32° 正交直邊參考值。套圖驗收量同軸直線或曲線的端點弦，和**同棟**標線參考偏差建議 ≤2°，柱線偏離垂直 ≤2°。在正面中軸標屋脊、屋簷、地基，以 `屋脊→屋簷／屋脊→地基` 的像素高度比對同棟白模，首樣建議差 ≤5 個百分點；同時確認遠屋面顯隱、屋簷／牆的分界、材質和輪廓。此處是候選驗收門檻，§1 的 alpha 剖面僅用於輪廓異常定位。

## 4. 生圖提示詞及首樣驗收

```text
Paint one standalone raster building sprite for Night Town in Yokai Delivery: [SUBJECT].
Use [APPROVED_ORIGINAL] to preserve this building's identity and [BUILDING_GUIDE] for geometry.
Use [APPROVED_RAIN_PORT_REFERENCE] for the shared camera and alignment reference.
Fixed orthographic three-quarter view, camera elevation 18 degrees above the horizontal,
yaw 32 degrees, front facing the lower left, right facade visible, vertical posts perfectly upright.
Align the main ridge, front eave and front plinth along the same projected front axis.
Align the right eave and side plinth along the second projected ground axis.
Follow the guide's footprint, roof pitch, far-roof occlusion and silhouette. Preserve a readable
entrance and align the supporting base to the guide's bottom-center ground anchor.
Hand-paint half sumi-e ink wash and half ukiyo-e woodblock art with bold uneven ink contours,
restrained washi paper grain inside the silhouette, subtly chibi proportions and muted ink-night colors.
Use consistent light from upper left, intrinsic shade under the eaves and small warm interior accents.
Output the whole building in [W] by [H] on genuine transparent RGBA with clean anti-aliased edges.
If the model lacks alpha, produce a flat removable matte, then mask cleanly to true RGBA before review.
No text, glyphs, letters, signs with writing, characters, ground tile, baked cast shadows, mist, backdrop,
procedural geometry look, line guides in the final, logos, mirrored or flipped art (especially art bearing
text), alternate camera views, angle variants, vanishing points, fisheye or non-uniform stretching.
```

中文註解：首張填 `SUBJECT=Night Town general store (夜行商店)`、`W/H=768/710`。附夜行商店原圖、同棟固定相機參考及核准雨港船具店。若缺同棟參考，先在後續製作階段用固定相機做有標線與無標線的製稿參考，並標示缺件；只用文字提示產出的候選不能當角度母版。換下一棟時只換房型及其尺寸／參考，鎖住本段相機、光向及接地契約。和紙只畫在圖身，去背後以淺深底檢查透明邊緣與色邊。候選圖禁止烤字，既有含字素材維持原向。

首樣交付為**待人審**的單棟 768×710 透明 PNG 母稿、384×355 透明 WebP 候選，以及最小必要的錨點與來源記錄。先查尺寸、bbox、SHA256、底線及含字禁項；再疊同棟標線、與雨港船具店同框檢查兩軸和俯視感。最後在夜行町同一座標對照現役圖，確認兩後端接地、柱腳／地面碰撞、角色前後遮蔽、Boss 預警和招牌可讀、配送與三個答題墊可用。人審核准首樣後才進到第二棟。

## 5. 盤點重現

在專案根目錄將下列程式送入 `python -B -`（PowerShell here-string 可直接 pipe）。僅讀取輸入並回報 stdout。

```python
from hashlib import sha256
from pathlib import Path
from PIL import Image

for stage in ("night-town", "rain-port"):
    root = Path("assets/img/stages") / stage / "objects"
    files = sorted(p for p in root.iterdir() if p.is_file())
    for path in files:
        data = path.read_bytes()
        with Image.open(path) as image:
            alpha = image.convert("RGBA").getchannel("A")
            bbox = alpha.getbbox()
            solid = alpha.point(lambda value: 255 if value >= 128 else 0)
            profile = solid.crop(bbox)
            w, h = profile.size
            rows = [profile.crop((0, y, w, y + 1)).histogram()[255] / w for y in range(h)]
            bands = [rows[i * h // 10:(i + 1) * h // 10] for i in range(10)]
            first = next((y for y, row in enumerate(rows) if row >= .5), None)
            print(path.as_posix(), len(data), sha256(data).hexdigest()[:16],
                  image.size, bbox, solid.getbbox(),
                  [round(100 * sum(band) / len(band), 1) for band in bands],
                  None if first is None else round(100 * first / h, 1))
    print(stage, len(files))
```

## 明早集中驗收清單（草稿，待監工核對）

保留點測入口。妖毬 <http://127.0.0.1:8857/?dev=1&skillLab=expansion>、Boss <http://127.0.0.1:8857/?dev=1&bossLab=configure>。兩者供 loopback Lab，iPad 使用玩家已授權的實機入口。此輪只留清單。

1. **M6-01｜妖毬低等級。** 用既有 Lab 逐檔比 Lv1／Lv2、升 Lv3 的轉換，記錄投擲／回收、索敵、命中節奏及特效可讀性；S1／S2 遊戲內各確認低等級，特別留意建築後方及雨港地面上的辨識。
2. **M6-02｜夜行町 Boss 衝刺／預警。** 檢查起手預警、鎖向、移動路徑與命中範圍同步，貼牆／屋後仍看得見預警；確認離開危險區可避傷、碰到才扣血。記錄波次、HP 段、難度與 renderer。
3. **M6-03｜雨港海浪走廊、水柱。** 比對走廊標示與實際安全帶，錄下安全帶內外各一次的傷害結果，確認路可走、預警與水面在建物旁能讀清楚。水柱指定驗收路徑核對 **1.5 秒有效段、同一根單次命中**，持續站在柱內以及走出再進各驗一次，標記預警、active 起迄與 HP 事件。`harborLock` 為程式所列 1.5 秒分支，一般 `rainVortex` 為 1.02 秒，先核對 Lab 選到的分支。[水柱時序](../js/boss-ai.js#L510) · [單根命中](../js/boss-ai.js#L692)
4. **S1／S2 iPad Safari｜MSAA OFF。** 確認 HD-2D、`samples=0`、無 fallback／context loss。分別記自然遊玩的 FPS、低點與後期分桶；壓測另記既有隔離／同負載 A/B/A、Lv1 與 180 秒分桶。保留 5% 基準漂移及 10 分鐘後期衰退門檻，核對觸控 ≤96 MiB、穩態重傳及各原因上傳量，和桌面 ≤160 MiB 驗證分開。 [現行效能規格](HD2D_THREEJS_EXPERIMENT.md#global-render-norms-m543)
5. **M6-04A｜透視候選。** 先審首樣的正交 18°／yaw 32°、屋脊／簷線／底座同軸、背屋面顯隱、筆觸與透明邊。再以夜行町原位從前、側、屋後接近，比對 Canvas／HD-2D 腳線、遮擋、招牌、Boss 預警及配送地墊。另一棟雨港已核准建築僅供同場透視對照。首樣未出圖，這項保留待人審。
