/*
 * main.js: Ekranlar arası geçiş, düğmeler, ayarlar ve ana döngü.
 */
(function (HB) {
  'use strict';

  const LEAD_IN = 3; // Şarkıdan önceki hazırlık süresi (sn)
  const STORAGE_KEY = 'hanabeat-duel';
  const RANK_TITLES = { S: 'Muhteşem!', A: 'Harika!', B: 'Çok iyi!', C: 'Fena değil!', D: 'Bir daha dene!' };

  const $ = (id) => document.getElementById(id);
  const formatNumber = (value) => value.toLocaleString('tr-TR');
  const formatPercent = (value) => '%' + (value * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const formatMs = (ms) => (ms > 0 ? '+' : '') + ms + ' ms';

  // --- Kayıt: ayarlar ve rekorlar tarayıcıda saklanır -------------------------------

  function loadSave() {
    const save = { volume: 80, latency: 0, difficulty: 'normal', best: {} };
    try {
      Object.assign(save, JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch { /* Kayıt yoksa ya da bozuksa varsayılanlarla devam et. */ }
    if (!HB.DIFFICULTIES[save.difficulty]) save.difficulty = 'normal';
    return save;
  }

  function writeSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch { /* Gizli sekmede kayıt kapalı olabilir; oyun yine çalışır. */ }
  }

  const save = loadSave();
  const player = new HB.Player(HB.song);
  const scene = new HB.Scene($('scene'));
  const game = new HB.Game($('field'), player);

  let state = 'menu'; // menu, loading, playing, paused, resuming, results
  let resumeTimer = 0;

  function showScreen(name) {
    document.body.dataset.screen = name;
    $('menu').hidden = name !== 'menu';
    $('hud').hidden = name !== 'game';
    $('results').hidden = name !== 'results';
  }

  // --- Menü ve ayarlar --------------------------------------------------------------

  function showBest() {
    const best = save.best[save.difficulty];
    $('best').textContent = best ? `En iyi puanın: ${formatNumber(best.score)} (${best.rank})` : 'Bu zorlukta henüz puanın yok.';
  }

  function applySettings() {
    player.setVolume(save.volume / 100);
    player.userLatency = save.latency / 1000;
    $('volume').value = save.volume;
    $('latency').value = save.latency;
    $('volume-value').textContent = '%' + save.volume;
    $('latency-value').textContent = formatMs(save.latency);
  }

  function openMenu() {
    state = 'menu';
    game.accepting = false;
    player.stop();
    showBest();
    showScreen('menu');
    $('play').focus({ preventScroll: true });
  }

  for (const radio of document.querySelectorAll('input[name="difficulty"]')) {
    radio.checked = radio.value === save.difficulty;
    radio.addEventListener('change', () => {
      save.difficulty = radio.value;
      writeSave();
      showBest();
    });
  }

  for (const key of ['volume', 'latency']) {
    $(key).addEventListener('input', (event) => {
      save[key] = Number(event.target.value);
      applySettings();
      writeSave();
    });
  }
  $('open-settings').addEventListener('click', () => $('settings').showModal());
  $('close-settings').addEventListener('click', () => $('settings').close());

  // --- Oyun akışı ----------------------------------------------------------------------

  async function play() {
    if (state === 'loading') return;
    state = 'loading';
    const button = $('play');
    button.disabled = true;
    button.textContent = 'Müzik hazırlanıyor…';
    try {
      await Promise.all([player.unlock(), player.prepare()]);
    } catch (error) {
      console.error(error);
      player.preparing = null;
      state = 'menu';
      $('best').textContent = 'Müzik hazırlanamadı. Tekrar dene, olmazsa sayfayı yenile.';
      return;
    } finally {
      button.disabled = false;
      button.textContent = 'Oyna';
    }
    game.load(HB.song, save.difficulty);
    player.start(LEAD_IN);
    game.accepting = true;
    state = 'playing';
    showScreen('game');
  }

  async function pause() {
    if (state === 'resuming') {
      clearTimeout(resumeTimer);
      $('resume-count').hidden = true;
    } else if (state === 'playing') {
      game.accepting = false;
      player.pause();
    } else {
      return;
    }
    state = 'paused';
    $('pause').showModal();
  }

  /** Oyuna dönmeden önce ritimde üçten geri sayar. */
  function resume() {
    $('pause').close();
    state = 'resuming';
    const label = $('resume-count');
    const count = (left) => {
      if (left === 0) {
        label.hidden = true;
        player.resume().then(() => {
          state = 'playing';
          game.accepting = true;
        });
        return;
      }
      label.textContent = left;
      label.hidden = false;
      resumeTimer = setTimeout(count, HB.song.beatDuration * 1000, left - 1);
    };
    count(3);
  }

  function finish() {
    state = 'results';
    game.accepting = false;
    const { judge } = game;
    const previous = save.best[save.difficulty];
    const isBest = judge.score > 0 && (!previous || judge.score > previous.score);
    if (isBest) {
      save.best[save.difficulty] = { score: judge.score, rank: judge.rank };
      writeSave();
    }

    $('rank').textContent = judge.rank;
    $('results-title').textContent = judge.fullCombo ? 'Hiç nota kaçırmadın!' : RANK_TITLES[judge.rank];
    $('final-score').textContent = formatNumber(judge.score);
    $('new-best').hidden = !isBest;
    $('count-perfect').textContent = judge.counts.perfect;
    $('count-good').textContent = judge.counts.good;
    $('count-miss').textContent = judge.counts.miss;
    $('max-combo').textContent = judge.maxCombo;
    $('final-accuracy').textContent = formatPercent(judge.accuracy);
    showTiming(judge.typicalDelta);
    showScreen('results');
    $('again').focus({ preventScroll: true });
  }

  /** Oyuncu sürekli aynı yönde sapıyorsa sebep çoğunlukla ses gecikmesidir; düzeltmeyi öner. */
  function showTiming(delta) {
    const ms = delta === null ? 0 : Math.round(delta * 1000);
    $('timing').hidden = Math.abs(ms) < 15;
    $('fix-latency').hidden = false;
    $('fix-latency').dataset.ms = ms;
    $('timing-text').textContent = `Genelde ${Math.abs(ms)} ms ${ms > 0 ? 'geç' : 'erken'} basıyorsun. Sebebi ses gecikmesi olabilir.`;
  }

  $('fix-latency').addEventListener('click', () => {
    const slider = $('latency');
    const target = save.latency + Number($('fix-latency').dataset.ms);
    save.latency = Math.max(Number(slider.min), Math.min(Number(slider.max), target));
    applySettings();
    writeSave();
    $('fix-latency').hidden = true;
    $('timing-text').textContent = `Ses gecikmesi ${formatMs(save.latency)} olarak ayarlandı.`;
  });

  $('play').addEventListener('click', play);
  $('again').addEventListener('click', play);
  $('to-menu').addEventListener('click', openMenu);
  $('pause-button').addEventListener('click', pause);
  $('resume').addEventListener('click', resume);
  $('pause').addEventListener('cancel', (event) => {
    event.preventDefault();
    resume();
  });
  $('restart').addEventListener('click', () => {
    $('pause').close();
    play();
  });
  $('quit').addEventListener('click', () => {
    $('pause').close();
    openMenu();
  });

  addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && (state === 'playing' || state === 'resuming')) {
      event.preventDefault();
      pause();
    } else if (event.code === 'Enter' && state === 'menu' && event.target.matches('body, input[type="radio"]')) {
      play();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });

  // --- Ana döngü ------------------------------------------------------------------------

  const shown = {};
  function setText(id, text) {
    if (shown[id] === text) return;
    shown[id] = text;
    $(id).textContent = text;
  }

  let lastFrame = performance.now();
  function frame(now) {
    const delta = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    const inGame = state === 'playing' || state === 'paused' || state === 'resuming';
    const time = inGame ? player.songTime() : 0;
    const beatPhase = (time / HB.song.beatDuration) % 1;
    scene.beat = state === 'playing' && time > 0 ? Math.max(0, 1 - beatPhase * 2) : 0;
    scene.draw(now / 1000, delta);

    if (inGame) {
      const finished = state === 'playing' && game.update(time);
      game.draw(time, state === 'playing' ? delta : 0);
      setText('score', formatNumber(game.judge.score));
      setText('accuracy', formatPercent(game.judge.accuracy));
      $('progress').style.transform = `scaleX(${Math.max(0, Math.min(1, time / HB.song.duration))})`;
      if (finished) finish();
    }
    requestAnimationFrame(frame);
  }

  function drawSeal() {
    // Japonya'da öğretmenlerin ödeve çizdiği "hanamaru" (aferin çiçeği) gibi bir mühür.
    const points = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = ((i + 1) / 8) * Math.PI * 2;
      const mid = (a + b) / 2;
      if (i === 0) points.push(`M ${Math.cos(a) * 74} ${Math.sin(a) * 74}`);
      points.push(`Q ${Math.cos(mid) * 118} ${Math.sin(mid) * 118} ${Math.cos(b) * 74} ${Math.sin(b) * 74}`);
    }
    $('seal-path').setAttribute('d', points.join(' ') + ' Z');
  }

  drawSeal();
  applySettings();
  showBest();
  showScreen('menu');
  requestAnimationFrame(frame);

  // Canvas yazıları için fontları (Türkçe harfler dahil) önceden iste.
  document.fonts.load('800 32px "M PLUS Rounded 1c"', 'Mükemmel İyi Kaçtı geç Hazır');
  document.fonts.load('400 58px "Mochiy Pop One"', '0123456789');
  // Müziği oyuncu menüdeyken arka planda üret, "Oyna"ya basınca beklemesin.
  setTimeout(() => player.prepare().catch((error) => console.error(error)), 300);

  HB.app = { game, player, scene, get state() { return state; } };
})((globalThis.HB = globalThis.HB || {}));
