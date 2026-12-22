/*
 * menu.js: Torii kapısına asılı menü.
 *
 * Kirişlerin arasında oyunun tabelası, altında zorlukları gösteren dilek tahtaları (ema),
 * daldan sarkan muskada (omamori) ayarlar durur. Tahtalar ve muska gerçek düğmelerdir:
 * resimleri canvas'a basılır, yazıları sayfanın kendi metnidir.
 */
(function (HB) {
  'use strict';

  const {
    TAU, COLORS: C, fade, seededRandom, makeCanvas, carvedPath, printShape,
    brushStroke, woodGrain, layPaper, drawBlossom, drawSeal,
  } = HB.print;

  const LACQUER = '#452a39';

  // Her tahtanın ipi ve çatısı ayrı renkte, zorluk kadar da çiçeği var: [x, y, yarıçap]
  const PLAQUES = {
    easy: { accent: C.teal, flowers: [[0.5, 0.36, 0.15]], tone: { petal: '#fff3ee', heart: '#f08aa6' } },
    normal: { accent: C.pink, flowers: [[0.35, 0.39, 0.13], [0.65, 0.34, 0.14]], tone: { petal: '#fbc5d1', heart: '#df5f86' } },
    hard: { accent: C.beni, flowers: [[0.24, 0.4, 0.118], [0.5, 0.32, 0.128], [0.76, 0.39, 0.118]], tone: { petal: '#ee8ba6', heart: '#b52f59' } },
  };

  // Tahtaların kapıdaki yeri: kapının ortasına uzaklık ve ipin boyu (u cinsinden)
  const HANGING = {
    row: { width: 28.5, easy: [-32, 7], normal: [0, 10.5], hard: [32, 8] },
    stacked: { width: 43, easy: [-24.5, 7], normal: [24.5, 9.5], hard: [0, 52.5] },
  };

  const BOARD_RATIO = 0.94; // Tahtanın yüksekliği / genişliği

  class Menu {
    constructor(scene) {
      this.scene = scene;
      this.sign = document.getElementById('sign');
      this.charm = document.getElementById('open-settings');
      this.plaques = [...document.querySelectorAll('.ema')];
      this.best = {};
      this.hang();
      addEventListener('resize', () => this.hang());
      document.fonts.load('400 80px "Potta One"', 'HanabeatDuelSABCDハナビート').then(() => this.hang());
    }

    plaqueOf(difficulty) {
      return this.plaques.find((plaque) => plaque.dataset.difficulty === difficulty);
    }

    /** Rekorları tahtalara yazar ve mühürler. */
    showBest(best) {
      this.best = best;
      for (const plaque of this.plaques) {
        const record = best[plaque.dataset.difficulty];
        const name = plaque.querySelector('.ema-name').textContent;
        const score = record ? record.score.toLocaleString('tr-TR') : '';
        plaque.querySelector('.ema-score').textContent = score;
        plaque.classList.toggle('has-record', Boolean(record));
        plaque.setAttribute('aria-label', record ? `${name}. En iyi puanın ${score}, derecen ${record.rank}.` : name);
      }
      this.hang();
    }

    /** Her şeyi kapının o anki ölçülerine göre yerleştirip yeniden basar. */
    hang() {
      const { gate, w, h, dpr } = this.scene;
      const { u } = gate;
      const place = (element, x, y, width, height) => {
        Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
      };
      const print = (canvas, width, height, x, y, paint) => {
        const image = makeCanvas(width, height, dpr, (ctx) => {
          ctx.translate(-x, -y);
          paint(ctx);
        });
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d').drawImage(image, 0, 0);
        place(canvas, x, y, width, height);
      };

      const signW = (gate.stacked ? 92 : 68) * u;
      const signH = (gate.stacked ? 33 : 22) * u;
      place(this.sign, gate.x - signW / 2, gate.top + (8 + gate.signGap / 2) * u - signH / 2, signW, signH);
      const pad = 5 * u;
      print(this.sign.querySelector('canvas'), signW + pad * 2, signH + pad * 2, -pad, -pad, (ctx) => this.paintSign(ctx, signW, signH, u));

      const hanging = gate.stacked ? HANGING.stacked : HANGING.row;
      const width = hanging.width * u;
      const height = width * BOARD_RATIO;
      for (const plaque of this.plaques) {
        const { difficulty } = plaque.dataset;
        const [offset, length] = hanging[difficulty];
        const cord = length * u;
        place(plaque, gate.x + offset * u - width / 2, gate.beam + cord, width, height);
        plaque.style.setProperty('--cord', `${cord}px`);
        plaque.style.fontSize = `${width}px`;
        const side = width * 0.1;
        const above = cord + 6.4 * u; // İp kirişin üstünden dolanır
        print(plaque.querySelector('canvas'), width + side * 2, height + above + side, -side, -above, (ctx) => {
          this.paintPlaque(ctx, difficulty, width, height, cord, u);
        });
      }

      // Muska dalın kalın yerinden sarkar; dal ekranın tepesine h * 0.03 yakınından girer.
      const size = Math.max(70, Math.min(98, Math.min(w, h) * 0.115));
      const cord = size * 0.5;
      place(this.charm, w - size - Math.max(14, w * 0.018), h * 0.035 + 6 + cord, size, size * 1.22);
      this.charm.style.setProperty('--cord', `${cord}px`);
      this.charm.style.fontSize = `${size}px`;
      print(this.charm.querySelector('canvas'), size * 1.2, size * 1.35 + cord, -size * 0.1, -cord, (ctx) => this.paintCharm(ctx, size, cord));
    }

    paintSign(ctx, w, h, u) {
      const random = seededRandom(3);
      const line = Math.max(1.8, u * 0.42);
      // Köşeleri içe oyuk levha
      const board = (inset, notch) => {
        const [x1, y1, x2, y2] = [inset, inset, w - inset, h - inset];
        const path = new Path2D();
        path.moveTo(x1 + notch, y1);
        path.lineTo(x2 - notch, y1);
        path.arc(x2, y1, notch, Math.PI, TAU / 4, true);
        path.lineTo(x2, y2 - notch);
        path.arc(x2, y2, notch, -TAU / 4, Math.PI, true);
        path.lineTo(x1 + notch, y2);
        path.arc(x1, y2, notch, 0, -TAU / 4, true);
        path.lineTo(x1, y1 + notch);
        path.arc(x1, y1, notch, TAU / 4, 0, true);
        path.closePath();
        return path;
      };
      printShape(ctx, board(0, 2.6 * u), C.gold, line);
      printShape(ctx, board(1.7 * u, 2.4 * u), LACQUER, line * 0.8);
      ctx.save();
      ctx.clip(board(1.7 * u, 2.4 * u));
      woodGrain(ctx, 0, 0, w, h, random, { color: '#f3b9a5', alpha: 0.16, gap: 1.3 * u, wave: u * 0.6 });
      ctx.restore();
      ctx.save();
      ctx.clip(board(0, 2.6 * u));
      layPaper(ctx, 0, 0, w, h);
      ctx.restore();

      const wide = w / h > 2.9;
      const word = 'Hanabeat';
      const font = (size) => `400 ${size}px "Potta One", "Segoe UI", sans-serif`;
      ctx.font = font(100);
      const size = Math.min((w * 0.86 * 100) / ctx.measureText(word).width, h * 0.62);
      const letters = (dx, dy, color) => {
        ctx.font = font(size);
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        let x = (w - ctx.measureText(word).width) / 2 + dx;
        [...word].forEach((letter, i) => {
          const advance = ctx.measureText(letter).width;
          ctx.save();
          ctx.translate(x + advance / 2, h * (wide ? 0.56 : 0.54) + dy + (i % 2 ? -1 : 1) * size * 0.018);
          ctx.rotate([-0.05, 0.03, -0.02, 0.04, -0.03, 0.02, -0.04, 0.05][i]);
          ctx.fillText(letter, 0, 0);
          ctx.restore();
          x += advance;
        });
      };
      letters(size * 0.045, size * 0.05, C.rose);
      letters(0, 0, C.paper);

      const kana = [...'ハナビート'];
      ctx.font = font(size * 0.27);
      ctx.fillStyle = C.gold;
      kana.forEach((letter, i) => ctx.fillText(letter, w * 0.13 + (i + 0.2) * size * 0.36, h * 0.835));

      this.paintDuel(ctx, w * (wide ? 0.78 : 0.75), h * (wide ? 0.86 : 0.84), size * 0.62);

      const tones = [PLAQUES.hard.tone, PLAQUES.normal.tone, PLAQUES.easy.tone];
      for (const [x, y, r, tone] of [[3.4, 0.4, 2.7, 0], [-0.6, 4.6, 2.9, 1], [0.7, 0.6, 3.7, 2]]) {
        drawBlossom(ctx, x * u, y * u, r * u, x + y, tones[tone], line * 0.62);
      }
    }

    /** "Duel" yazısı tabelanın köşesine basılmış bir mühürdür. */
    paintDuel(ctx, x, y, size) {
      const scale = ctx.getTransform().a;
      ctx.font = `400 ${size}px "Potta One", "Segoe UI", sans-serif`;
      const w = ctx.measureText('Duel').width + size * 0.62;
      const h = size * 1.24;
      const stamp = makeCanvas(w, h, scale, (s) => {
        const random = seededRandom(9);
        s.fillStyle = C.red;
        s.fill(carvedPath([[3, 3], [w - 3, 3], [w - 3, h - 3], [3, h - 3]], random, { wobble: 1.8, step: 15 }));
        s.strokeStyle = C.paper;
        s.lineWidth = Math.max(1.2, size * 0.045);
        s.stroke(carvedPath([[8, 8], [w - 8, 8], [w - 8, h - 8], [8, h - 8]].map(([px, py]) => [px, py]), random, { wobble: 1, step: 15 }));
        s.font = ctx.font;
        s.textAlign = 'center';
        s.fillStyle = C.paper;
        s.fillText('Duel', w / 2, h * 0.73);
        s.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 90; i++) {
          s.globalAlpha = 0.2 + random() * 0.5;
          s.beginPath();
          s.arc(random() * w, random() * h, 0.4 + random() * random() * size * 0.045, 0, TAU);
          s.fill();
        }
      });
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.07);
      ctx.drawImage(stamp, -w / 2, -h / 2, w, h);
      ctx.restore();
    }

    paintPlaque(ctx, difficulty, w, h, cord, u) {
      const { accent, flowers, tone } = PLAQUES[difficulty];
      const random = seededRandom(difficulty.length * 7);
      const line = Math.max(1.5, u * 0.36);
      const eave = h * 0.17;
      const cx = w / 2;

      // Kirişe dolanan iki kat ip
      for (const side of [-1, 1]) {
        const strand = new Path2D();
        strand.moveTo(cx + side * 1.5 * u, -cord - 6 * u);
        strand.lineTo(cx + side * 1.4 * u, -cord);
        strand.quadraticCurveTo(cx + side * 0.9 * u, -cord * 0.4, cx, h * 0.09);
        for (const [width, color] of [[line * 3.3, C.ink], [line * 1.7, accent]]) {
          ctx.lineCap = 'round';
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke(strand);
        }
      }

      const board = carvedPath([[0, eave], [cx, 0], [w, eave], [w - 1, h], [1, h]], random, { wobble: 0.9 });
      printShape(ctx, board, C.wood, line);
      ctx.save();
      ctx.clip(board);
      woodGrain(ctx, 0, 0, w, h, random, { color: C.woodLine, alpha: 0.75, gap: Math.max(5, w * 0.045), wave: 4 });
      ctx.fillStyle = fade(C.woodLine, 0.55);
      ctx.fillRect(0, h * 0.965, w, h);
      ctx.fillRect(w * 0.975, 0, w, h);
      layPaper(ctx, 0, 0, w, h);
      ctx.restore();

      // Çiçekli dal
      const [first] = flowers;
      const last = flowers[flowers.length - 1];
      const twig = [[0.07, 0.53], [first[0] - 0.12, first[1] + 0.07], [0.5, 0.38], [last[0] + 0.1, last[1] - 0.03], [0.94, 0.24]];
      brushStroke(ctx, twig.map(([x, y]) => [x * w, y * h]), line * 3.4, C.bark);
      const buds = difficulty === 'easy' ? [[0.8, 0.3], [0.2, 0.46], [0.87, 0.23]] : difficulty === 'normal' ? [[0.88, 0.23], [0.12, 0.47]] : [[0.93, 0.23]];
      for (const [x, y] of buds) {
        const bud = new Path2D();
        bud.ellipse(x * w, y * h, w * 0.022, w * 0.034, 0.5, 0, TAU);
        printShape(ctx, bud, C.rose, line * 0.6);
      }
      flowers.forEach(([x, y, r], i) => drawBlossom(ctx, x * w, y * h, r * w, 0.3 + i * 0.9, tone, line * 0.8));

      // Çatı çıtaları ve ipin düğümü
      for (const side of [-1, 1]) {
        const over = w * 0.035;
        const roof = carvedPath([
          [cx, -h * 0.035], [cx + side * (cx + over), eave - h * 0.02],
          [cx + side * (cx + over), eave + h * 0.055], [cx, h * 0.045],
        ], random, { wobble: 0.7 });
        printShape(ctx, roof, accent, line);
        const loop = new Path2D();
        loop.moveTo(cx, -h * 0.05);
        loop.bezierCurveTo(cx + side * w * 0.05, -h * 0.2, cx + side * w * 0.17, -h * 0.16, cx + side * w * 0.13, -h * 0.07);
        loop.bezierCurveTo(cx + side * w * 0.1, -h * 0.01, cx + side * w * 0.04, -h * 0.02, cx, -h * 0.05);
        const tail = new Path2D();
        tail.moveTo(cx, -h * 0.05);
        tail.quadraticCurveTo(cx + side * w * 0.05, h * 0.02, cx + side * w * 0.085, h * 0.12);
        for (const path of [tail, loop]) {
          for (const [width, color] of [[line * 3.2, C.ink], [line * 1.6, accent]]) {
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.stroke(path);
          }
        }
      }
      const knot = new Path2D();
      knot.ellipse(cx, -h * 0.05, w * 0.026, h * 0.032, 0, 0, TAU);
      printShape(ctx, knot, accent, line * 0.8);

      const record = this.best[difficulty];
      if (record) drawSeal(ctx, w * 0.835, h * 0.83, w * 0.125, record.rank, -0.2);
    }

    /** Omamori: tapınaklarda satılan, işlemeli kumaştan uğur kesesi. */
    paintCharm(ctx, size, length) {
      const random = seededRandom(15);
      const line = Math.max(1.5, size * 0.024);
      const w = size;
      const h = size * 1.22;
      const cx = w / 2;
      const cord = (path) => {
        ctx.lineCap = ctx.lineJoin = 'round';
        for (const [width, color] of [[line * 3.1, C.ink], [line * 1.5, C.paper]]) {
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke(path);
        }
      };
      const hanger = new Path2D();
      hanger.moveTo(cx - 1, -length + line * 2);
      hanger.quadraticCurveTo(cx + size * 0.04, -length * 0.5, cx, h * 0.14);
      cord(hanger);

      const pouch = carvedPath([[w * 0.2, h * 0.04], [w * 0.8, h * 0.04], [w * 0.98, h * 0.22], [w * 0.95, h], [w * 0.05, h], [w * 0.02, h * 0.22]], random, { wobble: 1 });
      printShape(ctx, pouch, C.rose, line * 1.3);
      ctx.save();
      ctx.clip(pouch);
      // Kumaşın deseni: çapraz şeritler ve küçük çiçekler
      ctx.strokeStyle = fade(C.beni, 0.55);
      ctx.lineWidth = size * 0.035;
      for (let x = -h; x < w; x += size * 0.13) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + h, 0);
        ctx.stroke();
      }
      for (const [x, y, r] of [[0.14, 0.33, 0.1], [0.87, 0.36, 0.09], [0.17, 0.9, 0.1], [0.55, 0.93, 0.08], [0.88, 0.87, 0.11], [0.3, 0.15, 0.07], [0.74, 0.14, 0.08]]) {
        drawBlossom(ctx, x * w, y * h, r * size, x * 9, PLAQUES.easy.tone, line * 0.6);
      }
      layPaper(ctx, 0, 0, w, h);
      ctx.restore();
      const label = carvedPath([[w * 0.06, h * 0.45], [w * 0.94, h * 0.45], [w * 0.94, h * 0.74], [w * 0.06, h * 0.74]], random, { wobble: 0.7 });
      printShape(ctx, label, C.paper, line);

      const bow = new Path2D();
      for (const side of [-1, 1]) {
        bow.moveTo(cx, h * 0.17);
        bow.bezierCurveTo(cx + side * w * 0.12, h * 0.02, cx + side * w * 0.34, h * 0.06, cx + side * w * 0.26, h * 0.17);
        bow.bezierCurveTo(cx + side * w * 0.2, h * 0.24, cx + side * w * 0.08, h * 0.22, cx, h * 0.17);
        bow.moveTo(cx, h * 0.17);
        bow.quadraticCurveTo(cx + side * w * 0.05, h * 0.3, cx + side * w * 0.13, h * 0.38);
      }
      cord(bow);
      const knot = new Path2D();
      knot.ellipse(cx, h * 0.175, w * 0.05, h * 0.042, 0, 0, TAU);
      printShape(ctx, knot, C.paper, line);
    }
  }

  HB.Menu = Menu;
})((globalThis.HB = globalThis.HB || {}));
