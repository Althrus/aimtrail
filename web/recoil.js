/*! AimRecoil — visualisasi pola tarikan recoil / spray pattern saat menahan klik */
(function (root) {
'use strict';

const TRIG = { left: 1, right: 2, middle: 4, x1: 8, x2: 16 };

const DEFAULTS = {
  trigger: 'left', sensitivity: 0.35, invertX: false, invertY: false,
  ghosts: 2, showDots: true, dotMs: 100, showStats: true, showGrid: true,
  size: 240, lineWidth: 3.5, scale: 1, posX: 94, posY: 50,
  autoHide: false, autoHideSec: 5,
  wm: true, wmPos: 'br', wmOpacity: 0.65, wmScale: 1, wmMargin: 18
};

class RecoilTrack {
  constructor(cfg) { this.setConfig(cfg || {}); this.reset(); }
  setConfig(c) { this.cfg = Object.assign({}, DEFAULTS, c); }
  reset() {
    this.down = false; this.cur = null; this.history = [];
    this.hx = 0; this.hy = 0; this.lastAct = 0;
  }

  buttons(mask, now) {
    const on = (mask & TRIG[this.cfg.trigger]) !== 0;
    if (on === this.down) return;
    this.down = on; this.lastAct = now || 0;
    if (on) {
      this.hx = 0; this.hy = 0;
      this.cur = { pts: [{ x: 0, y: 0, t: this.lastAct }], start: this.lastAct, end: 0, minX: 0, maxX: 0, maxY: 0 };
    } else if (this.cur) {
      this.cur.end = this.lastAct;
      if (this.cur.pts.length > 1) {
        this.history.push(this.cur);
        while (this.history.length > Math.max(1, this.cfg.ghosts + 1)) this.history.shift();
      }
      this.cur = null;
    }
  }

  move(dx, dy, now) {
    if (!this.cur) return;
    const c = this.cfg;
    this.lastAct = now || 0;
    this.hx += dx * c.sensitivity * (c.invertX ? -1 : 1);
    this.hy += dy * c.sensitivity * (c.invertY ? -1 : 1);
    const s = this.cur, last = s.pts[s.pts.length - 1];
    if (Math.hypot(this.hx - last.x, this.hy - last.y) >= 1.2) {
      s.pts.push({ x: this.hx, y: this.hy, t: this.lastAct });
      if (s.pts.length > 600) s.pts.shift();
      if (this.hx < s.minX) s.minX = this.hx;
      if (this.hx > s.maxX) s.maxX = this.hx;
      if (Math.abs(this.hy) > Math.abs(s.maxY)) s.maxY = this.hy;
    }
  }

  activeStroke() { return this.cur || this.history[this.history.length - 1] || null; }

  stats(now) {
    const s = this.activeStroke();
    if (!s) return { dur: 0, pullY: 0, spreadX: 0, holding: false };
    const end = s.end || now || s.start;
    return {
      dur: Math.max(0, Math.round(end - s.start)),
      pullY: Math.round(s.maxY),
      spreadX: Math.round(s.maxX - s.minX),
      holding: !!this.cur
    };
  }
}

const SCHEMA = [
  { g: 'Pemicu & skala', items: [
    { k: 'trigger', l: 'Tombol pemicu', t: 'select', o: { left: 'Klik kiri', right: 'Klik kanan', middle: 'Klik tengah', x1: 'Mouse 4', x2: 'Mouse 5' } },
    { k: 'sensitivity', l: 'Skala gerak recoil', t: 'range', min: 0.05, max: 1.5, step: 0.05, u: '×' },
    { k: 'invertX', l: 'Balik kiri-kanan', t: 'check' },
    { k: 'invertY', l: 'Balik atas-bawah', t: 'check' }] },
  { g: 'Tampilan pola', items: [
    { k: 'size', l: 'Ukuran kotak radar', t: 'range', min: 140, max: 420, step: 10, u: ' px' },
    { k: 'lineWidth', l: 'Tebal garis spray', t: 'range', min: 1.5, max: 8, step: 0.5, u: ' px' },
    { k: 'ghosts', l: 'Bayangan spray sebelumnya', t: 'range', min: 0, max: 5, step: 1, u: '' },
    { k: 'showDots', l: 'Titik peluru berkala', t: 'check' },
    { k: 'dotMs', l: 'Interval titik peluru', t: 'range', min: 50, max: 250, step: 10, u: ' ms' },
    { k: 'showGrid', l: 'Garis sumbu & lingkaran bantu', t: 'check' },
    { k: 'showStats', l: 'Tampilkan ringkasan angka', t: 'check' }] },
  { g: 'Ukuran & posisi', items: [
    { k: 'scale', l: 'Skala', t: 'range', min: 0.4, max: 3, step: 0.05, u: '×' },
    { k: 'posX', l: 'Posisi horizontal', t: 'range', min: 0, max: 100, step: 1, u: '%' },
    { k: 'posY', l: 'Posisi vertikal', t: 'range', min: 0, max: 100, step: 1, u: '%' }] },
  { g: 'Perilaku', items: [
    { k: 'autoHide', l: 'Sembunyikan saat tidak dipakai', t: 'check' },
    { k: 'autoHideSec', l: 'Sembunyi setelah', t: 'range', min: 1, max: 30, step: 1, u: ' dtk' }] },
  { g: 'Watermark', items: [
    { k: 'wm', l: 'Tampilkan watermark kecil (Created by Andromache)', t: 'check' },
    { k: 'wmPos', l: 'Posisi', t: 'select', o: { br: 'Kanan bawah', bl: 'Kiri bawah', tr: 'Kanan atas', tl: 'Kiri atas' } },
    { k: 'wmOpacity', l: 'Opasitas', t: 'range', min: 0.1, max: 1, step: 0.05, p: 1 },
    { k: 'wmScale', l: 'Ukuran', t: 'range', min: 0.5, max: 3, step: 0.1, u: '×' },
    { k: 'wmMargin', l: 'Jarak dari tepi', t: 'range', min: 0, max: 80, step: 2, u: ' px' }] }
];

const CSS = `
.rc-root{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;font-family:var(--t-font,system-ui)}
.rc-wrap{position:absolute;left:0;top:0;visibility:hidden}
.rc-board{transform-origin:0 0;background:var(--t-panel);border:2px solid var(--t-border);border-radius:var(--t-radius);padding:10px 12px;color:var(--t-text);box-shadow:0 0 calc(var(--t-gs)*.5) rgba(0,0,0,.3)}
.rc-board.on{border-color:var(--t-accent);box-shadow:0 0 var(--t-gs) color-mix(in srgb,var(--t-glow) 45%,transparent)}
.rc-hdr{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--t-muted);letter-spacing:.04em;text-transform:uppercase;margin-bottom:6px}
.rc-cv{display:block;border-radius:calc(var(--t-radius)*.65);background:rgba(0,0,0,.25)}
.rc-st{display:flex;justify-content:space-between;gap:8px;margin-top:6px;font-size:12px;color:var(--t-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.rc-st b{color:var(--t-text)}
`;
let cssDone = false;
const ensureCss = () => { if (cssDone) return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; };
const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

class RecoilView {
  constructor(host, opts) {
    ensureCss();
    this.host = host; this.opts = opts || {};
    this.cfg = Object.assign({}, DEFAULTS); this.theme = null; this.tr = new RecoilTrack(this.cfg);
    this.rootEl = mk('div', 'rc-root'); host.appendChild(this.rootEl);
    this._visible = null; this._started = !(opts && opts.wait); this._dirty = false;
    this._onResize = () => this.place(); window.addEventListener('resize', this._onResize);
    this.build();
  }

  setTheme(t) { this.theme = t; this.build(); }
  start() {
    if (this._started) return;
    this._started = true;
    if (this.anim) { this.anim.show(this.theme, !!this.opts.editable); this._visible = this.anim.visible; }
  }
  setConfig(c) { this.cfg = Object.assign({}, DEFAULTS, c || {}); this.tr.setConfig(this.cfg); this.build(); }

  feed(list, now) {
    for (const e of list) {
      if (e.t === 'm') this.tr.move(e.dx, e.dy, now);
      else if (e.t === 'b') this.tr.buttons(e.b, now);
    }
    if (list.length) { this._wake(); this.schedule(); }
  }
  move(dx, dy, now) { this.tr.move(dx, dy, now); this._wake(); this.schedule(); }
  buttons(mask, now) { this.tr.buttons(mask, now); this._wake(); this.schedule(); }
  clear() { this.tr.reset(); this.schedule(); }
  _wake() { if (this.anim && this._started && !this.opts.editable && this.anim.visible === false) { this.anim.show(this.theme); this._visible = true; } }

  build() {
    const c = this.cfg;
    this.rootEl.innerHTML = '';
    const board = this.board = mk('div', 'rc-board');
    if (root.AimTheme) root.AimTheme.applyVars(board, this.theme);
    board.innerHTML = `<div class="rc-hdr"><span>Recoil</span><span class="rc-dur">0 ms</span></div>` +
      `<canvas class="rc-cv" width="${c.size * 2}" height="${c.size * 2}" style="width:${c.size}px;height:${c.size}px"></canvas>` +
      (c.showStats ? `<div class="rc-st"><span>Y <b class="rc-y">0</b></span><span>X <b class="rc-x">0</b></span></div>` : '');
    this.cv = board.querySelector('canvas');
    this.durEl = board.querySelector('.rc-dur');
    this.yEl = board.querySelector('.rc-y');
    this.xEl = board.querySelector('.rc-x');
    const wrap = this.wrap = mk('div', 'rc-wrap'); wrap.appendChild(board); this.rootEl.appendChild(wrap);
    this.anim = root.AimAnim ? root.AimAnim.make(wrap) : null;
    clearInterval(this._tm);
    this._tm = c.autoHide && !this.opts.editable ? setInterval(() => this.tickHide(), 250) : 0;
    this.place(); this.render();
    if (this.anim && !this._started) wrap.style.visibility = 'hidden';
    else if (this.anim) {
      const first = this._visible === null;
      if (this._visible === false) this.anim.hide(this.theme, true); else this.anim.show(this.theme, !first || this.opts.editable);
      this._visible = this.anim.visible;
    }
  }

  place() {
    if (!this.board) return;
    const c = this.cfg, bw = this.board.offsetWidth || (c.size + 28), bh = this.board.offsetHeight || (c.size + 68);
    const vw = this.host.clientWidth || window.innerWidth, vh = this.host.clientHeight || window.innerHeight;
    this.board.style.transform = `scale(${c.scale})`;
    const w = this.wrap.style;
    w.width = bw * c.scale + 'px'; w.height = bh * c.scale + 'px';
    w.left = ((vw - bw * c.scale) * c.posX / 100) + 'px'; w.top = ((vh - bh * c.scale) * c.posY / 100) + 'px';
  }

  tickHide() {
    if (!this.anim || !this._started || this.opts.editable) return;
    const idle = !this.tr.down && performance.now() - this.tr.lastAct > this.cfg.autoHideSec * 1000;
    if (idle) this.anim.hide(this.theme); else this.anim.show(this.theme);
    this._visible = this.anim.visible;
  }

  schedule() {
    if (this._dirty) return;
    this._dirty = true;
    (root.requestAnimationFrame || (f => setTimeout(f, 16)))(() => { this._dirty = false; this.render(); });
  }

  render() {
    const cv = this.cv, g = cv && cv.getContext('2d');
    if (!g) return;
    const c = this.cfg, W = cv.width, H = cv.height, cx = W / 2, cy = H * 0.25;
    const th = root.AimTheme ? root.AimTheme.merge(this.theme) : { accent: '#38bdf8', accent2: '#0ea5e9', text: '#e0f2fe', border: '#263243', glow: '#38bdf8' };
    g.clearRect(0, 0, W, H);

    if (c.showGrid) {
      g.save();
      g.strokeStyle = th.border; g.lineWidth = 2; g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(cx, 12); g.lineTo(cx, H - 12); g.moveTo(12, cy); g.lineTo(W - 12, cy); g.stroke();
      for (const r of [W * 0.16, W * 0.32]) { g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.stroke(); }
      g.fillStyle = th.text; g.globalAlpha = 0.7;
      g.beginPath(); g.arc(cx, cy, 5, 0, 6.2832); g.fill();
      g.restore();
    }

    const drawStroke = (s, alpha, main) => {
      if (!s || s.pts.length < 2) return;
      g.save();
      g.globalAlpha = alpha;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.lineWidth = c.lineWidth * 2 * (main ? 1 : 0.7);
      g.strokeStyle = main ? th.accent : th.accent2;
      if (main) { g.shadowColor = th.glow; g.shadowBlur = 14; }
      g.beginPath();
      s.pts.forEach((p, i) => { const x = cx + p.x * 2, y = cy + p.y * 2; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
      if (main && c.showDots && c.dotMs > 0) {
        g.shadowBlur = 0; g.fillStyle = th.text;
        let nextT = s.start + c.dotMs;
        for (const p of s.pts) {
          if (p.t >= nextT) {
            g.beginPath(); g.arc(cx + p.x * 2, cy + p.y * 2, c.lineWidth * 1.15, 0, 6.2832); g.fill();
            nextT += c.dotMs;
          }
        }
      }
      if (main) {
        const last = s.pts[s.pts.length - 1];
        g.fillStyle = th.text; g.beginPath(); g.arc(cx + last.x * 2, cy + last.y * 2, c.lineWidth * 1.7, 0, 6.2832); g.fill();
      }
      g.restore();
    };

    const hist = this.tr.history, live = this.tr.cur;
    const ghosts = live ? hist.slice(-c.ghosts) : hist.slice(-c.ghosts - 1, -1);
    ghosts.forEach((s, i) => drawStroke(s, 0.22 + 0.16 * (i + 1) / Math.max(1, ghosts.length), false));
    drawStroke(live || hist[hist.length - 1], 1, true);

    const st = this.tr.stats(performance.now());
    this.board.classList.toggle('on', st.holding);
    if (this.durEl) this.durEl.textContent = st.dur + ' ms';
    if (this.yEl) this.yEl.textContent = st.pullY + ' px';
    if (this.xEl) this.xEl.textContent = st.spreadX + ' px';
  }
}

const api = { RecoilTrack, RecoilView, DEFAULTS, SCHEMA, TRIG };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.AimRecoil = api;
})(typeof window !== 'undefined' ? window : globalThis);
