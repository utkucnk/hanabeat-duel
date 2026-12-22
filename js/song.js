/*
 * song.js: Şarkının kendisi, veri olarak.
 *
 * Müzik dosyası yok. Melodi, akorlar ve davullar burada yazılı; audio.js bunları
 * sese, chart.js ise düşen notalara çevirir. İkisi aynı veriden çıktığı için
 * notalar müzikle her zaman uyumludur.
 *
 * Zaman birimi "adım": 1 ölçü = 4 vuruş = 16 adım.
 * Melodi yazımı: "E5:2" = Mi notası, 2 adım sürer. "-:4" = 4 adım sus.
 */
(function (HB) {
  'use strict';

  const STEPS_PER_BEAT = 4;
  const STEPS_PER_BAR = 16;

  const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /** "G#5" gibi bir nota adını MIDI numarasına çevirir (C4 = 60). */
  function noteToMidi(name) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(name);
    if (!m) throw new Error('Geçersiz nota: ' + name);
    const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    return SEMITONES[m[1]] + accidental + (Number(m[3]) + 1) * 12;
  }

  // Her akorun kök sesi (bas çalar) ve üstündeki sesler.
  const CHORDS = {
    F:  { bass: 'F2', notes: ['F3', 'A3', 'C4', 'E4'] },
    G:  { bass: 'G2', notes: ['G3', 'B3', 'D4', 'G4'] },
    Em: { bass: 'E2', notes: ['G3', 'B3', 'D4', 'E4'] },
    E7: { bass: 'E2', notes: ['G#3', 'B3', 'D4', 'E4'] },
    Am: { bass: 'A2', notes: ['G3', 'A3', 'C4', 'E4'] },
    C:  { bass: 'C3', notes: ['G3', 'C4', 'E4', 'G4'] },
    Dm: { bass: 'D2', notes: ['F3', 'A3', 'C4', 'D4'] },
  };

  // Davul desenleri: her karakter bir adım, "x" vur, "o" açık hi-hat, "." sus.
  const BEATS = {
    none:   { kick: '................', snare: '................', hat: '................' },
    soft:   { kick: 'x...............', snare: '........x.......', hat: '....x.......x...' },
    verse:  { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    march:  { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    build:  { kick: 'x...x...x...x...', snare: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.' },
    roll:   { kick: 'x...x...x.......', snare: 'x.x.x.x.xxxx....', hat: '................' },
    chorus: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' },
    fill:   { kick: 'x...x...x...x...', snare: '....x.....x.xxxx', hat: 'x.o.x.o.........' },
    end:    { kick: 'x...............', snare: 'x...............', hat: '................' },
  };

  const CHORUS_MELODY = [
    'C5:2 C5:2 A4:2 C5:4 D5:2 E5:4',
    'D5:3 B4:3 G4:2 B4:2 D5:2 G5:4',
    'G5:3 E5:3 B4:2 E5:4 D5:2 E5:2',
    'C5:6 B4:2 A4:4 -:2 A4:2',
    'C5:2 C5:2 A4:2 C5:4 D5:2 E5:4',
    'G5:3 F5:3 E5:2 D5:4 E5:2 D5:2',
  ];

  const SECTIONS = [
    {
      name: 'intro', lead: 'bell', comp: 'pad',
      chords: ['F', 'G', 'Em', 'Am'],
      beats: ['none', 'none', 'soft', 'soft'],
      melody: [
        'A5:2 C6:2 F5:2 A5:2 C5:4 F5:4',
        'B5:2 D6:2 G5:2 B5:2 D5:4 G5:4',
        'G5:2 B5:2 E5:2 G5:2 B4:4 E5:4',
        'A5:4 E5:4 C5:4 -:4',
      ],
    },
    {
      name: 'verse', lead: 'pluck', comp: 'arp',
      chords: ['C', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G'],
      beats: ['verse', 'verse', 'verse', 'verse', 'verse', 'verse', 'verse', 'fill'],
      melody: [
        'E5:4 D5:2 C5:2 G4:4 -:4',
        'D5:4 C5:2 B4:2 G4:4 -:4',
        'C5:2 B4:2 A4:2 C5:2 E5:4 -:4',
        'D5:2 C5:2 B4:2 G4:2 B4:4 -:4',
        'A4:2 C5:2 F5:4 E5:2 D5:2 C5:4',
        'E5:4 C5:2 G4:2 C5:4 -:4',
        'D5:2 E5:2 F5:2 D5:2 A5:4 G5:2 F5:2',
        'G5:8 D5:4 -:4',
      ],
    },
    {
      name: 'pre', lead: 'pluck', comp: 'rise',
      chords: ['Am', 'Em', 'F', 'G'],
      beats: ['march', 'march', 'build', 'roll'],
      melody: [
        'E5:2 E5:2 -:2 E5:2 D5:2 C5:2 D5:4',
        'B4:2 D5:2 -:2 D5:2 C5:2 B4:2 G4:4',
        'A4:2 C5:2 A4:2 C5:2 D5:2 E5:2 F5:2 E5:2',
        'D5:4 G5:4 B5:4 -:4',
      ],
    },
    {
      name: 'chorus', lead: 'synth', comp: 'stab', crash: true,
      chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'E7', 'Am'],
      beats: ['chorus', 'chorus', 'chorus', 'chorus', 'chorus', 'chorus', 'chorus', 'fill'],
      melody: CHORUS_MELODY.concat([
        'B4:2 E5:2 G#5:2 B5:4 A5:2 G#5:4',
        'A5:8 E5:4 -:4',
      ]),
    },
    {
      name: 'break', lead: 'bell', comp: 'pad',
      chords: ['F', 'G', 'Am', 'E7'],
      beats: ['soft', 'soft', 'soft', 'roll'],
      melody: [
        'A4:6 C5:6 F5:4',
        'G5:6 D5:6 B4:4',
        'C5:6 E5:6 A5:4',
        'G#5:4 B5:4 E5:4 -:4',
      ],
    },
    {
      name: 'chorus', lead: 'synth', comp: 'stab', crash: true,
      chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'E7', 'Am'],
      beats: ['chorus', 'chorus', 'chorus', 'fill', 'chorus', 'chorus', 'chorus', 'fill'],
      melody: CHORUS_MELODY.concat([
        'B4:2 E5:2 G#5:2 B5:4 C6:2 B5:4',
        'A5:4 C6:4 E5:4 A5:4',
      ]),
    },
    {
      name: 'outro', lead: 'synth', comp: 'stab', crash: true,
      chords: ['F', 'G', 'C', 'C'],
      beats: ['chorus', 'fill', 'chorus', 'end'],
      melody: [
        'A5:3 G5:3 F5:2 E5:4 C5:4',
        'D5:3 E5:3 F5:2 G5:4 B5:4',
        'C6:8 G5:4 E5:4',
        'C5:8 -:8',
      ],
    },
  ];

  /** Bir ölçülük melodi yazısını notalara ayırır; ölçü 16 adım değilse hata verir. */
  function parseBar(text, firstStep) {
    const notes = [];
    let pos = 0;
    for (const token of text.trim().split(/\s+/)) {
      const [name, lengthText] = token.split(':');
      const length = Number(lengthText);
      if (!(length > 0)) throw new Error('Geçersiz süre: ' + token);
      if (name !== '-') {
        notes.push({ step: firstStep + pos, length, midi: noteToMidi(name) });
      }
      pos += length;
    }
    if (pos !== STEPS_PER_BAR) {
      throw new Error('Ölçü ' + pos + ' adım, 16 olmalı: "' + text + '"');
    }
    return notes;
  }

  /** Bölümleri uç uca ekleyip çalınmaya hazır tek bir şarkıya dönüştürür. */
  function buildSong({ title, bpm, sections }) {
    const stepDuration = 60 / bpm / STEPS_PER_BEAT;
    const bars = [];
    const melody = [];

    for (const section of sections) {
      const sectionBars = section.melody.length;
      if (section.chords.length !== sectionBars || section.beats.length !== sectionBars) {
        throw new Error('Bölümde ölçü sayıları tutmuyor: ' + section.name);
      }
      for (let i = 0; i < sectionBars; i++) {
        const firstStep = bars.length * STEPS_PER_BAR;
        bars.push({
          firstStep,
          section: section.name,
          indexInSection: i,
          sectionBars,
          comp: section.comp,
          chord: CHORDS[section.chords[i]],
          beat: BEATS[section.beats[i]],
          crash: Boolean(section.crash) && i === 0,
        });
        for (const note of parseBar(section.melody[i], firstStep)) {
          melody.push({ ...note, voice: section.lead, section: section.name });
        }
      }
    }

    const totalSteps = bars.length * STEPS_PER_BAR;
    return {
      title,
      bpm,
      stepDuration,
      beatDuration: 60 / bpm,
      bars,
      melody,
      totalSteps,
      duration: totalSteps * stepDuration,
    };
  }

  HB.noteToMidi = noteToMidi;
  HB.buildSong = buildSong;
  HB.STEPS_PER_BAR = STEPS_PER_BAR;
  HB.song = buildSong({ title: 'Sakura Sinyali', bpm: 132, sections: SECTIONS });
})((globalThis.HB = globalThis.HB || {}));
