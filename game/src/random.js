// A small seeded random number generator (mulberry32): the same seed gives
// the same match, which is what makes the screenshot scenes repeatable and
// the play-tests deterministic.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number between `low` and `high`, from the seeded generator. */
export function randomBetween(random, low, high) {
  return low + random() * (high - low);
}

/** Pick one entry of `list` at random, from the seeded generator. */
export function randomPick(random, list) {
  return list[Math.floor(random() * list.length)];
}
