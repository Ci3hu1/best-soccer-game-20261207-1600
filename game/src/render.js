// DERBY SENJA — the renderer: one canvas, painted from the world state.
// Dusk over a Jakarta neighbourhood pitch: a purple-orange sky, a
// skyline with an obelisk, floodlit stands, a striped green pitch, and
// a TV-style scoreboard. The renderer keeps no game rules in it — it
// only draws what the state says, so a screenshot is a true frame.
import { GOAL, MATCH_MINUTES, MATCH_SECONDS, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';
import { matchMinute } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const SKY_TOP = '#1d0f3e';
const SKY_MID = '#6e2a5c';
const SKY_LOW = '#ff7a3c';
const STAND = '#171226';
const PITCH_A = '#3d9a4b';
const PITCH_B = '#358740';
const LINE = 'rgba(255,255,255,0.92)';

/** Where the camera sits: the whole pitch fits the canvas, so this is the identity. */
export function cameraFor() {
  return { x: 0, y: 0 };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261207);
  // The crowd, dealt once per seed: dots in the two stands.
  const crowd = [];
  for (let i = 0; i < 420; i += 1) {
    const top = rng.next() < 0.5;
    crowd.push({
      x: rng.range(8, VIEW.width - 8),
      y: top ? rng.range(58, 90) : rng.range(724, 788),
      r: rng.range(2.2, 3.6),
      c: rng.pick(['#f5a623', '#17b6a4', '#e8e2d4', '#ff5d8f', '#7fb2ff', '#ffd94d']),
      ph: rng.range(0, Math.PI * 2),
    });
  }
  // The skyline: dark towers with lit windows, and one obelisk.
  const towers = [];
  let tx = 0;
  while (tx < VIEW.width) {
    const w = rng.range(34, 90);
    const h = rng.range(18, 58);
    const windows = [];
    for (let i = 0; i < Math.floor((w * h) / 260); i += 1) {
      windows.push({ x: rng.range(4, w - 6), y: rng.range(4, h - 6) });
    }
    towers.push({ x: tx, w, h, windows });
    tx += w + rng.range(6, 26);
  }
  const trail = [];

  function sky() {
    const g = ctx.createLinearGradient(0, 0, 0, PITCH.y + 30);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(0.55, SKY_MID);
    g.addColorStop(1, SKY_LOW);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, PITCH.y + 30);
    // Low sun, half down behind the stands.
    const sun = ctx.createRadialGradient(640, 40, 4, 640, 40, 90);
    sun.addColorStop(0, 'rgba(255,214,120,0.95)');
    sun.addColorStop(0.5, 'rgba(255,140,70,0.45)');
    sun.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(520, 0, 240, 110);
    // Skyline silhouettes.
    ctx.fillStyle = '#120a24';
    for (const t of towers) ctx.fillRect(t.x, 96 - t.h, t.w, t.h);
    ctx.fillStyle = 'rgba(255,214,120,0.85)';
    for (const t of towers) {
      for (const win of t.windows) ctx.fillRect(t.x + win.x, 96 - t.h + win.y, 3, 3);
    }
    // The obelisk, centre-left above the stands.
    ctx.fillStyle = '#120a24';
    ctx.fillRect(168, 30, 10, 66);
    ctx.beginPath();
    ctx.moveTo(166, 30);
    ctx.lineTo(173, 18);
    ctx.lineTo(180, 30);
    ctx.closePath();
    ctx.fill();
  }

  function stands(state) {
    // The top stand sits below the skyline so the towers peek above it.
    ctx.fillStyle = STAND;
    ctx.fillRect(0, 52, VIEW.width, 44);
    ctx.fillRect(0, 716, VIEW.width, 84);
    // On a goal the crowd jumps: staggered by each dot's phase, so the
    // stands visibly erupt in the celebration frame.
    const celebrating = state.phase === 'goal';
    for (const dot of crowd) {
      const jump = celebrating ? Math.abs(Math.sin(state.time * 7 + dot.ph)) * 8 : 0;
      ctx.fillStyle = dot.c;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight towers at the four corners, glowing over the pitch.
    for (const [fx, fy] of [[60, 60], [1220, 60], [60, 740], [1220, 740]]) {
      const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 260);
      glow.addColorStop(0, 'rgba(255,250,220,0.28)');
      glow.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 260, fy - 260, 520, 520);
    }
  }

  function pitch() {
    const { x, y, w, h } = PITCH;
    ctx.fillStyle = PITCH_A;
    ctx.fillRect(x - 14, y - 14, w + 28, h + 28);
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = PITCH_B;
      ctx.fillRect(x + (w / stripes) * i, y, w / stripes, h);
    }
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas and arcs, both ends.
    for (const side of [0, 1]) {
      const ex = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(ex, ex + dir * 150), y + h / 2 - 190, 150, 380);
      ctx.strokeRect(Math.min(ex, ex + dir * 62), y + h / 2 - 108, 62, 216);
      ctx.beginPath();
      ctx.arc(ex + dir * 150, y + h / 2, 78, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + dir * 108, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [x, y, 0, Math.PI / 2], [x + w, y, Math.PI / 2, Math.PI],
      [x + w, y + h, Math.PI, Math.PI * 1.5], [x, y + h, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a1);
      ctx.stroke();
    }
    // Goals with nets.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? -1 : 1;
      const gy = y + h / 2 - GOAL.mouth / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 4;
      ctx.strokeRect(Math.min(gx, gx + dir * GOAL.depth), gy, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * (GOAL.depth / 6) * i, gy);
        ctx.lineTo(gx + dir * (GOAL.depth / 6) * i, gy + GOAL.mouth);
        ctx.stroke();
      }
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, gy + (GOAL.mouth / 5) * i);
        ctx.lineTo(gx + dir * GOAL.depth, gy + (GOAL.mouth / 5) * i);
        ctx.stroke();
      }
    }
  }

  function player(p, controlled) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 5, PLAYER.radius, PLAYER.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled marker.
    if (controlled) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x - 8, p.y - PLAYER.radius - 28);
      ctx.lineTo(p.x + 8, p.y - PLAYER.radius - 28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shirt, shorts, number, facing tick.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(p.x, p.y + PLAYER.radius * 0.45, PLAYER.radius * 0.62, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = team.number;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y - 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 6), p.y + p.faceY * (PLAYER.radius + 6));
    ctx.stroke();
    // Stamina bar under the controlled player.
    if (controlled) {
      const bw = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - bw / 2, p.y + PLAYER.radius + 8, bw, 6);
      ctx.fillStyle = p.stamina > 30 ? '#7ee787' : '#ff7b72';
      ctx.fillRect(p.x - bw / 2 + 1, p.y + PLAYER.radius + 9, (bw - 2) * (p.stamina / 100), 4);
    }
  }

  function ball(state) {
    const b = state.ball;
    trail.push({ x: b.x, y: b.y });
    if (trail.length > 7) trail.shift();
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 320) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (const t of trail) ctx.lineTo(t.x, t.y);
      ctx.stroke();
    }
    // Shadow stays on the grass; the ball rises above it.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2, b.y + 4, 8 - Math.min(3, b.z / 30), 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - b.z * 0.45;
    const scale = 1 + b.z / 260;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.beginPath();
    ctx.arc(b.x, by, 2.4 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function confetti(state) {
    for (const c of state.confetti) {
      ctx.globalAlpha = Math.max(0, c.life / c.maxLife);
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function scoreboard(state) {
    const minute = matchMinute(state.time);
    const w = 460;
    const x = (VIEW.width - w) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(10,8,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText('SENJA FC', x + 78, y + 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${state.scoreHome} – ${state.scoreAway}`, x + w / 2, y + 20);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.fillText('KANCIL FC', x + w - 78, y + 20);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(state.phase === 'over' ? 'FT' : `${minute}'`, x + w / 2, y + 42);
    // Match progress bar.
    const frac = state.phase === 'over' ? 1 : state.time / MATCH_SECONDS;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x + 24, y + 46, w - 48, 4);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(x + 24, y + 46, (w - 48) * frac, 4);
    // Clock label.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DERBY SENJA · JAKARTA', 14, y + 22);
    ctx.textAlign = 'right';
    ctx.fillText('5-A-SIDE', VIEW.width - 14, y + 22);
  }

  function ticker(state) {
    const line = state.log[state.log.length - 1];
    if (!line) return;
    ctx.font = 'bold 17px system-ui, sans-serif';
    const w = Math.min(VIEW.width - 120, ctx.measureText(line).width + 36);
    const x = (VIEW.width - w) / 2;
    const y = VIEW.height - 34;
    ctx.fillStyle = 'rgba(10,8,20,0.85)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line, VIEW.width / 2, y + 13);
  }

  function goalBanner(state) {
    if (state.phase !== 'goal' || !state.goalScorer) return;
    const cx = VIEW.width / 2;
    const cy = 300;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(10,8,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(-330, -64, 660, 128, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOOOL!', 0, -20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(state.goalScorer.line, 0, 34);
    ctx.restore();
  }

  function overlayTitle(best) {
    ctx.fillStyle = 'rgba(12,8,26,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText('DERBY SENJA', VIEW.width / 2, 268);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('Sunset Derby · five-a-side under the Jakarta floodlights', VIEW.width / 2, 322);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('You are SENJA FC (amber). Beat KANCIL FC (teal) before full time.', VIEW.width / 2, 368);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — move · SHIFT — sprint · SPACE — shoot · X — pass', VIEW.width / 2, 428);
    ctx.fillText('Click — pass toward the spot · P — pause · M — mute', VIEW.width / 2, 460);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 528);
    if (best > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(`Derbies won on this machine: ${best}`, VIEW.width / 2, 574);
    }
  }

  function overlayPaused() {
    ctx.fillStyle = 'rgba(12,8,26,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, 380);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Press P or ENTER to resume', VIEW.width / 2, 432);
  }

  function overlayOver(state) {
    ctx.fillStyle = 'rgba(12,8,26,0.68)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`SENJA FC ${state.scoreHome} – ${state.scoreAway} KANCIL FC`, VIEW.width / 2, 372);
    const result = state.over === 'win' ? 'Senja take the derby!' : state.over === 'lose' ? 'Kancil FC take the derby.' : 'Honours even at Derby Senja.';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText(result, VIEW.width / 2, 428);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', VIEW.width / 2, 500);
  }

  /** Paint one frame. `best` is the derby-win count shown on the title screen. */
  function draw(state, screen, best) {
    ctx.save();
    if (state.shake > 0.5) {
      const t = state.time * 47;
      ctx.translate(Math.sin(t * 1.3) * state.shake * 0.4, Math.cos(t * 1.7) * state.shake * 0.4);
    }
    sky();
    pitch();
    stands(state);
    if (screen !== SCREEN_TITLE) {
      for (const p of state.players) player(p, p === state.controlled);
      ball(state);
      confetti(state);
    } else {
      for (const p of state.players) player(p, false);
      ball(state);
    }
    ctx.restore();
    scoreboard(state);
    ticker(state);
    goalBanner(state);
    if (screen === SCREEN_TITLE) overlayTitle(best);
    else if (screen === SCREEN_PAUSED) overlayPaused();
    else if (screen === SCREEN_OVER) overlayOver(state);
  }

  return { draw };
}
