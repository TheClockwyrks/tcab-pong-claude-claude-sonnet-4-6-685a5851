import { Game } from './game';
import type { GameMode, Side } from './types';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game(canvas);

window.__carom = {
  version: 1,

  reset(options?: { seed?: number }) {
    game.apiReset(options?.seed);
  },

  step(ticks: number) {
    game.apiStep(ticks);
  },

  setAutoStep(enabled: boolean) {
    game.apiSetAutoStep(enabled);
  },

  snapshot() {
    return game.apiSnapshot();
  },

  startMatch(mode: GameMode) {
    game.apiStartMatch(mode);
  },

  serve() {
    game.apiServe();
  },

  setScore(p1: number, p2: number) {
    game.apiSetScore(p1, p2);
  },

  setPaddle(side: Side, state: { cy?: number; vy?: number }) {
    game.apiSetPaddle(side, state);
  },

  setBall(index: number, state: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }) {
    game.apiSetBall(index, state);
  },

  setAiControl(enabled: boolean) {
    game.apiSetAiControl(enabled);
  },

  keyDown(code: string) {
    game.apiKeyDown(code);
  },

  keyUp(code: string) {
    game.apiKeyUp(code);
  },

  press(code: string) {
    game.apiPress(code);
  },
};

// Extend the Window interface to include __carom
declare global {
  interface Window {
    __carom: {
      version: number;
      reset(options?: { seed?: number }): void;
      step(ticks: number): void;
      setAutoStep(enabled: boolean): void;
      snapshot(): ReturnType<typeof game.apiSnapshot>;
      startMatch(mode: GameMode): void;
      serve(): void;
      setScore(p1: number, p2: number): void;
      setPaddle(side: Side, state: { cy?: number; vy?: number }): void;
      setBall(index: number, state: { x?: number; y?: number; vx?: number; vy?: number; spin?: number }): void;
      setAiControl(enabled: boolean): void;
      keyDown(code: string): void;
      keyUp(code: string): void;
      press(code: string): void;
    };
  }
}
