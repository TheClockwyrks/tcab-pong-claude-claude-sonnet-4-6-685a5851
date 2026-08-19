import type { Ball, GameMode, GameScreen, Paddle, Side, SimState } from './types';
import { RNG } from './rng';

// Fixed timestep: 120 Hz
export const DT = 1 / 120;

// Field dimensions
const W = 1280;
const H = 720;
const BALL_R = 11;
const SERVE_SPEED = 520;
const MAX_SPEED = 980;
const SPEED_MULT = 1.04;

// Paddle geometry
const L_PAD_X1 = 48, L_PAD_X2 = 64;   // left paddle x range
const R_PAD_X1 = 1216, R_PAD_X2 = 1232; // right paddle x range
const PAD_HH = 55;   // paddle half-height
const PAD_HW = 8;    // paddle half-width
const PAD_CY_MIN = 55, PAD_CY_MAX = 665;

// Obstacle geometry: half-extents (10, 70)
const OBSTACLES = [
  { cx: 490, cy: 220, hw: 10, hh: 70 },
  { cx: 790, cy: 500, hw: 10, hh: 70 },
] as const;

const TRAIL_DURATION = 0.13;
const MAX_TRAIL = 30;

export class Sim {
  state: SimState;
  private rng: RNG;

  // Callbacks
  onPaddleHit?: () => void;
  onWallHit?: () => void;
  onObstacleHit?: () => void;
  onScore?: () => void;
  onMatchOver?: () => void;

  constructor() {
    this.rng = new RNG();
    this.state = this.makeInitialState();
  }

  private makeInitialState(): SimState {
    return {
      screen: 'title',
      mode: 'solo',
      score: { p1: 0, p2: 0 },
      winner: null,
      muted: false,
      paddles: {
        left:  { cy: 360, vy: 0 },
        right: { cy: 360, vy: 0 },
      },
      ball: this.makeBallAtCenter(),
      simTime: 0,
      countdownTimer: 0,
      lastScoredOn: 'left', // first serve goes toward left (p1)
    };
  }

  private makeBallAtCenter(): Ball {
    return {
      x: W / 2, y: H / 2,
      vx: 0, vy: 0, spin: 0,
      held: true,
      trail: [],
    };
  }

  reseed(seed: number): void {
    this.rng.reseed(seed);
  }

  resetToTitle(seed?: number): void {
    if (seed !== undefined) this.rng.reseed(seed);
    this.state = this.makeInitialState();
  }

  startMatch(mode: GameMode): void {
    this.state.mode = mode;
    this.state.screen = 'countdown';
    this.state.score = { p1: 0, p2: 0 };
    this.state.winner = null;
    this.state.lastScoredOn = 'left'; // first serve toward p1
    this.state.paddles.left  = { cy: 360, vy: 0 };
    this.state.paddles.right = { cy: 360, vy: 0 };
    this.state.ball = this.makeBallAtCenter();
    this.state.countdownTimer = 1.0;
    this.state.simTime = 0;
  }

  serveBallNow(): void {
    const { state } = this;
    if (state.screen !== 'countdown' && state.screen !== 'playing') return;
    state.screen = 'playing';
    state.countdownTimer = 0;
    this.launchBall();
  }

  private launchBall(): void {
    const { state } = this;
    const towardLeft = state.lastScoredOn === 'left';
    // Angle within +/-25deg of horizontal (5-25deg range to avoid flat shots)
    const absAngle = this.rng.range(5, 25) * Math.PI / 180;
    const angle = (this.rng.next() > 0.5 ? 1 : -1) * absAngle;
    const speed = SERVE_SPEED;
    const dirX = towardLeft ? -1 : 1;
    state.ball = {
      x: W / 2, y: H / 2,
      vx: dirX * speed * Math.cos(angle),
      vy: speed * Math.sin(angle),
      spin: 0,
      held: false,
      trail: [],
    };
  }

