// DERBY SENJA — headless play-test + screenshot taker. Drives the cached
// Chromium over CDP with Node's built-in WebSocket (no dependencies).
// Usage: node tests/playtest.mjs [--shots-only]
// Checks: page loads with no console errors and no network request outside
// localhost; the title shows, ENTER launches, D moves the controlled
// player, SPACE shoots, a placed ball scores, the clock ends the match;
// then takes 4 screenshots (play, kickoff, goal, fulltime) into
// screenshots/ as JPEGs at 1280x800.
// Exit code 0 only when every check passes and every screenshot is written.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = join(here, '..');
const shotsOnly = process.argv.includes('--shots-only');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 9225;
const BASE = 'http://localhost:8081';

const failures = [];
const notes = [];
function check(name, ok, detail = '') {
  if (ok) notes.push(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
  else failures.push(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  return false;
}

// --- static server (serve.ts) ------------------------------------------------
const server = spawn('node', ['serve.ts', '--port', '8081'], { cwd: repo, stdio: 'ignore' });
if (!(await waitFor(`${BASE}/index.html`))) {
  console.error('static server did not come up');
  server.kill();
  process.exit(1);
}

// --- chromium ----------------------------------------------------------------
rmSync('/tmp/derby-senja-chrome-profile', { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  `--remote-debugging-port=${PORT}`,
  '--window-size=1280,800',
  '--user-data-dir=/tmp/derby-senja-chrome-profile',
  'about:blank',
], { stdio: 'ignore' });
if (!(await waitFor(`http://localhost:${PORT}/json/version`))) {
  console.error('chromium did not come up');
  server.kill();
  chrome.kill();
  process.exit(1);
}

const targets = await (await fetch(`http://localhost:${PORT}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

let nextId = 1;
const pending = new Map();
const consoleErrors = [];
const networkUrls = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(`exception: ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description ?? ''}`);
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  } else if (msg.method === 'Network.requestWillBeSent') {
    networkUrls.push(msg.params.request.url);
  }
};
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(res.exceptionDetails)}`);
  return res.result.value;
}
async function keyDown(code, keyName, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
async function keyUp(code, keyName, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
async function tapKey(code, keyName, vk) {
  await keyDown(code, keyName, vk);
  await keyUp(code, keyName, vk);
}
async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(1500);
}
async function waitShotReady(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (await evaluate(`window.__shotReady === true`)) return true;
    } catch { /* page still loading */ }
    await sleep(200);
  }
  return false;
}
async function screenshot(path) {
  const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync(path, Buffer.from(res.data, 'base64'));
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

const shotsDir = join(repo, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));

try {
  if (!shotsOnly) {
    await navigate(`${BASE}/index.html?seed=7`);
    check('page loads, game handle exists', await evaluate(`typeof window.__game === 'object' && window.__game !== null`));
    check('title screen shown', await evaluate(`window.__game.screen === 0`));
    check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
    check('no network requests outside localhost', networkUrls.every((u) => u.startsWith('http://localhost:8081') || u.startsWith('data:') || u === 'about:blank'), networkUrls.filter((u) => !u.startsWith('http://localhost:8081')).join(', '));

    // ENTER launches the match. Headless Chrome takes a moment to bring
    // the audio context up on the first whistle, so wait it out.
    await tapKey('Enter', 'Enter', 13);
    await sleep(1200);
    check('ENTER starts the match', await evaluate(`window.__game.screen === 1`));

    // Hold D: the controlled player runs right. Pin the ball to them
    // first so control cannot switch to another player mid-hold.
    await evaluate(`(() => { const g = window.__game; g.state.ball.owner = g.state.controlled; g.state.ball.z = 0; })()`);
    const who0 = await evaluate(`window.__game.state.controlled.role + '#' + window.__game.state.controlled.num`);
    const x0 = await evaluate(`window.__game.state.controlled.x`);
    await keyDown('KeyD', 'd', 68);
    await sleep(1000);
    await keyUp('KeyD', 'd', 68);
    const x1 = await evaluate(`(() => { const s = window.__game.state; const p = s.players.find(p => (p.role + '#' + p.num) === '${who0}'); return p.x; })()`);
    check('D moves the controlled player right', x1 > x0 + 30, `x ${x0} -> ${x1}`);

    // Give the controlled player the ball, then SPACE shoots.
    await evaluate(`(() => { const g = window.__game; g.state.ball.owner = g.state.controlled; g.state.ball.z = 0; })()`);
    await sleep(100);
    const shotsBefore = await evaluate(`window.__game.state.shots`);
    await tapKey('Space', ' ', 32);
    await sleep(300);
    const shotsAfter = await evaluate(`window.__game.state.shots`);
    check('SPACE shoots (shot counted, ball loose)', shotsAfter > shotsBefore && await evaluate(`window.__game.state.ball.owner === null`), `shots ${shotsBefore} -> ${shotsAfter}`);

    // A placed ball scores: park the away keeper in the corner, then put
    // the ball on the line, moving into the right goal.
    await evaluate(`(() => { const s = window.__game.state; const gk = s.players.find(p => p.team === 'away' && p.role === 'GK'); gk.x = 1150; gk.y = 150; s.ball.owner = null; s.ball.x = 1180; s.ball.y = 402 + 60; s.ball.vx = 600; s.ball.vy = 0; s.ball.z = 0; })()`);
    await sleep(800);
    check('a placed ball scores for Senja', await evaluate(`window.__game.state.scoreHome >= 1 && window.__game.state.phase === 'goal'`));

    // The clock ends the match: wind it to the last seconds, with the
    // ball parked at the centre spot so it cannot score again first.
    await evaluate(`(() => { const s = window.__game.state; s.time = 119.5; s.phase = 'play'; s.ball.owner = null; s.ball.x = 640; s.ball.y = 402; s.ball.vx = 0; s.ball.vy = 0; s.ball.z = 0; })()`);
    await sleep(2000);
    check('the clock ends the match at full time', await evaluate(`window.__game.screen === 3 && window.__game.state.phase === 'over'`));

    // ENTER restarts from full time.
    await tapKey('Enter', 'Enter', 13);
    await sleep(1200);
    check('ENTER restarts after full time', await evaluate(`window.__game.screen === 1 && window.__game.state.scoreHome === 0`));
    check('still no console errors after play', consoleErrors.length === 0, consoleErrors.join(' | '));
  }

  // Screenshots: one per shots.json entry, real renders of the game.
  for (const shot of shots) {
    await navigate(`${BASE}/index.html${shot.query}`);
    const ready = await waitShotReady();
    check(`shot ${shot.name} staged (__shotReady)`, ready);
    const path = join(shotsDir, shot.name);
    await screenshot(path);
    const size = statSync(path).size;
    check(`screenshot ${shot.name} written (<=256 KiB)`, size <= 262144 && size > 10000, `${size} bytes`);
  }
} catch (err) {
  failures.push(`FAIL exception: ${err.message}`);
} finally {
  ws.close();
  chrome.kill();
  server.kill();
}

for (const n of notes) console.log(n);
for (const f of failures) console.log(f);
console.log(failures.length === 0 ? 'ALL CHECKS PASSED' : `${failures.length} CHECK(S) FAILED`);
process.exit(failures.length === 0 ? 0 : 1);
