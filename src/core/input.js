// Bàn phím + chuột (khoá con trỏ). Trạng thái đọc mỗi khung hình; bot thử nghiệm có thể ghi thẳng vào đây.
export class Input {
  constructor(el) {
    this.keys = new Set(); this.mx = 0; this.my = 0; this.lmb = false; this.rmb = false; this.pressed = new Set(); this.locked = false; this.sens = 1; this.invert = false; this.enabled = false; this.onLock = null;
    addEventListener('keydown', (e) => { if (e.repeat) return; if (this.enabled && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); this.keys.add(e.code); this.pressed.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', (e) => { if (!this.enabled) return; if (e.button === 0) { this.lmb = true; this.pressed.add('LMB'); } if (e.button === 2) { this.rmb = true; this.pressed.add('RMB'); } if (e.button === 1) { this.pressed.add('MMB'); e.preventDefault(); } if (!this.locked) this.lock(el); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.enabled || !this.locked) return; const c = (v) => Math.max(-180, Math.min(180, v)); this.mx += c(e.movementX); this.my += c(e.movementY); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) this.clear(); this.onLock?.(this.locked); }); this.el = el;
  }
  lock(el = this.el) { try { const p = el.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => el.requestPointerLock()?.catch?.(() => {})); } catch { /* trình duyệt cũ */ } }
  unlock() { document.exitPointerLock?.(); }
  clear() { this.keys.clear(); this.pressed.clear(); this.lmb = this.rmb = false; }
  down(...k) { return k.some((c) => this.keys.has(c)); }
  hit(...k) { return k.some((c) => this.pressed.has(c)); }
  end() { this.pressed.clear(); this.mx = this.my = 0; }
}
