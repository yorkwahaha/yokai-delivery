// Phase 10: delivery candidate filtering only.
// All randomness, world cache traversal and order state changes stay in game.js.
window.GAME_DELIVERY_RULES = (() => {
  const portDistance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  // Rain-port V0.7.2 candidate: extend the route budget while preserving
  // adjacent-house eligibility and the two-dimensional distance checks.
  function portPickupPool(openHouses, player) {
    return openHouses.filter(h=>{
      const d=portDistance(h,player);
      return d>=400 && d<=1400;
    });
  }

  function portDestinationPools(destinationHouses, from, player) {
    const first=portDistance(from,player);
    const pool=destinationHouses.filter(h=>{
      const d=portDistance(h,from);
      return h.id!==from.id && Math.abs(h.x-from.x)>=470 &&
        d<=1500 && first+d<=2600;
    });
    return {pool,far:pool.filter(h=>portDistance(h,from)>=850),
      near:pool.filter(h=>portDistance(h,from)<850)};
  }
  function portRouteValid(from,to,player){
    return portPickupPool([from],player).length===1 &&
      portDestinationPools([to],from,player).pool.length===1;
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
    portPickupPool, portDestinationPools, portRouteValid, townDestinationPools, sakuraPickupPool, sakuraDestinationPool, sakuraRowGap,
    lateRoutePolicy, lateRouteValid, lateStageRoutes, excludedWordSets, priorityMissedWords, fallbackWordPool
  });
})();
