// DERBY SENJA — unit tests for the pure game logic (world.js + shots.js).
// Run: node --test tests/world.test.mjs  (Node 22, standard library only)
// The world has no drawing and no browser in it, so every rule is tested
// here: kickoff, goals and resets, the clock ending the match, shooting
// and passing, stamina, tackles, keeper saves, and determinism.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP } from '../game/src/config.js';
import {
  createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_SAVE,
} from '../game/src/world.js';
import { stageShot } from '../game/src/shots.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from '../game/src/render.js';

const NO_INPUT = { x: 0, y: 0, sprint: false, shoot: false, pass: false, click: null };

function freshWorld(seed = 7) {
  return createWorld(createRandom(seed));
}

function playToStart(world) {
  // Step past the kickoff pause into live play.
  for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, NO_INPUT, null);
  assert.equal(world.state.phase, 'play');
}

function snapshot(world) {
  const s = world.state;
  return JSON.stringify({
    time: s.time,
    phase: s.phase,
    scoreHome: s.scoreHome,
    scoreAway: s.scoreAway,
    ball: { x: s.ball.x, y: s.ball.y, z: s.ball.z, vx: s.ball.vx, vy: s.ball.vy, owner: s.ball.owner ? s.ball.owner.num + s.ball.owner.team : null },
    players: s.players.map((p) => [p.x, p.y, p.vx, p.vy, p.stamina]),
    log: s.log,
  });
}

test('a fresh world starts at kickoff, 0-0, ten players, home forward on the ball', () => {
  const world = freshWorld();
  const s = world.state;
  assert.equal(s.phase, 'kickoff');
  assert.equal(s.scoreHome, 0);
  assert.equal(s.scoreAway, 0);
  assert.equal(s.players.length, 10);
  assert.equal(s.ball.owner.role, 'FW');
  assert.equal(s.ball.owner.team, 'home');
  assert.equal(s.time, 0);
  assert.equal(s.over, null);
});

test('the kickoff pause ends and the match goes live', () => {
  const world = freshWorld();
  playToStart(world);
});

test('a ball crossing the right line inside the mouth scores for Senja', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  s.ball.owner = null;
  // Near the post, away from the keeper: a clean finish.
  s.ball.x = PITCH.x + PITCH.w - 30;
  s.ball.y = PITCH.y + PITCH.h / 2 + 60;
  s.ball.vx = 600;
  s.ball.vy = 0;
  let events = 0;
  for (let i = 0; i < 30 && !(events & EVENT_GOAL); i += 1) {
    events |= world.step(STEP, NO_INPUT, null);
  }
  assert.ok(events & EVENT_GOAL);
  assert.equal(s.scoreHome, 1);
  assert.equal(s.phase, 'goal');
  assert.ok(s.goalScorer);
  assert.equal(s.goalScorer.team, 'home');
  assert.match(s.log[s.log.length - 1], /GOOOL/);
});

test('after the goal freeze the conceding team kicks off', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  s.ball.owner = null;
  s.ball.x = PITCH.x + PITCH.w - 30;
  s.ball.y = PITCH.y + PITCH.h / 2 + 60;
  s.ball.vx = 600;
  let scored = false;
  for (let i = 0; i < 30; i += 1) {
    const events = world.step(STEP, NO_INPUT, null);
    if (events & EVENT_GOAL) scored = true;
  }
  assert.ok(scored);
  // Step through the celebration until the restart is set up.
  for (let i = 0; i < 400 && s.phase !== 'kickoff'; i += 1) world.step(STEP, NO_INPUT, null);
  assert.equal(s.phase, 'kickoff');
  assert.equal(s.ball.owner.team, 'away');
  assert.equal(s.ball.owner.role, 'FW');
  for (let i = 0; i < 2 / STEP; i += 1) world.step(STEP, NO_INPUT, null);
  assert.equal(s.phase, 'play');
});

test('a ball over the bar sails back instead of scoring', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  s.ball.owner = null;
  s.ball.x = PITCH.x + PITCH.w - 4;
  s.ball.y = PITCH.y + PITCH.h / 2;
  s.ball.z = GOAL.bar + 10;
  s.ball.vx = 500;
  const events = world.step(STEP, NO_INPUT, null);
  assert.equal(events & EVENT_GOAL, 0);
  assert.equal(s.scoreHome, 0);
});

test('the clock ends the match at 90 minutes', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  s.time = MATCH_SECONDS - 0.05;
  let events = 0;
  for (let i = 0; i < 30 && !(events & EVENT_OVER); i += 1) {
    events |= world.step(STEP, NO_INPUT, null);
  }
  assert.ok(events & EVENT_OVER);
  assert.equal(s.phase, 'over');
  assert.ok(['win', 'draw', 'lose'].includes(s.over));
  assert.match(s.log[s.log.length - 1], /Full time/);
});

