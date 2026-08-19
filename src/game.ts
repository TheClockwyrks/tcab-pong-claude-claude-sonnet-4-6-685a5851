import { Sim, DT } from './sim';
import { Audio } from './audio';
import { Renderer } from './renderer';
import type { GameMode, Side } from './types';

const PAD_SPEED = 720;    // player paddle px/s
const AI_SPEED = 560;     // AI max px/s
const AI_RETURN_SPEED = 260; // AI return-to-center speed
const AI_DEADZONE = 10;
const AI_REACT_INTERVAL = 0.12;

export class Game {
  private sim: Sim;
  private audio: Audio;
  private renderer: Renderer;

  // Input state (from keyboard or injected keys)
  private keys = new Set<string>();

  // Menu selection
  menuSel = 0;   // title menu (0=SOLO,1=VERSUS,2=HOW TO PLAY)
  pauseSel = 0;  // pause menu (0=RESUME,1=RESTART,2=QUIT)
  overSel = 0;   // match-over menu (0=PLAY AGAIN,1=MENU)

  // rAF
  private rafId = 0;
  private lastTs = 0;
  private accumulated = 0;

  // Step control
  private autoStep = true;

  // Driver control (from __carom API)
  private driverControlled = false;
  private aiControlled = false; // setAiControl(true) in solo

  // Driver-set paddle velocities
  private driverLeftVy = 0;
  private driverRightVy = 0;

  // AI state
  private aiTargetY = 360;
  private aiReactTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.sim = new Sim();
    this.audio = new Audio();
    this.renderer = new Renderer(canvas);

    this.sim.onPaddleHit    = () => { if (!this.sim.state.muted) this.audio.paddleHit(); };
    this.sim.onWallHit      = () => { if (!this.sim.state.muted) this.audio.wallHit(); };
    this.sim.onObstacleHit  = () => { if (!this.sim.state.muted) this.audio.obstacleHit(); };
    this.sim.onScore        = () => { if (!this.sim.state.muted) this.audio.score(); };

