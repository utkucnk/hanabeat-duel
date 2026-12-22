/*
 * game.js: Oyun alanı. Düşen çiçekler, basışlar ve vuruş efektleri.
 *
 * Notaların yeri kare sayısına göre değil, doğrudan şarkının o anki zamanına göre
 * hesaplanır. Bilgisayar yavaşlasa bile notalar müzikten kopmaz.
 */
(function (HB) {
  'use strict';

  const {
    TAU, COLORS: C, fade, seededRandom, makeCanvas, carvedPath, inkLine, printShape,
    brushStroke, layPaper, layFabric, drawRoller, blossomPath, petalPath, drawBlossom,
  } = HB.print;
  const KEY_LANES = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
  const KEY_LABELS = ['D', 'F', 'J', 'K'];

  const LANE_TONES = [
    { petal: '#f27d9f', heart: '#b52f59' }, // pembe
    { petal: '#b9a1de', heart: '#6a4a9c' }, // leylak
    { petal: '#f7c95f', heart: '#cc7430' }, // sarı
    { petal: '#7fc8b1', heart: '#2f7d74' }, // deniz yeşili
  ];

  const GRADE_TEXT = {
    perfect: { text: 'Mükemmel', color: C.beni },
    good: { text: 'İyi', color: '#2f7d74' },
    miss: { text: 'Kaçtı', color: '#8a6f7d' },
  };

  const FONT = '"Potta One", "Segoe UI", sans-serif';
  const UNROLL = 0.7; // Tomarın açılma süresi (sn)

  class Game {
    constructor(canvas, player) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.player = player;
      this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.accepting = false; // Basışlar sayılıyor mu? (duraklatınca hayır)
      this.touchOnly = matchMedia('(hover: none) and (pointer: coarse)');
      this.pressed = [0, 0, 0, 0]; // Her şeridin ışığı, 1'den 0'a söner
      this.held = [0, 0, 0, 0];
      this.pointers = new Map();
      this.notes = [];
      this.petals = [];
      this.rings = [];
      this.resize();
      addEventListener('resize', () => this.resize());
      this.listen();
    }

    /** Yeni oyunu hazırlar. Müziği başlatmak main.js'in işi. */
    load(song, difficultyId, startTime) {
      const difficulty = HB.DIFFICULTIES[difficultyId];
      this.song = song;
      this.approach = difficulty.approach;
      this.notes = HB.buildChart(song, difficultyId).map((note) => ({ ...note, state: 'waiting' }));
      this.judge = new HB.Judge(this.notes.length);
      this.firstWaiting = 0;
      this.countTo = 0; // Geri sayımın biteceği an; moladan dönünce ileri alınır
      this.startTime = startTime; // Tomarın açılmaya başladığı an
      this.message = null;
      this.petals = [];
      this.rings = [];
      this.pressed.fill(0);
      this.held.fill(0);
      this.pointers.clear();
    }

    resize() {
      const w = (this.w = innerWidth);
      const h = (this.h = innerHeight);
      this.dpr = Math.min(devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.fieldW = Math.min(w, 440);
      this.fieldX = (w - this.fieldW) / 2;
      this.laneW = this.fieldW / HB.LANES;
      this.radius = Math.min(this.laneW * 0.42, h * 0.065);
      this.hitY = h - Math.max(100, Math.min(h * 0.18, 150));
      this.textScale = Math.max(0.55, Math.min(1, h / 640)); // Yan tutulan telefonda yazılar küçülür
      this.panel = this.makePanel();
      const rollerW = this.fieldW + this.side * 2 + 48;
      this.roller = makeCanvas(rollerW, 30, this.dpr, (ctx) => drawRoller(ctx, 24, 15, rollerW - 48, seededRandom(4)));
      this.noteSprites = LANE_TONES.map((tone) => this.makeBlossomSprite(tone));
      this.targetSprite = this.makeBlossomSprite({ petal: '#fff9ee', heart: '#f7d3d3' });
      this.petalSprites = LANE_TONES.map((tone) => makeCanvas(24, 24, this.dpr, (ctx) => {
        ctx.translate(12, 22.5);
        printShape(ctx, petalPath(21), tone.petal, 1.5);
      }));
    }

    /** Notaların aktığı tomar: iki yanı kumaş, ortası dört şeritli kâğıt. */
    makePanel() {
      const { w, h, fieldW, laneW } = this;
      const random = seededRandom(29);
      this.side = w > fieldW + 90 ? 17 : 0; // Telefonda kumaş kenara yer yok
      this.bottom = h - 20;
      return makeCanvas(fieldW + this.side * 2, h, this.dpr, (ctx) => {
        const { side, bottom } = this;
        layFabric(ctx, 0, 0, fieldW + side * 2, bottom);
        ctx.fillStyle = C.paper;
        ctx.fillRect(side, 0, fieldW, bottom - 16);
        ctx.fillStyle = '#fbe4da';
        for (const lane of [1, 3]) ctx.fillRect(side + lane * laneW, 0, laneW, bottom - 16);
        for (let i = 1; i < HB.LANES; i++) {
          const x = side + i * laneW;
          inkLine(ctx, carvedPath([[x, 0], [x, bottom - 16]], random, { wobble: 0.9, closed: false }), 1.2, fade(C.ink, 0.45));
        }
        inkLine(ctx, carvedPath([[side, -6], [side, bottom - 16], [side + fieldW, bottom - 16], [side + fieldW, -6]], random, { wobble: 0.8, closed: false }), 2.4);
        if (side) {
          for (const x of [1.4, fieldW + side * 2 - 1.4]) inkLine(ctx, carvedPath([[x, 0], [x, bottom]], random, { wobble: 0.8, closed: false }), 2.6);
        }
        layPaper(ctx, 0, 0, fieldW + side * 2, bottom);
      });
    }

    makeBlossomSprite(tone) {
      const size = this.radius * 2.5;
      return makeCanvas(size, size, this.dpr, (ctx) => drawBlossom(ctx, size / 2, size / 2, this.radius, 0, tone, Math.max(1.8, this.radius * 0.062)));
    }

    laneX(lane) {
      return this.fieldX + (lane + 0.5) * this.laneW;
    }

    // --- Girdi ---------------------------------------------------------------------

    listen() {
      addEventListener('keydown', (event) => {
        const lane = KEY_LANES[event.code];
        if (lane === undefined || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
        this.press(lane, event.timeStamp);
      });
      addEventListener('keyup', (event) => {
        const lane = KEY_LANES[event.code];
        if (lane !== undefined) this.held[lane] = 0;
      });
      this.canvas.addEventListener('pointerdown', (event) => {
        const lane = Math.floor((event.clientX - this.fieldX) / this.laneW);
        if (lane < 0 || lane >= HB.LANES) return;
        this.pointers.set(event.pointerId, lane);
        this.press(lane, event.timeStamp);
      });
      const release = (event) => {
        const lane = this.pointers.get(event.pointerId);
        if (lane === undefined) return;
        this.pointers.delete(event.pointerId);
        this.held[lane] = 0;
      };
      addEventListener('pointerup', release);
      addEventListener('pointercancel', release);
    }

    press(lane, timeStamp) {
      if (!this.accepting) return;
      this.held[lane] = 1;
      this.pressed[lane] = 1;

      // Tarayıcının bildirdiği basış anı, kodun çalıştığı andan daha doğrudur.
      const now = performance.now();
      const pressedAt = now - timeStamp >= 0 && now - timeStamp < 100 ? timeStamp : now;
      const time = this.player.songTime(pressedAt);

      const note = this.findNote(lane, time);
      if (!note) return;
      const delta = time - note.time;
      const grade = this.judge.hit(delta);
      note.state = 'hit';
      this.player.hitSound(grade);
      this.player.setLeadAudible(true);
      this.celebrate(lane, grade, delta);
    }

    /** Şeritte vurulabilecek en eski nota. */
    findNote(lane, time) {
      for (let i = this.firstWaiting; i < this.notes.length; i++) {
        const note = this.notes[i];
        if (note.time > time + HB.GOOD_WINDOW) return null;
        if (note.lane === lane && note.state === 'waiting' && note.time >= time - HB.GOOD_WINDOW) return note;
      }
      return null;
    }

    // --- Akış ----------------------------------------------------------------------

    /** Zamanı geçen notaları "kaçtı" sayar. Şarkı bittiyse true döndürür. */
    update(time) {
      while (this.firstWaiting < this.notes.length) {
        const note = this.notes[this.firstWaiting];
        if (note.state === 'waiting') {
          if (note.time >= time - HB.GOOD_WINDOW) break;
          note.state = 'missed';
          this.judge.miss();
          this.player.setLeadAudible(false);
          this.message = { grade: 'miss', age: 0, lane: note.lane };
        }
        this.firstWaiting++;
      }
      return time > this.song.duration + 0.4;
    }

    celebrate(lane, grade, delta) {
      this.message = { grade, age: 0, lane, hint: grade === 'good' ? (delta > 0 ? 'geç' : 'erken') : '' };
      this.rings.push({ lane, age: 0, strong: grade === 'perfect' });
      this.scatter(lane, grade === 'perfect' ? 11 : 6, 1);

      const { combo } = this.judge;
      if (combo > 0 && combo % 25 === 0) {
        for (let i = 0; i < HB.LANES; i++) this.scatter(i, 14, 1.7);
      }
    }

    scatter(lane, count, power) {
      for (let i = 0; i < (this.calm ? count / 3 : count); i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
        const speed = (130 + Math.random() * 260) * power;
        this.petals.push({
          lane,
          x: this.laneX(lane),
          y: this.hitY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          angle: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 9,
          size: 9 + Math.random() * 11,
          age: 0,
          life: 0.6 + Math.random() * 0.5,
        });
      }
    }

    // --- Çizim ---------------------------------------------------------------------

    draw(time, delta) {
      const { ctx, w, h } = this;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Şarkı başlarken tomar yukarıdan aşağı açılır.
      const opened = this.calm ? 1 : Math.min(1, Math.max(0, (time - this.startTime) / UNROLL));
      const edge = this.bottom * (1 - Math.pow(1 - opened, 3));
      ctx.save();
      if (opened < 1) {
        ctx.beginPath();
        ctx.rect(0, 0, w, edge);
        ctx.clip();
      }
      ctx.drawImage(this.panel, this.fieldX - this.side, 0, this.fieldW + this.side * 2, h);
      this.drawBeatLines(time);
      this.drawTargets(time, delta);
      // Yazılar notalardan önce çizilir ki hiçbir notayı kapatmasın.
      const counting = this.drawCountdown(time);
      if (!counting) this.drawCombo();
      this.drawMessage(delta);
      this.drawNotes(time);
      this.drawEffects(delta);
      ctx.restore();
      ctx.drawImage(this.roller, this.fieldX - this.side - 24, edge - 15, this.fieldW + this.side * 2 + 48, 30);
    }

    /** Vuruş çizgileri notalarla birlikte akar, ritmi görmeyi kolaylaştırır. */
    drawBeatLines(time) {
      const { ctx, h, fieldX, fieldW, laneW, hitY } = this;
      const beat = this.song.beatDuration;
      const lastBeat = Math.round(this.song.duration / beat);
      for (let i = Math.max(0, Math.ceil(time / beat)); i <= lastBeat; i++) {
        const y = this.noteY(i * beat, time);
        if (y < 0) break;
        const strong = i % 4 === 0;
        ctx.fillStyle = fade(C.beni, strong ? 0.5 : 0.18);
        ctx.fillRect(fieldX + 2, y - 1, fieldW - 4, strong ? 2 : 1.4);
      }

      // Basılan şerit, rengi yukarıya ve aşağıya doğru açılarak boyanır.
      const top = hitY - h * 0.5;
      const bottom = this.bottom - 18;
      for (let i = 0; i < HB.LANES; i++) {
        if (this.pressed[i] <= 0.01) continue;
        const { petal } = LANE_TONES[i];
        const beam = ctx.createLinearGradient(0, top, 0, bottom);
        beam.addColorStop(0, fade(petal, 0));
        beam.addColorStop((hitY - top) / (bottom - top), petal);
        beam.addColorStop(1, fade(petal, 0.25));
        ctx.globalAlpha = this.pressed[i] * 0.6;
        ctx.fillStyle = beam;
        ctx.fillRect(fieldX + i * laneW + 1, top, laneW - 2, bottom - top);
        ctx.globalAlpha = 1;
      }
    }

    /** Notaların yakalanacağı çiçekler. Basınca şeridin rengine boyanırlar. */
    drawTargets(time, delta) {
      const { ctx, hitY, radius } = this;
      const beatPhase = time > 0 ? (time / this.song.beatDuration) % 1 : 1;
      const pulse = this.calm ? 1 : 1 + 0.05 * Math.max(0, 1 - beatPhase * 3);
      const size = radius * 2.5;

      for (let lane = 0; lane < HB.LANES; lane++) {
        const scaled = size * (pulse - this.held[lane] * 0.09);
        const x = this.laneX(lane) - scaled / 2;
        const y = hitY - scaled / 2;
        ctx.drawImage(this.targetSprite, x, y, scaled, scaled);
        if (this.pressed[lane] > 0.01) {
          ctx.globalAlpha = this.pressed[lane] * 0.85;
          ctx.drawImage(this.noteSprites[lane], x, y, scaled, scaled);
          ctx.globalAlpha = 1;
        }

        if (!this.touchOnly.matches) {
          ctx.font = `400 22px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = C.ink;
          ctx.fillText(KEY_LABELS[lane], this.laneX(lane), hitY + radius + 25);
        }
        this.pressed[lane] = this.held[lane] ? Math.max(0.55, this.pressed[lane] - delta * 4) : Math.max(0, this.pressed[lane] - delta * 6);
      }
    }

    noteY(noteTime, time) {
      const travel = this.hitY + this.radius * 1.4;
      return this.hitY - ((noteTime - time) / this.approach) * travel;
    }

    drawNotes(time) {
      const { ctx, radius, h } = this;
      const size = radius * 2.5;
      // Kaçan notalar ekrandan çıkana kadar solarak düşmeye devam eder.
      let start = this.firstWaiting;
      while (start > 0 && this.noteY(this.notes[start - 1].time, time) < h + radius) start--;

      for (let i = start; i < this.notes.length; i++) {
        const note = this.notes[i];
        const y = this.noteY(note.time, time);
        if (y < -radius * 1.4) break;
        if (note.state === 'hit') continue;
        ctx.save();
        ctx.translate(this.laneX(note.lane), y);
        // Çiçek dönerek düşer ve tam vuruş anında halkayla hizalanır.
        if (!this.calm) ctx.rotate((note.time - time) * 1.6);
        if (note.state === 'missed') ctx.globalAlpha = 0.28;
        ctx.drawImage(this.noteSprites[note.lane], -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    drawEffects(delta) {
      const { ctx, hitY, radius } = this;
      this.rings = this.rings.filter((ring) => (ring.age += delta) < 0.3);
      for (const ring of this.rings) {
        const t = ring.age / 0.3;
        const tone = LANE_TONES[ring.lane];
        ctx.save();
        ctx.translate(this.laneX(ring.lane), hitY);
        ctx.globalAlpha = 1 - t * t;
        ctx.strokeStyle = tone.heart;
        ctx.lineWidth = 5 * (1 - t) + 1;
        ctx.stroke(blossomPath(radius * (1.05 + t * (ring.strong ? 0.75 : 0.4))));
        // Tam vuruşta fırçayla çekilmiş gibi dışa açılan çizgiler
        for (let i = 0; ring.strong && i < 10; i++) {
          const angle = ((i + 0.5) / 10) * TAU;
          const from = radius * (1.2 + t * 0.55);
          const to = radius * (1.42 + t * 0.95);
          brushStroke(ctx, [from, (from + to) / 2, to].map((r) => [Math.cos(angle) * r, Math.sin(angle) * r]), 6 * (1 - t) + 1);
        }
        ctx.restore();
      }

      this.petals = this.petals.filter((petal) => (petal.age += delta) < petal.life);
      for (const petal of this.petals) {
        petal.vy += 520 * delta;
        petal.vx *= 1 - 1.6 * delta;
        petal.x += petal.vx * delta;
        petal.y += petal.vy * delta;
        petal.angle += petal.spin * delta;
        ctx.save();
        ctx.globalAlpha = 1 - petal.age / petal.life;
        ctx.translate(petal.x, petal.y);
        ctx.rotate(petal.angle);
        ctx.drawImage(this.petalSprites[petal.lane], -petal.size / 2, -petal.size / 2, petal.size, petal.size);
        ctx.restore();
      }
    }

    /** Kâğıt renginde kenarı olan yazı: altından geçen çizgiler harfleri bozmaz. */
    outlinedText(text, x, y, fullSize, fill) {
      const { ctx } = this;
      const size = fullSize * this.textScale;
      ctx.font = `400 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.24;
      ctx.strokeStyle = C.paper;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(text, x, y);
    }

    drawCombo() {
      const { combo } = this.judge;
      if (combo < 5) return;
      const x = this.w / 2;
      const y = this.h * 0.32;
      const pop = this.message && this.message.grade !== 'miss' ? Math.max(0, 1 - this.message.age * 9) : 0;
      this.outlinedText(combo, x, y, 74 + (this.calm ? 0 : pop * 9), C.rose);
      this.outlinedText('kombo', x, y + 52 * this.textScale, 22, C.ink);
    }

    drawMessage(delta) {
      if (!this.message) return;
      this.message.age += delta;
      const { age, grade, hint } = this.message;
      if (age > 0.55) return;
      const { text, color } = GRADE_TEXT[grade];
      const y = this.hitY - this.radius - (62 + (this.calm ? 0 : Math.min(age, 0.12) * 90)) * this.textScale;
      this.ctx.globalAlpha = Math.min(1, (0.55 - age) * 6);
      this.outlinedText(text, this.w / 2, y, 34, color);
      if (hint) this.outlinedText(hint, this.w / 2, y + 28 * this.textScale, 18, C.ink);
      this.ctx.globalAlpha = 1;
    }

    /** "Hazır ol", 3, 2, 1, "Başla!". Ekranda bir yazı varsa true döndürür. */
    drawCountdown(time) {
      const beatsLeft = (this.countTo - time) / this.song.beatDuration;
      let text = '';
      if (beatsLeft > 3.3) text = 'Hazır ol';
      else if (beatsLeft > 0) text = String(Math.min(3, Math.ceil(beatsLeft)));
      else if (beatsLeft > -1 && this.countTo === 0) text = 'Başla!';
      if (text) this.outlinedText(text, this.w / 2, this.h * 0.42, text.length === 1 ? 130 : 52, C.beni);
      return text !== '';
    }
  }

  HB.Game = Game;
})((globalThis.HB = globalThis.HB || {}));
