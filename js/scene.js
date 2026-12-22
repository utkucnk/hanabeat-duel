/*
 * scene.js: Arka plandaki kiraz çiçeği festivali.
 *
 * Gökyüzü, dağ, torii kapısı ve dallar ekran boyutu değişince bir kez çizilip saklanır.
 * Her karede yalnızca hareket edenler çizilir: fenerler ve uçuşan yapraklar.
 */
(function (HB) {
  'use strict';

  const TAU = Math.PI * 2;

  /** Her açılışta aynı manzarayı veren, tohumlu rastgele sayı üreteci. */
  function seededRandom(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --- Çiçek çizimleri (game.js de kullanıyor) -----------------------------------

  /** Ucu çentikli tek bir kiraz çiçeği yaprağı; (0,0) çiçeğin ortası. */
  function petalPath(ctx, r) {
    ctx.moveTo(0, -0.06 * r);
    ctx.bezierCurveTo(-0.52 * r, -0.26 * r, -0.5 * r, -0.84 * r, -0.15 * r, -r);
    ctx.lineTo(0, -0.84 * r);
    ctx.lineTo(0.15 * r, -r);
    ctx.bezierCurveTo(0.5 * r, -0.84 * r, 0.52 * r, -0.26 * r, 0, -0.06 * r);
  }

  /** Beş yapraklı çiçeğin tamamı. */
  function blossomPath(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * TAU) / 5);
      petalPath(ctx, r);
      ctx.restore();
    }
  }

  function drawBlossom(ctx, x, y, r, rotation, colors) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    blossomPath(ctx, r);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    fill.addColorStop(0, colors.center);
    fill.addColorStop(0.45, colors.petal);
    fill.addColorStop(1, colors.edge);
    ctx.fillStyle = fill;
    ctx.fill();
    if (r > 5) {
      ctx.strokeStyle = colors.stamen;
      ctx.fillStyle = colors.stamen;
      ctx.lineWidth = Math.max(0.6, r * 0.05);
      for (let i = 0; i < 5; i++) {
        const angle = ((i + 0.5) * TAU) / 5;
        const x2 = Math.cos(angle) * r * 0.34;
        const y2 = Math.sin(angle) * r * 0.34;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2, y2, r * 0.06, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  const BLOSSOM_TONES = [
    { center: '#ff86b0', petal: '#ffd3e2', edge: '#fff3f6', stamen: '#d9417f' },
    { center: '#f0689c', petal: '#ffb9d2', edge: '#ffe1ec', stamen: '#c23573' },
    { center: '#e0558f', petal: '#f79cc0', edge: '#ffc9dd', stamen: '#a82a63' },
  ];

  // --- Durağan manzara -------------------------------------------------------------

  function paintSky(ctx, w, h, horizon) {
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#4b2c80');
    sky.addColorStop(0.3, '#8f4a9f');
    sky.addColorStop(0.6, '#e377ab');
    sky.addColorStop(0.84, '#ffadc0');
    sky.addColorStop(1, '#ffdfc9');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
  }

  function paintStars(ctx, w, h, random) {
    const count = Math.round((w * h) / 11000);
    for (let i = 0; i < count; i++) {
      const y = Math.pow(random(), 1.8) * h * 0.42;
      const r = 0.5 + random() * 1.1;
      ctx.globalAlpha = (0.35 + random() * 0.6) * (1 - y / (h * 0.45));
      ctx.fillStyle = '#fff6e9';
      ctx.beginPath();
      ctx.arc(random() * w, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintMoon(ctx, x, y, r) {
    const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 3.2);
    halo.addColorStop(0, 'rgba(255, 236, 214, 0.55)');
    halo.addColorStop(0.35, 'rgba(255, 200, 214, 0.22)');
    halo.addColorStop(1, 'rgba(255, 190, 214, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);

    const disc = ctx.createLinearGradient(x, y - r, x, y + r);
    disc.addColorStop(0, '#fffaf0');
    disc.addColorStop(1, '#ffdccb');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 176, 178, 0.28)';
    for (const [dx, dy, size] of [[-0.35, -0.2, 0.2], [0.25, 0.3, 0.26], [0.4, -0.35, 0.12], [-0.15, 0.45, 0.13]]) {
      ctx.beginPath();
      ctx.arc(x + dx * r, y + dy * r, size * r, 0, TAU);
      ctx.fill();
    }
  }

  /** Altı düz, üstü pofuduk anime bulutu. */
  function paintCloud(ctx, x, y, width, random, alpha) {
    const height = width * 0.3;
    const fill = ctx.createLinearGradient(0, y - height, 0, y);
    fill.addColorStop(0, `rgba(255, 246, 244, ${alpha})`);
    fill.addColorStop(0.6, `rgba(255, 196, 214, ${alpha * 0.85})`);
    fill.addColorStop(1, `rgba(236, 138, 184, 0)`);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - width, y - height * 2, width * 2, height * 2);
    ctx.clip();
    ctx.beginPath();
    const puffs = 9;
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1);
      const bulge = Math.sin(t * Math.PI);
      const r = height * (0.16 + bulge * (0.3 + random() * 0.24));
      const cx = x + (t - 0.5) * width * 0.92;
      const cy = y - r * 0.35 - bulge * height * 0.16;
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }

  function paintMountain(ctx, x, base, width, height) {
    const top = base - height;
    const half = width / 2;
    const slope = (side) => {
      ctx.bezierCurveTo(x + side * half * 0.22, top + height * 0.34, x + side * half * 0.5, base - height * 0.2, x + side * half, base);
    };
    const body = ctx.createLinearGradient(0, top, 0, base);
    body.addColorStop(0, '#8a4d9c');
    body.addColorStop(0.55, '#bb6bac');
    body.addColorStop(1, '#f5a3bd');
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - half, base);
    ctx.bezierCurveTo(x - half * 0.5, base - height * 0.2, x - half * 0.22, top + height * 0.34, x - half * 0.1, top);
    ctx.quadraticCurveTo(x, top + height * 0.035, x + half * 0.1, top);
    slope(1);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.clip();
    // Karlı zirve
    const snow = top + height * 0.3;
    const points = 14;
    ctx.beginPath();
    ctx.moveTo(x - half, top - 5);
    ctx.lineTo(x - half * 0.4, snow);
    for (let i = 0; i <= points; i++) {
      const px = x - half * 0.32 + (i / points) * half * 0.64;
      ctx.lineTo(px, snow + (i % 2 ? height * (0.03 + (i % 3) * 0.03) : -height * 0.05));
    }
    ctx.lineTo(x + half, top - 5);
    ctx.closePath();
    ctx.fillStyle = '#fff0ee';
    ctx.fill();
    ctx.restore();
  }

  function paintHill(ctx, w, h, y, amplitude, phase, color) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) {
      const t = (x / Math.max(w, 700)) * TAU;
      ctx.lineTo(x, y + Math.sin(t * 1.1 + phase) * amplitude + Math.sin(t * 2.7 + phase * 2) * amplitude * 0.35);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  /** Uzaktaki kiraz ağaçları: üst üste binen pembe yumaklar. */
  function paintTreeLine(ctx, w, y, size, random, colors) {
    for (let x = -size; x < w + size; x += size * (0.8 + random() * 0.7)) {
      const scale = 0.7 + random() * 0.6;
      const cy = y - size * 0.3 * scale + (random() - 0.5) * size * 0.4;
      for (let layer = 0; layer < colors.length; layer++) {
        ctx.fillStyle = colors[layer];
        for (let i = 0; i < 6; i++) {
          const angle = random() * TAU;
          const distance = random() * size * 0.42 * scale;
          ctx.beginPath();
          ctx.arc(
            x + Math.cos(angle) * distance - layer * size * 0.05,
            cy + Math.sin(angle) * distance * 0.6 - layer * size * 0.13,
            size * scale * (0.3 - layer * 0.07), 0, TAU,
          );
          ctx.fill();
        }
      }
    }
  }

  function paintTorii(ctx, x, base, height) {
    const width = height * 1.12;
    const post = height * 0.085;
    const spread = width * 0.34;
    ctx.save();
    ctx.translate(x, base);
    const red = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
    red.addColorStop(0, '#f0587c');
    red.addColorStop(0.5, '#d93a69');
    red.addColorStop(1, '#a92660');

    ctx.fillStyle = red;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * (spread + post * 0.95), 0);
      ctx.lineTo(side * (spread - post * 0.25), 0);
      ctx.lineTo(side * (spread - post * 0.7), -height * 0.9);
      ctx.lineTo(side * (spread + post * 0.3), -height * 0.9);
      ctx.fill();
    }
    ctx.fillRect(-width * 0.43, -height * 0.68, width * 0.86, post * 0.85);
    ctx.fillRect(-post * 0.42, -height * 0.86, post * 0.84, height * 0.2);

    // Uçları yukarı kıvrılan çatı
    ctx.beginPath();
    ctx.moveTo(-width * 0.56, -height * 1.01);
    ctx.quadraticCurveTo(0, -height * 0.9, width * 0.56, -height * 1.01);
    ctx.lineTo(width * 0.52, -height * 0.88);
    ctx.quadraticCurveTo(0, -height * 0.8, -width * 0.52, -height * 0.88);
    ctx.fill();
    ctx.fillStyle = '#4f1d5c';
    ctx.beginPath();
    ctx.moveTo(-width * 0.6, -height * 1.07);
    ctx.quadraticCurveTo(0, -height * 0.94, width * 0.6, -height * 1.07);
    ctx.lineTo(width * 0.565, -height * 0.995);
    ctx.quadraticCurveTo(0, -height * 0.89, -width * 0.565, -height * 0.995);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillRect(side * (spread + post * 0.35) - post * 0.85, -post * 0.7, post * 1.7, post * 0.7);
    }
    ctx.restore();
  }

  function paintGrass(ctx, w, h, y, random) {
    ctx.fillStyle = '#3a1753';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, y);
    for (let x = 0; x < w; x += 5) {
      ctx.lineTo(x + 1.5 + random() * 3, y - 3 - random() * 11);
      ctx.lineTo(x + 5, y + random() * 3);
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }

  /** Çatallanarak uzayan dal; geçtiği noktaları çiçek koymak için döndürür. */
  function growBranch(ctx, random, x, y, angle, length, thickness, spots) {
    const segments = 7;
    for (let i = 0; i < segments; i++) {
      const nextX = x + Math.cos(angle) * (length / segments);
      const nextY = y + Math.sin(angle) * (length / segments);
      ctx.lineWidth = Math.max(1, thickness * (1 - (i / segments) * 0.55));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nextX, nextY);
      ctx.stroke();
      x = nextX;
      y = nextY;
      angle += (random() - 0.5) * 0.38;
      if (thickness < 8 || i > 4) spots.push([x, y]);
      if (i > 0 && thickness > 5 && random() < 0.6) {
        const side = random() < 0.5 ? -1 : 1;
        growBranch(ctx, random, x, y, angle + side * (0.45 + random() * 0.5), length * (0.3 + random() * 0.18), thickness * 0.55, spots);
      }
    }
    spots.push([x, y]);
  }

  function paintBranch(ctx, random, x, y, angle, length, thickness, flowerSize) {
    const spots = [];
    ctx.strokeStyle = '#4a2148';
    ctx.lineCap = 'round';
    growBranch(ctx, random, x, y, angle, length, thickness, spots);
    // Önce koyu, sonra açık tonlar: çiçek kümeleri derinlik kazanır.
    for (let layer = 2; layer >= 0; layer--) {
      for (const [sx, sy] of spots) {
        if (random() < 0.38) continue;
        const spread = flowerSize * (1.1 + layer * 0.5);
        drawBlossom(
          ctx,
          sx + (random() - 0.5) * spread * 2,
          sy + (random() - 0.5) * spread * 2 - (2 - layer) * 2,
          flowerSize * (0.62 + random() * 0.5),
          random() * TAU,
          BLOSSOM_TONES[layer],
        );
      }
    }
  }

  // --- Sahne --------------------------------------------------------------------------

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.beat = 0; // 1 = tam vuruş anı, sonra 0'a söner; fenerleri parlatır
      this.petals = [];
      this.petalSprites = ['#ffd9e6', '#ffb7d0', '#fff1f5'].map((color) => this.makePetalSprite(color));
      this.resize();
      addEventListener('resize', () => this.resize());
    }

    makePetalSprite(color) {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 48;
      const ctx = sprite.getContext('2d');
      ctx.translate(24, 44);
      ctx.beginPath();
      petalPath(ctx, 40);
      const fill = ctx.createLinearGradient(0, 0, 0, -40);
      fill.addColorStop(0, '#f57fae');
      fill.addColorStop(0.5, color);
      ctx.fillStyle = fill;
      ctx.fill();
      return sprite;
    }

    makeLayer(paint) {
      const layer = document.createElement('canvas');
      layer.width = this.canvas.width;
      layer.height = this.canvas.height;
      const ctx = layer.getContext('2d');
      ctx.scale(this.dpr, this.dpr);
      paint(ctx);
      return layer;
    }

    resize() {
      const w = (this.w = innerWidth);
      const h = (this.h = innerHeight);
      this.dpr = Math.min(devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);

      const wide = w > h;
      const horizon = h * 0.8;
      const focusX = wide ? w * 0.72 : w * 0.66;
      const unit = Math.min(w, h);

      this.back = this.makeLayer((ctx) => {
        const random = seededRandom(7);
        paintSky(ctx, w, h, horizon);
        paintStars(ctx, w, h, random);
        paintMoon(ctx, focusX, h * (wide ? 0.4 : 0.5), unit * (wide ? 0.19 : 0.2));
        paintCloud(ctx, w * 0.1, h * 0.52, unit * 0.7, random, 0.55);
        paintCloud(ctx, w * 0.93, h * 0.47, unit * 0.62, random, 0.7);
        paintCloud(ctx, focusX - unit * 0.3, h * 0.6, unit * 0.5, random, 0.75);
        paintMountain(ctx, wide ? w * 0.36 : w * 0.24, horizon, unit * 1.35, h * 0.31);
        paintCloud(ctx, w * 0.3, h * 0.73, unit * 0.8, random, 0.6);
        paintHill(ctx, w, h, horizon - h * 0.02, h * 0.018, 1.2, '#d877a8');
        paintTreeLine(ctx, w, horizon, unit * 0.09, random, ['#c25f98', '#e485b3', '#f8adc9']);
        paintHill(ctx, w, h, horizon + h * 0.03, h * 0.02, 3.4, '#8b438c');
        paintTorii(ctx, focusX, horizon + h * 0.06, unit * 0.36);
        paintTreeLine(ctx, w, horizon + h * 0.085, unit * 0.07, random, ['#7a3580', '#a34d93', '#c869a4']);
        paintHill(ctx, w, h, horizon + h * 0.085, h * 0.014, 5.1, '#552468');
        paintGrass(ctx, w, h, h * 0.94, random);
      });

      this.front = this.makeLayer((ctx) => {
        const random = seededRandom(21);
        const flower = Math.max(8, unit * 0.0165);
        paintBranch(ctx, random, w + 24, h * 0.03, Math.PI * 0.93, unit * (wide ? 0.72 : 0.6), unit * 0.026, flower);
        paintBranch(ctx, random, -24, h * 0.02, Math.PI * 0.09, unit * (wide ? 0.42 : 0.34), unit * 0.018, flower * 0.9);
      });

      const lanternSize = Math.max(20, unit * 0.042);
      const count = Math.max(4, Math.round(w / (lanternSize * 5.2)));
      this.lanterns = Array.from({ length: count }, (_, i) => ({
        t: (i + 0.5) / count,
        size: lanternSize * (i % 2 ? 0.86 : 1),
        phase: i * 1.7,
        warm: i % 2 === 0,
      }));

      const petalCount = this.calm ? 14 : Math.round(Math.min(70, 22 + w / 28));
      this.petals = Array.from({ length: petalCount }, () => this.makePetal(true));
    }

    makePetal(anywhere) {
      const depth = Math.random();
      return {
        x: Math.random() * (this.w * 1.25),
        y: anywhere ? Math.random() * this.h : -20,
        size: 6 + depth * depth * 17,
        fall: 16 + depth * 44,
        drift: 12 + depth * 34,
        spin: (Math.random() - 0.5) * 2.4,
        angle: Math.random() * TAU,
        flip: Math.random() * TAU,
        flipSpeed: 0.8 + Math.random() * 1.8,
        alpha: 0.55 + depth * 0.45,
        sprite: this.petalSprites[Math.floor(Math.random() * this.petalSprites.length)],
      };
    }

    /** Fenerlerin asıldığı ip: hafifçe sarkan bir eğri. */
    ropeY(t) {
      const sag = Math.min(this.w * 0.06, this.h * 0.09);
      return this.h * 0.1 + sag * 4 * t * (1 - t) - this.h * 0.03 * t;
    }

    drawLanterns(time) {
      const { ctx, w } = this;
      ctx.strokeStyle = 'rgba(58, 23, 83, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        ctx[i ? 'lineTo' : 'moveTo'](t * w, this.ropeY(t));
      }
      ctx.stroke();

      for (const lantern of this.lanterns) {
        const { size } = lantern;
        const sway = this.calm ? 0 : Math.sin(time * 0.9 + lantern.phase) * 0.07;
        ctx.save();
        ctx.translate(lantern.t * w, this.ropeY(lantern.t));
        ctx.rotate(sway);

        const glow = 0.3 + this.beat * 0.4;
        const halo = ctx.createRadialGradient(0, size * 0.95, 0, 0, size * 0.95, size * 2.3);
        halo.addColorStop(0, `rgba(255, 190, 140, ${glow})`);
        halo.addColorStop(1, 'rgba(255, 150, 170, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(-size * 2.3, -size * 1.4, size * 4.6, size * 4.6);

        ctx.fillStyle = '#4f1d5c';
        ctx.fillRect(-0.8, 0, 1.6, size * 0.3);
        ctx.fillRect(-size * 0.3, size * 0.24, size * 0.6, size * 0.13);
        ctx.fillRect(-size * 0.3, size * 1.56, size * 0.6, size * 0.13);
        const body = ctx.createRadialGradient(0, size, size * 0.1, 0, size * 0.95, size * 0.85);
        body.addColorStop(0, lantern.warm ? '#fff3cf' : '#ffe9f0');
        body.addColorStop(1, lantern.warm ? '#ff8f7a' : '#f7699f');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, size * 0.96, size * 0.62, size * 0.64, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150, 40, 90, 0.25)';
        ctx.lineWidth = 1;
        for (const k of [-0.36, -0.12, 0.12, 0.36]) {
          const halfWidth = size * 0.62 * Math.sqrt(1 - Math.pow(k / 0.64, 2));
          ctx.beginPath();
          ctx.ellipse(0, size * (0.96 + k), halfWidth, size * 0.05, 0, 0, Math.PI);
          ctx.stroke();
        }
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
        ctx.globalAlpha = petal.alpha;
        ctx.translate(petal.x + Math.sin(petal.flip) * 8, petal.y);
        ctx.rotate(petal.angle);
        ctx.scale(0.3 + 0.7 * Math.abs(Math.cos(petal.flip)), 1);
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
  HB.blossomPath = blossomPath;
  HB.petalPath = petalPath;
  HB.drawBlossom = drawBlossom;
})((globalThis.HB = globalThis.HB || {}));
