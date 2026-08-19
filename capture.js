import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join, extname } from 'path';

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function serve(dir, port) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let p = req.url === '/' ? '/index.html' : req.url;
      const filePath = join(dir, p.split('?')[0]);
      if (existsSync(filePath)) {
        const ext = extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain' });
        res.end(readFileSync(filePath));
      } else {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(port, () => resolve(server));
  });
}

(async () => {
  const server = await serve(join(process.cwd(), 'dist'), 7777);
  console.log('Server on http://localhost:7777');

  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  // ── Title screenshot ───────────────────────────────────────────────────────
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto('http://localhost:7777');
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'proof/title.png' });
    console.log('✓ proof/title.png');
    await page.close();
  }

  // ── Gameplay screenshot ────────────────────────────────────────────────────
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto('http://localhost:7777');
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      window.__carom.reset({ seed: 42 });
      window.__carom.startMatch('versus');
      window.__carom.setScore(5, 3);
      // Place paddles
      window.__carom.setPaddle('left',  { cy: 310, vy: 0 });
      window.__carom.setPaddle('right', { cy: 400, vy: 0 });
      // Serve and let a few ticks run so ball has a trail
      window.__carom.serve();
      window.__carom.step(60); // half a second of sim
      window.__carom.setAutoStep(false);
    });

    await page.waitForTimeout(200);
    await page.screenshot({ path: 'proof/gameplay.png' });
    console.log('✓ proof/gameplay.png');
    await page.close();
  }

  // ── Game-over screenshot ───────────────────────────────────────────────────
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto('http://localhost:7777');
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      window.__carom.reset({ seed: 7 });
      window.__carom.startMatch('solo');
      window.__carom.setScore(11, 8);
      // Force the game into matchover by scoring one more for p1
      // Place ball on right side moving right (will score for p1)
      window.__carom.serve();
      window.__carom.setBall(0, { x: 1270, y: 360, vx: 600, vy: 0, spin: 0 });
      window.__carom.step(10);
    });

    await page.waitForTimeout(200);
    await page.screenshot({ path: 'proof/game-over.png' });
    console.log('✓ proof/game-over.png');
    await page.close();
  }

  // ── Rally video ────────────────────────────────────────────────────────────
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: 'proof/', size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    await page.goto('http://localhost:7777');
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      window.__carom.reset({ seed: 99 });
      window.__carom.startMatch('versus');
      window.__carom.setScore(3, 2);
      window.__carom.setPaddle('left',  { cy: 360, vy: 0 });
      window.__carom.setPaddle('right', { cy: 360, vy: 0 });
      window.__carom.serve();
      window.__carom.setAutoStep(true);
    });

    // Let it play in real-time for ~4 seconds
    await page.waitForTimeout(4500);

    await context.close(); // flushes video

    // Rename the auto-named video to rally.webm
    const { readdirSync, renameSync } = await import('fs');
    const vids = readdirSync('proof').filter(f => f.endsWith('.webm'));
    if (vids.length > 0) {
      renameSync(join('proof', vids[0]), 'proof/rally.webm');
      console.log('✓ proof/rally.webm');
    } else {
      console.log('⚠ No webm found');
    }
  }

  await browser.close();
  server.close();
  console.log('Done.');
})();
