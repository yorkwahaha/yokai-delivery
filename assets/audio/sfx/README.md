# Yokai Delivery SFX override

把自訂 MP3 放在這個資料夾，遊戲會優先播放它。**一般音效**在檔案
不存在或解碼失敗時仍可能使用 Web Audio 合成音。**尾王死亡是例外：**
`final-boss-death.mp3` 不存在時保持靜音，絕不產生合成爆炸音。

建議使用 44.1 kHz 或 48 kHz MP3，短音效前後不要留太長空白。

## 主動技能兩階音效

六技能支援分級音效；狐火則依「護火、龍入場、龍吐球、地面燃燒」分事件播放。缺檔會退回既有 MP3／合成音。請直接放入本資料夾，不要建立空白佔位檔。Lv5 陰陽符音效於命中爆炸時播放，其餘依現有施放／命中節奏。

| 技能 | Lv1–4 | Lv5／MAX |
|---|---|---|
| 妖刀斬 | `katana-lv1-4.mp3` | `katana-lv5.mp3` |
| 淨化靈陣 | `barrier-lv1-4.mp3` | `barrier-lv5.mp3` |
| 天狐靈針 | `needle-lv1-4.mp3` | `needle-lv5.mp3` |
| 陰陽符 | `boom-lv1-4.mp3` | `boom-lv5.mp3` |
| 狐火炎（護火／出擊火球） | `fire-lv1-4.mp3` | `fire-lv1-4.mp3` |
| 天狐雷 | `thunder-lv1-4.mp3` | `thunder-lv5.mp3` |

狐火 Lv5 專屬事件音效（3 支音檔均在此資料夾）：
- 龍入場：`fire-lv5-dragon.mp3`；每次出場播放一次。
- 龍一次吐三顆火球：`fire-lv5-ball.mp3`；每次三連發只播放一次，避免三聲互蓋。
- 火球落地形成燃燒焦土：`fire-lv5.mp3`；每波新焦土開始燃燒時播放一次。
- 龍從畫面外進場 0.35 秒、在場 1.5 秒、退出 0.35 秒；退場後五秒才再出現（每輪約 7.2 秒）。每輪 3 顆火球，最多 3 處燃燒區，存續 5 秒、尾段漸隱。


完整路徑前綴為 `assets/audio/sfx/`。放檔後更新 `js/assets.js` 的音訊版本，正式站台需重新部署。

| 檔名 | 用途 |
| --- | --- |
| `slash.mp3` | 妖刀斬擊 |
| `boomerang.mp3` | 陰陽符迴力鏢 |
| `dash.mp3` | 衝刺 |
| `needle.mp3` | 破魔靈針 |
| `sanctuary.mp3` | 結界啟動 |
| `delivery-success.mp3` | 配送答對／成功送達 |
| `delivery-wrong.mp3` | 配送答錯／誤配妖怪出現 |
| `break-shield.mp3` | Boss 破防 |
| `level-up.mp3` | 升級 |
| `warning-pulse.mp3` | 百鬼夜行警報 |
| `boss-death.mp3` | 一般 Boss 死亡 |
| `final-boss-death.mp3` | **最終 Boss 死亡爆炸，純 MP3，無合成後備** |
| `fanfare.mp3` | 過關結算畫面，進入時播放一次 |
| `lose.mp3` | 失敗結算畫面，進入時播放一次 |

單字語音仍放在 `assets/audio/words/`，BGM 仍使用 `assets/audio/BGM.mp3`（或 `assets/audio/bgm.mp3`）。

狐火、落雷、淨化靈陣可使用上表的技能音效。接取委託維持合成音，玩家受傷沿用原有輕重傷錄音。

2026-12-28 玩家核准 V4。普通命中與重擊採 C 組「和風靈刃」，檔案為 player/player__hit-normal.mp3 和 player/player__hit-heavy.mp3，暴擊共用重擊，增益 1，命中音最小間隔 90 ms。靈玉採 world/world__spirit-gem.mp3，增益 1.8，從 65 ms 起播，獨立節流 90 ms，五聲音階 0、2、4、7、9 半音往返，間隔 2 秒重置。進關預載，Web Audio 解碼失敗時使用原合成音。8861 原音按鈕與 8872 的隔離合成對照保留。

尾王死亡錄音需命名為 `final-boss-death.mp3`，放在
`I:\Projects\yokai-delivery\assets\audio\sfx\final-boss-death.mp3`。
不需要再修改程式碼；本機重新整理即可觸發（正式環境仍需獨立部署）。
目前實際合成音詳情見 `docs/SFX_SOURCE_AUDIT_20261107.md`。