  startCountdown(receiver: Side): void {
    const { state } = this;
    state.lastScoredOn = receiver;
    state.screen = 'countdown';
    state.countdownTimer = 1.0;
    state.ball = this.makeBallAtCenter();
  }

  /** Advance the simulation by exactly one fixed tick. */
  step(): void {
    const { state } = this;
    if (state.screen !== 'playing' && state.screen !== 'countdown') return;

    state.simTime += DT;

    if (state.screen === 'countdown') {
      state.countdownTimer -= DT;
      if (state.countdownTimer <= 0) {
        state.screen = 'playing';
        this.launchBall();
      }
      return;
    }

    // state.screen === 'playing'
    this.stepPaddles();
    this.stepBall();
  }

  private stepPaddles(): void {
    const { state } = this;
    for (const side of ['left', 'right'] as Side[]) {
      const pad = state.paddles[side];
      pad.cy += pad.vy * DT;
      pad.cy = Math.max(PAD_CY_MIN, Math.min(PAD_CY_MAX, pad.cy));
    }
  }

  private stepBall(): void {
    const { state } = this;
    const ball = state.ball;
    if (ball.held) return;

    // 1. Apply spin (lateral acceleration perpendicular to velocity)
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0.001) {
      const perpX = -ball.vy / speed;
      const perpY = ball.vx / speed;
      ball.vx += perpX * ball.spin * DT;
      ball.vy += perpY * ball.spin * DT;
    }

    // 2. Decay spin: half-life 0.8s
    ball.spin *= Math.pow(0.5, DT / 0.8);

    // 3. Advance position
    ball.x += ball.vx * DT;
    ball.y += ball.vy * DT;

    // 4. Record trail
    ball.trail.push({ t: state.simTime, x: ball.x, y: ball.y });
    // Trim old trail points
    const cutoff = state.simTime - TRAIL_DURATION;
    let i = 0;
    while (i < ball.trail.length && ball.trail[i].t < cutoff) i++;
    if (i > 0) ball.trail.splice(0, i);
    if (ball.trail.length > MAX_TRAIL) ball.trail.splice(0, ball.trail.length - MAX_TRAIL);

    // 5. Wall collisions (top and bottom)
    if (ball.y - BALL_R < 0) {
      ball.y = BALL_R;
      ball.vy = Math.abs(ball.vy);
      this.onWallHit?.();
    }
    if (ball.y + BALL_R > H) {
      ball.y = H - BALL_R;
      ball.vy = -Math.abs(ball.vy);
      this.onWallHit?.();
    }

    // 6. Obstacle collisions
    for (const obs of OBSTACLES) {
      this.resolveObstacle(ball, obs.cx, obs.cy, obs.hw, obs.hh);
    }

    // 7. Paddle collisions
    this.resolvePaddle(ball, 'left');
    this.resolvePaddle(ball, 'right');

