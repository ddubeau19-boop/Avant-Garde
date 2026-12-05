// Condo Stratégis — Pont natif de l'application Android (Capacitor).
//
// Ce script ne fait rien dans un navigateur ordinaire. Dans l'application
// Android « Inspection terrain » (dossier mobile/ du dépôt), Capacitor injecte
// window.Capacitor avant le chargement de la page ; on branche alors les
// fonctions du téléphone sur l'application web, sans la réécrire :
//
//   · Dictée : la WebView Android n'a pas de SpeechRecognition. On en fournit
//     une, compatible avec l'API du navigateur, qui s'appuie sur la
//     reconnaissance vocale du téléphone (fr-CA).
//   · Rapports : un lien « download » ne fait rien dans une WebView. Les
//     .docx/.xlsx sont écrits sur l'appareil puis offerts au menu de partage
//     (ouvrir dans Word, envoyer par courriel, enregistrer dans Drive…).
//   · Bouton Retour d'Android : ferme la feuille ou l'éditeur ouvert, sinon
//     revient à l'écran précédent, sinon met l'application en arrière-plan.
//   · Écran toujours allumé pendant la visite, vibration légère à la cote et
//     à la photo, barre d'état aux couleurs de l'application.

(function () {
  const Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;

  const plugin = (name) => (Cap.registerPlugin ? Cap.registerPlugin(name) : (Cap.Plugins || {})[name]);
  const has = (name) => typeof Cap.isPluginAvailable === 'function' ? Cap.isPluginAvailable(name) : !!(Cap.Plugins || {})[name];

  const App = plugin('App');
  const Haptics = plugin('Haptics');
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');
  const StatusBar = plugin('StatusBar');
  const SplashScreen = plugin('SplashScreen');
  const KeepAwake = plugin('KeepAwake');
  const Speech = plugin('SpeechRecognition');

  document.documentElement.classList.add('is-native-app');

  /* ---------- Barre d'état, écran de démarrage, écran allumé ---------- */

  const safe = (p) => { try { return Promise.resolve(p).catch(() => {}); } catch (e) { return Promise.resolve(); } };

  if (has('StatusBar')) {
    safe(StatusBar.setStyle({ style: 'LIGHT' }));
    safe(StatusBar.setBackgroundColor({ color: '#FFFFFF' }));
  }
  if (has('SplashScreen')) safe(SplashScreen.hide());

  // Pendant une inspection, l'écran qui s'éteint entre deux composantes fait
  // perdre du temps (déverrouiller, retrouver sa place). On le garde allumé
  // tant que l'application est au premier plan.
  if (has('KeepAwake')) {
    safe(KeepAwake.keepAwake());
    if (has('App')) {
      App.addListener('appStateChange', ({ isActive }) => {
        safe(isActive ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
      });
    }
  }

  /* ---------- Vibration ---------- */

  function buzz(style) {
    if (!has('Haptics')) return;
    safe(Haptics.impact({ style: style || 'LIGHT' }));
  }

  const BUZZ_ACTIONS = {
    'quick-rate': 'MEDIUM', 'set-rating': 'MEDIUM', 'toggle-rflag': 'LIGHT',
    'quick-photo': 'LIGHT', 'photo-first': 'LIGHT', 'add-photo': 'LIGHT',
    'dictee-open': 'LIGHT', 'editor-dictee': 'LIGHT', 'editor-open-dictee': 'LIGHT',
    'dictee-finish': 'MEDIUM', 'section-valider': 'MEDIUM', 'save-fiche': 'MEDIUM',
  };
  document.addEventListener('click', (ev) => {
    const el = ev.target && ev.target.closest && ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const s = BUZZ_ACTIONS[el.getAttribute('data-action')];
    if (s) buzz(s);
  }, true);

  /* ---------- Bouton Retour d'Android ---------- */

  // Du plus « superficiel » au plus profond : on ferme d'abord ce qui
  // recouvre l'écran, puis on remonte d'un écran.
  const BACK_TARGETS = [
    '[data-action="dictee-cancel"]',
    '[data-action="editor-close"]',
    '[data-action="picker-cancel"]',
    '[data-action="tache-draft-cancel"]',
    '[data-action="dismiss-error"]',
    '.btn-round[aria-label^="Retour"]',
    '[data-action="go-liste"]',
    '[data-action="go-accueil"]',
  ];

  function visible(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  if (has('App')) {
    App.addListener('backButton', () => {
      for (const sel of BACK_TARGETS) {
        const el = Array.from(document.querySelectorAll(sel)).find(visible);
        if (el) { el.click(); return; }
      }
      safe(App.minimizeApp());
    });
  }

  /* ---------- Enregistrer et partager un fichier ---------- */

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(r.error || new Error('Lecture du fichier impossible.'));
      r.readAsDataURL(blob);
    });
  }

  async function saveFile(blob, filename, title) {
    if (!has('Filesystem')) throw new Error("L'enregistrement de fichiers n'est pas disponible.");
    const data = await blobToBase64(blob);
    const path = `rapports/${filename}`;
    const written = await Filesystem.writeFile({ path, data, directory: 'CACHE', recursive: true });
    if (has('Share')) {
      try {
        await Share.share({ title: title || filename, files: [written.uri], dialogTitle: 'Ouvrir ou envoyer le rapport' });
      } catch (e) {
        // L'utilisateur a fermé le menu de partage : ce n'est pas une erreur.
        if (!/cancel/i.test(String(e && e.message))) throw e;
      }
    }
    return written.uri;
  }

  /* ---------- Dictée : SpeechRecognition sur la reconnaissance du téléphone ---------- */

  // Reproduit la partie de l'API Web Speech qu'utilise app.js : start/stop/
  // abort, lang, onresult (resultIndex, results[i][0].transcript, isFinal),
  // onerror ({ error }) et onend. Android coupe l'écoute après un silence ;
  // on livre alors le dernier texte entendu comme résultat final puis onend,
  // et app.js relance l'écoute tant que l'ingénieur n'a pas arrêté.
  function makeSpeechRecognition() {
    let active = null;   // instance en cours d'écoute
    let lastText = '';   // dernier texte entendu dans la session en cours
    let watchdog = null;

    // Android signale la fin de parole (« stopped ») AVANT le texte final ; et
    // s'il n'entend rien du tout, il s'arrête sans rien signaler. D'où : une
    // courte attente après « stopped » pour recueillir le texte final, et un
    // chien de garde qui clôt une écoute restée muette.
    const FINAL_WAIT_MS = 1200;
    const SILENCE_MS = 9000;

    function resultEvent(text, isFinal) {
      const alt = { transcript: text, confidence: 1 };
      const res = { 0: alt, length: 1, isFinal, item: () => alt };
      return { resultIndex: 0, results: { 0: res, length: 1, item: () => res } };
    }

    function arm(inst, ms) {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (active !== inst || inst._ended) return;
        safe(Speech.stop());
        finish(inst);
      }, ms);
    }

    function finish(inst) {
      if (!inst || inst._ended) return;
      inst._ended = true;
      clearTimeout(watchdog);
      const text = lastText;
      lastText = '';
      if (active === inst) active = null;
      if (text && typeof inst.onresult === 'function') inst.onresult(resultEvent(text, true));
      if (typeof inst.onend === 'function') inst.onend();
    }

    Speech.addListener('partialResults', (data) => {
      const inst = active;
      const text = data && data.matches && data.matches[0];
      if (!inst || inst._ended || !text) return;
      lastText = text;
      if (inst._stopping) { finish(inst); return; } // texte final, arrivé après « stopped »
      arm(inst, SILENCE_MS);
      if (typeof inst.onresult === 'function') inst.onresult(resultEvent(text, false));
    });

    Speech.addListener('listeningState', (data) => {
      const inst = active;
      if (!inst || inst._ended || !data) return;
      if (data.status === 'started') arm(inst, SILENCE_MS);
      if (data.status === 'stopped') { inst._stopping = true; arm(inst, FINAL_WAIT_MS); }
    });

    class NativeSpeechRecognition {
      constructor() {
        this.lang = 'fr-CA';
        this.interimResults = true;
        this.continuous = true;
        this.maxAlternatives = 1;
        this.onresult = null; this.onerror = null; this.onend = null; this.onstart = null;
        this._ended = true;
      }

      start() {
        if (active && active !== this) finish(active);
        this._ended = false;
        this._stopping = false;
        lastText = '';
        active = this;
        const inst = this;
        arm(inst, SILENCE_MS);
        (async () => {
          try {
            let perm = await Speech.checkPermissions();
            if (perm.speechRecognition !== 'granted') perm = await Speech.requestPermissions();
            if (perm.speechRecognition !== 'granted') throw Object.assign(new Error('Micro refusé'), { code: 'not-allowed' });
            const av = await Speech.available();
            if (av && av.available === false) throw Object.assign(new Error('Reconnaissance vocale absente'), { code: 'service-not-allowed' });
            if (inst._ended) return;
            if (typeof inst.onstart === 'function') inst.onstart();
            await Speech.start({ language: inst.lang || 'fr-CA', maxResults: 1, partialResults: true, popup: false });
          } catch (e) {
            if (inst._ended) return;
            inst._ended = true;
            clearTimeout(watchdog);
            if (active === inst) active = null;
            if (typeof inst.onerror === 'function') inst.onerror({ error: (e && e.code) || 'audio-capture', message: String(e && e.message || '') });
            if (typeof inst.onend === 'function') inst.onend();
          }
        })();
      }

      stop() {
        if (this._ended) return;
        this._stopping = true;
        safe(Speech.stop());
        arm(this, FINAL_WAIT_MS);
      }

      abort() {
        if (this._ended) return;
        lastText = '';
        safe(Speech.stop());
        finish(this);
      }
    }

    return NativeSpeechRecognition;
  }

  if (has('SpeechRecognition')) {
    const SR = makeSpeechRecognition();
    window.SpeechRecognition = SR;
    window.webkitSpeechRecognition = SR;
  }

  window.NativeApp = { saveFile, buzz, platform: Cap.getPlatform ? Cap.getPlatform() : 'android' };
})();
