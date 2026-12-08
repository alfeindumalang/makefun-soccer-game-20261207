// Sawah Cup's match: two village teams of five, a ball with real physics,
// passing, charged shooting, stamina, pressing and a two-minute clock. The
// world is pure state plus a fixed-step `step` function, so the same seed and
// the same inputs always play the same match.

import { AI, BALL, CELEBRATION_SECONDS, FIELD, FORMATION, GOAL, HUMAN_NUMBER, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { sounds } from './sound.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_STEAL = 4;

/** Clamp `value` between `low` and `high`. */
function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** Distance between two points. */
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build one player from a formation slot, on the side that attacks `goalX`. */
function makePlayer(team, slot, pitchWidth) {
  const attacksRight = team === 'home';
  const baseX = PITCH.left + slot.x * (PITCH.right - PITCH.left);
  const x = attacksRight ? baseX : PITCH.right - (baseX - PITCH.left);
  const y = PITCH.top + slot.y * (PITCH.bottom - PITCH.top);
  return {
    team,
    role: slot.role,
    number: slot.number,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    stamina: PLAYER.staminaMax,
    facing: attacksRight ? 0 : Math.PI,
    kickCooldown: 0,
    stealClock: 0,
  };
}

/** A fresh match state, before kickoff. */
export function createMatchState(random, matchSeconds, kickoffTeam) {
  const players = [];
  for (const slot of FORMATION) players.push(makePlayer('home', slot, FIELD.width));
  for (const slot of FORMATION) players.push(makePlayer('away', slot, FIELD.width));
  return {
    random,
    players,
    ball: { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2, vx: 0, vy: 0, owner: null, lastTouch: kickoffTeam },
    score: { home: 0, away: 0 },
    timeLeft: matchSeconds,
    matchSeconds,
    screen: SCREEN_TITLE,
    celebration: 0,
    banner: '',
    bannerUntil: 0,
    elapsed: 0,
    goalFlash: 0,
    crowdExcitement: 0,
    /** How hard Space is held right now (0 to 1), for the charge bar. */
    charge: 0,
    kickoffTeam,
    result: null,
    muted: false,
  };
}

/** The human: Tim Sawah's number 10 forward. */
export function humanPlayer(state) {
  return state.players.find((p) => p.team === 'home' && p.number === HUMAN_NUMBER);
}

/** The goal a team attacks: the right goal for home, the left for away. */
function attackGoalX(team) {
  return team === 'home' ? PITCH.right : PITCH.left;
}

/** The goal a team defends. */
function defendGoalX(team) {
  return team === 'home' ? PITCH.left : PITCH.right;
}

/** Centre of the goal mouth a team attacks. */
function attackGoalCentre(team) {
  return { x: attackGoalX(team), y: (GOAL.top + GOAL.bottom) / 2 };
}

/** Move `player` toward (`tx`, `ty`) at `speed`, over one fixed step. */
function moveToward(player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  const step = Math.min(dist, speed * STEP);
  player.x += (dx / dist) * step;
  player.y += (dy / dist) * step;
  player.facing = Math.atan2(dy, dx);
}

/** Keep a player inside the pitch, a little inside the goal lines. */
function keepInside(player) {
  player.x = clamp(player.x, PITCH.left - 4, PITCH.right + 4);
  player.y = clamp(player.y, PITCH.top + 4, PITCH.bottom - 4);
}

/** The ball's owner, or null when it is loose. */
function ownerPlayer(state) {
  if (state.ball.owner === null) return null;
  return state.players[state.ball.owner] ?? null;
}

/** Give the ball to `player` (by index) and stop it dead at their feet. */
function giveBall(state, index) {
  state.ball.owner = index;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lastTouch = state.players[index].team;
}

/** Kick the loose ball from (`x`, `y`) toward (`tx`, `ty`) at `speed`. */
function kickBall(state, x, y, tx, ty, speed, team) {
  const dx = tx - x;
  const dy = ty - y;
  const dist = Math.hypot(dx, dy) || 1;
  state.ball.owner = null;
  state.ball.vx = (dx / dist) * speed;
  state.ball.vy = (dy / dist) * speed;
  state.ball.lastTouch = team;
  if (!state.muted) sounds.kick(Math.min(1, speed / BALL.shotMax));
}

/** The best team-mate to pass to: the one furthest upfield, open and ahead. */
function bestPassTarget(state, passer) {
  const forward = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < state.players.length; i += 1) {
    const mate = state.players[i];
    if (mate.team !== passer.team || mate === passer) continue;
    const progress = (mate.x - passer.x) * forward;
    const openness = nearestOpponentDistance(state, mate);
    const score = progress * 1.2 + openness * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** How far the nearest opponent is from `player`. */
function nearestOpponentDistance(state, player) {
  let nearest = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    nearest = Math.min(nearest, distance(player.x, player.y, other.x, other.y));
  }
  return nearest;
}

/** The nearest opponent to `player`, and how far away they are. */
function nearestOpponent(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = distance(player.x, player.y, other.x, other.y);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, distance: bestDist };
}

