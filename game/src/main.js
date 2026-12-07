// DERBY SENJA — boot and the one loop: input is read every frame, the
// world advances in fixed 1/120 s steps (several in a slow frame, none
// in a fast one), and the renderer paints what is there. The game moves
// between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with
// &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_OVER, EVENT_SAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readWins() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveWins(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the win count then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let wins = readWins();
  let accumulator = 0;
  let last = performance.now();

  // The play-test's handle: the live state, the screen, and the world,
  // so a headless check can steer the players and read what happened.
  const game = {
    state: world.state,
    get screen() { return screen; },
    get wins() { return wins; },
    world,
  };
  window.__game = game;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(false);
    announce('Derby Senja is under way. You are Senja FC, in amber.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(true);
    if (world.state.over === 'win') {
      wins += 1;
      saveWins(wins);
    }
    announce(world.state.over === 'win'
      ? `Full time. Senja FC ${world.state.scoreHome}, Kancil FC ${world.state.scoreAway}. Senja take the derby!`
      : `Full time. Senja FC ${world.state.scoreHome}, Kancil FC ${world.state.scoreAway}.`);
  }

  function handleActions(actions, click) {
    if (click && screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (click && screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.muted);
      announce(audio.muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  // One click per frame, shared by the screens and the match: the
  // screens take it first (kick off / play again), the match second.
  let pendingClick = null;

  function homeInput() {
    const mv = input.move();
    const click = pendingClick;
    pendingClick = null;
    const controlled = world.state.controlled;
    const owns = world.state.ball.owner === controlled;
    let shoot = input.takeShoot();
    let pass = input.takePass();
    if (click && controlled && screen === SCREEN_PLAY) {
      if (owns) {
        // Clicking deep in the attacking third shoots; anywhere else passes.
        if (click.x > 900) shoot = true;
        else pass = true;
      } else {
        // No ball: the click is a waypoint, so the mouse alone can play.
        controlled.waypoint = { x: click.x, y: click.y };
      }
    }
    return {
      x: mv.x,
      y: mv.y,
      sprint: mv.sprint,
      shoot,
      pass,
      click,
    };
  }

  function stepOnce() {
    if (screen === SCREEN_TITLE) {
      // The title plays a live match behind it: both sides on autopilot.
      const events = world.step(STEP, null, null);
      if (events & EVENT_OVER) world.reset();
      return;
    }
    const inputNow = homeInput();
    const events = world.step(STEP, inputNow, null);
    if (events & EVENT_GOAL) {
      audio.cheer();
      announce(world.state.log[world.state.log.length - 1]);
    }
    if (events & EVENT_SAVE) audio.kick();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const click = input.takeClick();
    handleActions(actions, click);
    if (screen === SCREEN_PLAY) pendingClick = click;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepOnce();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, wins);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Derby Senja. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
