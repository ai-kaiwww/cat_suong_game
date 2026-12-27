// Chụp cận cảnh nhân vật và quái
import { chromium } from 'playwright-core';
const out = process.argv[2]; const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const seen = new Set(); p.on('console', (m) => { const t = m.text().slice(0, 900); if (m.type() === 'log' || seen.has(t) || t.includes('404') || t.includes('[vite]')) return; seen.add(t); console.log(t); }); p.on('pageerror', (e) => console.log('ERR', e.stack?.slice(0, 500)));
await p.goto('http://localhost:5188/?bot&hold'); await p.waitForFunction(() => window.READY, null, { timeout: 60000 });
await p.evaluate(() => { document.getElementById('load')?.remove(); G.begin('free'); G.hud.e.hud.style.display = 'none'; G.fx.wind.visible = false;
  window.look = (e, t, f = 40) => { G.camera.position.set(...e); G.camera.up.set(0, 1, 0); G.camera.fov = f; G.camera.updateProjectionMatrix(); G.camera.lookAt(...t); G.camera.updateMatrixWorld(); G.post.first = true; G.post.speed = 0; G.post.playerDist = .5; for (let i = 0; i < 2; i++) G.draw(1 / 60); };
  window.hunt = (st, v, o = {}) => { const P = G.player, pos = new P.pos.constructor(...(o.pos || [20, 60, 200])); P.pos.copy(pos); P.vel.set(...v); for (let i = 0; i < 50; i++) { G.time += 1 / 60; const sp = P.vel.length(); P.model.update({ state: st, pos: P.pos, vel: P.vel, speed: sp, vy: v[1], time: G.time, lean: 0, swing: o.sw || 0, hand: 0, up: P.up.set(...(o.up || [0, 1, 0])), fw: P.fw.set(...(o.fw || [0, 0, 1])), aimL: o.aim ? new P.pos.constructor(...o.aim) : null, aimR: null }, 1 / 60); } }; });
const shot = async (n) => p.screenshot({ path: `${out}/${n}.png` });
await p.evaluate(() => { hunt('ground', [0, 0, 0]); look([20.9, 61.4, 203.4], [20, 61.0, 200], 36); }); await shot('h_front');
await p.evaluate(() => look([18.9, 61.7, 196.6], [20, 61.0, 200], 36)); await shot('h_back');
await p.evaluate(() => { hunt('ground', [0, 0, 14]); look([16.8, 61.3, 198.9], [20, 61.0, 200], 36); }); await shot('h_run');
await p.evaluate(() => { hunt('swing', [8, 6, 46], { aim: [34, 92, 224], up: [.25, .9, .3], sw: .4 }); look([15.5, 60.4, 196.6], [20.2, 61.1, 200.3], 38); }); await shot('h_swing');
await p.evaluate(() => { G.giants.clear(); G.player.pos.set(0, 200, 0); const g = G.giants.spawn('linh', [[0, 150], [0, 0]]), k = G.giants.spawn('ganh', [[-24, 190], [-24, 0]]), t = G.giants.spawn('than', [[14, 250], [0, 0]]); for (const x of [g, k, t]) { x.st = 'walk'; x.rise = 1; } for (let i = 0; i < 100; i++) { G.time += 1 / 60; G.giants.update(1 / 60, G.time, { pos: G.player.pos, vel: G.player.vel, hp: 0, dead: true, center: (o) => o.copy(G.player.pos), hurt() {} }); } look([10, 7, 108], [0, 15, 160], 62); }); await shot('g_all');
await p.evaluate(() => { const g = G.giants.list[0]; look([g.pos.x - 13, 12, g.pos.z - 17], [g.pos.x, 9.5, g.pos.z], 52); }); await shot('g_near');
await b.close();
