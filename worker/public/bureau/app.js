// ============================================================
// Console Bureau — Condo Stratégis
// Vanilla-JS SPA, no build step. Talks to the real `vigies` API.
// ============================================================

const TOKEN_KEY = 'cs_bureau_token';

/* ---------- Taxonomie maison : les 10 catégories de la feuille « Relevé » ---------- */

const CAT_ORDER = ['terrain', 'structure', 'enveloppe', 'ouvertures', 'balcons', 'interieur', 'equipements', 'cvac', 'electrique', 'plomberie'];
const CATS = {
  terrain:     { label: 'Terrain et aménagement',                            short: 'Terrain',            icon: 'trees' },
  structure:   { label: 'Fondation, structure et stationnements intérieurs', short: 'Structure',          icon: 'layers' },
  enveloppe:   { label: 'Enveloppe du bâtiment',                             short: 'Enveloppe',          icon: 'layout-grid' },
  ouvertures:  { label: 'Portes extérieures et fenêtres',                    short: 'Portes et fenêtres', icon: 'door-open' },
  balcons:     { label: 'Balcons, escaliers et terrasses',                   short: 'Balcons',            icon: 'fence' },
  interieur:   { label: 'Intérieur du bâtiment',                             short: 'Intérieur',          icon: 'sofa' },
  equipements: { label: 'Appareils, installations et équipements spéciaux',  short: 'Équipements',        icon: 'boxes' },
  cvac:        { label: 'Systèmes de chauffage et ventilation',              short: 'CVAC',               icon: 'fan' },
  electrique:  { label: 'Installations électriques',                         short: 'Électricité',        icon: 'zap' },
  plomberie:   { label: "Installations de plomberie, d'eau et d'égout",      short: 'Plomberie',          icon: 'droplets' },
};
const CAT_AUTRES = { label: 'Autres', short: 'Autres', icon: 'box' };
function catInfo(key) { return CATS[key] || CAT_AUTRES; }

/* ---------- Cote de terrain : 1-4 + na (échelle condition + action) ---------- */

const RATINGS = [
  { v: 1, label: 'Bon état',            pill: 'Bon état',         color: '#1F8A4E', bg: '#E6F2EB' },
  { v: 2, label: 'Entretien normal',    pill: 'Entretien norm.',  color: '#1F1F1F', bg: '#EFEFEF' },
  { v: 3, label: 'Entretien requis',    pill: 'Entretien requis', color: '#FF8466', bg: '#FFE4DB' },
  { v: 4, label: 'Remplacement requis', pill: 'Remplac. requis',  color: '#E8492A', bg: '#FFE4DB' },
];
const RATING_NA = { v: null, key: 'na', label: 'Non applicable', pill: 'na', color: '#6B6B6B', bg: '#EFEFEF' };
function ratingInfo(v) { return RATINGS.find(r => r.v === v) || null; }

/* ---------- Cote du rapport : échelle à 3 niveaux, distincte de la cote de terrain ---------- */

const COTES_RAPPORT = {
  bon:      { key: 'Bon',      label: 'Bon',      long: 'Bon',                                              color: '#1F8A4E', bg: '#E6F2EB' },
  passable: { key: 'Passable', label: 'Passable', long: 'Passable — nécessite un entretien',                color: '#FF8466', bg: '#FFE4DB' },
  mauvais:  { key: 'Mauvais',  label: 'Mauvais',  long: "Mauvais — requiert la planification d'un remplacement", color: '#E8492A', bg: '#FFE4DB' },
};
function coteRapportInfo(v) {
  if (v == null) return null;
  return COTES_RAPPORT[String(v).trim().toLowerCase()] || null;
}

/* ---------- Facettes ---------- */

const POSITIONS = [
  { v: 'AV',  label: 'Avant' },
  { v: 'GA',  label: 'Gauche' },
  { v: 'ARR', label: 'Arrière' },
  { v: 'DR',  label: 'Droite' },
];
const EMPLACEMENTS = [
  { v: 'corridors',     label: 'Corridors' },
  { v: 'escaliers',     label: 'Escaliers' },
  { v: 'stationnement', label: 'Stationnement' },
];
function emplacementLabel(v) {
  const e = EMPLACEMENTS.find(x => x.v === v);
  return e ? e.label : (v || '');
}

/* ---------- Sections de rédaction servies par /api/components/:id/redaction ---------- */

const SECTION_ORDER = ['etat', 'duree_vie', 'entretien', 'attention'];
const SECTION_ICONS = { etat: 'clipboard-check', duree_vie: 'timer', entretien: 'wrench', attention: 'alert-triangle' };

/* ---------- Fiche d'immeuble (lecture seule, remplie sur le terrain) ---------- */

const IMM_DOCS = [
  ['declaration_copropriete', 'Déclaration de copropriété'],
  ['certificat_localisation', 'Certificat de localisation'],
  ['plans_construction',      'Plans de construction'],
  ['plans_structure',         'Plans de structure'],
  ['plans_mecaniques',        'Plans mécaniques'],
  ['plan_amenagement_ext',    "Plan d'aménagement extérieur"],
  ['rapports_inspection',     "Rapports d'inspection / déficiences"],
  ['rapports_travaux',        'Rapports de travaux « grands projets »'],
  ['carnet_entretien',        "Carnet d'entretien"],
];
const IMM_CARACS = [
  { k: 'annee_construction',      q: 'Année de construction' },
  { k: 'date_conversion',         q: 'Date de conversion (immeuble converti en copropriété)' },
  { k: 'nb_stationnements_int',   q: "Espaces de stationnement intérieurs" },
  { k: 'gicleurs',                q: "Présence d'un système de gicleurs" },
  { k: 'gicleurs_ou',             q: 'Où ? (stationnement, RDC, étages)' },
  { k: 'unites_gicleurs',         q: 'Unités protégées par un système de gicleurs' },
  { k: 'nb_ascenseurs',           q: "Systèmes d'ascenseur" },
  { k: 'generatrice',             q: 'Génératrice' },
  { k: 'generatrice_carburant',   q: 'Carburant de la génératrice', vals: { mazout: 'Mazout', gaz_naturel: 'Gaz naturel' } },
  { k: 'piscine_interieure',      q: 'Piscine intérieure' },
  { k: 'piscine_exterieure',      q: 'Piscine extérieure' },
  { k: 'nb_terrasses_toiture',    q: 'Terrasses au niveau toiture' },
  { k: 'fenetres_privatives',     q: 'Fenêtres considérées privatives' },
  { k: 'portes_privatives',       q: 'Portes considérées privatives' },
  { k: 'portes_patio_privatives', q: 'Portes-patio considérées privatives' },
  { k: 'balcons_privatifs',       q: 'Balcons considérés privatifs' },
  { k: 'elements_pcur',           q: 'Éléments considérés PCUR' },
  { k: 'cles_repartition_pcur',   q: 'Clés de répartition PCUR disponibles' },
  { k: 'acces_toiture',           q: 'Accès sécuritaire à la toiture' },
];
const IMM_REMPLACEMENTS = [
  ['pavage',             'Pavage'],
  ['revetement_toiture', 'Revêtement de toiture'],
  ['portes',             'Portes'],
  ['portes_patio',       'Portes-patio'],
  ['fenetres',           'Fenêtres'],
  ['calfeutrant',        'Calfeutrant'],
  ['balcons',            'Balcons'],
  ['revetement_ext_1',   'Revêtement extérieur 1'],
  ['revetement_ext_2',   'Revêtement extérieur 2'],
  ['autre_revetement',   'Autre revêtement'],
  ['autre_1',            'Autre 1'],
  ['autre_2',            'Autre 2'],
];
const IMM_ENTRETIENS = [
  ['cvac_communs',             'Chauffage / ventilation des espaces communs'],
  ['chauffage_stationnement',  'Chauffage des stationnements intérieurs'],
  ['ventilation_stationnement','Ventilation des stationnements intérieurs'],
  ['ventilation_secheuses',    'Ventilation « sorties sécheuses »'],
  ['evacuation_plomberie',     'Évacuation — plomberie sanitaire'],
  ['autre_systeme_1',          'Autre système 1'],
  ['autre_systeme_2',          'Autre système 2'],
];
const IMM_DOC_VALS = { oui: 'Reçu', non: 'Non reçu', nd: 'Non disponible' };
const IMM_OUI_NON = { oui: 'Oui', non: 'Non', nd: 'nd' };

// ---------------------------------------------------------------
// State
// ---------------------------------------------------------------
const state = {
  booting: true,
  screen: 'login', // login | dossiers | revision | publier | redaction | carnet
  token: null,
  user: null,

  loginEmail: '',
  loginPassword: '',
  loginLoading: false,
  loginError: null,
  companyLogoUrl: null,

  filter: 'review',
  dossiers: [],
  dossiersLoading: false,
  dossiersError: null,

  dossierId: null,
  dossier: null,
  components: [],
  projection: null,
  revisionLoading: false,
  revisionError: null,
  revisionFlashError: null,
  selectedScenarioCode: null,
  saveStatus: 'idle', // idle | saving | saved | error
  expanded: {},            // id de composante -> panneau de détail ouvert
  batiment: {},            // contenu de dossiers.batiment_info (lecture seule ici)
  batimentOpen: false,

  reviewIdx: 0,
  reviewPhotos: [],
  reviewPhotosLoading: false,
  reviewObjectUrls: [],
  redaction: null,         // réponse de POST /api/components/:id/redaction
  redactionLoading: false,
  redactionError: null,
  redactionMissing: false, // l'endpoint n'existe pas encore (404)
  redactionCache: {},      // id de composante -> rédaction déjà servie
  attentionOpen: false,    // section « attention spéciale » inactive dépliée
  banqueDirty: false,      // un texte vient d'être versé à la banque

  publishing: false,
  publishError: null,

  dossierTab: 'apercu',    // apercu | fonds : contenu de l'écran du dossier
  verifs: null,            // GET /api/dossiers/:id/verifications
  verifsLoading: false,
  bloquantsTous: false,
  redMode: 'composante',   // composante | document
  redFiltre: 'afaire',     // afaire | tout
  redSearch: '',
  redPanel: 'terrain',     // terrain | donnees | sources
  secDrafts: {},           // 'id|cle' -> texte d'une section corrigée à la main
  retoucheBusy: null,
  docGenBusy: null,        // { fait, total } : génération des textes manquants
  taches: [],              // tâches du carnet d'entretien du dossier
  tachesLoaded: false,
  tachesLoading: false,
  tachesError: null,
  tacheSel: null,
  tacheNew: null,
  carnetView: 'plan',      // plan | liste | confirmer
  suggestBusy: false,

  documents: [],           // documents du CA déposés pour ce dossier
  docCategories: {},
  documentsLoading: false,
  documentsError: null,
  docsOpen: true,
  docExpanded: {},         // id de document -> détail ouvert
  docUploads: [],          // noms des fichiers en cours de dépôt / analyse
  docBusy: {},             // id de document -> nouvelle analyse en cours
  docDragging: false,
};

// ---------------------------------------------------------------
// Small utils
// ---------------------------------------------------------------
function fmt(n) {
  if (n == null || isNaN(n)) return '0';
  return Math.round(n).toLocaleString('fr-CA').replace(/[  ,]/g, ' ');
}
function parseNum(text) {
  if (text == null) return null;
  const cleaned = String(text).replace(/[^0-9]/g, '');
  if (cleaned === '') return null;
  const n = parseInt(cleaned, 10);
  return isNaN(n) ? null : n;
}
// L'année de construction ou de réparation accepte une valeur libre
// (« vers 1998 », « inconnue ») comme sur le terrain.
function parseYear(text) {
  const v = String(text == null ? '' : text).trim();
  if (v === '') return null;
  if (/^\d{4}$/.test(v)) return parseInt(v, 10);
  return v;
}
function parseJsonObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const o = JSON.parse(raw);
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}
// Année anticipée de remplacement = année de construction ou réparation + durée de vie utile.
function replacementYear(c) {
  const yr = parseNum(c && c.install_year);
  const vu = parseNum(c && c.useful_life_years);
  if (!yr || !vu) return null;
  const year = yr + vu;
  return { year, delta: year - new Date().getFullYear() };
}
function facetSuffix(c) {
  const bits = [];
  if (c.variante) bits.push(c.variante);
  if (c.position) bits.push(c.position);
  if (c.emplacement) bits.push(emplacementLabel(c.emplacement));
  return bits.join(' · ');
}
function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function initialsOf(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}
function spinnerBlock(label) {
  return `<div class="spinner-block"><i data-lucide="loader-2" class="spin" style="width:16px;height:16px"></i>${escapeHtml(label)}</div>`;
}
function errorBanner(msg, retryAction) {
  return `<div class="error-banner"><i data-lucide="alert-triangle" style="width:16px;height:16px;color:var(--accent-press);flex-shrink:0"></i><span>${escapeHtml(msg)}</span>${retryAction ? `<button data-action="${retryAction}">Réessayer</button>` : ''}</div>`;
}

// ---------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------
function authHeaders(extra) {
  const h = Object.assign({}, extra || {});
  if (state.token) h['Authorization'] = 'Bearer ' + state.token;
  return h;
}
function handleUnauthorized() {
  state.token = null;
  state.user = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  state.screen = 'login';
  state.loginError = 'Votre session a expiré. Veuillez vous reconnecter.';
  render();
}
async function apiRaw(path, opts) {
  opts = opts || {};
  const res = await fetch(path, Object.assign({}, opts, { headers: authHeaders(opts.headers) }));
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }
  return res;
}
async function apiJson(path, opts) {
  opts = opts || {};
  const headers = authHeaders(Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}));
  const res = await fetch(path, Object.assign({}, opts, { headers }));
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!res.ok) {
    throw new Error((data && data.error) || `Erreur ${res.status}`);
  }
  return data;
}

async function loadCompanyLogo() {
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  const co = state.user && state.user.company;
  if (!co || !co.hasLogo) { render(); return; }
  try {
    const res = await apiRaw(`/api/companies/${co.id}/logo`);
    if (!res.ok) throw new Error('logo indisponible');
    const blob = await res.blob();
    state.companyLogoUrl = URL.createObjectURL(blob);
  } catch (e) {
    state.companyLogoUrl = null;
  }
  render();
}

// ---------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------
function enrichDossier(d) {
  const stats = d.stats || { total: 0, done: 0, todo: 0, critical: 0, photosTotal: 0, pct: 0 };
  const pct = stats.pct || 0;
  const reviewReady = pct === 100 && !d.published_at;
  let statusLabel, statusBg, statusColor;
  if (d.published_at) { statusLabel = 'Publié'; statusBg = 'var(--green-wash)'; statusColor = 'var(--green)'; }
  else if (reviewReady) { statusLabel = 'À réviser'; statusBg = 'var(--orange-wash)'; statusColor = 'var(--accent-press)'; }
  else { statusLabel = 'Terrain'; statusBg = 'var(--ink-100)'; statusColor = 'var(--ink-600)'; }
  return Object.assign({}, d, {
    stats, _pct: pct, _reviewReady: reviewReady,
    _barColor: reviewReady ? 'var(--green)' : 'var(--orange)',
    _statusLabel: statusLabel, _statusBg: statusBg, _statusColor: statusColor,
  });
}
function orderedComponents() {
  const byCat = {};
  CAT_ORDER.forEach(k => byCat[k] = []);
  const rest = [];
  state.components.forEach(c => { (byCat[c.cat] || rest).push(c); });
  const ordered = [];
  CAT_ORDER.forEach(k => ordered.push.apply(ordered, byCat[k]));
  ordered.push.apply(ordered, rest);
  return ordered;
}
// Les composantes portant une clé de catégorie inconnue ou héritée sont
// regroupées sous « Autres » plutôt que de faire échouer l'affichage.
function groupedComponents() {
  const byCat = {};
  CAT_ORDER.forEach(k => byCat[k] = []);
  const autres = [];
  state.components.forEach(c => {
    if (byCat[c.cat]) byCat[c.cat].push(c);
    else autres.push(c);
  });
  const groups = CAT_ORDER
    .map(k => ({ key: k, label: CATS[k].label, icon: CATS[k].icon, rows: byCat[k] }))
    .filter(g => g.rows.length > 0);
  if (autres.length) groups.push({ key: 'autres', label: CAT_AUTRES.label, icon: CAT_AUTRES.icon, rows: autres });
  return groups;
}
function confirmedCount() { return state.components.filter(c => c.confirmed === 1).length; }
function allConfirmed() { return state.components.length > 0 && state.components.every(c => c.confirmed === 1); }

// Ordonne les sections servies par le générateur selon l'ordre de la feuille,
// en conservant à la fin toute section inattendue.
function orderedSections(sections) {
  const list = Array.isArray(sections) ? sections.slice() : [];
  const known = [];
  SECTION_ORDER.forEach(cle => {
    const found = list.filter(s2 => s2 && s2.cle === cle);
    found.forEach(f => known.push(f));
  });
  const extras = list.filter(s2 => !s2 || SECTION_ORDER.indexOf(s2.cle) === -1);
  return known.concat(extras);
}

/* ---------- Fiche d'immeuble (lecture seule) ---------- */

function immVal(sec, key) {
  const s2 = state.batiment && state.batiment[sec];
  const v = s2 ? s2[key] : null;
  return (v == null || v === '') ? null : String(v);
}
function batimentFilled() {
  const b = state.batiment || {};
  return Object.keys(b).reduce((a, sec) => a + Object.keys(b[sec] || {}).length, 0);
}

// ---------------------------------------------------------------
// Actions
// ---------------------------------------------------------------
async function boot() {
  let token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) {}
  if (token) {
    state.token = token;
    try {
      state.user = await apiJson('/api/auth/me');
      state.booting = false;
      state.screen = 'dossiers';
      render();
      loadDossiers();
      loadCompanyLogo();
      return;
    } catch (e) {
      state.token = null;
      try { localStorage.removeItem(TOKEN_KEY); } catch (e2) {}
    }
  }
  state.booting = false;
  state.screen = 'login';
  render();
}

async function doLogin(email, password) {
  if (state.loginLoading) return;
  state.loginLoading = true;
  state.loginError = null;
  render();
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || 'Identifiants invalides.');
    state.token = data.token;
    try { localStorage.setItem(TOKEN_KEY, data.token); } catch (e) {}
    state.user = data.user || null;
    if (!state.user) {
      try { state.user = await apiJson('/api/auth/me'); } catch (e) {}
    }
    state.loginLoading = false;
    state.loginError = null;
    state.screen = 'dossiers';
    render();
    loadDossiers();
    loadCompanyLogo();
  } catch (e) {
    state.loginLoading = false;
    state.loginError = e.message || 'Erreur de connexion.';
    state.loginPassword = '';
    render();
  }
}

