# Carom

A neon top-down paddle duel that runs entirely in the browser. Two paddles face each other across a dark field while a ball ricochets between them, off the walls, and off a pair of fixed mid-field obstacles. Score when the ball passes the far edge behind your opponent's paddle.

The defining mechanic is **spin**: moving your paddle as the ball hits curves its flight afterward. Skilled play is about shaping the ball's path around the obstacles, not just blocking.

## Controls

### Solo (Player vs CPU)
| Key | Action |
|---|---|
| `W` / `S` or `↑` / `↓` | Move paddle |
| `P` or `Esc` | Pause / Resume |
| `M` | Toggle mute |

### Versus (Two players, shared keyboard)
| Key | Action |
|---|---|
| `W` / `S` | Player 1 (left paddle) |
| `↑` / `↓` | Player 2 (right paddle) |
| `P` or `Esc` | Pause / Resume |
| `M` | Toggle mute |

### Menus
`↑` / `↓` or `W` / `S` navigate, `Enter` / `Space` confirm, `Esc` goes back.

### Debug overlay
`` ` `` (backtick) toggles the live debug overlay.

## Rules
- First to **11 points** wins, with a lead of at least **2**.
- At 10–10, play continues until one player leads by 2.
- After each point the ball re-serves toward the player who was scored on.

## Install dependencies

```bash
npm ci
```

## Development

```bash
npm run dev
```

Opens a Vite dev server (default: http://localhost:5173).

## Production build

```bash
npm run build
```

Produces the static site in `dist/`. Serve that directory from any static file server:

```bash
npm run preview
```

## Automation API

The game exposes `window.__carom` for scripting and testing:

```js
// Core
__carom.version         // 1
__carom.reset({ seed }) // reset to title, seed RNG, switch to manual stepping
__carom.step(120)       // advance 120 ticks (= 1 second at 120 Hz)
__carom.setAutoStep(true)  // hand clock back to animation loop
__carom.snapshot()      // read current state (no side effects)

// Setup
__carom.startMatch('solo' | 'versus')
__carom.serve()
__carom.setScore(p1, p2)
__carom.setPaddle('left' | 'right', { cy, vy })
__carom.setBall(0, { x, y, vx, vy, spin })
__carom.setAiControl(true | false)

// Input injection
__carom.keyDown('ArrowUp')
__carom.keyUp('ArrowUp')
__carom.press('Enter')
```
