(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, mod = (a, n) => ((a % n) + n) % n;
  const ease = u => { u = clamp(u); return u * u * (3 - 2 * u); }, ramp = (x, a, b) => ease((x - a) / (b - a)), TAU = Math.PI * 2;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), noHover = matchMedia("(hover: none)").matches, DPR = () => Math.min(devicePixelRatio || 1, 2);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const FILMS = window.FILMS || [], ROOMS = window.ROOMS;

  // A film whose room isn't in rooms.js still gets a room of its own
  const SPARE = [["#1c2b6b", "#3a51b8", "#eef1ff"], ["#5b1237", "#96265e", "#ffeef5"], ["#d9e4c3", "#f4f9e8", "#17210a"], ["#12363f", "#1f6576", "#e9f8fb"]];
  FILMS.forEach(f => { if (!ROOMS.some(r => r.id === f.room)) { const c = SPARE[(ROOMS.length - 7) % 4]; ROOMS.push({ id: f.room.toLowerCase().replace(/[^a-z0-9]+/g, "-"), key: f.room, name: f.room, kind: "plain", client: "", bg: c[0], glow: c[1], ink: c[2], text: f.line || "" }); } });
  { const at = f => ROOMS.findIndex(r => (r.key || r.id) === f.room), was = FILMS.map((f, i) => [f, i]); was.sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).forEach(([f], i) => { FILMS[i] = f; }); }
  const filmsOf = r => FILMS.filter(f => f.room === (r.key || r.id));

  // ---- turns: numbered frames of a product going round, decoded only around the one on screen ----------------
  const turns = {}; let decoding = 0;
  class Turn {
    constructor(id, loop = true) { this.id = id; this.loop = loop; this.map = new Map(); this.asked = new Set(); turns[id] = this; }
    load() { return this.p ||= new Promise((ok, no) => { this.ok = ok; document.head.append(el("script", { src: `turns/${this.id}.js`, async: true, onerror: no })); }); }
    arrive(d) { this.d = d; this.n = d.f.length; this.ok(this); wake(); }
    wrap(i) { return this.loop ? mod(i, this.n) : clamp(i, 0, this.n - 1); }
    gap(a, b) { const d = Math.abs(a - b); return this.loop ? Math.min(d, this.n - d) : d; }
    ask(i) { if (this.map.has(i) || this.asked.has(i) || decoding > 5) return; this.asked.add(i); decoding++;
      const s = atob(this.d.f[i]), b = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) b[k] = s.charCodeAt(k);
      createImageBitmap(new Blob([b], { type: "image/webp" })).then(m => this.map.set(i, m), () => {}).finally(() => { this.asked.delete(i); decoding--; wake(); }); }
    at(f, near = 5) { if (!this.d) { this.load().catch(() => {}); return null; } const i = this.wrap(Math.round(f)); this.ask(i); for (let k = 1; k <= near; k++) { this.ask(this.wrap(i + k)); this.ask(this.wrap(i - k)); }
      if (this.map.size > near * 2 + 6) for (const [k, m] of this.map) if (this.gap(k, i) > near + 2) { m.close?.(); this.map.delete(k); }
      let best = null, g = 1e9; for (const k of this.map.keys()) { const d = this.gap(k, i); if (d < g) { g = d; best = k; } } this.sharp = g === 0; return best === null ? null : this.map.get(best); }
    drop() { for (const m of this.map.values()) m.close?.(); this.map.clear(); }
  }
  window.TURN = (id, d) => turns[id]?.arrive(d);
  const T = (id, loop) => turns[id] || new Turn(id, loop);
  const fit = c => { const d = DPR(), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = "high"; return [g, w, h]; };
  const put = (g, im, x, y, w, a = 1) => { if (!im) return; const h = w * im.height / im.width; g.globalAlpha = a; g.drawImage(im, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1; };

  const veil = document.createElement("canvas"), haze = (g, im, x, y, w, a, colour) => { if (!im) return; g.globalAlpha = 1; if (a < .02) return put(g, im, x, y, w); const d = DPR(), h = w * im.height / im.width; veil.width = Math.ceil(w * d); veil.height = Math.ceil(h * d); const v = veil.getContext("2d"); v.drawImage(im, 0, 0, veil.width, veil.height); v.globalCompositeOperation = "source-atop"; v.globalAlpha = a; v.fillStyle = colour; v.fillRect(0, 0, veil.width, veil.height); g.drawImage(veil, x - w / 2, y - h / 2, w, h); };

  // ---- the backdrop: every product has its own colour, and they blend as you move ------------------------------
  const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, gam = c => Math.round(255 * clamp(c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055));
  const lab = h => { const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16))), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const rgb = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return `rgb(${gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s)} ${gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s)} ${gam(-.0041960863 * l - .7034186147 * m + 1.707614701 * s)})`; };
  const memo = {}, L = h => memo[h] ||= lab(h), mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  const tone = r => ({ bg: L(r.bg), glow: L(r.glow), ink: L(r.ink) }), blend = (a, b, u) => ({ bg: mix(a.bg, b.bg, u), glow: mix(a.glow, b.glow, u), ink: mix(a.ink, b.ink, ramp(u, .42, .58)) });
  let shown = ""; const paint = t => { const v = [rgb(t.bg), rgb(t.glow), rgb(t.ink)], k = v.join(); if (k === shown) return; shown = k; ["--bg", "--glow", "--ink"].forEach((n, i) => root.style.setProperty(n, v[i])); $('meta[name="theme-color"]').content = v[0]; };

  // ---- big names: the letters narrow and widen as the product turns ------------------------------------------
  const nameFit = (sp, part = .94, tallest = sp.tallest || .5) => { sp.style.fontStretch = "125%"; sp.style.fontSize = "100px"; const w = sp.offsetWidth || 1; sp.style.fontSize = Math.min(innerWidth * part / w * 100, innerHeight * tallest) + "px"; sp.st = 0; };
  const nameWide = (sp, u) => { const v = Math.round(lerp(62, 125, clamp(u)) * 2) / 2; if (sp.st !== v) { sp.st = v; sp.style.fontStretch = v + "%"; } };

  // ---- dragging -------------------------------------------------------------------------------------------------
  const drag = (c, o) => { let id = null, x = 0, moved = 0, t = 0; c.addEventListener("pointerdown", e => { if (e.button) return; id = e.pointerId; x = e.clientX; moved = 0; t = e.timeStamp; o.start?.(e); wake(); });
    c.addEventListener("pointermove", e => { if (e.pointerId !== id) { if (e.pointerType === "mouse") o.hover?.(e); return; } const dx = e.clientX - x; x = e.clientX; moved += Math.abs(dx); if (moved > 6 && !c.hasPointerCapture(id)) c.setPointerCapture(id); o.move?.(dx, e, Math.max(8, e.timeStamp - t)); t = e.timeStamp; wake(); });
    const up = e => { if (e.pointerId !== id) return; id = null; o.end?.(e, moved < 8 && e.type === "pointerup"); wake(); }; ["pointerup", "pointercancel", "lostpointercapture"].forEach(n => c.addEventListener(n, up)); };

  // ---- opening: seven products on one turntable --------------------------------------------------------------
  // w: drawn width compared with the others, dy: how far its feet sit below the frame's middle, f: frame facing you at the front
  const STAND = { amrit: { w: .98, dy: -.02, f: 57 }, astra: { w: 1.0, dy: .02, f: 38 }, frost: { w: 1.16, dy: .04, f: 0 }, peg: { w: 1.02, dy: 0, f: 45 }, pen: { w: .56, dy: -.04, f: 4 }, switch: { w: .86, dy: .02, f: 4 }, keycaps: { w: .62, dy: .02, f: 0 } };
  const RING = ROOMS.filter(r => STAND[r.id]), NR = RING.length, STEP = TAU / NR;
  const ring = { c: $("#ring"), free: 0, v: 0, held: false, rest: 0, hits: [], R: 0, front: -1, name: $("#front span") };
  ring.minis = RING.map(r => T(r.id + ".mini"));
  drag(ring.c, { start() { ring.held = true; ring.v = 0; ring.to = null; }, move(dx, e, dt) { const k = 1.9 / Math.min(innerWidth, 1100); ring.free += dx * k; ring.v = dx * k / dt * 16; },
    end(e, tap) { ring.held = false; ring.rest = performance.now() + 5000; if (tap) { const b = ring.c.getBoundingClientRect(), h = ring.hits.find(h => Math.hypot((e.clientX - b.left - h.x) / h.w, (e.clientY - b.top - h.y) / h.h) < .5); if (h) h.i === ring.front ? goTo(RING[h.i].id) : ring.turnTo(h.i); } } });
  ring.turnTo = i => { let d = mod(-i * STEP - ring.R + Math.PI, TAU) - Math.PI; ring.to = ring.free + d; ring.rest = performance.now() + 6000; wake(); };
  ring.c.addEventListener("keydown", e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); ring.turnTo(mod(ring.front + d, NR)); } if (e.key === "Enter") goTo(RING[ring.front].id); });
  ring.frame = (dt, p, now) => {
    if (ring.to != null) { ring.free += (ring.to - ring.free) * (1 - Math.exp(-6 * dt)); if (Math.abs(ring.to - ring.free) < .002) ring.to = null; }
    else if (!ring.held) { ring.free += ring.v * dt * 60; ring.v *= Math.exp(-3 * dt); if (!still.matches && now > ring.rest && p < .02) ring.free -= dt * STEP / 7; }
    const home = Math.round(ring.free / TAU) * TAU, R = lerp(ring.free, home, ramp(p, .55, .95)) - ease(p) * TAU; ring.R = R;
    const [g, W, H] = fit(ring.c), tall = H > W, cx = W / 2, cy = H * (tall ? .43 : .47), RX = tall ? W * .62 : Math.min(W * .37, H * .78), RY = H * (tall ? .13 : .135), B = tall ? Math.min(W * .84, H * .5) : Math.min(W * .40, H * .74), css = getComputedStyle(root), ink = css.getPropertyValue("--ink"), far = css.getPropertyValue("--bg");
    // the platter: a rim with ticks, so the turning is felt even between products
    const py = cy - RY * 1.35 + B * .235, rx = RX * 1.3, ry = (RY * 1.35 + B * .09) * 1.3; g.strokeStyle = g.fillStyle = ink; g.globalAlpha = .07; g.beginPath(); g.ellipse(cx, py, rx, ry, 0, 0, TAU); g.fill(); g.lineWidth = 1.4;
    for (let k = 0; k < 126; k++) { const a = k / 126 * TAU + R, z = Math.cos(a), l = k % 18 ? 1.035 : 1.075; g.globalAlpha = lerp(.12, .6, (z + 1) / 2); g.beginPath(); g.moveTo(cx + Math.sin(a) * rx, py + z * ry); g.lineTo(cx + Math.sin(a) * rx * l, py + z * ry * l); g.stroke(); }
    g.globalAlpha = 1;
    const items = RING.map((r, i) => { const a = i * STEP + R, z = Math.cos(a); return { r, i, a, z, x: Math.sin(a) }; }).sort((a, b) => a.z - b.z); ring.hits = [];
    for (const it of items) { const s = STAND[it.r.id], q = (it.z + 1) / 2, k = lerp(.40, 1, Math.pow(q, 1.25)), w = B * s.w * k, x = cx + it.x * RX, y = cy + (it.z - 1) * RY * 1.35 + s.dy * w + B * .02, t = ring.minis[it.i], big = it.z > .9 && T(it.r.id === "keycaps" || it.r.id === "switch" || it.r.id === "frost" || it.r.id === "pen" ? it.r.id + ".mini" : it.r.id + (W * DPR() > 1000 ? ".lg" : ".mid"));
      const n = t.n || 48, f = s.f - it.a / TAU * n; let im = t.at(f, it.z > .3 ? 4 : 2); if (big && big !== t && big.p) { const bi = big.at(f, 3); if (bi && big.sharp) im = bi; }
      if (!SHADOWED.has(it.r.id)) { g.globalAlpha = .30 * k; g.fillStyle = "#000"; g.filter = "none"; const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, "#000"); gr.addColorStop(1, "#0000"); g.save(); g.translate(x, cy + (it.z - 1) * RY * 1.35 + B * .33 * k); g.scale(w * .42, w * .055); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
      haze(g, im, x, y, w, .82 * Math.pow(1 - q, .8), far); ring.hits.unshift({ i: it.i, x, y, w: w * .9, h: w * .8 }); }
    const pos = mod(-R / STEP, NR), a = Math.floor(pos), u = pos - a, A = RING[a % NR], Bz = RING[(a + 1) % NR], f = u < .5 ? a % NR : (a + 1) % NR; ring.tone = blend(tone(A), tone(Bz), ramp(u, .28, .72));
    if (f !== ring.front) { ring.front = f; ring.name.textContent = RING[f].name; nameFit(ring.name, tall ? .96 : .92); $("#go").textContent = "See " + RING[f].name; $("#go").href = "#" + RING[f].id; }
    nameWide(ring.name, 1 - 2.2 * Math.max(0, Math.min(u, 1 - u) - .04));
    if (!ring.up && ring.minis.every(m => m.d)) { ring.up = 1; T("amrit" + (W * DPR() > 1000 ? ".lg" : ".mid")).load().catch(() => {}); }
    return ring.held || ring.to != null || Math.abs(ring.v) > 1e-4 || (!still.matches && p < .02);
  };
  const SHADOWED = new Set(["astra", "frost", "peg", "switch"]);

  // ---- sound: real recordings, shared by the keyboard and the switch -------------------------------------------
  let ac, buf = {}, quiet = false; const sound = async () => { if (ac) { ac.state === "suspended" && ac.resume(); return; } ac = new (window.AudioContext || window.webkitAudioContext)(); for (const k in window.SFX || {}) { const s = atob(SFX[k]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); ac.decodeAudioData(b.buffer).then(x => buf[k] = x, () => {}); } };
  const play = (k, v = 1, rate = 1) => { if (quiet || !ac || !buf[k]) return; const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = buf[k]; n.playbackRate.value = rate; g.gain.value = v; n.connect(g).connect(ac.destination); n.start(); };
  const muteButton = () => { const b = el("button", { type: "button", className: "mute", textContent: quiet ? "Sound off" : "Sound on" }); b.setAttribute("aria-pressed", !quiet); b.onclick = () => { quiet = !quiet; $$(".mute").forEach(m => { m.textContent = quiet ? "Sound off" : "Sound on"; m.setAttribute("aria-pressed", !quiet); }); sound(); }; return b; };

  // ---- rooms ----------------------------------------------------------------------------------------------------
  const W0 = () => innerWidth / innerHeight;
  // until a live scene is ready (or if it never is), its pre-rendered product stands on the stage
  const standIn = (R, id, f, w, y) => { const [g, W, H] = fit(R.s), t = T(id + ".mini"), im = t.at(f - R.a * (t.n || 48), 3); put(g, im, W / 2, H * y, Math.min(W * w, H * 1.1)); R.s.style.opacity = 1; return !im; };
  const size = W => W * DPR() > 1000 ? ".lg" : ".mid";
  const KIND = {
    water(R) { // the pad rises through a waterline; below it the picture is bent and tinted
      const off = document.createElement("canvas");
      return (dt, p, now) => { const [g, W, H] = fit(R.c), t = T("amrit" + size(W)), up = ramp(p, .02, .52), out = ramp(p, .50, .74), w = Math.min(W * (W > H ? .62 : 1.12), H * 1.02), a = R.a - p * 1.15 + .02, im = t.at(57 + a * (t.n || 60), 5), cy = lerp(H * 1.02, H * .47, up) + Math.sin(now / 1400) * 5 * (still.matches ? 0 : 1), wy = lerp(H * .60, H * 1.12, out), tt = still.matches ? 0 : now / 1000;
        if (im) { if (wy > 0) { g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); for (let x = W; x >= 0; x -= 12) g.lineTo(x, wy + wave(x, tt)); g.closePath(); g.clip(); put(g, im, W / 2, cy, w); g.restore(); }
          if (wy < H) { off.width = W; off.height = H; const o = off.getContext("2d"), h = w * im.height / im.width; put(o, im, W / 2, cy, w); o.save(); o.translate(0, 2 * wy); o.scale(1, -1); o.beginPath(); o.rect(0, 0, W, wy); o.clip(); put(o, im, W / 2, cy, w, .55); o.restore();
            for (let y = Math.max(0, Math.floor(wy) - 6); y < H; y += 3) { const d = (y - wy) / H, s = Math.sin(y * .11 - tt * 2.6) * (3 + d * 30) + Math.sin(y * .037 + tt * 1.3) * (2 + d * 22); if (y < wy + wave(W / 2, tt)) continue; g.globalAlpha = clamp(.72 - d * 1.5); g.drawImage(off, 0, y, W, 3, s, y, W, 3); } g.globalAlpha = 1; } }
        if (wy < H) { const q = g.createLinearGradient(0, wy, 0, H); q.addColorStop(0, "rgba(2,26,66,.42)"); q.addColorStop(1, "rgba(1,10,28,.92)"); g.fillStyle = q; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, wy + wave(x, tt)); g.lineTo(W, H); g.fill();
          for (let k = 0; k < 9; k++) { const y = wy + (k * k) * H * .0045 + 1, fade = (1 - k / 9); g.strokeStyle = "#bfe3ff"; g.globalAlpha = fade * (k ? .22 : .8); g.lineWidth = k ? 1.2 : 1.6; g.beginPath(); for (let x = 0; x <= W + 14; x += 14) { const n = Math.sin(x * .006 * (1 + k * .13) + k * 2.1 + tt * (.7 + k * .12)); if (k && n < .15) { g.moveTo(x + 14, y); continue; } const yy = y + wave(x + k * 90, tt) * (1 + k * .5); x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); } g.globalAlpha = 1; }
        nameWide(R.name, .5 + .5 * Math.cos(a * TAU)); R.name.style.opacity = lerp(.25, 1, up); return !still.matches; }; },

    light(R) { // first it turns, then it stops and one lamp follows the pointer
      R.lamp = .62; R.aim = .62; R.touched = 0; const seek = e => { const b = R.c.getBoundingClientRect(); R.aim = clamp((e.clientX - b.left) / b.width); R.touched = performance.now(); wake(); };
      R.hover = seek; R.move = (dx, e) => { if (R.p > .5) { R.aim = clamp(R.aim + dx / R.c.clientWidth * 1.3); R.touched = performance.now(); return true; } };
      return (dt, p, now) => { const [g, W, H] = fit(R.c), t = T("astra" + size(W)), l = T("astra-light" + size(W), false), k = ramp(p, .50, .60), w = Math.min(W * (W > H ? .60 : 1.06), H * .98), n = t.n || 60, free = R.a * (1 - ramp(p, .40, .50)), a = lerp(-1.1, 0, ramp(p, 0, .5)) + (R.a ? free : 0), im = t.at(39 + a * n, 5);
        if (R.p > .2) l.load().catch(() => {}); if (!still.matches && now - R.touched > 2600) R.aim = .5 + .42 * Math.sin(now / 2300); R.lamp += (R.aim - R.lamp) * (1 - Math.exp(-9 * dt)); const cy = H * .48, lx = W * lerp(.06, .94, R.lamp);
        if (k > 0) { const q = g.createRadialGradient(lx, H * .20, 0, lx, H * .20, Math.max(W, H) * .52); q.addColorStop(0, `rgba(226,238,240,${.30 * k})`); q.addColorStop(.25, `rgba(150,170,174,${.13 * k})`); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(0, 0, W, H); }
        put(g, im, W / 2, cy, w * (1000 / 860) * .86, k < 1 ? 1 : 0); if (k > 0) put(g, l.at(R.lamp * ((l.n || 48) - 1), 6), W / 2, cy, w * (1200 / 1032) * .86, k);
        nameWide(R.name, k > .5 ? lerp(.72, 1, Math.abs(R.lamp - .5) * 2) : Math.abs(Math.cos(a * Math.PI))); return !still.matches && p > .45; }; },

    swap(R) { // three boards rendered from the same cameras, so the colour changes and nothing moves
      const V = [["black", "Black", "#1b1c1e", { bg: "#f0d51a", glow: "#ffec6b", ink: "#17150a" }], ["white", "White", "#f4f4f2", { bg: "#0b4f8a", glow: "#1b78c4", ink: "#eef7ff" }], ["yellow", "Yellow", "#f2c811", { bg: "#17181a", glow: "#3c3f43", ink: "#fdf6d4" }]]; let cur = 0, was = 0, u = 1, from = R.tone;
      V.forEach(([, n, c, t], i) => { const b = el("button", { type: "button", className: "chip", title: n }); b.style.setProperty("--c", c); b.setAttribute("aria-label", n + " pegboard"); b.setAttribute("aria-pressed", !i); b.onclick = () => { if (i === cur) return; was = cur; cur = i; u = 0; from = R.tone; $$(".chip", R.ctl).forEach((x, k) => x.setAttribute("aria-pressed", k === i)); wake(); }; R.ctl.append(b); });
      return (dt, p) => { const [g, W, H] = fit(R.c), t = T("peg-" + V[cur][0] + size(W)), o = T("peg-" + V[was][0] + size(W)), w = Math.min(W * (W > H ? .60 : 1.12), H * 1.06), a = R.a - lerp(-.16, .84, ease(p)), f = 0 + a * 48, im = t.at(f, 5); if (im && u < 1) u = Math.min(1, u + dt * 2.6); if (u < 1) put(g, o.at(f, 3), W / 2, H * .48, w); put(g, im, W / 2, H * .48, w, was === cur ? 1 : ease(u)); R.tone = blend(from, tone(V[cur][3]), ease(u)); if (u === 1) was = cur; else R.recolour = true;
        nameWide(R.name, .5 + .5 * Math.cos(a * TAU)); return u < 1; }; },

    explode(R) { // scroll takes the pen apart along its own axis, then the board turns up
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); R.tags.append(svg); let tags;
      return (dt, p) => { asset("pen-parts").then(wake, () => {}); const [g, W, H] = fit(R.c), tall = H > W, x = T(tall ? "pen-apart.mid" : "pen-apart.lg", false), n = x.n || 48, u = ramp(p, .07, .52), gone = ramp(p, .70, .78), f = u * (n - 1), im = x.at(f, 6), rot = tall ? -.80 : 0, w = tall ? Math.min(H * .76, W * 1.85) : Math.min(W * .94, H * 1.55), cx = W * (tall ? .52 : .55), cy = H * (tall ? .41 : .43), h = w * 950 / 1700;
        if (im && gone < 1) { g.save(); g.translate(cx, cy); g.rotate(rot); g.globalAlpha = 1 - gone; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1; }
        const P = window.PEN_PARTS; if (P) { tags ||= P.names.map(m => { const b = el("b", { textContent: m }), l = document.createElementNS("http://www.w3.org/2000/svg", "path"); R.tags.append(b); svg.append(l); return { b, l }; }); const k = ramp(p, .44, .54) * (1 - ramp(p, .66, .72)); R.tags.style.opacity = k; R.tags.style.visibility = k ? "" : "hidden";
          if (k) { const fr = P.at[Math.round(f)], cs = Math.cos(rot), sn = Math.sin(rot), pts = fr.map(([a, t, b]) => { const X = (a - .5) * w, Y = ((t + b) / 2 - .5) * h, r = Math.max(6, (b - t) * h * .30); return [cx + X * cs - Y * sn, cy + X * sn + Y * cs, r]; }), A = pts[P.first], Z = pts[P.last], len = Math.hypot(Z[0] - A[0], Z[1] - A[1]) || 1, nx = -(Z[1] - A[1]) / len, ny = (Z[0] - A[0]) / len;
            pts.forEach(([px, py, r], i) => { const s = P.side[i], d = tall ? 30 : 62 + (P.far[i] || 0), bx = px + nx * s * (r + d), by = py + ny * s * (r + d); const t = tags[i].b; t.style.left = (tall ? clamp(bx, s < 0 ? t.offsetWidth + 12 : 12, s < 0 ? W - 12 : W - 12 - t.offsetWidth) : bx) + "px"; t.style.top = by + "px"; t.style.transform = tall ? `translate(${s < 0 ? -100 : 0}%,-50%)` : ""; tags[i].l.setAttribute("d", `M${px + nx * s * r} ${py + ny * s * r}L${px + nx * s * (r + d - (tall ? 5 : 14))} ${py + ny * s * (r + d - (tall ? 5 : 14))}`); }); } }
        if (p > .55) { const b = T("board" + size(W)); const bi = b.at(-R.a * 48 + lerp(4, -14, ramp(p, .7, 1)), 4); if (gone > 0) put(g, bi, W / 2, H * .47 + (1 - gone) * H * .10, Math.min(W * (tall ? 1.2 : .74), H * 1.25), gone); }
        nameWide(R.name, gone > .5 ? 1 : 1 - u * .85); R.name.style.opacity = 1 - .82 * ramp(p, .40, .50) * (1 - gone); return false; }; },

    type(R) { // your own keys move the keys
      let text = "", quietAt = 0, demo = 0, pitch = .78, yaw = 0; R.live = "frost"; R.name.tallest = .36; R.c.tabIndex = 0; R.c.setAttribute("aria-label", "Arion Frost keyboard. Type and its keys move."); R.ctl.append(muteButton());
      const say = s => { text = s; R.name.textContent = s || R.r.name; nameFit(R.name); nameWide(R.name, 1); }, KEYS = ["k1", "k2", "k3"], tick = d => play(d ? KEYS[Math.random() * 3 | 0] : "kup", d ? .9 : .5, .94 + Math.random() * .12);
      const hit = (k, d) => { if (!k || k.down === d) return; k.down = d; tick(d); wake(); }, busy = () => { quietAt = performance.now() + 5000; if (demo) { demo = 0; say(""); } };
      const chr = c => ({ Space: " ", Comma: ",", Period: ".", Slash: "/", Minus: "-", Semicolon: ";", Quote: "'" })[c] ?? (/^Key/.test(c) ? c[3] : /^Digit/.test(c) ? c[5] : ""), letter = c => { if (c === "Backspace") say(text.slice(0, -1)); else { const s = chr(c); if (s) say(((text + s).length > 14 ? s.trim() : text + s)); } };
      const on = () => R.seen && R.world && !document.body.classList.contains("busy");
      addEventListener("keydown", e => { if (!on() || e.metaKey || e.ctrlKey || e.altKey) return; const k = R.world.by[e.code]; if (!k) return; if (document.activeElement === R.c && (e.code === "Space" || e.code === "Slash" || e.code === "Quote")) e.preventDefault(); sound(); busy(); if (!e.repeat) letter(e.code); hit(k, true); });
      addEventListener("keyup", e => { const k = R.world?.by[e.code]; if (k?.down) hit(k, false); }); addEventListener("blur", () => R.world?.keys.forEach(k => k.down = false));
      let held; R.start = e => { if (!R.world) return; const b = R.c.getBoundingClientRect(); held = R.world.at(e.clientX - b.left, e.clientY - b.top); if (held) { sound(); busy(); letter(held.code); hit(held, true); } }; R.end = () => { hit(held, false); held = null; };
      const WORD = ["KeyA", "KeyR", "KeyI", "KeyO", "KeyN", "Space", "KeyF", "KeyR", "KeyO", "KeyS", "KeyT"]; let next = 0, last;
      return (dt, p, now) => { if (!R.world) return standIn(R, "frost", 5, W0() > 1 ? .62 : .98, W0() > 1 ? .57 : .49); const seen = R.seen && !document.hidden; if (now > quietAt && text && !demo) say(""); if (seen && !still.matches && now > quietAt && now > next) { hitQuiet(last, false); if (demo && demo > WORD.length) { demo = 0; say(""); next = now + 4200; } else { if (demo < WORD.length) { const c = WORD[demo]; last = R.world.by[c]; hitQuiet(last, true); letter(c); const l = last; setTimeout(() => { hitQuiet(l, false); wake(); }, 110); } demo++; next = now + (demo > WORD.length ? 2200 : 250); } }
        const W = R.c.clientWidth, H = R.c.clientHeight; R.world.draw({ dt, yaw: lerp(-.62, W < H ? .34 : .06, ramp(p, 0, .55)) + R.a * 3, pitch: lerp(.50, W < H ? 1.12 : .86, ramp(p, 0, .6)), lift: W < H ? -.02 : -.10 }); return true; };
      function hitQuiet(k, d) { if (k) k.down = d; } },

    press(R) { let type = 0, want = 0, tr = 0, v = 0, auto = 0, hold = false; R.live = "press"; const N = ["Linear", "Tactile", "Clicky"], K = ["lin", "tac", "cli"], b = N.map((n, i) => { const x = el("button", { type: "button", textContent: n }); x.setAttribute("aria-pressed", !i); x.onclick = () => { type = i; b.forEach((y, k) => y.setAttribute("aria-pressed", k === i)); sound(); want = 1; auto = performance.now() + 260; setTimeout(() => play(K[i] + "1"), 40); wake(); }; return x; }); R.ctl.append(...b, muteButton());
      R.c.tabIndex = 0; R.c.setAttribute("aria-label", "A mechanical switch cut in half. Press and hold to push it down."); const down = () => { if (hold) return; hold = true; sound(); want = 1; play(K[type] + "1"); wake(); }, up = () => { if (!hold) return; hold = false; want = 0; play(K[type] + "0", .8); wake(); };
      R.start = down; R.end = up; R.c.addEventListener("keydown", e => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); down(); } }); R.c.addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") up(); }); let idle = 0;
      return (dt, p, now) => { if (!R.world) return standIn(R, "switch", 4, W0() > 1 ? .40 : .86, .49); if (auto && now > auto) { auto = 0; if (!hold) { want = 0; play(K[type] + "0", .8); } } if (!still.matches && !hold && !auto && now > idle) { idle = now + 3200; want = 1; setTimeout(() => { if (!hold) want = 0; wake(); }, 420); }
        v += ((want - tr) * 520 - v * 38) * dt; tr = clamp(tr + v * dt, 0, 1); if (tr === 1 || tr === 0) v = 0; const o = ramp(p, .02, .30) * (1 - ramp(p, .42, .60)); R.world.draw({ travel: tr, type, open: { lift: o, front: ramp(p, .04, .34) }, yaw: lerp(-.78, -.34, ramp(p, 0, .6)) + R.a * 2.4, lift: R.c.clientWidth < R.c.clientHeight ? .02 : .04 }); nameWide(R.name, 1 - tr * .8); return true; }; },

    drop(R) { R.live = "drop"; let t = -1; return (dt, p) => { if (!R.world) return standIn(R, "keycaps", 0, W0() > 1 ? .24 : .52, .47); const to = lerp(.55, R.world.end, clamp(p / .92)); if (t < 0) t = to; t += (to - t) * (1 - Math.exp(-8 * dt)); R.world.draw({ t, yaw: -R.a * 1.6, turn: R.a * 5 }); nameWide(R.name, ramp(t, 1.4, 4)); R.name.style.opacity = lerp(.2, 1, ramp(t, 2.9, 4.2)); return Math.abs(to - t) > .002; }; },

    plain(R) { const f = filmsOf(R.r).at(-1); R.c.remove(); const v = el("video", { muted: true, loop: true, playsInline: true, src: `films/${f.id}-loop.mp4`, poster: `films/${f.id}.webp` }); v.style.cssText = `position:absolute;left:50%;top:47%;transform:translate(-50%,-50%);height:min(66svh,${Math.round(86 * f.h / f.w)}vw);border-radius:16px`; R.pin.insertBefore(v, R.pin.querySelector(".about")); return (dt, p) => { R.seen && !still.matches && v.paused && v.play().catch(() => {}); nameWide(R.name, .5 + .5 * Math.cos(p * TAU)); return false; }; }
  };
  const wave = (x, t) => Math.sin(x * .011 + t * 1.5) * 2.6 + Math.sin(x * .027 - t * 1.1) * 1.4;

  // short silent previews play only while their card is on screen
  const peek = new IntersectionObserver(es => es.forEach(e => { const v = $("video", e.target); if (e.isIntersecting && !still.matches) { v.src ||= v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { threshold: .45 });
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const host = $("#rooms"), rooms = ROOMS.map(r => {
    const name = el("span", { textContent: r.name }), c = el("canvas"), R = { r, name, c, a: 0, v: 0, p: 0, tone: tone(r), ctl: el("div", { className: "ctl" }), tags: el("div", { className: "tags" }) };
    if (["type", "press", "drop"].includes(r.kind)) R.s = el("canvas", { className: "stand" });
    R.pin = el("div", { className: "pin" }, el("p", { className: "name", ariaHidden: "true" }, name), ...(R.s ? [R.s] : []), c, R.tags, el("div", { className: "about" }, el("h2", { textContent: r.name }), el("p", { textContent: (noHover && r.touch) || r.text }), ...(r.note ? [el("p", { className: "note", textContent: r.note })] : [])), R.ctl);
    R.track = el("div", { className: "track" }, R.pin); R.films = el("div", { className: "films" }); const row = el("div", { className: "row", role: "group" }); row.setAttribute("aria-label", r.name + " films");
    filmsOf(r).forEach(f => { const v = el("video", { muted: true, loop: true, playsInline: true, preload: "none" }); v.dataset.src = `films/${f.id}-loop.mp4`; v.tabIndex = -1; const pic = el("span", { className: "pic" }, el("img", { src: `films/${f.id}.webp`, alt: "", loading: "lazy" }), v); pic.style.setProperty("--ar", `${f.w}/${f.h}`); const b = el("button", { type: "button", className: "film" }, pic, el("span", { className: "cap" }, el("span", { textContent: f.title }), ...(filmsOf(r).length === 1 && f.line ? [el("p", { textContent: f.line })] : []), el("i", { textContent: clock(f.s) }))); b.setAttribute("aria-label", `Play ${r.name}: ${f.title}, ${Math.round(f.s)} seconds`); b.onclick = () => open(FILMS.indexOf(f)); v.addEventListener("playing", () => v.classList.add("on")); peek.observe(b); row.append(b); });
    if (row.children.length === 1) R.films.classList.add("one");
    const steps = el("div", { className: "steps" }, ...[["Back", -1], ["More films", 1]].map(([t, d]) => el("button", { type: "button", textContent: t, onclick: () => row.scrollBy({ left: d * row.clientWidth * .8, behavior: still.matches ? "auto" : "smooth" }) }))); R.row = row; R.steps = steps; row.addEventListener("keydown", e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], f = d && document.activeElement[d < 0 ? "previousElementSibling" : "nextElementSibling"]; if (f) { e.preventDefault(); f.focus({ preventScroll: true }); f.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "nearest", inline: "start" }); } }); R.films.append(row, steps);
    R.el = el("section", { id: r.id, className: "room " + r.kind }, R.track, R.films); R.el.setAttribute("aria-label", r.name); if (!row.children.length) R.films.hidden = true; host.append(R.el);
    if (r.kind !== "plain") R.c.setAttribute("aria-label", r.name + ", a turnable 3D render"), R.c.setAttribute("role", "img"); R.step = KIND[r.kind](R); R.grab = () => drag(R.c, { start(e) { R.held = true; R.v = 0; R.start?.(e); }, hover: e => R.hover?.(e), move(dx, e, dt) { if (R.move?.(dx, e)) return; const k = dx / Math.max(420, innerWidth * .62); R.a += R.r.kind === "type" || R.r.kind === "press" ? k * .5 : -k; R.v = 0; if (!["type", "press"].includes(R.r.kind)) R.v = -k / dt * 16; }, end(e, tap) { R.held = false; R.end?.(e, tap); } }); R.grab(); return R; });

  // live scenes are made just before you reach them and thrown away after, so only one or two ever run
  const wakeLive = R => { if (!R.live || R.world || R.making || R.failed) return; R.making = true; (R.live === "frost" ? asset("frost-top") : Promise.resolve()).then(() => LIVE[R.live](R.c)).then(w => { R.making = false; if (!R.near) { w.dispose(); fresh(R); return; } R.world = w; w.resize(R.c.clientWidth, R.c.clientHeight, DPR()); wake(); }).catch(() => { R.making = false; R.failed = true; if (R.s) R.s.remove(); fresh(R); const id = { frost: "frost", press: "switch", drop: "keycaps" }[R.live]; R.step = (dt, p) => { const [g, W, H] = fit(R.c), t = T(id + ".mini"); put(g, t.at((p - R.a) * (t.n || 48), 4), W / 2, H * .47, Math.min(W * .9, H * .8)); return false; }; wake(); }); };
  const fresh = R => { const n = R.c.cloneNode(); R.c.replaceWith(n); R.c = n; R.grab(); }, sleepLive = R => { if (R.world) { R.world.dispose(); R.world = null; fresh(R); } };
  const got = {}, asset = n => got[n] ||= new Promise((ok, no) => document.head.append(el("script", { src: `turns/${n}.js`, onload: ok, onerror: no })));

  // ---- films ----------------------------------------------------------------------------------------------------
  const dlg = $("#player"), big = $("video", dlg); let at = 0;
  const open = i => { at = mod(i, FILMS.length); const f = FILMS[at], r = ROOMS.find(r => (r.key || r.id) === f.room); big.poster = `films/${f.id}.webp`; big.src = `films/${f.id}.mp4`; big.setAttribute("aria-label", f.title); $("p", dlg).textContent = `${r.name}: ${f.title}`; if (!dlg.open) { dlg.showModal(); document.body.classList.add("busy"); } big.play().catch(() => {}); };
  dlg.addEventListener("close", () => { big.pause(); big.removeAttribute("src"); big.load(); document.body.classList.remove("busy"); }); $("[data-close]", dlg).onclick = () => dlg.close(); $$("[data-step]", dlg).forEach(b => b.onclick = () => open(at + +b.dataset.step));

  // ---- the dial and its index -------------------------------------------------------------------------------------
  const dial = $("#dial"), nav = $("#index"), svg = $("svg", dial), line = (a, r0, r1, c) => { const l = document.createElementNS("http://www.w3.org/2000/svg", "line"), x = Math.sin(a), y = -Math.cos(a); Object.entries({ x1: x * r0, y1: y * r0, x2: x * r1, y2: y * r1, class: c || "" }).forEach(([k, v]) => l.setAttribute(k, v)); svg.append(l); return l; };
  const ticks = rooms.map((R, i) => line(i / rooms.length * TAU, 18, 25)), hand = line(0, 0, 13, "hand");
  rooms.forEach(R => { const n = filmsOf(R.r).length; $("ol", nav).append(el("li", {}, el("a", { href: "#" + R.r.id, onclick: () => menu(false) }, R.r.name, el("span", {}, ...(R.r.client ? [el("i", { textContent: R.r.client + ", " })] : []), n ? `${n} film${n === 1 ? "" : "s"}` : "")))); }); $("ol", nav).append(el("li", {}, el("a", { href: "#contact", onclick: () => menu(false) }, "Contact")));
  const menu = o => { nav.classList.toggle("open", o); nav.inert = !o; dial.setAttribute("aria-expanded", o); $("span", dial).textContent = o ? "Close" : "Index"; document.body.classList.toggle("busy", o); document.body.style.overflow = o ? "hidden" : ""; if (o) $("a", nav).focus({ preventScroll: true }); };
  dial.onclick = () => menu(!nav.classList.contains("open")); addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); dial.focus(); } });
  const goTo = id => { document.getElementById(id).scrollIntoView({ behavior: still.matches ? "auto" : "smooth" }); };

  // ---- closing picture: everyone in a row ---------------------------------------------------------------------------
  const fam = $("#family"); const family = now => { const [g, W, H] = fit(fam), wide = W > 700, B = Math.min(W / (wide ? 4.1 : 3.4), H * 1.2), t = still.matches ? 0 : now / 1000; RING.forEach((r, i) => { const s = STAND[r.id], m = ring.minis[i], x = lerp(B * .36, W - B * .22, i / (NR - 1)); put(g, m.at(s.f + Math.sin(t * .5 + i * .9) * 5, 3), x, H * .52, B * s.w * (r.id === "pen" ? 1.25 : 1)); }); return !still.matches; };

  // ---- one clock ------------------------------------------------------------------------------------------------------
  let under = false, vh = innerHeight, boxes = {}, running = false, lastT = 0, dirty = true; const END = { bg: "#04214a", glow: "#0c5aa8", ink: "#eaf4ff" };
  const measure = () => { vh = innerHeight; const y = scrollY, box = n => { const b = n.getBoundingClientRect(); return [b.top + y, b.height]; }; boxes.top = box($("#top")); rooms.forEach(R => { R.box = box(R.el); R.tb = box(R.track); nameFit(R.name); R.steps.hidden = R.row.scrollWidth <= R.row.clientWidth + 4; R.world?.resize(R.c.clientWidth, R.c.clientHeight, DPR()); }); boxes.end = box($("#contact")); if (ring.front >= 0) nameFit(ring.name, innerHeight > innerWidth ? .96 : .92); wake(); };
  function wake() { dirty = true; if (!running) { running = true; requestAnimationFrame(frame); } }
  function frame(now) { const dt = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now; dirty = false; const y = scrollY; let more = false;
    const pr = (b) => clamp((y - b[0]) / Math.max(1, b[1] - vh)); if (y < boxes.top[0] + boxes.top[1]) more = ring.frame(dt, pr(boxes.top), now) || more;
    rooms.forEach(R => { const top = R.tb[0] - y, bot = top + R.tb[1]; R.near = top < vh * 2 && bot > -vh; R.seen = top < vh * .55 && bot > vh * .45; R.near ? wakeLive(R) : sleepLive(R); if (top < vh && bot > 0) { R.p = pr(R.tb); if (!R.held && Math.abs(R.v) > 1e-5) { R.a += R.v * dt * 60; R.v *= Math.exp(-3.2 * dt); more = true; } const had = !!R.world; more = R.step(dt, R.p, now) || more; if (had && R.s && R.s.style.opacity !== "0") R.s.style.opacity = 0; } else if (top < vh * 2.4 && top > 0) preload(R); });
    if (y + vh > boxes.end[0]) more = family(now) || more;
    under = rooms.some(R => !R.films.hidden && R.tb[0] + R.tb[1] - y < 84 && R.box[0] + R.box[1] - y > 60); document.body.classList.toggle("under", under);
    // backdrop: whichever section owns the middle of the screen, blended near the joins
    const Z = [{ y: boxes.top[0], t: ring.tone || tone(ROOMS[0]) }, ...rooms.map(R => ({ y: R.box[0], t: R.tone })), { y: boxes.end[0], t: tone(END) }], mid = y + vh * .5; let i = 0; while (i < Z.length - 1 && mid > Z[i + 1].y) i++; let t = Z[i].t; const h = vh * .42; if (i < Z.length - 1 && Z[i + 1].y - mid < h) t = blend(Z[i].t, Z[i + 1].t, ease((mid - Z[i + 1].y + h) / (2 * h))); else if (i && mid - Z[i].y < h) t = blend(Z[i - 1].t, Z[i].t, ease((mid - Z[i].y + h) / (2 * h))); paint(t);
    const k = i ? clamp(i - 1 + clamp((mid - Z[i].y) / (((Z[i + 1] || { y: Z[i].y + vh }).y) - Z[i].y)), 0, rooms.length) : mod(-ring.R / STEP, NR); hand.style.transform = `rotate(${k / rooms.length * 360}deg)`; const on = Math.floor(i ? k : Math.round(k)) % rooms.length; ticks.forEach((l, j) => l.classList.toggle("on", j === on));
    if ((more || dirty) && !document.hidden) requestAnimationFrame(frame); else running = false; }
  const preload = R => { const W = innerWidth, s = size(W), k = { water: "amrit" + s, light: "astra" + s, swap: "peg-black" + s, explode: "pen-apart" + (innerHeight > W ? ".mid" : ".lg") }[R.r.kind]; if (k) T(k, R.r.kind !== "explode").load().catch(() => {}); if (R.r.kind === "swap") ["peg-white", "peg-yellow"].forEach(n => T(n + s).load().catch(() => {})); if (R.r.kind === "explode") asset("pen-parts").catch(() => {}); };
  addEventListener("scroll", wake, { passive: true }); addEventListener("resize", measure); document.addEventListener("visibilitychange", wake); still.addEventListener?.("change", wake); new ResizeObserver(measure).observe(host); document.fonts?.ready.then(measure); document.fonts?.addEventListener?.("loadingdone", measure); document.fonts?.load("700 40px Archivo").then(measure, () => {});
  asset("sfx").catch(() => {}); measure(); ring.minis[0].load().catch(() => {}); [1, 6, 2, 5, 3, 4].forEach(i => ring.minis[i]?.load().catch(() => {}));
  window.__site = { rooms, ring, turns, wake };
})();