function doLogout() {
  revokeReviewPhotos();
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  state.token = null;
  state.user = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  state.screen = 'login';
  state.dossiers = [];
  state.dossier = null;
  state.components = [];
  state.projection = null;
  state.dossierId = null;
  state.batiment = {};
  state.expanded = {};
  state.redaction = null;
  state.redactionCache = {};
  state.loginError = null;
  render();
}

async function loadDossiers() {
  state.dossiersLoading = true;
  state.dossiersError = null;
  render();
  try {
    const data = await apiJson('/api/dossiers');
    state.dossiers = Array.isArray(data) ? data : [];
    state.dossiersLoading = false;
    render();
  } catch (e) {
    state.dossiersLoading = false;
    state.dossiersError = e.message || 'Impossible de charger les dossiers.';
    render();
  }
}

async function openDossier(id) {
  revokeReviewPhotos();
  state.dossierId = id;
  state.screen = 'revision';
  state.dossier = null;
  state.components = [];
  state.projection = null;
  state.saveStatus = 'idle';
  state.revisionFlashError = null;
  state.expanded = {};
  state.batiment = {};
  state.batimentOpen = false;
  state.redactionCache = {};
  state.documents = [];
  state.documentsError = null;
  state.docExpanded = {};
  state.docUploads = [];
  state.docBusy = {};
  state.dossierTab = 'apercu';
  state.verifs = null;
  state.bloquantsTous = false;
  state.redMode = 'composante';
  state.redSearch = '';
  state.secDrafts = {};
  state.docGenBusy = null;
  state.taches = [];
  state.tachesLoaded = false;
  state.tacheSel = null;
  state.tacheNew = null;
  state.carnetView = 'plan';
  loadDocuments(id);
  await loadDossierDetail(id);
  loadVerifications();
  loadTaches();
}

async function loadDossierDetail(id) {
  state.revisionLoading = true;
  state.revisionError = null;
  render();
  try {
    const [dossier, components, projection] = await Promise.all([
      apiJson(`/api/dossiers/${id}`),
      apiJson(`/api/dossiers/${id}/components`),
      apiJson(`/api/dossiers/${id}/projection`),
    ]);
    state.dossier = dossier;
    state.components = Array.isArray(components) ? components : [];
    state.projection = projection;
    state.batiment = parseJsonObject(dossier && dossier.batiment_info);
    state.revisionLoading = false;
    render();
  } catch (e) {
    state.revisionLoading = false;
    state.revisionError = e.message || 'Impossible de charger ce dossier.';
    render();
  }
}

async function refreshProjection() {
  if (!state.dossierId) return;
  try {
    state.projection = await apiJson(`/api/dossiers/${state.dossierId}/projection`);
  } catch (e) { /* keep stale projection, non-fatal */ }
}

// Met à jour l'indicateur d'enregistrement sans re-rendre toute la page :
// le DOM reste en place pendant que l'ingénieur continue de cliquer.
function paintSaveIndicator() {
  const el = document.querySelector('.save-indicator');
  if (!el) return false;
  el.outerHTML = saveIndicatorHtml();
  if (window.lucide) window.lucide.createIcons();
  return true;
}

async function patchComponent(id, body, opts) {
  opts = opts || {};
  state.saveStatus = 'saving';
  if (!paintSaveIndicator()) render();
  try {
    await apiJson(`/api/components/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    state.components = state.components.map(c => String(c.id) === String(id) ? Object.assign({}, c, body) : c);
    if (opts.refetchProjection) await refreshProjection();
    state.saveStatus = 'saved';
  } catch (e) {
    state.saveStatus = 'error';
    state.revisionFlashError = e.message || "Échec de l'enregistrement.";
  }
  render();
}

function componentById(id) {
  return state.components.find(c => String(c.id) === String(id)) || null;
}

// Cote 1-4 + na : « na » enregistre rating = null.
function onRatingClick(id, raw) {
  const c = componentById(id);
  if (!c) return;
  const value = raw === 'na' ? null : parseNum(raw);
  const cur = c.rating == null ? null : c.rating;
  if (cur === value) return;
  patchComponent(id, { rating: value });
}

function onRflagClick(id) {
  const c = componentById(id);
  if (!c) return;
  patchComponent(id, { r_flag: c.r_flag ? 0 : 1 });
}

function onFacetClick(id, field, value) {
  const c = componentById(id);
  if (!c) return;
  const next = (c[field] === value) ? null : value;
  patchComponent(id, Object.assign({}, { [field]: next }));
}

// Champs texte du panneau de détail : PATCH au blur, seulement si la valeur a changé.
function onCompTextBlur(id, field, raw) {
  const c = componentById(id);
  if (!c) return;
  const v = String(raw == null ? '' : raw).trim();
  const next = v === '' ? null : v;
  const cur = c[field] == null ? '' : String(c[field]);
  if (cur === (next == null ? '' : next)) return;
  patchComponent(id, Object.assign({}, { [field]: next }));
}

function componentAttrs(c) { return parseJsonObject(c && c.attributs); }

function saveAttrs(id, obj) {
  const keys = Object.keys(obj);
  patchComponent(id, { attributs: keys.length ? JSON.stringify(obj) : null });
}

function onAttrValueBlur(id, key, raw) {
  const c = componentById(id);
  if (!c) return;
  const attrs = componentAttrs(c);
  const v = String(raw == null ? '' : raw);
  if ((attrs[key] == null ? '' : String(attrs[key])) === v) return;
  attrs[key] = v;
  saveAttrs(id, attrs);
}

function onAttrDelete(id, key) {
  const c = componentById(id);
  if (!c) return;
  const attrs = componentAttrs(c);
  delete attrs[key];
  saveAttrs(id, attrs);
}

async function onSoldeBlur(value) {
  const n = parseNum(value);
  if (n === null) { render(); return; }
  if (state.dossier && n === state.dossier.current_fund_balance) { render(); return; }
  state.saveStatus = 'saving';
  if (!paintSaveIndicator()) render();
  try {
    await apiJson(`/api/dossiers/${state.dossierId}`, { method: 'PATCH', body: JSON.stringify({ current_fund_balance: n }) });
    state.dossier = Object.assign({}, state.dossier, { current_fund_balance: n });
    await refreshProjection();
    state.saveStatus = 'saved';
  } catch (e) {
    state.saveStatus = 'error';
    state.revisionFlashError = e.message || "Échec de l'enregistrement.";
  }
  render();
}

async function onCotisationBlur(value) {
  const n = parseNum(value);
  if (n === null) { render(); return; }
  if (state.dossier && n === state.dossier.cotisation_annuelle) { render(); return; }
  state.saveStatus = 'saving';
  render();
  try {
    await apiJson(`/api/dossiers/${state.dossierId}`, { method: 'PATCH', body: JSON.stringify({ cotisation_annuelle: n }) });
    state.dossier = Object.assign({}, state.dossier, { cotisation_annuelle: n });
    await refreshProjection();
    state.saveStatus = 'saved';
  } catch (e) {
    state.saveStatus = 'error';
    state.revisionFlashError = e.message || "Échec de l'enregistrement.";
  }
  render();
}

function revokeReviewPhotos() {
  state.reviewObjectUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
  state.reviewObjectUrls = [];
  state.reviewPhotos = [];
}
function leaveReviewIA() {
  if (state.screen === 'redaction') revokeReviewPhotos();
}

function goReviewIA() {
  goRedaction();
}
// ---------------------------------------------------------------
// Parcours du dossier en étapes · rédaction · carnet d'entretien
// ---------------------------------------------------------------

// Sections du rapport, dans l'ordre du gabarit.
const SECTIONS_RAPPORT = ['etat', 'duree_vie', 'entretien', 'attention'];
const SECTION_LIBELLES = { etat: "État de l'actif", duree_vie: 'Durée de vie', entretien: 'Entretien', attention: 'Attention spéciale' };

const FREQUENCES = [
  { mois: 6, libelle: '2 fois par année' },
  { mois: 12, libelle: 'Chaque année' },
  { mois: 24, libelle: 'Aux 2 ans' },
  { mois: 36, libelle: 'Aux 3 ans' },
  { mois: 60, libelle: 'Aux 5 ans' },
  { mois: 120, libelle: 'Aux 10 ans' },
];
function libelleFrequence(mois) {
  const f = FREQUENCES.find(x => x.mois === Number(mois));
  if (f) return f.libelle;
  const n = Number(mois);
  if (!n) return 'Au besoin';
  return n % 12 === 0 ? `Aux ${n / 12} ans` : `Aux ${n} mois`;
}

function compStatuts(c) { return parseJsonObject(c && c.statuts); }

// État d'une composante dans le sommaire de rédaction.
function etatRedaction(c) {
  if (c.confirmed === 1) return 'valide';
  if (c.replacement_cost == null || c.useful_life_years == null || !c.done) return 'manquant';
  return 'a_valider';
}

function compteRedaction() {
  const comps = state.components;
  const valides = comps.filter(c => c.confirmed === 1).length;
  const manquants = comps.filter(c => etatRedaction(c) === 'manquant').length;
  return { total: comps.length, valides, manquants, aValider: comps.length - valides - manquants };
}

/* ---------- Vérifications (bloquants, incohérences, terminologie) ---------- */

async function loadVerifications() {
  if (!state.dossierId) return;
  const id = state.dossierId;
  state.verifsLoading = true;
  try {
    const data = await apiJson(`/api/dossiers/${id}/verifications`);
    if (state.dossierId !== id) return;
    state.verifs = (data && data.verifications) || [];
  } catch (e) {
    state.verifs = state.verifs || [];
  }
  state.verifsLoading = false;
  render();
}

/* ---------- Rédaction : sélection, sections, validation ---------- */

function goRedaction(compId) {
  leaveReviewIA();
  state.screen = 'redaction';
  const list = orderedComponents();
  let idx = compId ? list.findIndex(c => String(c.id) === String(compId)) : -1;
  if (idx < 0) idx = list.findIndex(c => c.confirmed !== 1);
  state.reviewIdx = Math.max(0, idx);
  state.redPanel = 'terrain';
  if (!state.verifs) loadVerifications();
  if (!state.tachesLoaded) loadTaches();
  loadCurrentReviewComponent();
}

function currentRedComp() {
  return orderedComponents()[state.reviewIdx] || null;
}

function selectRedComp(id) {
  const idx = orderedComponents().findIndex(c => String(c.id) === String(id));
  if (idx < 0) return;
  state.redMode = 'composante';
  rvGoTo(idx);
}

// Brouillons de sections modifiées à la main : clé « id|cle ».
function draftKey(compId, cle) { return compId + '|' + cle; }

function sectionTexte(c, sec) {
  const k = draftKey(c.id, sec.cle);
  return Object.prototype.hasOwnProperty.call(state.secDrafts, k) ? state.secDrafts[k] : (sec.texte || '');
}

function sectionModifiee(c, sec) {
  const k = draftKey(c.id, sec.cle);
  return Object.prototype.hasOwnProperty.call(state.secDrafts, k) && state.secDrafts[k] !== (sec.texte || '');
}

function sectionStatut(c, cle) {
  if (c.confirmed === 1) return 'valide';
  return compStatuts(c)[cle] === 'valide' ? 'valide' : 'a_valider';
}

function sectionsActives(r) {
  return orderedSections(r && r.sections).filter(s => s && s.actif !== false);
}

// Valide une section. Quand toutes les sections actives le sont, la
// composante est confirmée (même effet que « Tout valider »), sans changer
// de composante.
async function validerSectionRapport(cle) {
  const c = currentRedComp();
  const r = state.redaction;
  if (!c || !r) return;
  const st = compStatuts(c);
  st[cle] = 'valide';
  const restantes = sectionsActives(r).filter(s => st[s.cle] !== 'valide');
  if (!restantes.length) { await confirmerComposante({ avancer: false }); return; }
  await patchComponent(c.id, { statuts: JSON.stringify(st) });
}

// Texte complet de la composante, sections dans l'ordre, pour la note de
// révision (même format qu'auparavant).
function noteRedaction(c, r) {
  const parts = orderedSections(r && r.sections).filter(s => s && s.actif !== false).map(s => {
    const titre = s.titre || '';
    const txt = String(sectionTexte(c, s) || '').trim();
    return (titre ? titre + '\n' : '') + txt;
  }).filter(Boolean);
  return parts.length ? parts.join('\n\n') : null;
}

async function confirmerComposante(opts) {
  opts = opts || {};
  const c = currentRedComp();
  const r = state.redaction;
  if (!c) return;
  const st = compStatuts(c);
  (r ? sectionsActives(r) : []).forEach(s => { st[s.cle] = 'valide'; });
  const body = { confirmed: 1, statuts: JSON.stringify(st) };
  const note = r ? noteRedaction(c, r) : null;
  if (note) body.note = note;
  state.saveStatus = 'saving';
  render();
  try {
    await apiJson(`/api/components/${c.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    // Seul l'ÉTAT DE L'ACTIF alimente la banque (seule sous-section rédigée par le modèle).
    const etatSec = r && orderedSections(r.sections).find(s => s && s.cle === 'etat');
    const etat = etatSec ? String(sectionTexte(c, etatSec) || '').trim() : '';
    if (etat.length >= 40) {
      try {
        await apiJson(`/api/components/${c.id}/redaction`, { method: 'PATCH', body: JSON.stringify({ texte_retenu: etat, valide: true }) });
        state.banqueDirty = true;
        // Le texte validé fait foi : la prochaine lecture le ressert tel quel.
        if (state.redactionCache[c.id]) {
          state.redactionCache[c.id] = Object.assign({}, state.redactionCache[c.id], {
            sections: state.redactionCache[c.id].sections.map(s => s.cle === 'etat' ? Object.assign({}, s, { texte: etat }) : s),
            source: 'valide',
          });
        }
      } catch (e) { console.warn('banque de rédactions :', e && e.message); }
    }
    state.components = state.components.map(x => String(x.id) === String(c.id) ? Object.assign({}, x, body) : x);
    SECTIONS_RAPPORT.forEach(k => { delete state.secDrafts[draftKey(c.id, k)]; });
    state.saveStatus = 'saved';
  } catch (e) {
    state.saveStatus = 'error';
    state.revisionFlashError = e.message || "Échec de l'enregistrement.";
  }
  if (opts.avancer === false) { render(); return; }
  // Suivante : la prochaine composante non confirmée, sinon la suivante dans l'ordre.
  const list = orderedComponents();
  const apres = list.slice(state.reviewIdx + 1).concat(list.slice(0, state.reviewIdx));
  const next = apres.find(x => x.confirmed !== 1);
  if (next) rvGoTo(list.indexOf(next));
  else { state.reviewIdx = list.length; render(); }
}

function restaurerVersionIA(cle) {
  const c = currentRedComp();
  if (!c) return;
  delete state.secDrafts[draftKey(c.id, cle)];
  render();
}

async function retoucherSection(cle, mode) {
  const c = currentRedComp();
  const r = state.redaction;
  if (!c || !r || state.retoucheBusy) return;
  const sec = orderedSections(r.sections).find(s => s.cle === cle);
  const texte = sec ? String(sectionTexte(c, sec)).trim() : '';
  if (!texte) return;
  state.retoucheBusy = cle + '|' + mode;
  render();
  try {
    const out = await apiJson(`/api/components/${c.id}/reformuler`, { method: 'POST', body: JSON.stringify({ texte, mode }) });
    if (out && out.source === 'inchange') state.revisionFlashError = "IA indisponible : le texte n'a pas été retouché.";
    else if (out && out.texte) state.secDrafts[draftKey(c.id, cle)] = out.texte;
  } catch (e) {
    state.revisionFlashError = e.message || 'La retouche a échoué.';
  }
  state.retoucheBusy = null;
  render();
}

// Donnée chiffrée corrigée depuis la rédaction : on enregistre, on recalcule
// le fonds et on régénère les sections déterministes sans repasser par l'IA.
async function saveDonneeRedaction(field, raw) {
  const c = currentRedComp();
  if (!c) return;
  const v = field === 'install_year' ? parseYear(raw) : parseNum(raw);
  if ((c[field] == null ? null : Number(c[field])) === v) return;
  await patchComponent(c.id, { [field]: v }, { refetchProjection: true });
  await regenererSansIA(c.id);
  loadVerifications();
}

async function regenererSansIA(compId) {
  try {
    const res = await apiRaw(`/api/components/${compId}/redaction`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reutiliser: true }) });
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !Array.isArray(data.sections)) return;
    state.redactionCache[compId] = data;
    const cur = currentRedComp();
    if (cur && String(cur.id) === String(compId)) state.redaction = data;
    render();
  } catch (e) { /* le texte précédent reste affiché */ }
}

async function setCoteRapport(cote) {
  const c = currentRedComp();
  if (!c) return;
  const actuelle = coteRapportInfo(state.redaction && state.redaction.coteRapport);
  if (actuelle && actuelle.key === cote) return;
  const rating = cote === 'Bon' ? (c.rating === 2 ? 2 : 1) : cote === 'Passable' ? 3 : 4;
  await patchComponent(c.id, { rating }, { refetchProjection: true });
  await regenererSansIA(c.id);
  loadVerifications();
}

