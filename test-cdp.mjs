// Live play-test for Sawah Cup over Chrome DevTools Protocol (Node 22+
// built-in WebSocket, no dependencies). It:
//  1. opens the game in headless Chrome,
//  2. records console errors/warnings, exceptions and every request,
//  3. plays with the KEYBOARD only, steered by reading window.__sawah, until
//     Tim Sawah leads and the clock runs out — the WIN path,
//  4. reloads with a short clock and an away kickoff and stands still until
//     full-time — the LOSE path (retries seeds until Tim Durian wins),
//  5. plays with the MOUSE only (click to start, click to pass) until a pass
//     is made, proving mouse controls work,
//  6. reloads each ?shot= scene, waits for window.__shotReady and saves the
//     entry screenshots as JPEGs into screenshots/.
// Usage: node test-cdp.mjs   (expects the game on http://localhost:8903 and
// chrome-headless-shell at CHROME below)
import { spawn } from 'node:child_process';
import { statSync, writeFileSync } from 'node:fs';

const CHROME = '/home/hatch/workspace/makefun/flight-game-20261126-dev/chrome-headless-shell-linux64/chrome-headless-shell';
const GAME = 'http://localhost:8903/';
const PORT = 9337;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('node', ['serve.ts', '--port', '8903'], { cwd: '/home/hatch/workspace/makefun/soccer-game-20261207-dev', stdio: 'ignore' });
const chrome = spawn(CHROME, [
  '--headless', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/chrome-sawah-profile',
  '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const data = await res.json();
      return data.webSocketDebuggerUrl;
    } catch {
      await sleep(250);
    }
  }
  throw new Error('chrome devtools did not come up');
}

