# Yokai Delivery 音效來源盤點（2026-11-07）

## 2026-12-03｜靈針 B3 Lv5 八向發射

- 玩家已提供 `assets/audio/sfx/skills/needle/needle__burst__lv05.mp3`（48 kHz mono MP3、480 ms、10,532 bytes、SHA-256 `d9936d354424b9a16a49f2361104e0e744efffe8a121462d442fdeb45dc4e730`），隔離 B3 優先試聽此檔，素材清冊標記待驗收，來源／授權待補。原創合成試音保留於 `art/dev-runtime/audio/sfx/skills/needle/`，DEV 加 `needleAudio=trial` 可比較。首支出針起播 1 次，每 550 ms 最多受理一次；缺檔回退單發音一次。 [來源、SHA-256 與交件規格](../scratch/balance-round2/media-spec.md#靈針-lv5-整輪發射)

## 妖刀近刃音效待辦

- 正式專屬重音槽預留 `assets/audio/sfx/skills/katana/katana__ward-impact__lv05.mp3`。實檔待補；正式入口使用既有 `AUDIO.impact(tier)`，同揮近刃、風刃及十字共用一次重音預算。交檔後再核對音量、延遲及實機聽感。 [C2-B 音效收據](../scratch/c2-b/report.md#v2-美術整合)
- 黑狼三波長嘯使用玩家提供的原聲 `assets/audio/sfx/skills/shikigami/shikigami__howl__lv05.mp3`，起手後 0.25 秒觸發一次。 [來源與 SHA256](../assets/img/skills/skill-refinements-manifest.json)

## 2026-12-01｜破魔・神弓蓄弦

| 正式路徑末段 | 實錄來源 |
| --- | --- |
| `hamaya__draw.mp3` | [Stretch - Medium – NearTheAtmoshphere](https://freesound.org/people/NearTheAtmoshphere/sounds/676987/)、[Rope leathery creaking – vestibule-door](https://freesound.org/people/vestibule-door/sounds/664929/)、[Stick – Whoosh 13 – Sadiquecat](https://freesound.org/people/Sadiquecat/sounds/802455/)，CC0 |
| `hamaya__draw__lv05.mp3` | 上述 Stretch、Stick Whoosh 及 [Sword Unsheath – hushless](https://freesound.org/people/hushless/sounds/772113/)，CC0 |

Yokai Delivery 裁剪並重混上述錄音，調整增益、等化與淡出，部分風聲倒放。

## 尾王死亡：新制正式路徑

- 呼叫：`js/game.js` 尾王死亡 `AUDIO.finalBossDeath()`。
- 新錄音位置：`assets/audio/sfx/final-boss-death.mp3`。
- 目前檔案 **未放入**；只在最終 Boss 擊敗時讀取，沒有預先下載。
- 缺檔、播放政策拒絕、無法解碼時，**不產生任何合成音**。
- 一般（非最終）Boss 照舊：`assets/audio/sfx/boss-death.mp3`。

## 目前必定使用 Web Audio 合成器（尚無專用 MP3 路徑）

| 音效 | API | 實際實作 |
|---|---|---|
| 普通／重擊／爆擊命中音 | `AUDIO.impact(tier)` | 低頻 oscillator + 自製 noise buffer |
| 玩家受傷 | `AUDIO.hurt()` | square oscillator 下降音 |
| 經驗珠／靈玉拾取 | `AUDIO.gem()` | `playSuzu` 合成鈴 |
| 接取委託包裹 | `AUDIO.pickup()` | 合成鈴＋三味線 |

## 專屬分級音檔缺少，但有其他 MP3 或合成後備

| 缺少檔案 | 現在會發生什麼事 |
|---|---|
| `katana-lv1-4.mp3` | 優先退回已存在的 `slash.mp3`；僅播放失敗才合成 |
| `barrier-lv1-4.mp3` | 無通用 `barrier.mp3`，故 **Lv1–4 靈陣施放仍用合成聲** |
| `needle-lv1-4.mp3` | 優先退回已存在的 `needle.mp3` |
| `needle-lv5.mp3` | 優先退回已存在的 `needle.mp3` |
| `boss/rain_port_water_slam_warn.ogg` | 雨港水擊預警仍用合成太鼓／鈴 |
| `boss/rain_port_water_slam_impact.ogg` | 雨港水擊命中仍用合成太鼓／鈴 |

已存在的 `boss-slam-impact.mp3`、`boss-death.mp3`、
`fire-lv1-4.mp3`、`fire-lv5-dragon.mp3`、`fire-lv5-ball.mp3`、
`boom-lv1-4.mp3`、`boom-lv5.mp3`、`thunder-lv1-4.mp3`、
`thunder-lv5.mp3`、`sanctuary.mp3`、`delivery-success.mp3`、
`delivery-wrong.mp3` 等事件正常優先使用錄音。

## 特殊後備

- 一般 Boss 死亡、升級、破盾、警報、失敗與通關等 **已存在 MP3**，
  但播放器若被阻擋或解碼失敗，原合成 fallback 仍可能出現。
- 未載入外部 BGM 時，`updateBgm` 仍可用合成三味線／太鼓／鈴聲循環。
- 單字 MP3／Fish Audio 無法播放時，會回退瀏覽器日文 TTS，
  這是語音合成，與 Web Audio 的音效合成不同。
- **尾王死亡不再有任何合成後備**。
