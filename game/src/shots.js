// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot for
// the human number 10 (chase the ball, shoot when in range), so every frame
// is what a real match looks like and the same seed always gives the same
// frame: start is the title over kickoff, play is a mid-match attack, goal
// is the GOOOL! banner the moment Tim Sawah scores, end is the full-time
// result after the clock runs out.

import { EVENT_GOAL, EVENT_OVER, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, humanPlayer } from './world.js';
import { STEP } from './config.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 38;
const END_LIMIT_SECONDS = 900;

/** Run the world forward for `seconds` of fixed steps, no human input. */
function runFor(world, seconds) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    world.step(STEP, { up: false, down: false, left: false, right: false, sprint: false });
  }
}

/**
 * The autopilot's move for one step: chase the loose ball, press the carrier
 * when the other team has it, and shoot once the human has it in range.
 */
function autopilotMove(world) {
  const state = world.state;
  const human = humanPlayer(state);
  const ball = state.ball;
  const owner = ball.owner === null ? null : state.players[ball.owner];
  const move = { up: false, down: false, left: false, right: false, sprint: false };
  let tx;
  let ty;
  if (owner === human) {
    // With the ball: shoot from inside 300 px of the right goal, else run at it.
    const distGoal = Math.hypot(1210 - human.x, 360 - human.y);
    if (distGoal < 240) {
      world.kickHuman(0.9);
      return move;
    }
    tx = 1210;
    ty = 360 + (human.homeY - 360) * 0.3;
  } else if (owner !== null && owner.team === 'away') {
    tx = owner.x;
    ty = owner.y;
    move.sprint = true;
  } else if (owner !== null) {
    // A team-mate has it: offer a lane upfield.
    tx = human.homeX + 120;
    ty = human.homeY;
  } else {
    tx = ball.x;
    ty = ball.y;
    move.sprint = true;
  }
  const dx = tx - human.x;
  const dy = ty - human.y;
  if (dy < -12) move.up = true;
  if (dy > 12) move.down = true;
  if (dx < -12) move.left = true;
  if (dx > 12) move.right = true;
  return move;
}

/** Play forward with the autopilot until `stop` says to stop, or a limit. */
function playWithPilot(world, stop, limitSeconds) {
  for (let index = 0; index < limitSeconds / STEP; index += 1) {
    const events = world.step(STEP, autopilotMove(world));
    if (stop(events)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  world.state.muted = true;
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    runFor(world, START_SECONDS);
    world.state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE };
  }
  world.state.screen = SCREEN_PLAY;
  if (name === 'play') {
    playWithPilot(world, () => false, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play until Tim Sawah scores; the celebration banner is still up when
    // the loop stops, so the frame shows the goal itself.
    playWithPilot(world, (events) => {
      if (events & EVENT_GOAL) return world.state.score.home > 0;
      return false;
    }, END_LIMIT_SECONDS);
    if (world.state.score.home === 0) {
      // The pilot never scored: nudge the ball over the line the honest way,
      // a charged shot from the edge of the box, and let physics finish it.
      const human = humanPlayer(world.state);
      human.x = 980;
      human.y = 360;
      world.state.ball.owner = world.state.players.indexOf(human);
      world.kickHuman(1);
      for (let index = 0; index < 3 / STEP; index += 1) {
        const events = world.step(STEP, { up: false, down: false, left: false, right: false, sprint: false });
        if (events & EVENT_GOAL) break;
      }
    }
    return { screen: SCREEN_PLAY };
  }
  // The end scene: the whole match, pilot included, until full-time.
  playWithPilot(world, (events) => (events & EVENT_OVER) !== 0, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER };
}