async function main() {
  const wsUrl = await getWsUrl();
  const browserWs = new WebSocket(wsUrl);
  await new Promise((res, rej) => { browserWs.onopen = res; browserWs.onerror = rej; });

  let nextId = 1;
  const pending = new Map();
  const consoleProblems = [];
  const exceptions = [];
  const requests = [];
  browserWs.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id !== undefined && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
      return;
    }
    if (data.method === 'Target.receivedMessageFromTarget') {
      const inner = JSON.parse(data.params.message);
      if (inner.id !== undefined && pending.has(inner.id)) {
        pending.get(inner.id)(inner);
        pending.delete(inner.id);
      }
      handleEvent(inner);
      return;
    }
    handleEvent(data);
  };
  function handleEvent(data) {
    if (!data.method) return;
    if (data.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(data.params.type)) {
      consoleProblems.push(`${data.params.type}: ${data.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
    if (data.method === 'Runtime.exceptionThrown') {
      exceptions.push(data.params.exceptionDetails.text + ' ' + (data.params.exceptionDetails.exception?.description ?? ''));
    }
    if (data.method === 'Network.requestWillBeSent') requests.push(data.params.request.url);
  }
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      browserWs.send(JSON.stringify({ id, method, params }));
    });
  }

  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, (data) => {
        if (data.error) reject(new Error(`${method}: ${JSON.stringify(data.error)}`));
        else resolve(data.result);
      });
      browserWs.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Log.enable');

  async function evalJs(expression) {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  async function key(type, code, keyName) {
    await cdp('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: 0 });
  }
  async function tap(code, keyName) {
    await key('keyDown', code, keyName);
    await sleep(60);
    await key('keyUp', code, keyName);
  }
  async function clickAt(x, y) {
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(350);
  }
  async function shot(name) {
    const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(name, Buffer.from(r.data, 'base64'));
    console.log('saved', name, statSync(name).size, 'bytes');
  }
  async function sawah() {
    return evalJs('window.__sawah ? {screen: window.__sawah.screen, result: window.__sawah.result, timeLeft: window.__sawah.timeLeft, score: window.__sawah.score, ball: window.__sawah.ball, human: window.__sawah.human, players: window.__sawah.players} : null');
  }
  function humanIndexOf(s) {
    return s.players.findIndex((p) => p.team === 'home' && p.number === 10);
  }

  // Held movement keys, kept in sync with what the game thinks is pressed.
  const heldKeys = new Set();
  async function setMove(want) {
    // want: {up, down, left, right} booleans.
    const map = { up: ['KeyW', 'w'], down: ['KeyS', 's'], left: ['KeyA', 'a'], right: ['KeyD', 'd'] };
    for (const [dir, [code, keyName]] of Object.entries(map)) {
      if (want[dir] && !heldKeys.has(code)) {
        heldKeys.add(code);
        await key('keyDown', code, keyName);
      } else if (!want[dir] && heldKeys.has(code)) {
        heldKeys.delete(code);
        await key('keyUp', code, keyName);
      }
    }
  }
  async function releaseAll() {
    await setMove({ up: false, down: false, left: false, right: false });
  }
  async function shootCharged() {
    await key('keyDown', 'Space', ' ');
    await sleep(750);
    await key('keyUp', 'Space', ' ');
  }

  // Steer the human toward (tx, ty) for one tick; returns the distance.
  async function steerToward(s, tx, ty) {
    const dx = tx - s.human.x;
    const dy = ty - s.human.y;
    await setMove({ up: dy < -14, down: dy > 14, left: dx < -14, right: dx > 14 });
    return Math.hypot(dx, dy);
  }

  // ---- 1. Title screen ----
  await cdp('Page.navigate', { url: GAME + '?time=45&seed=3' });
  await sleep(1500);
  let s = await sawah();
  console.log('title state:', JSON.stringify(s && { screen: s.screen, score: s.score, timeLeft: s.timeLeft }));
  if (!s || s.screen !== 'title') throw new Error('expected title screen');

  // ---- 2. Keyboard WIN path: chase the ball, shoot in range, then defend ----
  await tap('Space', ' ');
  await sleep(600);
  s = await sawah();
  console.log('after kickoff:', JSON.stringify({ screen: s.screen, timeLeft: s.timeLeft }));
  let win = null;
  const winStarted = Date.now();
  let lastShotAt = 0;
  while (Date.now() - winStarted < 70000) {
    s = await sawah();
    if (!s || s.screen === 'over') break;
    if (s.screen !== 'play') { await sleep(200); continue; }
    const humanIdx = humanIndexOf(s);
    const haveBall = s.ball.owner === humanIdx;
    const distGoal = Math.hypot(1210 - s.human.x, 360 - s.human.y);
    if (haveBall && distGoal < 240 && Date.now() - lastShotAt > 1500) {
      await releaseAll();
      await shootCharged();
      lastShotAt = Date.now();
      await sleep(300);
      s = await sawah();
      console.log('shot taken, score now:', JSON.stringify(s.score), 'timeLeft:', Math.round(s.timeLeft));
      continue;
    }
    if (haveBall) {
      await steerToward(s, 1210, 360);
    } else if (s.ball.owner !== null && s.players[s.ball.owner] && s.players[s.ball.owner].team === 'away') {
      // Press the red carrier to win it back / waste their time.
      const carrier = s.players[s.ball.owner];
      await steerToward(s, carrier.x, carrier.y);
    } else if (s.ball.owner !== null) {
      // A team-mate has it: hold a supporting spot upfield.
      await steerToward(s, 950, 360);
    } else {
      await steerToward(s, s.ball.x, s.ball.y);
    }
    await sleep(110);
  }
  await releaseAll();
  win = await sawah();
  console.log('WIN PATH final:', JSON.stringify(win && { screen: win.screen, result: win.result, score: win.score }));

  // ---- 3. Lose path: short clock, away kickoff, stand still ----
  let lose = null;
  let loseSeed = 11;
  for (const seed of [11, 12, 13, 14]) {
    await cdp('Page.navigate', { url: `${GAME}?time=20&kickoff=away&seed=${seed}` });
    await sleep(1200);
    await tap('Space', ' ');
    const loseStarted = Date.now();
    let cur = null;
    while (Date.now() - loseStarted < 40000) {
      cur = await sawah();
      if (cur && cur.screen === 'over') break;
      await sleep(300);
    }
    lose = cur;
    loseSeed = seed;
    console.log(`LOSE PATH seed ${seed}:`, JSON.stringify(lose && { screen: lose.screen, result: lose.result, score: lose.score }));
    if (lose && lose.screen === 'over' && lose.result === 'lose') break;
  }

  // ---- 4. Mouse path: click to start, then click to pass ----
  await cdp('Page.navigate', { url: GAME + '?time=45&seed=5' });
  await sleep(1200);
  await clickAt(640, 360); // click to kick off
  await sleep(800);
  let mouseState = await sawah();
  console.log('mouse start:', JSON.stringify(mouseState && { screen: mouseState.screen }));
  // Chase the ball with the keyboard briefly so the human takes it, then
  // click upfield: a pass means the ball leaves the human toward the click.
  const mouseStarted = Date.now();
  let mousePass = false;
  while (Date.now() - mouseStarted < 30000) {
    mouseState = await sawah();
    if (!mouseState || mouseState.screen !== 'play') break;
    const humanIdx = humanIndexOf(mouseState);
    if (mouseState.ball.owner === humanIdx) {
      await releaseAll();
      await clickAt(1000, 300);
      await sleep(400);
      const after = await sawah();
      mousePass = after.ball.owner !== humanIdx;
      console.log('mouse pass made:', mousePass, 'ball owner now:', after.ball.owner);
      break;
    }
    await steerToward(mouseState, mouseState.ball.x, mouseState.ball.y);
    await sleep(110);
  }
  await releaseAll();
  console.log('MOUSE PATH pass:', mousePass);

  // ---- 5. Official staged screenshots ----
  const scenes = [
    ['1-start.jpg', '?shot=start&seed=7'],
    ['2-play.jpg', '?shot=play&seed=7'],
    ['3-goal.jpg', '?shot=goal&seed=7'],
    ['4-end.jpg', '?shot=end&seed=7'],
  ];
  for (const [name, query] of scenes) {
    await cdp('Page.navigate', { url: GAME + query });
    let ready = false;
    for (let i = 0; i < 60; i += 1) {
      await sleep(250);
      if (await evalJs('window.__shotReady === true')) { ready = true; break; }
    }
    console.log(name, 'ready:', ready);
    await shot(`screenshots/${name}`);
  }

  console.log('--- console problems:', consoleProblems.length, consoleProblems);
  console.log('--- exceptions:', exceptions.length, exceptions);
  const external = requests.filter((url) => !url.startsWith('http://localhost:8903') && url !== 'about:blank');
  console.log('--- total requests:', requests.length, 'external:', external.length, external);
  console.log('--- all requests:', JSON.stringify(requests));
  chrome.kill();
  server.kill();
  const failed = consoleProblems.length > 0 || exceptions.length > 0 || external.length > 0
    || !win || win.screen !== 'over' || win.result !== 'win'
    || !lose || lose.screen !== 'over' || lose.result !== 'lose'
    || !mousePass;
  if (failed) {
    console.error('BROWSER TEST: FAIL (win seed 3, lose seed ' + loseSeed + ')');
    process.exit(1);
  }
  console.log('BROWSER TEST: PASS');
  process.exit(0);
}

main().catch((err) => { console.error('TEST FAILED:', err); try { chrome.kill(); } catch {} try { server.kill(); } catch {} process.exit(1); });