/**
 * The human's kick: a short hold passes to the best team-mate, a long hold
 * shoots at the far corner of the goal the team attacks. Returns true when
 * the human had the ball and kicked it.
 */
export function humanKick(state, charge) {
  const human = humanPlayer(state);
  if (state.ball.owner === null) return false;
  if (state.players[state.ball.owner] !== human) return false;
  if (human.kickCooldown > 0) return false;
  human.kickCooldown = 0.35;
  const goal = attackGoalCentre('home');
  if (charge < BALL.passCharge) {
    const target = bestPassTarget(state, human);
    if (target !== null) {
      // Lead the team-mate a little, so the pass arrives where they run to.
      kickBall(state, human.x, human.y, target.x + 30, target.y, BALL.passSpeed, 'home');
      if (!state.muted) sounds.pass();
      return true;
    }
  }
  // Shoot at the corner furthest from the keeper: top when the keeper sits
  // low, bottom when they sit high, so a well-placed shot beats the dive.
  const keeper = state.players.find((p) => p.team === 'away' && p.role === 'keeper');
  const aimY = keeper && keeper.y > (GOAL.top + GOAL.bottom) / 2 ? GOAL.top + 18 : GOAL.bottom - 18;
  const power = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * clamp(charge, 0, 1);
  kickBall(state, human.x, human.y, goal.x, aimY, power, 'home');
  return true;
}

/** Pass the ball from `player` toward a point (the mouse click). */
export function humanClickPass(state, x, y) {
  const human = humanPlayer(state);
  if (state.ball.owner === null) return false;
  if (state.players[state.ball.owner] !== human) return false;
  if (human.kickCooldown > 0) return false;
  human.kickCooldown = 0.35;
  kickBall(state, human.x, human.y, x, y, BALL.passSpeed, 'home');
  if (!state.muted) sounds.pass();
  return true;
}

/** Reset both teams to their formation spots for a kickoff. */
function resetKickoff(state, teamWithBall) {
  for (const player of state.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.stamina = PLAYER.staminaMax;
    player.kickCooldown = 0;
  }
  state.ball.x = (PITCH.left + PITCH.right) / 2;
  state.ball.y = (PITCH.top + PITCH.bottom) / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lastTouch = teamWithBall;
  const taker = teamWithBall === 'home'
    ? state.players.find((p) => p.team === 'home' && p.number === 9)
    : state.players.find((p) => p.team === 'away' && p.number === 9);
  state.ball.owner = state.players.indexOf(taker);
}

/** A goal has been scored by `team`: update the score and celebrate. */
function onGoal(state, team) {
  if (team === 'home') state.score.home += 1;
  else state.score.away += 1;
  state.celebration = CELEBRATION_SECONDS;
  state.goalFlash = 1;
  state.crowdExcitement = 1;
  state.banner = team === 'home' ? 'GOOOL! TIM SAWAH!' : 'GOL TIM DURIAN...';
  state.bannerUntil = state.elapsed + CELEBRATION_SECONDS;
  if (!state.muted) {
    if (team === 'home') sounds.goalCheer();
    else sounds.whistle(1);
  }
  // The team that conceded restarts with the ball.
  resetKickoff(state, team === 'home' ? 'away' : 'home');
}

/** The ball left the pitch: back to the centre, to the other team. */
function onOutOfBounds(state) {
  const other = state.ball.lastTouch === 'home' ? 'away' : 'home';
  resetKickoff(state, other);
}

