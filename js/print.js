/*
 * print.js: Japon tahta baskısı (ukiyo-e) görünümünü veren ortak çizim araçları.
 *
 * Oyundaki her resim aynı kurallarla "basılır": düz renkler, kalınlığı değişen koyu hatlar,
 * hattan hafifçe kaymış renk kalıpları ve altından görünen kâğıt dokusu.
 */
(function (HB) {
  'use strict';

  const TAU = Math.PI * 2;

  const COLORS = {
    ink: '#35212f',
    paper: '#fdf1df',
    sky: '#f9c5cb',
    peach: '#fee3c6',
    pink: '#f29bb1',
    rose: '#e36c8d',
    beni: '#c93a63', // aspir çiçeğinden elde edilen geleneksel kırmızı-pembe
    red: '#e0524c',
    redShade: '#b83645',
    mint: '#c5dfd2',
    teal: '#86bbb0',
    deepTeal: '#4a8788',
    wood: '#f3d6a6',
    woodLine: '#d6a669',
    gold: '#f0bd5d',
    bark: '#7a4b4a',
  };

  /** '#rrggbb' rengine saydamlık ekler. */
  const fade = (color, alpha) => color + Math.round(alpha * 255).toString(16).padStart(2, '0');

  /** Her açılışta aynı resmi veren, tohumlu rastgele sayı üreteci. */
  function seededRandom(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(width, height, scale, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    paint(ctx);
    return canvas;
  }

  // --- Hat ve renk ----------------------------------------------------------------

  /** Köşeleri sivri, kenarları elle oyulmuş gibi hafifçe dalgalı yol. */
  function carvedPath(points, random, { wobble = 1, closed = true, step = 36 } = {}) {
    const path = new Path2D();
    const edges = closed ? points.length : points.length - 1;
    path.moveTo(...points[0]);
    for (let i = 0; i < edges; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      const length = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / length;
      const ny = (x2 - x1) / length;
      const parts = Math.max(1, Math.round(length / step));
      const bend = Math.min(wobble, length * 0.04);
      let px = x1;
      let py = y1;
      for (let j = 1; j <= parts; j++) {
        const t = j / parts;
        const off = j < parts ? (random() - 0.5) * 2 * bend : 0;
        const curve = (random() - 0.5) * 2 * bend;
        const x = x1 + (x2 - x1) * t + nx * off;
        const y = y1 + (y2 - y1) * t + ny * off;
        path.quadraticCurveTo((px + x) / 2 + nx * curve, (py + y) / 2 + ny * curve, x, y);
        px = x;
        py = y;
      }
    }
    if (closed) path.closePath();
    return path;
  }

  /**
   * Eğik kesilmiş bir fırçanın izi gibi, yönüne göre kalınlaşıp incelen hat.
   * Aynı yol, fırça ucunun genişliği boyunca birkaç kez yan yana çizilir.
   */
  function inkLine(ctx, path, width, color = COLORS.ink) {
    const thin = Math.max(0.7, width * 0.5);
    const reach = Math.max(0, width - thin);
    const passes = Math.ceil(reach / (thin * 0.7)) + 1;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = thin;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.translate(-reach * 0.4, -reach * 0.3);
    for (let i = 0; i < passes; i++) {
      ctx.stroke(path);
      ctx.translate((reach * 0.8) / passes, (reach * 0.6) / passes);
    }
    ctx.restore();
  }

  /** Bir renk kalıbı ve hattı. Renk, elle basılmış gibi hattan biraz kayar. */
  function printShape(ctx, path, fill, line = 2, shift = line * 0.55) {
    ctx.save();
    ctx.translate(shift, shift * 0.7);
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.restore();
    if (line) inkLine(ctx, path, line);
  }

  /** Üst üste binen parçaları tek bir gövde gibi gösterir: önce hat, sonra dolgu. */
  function printMerged(ctx, path, fill, line = 2) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = line * 1.5;
    ctx.stroke(path);
    ctx.translate(line * 0.35, line * 0.5);
    ctx.stroke(path);
    ctx.restore();
    ctx.fillStyle = fill;
    ctx.fill(path);
  }

  /** Ortası dolgun, uçları sivrilen tek fırça darbesi. */
  function brushStroke(ctx, points, width, color = COLORS.ink) {
    const left = [];
    const right = [];
    points.forEach(([x, y], i) => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(points.length - 1, i + 1)];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const half = (width / 2) * Math.pow(Math.sin(Math.PI * (0.03 + (0.94 * i) / (points.length - 1))), 0.7);
      left.push([x - ((by - ay) / length) * half, y + ((bx - ax) / length) * half]);
      right.push([x + ((by - ay) / length) * half, y - ((bx - ax) / length) * half]);
    });
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of left.concat(right.reverse())) ctx.lineTo(x, y);
    ctx.fill();
  }

  /** Baskıda rengin bezle silinerek azaltılması: bir kenardan içeri doğru açılan şerit. */
  function bokashi(ctx, x, y, w, h, color, { alpha = 1, up = false } = {}) {
    const wash = ctx.createLinearGradient(0, up ? y + h : y, 0, up ? y : y + h);
    wash.addColorStop(0, fade(color, alpha));
    wash.addColorStop(1, fade(color, 0));
    ctx.fillStyle = wash;
    ctx.fillRect(x, y, w, h);
  }

  // --- Dokular ----------------------------------------------------------------------

  /** Kalıbın damarları: düz renklerin içinde belli belirsiz görünen ahşap çizgileri. */
  function woodGrain(ctx, x, y, w, h, random, { color = COLORS.beni, alpha = 0.1, gap = 11, wave = 9 } = {}) {
    const phase = random() * TAU;
    const knots = Array.from({ length: Math.max(1, Math.round((w * h) / 260000)) }, () => ({
      x: x + random() * w,
      y: y + random() * h,
      w: gap * (7 + random() * 9),
      h: gap * (1.6 + random() * 1.6),
    }));
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let line = y - gap * 3; line < y + h + gap * 3; line += gap * (0.55 + random() * 0.9)) {
      ctx.globalAlpha = alpha * (0.35 + random() * 0.65);
      ctx.lineWidth = 0.6 + random() * 1.1;
      ctx.beginPath();
      for (let px = x; px <= x + w + 14; px += 14) {
        let py = line + Math.sin(px / (gap * 26) + phase + line / (gap * 14)) * wave + Math.sin(px / (gap * 9) + line / (gap * 5)) * wave * 0.18;
        for (const knot of knots) {
          const dx = (px - knot.x) / knot.w;
          const dy = (line - knot.y) / knot.h;
          py += Math.sign(dy || 1) * knot.h * 0.8 * Math.exp(-dx * dx - (dy * dy) / 5);
        }
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** El yapımı kâğıdın (washi) lifleri ve zerreleri; yan yana dizilebilen yarı saydam karo. */
  const paperTile = makeCanvas(256, 256, 1, (ctx) => {
    const random = seededRandom(11);
    const image = ctx.createImageData(256, 256);
    for (let i = 0; i < image.data.length; i += 4) {
      const grain = random() * 2 - 1;
      image.data.set(grain < 0 ? [96, 48, 60] : [255, 252, 244], i);
      image.data[i + 3] = Math.abs(grain) * (grain < 0 ? 10 : 17);
    }
    ctx.putImageData(image, 0, 0);
    for (let i = 0; i < 46; i++) {
      const x = random() * 256;
      const y = random() * 256;
      const angle = random() * TAU;
      const length = 8 + random() * 26;
      const curve = (random() - 0.5) * 14;
      ctx.strokeStyle = random() < 0.55 ? 'rgba(255, 253, 246, 0.12)' : 'rgba(120, 66, 70, 0.06)';
      ctx.lineWidth = 0.5 + random() * 0.7;
      // Karo kenarından taşan lif karşı kenardan devam etsin.
      for (const dx of [-256, 0, 256]) {
        for (const dy of [-256, 0, 256]) {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.quadraticCurveTo(
            x + dx + Math.cos(angle) * length * 0.5 + curve, y + dy + Math.sin(angle) * length * 0.5 - curve,
            x + dx + Math.cos(angle) * length, y + dy + Math.sin(angle) * length,
          );
          ctx.stroke();
        }
      }
    }
  });

  function layPaper(ctx, x, y, w, h) {
    ctx.fillStyle = ctx.createPattern(paperTile, 'repeat');
    ctx.fillRect(x, y, w, h);
  }

  // --- Kiraz çiçeği -------------------------------------------------------------------

  /** Ucu çentikli tek yaprak; (0,0) çiçeğin ortası, yaprak yukarı bakar. */
  function addPetal(path, r, angle) {
    const cos = Math.cos(angle) * r;
    const sin = Math.sin(angle) * r;
    const at = (x, y) => [x * cos - y * sin, x * sin + y * cos];
    path.moveTo(...at(0, -0.06));
    path.bezierCurveTo(...at(-0.32, -0.42), ...at(-0.63, -0.82), ...at(-0.14, -1));
    path.lineTo(...at(0, -0.85));
    path.lineTo(...at(0.14, -1));
    path.bezierCurveTo(...at(0.63, -0.82), ...at(0.32, -0.42), ...at(0, -0.06));
  }

  function petalPath(r) {
    const path = new Path2D();
    addPetal(path, r, 0);
    return path;
  }

  function blossomPath(r) {
    const path = new Path2D();
    for (let i = 0; i < 5; i++) addPetal(path, r, (i * TAU) / 5);
    return path;
  }

  /** tone: { petal: yaprağın rengi, heart: ortaya doğru koyulaşan renk } */
  function drawBlossom(ctx, x, y, r, rotation, tone, line = Math.max(0.9, r * 0.075)) {
    const path = blossomPath(r);
    const shift = line * 0.5;
    ctx.save();
    ctx.translate(x + shift, y + shift);
    ctx.rotate(rotation);
    ctx.fillStyle = tone.petal;
    ctx.fill(path);
    const heart = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 0.7);
    heart.addColorStop(0, tone.heart);
    heart.addColorStop(1, fade(tone.heart, 0));
    ctx.fillStyle = heart;
    ctx.fill(path);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    inkLine(ctx, path, line);
    ctx.strokeStyle = ctx.fillStyle = COLORS.ink;
    ctx.lineWidth = Math.max(0.6, line * 0.45);
    for (let i = 0; i < 5; i++) {
      const angle = ((i + 0.5) * TAU) / 5 - Math.PI / 2;
      for (const [turn, reach] of r > 26 ? [[-0.2, 0.33], [0.2, 0.33], [0, 0.42]] : [[0, 0.36]]) {
        const sx = Math.cos(angle + turn) * r * reach;
        const sy = Math.sin(angle + turn) * r * reach;
        ctx.beginPath();
        ctx.moveTo(sx * 0.2, sy * 0.2);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, r * 0.045), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // --- Mühür ----------------------------------------------------------------------------

  /** Japonya'da öğretmenlerin ödeve çizdiği "hanamaru" (aferin çiçeği) biçiminde dış hat. */
  function hanamaruPath(r) {
    const path = new Path2D();
    const petals = 8;
    for (let i = 0; i <= petals; i++) {
      const angle = (i / petals) * TAU;
      const mid = angle - TAU / petals / 2;
      const x = Math.cos(angle) * r * 0.8;
      const y = Math.sin(angle) * r * 0.8;
      if (i === 0) path.moveTo(x, y);
      else path.quadraticCurveTo(Math.cos(mid) * r * 1.27, Math.sin(mid) * r * 1.27, x, y);
    }
    path.closePath();
    return path;
  }

  /** Kırmızı mühür (hanko). Harf basılmaz, altındaki kâğıt görünür; mürekkep yer yer eksiktir. */
  function drawSeal(ctx, x, y, r, letter, rotation = -0.16) {
    const scale = ctx.getTransform().a || 1;
    const size = r * 2.3;
    const stamp = makeCanvas(size, size, scale, (s) => {
      const random = seededRandom(letter.charCodeAt(0));
      s.translate(size / 2, size / 2);
      s.fillStyle = COLORS.red;
      s.fill(hanamaruPath(r));
      s.globalCompositeOperation = 'destination-out';
      s.lineWidth = r * 0.05;
      s.stroke(hanamaruPath(r * 0.84));
      s.font = `400 ${r * 1.12}px "Potta One", sans-serif`;
      s.textAlign = 'center';
      s.textBaseline = 'alphabetic';
      const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = s.measureText(letter);
      s.fillText(letter, 0, (up - down) / 2);
      for (let i = 0; i < 120; i++) {
        const angle = random() * TAU;
        const distance = Math.sqrt(random()) * r;
        s.globalAlpha = 0.25 + random() * 0.6;
        s.beginPath();
        s.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, r * (0.008 + random() * random() * 0.05), 0, TAU);
        s.fill();
      }
    });
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.95;
    ctx.drawImage(stamp, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  // --- Asma tomar (kakejiku) ---------------------------------------------------------------

  /** Tomarın kumaşı: pembe üstüne dalga deseni (seigaiha). */
  const fabricTile = makeCanvas(32, 16, 2, (ctx) => {
    ctx.fillStyle = COLORS.rose;
    ctx.fillRect(0, 0, 32, 16);
    ctx.lineWidth = 1.5;
    for (const [x, y] of [[0, 8], [32, 8], [16, 16], [0, 24], [32, 24], [16, 32]]) {
      ctx.fillStyle = COLORS.rose;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, TAU);
      ctx.fill();
      for (const [r, color] of [[15, '#f9c9cf'], [10.5, COLORS.beni], [6, '#f9c9cf']]) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
      }
    }
  });

  function layFabric(ctx, x, y, w, h) {
    const pattern = ctx.createPattern(fabricTile, 'repeat');
    pattern.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, x, y]));
    ctx.fillStyle = pattern;
    ctx.fillRect(x, y, w, h);
  }

  /** Tomarın altındaki, iki ucu topuzlu sopa. */
  function drawRoller(ctx, x, y, w, random, line = 2.4) {
    const bar = (x1, x2, half, fill) => {
      printShape(ctx, carvedPath([[x1, y - half], [x2, y - half], [x2, y + half], [x1, y + half]], random, { wobble: 0.7 }), fill, line);
    };
    bar(x - 19, x - 5, 10.5, COLORS.gold);
    bar(x + w + 5, x + w + 19, 10.5, COLORS.gold);
    bar(x - 7, x + w + 7, 7.5, COLORS.bark);
  }

  function drawScroll(ctx, w, h) {
    const random = seededRandom(17);
    const box = (x1, y1, x2, y2, wobble = 0.8) => carvedPath([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], random, { wobble });
    const cord = new Path2D();
    cord.moveTo(w * 0.36, 0);
    cord.lineTo(w * 0.5, -34);
    cord.lineTo(w * 0.64, 0);
    ctx.lineJoin = 'round';
    for (const [width, color] of [[5.5, COLORS.ink], [2.4, COLORS.gold]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke(cord);
    }
    layFabric(ctx, 0, 0, w, h);
    inkLine(ctx, box(0, 0, w, h), 2.6);
    for (const x of [w * 0.32, w * 0.68]) printShape(ctx, box(x - 6, 4, x + 6, 32), COLORS.paper, 1.8);
    printShape(ctx, box(11, 32, w - 11, h - 30), COLORS.paper, 2.2, 0);
    layPaper(ctx, 0, 0, w, h);
    printShape(ctx, box(-7, -6, w + 7, 7), COLORS.bark, 2.4);
    drawRoller(ctx, 0, h, w, random);
  }

  /** Bir kutunun arkasına tomar basar; kutunun boyu değişirse yeniden basar. */
  function hangScroll(element) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    element.prepend(canvas);
    const [side, above, below] = [26, 42, 16];
    new ResizeObserver(() => {
      const w = element.offsetWidth;
      const h = element.offsetHeight;
      if (!w || !h) return;
      const image = makeCanvas(w + side * 2, h + above + below, Math.min(devicePixelRatio || 1, 2), (ctx) => {
        ctx.translate(side, above);
        drawScroll(ctx, w, h);
      });
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      Object.assign(canvas.style, { left: `${-side}px`, top: `${-above}px`, width: `${w + side * 2}px`, height: `${h + above + below}px` });
    }).observe(element);
  }

  /**
   * Sayfanın CSS'inde kullanılan resimler: kâğıt dokusu, kaydırıcının çiçeği ve düğmelerin
   * elle çizilmiş çerçevesi (border-image).
   */
  function shareWithPage() {
    const share = (name, canvas) => document.documentElement.style.setProperty(name, `url(${canvas.toDataURL()})`);
    share('--grain', paperTile);
    share('--blossom', makeCanvas(36, 36, 2, (ctx) => drawBlossom(ctx, 18, 18, 16, 0, { petal: '#fbc5d1', heart: '#df5f86' }, 1.7)));
    const tags = { paper: COLORS.paper, pink: '#fbd9d8', 'pink-dark': '#f7c0c8', beni: COLORS.beni, 'beni-dark': '#ae2c53', red: COLORS.red };
    for (const [name, fill] of Object.entries(tags)) {
      share(`--tag-${name}`, makeCanvas(150, 60, 2, (ctx) => {
        const edge = carvedPath([[3, 3.5], [147, 2.5], [146.5, 57], [3.5, 56.5]], seededRandom(name.length + 2), { wobble: 1.5, step: 24 });
        printShape(ctx, edge, fill, 2.5, 0.8);
      }));
    }
  }
  shareWithPage();

  HB.print = {
    TAU, COLORS, fade, seededRandom, makeCanvas,
    carvedPath, inkLine, printShape, printMerged, brushStroke, bokashi,
    woodGrain, layPaper,
    petalPath, blossomPath, drawBlossom, drawSeal,
    layFabric, drawRoller, hangScroll,
  };
})((globalThis.HB = globalThis.HB || {}));
