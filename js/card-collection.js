(() => {
"use strict";

// 獨立核心。未接入 index.html、STORE 或對局。Phase 2 才接到配送。
const MARK_CAP = 4;
// 已處理事件 id 只保留最近 EVENT_CAP 筆（物件保留插入順序，舊的先丟），避免存檔無限長大。
const EVENT_CAP = 1000;
// The first object vocabulary (e24d361) reused these four readings.
const LEGACY_HOMOGRAPHS = Object.freeze({
  はし: "night-town", あめ: "rain-port", さけ: "hyakki-kyoto", は: "snow-temple"
});
const OBJECT_VOCABULARY_CREATED = Date.UTC(2026, 10, 1, 5, 50, 13);
const FIRST_SESSION_MONTH = Date.UTC(2026, 9, 1);

function historicalDelivery(id) {
  return /^delivery:([^:]+):(?:([a-z0-9]+):)?([^:]+):\d+$/.exec(id);
}

function isObsoleteMeaning(delivery, key) {
  const stage = Object.hasOwn(LEGACY_HOMOGRAPHS, key) && LEGACY_HOMOGRAPHS[key];
  if (!stage || !delivery) return false;
  if (delivery[1] !== "yomi" && delivery[1] !== stage) return false;
  if (key !== "はし" && delivery[1] === stage) return true;
  // The old same-stage bridge and old Yomi need provenance beyond stage.
  // Session IDs start with an eight-character base36 millisecond timestamp.
  const session = delivery[2];
  if (!session) return true;
  const started = Number.parseInt(session.slice(0, 8), 36);
  return started >= FIRST_SESSION_MONTH && started < OBJECT_VOCABULARY_CREATED;
}

function separateHistoricalMarks(state) {
  const candidates = Object.keys(LEGACY_HOMOGRAPHS).filter(key =>
    state.marks[key] > 0 && !Object.hasOwn(state.marks, `legacy:${key}`));
  if (!candidates.length) return;
  const ids = Object.keys(state.events);
  if (!ids.length || ids.length >= EVENT_CAP) return;
  const deliveries = ids.map(historicalDelivery);
  if (deliveries.some(row => !row)) return;
  for (const key of candidates) {
    const matching = deliveries.filter(row => wordKey(row[3]) === key);
    const marks = state.marks[key];
    const obsolete = matching.filter(row => isObsoleteMeaning(row, key)).length;
    // A capped mixed aggregate with more events than marks cannot be split reliably.
    if (!obsolete || (matching.length !== marks &&
        !(marks === MARK_CAP && obsolete === matching.length && obsolete > MARK_CAP))) continue;
    const moved = Math.min(MARK_CAP, obsolete);
    state.marks[`legacy:${key}`] = moved;
    if (marks > moved) state.marks[key] -= moved;
    else delete state.marks[key];
  }
}

function pruneEvents(events) {
  const ids = Object.keys(events);
  if (ids.length <= EVENT_CAP) return events;
  const kept = Object.create(null);
  for (const id of ids.slice(ids.length - EVENT_CAP)) kept[id] = true;
  return kept;
}

function wordKey(jp) {
  if (typeof jp !== "string") return "";
  return jp.normalize("NFC").trim();
}

function blank() {
  return { v: 1, marks: Object.create(null), events: Object.create(null), awards: Object.create(null) };
}

function clampMark(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MARK_CAP, Math.floor(n)));
}

function isCardDoc(raw) {
  return !!raw && typeof raw === "object" && !Array.isArray(raw)
    && raw.v === 1 && raw.marks && typeof raw.marks === "object" && !Array.isArray(raw.marks);
}

function loadState(raw) {
  const state = blank();
  if (!isCardDoc(raw)) return state;
  for (const [jp, n] of Object.entries(raw.marks)) {
    const key = wordKey(jp);
    if (!key) continue;
    const next = clampMark(n);
    const prev = state.marks[key];
    state.marks[key] = prev == null ? next : Math.max(prev, next);
  }
  if (raw.events && typeof raw.events === "object" && !Array.isArray(raw.events)) {
    for (const [id, flag] of Object.entries(raw.events)) {
      if (flag === true && id) state.events[id] = true;
    }
    state.events = pruneEvents(state.events);
  }
  if (raw.awards && typeof raw.awards === "object" && !Array.isArray(raw.awards)) {
    for (const [id, flag] of Object.entries(raw.awards)) {
      if (flag === true && id) state.awards[id] = true;
    }
  }
  return state;
}

// legacy 是 yokai-delivery-v1。m.ok / m.box 是熟練度，不是配送印記。
function migrate(saved, legacy) {
  void legacy;
  const state = loadState(saved);
  separateHistoricalMarks(state);
  return state;
}

function parseEvent(event) {
  if (!event || typeof event !== "object") return null;
  if (typeof event.id !== "string" || !event.id) return null;
  if (event.kind !== "delivery" || typeof event.ok !== "boolean") return null;
  let key = wordKey(event.jp);
  if (!key) return null;
  if (event.qualification === undefined && Object.hasOwn(LEGACY_HOMOGRAPHS, key)) {
    const delivery = historicalDelivery(event.id);
    if (delivery && wordKey(delivery[3]) === key && isObsoleteMeaning(delivery, key)) key = `legacy:${key}`;
  }
  return { id: event.id, key, ok: event.ok, qualification: event.qualification };
}

