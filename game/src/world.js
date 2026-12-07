// DERBY SENJA — the match, as pure rules: no drawing, no browser, no
// sound. Players, ball, goals, the clock, stamina, tackles, the AI that
// plays both sides, and the events the loop and the renderer react to.
// Everything random comes from the seeded source, so the same seed
// always plays the same match: the screenshots are reproducible.
import {
  BALL, COMMENTARY, FORMATION, GOAL, GOAL_FREEZE, HEROES, KICKOFF_PAUSE,
  MATCH_MINUTES, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_PASS = 16;
export const EVENT_TACKLE = 32;

const HOME = 'home';
const AWAY = 'away';
const NO_MOVE = { x: 0, y: 0, sprint: false };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The minute the scoreboard shows: a 2-minute match reads as 90. */
export function matchMinute(time) {
  return Math.min(MATCH_MINUTES, Math.floor((time / MATCH_SECONDS) * MATCH_MINUTES) + 1);
}

export function createWorld(random) {
  const rng = typeof random === 'function'
    ? { next: random, range: (a, b) => a + random() * (b - a), pick: (l) => l[Math.floor(random() * l.length)] }
    : random;

  const state = {
    time: 0,
    phase: 'kickoff',
    phaseT: 0,
    scoreHome: 0,
    scoreAway: 0,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null, pressT: 0 },
    players: [],
    controlled: null,
    controlCooldown: 0,
    goalScorer: null,
    log: [],
    confetti: [],
    shake: 0,
    over: null,
    shots: 0,
    passes: 0,
    saves: 0,
  };

  function anchorFor(team, slot) {
    const f = FORMATION[slot];
    const attack = TEAMS[team].attack;
    const fx = attack === 1 ? f.x : 1 - f.x;
    return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.y * PITCH.h };
  }

  function makePlayer(team, slot) {
    const a = anchorFor(team, slot);
    return {
      team, slot, role: FORMATION[slot].role, num: slot + 1,
      x: a.x, y: a.y, vx: 0, vy: 0,
      anchorX: a.x, anchorY: a.y,
      stamina: PLAYER.staminaMax,
      faceX: TEAMS[team].attack, faceY: 0,
      intent: { x: 0, y: 0, sprint: false },
      plan: null,
      holdT: 0,
      thinkT: slot * 0.03,
      waypoint: null,
    };
  }

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer(HOME, i));
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer(AWAY, i));
    const b = state.ball;
    b.x = PITCH.x + PITCH.w / 2;
    b.y = PITCH.y + PITCH.h / 2;
    b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    b.owner = null; b.lastTouch = kickoffTeam; b.pressT = 0;
    // The team that conceded kicks off from the centre spot: their
    // forward stands beside the ball, not already in shooting range.
    const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    fw.x = b.x - TEAMS[kickoffTeam].attack * (PLAYER.radius + BALL.dribbleGap + 6);
    fw.y = b.y;
    fw.vx = 0; fw.vy = 0;
    b.owner = fw;
    fw.holdT = 0.6;
    state.controlled = state.players.find((p) => p.team === HOME && p.role === 'MF');
    state.controlCooldown = 0;
    state.confetti = [];
    state.shake = 0;
  }

  function reset() {
    state.time = 0;
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.goalScorer = null;
    state.log = [COMMENTARY.kickoff];
    state.over = null;
    state.shots = 0;
    state.passes = 0;
    state.saves = 0;
    resetPositions(HOME);
  }

  function goalCenterX(team) {
    // The goal `team` defends: home defends left, away defends right.
    return team === HOME ? PITCH.x : PITCH.x + PITCH.w;
  }
  function attackGoalX(team) {
    return team === HOME ? PITCH.x + PITCH.w : PITCH.x;
  }
  function goalCenterY() {
    return PITCH.y + PITCH.h / 2;
  }

  function say(line) {
    state.log.push(line);
    if (state.log.length > 5) state.log.shift();
  }

  function spawnConfetti(gx, gy) {
    const colors = ['#f5a623', '#17b6a4', '#ffffff', '#ff5d8f', '#ffd94d'];
    for (let i = 0; i < 70; i += 1) {
      state.confetti.push({
        x: gx + rng.range(-30, 30),
        y: gy + rng.range(-70, 70),
        vx: rng.range(-90, 90),
        vy: rng.range(-140, -20),
        color: rng.pick(colors),
        life: rng.range(0.9, 1.6),
        maxLife: 1.6,
        size: rng.range(3, 6),
      });
    }
  }

  function shootBall(player, targetX, targetY, power) {
    const b = state.ball;
    const dx = targetX - b.x;
    const dy = targetY - b.y;
    const d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * power;
    b.vy = (dy / d) * power;
    b.vz = 60 + power * 0.12;
    b.owner = null;
    b.lastTouch = player.team;
    b.pressT = 0;
    state.shots += 1;
    return EVENT_KICK;
  }

  function passBall(player, tx, ty) {
    const b = state.ball;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.min(BALL.passSpeed + d * 0.1, 560);
    b.vx = (dx / d) * speed;
    b.vy = (dy / d) * speed;
    b.vz = 26;
    b.owner = null;
    b.lastTouch = player.team;
    b.pressT = 0;
    state.passes += 1;
    return EVENT_PASS;
  }

  /** The most open teammate in the direction the carrier faces. */
  function bestPassTarget(carrier) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== carrier.team || mate === carrier) continue;
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      if (d < 60) continue;
      let openness = 0;
      for (const opp of state.players) {
        if (opp.team === carrier.team) continue;
        openness += dist(mate.x, mate.y, opp.x, opp.y);
      }
      const forward = (mate.x - carrier.x) * TEAMS[carrier.team].attack;
      const score = openness - d * 0.6 + forward * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function decide(player) {
    const b = state.ball;
    const team = player.team;
    player.plan = null;
    const attackX = attackGoalX(team);
    const mates = state.players.filter((p) => p.team === team);
    const opps = state.players.filter((p) => p.team !== team);
    const goalY = goalCenterY();
    const intent = { x: 0, y: 0, sprint: false };

    if (player.role === 'GK') {
      const ownGoalX = goalCenterX(team);
      const towardGoal = b.vx * (ownGoalX < PITCH.x + PITCH.w / 2 ? -1 : 1);
      const ballSpeed = Math.hypot(b.vx, b.vy);
      const closing = ballSpeed > 380 && towardGoal > 0 && Math.abs(b.x - ownGoalX) < 360;
      if (closing && !b.owner) {
        // Dive: burst toward where the ball will cross the line.
        const t = Math.abs((ownGoalX - b.x) / (b.vx || 1));
        const iy = clamp(b.y + b.vy * t, PITCH.y, PITCH.y + PITCH.h);
        intent.x = (ownGoalX - player.x) * 0.02;
        intent.y = (iy - player.y) * 0.05;
        intent.sprint = true;
      } else {
        // Hold the line between the ball and the middle of the goal.
        const gx = ownGoalX + (team === HOME ? 14 : -14);
        const gy = goalY + (b.y - goalY) * 0.5;
        intent.x = (gx - player.x) * 0.04;
        intent.y = (gy - player.y) * 0.04;
      }
      const len = Math.hypot(intent.x, intent.y) || 1;
      intent.x /= len;
      intent.y /= len;
      return intent;
    }

    if (b.owner === player) {
      const goalDist = dist(player.x, player.y, attackX, goalY);
      const nearestOpp = Math.min(...opps.map((o) => dist(player.x, player.y, o.x, o.y)));
      // Shoot only from range with a lane: a defender standing on the
      // line between carrier and goal blocks the shot — but at close
      // range, finish anyway.
      const aimY = goalY + (player.y < goalY ? 52 : -52);
      const laneBlocked = opps.some((o) => {
        const px = o.x - player.x;
        const py = o.y - player.y;
        const ax = attackX - player.x;
        const ay = aimY - player.y;
        const lenSq = ax * ax + ay * ay || 1;
        const t = clamp((px * ax + py * ay) / lenSq, 0, 1);
        return dist(o.x, o.y, player.x + ax * t, player.y + ay * t) < 48;
      });
      if ((goalDist < 110 || goalDist < 220) && (goalDist < 110 || !laneBlocked)) {
        // Shoot for the far corner, missing wider from further out.
        const err = 14 + goalDist * 0.06;
        player.plan = { shoot: true, tx: attackX, ty: aimY + rng.range(-err, err) };
      } else if (nearestOpp < 30 && player.holdT <= 0) {
        const target = bestPassTarget(player);
        if (target) player.plan = { pass: true, tx: target.x + target.vx * 0.25, ty: target.y + target.vy * 0.25 };
      }
      // Dribble at the goal, weaving a little.
      const weave = Math.sin(state.time * 2 + player.slot) * 0.3;
      intent.x = TEAMS[team].attack;
      intent.y = clamp((goalY - player.y) / 300 + weave * 0.4, -1, 1);
      intent.sprint = goalDist > 380 && player.stamina > 30;
      return intent;
    }

    if (b.owner && b.owner.team === team) {
      // Support: hold a shape shifted toward the ball.
      const sx = player.anchorX + (b.x - player.anchorX) * 0.35;
      const sy = player.anchorY + (b.y - player.anchorY) * 0.35;
      intent.x = clamp((sx - player.x) / 60, -1, 1);
      intent.y = clamp((sy - player.y) / 60, -1, 1);
      return intent;
    }

    if (b.owner && b.owner.team !== team) {
      // Press: the two nearest field players hunt the carrier.
      const sorted = mates
        .filter((m) => m.role !== 'GK')
        .sort((a, c) => dist(a.x, a.y, b.owner.x, b.owner.y) - dist(c.x, c.y, b.owner.x, b.owner.y));
      if (sorted[0] === player || sorted[1] === player) {
        const ix = b.owner.x + b.owner.vx * 0.3;
        const iy = b.owner.y + b.owner.vy * 0.3;
        intent.x = clamp((ix - player.x) / 60, -1, 1);
        intent.y = clamp((iy - player.y) / 60, -1, 1);
        intent.sprint = dist(player.x, player.y, b.owner.x, b.owner.y) > 160;
      } else {
        // The rest man-mark the nearest attacker.
        const mark = opps
          .filter((o) => o.role !== 'GK')
          .sort((a, c) => dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, c.x, c.y))[0];
        if (mark) {
          intent.x = clamp((mark.x - player.x) / 90, -1, 1);
          intent.y = clamp((mark.y - player.y) / 90, -1, 1);
        }
      }
      return intent;
    }

    // Loose ball: the nearest player of the team chases it.
    const sorted = mates
      .filter((m) => m.role !== 'GK')
      .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
    if (sorted[0] === player) {
      const ix = b.x + b.vx * 0.25;
      const iy = b.y + b.vy * 0.25;
      intent.x = clamp((ix - player.x) / 60, -1, 1);
      intent.y = clamp((iy - player.y) / 60, -1, 1);
      intent.sprint = dist(player.x, player.y, b.x, b.y) > 200 && player.stamina > 25;
    } else {
      intent.x = clamp((player.anchorX - player.x) / 120, -1, 1);
      intent.y = clamp((player.anchorY - player.y) / 120, -1, 1);
    }
    return intent;
  }

  function movePlayer(player, dt) {
    const intent = player.intent;
    const wantSprint = intent.sprint && player.stamina > 5;
    let speed = PLAYER.baseSpeed * (wantSprint ? PLAYER.sprintMult : 1);
    if (player.role === 'GK' && wantSprint) speed *= 1.35;
    if (player.stamina < 20) speed *= PLAYER.lowStaminaSpeed;
    const tx = intent.x * speed;
    const ty = intent.y * speed;
    const maxDelta = PLAYER.accel * dt;
    player.vx += clamp(tx - player.vx, -maxDelta, maxDelta);
    player.vy += clamp(ty - player.vy, -maxDelta, maxDelta);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    // Stay on the pitch (keepers may step into their goal mouth).
    const xMin = player.role === 'GK' && player.team === HOME
      ? PITCH.x - GOAL.depth : PITCH.x + PLAYER.radius;
    const xMax = player.role === 'GK' && player.team === AWAY
      ? PITCH.x + PITCH.w + GOAL.depth : PITCH.x + PITCH.w - PLAYER.radius;
    player.x = clamp(player.x, xMin, xMax);
    player.y = clamp(player.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
    if (Math.hypot(player.vx, player.vy) > 20) {
      const len = Math.hypot(player.vx, player.vy);
      player.faceX = player.vx / len;
      player.faceY = player.vy / len;
    }
    if (wantSprint && Math.hypot(intent.x, intent.y) > 0.1) {
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    }
  }

  function separatePlayers() {
    const ps = state.players;
    for (let i = 0; i < ps.length; i += 1) {
      for (let j = i + 1; j < ps.length; j += 1) {
        const a = ps[i];
        const c = ps[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          c.x += nx * push;
          c.y += ny * push;
        }
      }
    }
  }

  function updateBall(dt) {
    const b = state.ball;
    if (b.owner) {
      const o = b.owner;
      b.x = o.x + o.faceX * BALL.dribbleGap;
      b.y = o.y + o.faceY * BALL.dribbleGap;
      b.vx = o.vx;
      b.vy = o.vy;
      b.z = Math.max(0, b.z - 240 * dt);
      return 0;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.vz -= BALL.riseGravity * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
    }
    const damp = Math.max(0, 1 - BALL.friction * dt);
    b.vx *= damp;
    b.vy *= damp;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > BALL.maxSpeed) {
      b.vx = (b.vx / speed) * BALL.maxSpeed;
      b.vy = (b.vy / speed) * BALL.maxSpeed;
    }
    const gy = goalCenterY();
    const inMouth = Math.abs(b.y - gy) < GOAL.mouth / 2;
    // Goal lines.
    if (b.x < PITCH.x - BALL.radius && inMouth && b.z < GOAL.bar) return goalScored(AWAY);
    if (b.x > PITCH.x + PITCH.w + BALL.radius && inMouth && b.z < GOAL.bar) return goalScored(HOME);
    // Walls: over the bar sails back; everywhere else it bounces.
    if (b.x < PITCH.x + BALL.radius) {
      if (inMouth && b.z >= GOAL.bar) { b.x = PITCH.x + BALL.radius; b.vx = Math.abs(b.vx) * 0.4; }
      else if (!inMouth || b.x < PITCH.x - GOAL.depth) { b.x = PITCH.x + BALL.radius; b.vx = Math.abs(b.vx) * BALL.wallBounce; }
    }
    if (b.x > PITCH.x + PITCH.w - BALL.radius) {
      if (inMouth && b.z >= GOAL.bar) { b.x = PITCH.x + PITCH.w - BALL.radius; b.vx = -Math.abs(b.vx) * 0.4; }
      else if (!inMouth || b.x > PITCH.x + PITCH.w + GOAL.depth) { b.x = PITCH.x + PITCH.w - BALL.radius; b.vx = -Math.abs(b.vx) * BALL.wallBounce; }
    }
    if (b.y < PITCH.y + BALL.radius) { b.y = PITCH.y + BALL.radius; b.vy = Math.abs(b.vy) * BALL.wallBounce; }
    if (b.y > PITCH.y + PITCH.h - BALL.radius) { b.y = PITCH.y + PITCH.h - BALL.radius; b.vy = -Math.abs(b.vy) * BALL.wallBounce; }
    return 0;
  }

  function goalScored(team) {
    const minute = matchMinute(state.time);
    if (team === HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    const hero = rng.pick(HEROES[team]);
    const template = rng.pick(team === HOME ? COMMENTARY.goalHome : COMMENTARY.goalAway);
    const line = template.replace('{hero}', hero).replace('{minute}', String(minute));
    say(line);
    state.goalScorer = { team, hero, minute, line };
    state.phase = 'goal';
    state.phaseT = 0;
    state.shake = 14;
    const gx = team === HOME ? PITCH.x + PITCH.w : PITCH.x;
    spawnConfetti(gx, goalCenterY());
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = null;
    return EVENT_GOAL;
  }

  function tryControl() {
    const b = state.ball;
    if (b.owner || b.z > 40) return;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > BALL.controlSpeed) return;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < BALL.controlRadius && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (best) {
      b.owner = best;
      b.lastTouch = best.team;
      b.pressT = 0;
      best.holdT = 0.6;
    }
  }

  function tryTackle(dt) {
    const b = state.ball;
    if (!b.owner) return 0;
    const carrier = b.owner;
    let pressed = false;
    for (const opp of state.players) {
      if (opp.team === carrier.team) continue;
      if (dist(opp.x, opp.y, carrier.x, carrier.y) < PLAYER.radius + PLAYER.tackleReach) {
        pressed = true;
        break;
      }
    }
    if (!pressed) {
      b.pressT = 0;
      return 0;
    }
    b.pressT += dt;
    if (b.pressT < PLAYER.tackleDelay) return 0;
    if (rng.next() > PLAYER.tackleWin) {
      b.pressT = 0;
      return 0;
    }
    // The ball pops loose toward the tackler's goal.
    const oppGoalX = attackGoalX(carrier.team === HOME ? AWAY : HOME);
    const dx = oppGoalX - b.x;
    const dy = (goalCenterY() - b.y) + rng.range(-120, 120);
    const d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * 280;
    b.vy = (dy / d) * 280;
    b.vz = 30;
    b.owner = null;
    b.pressT = 0;
    return EVENT_TACKLE;
  }

  function trySave() {
    const b = state.ball;
    if (b.owner) return 0;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < 380) return 0;
    for (const gk of state.players.filter((p) => p.role === 'GK')) {
      const ownX = goalCenterX(gk.team);
      const headingHome = gk.team === HOME ? b.vx < 0 : b.vx > 0;
      if (!headingHome) continue;
      if (Math.abs(b.x - ownX) > 140) continue;
      if (dist(gk.x, gk.y, b.x, b.y) > PLAYER.radius + BALL.radius + 22) continue;
      // Parry: the ball spins away from the goal.
      b.vx = -b.vx * 0.5 + (gk.team === HOME ? 120 : -120);
      b.vy += rng.range(-180, 180);
      b.vz = 130;
      b.lastTouch = gk.team;
      state.saves += 1;
      say(rng.pick(COMMENTARY.save));
      return EVENT_SAVE;
    }
    return 0;
  }

  function nudgeLooseBall() {
    const b = state.ball;
    if (b.owner) return;
    for (const p of state.players) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < PLAYER.radius + BALL.radius && d > 0.01) {
        const nx = (b.x - p.x) / d;
        const ny = (b.y - p.y) / d;
        const push = Math.hypot(p.vx, p.vy) * 0.9 + 90;
        b.vx += nx * push;
        b.vy += ny * push;
        b.x = p.x + nx * (PLAYER.radius + BALL.radius + 1);
        b.y = p.y + ny * (PLAYER.radius + BALL.radius + 1);
      }
    }
  }

  function updateControlled() {
    state.controlCooldown = Math.max(0, state.controlCooldown - STEP);
    if (state.controlCooldown > 0) return;
    const b = state.ball;
    if (b.owner && b.owner.team === HOME) {
      if (state.controlled !== b.owner) {
        state.controlled = b.owner;
        state.controlCooldown = 0.25;
      }
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== HOME || p.role === 'GK') continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best && state.controlled !== best) {
      state.controlled = best;
      state.controlCooldown = 0.25;
    }
  }

  function humanIntent(player, input) {
    const intent = { x: 0, y: 0, sprint: false };
    if (!input) return intent;
    if (player.waypoint && input.x === 0 && input.y === 0) {
      const d = dist(player.x, player.y, player.waypoint.x, player.waypoint.y);
      if (d < 18) player.waypoint = null;
      else {
        intent.x = (player.waypoint.x - player.x) / d;
        intent.y = (player.waypoint.y - player.y) / d;
      }
    } else {
      intent.x = input.x;
      intent.y = input.y;
      player.waypoint = null;
    }
    intent.sprint = Boolean(input.sprint);
    return intent;
  }

  function humanAction(player, input) {
    if (!input || state.ball.owner !== player) return 0;
    if (input.shoot) {
      const attackX = attackGoalX(player.team);
      const goalY = goalCenterY();
      let ty = goalY + (player.y < goalY ? 52 : -52);
      let tx = attackX;
      if (input.click) {
        tx = input.click.x;
        ty = input.click.y;
      }
      const d = dist(player.x, player.y, attackX, goalY);
      const power = Math.min(BALL.shootPower + d * BALL.shootPowerPerDist, BALL.shootMax);
      return shootBall(player, tx, ty, power);
    }
    if (input.pass) {
      let target = null;
      if (input.click) {
        let bestD = Infinity;
        for (const mate of state.players) {
          if (mate.team !== player.team || mate === player) continue;
          const d = dist(mate.x, mate.y, input.click.x, input.click.y);
          if (d < bestD) {
            bestD = d;
            target = mate;
          }
        }
      }
      if (!target) target = bestPassTarget(player);
      if (target) return passBall(player, target.x + target.vx * 0.25, target.y + target.vy * 0.25);
    }
    return 0;
  }

  function autoAction(player) {
    if (state.ball.owner !== player) return 0;
    const plan = player.plan;
    player.plan = null;
    if (!plan) return 0;
    if (plan.shoot) {
      const d = dist(player.x, player.y, attackGoalX(player.team), goalCenterY());
      const power = Math.min(BALL.shootPower + d * BALL.shootPowerPerDist, BALL.shootMax);
      return shootBall(player, plan.tx, plan.ty, power);
    }
    if (plan.pass) return passBall(player, plan.tx, plan.ty);
    return 0;
  }

  /** Advance the match one fixed step. `home`/`away` are inputs or null (AI plays that side). */
  function step(dt, home, away) {
    let events = 0;
    state.phaseT += dt;
    state.shake = Math.max(0, state.shake - 30 * dt);
    for (const c of state.confetti) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 260 * dt;
    }
    state.confetti = state.confetti.filter((c) => c.life > 0);

    if (state.phase === 'goal') {
      if (state.phaseT >= GOAL_FREEZE) {
        const conceded = state.goalScorer.team === HOME ? AWAY : HOME;
        resetPositions(conceded);
        state.phase = 'kickoff';
        state.phaseT = 0;
      }
      return events;
    }
    if (state.phase === 'kickoff') {
      if (state.phaseT >= KICKOFF_PAUSE) {
        state.phase = 'play';
        state.phaseT = 0;
      }
      return events;
    }
    if (state.phase === 'over') return events;

    state.time += dt;
    if (state.time >= MATCH_SECONDS) {
      state.time = MATCH_SECONDS;
      state.phase = 'over';
      state.phaseT = 0;
      state.over = state.scoreHome > state.scoreAway ? 'win' : state.scoreHome < state.scoreAway ? 'lose' : 'draw';
      say(COMMENTARY.fullTime);
      return events | EVENT_OVER;
    }

    // Think: each player refreshes its plan on its own beat.
    for (const player of state.players) {
      player.thinkT -= dt;
      player.holdT = Math.max(0, player.holdT - dt);
      if (player.thinkT <= 0) {
        player.thinkT = 0.12 + rng.range(0, 0.04);
        const isControlled = player === state.controlled && home !== undefined && home !== null;
        if (player.team === HOME && isControlled) {
          player.intent = humanIntent(player, home);
        } else {
          player.intent = decide(player);
        }
      }
    }

    // Act: the ball carrier shoots or passes on its plan.
    for (const player of state.players) {
      if (player === state.controlled && home) events |= humanAction(player, home);
      else events |= autoAction(player);
    }

    for (const player of state.players) movePlayer(player, dt);
    separatePlayers();
    events |= tryTackle(dt);
    events |= updateBall(dt);
    events |= trySave();
    nudgeLooseBall();
    tryControl();
    updateControlled();
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    matchMinute: () => matchMinute(state.time),
    goalCenterY,
    attackGoalX,
    goalCenterX,
  };
}
