import '@fontsource-variable/big-shoulders';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import './ui/style.css';
import { Game } from './game/game.js';

const ui = document.getElementById('ui'), ld = document.createElement('div'); ld.id = 'load'; ld.innerHTML = '<div class="pan"><h1>CẮT<br>SƯƠNG</h1><p>Đang thắp đèn cho thành phố…</p><button class="pri">&nbsp;</button><button>&nbsp;</button><button>&nbsp;</button></div>'; document.body.append(ld);
const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
try {
  const VN = 'PHỞTRÀSENLÒRÈNĐÈNLỒNGCÀPHÊTHUỐCNAMBÁNHMÌTƠLỤAGỐMSỨNHÀSÁCHRƯỢUNẾPCHÈMẮMNGONĐỒNGHỒMAYĐONHÃNHẠCCẮTSƯƠNGđợtngườiạ';
  await Promise.all([document.fonts.load('900 40px "Big Shoulders Variable"', VN), document.fonts.load('600 16px "Be Vietnam Pro"', VN)]).catch(() => {}); await paint();
  const g = new Game(document.getElementById('game')); window.G = g; await g.warm(); g.menu(); const q = new URLSearchParams(location.search); if (q.has('bot')) g.bot = true;
  if (!q.has('hold')) { const loop = (t) => { g.tick(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); } ld.classList.add('off'); setTimeout(() => ld.remove(), 900); document.title = 'Cắt Sương'; window.READY = true;
} catch (e) { console.error(e); ld.querySelector('p').textContent = 'Không khởi động được đồ họa. Hãy dùng Chrome, Edge hoặc Safari bản mới và bật tăng tốc phần cứng.'; }