/** Steer one AI player for a step: where they run depends on the ball. */
function steerAi(state, player, index) {
  const ball = state.ball;
  const owner = ownerPlayer(state);
  const goal = attackGoalCentre(player.team);
  const ownGoal = defendGoalX(player.team);
  const ballX = ball.x;
  const ballY = ball.y;

  if (player.role === 'keeper') {
    // The keeper guards the line, tracking the ball, and dives at a shot.
    const guardX = ownGoal + (player.team === 'home' ? 26 : -26);
    const targetY = clamp(ballY, GOAL.top - 46, GOAL.bottom + 46);
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const incoming = ball.owner === null && ballSpeed > 420
      && ((player.team === 'home' && ball.vx < 0) || (player.team === 'away' && ball.vx > 0));
    if (incoming && Math.abs(ball.x - ownGoal) < 150) {
      moveToward(player, guardX, targetY, AI.keeperDive);
    } else {
      moveToward(player, guardX, targetY, AI.keeperSpeed);
    }
    return;
  }

  if (owner === player) {
    // With the ball: dribble toward the goal, shoot once in range, and pass
    // when a defender crowds the carrier.
    const distGoal = distance(player.x, player.y, goal.x, goal.y);
    const crowded = nearestOpponentDistance(state, player) < 34;
    if (distGoal < AI.shootRange || (crowded && distGoal < AI.dribbleRange)) {
      // AI finishing is deliberately imperfect: the shot picks a corner but
      // with a wobble, and at less than full power, so a set keeper can save
      // it and a careless one is beaten — the human's charged shot stays the
      // deadliest finish in the game.
      const corner = state.random() < 0.5 ? GOAL.top + 20 : GOAL.bottom - 20;
      const aimY = corner + (state.random() - 0.5) * 70;
      const power = BALL.shotMin + state.random() * 180;
      kickBall(state, player.x, player.y, goal.x, aimY, power, player.team);
      player.kickCooldown = 0.4;
      return;
    }
    if (crowded && state.random() < 0.02) {
      const target = bestPassTarget(state, player);
      if (target !== null) {
        kickBall(state, player.x, player.y, target.x, target.y, BALL.passSpeed, player.team);
        player.kickCooldown = 0.4;
        return;
      }
    }
    moveToward(player, goal.x, goal.y + (player.homeY - (PITCH.top + PITCH.bottom) / 2) * 0.4, AI.speed);
    return;
  }

  if (owner !== null && owner.team !== player.team) {
    // The other team has it: the nearest outfield player presses the carrier,
    // the rest drop back toward their own half.
    const presser = nearestOutfieldToBall(state, owner.team === 'home' ? 'away' : 'home');
    if (presser === player) {
      moveToward(player, owner.x, owner.y, AI.speed + 12);
    } else {
      const homeX = player.homeX + (ballX - (PITCH.left + PITCH.right) / 2) * 0.25;
      moveToward(player, homeX, player.homeY + (ballY - player.homeY) * 0.2, AI.speed * 0.8);
    }
    return;
  }

  if (owner !== null && owner.team === player.team) {
    // A team-mate has it: spread out, offering a passing lane upfield.
    const forward = player.team === 'home' ? 1 : -1;
    const spotX = clamp(player.homeX + forward * 70 + (ballX - player.homeX) * 0.3, PITCH.left + 30, PITCH.right - 30);
    moveToward(player, spotX, player.homeY, AI.speed * 0.75);
    return;
  }

  // Loose ball: the nearest outfield player on each side chases it.
  const chaser = nearestOutfieldToBall(state, player.team);
  if (chaser === player) {
    moveToward(player, ballX, ballY, AI.speed + 8);
  } else {
    moveToward(player, player.homeX, player.homeY, AI.speed * 0.6);
  }
}