    // 8. Goal detection
    if (ball.x < 0) {
      // Ball passed left edge → p2 scores
      state.score.p2++;
      this.onScore?.();
      this.handlePostScore('left');
    } else if (ball.x > W) {
      // Ball passed right edge → p1 scores
      state.score.p1++;
      this.onScore?.();
      this.handlePostScore('right');
    }
  }

  private handlePostScore(scoredOnSide: Side): void {
    const winner = this.checkWin();
    if (winner) {
      this.state.winner = winner;
      this.state.screen = 'matchover';
      this.onMatchOver?.();
    } else {
      this.startCountdown(scoredOnSide);
    }
  }

  private checkWin(): Side | null {
    const { p1, p2 } = this.state.score;
    const mx = Math.max(p1, p2);
    if (mx < 11) return null;
    if (Math.abs(p1 - p2) < 2) return null;
    return p1 > p2 ? 'left' : 'right';
  }

  private resolveObstacle(
    ball: Ball,
    ox: number, oy: number, hw: number, hh: number
  ): void {
    // Closest point on AABB to ball center
    const cx = Math.max(ox - hw, Math.min(ball.x, ox + hw));
    const cy = Math.max(oy - hh, Math.min(ball.y, oy + hh));
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const d2 = dx * dx + dy * dy;

    if (d2 >= BALL_R * BALL_R) return;

    const d = Math.sqrt(d2);
    let nx: number, ny: number;

    if (d < 0.0001) {
      // Ball center inside AABB: push out on shortest axis
      const overlapX = hw - Math.abs(ball.x - ox);
      const overlapY = hh - Math.abs(ball.y - oy);
      if (overlapX < overlapY) {
        nx = ball.x > ox ? 1 : -1;
        ny = 0;
      } else {
        nx = 0;
        ny = ball.y > oy ? 1 : -1;
      }
      ball.x += nx * (BALL_R + (overlapX < overlapY ? overlapX : overlapY));
      ball.y += ny * (BALL_R + (overlapX < overlapY ? overlapX : overlapY));
    } else {
      nx = dx / d;
      ny = dy / d;
      ball.x += nx * (BALL_R - d);
      ball.y += ny * (BALL_R - d);
    }

    // Reflect: face hit determined by normal direction
    if (Math.abs(nx) >= Math.abs(ny)) {
      // Left/right face → flip vx
      if (nx > 0) ball.vx = Math.abs(ball.vx);
      else ball.vx = -Math.abs(ball.vx);
    } else {
      // Top/bottom face → flip vy
      if (ny > 0) ball.vy = Math.abs(ball.vy);
      else ball.vy = -Math.abs(ball.vy);
    }
    // Spin persists across obstacle bounces
    this.onObstacleHit?.();
  }

  private resolvePaddle(ball: Ball, side: Side): void {
    const pad = this.state.paddles[side];
    const x1 = side === 'left' ? L_PAD_X1 : R_PAD_X1;
    const x2 = side === 'left' ? L_PAD_X2 : R_PAD_X2;
    const pcx = (x1 + x2) / 2;

    // Only trigger when ball is moving toward paddle
    const movingToward = side === 'left' ? ball.vx < 0 : ball.vx > 0;
    if (!movingToward) return;

    // AABB overlap check
    if (ball.x + BALL_R <= x1) return;
    if (ball.x - BALL_R >= x2) return;
    if (ball.y + BALL_R <= pad.cy - PAD_HH) return;
    if (ball.y - BALL_R >= pad.cy + PAD_HH) return;

    // Paddle bounce mechanics
    const offset = Math.max(-1, Math.min(1, (ball.y - pad.cy) / PAD_HH));
    const theta = offset * (55 * Math.PI / 180);
    const currentSpeed = Math.hypot(ball.vx, ball.vy);
    const newSpeed = Math.min(currentSpeed * SPEED_MULT, MAX_SPEED);
    const dirX = side === 'left' ? 1 : -1; // toward opponent
    ball.vx = dirX * newSpeed * Math.cos(theta);
    ball.vy = newSpeed * Math.sin(theta);

    // Impart spin from paddle motion
    ball.spin = Math.max(-900, Math.min(900, ball.spin + pad.vy * 0.85));

    // Push ball out of paddle
    if (side === 'left') {
      ball.x = Math.max(ball.x, x2 + BALL_R);
    } else {
      ball.x = Math.min(ball.x, x1 - BALL_R);
    }

    this.onPaddleHit?.();
  }

  snapshot() {
    const { state } = this;
    return {
      version: 1 as const,
      screen: state.screen,
      mode: state.mode,
      score: { ...state.score },
      winner: state.winner,
      muted: state.muted,
      paddles: {
        left:  { cy: state.paddles.left.cy,  vy: state.paddles.left.vy  },
        right: { cy: state.paddles.right.cy, vy: state.paddles.right.vy },
      },
      ball: {
        x: state.ball.x,
        y: state.ball.y,
        vx: state.ball.vx,
        vy: state.ball.vy,
        speed: Math.hypot(state.ball.vx, state.ball.vy),
        spin: state.ball.spin,
        held: state.ball.held,
      },
      simTime: state.simTime,
    };
  }
}
