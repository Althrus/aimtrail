/*! Mode tampilan panel (otomatis/terang/gelap), bahasa (ID/EN), serta utilitas bersama panel. Dimuat di <head>. */
(function () {
  const KEY = 'aimtrail-ui', LKEY = 'aimtrail-lang', de = document.documentElement;
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  const get = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (_) { return 'auto'; } };
  const apply = m => { de.dataset.mode = m; de.dataset.theme = m === 'auto' ? (mq && mq.matches ? 'light' : 'dark') : m; };
  const getLang = () => { try { const v = localStorage.getItem(LKEY); return v === 'en' ? 'en' : 'id'; } catch (_) { return 'id'; } };
  apply(get());
  de.lang = getLang();
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (get() === 'auto') apply('auto'); });
  window.addEventListener('storage', e => {
    if (e.key === KEY) { apply(get()); document.dispatchEvent(new Event('aimui')); }
    if (e.key === LKEY) { applyLang(getLang()); }
  });

  function bindCopy(inpId, btnId) {
    const inp = document.getElementById(inpId), btn = document.getElementById(btnId);
    if (!inp || !btn) return;
    btn.onclick = async () => {
      const orig = btn.textContent;
      try { await navigator.clipboard.writeText(inp.value); } catch (_) { inp.select(); document.execCommand('copy'); }
      btn.textContent = getLang() === 'en' ? 'Copied' : 'Tersalin';
      setTimeout(() => { btn.textContent = getLang() === 'en' && btn.dataset.idTxt && EN[btn.dataset.idTxt] ? EN[btn.dataset.idTxt] : orig; }, 1200);
    };
  }
  function initStatus(obsKey) {
    const poll = () => fetch('/api/status').then(r => r.json()).then(s => {
      const ver = document.getElementById('ver'); if (ver) ver.textContent = s.version;
      const obs = document.getElementById('obsfile'); if (obs && obsKey && s.obs) obs.value = s.obs[obsKey] || '';
      const box = document.getElementById('upd'); if (!box) return;
      const u = s.update && s.update.available;
      box.hidden = !u;
      if (u) {
        document.getElementById('updtxt').textContent = 'Pembaruan v' + u.version + ' tersedia' + (s.update.ready ? ' (sudah diunduh)' : '') + '.';
        document.getElementById('updnotes').href = u.page || '#';
        document.getElementById('updbtn').hidden = !s.update.canInstall;
      }
    }).catch(() => {});
    const btn = document.getElementById('updbtn');
    if (btn) btn.onclick = () => {
      const msg = getLang() === 'en'
        ? 'Overlays will disconnect for a few seconds while AimTrail installs the update and restarts. Continue?'
        : 'Overlay akan terputus beberapa detik saat AimTrail memasang pembaruan dan menyala ulang. Lanjutkan?';
      if (!confirm(msg)) return;
      fetch('/api/update/install', { method: 'POST' });
      document.getElementById('updtxt').textContent = getLang() === 'en'
        ? 'Installing update... this page will reload automatically.'
        : 'Memasang pembaruan... halaman akan memuat ulang sendiri.';
      btn.hidden = true;
    };
    poll();
    if (document.getElementById('upd')) setInterval(poll, 300000);
  }
  function encodeShare(prefix, obj, defaults) {
    const diff = {};
    for (const k in obj) {
      if (!defaults || !(k in defaults) || JSON.stringify(obj[k]) !== JSON.stringify(defaults[k])) diff[k] = obj[k];
    }
    const bytes = new TextEncoder().encode(JSON.stringify(diff));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return prefix + '-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeShare(str, prefix) {
    const s = String(str || '').trim();
    if (!s.startsWith(prefix + '-')) return null;
    try {
      let b64 = s.slice(prefix.length + 1).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
    } catch (_) { return null; }
  }
  function bindShare(copyId, pasteId, prefix, defaults, getObj, onApply) {
    const cBtn = document.getElementById(copyId), pBtn = document.getElementById(pasteId);
    if (cBtn) {
      cBtn.onclick = async () => {
        const orig = cBtn.textContent;
        const code = encodeShare(prefix, getObj(), defaults);
        try { await navigator.clipboard.writeText(code); } catch (_) { prompt(getLang() === 'en' ? 'Copy this preset code:' : 'Salin kode preset ini:', code); }
        cBtn.textContent = getLang() === 'en' ? 'Code copied' : 'Kode tersalin';
        setTimeout(() => { cBtn.textContent = getLang() === 'en' && cBtn.dataset.idTxt && EN[cBtn.dataset.idTxt] ? EN[cBtn.dataset.idTxt] : orig; }, 1400);
      };
    }
    if (pBtn) pBtn.onclick = () => {
      const raw = prompt((getLang() === 'en' ? 'Paste preset code (' : 'Tempel kode preset (') + prefix + '-...):');
      if (!raw) return;
      const o = decodeShare(raw, prefix);
      if (!o) { alert(getLang() === 'en' ? 'Invalid preset code or wrong panel.' : 'Kode preset tidak valid atau bukan untuk halaman ini.'); return; }
      const clean = {};
      for (const k in defaults) {
        if (k in o && (Array.isArray(defaults[k]) ? Array.isArray(o[k]) : typeof o[k] === typeof defaults[k])) clean[k] = o[k];
      }
      onApply(clean);
    };
  }
  function bindDragPos(stageEl, getView, getScale, onDrag, onDone) {
    if (!stageEl) return;
    stageEl.style.cursor = 'grab';
    stageEl.addEventListener('pointerdown', e => {
      const view = getView();
      if (!view || !view.wrap) return;
      e.preventDefault(); stageEl.setPointerCapture(e.pointerId); stageEl.style.cursor = 'grabbing';
      const sx = e.clientX, sy = e.clientY, x0 = view.cfg.posX, y0 = view.cfg.posY;
      const vw = stageEl.clientWidth || 1920, vh = stageEl.clientHeight || 1080;
      const bw = parseFloat(view.wrap.style.width) || 0, bh = parseFloat(view.wrap.style.height) || 0;
      const dxMax = vw - bw, dyMax = vh - bh;
      const mv = ev => {
        const sc = getScale() || 1;
        if (dxMax > 1) view.cfg.posX = Math.max(0, Math.min(100, Math.round(x0 + (ev.clientX - sx) / sc / dxMax * 100)));
        if (dyMax > 1) view.cfg.posY = Math.max(0, Math.min(100, Math.round(y0 + (ev.clientY - sy) / sc / dyMax * 100)));
        view.place(); if (onDrag) onDrag();
      };
      const up = () => {
        stageEl.style.cursor = 'grab';
        stageEl.removeEventListener('pointermove', mv); stageEl.removeEventListener('pointerup', up);
        if (onDone) onDone();
      };
      stageEl.addEventListener('pointermove', mv); stageEl.addEventListener('pointerup', up);
    });
  }

  /* ------------------------------------------------ kamus lengkap Bahasa Indonesia -> English */
  const EN = {
    // judul halaman
    'AimTrail — Panel Kontrol': 'AimTrail — Control Panel',
    'AimTrail — Panel Keyboard & Mouse': 'AimTrail — Keyboard & Mouse Panel',
    'AimTrail — Metrik live': 'AimTrail — Live Metrics',
    'AimTrail — Controller': 'AimTrail — Controller',
    'AimTrail — Arah gerak': 'AimTrail — Mouse Direction',
    'AimTrail — Recoil Visualizer': 'AimTrail — Recoil Visualizer',
    'AimTrail — Tema & Animasi': 'AimTrail — Theme & Animation',
    // status & tombol umum
    'Menunggu server…': 'Waiting for server…',
    'Terhubung': 'Connected',
    'Terhubung · mouse asli (Raw Input)': 'Connected · real mouse (Raw Input)',
    'Terhubung · keyboard & mouse asli': 'Connected · real keyboard & mouse',
    'Terhubung · perangkat asli': 'Connected · real device',
    'Terhubung · mode simulasi': 'Connected · simulation mode',
    'Tidak aktif': 'Idle',
    'Catatan rilis': 'Release notes',
    'Pasang & restart': 'Install & restart',
    'Putar demo': 'Play demo', 'Bersihkan': 'Clear', 'Salin': 'Copy', 'Salin lokasi': 'Copy path',
    'Salin URL': 'Copy URL', 'Salin file OBS': 'Copy OBS file', 'Salin kode': 'Copy code', 'Tempel kode': 'Paste code',
    'Ekspor JSON': 'Export JSON', 'Impor JSON': 'Import JSON', 'Kembalikan default': 'Reset defaults',
    'Reset sesi': 'Reset session', 'Unduh backup': 'Download backup', 'Pulihkan backup': 'Restore backup',
    'Tambahkan': 'Add', 'Hapus tombol': 'Delete key', 'Reset warna': 'Reset color', 'Panduan': 'Guide',
    'Putar animasi masuk/keluar': 'Play enter/exit animation',
    'Tersalin': 'Copied', 'Kode tersalin': 'Code copied',
    // judul kartu
    'URL untuk OBS': 'OBS Browser Source URL', 'URL untuk OBS (Browser Source terpisah)': 'OBS URL (Separate Browser Source)',
    'Anti-putus untuk OBS (disarankan)': 'Auto-reconnect OBS file (recommended)',
    'Overlay All-in-One (1 Browser Source untuk semua)': 'All-in-One Overlay (1 Browser Source for all)',
    'Preset': 'Presets', 'Preset layout': 'Layout presets', 'Preset gaya': 'Style presets', 'Preset tema': 'Theme presets',
    'Simpan & muat': 'Save & load', 'Simpan & muat tema': 'Save & load theme',
    'Backup semua pengaturan': 'Backup all settings', 'Overlay lama ikut tema': 'Apply theme to trail & keys',
    'Tombol terpilih': 'Selected key', 'Tambah tombol': 'Add key', 'Cara membaca': 'How to read', 'Catatan': 'Notes',
    // dropdown preview & editor
    'Snap ¼ tombol': 'Snap ¼ key', 'Snap ½ tombol': 'Snap ½ key', 'Snap 1 tombol': 'Snap 1 key', 'Tanpa snap': 'No snap',
    'Latar: grid': 'Background: grid', 'Latar: mirip game': 'Background: game-like',
    'Latar: terang': 'Background: light', 'Latar: hitam': 'Background: black',
    'Teks (kosongkan = bawaan)': 'Label (empty = default)', 'Lebar': 'Width', 'Tinggi': 'Height', 'Warna khusus': 'Custom color',
    'Klik sebuah tombol atau mouse di preview.': 'Click a key or the mouse in the preview.',
    'Ukuran mouse ada di grup "Mouse" di kanan.': 'Mouse size is in the "Mouse" group on the right.',
    'Ekor mouse ikut tema': 'Mouse trail follows theme', 'Keyboard + mouse ikut tema': 'Keyboard + mouse follows theme',
    // petunjuk (hints)
    'Tahan klik kiri lalu gerakkan mouse di area ini untuk mencoba.': 'Hold left-click and move your mouse here to test.',
    'Tahan klik kiri dan gerakkan mouse (di mana saja, termasuk di dalam game) — jejaknya muncul di sini.': 'Hold left-click and move your mouse anywhere (including in-game) — the trail appears here.',
    'Klik tombol di preview untuk memilih, seret untuk memindahkan.': 'Click a key in the preview to select, drag to move.',
    'Tekan tombol keyboard/mouse mana pun, preview ikut menyala. Seret tombol untuk memindahkan.': 'Press any keyboard/mouse button to light up the preview. Drag keys to reposition.',
    'Gerakkan mouse dan klik di mana saja (di dalam game juga): angka di sini bergerak. Seret di preview untuk memindahkan posisi.': 'Move and click your mouse anywhere (in-game too) to see live metrics. Drag the preview to reposition.',
    'Tekan tombol controller (Xbox / kompatibel XInput): preview menyala. Seret di preview untuk memindahkan posisi.': 'Press any Xbox / XInput controller button to test. Drag the preview to reposition.',
    'Gerakkan mouse ke segala arah (di dalam game juga): panah menyala sesuai arah dan kecepatan. Seret di preview untuk memindahkan posisi.': 'Move your mouse in any direction (in-game too) to light up the indicator. Drag the preview to reposition.',
    'Pratinjau memperlihatkan semua overlay sekaligus dengan tema yang sama. Ubah di kanan, hasilnya langsung terlihat.': 'Preview shows all overlays together with the shared theme. Adjust on the right to see changes live.',
    'Pakai ukuran yang sama dengan kanvas OBS (mis. 1920 × 1080). Satu Browser Source untuk ekor mouse, satu lagi untuk ini.': 'Use the same size as your OBS canvas (e.g. 1920 × 1080). One Browser Source for mouse trail, another for this.',
    'Server hanya meneruskan tombol yang tampil di layout ini, bukan semua ketikan, dan tidak menyimpan riwayat tombol.': 'The server only forwards keys present in this layout, never all keystrokes, and never logs key history.',
    // SCHEMA: trail.js
    'Pemicu': 'Trigger', 'Selalu aktif: ekor mengikuti gerakan mouse tanpa perlu menekan tombol': 'Always on: trail follows mouse movement without holding a button',
    'Tombol pemicu': 'Trigger button', 'Klik kiri': 'Left click', 'Klik kanan': 'Right click', 'Klik tengah (scroll)': 'Middle click (scroll)',
    'Mouse 4 (samping belakang)': 'Mouse 4 (back side)', 'Mouse 5 (samping depan)': 'Mouse 5 (forward side)',
    'Mode': 'Mode', 'Tahan (aktif selama ditekan)': 'Hold (active while pressed)', 'Toggle (tekan sekali = on/off)': 'Toggle (press once = on/off)',
    'Gerakan': 'Movement', 'Sensitivitas (px per hitungan mouse)': 'Sensitivity (px per mouse count)', 'Balik sumbu X': 'Invert X axis', 'Balik sumbu Y': 'Invert Y axis',
    'Saat mencapai tepi layar': 'Screen edge behavior', 'Titik terkunci di tengah (ekor yang bergerak)': 'Dot locked at center (trail moves)',
    'Kamera ikut bergeser': 'Camera follows cursor', 'Tertahan di tepi': 'Clamped to edges', 'Bebas (boleh keluar layar)': 'Free (can leave screen)',
    'Jarak tepi sebelum kamera bergeser': 'Edge margin before camera pans', 'Kehalusan kamera': 'Camera smoothness',
    'Titik awal tiap tekan': 'Origin on each press', 'Selalu dari titik pusat': 'Always start from center point', 'Lanjut dari posisi terakhir': 'Continue from last position',
    'Posisi titik pusat X': 'Center point X', 'Posisi titik pusat Y': 'Center point Y',
    'Ekor': 'Trail', 'Lama ekor bertahan': 'Trail lifetime', 'Waktu hilang setelah klik dilepas (0 = ikut lama ekor)': 'Fade time after release (0 = follow lifetime)',
    'Kurva memudar': 'Fade curve', 'Tebal ekor (ujung baru)': 'Trail width (head)', 'Tebal ekor (ujung lama)': 'Trail width (tail)',
    'Skala semua ukuran': 'Global size scale', 'Opasitas keseluruhan': 'Overall opacity', 'Haluskan lengkungan': 'Smooth curves',
    'Jarak minimum antar titik': 'Minimum distance between points', 'Batas titik per tembakan': 'Max points per stroke',
    'Warna': 'Colors', 'Ikuti tema bersama (abaikan warna di bawah)': 'Follow shared theme (override colors below)',
    'Mode warna': 'Color mode', 'Gradasi (baru → lama)': 'Gradient (head → tail)', 'Satu warna': 'Solid color',
    'Pelangi berputar': 'Rotating rainbow', 'Berdasarkan kecepatan (lambat → cepat)': 'Speed-based (slow → fast)',
    'Warna ujung baru / cepat': 'Head / fast color', 'Warna ujung lama / lambat': 'Tail / slow color',
    'Kecepatan putar pelangi': 'Rainbow rotation speed', 'Sebaran pelangi sepanjang ekor': 'Rainbow spread along trail', 'Kecepatan dianggap "cepat"': 'Speed threshold for "fast"',
    'Glow': 'Glow', 'Aktifkan glow': 'Enable glow', 'Glow mengikuti warna ekor': 'Glow matches trail color', 'Warna glow': 'Glow color',
    'Lebar glow': 'Glow width', 'Kekuatan glow': 'Glow intensity', 'Blur glow': 'Glow blur',
    'Inti neon terang di tengah ekor': 'Bright neon inner core', 'Warna inti neon': 'Neon core color', 'Tebal inti neon': 'Neon core thickness',
    'Partikel percikan saat klik / flick cepat': 'Particle sparks on click / fast flick', 'Ukuran partikel': 'Particle size', 'Durasi partikel': 'Particle lifetime',
    'Titik kepala': 'Head dot', 'Tampilkan titik kepala': 'Show head dot', 'Warna titik': 'Dot color', 'Ukuran titik': 'Dot size',
    'Lama hilang setelah dilepas': 'Fade out duration after release', 'Tampilkan cincin': 'Show ring', 'Warna cincin': 'Ring color',
    'Ukuran cincin': 'Ring size', 'Tebal cincin': 'Ring thickness', 'Opasitas cincin': 'Ring opacity', 'Cincin berdenyut': 'Pulsing ring',
    'Titik tetap tampil saat klik tidak ditekan': 'Keep dot visible while idle', 'Opasitas titik saat diam': 'Idle dot opacity',
    'Gelombang saat klik ditekan': 'Click ripple', 'Ukuran gelombang': 'Ripple size', 'Durasi gelombang': 'Ripple duration',
    'Performa & kehalusan': 'Performance & smoothness', 'Kualitas render (turunkan jika overlay terasa berat)': 'Render quality (lower if overlay feels heavy)',
    'Tinggi (glow paling halus)': 'High (smoothest glow)', 'Seimbang (lebih ringan)': 'Balanced (lighter)', 'Ringan (paling cepat)': 'Low (fastest)',
    'Ratakan jeda pengiriman data (lebih mulus)': 'Smooth packet timestamps',
    'Latar (opsional)': 'Background (optional)', 'Latar belakang overlay': 'Overlay background', 'Transparan (disarankan untuk OBS)': 'Transparent (recommended for OBS)',
    'Grid': 'Grid', 'Warna solid': 'Solid color', 'Warna latar': 'Background color', 'Opasitas latar': 'Background opacity',
    'Ukuran kotak grid': 'Grid cell size', 'Warna garis grid': 'Grid line color', 'Tampilkan garis tepi overlay': 'Show overlay border',
    'Warna garis tepi': 'Border color', 'Tebal garis tepi': 'Border width', 'Opasitas garis tepi': 'Border opacity', 'Gaya garis tepi': 'Border style',
    'Solid': 'Solid', 'Putus-putus': 'Dashed', 'Titik-titik': 'Dotted', 'Ganda': 'Double',
    'Sudut membulat': 'Border radius', 'Jarak dari tepi layar': 'Inset from screen edge', 'Glow garis tepi': 'Border glow',
    'Watermark': 'Watermark', 'Tampilkan watermark kecil (Created by Andromache)': 'Show small watermark (Created by Andromache)',
    'Posisi': 'Position', 'Kanan bawah': 'Bottom right', 'Kiri bawah': 'Bottom left', 'Kanan atas': 'Top right', 'Kiri atas': 'Top left',
    'Opasitas': 'Opacity', 'Ukuran': 'Size', 'Jarak dari tepi': 'Edge margin',
    // presets
    'Neon Biru': 'Neon Blue', 'Api': 'Fire', 'Laser Merah': 'Red Laser', 'Pelangi': 'Rainbow', 'Heatmap Kecepatan': 'Speed Heatmap',
    'Ungu Plasma': 'Plasma Purple', 'Putih Minimal': 'Minimal White', 'Minimal Gelap': 'Minimal Dark', 'Kaca': 'Glass',
    'Merah Gaming': 'Gaming Red', 'Putih Bersih': 'Clean White',
    'FPS lengkap (21 tombol + mouse)': 'Full FPS (21 keys + mouse)', 'Valorant (skill + mouse)': 'Valorant (abilities + mouse)',
    'CS2 (granat + mouse)': 'CS2 (nades + mouse)', 'Apex Legends (tactical + mouse)': 'Apex Legends (tactical + mouse)',
    'WASD minimal + mouse': 'Minimal WASD + mouse', 'Hanya mouse': 'Mouse only', 'Hanya keyboard FPS': 'FPS keyboard only',
    // SCHEMA: keys.js
    'Gaya tombol': 'Key style', 'Tampilan': 'Appearance', 'Animasi saat ditekan': 'Press animation',
    'Mengecil': 'Shrink', 'Membesar': 'Pop', 'Tanpa animasi': 'No animation', 'Kecepatan menyala': 'Press fade-in speed',
    'Kecepatan memudar saat dilepas': 'Release fade-out speed', 'Tebal garis tepi tombol': 'Key border width',
    'Teks': 'Text', 'Tampilkan teks tombol': 'Show key labels', 'Jenis huruf': 'Font family',
    'Membulat': 'Rounded', 'Impact (tebal)': 'Impact (bold)', 'Ukuran huruf': 'Font size', 'Ketebalan huruf': 'Font weight', 'Huruf kapital': 'Uppercase',
    'Latar tombol (diam)': 'Key background (idle)', 'Opasitas latar tombol': 'Key background opacity',
    'Garis tepi (diam)': 'Key border (idle)', 'Teks (diam)': 'Key text (idle)',
    'Latar saat ditekan': 'Pressed background', 'Garis tepi saat ditekan': 'Pressed border', 'Teks saat ditekan': 'Pressed text',
    'Besar glow saat ditekan': 'Pressed glow size', 'Ukuran & posisi': 'Size & position', 'Ukuran 1 tombol': 'Single key size',
    'Jarak antar tombol': 'Gap between keys', 'Skala seluruh papan': 'Board scale',
    'Posisi horizontal (0 kiri – 100 kanan)': 'Horizontal position (0 left – 100 right)', 'Posisi vertikal (0 atas – 100 bawah)': 'Vertical position (0 top – 100 bottom)',
    'Latar papan (opsional)': 'Board background (optional)', 'Tampilkan latar di belakang papan': 'Show board background', 'Jarak dalam': 'Padding',
    'Tampilkan mouse': 'Show mouse', 'Ukuran mouse': 'Mouse size', 'Teks pada tombol mouse': 'Mouse button labels',
    'Perilaku': 'Behavior', 'Sembunyikan otomatis saat tidak dipakai': 'Auto-hide when idle', 'Sembunyi setelah': 'Hide after',
    // SCHEMA: metrics.js
    'Yang ditampilkan': 'Visible cards', 'Kecepatan mouse': 'Mouse speed', 'Klik per detik (CPS)': 'Clicks per second (CPS)',
    'Durasi tahan klik': 'Click hold duration', 'Stabilitas bidikan': 'Aim stability', 'Polling rate mouse (Hz)': 'Mouse polling rate (Hz)',
    'Pengukuran': 'Measurement', 'Tombol yang dihitung': 'Tracked button', 'Klik tengah': 'Middle click',
    'Satuan kecepatan': 'Speed unit', 'cm/dtk (butuh DPI)': 'cm/s (requires DPI)', 'hitungan/dtk (mentah)': 'counts/s (raw)',
    'DPI mouse': 'Mouse DPI', 'Kecepatan penuh pada bar': 'Full-bar speed', 'Angka desimal kecepatan': 'Speed decimals',
    'Jendela hitung CPS': 'CPS window', 'CPS penuh pada bar': 'Full-bar CPS', 'Durasi tahan penuh pada bar': 'Full-bar hold duration',
    'Polling rate penuh pada bar': 'Full-bar polling rate', 'Stabilitas dihitung': 'Stability mode',
    'Saat menahan klik (menembak)': 'While holding click (firing)', 'Selalu (jendela bergulir)': 'Always (rolling window)',
    'Jendela stabilitas': 'Stability window', 'Susunan': 'Layout', 'Satu baris': 'Single row', 'Satu kolom': 'Single column', 'Kotak 2 × 2': '2 × 2 Grid',
    'Lebar kartu': 'Card width', 'Skala': 'Scale', 'Posisi horizontal': 'Horizontal position', 'Posisi vertikal': 'Vertical position',
    'Bar indikator': 'Indicator bars', 'Grafik mini kecepatan (5 dtk)': 'Speed sparkline (5s)', 'Sembunyikan saat tidak ada aktivitas': 'Auto-hide when inactive',
    // SCHEMA: pad.js
    'Controller yang ditampilkan': 'Active controller', 'Otomatis (yang pertama terhubung)': 'Auto (first connected)',
    'Label tombol': 'Button labels', 'Warna tombol A B X Y': 'Face button colors (A B X Y)',
    'Warna Xbox (hijau, merah, biru, kuning)': 'Xbox colors (green, red, blue, yellow)', 'Ikuti warna tema': 'Follow theme color',
    'Zona mati stik': 'Stick deadzone', 'Tampilkan trigger (LT / RT) analog': 'Show analog triggers (LT / RT)',
    'Jejak gerakan stik': 'Stick movement trail', 'Sembunyikan jika controller tidak terhubung': 'Hide when disconnected',
    'Sembunyikan saat tidak dipakai': 'Auto-hide when idle',
    // SCHEMA: dir.js
    'Gaya': 'Style', 'Panah chevron (menyala bertingkat)': 'Chevron arrows (tiered glow)', 'Kompas melingkar': 'Circular compass', 'Bar keseimbangan': 'Balance bar',
    'Sumbu': 'Axes', 'Kiri-kanan dan atas-bawah': 'Horizontal & vertical', 'Hanya kiri-kanan': 'Horizontal only',
    'Titik pusat bergerak': 'Moving center dot', 'Tampilkan angka kecepatan (cm/dtk)': 'Show speed readout (cm/s)',
    'Sumber warna': 'Color source', 'Ikuti tema bersama (halaman Tema)': 'Follow shared theme (Theme page)', 'Warna sendiri untuk overlay ini': 'Custom colors for this overlay',
    'Warna utama (panah, busur, jarum, isi bar)': 'Primary color (arrows, ticks, needle, bar)', 'Warna titik pusat': 'Center dot color',
    'Warna lingkaran / garis tepi': 'Ring / border color', 'Warna latar bar': 'Bar track color', 'Warna angka kecepatan': 'Speed text color',
    'Efek glow': 'Glow effect', 'Besar glow': 'Glow size', 'Ketebalan garis panah dan busur': 'Arrow & tick stroke width',
    'Terang bagian yang mati (0 = hilang)': 'Inactive brightness (0 = hidden)', 'Warna berubah saat gerakan makin cepat': 'Shift color at higher speed',
    'Warna saat gerakan paling cepat': 'Color at max speed', 'Respons': 'Response', 'Kecepatan penuh (semua panah menyala)': 'Full speed (all arrows lit)',
    'Kecepatan meredup setelah berhenti': 'Decay time after stopping', 'Zona mati (abaikan getaran kecil)': 'Deadzone (ignore micro-jitter)',
    'Kepekaan gerak pelan (kecil = lebih peka)': 'Slow-motion sensitivity (lower = more sensitive)', 'Balik kiri-kanan': 'Invert horizontal', 'Balik atas-bawah': 'Invert vertical',
    'Sembunyikan saat mouse diam': 'Auto-hide when mouse stops',
    // SCHEMA: theme.js
    'Warna utama (aksen)': 'Primary color (accent)', 'Warna kedua (ekor, gradasi)': 'Secondary color (trail, gradient)',
    'Teks terang': 'Primary text', 'Teks redup': 'Muted text', 'Latar kartu / tombol': 'Card / key background',
    'Garis tepi': 'Border color', 'Teks di atas warna utama': 'Text on accent', 'Bentuk & huruf': 'Shape & typography',
    'Animasi masuk & keluar': 'Enter & exit animation', 'Animasi masuk': 'Enter animation', 'Naik dari bawah': 'Slide up',
    'Turun dari atas': 'Slide down', 'Dari kiri': 'From left', 'Dari kanan': 'From right', 'Membesar halus': 'Subtle scale', 'Memudar masuk': 'Fade in',
    'Animasi keluar': 'Exit animation', 'Memudar': 'Fade out', 'Naik': 'Slide up', 'Turun': 'Slide down', 'Ke kiri': 'To left', 'Ke kanan': 'To right',
    'Mengecil halus': 'Scale down', 'Zoom keluar': 'Zoom out', 'Durasi': 'Duration', 'Gaya gerak': 'Easing',
    'Halus': 'Smooth', 'Memantul': 'Spring', 'Lambat-cepat-lambat': 'Ease in-out',
    // recoil, pintasan global, & deteksi game
    'Pemicu & skala': 'Trigger & scale', 'Skala gerak recoil': 'Recoil motion scale', 'Tampilan pola': 'Pattern display',
    'Ukuran kotak radar': 'Radar box size', 'Tebal garis spray': 'Spray line width', 'Bayangan spray sebelumnya': 'Previous spray ghosts',
    'Titik peluru berkala': 'Periodic bullet dots', 'Interval titik peluru': 'Bullet dot interval',
    'Garis sumbu & lingkaran bantu': 'Crosshair axes & rings', 'Tampilkan ringkasan angka': 'Show numeric summary',
    'Tahan klik kiri dan tarik mouse untuk merekam pola recoil. Seret di preview untuk memindahkan posisi.': 'Hold left-click and pull down to record a recoil pattern. Drag the preview to reposition.',
    'Setiap kali tombol pemicu ditahan, titik dimulai dari pusat silang dan menggambar pola tarikan recoil secara real-time. Garis redup menampilkan bayangan spray sebelumnya untuk perbandingan konsistensi.': 'Each time the trigger is held, tracking starts from the crosshair center and draws your recoil pull live. Faded lines show previous sprays for consistency.',
    'Pintasan global & deteksi game': 'Global hotkeys & game detection',
    'Aktifkan pintasan global (Ctrl+Alt+...)': 'Enable global hotkeys (Ctrl+Alt+...)',
    'Pintasan: ekor selalu aktif': 'Hotkey: toggle always-on trail',
    'Pintasan: sembunyikan semua overlay': 'Hotkey: toggle hide all overlays',
    'Pintasan: reset sesi metrik': 'Hotkey: reset metrics session',
    'Sembunyikan overlay otomatis saat alt-tab ke desktop': 'Auto-hide overlays when alt-tabbed to desktop',
    'Daftar game aktif (Auto-Hide Desktop)': 'Active game list (Auto-Hide Desktop)',
    // kartu metrik di preview
    'Kecepatan': 'Speed', 'Tahan klik': 'Hold time', 'Stabilitas': 'Stability',
    '5 detik terakhir': 'last 5 seconds', 'klik/dtk': 'clicks/s', 'menahan': 'holding', 'terakhir': 'last',
    'rata-rata --': 'avg --', 'stabil': 'stable', 'cukup': 'fair', 'goyang': 'shaky',
    'saat menembak': 'while firing', 'tembakan terakhir': 'last spray', 'gerak 1 dtk terakhir': 'last 1s movement',
    'paket mouse/dtk': 'mouse reports/s', 'mouse diam': 'mouse idle'
  };

  // Terjemahan paragraf/daftar yang memiliki markup HTML internal (<b>, <code>)
  const EN_HTML = [
    ['OBS → Sources → <b>+</b> → Browser, tempel URL di atas.', 'OBS → Sources → <b>+</b> → Browser, paste the URL above.'],
    ['Isi lebar/tinggi sesuai kanvas OBS (mis. 1920 × 1080), FPS 60.', 'Set width/height to match your OBS canvas (e.g. 1920 × 1080), 60 FPS.'],
    ['Letakkan di atas Game Capture. Pengaturan di panel ini langsung berlaku.', 'Place above Game Capture. Changes in this panel apply instantly.'],
    ['Di Browser Source OBS centang <b>Local file</b>, lalu pilih file di bawah. Overlay tetap tersambung\n        walau OBS dibuka sebelum AimTrail atau AimTrail dimulai ulang, tanpa perlu menghapus dan membuat source lagi.',
      'In OBS Browser Source, check <b>Local file</b> and select the file below. The overlay stays connected even if OBS opens before AimTrail or AimTrail restarts.'],
    ['Di Browser Source OBS centang <b>Local file</b>, lalu pilih file di bawah. Overlay tetap tersambung walau OBS dibuka sebelum AimTrail.',
      'In OBS Browser Source, check <b>Local file</b> and select the file below. The overlay stays connected even if OBS opens before AimTrail.'],
    ['Pakai satu Browser Source saja untuk menampilkan semua overlay sekaligus. Bisa disaring lewat query, mis. <code>?only=trail,keys,metrics</code>.',
      'Use a single Browser Source to display all overlays at once. Filter via query string, e.g. <code>?only=trail,keys,metrics</code>.'],
    ['Overlay <b>Metrik</b> dan <b>Controller</b> selalu memakai tema ini. Untuk overlay yang sudah punya gaya sendiri, pilih apakah mengikuti tema (warna dan huruf di pengaturan masing-masing diabaikan).',
      '<b>Metrics</b> and <b>Controller</b> overlays always use this theme. For overlays with their own styles, choose whether to follow this theme (overrides their own colors and font).'],
    ['Cadangkan atau pulihkan seluruh pengaturan AimTrail (ekor mouse, keyboard, metrik, controller, arah gerak, dan tema) dalam 1 file JSON. Pintasan global: <b>Ctrl+Alt+T</b> (selalu aktif), <b>Ctrl+Alt+H</b> (sembunyikan semua), <b>Ctrl+Alt+R</b> (reset metrik).',
      'Back up or restore all AimTrail settings (mouse trail, keyboard, metrics, controller, direction, and theme) in 1 JSON file. Global hotkeys: <b>Ctrl+Alt+T</b> (always on), <b>Ctrl+Alt+H</b> (hide all), <b>Ctrl+Alt+R</b> (reset metrics).'],
    ['<b>Kecepatan</b>: seberapa cepat tangan menggerakkan mouse (cm/dtk butuh DPI yang benar). <b>CPS</b>: klik per detik.\n      <b>Tahan klik</b>: lama menahan tombol. <b>Stabilitas</b>: 100% = gerakan lurus/halus, makin turun = makin bolak-balik/goyang.\n      <b>Polling Rate</b>: frekuensi laporan mouse mentah (Hz) yang diterima Windows.',
      '<b>Speed</b>: how fast you move the mouse (cm/s needs your true DPI). <b>CPS</b>: clicks per second. <b>Hold</b>: button hold duration. <b>Stability</b>: 100% = smooth/straight aim, lower = shaky. <b>Polling Rate</b>: raw mouse report rate (Hz) received by Windows.'],
    ['Mendukung controller Xbox dan yang kompatibel XInput. Controller PlayStation atau Switch Pro bisa dipakai lewat Steam Input atau DS4Windows\n      (pilih label <b>PlayStation</b> agar simbolnya sesuai). AimTrail hanya <b>membaca</b> controller, tidak mengirim apa pun ke game.',
      'Supports Xbox and XInput-compatible controllers. PlayStation or Switch Pro controllers work via Steam Input or DS4Windows (pick <b>PlayStation</b> labels to match). AimTrail only <b>reads</b> input and never sends anything to games.'],
    ['<b>Panah chevron</b>: tiap arah punya tiga panah yang menyala bertingkat sesuai kecepatan; arah miring menyalakan dua arah sekaligus.\n      <b>Kompas</b>: busur di sekeliling menyala ke arah gerak dengan jarum yang memanjang. <b>Bar</b>: bar kiri-kanan (dan atas-bawah) terisi dari tengah seperti pengukur keseimbangan.\n      Atur DPI dan kecepatan penuh agar sesuai gaya mainmu.',
      '<b>Chevron arrows</b>: three tiered arrows per direction light up with speed; diagonals light two arms. <b>Compass</b>: radial ticks and an extending needle point toward movement. <b>Bar</b>: center-out balance bars. Tune DPI and full speed to match your playstyle.'],
    ['Pisahkan dengan koma (nama file .exe game). Saat opsi <b>Sembunyikan overlay otomatis saat alt-tab</b> aktif, overlay hanya tampil ketika salah satu game ini sedang fokus.',
      'Comma-separated game .exe names. When <b>Auto-hide overlays when alt-tabbed</b> is enabled, overlays stay visible only while one of these games is focused.']
  ];
  const HTML_MAP = new Map(EN_HTML.map(([a, b]) => [a.replace(/\s+/g, ' ').trim(), b]));

  function trText(s) {
    if (!s) return s;
    const t = s.trim();
    if (t in EN) return s.replace(t, EN[t]);
    let m;
    if ((m = /^Selalu aktif:\s*(NYALA|mati)$/i.exec(t))) return 'Always on: ' + (m[1].toUpperCase() === 'NYALA' ? 'ON' : 'off');
    if ((m = /^Sembunyikan semua:\s*(NYALA|mati)$/i.exec(t))) return 'Hide all: ' + (m[1].toUpperCase() === 'NYALA' ? 'ON' : 'off');
    if ((m = /^(Merekam gerakan|Tidak aktif)\s*·\s*(\d+)\s*FPS$/.exec(t))) return (m[1] === 'Merekam gerakan' ? 'Recording' : 'Idle') + ' · ' + m[2] + ' FPS';
    if ((m = /^Pembaruan v([\d.]+) tersedia(\s*\(sudah diunduh\))?\.?$/.exec(t))) return 'Update v' + m[1] + ' available' + (m[2] ? ' (downloaded)' : '') + '.';
    if ((m = /^maks\s+(.+)$/.exec(t))) return 'peak ' + m[1];
    if ((m = /^total\s+(\d+)\s+klik$/.exec(t))) return 'total ' + m[1] + ' clicks';
    if ((m = /^rata-rata\s+(\d+)\s+ms$/.exec(t))) return 'avg ' + m[1] + ' ms';
    if (/^[\d.,]+\s*cm\/dtk$/.test(t)) return t.replace('cm/dtk', 'cm/s');
    if (/^[\d.,]+\s*dtk$/.test(t)) return t.replace('dtk', 's');
    return s;
  }

  let obs = null, mutating = false;
  function translateNode(root, l) {
    if (!root || typeof document === 'undefined') return;
    mutating = true;
    try {
      if (root === document.body) {
        if (!de.dataset.idTitle) de.dataset.idTitle = document.title;
        document.title = l === 'en' ? (EN[de.dataset.idTitle] || de.dataset.idTitle) : de.dataset.idTitle;
      }
      const rich = root.querySelectorAll ? root.querySelectorAll('p.note, ol li') : [];
      for (const el of rich) {
        const norm = el.innerHTML.replace(/\s+/g, ' ').trim();
        if (!el.dataset.idHtml && HTML_MAP.has(norm)) el.dataset.idHtml = el.innerHTML;
        if (el.dataset.idHtml) el.innerHTML = l === 'en' ? HTML_MAP.get(el.dataset.idHtml.replace(/\s+/g, ' ').trim()) : el.dataset.idHtml;
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('#nav') || p.closest('.lang-sw') || p.closest('[data-id-html]')) continue;
        if (l === 'en') {
          const orig = n.nodeValue;
          const out = trText(orig);
          if (out !== orig) { if (n._idVal == null) n._idVal = orig; n.nodeValue = out; }
        } else if (n._idVal != null) {
          n.nodeValue = n._idVal;
        }
      }
      if (root.querySelectorAll) {
        for (const el of root.querySelectorAll('button')) {
          const t = el.textContent.trim();
          if (!el.dataset.idTxt && t in EN) el.dataset.idTxt = t;
        }
      }
    } finally { mutating = false; }
  }

  function ensureObserver() {
    if (obs || typeof MutationObserver === 'undefined' || !document.body) return;
    obs = new MutationObserver(muts => {
      if (mutating || getLang() !== 'en') return;
      for (const m of muts) {
        if (m.type === 'characterData' && m.target.nodeType === 3) {
          const p = m.target.parentElement;
          if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('#nav') || p.closest('.lang-sw') || p.closest('[data-id-html]')) continue;
          const out = trText(m.target.nodeValue);
          if (out !== m.target.nodeValue) {
            mutating = true;
            m.target._idVal = m.target.nodeValue;
            m.target.nodeValue = out;
            mutating = false;
          }
        } else if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1) translateNode(node, 'en');
            else if (node.nodeType === 3) {
              const out = trText(node.nodeValue);
              if (out !== node.nodeValue) { mutating = true; node._idVal = node.nodeValue; node.nodeValue = out; mutating = false; }
            }
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function applyLang(l) {
    de.lang = l;
    if (typeof document !== 'undefined' && document.body) {
      ensureObserver();
      translateNode(document.body, l);
    }
    document.dispatchEvent(new Event('aimlang'));
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', () => {
      ensureObserver();
      if (getLang() === 'en') setTimeout(() => applyLang('en'), 0);
    });
  }
  window.AimUI = {
    get, set(m) { try { m === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, m); } catch (_) {} apply(m); document.dispatchEvent(new Event('aimui')); },
    lang: getLang, setLang(l) { l = l === 'en' ? 'en' : 'id'; try { l === 'id' ? localStorage.removeItem(LKEY) : localStorage.setItem(LKEY, l); } catch (_) {} applyLang(l); },
    bindCopy, initStatus, encodeShare, decodeShare, bindShare, bindDragPos, trText
  };
})();
