let state=0x6d2b79f5;

// Visual animation and Three.js resource identities share no calls with gameplay RNG.
export function visualRandom() {
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/4294967296;
}
