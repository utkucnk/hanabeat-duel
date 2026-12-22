/*
 * scene.js: Arka plandaki pembe tahta baskısı: dolunay, kızıl dağ, deniz ve büyük torii kapısı.
 *
 * Manzara ekran boyutu değişince bir kez basılıp saklanır. Her karede yalnızca hareket
 * edenler çizilir: fenerler ve uçuşan yapraklar.
 */
(function (HB) {
  'use strict';

  const {
    TAU, COLORS: C, fade, seededRandom, makeCanvas, carvedPath, inkLine, printShape, printMerged,
    brushStroke, bokashi, woodGrain, layPaper, petalPath, drawBlossom,
  } = HB.print;

  const BLOSSOM_TONES = [
    { petal: '#fff0ec', heart: '#f08aa6' },
    { petal: '#fbcdd6', heart: '#e2688c' },
    { petal: '#f3a6b9', heart: '#cf4a74' },
  ];

  /**
   * Kapının ölçüleri. Menüdeki tabela ve dilek tahtaları da buna göre asılır.
   * u: direklerin arasının yüzde biri. beam: tahtaların asıldığı kirişin alt kenarı.
   */
  function layoutGate(w, h) {
    const open = Math.min(w * 0.86, h * (h < 520 ? 1.15 : 0.9));
    const u = open / 100;
    const stacked = open < 480 && h > w; // Dar ve uzun ekranda tahtalar iki sıra asılır
    const signGap = stacked ? 27 : 17;
    const content = (signGap + 13 + (stacked ? 94 : 38)) * u;
    const top = Math.max(h * 0.05, Math.min(h * 0.18, (h * 0.82 - content) * (stacked ? 0.55 : 0.45)));
    return { x: w / 2, u, open, stacked, top, signGap, beam: top + (signGap + 13) * u, base: h * 0.9 };
  }

  // --- Gökyüzü ---------------------------------------------------------------------

  function paintSky(ctx, w, horizon, random) {
    ctx.fillStyle = C.sky;
    ctx.fillRect(0, 0, w, horizon + 2);
    bokashi(ctx, 0, 0, w, horizon * 0.42, C.rose, { alpha: 0.95 });
    bokashi(ctx, 0, horizon * 0.5, w, horizon * 0.5, C.peach, { up: true });
    woodGrain(ctx, 0, 0, w, horizon, random, { alpha: 0.13 });
  }

  function paintMoon(ctx, x, y, r, random) {
    const disc = new Path2D();
    disc.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#fff6e6';
    ctx.fill(disc);
    ctx.save();
    ctx.clip(disc);
    woodGrain(ctx, x - r, y - r, r * 2, r * 2, random, { color: '#e0a07c', alpha: 0.2 });
    bokashi(ctx, x - r, y, r * 2, r, '#fbd9bd', { up: true, alpha: 0.9 });
    ctx.restore();
  }

  /** Suyarigasumi: eski baskılardaki parmak uçlu şerit bulutlar. Satırlar [sol, sağ] uçlarıyla verilir. */
  function paintCloud(ctx, x, y, t, rows, line, fill = C.paper) {
    const path = new Path2D();
    rows.forEach(([left, right], i) => {
      const top = y + i * t * 0.94;
      const r = t / 2;
      path.moveTo(x + left * t + r, top);
      path.arc(x + right * t - r, top + r, r, -TAU / 4, TAU / 4);
      path.arc(x + left * t + r, top + r, r, TAU / 4, (TAU * 3) / 4);
      path.closePath();
    });
    printMerged(ctx, path, fill, line);
    ctx.save();
    ctx.clip(path);
    bokashi(ctx, x - 60 * t, y, 120 * t, rows.length * t, C.pink, { up: true, alpha: 0.5 });
    ctx.restore();
  }

  function paintFuji(ctx, x, top, base, half, random, line) {
    const height = base - top;
    const spread = (depth) => half * (0.085 + 0.24 * depth + 0.675 * Math.pow(Math.max(0, depth), 2.2));
    const at = (t, depth) => [x + t * spread(depth), top + depth * height];
    const points = [];
    for (let i = 26; i >= 0; i--) points.push(at(-1, i / 26));
    for (const [t, dip] of [[-0.6, 0.018], [-0.25, 0.004], [0.1, 0.022], [0.55, 0.008]]) points.push(at(t, dip));
    for (let i = 0; i <= 26; i++) points.push(at(1, i / 26));
    const body = carvedPath(points, random, { wobble: 0.8 });

    ctx.save();
    ctx.translate(line * 0.5, line * 0.4);
    const color = ctx.createLinearGradient(0, top, 0, base);
    color.addColorStop(0, '#b83a5e');
    color.addColorStop(0.5, '#e0718c');
    color.addColorStop(1, '#f3b0ac');
    ctx.fillStyle = color;
    ctx.fill(body);
    ctx.clip(body);
    woodGrain(ctx, x - half, top, half * 2, height, random, { alpha: 0.22, gap: 9 });

    // Karın aralarından inen beyaz kollar zirveden yayılan çizgileri izler.
    const snow = [at(-1.3, -0.05), at(-1.3, 0.2)];
    for (let i = 0; i <= 20; i++) {
      const t = -1.05 + i * 0.105;
      const long = i % 2 === 1;
      snow.push(at(t, long ? 0.26 + random() * 0.26 : 0.08 + random() * 0.07));
    }
    snow.push(at(1.3, 0.2), at(1.3, -0.05));
    ctx.fillStyle = C.paper;
    ctx.fill(carvedPath(snow, random, { wobble: 1.6, step: 14 }));

    // Etekteki orman
    bokashi(ctx, x - half, base - height * 0.2, half * 2, height * 0.2, C.teal, { up: true });
    for (let i = 0; i < 190; i++) {
      const [px, py] = at(random() * 1.9 - 0.95, 1 - Math.pow(random(), 1.8) * 0.28);
      brushStroke(ctx, [[px, py], [px + 0.6, py - height * 0.02], [px, py - height * 0.045]], 2.4, fade(C.deepTeal, 0.75));
    }
    ctx.restore();
    inkLine(ctx, body, line);
  }

  function paintBirds(ctx, x, y, size, random) {
    for (let i = 0; i < 5; i++) {
      const bx = x + i * size * (1.7 + random() * 0.7);
      const by = y - Math.sin(i * 1.4) * size * 0.9 - i * size * 0.32;
      const s = size * (0.6 + random() * 0.4);
      for (const side of [-1, 1]) {
        brushStroke(ctx, [[bx, by], [bx + side * s * 0.4, by - s * 0.34], [bx + side * s, by - s * 0.12]], s * 0.17);
      }
    }
  }

  // --- Kıyı ve deniz -------------------------------------------------------------------

  /** Çiçekli ağaçlar: tek hatla çevrili pembe yumaklar. */
  function paintGrove(ctx, x1, x2, y, size, random, line) {
    for (let x = x1; x < x2; x += size * (0.9 + random() * 0.5)) {
      const s = size * (0.75 + random() * 0.5);
      const crown = new Path2D();
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * TAU;
        const r = s * (0.24 + random() * 0.1);
        const cx = x + Math.cos(angle) * s * 0.46;
        const cy = y - s * 0.55 + Math.sin(angle) * s * 0.26;
        crown.moveTo(cx + r, cy);
        crown.arc(cx, cy, r, 0, TAU);
      }
      const tone = BLOSSOM_TONES[Math.floor(random() * 3)].petal;
      printMerged(ctx, crown, tone, line);
      ctx.fillStyle = tone;
      ctx.fillRect(x - s * 0.4, y - s * 0.75, s * 0.8, s * 0.4);
      ctx.strokeStyle = fade(C.beni, 0.7);
      ctx.lineWidth = line * 0.6;
      for (let i = 0; i < 6; i++) {
        const start = random() * TAU;
        ctx.beginPath();
        ctx.arc(x + (random() - 0.5) * s * 0.9, y - s * (0.35 + random() * 0.45), s * 0.09, start, start + 2.6);
        ctx.stroke();
      }
    }
  }

  function paintHill(ctx, x1, x2, base, height, random, fill, line) {
    const points = [[x1, base]];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const swell = Math.sin(t * Math.PI * 0.62) * (0.86 + Math.sin(t * 11) * 0.09 + Math.sin(t * 23) * 0.04);
      points.push([x1 + (x2 - x1) * t, base - height * swell]);
    }
    points.push([x2, base]);
    printShape(ctx, carvedPath(points, random, { wobble: 1.2 }), fill, line);
  }

  function paintBoat(ctx, x, y, s, line) {
    const sail = new Path2D();
    sail.moveTo(x - s * 0.34, y - s * 0.16);
    sail.quadraticCurveTo(x - s * 0.5, y - s * 0.7, x - s * 0.3, y - s * 1.15);
    sail.lineTo(x + s * 0.34, y - s * 1.1);
    sail.quadraticCurveTo(x + s * 0.2, y - s * 0.6, x + s * 0.36, y - s * 0.16);
    sail.closePath();
    printShape(ctx, sail, C.paper, line);
    ctx.lineWidth = line * 0.5;
    ctx.strokeStyle = C.ink;
    for (const t of [-0.12, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(x + s * (t - 0.02), y - s * 1.12);
      ctx.quadraticCurveTo(x + s * (t - 0.14), y - s * 0.6, x + s * t, y - s * 0.16);
      ctx.stroke();
    }
    const hull = new Path2D();
    hull.moveTo(x - s * 0.75, y - s * 0.16);
    hull.quadraticCurveTo(x, y - s * 0.02, x + s * 0.85, y - s * 0.24);
    hull.quadraticCurveTo(x + s * 0.5, y + s * 0.16, x - s * 0.5, y + s * 0.12);
    hull.closePath();
    printShape(ctx, hull, C.bark, line);
  }

  function paintSea(ctx, w, h, horizon, moon, random) {
    const depth = h - horizon;
    ctx.fillStyle = C.mint;
    ctx.fillRect(0, horizon, w, depth);
    bokashi(ctx, 0, horizon, w, depth * 0.34, C.deepTeal, { alpha: 0.85 });
    bokashi(ctx, 0, horizon + depth * 0.45, w, depth * 0.55, C.deepTeal, { up: true, alpha: 0.9 });
    woodGrain(ctx, 0, horizon, w, depth, random, { color: C.deepTeal, alpha: 0.25, gap: 7, wave: 3 });
    brushStroke(ctx, Array.from({ length: 30 }, (_, i) => [(i / 29) * (w + 80) - 40, horizon + (random() - 0.5)]), 2.6);

    // Uzaktaki çizgiler kısa ve sık, yakındakiler uzun ve seyrek
    const ripple = (x, y, length, width, color) => {
      const lift = length * 0.05;
      brushStroke(ctx, Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        return [x + (t - 0.5) * length, y + Math.sin(t * TAU * 1.5) * lift * 0.5];
      }), width, color);
    };
    for (let row = 0; row < 15; row++) {
      const near = (row + 0.6) / 15;
      const y = horizon + depth * Math.pow(near, 1.35);
      const length = 24 + near * 120;
      for (let x = random() * length; x < w + length; x += length * (1.5 + random() * 2.2)) {
        const color = random() < 0.45 ? C.paper : random() < 0.5 ? C.ink : C.deepTeal;
        ripple(x, y + (random() - 0.5) * depth * 0.04, length * (0.6 + random() * 0.7), 1.2 + near * 2.4, color);
      }
    }
    // Ayın sudaki izi
    for (let i = 0; i < 17; i++) {
      const near = (i + 0.4) / 17;
      const length = moon.r * (0.5 + random() * 0.75) * (1 - near * 0.35);
      ripple(moon.x + (random() - 0.5) * moon.r * 0.3, horizon + depth * Math.pow(near, 1.2) * 0.86, length, 2.4 + near * 6, '#fff3df');
    }
  }

  function bezier([x0, y0], [x1, y1], [x2, y2], [x3, y3], steps) {
    return Array.from({ length: steps }, (_, i) => {
      const t = i / steps;
      const m = 1 - t;
      return [
        m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3,
        m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3,
      ];
    });
  }

  /** Köpüklü, kıvrılan dalga. s: boyu, dir: kıvrıldığı yön (1 sağ, -1 sol). */
  function paintWave(ctx, x, y, s, dir, random, line) {
    const place = ([px, py]) => [x + dir * px * s, y + py * s];
    const tip = [0.74, -0.44];
    const back = [...bezier([-2.1, 0.5], [-1.3, 0.2], [-0.75, -1], [0, -1], 22), ...bezier([0, -1], [0.44, -1], [0.82, -0.8], tip, 14), tip].map(place);
    const face = [...bezier([1.5, 0.5], [0.3, 0.35], [-0.35, -0.15], [-0.06, -0.58], 22), ...bezier([-0.06, -0.58], [0.1, -0.84], [0.56, -0.82], tip, 14), tip].map(place);
    const between = (f) => back.map(([bx, by], i) => [bx + (face[i][0] - bx) * f, by + (face[i][1] - by) * f]);

    const stops = [0, 0.16, 0.3, 0.46, 0.6, 0.76, 1];
    const fills = [C.deepTeal, C.mint, C.teal, C.deepTeal, C.mint, C.teal];
    for (let i = 0; i < fills.length; i++) {
      const band = new Path2D();
      for (const point of between(stops[i]).concat(between(stops[i + 1]).reverse())) band.lineTo(...point);
      band.closePath();
      ctx.fillStyle = fills[i];
      ctx.fill(band);
      if (i) brushStroke(ctx, between(stops[i]), line);
    }
    const outline = new Path2D();
    for (const point of back.concat([...face].reverse())) outline.lineTo(...point);
    inkLine(ctx, outline, line * 1.3);

    // Köpük: sırtın üstünde irili ufaklı yumaklar, uçtan sıçrayan damlalar
    const foam = new Path2D();
    const puff = ([px, py], r) => {
      foam.moveTo(px + r, py);
      foam.arc(px, py, r, 0, TAU);
    };
    for (let i = 17; i < back.length; i++) {
      const grow = (i - 17) / (back.length - 18);
      const [px, py] = back[i];
      puff([px + dir * s * 0.02, py + s * 0.03 * grow], s * (0.045 + 0.05 * grow + random() * 0.035));
      if (i % 2) puff([px + dir * s * random() * 0.08, py + s * (0.05 + random() * 0.07)], s * (0.035 + random() * 0.05));
    }
    for (let i = 0; i < 12; i++) puff(place([tip[0] + (random() - 0.55) * 0.3, tip[1] + (random() - 0.3) * 0.2]), s * (0.045 + random() * 0.05));
    printMerged(ctx, foam, C.paper, line);
    ctx.strokeStyle = C.deepTeal;
    ctx.lineWidth = line * 0.7;
    for (let i = 20; i < back.length; i += 2) {
      const start = random() * TAU;
      ctx.beginPath();
      ctx.arc(back[i][0] + dir * s * 0.03, back[i][1] + s * 0.05, s * (0.025 + random() * 0.02), start, start + 2.8);
      ctx.stroke();
    }
    for (const [from, f] of [[4, 0.12], [9, 0.24], [3, 0.42], [12, 0.52]]) brushStroke(ctx, between(f).slice(from, from + 9), s * 0.045, C.paper);
    for (let i = 0; i < 12; i++) {
      const drop = new Path2D();
      const [px, py] = place([0.55 + random() * 0.75, -1.05 + random() * 0.8]);
      drop.arc(px, py, s * (0.008 + random() * 0.018), 0, TAU);
      printShape(ctx, drop, C.paper, line * 0.7, 0);
    }
  }

  // --- Torii kapısı -------------------------------------------------------------------------

  function paintGate(ctx, gate, random) {
    const { u, top, beam, base } = gate;
    const line = Math.max(1.7, u * 0.45);
    const at = (px, y) => [gate.x + px * u, y];
    const print = (points, fill) => printShape(ctx, carvedPath(points, random, { wobble: u * 0.13 }), fill, line);
    const flat = (points, fill) => {
      ctx.fillStyle = fill;
      ctx.fill(carvedPath(points, random, { wobble: u * 0.1 }));
    };

    // Alttaki kiriş direklerin içinden geçip iki yandan çıkar.
    print([at(-64, beam - 5 * u), at(64, beam - 5 * u), at(64, beam), at(-64, beam)], C.red);
    flat([at(-63.5, beam - 1.7 * u), at(63.5, beam - 1.7 * u), at(63.5, beam - 0.2 * u), at(-63.5, beam - 0.2 * u)], C.redShade);

    for (const side of [-1, 1]) {
      const edge = (inner, y) => at(side * (50 + inner), y);
      const foot = base - 8 * u;
      print([edge(0, top + 4 * u), edge(5.4, top + 4 * u), edge(8, base), edge(1.6, base)], C.red);
      // Işık soldan gelir: her direğin sağı gölgede
      const shade = side > 0 ? [3.6, 5.1, 7.6, 5.9] : [0.3, 1.8, 3.6, 1.9];
      flat([edge(shade[0], top + 6 * u), edge(shade[1], top + 6 * u), edge(shade[2], base), edge(shade[3], base)], C.redShade);
      flat([edge(0.2, top + 7 * u), edge(5.3, top + 7 * u), edge(5.4, top + 11 * u), edge(0.3, top + 10 * u)], C.redShade);
      print([edge(1, foot), edge(7.9, foot), edge(8.3, base + u), edge(1.3, base + u)], '#5b3947');
      print([edge(-1.4, beam - 6 * u), edge(0.3, beam - 6 * u), edge(0.3, beam + 0.9 * u), edge(-1.1, beam + 0.9 * u)], C.redShade);
      print([edge(5.7, beam - 6 * u), edge(7.6, beam - 6 * u), edge(7.3, beam + 0.9 * u), edge(5.8, beam + 0.9 * u)], C.redShade);
      print([edge(-1.2, top + 7.2 * u), edge(6.4, top + 7.2 * u), edge(6.2, top + 9 * u), edge(-1, top + 9 * u)], '#5b3947');
    }

    // Uçları yukarı kıvrılan üst kiriş ve koyu çatısı
    const arc = (path, half, end, middle, from) => {
      path.quadraticCurveTo(gate.x + from * half * 0.45 * u, middle, gate.x, middle);
      path.quadraticCurveTo(gate.x - from * half * 0.45 * u, middle, gate.x - from * half * u, end);
    };
    const roofBeam = (half, slant, y1, y2, rise) => {
      const path = new Path2D();
      path.moveTo(...at(-half, y1 - rise * u));
      arc(path, half, y1 - rise * u, y1, -1);
      path.lineTo(...at(half - slant, y2 - rise * u));
      arc(path, half - slant, y2 - rise * u, y2, 1);
      path.closePath();
      return path;
    };
    printShape(ctx, roofBeam(73.5, 2, top + 2.4 * u, top + 8 * u, 5), C.red, line);
    ctx.fillStyle = C.redShade;
    ctx.fill(roofBeam(72, 0.6, top + 6.2 * u, top + 7.8 * u, 5));
    printShape(ctx, roofBeam(77, 2.2, top - 0.6 * u, top + 3 * u, 5.4), '#5b3947', line);
  }

  /** Kapıya gerilen kutsal halat (shimenawa) ve zikzak kâğıtları (shide). */
  function paintRope(ctx, gate) {
    const { x, u, beam, open } = gate;
    const line = Math.max(1.1, u * 0.24);
    const at = (t) => [x + (t - 0.5) * open, beam + 1.1 * u + 15 * u * t * (1 - t)];
    const paths = gate.stacked ? [0.47, 0.53] : [0.05, 0.345, 0.655, 0.95];
    for (const t of paths) {
      const [px, py] = at(t);
      const dir = t < 0.5 ? -1 : 1;
      for (let i = 0; i < 3; i++) {
        const left = px + dir * (i * 1.7 - 1.2) * u;
        const y = py + i * 3 * u;
        const strip = new Path2D();
        strip.moveTo(left - 1.5 * u, y);
        strip.lineTo(left + 1.5 * u, y + 0.5 * u);
        strip.lineTo(left + 1.5 * u + dir * 0.6 * u, y + 4 * u);
        strip.lineTo(left - 1.5 * u + dir * 0.6 * u, y + 3.5 * u);
        strip.closePath();
        printShape(ctx, strip, i % 2 ? '#f6dfd3' : '#fffaf0', line);
      }
    }
    const rope = new Path2D();
    for (let i = 0; i <= 40; i++) rope.lineTo(...at(i / 40));
    ctx.lineCap = 'butt';
    for (const [width, color] of [[2.5 * u + line * 2.6, C.ink], [2.5 * u, C.wood]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke(rope);
    }
    const twists = 46;
    for (let i = 0; i < twists; i++) {
      const [px, py] = at((i + 0.5) / twists);
      const twist = new Path2D();
      twist.moveTo(px - 1.1 * u, py + 1.25 * u);
      twist.bezierCurveTo(px - 0.1 * u, py + 0.9 * u, px + 0.1 * u, py - 0.9 * u, px + 1.1 * u, py - 1.25 * u);
      inkLine(ctx, twist, line);
    }
  }

  // --- Ön plandaki dal ------------------------------------------------------------------------

  /** Çatallanarak uzayan dal. Parçalarını ve çiçek açacağı noktaları toplar. */
  function growBranch(branch, random, x, y, angle, length, thickness) {
    const segments = 7;
    for (let i = 0; i < segments; i++) {
      const nextX = x + Math.cos(angle) * (length / segments);
      const nextY = y + Math.sin(angle) * (length / segments);
      branch.parts.push([x, y, nextX, nextY, Math.max(1.4, thickness * (1 - (i / segments) * 0.55))]);
      x = nextX;
      y = nextY;
      angle += (random() - 0.5) * 0.5;
      if (thickness < 9 || i > 2) branch.spots.push([x, y]);
      if (i > 0 && thickness > 4 && random() < 0.72) {
        const side = i % 2 ? -1 : 1;
        growBranch(branch, random, x, y, angle + side * (0.45 + random() * 0.45), length * (0.34 + random() * 0.2), thickness * 0.55);
      }
    }
    branch.spots.push([x, y]);
  }

  function paintBranch(ctx, random, x, y, angle, length, thickness, flower, line) {
    const branch = { parts: [], spots: [] };
    growBranch(branch, random, x, y, angle, length, thickness);
    ctx.lineCap = 'round';
    for (const [extra, color] of [[line * 1.7, C.ink], [-line * 0.4, C.bark]]) {
      ctx.strokeStyle = color;
      for (const [x1, y1, x2, y2, width] of branch.parts) {
        if (width + extra < 0.8) continue;
        ctx.lineWidth = width + extra;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    for (const [sx, sy] of branch.spots) {
      if (random() < 0.45) continue;
      const turn = random() * TAU;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(turn);
      const bud = new Path2D();
      bud.moveTo(0, -flower * 0.35);
      bud.bezierCurveTo(flower * 0.36, -flower * 0.7, flower * 0.2, -flower * 1.15, 0, -flower * 1.3);
      bud.bezierCurveTo(-flower * 0.2, -flower * 1.15, -flower * 0.36, -flower * 0.7, 0, -flower * 0.35);
      printShape(ctx, bud, C.rose, line * 0.6);
      ctx.restore();
    }
    // Çiçekler birbirini boğmasın, dal da görünsün diye araları açık tutulur.
    const placed = [];
    for (const [sx, sy] of branch.spots) {
      const x1 = sx + (random() - 0.5) * flower * 1.9;
      const y1 = sy + (random() - 0.5) * flower * 1.9;
      const lonely = placed.every(([px, py]) => Math.hypot(px - x1, py - y1) > flower * 1.5);
      if (!lonely || random() < 0.22) continue;
      placed.push([x1, y1]);
      const tone = BLOSSOM_TONES[random() < 0.5 ? 0 : random() < 0.7 ? 1 : 2];
      drawBlossom(ctx, x1, y1, flower * (0.75 + random() * 0.45), random() * TAU, tone, line * 0.62);
    }
  }

  /** Resmin çevresinde boş kalan kâğıt payı. */
  function paintMargin(ctx, w, h, margin, random) {
    const window = carvedPath([[margin, margin], [w - margin, margin], [w - margin, h - margin], [margin, h - margin]], random, { wobble: 1.1, step: 60 });
    const paper = new Path2D();
    paper.rect(0, 0, w, h);
    paper.addPath(window);
    ctx.fillStyle = C.paper;
    ctx.fill(paper, 'evenodd');
    inkLine(ctx, window, 2.6);
  }

  // --- Sahne --------------------------------------------------------------------------------------

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.beat = 0; // 1 = tam vuruş anı, sonra 0'a söner; fenerleri parlatır
      this.resize();
      addEventListener('resize', () => this.resize());
    }

    makeLayer(paint) {
      return makeCanvas(this.w, this.h, this.dpr, paint);
    }

    resize() {
      const w = (this.w = innerWidth);
      const h = (this.h = innerHeight);
      this.dpr = Math.min(devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);

      const gate = (this.gate = layoutGate(w, h));
      const unit = Math.min(w, h);
      const wide = w > h * 1.25;
      const horizon = h * 0.77;
      const line = Math.max(1.5, unit * 0.0031);
      const cloud = unit * 0.036;
      const moon = { x: gate.x + gate.open * 0.16, y: gate.beam + gate.u * (gate.stacked ? 22 : 9), r: gate.open * (gate.stacked ? 0.5 : 0.36) };

      this.back = this.makeLayer((ctx) => {
        const random = seededRandom(7);
        paintSky(ctx, w, horizon, random);
        paintMoon(ctx, moon.x, moon.y, moon.r, random);
        const fujiX = wide ? gate.x - gate.open * 0.72 : w * 0.2;
        const fujiTop = horizon - h * (wide ? 0.36 : 0.24);
        paintCloud(ctx, wide ? w * 0.03 : -w * 0.1, fujiTop + h * 0.02, cloud, [[1, 7], [-3, 5], [0, 10]], line);
        paintFuji(ctx, fujiX, fujiTop, horizon + 2, unit * (wide ? 0.62 : 0.68), random, line);
        paintHill(ctx, w * 0.6, w + 30, horizon + 2, h * 0.085, random, '#eda3ab', line);
        paintGrove(ctx, w * 0.7, w + 30, horizon + 1, unit * 0.075, random, line * 0.8);
        paintCloud(ctx, fujiX, horizon - h * 0.13, cloud, [[-12, -1], [-9, 6], [-4, 3]], line);
        paintCloud(ctx, w - cloud * 5, horizon - h * 0.3, cloud, [[-6, 6], [-9, 8], [-4, 8]], line);
        paintBirds(ctx, wide ? w * 0.8 : w * 0.66, h * (wide ? 0.3 : 0.6), unit * 0.02, random);
        paintSea(ctx, w, h, horizon, moon, random);
        paintBoat(ctx, w * (wide ? 0.31 : 0.4), horizon + h * 0.035, unit * 0.045, line * 0.8);
        paintBoat(ctx, w * (wide ? 0.27 : 0.3), horizon + h * 0.02, unit * 0.028, line * 0.7);
        paintGate(ctx, gate, random);
        paintRope(ctx, gate);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            const half = gate.u * (7 + i * 3.4);
            const cx = gate.x + side * gate.u * 54.6;
            const y = gate.base + gate.u * (0.6 + i * 0.9);
            brushStroke(ctx, Array.from({ length: 11 }, (_, k) => [cx + (k / 5 - 1) * half, y + Math.sin((k / 10) * Math.PI) * gate.u * 0.9]), 2.6, i % 2 ? C.ink : C.paper);
          }
        }
        paintWave(ctx, wide ? w * 0.1 : w * 0.2, h * 0.97, unit * (wide ? 0.21 : 0.19), 1, random, line);
        paintWave(ctx, wide ? w * 0.93 : w * 0.88, h * 1.01, unit * (wide ? 0.15 : 0.12), -1, random, line);
        layPaper(ctx, 0, 0, w, h);
      });

      this.front = this.makeLayer((ctx) => {
        const random = seededRandom(21);
        const flower = Math.max(10, unit * 0.025);
        paintBranch(ctx, random, w + 16, h * 0.12, Math.PI * 0.82, unit * 0.27, unit * 0.017, flower * 0.94, line);
        paintBranch(ctx, random, w + 16, h * 0.03, Math.PI * 0.96, unit * 0.44, unit * 0.024, flower, line);
        paintMargin(ctx, w, h, Math.max(7, unit * 0.017), random);
        ctx.globalCompositeOperation = 'source-atop';
        layPaper(ctx, 0, 0, w, h);
      });

      this.hangLanterns(gate, h);
      this.petalSprites = BLOSSOM_TONES.map((tone) => makeCanvas(30, 30, this.dpr, (ctx) => {
        ctx.translate(15, 28);
        const petal = petalPath(26);
        printShape(ctx, petal, tone.petal, 1.6);
        ctx.fillStyle = fade(tone.heart, 0.45);
        ctx.fill(petalPath(13));
      }));
      const petalCount = this.calm ? 12 : Math.round(Math.min(52, 16 + w / 40));
      this.petals = Array.from({ length: petalCount }, () => this.makePetal(true));
    }

    /** Fenerler kapının kirişinden resmin iki kenarına uzanan ipte asılı durur. */
    hangLanterns(gate, h) {
      const end = gate.x - gate.u * 63;
      const size = Math.max(24, h * 0.062);
      const count = Math.min(3, Math.floor((end + size * 0.4) / (size * 1.7)));
      this.lanterns = [];
      this.ropes = [];
      if (count < 1) return;
      for (const side of [-1, 1]) {
        const y1 = side < 0 ? gate.top + gate.u * 9 : gate.beam - gate.u * 3.4;
        const y2 = y1 - h * 0.03;
        const start = gate.u * (side < 0 ? 55 : 63);
        const at = (t) => [gate.x + side * (start + t * (gate.x - start)), y1 + (y2 - y1) * t + h * 0.12 * t * (1 - t)];
        this.ropes.push(Array.from({ length: 17 }, (_, i) => at(i / 16)));
        for (let i = 0; i < count; i++) {
          const [x, y] = at((i + 0.62) / (count + 0.15));
          this.lanterns.push({ x, y, size: size * (i % 2 ? 0.86 : 1), phase: i * 1.9 + side, kind: (i + (side > 0 ? 1 : 0)) % 2 });
        }
      }
      this.lanternSprites = [[C.red, C.paper], [C.paper, C.red]].map(([body, band]) => makeCanvas(size * 2, size * 2.7, this.dpr, (ctx) => {
        ctx.translate(size, size * 0.35);
        const line = Math.max(1.2, size * 0.045);
        const shell = new Path2D();
        shell.ellipse(0, size, size * 0.72, size * 0.8, 0, 0, TAU);
        printShape(ctx, shell, body, line);
        ctx.save();
        ctx.clip(shell);
        ctx.fillStyle = band;
        ctx.fillRect(-size, size * 0.2, size * 2, size * 0.2);
        ctx.fillRect(-size, size * 1.62, size * 2, size * 0.2);
        ctx.strokeStyle = fade(C.ink, 0.55);
        ctx.lineWidth = line * 0.45;
        for (let k = 1; k < 8; k++) {
          ctx.beginPath();
          ctx.ellipse(0, size * (0.12 + k * 0.215), size * 0.75, size * 0.07, 0, 0, Math.PI);
          ctx.stroke();
        }
        ctx.restore();
        drawBlossom(ctx, 0, size, size * 0.36, 0.2, body === C.red ? BLOSSOM_TONES[0] : BLOSSOM_TONES[2], line * 0.6);
        for (const y of [0.1, 1.74]) {
          const cap = new Path2D();
          cap.rect(-size * 0.34, size * y, size * 0.68, size * 0.15);
          printShape(ctx, cap, '#5b3947', line * 0.8);
        }
        const tassel = new Path2D();
        tassel.moveTo(0, size * 1.9);
        tassel.lineTo(0, size * 2.25);
        inkLine(ctx, tassel, line * 1.6, C.beni);
      }));
      this.lanternSize = size;
    }

    makePetal(anywhere) {
      const depth = Math.random();
      return {
        x: Math.random() * (this.w * 1.25),
        y: anywhere ? Math.random() * this.h : -20,
        size: 9 + depth * depth * 17,
        fall: 16 + depth * 44,
        drift: 12 + depth * 34,
        spin: (Math.random() - 0.5) * 2.4,
        angle: Math.random() * TAU,
        flip: Math.random() * TAU,
        flipSpeed: 0.8 + Math.random() * 1.8,
        sprite: this.petalSprites[Math.floor(Math.random() * this.petalSprites.length)],
      };
    }

    drawLanterns(time) {
      const { ctx } = this;
      for (const rope of this.ropes) brushStroke(ctx, rope, 2.6);
      for (const lantern of this.lanterns) {
        const { size } = lantern;
        const sway = this.calm ? 0 : Math.sin(time * 0.9 + lantern.phase) * 0.07;
        const swell = 1 + this.beat * 0.07;
        ctx.save();
        ctx.translate(lantern.x, lantern.y);
        ctx.rotate(sway);
        if (this.beat > 0) {
          ctx.fillStyle = `rgba(255, 238, 190, ${this.beat * 0.75})`;
          ctx.beginPath();
          ctx.arc(0, size, size * (1 + this.beat * 0.25), 0, TAU);
          ctx.fill();
        }
        ctx.scale(swell, swell);
        ctx.drawImage(this.lanternSprites[lantern.kind], -size, -size * 0.35, size * 2, size * 2.7);
        ctx.restore();
      }
    }

    drawPetals(delta) {
      const { ctx } = this;
      for (let i = 0; i < this.petals.length; i++) {
        const petal = this.petals[i];
        petal.y += petal.fall * delta;
        petal.x -= petal.drift * delta;
        petal.angle += petal.spin * delta;
        petal.flip += petal.flipSpeed * delta;
        if (petal.y > this.h + 24 || petal.x < -30) {
          this.petals[i] = this.makePetal(false);
          continue;
        }
        ctx.save();
        ctx.translate(petal.x + Math.sin(petal.flip) * 8, petal.y);
        ctx.rotate(petal.angle);
        ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(petal.flip)), 1);
        ctx.drawImage(petal.sprite, -petal.size / 2, -petal.size / 2, petal.size, petal.size);
        ctx.restore();
      }
    }

    draw(time, delta) {
      const { ctx } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.back, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.drawLanterns(time);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.front, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.drawPetals(this.calm ? delta * 0.4 : delta);
    }
  }

  HB.Scene = Scene;
})((globalThis.HB = globalThis.HB || {}));
