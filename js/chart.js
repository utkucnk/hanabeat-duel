/*
 * chart.js: Melodiyi düşen notalara çevirir.
 *
 * Ses inceldikçe nota sağa, kalınlaştıkça sola kayar. Böylece parmakların
 * melodinin inip çıkışını takip eder. Rastgelelik yok: aynı şarkı ve zorluk her
 * zaman aynı notaları verir (iki oyunculu modda buna ihtiyacımız olacak).
 */
(function (HB) {
  'use strict';

  const LANES = 4;

  const DIFFICULTIES = {
    easy:   { label: 'Kolay',  minGap: 4, doubles: 'none',   fillers: false, approach: 1.9 },
    normal: { label: 'Normal', minGap: 2, doubles: 'accent', fillers: false, approach: 1.5 },
    hard:   { label: 'Zor',    minGap: 2, doubles: 'bar',    fillers: true,  approach: 1.15 },
  };

  /** Önceki notaya göre sıradaki şeridi seçer. */
  function nextLane(lane, interval) {
    if (interval === 0) return lane;
    const jump = Math.abs(interval) >= 5 ? 2 : 1;
    const target = lane + Math.sign(interval) * jump;
    if (target >= 0 && target < LANES) return target;
    // Kenara dayandık: aynı şeritte takılmamak için ortaya dön.
    return interval > 0 ? (lane === 3 ? 1 : 3) : (lane === 0 ? 2 : 0);
  }

  /** Zor modda uzun seslerin içine, davulun boşluğuna ek nota koyar. */
  function addFillers(melody) {
    const result = [];
    for (const note of melody) {
      result.push(note);
      const lively = note.section === 'chorus' || note.section === 'pre' || note.section === 'outro';
      if (lively && note.length >= 4) {
        result.push({ ...note, step: note.step + 2, midi: note.midi - 3 });
      }
    }
    return result;
  }

  function wantsDouble(rule, note) {
    if (note.section !== 'chorus' && note.section !== 'outro') return false;
    const inBar = note.step % HB.STEPS_PER_BAR;
    if (rule === 'bar') return inBar === 0;
    if (rule === 'accent') return note.step % (HB.STEPS_PER_BAR * 4) === 0;
    return false;
  }

  function buildChart(song, difficultyId) {
    const rules = DIFFICULTIES[difficultyId];
    if (!rules) throw new Error('Bilinmeyen zorluk: ' + difficultyId);

    // İlk ölçüde nota yok: oyuncu geri sayımdan sonra ritmi duyup hazırlanabilsin.
    const playable = song.melody.filter((note) => note.step >= HB.STEPS_PER_BAR);
    const source = rules.fillers ? addFillers(playable) : playable;
    const notes = [];
    let lane = 1;
    let previous = null;

    for (const note of source) {
      if (previous && note.step - previous.step < rules.minGap) continue;
      if (previous) lane = nextLane(lane, note.midi - previous.midi);
      previous = note;

      const time = note.step * song.stepDuration;
      notes.push({ time, lane });
      if (wantsDouble(rules.doubles, note)) {
        notes.push({ time, lane: (lane + 2) % LANES });
      }
    }
    return notes;
  }

  HB.LANES = LANES;
  HB.DIFFICULTIES = DIFFICULTIES;
  HB.buildChart = buildChart;
})((globalThis.HB = globalThis.HB || {}));