/** The nearest outfield (non-keeper) player of `team` to the ball. */
function nearestOutfieldToBall(state, team) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.role === 'keeper') continue;
    const d = distance(player.x, player.y, state.ball.x, state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/**
 * Advance the match one fixed step. `move` is the human's held directions
 * ({up, down, left, right, sprint}); the world returns an event bitmask.
 */
export function stepMatch(state, move) {
  if (state.screen !== SCREEN_PLAY) return EVENT_NONE;
  let events = EVENT_NONE;
  state.elapsed += STEP;

  if (state.celebration > 0) {
    state.celebration -= STEP;
    state.goalFlash = Math.max(0, state.goalFlash - STEP * 0.8);
    state.crowdExcitement = Math.max(0, state.crowdExcitement - STEP * 0.4);
    if (state.celebration <= 0) state.banner = '';
    return EVENT_NONE;
  }

  state.timeLeft -= STEP;
  state.goalFlash = Math.max(0, state.goalFlash - STEP * 0.8);
  state.crowdExcitement = Math.max(0, state.crowdExcitement - STEP * 0.5);

  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.screen = SCREEN_OVER;
    state.result = state.score.home > state.score.away ? 'win'
      : state.score.home < state.score.away ? 'lose' : 'draw';
    if (!state.muted) sounds.whistle(3);
    return EVENT_OVER;
  }

  // ---- the human ----
  const human = humanPlayer(state);
  human.kickCooldown = Math.max(0, human.kickCooldown - STEP);
  let hx = 0;
  let hy = 0;
  if (move.up) hy -= 1;
  if (move.down) hy += 1;
  if (move.left) hx -= 1;
  if (move.right) hx += 1;
  const sprinting = Boolean(move.sprint) && human.stamina > 1 && (hx !== 0 || hy !== 0);
  if (sprinting) human.stamina = Math.max(0, human.stamina - PLAYER.sprintDrain * STEP);
  else human.stamina = Math.min(PLAYER.staminaMax, human.stamina + PLAYER.staminaRegen * STEP);
  if (hx !== 0 || hy !== 0) {
    const length = Math.hypot(hx, hy);
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
    human.x += (hx / length) * speed * STEP;
    human.y += (hy / length) * speed * STEP;
    human.facing = Math.atan2(hy, hx);
  }
  keepInside(human);

  // ---- the AI ----
  for (let i = 0; i < state.players.length; i += 1) {
    const player = state.players[i];
    if (player === human) continue;
    player.kickCooldown = Math.max(0, player.kickCooldown - STEP);
    steerAi(state, player, i);
    keepInside(player);
  }

  // ---- the ball ----
  const ball = state.ball;
  const owner = ownerPlayer(state);
  if (owner !== null) {
    // Dribbling: the ball rides just ahead of its carrier.
    const ahead = 20;
    ball.x = owner.x + Math.cos(owner.facing) * ahead;
    ball.y = owner.y + Math.sin(owner.facing) * ahead;
    ball.vx = 0;
    ball.vy = 0;
    // A defender crowding the carrier can win it back.
    const press = nearestOpponent(state, owner);
    if (press.player !== null && press.distance < PLAYER.tackle) {
      owner.stealClock += STEP;
      if (owner.stealClock > 0 && state.random() < PLAYER.stealRate * STEP) {
        giveBall(state, state.players.indexOf(press.player));
        owner.stealClock = 0;
        events |= EVENT_STEAL;
      }
    } else {
      owner.stealClock = 0;
    }
  } else {
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;
    const drag = Math.max(0, 1 - BALL.drag * STEP);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) < 12) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // A goal is a ball crossing a goal line inside the mouth.
    if (ball.x <= PITCH.left && ball.vx < 0 && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      onGoal(state, 'away');
      return EVENT_GOAL;
    }
    if (ball.x >= PITCH.right && ball.vx > 0 && ball.y > GOAL.top && ball.y < GOAL.bottom) {
      onGoal(state, 'home');
      return EVENT_GOAL;
    }
    // Off the pitch elsewhere: back to the centre for the other team.
    if (ball.x < PITCH.left - GOAL.depth || ball.x > PITCH.right + GOAL.depth
      || ball.y < PITCH.top - 8 || ball.y > PITCH.bottom + 8) {
      onOutOfBounds(state);
      return EVENT_NONE;
    }
    // A player runs onto a slow loose ball and takes it.
    for (let i = 0; i < state.players.length; i += 1) {
      const player = state.players[i];
      if (Math.hypot(ball.vx, ball.vy) > 520) continue;
      if (distance(player.x, player.y, ball.x, ball.y) < PLAYER.pickup) {
        giveBall(state, i);
        break;
      }
    }
  }

  return events;
}

/** Create the world: state plus the step function the loop calls. */
export function createWorld(random, options = {}) {
  const matchSeconds = options.time ?? MATCH_SECONDS;
  const kickoffTeam = options.kickoff ?? 'home';
  const state = createMatchState(random, matchSeconds, kickoffTeam);
  state.muted = Boolean(options.muted);
  resetKickoff(state, kickoffTeam);
  return {
    state,
    step(stepSeconds, move) {
      void stepSeconds;
      return stepMatch(state, move);
    },
    /** The human's Space kick, with the charge the loop measured. */
    kickHuman(charge) {
      return humanKick(state, charge);
    },
    /** The human's mouse pass, toward the clicked point. */
    clickHuman(x, y) {
      return humanClickPass(state, x, y);
    },
    reset() {
      const fresh = createMatchState(random, matchSeconds, kickoffTeam);
      fresh.muted = state.muted;
      Object.keys(state).forEach((key) => delete state[key]);
      Object.assign(state, fresh);
      resetKickoff(state, kickoffTeam);
    },
  };
}
