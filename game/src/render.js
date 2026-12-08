// Sawah Cup's renderer: one canvas, flat colours, a striped village pitch
// with marked areas, two goals with nets, readable kits, a ball that reads
// at speed, the crowd around the stands, and the scoreboard with its clock.

import { FIELD, GOAL, PITCH, TEAMS } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const PALETTE = {
  grassLight: '#3da33f',
  grassDark: '#358f38',
  line: '#f2f7f2',
  stand: '#22303e',
  standRoof: '#31465c',
  crowd: '#ffd54f',
  crowd2: '#ff8a65',
  crowd3: '#81d4fa',
  ball: '#ffffff',
  ballShadow: 'rgba(0, 0, 0, 0.35)',
  panel: 'rgba(14, 26, 18, 0.85)',
  text: '#f4f8f4',
  muted: '#b9c8bb',
  banner: '#ffd54f',
  bannerText: '#20301f',
};

/** Format seconds left as M:SS. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  /** Fit the 1280x720 logical pitch to the canvas, letterboxed. */
  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
  }

  function drawCrowd(state) {
    // Two stands of dots above and below the pitch; the dots bounce a
    // little when the crowd is excited after a goal.
    const excite = state.crowdExcitement;
    const dots = [PALETTE.crowd, PALETTE.crowd2, PALETTE.crowd3, '#f4f8f4'];
    for (let row = 0; row < 2; row += 1) {
      const baseY = row === 0 ? 34 : 686;
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(40, baseY - 14, FIELD.width - 80, 28);
      for (let i = 0; i < 90; i += 1) {
        const x = 56 + i * 13.4;
        const bounce = excite > 0 ? Math.abs(Math.sin(state.elapsed * 9 + i * 1.3)) * 7 * excite : 0;
        ctx.fillStyle = dots[(i + row * 3) % dots.length];
        ctx.beginPath();
        ctx.arc(x, baseY - bounce, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPitch() {
    // Mowing stripes across the grass.
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassLight : PALETTE.grassDark;
      const x = PITCH.left + (i * (PITCH.right - PITCH.left)) / 8;
      ctx.fillRect(x, PITCH.top, (PITCH.right - PITCH.left) / 8 + 1, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle with its spot.
    ctx.beginPath();
    ctx.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    ctx.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right - 150;
      ctx.strokeRect(x0, 190, 150, 340);
      const gx = side === 0 ? PITCH.left : PITCH.right - 62;
      ctx.strokeRect(gx, 265, 62, 190);
      // Penalty spot and arc.
      const spotX = side === 0 ? PITCH.left + 108 : PITCH.right - 108;
      ctx.beginPath();
      ctx.arc(spotX, 360, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(spotX, 360, 62, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.left, PITCH.top, 0, Math.PI / 2],
      [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
      [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5],
      [PITCH.left, PITCH.bottom, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoal(x, isLeft) {
    // The frame, then a net drawn as a loose grid behind the line.
    const top = GOAL.top;
    const bottom = GOAL.bottom;
    const outer = isLeft ? x - GOAL.depth : x + GOAL.depth;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gy = top + 8; gy < bottom; gy += 12) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(outer, gy - 6);
      ctx.stroke();
    }
    for (let gx = 0; gx <= GOAL.depth; gx += 8) {
      const nx = isLeft ? x - gx : x + gx;
      ctx.beginPath();
      ctx.moveTo(nx, top);
      ctx.lineTo(nx, bottom);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(outer, top);
    ctx.lineTo(outer, bottom);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }

  function drawPlayer(player, isHuman) {
    const team = TEAMS[player.team];
    const kit = player.role === 'keeper' ? team.keeperKit : team.kit;
    // Shadow, then the kit circle with its number.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + 9, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = player.role === 'keeper' ? '#20301f' : '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    if (isHuman) {
      // A gold ring and a small arrow mark the player you control.
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 30);
      ctx.lineTo(player.x - 7, player.y - 20);
      ctx.lineTo(player.x + 7, player.y - 20);
      ctx.closePath();
      ctx.fill();
    }
    // Stamina bar under the human player when they are tired.
    if (isHuman && player.stamina < 99) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(player.x - 18, player.y + 22, 36, 5);
      ctx.fillStyle = player.stamina > 35 ? '#7ee787' : '#ffb020';
      ctx.fillRect(player.x - 18, player.y + 22, 36 * (player.stamina / 100), 5);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // The ball lifts a little off the ground when it travels fast.
    const lift = Math.min(10, speed / 90);
    ctx.fillStyle = PALETTE.ballShadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 7, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20301f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#20301f';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - lift - 1, 3, 0, Math.PI * 2);
    ctx.fill();
    // A motion trail when the ball is flying.
    if (speed > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y - lift);
      ctx.lineTo(ball.x - (ball.vx / speed) * 26, ball.y - lift - (ball.vy / speed) * 26);
      ctx.stroke();
    }
  }

  function drawScoreboard(state) {
    const w = 460;
    const x = (FIELD.width - w) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, 8, w, 52, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('SAWAH', x + 62, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, x + w / 2, 30);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('DURIAN', x + w - 62, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(formatClock(state.timeLeft), x + w / 2, 50);
    // Charge bar while the player holds Space to shoot.
    if (state.charge > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x + 90, 58, w - 180, 8);
      ctx.fillStyle = state.charge > 0.35 ? '#ff6b5e' : '#ffd54f';
      ctx.fillRect(x + 90, 58, (w - 180) * Math.min(1, state.charge), 8);
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    ctx.fillStyle = PALETTE.banner;
    ctx.beginPath();
    ctx.roundRect(FIELD.width / 2 - 250, 300, 500, 64, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.bannerText;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.banner, FIELD.width / 2, 333);
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(10, 20, 12, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd54f';
      ctx.font = 'bold 72px system-ui, sans-serif';
      ctx.fillText('SAWAH CUP', FIELD.width / 2, 240);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('Tim Sawah vs Tim Durian  ·  2 menit, 5 lawan 5', FIELD.width / 2, 300);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('WASD / panah bergerak  ·  Shift lari  ·  Space tap = oper, tahan = tembak', FIELD.width / 2, 340);
      ctx.fillText('Klik mouse = oper ke arah kursor  ·  P = jeda', FIELD.width / 2, 370);
      ctx.fillStyle = '#ffd54f';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('Tekan SPASI atau KLIK untuk kick-off', FIELD.width / 2, 440);
      if (best) {
        ctx.fillStyle = PALETTE.text;
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText(`Hasil terbaikmu: ${best}`, FIELD.width / 2, 480);
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10, 20, 12, 0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 48px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JEDA', FIELD.width / 2, 350);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Tekan P untuk lanjut', FIELD.width / 2, 400);
      return;
    }
    if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(10, 20, 12, 0.62)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      const result = state.result;
      ctx.fillStyle = result === 'win' ? '#7ee787' : result === 'lose' ? '#ff6b5e' : '#ffd54f';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText(
        result === 'win' ? 'MENANG!' : result === 'lose' ? 'KALAH...' : 'SERI!',
        FIELD.width / 2, 290,
      );
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillText(`Tim Sawah ${state.score.home} - ${state.score.away} Tim Durian`, FIELD.width / 2, 360);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(
        result === 'win'
          ? 'Piala sawah pulang ke desa. Main lagi?'
          : result === 'lose'
            ? 'Durian menang kali ini. Balas dendam?'
            : 'Imbang — pemenang ditentukan di laga ulang.',
        FIELD.width / 2, 405,
      );
      ctx.fillStyle = '#ffd54f';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText('Tekan ENTER untuk main lagi', FIELD.width / 2, 470);
    }
  }

  return {
    fit,
    draw(state, screen, best, humanIndex) {
      fit();
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#1c2b21';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCrowd(state);
      drawPitch();
      drawGoal(PITCH.left, true);
      drawGoal(PITCH.right, false);
      // Goal flash: the pitch glows gold for a moment after a goal.
      if (state.goalFlash > 0) {
        ctx.fillStyle = `rgba(255, 213, 79, ${0.14 * state.goalFlash})`;
        ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
      }
      for (let i = 0; i < state.players.length; i += 1) {
        drawPlayer(state.players[i], i === humanIndex);
      }
      drawBall(state);
      drawScoreboard(state);
      drawBanner(state);
      drawOverlay(state, screen, best);
    },
  };
}