function applyEvent(state, event) {
  const base = isCardDoc(state) ? state : blank();
  const parsed = parseEvent(event);
  if (!parsed) return { state: base, applied: false, reason: "invalid" };
  if (base.events?.[parsed.id] === true) return { state: base, applied: false, reason: "duplicate" };
  const events = pruneEvents(Object.assign(Object.create(null), base.events, { [parsed.id]: true }));
  const marks = Object.assign(Object.create(null), base.marks);
  const before = clampMark(marks[parsed.key] || 0);
  const proof = parsed.qualification;
  // Saved journal entries from before listening mode have no qualification.
  const eligible = proof === undefined || (before < 2
    ? proof?.mode === "text"
    : proof?.mode === "listening" && proof.audioHeard === true && proof.revealed === false && proof.fallback === false);
  if (parsed.ok && eligible) marks[parsed.key] = Math.min(MARK_CAP, before + 1);
  const awards = Object.assign(Object.create(null), base.awards);
  return { state: { v: 1, marks, events, awards }, applied: true,
    reason: !parsed.ok ? "fail" : eligible ? "success" : "ineligible",
    marksBefore: before, marksAfter: clampMark(marks[parsed.key]) };
}

function packWords(pack) {
  const keys = [];
  const seen = new Set();
  for (const word of (pack && pack.words) || []) {
    if (!word || word.decoy === true) continue;
    const key = wordKey(typeof word === "string" ? word : word.jp);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function completeSets(packs, marks) {
  const book = marks && typeof marks === "object" ? marks : {};
  return (packs || []).map(pack => {
    const keys = packWords(pack);
    let full = 0;
    for (const key of keys) if (clampMark(book[key] || 0) >= MARK_CAP) full += 1;
    return {
      id: pack && pack.id,
      name: pack && typeof pack.name === "string" && pack.name ? pack.name : (pack && pack.id) || "",
      total: keys.length,
      full,
      complete: keys.length > 0 && full === keys.length
    };
  });
}

function uniqueKeys(words) {
  const keys = [];
  const seen = new Set();
  for (const word of words || []) {
    const key = wordKey(typeof word === "string" ? word : word && word.jp);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function deliveryWeights(words, marks) {
  const keys = uniqueKeys(words);
  const n = keys.length;
  if (n === 0) return { n: 0, c: 0, u: 0, pu: null, pc: null, entries: [], sum: 0 };
  const book = marks && typeof marks === "object" ? marks : {};
  const full = keys.map(key => clampMark(book[key] || 0) >= MARK_CAP);
  const c = full.reduce((n, yes) => n + (yes ? 1 : 0), 0);
  const u = n - c;
  let pu = null;
  let pc = null;
  if (c === 0 || u === 0) {
    const eq = 100 / n;
    if (u) pu = eq;
    if (c) pc = eq;
  } else {
    // The 25-word table reserves 1% per full word. Scale that share for review pools.
    const fullShare = Math.min(1, 25 / n);
    const raw = (100 - c * fullShare) / u;
    pu = Math.min(20, raw);
    pc = (100 - u * pu) / c;
  }
  const entries = keys.map((jp, i) => ({ jp, full: full[i], weight: full[i] ? pc : pu }));
  let sum = entries.reduce((total, entry) => total + entry.weight, 0);
  const drift = 100 - sum;
  if (entries.length && Math.abs(drift) > 0 && Math.abs(drift) < 1e-6) {
    entries[entries.length - 1] = { ...entries[entries.length - 1], weight: entries[entries.length - 1].weight + drift };
    sum = 100;
  }
  return { n, c, u, pu, pc, entries, sum };
}

function pickDeliveryWord(words, marks, rnd) {
  return pickFromDeliveryWeights(deliveryWeights(words, marks), rnd);
}

function pickFromDeliveryWeights(table, rnd) {
  if (!table.entries.length) return null;
  const roll = typeof rnd === "function" ? rnd() : 0;
  let cursor = (Number.isFinite(roll) ? roll : 0) * table.sum;
  for (const entry of table.entries) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.jp;
  }
  return table.entries[table.entries.length - 1].jp;
}

function createCollection(storage = {}) {
  const legacy = typeof storage.legacy === "function" ? storage.legacy() : undefined;
  let state = migrate(typeof storage.read === "function" ? storage.read() : undefined, legacy);
  return {
    snapshot: () => state,
    marks: jp => state.marks[wordKey(jp)] || 0,
    record(event) {
      const result = applyEvent(state, event);
      if (result.applied) {
        state = result.state;
        if (typeof storage.write === "function") storage.write(state);
      }
      return result;
    },
    weights: words => deliveryWeights(words, state.marks)
  };
}

const api = {
  MARK_CAP,
  EVENT_CAP,
  clampMark,
  isCardDoc,
  wordKey,
  loadState,
  migrate,
  applyEvent,
  deliveryWeights,
  pickDeliveryWord,
  pickFromDeliveryWeights,
  completeSets,
  createCollection
};

if (typeof module === "object" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.CARD_COLLECTION = api;
})();
