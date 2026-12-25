/* XMart Track promo kit: shared canvas scenes for every video.
 * Load in the page, in this order:
 *   <script src="../shared/d3.min.js"></script>
 *   <script src="../shared/topojson-client.min.js"></script>
 *   <script src="../shared/world50.js"></script>
 *   <script src="../shared/kit.js"></script>
 * then `await KIT.ready` before the first render.
 * Every function draws one frame for time u (seconds) on a 2D canvas context of any size, so the same
 * scene works for 1080x1920 (9:16) and 1920x1080 (16:9). Everything is deterministic (no timers).
 */
(function () {
  const K = {};
  K.C = {
    teal: '#007080', tealDark: '#00525E', tealDeep: '#002C2E', orange: '#FF8A1F', orange2: '#FFB020',
    navy: '#0B1B2B', space: '#01030C', white: '#FFFFFF', ink: '#0F172A', grey: '#64748B',
    moving: '#16A34A', stopped: '#2563EB', idle: '#F59E0B', offline: '#DC2626',
  };
  K.FONT = '"Inter","Roboto","Noto Sans",sans-serif';
  K.URDU_FONT = '"Noto Nastaliq Urdu","Noto Naskh Arabic","Noto Sans Arabic",serif';

  // ---------- helpers ----------
  K.clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  K.prog = (t, a, b) => K.clamp((t - a) / (b - a));
  K.ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  K.out = (x) => 1 - Math.pow(1 - x, 3);
  K.back = (x) => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  K.lerp = (a, b, k) => a + (b - a) * k;
  K.fade = (t, a, b, c, d) => Math.min(K.prog(t, a, b), 1 - K.prog(t, c, d)); // in a..b, out c..d
  let seed = 7; K.seed = (s) => { seed = s; };
  K.rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  K.rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  K.font = (ctx, size, weight = 700, family = K.FONT) => { ctx.font = `${weight} ${size}px ${family}`; };
  /** Text with optional wrapping. Returns the height used. */
  K.text = (ctx, str, x, y, { size = 48, weight = 800, color = '#fff', align = 'center', maxW = 0, lh = 1.18,
    family = K.FONT, shadow = 0, alpha = 1, baseline = 'alphabetic' } = {}) => {
    ctx.save(); ctx.globalAlpha *= alpha; K.font(ctx, size, weight, family); ctx.fillStyle = color;
    ctx.textAlign = align; ctx.textBaseline = baseline;
    if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = shadow; ctx.shadowOffsetY = shadow / 4; }
    const lines = [];
    for (const para of String(str).split('\n')) {
      if (!maxW) { lines.push(para); continue; }
      let cur = '';
      for (const w of para.split(' ')) {
        const tryS = cur ? cur + ' ' + w : w;
        if (ctx.measureText(tryS).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tryS;
      }
      lines.push(cur);
    }
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * lh));
    ctx.restore();
    return lines.length * size * lh;
  };
  K.img = {};
  const loadImg = (name, src) => new Promise((res) => { const i = new Image(); i.onload = () => { K.img[name] = i; res(); }; i.onerror = () => res(); i.src = src; });
  K.base = (document.currentScript && document.currentScript.src.replace(/kit\.js.*$/, '')) || '../shared/';
  /** Load extra images: KIT.load({car:'../shared/assets/vehicles/sedan-blue.png'}) */
  K.load = (map) => Promise.all(Object.entries(map).map(([k, v]) => loadImg(k, v)));

  // ---------- world data ----------
  let countries, pakF, othersF, grat;
  K.ready = (async () => {
    await K.load({ logo: K.base + 'assets/logo-full.png', icon: K.base + 'assets/icon.png' });
    if (document.fonts) {
      try {
        await Promise.all(['400 40px "Noto Nastaliq Urdu"', '700 40px "Noto Nastaliq Urdu"', '700 40px "Noto Naskh Arabic"', '400 40px "Noto Naskh Arabic"']
          .map((f) => document.fonts.load(f, 'گاڑی کہاں ہے')));
        await document.fonts.ready;
      } catch (e) { /* fonts.css not linked */ }
    }
    countries = topojson.feature(WORLD, WORLD.objects.countries);
    pakF = { type: 'FeatureCollection', features: countries.features.filter((f) => +f.id === 586) };
    othersF = { type: 'FeatureCollection', features: countries.features.filter((f) => +f.id !== 586) };
    grat = d3.geoGraticule10();
  })();
  K.CITY = {
    lahore: [74.3429, 31.5161], karachi: [67.0099, 24.8607], islamabad: [73.0479, 33.6844],
    faisalabad: [73.0791, 31.4504], multan: [71.5249, 30.1575], peshawar: [71.5785, 34.0151],
  };

  // ---------- stars ----------
  let stars = null;
  function drawStars(ctx, W, H, u, alpha = 1) {
    if (!stars) { K.seed(11); stars = Array.from({ length: 420 }, () => [K.rnd(), K.rnd(), 0.5 + K.rnd() * 1.9, K.rnd() * 6.28]); }
    ctx.save();
    for (const [x, y, r, p] of stars) {
      ctx.globalAlpha = alpha * (0.3 + 0.7 * Math.abs(Math.sin(u * 1.3 + p)));
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x * W, y * H, r * (Math.max(W, H) / 1920), 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }

  function satellite(ctx, x, y, rot, sc, alpha) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
    for (const sx of [-118, 36]) {
      ctx.fillStyle = '#1D3F8F'; ctx.strokeStyle = '#9CC7FF'; ctx.lineWidth = 3;
      ctx.fillRect(sx, -20, 82, 40); ctx.strokeRect(sx, -20, 82, 40);
      ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 1; k < 4; k++) { ctx.moveTo(sx + k * 20.5, -20); ctx.lineTo(sx + k * 20.5, 20); }
      ctx.moveTo(sx, 0); ctx.lineTo(sx + 82, 0); ctx.stroke();
    }
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(36, 0); ctx.stroke();
    ctx.fillStyle = '#E8B64A'; ctx.strokeStyle = '#8B6A1E'; ctx.lineWidth = 3; K.rr(ctx, -26, -30, 52, 60, 8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#B58A2C'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-26, -10); ctx.lineTo(26, -10); ctx.moveTo(-26, 10); ctx.lineTo(26, 10); ctx.stroke();
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 46); ctx.stroke();
    ctx.fillStyle = '#E2E8F0'; ctx.beginPath(); ctx.moveTo(-22, 58); ctx.quadraticCurveTo(0, 36, 22, 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F87171'; ctx.beginPath(); ctx.arc(0, 62, 5, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  /**
   * Space → spinning Earth → (satellites + signal beams) → zoom into a Pakistani city.
   * u: seconds since the scene started. Total length `dur` (default 8 s). At the end the screen is
   * filled by the city area (green land, warm city glow) so the next scene can cross-fade or flash in.
   * opts: { city:'lahore'|[lon,lat], cityName:'Lahore', satellites:true, label:'PAKISTAN',
   *         spinFrom:-40, hud:true, startFromSatellite:false, dur:8 }
   *   startFromSatellite: the camera starts close behind a GPS satellite and pulls back to show Earth.
   */
  K.earth = (ctx, W, H, u, opts = {}) => {
    const o = Object.assign({ city: 'lahore', cityName: 'Lahore', satellites: true, label: 'PAKISTAN', spinFrom: -40,
      hud: true, dur: 8, startFromSatellite: false }, opts);
    const city = typeof o.city === 'string' ? K.CITY[o.city] : o.city;
    const D = o.dur, f = D / 8; // all timings scale with dur
    const S = Math.min(W, H) / 1080; // scale unit
    const cx = W / 2, cy0 = H * (H > W ? 0.56 : 0.54);
    // background
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#01030C'); g.addColorStop(0.6, '#03142A'); g.addColorStop(1, '#062B3D');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    drawStars(ctx, W, H, u, 1 - K.prog(u, 5.2 * f, 6.4 * f));
    // globe
    const rk = K.ease(K.prog(u, 0, 4.6 * f));
    const lon = o.spinFrom + (city[0] - o.spinFrom) * rk, lat = 5 + (city[1] - 5) * rk;
    const zk = K.ease(K.prog(u, 4.2 * f, 7.0 * f));
    const R0 = 400 * S * (H > W ? 1 : 0.95);
    const pull = o.startFromSatellite ? K.lerp(0.35, 1, K.out(K.prog(u, 0, 2.2 * f))) : 1;
    const R = R0 * pull * Math.pow(9000 / 400, zk) * (1 + 0.05 * K.prog(u, 0, 4.2 * f));
    const cy = cy0 + 60 * S * zk;
    const proj = d3.geoOrthographic().rotate([-lon, -lat]).scale(R).translate([cx, cy]).clipAngle(90).precision(0.6);
    const path = d3.geoPath(proj, ctx);
    // atmosphere
    if (R < 2400 * S) {
      const ag = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.18);
      ag.addColorStop(0, 'rgba(110,210,255,0)'); ag.addColorStop(0.35, 'rgba(110,210,255,.45)'); ag.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, 0, 6.283); ctx.fill();
    }
    ctx.save(); ctx.beginPath(); path({ type: 'Sphere' });
    const oc = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.35, R * 0.1, cx, cy, R * 1.05);
    oc.addColorStop(0, '#2F86C9'); oc.addColorStop(0.7, '#0F3F78'); oc.addColorStop(1, '#071F45');
    ctx.fillStyle = oc; ctx.fill(); ctx.clip();
    ctx.globalAlpha = 1 - K.prog(u, 4.6 * f, 5.4 * f); ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1.2 * S;
    ctx.beginPath(); path(grat); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#3E9F6A'; ctx.strokeStyle = '#2A7A50'; ctx.lineWidth = 1;
    ctx.beginPath(); path(othersF); ctx.fill(); ctx.stroke();
    const pf = K.prog(u, 1.6 * f, 2.7 * f) * (1 - K.prog(u, 5.2 * f, 6.0 * f));
    ctx.fillStyle = `rgba(255,${Math.round(K.lerp(159, 138, pf))},${Math.round(K.lerp(106, 31, pf))},1)`;
    ctx.fillStyle = pf > 0.02 ? `rgba(255,138,31,${0.3 + 0.6 * pf})` : '#3E9F6A';
    ctx.beginPath(); path(pakF); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * S; ctx.stroke();
    // shading
    const sh = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.4, cx, cy, R * 1.05);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,8,25,.6)');
    ctx.globalAlpha = 1 - K.prog(u, 4.0 * f, 5.0 * f); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // country label
    const lo = K.prog(u, 1.9 * f, 2.5 * f) * (1 - K.prog(u, 4.8 * f, 5.4 * f));
    const pp = proj([68.2, 27.4]);
    if (lo > 0.01 && pp && o.label) {
      ctx.save(); ctx.globalAlpha = lo; K.font(ctx, (26 + 12 * zk) * S, 800); ctx.textAlign = 'center';
      ctx.lineWidth = 6 * S; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(o.label, pp[0], pp[1]);
      ctx.fillStyle = '#fff'; ctx.fillText(o.label, pp[0], pp[1]); ctx.restore();
    }
    // city pin with rings
    const lp = proj(city); const vis = d3.geoDistance(city, [lon, lat]) < 1.45;
    const po = K.prog(u, 2.1 * f, 2.6 * f);
    if (vis && lp && po > 0.01) {
      ctx.save(); ctx.globalAlpha = po;
      for (let i = 0; i < 3; i++) {
        const k = (u * 0.8 + i / 3) % 1; ctx.strokeStyle = K.C.orange; ctx.lineWidth = 4 * S; ctx.globalAlpha = po * (1 - k);
        ctx.beginPath(); ctx.arc(lp[0], lp[1], (10 + k * 70) * S, 0, 6.283); ctx.stroke();
      }
      ctx.globalAlpha = po; ctx.fillStyle = '#FF6A1A'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * S;
      ctx.beginPath(); ctx.arc(lp[0], lp[1], 11 * S, 0, 6.283); ctx.fill(); ctx.stroke();
      const lab = '📍 ' + o.cityName; K.font(ctx, 27 * S, 800); const tw = ctx.measureText(lab).width + 50 * S;
      const fadeLab = 1 - K.prog(u, 5.6 * f, 6.2 * f); ctx.globalAlpha = po * fadeLab;
      ctx.fillStyle = '#fff'; K.rr(ctx, lp[0] + 26 * S, lp[1] - 58 * S, tw, 56 * S, 28 * S); ctx.fill();
      ctx.fillStyle = K.C.ink; ctx.textAlign = 'center'; ctx.fillText(lab, lp[0] + 26 * S + tw / 2, lp[1] - 21 * S);
      ctx.restore();
    }
    // satellites + beams
    if (o.satellites) {
      const fly = K.ease(K.prog(u, 4.2 * f, 5.4 * f));
      const so = o.startFromSatellite ? 1 : K.prog(u, 0.3 * f, 1.0 * f);
      const mainSc = o.startFromSatellite ? K.lerp(3.2, 1.05, K.out(K.prog(u, 0, 2.2 * f))) : 1.05;
      const main = [cx + 30 * S * Math.sin(u * 0.7), cy0 - 640 * S * (H > W ? 1 : 0.62) + 14 * S * Math.sin(u * 1.1) - fly * 800 * S];
      if (o.startFromSatellite) { const k = 1 - K.out(K.prog(u, 0, 2.2 * f)); main[0] += k * 120 * S; main[1] += k * 260 * S; }
      const ex0 = (H > W ? 560 : 640) * S, ey0 = (H > W ? 210 : 190) * S;
      const orbit = [0, 1.26, 2.51, 3.77, 5.03].map((a0) => {
        const a = a0 + u * 0.32, ex = ex0 + fly * 600 * S, ey = ey0 + fly * 240 * S, tilt = -0.35;
        const x = Math.cos(a) * ex, y = Math.sin(a) * ey;
        return { x: cx + x * Math.cos(tilt) - y * Math.sin(tilt), y: cy0 + x * Math.sin(tilt) + y * Math.cos(tilt), front: Math.sin(a) > -0.15, a };
      });
      const bo = K.prog(u, 1.1 * f, 1.7 * f) * (1 - K.prog(u, 4.3 * f, 4.9 * f));
      if (vis && lp && bo > 0.01) {
        ctx.save();
        [main, ...orbit.filter((q) => q.front).map((q) => [q.x, q.y])].forEach((p, i) => {
          ctx.setLineDash([14 * S, 12 * S]); ctx.lineDashOffset = -u * 90 * S;
          ctx.strokeStyle = `rgba(110,225,235,${0.55 * bo})`; ctx.lineWidth = (i ? 3 : 5) * S;
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(lp[0], lp[1]); ctx.stroke(); ctx.setLineDash([]);
          for (let k = 0; k < 2; k++) {
            const q = (u * 0.9 + i * 0.17 + k * 0.5) % 1; ctx.globalAlpha = bo; ctx.fillStyle = '#B9F6FF';
            ctx.beginPath(); ctx.arc(p[0] + (lp[0] - p[0]) * q, p[1] + (lp[1] - p[1]) * q, (i ? 7 : 10) * S, 0, 6.283); ctx.fill();
          }
          ctx.globalAlpha = 1;
        });
        ctx.restore();
      }
      orbit.forEach((q) => satellite(ctx, q.x, q.y, q.a * 0.5, (q.front ? 0.62 : 0.4) * S, so * (q.front ? 1 : 0.55) * (1 - fly)));
      satellite(ctx, main[0], main[1], -0.14 + 0.07 * Math.sin(u), mainSc * S, so);
    }
    // HUD (top-left on 16:9, top on 9:16)
    if (o.hud) {
      const ho = Math.min(K.prog(u, 0.6 * f, 1.1 * f), 1 - K.prog(u, 5.6 * f, 6.2 * f));
      if (ho > 0.01) {
        const n = Math.round(14 * K.prog(u, 1.0 * f, 3.4 * f)), lock = n >= 14;
        const bw = 420 * S, bh = 150 * S, bx = H > W ? cx - bw / 2 : 60 * S, by = H > W ? H * 0.11 : 60 * S;
        ctx.save(); ctx.globalAlpha = ho; ctx.fillStyle = 'rgba(2,12,28,.72)'; ctx.strokeStyle = 'rgba(110,225,235,.4)'; ctx.lineWidth = 2 * S;
        K.rr(ctx, bx, by, bw, bh, 22 * S); ctx.fill(); ctx.stroke();
        K.font(ctx, 24 * S, 800); ctx.textAlign = 'left'; ctx.fillStyle = lock ? '#22C55E' : '#FBBF24';
        ctx.fillText(lock ? '● GPS LOCK ✓' : '● Searching satellites…', bx + 24 * S, by + 42 * S);
        K.font(ctx, 20 * S, 600); ctx.fillStyle = '#CFE8F0'; ctx.fillText('Satellites', bx + 24 * S, by + 84 * S);
        for (let i = 0; i < 14; i++) { ctx.fillStyle = i < n ? '#6EE1EB' : 'rgba(255,255,255,.15)'; ctx.fillRect(bx + 140 * S + i * 15 * S, by + 66 * S + (14 - i) * 0.9 * S, 10 * S, 22 * S - (14 - i) * 0.9 * S); }
        ctx.fillStyle = '#fff'; K.font(ctx, 22 * S, 800); ctx.textAlign = 'right'; ctx.fillText(String(n), bx + bw - 24 * S, by + 86 * S);
        ctx.textAlign = 'left'; K.font(ctx, 20 * S, 600); ctx.fillStyle = '#CFE8F0';
        const acc = u < 1.2 * f ? '—' : `±${Math.max(3, Math.round(40 - 37 * K.prog(u, 1.2 * f, 3.4 * f)))} m`;
        ctx.fillText(`Accuracy ${acc}   ${u < 2.3 * f ? '' : city[1].toFixed(4) + '° N, ' + city[0].toFixed(4) + '° E'}`, bx + 24 * S, by + 124 * S);
        ctx.restore();
      }
    }
    // end: city lights glow so the next scene can cut in
    const end = K.prog(u, 6.6 * f, 8.0 * f);
    if (end > 0) { ctx.fillStyle = `rgba(255,255,255,${0.85 * end * end})`; ctx.fillRect(0, 0, W, H); }
  };

  /**
   * Real XMart Track logo reveal (the orange-X app logo). dur default 3.2 s.
   * opts: { tagline:'GPS Tracking • Pakistan', sub:'', light:false, dur }
   */
  K.logo = (ctx, W, H, u, opts = {}) => {
    const o = Object.assign({ tagline: 'Smart GPS Tracking', sub: '', light: false, dur: 3.2 }, opts);
    const S = Math.min(W, H) / 1080, cx = W / 2, cy = H * (H > W ? 0.43 : 0.42);
    const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.75);
    if (o.light) { bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(1, '#DDF0F2'); } else { bg.addColorStop(0, '#0A5D63'); bg.addColorStop(0.55, '#003B40'); bg.addColorStop(1, '#00161A'); }
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // light streaks
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const k = (u * 0.35 + i / 6) % 1; ctx.globalAlpha = 0.18 * Math.sin(Math.PI * k);
      const y = cy + (i - 2.5) * 140 * S; const lg = ctx.createLinearGradient(0, y, W, y);
      lg.addColorStop(0, 'rgba(255,138,31,0)'); lg.addColorStop(k, 'rgba(255,170,60,1)'); lg.addColorStop(1, 'rgba(255,138,31,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, y - 2 * S, W, 4 * S);
    }
    ctx.restore();
    const a = K.prog(u, 0.1, 0.9), sc = 0.55 + 0.45 * K.back(a);
    const size = 520 * S * sc * (1 + 0.03 * K.prog(u, 0.9, o.dur));
    // orbit ring sweep
    const ring = K.prog(u, 0.25, 1.3);
    if (ring > 0) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.32); ctx.scale(1, 0.34);
      ctx.strokeStyle = K.C.orange; ctx.lineWidth = 16 * S; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9 * (1 - K.prog(u, 1.4, 2.0));
      ctx.beginPath(); ctx.arc(0, 0, 420 * S, -Math.PI * 0.5, -Math.PI * 0.5 + 6.283 * K.out(ring)); ctx.stroke(); ctx.restore();
    }
    // glow
    const gl = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * 0.95);
    gl.addColorStop(0, `rgba(255,170,60,${0.45 * a})`); gl.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, size * 0.95, 0, 6.283); ctx.fill();
    if (K.img.logo) {
      ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 50 * S; ctx.shadowOffsetY = 20 * S;
      K.rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.2); ctx.clip();
      ctx.drawImage(K.img.logo, cx - size / 2, cy - size / 2, size, size); ctx.restore();
      // shine sweep across the logo
      const sh = K.prog(u, 1.0, 1.7);
      if (sh > 0 && sh < 1) {
        ctx.save(); K.rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.2); ctx.clip();
        const sx = cx - size + sh * size * 2; const sg = ctx.createLinearGradient(sx - 120 * S, 0, sx + 120 * S, 0);
        sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(cx - size / 2, cy - size / 2, size, size); ctx.restore();
      }
    }
    const ty = cy + 520 * S * 0.5 + 90 * S;
    const ta = K.prog(u, 1.0, 1.6);
    K.text(ctx, o.tagline, cx, ty + (1 - K.out(ta)) * 30 * S, { size: 52 * S, weight: 800, color: o.light ? K.C.tealDark : '#fff', alpha: ta });
    if (o.sub) K.text(ctx, o.sub, cx, ty + 70 * S, { size: 34 * S, weight: 600, color: o.light ? K.C.grey : '#9FD9DF', alpha: K.prog(u, 1.4, 2.0), maxW: W * 0.85 });
  };

  // ---------- store badges (shapes from simple-icons, CC0) ----------
  const GP = [
    ['#FFC107', 'M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594z'],
    ['#00A0FF', 'M1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924z'],
    ['#00D26A', 'M13.544 10.989l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973z'],
    ['#F4364C', 'M13.544 13.056l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z'],
  ];
  const APPLE = 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';
  /** One store badge at (x, y) top-left, height h. kind 'play' | 'apple'. Returns its width. */
  K.storeBadge = (ctx, x, y, h, kind) => {
    const w = h * 3.05, r = h * 0.2;
    ctx.save();
    ctx.fillStyle = '#000'; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, h * 0.025);
    K.rr(ctx, x, y, w, h, r); ctx.fill(); ctx.stroke();
    const isz = h * 0.56, ix = x + h * 0.24, iy = y + (h - isz) / 2;
    ctx.save(); ctx.translate(ix, iy); ctx.scale(isz / 24, isz / 24);
    if (kind === 'play') GP.forEach(([c, d]) => { ctx.fillStyle = c; ctx.fill(new Path2D(d)); });
    else { ctx.fillStyle = '#fff'; ctx.fill(new Path2D(APPLE)); }
    ctx.restore();
    const tx = ix + isz + h * 0.17;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    K.font(ctx, h * 0.19, 600); ctx.fillText(kind === 'play' ? 'GET IT ON' : 'Download on the', tx, y + h * 0.4);
    K.font(ctx, h * 0.36, 700); ctx.fillText(kind === 'play' ? 'Google Play' : 'App Store', tx, y + h * 0.78, x + w - tx - h * 0.12);
    ctx.restore();
    return w;
  };
  /** Both badges side by side, centred on cx (or starting at cx when align 'left'). */
  K.storeBadges = (ctx, cx, y, h, alpha = 1, align = 'center') => {
    const w = h * 3.05, gap = h * 0.28, total = 2 * w + gap;
    const x0 = align === 'left' ? cx : cx - total / 2;
    ctx.save(); ctx.globalAlpha *= alpha;
    K.storeBadge(ctx, x0, y, h, 'play'); K.storeBadge(ctx, x0 + w + gap, y, h, 'apple');
    ctx.restore();
    return total;
  };
  K.SITE = 'xmarttrack.com';
  K.PROJECT = 'A project of XMart Group of Companies';

  /** End card: logo, headline, sub, site pill, store badges, small line, "A project of XMart Group of Companies". */
  K.endCard = (ctx, W, H, u, opts = {}) => {
    const o = Object.assign({ headline: 'Start tracking today', sub: '', small: 'Android & iPhone app  •  Web dashboard' }, opts);
    o.cta = K.SITE; // always the .com address
    const S = Math.min(W, H) / 1080, cx = W / 2, port = H > W;
    const bg = ctx.createRadialGradient(cx, H * 0.4, 10, cx, H * 0.4, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#0A5D63'); bg.addColorStop(0.55, '#003B40'); bg.addColorStop(1, '#00161A');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawStars(ctx, W, H, u, 0.25);
    const a = K.prog(u, 0, 0.7);
    const size = (port ? 360 : 400) * S * (0.7 + 0.3 * K.back(a));
    // layout: portrait = one centred column; landscape = logo left, text column right
    const lx = port ? cx : W * 0.27, ly = port ? H * 0.255 : H * 0.44;
    const tx = port ? cx : W * 0.47, align = port ? 'center' : 'left', maxW = port ? W * 0.86 : W * 0.48;
    if (K.img.logo) {
      ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40 * S;
      K.rr(ctx, lx - size / 2, ly - size / 2, size, size, size * 0.2); ctx.clip();
      ctx.drawImage(K.img.logo, lx - size / 2, ly - size / 2, size, size); ctx.restore();
    }
    let y = port ? ly + 360 * S / 2 + 95 * S : H * 0.23;
    const h1 = K.prog(u, 0.4, 1.0);
    y += K.text(ctx, o.headline, tx, y + (1 - K.out(h1)) * 30 * S, { size: (port ? 62 : 60) * S, weight: 900, alpha: h1, maxW, align });
    if (o.sub) y += K.text(ctx, o.sub, tx, y - 4 * S, { size: 34 * S, weight: 600, color: '#9FD9DF', alpha: K.prog(u, 0.7, 1.2), maxW, align });
    // site pill
    const pa = K.prog(u, 0.9, 1.5); ctx.save(); ctx.globalAlpha = pa; K.font(ctx, 46 * S, 800);
    const pw = ctx.measureText(o.cta).width + 110 * S, ph = 92 * S, py = y + 6 * S, pulse = 1 + 0.025 * Math.sin(u * 5);
    const pcx = port ? cx : tx + pw / 2;
    ctx.translate(pcx, py + ph / 2); ctx.scale(pulse, pulse);
    ctx.fillStyle = K.C.orange; ctx.shadowColor = 'rgba(255,138,31,.6)'; ctx.shadowBlur = 40 * S; K.rr(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.cta, 0, 2 * S); ctx.restore();
    // store badges
    const bh = (port ? 96 : 84) * S, by = py + ph + 40 * S, ba = K.prog(u, 1.2, 1.8);
    K.storeBadges(ctx, tx, by + (1 - K.out(ba)) * 20 * S, bh, ba, align);
    // small line
    let sy = by + bh + 62 * S;
    if (o.small) sy += K.text(ctx, o.small, tx, sy, { size: 30 * S, weight: 600, color: '#CFE8F0', alpha: K.prog(u, 1.4, 2.0), maxW, align });
    // project line, bottom centre (above the 9:16 unsafe zone)
    const pyy = port ? Math.max(sy + 40 * S, H * 0.80) : H - 60 * S;
    const pja = K.prog(u, 1.6, 2.2);
    ctx.save(); ctx.globalAlpha = pja; ctx.strokeStyle = 'rgba(255,170,60,.55)'; ctx.lineWidth = 2 * S;
    K.font(ctx, 30 * S, 700); const pjw = ctx.measureText(K.PROJECT).width;
    ctx.beginPath(); ctx.moveTo(cx - pjw / 2 - 90 * S, pyy - 10 * S); ctx.lineTo(cx - pjw / 2 - 24 * S, pyy - 10 * S);
    ctx.moveTo(cx + pjw / 2 + 24 * S, pyy - 10 * S); ctx.lineTo(cx + pjw / 2 + 90 * S, pyy - 10 * S); ctx.stroke();
    ctx.restore();
    K.text(ctx, K.PROJECT, cx, pyy, { size: 30 * S, weight: 700, color: '#FFD199', alpha: pja });
  };

  /** Caption bar (lower third). lines: [main, sub]. pos: 'top'|'bottom'. Keeps out of the 9:16 unsafe zones. */
  K.caption = (ctx, W, H, alpha, main, sub = '', { pos = 'top', accent = K.C.orange, urdu = false } = {}) => {
    if (alpha <= 0.01) return;
    const S = Math.min(W, H) / 1080, port = H > W;
    const y = pos === 'top' ? (port ? H * 0.115 : 70 * S) : (port ? H * 0.80 : H - 190 * S);
    ctx.save(); ctx.globalAlpha = alpha;
    const fam = urdu ? K.URDU_FONT : K.FONT, size = (port ? 60 : 56) * S;
    K.font(ctx, size, 900, fam); const w1 = Math.min(ctx.measureText(main).width, W * 0.86);
    K.font(ctx, 32 * S, 600, fam); const w2 = sub ? Math.min(ctx.measureText(sub).width, W * 0.86) : 0;
    const lh = urdu ? 1.75 : 1.25, gap = urdu ? 40 * S : 0;
    const bw = Math.max(w1, w2) + 90 * S, bh = sub ? size * lh + 60 * S + gap : size * lh + 24 * S;
    ctx.fillStyle = 'rgba(6,20,30,.82)'; K.rr(ctx, W / 2 - bw / 2, y, bw, bh, 24 * S); ctx.fill();
    ctx.fillStyle = accent; K.rr(ctx, W / 2 - bw / 2, y, 10 * S, bh, 5 * S); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; K.font(ctx, size, 900, fam);
    const my = y + size * (urdu ? 1.3 : 1.02) + 6 * S; ctx.fillText(main, W / 2, my, W * 0.86);
    if (sub) { K.font(ctx, 32 * S, 600, fam); ctx.fillStyle = '#9FE3EA'; ctx.fillText(sub, W / 2, my + (urdu ? 70 : 46) * S, W * 0.86); }
    ctx.restore();
  };

  /** Phone frame; calls draw(ctx, w, h) clipped to the screen at local origin. */
  K.phone = (ctx, x, y, w, draw, { alpha = 1, tilt = 0, dark = true } = {}) => {
    const h = w * 2.08, r = w * 0.13;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x + w / 2, y + h / 2); ctx.rotate(tilt); ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = w * 0.12; ctx.shadowOffsetY = w * 0.05;
    ctx.fillStyle = dark ? '#0B0F17' : '#E5E7EB'; K.rr(ctx, 0, 0, w, h, r); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowColor = 'transparent';
    const b = w * 0.035; ctx.save(); K.rr(ctx, b, b, w - 2 * b, h - 2 * b, r - b); ctx.clip(); ctx.translate(b, b);
    draw(ctx, w - 2 * b, h - 2 * b); ctx.restore();
    ctx.fillStyle = '#0B0F17'; K.rr(ctx, w / 2 - w * 0.15, b + w * 0.025, w * 0.3, w * 0.075, w * 0.04); ctx.fill();
    ctx.restore();
  };

  /** Simple tap ripple + pointer. kind:'tap' (finger circle) or 'mouse'. */
  K.pointer = (ctx, x, y, u, clickAt = -1, { kind = 'mouse', S = 1 } = {}) => {
    const k = clickAt >= 0 ? K.prog(u, clickAt, clickAt + 0.5) : 0;
    if (k > 0 && k < 1) { ctx.save(); ctx.strokeStyle = 'rgba(255,138,31,' + (1 - k) + ')'; ctx.lineWidth = 5 * S; ctx.beginPath(); ctx.arc(x, y, (14 + 50 * k) * S, 0, 6.283); ctx.stroke(); ctx.restore(); }
    ctx.save(); ctx.translate(x, y);
    if (kind === 'tap') { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.arc(0, 0, 30 * S * (1 - 0.2 * Math.sin(Math.PI * k)), 0, 6.283); ctx.fill(); ctx.stroke(); }
    else { ctx.scale(S * 1.6, S * 1.6); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(6, 17); ctx.lineTo(10, 26); ctx.lineTo(14, 24); ctx.lineTo(10, 15); ctx.lineTo(17, 15); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  };

  window.KIT = K;
})();