test('the same seed plays the same match, step for step', () => {
  const a = freshWorld(7);
  const b = freshWorld(7);
  for (let i = 0; i < 600; i += 1) {
    a.step(STEP, null, null);
    b.step(STEP, null, null);
  }
  assert.equal(snapshot(a), snapshot(b));
  const c = freshWorld(8);
  for (let i = 0; i < 600; i += 1) c.step(STEP, null, null);
  assert.notEqual(snapshot(a), snapshot(c));
});

test('SPACE shoots: the ball leaves the forward toward the far goal', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  const fw = s.players.find((p) => p.team === 'home' && p.role === 'FW');
  s.ball.owner = fw;
  s.controlled = fw;
  const events = world.step(STEP, { ...NO_INPUT, shoot: true }, null);
  assert.ok(events & EVENT_KICK);
  assert.equal(s.ball.owner, null);
  assert.ok(s.ball.vx > 300, `ball vx ${s.ball.vx}`);
  assert.ok(s.ball.z > 0, 'a shot rises');
  assert.equal(s.shots, 1);
});

test('X passes to a teammate and the pass is counted', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  const fw = s.players.find((p) => p.team === 'home' && p.role === 'FW');
  s.ball.owner = fw;
  s.controlled = fw;
  const events = world.step(STEP, { ...NO_INPUT, pass: true }, null);
  assert.ok(events & EVENT_PASS);
  assert.equal(s.ball.owner, null);
  assert.equal(s.passes, 1);
});

test('sprinting drains stamina and resting restores it', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  const mf = s.players.find((p) => p.team === 'home' && p.role === 'MF');
  s.ball.owner = mf;
  s.controlled = mf;
  // Force the controlled player's plan to refresh this step.
  mf.thinkT = 0;
  const start = mf.stamina;
  world.step(STEP, { ...NO_INPUT, x: 1, sprint: true }, null);
  assert.ok(mf.stamina < start, `stamina ${start} -> ${mf.stamina}`);
  mf.stamina = 50;
  mf.thinkT = 0;
  world.step(STEP, NO_INPUT, null);
  assert.ok(mf.stamina > 50, `stamina 50 -> ${mf.stamina}`);
});

test('a tackle builds pressure on the carrier while an opponent leans on him', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  const fw = s.players.find((p) => p.team === 'home' && p.role === 'FW');
  const opp = s.players.find((p) => p.team === 'away' && p.role === 'DF');
  s.ball.owner = fw;
  opp.x = fw.x + 10;
  opp.y = fw.y;
  for (let i = 0; i < 30; i += 1) {
    world.step(STEP, NO_INPUT, null);
    if (s.ball.owner !== fw) break;
  }
  assert.ok(s.ball.pressT > 0 || s.ball.owner !== fw, 'pressure builds or the ball pops loose');
});

test('the keeper parries a fast shot on his goal', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  const gk = s.players.find((p) => p.team === 'home' && p.role === 'GK');
  s.ball.owner = null;
  s.ball.x = gk.x + 60;
  s.ball.y = gk.y;
  s.ball.vx = -500;
  s.ball.vy = 0;
  let saved = false;
  for (let i = 0; i < 60; i += 1) {
    const events = world.step(STEP, NO_INPUT, null);
    if (events & EVENT_SAVE) saved = true;
    if (s.phase === 'goal') break;
  }
  assert.ok(saved || s.saves > 0, 'the keeper got a glove to it');
});

test('control follows the ball: the nearest outfield player takes over', () => {
  const world = freshWorld();
  playToStart(world);
  const s = world.state;
  s.ball.owner = null;
  s.ball.x = PITCH.x + 200;
  s.ball.y = PITCH.y + 100;
  s.ball.vx = 0;
  s.ball.vy = 0;
  for (let i = 0; i < 600; i += 1) {
    world.step(STEP, null, null);
    if (s.ball.owner) break;
  }
  assert.ok(s.ball.owner, 'somebody collects the loose ball');
});

test('shots stage real scenes: play is live, goal celebrates, fulltime ends', () => {
  const world = freshWorld(7);
  const play = stageShot('play', world);
  assert.equal(play.screen, SCREEN_PLAY);
  // 45 seconds in, the match is live (or pausing between a goal and the restart).
  assert.ok(['play', 'goal', 'kickoff'].includes(world.state.phase));
  assert.ok(world.state.time > 0);
  const goal = stageShot('goal', world);
  assert.equal(goal.screen, SCREEN_PLAY);
  assert.equal(world.state.phase, 'goal');
  assert.ok(world.state.goalScorer, 'a goal happened on autopilot');
  const end = stageShot('fulltime', world);
  assert.equal(end.screen, SCREEN_OVER);
  assert.equal(world.state.phase, 'over');
  const kickoff = stageShot('kickoff', world);
  assert.equal(kickoff.screen, SCREEN_TITLE);
});

test('the world accepts the createRandom object and a bare function', () => {
  const byObject = createWorld(createRandom(7));
  const byFunction = createWorld(createRandom(7).next);
  assert.equal(byObject.state.players.length, 10);
  assert.equal(byFunction.state.players.length, 10);
});
