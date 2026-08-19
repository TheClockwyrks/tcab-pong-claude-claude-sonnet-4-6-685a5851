export type GameScreen = 'title' | 'howto' | 'countdown' | 'playing' | 'paused' | 'matchover';
export type GameMode = 'solo' | 'versus';
export type Side = 'left' | 'right';

export interface TrailPoint {
  t: number; // simTime when recorded
  x: number;
  y: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  held: boolean;
  trail: TrailPoint[];
}

export interface Paddle {
  cy: number; // center y, clamped [55, 665]
  vy: number; // vertical velocity px/s (set each step before physics)
}

export interface SimState {
  screen: GameScreen;
  mode: GameMode;
  score: { p1: number; p2: number };
  winner: Side | null;
  muted: boolean;
  paddles: { left: Paddle; right: Paddle };
  ball: Ball;
  simTime: number;
  countdownTimer: number;
  lastScoredOn: Side; // who receives the next serve
}

export interface Snapshot {
  version: 1;
  screen: GameScreen;
  mode: GameMode;
  score: { p1: number; p2: number };
  winner: Side | null;
  muted: boolean;
  paddles: {
    left: { cy: number; vy: number };
    right: { cy: number; vy: number };
  };
  ball: { x: number; y: number; vx: number; vy: number; speed: number; spin: number; held: boolean };
  simTime: number;
}
