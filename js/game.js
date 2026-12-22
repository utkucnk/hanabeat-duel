/*
 * game.js: Oyun alanı. Düşen çiçekler, basışlar ve vuruş efektleri.
 *
 * Notaların yeri kare sayısına göre değil, doğrudan şarkının o anki zamanına göre
 * hesaplanır. Bilgisayar yavaşlasa bile notalar müzikten kopmaz.
 */
(function (HB) {
  'use strict';

  const TAU = Math.PI * 2;
  const KEY_LANES = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
  const KEY_LABELS = ['D', 'F', 'J', 'K'];

  const LANE_TONES = [
    { main: '#ff7eb3', center: '#e23d83', petal: '#ff7eb3', edge: '#ffc4dc', stamen: '#fff4ec' },
    { main: '#c3a1ff', center: '#8a58e6', petal: '#c3a1ff', edge: '#e8dbff', stamen: '#fff4ec' },
    { main: '#ffd36b', center: '#f29a38', petal: '#ffd36b', edge: '#fff0c4', stamen: '#a8551a' },
    { main: '#86e6cd', center: '#35b596', petal: '#86e6cd', edge: '#d7fbf0', stamen: '#17705c' },
  ];

  const GRADE_TEXT = {
    perfect: { text: 'Mükemmel', color: '#ffd97a' },
    good: { text: 'İyi', color: '#ffc4dc' },
    miss: { text: 'Kaçtı', color: '#b9a2cf' },
  };

  const TEXT_FONT = '"M PLUS Rounded 1c", "Segoe UI", sans-serif';
  const NUMBER_FONT = '"Mochiy Pop One", "M PLUS Rounded 1c", sans-serif';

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
    load(song, difficultyId) {
      const difficulty = HB.DIFFICULTIES[difficultyId];
      this.song = song;
      this.approach = difficulty.approach;
      this.notes = HB.buildChart(song, difficultyId).map((note) => ({ ...note, state: 'waiting' }));
      this.judge = new HB.Judge(this.notes.length);
      this.firstWaiting = 0;
      this.countTo = 0; // Geri sayımın biteceği an; moladan dönünce ileri alınır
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
      this.noteSprites = LANE_TONES.map((tone) => this.makeNoteSprite(tone));
      this.petalSprites = LANE_TONES.map((tone) => this.makePetalSprite(tone));
    }

    makeNoteSprite(tone) {
      const half = Math.ceil(this.radius * 1.35 * this.dpr);
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = half * 2;
      const ctx = sprite.getContext('2d');
      ctx.translate(half, half);
      ctx.scale(this.dpr, this.dpr);
      ctx.shadowColor = tone.main;
      ctx.shadowBlur = this.radius * 0.35 * this.dpr;
      HB.drawBlossom(ctx, 0, 0, this.radius, 0, tone);
      return sprite;
    }

    makePetalSprite(tone) {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 40;
      const ctx = sprite.getContext('2d');
      ctx.translate(20, 38);
      ctx.beginPath();
      HB.petalPath(ctx, 36);
      ctx.fillStyle = tone.edge;
      ctx.fill();
      return sprite;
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
      this.drawField(time);
      this.drawReceptors(time, delta);
      // Yazılar notalardan önce çizilir ki hiçbir notayı kapatmasın.
      this.drawCombo();
      this.drawMessage(delta);
      this.drawCountdown(time);
      this.drawNotes(time);
      this.drawEffects(delta);
    }

    drawField(time) {
      const { ctx, h, fieldX, fieldW, laneW, hitY } = this;
      const panel = ctx.createLinearGradient(0, 0, 0, h);
      panel.addColorStop(0, 'rgba(44, 16, 64, 0.8)');
      panel.addColorStop(1, 'rgba(44, 16, 64, 0.92)');
      ctx.fillStyle = panel;
      ctx.fillRect(fieldX, 0, fieldW, h);

      // Vuruş çizgileri notalarla birlikte akar, ritmi görmeyi kolaylaştırır.
      const beat = this.song.beatDuration;
      const lastBeat = Math.round(this.song.duration / beat);
      const first = Math.max(0, Math.ceil(time / beat));
      for (let i = first; i <= lastBeat; i++) {
        const y = this.noteY(i * beat, time);
        if (y < 0) break;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 210, 228, 0.24)' : 'rgba(255, 210, 228, 0.08)';
        ctx.fillRect(fieldX, y - 0.75, fieldW, 1.5);
      }

      ctx.fillStyle = 'rgba(255, 210, 228, 0.13)';
      for (let i = 1; i < HB.LANES; i++) ctx.fillRect(fieldX + i * laneW - 0.5, 0, 1, h);

      for (let i = 0; i < HB.LANES; i++) {
        if (this.pressed[i] <= 0.01) continue;
        const beam = ctx.createLinearGradient(0, hitY, 0, hitY - h * 0.55);
        beam.addColorStop(0, LANE_TONES[i].main);
        beam.addColorStop(1, 'rgba(255, 126, 179, 0)');
        ctx.globalAlpha = this.pressed[i] * 0.42;
        ctx.fillStyle = beam;
        ctx.fillRect(fieldX + i * laneW, hitY - h * 0.55, laneW, h * 0.55);
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = '#ff7eb3';
      ctx.fillRect(fieldX - 3, 0, 3, h);
      ctx.fillRect(fieldX + fieldW, 0, 3, h);
    }

    drawReceptors(time, delta) {
      const { ctx, hitY, radius } = this;
      const beatPhase = time > 0 ? (time / this.song.beatDuration) % 1 : 1;
      const pulse = this.calm ? 1 : 1 + 0.05 * Math.max(0, 1 - beatPhase * 3);

      for (let lane = 0; lane < HB.LANES; lane++) {
        const tone = LANE_TONES[lane];
        ctx.save();
        ctx.translate(this.laneX(lane), hitY);
        ctx.scale(pulse - this.held[lane] * 0.09, pulse - this.held[lane] * 0.09);
        // Önce kalın çizgi, sonra dolgu: iç çizgiler örtülür, geriye temiz bir dış hat kalır.
        HB.blossomPath(ctx, radius);
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.arc(0, 0, radius * 0.2, 0, TAU); // yaprakların birleştiği yerdeki boşluğu kapatır
        ctx.fillStyle = '#36164c';
        ctx.fill();
        ctx.globalAlpha = this.pressed[lane] * 0.6;
        ctx.fillStyle = tone.main;
        ctx.fill();
        ctx.restore();

        if (!this.touchOnly.matches) {
          ctx.font = `800 20px ${TEXT_FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = tone.edge;
          ctx.fillText(KEY_LABELS[lane], this.laneX(lane), hitY + radius + 24);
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
      const size = Math.ceil(radius * 1.35 * this.dpr) * 2 / this.dpr;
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
      this.rings = this.rings.filter((ring) => (ring.age += delta) < 0.32);
      for (const ring of this.rings) {
        const t = ring.age / 0.32;
        ctx.save();
        ctx.translate(this.laneX(ring.lane), hitY);
        ctx.globalAlpha = 1 - t;
        HB.blossomPath(ctx, radius * (1 + t * (ring.strong ? 1 : 0.55)));
        ctx.strokeStyle = ring.strong ? '#fff4ec' : LANE_TONES[ring.lane].main;
        ctx.lineWidth = 5 * (1 - t) + 1;
        ctx.stroke();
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

    outlinedText(text, x, y, font, fill, stroke) {
      const { ctx } = this;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = stroke;
      ctx.strokeStyle = '#552468';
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
      this.ctx.globalAlpha = 0.92;
      this.outlinedText(combo, x, y, `400 ${58 + (this.calm ? 0 : pop * 8)}px ${NUMBER_FONT}`, '#fff4ec', 12);
      this.outlinedText('kombo', x, y + 46, `800 19px ${TEXT_FONT}`, '#ffb3cf', 6);
      this.ctx.globalAlpha = 1;
    }

    drawMessage(delta) {
      if (!this.message) return;
      this.message.age += delta;
      const { age, grade, hint } = this.message;
      if (age > 0.55) return;
      const { text, color } = GRADE_TEXT[grade];
      const y = this.hitY - this.radius - 62 - (this.calm ? 0 : Math.min(age, 0.12) * 90);
      this.ctx.globalAlpha = Math.min(1, (0.55 - age) * 6);
      this.outlinedText(text, this.w / 2, y, `800 32px ${TEXT_FONT}`, color, 9);
      if (hint) this.outlinedText(hint, this.w / 2, y + 27, `800 16px ${TEXT_FONT}`, '#fff4ec', 5);
      this.ctx.globalAlpha = 1;
    }

    drawCountdown(time) {
      const beatsLeft = (this.countTo - time) / this.song.beatDuration;
      let text = '';
      if (beatsLeft > 3.3) text = 'Hazır ol';
      else if (beatsLeft > 0) text = String(Math.min(3, Math.ceil(beatsLeft)));
      else if (beatsLeft > -1 && this.countTo === 0) text = 'Başla!';
      if (!text) return;
      const isNumber = text.length === 1;
      const size = isNumber ? 110 : 46;
      const font = isNumber ? `400 ${size}px ${NUMBER_FONT}` : `800 ${size}px ${TEXT_FONT}`;
      this.outlinedText(text, this.w / 2, this.h * 0.42, font, '#ffd97a', size * 0.22);
    }
  }

  HB.Game = Game;
})((globalThis.HB = globalThis.HB || {}));