// Mode document : génère les textes absents du cache, quelques-uns à la fois.
async function genererTextesManquants() {
  if (state.docGenBusy) return;
  const todo = orderedComponents().filter(c => !state.redactionCache[c.id] && c.done);
  if (!todo.length) return;
  state.docGenBusy = { fait: 0, total: todo.length };
  render();
  let i = 0;
  const ouvrier = async () => {
    while (i < todo.length && state.docGenBusy) {
      const c = todo[i++];
      try {
        const res = await apiRaw(`/api/components/${c.id}/redaction`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
        const data = res.ok ? await res.json() : null;
        if (data && Array.isArray(data.sections)) state.redactionCache[c.id] = data;
      } catch (e) { /* on passe à la suivante */ }
      if (state.docGenBusy) { state.docGenBusy.fait++; render(); }
    }
  };
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
  state.docGenBusy = null;
  render();
  loadVerifications();
}

async function confirmerDepuisDocument(id) {
  const c = componentById(id);
  const r = state.redactionCache[id];
  if (!c) return;
  const st = compStatuts(c);
  (r ? sectionsActives(r) : []).forEach(s => { st[s.cle] = 'valide'; });
  const body = { confirmed: 1, statuts: JSON.stringify(st) };
  if (r) {
    const note = noteRedaction(c, r);
    if (note) body.note = note;
  }
  await patchComponent(id, body);
  const etatSec = r && orderedSections(r.sections).find(s => s && s.cle === 'etat');
  const etat = etatSec ? String(sectionTexte(c, etatSec) || '').trim() : '';
  if (etat.length >= 40) {
    apiJson(`/api/components/${id}/redaction`, { method: 'PATCH', body: JSON.stringify({ texte_retenu: etat, valide: true }) }).catch(() => {});
  }
}

/* ---------- Carnet d'entretien ---------- */

async function loadTaches() {
  if (!state.dossierId) return;
  const id = state.dossierId;
  state.tachesLoading = true;
  render();
  try {
    const data = await apiJson(`/api/dossiers/${id}/taches`);
    if (state.dossierId !== id) return;
    state.taches = (data && data.taches) || [];
    state.tachesLoaded = true;
  } catch (e) {
    state.tachesError = e.message || 'Impossible de charger le carnet.';
  }
  state.tachesLoading = false;
  render();
}

function goCarnet() {
  if (!state.dossierId) return;
  leaveReviewIA();
  state.screen = 'carnet';
  state.tacheSel = null;
  state.tacheNew = null;
  loadTaches();
}

async function suggererTaches() {
  if (state.suggestBusy) return;
  state.suggestBusy = true; render();
  try {
    const data = await apiJson(`/api/dossiers/${state.dossierId}/taches/suggerer`, { method: 'POST', body: '{}' });
    state.taches = (data && data.taches) || state.taches;
    state.carnetView = 'confirmer';
  } catch (e) {
    state.revisionFlashError = e.message || 'Les suggestions ont échoué.';
  }
  state.suggestBusy = false;
  render();
}

function tacheFormValues() {
  const val = id => { const el = document.getElementById(id); return el ? el.value : undefined; };
  const rp = document.querySelector('[data-role="tache-realise"].on');
  return {
    nom: (val('tkNom') || '').trim(),
    component_id: val('tkComp') || null,
    frequence_mois: val('tkFreq') ? Number(val('tkFreq')) : null,
    derniere: (val('tkDerniere') || '').trim() || null,
    prochaine: (val('tkProchaine') || '').trim() || null,
    realise_par: rp ? rp.getAttribute('data-val') : null,
  };
}

async function saveTache(statut) {
  const v = tacheFormValues();
  if (!v.nom) { state.revisionFlashError = 'Nommez la tâche.'; render(); return; }
  try {
    if (state.tacheNew) {
      const body = Object.assign({}, v, { statut: statut || 'confirmee', source: 'bureau' });
      const t = await apiJson(`/api/dossiers/${state.dossierId}/taches`, { method: 'POST', body: JSON.stringify(body) });
      state.tacheNew = null;
      state.tacheSel = t && t.id;
    } else if (state.tacheSel) {
      const body = Object.assign({}, v);
      delete body.component_id;
      if (statut) body.statut = statut;
      // Une échéance laissée vide est recalculée par le serveur.
      if (!body.prochaine) delete body.prochaine;
      await apiJson(`/api/taches/${state.tacheSel}`, { method: 'PATCH', body: JSON.stringify(body) });
      if (statut === 'rejetee') state.tacheSel = null;
    }
    await loadTaches();
  } catch (e) {
    state.revisionFlashError = e.message || "La tâche n'a pas pu être enregistrée.";
    render();
  }
}

async function supprimerTache() {
  if (!state.tacheSel) return;
  try {
    await apiJson(`/api/taches/${state.tacheSel}`, { method: 'DELETE' });
    state.tacheSel = null;
    await loadTaches();
  } catch (e) {
    state.revisionFlashError = e.message || 'Suppression impossible.';
    render();
  }
}

async function confirmerToutesSuggestions() {
  const sugg = state.taches.filter(t => t.statut === 'suggeree');
  for (const t of sugg) {
    try { await apiJson(`/api/taches/${t.id}`, { method: 'PATCH', body: JSON.stringify({ statut: 'confirmee' }) }); } catch (e) { /* on continue */ }
  }
  await loadTaches();
}

// Années où une tâche tombe, à partir de sa prochaine échéance et de sa fréquence.
function anneesTache(t, annees) {
  const f = Number(t.frequence_mois);
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(String(t.prochaine || ''));
  const out = {};
  if (!m) return out;
  let y = Number(m[1]), mo = m[2] ? Number(m[2]) : 1;
  const fin = annees[annees.length - 1];
  let garde = 0;
  while (y <= fin && garde++ < 400) {
    if (y >= annees[0]) out[y] = (out[y] || 0) + 1;
    if (!f) break;
    mo += f;
    while (mo > 12) { mo -= 12; y++; }
  }
  return out;
}

function formatMoneyCompact(n) {
  if (n == null || isNaN(n)) return '—';
  if (Math.abs(n) >= 1000000) return (n / 1000000).toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' M$';
  return fmt(n) + ' $';
}


function loadCurrentReviewComponent() {
  state.attentionOpen = false;
  loadReviewPhotosForCurrent();
  loadRedactionForCurrent();
}

async function loadReviewPhotosForCurrent() {
  revokeReviewPhotos();
  const list = orderedComponents();
  const idx = state.reviewIdx;
  if (idx >= list.length) { render(); return; }
  const comp = list[idx];
  state.reviewPhotosLoading = true;
  render();
  const tags = ['Vue générale', 'Détail', 'Défaut', 'Contexte'];
  const loaded = [];
  try {
    const full = await apiJson(`/api/components/${comp.id}`);
    const photos = Array.isArray(full.photos) ? full.photos : [];
    for (let i = 0; i < photos.length; i++) {
      try {
        const res = await apiRaw(`/api/photos/${photos[i].id}/file`);
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          state.reviewObjectUrls.push(url);
          loaded.push({ id: photos[i].id, tag: photos[i].tag || tags[i] || ('Photo ' + (i + 1)), url });
        }
      } catch (e) { /* skip this photo */ }
    }
  } catch (e) { /* no photos available */ }
  state.reviewPhotos = loaded;
  state.reviewPhotosLoading = false;
  render();
}

