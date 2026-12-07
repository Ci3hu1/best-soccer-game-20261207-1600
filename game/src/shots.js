// DERBY SENJA — deterministic setups for the entry's screenshots. Each
// shot plays the real rules forward from a fresh world for a fixed
// number of steps, with both sides on autopilot (the world's own AI),
// so the frame is what a real match looks like and the same seed
// always gives the same frame. No shot is posed by hand.
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const KICKOFF_SECONDS = 6;
const PLAY_SECONDS = 45;
const GOAL_LIMIT_SECONDS = 400;
const FULLTIME_SECONDS = 400;

/**
 * Set `world` to the named scene (kickoff, play, goal or fulltime; any
 * other name is kickoff) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'kickoff') {
    // A few seconds in: the ball is live, both teams in shape.
    for (let i = 0; i < KICKOFF_SECONDS / STEP; i += 1) {
      world.step(STEP, null, null);
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, null, null);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play until somebody scores, then hold the celebration frame.
    for (let i = 0; i < GOAL_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, null, null);
      if (events & EVENT_GOAL) {
        for (let j = 0; j < 0.7 / STEP; j += 1) world.step(STEP, null, null);
        break;
      }
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY };
  }
  // fulltime: play to the whistle and hold the end screen.
  for (let i = 0; i < FULLTIME_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, null, null);
    if (events & EVENT_OVER) break;
  }
  return { screen: state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY };
}
