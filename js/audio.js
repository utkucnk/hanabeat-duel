/*
 * audio.js: Şarkıyı sese çevirir, çalar ve "şu an şarkının neresindeyiz?" sorusunu yanıtlar.
 *
 * Şarkı oyundan önce iki ayrı parça halinde üretilir: altyapı (davul, bas, akor) ve
 * melodi. Ayrı oldukları için nota kaçırınca yalnızca melodiyi kısabiliyoruz;
 * oyuncu melodiyi gerçekten kendisi çalıyormuş gibi hissediyor.
 */
(function (HB) {
  'use strict';

  const SAMPLE_RATE = 44100;
  const TAIL = 2.5;     // Son sesin yankısı için şarkının ardına eklenen süre (sn)
  const BAR_TAIL = 1.7; // Bir ölçüden sonrakine taşan sesler için pay (sn)

  const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // --- Yardımcı ses kaynakları ------------------------------------------------

  function makeNoise(seconds) {
    const buffer = new AudioBuffer({ length: Math.ceil(SAMPLE_RATE * seconds), sampleRate: SAMPLE_RATE });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Yankı için sönümlenen gürültü. */
  function makeReverb(ctx, seconds) {
    const length = Math.ceil(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
      }
    }
    const reverb = ctx.createConvolver();
    reverb.buffer = buffer;
    return reverb;
  }

  function gainNode(ctx, value) {
    const gain = ctx.createGain();
    gain.gain.value = value;
    return gain;
  }

  /** Hızlı açılıp sönen ses zarfı. */
  function envelope(ctx, time, peak, attack, decay) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
    return gain;
  }

  function oscillator(ctx, type, frequency, start, stop, detune) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    if (detune) osc.detune.value = detune;
    osc.start(start);
    osc.stop(stop);
    return osc;
  }

  function lowpass(ctx, frequency, q) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    filter.Q.value = q || 0.7;
    return filter;
  }

  // --- Davullar ----------------------------------------------------------------

  function kick(ctx, out, time) {
    const env = envelope(ctx, time, 0.95, 0.002, 0.26);
    const osc = oscillator(ctx, 'sine', 150, time, time + 0.32);
    osc.frequency.setValueAtTime(165, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.09);
    osc.connect(env).connect(out);
  }

  function noiseHit(ctx, out, noise, time, { type, frequency, q, peak, decay }) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q || 0.7;
    const env = envelope(ctx, time, peak, 0.001, decay);
    source.connect(filter).connect(env).connect(out);
    source.start(time, Math.random() * 0.5, decay + 0.05);
  }

  function snare(ctx, out, noise, time) {
    noiseHit(ctx, out, noise, time, { type: 'bandpass', frequency: 1900, q: 0.6, peak: 0.5, decay: 0.16 });
    const env = envelope(ctx, time, 0.28, 0.001, 0.09);
    oscillator(ctx, 'triangle', 210, time, time + 0.12).connect(env).connect(out);
  }

  function hat(ctx, out, noise, time, open) {
    noiseHit(ctx, out, noise, time, {
      type: 'highpass', frequency: 8200, peak: open ? 0.15 : 0.1, decay: open ? 0.16 : 0.04,
    });
  }

  function crash(ctx, out, noise, time) {
    noiseHit(ctx, out, noise, time, { type: 'highpass', frequency: 4800, peak: 0.26, decay: 1.3 });
  }

  /** Nakarattan önce yükselen "vuuuuş" sesi. */
  function riser(ctx, out, noise, time, length) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(400, time);
    filter.frequency.exponentialRampToValueAtTime(7000, time + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.2, time + length);
    gain.gain.linearRampToValueAtTime(0, time + length + 0.03);
    source.connect(filter).connect(gain).connect(out);
    source.start(time);
    source.stop(time + length + 0.05);
  }

  // --- Bas ve akorlar ------------------------------------------------------------

  function bass(ctx, out, time, length, midi, peak) {
    const end = time + length;
    const filter = lowpass(ctx, 620, 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.setValueAtTime(peak, Math.max(time + 0.006, end - 0.03));
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator(ctx, 'sawtooth', midiToHz(midi), time, end).connect(filter);
    oscillator(ctx, 'sine', midiToHz(midi), time, end).connect(gain);
    filter.connect(gain).connect(out);
  }

  /** Birkaç testere dalgasını hafif akortsuz üst üste koyup geniş bir akor yapar. */
  function sawChord(ctx, out, time, length, midis, { peak, cutoff, cutoffEnd, attack }) {
    const end = time + length;
    const filter = lowpass(ctx, cutoff, 0.8);
    filter.frequency.setValueAtTime(cutoff, time);
    if (cutoffEnd) filter.frequency.exponentialRampToValueAtTime(cutoffEnd, end);
    const gain = ctx.createGain();
    const attackEnd = time + attack;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(peak, attackEnd);
    gain.gain.setValueAtTime(peak, Math.max(attackEnd, end - 0.05));
    gain.gain.linearRampToValueAtTime(0, end);
    for (const midi of midis) {
      for (const detune of [-10, 0, 10]) {
        oscillator(ctx, 'sawtooth', midiToHz(midi), time, end, detune).connect(filter);
      }
    }
    filter.connect(gain).connect(out);
  }

  // --- Melodi sesleri --------------------------------------------------------------

  /** Müzik kutusu gibi parlak çan. */
  function bell(ctx, out, time, length, midi) {
    const hz = midiToHz(midi);
    const ring = Math.max(0.9, length * 1.5);
    const env = envelope(ctx, time, 0.34, 0.003, ring);
    const carrier = oscillator(ctx, 'sine', hz, time, time + ring + 0.05);
    const modulator = oscillator(ctx, 'sine', hz * 3.5, time, time + ring + 0.05);
    const depth = envelope(ctx, time, hz * 1.1, 0.002, 0.28);
    modulator.connect(depth).connect(carrier.frequency);
    carrier.connect(env).connect(out);
  }

  /** Kısa, yumuşak tıngırtı; sözlü bölümler için. */
  function pluck(ctx, out, time, length, midi) {
    const hz = midiToHz(midi);
    const ring = Math.max(0.35, length * 1.1);
    const env = envelope(ctx, time, 0.44, 0.003, ring);
    const filter = lowpass(ctx, 5200, 1);
    filter.frequency.setValueAtTime(5200, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + ring);
    oscillator(ctx, 'triangle', hz, time, time + ring + 0.02).connect(filter);
    const sparkle = ctx.createGain();
    sparkle.gain.value = 0.22;
    oscillator(ctx, 'square', hz * 2, time, time + ring + 0.02).connect(sparkle).connect(filter);
    filter.connect(env).connect(out);
  }

  /** Nakaratta şarkıyı taşıyan parlak ana ses. */
  function synth(ctx, out, time, length, midi) {
    const hz = midiToHz(midi);
    const end = time + length * 0.94;
    const stop = end + 0.08;
    const filter = lowpass(ctx, 4200, 0.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.2, time + 0.008);
    gain.gain.linearRampToValueAtTime(0.14, time + 0.12);
    gain.gain.setValueAtTime(0.14, Math.max(time + 0.12, end));
    gain.gain.linearRampToValueAtTime(0, Math.max(time + 0.12, end) + 0.06);

    const voices = [['square', hz, -5, 0.6], ['sawtooth', hz, 6, 0.55], ['triangle', hz * 2, 0, 0.5]];
    // Uzun seslerde hafif titreşim (vibrato), sesi canlı tutar.
    const vibrato = ctx.createGain();
    vibrato.gain.setValueAtTime(0, time);
    vibrato.gain.setValueAtTime(0, time + 0.14);
    vibrato.gain.linearRampToValueAtTime(11, time + 0.32);
    oscillator(ctx, 'sine', 5.6, time, stop + 0.1).connect(vibrato);

    for (const [type, frequency, detune, level] of voices) {
      const osc = oscillator(ctx, type, frequency, time, stop + 0.1, detune);
      vibrato.connect(osc.detune);
      const mix = ctx.createGain();
      mix.gain.value = level;
      osc.connect(mix).connect(filter);
    }
    filter.connect(gain).connect(out);
  }

  const VOICES = { bell, pluck, synth };

  // --- Parçaların üretimi -------------------------------------------------------------
  //
  // Bütün şarkıyı tek seferde üretmek çok yavaş: tarayıcı binlerce ses düğümünü sürekli
  // kontrol eder. Bunun yerine her ölçü ayrı ayrı ve paralel üretilir, sonra uç uca
  // toplanır. Birebir aynı olan ölçüler (ör. ikinci nakarat) bir kez üretilir.

  /**
   * Ölçüleri kuru (yankısız) olarak üretip tek bir tampona toplar.
   * paint(ctx, item) sesleri ölçünün başı 0. saniye olacak şekilde yerleştirir.
   */
  async function renderBars(song, channels, items, paint) {
    const barFrames = song.stepDuration * HB.STEPS_PER_BAR * SAMPLE_RATE;
    const frames = Math.ceil(barFrames + BAR_TAIL * SAMPLE_RATE);
    const cache = new Map();
    const rendered = await Promise.all(items.map((item) => {
      const key = JSON.stringify(item);
      if (!cache.has(key)) {
        const ctx = new OfflineAudioContext(channels, frames, SAMPLE_RATE);
        paint(ctx, item);
        cache.set(key, ctx.startRendering());
      }
      return cache.get(key);
    }));

    const total = Math.ceil((song.duration + TAIL) * SAMPLE_RATE);
    const mix = new AudioBuffer({ numberOfChannels: channels, length: total, sampleRate: SAMPLE_RATE });
    for (let channel = 0; channel < channels; channel++) {
      const output = mix.getChannelData(channel);
      rendered.forEach((buffer, index) => {
        const input = buffer.getChannelData(channel);
        const offset = Math.round(index * barFrames);
        const length = Math.min(input.length, total - offset);
        for (let i = 0; i < length; i++) output[offset + i] += input[i];
      });
    }
    return mix;
  }

  /** Bir ölçünün davul, bas ve akorları. 1. kanal davul, 2. kanal bas ve akor. */
  function paintBackingBar(song, noise, ctx, bar) {
    const at = (step) => step * song.stepDuration;
    const barLength = at(HB.STEPS_PER_BAR);
    const merger = ctx.createChannelMerger(2);
    merger.connect(ctx.destination);
    const drums = ctx.createGain();
    drums.connect(merger, 0, 0);
    // Bas ve akorlar her kick vuruşunda bir an kısılır; o "nefes alan" pop hissi bundan gelir.
    const music = ctx.createGain();
    music.connect(merger, 0, 1);

    const { kick: kicks, snare: snares, hat: hats } = bar.beat;
    for (let i = 0; i < HB.STEPS_PER_BAR; i++) {
      const time = at(i);
      if (kicks[i] === 'x') {
        kick(ctx, drums, time);
        music.gain.setValueAtTime(0.4, time);
        music.gain.linearRampToValueAtTime(1, time + 0.2);
      }
      if (snares[i] === 'x') snare(ctx, drums, noise, time);
      if (hats[i] !== '.') hat(ctx, drums, noise, time, hats[i] === 'o');
    }
    if (bar.crash) crash(ctx, drums, noise, 0);
    if (bar.riser) riser(ctx, drums, noise, 0, barLength);

    const notes = bar.chord.notes.map(HB.noteToMidi);
    const root = HB.noteToMidi(bar.chord.bass);

    if (bar.comp === 'pad') {
      sawChord(ctx, music, 0, barLength, notes, { peak: 0.045, cutoff: 900, attack: 0.25 });
      bass(ctx, music, 0, barLength * 0.95, root, 0.16);
    } else if (bar.comp === 'arp') {
      for (let i = 0; i < 16; i += 2) {
        const midi = notes[[0, 2, 1, 3][(i / 2) % 4]];
        sawChord(ctx, music, at(i), at(1.4), [midi], { peak: 0.085, cutoff: 2400, cutoffEnd: 500, attack: 0.004 });
      }
      for (const [step, length] of [[0, 5], [6, 2], [8, 3], [12, 3]]) {
        bass(ctx, music, at(step), at(length), root, 0.24);
      }
    } else if (bar.comp === 'rise') {
      // Dört ölçü boyunca akorun parlaklığı artar, sonra nakarat patlar.
      const steps = bar.last ? 12 : 16;
      sawChord(ctx, music, 0, at(steps), notes, {
        peak: 0.06, cutoff: bar.cutoff, cutoffEnd: bar.cutoffEnd, attack: 0.02,
      });
      for (let i = 0; i < steps; i += 2) bass(ctx, music, at(i), at(1.6), root, 0.22);
    } else if (bar.comp === 'stab') {
      const stabs = bar.ending ? [[0, 10]] : [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]];
      for (const [step, length] of stabs) {
        sawChord(ctx, music, at(step), at(length * 0.85), notes, { peak: 0.062, cutoff: 4200, cutoffEnd: 1500, attack: 0.006 });
      }
      if (bar.ending) {
        bass(ctx, music, 0, at(10), root, 0.28);
      } else {
        for (let i = 0; i < 16; i += 2) {
          bass(ctx, music, at(i), at(1.7), root + (i % 4 === 2 ? 12 : 0), 0.26);
        }
      }
    }
  }

  /** Şarkıdaki ölçüyü, sesi belirleyen bilgilere indirger (aynı bilgi = aynı ses). */
  function describeBar(bar, index, bars) {
    const { comp, chord, beat, crash, indexInSection: i, sectionBars } = bar;
    const item = { comp, chord, beat, crash, ending: index === bars.length - 1 };
    if (comp === 'rise') {
      const open = (k) => 600 * Math.pow(9, k / sectionBars);
      item.cutoff = open(i);
      item.cutoffEnd = open(i + 1);
      item.last = i === sectionBars - 1;
      item.riser = i === sectionBars - 2;
    }
    return item;
  }

  async function renderBacking(song) {
    const noise = makeNoise(2);
    const dry = await renderBars(song, 2, song.bars.map(describeBar), (ctx, bar) => {
      paintBackingBar(song, noise, ctx, bar);
    });

    const ctx = new OfflineAudioContext(2, dry.length, SAMPLE_RATE);
    const source = ctx.createBufferSource();
    source.buffer = dry;
    const splitter = ctx.createChannelSplitter(2);
    source.connect(splitter);
    const drums = gainNode(ctx, 0.62);
    const music = gainNode(ctx, 0.78);
    splitter.connect(drums, 0).connect(ctx.destination);
    splitter.connect(music, 1).connect(ctx.destination);
    music.connect(makeReverb(ctx, 1.8)).connect(gainNode(ctx, 0.16)).connect(ctx.destination);
    source.start();
    return ctx.startRendering();
  }

  async function renderLead(song) {
    const bars = song.bars.map((bar) => song.melody
      .filter((note) => note.step >= bar.firstStep && note.step < bar.firstStep + HB.STEPS_PER_BAR)
      .map(({ step, length, midi, voice }) => ({ at: step - bar.firstStep, length, midi, voice })));
    const dry = await renderBars(song, 1, bars, (ctx, notes) => {
      for (const note of notes) {
        VOICES[note.voice](ctx, ctx.destination, note.at * song.stepDuration, note.length * song.stepDuration, note.midi);
      }
    });

    const ctx = new OfflineAudioContext(2, dry.length, SAMPLE_RATE);
    const source = ctx.createBufferSource();
    source.buffer = dry;
    source.connect(ctx.destination);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = song.stepDuration * 3;
    source.connect(delay);
    delay.connect(gainNode(ctx, 0.3)).connect(delay);
    delay.connect(gainNode(ctx, 0.2)).connect(ctx.destination);
    source.connect(makeReverb(ctx, 2.2)).connect(gainNode(ctx, 0.2)).connect(ctx.destination);
    source.start();
    return ctx.startRendering();
  }

  // --- Çalar ----------------------------------------------------------------------------

  class Player {
    constructor(song) {
      this.song = song;
      this.stems = null;
      this.ctx = null;
      this.sources = [];
      this.volume = 0.8;
      this.userLatency = 0; // Oyuncunun ayarladığı ses gecikmesi (sn)
      this.startAt = 0;
      this.clockOffset = null;
      this.frozenTime = null;
    }

    /** Şarkıyı üretir. Tekrar çağrılırsa aynı sonucu bekler, yeniden üretmez. */
    prepare() {
      if (!this.preparing) {
        this.preparing = Promise.all([renderBacking(this.song), renderLead(this.song)])
          .then(([backing, lead]) => { this.stems = { backing, lead }; });
      }
      return this.preparing;
    }

    /** Tarayıcılar sese ancak bir tıklamadan sonra izin verir; bu yüzden ilk oyunda çağrılır. */
    unlock() {
      if (!this.ctx) {
        const ctx = new AudioContext({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.master = ctx.createGain();
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.15;
        this.master.connect(limiter).connect(ctx.destination);
        this.backingGain = ctx.createGain();
        this.leadGain = ctx.createGain();
        this.effects = ctx.createGain();
        for (const node of [this.backingGain, this.leadGain, this.effects]) node.connect(this.master);
        this.setVolume(this.volume);
      }
      return this.ctx.resume();
    }

    setVolume(volume) {
      this.volume = volume;
      if (this.master) this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
    }

    /**
     * Şarkıyı verilen yerden çalar. Eksi yer "şarkı şu kadar saniye sonra başlasın" demektir.
     * countTo: geri sayımın biteceği yer; öncesindeki üç vuruşta "tık" sesi duyulur.
     */
    playFrom(position, countTo) {
      this.stop();
      this.clockOffset = null;
      this.frozenTime = null;
      const now = this.ctx.currentTime + 0.05;
      this.startAt = now - position;
      this.setLeadAudible(true);
      for (const [buffer, gain] of [[this.stems.backing, this.backingGain], [this.stems.lead, this.leadGain]]) {
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(Math.max(now, this.startAt), Math.max(0, position));
        this.sources.push(source);
      }
      for (const beat of [3, 2, 1]) {
        const time = this.startAt + countTo - beat * this.song.beatDuration;
        if (time >= now - 0.001) this.tick(time, beat === 1 ? 1320 : 990);
      }
    }

    stop() {
      for (const source of this.sources) {
        source.stop();
        source.disconnect();
      }
      this.sources = [];
    }

    pause() {
      this.frozenTime = this.songTime();
      return this.ctx.suspend();
    }

    /** Moladan döner: şarkıyı üç vuruş geri sarar, geri sayım kalınan yerde biter. */
    async resume(countTo) {
      this.stop();
      await this.ctx.resume();
      this.playFrom(countTo - 3 * this.song.beatDuration, countTo);
    }

    /**
     * Oyuncunun şu an duyduğu yer, saniye olarak.
     * Ses saati küçük sıçramalarla ilerler; tek başına kullanılırsa notalar titrer.
     * Bu yüzden akıcı olan ekran saatini kullanıp ses saatine yavaşça hizalıyoruz.
     */
    songTime(now = performance.now()) {
      if (this.frozenTime !== null) return this.frozenTime;
      const sample = this.ctx.currentTime - performance.now() / 1000;
      if (this.clockOffset === null || Math.abs(sample - this.clockOffset) > 0.05) {
        this.clockOffset = sample;
      } else {
        this.clockOffset += (sample - this.clockOffset) * 0.04;
      }
      const deviceLatency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
      return now / 1000 + this.clockOffset - this.startAt - deviceLatency - this.userLatency;
    }

    /** Nota kaçınca melodi kısılır, tutunca geri gelir. */
    setLeadAudible(audible) {
      this.leadGain.gain.setTargetAtTime(audible ? 1 : 0.12, this.ctx.currentTime, audible ? 0.006 : 0.03);
    }

    tick(time, frequency) {
      const env = envelope(this.ctx, time, 0.22, 0.002, 0.09);
      const osc = oscillator(this.ctx, 'triangle', frequency, time, time + 0.12);
      osc.connect(env).connect(this.effects);
      this.sources.push(osc);
    }

    hitSound(grade) {
      const time = this.ctx.currentTime;
      const env = envelope(this.ctx, time, grade === 'perfect' ? 0.13 : 0.08, 0.001, 0.05);
      oscillator(this.ctx, 'sine', grade === 'perfect' ? 2093 : 1568, time, time + 0.07).connect(env).connect(this.effects);
    }
  }

  HB.Player = Player;
})((globalThis.HB = globalThis.HB || {}));
