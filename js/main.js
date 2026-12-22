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
  const menu = new HB.Menu(scene);
  const game = new HB.Game($('field'), player);

  let state = 'menu'; // menu, loading, playing, paused, results

  function showScreen(name) {
    document.body.dataset.screen = name;
    $('menu').hidden = name !== 'menu';
    $('hud').hidden = name !== 'game';
    $('results').hidden = name !== 'results';
  }

  // --- Menü ve ayarlar --------------------------------------------------------------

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
    menu.showBest(save.best);
    showScreen('menu');
    menu.plaqueOf(save.difficulty).focus({ preventScroll: true });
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

  async function play(difficulty) {
    if (state === 'loading') return;
    state = 'loading';
    const plaque = menu.plaqueOf(difficulty);
    plaque.classList.add('picked');
    // Müzik çoğunlukla hazırdır; not yalnızca beklemek gerekirse görünsün.
    const notice = setTimeout(() => { $('status').textContent = 'Müzik hazırlanıyor…'; }, 120);
    try {
      await Promise.all([player.unlock(), player.prepare()]);
      clearTimeout(notice);
      $('status').textContent = '';
    } catch (error) {
      console.error(error);
      clearTimeout(notice);
      player.preparing = null;
      state = 'menu';
      $('status').textContent = 'Müzik hazırlanamadı. Tekrar dene, olmazsa sayfayı yenile.';
      return;
    } finally {
      plaque.classList.remove('picked');
    }
    $('settings').close(); // Beklerken açılmış olabilir
    save.difficulty = difficulty;
    writeSave();
    game.load(HB.song, difficulty, -LEAD_IN);
    player.playFrom(-LEAD_IN, 0);
    game.accepting = true;
    state = 'playing';
    showScreen('game');
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    game.accepting = false;
    player.pause();
    $('pause').showModal();
  }

  /**
   * Şarkı üç vuruş geriden başlar ve üçten geri sayılır. Sıradaki notalar bu sırada
   * normal hızıyla yaklaştığı için oyuncu ritmi yeniden yakalayabilir.
   */
  async function resume() {
    $('pause').close();
    game.countTo = Math.max(game.countTo, player.songTime());
    await player.resume(game.countTo);
    state = 'playing';
    game.accepting = true;
    if (document.hidden) pause();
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
    stampSeal(judge.rank);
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

  function stampSeal(rank) {
    const canvas = $('seal');
    const size = 150;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = size * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    HB.print.drawSeal(ctx, size / 2, size / 2, size * 0.42, rank);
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

  for (const plaque of menu.plaques) plaque.addEventListener('click', () => play(plaque.dataset.difficulty));
  $('again').addEventListener('click', () => play(save.difficulty));
  $('to-menu').addEventListener('click', openMenu);
  $('pause-button').addEventListener('click', pause);
  $('resume').addEventListener('click', resume);
  $('pause').addEventListener('cancel', (event) => {
    event.preventDefault();
    resume();
  });
  $('restart').addEventListener('click', () => {
    $('pause').close();
    play(save.difficulty);
  });
  $('quit').addEventListener('click', () => {
    $('pause').close();
    openMenu();
  });

  addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && state === 'playing') {
      event.preventDefault();
      pause();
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

    const inGame = state === 'playing' || state === 'paused';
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

  for (const element of document.querySelectorAll('.scroll')) HB.print.hangScroll(element);
  applySettings();
  menu.showBest(save.best);
  showScreen('menu');
  requestAnimationFrame(frame);

  // Canvas yazıları için fontları (Türkçe harfler dahil) önceden iste.
  document.fonts.load('400 32px "Potta One"', 'Mükemmel İyi Kaçtı geç Hazır ol Başla! 0123456789');
  // Müziği oyuncu menüdeyken arka planda üret, tahtaya basınca beklemesin.
  setTimeout(() => player.prepare().catch((error) => console.error(error)), 300);

  HB.app = { game, player, scene, menu, get state() { return state; } };
})((globalThis.HB = globalThis.HB || {}));
