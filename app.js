/* ==========================================
   EL MISTERIO DE ALGUIEN
   Lógica principal del juego
   ========================================== */
(() => {
  'use strict';

  // --------------------------------------------------
  // UTILIDADES
  // --------------------------------------------------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const STORAGE_KEY = 'misterio_alguien_save_v1';

  // Fallbacks de compatibilidad (móviles / modo privado / visores)
  const safeStorage = (() => {
    try {
      const t = '__misterio_test__';
      localStorage.setItem(t, '1');
      localStorage.removeItem(t);
      return localStorage;
    } catch (e) {
      const mem = {};
      return {
        getItem: (k) => Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null,
        setItem: (k, v) => { mem[k] = String(v); },
        removeItem: (k) => { delete mem[k]; }
      };
    }
  })();

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_\-]/g, (ch) => '\\' + ch);
  }

  function normalizeAnswer(str) {
    return (str || '')
      .toString()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // quita acentos
      .replace(/[^a-z0-9\s]/g, ' ')    // deja letras/numeros/espacios
      .replace(/\s+/g, ' ')
      .trim();
  }

  function answersMatch(input, accepted) {
    const n = normalizeAnswer(input);
    const list = Array.isArray(accepted) ? accepted : [accepted];
    return list.some((a) => normalizeAnswer(a) === n);
  }

  function uid() {
    return 'id-' + Math.random().toString(36).slice(2, 10);
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function wait(ms) { return new Promise((res) => setTimeout(res, ms)); }

  function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // --------------------------------------------------
  // DATOS DE NIVELES
  // --------------------------------------------------
  const LEVELS = [
    {
      id: 1,
      name: 'La primera pista',
      label: 'Nivel 1 · Fácil',
      sceneLabel: 'Habitación misteriosa',
      intro: 'Despiertas en una habitación llena de objetos curiosos. Nada parece fuera de lugar... excepto por esa sensación de que alguien dejó pistas para ti. Observa con atención: aquí comienza el misterio.',
      flavor: 'Una habitación silenciosa, iluminada por una luz violeta. Cada objeto parece guardar un secreto. Toca lo que llame tu atención.',
      completionMessage: 'Vaya, parece que tienes talento para resolver misterios...\n\nAunque todavía no sabes quién está detrás de todo esto. 😏',
      completionSub: 'La primera puerta se abrió. Esto apenas empieza.',
      puzzles: [
        {
          id: 'l1p1',
          type: 'Acertijo 1',
          icon: '🕰️',
          name: 'El objeto silencioso',
          riddle: '"Tengo agujas, pero no sé coser. Tengo números, pero no sé contar. ¿Qué soy?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['reloj', 'el reloj', 'un reloj'],
          hint: 'Pista: suele estar en la pared o en la mesa y marca el tiempo.',
          successText: '¡Correcto! Era un reloj. El tiempo también guarda pistas...'
        },
        {
          id: 'l1p2',
          type: 'Acertijo 2',
          icon: '🕳️',
          name: 'Lo que crece al quitar',
          riddle: '"Cuanto más me quitas, más grande me hago. ¿Qué soy?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['agujero', 'un agujero', 'el agujero', 'hoyo', 'un hoyo'],
          hint: 'Pista: si sigues cavando, hay más y más de esto.',
          successText: '¡Exacto! Un agujero. Qué curioso misterio...'
        }
      ],
      hotspots: [
        {
          id: 'l1_key',
          icon: '🗝️',
          label: 'Llave',
          x: 18, y: 72,
          kind: 'item',
          itemName: 'Llave antigua',
          title: '¡Encontraste una llave!',
          text: 'Una llave dorada estaba escondida entre las sombras. Parece importante... pero la puerta aún no se dejará abrir tan fácil.',
          message: 'Has encontrado la llave antigua.'
        },
        {
          id: 'l1_note',
          icon: '📦',
          label: 'Objeto',
          x: 78, y: 68,
          kind: 'item',
          itemName: 'Caja misteriosa',
          title: 'Un objeto extraño',
          text: 'Dentro de una pequeña caja hay una nota en blanco... o eso parece. A veces los misterios también saben hacerse los interesantes.',
          message: 'Has encontrado una caja misteriosa.'
        },
        {
          id: 'l1_joke',
          icon: '🧸',
          label: '¿?',
          x: 50, y: 38,
          kind: 'joke',
          title: 'Una pequeña broma',
          text: 'Mueves el peluche y una voz imaginaria dice: "¡Ey! Yo solo estoy aquí para despistar".\n\nBueno... al menos alguien en esta habitación tiene sentido del humor.',
          message: 'Encontraste una broma inesperada.'
        },
        {
          id: 'l1_secret1',
          icon: '✉️',
          label: 'Sobre',
          x: 84, y: 30,
          kind: 'secret',
          secretId: 's1',
          title: 'Mensaje secreto',
          text: 'Esta llave abre una puerta... pero no todos los misterios tienen cerradura.',
          message: 'Descubriste un mensaje secreto.'
        }
      ],
      requiredHotspots: ['l1_key', 'l1_note'],
      sceneType: 'room'
    },
    {
      id: 2,
      name: 'Las pistas extrañas',
      label: 'Nivel 2 · Medio',
      sceneLabel: 'Habitación de objetos misteriosos',
      intro: 'La siguiente sala es más extraña. Hay mensajes escondidos, objetos fuera de lugar y una sensación curiosa en el aire. Alguien se tomó el tiempo de preparar todo esto.',
      flavor: 'Estanterías, cartas, un reloj detenido y palabras que parecen susurrar desde las paredes. Aquí las pistas son más juguetonas.',
      completionMessage: 'Has descifrado las pistas más extrañas.\n\nQuien haya preparado esto... claramente quería verte sonreír.',
      completionSub: 'La puerta se abre. El último misterio te espera.',
      puzzles: [
        {
          id: 'l2p1',
          type: 'Acertijo 1',
          icon: '🌙',
          name: 'La voz sin boca',
          riddle: '"No tengo boca, pero puedo responderte. No tengo cuerpo, pero puedo seguirte. ¿Qué soy?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['eco', 'el eco', 'un eco'],
          hint: 'Pista: si gritas en una montaña, puede volver a ti.',
          successText: '¡Muy bien! Era el eco. Esta sala sí que responde...'
        },
        {
          id: 'l2p2',
          type: 'Acertijo 2',
          icon: '⏳',
          name: 'Lo inalcanzable',
          riddle: '"Siempre está delante de ti, pero nunca puedes alcanzarlo. ¿Qué es?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['futuro', 'el futuro', 'mañana', 'el manana'],
          hint: 'Pista: llegará, pero cuando llegue ya será presente.',
          successText: '¡Correcto! El futuro. Y este misterio también se acerca.'
        },
        {
          id: 'l2p3',
          type: 'Código secreto',
          icon: '🔤',
          name: 'Letras desordenadas',
          riddle: 'Ordena estas letras para descubrir el mensaje oculto:',
          scramble: ['L', 'A', 'S', 'O', 'N', 'R', 'I', 'S', 'A'],
          scrambleType: 'letters',
          placeholder: 'Escribe la frase...',
          answers: ['la sonrisa', 'lasonrisa', 'sonrisa'],
          hint: 'Pista: son dos palabras. La primera es "LA".',
          successText: 'Hay misterios que no necesitan una gran explicación... a veces basta con encontrar una razón para sonreír. ✨',
          specialSuccess: true
        }
      ],
      hotspots: [
        {
          id: 'l2_secret2',
          icon: '🕯️',
          label: 'Vela',
          x: 16, y: 60,
          kind: 'secret',
          secretId: 's2',
          title: 'Mensaje secreto',
          text: 'Alguien preparó todo esto con más cuidado del que imaginas.',
          message: 'Descubriste un mensaje secreto.'
        },
        {
          id: 'l2_clue',
          icon: '📜',
          label: 'Pista',
          x: 73, y: 42,
          kind: 'clue',
          title: 'Pista escondida',
          text: 'En un papel arrugado se lee:\n\n"Si buscas la respuesta, quizás ya la hayas visto antes... en un espejo, en una foto o en un buen momento."',
          message: 'Encontraste una pista escondida.'
        },
        {
          id: 'l2_joke',
          icon: '🪞',
          label: 'Espejo',
          x: 50, y: 30,
          kind: 'joke',
          title: 'Sorpresa graciosa',
          text: 'Te acercas al espejo esperando una pista profunda...\n\nEl espejo parece decir: "Sí, eres tú. La detective oficial de los misterios sospechosos".',
          message: 'El espejo tenía sentido del humor.'
        }
      ],
      requiredHotspots: [],
      sceneType: 'study'
    },
    {
      id: 3,
      name: 'El último misterio',
      label: 'Nivel 3 · Difícil',
      sceneLabel: 'Lugar mágico bajo las estrellas',
      intro: 'La última puerta conduce a un lugar diferente. El aire es tranquilo, el cielo está lleno de estrellas y todo parece preparado para un final inolvidable. Solo quedan los últimos misterios.',
      flavor: 'Un cielo nocturno, estrellas brillantes y una calma mágica. Estás a punto de descubrir la última respuesta.',
      completionMessage: 'La última puerta se abre...',
      completionSub: 'Hay algo que alguien quería decirte.',
      puzzles: [
        {
          id: 'l3p1',
          type: 'Acertijo 1',
          icon: '💫',
          name: 'Lo que no se guarda en una caja',
          riddle: '"No puedes comprarme, no puedes guardarme en una caja y, aun así, puedo convertir un día normal en uno especial. ¿Qué soy?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['recuerdo', 'un recuerdo', 'el recuerdo', 'recuerdos', 'los recuerdos'],
          hint: 'Pista: vive en la memoria y a veces aparece con una sonrisa.',
          successText: 'Sí... un recuerdo. De esos que se quedan.'
        },
        {
          id: 'l3p2',
          type: 'Acertijo 2',
          icon: '🌟',
          name: 'Lo que llega sin avisar',
          riddle: '"Aparezco sin avisar, no hago ruido, pero puedo cambiar la forma en que ves un día. ¿Qué soy?"',
          placeholder: 'Escribe tu respuesta...',
          answers: ['sorpresa', 'una sorpresa', 'la sorpresa'],
          hint: 'Pista: justo como este juego.',
          successText: 'Exacto. Una sorpresa puede cambiarlo todo.'
        },
        {
          id: 'l3p3',
          type: 'Último código',
          icon: '🔐',
          name: 'Las palabras desordenadas',
          riddle: 'Ordena estas palabras para revelar el mensaje final:',
          scramble: ['BONITO', '/', 'ALGUIEN', '/', 'HACE', '/', 'DÍA', '/', 'UN', '/', 'ESPECIAL'],
          scrambleType: 'words',
          placeholder: 'Escribe la frase completa...',
          answers: [
            'alguien hace un dia especial',
            'alguien hace un día especial'
          ],
          hint: 'Pista: empieza con "ALGUIEN..." y termina con "ESPECIAL".',
          successText: 'La última cerradura cede. La puerta está lista para abrirse...'
        }
      ],
      hotspots: [
        {
          id: 'l3_secret3',
          icon: '⭐',
          label: 'Estrella',
          x: 82, y: 24,
          kind: 'secret',
          secretId: 's3',
          title: 'Mensaje secreto',
          text: 'Hay personas que hacen que hasta una noche normal parezca especial.',
          message: 'Descubriste un mensaje secreto.'
        },
        {
          id: 'l3_clue',
          icon: '🌸',
          label: 'Brillo',
          x: 20, y: 66,
          kind: 'clue',
          title: 'Una pista suave',
          text: 'Entre las estrellas aparece una idea:\n\n"Los mejores misterios no siempre se resuelven con la cabeza. Algunos se sienten."',
          message: 'Encontraste una pista escondida.'
        },
        {
          id: 'l3_joke',
          icon: '☁️',
          label: 'Nube',
          x: 52, y: 52,
          kind: 'joke',
          title: 'Otra pequeña broma',
          text: 'Tocas una nube brillante y escuchas:\n\n"Error 404: misterio no encontrado... ok no, sí está. Sigue buscando".',
          message: 'Las nubes también bromearon.'
        }
      ],
      requiredHotspots: [],
      sceneType: 'stars'
    }
  ];

  // --------------------------------------------------
  // ESTADO
  // --------------------------------------------------
  function defaultState() {
    return {
      version: 1,
      currentLevel: 1,            // 1-3
      maxUnlockedLevel: 1,        // no saltar niveles
      screen: 'start',            // start, intro, game, complete, final
      levels: {
        1: { solved: {}, found: {}, doorUnlocked: false, completed: false },
        2: { solved: {}, found: {}, doorUnlocked: false, completed: false },
        3: { solved: {}, found: {}, doorUnlocked: false, completed: false }
      },
      secretsFound: {},
      musicMuted: false,
      gameCompleted: false,
      lastSaved: null
    };
  }

  let state = loadState();
  let toastTimer = null;
  let audio = null;
  let audioUnlocked = false;
  let finalAnimationRunning = false;

  function loadState() {
    try {
      const raw = safeStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return mergeState(defaultState(), parsed);
    } catch (e) {
      console.warn('No se pudo cargar el progreso, se inicia de nuevo.', e);
      return defaultState();
    }
  }

  function mergeState(base, incoming) {
    // Merge suave para tolerar versiones/campos faltantes
    const out = Array.isArray(base) ? [] : { ...base };
    if (incoming && typeof incoming === 'object') {
      for (const k of Object.keys(incoming)) {
        const bv = base[k];
        const iv = incoming[k];
        if (bv && typeof bv === 'object' && !Array.isArray(bv) && iv && typeof iv === 'object' && !Array.isArray(iv)) {
          out[k] = mergeState(bv, iv);
        } else {
          out[k] = iv;
        }
      }
    }
    // Garantizar estructura de niveles
    for (let i = 1; i <= 3; i++) {
      if (!out.levels[i]) out.levels[i] = { solved: {}, found: {}, doorUnlocked: false, completed: false };
      out.levels[i].solved = out.levels[i].solved || {};
      out.levels[i].found = out.levels[i].found || {};
    }
    out.currentLevel = clamp(Number(out.currentLevel) || 1, 1, 3);
    out.maxUnlockedLevel = clamp(Number(out.maxUnlockedLevel) || 1, 1, 3);
    if (out.maxUnlockedLevel < out.currentLevel) out.currentLevel = out.maxUnlockedLevel;
    return out;
  }

  function saveState() {
    try {
      state.lastSaved = new Date().toISOString();
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('No se pudo guardar el progreso.', e);
    }
  }

  function resetAllProgress() {
    state = defaultState();
    saveState();
  }

  function getLevelData(levelNum) {
    return LEVELS.find((l) => l.id === levelNum);
  }

  function getLevelState(levelNum) {
    return state.levels[levelNum];
  }

  function countSolved(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    return lvl.puzzles.filter((p) => st.solved[p.id]).length;
  }

  function isLevelSolved(levelNum) {
    const lvl = getLevelData(levelNum);
    return countSolved(levelNum) === lvl.puzzles.length;
  }

  function requiredItemsFound(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    return (lvl.requiredHotspots || []).every((id) => st.found[id]);
  }

  function canOpenDoor(levelNum) {
    return isLevelSolved(levelNum) && requiredItemsFound(levelNum);
  }

  function totalProgressPercent() {
    // 3 niveles * (puzzles + puerta abierta) => usamos pasos:
    // por nivel: puzzles resueltos + 1 (puerta/nivel completado)
    let done = 0;
    let total = 0;
    LEVELS.forEach((lvl) => {
      total += lvl.puzzles.length + 1;
      const st = getLevelState(lvl.id);
      done += lvl.puzzles.filter((p) => st.solved[p.id]).length;
      if (st.completed) done += 1;
    });
    return Math.round((done / total) * 100);
  }

  function currentLevelProgressPercent(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    const total = lvl.puzzles.length + 1; // + completar
    let done = lvl.puzzles.filter((p) => st.solved[p.id]).length;
    if (st.completed) done += 1;
    return { done, total, percent: Math.round((done / total) * 100) };
  }

  // --------------------------------------------------
  // AUDIO (WebAudio, sin archivos externos)
  // --------------------------------------------------
  function ensureAudio() {
    if (audio) return audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      audio = { ctx, master, isPlaying: false, nodes: [], timer: null, step: 0 };
      return audio;
    } catch (e) {
      return null;
    }
  }

  function unlockAudio() {
    const a = ensureAudio();
    if (!a) return;
    if (a.ctx.state === 'suspended') {
      a.ctx.resume().catch(() => {});
    }
    audioUnlocked = true;
    if (!state.musicMuted) startMusic();
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function startMusic() {
    const a = ensureAudio();
    if (!a || a.isPlaying || state.musicMuted) return;
    if (a.ctx.state === 'suspended') {
      a.ctx.resume().catch(() => {});
    }
    a.isPlaying = true;
    a.step = 0;
    // Secuencia suave (pentatónica menor/ambient)
    const seq = [
      57, 60, 64, 67, 64, 60, // A3 C4 E4 G4...
      55, 59, 62, 67, 62, 59, // G3...
      53, 57, 60, 65, 60, 57, // F3...
      55, 59, 62, 67, 71, 67  // G3...
    ];
    const bass = [45, 45, 43, 43, 41, 41, 43, 43]; // A2, G2, F2, G2

    const tick = () => {
      if (!a.isPlaying || state.musicMuted) return;
      const now = a.ctx.currentTime;
      const note = seq[a.step % seq.length];
      const bassNote = bass[Math.floor(a.step / 3) % bass.length];

      // Nota principal
      playTone(note, now, 0.55, 0.08, 'sine', 0.09);
      // Brillo suave ocasional
      if (a.step % 4 === 0) playTone(note + 12, now + 0.02, 0.35, 0.03, 'triangle', 0.025);
      // Bajo
      if (a.step % 3 === 0) playTone(bassNote, now, 0.7, 0.05, 'sine', 0.06);

      a.step++;
      a.timer = setTimeout(tick, 650);
    };
    tick();
  }

  function playTone(midi, start, dur, attack, type, vol) {
    const a = ensureAudio();
    if (!a) return;
    const ctx = a.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(a.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function stopMusic() {
    const a = audio;
    if (!a) return;
    a.isPlaying = false;
    if (a.timer) { clearTimeout(a.timer); a.timer = null; }
  }

  function toggleMute() {
    state.musicMuted = !state.musicMuted;
    saveState();
    updateMuteButton();
    if (state.musicMuted) {
      stopMusic();
      showToast('Sonido desactivado.');
    } else {
      showToast('Sonido activado.');
      unlockAudio();
      startMusic();
    }
  }

  function playSfx(kind) {
    const a = ensureAudio();
    if (!a || state.musicMuted) return;
    if (a.ctx.state === 'suspended') { a.ctx.resume().catch(() => {}); }
    const now = a.ctx.currentTime;
    if (kind === 'success') {
      playTone(64, now, 0.18, 0.01, 'sine', 0.09);
      playTone(67, now + 0.08, 0.2, 0.01, 'sine', 0.09);
      playTone(72, now + 0.16, 0.28, 0.01, 'triangle', 0.08);
    } else if (kind === 'error') {
      playTone(52, now, 0.18, 0.01, 'sawtooth', 0.04);
      playTone(49, now + 0.07, 0.22, 0.01, 'sawtooth', 0.035);
    } else if (kind === 'magic') {
      [60,64,67,72,76,79].forEach((n, i) => playTone(n, now + i*0.08, 0.35, 0.01, 'sine', 0.05));
    } else if (kind === 'click') {
      playTone(76, now, 0.08, 0.005, 'triangle', 0.03);
    }
  }

  // --------------------------------------------------
  // UI GENERAL
  // --------------------------------------------------
  const screens = {
    start: $('#screen-start'),
    intro: $('#screen-level-intro'),
    game: $('#screen-game'),
    complete: $('#screen-level-complete'),
    final: $('#screen-final')
  };

  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => {
      if (!el) return;
      el.classList.toggle('active', k === name);
    });
    state.screen = name;
    // HUD visible solo en juego
    $('#hud').classList.toggle('hidden', name !== 'game');
    saveState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showToast(msg, ms = 2200) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  function transitionTo(action) {
    const overlay = $('#transition');
    overlay.classList.add('show');
    setTimeout(async () => {
      try {
        await action();
      } finally {
        setTimeout(() => overlay.classList.remove('show'), 250);
      }
    }, 260);
  }

  function updateMuteButton() {
    const btn = $('#btnMute');
    btn.textContent = state.musicMuted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', state.musicMuted ? 'Activar sonido' : 'Silenciar música');
    btn.title = state.musicMuted ? 'Activar sonido' : 'Silenciar música';
  }

  function updateContinueButton() {
    const btn = $('#btnContinue');
    const hint = $('#continueHint');
    const hasProgress = state.maxUnlockedLevel > 1 || state.gameCompleted || countSolved(1) > 0 || Object.keys(state.levels[1].found).length > 0;
    btn.disabled = !hasProgress;
    if (!hasProgress) {
      hint.textContent = 'Tu progreso se guardará automáticamente en este dispositivo.';
      return;
    }
    if (state.gameCompleted) {
      hint.textContent = 'Ya completaste el misterio. Puedes continuar para ver el final otra vez.';
    } else {
      const p = totalProgressPercent();
      hint.textContent = `Tienes progreso guardado: Nivel ${state.currentLevel} · ${p}% completado.`;
    }
  }

  function updateHUD(levelNum) {
    const lvl = getLevelData(levelNum);
    const prog = currentLevelProgressPercent(levelNum);
    $('#hudLevelName').textContent = `${lvl.label}`;
    $('#progressFill').style.width = prog.percent + '%';
    $('#progressText').textContent = prog.percent + '%';

    const st = getLevelState(levelNum);
    const foundCount = (lvl.requiredHotspots || []).filter((id) => st.found[id]).length;
    const foundTotal = (lvl.requiredHotspots || []).length;
    $('#invCount').textContent = `${foundCount}/${foundTotal}`;
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // --------------------------------------------------
  // RENDER ESCENAS (SVG)
  // --------------------------------------------------
  function sceneSVG(type) {
    const commonDefs = `
      <defs>
        <linearGradient id="floorG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#2a1652"/>
          <stop offset="100%" stop-color="#120824"/>
        </linearGradient>
        <linearGradient id="wallG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#3a2068"/>
          <stop offset="100%" stop-color="#1a0d35"/>
        </linearGradient>
        <filter id="softGlow"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="strongGlow"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>`;

    if (type === 'room') {
      return `
      <svg viewBox="0 0 1000 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Habitación misteriosa">
        ${commonDefs}
        <rect width="1000" height="420" fill="#1a0d35"/>
        <!-- pared -->
        <rect x="0" y="0" width="1000" height="290" fill="url(#wallG)"/>
        <!-- piso -->
        <path d="M0 290 L1000 290 L1000 420 L0 420 Z" fill="url(#floorG)"/>
        <path d="M0 290 L180 240 L820 240 L1000 290" fill="none" stroke="rgba(255,214,234,0.15)" stroke-width="2"/>
        <!-- ventana luna -->
        <g transform="translate(740 60)">
          <path d="M0 0 L120 0 L120 150 Q60 185 0 150 Z" fill="#120a2a" stroke="#9a7bc0" stroke-width="3"/>
          <path d="M60 0 L60 165 M0 75 L120 75" stroke="#9a7bc0" stroke-width="2" opacity="0.8"/>
          <circle cx="78" cy="52" r="22" fill="#ffeeb0" filter="url(#softGlow)" opacity="0.9"/>
          <circle cx="88" cy="45" r="18" fill="#120a2a"/>
          <g fill="#ffe9a8" filter="url(#softGlow)">
            <circle cx="20" cy="25" r="2"/><circle cx="42" cy="110" r="1.8"/><circle cx="100" cy="120" r="2.2"/>
          </g>
        </g>
        <!-- estantería -->
        <g transform="translate(90 120)">
          <rect x="0" y="0" width="170" height="170" rx="4" fill="#2f1a56" stroke="#8d6ab8" stroke-width="2"/>
          <line x1="0" y1="55" x2="170" y2="55" stroke="#8d6ab8" stroke-width="2"/>
          <line x1="0" y1="110" x2="170" y2="110" stroke="#8d6ab8" stroke-width="2"/>
          <!-- libros -->
          <rect x="12" y="18" width="18" height="35" rx="2" fill="#b06adf"/>
          <rect x="32" y="22" width="16" height="31" rx="2" fill="#ff9ecf"/>
          <rect x="50" y="15" width="20" height="38" rx="2" fill="#6a8dff"/>
          <rect x="74" y="24" width="14" height="29" rx="2" fill="#ffd28f"/>
          <rect x="110" y="20" width="22" height="33" rx="2" fill="#8f5bd6"/>
          <!-- objetos estante 2 -->
          <path d="M35 110 L20 110 L28 78 Z" fill="#7fd0ff" opacity="0.8"/>
          <ellipse cx="75" cy="102" rx="16" ry="8" fill="#2a1248" stroke="#c9a0ff"/>
          <rect x="120" y="82" width="28" height="28" rx="4" fill="#3a1e5a" stroke="#f0b7dd"/>
          <circle cx="134" cy="96" r="3" fill="#f0b7dd"/>
          <!-- estante 3 -->
          <rect x="20" y="132" width="35" height="20" rx="3" fill="#4a2a70"/>
          <circle cx="100" cy="145" r="12" fill="#ffcf8a" opacity="0.85"/>
        </g>
        <!-- mesa -->
        <g transform="translate(360 250)">
          <ellipse cx="140" cy="60" rx="190" ry="38" fill="#1a0d2f" opacity="0.6"/>
          <rect x="0" y="10" width="280" height="26" rx="6" fill="#4a2d6f" stroke="#9a7bc0" stroke-width="2"/>
          <rect x="30" y="36" width="18" height="70" rx="4" fill="#3a205a"/>
          <rect x="232" y="36" width="18" height="70" rx="4" fill="#3a205a"/>
          <!-- reloj sobre mesa -->
          <circle cx="85" cy="5" r="26" fill="#2a164d" stroke="#ffdca0" stroke-width="3"/>
          <circle cx="85" cy="5" r="2.5" fill="#ffdca0"/>
          <line x1="85" y1="5" x2="85" y2="-12" stroke="#ffdca0" stroke-width="2"/>
          <line x1="85" y1="5" x2="98" y2="8" stroke="#ffb7d9" stroke-width="2"/>
          <text x="85" y="-14" text-anchor="middle" font-size="8" fill="#ffdca0" font-family="Georgia">12</text>
          <text x="104" y="8" text-anchor="middle" font-size="8" fill="#ffdca0" font-family="Georgia">3</text>
          <text x="85" y="24" text-anchor="middle" font-size="8" fill="#ffdca0" font-family="Georgia">6</text>
          <text x="66" y="8" text-anchor="middle" font-size="8" fill="#ffdca0" font-family="Georgia">9</text>
          <!-- caja/objeto -->
          <g transform="translate(175 -10)">
            <rect x="0" y="0" width="54" height="34" rx="5" fill="#6a3fa0" stroke="#f0b7dd" stroke-width="2"/>
            <rect x="0" y="0" width="54" height="12" rx="5" fill="#8554bf"/>
            <circle cx="27" cy="20" r="4" fill="#ffdca0"/>
          </g>
        </g>
        <!-- peluche misterioso (broma) -->
        <g transform="translate(470 170)">
          <ellipse cx="30" cy="52" rx="28" ry="18" fill="#3a205f" opacity="0.4"/>
          <circle cx="30" cy="28" r="22" fill="#7a4bb0" stroke="#cfa0ff" stroke-width="2"/>
          <circle cx="14" cy="10" r="7" fill="#7a4bb0" stroke="#cfa0ff" stroke-width="2"/>
          <circle cx="46" cy="10" r="7" fill="#7a4bb0" stroke="#cfa0ff" stroke-width="2"/>
          <circle cx="23" cy="25" r="3" fill="#fff"/><circle cx="37" cy="25" r="3" fill="#fff"/>
          <circle cx="24" cy="26" r="1.5" fill="#2a1240"/><circle cx="38" cy="26" r="1.5" fill="#2a1240"/>
          <ellipse cx="30" cy="34" rx="4" ry="3" fill="#ffb7d9"/>
          <path d="M24 38 Q30 43 36 38" fill="none" stroke="#ffd6ea" stroke-width="1.5"/>
        </g>
        <!-- alfombra -->
        <ellipse cx="500" cy="365" rx="210" ry="32" fill="none" stroke="rgba(255, 182, 230, 0.25)" stroke-width="2"/>
        <ellipse cx="500" cy="365" rx="170" ry="22" fill="none" stroke="rgba(255, 182, 230, 0.12)" stroke-width="1.5"/>
        <!-- brillo de llave en piso -->
        <g transform="translate(170 330)" filter="url(#softGlow)">
          <path d="M0 10 L18 10 L18 6 L24 6 L24 14 L30 14 L30 10 L40 10 A8 8 0 1 0 40 10" fill="none" stroke="#ffe39a" stroke-width="2.5"/>
          <circle cx="48" cy="10" r="7" fill="none" stroke="#ffe39a" stroke-width="2.5"/>
        </g>
        <!-- partículas -->
        <g fill="#ffe9a8" filter="url(#softGlow)">
          <circle cx="300" cy="80" r="2" opacity="0.9"><animate attributeName="opacity" values="0.3;1;0.3" dur="3s" repeatCount="indefinite"/></circle>
          <circle cx="560" cy="60" r="1.8" opacity="0.7"><animate attributeName="opacity" values="0.2;0.9;0.2" dur="4s" repeatCount="indefinite"/></circle>
          <circle cx="640" cy="140" r="2.2" opacity="0.8"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.8s" repeatCount="indefinite"/></circle>
          <circle cx="430" cy="120" r="1.5" opacity="0.6"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="3.6s" repeatCount="indefinite"/></circle>
        </g>
      </svg>`;
    }

    if (type === 'study') {
      return `
      <svg viewBox="0 0 1000 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sala de objetos misteriosos">
        ${commonDefs}
        <rect width="1000" height="420" fill="#160b2d"/>
        <rect x="0" y="0" width="1000" height="290" fill="url(#wallG)"/>
        <path d="M0 290 L1000 290 L1000 420 L0 420 Z" fill="url(#floorG)"/>
        <!-- cortinas -->
        <path d="M0 0 C60 0, 70 120, 110 290 L0 290 Z" fill="#3a1858" opacity="0.8"/>
        <path d="M1000 0 C940 0, 930 120, 890 290 L1000 290 Z" fill="#3a1858" opacity="0.8"/>
        <!-- espejo -->
        <g transform="translate(430 55)">
          <ellipse cx="70" cy="95" rx="72" ry="95" fill="#251244" stroke="#d4a8ff" stroke-width="4"/>
          <ellipse cx="70" cy="95" rx="58" ry="80" fill="#1a2448" stroke="#9fd0ff" stroke-width="2" opacity="0.9"/>
          <ellipse cx="52" cy="70" rx="12" ry="28" fill="rgba(255,255,255,0.12)"/>
          <ellipse cx="88" cy="125" rx="8" ry="16" fill="rgba(255,255,255,0.08)"/>
        </g>
        <!-- mesa con cartas -->
        <g transform="translate(620 250)">
          <ellipse cx="120" cy="60" rx="160" ry="34" fill="#1a0d2f" opacity="0.6"/>
          <rect x="0" y="10" width="240" height="24" rx="6" fill="#4a2d6f" stroke="#9a7bc0" stroke-width="2"/>
          <rect x="28" y="34" width="16" height="68" rx="4" fill="#3a205a"/>
          <rect x="196" y="34" width="16" height="68" rx="4" fill="#3a205a"/>
          <!-- carta -->
          <g transform="translate(70 -15) rotate(-8)">
            <rect width="46" height="64" rx="4" fill="#f6eefc" stroke="#d7b7ff"/>
            <text x="23" y="38" text-anchor="middle" font-size="22" fill="#7a3fc4" font-family="Georgia">?</text>
          </g>
          <g transform="translate(110 -20) rotate(10)">
            <rect width="46" height="64" rx="4" fill="#f6eefc" stroke="#d7b7ff"/>
            <path d="M23 42 C15 34, 8 28, 15 22 C19 18, 23 22, 23 22 C23 22, 27 18, 31 22 C38 28, 31 34, 23 42 Z" fill="#ff8fbe"/>
          </g>
        </g>
        <!-- estante izquierdo -->
        <g transform="translate(70 110)">
          <rect x="0" y="0" width="190" height="180" rx="4" fill="#2f1a56" stroke="#8d6ab8" stroke-width="2"/>
          <line x1="0" y1="60" x2="190" y2="60" stroke="#8d6ab8" stroke-width="2"/>
          <line x1="0" y1="120" x2="190" y2="120" stroke="#8d6ab8" stroke-width="2"/>
          <rect x="15" y="20" width="18" height="38" rx="2" fill="#ff9ecf"/>
          <rect x="36" y="24" width="15" height="34" rx="2" fill="#7ab0ff"/>
          <rect x="54" y="16" width="20" height="42" rx="2" fill="#b07dff"/>
          <rect x="80" y="26" width="14" height="32" rx="2" fill="#ffd28f"/>
          <!-- vela -->
          <g transform="translate(140 10)">
            <rect x="0" y="20" width="18" height="30" rx="3" fill="#f2e6ff"/>
            <ellipse cx="9" cy="20" rx="9" ry="4" fill="#fff3ff"/>
            <path d="M9 2 C15 10, 14 16, 9 20 C4 16, 3 10, 9 2 Z" fill="#ffd37a" filter="url(#softGlow)"/>
            <path d="M9 7 C12 11, 11 14, 9 16 C7 14, 6 11, 9 7 Z" fill="#fff0a8"/>
          </g>
          <!-- frasco y pergamino -->
          <ellipse cx="45" cy="102" rx="18" ry="10" fill="#2a1248" stroke="#b088e0"/>
          <path d="M35 102 L35 80 Q45 74 55 80 L55 102" fill="#6fcfff" opacity="0.25" stroke="#b088e0"/>
          <rect x="110" y="84" width="58" height="24" rx="10" fill="#ead7a8"/>
          <line x1="118" y1="92" x2="158" y2="92" stroke="#b08a5a" stroke-width="1.5"/>
          <line x1="118" y1="99" x2="150" y2="99" stroke="#b08a5a" stroke-width="1.5"/>
          <!-- globo -->
          <circle cx="60" cy="150" r="16" fill="#6aa8ff" opacity="0.35" stroke="#9fd0ff"/>
          <path d="M60 166 L60 175" stroke="#d4b0ff"/>
          <rect x="52" y="175" width="16" height="6" rx="2" fill="#8d6ab8"/>
        </g>
        <!-- notas flotantes -->
        <g font-family="Georgia,serif" fill="#f3dcff" filter="url(#softGlow)">
          <text x="300" y="90" font-size="20" opacity="0.7">?</text>
          <text x="640" y="110" font-size="18" opacity="0.5">✦</text>
          <text x="830" y="170" font-size="22" opacity="0.6">?</text>
        </g>
        <g fill="#ffe9a8" filter="url(#softGlow)">
          <circle cx="260" cy="70" r="2" opacity="0.8"><animate attributeName="opacity" values="0.3;1;0.3" dur="3.2s" repeatCount="indefinite"/></circle>
          <circle cx="760" cy="90" r="1.8" opacity="0.7"><animate attributeName="opacity" values="0.2;0.9;0.2" dur="4.2s" repeatCount="indefinite"/></circle>
          <circle cx="540" cy="35" r="2.2" opacity="0.8"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.6s" repeatCount="indefinite"/></circle>
        </g>
      </svg>`;
    }

    // stars (level 3)
    return `
    <svg viewBox="0 0 1000 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cielo mágico estrellado">
      <defs>
        <linearGradient id="skyG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#0b0822"/>
          <stop offset="45%" stop-color="#24104a"/>
          <stop offset="100%" stop-color="#120826"/>
        </linearGradient>
        <linearGradient id="hillG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#2a1455"/>
          <stop offset="100%" stop-color="#120724"/>
        </linearGradient>
        <filter id="softGlow"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="strongGlow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="1000" height="420" fill="url(#skyG)"/>
      <!-- estrellas -->
      <g fill="#fff4c2">
        <g filter="url(#softGlow)">
          <circle cx="80" cy="60" r="2.5"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.8s" repeatCount="indefinite"/></circle>
          <circle cx="180" cy="120" r="1.8"><animate attributeName="opacity" values="0.3;1;0.3" dur="3.4s" repeatCount="indefinite"/></circle>
          <circle cx="280" cy="50" r="2.2"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.2s" repeatCount="indefinite"/></circle>
          <circle cx="420" cy="90" r="1.6"><animate attributeName="opacity" values="0.2;0.9;0.2" dur="4s" repeatCount="indefinite"/></circle>
          <circle cx="560" cy="55" r="2.8"><animate attributeName="opacity" values="0.5;1;0.5" dur="3s" repeatCount="indefinite"/></circle>
          <circle cx="700" cy="110" r="1.9"><animate attributeName="opacity" values="0.3;0.9;0.3" dur="3.7s" repeatCount="indefinite"/></circle>
          <circle cx="820" cy="60" r="2.4"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.6s" repeatCount="indefinite"/></circle>
          <circle cx="920" cy="130" r="1.7"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="4.2s" repeatCount="indefinite"/></circle>
          <circle cx="640" cy="160" r="1.5"><animate attributeName="opacity" values="0.2;0.9;0.2" dur="3.1s" repeatCount="indefinite"/></circle>
          <circle cx="350" cy="170" r="1.4"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="3.9s" repeatCount="indefinite"/></circle>
        </g>
        <!-- estrellas grandes -->
        <g transform="translate(500 95)" filter="url(#strongGlow)">
          <polygon points="0,-18 5,-5 18,-5 7,3 11,16 0,8 -11,16 -7,3 -18,-5 -5,-5" fill="#ffeaa8">
            <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="10 0 0" dur="4s" repeatCount="indefinite" alternate="add"/>
          </polygon>
        </g>
        <g transform="translate(150 170) scale(0.6)" filter="url(#softGlow)">
          <polygon points="0,-18 5,-5 18,-5 7,3 11,16 0,8 -11,16 -7,3 -18,-5 -5,-5" fill="#ffdff3"/>
        </g>
        <g transform="translate(860 180) scale(0.7)" filter="url(#softGlow)">
          <polygon points="0,-18 5,-5 18,-5 7,3 11,16 0,8 -11,16 -7,3 -18,-5 -5,-5" fill="#ffeaa8"/>
        </g>
      </g>
      <!-- luna -->
      <g transform="translate(760 110)" filter="url(#softGlow)">
        <circle cx="0" cy="0" r="46" fill="#fff0b8" opacity="0.95"/>
        <circle cx="16" cy="-10" r="38" fill="#27124e"/>
      </g>
      <!-- nubes/sombras mágicas -->
      <path d="M0 270 C120 240, 220 300, 340 270 C460 240, 560 300, 680 265 C790 235, 900 260, 1000 245 L1000 420 L0 420 Z" fill="#231044" opacity="0.85"/>
      <path d="M0 330 C150 300, 260 350, 420 320 C560 290, 700 350, 860 315 C930 300, 970 305, 1000 300 L1000 420 L0 420 Z" fill="url(#hillG)"/>
      <!-- camino brillante -->
      <path d="M430 420 C450 360, 470 330, 500 290 C530 250, 560 230, 560 210" fill="none" stroke="rgba(255, 214, 234, 0.25)" stroke-width="3" stroke-dasharray="6 10"/>
      <!-- puerta magica a lo lejos -->
      <g transform="translate(500 165)">
        <path d="M-55 120 L-55 40 Q-55 -20 0 -20 Q55 -20 55 40 L55 120 Z" fill="#2a1248" stroke="#d8b0ff" stroke-width="3"/>
        <path d="M-45 120 L-45 42 Q-45 -8 0 -8 Q45 -8 45 42 L45 120 Z" fill="#140826" stroke="#f0cfff" stroke-width="1.5"/>
        <path d="M-35 120 L-35 45 Q-35 2 0 2 Q35 2 35 45 L35 120 Z" fill="url(#skyG)" opacity="0.9"/>
        <g filter="url(#softGlow)">
          <circle cx="0" cy="45" r="16" fill="#ffd6f0" opacity="0.2"/>
          <circle cx="0" cy="45" r="7" fill="#ffe8f6" opacity="0.55"/>
        </g>
      </g>
      <!-- colinas delanteras -->
      <path d="M0 420 L0 360 C80 340, 140 380, 220 355 C300 330, 360 365, 450 350 C520 340, 560 360, 620 345 C720 320, 820 360, 920 340 L1000 355 L1000 420 Z" fill="#180a30"/>
      <!-- flor/brillo -->
      <g transform="translate(200 340)" filter="url(#softGlow)">
        <circle cx="0" cy="0" r="5" fill="#ffd6ea"/>
        <circle cx="-8" cy="-4" r="4" fill="#ffb3d9" opacity="0.8"/>
        <circle cx="8" cy="-4" r="4" fill="#ffb3d9" opacity="0.8"/>
        <circle cx="0" cy="-10" r="4" fill="#ffb3d9" opacity="0.8"/>
        <circle cx="0" cy="8" r="4" fill="#ffb3d9" opacity="0.8"/>
        <line x1="0" y1="8" x2="0" y2="35" stroke="#a4dfb4" stroke-width="2"/>
      </g>
      <!-- pequeñas partículas -->
      <g fill="#ffe9a8" filter="url(#softGlow)">
        <circle cx="120" cy="260" r="1.8"><animate attributeName="opacity" values="0.2;1;0.2" dur="3s" repeatCount="indefinite"/></circle>
        <circle cx="900" cy="240" r="1.6"><animate attributeName="opacity" values="0.2;0.9;0.2" dur="3.5s" repeatCount="indefinite"/></circle>
        <circle cx="480" cy="190" r="1.4"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="2.7s" repeatCount="indefinite"/></circle>
      </g>
    </svg>`;
  }

  // --------------------------------------------------
  // RENDERIZADO
  // --------------------------------------------------
  function renderLevelIntro(levelNum) {
    const lvl = getLevelData(levelNum);
    $('#introEyebrow').textContent = lvl.label;
    $('#introTitle').textContent = lvl.name;
    $('#introDesc').textContent = lvl.intro;
    $('#btnEnterLevel').onclick = () => {
      unlockAudio();
      playSfx('click');
      transitionTo(async () => {
        state.currentLevel = levelNum;
        state.screen = 'game';
        saveState();
        renderLevel(levelNum);
        showScreen('game');
      });
    };
  }

  function renderLevel(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);

    $('#roomLabel').textContent = lvl.sceneLabel;
    $('#roomTitle').textContent = `Nivel ${lvl.id}: ${lvl.name}`;
    $('#roomFlavor').textContent = lvl.flavor;

    // Escena
    $('#sceneArt').innerHTML = sceneSVG(lvl.sceneType) + `<div class="scene-caption">Toca los objetos brillantes para investigar</div>`;
    renderHotspots(levelNum);
    renderPuzzles(levelNum);
    updateDoorUI(levelNum);
    updateHUD(levelNum);

    // Si ya estaba completado (por recarga en estado raro), mantener coherencia
    saveState();
  }

  function renderHotspots(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    const container = $('#sceneHotspots');
    container.innerHTML = '';

    lvl.hotspots.forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotspot' + (h.kind === 'secret' ? ' secret-hint' : '') + (st.found[h.id] ? ' found' : ' pulse');
      btn.style.left = h.x + '%';
      btn.style.top = h.y + '%';
      btn.dataset.hotspotId = h.id;
      btn.setAttribute('aria-label', h.label || 'Objeto misterioso');
      btn.innerHTML = `<span class="hs-icon">${h.icon}</span><span class="hs-label">${escapeHtml(h.label || '')}</span>`;
      btn.addEventListener('click', () => handleHotspotClick(levelNum, h.id));
      container.appendChild(btn);
    });
  }

  function renderPuzzles(levelNum) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    const container = $('#puzzlesContainer');
    container.innerHTML = '';

    lvl.puzzles.forEach((p) => {
      const solved = !!st.solved[p.id];
      const card = document.createElement('article');
      card.className = 'puzzle-card' + (solved ? ' solved' : '');
      card.id = `puzzle-${p.id}`;

      let scrambleHtml = '';
      if (p.scramble && p.scramble.length) {
        const tileClass = p.scrambleType === 'words' ? 'word-tile' : 'letter-tile';
        scrambleHtml = `<div class="puzzle-scramble" aria-label="Piezas desordenadas">${p.scramble.map((s) => `<span class="${tileClass}">${escapeHtml(s)}</span>`).join('')}</div>`;
      }

      card.innerHTML = `
        <div class="puzzle-top">
          <div class="puzzle-icon" aria-hidden="true">${p.icon || '❓'}</div>
          <div class="puzzle-meta">
            <p class="puzzle-type">${escapeHtml(p.type)}</p>
            <h4 class="puzzle-name">${escapeHtml(p.name)}</h4>
          </div>
        </div>
        <p class="puzzle-riddle">${escapeHtml(p.riddle)}</p>
        ${scrambleHtml}
        <div class="puzzle-input-row">
          <input
            type="text"
            class="puzzle-input"
            id="input-${p.id}"
            placeholder="${escapeHtml(p.placeholder || 'Tu respuesta...')}"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            ${solved ? 'disabled' : ''}
            value="${solved ? escapeHtml(getSolvedDisplayAnswer(p)) : ''}"
            aria-label="Respuesta para ${escapeHtml(p.name)}"
          />
          <button type="button" class="btn-check" id="check-${p.id}" ${solved ? 'disabled' : ''}>
            ${solved ? 'Listo' : 'Comprobar'}
          </button>
        </div>
        <div class="puzzle-actions">
          <button type="button" class="btn-hint" id="hint-${p.id}" ${solved ? 'style="display:none"' : ''}>Necesito una pista</button>
        </div>
        <p class="puzzle-feedback ${solved ? 'success' : ''}" id="feedback-${p.id}" aria-live="polite">
          ${solved ? escapeHtml(p.successText) : ''}
        </p>
      `;

      container.appendChild(card);

      // Eventos
      const input = card.querySelector(`#input-${cssEscape(p.id)}`);
      const checkBtn = card.querySelector(`#check-${cssEscape(p.id)}`);
      const hintBtn = card.querySelector(`#hint-${cssEscape(p.id)}`);

      if (!solved) {
        checkBtn.addEventListener('click', () => submitPuzzle(levelNum, p.id));
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitPuzzle(levelNum, p.id);
          }
        });
        hintBtn.addEventListener('click', () => {
          const fb = $(`#feedback-${p.id}`);
          fb.className = 'puzzle-feedback hint';
          fb.textContent = p.hint || 'Observa bien... la pista está en el acertijo.';
          playSfx('click');
        });
      }
    });
  }

  function getSolvedDisplayAnswer(puzzle) {
    // Mostrar una respuesta canónica bonita
    const a = Array.isArray(puzzle.answers) ? puzzle.answers[0] : puzzle.answers;
    // Capitalizar de forma simple
    return (a || '').toUpperCase();
  }

  // --------------------------------------------------
  // INTERACCIONES
  // --------------------------------------------------
  function handleHotspotClick(levelNum, hotspotId) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    const h = lvl.hotspots.find((x) => x.id === hotspotId);
    if (!h) return;

    unlockAudio();
    playSfx('click');

    const wasFound = !!st.found[hotspotId];
    st.found[hotspotId] = true;
    if (h.secretId) state.secretsFound[h.secretId] = true;
    saveState();

    // Actualizar visual del hotspot
    const btn = $(`.hotspot[data-hotspot-id="${cssEscape(hotspotId)}"]`);
    if (btn) {
      btn.classList.add('found');
      btn.classList.remove('pulse');
    }

    // Mostrar descubrimiento
    $('#discoveryIcon').textContent = h.icon || '✨';
    $('#discoveryTitle').textContent = h.title || 'Has encontrado algo';
    $('#discoveryText').textContent = h.text || '';
    openModal('#modalDiscovery');

    if (!wasFound) {
      showToast(h.message || 'Has encontrado algo.');
      // Actualizar HUD (objetos)
      updateHUD(levelNum);
      updateDoorUI(levelNum);
    }
  }

  function submitPuzzle(levelNum, puzzleId) {
    const lvl = getLevelData(levelNum);
    const st = getLevelState(levelNum);
    const puzzle = lvl.puzzles.find((p) => p.id === puzzleId);
    if (!puzzle || st.solved[puzzleId]) return;

    const input = $(`#input-${cssEscape(puzzleId)}`);
    const feedback = $(`#feedback-${cssEscape(puzzleId)}`);
    const card = $(`#puzzle-${cssEscape(puzzleId)}`);
    const checkBtn = $(`#check-${cssEscape(puzzleId)}`);
    const hintBtn = $(`#hint-${cssEscape(puzzleId)}`);
    const value = (input.value || '').trim();

    if (!value) {
      feedback.className = 'puzzle-feedback error';
      feedback.textContent = 'Escribe una respuesta primero.';
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      playSfx('error');
      return;
    }

    if (answersMatch(value, puzzle.answers)) {
      // Correcto
      st.solved[puzzleId] = true;
      saveState();

      input.value = getSolvedDisplayAnswer(puzzle);
      input.disabled = true;
      checkBtn.disabled = true;
      checkBtn.textContent = 'Listo';
      if (hintBtn) hintBtn.style.display = 'none';
      feedback.className = 'puzzle-feedback success';
      feedback.textContent = puzzle.successText;
      card.classList.add('solved');
      card.classList.remove('shake');
      card.classList.add('success-pop');
      playSfx('success');

      // Pequeño destello/celebración local
      spawnBurst(card);

      // Si es el puzzle especial de "LA SONRISA", mostrar también como descubrimiento bonito
      if (puzzle.specialSuccess) {
        setTimeout(() => {
          $('#discoveryIcon').textContent = '✨';
          $('#discoveryTitle').textContent = 'Mensaje desbloqueado';
          $('#discoveryText').textContent = puzzle.successText;
          openModal('#modalDiscovery');
        }, 450);
      }

      updateHUD(levelNum);
      updateDoorUI(levelNum);
      maybeCelebrateLevelReady(levelNum);
    } else {
      // Incorrecto
      feedback.className = 'puzzle-feedback error';
      feedback.textContent = pickWrongMessage();
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      playSfx('error');
    }
  }

  function pickWrongMessage() {
    const msgs = [
      'Mmm... no parece ser eso. Intenta otra vez.',
      'Esa no es la respuesta. Observa bien la pista.',
      'Casi, pero no. Prueba de nuevo.',
      'El misterio sigue cerrado. Piensa un poco más.',
      'Respuesta incorrecta. ¡Tú puedes!'
    ];
    return msgs[Math.floor(Math.random() * msgs.length)];
  }

  function maybeCelebrateLevelReady(levelNum) {
    if (canOpenDoor(levelNum)) {
      const st = getLevelState(levelNum);
      if (!st._readyNotified) {
        st._readyNotified = true;
        saveState();
        showToast('¡La puerta ya puede abrirse!', 2600);
        playSfx('magic');
      }
    }
  }

  function spawnBurst(container) {
    const rect = container.getBoundingClientRect();
    // burst in-page using fixed-position particles
    const colors = ['#ffd6ea', '#ffe39a', '#caa6ff', '#ffffff', '#ff9fd0'];
    const count = 14;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.textContent = i % 3 === 0 ? '✦' : '•';
      p.style.position = 'fixed';
      p.style.left = (rect.left + rect.width / 2) + 'px';
      p.style.top = (rect.top + 30) + 'px';
      p.style.color = colors[i % colors.length];
      p.style.fontSize = (10 + Math.random() * 10) + 'px';
      p.style.pointerEvents = 'none';
      p.style.zIndex = '999';
      p.style.transition = 'transform 900ms ease-out, opacity 900ms ease-out';
      p.style.opacity = '1';
      document.body.appendChild(p);
      const dx = (Math.random() - 0.5) * 160;
      const dy = -40 - Math.random() * 120;
      requestAnimationFrame(() => {
        p.style.transform = `translate(${dx}px, ${dy}px) scale(${0.6 + Math.random()})`;
        p.style.opacity = '0';
      });
      setTimeout(() => p.remove(), 950);
    }
  }

  function updateDoorUI(levelNum) {
    const st = getLevelState(levelNum);
    const doorFrame = $('#doorFrame') || $('.door-frame');
    const doorLock = $('#doorLock');
    const doorStatus = $('#doorStatus');
    const btn = $('#btnOpenDoor');
    const ready = canOpenDoor(levelNum);
    const solvedCount = countSolved(levelNum);
    const lvl = getLevelData(levelNum);
    const totalPuzzles = lvl.puzzles.length;
    const missingItems = (lvl.requiredHotspots || []).filter((id) => !st.found[id]);

    if (st.completed) {
      doorFrame.classList.add('unlocked', 'open');
      doorLock.textContent = '🔓';
      doorStatus.textContent = 'La puerta está abierta.';
      btn.disabled = true;
      btn.textContent = 'Puerta abierta';
      return;
    }

    if (ready) {
      doorFrame.classList.add('unlocked');
      doorFrame.classList.remove('open');
      doorLock.textContent = '🔓';
      doorStatus.textContent = '¡Todo está listo! La puerta ha sido desbloqueada.';
      btn.disabled = false;
      btn.textContent = 'Abrir la puerta';
    } else {
      doorFrame.classList.remove('unlocked', 'open');
      doorLock.textContent = '🔒';
      btn.disabled = true;
      btn.textContent = 'Abrir la puerta';
      const parts = [];
      parts.push(`Acertijos: ${solvedCount}/${totalPuzzles}.`);
      if (missingItems.length > 0) {
        parts.push(`Te falta encontrar ${missingItems.length === 1 ? 'un objeto importante' : 'objetos importantes'} en la sala.`);
      } else if ((lvl.requiredHotspots || []).length > 0) {
        parts.push('Objetos encontrados.');
      }
      parts.push('La puerta sigue cerrada.');
      doorStatus.textContent = parts.join(' ');
    }
  }

  async function handleOpenDoor() {
    const levelNum = state.currentLevel;
    if (!canOpenDoor(levelNum)) {
      showToast('Aún no puedes abrir la puerta. Revisa los desafíos.');
      playSfx('error');
      return;
    }
    const st = getLevelState(levelNum);
    if (st.completed) return;

    unlockAudio();
    playSfx('magic');

    const doorFrame = $('.door-frame');
    const btn = $('#btnOpenDoor');
    btn.disabled = true;
    btn.textContent = 'Abriendo...';
    $('#doorStatus').textContent = 'La puerta se está abriendo...';
    doorFrame.classList.add('unlocked');

    await wait(350);
    doorFrame.classList.add('open');
    st.doorUnlocked = true;
    saveState();

    await wait(1400);
    completeLevel(levelNum);
  }

  function completeLevel(levelNum) {
    const st = getLevelState(levelNum);
    st.completed = true;
    st.doorUnlocked = true;
    state.maxUnlockedLevel = Math.max(state.maxUnlockedLevel, Math.min(3, levelNum + 1));
    saveState();
    updateHUD(levelNum);

    if (levelNum >= 3) {
      // Final del juego
      state.gameCompleted = true;
      saveState();
      transitionTo(async () => {
        showFinal();
      });
      return;
    }

    showLevelComplete(levelNum);
  }

  function showLevelComplete(levelNum) {
    const lvl = getLevelData(levelNum);
    $('#completeTitle').textContent = `Nivel ${levelNum} completado`;
    $('#completeMessage').textContent = lvl.completionMessage;
    $('#completeSub').textContent = lvl.completionSub || '';
    $('#btnNextLevel').textContent = levelNum >= 2 ? 'Ir al último nivel' : 'Siguiente nivel';
    $('#btnNextLevel').onclick = () => {
      playSfx('click');
      goToNextLevel(levelNum);
    };
    showScreen('complete');
  }

  function goToNextLevel(fromLevel) {
    const next = fromLevel + 1;
    if (next > 3) {
      showFinal();
      return;
    }
    state.currentLevel = next;
    state.maxUnlockedLevel = Math.max(state.maxUnlockedLevel, next);
    saveState();
    transitionTo(async () => {
      renderLevelIntro(next);
      showScreen('intro');
    });
  }

  // --------------------------------------------------
  // FINAL
  // --------------------------------------------------
  function showFinal() {
    // Preparar pantalla final
    $('#hud').classList.add('hidden');
    showScreen('final');
    state.screen = 'final';
    state.gameCompleted = true;
    saveState();
    playSfx('magic');
    startFinalAmbience();
    animateFinal();
  }

  function startFinalAmbience() {
    // pequeña melodía suave (solo si no está muteado)
    if (state.musicMuted) return;
    const a = ensureAudio();
    if (!a) return;
    // Reproducir una pequeña secuencia mágica además de la música
    const now = a.ctx.currentTime;
    const notes = [60, 64, 67, 72, 76, 72, 79];
    notes.forEach((n, i) => playTone(n, now + 0.2 + i * 0.22, 0.5, 0.02, 'sine', 0.05));
  }

  async function animateFinal() {
    if (finalAnimationRunning) return;
    finalAnimationRunning = true;

    // Reset
    const lines = [
      $('#finalLine1'),
      $('#finalLine2'),
      $('#finalLine3'),
      $('#finalLine4')
    ];
    lines.forEach(l => { l.classList.remove('visible'); l.textContent = ''; });
    $('#finalReveal').classList.remove('visible');
    $('#finalPhotoFrame').classList.remove('visible');
    $('#finalEndText').textContent = '';
    $('#finalHeartBig').classList.remove('visible');
    $('#finalStars').innerHTML = '';

    // Mensaje exacto (en partes)
    const msg1 = 'Bueno... parece que resolviste todos los misterios.';
    const msg2 = 'Pero hay uno que todavía queda sin respuesta...';
    const msg3 = 'No sé qué es más difícil: resolver este misterio o dejar de pensar en cierta persona.';
    const msg4 = '¿Ya descubriste quién es? 👀❤️';

    lines[0].textContent = msg1;
    lines[1].textContent = msg2;
    lines[2].textContent = msg3;
    lines[3].textContent = msg4;

    // Lanzar estrellas/partículas de fondo
    spawnFinalStars();
    spawnFinalParticlesBurst();

    await wait(600);
    lines[0].classList.add('visible');
    await wait(1600);
    lines[1].classList.add('visible');
    await wait(1600);
    lines[2].classList.add('visible');
    await wait(1800);
    lines[3].classList.add('visible');

    await wait(1400);
    $('#finalReveal').classList.add('visible');

    // Escribir "FIN DEL MISTERIO..." poco a poco
    await typewriter($('#finalEndText'), 'FIN DEL MISTERIO...', 90);

    await wait(700);
    // Mostrar foto al final
    $('#finalPhotoFrame').classList.add('visible');
    spawnFinalParticlesBurst();

    await wait(900);
    $('#finalHeartBig').classList.add('visible');
    playSfx('magic');

    finalAnimationRunning = false;
  }

  function typewriter(el, text, speed) {
    return new Promise((resolve) => {
      el.textContent = '';
      let i = 0;
      const timer = setInterval(() => {
        el.textContent += text.charAt(i);
        i++;
        if (i >= text.length) {
          clearInterval(timer);
          resolve();
        }
      }, speed);
    });
  }

  function spawnFinalStars() {
    const container = $('#finalStars');
    container.innerHTML = '';
    const symbols = ['✦', '✧', '★', '·', '✦', '˚', '✧'];
    const count = 28;
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'final-star';
      s.textContent = symbols[i % symbols.length];
      s.style.left = Math.random() * 100 + '%';
      s.style.top = (10 + Math.random() * 85) + '%';
      s.style.fontSize = (10 + Math.random() * 18) + 'px';
      s.style.animationDuration = (5 + Math.random() * 6) + 's';
      s.style.animationDelay = (Math.random() * 6) + 's';
      s.style.opacity = (0.35 + Math.random() * 0.55).toFixed(2);
      container.appendChild(s);
    }
  }

  function spawnFinalParticlesBurst() {
    const wrap = $('#finalWrap');
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const colors = ['#ffd6ea', '#ffe39a', '#d7b0ff', '#ffffff', '#ff9fd0', '#b8a4ff'];
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('span');
      p.textContent = i % 4 === 0 ? '❤' : (i % 3 === 0 ? '✦' : '•');
      p.style.position = 'fixed';
      p.style.left = (rect.left + rect.width * (0.2 + Math.random() * 0.6)) + 'px';
      p.style.top = (rect.top + rect.height * (0.25 + Math.random() * 0.3)) + 'px';
      p.style.color = colors[i % colors.length];
      p.style.fontSize = (10 + Math.random() * 16) + 'px';
      p.style.pointerEvents = 'none';
      p.style.zIndex = '999';
      p.style.transition = 'transform 1400ms ease-out, opacity 1400ms ease-out';
      p.style.opacity = '1';
      document.body.appendChild(p);
      const dx = (Math.random() - 0.5) * 260;
      const dy = -60 - Math.random() * 220;
      requestAnimationFrame(() => {
        p.style.transform = `translate(${dx}px, ${dy}px) scale(${0.7 + Math.random()})`;
        p.style.opacity = '0';
      });
      setTimeout(() => p.remove(), 1450);
    }
  }

  // --------------------------------------------------
  // NAVEGACIÓN / CONTROL
  // --------------------------------------------------
  function startNewGame() {
    unlockAudio();
    playSfx('click');
    // Mantener preferencia de mute si ya existía, pero reiniciar progreso
    const keepMute = state.musicMuted;
    state = defaultState();
    state.musicMuted = keepMute;
    saveState();
    updateMuteButton();
    updateContinueButton();
    transitionTo(async () => {
      renderLevelIntro(1);
      showScreen('intro');
    });
  }

  function continueGame() {
    unlockAudio();
    playSfx('click');

    if (state.gameCompleted) {
      transitionTo(async () => { showFinal(); });
      return;
    }

    // Determinar a dónde ir
    const lvlNum = clamp(state.currentLevel || 1, 1, 3);
    // Si el nivel actual ya está completado, llevar al siguiente no completado o al intro del siguiente
    let target = lvlNum;
    for (let i = 1; i <= 3; i++) {
      if (!state.levels[i].completed) { target = i; break; }
      target = i;
    }
    // No saltar niveles: el máximo desbloqueado manda
    target = Math.min(target, state.maxUnlockedLevel || 1);
    state.currentLevel = target;
    saveState();

    transitionTo(async () => {
      // Si el nivel ya tiene progreso o estamos a mitad, ir directo al juego; si no, intro
      const st = getLevelState(target);
      const hasProgress = countSolved(target) > 0 || Object.keys(st.found).length > 0 || st.doorUnlocked;
      if (hasProgress) {
        renderLevel(target);
        showScreen('game');
      } else {
        renderLevelIntro(target);
        showScreen('intro');
      }
    });
  }

  function goToMenu() {
    closeModal('#modalPause');
    stopMusic();
    finalAnimationRunning = false;
    transitionTo(async () => {
      showScreen('start');
      $('#hud').classList.add('hidden');
      updateContinueButton();
    });
  }

  function restartLevel() {
    const lvl = state.currentLevel;
    const keepMute = state.musicMuted;
    state.levels[lvl] = { solved: {}, found: {}, doorUnlocked: false, completed: false };
    // Si reinicia un nivel, el juego no puede considerarse completado
    state.gameCompleted = false;
    // Ajustar maxUnlocked si corresponde (no bajar por debajo de este nivel)
    state.maxUnlockedLevel = Math.max(1, Math.min(state.maxUnlockedLevel, lvl));
    state.musicMuted = keepMute;
    saveState();
    closeModal('#modalPause');
    playSfx('click');
    transitionTo(async () => {
      renderLevelIntro(lvl);
      showScreen('intro');
    });
  }

  function resetAllAndGoMenu() {
    const ok = confirm('¿Seguro que quieres borrar todo el progreso y empezar de cero?');
    if (!ok) return;
    const keepMute = state.musicMuted;
    resetAllProgress();
    state.musicMuted = keepMute;
    saveState();
    closeModal('#modalPause');
    updateMuteButton();
    updateContinueButton();
    showToast('Progreso borrado.');
    transitionTo(async () => {
      showScreen('start');
      $('#hud').classList.add('hidden');
    });
  }

  // --------------------------------------------------
  // STARFIELD (fondo animado)
  // --------------------------------------------------
  function initStarfield() {
    const canvas = $('#starfield');
    if (!canvas) return;
    let ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) return;
    let w = 0, h = 0, dpr = 1, stars = [], raf = null;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeStars();
    }

    function makeStars() {
      const count = Math.min(160, Math.floor((w * h) / 5000));
      stars = [];
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 1.8 + 0.2,
          a: Math.random() * 0.6 + 0.2,
          tw: Math.random() * 0.02 + 0.005,
          phase: Math.random() * Math.PI * 2,
          tint: Math.random() < 0.2 ? 'pink' : (Math.random() < 0.2 ? 'gold' : 'white')
        });
      }
    }

    function colorFor(tint, alpha) {
      if (tint === 'pink') return `rgba(255, 190, 230, ${alpha})`;
      if (tint === 'gold') return `rgba(255, 235, 170, ${alpha})`;
      return `rgba(255, 255, 255, ${alpha})`;
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      // Fondo degradado base ya está en CSS; aquí solo estrellas
      for (const s of stars) {
        const twinkle = (Math.sin(t * 0.0012 + s.phase) + 1) / 2; // 0..1
        const alpha = s.a * (0.55 + twinkle * 0.75);
        ctx.beginPath();
        ctx.fillStyle = colorFor(s.tint, alpha);
        ctx.arc(s.x, s.y, s.r + twinkle * 0.4, 0, Math.PI * 2);
        ctx.fill();

        // brillo suave para algunas
        if (s.r > 1.4) {
          ctx.beginPath();
          ctx.fillStyle = colorFor(s.tint, alpha * 0.18);
          ctx.arc(s.x, s.y, s.r * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    }

    window.addEventListener('resize', () => {
      // debounce simple
      clearTimeout(resize._t);
      resize._t = setTimeout(resize, 120);
    });

    resize();
    raf = requestAnimationFrame(draw);
  }

  // --------------------------------------------------
  // EVENTOS
  // --------------------------------------------------
  function bindEvents() {
    $('#btnStart').addEventListener('click', startNewGame);
    $('#btnContinue').addEventListener('click', continueGame);

    $('#btnPause').addEventListener('click', () => {
      playSfx('click');
      openModal('#modalPause');
    });
    $('#btnResume').addEventListener('click', () => {
      playSfx('click');
      closeModal('#modalPause');
    });
    $('#btnRestartLevel').addEventListener('click', restartLevel);
    $('#btnQuitToMenu').addEventListener('click', () => { playSfx('click'); goToMenu(); });
    $('#btnResetAll').addEventListener('click', resetAllAndGoMenu);

    $('#btnMute').addEventListener('click', toggleMute);

    $('#btnCloseDiscovery').addEventListener('click', () => {
      playSfx('click');
      closeModal('#modalDiscovery');
    });

    $('#modalDiscovery').addEventListener('click', (e) => {
      if (e.target.id === 'modalDiscovery') closeModal('#modalDiscovery');
    });
    $('#modalPause').addEventListener('click', (e) => {
      if (e.target.id === 'modalPause') closeModal('#modalPause');
    });

    $('#btnOpenDoor').addEventListener('click', handleOpenDoor);

    $('#btnPlayAgain').addEventListener('click', () => {
      playSfx('click');
      startNewGame();
    });
    $('#btnBackToMenu').addEventListener('click', () => {
      playSfx('click');
      goToMenu();
    });

    // Install help modal
    const installBtn = $('#btnInstallHelp');
    if (installBtn) {
      installBtn.addEventListener('click', () => {
        playSfx('click');
        openModal('#modalInstall');
      });
    }
    const closeInstall = $('#btnCloseInstall');
    if (closeInstall) {
      closeInstall.addEventListener('click', () => {
        playSfx('click');
        closeModal('#modalInstall');
      });
    }
    const installModal = $('#modalInstall');
    if (installModal) {
      installModal.addEventListener('click', (e) => {
        if (e.target.id === 'modalInstall') closeModal('#modalInstall');
      });
    }

    // Cerrar modales con Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('#modalDiscovery');
        closeModal('#modalPause');
        closeModal('#modalInstall');
      }
    });

    // Desbloquear audio en primera interacción del usuario (política de navegadores)
    const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    // Guardar al salir
    window.addEventListener('beforeunload', saveState);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveState();
    });
  }

  // --------------------------------------------------
  // SERVICE WORKER
  // --------------------------------------------------
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch((err) => {
          console.warn('Service worker no registrado:', err);
        });
      });
    }
  }

  // --------------------------------------------------
  // INICIO
  // --------------------------------------------------
  function init() {
    initStarfield();
    bindEvents();
    updateMuteButton();
    updateContinueButton();
    registerServiceWorker();

    // Restaurar pantalla según estado
    if (state.gameCompleted && state.screen === 'final') {
      // Mostrar final directamente
      showScreen('start'); // base
      // dejar en menú; el usuario puede continuar para ver final
      updateContinueButton();
    } else {
      showScreen('start');
    }

    // Si estaba en medio de una partida, el botón Continuar lo lleva.
    // No forzamos entrar al juego automáticamente para no confundir.
    console.log('El misterio de alguien: listo.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
