// Phase 10: delivery candidate filtering only.
// All randomness, world cache traversal and order state changes stay in game.js.
window.GAME_DELIVERY_RULES = (() => {
  function portPickupPool(openHouses, referenceX, colsBetween) {
    const minH = 480, maxH = 1650;
    const minBetweenHouses = 1, targetBetweenHouses = 2;
    let reachable = openHouses.filter(h => colsBetween(h.x, referenceX) >= minBetweenHouses);
    const preferred = reachable.filter(h =>
      colsBetween(h.x, referenceX) >= targetBetweenHouses && colsBetween(h.x, referenceX) <= 8);
    const pixelFiltered = (preferred.length ? preferred : reachable).filter(h => {
      const dx = Math.abs(h.x - referenceX);
      return dx >= minH && dx <= maxH;
    });
    const fallback = openHouses.filter(h => {
      const dx = Math.abs(h.x - referenceX);
      return dx >= 470 && dx <= 1750 && colsBetween(h.x, referenceX) >= minBetweenHouses;
    });
    return pixelFiltered.length ? pixelFiltered : fallback;
  }

  function portDestinationPools(destinationHouses, from, colsBetween) {
    const minH2 = 480, maxH2 = 1650, comMinH2 = 700;
    const reachable2 = destinationHouses.filter(h =>
      h.id !== from.id && Math.abs(h.x - from.x) >= minH2 && Math.abs(h.x - from.x) <= maxH2 &&
      colsBetween(h.x, from.x) >= 1);
    const pool2 = reachable2.length ? reachable2 : destinationHouses.filter(h =>
      h.id !== from.id && Math.abs(h.x - from.x) >= 470 && Math.abs(h.x - from.x) <= 1750 &&
      colsBetween(h.x, from.x) >= 1);
    const far2 = pool2.filter(h => Math.abs(h.x - from.x) >= comMinH2);
    const near2 = pool2.filter(h => Math.abs(h.x - from.x) < comMinH2);
    return {pool:pool2, far:far2, near:near2};
  }

  function townDestinationPools(houses, from, dist) {
    const reachable = houses.filter(h => h !== from && dist(h, from) >= 580 && dist(h, from) <= 1250);
    const pool = reachable.length ? reachable :
      houses.filter(h => h !== from && dist(h, from) >= 420 && dist(h, from) <= 1600);
    const far = pool.filter(h => dist(h, from) >= 850);
    const near = pool.filter(h => dist(h, from) < 850);
    return {pool, far, near};
  }

  // One stop per 600px logical row; use rows rather than screen distance so
  // route lengths remain consistent under the world's vertical spacing scale.
  const sakuraRowGap = (a, b, rowHeight) =>
    Math.abs(Math.floor(a.y / rowHeight) - Math.floor(b.y / rowHeight));
  function sakuraPickupPool(houses, player, dist, rowHeight = 600, lastDelivery = null) {
    const eligible = houses.filter(h => {
      const gap = sakuraRowGap(h, player, rowHeight);
      const distance = dist(h, player);
      return gap >= 2 && gap <= 3 && distance >= 750 && distance <= 2450 &&
        (!lastDelivery || sakuraRowGap(h, lastDelivery, rowHeight) >= 2);
    });
    const preferred = eligible.filter(h => sakuraRowGap(h, player, rowHeight) === 2);
    return preferred.length ? preferred : eligible;
  }

  function sakuraDestinationPool(houses, from, reference, dist, rowHeight = 600) {
    const eligible = houses.filter(h => h.id !== from.id &&
      sakuraRowGap(h, from, rowHeight) >= 2 && sakuraRowGap(h, from, rowHeight) <= 3 &&
      dist(h, from) >= 900 && sakuraRowGap(h, reference, rowHeight) >= 2);
    const preferred = eligible.filter(h => sakuraRowGap(h, from, rowHeight) === 2);
    return preferred.length ? preferred : eligible;
  }

  // Finite stages (bamboo/Kyoto) need tighter maximums than open snow/ferry/Yomi.
  // These distances are in world coordinates, not projected screen pixels.
  const lateRoutePolicy = Object.freeze({
    "bamboo-maze": Object.freeze({pickupMin:600, pickupMax:2100, deliveryMin:850, deliveryMax:1700, returnMin:550}),
    "hyakki-kyoto": Object.freeze({pickupMin:550, pickupMax:1750, deliveryMin:800, deliveryMax:1550, returnMin:500}),
    "snow-temple": Object.freeze({pickupMin:600, pickupMax:2100, deliveryMin:850, deliveryMax:1700, returnMin:550}),
    "spirit-ferry": Object.freeze({pickupMin:600, pickupMax:2100, deliveryMin:850, deliveryMax:1700, returnMin:550}),
    "yomi": Object.freeze({pickupMin:600, pickupMax:2100, deliveryMin:850, deliveryMax:1700, returnMin:550})
  });

  function lateRouteValid(stageId, from, to, player, reference, dist) {
    const p = lateRoutePolicy[stageId];
    if (!p || !from || !to || from.id === to.id) return false;
    const pickup = dist(from, player), delivery = dist(from, to);
    return pickup >= p.pickupMin && pickup <= p.pickupMax &&
      delivery >= p.deliveryMin && delivery <= p.deliveryMax &&
      (!reference || (from.id !== reference.id && to.id !== reference.id &&
        dist(from, reference) >= p.returnMin && dist(to, reference) >= p.returnMin));
  }

  function lateStageRoutes(stageId, houses, player, reference, reserved, dist) {
    if (!lateRoutePolicy[stageId]) return [];
    const open = houses.filter(h => !reserved.has(h.id));
    return open.map(from => ({
      from,
      destinations: open.filter(to => lateRouteValid(stageId, from, to, player, reference, dist))
    })).filter(route => route.destinations.length);
  }

  // Exclude words already represented by live misdelivery enemies, pending
  // pickups and the currently held parcel. Never mutate the input arrays.
  function excludedWordSets(enemies, orders, job) {
    const livingMisWords = new Set(enemies.filter(e => e.hp > 0 && e.type === "mis" && e.w).map(e => e.w.jp));
    const activeOrderWords = new Set(orders.map(o => o.word.jp));
    if (job && job.word) activeOrderWords.add(job.word.jp);
    return {livingMisWords, activeOrderWords};
  }
  function priorityMissedWords(all, lookup, livingMisWords, activeOrderWords) {
    return all.filter(w => {
      const m = lookup(w.jp);
      return (m.missBoost || 1) > 1 && !livingMisWords.has(w.jp) && !activeOrderWords.has(w.jp);
    });
  }
  function fallbackWordPool(all, livingMisWords, activeOrderWords) {
    let pool = all.filter(w => !livingMisWords.has(w.jp) && !activeOrderWords.has(w.jp));
    if (pool.length === 0) pool = all.filter(w => !livingMisWords.has(w.jp));
    if (pool.length === 0) pool = all;
    return pool;
  }
  return Object.freeze({
    portPickupPool, portDestinationPools, townDestinationPools, sakuraPickupPool, sakuraDestinationPool, sakuraRowGap,
    lateRoutePolicy, lateRouteValid, lateStageRoutes, excludedWordSets, priorityMissedWords, fallbackWordPool
  });
})();
