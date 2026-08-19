import type { SimState } from './types';

const W = 1280, H = 720;
const BALL_R = 11;
const PAD_W = 16, PAD_H = 110;
const OBS_W = 20, OBS_H = 140;

const C = {
  bg:      '#0b0e14',
  p1:      '#3ae7c4',
  p2:      '#ff5c8a',
  ball:    '#f2f5f7',
  obs:     '#ffb454',
  net:     '#243044',
  textPri: '#e6edf3',
  textSec: '#8a94a6',
};

const FONT_MONO = "'Courier New', Courier, monospace";

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private debugOn = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    const scale = Math.min(ww / W, wh / H);
    this.canvas.style.width  = `${W * scale}px`;
    this.canvas.style.height = `${H * scale}px`;
  }

  toggleDebug(): void {
    this.debugOn = !this.debugOn;
  }

  render(state: SimState, menuSel: number, pauseSel: number, overSel: number): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, W, H);

    if (state.screen === 'title') {
      this.drawTitleBg(state);
      this.drawTitle(menuSel);
    } else if (state.screen === 'howto') {
      this.drawHowTo();
    } else {
      // In-match screens
      this.drawField(state);
      if (state.screen === 'countdown') {
        this.drawCountdown(state.countdownTimer);
      } else if (state.screen === 'paused') {
        this.drawPauseOverlay(pauseSel);
      } else if (state.screen === 'matchover') {
        this.drawMatchOver(state, overSel);
      }
    }

    if (this.debugOn) this.drawDebugOverlay(state);
  }

  private drawField(state: SimState): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // Center net (dashed)
    ctx.save();
    ctx.strokeStyle = C.net;
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(640, 0);
    ctx.lineTo(640, H);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Obstacles
    this.drawObstacle(490, 220);
    this.drawObstacle(790, 500);

    // Paddles
    this.drawPaddle(56, state.paddles.left.cy, C.p1);
    this.drawPaddle(1224, state.paddles.right.cy, C.p2);

    // Ball trail
    this.drawTrail(state);

    // Ball
    if (!state.ball.held || state.screen === 'countdown') {
      this.drawBall(state.ball.x, state.ball.y);
    } else {
      this.drawBall(W / 2, H / 2);
    }

    // HUD
    this.drawHUD(state);
  }

  private drawObstacle(cx: number, cy: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.shadowBlur = 24;
    ctx.shadowColor = C.obs;
    ctx.fillStyle = C.obs;
    const r = 6;
    const x = cx - OBS_W / 2, y = cy - OBS_H / 2, w = OBS_W, h = OBS_H;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawPaddle(cx: number, cy: number, color: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.shadowBlur = 28;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    const r = 6;
    const x = cx - PAD_W / 2, y = cy - PAD_H / 2, w = PAD_W, h = PAD_H;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBall(x: number, y: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.shadowBlur = 22;
    ctx.shadowColor = C.ball;
    ctx.fillStyle = C.ball;
    ctx.beginPath();
    ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTrail(state: SimState): void {
    const { ctx } = this;
    const ball = state.ball;
    if (ball.held) return;
    const now = state.simTime;
    const trail = ball.trail;
    if (trail.length < 2) return;

    // Draw from oldest to newest: tapered, fading circles
    for (let i = 0; i < trail.length; i++) {
      const age = 1 - (now - trail[i].t) / 0.13; // 0=oldest, 1=newest
      if (age <= 0) continue;
      const r = BALL_R * age * 0.88;
      if (r < 0.5) continue;
      ctx.save();
      ctx.globalAlpha = age * 0.55;
      ctx.shadowBlur = 10;
      ctx.shadowColor = C.ball;
      ctx.fillStyle = C.ball;
      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawHUD(state: SimState): void {
    const { ctx } = this;

    // Scores — large monospace, ~76px, tops near y=40
    ctx.font = `bold 76px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // P1 score (near x=520)
    ctx.fillStyle = C.p1;
    ctx.fillText(String(state.score.p1), 520, 30);

    // P2 score (near x=760)
    ctx.fillStyle = C.p2;
    ctx.fillText(String(state.score.p2), 760, 30);

    // Mode label (small, dim, top-left)
    ctx.font = `14px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = C.textSec;
    ctx.fillText(state.mode === 'solo' ? 'SOLO' : 'VERSUS', 12, 12);
  }

  private drawCountdown(timer: number): void {
    const { ctx } = this;
    const t = Math.ceil(timer);
    ctx.save();
    ctx.fillStyle = 'rgba(11,14,20,0.55)';
    ctx.fillRect(0, 0, W, H);

    ctx.font = `bold 80px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.textPri;
    ctx.shadowBlur = 30;
    ctx.shadowColor = C.textPri;
    ctx.fillText(t > 0 ? String(t) : 'GO!', W / 2, H / 2 - 50);

    ctx.font = `22px ${FONT_MONO}`;
    ctx.shadowBlur = 0;
    ctx.fillStyle = C.textSec;
    ctx.fillText('READY TO SERVE', W / 2, H / 2 + 30);
    ctx.restore();
  }

  private drawTitle(sel: number): void {
    const { ctx } = this;
    const items = ['SOLO', 'VERSUS', 'HOW TO PLAY'];

    // Title
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `bold 100px ${FONT_MONO}`;
    ctx.shadowBlur = 40;
    ctx.shadowColor = C.p1;
    ctx.fillStyle = C.textPri;
    ctx.fillText('CAROM', W / 2, 160);

    ctx.shadowBlur = 0;
    ctx.font = `24px ${FONT_MONO}`;
    ctx.fillStyle = C.textSec;
    ctx.fillText('NEON PADDLE DUEL', W / 2, 230);

    // Menu items
    const startY = 340;
    const spacing = 72;
    for (let i = 0; i < items.length; i++) {
      const y = startY + i * spacing;
      const active = i === sel;
      ctx.font = `bold 38px ${FONT_MONO}`;
      if (active) {
        ctx.shadowBlur = 20;
        ctx.shadowColor = C.p1;
        ctx.fillStyle = C.p1;
        // Selection indicator
        ctx.fillText('▶ ' + items[i], W / 2, y);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = C.textSec;
        ctx.fillText(items[i], W / 2, y);
      }
    }

    ctx.restore();
  }

  private drawTitleBg(state: SimState): void {
    const { ctx } = this;
    // Dim field behind title
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.25;
    this.drawObstacle(490, 220);
    this.drawObstacle(790, 500);
    this.drawPaddle(56, state.paddles.left.cy, C.p1);
    this.drawPaddle(1224, state.paddles.right.cy, C.p2);
    ctx.restore();
  }

  private drawHowTo(): void {
    const { ctx } = this;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    ctx.font = `bold 52px ${FONT_MONO}`;
    ctx.fillStyle = C.textPri;
    ctx.shadowBlur = 20;
    ctx.shadowColor = C.p1;
    ctx.fillText('HOW TO PLAY', W / 2, 70);
    ctx.shadowBlur = 0;

    const lines: [string, string][] = [
      ['SOLO',    'W / S or ↑ / ↓ — move your paddle'],
      ['VERSUS',  'P1: W / S   |   P2: ↑ / ↓'],
      ['GOAL',    'Score when the ball passes the opponent\'s edge'],
      ['WIN',     'First to 11 points, must lead by 2'],
      ['SPIN',    'Move your paddle as the ball hits to curve its flight'],
      ['BANKS',   'Two fixed obstacles create bank-shot angles'],
      ['PAUSE',   'P or Esc — pause / resume'],
      ['MUTE',    'M — toggle sound'],
    ];

    ctx.font = `18px ${FONT_MONO}`;
    let y = 170;
    for (const [label, desc] of lines) {
      ctx.textAlign = 'right';
      ctx.fillStyle = C.p1;
      ctx.fillText(label, W / 2 - 20, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = C.textPri;
      ctx.fillText(desc, W / 2 + 20, y);
      y += 42;
    }

    ctx.font = `20px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.textSec;
    ctx.fillText('Press Enter or Esc to return', W / 2, H - 70);
  }

  private drawPauseOverlay(sel: number): void {
    const { ctx } = this;
    const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];

    ctx.save();
    ctx.fillStyle = 'rgba(11,14,20,0.75)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `bold 60px ${FONT_MONO}`;
    ctx.fillStyle = C.textPri;
    ctx.shadowBlur = 20;
    ctx.shadowColor = C.p1;
    ctx.fillText('PAUSED', W / 2, H / 2 - 110);
    ctx.shadowBlur = 0;

    const startY = H / 2 - 10;
    const spacing = 70;
    for (let i = 0; i < items.length; i++) {
      const y = startY + i * spacing;
      const active = i === sel;
      ctx.font = `bold 36px ${FONT_MONO}`;
      if (active) {
        ctx.shadowBlur = 16;
        ctx.shadowColor = C.p1;
        ctx.fillStyle = C.p1;
        ctx.fillText('▶ ' + items[i], W / 2, y);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = C.textSec;
        ctx.fillText(items[i], W / 2, y);
      }
    }
    ctx.restore();
  }

  private drawMatchOver(state: SimState, sel: number): void {
    const { ctx } = this;
    const items = ['PLAY AGAIN', 'MENU'];

    ctx.save();
    ctx.fillStyle = 'rgba(11,14,20,0.82)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const winnerColor = state.winner === 'left' ? C.p1 : C.p2;
    const winnerName  = state.winner === 'left' ? 'PLAYER 1' : (state.mode === 'solo' ? 'CPU' : 'PLAYER 2');

    ctx.font = `bold 66px ${FONT_MONO}`;
    ctx.shadowBlur = 30;
    ctx.shadowColor = winnerColor;
    ctx.fillStyle = winnerColor;
    ctx.fillText(winnerName + ' WINS', W / 2, H / 2 - 130);
    ctx.shadowBlur = 0;

    ctx.font = `bold 52px ${FONT_MONO}`;
    ctx.fillStyle = C.textPri;
    ctx.fillText(`${state.score.p1}  —  ${state.score.p2}`, W / 2, H / 2 - 40);

    const startY = H / 2 + 60;
    const spacing = 70;
    for (let i = 0; i < items.length; i++) {
      const y = startY + i * spacing;
      const active = i === sel;
      ctx.font = `bold 36px ${FONT_MONO}`;
      if (active) {
        ctx.shadowBlur = 16;
        ctx.shadowColor = C.p1;
        ctx.fillStyle = C.p1;
        ctx.fillText('▶ ' + items[i], W / 2, y);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = C.textSec;
        ctx.fillText(items[i], W / 2, y);
      }
    }
    ctx.restore();
  }

  private drawDebugOverlay(state: SimState): void {
    const { ctx } = this;
    const b = state.ball;
    const spd = Math.hypot(b.vx, b.vy).toFixed(1);

    const lines = [
      `screen: ${state.screen}  mode: ${state.mode}  muted: ${state.muted}`,
      `score: p1=${state.score.p1}  p2=${state.score.p2}  simTime: ${state.simTime.toFixed(3)}s`,
      `ball: x=${b.x.toFixed(1)} y=${b.y.toFixed(1)} vx=${b.vx.toFixed(1)} vy=${b.vy.toFixed(1)}`,
      `      speed=${spd} spin=${b.spin.toFixed(1)} held=${b.held}`,
      `left:  cy=${state.paddles.left.cy.toFixed(1)} vy=${state.paddles.left.vy.toFixed(1)}`,
      `right: cy=${state.paddles.right.cy.toFixed(1)} vy=${state.paddles.right.vy.toFixed(1)}`,
      `winner: ${state.winner ?? 'none'}`,
    ];

    const pad = 12;
    const lineH = 20;
    const boxW = 520;
    const boxH = lines.length * lineH + pad * 2;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(8, 8, boxW, boxH);

    ctx.font = `13px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#b0ffb8';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 8 + pad, 8 + pad + i * lineH);
    }
    ctx.restore();
  }
}
