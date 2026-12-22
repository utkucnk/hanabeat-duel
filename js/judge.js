/*
 * judge.js: Vuruşları değerlendirir ve puanı tutar.
 * Ekrandan ve sesten habersizdir, bu yüzden tek başına test edilebilir.
 */
(function (HB) {
  'use strict';

  // Notanın tam zamanından en fazla kaç saniye sapılabilir?
  const PERFECT_WINDOW = 0.05;
  const GOOD_WINDOW = 0.11;

  const POINTS = { perfect: 300, good: 120 };
  const RANKS = [[0.95, 'S'], [0.88, 'A'], [0.75, 'B'], [0.6, 'C'], [0, 'D']];

  class Judge {
    constructor(totalNotes) {
      this.totalNotes = totalNotes;
      this.counts = { perfect: 0, good: 0, miss: 0 };
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.deltas = [];
    }

    /** delta = basış zamanı - notanın zamanı. Artı değer "geç bastın" demektir. */
    hit(delta) {
      const distance = Math.abs(delta);
      if (distance > GOOD_WINDOW) return null;
      const grade = distance <= PERFECT_WINDOW ? 'perfect' : 'good';
      this.counts[grade]++;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.deltas.push(delta);
      // Kombo 50'ye ulaşınca puan ikiye katlanır.
      const multiplier = 1 + Math.min(this.combo, 50) / 50;
      this.score += Math.round(POINTS[grade] * multiplier);
      return grade;
    }

    miss() {
      this.counts.miss++;
      this.combo = 0;
    }

    get judged() {
      return this.counts.perfect + this.counts.good + this.counts.miss;
    }

    /** Şu ana kadar geçen notalara göre isabet, 0 ile 1 arası. */
    get accuracy() {
      if (this.judged === 0) return 1;
      return (this.counts.perfect + this.counts.good * 0.5) / this.judged;
    }

    get rank() {
      return RANKS.find(([limit]) => this.accuracy >= limit)[1];
    }

    get fullCombo() {
      return this.counts.miss === 0 && this.judged === this.totalNotes;
    }

    /** Genelde kaç saniye geç (+) ya da erken (-) basılıyor (ortanca)? Az vuruş varsa null. */
    get typicalDelta() {
      if (this.deltas.length < 20) return null;
      const sorted = this.deltas.slice().sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    }
  }

  HB.Judge = Judge;
  HB.PERFECT_WINDOW = PERFECT_WINDOW;
  HB.GOOD_WINDOW = GOOD_WINDOW;
})((globalThis.HB = globalThis.HB || {}));