// La rédaction des quatre sous-sections est produite par le serveur
// (POST /api/components/:id/redaction) : l'écran et le .docx ne peuvent pas diverger.
async function loadRedactionForCurrent(opts) {
  opts = opts || {};
  const list = orderedComponents();
  const comp = list[state.reviewIdx];
  state.redaction = null;
  state.redactionError = null;
  state.redactionMissing = false;
  if (!comp) { render(); return; }
  if (!opts.force && state.redactionCache[comp.id]) {
    state.redaction = state.redactionCache[comp.id];
    state.redactionLoading = false;
    render();
    return;
  }
  state.redactionLoading = true;
  render();
  const requestedId = comp.id;
  try {
    const res = await apiRaw(`/api/components/${comp.id}/redaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    // La composante affichée a pu changer pendant l'appel.
    const current = orderedComponents()[state.reviewIdx];
    if (!current || String(current.id) !== String(requestedId)) return;
    if (res.status === 404) {
      state.redactionMissing = true;
      state.redactionLoading = false;
      render();
      return;
    }
    if (!res.ok) throw new Error((data && data.error) || `Erreur ${res.status}`);
    if (!data || !Array.isArray(data.sections)) throw new Error('Réponse inattendue du générateur de rédaction.');
    state.redaction = data;
    state.redactionCache[comp.id] = data;
  } catch (e) {
    state.redactionError = e.message || 'La rédaction n\'a pas pu être générée.';
  }
  state.redactionLoading = false;
  render();
}

function rvGoTo(idx) {
  const list = orderedComponents();
  state.reviewIdx = Math.max(0, Math.min(idx, list.length));
  loadCurrentReviewComponent();
}
function rvPrev() { if (state.reviewIdx > 0) rvGoTo(state.reviewIdx - 1); }
function rvSkip() { rvGoTo(state.reviewIdx + 1); }

async function doPublish() {
  if (state.publishing) return;
  state.publishing = true;
  state.publishError = null;
  render();
  try {
    const iso = new Date().toISOString();
    await apiJson(`/api/dossiers/${state.dossierId}`, { method: 'PATCH', body: JSON.stringify({ published_at: iso }) });
    state.dossier = Object.assign({}, state.dossier, { published_at: iso });
    state.publishing = false;
    render();
  } catch (e) {
    state.publishing = false;
    state.publishError = e.message || 'Erreur lors de la publication.';
    render();
  }
}

async function downloadReport(kind) {
  const ext = kind === 'docx' ? 'docx' : 'xlsx';
  try {
    const res = await apiRaw(`/api/dossiers/${state.dossierId}/report.${ext}`);
    if (!res.ok) throw new Error('Téléchargement impossible.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const dossierNo = (state.dossier && state.dossier.dossier_no) || 'dossier';
    const suffix = kind === 'docx' ? 'etude-fonds' : 'durees-vie';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dossierNo}-${suffix}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    state.revisionFlashError = e.message || 'Erreur de téléchargement.';
    render();
  }
}

// ---------------------------------------------------------------
// Documents du conseil d'administration
// Chaque document déposé est lu une fois par l'IA côté serveur :
// catégorie, résumé et faits sont conservés et réinjectés dans la
// rédaction des composantes qu'ils concernent.
// ---------------------------------------------------------------
const DOC_ACCEPT = '.pdf,.docx,.txt,.csv,.md,.jpg,.jpeg,.png,.webp,.gif';

async function loadDocuments(id) {
  state.documentsLoading = true;
  state.documentsError = null;
  try {
    const data = await apiJson(`/api/dossiers/${id}/documents`);
    if (state.dossierId !== id) return;
    state.documents = (data && data.documents) || [];
    state.docCategories = (data && data.categories) || {};
  } catch (e) {
    if (state.dossierId !== id) return;
    state.documentsError = e.message || 'Impossible de charger les documents.';
  }
  state.documentsLoading = false;
  render();
}

// Un document ajouté ou retiré change ce que l'IA sait de l'immeuble : les
// rédactions déjà servies dans cette session ne reflètent plus les documents.
function documentsChanged() {
  state.redactionCache = {};
}

async function uploadDocuments(files) {
  const id = state.dossierId;
  const list = Array.from(files || []);
  if (!id || list.length === 0) return;
  state.docsOpen = true;
  for (const f of list) state.docUploads.push(f.name);
  render();
  // Un à la fois : chaque dépôt attend la lecture par l'IA, et l'ingénieur voit
  // les documents arriver un par un plutôt qu'un long silence.
  for (const f of list) {
    try {
      const fd = new FormData();
      fd.append('file', f);
      const res = await apiRaw(`/api/dossiers/${id}/documents`, { method: 'POST', body: fd });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) throw new Error((data && data.error) || `Erreur ${res.status}`);
      if (state.dossierId === id) {
        state.documents.unshift(data);
        if (data.statut === 'analyse') state.docExpanded[data.id] = true;
      }
      documentsChanged();
    } catch (e) {
      state.documentsError = `${f.name} : ${e.message || 'dépôt impossible.'}`;
    }
    state.docUploads.splice(state.docUploads.indexOf(f.name), 1);
    render();
  }
}

function replaceDocument(doc) {
  const i = state.documents.findIndex(d => d.id === doc.id);
  if (i >= 0) state.documents[i] = doc;
}

async function reanalyseDocument(docId) {
  state.docBusy[docId] = true;
  state.documentsError = null;
  render();
  try {
    replaceDocument(await apiJson(`/api/dossiers/${state.dossierId}/documents/${docId}/analyse`, { method: 'POST' }));
    documentsChanged();
  } catch (e) {
    state.documentsError = e.message || "Nouvelle analyse impossible.";
  }
  delete state.docBusy[docId];
  render();
}

async function setDocumentCategory(docId, categorie) {
  try {
    replaceDocument(await apiJson(`/api/dossiers/${state.dossierId}/documents/${docId}`, { method: 'PATCH', body: JSON.stringify({ categorie }) }));
    documentsChanged();
  } catch (e) {
    state.documentsError = e.message || 'Changement de catégorie impossible.';
  }
  render();
}

async function deleteDocument(docId) {
  const doc = state.documents.find(d => d.id === docId);
  if (!window.confirm(`Retirer « ${(doc && (doc.titre || doc.filename)) || 'ce document'} » du dossier ? L'IA n'en tiendra plus compte.`)) return;
  try {
    await apiJson(`/api/dossiers/${state.dossierId}/documents/${docId}`, { method: 'DELETE' });
    state.documents = state.documents.filter(d => d.id !== docId);
    documentsChanged();
  } catch (e) {
    state.documentsError = e.message || 'Suppression impossible.';
  }
  render();
}

async function openDocumentFile(docId) {
  // La route exige le jeton : on passe par un blob plutôt qu'un lien direct.
  const win = window.open('', '_blank');
  try {
    const res = await apiRaw(`/api/dossiers/${state.dossierId}/documents/${docId}/file`);
    if (!res.ok) throw new Error('Fichier introuvable.');
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    if (win) win.close();
    state.documentsError = e.message || 'Ouverture impossible.';
    render();
  }
}

function docIcon(doc) {
  const n = String(doc.filename || '').toLowerCase();
  if (n.endsWith('.pdf')) return 'file-text';
  if (/\.(jpe?g|png|webp|gif)$/.test(n)) return 'image';
  if (/\.(csv)$/.test(n)) return 'table-2';
  return 'file';
}
function docSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' Ko';
  return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
}

function docRowHtml(doc) {
  const busy = !!state.docBusy[doc.id];
  const open = !!state.docExpanded[doc.id];
  const faits = Array.isArray(doc.faits) ? doc.faits : [];
  let statut;
  if (busy) statut = `<span class="doc-status busy"><i data-lucide="loader-2" class="spin"></i>Analyse…</span>`;
  else if (doc.statut === 'analyse') statut = `<span class="doc-status ok"><i data-lucide="sparkles"></i>${faits.length} fait${faits.length > 1 ? 's' : ''}</span>`;
  else if (doc.statut === 'erreur') statut = `<span class="doc-status err" title="${escapeHtml(doc.erreur || '')}"><i data-lucide="alert-triangle"></i>Non analysé</span>`;
  else statut = `<span class="doc-status"><i data-lucide="clock"></i>En attente</span>`;
  const cats = state.docCategories || {};
  const options = Object.keys(cats).map(k => `<option value="${k}" ${k === doc.categorie ? 'selected' : ''}>${escapeHtml(cats[k])}</option>`).join('');
  return `
  <div class="doc-row ${open ? 'open' : ''}">
    <div class="doc-main">
      <div class="doc-icon"><i data-lucide="${docIcon(doc)}"></i></div>
      <button class="doc-title-btn" data-action="toggle-doc" data-id="${doc.id}">
        <div class="doc-title">${escapeHtml(doc.titre || doc.filename)}</div>
        <div class="doc-sub">${escapeHtml(doc.filename)}${doc.size ? ' · ' + docSize(doc.size) : ''}${doc.date_document ? ' · ' + escapeHtml(doc.date_document) : ''}</div>
      </button>
      <select class="doc-cat" data-role="doc-cat" data-id="${doc.id}" title="${doc.categorie_manuelle ? 'Catégorie choisie manuellement' : 'Catégorie proposée par l’IA — modifiable'}">
        ${doc.categorie ? '' : '<option value="" selected>Catégorie…</option>'}${options}
      </select>
      ${statut}
      <div class="doc-actions">
        <button class="icon-btn sm" data-action="open-doc" data-id="${doc.id}" title="Ouvrir le fichier"><i data-lucide="external-link"></i></button>
        <button class="icon-btn sm" data-action="reanalyse-doc" data-id="${doc.id}" title="Relancer l'analyse IA" ${busy ? 'disabled' : ''}><i data-lucide="refresh-cw"></i></button>
        <button class="icon-btn sm" data-action="delete-doc" data-id="${doc.id}" title="Retirer du dossier"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
    ${open ? `
    <div class="doc-detail">
      ${doc.statut === 'erreur' ? `<div class="doc-err">${escapeHtml(doc.erreur || 'Analyse impossible.')}</div>` : ''}
      ${doc.resume ? `<p class="doc-resume">${escapeHtml(doc.resume)}</p>` : ''}
      ${faits.length ? `
      <div class="doc-faits-head">Faits retenus pour l'analyse</div>
      <ul class="doc-faits">
        ${faits.map(f => `<li>${f.annee ? `<span class="doc-annee">${f.annee}</span>` : ''}<span>${escapeHtml(f.texte)}</span>${f.uniformat ? `<span class="doc-code">${escapeHtml(f.uniformat)}</span>` : ''}</li>`).join('')}
      </ul>` : (doc.statut === 'analyse' ? `<div class="doc-empty">Aucun fait exploitable n'a été trouvé dans ce document.</div>` : '')}
    </div>` : ''}
  </div>`;
}

function documentsPanelHtml() {
  const docs = state.documents || [];
  const analysed = docs.filter(d => d.statut === 'analyse');
  const nFaits = analysed.reduce((n, d) => n + (Array.isArray(d.faits) ? d.faits.length : 0), 0);
  const uploading = state.docUploads.length;
  const sub = docs.length
    ? `${docs.length} document${docs.length > 1 ? 's' : ''} · ${nFaits} fait${nFaits > 1 ? 's' : ''} utilisé${nFaits > 1 ? 's' : ''} par l'IA pour la rédaction`
    : 'Carnet d’entretien, étude antérieure, rapports, factures, procès-verbaux…';
  const head = `
    <button class="imm-head" data-action="toggle-docs" aria-expanded="${state.docsOpen ? 'true' : 'false'}">
      <div class="imm-head-icon" style="background:var(--orange-wash);color:var(--accent-press)"><i data-lucide="folder-open"></i></div>
      <div style="flex:1">
        <div class="imm-head-title">Documents du conseil d'administration</div>
        <div class="imm-head-sub">${sub}</div>
      </div>
      ${uploading ? `<span class="doc-status busy"><i data-lucide="loader-2" class="spin"></i>${uploading} en analyse</span>` : ''}
      <i data-lucide="${state.docsOpen ? 'chevron-up' : 'chevron-down'}" style="color:var(--ink-500)"></i>
    </button>`;
  if (!state.docsOpen) return `<div class="imm-panel">${head}</div>`;
  return `
  <div class="imm-panel open">
    ${head}
    <div class="imm-body">
      ${state.documentsError ? errorBanner(state.documentsError) : ''}
      <label class="doc-drop ${state.docDragging ? 'drag' : ''}" data-role="doc-drop">
        <input type="file" data-role="doc-input" accept="${DOC_ACCEPT}" multiple hidden>
        <i data-lucide="upload-cloud"></i>
        <div class="doc-drop-t">Déposez les documents remis par le CA, ou <u>parcourez</u></div>
        <div class="doc-drop-s">PDF, Word (.docx), images, texte ou CSV · 25 Mo max. Chaque document est lu une fois par l'IA, classé, et ses faits (travaux, années, coûts, déficiences) alimentent la rédaction.</div>
      </label>
      ${state.docUploads.map(n => `
      <div class="doc-row pending"><div class="doc-main">
        <div class="doc-icon"><i data-lucide="loader-2" class="spin"></i></div>
        <div style="flex:1;min-width:0"><div class="doc-title">${escapeHtml(n)}</div><div class="doc-sub">Lecture et classement par l'IA…</div></div>
      </div></div>`).join('')}
      ${state.documentsLoading && docs.length === 0 ? spinnerBlock('Chargement des documents…') : ''}
      ${docs.map(docRowHtml).join('')}
      <div class="imm-foot">Les faits tirés des documents sont cités comme tels au rapport (« selon les documents fournis par l'administration ») et ne remplacent jamais le constat de visite. Un document classé « Carnet d'entretien » est aussi pris en compte à la section 1.4 et dans la mention de révision du carnet.</div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------
// Render
// ---------------------------------------------------------------
function render() {
  let html;
  try {
    if (state.booting) html = renderBooting();
    else if (state.screen === 'login') html = renderLogin();
    else html = renderShell();
  } catch (err) {
    console.error(err);
    html = '<div class="empty-state">Une erreur inattendue est survenue. Rechargez la page.</div>';
  }
  const app = document.getElementById('app');
  // Le re-rendu complet remplace le DOM : on mémorise le champ actif (et le
  // curseur) pour que l'édition en cours survive à un rendu déclenché ailleurs.
  const active = document.activeElement;
  const activeId = active && active.id ? active.id : null;
  let selStart = null, selEnd = null;
  if (active && typeof active.selectionStart === 'number') {
    selStart = active.selectionStart; selEnd = active.selectionEnd;
  }
  app.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
  if (activeId) {
    const el = document.getElementById(activeId);
    if (el && typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true });
        if (selStart != null && typeof el.setSelectionRange === 'function') el.setSelectionRange(selStart, selEnd);
      } catch (e) { /* champ non focusable après re-rendu */ }
    }
  }
}

function renderBooting() {
  return `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--ink-050)">${spinnerBlock('Chargement…')}</div>`;
}

function renderLogin() {
  return `
  <div class="login-wrap">
    <div class="login-dark">
      <div class="login-brand"><img src="../assets/logo-mark.png" alt=""><span>Condo Strat<span style="color:var(--orange)">é</span>gis</span></div>
      <div>
        <div class="login-eyebrow">Console de révision</div>
        <h1 class="login-title">Des chiffres,<br>pas des <span style="color:var(--orange)">promesses</span></h1>
        <p class="login-lead">Relisez les données du terrain, ajustez le calcul du fonds de prévoyance et générez les rapports finaux.</p>
      </div>
      <div class="login-foot">Étude de fonds de prévoyance · Québec</div>
    </div>
    <div class="login-right">
      <form class="login-form" id="login-form" novalidate>
        <h2>Connexion</h2>
        <p>Accès réservé aux ingénieurs.</p>
        ${state.loginError ? `<div class="login-error">${escapeHtml(state.loginError)}</div>` : ''}
        <label class="field-label" for="login-email">Courriel</label>
        <div class="field-box"><i data-lucide="mail"></i><input id="login-email" data-role="login-email" name="email" type="email" autocomplete="username" placeholder="prenom.nom@condostrategis.ca" value="${escapeHtml(state.loginEmail || '')}" required></div>
        <label class="field-label" for="login-password">Mot de passe</label>
        <div class="field-box"><i data-lucide="lock"></i><input id="login-password" data-role="login-password" name="password" type="password" autocomplete="current-password" placeholder="Mot de passe" value="${escapeHtml(state.loginPassword || '')}" required></div>
        <button type="submit" class="btn-primary" style="width:100%" ${state.loginLoading ? 'disabled' : ''}>${state.loginLoading ? 'Connexion…' : 'Se connecter'}<i data-lucide="${state.loginLoading ? 'loader-2' : 'arrow-right'}" class="${state.loginLoading ? 'spin' : ''}"></i></button>
        <div class="login-forgot">Mot de passe oublié ?</div>
      </form>
    </div>
  </div>`;
}

function railHtml() {
  const items = [
    { key: 'dossiers', label: 'Dossiers', icon: 'folder', disabled: false },
    { key: 'clients', label: 'Clients', icon: 'users', disabled: true },
    { key: 'carnet', label: "Carnet d'entretien", icon: 'calendar-clock', disabled: !state.dossierId, action: 'go-carnet' },
    { key: 'modeles', label: 'Modèles', icon: 'file-stack', disabled: true },
  ];
  const dossiersActive = ['dossiers', 'revision', 'publier', 'redaction'].includes(state.screen);
  const initials = initialsOf(state.user && state.user.name);
  return `
  <div class="rail">
    <div class="rail-brand"><img src="${state.companyLogoUrl || '../assets/logo-mark.png'}" alt=""><span>${escapeHtml((state.user && state.user.company && state.user.company.name) || 'Condo Stratégis')}</span></div>
    <div class="rail-section-label">Console bureau</div>
    ${items.map(n => {
      const active = (n.key === 'dossiers' && dossiersActive) || (n.key === 'carnet' && state.screen === 'carnet');
      const titre = n.key === 'carnet' ? 'Ouvrez un dossier pour consulter son carnet' : 'Bientôt disponible';
      return `<button class="rail-nav-item ${active ? 'active' : ''}" ${n.disabled ? `disabled title="${titre}"` : `data-action="${n.action || 'go-dossiers'}"`}><i data-lucide="${n.icon}"></i><span class="label">${n.label}</span></button>`;
    }).join('')}
    <div class="rail-footer">
      <div class="rail-user-row">
        <div class="avatar-badge">${initials}</div>
        <div class="rail-user-info">
          <div class="rail-user-name">${escapeHtml((state.user && state.user.name) || 'Utilisateur')}</div>
          <div class="rail-user-sub">${escapeHtml((state.user && state.user.email) || '')}</div>
        </div>
        <button class="btn-logout" data-action="logout" title="Déconnexion"><i data-lucide="log-out"></i></button>
      </div>
    </div>
  </div>`;
}

function renderShell() {
  let main = '';
  if (state.screen === 'dossiers') main = renderDossiers();
  else if (state.screen === 'revision') main = renderRevision();
  else if (state.screen === 'publier') main = renderPublier();
  else if (state.screen === 'redaction') main = renderRedaction();
  else if (state.screen === 'carnet') main = renderCarnet();
  return `<div class="shell">${railHtml()}<div class="main">${main}</div></div>`;
}

function renderDossiers() {
  if (state.dossiersLoading && state.dossiers.length === 0) {
    return `<div class="page-pad">${spinnerBlock('Chargement des dossiers…')}</div>`;
  }
  const rows = state.dossiers.map(enrichDossier);
  const reviewCount = rows.filter(d => d._reviewReady).length;
  const fieldCount = rows.filter(d => d._pct < 100).length;
  const allCount = rows.length;
  const filtered = rows.filter(d => {
    if (state.filter === 'review') return d._reviewReady;
    if (state.filter === 'field') return d._pct < 100;
    return true;
  });
  return `
  <div class="page-pad">
    <div class="eyebrow-orange">Tableau de bord</div>
    <h1 class="page-title">Dossiers</h1>
    <p class="page-lead">Révisez les données du terrain, ajustez le fonds de prévoyance et générez les rapports.</p>
    ${state.dossiersError ? errorBanner(state.dossiersError, 'retry-dossiers') : ''}
    <div class="filters-row">
      <button class="chip ${state.filter === 'review' ? 'active' : ''}" data-action="filter" data-filter="review">Prêts pour révision · ${reviewCount}</button>
      <button class="chip ${state.filter === 'field' ? 'active' : ''}" data-action="filter" data-filter="field">En cours sur le terrain · ${fieldCount}</button>
      <button class="chip ${state.filter === 'all' ? 'active' : ''}" data-action="filter" data-filter="all">Tous · ${allCount}</button>
    </div>
    <div class="dossiers-table">
      <div class="dt-row dt-head"><div>Syndicat</div><div>Dossier</div><div>Documentées</div><div>Statut</div><div></div></div>
      ${filtered.length === 0 ? `<div class="empty-state">Aucun dossier dans cette catégorie.</div>` : filtered.map(d => `
      <div class="dt-row">
        <div><div class="dt-name">${escapeHtml(d.name || '—')}</div><div class="dt-sub">${escapeHtml(d.address || '')}${d.address && d.units ? ' · ' : ''}${d.units ? d.units + ' unités' : ''}</div></div>
        <div class="dt-no">${escapeHtml(d.dossier_no || '—')}</div>
        <div class="dt-doc">
          <div class="prog-track"><div class="prog-fill" style="background:${d._barColor};width:${d._pct}%"></div></div>
          <span class="dt-doc-label">${d.stats ? d.stats.done + '/' + d.stats.total : '—'}</span>
        </div>
        <div><span class="status-badge" style="background:${d._statusBg};color:${d._statusColor}">${d._statusLabel}</span></div>
        <div><button class="btn-row-action ${d._reviewReady ? 'primary' : ''}" data-action="open-dossier" data-id="${d.id}">${d._reviewReady ? 'Réviser' : 'Ouvrir'}</button></div>
      </div>`).join('')}
    </div>
  </div>`;
}

function saveIndicatorHtml() {
  if (state.saveStatus === 'saving') return `<span class="save-indicator saving"><i data-lucide="loader-2" class="spin" style="width:14px;height:14px"></i>Enregistrement…</span>`;
  if (state.saveStatus === 'error') return `<span class="save-indicator error"><i data-lucide="alert-circle" style="width:14px;height:14px"></i>Échec de l'enregistrement</span>`;
  return `<span class="save-indicator saved"><i data-lucide="check-circle-2" style="width:14px;height:14px"></i>${state.saveStatus === 'saved' ? 'Sauvegardé' : 'À jour'}</span>`;
}

function fundCardHtml(d, proj, params, excluded) {
  const horizon = params.projectionYears != null ? params.projectionYears : '—';
  // Le moteur expose désormais des scénarios de rattrapage (méthode maison) plutôt qu'une
  // cotisation constante unique : on met en avant le scénario recommandé et sa 1re année.
  const recommended = proj && Array.isArray(proj.scenarios) ? proj.scenarios.find(s => s.code === proj.recommendedCode) : null;
  const headline = recommended ? `${recommended.code} — ${recommended.label}` : (proj ? 'Aucun scénario ne suffit' : '—');
  const an1 = recommended && recommended.years && recommended.years[0] ? fmt(recommended.years[0].cotisation) + ' $' : '—';
  const soldeVal = d.current_fund_balance != null ? fmt(d.current_fund_balance) : '0';
  // Cotisation annuelle déjà perçue par le syndicat, à comparer avec celle du scénario.
  const cotisationVal = d.cotisation_annuelle != null ? fmt(d.cotisation_annuelle) : '';
  const methoTags = [
    { label: 'Inflation construction', val: params.inflationRate != null ? Math.round(params.inflationRate * 10000) / 100 : '—', unit: '%' },
    { label: 'Intérêt', val: params.interestRate != null ? Math.round(params.interestRate * 10000) / 100 : '—', unit: '%' },
    { label: 'Horizon', val: horizon, unit: ' ans + portion an 31' },
  ];
  return `
  <div class="fund-card">
    <div class="fund-top">
      <div style="flex:1">
        <div class="fund-top-eyebrow">Scénario recommandé</div>
        <div class="fund-total" style="font-size:22px">${escapeHtml(headline)}</div>
      </div>
      <div class="fund-side">
        <div class="fund-side-label">Cotisation an 1</div>
        <div class="fund-side-val">${an1}</div>
      </div>
    </div>
    <div class="fund-body">
      <div class="fund-stats-row">
        <div><div class="fund-stat-label">Solde actuel du fonds</div>
          <div class="solde-box"><input id="soldeInput" type="text" inputmode="numeric" data-role="solde-input" value="${soldeVal}"><span>$</span></div>
        </div>
        <div><div class="fund-stat-label">Cotisation annuelle actuelle</div>
          <div class="solde-box"><input type="text" inputmode="numeric" data-role="cotisation-input" value="${cotisationVal}"><span>$</span></div>
        </div>
      </div>
      ${excluded.length > 0 ? `
      <div class="excluded-banner">
        <div class="excluded-banner-head"><i data-lucide="alert-triangle"></i><span>${excluded.length} composante(s) exclue(s) du calcul — le fonds requis est sous-estimé.</span></div>
        <ul class="excluded-list">${excluded.map(e => `<li>${escapeHtml(e.name || 'Composante')} — ${escapeHtml(e.reason || 'raison inconnue')}</li>`).join('')}</ul>
      </div>` : ''}
      <div class="metho-section">
        <div class="metho-label">Hypothèses sourcées</div>
        <div class="metho-row">
          ${methoTags.map(m => `<div class="metho-tag"><div class="metho-tag-label">${m.label}</div><div class="metho-tag-val">${m.val}<span>${m.unit}</span></div></div>`).join('')}
        </div>
        ${params.inflationSource ? `<div class="metho-source">Inflation : ${escapeHtml(params.inflationSource)}</div>` : ''}
        ${params.interestSource ? `<div class="metho-source">Intérêt : ${escapeHtml(params.interestSource)}</div>` : ''}
      </div>
    </div>
  </div>`;
}

function scenarioCardsHtml(proj, selectedCode) {
  if (!proj || !Array.isArray(proj.scenarios) || !proj.scenarios.length) return '';
  return `
  <div class="scenario-section">
    <div class="comp-section-head">
      <span class="lbl">Comparaison des scénarios</span>
      <div class="rule"></div>
      <span class="hint">Total débours 30 ans : ${fmt(proj.totalDebours30Ans)} $ · portion future an 31 : ${fmt(proj.portionFutureAn31.total)} $ · total : ${fmt(proj.totalAvecPortionFuture)} $</span>
    </div>
    <div class="scenario-cards">
      ${proj.scenarios.map(s => {
        const active = s.code === selectedCode;
        return `
        <button class="scenario-card ${active ? 'active' : ''} ${s.meetsCriteria ? 'ok' : 'fail'}" data-action="select-scenario" data-code="${s.code}">
          <div class="scenario-card-head">
            <span class="scenario-code">${s.code}</span>
            <span class="scenario-badge ${s.meetsCriteria ? 'ok' : 'fail'}">${s.meetsCriteria ? 'Critères respectés' : 'Insuffisant'}</span>
          </div>
          <div class="scenario-label">${escapeHtml(s.label)}${s.approxime ? ' <span class="scenario-approx" title="Approximation — voir méthodologie">*</span>' : ''}</div>
          <div class="scenario-stats">
            <div><span class="k">An 1</span><span class="v">${fmt(s.years[0].cotisation)} $</span></div>
            <div><span class="k">Solde an 30</span><span class="v">${fmt(s.soldeFinAn30)} $</span></div>
            <div><span class="k">1re année négative</span><span class="v">${s.firstNegativeYear != null ? 'An ' + s.firstNegativeYear : '—'}</span></div>
          </div>
        </button>`;
      }).join('')}
    </div>
    ${proj.scenarios.some(s => s.approximationNote) ? `<div class="scenario-approx-note">* ${escapeHtml(proj.scenarios.find(s => s.approximationNote).approximationNote)}</div>` : ''}
  </div>`;
}

function executiveSummaryHtml(proj, selectedCode) {
  if (!proj || !Array.isArray(proj.scenarios) || !proj.scenarios.length) return '';
  const scenario = proj.scenarios.find(s => s.code === selectedCode) || proj.scenarios[0];
  const rows = scenario.years.map(y => `
    <div class="exec-row ${y.soldeFin < 0 ? 'negative' : ''}">
      <div class="exec-cell">${y.year}</div>
      <div class="exec-cell mono">${y.pctAugmentation.toFixed(1)} %</div>
      <div class="exec-cell mono right">${fmt(y.debours)} $</div>
      <div class="exec-cell mono right">${fmt(y.cotisation)} $</div>
      <div class="exec-cell mono right">${fmt(y.soldeFin)} $</div>
    </div>`).join('');
  return `
  <div class="exec-section">
    <div class="comp-section-head">
      <span class="lbl">Sommaire exécutif — ${scenario.code} — année par année</span>
      <div class="rule"></div>
      <span class="hint">Solde du fonds plancher à l'intérêt sur solde négatif</span>
    </div>
    <div class="exec-table">
      <div class="exec-row exec-head">
        <div class="exec-cell">Année</div>
        <div class="exec-cell">Augmentation</div>
        <div class="exec-cell right">Débours prévus</div>
        <div class="exec-cell right">Cotisation</div>
        <div class="exec-cell right">Solde fin d'année</div>
      </div>
      ${rows}
    </div>
  </div>`;
}

function reportsCardHtml(allConf, remaining) {
  if (allConf) {
    return `
    <div class="reports-card">
      <div class="reports-eyebrow">Rapports finaux</div>
      <button class="report-item" data-action="download-docx"><div class="report-icon"><i data-lucide="file-text"></i></div><div style="flex:1"><div class="report-name">Étude de fonds</div><div class="report-sub">Word · .docx</div></div><i data-lucide="download"></i></button>
      <button class="report-item" data-action="download-xlsx"><div class="report-icon green"><i data-lucide="table-2"></i></div><div style="flex:1"><div class="report-name">Durées de vie + carnet</div><div class="report-sub">Excel · .xlsx</div></div><i data-lucide="download"></i></button>
      <div class="reports-note ready"><i data-lucide="check-circle-2"></i>Texte confirmé — rapports générés et à jour à chaque édition.</div>
    </div>`;
  }
  return `
  <div class="reports-card">
    <div class="reports-eyebrow">Rapports finaux</div>
    <div class="report-item locked"><div class="report-icon locked"><i data-lucide="file-text"></i></div><div style="flex:1"><div class="report-name muted">Étude de fonds</div><div class="report-sub muted">Word · verrouillé</div></div><i data-lucide="lock"></i></div>
    <div class="report-item locked"><div class="report-icon locked"><i data-lucide="table-2"></i></div><div style="flex:1"><div class="report-name muted">Durées de vie + carnet</div><div class="report-sub muted">Excel · verrouillé</div></div><i data-lucide="lock"></i></div>
    <div class="reports-note locked"><i data-lucide="alert-circle"></i>Confirmez le texte des ${remaining} composante(s) restante(s) pour générer les rapports.</div>
  </div>`;
}

/* ---------- Tableau des composantes ---------- */

// Contrôle de cote : 1-4 + na, couleurs identiques à l'app terrain.
function ratingControlHtml(c) {
  const opts = RATINGS.map(r => {
    const on = c.rating === r.v;
    return `<button class="rt-opt ${on ? 'on' : ''}" data-action="set-rating" data-id="${c.id}" data-rating="${r.v}"
      title="${escapeHtml(r.v + ' · ' + r.label)}" aria-label="${escapeHtml(r.label)}"
      style="${on ? `background:${r.color};border-color:${r.color};color:#fff` : ''}">${r.v}</button>`;
  }).join('');
  const naOn = c.rating == null;
  const na = `<button class="rt-opt na ${naOn ? 'on' : ''}" data-action="set-rating" data-id="${c.id}" data-rating="na"
      title="${escapeHtml(RATING_NA.label)}" aria-label="${escapeHtml(RATING_NA.label)}"
      style="${naOn ? `background:${RATING_NA.color};border-color:${RATING_NA.color};color:#fff` : ''}">na</button>`;
  return `<div class="rt-ctrl">${opts}${na}</div>`;
}

function ratingPillHtml(c) {
  const r = ratingInfo(c.rating) || RATING_NA;
  return `<span class="rating-pill" style="background:${r.bg};color:${r.color}">${escapeHtml(r.pill)}</span>`;
}

function obsFieldHtml(c, field, label, placeholder) {
  const id = `obs_${c.id}_${field}`;
  return `<div class="obs-field">
    <label for="${id}">${escapeHtml(label)}</label>
    <textarea id="${id}" rows="2" data-role="comp-textarea" data-id="${c.id}" data-field="${field}"
      placeholder="${escapeHtml(placeholder)}">${escapeHtml(c[field] || '')}</textarea>
  </div>`;
}

function compDetailHtml(c) {
  const attrs = componentAttrs(c);
  const attrKeys = Object.keys(attrs);
  const posHtml = POSITIONS.map(pp => `<button class="seg-btn ${c.position === pp.v ? 'on' : ''}" data-action="set-facet" data-id="${c.id}" data-field="position" data-val="${pp.v}" title="${escapeHtml(pp.label)}">${pp.v}</button>`).join('');
  const empHtml = EMPLACEMENTS.map(pp => `<button class="seg-btn ${c.emplacement === pp.v ? 'on' : ''}" data-action="set-facet" data-id="${c.id}" data-field="emplacement" data-val="${pp.v}">${escapeHtml(pp.label)}</button>`).join('');
  return `
  <div class="comp-detail">
    <div class="comp-detail-col">
      <div class="detail-eyebrow">Observations</div>
      ${obsFieldHtml(c, 'observation', 'Observation', 'Ce qui a été constaté sur place…')}
      ${obsFieldHtml(c, 'cause_possible', 'Cause possible', 'Origine probable du constat…')}
      <div class="obs-field">
        <label for="obs_${c.id}_delai_suggere">Délai suggéré</label>
        <input id="obs_${c.id}_delai_suggere" class="detail-input" data-role="comp-text" data-id="${c.id}" data-field="delai_suggere"
          value="${escapeHtml(c.delai_suggere || '')}" placeholder="ex. à court terme">
      </div>
      ${obsFieldHtml(c, 'consequences', 'Conséquences', "Si rien n'est fait…")}
    </div>
    <div class="comp-detail-col">
      <div class="detail-eyebrow">Facettes</div>
      <div class="facet-block">
        <div class="facet-lbl">Position de façade</div>
        <div class="seg">${posHtml}</div>
      </div>
      <div class="facet-block">
        <div class="facet-lbl">Emplacement</div>
        <div class="seg">${empHtml}</div>
      </div>
      <div class="facet-block">
        <div class="facet-lbl"><label for="var_${c.id}">Variante de matériau ou de type</label></div>
        <input id="var_${c.id}" class="detail-input" data-role="comp-text" data-id="${c.id}" data-field="variante"
          value="${escapeHtml(c.variante || '')}" placeholder="ex. Modules de béton, Bois traité">
      </div>
      <div class="facet-block">
        <div class="facet-lbl">Code Uniformat II</div>
        <div class="uniformat-readonly">${c.uniformat_code ? escapeHtml(c.uniformat_code) : '—'}<span>non modifiable</span></div>
      </div>
      <div class="facet-block">
        <div class="facet-lbl">Attributs</div>
        ${attrKeys.length ? `<div class="attr-list">${attrKeys.map((k, i) => `
          <div class="attr-row">
            <span class="k">${escapeHtml(k)}</span>
            <input id="attr_${c.id}_${i}" class="v" data-role="attr-value" data-id="${c.id}" data-key="${escapeHtml(k)}" value="${escapeHtml(attrs[k])}" placeholder="—">
            <button class="del" data-action="attr-del" data-id="${c.id}" data-key="${escapeHtml(k)}" title="Retirer ${escapeHtml(k)}" aria-label="Retirer ${escapeHtml(k)}"><i data-lucide="x" style="width:13px;height:13px"></i></button>
          </div>`).join('')}</div>` : `<div class="attr-empty">Aucun attribut consigné au terrain.</div>`}
      </div>
    </div>
  </div>`;
}

function compRowHtml(c, excluded) {
  const noCost = c.replacement_cost == null;
  const noLife = c.useful_life_years == null;
  const excInfo = excluded.find(e => String(e.id) === String(c.id));
  const isExcluded = !!excInfo;
  const rep = replacementYear(c);
  const repColor = !rep ? 'var(--ink-400)' : rep.delta < 0 ? 'var(--accent-press)' : rep.delta <= 5 ? 'var(--orange)' : 'var(--ink-700)';
  const open = !!state.expanded[c.id];
  const facets = facetSuffix(c);
  const obsCount = ['observation', 'cause_possible', 'delai_suggere', 'consequences'].filter(f => c[f]).length;
  return `
  <div class="comp-row-wrap ${open ? 'open' : ''}">
    <div class="comp-grid comp-row">
      <div class="comp-inc" title="${isExcluded ? escapeHtml('Exclue du calcul : ' + (excInfo.reason || '')) : 'Incluse au calcul'}">
        <i data-lucide="${isExcluded ? 'square' : 'check-square'}" style="width:16px;height:16px;color:${isExcluded ? 'var(--ink-300)' : 'var(--green)'}"></i>
      </div>
      <div class="comp-cell comp-name">
        <div class="cn-line">${escapeHtml(c.name || '—')}${c.uniformat_code ? `<span class="uni-chip" title="Code Uniformat II">${escapeHtml(c.uniformat_code)}</span>` : ''}</div>
        ${facets ? `<div class="cn-facets">${escapeHtml(facets)}</div>` : ''}
      </div>
      <div class="comp-rating-cell">${ratingControlHtml(c)}</div>
      <div class="comp-r-cell">
        <button class="r-toggle ${c.r_flag ? 'on' : ''}" data-action="toggle-rflag" data-id="${c.id}" title="Marqueur R" aria-label="Marqueur R">R</button>
      </div>
      <div class="comp-cell mono right bordered editable" contenteditable="true" id="cell_year_${c.id}" data-role="year-cell" data-id="${c.id}">${c.install_year != null ? escapeHtml(c.install_year) : ''}</div>
      <div class="comp-cell mono right bordered editable" contenteditable="true" id="cell_life_${c.id}" data-role="life-cell" data-id="${c.id}" style="color:${noLife ? 'var(--orange)' : 'var(--ink-700)'}">${noLife ? 'à compléter' : c.useful_life_years + ' ans'}</div>
      <div class="comp-cell mono right bordered" style="color:${repColor};font-weight:600" title="Année de construction ou réparation + durée de vie utile">${rep ? rep.year : '—'}</div>
      <div class="comp-cell mono right bordered editable" contenteditable="true" id="cell_cost_${c.id}" data-role="cost-cell" data-id="${c.id}" style="color:${noCost ? 'var(--orange)' : 'var(--ink-800)'};font-weight:600">${noCost ? 'à compléter' : fmt(c.replacement_cost) + ' $'}</div>
      <div class="comp-photo-cell"><i data-lucide="${c.photos > 0 ? 'image' : 'camera-off'}" style="width:14px;height:14px;color:${c.photos > 0 ? 'var(--ink-600)' : 'var(--ink-300)'}"></i><span>${c.photos || 0}</span></div>
      <div class="comp-exp-cell">
        <button class="exp-btn ${obsCount ? 'has' : ''}" data-action="toggle-detail" data-id="${c.id}"
          title="${open ? 'Masquer' : 'Observations et facettes'}" aria-label="Observations et facettes">
          <i data-lucide="${open ? 'chevron-up' : 'chevron-down'}"></i>
        </button>
      </div>
    </div>
    ${open ? compDetailHtml(c) : ''}
  </div>`;
}

/* ---------- Fiche d'immeuble (lecture seule) ---------- */

function immRowHtml(label, value, muted) {
  return `<div class="imm-row"><div class="imm-q">${escapeHtml(label)}</div><div class="imm-a ${value == null ? 'none' : ''}">${value == null ? '—' : escapeHtml(value)}</div></div>`;
}

function batimentPanelHtml(d) {
  const count = batimentFilled();
  const head = `
    <button class="imm-head" data-action="toggle-batiment" aria-expanded="${state.batimentOpen ? 'true' : 'false'}">
      <div class="imm-head-icon"><i data-lucide="clipboard-list"></i></div>
      <div style="flex:1">
        <div class="imm-head-title">Fiche d'immeuble</div>
        <div class="imm-head-sub">${count ? count + ' réponse' + (count > 1 ? 's' : '') + ' consignée' + (count > 1 ? 's' : '') + ' au terrain' : 'Aucune réponse consignée au terrain pour l’instant'} · lecture seule</div>
      </div>
      <i data-lucide="${state.batimentOpen ? 'chevron-up' : 'chevron-down'}" style="color:var(--ink-500)"></i>
    </button>`;
  if (!state.batimentOpen) return `<div class="imm-panel">${head}</div>`;

  const docs = IMM_DOCS.map(([k, label]) => {
    const v = immVal('documents', k);
    return immRowHtml(label, v == null ? null : (IMM_DOC_VALS[v] || v));
  }).join('');

  const caracs = IMM_CARACS.map(cfg => {
    const v = immVal('caracteristiques', cfg.k);
    let disp = v;
    if (v != null && cfg.vals && cfg.vals[v]) disp = cfg.vals[v];
    else if (v != null && IMM_OUI_NON[v]) disp = IMM_OUI_NON[v];
    return immRowHtml(cfg.q, disp);
  }).join('');

  const rempl = IMM_REMPLACEMENTS.map(([k, label]) => immRowHtml(label, immVal('remplacements', k))).join('');
  const entr = IMM_ENTRETIENS.map(([k, label]) => immRowHtml(label, immVal('entretiens', k))).join('');

  const solde = d.current_fund_balance != null ? fmt(d.current_fund_balance) + ' $' : null;
  const cotis = d.cotisation_annuelle != null ? fmt(d.cotisation_annuelle) + ' $' : null;

  return `
  <div class="imm-panel open">
    ${head}
    <div class="imm-body">
      <div class="imm-section">
        <div class="imm-section-head"><span class="n">1</span>Documents à fournir avant la visite</div>
        ${docs}
      </div>
      <div class="imm-section">
        <div class="imm-section-head"><span class="n">2</span>Caractéristiques du bâtiment</div>
        ${caracs}
      </div>
      <div class="imm-section">
        <div class="imm-section-head"><span class="n">3</span>Années des derniers remplacements</div>
        ${rempl}
      </div>
      <div class="imm-section">
        <div class="imm-section-head"><span class="n">4</span>Dates des derniers entretiens</div>
        ${entr}
      </div>
      <div class="imm-section">
        <div class="imm-section-head"><span class="n">5</span>Solde et cotisation annuelle — FP</div>
        ${immRowHtml("Solde au fonds de prévoyance en début d'année", solde)}
        ${immRowHtml('Cotisation annuelle à ce fonds', cotis)}
      </div>
      <div class="imm-foot">Relevé saisi par l'inspecteur sur le terrain. Pour le corriger, passez par l'app d'inspection.</div>
    </div>
  </div>`;
}

function renderPublier() {
  const d = state.dossier;
  if (!d) return `<div class="rev-shell"><div class="page-pad"><div class="empty-state">Dossier introuvable.</div></div></div>`;
  const allConf = allConfirmed();
  const remaining = state.components.length - confirmedCount();
  const published = !!d.published_at;
  let body;
  if (published) {
    body = `
    <div class="pub-published">
      <div class="pub-icon-circle green"><i data-lucide="party-popper" style="width:30px;height:30px"></i></div>
      <h2>Étude publiée</h2>
      <p>Le syndicat ${escapeHtml(d.name || '')} a reçu l'avis par courriel. Sa plateforme est active : consultation de l'étude et suivi du carnet d'entretien.</p>
      <div style="display:flex;gap:11px;justify-content:center"><button class="btn-secondary" data-action="go-dossiers">Retour aux dossiers</button></div>
    </div>`;
  } else if (!allConf) {
    body = `
    <div class="pub-locked">
      <div class="pub-icon-circle"><i data-lucide="lock" style="width:28px;height:28px"></i></div>
      <h2>Révision à compléter</h2>
      <p>Les rapports Word et Excel ne sont pas générés tant que le texte de toutes les composantes n'est pas confirmé. Il reste <b>${remaining}</b> composante(s) à réviser.</p>
      <button class="btn-primary" data-action="go-reviewia"><i data-lucide="sparkles"></i>Poursuivre la révision</button>
    </div>`;
  } else {
    const deliverables = [
      { name: 'Étude de fonds de prévoyance', sub: 'Word · vérifié', icon: 'file-text', bg: 'var(--ink)', color: '#fff' },
      { name: 'Tableur durées de vie', sub: 'Excel · ' + state.components.length + ' composantes', icon: 'table-2', bg: 'var(--green)', color: '#fff' },
      { name: 'Accès plateforme client', sub: 'Espace syndicat en ligne', icon: 'monitor', bg: 'var(--ink-100)', color: 'var(--ink-700)' },
    ];
    body = `
    <div class="pub-ready">
      <div class="pub-ready-top">
        <div class="pub-section-eyebrow">Ce qui sera livré</div>
        ${deliverables.map(dl => `
        <div class="deliverable-row">
          <div class="deliverable-icon" style="background:${dl.bg};color:${dl.color}"><i data-lucide="${dl.icon}"></i></div>
          <div style="flex:1"><div class="deliverable-name">${dl.name}</div><div class="deliverable-sub">${dl.sub}</div></div>
          <i data-lucide="check-circle-2" style="color:var(--green)"></i>
        </div>`).join('')}
        <div class="pub-section-eyebrow" style="margin-top:22px">Destinataire</div>
        <div class="recipient-card">
          <div class="recipient-avatar">${initialsOf(d.name)}</div>
          <div style="flex:1"><div class="recipient-name">Syndicat ${escapeHtml(d.name || '')}</div><div class="recipient-sub">${d.units ? d.units + ' unités · ' : ''}${escapeHtml(d.address || '')}</div></div>
        </div>
      </div>
      ${state.publishError ? `<div style="padding:0 30px 16px">${errorBanner(state.publishError)}</div>` : ''}
      <div class="pub-footer">
        <div class="pub-footer-note">En publiant, les rapports passent en lecture seule et le client reçoit ses accès.</div>
        <button class="btn-primary" data-action="publish" ${state.publishing ? 'disabled' : ''}><i data-lucide="${state.publishing ? 'loader-2' : 'send'}" class="${state.publishing ? 'spin' : ''}"></i>${state.publishing ? 'Publication…' : 'Publier & activer le client'}</button>
      </div>
    </div>`;
  }
  return `
  <div class="rev-shell">
    ${dossierHeaderHtml('publication', { titre: 'Publier au client', actions: ' ' })}
    <div class="pub-body cscr">
      <div class="pub-container">${body}</div>
    </div>
  </div>`;
}

function coteRapportBlockHtml(redaction) {
  const raw = redaction ? redaction.coteRapport : null;
  const info = coteRapportInfo(raw);
  const label = info ? info.label : (raw ? String(raw) : 'Non déterminée');
  const style = info ? `background:${info.bg};color:${info.color}` : 'background:var(--ink-100);color:var(--ink-500)';
  return `<div class="cote-block">
    <div class="cote-k">Cote du rapport <span>échelle à 3 niveaux</span></div>
    <span class="cote-pill" style="${style}">${escapeHtml(label)}</span>
    ${info ? `<div class="cote-long">${escapeHtml(info.long)}</div>` : `<div class="cote-long muted">Aucune cote de rapport retournée par le générateur.</div>`}
  </div>`;
}

function redactionTableHtml(tbl) {
  if (!tbl || !Array.isArray(tbl.entetes) || !Array.isArray(tbl.lignes)) return '';
  return `<div class="rvia-table-wrap">
    <table class="rvia-table">
      <thead><tr>${tbl.entetes.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
      <tbody>${tbl.lignes.map(ln => `<tr>${(Array.isArray(ln) ? ln : [ln]).map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
  </div>`;
}

function redactionSectionHtml(sec, i) {
  const cle = sec && sec.cle ? sec.cle : '';
  const icon = SECTION_ICONS[cle] || 'file-text';
  const inactive = sec && sec.actif === false;
  const collapsed = inactive && !state.attentionOpen;
  const titre = (sec && sec.titre) || '';
  const color = inactive ? 'var(--ink-400)' : (cle === 'attention' ? 'var(--accent-press)' : 'var(--orange)');
  return `
  <div class="rvia-section ${inactive ? 'inactive' : ''} ${collapsed ? 'collapsed' : ''}">
    <div class="rvia-section-head" style="color:${color}">
      <i data-lucide="${icon}"></i><span>${escapeHtml(titre)}</span>
      ${inactive ? `<span class="rvia-inactive-tag">inactive</span>
      <button class="rvia-section-toggle" data-action="toggle-attention">${state.attentionOpen ? 'Masquer' : 'Afficher'}</button>` : ''}
    </div>
    <p class="rvia-section-text" id="secText_${i}" contenteditable="true" data-sec-text data-sec-cle="${escapeHtml(cle)}" data-sec-title="${escapeHtml(titre)}">${escapeHtml((sec && sec.texte) || '')}</p>
    ${redactionTableHtml(sec && sec.tableau)}
  </div>`;
}

function redactionBodyHtml() {
  if (state.redactionLoading) return spinnerBlock('Rédaction en cours…');
  if (state.redactionMissing) {
    return `<div class="rvia-unavailable">
      <i data-lucide="server-off"></i>
      <div class="t">Générateur de rédaction indisponible</div>
      <div class="b">Le service <code>POST /api/components/:id/redaction</code> n'est pas encore déployé sur ce serveur. Le texte du rapport sera affiché ici dès qu'il le sera — la révision des données de la composante reste possible sur l'écran précédent.</div>
      <button class="btn-secondary" data-action="retry-redaction"><i data-lucide="refresh-cw" style="width:15px;height:15px"></i>Réessayer</button>
    </div>`;
  }
  if (state.redactionError) {
    return `<div class="rvia-unavailable error">
      <i data-lucide="alert-triangle"></i>
      <div class="t">La rédaction n'a pas pu être générée</div>
      <div class="b">${escapeHtml(state.redactionError)}</div>
      <button class="btn-secondary" data-action="retry-redaction"><i data-lucide="refresh-cw" style="width:15px;height:15px"></i>Réessayer</button>
    </div>`;
  }
  const r = state.redaction;
  if (!r) return `<div class="rvia-unavailable"><i data-lucide="file-question"></i><div class="t">Aucune rédaction</div><div class="b">Aucun texte n'a été retourné pour cette composante.</div><button class="btn-secondary" data-action="retry-redaction"><i data-lucide="refresh-cw" style="width:15px;height:15px"></i>Générer</button></div>`;
  const sections = orderedSections(r.sections);
  return `
    <div class="rvia-hint">
      <i data-lucide="pencil"></i>
      <span>Texte produit par le serveur — le même que celui du rapport Word. Cliquez dans un paragraphe pour le corriger.</span>
      <button class="rvia-regen" data-action="regen-redaction" title="Régénérer"><i data-lucide="refresh-cw" style="width:13px;height:13px"></i>Régénérer</button>
    </div>
    ${sections.map(redactionSectionHtml).join('')}`;
}

/* ---------- En-tête de dossier et parcours en étapes ---------- */

function etapesDossier() {
  const d = state.dossier || {};
  const comps = state.components;
  const docs = comps.filter(c => c.done).length;
  const red = compteRedaction();
  const sugg = (state.taches || []).filter(t => t.statut === 'suggeree').length;
  const conf = (state.taches || []).filter(t => t.statut === 'confirmee').length;
  const terrainOk = comps.length > 0 && docs === comps.length;
  const redOk = red.total > 0 && red.valides === red.total;
  const carnetOk = state.tachesLoaded && conf > 0 && sugg === 0;
  return [
    { key: 'terrain', n: 1, label: 'Visite terrain', sub: `${docs}/${comps.length} composantes`, ok: terrainOk, action: 'go-revision' },
    { key: 'redaction', n: 2, label: "Rédaction de l'étude", sub: `${red.valides}/${red.total} textes validés`, ok: redOk, action: 'go-redaction' },
    { key: 'carnet', n: 3, label: "Carnet d'entretien", sub: !state.tachesLoaded ? 'Tâches récurrentes' : sugg ? `${sugg} tâche${sugg > 1 ? 's' : ''} à confirmer` : `${conf} tâche${conf > 1 ? 's' : ''}`, ok: carnetOk, action: 'go-carnet' },
    { key: 'fonds', n: 4, label: 'Fonds de prévoyance', sub: state.projection && state.projection.recommendedCode ? `Scénario ${state.projection.recommendedCode} recommandé` : 'Scénarios', ok: false, action: 'go-fonds' },
    { key: 'publication', n: 5, label: 'Publication', sub: d.published_at ? 'Publié' : 'Rapports + plateforme', ok: !!d.published_at, action: 'go-publier' },
  ];
}

function etapeCourante(etapes) {
  const e = etapes.find(x => !x.ok && x.key !== 'fonds');
  return e ? e.key : 'publication';
}

function stepperHtml(actif) {
  const etapes = etapesDossier();
  const courante = etapeCourante(etapes);
  return `<ol class="steps" aria-label="Étapes du dossier">${etapes.map(e => {
    const cls = e.key === actif ? 'actif' : e.ok ? 'ok' : e.key === courante ? 'courante' : '';
    const etiquette = e.ok ? 'FAIT' : e.key === courante ? 'EN COURS' : '';
    return `<li><button class="step ${cls}" data-action="${e.action}" ${e.key === actif ? 'aria-current="step"' : ''}>
      <span class="step-n">${e.n}${etiquette ? ' · ' + etiquette : ''}</span>
      <span class="step-l">${escapeHtml(e.label)}</span>
      <span class="step-s">${escapeHtml(e.sub)}</span>
    </button></li>`;
  }).join('')}</ol>`;
}

function dossierHeaderHtml(actif, opts) {
  opts = opts || {};
  const d = state.dossier;
  const enriched = enrichDossier(d);
  const allConf = allConfirmed();
  return `
    <div class="rev-header with-steps">
      <button class="back-link" data-action="go-dossiers"><i data-lucide="chevron-left"></i>Tous les dossiers</button>
      <div class="rev-top">
        <div>
          <div class="rev-badges">
            <span class="rev-status-pill" style="background:${enriched._statusBg};color:${enriched._statusColor}">${enriched._statusLabel}</span>
            <span class="rev-no">${escapeHtml(d.dossier_no || '')}</span>
          </div>
          <h1 class="rev-title">${escapeHtml(opts.titre || d.name || '—')}</h1>
          <div class="rev-sub">${opts.titre ? escapeHtml(d.name || '') + ' · ' : ''}${escapeHtml(d.address || '')}${d.city ? ', ' + escapeHtml(d.city) : ''}${d.units ? ' · ' + d.units + ' unités' : ''}${d.built_year ? ' · construit ' + d.built_year : ''}</div>
        </div>
        <div class="rev-actions">
          ${saveIndicatorHtml()}
          ${opts.actions || `<button class="btn-cta-pub ${allConf ? '' : 'muted'}" data-action="go-publier"><i data-lucide="${allConf ? 'send' : 'lock'}"></i>Publier au client</button>`}
        </div>
      </div>
      ${stepperHtml(actif)}
    </div>`;
}

/* ---------- Écran du dossier : aperçu (B1) et fonds ---------- */

function bloquantsHtml() {
  const v = state.verifs;
  if (!v) return `<div class="card-block"><div class="cb-head"><h2 class="cb-lbl">Bloquants</h2></div>${spinnerBlock('Vérification du dossier…')}</div>`;
  const bloq = v.filter(x => x.gravite === 'bloquant' || x.type === 'incoherence');
  if (!bloq.length) return `<div class="card-block ok-block"><i data-lucide="check-circle-2"></i><span><b>Aucun bloquant.</b> Toutes les composantes ont leurs données et aucune incohérence n'a été relevée.</span></div>`;
  const montrer = state.bloquantsTous ? bloq : bloq.slice(0, 4);
  const ligne = (x) => {
    let action = '';
    if (x.type === 'donnee_manquante') {
      const unite = x.champ === 'replacement_cost' ? '$' : 'ans';
      action = `<label class="bq-input"><span class="sr">${x.champ === 'replacement_cost' ? 'Coût de remplacement' : 'Durée de vie utile'}</span><input data-role="bloquant-input" data-id="${escapeHtml(x.component_id)}" data-field="${x.champ}" inputmode="numeric" placeholder="${x.champ === 'replacement_cost' ? 'Coût' : 'Durée'}"><span>${unite}</span></label>`;
    } else if (x.component_id) {
      action = `<button class="bq-btn" data-action="go-redaction" data-id="${escapeHtml(x.component_id)}">Ouvrir le texte</button>`;
    }
    return `<div class="bq-row">
      <span class="bq-code">${escapeHtml(x.uniformat_code || '')}</span>
      <span class="bq-name">${escapeHtml(x.name || '')}</span>
      <span class="bq-msg">${escapeHtml(x.message)}</span>
      ${action}
    </div>`;
  };
  return `<div class="card-block">
    <div class="cb-head"><h2 class="cb-lbl">Bloquants · à régler avant de valider</h2><span class="cb-sub">${bloq.length} point${bloq.length > 1 ? 's' : ''}</span></div>
    ${montrer.map(ligne).join('')}
    ${bloq.length > 4 ? `<div class="cb-foot"><button class="link-plain" data-action="toggle-bloquants">${state.bloquantsTous ? 'Réduire' : `Voir les ${bloq.length - 4} autres`}</button></div>` : ''}
  </div>`;
}

function apercuHtml() {
  const d = state.dossier;
  const red = compteRedaction();
  const reste = red.total - red.valides;
  const pct = red.total ? Math.round(red.valides / red.total * 100) : 0;
  const proj = state.projection;
  const allConf = allConfirmed();
  return `
    <div class="ov-grid">
      <section class="ov-main">
        <div class="hero-card">
          <div class="hero-mid">
            <div class="hero-eyebrow">Étape 2 · Rédaction de l'étude</div>
            <div class="hero-title">${reste ? `${reste} texte${reste > 1 ? 's' : ''} à finaliser` : 'Tous les textes sont validés'}</div>
            <div class="hero-sub">${reste ? `${red.aValider} rédigé${red.aValider > 1 ? 's' : ''} attend${red.aValider > 1 ? 'ent' : ''} votre relecture · ${red.manquants} bloqué${red.manquants > 1 ? 's' : ''} par une donnée manquante ou une visite incomplète.` : 'Vous pouvez passer au carnet d\'entretien puis à la publication.'}</div>
            <div class="hero-track" aria-hidden="true"><div style="width:${pct}%"></div></div>
          </div>
          <button class="hero-cta" data-action="${reste ? 'go-redaction' : 'go-carnet'}">${reste ? 'Reprendre la rédaction' : "Ouvrir le carnet d'entretien"}<i data-lucide="arrow-right"></i></button>
        </div>
        ${bloquantsHtml()}
        ${documentsPanelHtml()}
        ${batimentPanelHtml(d)}
      </section>
      <aside class="ov-side">
        <div class="card-block pad">
          <div class="cb-lbl">Fonds requis · ${proj && proj.params ? proj.params.projectionYears : 30} ans</div>
          <div class="fund-big">${proj ? formatMoneyCompact(proj.totalAvecPortionFuture) : '—'}</div>
          <div class="cb-sub">${red.manquants ? `Provisoire : ${(proj && proj.excludedComponents ? proj.excludedComponents.length : 0)} composante(s) exclue(s) faute de coût ou de durée de vie.` : 'Toutes les composantes sont incluses au calcul.'}</div>
          <button class="link-plain strong" data-action="go-fonds">Voir les scénarios →</button>
        </div>
        <div class="card-block pad">
          <div class="cb-lbl">Rapports</div>
          <button class="rep-row" data-action="download-docx">
            <span class="rep-ic"><i data-lucide="file-text"></i></span>
            <span class="rep-mid"><b>Étude de fonds (.docx)</b><span>${allConf ? 'Version finale' : `Brouillon · ${reste} texte${reste > 1 ? 's' : ''} non validé${reste > 1 ? 's' : ''}`}</span></span>
            <i data-lucide="download"></i>
          </button>
          <button class="rep-row" data-action="download-xlsx">
            <span class="rep-ic"><i data-lucide="table-2"></i></span>
            <span class="rep-mid"><b>Durées de vie + carnet (.xlsx)</b><span>${(state.taches || []).filter(t => t.statut === 'confirmee').length} tâche(s) au carnet</span></span>
            <i data-lucide="download"></i>
          </button>
        </div>
      </aside>
    </div>`;
}

function fondsHtml() {
  const d = state.dossier;
  const proj = state.projection;
  const excluded = (proj && proj.excludedComponents) || [];
  const params = (proj && proj.params) || {};
  const groups = groupedComponents();
  const total = state.components.length;
  const docCount = state.components.filter(c => c.photos > 0).length;
  const code = state.selectedScenarioCode || (proj && proj.recommendedCode) || (proj && proj.scenarios && proj.scenarios[0] && proj.scenarios[0].code);
  return `
      <div class="cards-grid single">${fundCardHtml(d, proj, params, excluded)}</div>
      ${scenarioCardsHtml(proj, code)}
      ${executiveSummaryHtml(proj, code)}
      <div class="comp-section-head">
        <span class="lbl">Données des composantes · ${docCount}/${total} avec photos</span>
        <div class="rule"></div>
        <span class="hint">Édition directe des cellules</span>
      </div>
      <div class="comp-table">
        <div class="comp-grid comp-thead">
          <div class="comp-th" style="text-align:center"><i data-lucide="check" style="width:12px;height:12px"></i></div>
          <div class="comp-th">Composante · code Uniformat</div>
          <div class="comp-th">Cote</div>
          <div class="comp-th" style="text-align:center">R</div>
          <div class="comp-th" style="text-align:right">Année constr./rép.</div>
          <div class="comp-th" style="text-align:right">Vie utile</div>
          <div class="comp-th" style="text-align:right">Année anticipée</div>
          <div class="comp-th" style="text-align:right">Coût remplac.</div>
          <div class="comp-th" style="text-align:center">Photos</div>
          <div class="comp-th"></div>
        </div>
        ${groups.length === 0 ? `<div class="empty-state">Aucune composante pour ce dossier.</div>` : groups.map(g => `
          <div>
            <div class="comp-group-head"><i data-lucide="${g.icon}"></i><span>${escapeHtml(g.label)}</span><span class="cnt">${g.rows.length}</span></div>
            ${g.rows.map(c => compRowHtml(c, excluded)).join('')}
          </div>`).join('')}
      </div>
      <div class="comp-legend">
        <span class="legend-scale">Cote : ${RATINGS.map(r => `<span class="legend-rt"><b style="background:${r.color}">${r.v}</b>${escapeHtml(r.label)}</span>`).join('')}<span class="legend-rt"><b style="background:${RATING_NA.color}">na</b>${escapeHtml(RATING_NA.label)}</span></span>
        <span><span class="legend-r">R</span>Marqueur R</span>
        <span><span class="legend-dot"></span>Coût ou durée à compléter</span>
        <span><i data-lucide="chevron-down" style="width:13px;height:13px"></i>Observations, facettes et attributs</span>
      </div>`;
}

function renderRevision() {
  if (state.revisionLoading) return `<div class="rev-shell">${spinnerBlock('Chargement du dossier…')}</div>`;
  if (state.revisionError) return `<div class="rev-shell"><div class="page-pad">${errorBanner(state.revisionError, 'retry-revision')}</div></div>`;
  const d = state.dossier;
  if (!d) return `<div class="rev-shell"><div class="page-pad"><div class="empty-state">Dossier introuvable.</div></div></div>`;
  const fonds = state.dossierTab === 'fonds';
  return `
  <div class="rev-shell">
    ${dossierHeaderHtml(fonds ? 'fonds' : null, fonds ? { titre: 'Fonds de prévoyance' } : {})}
    <div class="rev-body cscr ${fonds ? '' : 'tinted'}">
      ${state.revisionFlashError ? errorBanner(state.revisionFlashError) : ''}
      ${fonds ? fondsHtml() : apercuHtml()}
    </div>
  </div>`;
}

/* ---------- Rédaction : par composante (B2) et document complet (B3) ---------- */

function redTopbarHtml() {
  const red = compteRedaction();
  const pct = red.total ? Math.round(red.valides / red.total * 100) : 0;
  const doc = state.redMode === 'document';
  return `<div class="red-top">
    <button class="back-link inline" data-action="go-revision"><i data-lucide="chevron-left"></i>${escapeHtml(state.dossier ? state.dossier.name : 'Dossier')}</button>
    <span class="red-sep"></span>
    <h1 class="red-title">Rédaction de l'étude</h1>
    <div class="red-prog"><div class="red-track" aria-hidden="true"><div style="width:${pct}%"></div></div><span>${red.valides} / ${red.total} validés</span></div>
    ${saveIndicatorHtml()}
    <div class="seg-toggle" role="tablist" aria-label="Mode d'affichage">
      <button role="tab" aria-selected="${!doc}" class="${!doc ? 'on' : ''}" data-action="red-mode" data-mode="composante">Par composante</button>
      <button role="tab" aria-selected="${doc}" class="${doc ? 'on' : ''}" data-action="red-mode" data-mode="document">Document complet</button>
    </div>
    <button class="btn-outline-sm ${allConfirmed() ? 'solid' : ''}" data-action="download-docx"><i data-lucide="download"></i>${allConfirmed() ? "Générer l'étude" : 'Brouillon .docx'}</button>
  </div>`;
}

function sommaireHtml() {
  const list = orderedComponents();
  const q = (state.redSearch || '').trim().toLowerCase();
  const filtre = state.redFiltre || 'afaire';
  const cur = currentRedComp();
  const groupes = [];
  CAT_ORDER.concat(['__autres']).forEach(k => {
    const rows = list.filter(c => (k === '__autres' ? !CATS[c.cat] : c.cat === k));
    if (!rows.length) return;
    const vis = rows.filter(c => (filtre === 'tout' || c.confirmed !== 1) && (!q || String(c.name || '').toLowerCase().includes(q) || String(c.uniformat_code || '').toLowerCase().includes(q)));
    if (!vis.length) return;
    groupes.push({ k, label: k === '__autres' ? CAT_AUTRES.short : CATS[k].short, valides: rows.filter(c => c.confirmed === 1).length, total: rows.length, vis });
  });
  const red = compteRedaction();
  const item = (c) => {
    const e = etatRedaction(c);
    const ic = e === 'valide' ? '<span class="sm-ok" aria-label="Validé"><i data-lucide="check"></i></span>'
      : e === 'manquant' ? '<span class="sm-warn" aria-label="Donnée manquante"><i data-lucide="alert-triangle"></i></span>'
      : '<span class="sm-dot" aria-label="À valider"></span>';
    const on = cur && String(cur.id) === String(c.id) && state.redMode !== 'document';
    return `<button class="sm-item ${on ? 'on' : ''}" data-action="red-select" data-id="${escapeHtml(c.id)}">${ic}<span class="sm-name">${escapeHtml(c.name || '—')}</span><span class="sm-code">${escapeHtml(c.uniformat_code || '')}</span></button>`;
  };
  return `<nav class="sommaire cscr" aria-label="Sommaire de l'étude">
    <div class="sm-tools">
      <label class="sm-search"><i data-lucide="search"></i><span class="sr">Rechercher</span><input id="redSearch" data-role="red-search" placeholder="Rechercher une composante" value="${escapeHtml(state.redSearch || '')}"></label>
      <div class="sm-filters">
        <button class="${filtre === 'tout' ? 'on' : ''}" data-action="red-filtre" data-f="tout" aria-pressed="${filtre === 'tout'}">Tout · ${red.total}</button>
        <button class="${filtre === 'afaire' ? 'on' : ''}" data-action="red-filtre" data-f="afaire" aria-pressed="${filtre === 'afaire'}">À faire · ${red.total - red.valides}</button>
      </div>
    </div>
    ${groupes.map(g => `<div class="sm-group"><div class="sm-ghead"><span>${escapeHtml(g.label)}</span><span>${g.valides}/${g.total}</span></div>${g.vis.map(item).join('')}</div>`).join('') || `<div class="sm-empty">${filtre === 'afaire' ? 'Tous les textes sont validés.' : 'Aucune composante.'}</div>`}
    <div class="sm-legend"><span><span class="sm-dot"></span>À valider</span><span><span class="sm-warn"><i data-lucide="alert-triangle"></i></span>Donnée manquante</span></div>
  </nav>`;
}

const SOURCE_LIBELLES = {
  'ia': 'IA', 'ia+banque': 'IA + banque', 'ia+documents': 'IA + documents du CA',
  'valide': 'Validé', 'gabarit': 'Gabarit', 'reutilise': 'Texte précédent',
};

function sectionRapportHtml(c, r, sec, i) {
  const cle = sec.cle;
  const inactive = sec.actif === false;
  if (inactive && !state.attentionOpen) {
    return `<section class="rd-sec inactive"><button class="btn-dashed" data-action="toggle-attention"><i data-lucide="plus"></i>Ajouter une attention spéciale</button></section>`;
  }
  const statut = sectionStatut(c, cle);
  const modif = sectionModifiee(c, sec);
  let badge = '';
  if (cle === 'etat') badge = `<span class="rd-badge wash">${escapeHtml(SOURCE_LIBELLES[r.source] || 'Gabarit')}${modif ? ' · modifié' : ''}</span>`;
  else if (cle === 'duree_vie') badge = '<span class="rd-badge">Calculé des données</span>';
  else if (cle === 'entretien') {
    const n = (state.taches || []).filter(t => t.statut === 'confirmee' && String(t.component_id) === String(c.id)).length;
    badge = `<span class="rd-badge">${n ? `Lié au carnet · ${n} tâche${n > 1 ? 's' : ''}` : 'Texte type'}</span>`;
  } else if (modif) badge = '<span class="rd-badge wash">Modifié</span>';
  const actions = [];
  if (modif) actions.push(`<button class="rd-act" data-action="sec-restaurer" data-cle="${cle}"><i data-lucide="history"></i>Version IA</button>`);
  if (cle === 'etat') actions.push(`<button class="rd-act" data-action="regen-redaction"><i data-lucide="refresh-cw"></i>Régénérer</button>`);
  if (cle === 'entretien') actions.push(`<button class="rd-act strong" data-action="go-carnet">Modifier dans le carnet</button>`);
  const valider = statut === 'valide'
    ? '<span class="rd-ok"><i data-lucide="check"></i>Validé</span>'
    : `<button class="rd-valider" data-action="sec-valider" data-cle="${cle}"><i data-lucide="check"></i>Valider</button>`;
  const donnees = cle === 'duree_vie' ? `
    <div class="rd-data">
      <label><span>Installé ou refait</span><input data-role="red-donnee" data-field="install_year" value="${escapeHtml(c.install_year != null ? c.install_year : '')}" inputmode="numeric" placeholder="AAAA"></label>
      <label><span>Durée de vie (ans)</span><input data-role="red-donnee" data-field="useful_life_years" value="${escapeHtml(c.useful_life_years != null ? c.useful_life_years : '')}" inputmode="numeric" placeholder="—" class="${c.useful_life_years == null ? 'missing' : ''}"></label>
      <label><span>Coût de remplacement ($)</span><input data-role="red-donnee" data-field="replacement_cost" value="${escapeHtml(c.replacement_cost != null ? fmt(c.replacement_cost) : '')}" inputmode="numeric" placeholder="—" class="${c.replacement_cost == null ? 'missing' : ''}"></label>
    </div>
    <p class="rd-hint">Corrigez une valeur : le texte et la projection du fonds se mettent à jour, sans nouvel appel à l'IA.</p>` : '';
  const retouche = cle === 'etat' ? `<div class="rd-chips">${[['concis', 'Plus concis'], ['rapport', 'Ton du rapport'], ['corriger', 'Corriger le français']].map(([m, l]) => `<button data-action="sec-retoucher" data-cle="etat" data-mode="${m}" ${state.retoucheBusy ? 'disabled' : ''}>${state.retoucheBusy === 'etat|' + m ? '<i data-lucide="loader-2" class="spin"></i>' : ''}${l}</button>`).join('')}</div>` : '';
  return `<section class="rd-sec">
    <div class="rd-head">
      <h3>${escapeHtml(SECTION_LIBELLES[cle] || sec.titre || '')}</h3>
      ${badge}
      <span class="rd-flex"></span>
      ${actions.join('')}
      ${valider}
    </div>
    ${donnees}
    <p class="rd-text ${modif ? 'modif' : ''}" id="secText_${i}" contenteditable="true" data-role="sec-text" data-cle="${escapeHtml(cle)}" data-sec-text data-sec-cle="${escapeHtml(cle)}" data-sec-title="${escapeHtml(sec.titre || '')}">${escapeHtml(sectionTexte(c, sec))}</p>
    ${redactionTableHtml(sec.tableau)}
    ${retouche}
  </section>`;
}

function redCenterHtml(c) {
  const list = orderedComponents();
  if (state.reviewIdx >= list.length) {
    return `<div class="rvia-done"><div class="rvia-done-inner">
      <div class="rvia-done-icon"><i data-lucide="check-circle-2" style="width:32px;height:32px"></i></div>
      <h2>Texte révisé</h2>
      <p>Les ${confirmedCount()} composantes confirmées sont intégrées au rapport Word. Passez au carnet d'entretien, puis à la publication.</p>
      <div style="display:flex;gap:10px;justify-content:center"><button class="btn-secondary" data-action="go-revision">Retour au dossier</button><button class="btn-primary" data-action="go-carnet">Carnet d'entretien</button></div>
    </div></div>`;
  }
  if (state.redactionLoading) return `<div class="rd-paper">${spinnerBlock('Rédaction en cours…')}</div>`;
  if (state.redactionMissing || state.redactionError || !state.redaction) {
    return `<div class="rd-paper">${redactionBodyHtml()}</div>`;
  }
  const r = state.redaction;
  const info = catInfo(c.cat);
  const cote = coteRapportInfo(r.coteRapport);
  const sections = orderedSections(r.sections);
  const restantes = sectionsActives(r).filter(s => sectionStatut(c, s.cle) !== 'valide').length;
  return `
    <article class="rd-paper">
      <header class="rd-paper-head">
        <div class="rd-eyebrow">${escapeHtml(info.label)}${c.uniformat_code ? ' · ' + escapeHtml(c.uniformat_code) : ''}</div>
        <div class="rd-title-row">
          <h2>${escapeHtml(c.name || '—')}</h2>
          <div class="cote-seg" role="radiogroup" aria-label="Cote du rapport">
            ${['Bon', 'Passable', 'Mauvais'].map(k => `<button role="radio" aria-checked="${cote && cote.key === k}" class="${cote && cote.key === k ? 'on ' + k.toLowerCase() : ''}" data-action="set-cote-rapport" data-cote="${k}">${k}</button>`).join('')}
          </div>
        </div>
      </header>
      ${sections.map((s, i) => sectionRapportHtml(c, r, s, i)).join('')}
    </article>
    <div class="rd-footer">
      <button class="btn-skip" data-action="rv-skip">Passer<i data-lucide="corner-down-right"></i></button>
      <span class="rd-footer-note">${c.confirmed === 1 ? 'Composante confirmée.' : restantes ? `${restantes} section${restantes > 1 ? 's' : ''} à valider` : ''}</span>
      <button class="btn-confirm" data-action="rv-confirm"><i data-lucide="check"></i>${c.confirmed === 1 ? 'Enregistrer et suivante' : 'Tout valider et suivante'}<span class="kbd">Ctrl ↵</span></button>
    </div>`;
}

function redContextHtml(c) {
  if (!c) return '';
  const panel = state.redPanel || 'terrain';
  const r = state.redaction;
  const docs = r && Array.isArray(r.documents_utilises) ? r.documents_utilises : [];
  const tab = (k, l) => `<button role="tab" aria-selected="${panel === k}" class="${panel === k ? 'on' : ''}" data-action="red-panel" data-p="${k}">${l}</button>`;
  let body;
  if (panel === 'donnees') {
    const rep = replacementYear(c);
    body = `<div class="ctx-meta">
      <div class="rvia-meta-row"><span class="k">Cote de terrain</span><span class="v">${ratingPillHtml(c)}</span></div>
      <div class="rvia-meta-row"><span class="k">Marqueur R</span><span class="v">${c.r_flag ? '<span class="r-pill">R</span>' : '—'}</span></div>
      <div class="rvia-meta-row"><span class="k">Travaux majeurs reportés</span><span class="v">${c.travaux_reportes ? 'Oui' : 'Non'}</span></div>
      <div class="rvia-meta-row"><span class="k">Quantité</span><span class="v">${escapeHtml(c.qty || '—')}</span></div>
      <div class="rvia-meta-row"><span class="k">Année anticipée</span><span class="v">${rep ? rep.year : '—'}</span></div>
      <div class="rvia-meta-row"><span class="k">Facettes</span><span class="v">${escapeHtml(facetSuffix(c) || '—')}</span></div>
    </div>
    <p class="ctx-hint">Les données chiffrées se corrigent dans la section « Durée de vie » ou dans l'étape Fonds de prévoyance.</p>`;
  } else if (panel === 'sources') {
    body = `<div class="ctx-sources">
      <div class="rvia-meta-row"><span class="k">Rédaction</span><span class="v">${escapeHtml(SOURCE_LIBELLES[r && r.source] || '—')}</span></div>
      <div class="rvia-meta-row"><span class="k">Exemples de la banque</span><span class="v">${r && r.exemples_utilises ? r.exemples_utilises : 0}</span></div>
      ${docs.length ? `<div class="ctx-k">Faits tirés des documents du CA</div>${docs.map(f => `<div class="ctx-fact">${escapeHtml(f.texte)}<small>${escapeHtml(f.source || '')}</small></div>`).join('')}` : '<p class="ctx-hint">Aucun fait des documents du CA n\'a servi à ce texte.</p>'}
    </div>`;
  } else {
    const photos = state.reviewPhotos;
    const ri = ratingInfo(c.rating);
    const champ = (k, v) => `<dt>${k}</dt><dd class="${v ? '' : 'muted'}">${escapeHtml(v || 'Non renseigné au terrain')}</dd>`;
    body = `
      ${state.reviewPhotosLoading ? spinnerBlock('Chargement des photos…') : photos.length ? `<div class="ctx-photos">${photos.map(p => `<div class="rvia-photo"><img src="${p.url}" alt=""><div class="rvia-photo-tag">${escapeHtml(p.tag)}</div></div>`).join('')}</div>` : '<div class="rvia-no-photos"><i data-lucide="camera-off" style="width:22px;height:22px"></i><div>Aucune photo au dossier</div></div>'}
      <div class="ctx-k">Constat du terrain</div>
      <div class="ctx-cote">${ri ? `<span class="ctx-cote-n" style="background:${ri.bg}">${ri.v}</span><b>${escapeHtml(ri.label)}</b>` : '<b>Non applicable</b>'}${c.delai_suggere ? `<span class="ctx-delai">· ${escapeHtml(c.delai_suggere)}</span>` : ''}</div>
      <dl class="ctx-dl">${champ('Observation', c.observation)}${champ('Cause possible', c.cause_possible)}${champ('Conséquences', c.consequences)}</dl>
      ${c.note && c.confirmed !== 1 ? `<div class="ctx-dictee"><div class="ctx-dictee-h"><i data-lucide="mic"></i>Note ou dictée du terrain</div><p>« ${escapeHtml(c.note)} »</p></div>` : ''}`;
  }
  return `<aside class="red-ctx cscr" aria-label="Contexte de la composante">
    <div class="ctx-tabs" role="tablist">${tab('terrain', 'Terrain')}${tab('donnees', 'Données')}${tab('sources', `Sources${docs.length ? ' · ' + docs.length : ''}`)}</div>
    <div class="ctx-body">${body}</div>
  </aside>`;
}

function verifsPanelHtml() {
  const v = state.verifs;
  const libelle = { incoherence: 'Incohérence', donnee_manquante: 'Donnée manquante', non_documentee: 'Visite incomplète', terminologie: 'Terminologie' };
  const body = !v ? spinnerBlock('Vérification…') : !v.length
    ? '<p class="ctx-hint">Aucun problème relevé.</p>'
    : v.map(x => `<div class="vf-card">
        <div class="vf-type ${x.gravite}">${escapeHtml(libelle[x.type] || x.type)}</div>
        ${x.name ? `<div class="vf-name">${escapeHtml(x.name)}${x.uniformat_code ? ' · ' + escapeHtml(x.uniformat_code) : ''}</div>` : ''}
        <div class="vf-msg">${escapeHtml(x.message)}</div>
        ${x.component_id ? `<button class="bq-btn" data-action="red-select" data-id="${escapeHtml(x.component_id)}">Aller au texte</button>` : ''}
      </div>`).join('');
  return `<aside class="red-ctx cscr" aria-label="Vérifications">
    <div class="vf-head"><h2 class="cb-lbl">Vérifications automatiques</h2><span class="vf-count">${v ? v.length : ''}</span></div>
    <p class="ctx-hint">Relevées dans tout le document avant la génération du Word.</p>
    <button class="link-plain strong" data-action="refresh-verifs">Relancer les vérifications</button>
    <div class="vf-list">${body}</div>
  </aside>`;
}

function documentHtml() {
  const list = orderedComponents();
  const manquants = list.filter(c => !state.redactionCache[c.id] && c.done).length;
  const g = state.docGenBusy;
  const parCat = [];
  CAT_ORDER.concat(['__autres']).forEach(k => {
    const rows = list.filter(c => (k === '__autres' ? !CATS[c.cat] : c.cat === k));
    if (rows.length) parCat.push({ label: k === '__autres' ? CAT_AUTRES.label : CATS[k].label, rows });
  });
  const bloc = (c) => {
    const r = state.redactionCache[c.id];
    const etat = etatRedaction(c);
    const statut = etat === 'valide' ? '<span class="rd-ok"><i data-lucide="check"></i>Validé</span>'
      : etat === 'manquant' ? '<span class="dc-pill warn">Donnée manquante</span>' : '<span class="dc-pill">À valider</span>';
    let corps;
    if (r) {
      corps = orderedSections(r.sections).filter(s => s && s.actif !== false).map(s => `<p class="dc-p"><b>${escapeHtml(SECTION_LIBELLES[s.cle] || s.titre || '')}.</b> ${escapeHtml(sectionTexte(c, s))}</p>`).join('');
    } else if (c.confirmed === 1 && c.note) {
      corps = `<p class="dc-p">${escapeHtml(c.note)}</p>`;
    } else {
      corps = `<p class="dc-p muted">${c.done ? 'Texte non encore généré.' : 'Composante non documentée au terrain.'}</p>`;
    }
    return `<section class="dc-comp ${etat === 'a_valider' && r ? 'focus' : ''}">
      <div class="dc-head"><h3>${escapeHtml(c.name || '—')} <span>${escapeHtml(c.uniformat_code || '')}</span></h3>${statut}<span class="rd-flex"></span><button class="link-plain strong" data-action="red-select" data-id="${escapeHtml(c.id)}">Ouvrir en détail</button></div>
      ${corps}
      ${etat !== 'valide' && r ? `<div class="dc-actions"><button class="btn-ink-sm" data-action="doc-valider" data-id="${escapeHtml(c.id)}">Valider</button></div>` : ''}
    </section>`;
  };
  return `<div class="doc-wrap">
    ${manquants ? `<div class="doc-banner">${g ? `<i data-lucide="loader-2" class="spin"></i><span>Génération des textes… ${g.fait} / ${g.total}</span>` : `<i data-lucide="sparkles"></i><span><b>${manquants} texte${manquants > 1 ? 's' : ''} pas encore généré${manquants > 1 ? 's' : ''}.</b> Générez-les pour lire l'étude d'un bout à l'autre.</span><button class="btn-ink-sm" data-action="doc-generer">Générer les textes</button>`}</div>` : ''}
    <article class="doc-paper">
      ${parCat.map((p, i) => `<div class="dcat"><div class="rd-eyebrow">Section 4.${i + 1}</div><h2>${escapeHtml(p.label)}</h2>${p.rows.map(bloc).join('')}</div>`).join('')}
    </article>
  </div>`;
}

function renderRedaction() {
  if (!state.dossier) return `<div class="rev-shell">${spinnerBlock('Chargement…')}</div>`;
  const c = currentRedComp();
  const doc = state.redMode === 'document';
  return `<div class="red-shell">
    ${redTopbarHtml()}
    ${state.revisionFlashError ? `<div class="red-flash">${errorBanner(state.revisionFlashError)}</div>` : ''}
    <div class="red-body">
      ${sommaireHtml()}
      <main class="red-center cscr">${doc ? documentHtml() : redCenterHtml(c)}</main>
      ${doc ? verifsPanelHtml() : (state.reviewIdx < orderedComponents().length ? redContextHtml(c) : '')}
    </div>
  </div>`;
}

/* ---------- Carnet d'entretien (B4) ---------- */

function carnetPlanHtml(taches, annees) {
  const comps = orderedComponents();
  const parComp = new Map();
  taches.forEach(t => {
    const k = t.component_id || '__immeuble';
    if (!parComp.has(k)) parComp.set(k, []);
    parComp.get(k).push(t);
  });
  const lignesGroupe = [];
  comps.filter(c => parComp.has(c.id)).forEach(c => lignesGroupe.push({ c, taches: parComp.get(c.id) }));
  if (parComp.has('__immeuble')) lignesGroupe.push({ c: { id: '__immeuble', name: 'Immeuble', uniformat_code: '' }, taches: parComp.get('__immeuble') });
  if (!lignesGroupe.length) return '';
  const cols = `grid-template-columns: minmax(220px, 280px) repeat(${annees.length}, minmax(44px, 1fr));`;
  const head = `<div class="pl-row pl-head" style="${cols}"><div class="pl-cell-name">Composante · tâche</div>${annees.map(y => `<div class="pl-year">${y}</div>`).join('')}</div>`;
  const body = lignesGroupe.map(({ c, taches: ts }) => {
    const rep = c.id !== '__immeuble' ? replacementYear(c) : null;
    const grp = `<div class="pl-row pl-group" style="${cols}"><div class="pl-cell-name"><b>${escapeHtml(c.name)}</b><span>${escapeHtml(c.uniformat_code || '')}</span></div>${annees.map(y => `<div class="pl-cell">${rep && rep.year === y ? '<span class="pl-repl" title="Remplacement prévu à l\'étude">REMPL.</span>' : ''}</div>`).join('')}</div>`;
    const rows = ts.map(t => {
      const ans = anneesTache(t, annees);
      const sel = state.tacheSel === t.id;
      return `<button class="pl-row pl-task ${sel ? 'sel' : ''} ${t.statut === 'suggeree' ? 'sug' : ''}" style="${cols}" data-action="tache-select" data-id="${escapeHtml(t.id)}">
        <div class="pl-cell-name"><b>${escapeHtml(t.nom)}</b><span>${escapeHtml(libelleFrequence(t.frequence_mois))}${t.statut === 'suggeree' ? ' · suggérée' : ''}</span></div>
        ${annees.map(y => `<div class="pl-cell">${ans[y] ? (ans[y] > 1 ? `<span class="pl-dot n ${t.statut === 'suggeree' ? 'sug' : ''}">${ans[y]}</span>` : `<span class="pl-dot ${t.statut === 'suggeree' ? 'sug' : ''}"></span>`) : ''}</div>`).join('')}
      </button>`;
    }).join('');
    return grp + rows;
  }).join('');
  return `<div class="pl-wrap cscr"><div class="pl-grid">${head}${body}</div></div>
    <div class="pl-legend"><span><span class="pl-dot"></span>Tâche confirmée</span><span><span class="pl-dot sug"></span>Suggérée, à confirmer</span><span><span class="pl-repl">REMPL.</span>Remplacement prévu à l'étude</span></div>`;
}

function carnetListeHtml(taches) {
  const nomComp = id => { const c = componentById(id); return c ? c.name : 'Immeuble'; };
  return `<div class="tk-table">${taches.map(t => `
    <button class="tk-line ${state.tacheSel === t.id ? 'sel' : ''}" data-action="tache-select" data-id="${escapeHtml(t.id)}">
      <span class="tk-c1"><b>${escapeHtml(t.nom)}</b><span>${escapeHtml(nomComp(t.component_id))}</span></span>
      <span class="tk-c2">${escapeHtml(libelleFrequence(t.frequence_mois))}</span>
      <span class="tk-c3">${escapeHtml(t.prochaine || '—')}</span>
      <span class="tk-c4">${t.statut === 'suggeree' ? '<span class="dc-pill">Suggérée</span>' : '<span class="rd-ok"><i data-lucide="check"></i>Confirmée</span>'}</span>
    </button>`).join('')}</div>`;
}

function tachePanelHtml() {
  const t = state.tacheNew ? null : (state.taches || []).find(x => x.id === state.tacheSel);
  if (!t && !state.tacheNew) {
    return `<aside class="tk-panel"><div class="tk-empty"><i data-lucide="calendar-clock"></i><p>Sélectionnez une tâche dans le plan pour la modifier, ou ajoutez-en une.</p><button class="btn-ink-sm" data-action="tache-new"><i data-lucide="plus"></i>Nouvelle tâche</button></div></aside>`;
  }
  const v = t || { nom: '', frequence_mois: 12, derniere: '', prochaine: '', realise_par: null, statut: 'confirmee' };
  const comp = t && t.component_id ? componentById(t.component_id) : null;
  const rp = (val, l) => `<button role="radio" aria-checked="${v.realise_par === val}" class="${v.realise_par === val ? 'on' : ''}" data-role="tache-realise" data-action="tache-realise" data-val="${val}">${l}</button>`;
  return `<aside class="tk-panel">
    ${t ? `<span class="dc-pill ${t.statut === 'suggeree' ? 'dashed' : ''}">${t.statut === 'suggeree' ? (t.source === 'catalogue' ? 'Suggérée · catalogue' : 'Suggérée') : t.source === 'terrain' ? 'Ajoutée au terrain' : 'Confirmée'}</span>` : '<span class="dc-pill">Nouvelle tâche</span>'}
    <label class="tk-f"><span>Tâche</span><input id="tkNom" value="${escapeHtml(v.nom)}" placeholder="ex. Nettoyage des drains de toit"></label>
    ${t ? `<div class="tk-comp">${escapeHtml(comp ? comp.name + (comp.uniformat_code ? ' · ' + comp.uniformat_code : '') : 'Immeuble')}</div>`
      : `<label class="tk-f"><span>Composante</span><select id="tkComp"><option value="">Immeuble (général)</option>${orderedComponents().map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}${c.uniformat_code ? ' · ' + escapeHtml(c.uniformat_code) : ''}</option>`).join('')}</select></label>`}
    <label class="tk-f"><span>Fréquence</span><select id="tkFreq">${FREQUENCES.map(f => `<option value="${f.mois}" ${Number(v.frequence_mois) === f.mois ? 'selected' : ''}>${escapeHtml(f.libelle)}</option>`).join('')}${v.frequence_mois && !FREQUENCES.some(f => f.mois === Number(v.frequence_mois)) ? `<option value="${v.frequence_mois}" selected>${escapeHtml(libelleFrequence(v.frequence_mois))}</option>` : ''}</select></label>
    <div class="tk-two">
      <label class="tk-f"><span>Dernière fois</span><input id="tkDerniere" value="${escapeHtml(v.derniere || '')}" placeholder="AAAA-MM"></label>
      <label class="tk-f"><span>Prochaine</span><input id="tkProchaine" value="${escapeHtml(v.prochaine || '')}" placeholder="calculée"></label>
    </div>
    <div class="tk-f"><span>Réalisée par</span><div class="tk-seg" role="radiogroup">${rp('gestionnaire', 'Gestionnaire')}${rp('entrepreneur', 'Entrepreneur')}</div></div>
    ${t && t.raison ? `<div class="tk-why"><b>Pourquoi cette tâche ?</b> ${escapeHtml(t.raison)}</div>` : ''}
    <div class="tk-btns">
      ${state.tacheNew
        ? `<button class="btn-ink-sm grow" data-action="tache-save" data-statut="confirmee">Ajouter au carnet</button><button class="btn-outline-sm" data-action="tache-cancel">Annuler</button>`
        : t.statut === 'suggeree'
          ? `<button class="btn-ink-sm grow" data-action="tache-save" data-statut="confirmee">Confirmer</button><button class="btn-outline-sm" data-action="tache-save" data-statut="rejetee">Rejeter</button>`
          : `<button class="btn-ink-sm grow" data-action="tache-save">Enregistrer</button><button class="btn-outline-sm" data-action="tache-delete">Supprimer</button>`}
    </div>
  </aside>`;
}

function renderCarnet() {
  if (!state.dossier) return `<div class="rev-shell">${spinnerBlock('Chargement…')}</div>`;
  const toutes = state.taches || [];
  const sugg = toutes.filter(t => t.statut === 'suggeree');
  const vue = state.carnetView || 'plan';
  const visibles = vue === 'confirmer' ? sugg : toutes;
  const y0 = new Date().getFullYear() + 1;
  const annees = Array.from({ length: 10 }, (_, i) => y0 + i);
  const tab = (k, l) => `<button role="tab" aria-selected="${vue === k}" class="${vue === k ? 'on' : ''}" data-action="carnet-vue" data-v="${k}">${l}</button>`;
  let contenu;
  if (state.tachesLoading && !state.tachesLoaded) contenu = spinnerBlock('Chargement du carnet…');
  else if (!toutes.length) {
    contenu = `<div class="card-block pad tk-start">
      <h2 class="cb-lbl">Carnet vide</h2>
      <p>Aucune tâche d'entretien n'a encore été saisie pour ce dossier. Partez des tâches courantes pour chaque type d'élément, puis confirmez-les une à une.</p>
      <div class="tk-btns"><button class="btn-ink-sm" data-action="taches-suggerer" ${state.suggestBusy ? 'disabled' : ''}><i data-lucide="${state.suggestBusy ? 'loader-2' : 'sparkles'}" class="${state.suggestBusy ? 'spin' : ''}"></i>Proposer des tâches</button><button class="btn-outline-sm" data-action="tache-new"><i data-lucide="plus"></i>Tâche manuelle</button></div>
    </div>`;
  } else if (!visibles.length) {
    contenu = `<div class="card-block ok-block"><i data-lucide="check-circle-2"></i><span><b>Aucune suggestion en attente.</b> Toutes les tâches du carnet sont confirmées.</span></div>`;
  } else {
    contenu = vue === 'liste' ? carnetListeHtml(visibles) : carnetPlanHtml(visibles, annees);
  }
  return `<div class="rev-shell">
    ${dossierHeaderHtml('carnet', { titre: "Carnet d'entretien", actions: `<button class="btn-outline-sm" data-action="download-xlsx"><i data-lucide="download"></i>Exporter .xlsx</button><button class="btn-ink-sm" data-action="tache-new"><i data-lucide="plus"></i>Tâche</button>` })}
    <div class="ck-body">
      <main class="ck-main cscr">
        ${state.revisionFlashError ? errorBanner(state.revisionFlashError) : ''}
        <div class="ck-tabs" role="tablist">${tab('plan', 'Plan sur 10 ans')}${tab('liste', `Liste des tâches · ${toutes.length}`)}${tab('confirmer', `À confirmer · ${sugg.length}`)}</div>
        ${sugg.length && vue !== 'confirmer' ? `<div class="doc-banner"><i data-lucide="sparkles"></i><span><b>${sugg.length} tâche${sugg.length > 1 ? 's' : ''} suggérée${sugg.length > 1 ? 's' : ''}</b> d'après le type de chaque composante. Confirmez-les avant de livrer le carnet.</span><button class="btn-outline-sm" data-action="carnet-vue" data-v="confirmer">Revoir une à une</button></div>` : ''}
        ${vue === 'confirmer' && sugg.length > 1 ? `<div class="tk-bulk"><button class="btn-outline-sm" data-action="taches-confirmer-tout">Confirmer les ${sugg.length} suggestions</button></div>` : ''}
        ${contenu}
        ${toutes.length ? `<div class="tk-more"><button class="link-plain strong" data-action="taches-suggerer" ${state.suggestBusy ? 'disabled' : ''}>${state.suggestBusy ? 'Recherche…' : 'Proposer des tâches pour les composantes sans tâche'}</button></div>` : ''}
      </main>
      ${tachePanelHtml()}
    </div>
  </div>`;
}

// ---------------------------------------------------------------
// Event delegation
// ---------------------------------------------------------------
function initEvents() {
  const app = document.getElementById('app');

  app.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'login-form') {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      doLogin(email, password);
    }
  });

  // Keep login field values in state (without re-rendering on every keystroke)
  // so a render triggered elsewhere (e.g. loginLoading toggling) doesn't wipe
  // what the user already typed.
  app.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-role="login-email"]')) state.loginEmail = t.value;
    else if (t.matches('[data-role="login-password"]')) state.loginPassword = t.value;
    else if (t.matches('[data-role="red-search"]')) { state.redSearch = t.value; render(); }
    else if (t.matches('[data-role="sec-text"]')) {
      const c = currentRedComp();
      if (c) state.secDrafts[draftKey(c.id, t.getAttribute('data-cle'))] = t.innerText.trim();
    }
  });

  app.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    switch (action) {
      case 'go-dossiers':
        leaveReviewIA();
        state.screen = 'dossiers';
        render();
        loadDossiers();
        break;
      case 'go-revision':
        leaveReviewIA();
        state.revisionFlashError = null;
        state.screen = 'revision';
        state.dossierTab = 'apercu';
        render();
        break;
      case 'go-fonds':
        leaveReviewIA();
        state.revisionFlashError = null;
        state.screen = 'revision';
        state.dossierTab = 'fonds';
        render();
        break;
      case 'go-redaction':
        state.revisionFlashError = null;
        goRedaction(btn.getAttribute('data-id'));
        break;
      case 'go-carnet':
        state.revisionFlashError = null;
        goCarnet();
        break;
      case 'toggle-bloquants':
        state.bloquantsTous = !state.bloquantsTous;
        render();
        break;
      case 'refresh-verifs':
        state.verifs = null;
        render();
        loadVerifications();
        break;
      case 'red-mode':
        state.redMode = btn.getAttribute('data-mode') === 'document' ? 'document' : 'composante';
        if (state.redMode === 'composante' && state.reviewIdx >= orderedComponents().length) state.reviewIdx = 0;
        render();
        break;
      case 'red-filtre':
        state.redFiltre = btn.getAttribute('data-f');
        render();
        break;
      case 'red-select':
        selectRedComp(btn.getAttribute('data-id'));
        break;
      case 'red-panel':
        state.redPanel = btn.getAttribute('data-p');
        render();
        break;
      case 'sec-valider':
        validerSectionRapport(btn.getAttribute('data-cle'));
        break;
      case 'sec-restaurer':
        restaurerVersionIA(btn.getAttribute('data-cle'));
        break;
      case 'sec-retoucher':
        retoucherSection(btn.getAttribute('data-cle'), btn.getAttribute('data-mode'));
        break;
      case 'set-cote-rapport':
        setCoteRapport(btn.getAttribute('data-cote'));
        break;
      case 'doc-generer':
        genererTextesManquants();
        break;
      case 'doc-valider':
        confirmerDepuisDocument(btn.getAttribute('data-id'));
        break;
      case 'carnet-vue':
        state.carnetView = btn.getAttribute('data-v');
        render();
        break;
      case 'tache-select':
        state.tacheNew = null;
        state.tacheSel = btn.getAttribute('data-id');
        render();
        break;
      case 'tache-new':
        if (state.screen !== 'carnet') { goCarnet(); }
        state.tacheSel = null;
        state.tacheNew = {};
        render();
        { const el = document.getElementById('tkNom'); if (el) el.focus(); }
        break;
      case 'tache-cancel':
        state.tacheNew = null;
        render();
        break;
      case 'tache-realise': {
        const on = btn.classList.contains('on');
        btn.parentNode.querySelectorAll('[data-role="tache-realise"]').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
        if (!on) { btn.classList.add('on'); btn.setAttribute('aria-checked', 'true'); }
        break;
      }
      case 'tache-save':
        saveTache(btn.getAttribute('data-statut'));
        break;
      case 'tache-delete':
        supprimerTache();
        break;
      case 'taches-suggerer':
        suggererTaches();
        break;
      case 'taches-confirmer-tout':
        confirmerToutesSuggestions();
        break;
      case 'go-publier':
        state.publishError = null;
        state.screen = 'publier';
        render();
        break;
      case 'select-scenario':
        state.selectedScenarioCode = btn.getAttribute('data-code');
        render();
        break;
      case 'go-reviewia':
        goReviewIA();
        break;
      case 'open-dossier':
        openDossier(btn.getAttribute('data-id'));
        break;
      case 'filter':
        state.filter = btn.getAttribute('data-filter');
        render();
        break;
      case 'select-scenario':
        state.selectedScenarioCode = btn.getAttribute('data-code');
        render();
        break;
      case 'logout':
        doLogout();
        break;
      case 'retry-dossiers':
        loadDossiers();
        break;
      case 'retry-revision':
        loadDossierDetail(state.dossierId);
        break;
      case 'download-docx':
        downloadReport('docx');
        break;
      case 'download-xlsx':
        downloadReport('xlsx');
        break;
      case 'toggle-detail': {
        const cid = btn.getAttribute('data-id');
        if (state.expanded[cid]) delete state.expanded[cid];
        else state.expanded[cid] = true;
        render();
        break;
      }
      case 'toggle-docs':
        state.docsOpen = !state.docsOpen;
        render();
        break;
      case 'toggle-doc': {
        const did = btn.getAttribute('data-id');
        if (state.docExpanded[did]) delete state.docExpanded[did];
        else state.docExpanded[did] = true;
        render();
        break;
      }
      case 'open-doc':
        openDocumentFile(btn.getAttribute('data-id'));
        break;
      case 'reanalyse-doc':
        reanalyseDocument(btn.getAttribute('data-id'));
        break;
      case 'delete-doc':
        deleteDocument(btn.getAttribute('data-id'));
        break;
      case 'toggle-batiment':
        state.batimentOpen = !state.batimentOpen;
        render();
        break;
      case 'set-rating':
        onRatingClick(btn.getAttribute('data-id'), btn.getAttribute('data-rating'));
        break;
      case 'toggle-rflag':
        onRflagClick(btn.getAttribute('data-id'));
        break;
      case 'set-facet':
        onFacetClick(btn.getAttribute('data-id'), btn.getAttribute('data-field'), btn.getAttribute('data-val'));
        break;
      case 'attr-del':
        onAttrDelete(btn.getAttribute('data-id'), btn.getAttribute('data-key'));
        break;
      case 'toggle-attention':
        state.attentionOpen = !state.attentionOpen;
        render();
        break;
      case 'retry-redaction':
        loadRedactionForCurrent({ force: true });
        break;
      case 'regen-redaction':
        loadRedactionForCurrent({ force: true });
        break;
      case 'rv-prev':
        rvPrev();
        break;
      case 'rv-skip':
        rvSkip();
        break;
      case 'rv-confirm':
        confirmerComposante();
        break;
      case 'publish':
        doPublish();
        break;
      default:
        break;
    }
  });


  app.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-role="doc-input"]')) { uploadDocuments(t.files); t.value = ''; return; }
    if (t.matches('[data-role="doc-cat"]') && t.value) { setDocumentCategory(t.getAttribute('data-id'), t.value); return; }
  });

  // Glisser-déposer sur la zone de dépôt. dragenter/dragleave se déclenchent
  // aussi sur les enfants : on ne bascule l'état qu'à l'entrée et à la sortie
  // réelles de la zone, et on ne re-rend que sur changement.
  const dropZone = (e) => e.target && e.target.closest && e.target.closest('[data-role="doc-drop"]');
  const setDragging = (v) => {
    if (state.docDragging === v) return;
    state.docDragging = v;
    const z = document.querySelector('[data-role="doc-drop"]');
    if (z) z.classList.toggle('drag', v);
  };
  app.addEventListener('dragover', (e) => {
    if (!dropZone(e)) return;
    e.preventDefault();
    setDragging(true);
  });
  app.addEventListener('dragleave', (e) => {
    const z = dropZone(e);
    if (z && !z.contains(e.relatedTarget)) setDragging(false);
  });
  app.addEventListener('drop', (e) => {
    if (!dropZone(e)) return;
    e.preventDefault();
    setDragging(false);
    uploadDocuments(e.dataTransfer && e.dataTransfer.files);
  });

  // focusout bubbles (unlike blur), so a single delegated listener works for
  // the solde input and the contenteditable table cells.
  app.addEventListener('focusout', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-role="solde-input"]')) { onSoldeBlur(t.value); return; }
    if (t.matches('[data-role="cotisation-input"]')) { onCotisationBlur(t.value); return; }
    if (t.matches('[data-role="cost-cell"]')) { patchComponent(t.getAttribute('data-id'), { replacement_cost: parseNum(t.textContent) }, { refetchProjection: true }); return; }
    if (t.matches('[data-role="life-cell"]')) { patchComponent(t.getAttribute('data-id'), { useful_life_years: parseNum(t.textContent) }, { refetchProjection: true }); return; }
    if (t.matches('[data-role="year-cell"]')) { patchComponent(t.getAttribute('data-id'), { install_year: parseYear(t.textContent) }, { refetchProjection: true }); return; }
    if (t.matches('[data-role="comp-text"]') || t.matches('[data-role="comp-textarea"]')) { onCompTextBlur(t.getAttribute('data-id'), t.getAttribute('data-field'), t.value); return; }
    if (t.matches('[data-role="attr-value"]')) { onAttrValueBlur(t.getAttribute('data-id'), t.getAttribute('data-key'), t.value); return; }
    if (t.matches('[data-role="red-donnee"]')) { saveDonneeRedaction(t.getAttribute('data-field'), t.value); return; }
    if (t.matches('[data-role="bloquant-input"]')) {
      const v = parseNum(t.value);
      if (v == null) return;
      patchComponent(t.getAttribute('data-id'), { [t.getAttribute('data-field')]: v }, { refetchProjection: true }).then(loadVerifications);
      return;
    }
  }, true);

  // Ctrl/Cmd + Entrée : valider la composante et passer à la suivante.
  document.addEventListener('keydown', (e) => {
    if (state.screen !== 'redaction' || state.redMode === 'document') return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); confirmerComposante(); }
  });
}

initEvents();
boot();