    this.bindKeys();
    this.loop(0);
  }

  // ─── Main loop ──────────────────────────────────────────────────────────────

  private loop = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    if (this.autoStep) {
      const elapsed = Math.min((ts - this.lastTs) / 1000, 0.1); // cap at 100ms
      this.accumulated += elapsed;
      while (this.accumulated >= DT) {
        this.runOneStep();
        this.accumulated -= DT;
      }
    }
    this.lastTs = ts;

    this.renderer.render(
      this.sim.state,
      this.menuSel,
      this.pauseSel,
      this.overSel,
    );
  };

  /** Run exactly one simulation tick, computing paddle velocities first. */
  private runOneStep(): void {
    const { state } = this.sim;
    if (state.screen !== 'playing' && state.screen !== 'countdown') return;

    if (this.driverControlled) {
      state.paddles.left.vy  = this.driverLeftVy;
      if (this.aiControlled && state.mode === 'solo') {
        this.computeAIVy();
        // AI vy is set inside computeAIVy on state.paddles.right
      } else {
        state.paddles.right.vy = this.driverRightVy;
      }
    } else {
      // Normal player/AI control
      state.paddles.left.vy = this.playerVy('left');
      if (state.mode === 'solo') {
        this.computeAIVy();
      } else {
        state.paddles.right.vy = this.playerVy('right');
      }
    }

    this.sim.step();
  }

  private playerVy(side: Side): number {
    if (side === 'left') {
      const up   = this.keys.has('KeyW') || this.keys.has('ArrowUp');
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
      // In versus mode ArrowUp/Down belong to player 2
      if (this.sim.state.mode === 'versus') {
        const upV   = this.keys.has('KeyW');
        const downV = this.keys.has('KeyS');
        if (upV && !downV) return -PAD_SPEED;
        if (downV && !upV) return PAD_SPEED;
        return 0;
      }
      if (up && !down) return -PAD_SPEED;
      if (down && !up) return PAD_SPEED;
      return 0;
    } else {
      // Player 2: Arrow keys only
      const up   = this.keys.has('ArrowUp');
      const down = this.keys.has('ArrowDown');
      if (up && !down) return -PAD_SPEED;
      if (down && !up) return PAD_SPEED;
      return 0;
    }
  }

  private computeAIVy(): void {
    const ball = this.sim.state.ball;
    const pad  = this.sim.state.paddles.right;

    this.aiReactTimer -= DT;
    if (this.aiReactTimer <= 0) {
      this.aiReactTimer = AI_REACT_INTERVAL;
      if (!ball.held && ball.vx > 0) {
        this.aiTargetY = ball.y;
      } else {
        this.aiTargetY = 360;
      }
    }

    const dy = this.aiTargetY - pad.cy;
    const speed = (!ball.held && ball.vx > 0) ? AI_SPEED : AI_RETURN_SPEED;
    if (Math.abs(dy) > AI_DEADZONE) {
      pad.vy = Math.sign(dy) * speed;
    } else {
      pad.vy = 0;
    }
  }

  // ─── Keyboard ────────────────────────────────────────────────────────────────

  private bindKeys(): void {
    window.addEventListener('keydown', (e) => {
      this.handleKey(e.code, true);
    });
    window.addEventListener('keyup', (e) => {
      this.handleKey(e.code, false);
    });
  }

  private handleKey(code: string, down: boolean): void {
    const { state } = this.sim;

    // Mute: always
    if (down && code === 'KeyM') {
      state.muted = !state.muted;
    }

    // Debug overlay toggle
    if (down && code === 'Backquote') {
      this.renderer.toggleDebug();
      return;
    }

    // Movement keys: track held state regardless (for injected input)
    if (down) {
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }

    // One-shot actions only on keydown
    if (!down) return;

    // Audio unlock on any interaction
    this.audio.unlock();

    switch (state.screen) {
      case 'title':
        this.handleTitleKey(code);
        break;
      case 'howto':
        if (code === 'Enter' || code === 'Space' || code === 'Escape') {
          state.screen = 'title';
        }
        break;
      case 'playing':
      case 'countdown':
        if (code === 'Escape' || code === 'KeyP') {
          this.pause();
        }
        break;
      case 'paused':
        this.handlePauseKey(code);
        break;
      case 'matchover':
        this.handleMatchOverKey(code);
        break;
    }
  }

  private handleTitleKey(code: string): void {
    const items = 3;
    if (code === 'ArrowUp' || code === 'KeyW') {
      this.menuSel = (this.menuSel - 1 + items) % items;
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      this.menuSel = (this.menuSel + 1) % items;
    } else if (code === 'Enter' || code === 'Space') {
      this.confirmTitle();
    }
  }

  private confirmTitle(): void {
    if (this.menuSel === 0) {
      this.beginMatch('solo');
    } else if (this.menuSel === 1) {
      this.beginMatch('versus');
    } else {
      this.sim.state.screen = 'howto';
    }
  }

  private beginMatch(mode: GameMode): void {
    this.driverControlled = false;
    this.aiControlled = false;
    this.driverLeftVy = 0;
    this.driverRightVy = 0;
    this.aiTargetY = 360;
    this.aiReactTimer = 0;
    this.pauseSel = 0;
    this.overSel = 0;
    this.sim.startMatch(mode);
  }

  private pause(): void {
    this.sim.state.screen = 'paused';
    this.pauseSel = 0;
  }

  private handlePauseKey(code: string): void {
    const items = 3;
    if (code === 'ArrowUp' || code === 'KeyW') {
      this.pauseSel = (this.pauseSel - 1 + items) % items;
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      this.pauseSel = (this.pauseSel + 1) % items;
    } else if (code === 'Enter' || code === 'Space') {
      this.confirmPause();
    } else if (code === 'Escape' || code === 'KeyP') {
      this.sim.state.screen = 'playing'; // resume
    }
  }

  private confirmPause(): void {
    if (this.pauseSel === 0) {
      this.sim.state.screen = 'playing';
    } else if (this.pauseSel === 1) {
      this.beginMatch(this.sim.state.mode);
    } else {
      this.sim.state.screen = 'title';
    }
  }

  private handleMatchOverKey(code: string): void {
    const items = 2;
    if (code === 'ArrowUp' || code === 'KeyW') {
      this.overSel = (this.overSel - 1 + items) % items;
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      this.overSel = (this.overSel + 1) % items;
    } else if (code === 'Enter' || code === 'Space') {
      this.confirmMatchOver();
    } else if (code === 'Escape') {
      this.sim.state.screen = 'title';
    }
  }

  private confirmMatchOver(): void {
    if (this.overSel === 0) {
      this.beginMatch(this.sim.state.mode);
    } else {
      this.sim.state.screen = 'title';
    }
  }

  // ─── __carom API ────────────────────────────────────────────────────────────

  apiReset(seed?: number): void {
    this.autoStep = false;
    this.accumulated = 0;
    this.driverControlled = false;
    this.aiControlled = false;
    this.driverLeftVy = 0;
    this.driverRightVy = 0;
    this.aiTargetY = 360;
    this.aiReactTimer = 0;
    this.menuSel = 0;
    this.pauseSel = 0;
    this.overSel = 0;
    this.sim.resetToTitle(seed);
  }

  apiStep(ticks: number): void {
    if (!Number.isInteger(ticks) || ticks < 0) {
      throw new Error(`step(): ticks must be a non-negative integer, got ${ticks}`);
    }
    this.autoStep = false;
    this.accumulated = 0;
    for (let i = 0; i < ticks; i++) {
      this.runOneStep();
    }
  }

  apiSetAutoStep(enabled: boolean): void {
    this.autoStep = enabled;
    if (enabled) {
      this.lastTs = performance.now();
      this.accumulated = 0;
    }
  }

  apiSnapshot() {
    return this.sim.snapshot();
  }

  apiStartMatch(mode: GameMode): void {
    this.driverControlled = true;
    this.aiControlled = false;
    this.driverLeftVy = 0;
    this.driverRightVy = 0;
    this.beginMatch(mode);
  }

  apiServe(): void {
    this.driverControlled = true;
    this.sim.serveBallNow();
  }

  apiSetScore(p1: number, p2: number): void {
    this.driverControlled = true;
    this.sim.state.score = { p1, p2 };
  }

  apiSetPaddle(side: Side, state: { cy?: number; vy?: number }): void {
    this.driverControlled = true;
    const pad = this.sim.state.paddles[side];
    if (state.cy !== undefined) pad.cy = Math.max(55, Math.min(665, state.cy));
    if (state.vy !== undefined) {
      if (side === 'left') this.driverLeftVy = state.vy;
      else this.driverRightVy = state.vy;
      pad.vy = state.vy;
    }
  }

  apiSetBall(index: number, state: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }): void {
    this.driverControlled = true;
    if (index !== 0) throw new Error('setBall(): only index 0 is valid');
    const b = this.sim.state.ball;
    if (state.x  !== undefined) b.x    = state.x;
    if (state.y  !== undefined) b.y    = state.y;
    if (state.vx !== undefined) b.vx   = state.vx;
    if (state.vy !== undefined) b.vy   = state.vy;
    if (state.spin !== undefined) b.spin = state.spin;
  }

  apiSetAiControl(enabled: boolean): void {
    this.driverControlled = true;
    this.aiControlled = enabled;
  }

  apiKeyDown(code: string): void {
    this.handleKey(code, true);
  }

  apiKeyUp(code: string): void {
    this.handleKey(code, false);
  }

  apiPress(code: string): void {
    this.apiKeyDown(code);
    this.apiKeyUp(code);
  }
}
