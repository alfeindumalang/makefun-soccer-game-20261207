// Boot and the one loop for Sawah Cup: input is read every frame, the match
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between four
// screens: title, play, paused and full-time.
//
// ?seed=N fixes the match. ?time=N shortens the clock. ?kickoff=away gives
// Tim Durian the opening kick. ?shot=start|play|goal|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, HUMAN_NUMBER, MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createWorld, EVENT_GOAL, EVENT_OVER, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, humanPlayer } from './world.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const timeParam = Number.parseInt(params.get('time') ?? '', 10);
const matchSeconds = Number.isInteger(timeParam) && timeParam > 0 ? timeParam : MATCH_SECONDS;
const kickoff = params.get('kickoff') === 'away' ? 'away' : 'home';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), { time: matchSeconds, kickoff });
const renderer = createRenderer(canvas);
const humanIndex = world.state.players.findIndex((p) => p.team === 'home' && p.number === HUMAN_NUMBER);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this
    // visit only.
  }
}

/** The debug handle the play-test reads: screen, score, clock and ball. */
function exposeDebug() {
  window.__sawah = {
    get screen() { return world.state.screen; },
    get result() { return world.state.result; },
    get timeLeft() { return world.state.timeLeft; },
    get score() { return { home: world.state.score.home, away: world.state.score.away }; },
    get ball() {
      const b = world.state.ball;
      return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, owner: b.owner };
    },
    get human() {
      const h = humanPlayer(world.state);
      return { x: h.x, y: h.y, stamina: h.stamina };
    },
    get players() {
      return world.state.players.map((p) => ({ team: p.team, number: p.number, x: p.x, y: p.y, role: p.role }));
    },
  };
}

function runShot(name) {
  exposeDebug();
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), humanIndex);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let charging = false;
  let chargeStart = 0;
  exposeDebug();

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    world.state.screen = SCREEN_PLAY;
    accumulator = 0;
    charging = false;
    screen = SCREEN_PLAY;
    announce('Pertandingan dimulai. Tim Sawah melawan Tim Durian.');
  }

  function finishMatch() {
    const s = world.state.score;
    const result = world.state.result;
    const label = `Tim Sawah ${s.home} - ${s.away} Tim Durian`;
    if (result === 'win') saveBest(label);
    best = readBest();
    announce(result === 'win' ? `Menang! ${label}` : result === 'lose' ? `Kalah. ${label}` : `Seri. ${label}`);
  }

  const input = createInput(canvas, (action, phase) => {
    if (action === ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startMatch();
      return;
    }
    if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Jeda.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Lanjut.');
      }
      return;
    }
    if (action === ACTION_SHOOT) {
      if (phase === 'down') {
        if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
          startMatch();
          return;
        }
        if (screen === SCREEN_PLAY) {
          charging = true;
          chargeStart = performance.now();
        }
      } else if (phase === 'up' && charging) {
        charging = false;
        if (screen === SCREEN_PLAY) {
          const charge = Math.min(1, (performance.now() - chargeStart) / 800);
          world.state.charge = 0;
          // humanKick lives in world.js; call it through the world handle.
          world.kickHuman(charge);
        }
      }
    }
  });

  // A click on the title or full-time screen starts the match; during play
  // it passes the ball toward the cursor.
  function pollClick() {
    const click = input.takeClick();
    if (click === null) return;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startMatch();
      return;
    }
    if (screen === SCREEN_PLAY) world.clickHuman(click.x, click.y);
  }

  function frame(now) {
    const delta = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    pollClick();
    if (screen === SCREEN_PLAY) {
      world.state.charge = charging ? Math.min(1, (performance.now() - chargeStart) / 800) : 0;
      accumulator += delta;
      while (accumulator >= STEP) {
        const events = world.step(STEP, input.held);
        accumulator -= STEP;
        if (events & EVENT_GOAL) {
          const s = world.state.score;
          announce(`Gol! Tim Sawah ${s.home}, Tim Durian ${s.away}.`);
        }
        if (events & EVENT_OVER) {
          screen = SCREEN_OVER;
          finishMatch();
          break;
        }
      }
    }
    renderer.draw(world.state, screen, best, humanIndex);
    requestAnimationFrame(frame);
  }

  announce('Sawah Cup. Tekan spasi atau klik untuk kick-off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
