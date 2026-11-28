// Condo Stratégis — Inspection terrain (mobile field app)
// Vanilla JS SPA, no build step. Wires les écrans de visite au backend /api/*.
//
// Modèle d'inspection maison (feuille « Relevé ») :
//   cote 1-4 + na, marqueur R,
//   observation → cause possible → délai suggéré → conséquences,
//   facettes optionnelles (position de façade, emplacement, variante de matériau),
//   attributs typés libres, et l'année anticipée de remplacement dérivée de
//   « année de construction ou réparation + durée de vie utile ».

const TOKEN_KEY = 'cs_terrain_token';

/* ---------- Taxonomie maison : 10 catégories ---------- */

const CATS = {
  terrain:     { label: 'Terrain et aménagement',                                  pill: 'Terrain',        icon: 'trees' },
  structure:   { label: 'Fondation, structure et stationnements intérieurs',       pill: 'Structure',      icon: 'layers' },
  enveloppe:   { label: 'Enveloppe du bâtiment',                                   pill: 'Enveloppe',      icon: 'layout-grid' },
  ouvertures:  { label: 'Portes extérieures et fenêtres',                          pill: 'Portes et fenêtres', icon: 'door-open' },
  balcons:     { label: 'Balcons, escaliers et terrasses',                         pill: 'Balcons',        icon: 'fence' },
  interieur:   { label: 'Intérieur du bâtiment',                                   pill: 'Intérieur',      icon: 'sofa' },
  equipements: { label: 'Appareils, installations et équipements spéciaux',        pill: 'Équipements',    icon: 'boxes' },
  cvac:        { label: 'Systèmes de chauffage et ventilation',                    pill: 'CVAC',           icon: 'fan' },
  electrique:  { label: 'Installations électriques',                               pill: 'Électricité',    icon: 'zap' },
  plomberie:   { label: "Installations de plomberie, d'eau et d'égout",            pill: 'Plomberie',      icon: 'droplets' },
};

const CAT_AUTRES = { label: 'Autres', pill: 'Autres', icon: 'box' };

function catInfo(key) {
  return CATS[key] || CAT_AUTRES;
}

/* ---------- Échelle de cote : 1-4 + na, plus le marqueur R ---------- */

const RATINGS = [
  { v: 1, label: 'Bon état',            pill: 'Bon état',        color: '#1F8A4E', bg: '#E6F2EB' },
  { v: 2, label: 'Entretien normal',    pill: 'Entretien norm.', color: '#1F1F1F', bg: '#EFEFEF' },
  { v: 3, label: 'Entretien requis',    pill: 'Entretien requis',color: '#FF8466', bg: '#FFE4DB' },
  { v: 4, label: 'Remplacement requis', pill: 'Remplac. requis', color: '#E8492A', bg: '#FFE4DB' },
];

const RATING_NA = { v: null, key: 'na', label: 'Non applicable', pill: 'na', color: '#6B6B6B', bg: '#EFEFEF' };

function ratingInfo(v) {
  return RATINGS.find(r => r.v === v) || null;
}

/* ---------- Facettes ---------- */

const POSITIONS = [
  { v: 'AV',  label: 'Avant' },
  { v: 'GA',  label: 'Gauche' },
  { v: 'ARR', label: 'Arrière' },
  { v: 'DR',  label: 'Droite' },
];

const EMPLACEMENTS = [
  { v: 'corridors',    label: 'Corridors' },
  { v: 'escaliers',    label: 'Escaliers' },
  { v: 'stationnement',label: 'Stationnement' },
];

const DELAIS = ['à court terme', 'dans les 5 ans', 'à planifier', 'aucun suivi particulier'];

const ATTR_SUGGESTIONS = ['Année', 'Marque', 'Modèle', 'Capacité', 'Nombre', "D'origine"];

/* ---------- Zones de visite ----------
   Les catégories disent ce qu'est une composante ; les zones disent où on
   l'inspecte. Une composante peut appartenir à plusieurs zones (les fenêtres
   s'inspectent de l'extérieur ET dans une unité). La zone est déduite du nom,
   du code Uniformat, de l'emplacement et de la catégorie ; l'ingénieur peut la
   corriger sur la fiche (colonne components.zones, tableau JSON). */

const ZONES = [
  { key: 'exterieur',     label: 'Extérieur',                short: 'Extérieur',     icon: 'trees' },
  { key: 'toiture',       label: 'Toiture',                  short: 'Toiture',       icon: 'house' },
  { key: 'stationnement', label: 'Stationnement / sous-sol', short: 'Garage', icon: 'car' },
  { key: 'communs',       label: 'Espaces communs',          short: 'Communs',       icon: 'door-closed' },
  { key: 'mecanique',     label: 'Salle mécanique',          short: 'Mécanique',     icon: 'cog' },
  { key: 'unite',         label: 'Dans une unité',           short: 'Unité',         icon: 'sofa' },
];
const ZONE_KEYS = ZONES.map(z => z.key);

function zoneInfo(key) {
  return ZONES.find(z => z.key === key) || null;
}

// Minuscules, sans accents, ponctuation → espaces. Sert à la recherche et aux règles.
function norm(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Règles par mots-clés, testées sur le nom + la variante normalisés.
// L'ordre n'importe pas : toutes les règles qui correspondent s'additionnent.
const ZONE_RULES = [
  [/\btoit|toiture|solin|membrane|parapet|lanterneau|drain de toit|couverture/, ['toiture']],
  [/gouttiere|descente pluviale|parement|maconnerie|brique|crepi|\bclin\b|revetement exterieur|scellants? de rencontre|scellants? d ouverture/, ['exterieur']],
  [/amenagement|paysag|pavage|bordure|allee|voies? de circulation|cloture|muret|gazon|arbre|eclairage(s)? exterieur|appareils? d eclairage exterieur|stationnement exterieur/, ['exterieur']],
  [/stationnement interieur|garage|dalle/, ['stationnement']],
  [/fondation/, ['stationnement', 'exterieur']],
  [/fenetre|portes? patio/, ['exterieur', 'unite']],
  [/portes? d entree|imposte|vestibule/, ['exterieur', 'communs']],
  [/portes? de service/, ['exterieur']],
  [/balcon|terrasse/, ['exterieur', 'unite']],
  [/corridor|\bhall\b|cage d escalier|escaliers? interieur|ascenseur|boites? aux lettres|placoplatre|peinture|revetement de sol|tapis|ceramique|interphone|portes? des unites/, ['communs']],
  [/eclairage d urgence|panneau de sortie|alarme|avertisseur|detecteur|extincteur|appareils? d eclairage interieur/, ['communs']],
  [/alimentation electrique|entree electrique|panneau electrique|distribution electrique|generatrice|transformateur/, ['mecanique']],
  [/eau potable|reservoir|chauffe eau|eau chaude|pompe|surpresseur|gicleur|chaudiere|evacuation|sanitaire|pluvial|clapet|compteur|salles? de service|cvac.*commun/, ['mecanique']],
  [/ventilation.*stationnement|chauffage.*stationnement/, ['stationnement']],
  [/secheuse|salle de bain|plinthe|thermopompe murale|climatiseur|unite murale|privati/, ['unite']],
  [/piscine exterieure/, ['exterieur']],
  [/piscine interieure|spa|gym|salle commune/, ['communs']],
];

const ZONE_BY_CAT = {
  terrain: ['exterieur'], structure: ['stationnement'], enveloppe: ['exterieur'],
  ouvertures: ['exterieur', 'unite'], balcons: ['exterieur'], interieur: ['communs'],
  equipements: ['communs'], cvac: ['mecanique'], electrique: ['mecanique'], plomberie: ['mecanique'],
};

function zoneFromUniformat(code) {
  const c = String(code || '').toUpperCase();
  if (!c) return null;
  if (c.startsWith('G')) return ['exterieur'];
  if (c.startsWith('B30')) return ['toiture'];
  if (c.startsWith('B20') || c.startsWith('B40')) return ['exterieur'];
  if (c.startsWith('B10')) return ['exterieur'];
  if (c.startsWith('A')) return ['stationnement'];
  if (c.startsWith('C')) return ['communs'];
  if (c.startsWith('D')) return ['mecanique'];
  return null;
}

// Zones saisies à la main (colonne zones) — tableau JSON ou liste séparée par des virgules.
function manualZones(c) {
  const raw = c && c.zones;
  if (!raw) return null;
  let arr = null;
  if (Array.isArray(raw)) arr = raw;
  else {
    try { const v = JSON.parse(raw); if (Array.isArray(v)) arr = v; } catch (e) { arr = String(raw).split(','); }
  }
  if (!arr) return null;
  arr = arr.map(s => String(s).trim()).filter(k => ZONE_KEYS.includes(k));
  return arr.length ? arr : null;
}

// Élément que la fiche d'immeuble peut déclarer privatif (et donc hors de la visite d'unité).
function privativeKey(c) {
  const t = norm(`${c.name || ''} ${c.variante || ''}`);
  if (/portes? patio|porte fenetre|portes fenetres/.test(t)) return 'portes_patio_privatives';
  if (/fenetre/.test(t)) return 'fenetres_privatives';
  if (/balcon/.test(t)) return 'balcons_privatifs';
  if (/portes? des unites/.test(t)) return 'portes_privatives';
  return null;
}

function autoZones(c) {
  const out = new Set();
  if (c.emplacement === 'stationnement') out.add('stationnement');
  if (c.emplacement === 'corridors' || c.emplacement === 'escaliers') out.add('communs');
  const t = norm(`${c.name || ''} ${c.variante || ''}`);
  for (const [re, zs] of ZONE_RULES) if (re.test(t)) zs.forEach(z => out.add(z));
  if (!out.size) (zoneFromUniformat(c.uniformat_code) || ZONE_BY_CAT[c.cat] || []).forEach(z => out.add(z));
  if (!out.size) out.add('communs');
  return ZONES.map(z => z.key).filter(k => out.has(k));
}

function componentZones(c) {
  if (!c) return [];
  let zs = manualZones(c) || autoZones(c);
  // Un élément déclaré privatif dans la fiche d'immeuble ne fait pas partie de la visite d'unité
  // (sauf si l'ingénieur l'y a remis à la main).
  if (!manualZones(c) && zs.includes('unite')) {
    const pk = privativeKey(c);
    if (pk && immGet('caracteristiques', pk) === 'oui') zs = zs.filter(z => z !== 'unite');
  }
  return zs;
}

function inZone(c, zone) {
  if (!zone) return true;
  return componentZones(c).includes(zone);
}

/* ---------- Recherche tolérante ---------- */

// Vocabulaire de chantier → termes présents dans les noms de composantes.
const SYNONYMS = {
  garage: ['stationnement', 'dalle'],
  sous: ['stationnement', 'fondation'],
  thermopompe: ['cvac', 'climatisation', 'chauffage'],
  clim: ['climatisation', 'cvac'],
  climatiseur: ['climatisation', 'cvac'],
  fournaise: ['chauffage', 'cvac'],
  patio: ['patio', 'fenetres'],
  secheuse: ['ventilation', 'secheuse'],
  toit: ['toiture', 'toit'],
  couverture: ['toit', 'toiture'],
  bardeau: ['toit', 'toiture'],
  brique: ['maconnerie', 'parement'],
  revetement: ['parement', 'revetement'],
  calfeutrant: ['scellant', 'scellants'],
  calfeutrage: ['scellant', 'scellants'],
  joint: ['scellant', 'scellants'],
  chauffe: ['reservoir', 'eau chaude'],
  alarme: ['incendie', 'alarme'],
  incendie: ['incendie', 'alarme', 'detecteur', 'gicleur'],
  feu: ['incendie'],
  gicleur: ['incendie', 'gicleur'],
  electricite: ['electrique', 'alimentation', 'eclairage'],
  elec: ['electrique', 'alimentation'],
  panneau: ['electrique', 'alimentation', 'panneau'],
  plomberie: ['eau', 'sanitaire', 'evacuation'],
  drain: ['evacuation', 'pluvial'],
  egout: ['sanitaire', 'evacuation'],
  asphalte: ['pavage'],
  pave: ['pavage', 'allee'],
  trottoir: ['allee', 'pietonniere'],
  terrasse: ['balcon', 'terrasse'],
  rampe: ['garde corps', 'main courante'],
  plancher: ['revetement de sol'],
  tapis: ['revetement de sol'],
  mur: ['placoplatre', 'parement', 'fondation'],
  lumiere: ['eclairage'],
  luminaire: ['eclairage'],
  lampe: ['eclairage'],
  boite: ['boites aux lettres'],
  courrier: ['boites aux lettres'],
  echangeur: ['ventilation'],
  vrc: ['ventilation'],
};

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// Un mot de la requête correspond s'il commence un mot de la fiche, via un synonyme,
// ou à une faute de frappe près (comparé au début de chaque mot, pour la saisie en cours).
// hay est précédé d'une espace : « ' ' + mot » ne trouve que des débuts de mots
// (« eau » ne doit pas trouver « panneau »).
function tokenMatches(tok, hay, words) {
  if (hay.includes(' ' + tok)) return true;
  for (const k of Object.keys(SYNONYMS)) {
    if ((tok.length >= 3 && k.startsWith(tok)) || tok.startsWith(k)) {
      if (SYNONYMS[k].some(syn => hay.includes(' ' + syn))) return true;
    }
  }
  if (tok.length < 5) return false;
  const max = tok.length >= 8 ? 2 : 1;
  return words.some(w => {
    if (w[0] !== tok[0] || w.length < tok.length - max) return false;
    for (let L = tok.length - max; L <= tok.length + max; L++) {
      if (L > 0 && L <= w.length && editDistance(tok, w.slice(0, L), max) <= max) return true;
    }
    return false;
  });
}

function searchHay(c) {
  return norm(`${c.name || ''} ${c.uniformat_code || ''} ${c.variante || ''}`);
}

function matchesSearch(c, q) {
  const toks = norm(q).split(' ').filter(Boolean);
  if (!toks.length) return true;
  const hay = ' ' + searchHay(c);
  const words = hay.trim().split(' ');
  return toks.every(t => tokenMatches(t, hay, words));
}

/* ---------- Fiche d'immeuble ---------- */

const IMM_DOCS = [
  ['declaration_copropriete',   'Déclaration de copropriété'],
  ['certificat_localisation',   'Certificat de localisation'],
  ['plans_construction',        'Plans de construction'],
  ['plans_structure',           'Plans de structure'],
  ['plans_mecaniques',          'Plans mécaniques'],
  ['plan_amenagement_ext',      "Plan d'aménagement extérieur"],
  ['rapports_inspection',       "Rapports d'inspection / déficiences"],
  ['rapports_travaux',          'Rapports de travaux « grands projets »'],
  ['carnet_entretien',          "Carnet d'entretien"],
];

const IMM_CARACS = [
  { k: 'annee_construction',      q: 'Année de construction',                                       type: 'year' },
  { k: 'date_conversion',         q: 'Date de conversion (immeuble converti en copropriété)',       type: 'year' },
  { k: 'nb_stationnements_int',   q: "Combien y a-t-il d'espaces de stationnement intérieurs ?",     type: 'number' },
  { k: 'gicleurs',                q: "Y a-t-il présence d'un système de gicleurs ?",                 type: 'ouinon' },
  { k: 'gicleurs_ou',             q: 'Où ? (stationnement, RDC, étages)',                            type: 'text', sub: true },
  { k: 'unites_gicleurs',         q: 'Les unités sont-elles protégées par un système de gicleurs ?', type: 'ouinon' },
  { k: 'nb_ascenseurs',           q: "Combien y a-t-il de systèmes d'ascenseur ?",                   type: 'number' },
  { k: 'generatrice',             q: 'Y a-t-il une génératrice ?',                                   type: 'ouinon' },
  { k: 'generatrice_carburant',   q: 'Carburant de la génératrice',                                  type: 'choice', sub: true, choices: [['mazout', 'Mazout'], ['gaz_naturel', 'Gaz naturel']] },
  { k: 'piscine_interieure',      q: 'Y a-t-il une piscine intérieure ?',                             type: 'ouinon' },
  { k: 'piscine_exterieure',      q: 'Y a-t-il une piscine extérieure ?',                             type: 'ouinon' },
  { k: 'nb_terrasses_toiture',    q: 'Combien y a-t-il de terrasses au niveau toiture ?',            type: 'number' },
  { k: 'fenetres_privatives',     q: 'Les fenêtres sont-elles considérées privatives ?',             type: 'ouinon' },
  { k: 'portes_privatives',       q: 'Les portes sont-elles considérées privatives ?',               type: 'ouinon' },
  { k: 'portes_patio_privatives', q: 'Les portes-patio sont-elles considérées privatives ?',         type: 'ouinon' },
  { k: 'balcons_privatifs',       q: 'Les balcons sont-ils considérés privatifs ?',                  type: 'ouinon' },
  { k: 'elements_pcur',           q: 'Y a-t-il des éléments considérés PCUR ?',                      type: 'ouinon' },
  { k: 'cles_repartition_pcur',   q: 'Les clés de répartition PCUR sont-elles disponibles ?',        type: 'ouinon' },
  { k: 'acces_toiture',           q: 'Y a-t-il un accès sécuritaire à la toiture ?',                 type: 'ouinon' },
];

const IMM_REMPLACEMENTS = [
  ['pavage',            'Pavage'],
  ['revetement_toiture','Revêtement de toiture'],
  ['portes',            'Portes'],
  ['portes_patio',      'Portes-patio'],
  ['fenetres',          'Fenêtres'],
  ['calfeutrant',       'Calfeutrant'],
  ['balcons',           'Balcons'],
  ['revetement_ext_1',  'Revêtement extérieur 1'],
  ['revetement_ext_2',  'Revêtement extérieur 2'],
  ['autre_revetement',  'Autre revêtement'],
  ['autre_1',           'Autre 1'],
  ['autre_2',           'Autre 2'],
];

const IMM_ENTRETIENS = [
  ['cvac_communs',            'Chauffage / ventilation des espaces communs'],
  ['chauffage_stationnement', 'Chauffage des stationnements intérieurs'],
  ['ventilation_stationnement','Ventilation des stationnements intérieurs'],
  ['ventilation_secheuses',   'Ventilation « sorties sécheuses »'],
  ['evacuation_plomberie',    'Évacuation — plomberie sanitaire'],
  ['autre_systeme_1',         'Autre système 1'],
  ['autre_systeme_2',         'Autre système 2'],
];

const fmtCAD = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });

const state = {
  screen: 'loading', // loading | login | dossiers | accueil | immeuble | liste | fiche | synthese
  token: null,
  user: null,
  online: navigator.onLine,
  error: null,
  toast: null,

  loginEmail: '',
  loginPassword: '',
  loginLoading: false,
  loginError: null,
  companyLogoUrl: null,

  dossiers: [],
  dossier: null,
  components: [],
  filter: 'all',
  search: '',

  // Visite : où on se trouve dans le bâtiment (mémorisé par dossier sur l'appareil).
  zone: null,            // null = toutes les zones · sinon une clé de ZONES
  facade: null,          // AV | GA | ARR | DR, en zone Extérieur
  unitNo: '',            // numéro de l'unité visitée, ajouté à l'étiquette des photos
  recent: [],            // ids des dernières composantes touchées
  quickRateId: null,     // ligne dont la cote rapide est ouverte
  photoTargetId: null,   // composante visée par la photo rapide (null = « photo d'abord »)
  uploadingFor: null,    // id de la composante dont une photo rapide est en cours d'envoi
  pendingPhoto: null,    // { file, url } : photo prise, en attente d'association
  pickerSearch: '',

  activeId: null,
  activeComponent: null,
  ficheLoading: false,
  photoBlobUrls: {},
  uploadingPhoto: false,
  facetsOpen: false,
  naChosen: {},          // id -> true : « na » choisi dans la session courante
  attrKeyDraft: '',
  attrValDraft: '',

  analyzing: false,
  aiResult: null,

  recording: false,
  speechSupported: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  noteDraft: '',

  batiment: {},          // contenu de dossiers.batiment_info

  projection: null,
  projectionLoading: false,
  downloadingDocx: false,
  downloadingXlsx: false,
};

try { state.token = localStorage.getItem(TOKEN_KEY) || null; } catch (e) { state.token = null; }

const root = document.getElementById('app');

/* ============================================================
   Small helpers
   ============================================================ */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function slug(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'dossier';
}

function formatMoneyCompact(n) {
  if (n == null || isNaN(n)) return '—';
  if (Math.abs(n) >= 1000000) {
    return (n / 1000000).toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' M$';
  }
  return fmtCAD.format(Math.round(n));
}

function toInt(v) {
  if (v == null || v === '') return null;
  const n = parseInt(String(v).replace(/[^\d-]/g, ''), 10);
  return isNaN(n) ? null : n;
}

let toastTimer = null;
function showToast(msg) {
  state.toast = msg;
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; render(); }, 2600);
}

function friendlyError(e) {
  if (!e) return 'Une erreur est survenue.';
  if (e.message === 'OFFLINE') return 'Vous êtes hors connexion.';
  if (e.message === 'SESSION_EXPIRED') return 'Votre session a expiré.';
  return e.message || 'Une erreur est survenue.';
}

// Écrit un statut d'enregistrement sans déclencher de re-rendu (préserve la saisie en cours).
let statusTimer = null;
function setSaveStatus(id, txt) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = txt;
  clearTimeout(statusTimer);
  if (txt) statusTimer = setTimeout(() => { const e2 = document.getElementById(id); if (e2) e2.textContent = ''; }, 2200);
}

/* ============================================================
   API layer
   ============================================================ */

async function apiFetch(path, opts, config) {
  opts = opts || {};
  config = config || {};
  const auth = config.auth !== false;
  if (!state.online) throw new Error('OFFLINE');
  const headers = Object.assign({}, opts.headers || {});
  if (auth && state.token) headers['Authorization'] = 'Bearer ' + state.token;
  let res;
  try {
    res = await fetch(path, Object.assign({}, opts, { headers }));
  } catch (e) {
    throw new Error('Erreur réseau. Vérifiez votre connexion.');
  }
  if (auth && res.status === 401) {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    state.token = null; state.user = null; state.dossier = null; state.dossiers = []; state.components = [];
    state.screen = 'login';
    state.loginError = 'Votre session a expiré. Reconnectez-vous.';
    render();
    throw new Error('SESSION_EXPIRED');
  }
  return res;
}

async function apiJson(path, opts, config) {
  const res = await apiFetch(path, opts, config);
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error((data && data.error) || `Erreur (${res.status})`);
  return data;
}

async function loadCompanyLogo() {
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  const co = state.user && state.user.company;
  if (!co || !co.hasLogo) { render(); return; }
  try {
    const res = await apiFetch(`/api/companies/${co.id}/logo`);
    if (!res.ok) throw new Error('logo indisponible');
    const blob = await res.blob();
    state.companyLogoUrl = URL.createObjectURL(blob);
  } catch (e) {
    state.companyLogoUrl = null;
  }
  render();
}

/* ============================================================
   Boot / auth / dossiers
   ============================================================ */

async function boot() {
  if (state.token) {
    state.screen = 'loading';
    render();
    try {
      state.user = await apiJson('/api/auth/me');
      loadCompanyLogo();
      await loadDossiers();
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') { state.screen = 'login'; render(); }
    }
  } else {
    state.screen = 'login';
    render();
  }
}

async function doLogin(email, password) {
  if (!state.online) { state.loginError = 'Vous êtes hors connexion.'; render(); return; }
  state.loginLoading = true; state.loginError = null; render();
  try {
    const data = await apiJson('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }, { auth: false });
    state.token = data.token; state.user = data.user;
    try { localStorage.setItem(TOKEN_KEY, data.token); } catch (e) {}
    loadCompanyLogo();
    await loadDossiers();
  } catch (e) {
    state.loginError = friendlyError(e);
    state.loginPassword = '';
  } finally {
    state.loginLoading = false; render();
  }
}

function logout() {
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  Object.assign(state, {
    token: null, user: null, dossier: null, dossiers: [], components: [],
    activeComponent: null, activeId: null, projection: null, error: null,
    batiment: {}, naChosen: {}, loginError: null, screen: 'login',
    zone: null, facade: null, unitNo: '', recent: [], quickRateId: null, pendingPhoto: null,
  });
  render();
}

async function loadDossiers() {
  state.screen = 'loading'; state.error = null; render();
  try {
    const dossiers = await apiJson('/api/dossiers');
    state.dossiers = dossiers;
    if (dossiers.length === 1) {
      await selectDossier(dossiers[0].id);
      return;
    }
    state.screen = 'dossiers';
    render();
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') {
      state.screen = 'login';
      state.loginError = friendlyError(e);
      render();
    }
  }
}

function parseJsonObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const o = JSON.parse(raw);
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}

/* ---------- Mémoire de visite (par dossier, sur l'appareil) ---------- */

const VISITE_KEY = 'cs_terrain_visite_';

function loadVisite(dossierId) {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(VISITE_KEY + dossierId) || '{}') || {}; } catch (e) { v = {}; }
  state.zone = ZONE_KEYS.includes(v.zone) ? v.zone : null;
  state.facade = POSITIONS.some(p => p.v === v.facade) ? v.facade : null;
  state.unitNo = typeof v.unitNo === 'string' ? v.unitNo : '';
  state.recent = Array.isArray(v.recent) ? v.recent.filter(x => typeof x === 'string').slice(0, 6) : [];
}

function saveVisite() {
  if (!state.dossier) return;
  try {
    localStorage.setItem(VISITE_KEY + state.dossier.id, JSON.stringify({
      zone: state.zone, facade: state.facade, unitNo: state.unitNo, recent: state.recent,
    }));
  } catch (e) { /* stockage indisponible : la visite fonctionne sans mémoire */ }
}

function touchRecent(id) {
  if (!id) return;
  state.recent = [id].concat(state.recent.filter(x => x !== id)).slice(0, 6);
  saveVisite();
}

function setZone(zone) {
  state.zone = zone && ZONE_KEYS.includes(zone) ? zone : null;
  if (state.zone !== 'exterieur') state.facade = null;
  state.quickRateId = null;
  saveVisite();
  window.scrollTo(0, 0);
  render();
}

async function selectDossier(id) {
  state.screen = 'loading'; render();
  try {
    const [dossier, components] = await Promise.all([
      apiJson(`/api/dossiers/${id}`),
      apiJson(`/api/dossiers/${id}/components`),
    ]);
    state.dossier = dossier;
    state.components = components;
    state.batiment = parseJsonObject(dossier.batiment_info);
    state.naChosen = {};
    state.filter = 'all'; state.search = '';
    state.quickRateId = null; state.pendingPhoto = null;
    loadVisite(id);
    state.screen = 'accueil';
    render();
    loadProjection(id);
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') {
      state.error = friendlyError(e);
      state.screen = 'dossiers';
      render();
    }
  }
}

async function loadProjection(id) {
  state.projectionLoading = true; render();
  try {
    state.projection = await apiJson(`/api/dossiers/${id}/projection`);
  } catch (e) {
    state.projection = null;
  } finally {
    state.projectionLoading = false; render();
  }
}

/* ============================================================
   Fiche (component detail)
   ============================================================ */

async function openFiche(id) {
  touchRecent(id);
  closePhotoPicker();
  state.quickRateId = null;
  state.activeId = id; state.screen = 'fiche'; state.aiResult = null;
  state.analyzing = false; state.recording = false; state.noteDraft = '';
  state.ficheLoading = true; state.activeComponent = null; state.error = null;
  state.attrKeyDraft = ''; state.attrValDraft = ''; state.facetsOpen = false;
  render();
  try {
    const comp = await apiJson(`/api/components/${id}`);
    state.activeComponent = comp;
    state.facetsOpen = !!(comp.position || comp.emplacement || comp.variante);
    state.ficheLoading = false;
    render();
    loadPhotoBlobs(comp.photos || []);
  } catch (e) {
    state.ficheLoading = false;
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

async function loadPhotoBlobs(photos) {
  for (const p of photos) {
    if (state.photoBlobUrls[p.id]) continue;
    try {
      const res = await apiFetch(`/api/photos/${p.id}/file`);
      if (!res.ok) continue;
      const blob = await res.blob();
      state.photoBlobUrls[p.id] = URL.createObjectURL(blob);
      render();
    } catch (e) { /* ignore individual photo failures */ }
  }
}

function applyComponentPatch(id, patch) {
  if (state.activeComponent && state.activeComponent.id === id) {
    state.activeComponent = Object.assign({}, state.activeComponent, patch);
  }
  state.components = state.components.map(c => (c.id === id ? Object.assign({}, c, patch) : c));
}

async function patchComponent(id, patch) {
  try {
    const res = await apiFetch(`/api/components/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || `Erreur (${res.status})`);
    const merged = Object.assign({}, patch, (data && typeof data === 'object') ? data : {});
    applyComponentPatch(id, merged);
    return merged;
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
    throw e;
  }
}

// Enregistrement d'un champ de composante. Applique la valeur localement de façon
// synchrone (pour qu'un re-rendu déclenché entre-temps ne perde pas la saisie),
// puis pousse le PATCH.
function saveCompField(field, value, opts) {
  const id = state.activeId;
  if (!id || !state.activeComponent) return false;
  const force = !!(opts && opts.force);
  const cur = state.activeComponent[field];
  const same = (cur == null ? '' : String(cur)) === (value == null ? '' : String(value));
  if (same && !force) return false;
  if (!state.online) { showToast('Hors connexion : modification non enregistrée.'); return false; }
  const patch = {}; patch[field] = value;
  applyComponentPatch(id, patch);
  setSaveStatus('ficheStatus', 'Enregistrement…');
  patchComponent(id, patch)
    .then(() => setSaveStatus('ficheStatus', 'Enregistré'))
    .catch(() => setSaveStatus('ficheStatus', ''));
  return true;
}

function onRatingClick(raw) {
  if (!state.activeComponent) return;
  const isNa = raw === 'na';
  const value = isNa ? null : toInt(raw);
  if (isNa) state.naChosen[state.activeId] = true;
  else delete state.naChosen[state.activeId];
  saveCompField('rating', value, { force: true });
  render();
}

function onRflagClick() {
  const c = state.activeComponent;
  if (!c) return;
  if (saveCompField('r_flag', c.r_flag ? 0 : 1, { force: true })) render();
}

function onFacetClick(field, value) {
  const c = state.activeComponent;
  if (!c) return;
  const next = (c[field] === value) ? null : value;
  if (saveCompField(field, next, { force: true })) render();
}

function onYearBlur(e) {
  if (!state.activeComponent) return;
  const v = e.target.value.trim();
  let payload;
  if (v === '') payload = null;
  else if (/^\d{4}$/.test(v)) payload = parseInt(v, 10);
  else payload = v;
  if (saveCompField('install_year', payload)) render();
}

function onNumberBlur(field, e) {
  if (!state.activeComponent) return;
  const v = toInt(e.target.value);
  if (saveCompField(field, v)) render();
}

/* ---------- attributs ---------- */

function componentAttrs(c) {
  return parseJsonObject(c && c.attributs);
}

function saveAttrs(obj) {
  const keys = Object.keys(obj);
  const payload = keys.length ? JSON.stringify(obj) : null;
  return saveCompField('attributs', payload, { force: true });
}

function onAttrAdd() {
  const c = state.activeComponent;
  if (!c) return;
  const k = (state.attrKeyDraft || '').trim();
  const v = (state.attrValDraft || '').trim();
  if (!k) { showToast('Nommez le champ à ajouter.'); return; }
  const attrs = componentAttrs(c);
  attrs[k] = v;
  if (saveAttrs(attrs)) { state.attrKeyDraft = ''; state.attrValDraft = ''; render(); }
}

function onAttrDelete(key) {
  const c = state.activeComponent;
  if (!c) return;
  const attrs = componentAttrs(c);
  delete attrs[key];
  if (saveAttrs(attrs)) render();
}

function onAttrValueBlur(key, e) {
  const c = state.activeComponent;
  if (!c) return;
  const attrs = componentAttrs(c);
  const v = e.target.value;
  if ((attrs[key] == null ? '' : String(attrs[key])) === v) return;
  attrs[key] = v;
  saveAttrs(attrs);
}

/* ---------- photos ---------- */

function triggerPhotoInput() {
  if (!state.online) { showToast('Hors connexion : ajout de photo indisponible.'); return; }
  const input = document.getElementById('photoFileInput');
  if (input) input.click();
}

// Étiquette d'unité ajoutée aux photos prises pendant la visite d'une unité.
function photoUnitLabel() {
  return state.zone === 'unite' ? String(state.unitNo || '').trim().slice(0, 20) : '';
}

async function uploadPhoto(componentId, file) {
  const fd = new FormData();
  fd.append('file', file);
  const unite = photoUnitLabel();
  if (unite) fd.append('unite', unite);
  const res = await apiFetch(`/api/components/${componentId}/photos`, { method: 'POST', body: fd });
  let data = null;
  try { data = await res.json(); } catch (e2) {}
  if (!res.ok) throw new Error((data && data.error) || 'Le téléversement de la photo a échoué.');
  if (state.activeComponent && state.activeComponent.id === componentId) {
    state.activeComponent = Object.assign({}, state.activeComponent, { photos: (state.activeComponent.photos || []).concat([data]) });
  }
  state.components = state.components.map(c => (c.id === componentId
    ? Object.assign({}, c, { photos: (typeof c.photos === 'number' ? c.photos : (c.photos ? c.photos.length : 0)) + 1 })
    : c));
  touchRecent(componentId);
  return data;
}

async function onPhotoFileChange(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file || !state.activeId) return;
  state.uploadingPhoto = true; state.error = null; render();
  try {
    const data = await uploadPhoto(state.activeId, file);
    state.uploadingPhoto = false;
    render();
    loadPhotoBlobs([data]);
  } catch (e2) {
    state.uploadingPhoto = false;
    if (e2.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e2); render(); }
  }
}

/* ---------- capture rapide depuis la liste ---------- */

// Photo directement sur une ligne (id) ou « photo d'abord » (id absent).
function triggerQuickPhoto(id) {
  if (!state.online) { showToast('Hors connexion : ajout de photo indisponible.'); return; }
  state.photoTargetId = id || null;
  const input = document.getElementById('quickPhotoInput');
  if (input) input.click();
}

function compName(id) {
  const c = state.components.find(x => x.id === id);
  return c ? c.name : '';
}

async function sendQuickPhoto(id, file) {
  state.uploadingFor = id; state.error = null; render();
  try {
    await uploadPhoto(id, file);
    state.uploadingFor = null;
    const u = photoUnitLabel();
    showToast(`Photo ajoutée · ${compName(id)}${u ? ` · Unité ${u}` : ''}`);
  } catch (e2) {
    state.uploadingFor = null;
    if (e2.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e2); render(); }
  }
}

function onQuickPhotoChange(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const target = state.photoTargetId;
  state.photoTargetId = null;
  if (target) { sendQuickPhoto(target, file); return; }
  // Photo d'abord : on garde le fichier et on demande à quelle composante l'associer.
  closePhotoPicker();
  state.pendingPhoto = { file, url: URL.createObjectURL(file) };
  state.pickerSearch = '';
  render();
}

function closePhotoPicker() {
  if (state.pendingPhoto && state.pendingPhoto.url) URL.revokeObjectURL(state.pendingPhoto.url);
  state.pendingPhoto = null;
  state.pickerSearch = '';
}

function attachPendingPhoto(id) {
  const p = state.pendingPhoto;
  if (!p) return;
  const file = p.file;
  closePhotoPicker();
  sendQuickPhoto(id, file);
}

function toggleQuickRate(id) {
  state.quickRateId = state.quickRateId === id ? null : id;
  render();
}

// Cote en un geste : enregistre la cote et marque la composante documentée.
// L'observation peut être complétée plus tard depuis la fiche.
async function quickRate(id, raw) {
  if (!state.online) { showToast('Hors connexion : modification non enregistrée.'); return; }
  const isNa = raw === 'na';
  const rating = isNa ? null : toInt(raw);
  if (isNa) state.naChosen[id] = true; else delete state.naChosen[id];
  const patch = { rating, done: 1 };
  applyComponentPatch(id, patch);
  state.quickRateId = null;
  touchRecent(id);
  const r = ratingInfo(rating) || RATING_NA;
  showToast(`${compName(id)} · ${r.label}`);
  try { await patchComponent(id, patch); } catch (e) { /* erreur déjà affichée */ }
}

/* ---------- AI analyze ---------- */

async function analyze() {
  if (state.analyzing || !state.activeId) return;
  if (!state.online) { showToast('Analyse indisponible hors connexion.'); return; }
  state.analyzing = true; state.error = null; render();
  try {
    const result = await apiJson(`/api/components/${state.activeId}/analyze`, { method: 'POST' });
    state.aiResult = result;
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    state.analyzing = false; render();
  }
}

function parseCostEstimate(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isNaN(v) ? null : Math.round(v);
  const cleaned = String(v).replace(/[^\d.,]/g, '');
  if (!cleaned) return null;
  const n = parseFloat(cleaned.replace(/\s/g, '').replace(/,(\d{3})/g, '$1').replace(',', '.'));
  return isNaN(n) ? null : Math.round(n);
}

async function applyAi() {
  if (!state.aiResult || !state.activeId) return;
  if (!state.online) { showToast('Hors connexion : impossible d’appliquer les valeurs.'); return; }
  const r = state.aiResult;
  const patch = {};
  if (typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 4) patch.rating = r.rating;
  if (typeof r.observation === 'string' && r.observation.trim()) patch.observation = r.observation.trim();
  if (typeof r.causePossible === 'string' && r.causePossible.trim()) patch.cause_possible = r.causePossible.trim();
  if (typeof r.delaiSuggere === 'string' && r.delaiSuggere.trim()) patch.delai_suggere = r.delaiSuggere.trim();
  if (typeof r.consequences === 'string' && r.consequences.trim()) patch.consequences = r.consequences.trim();
  if (typeof r.costEstimate === 'number' && !isNaN(r.costEstimate)) patch.replacement_cost = Math.round(r.costEstimate);
  if (!Object.keys(patch).length) { state.aiResult = null; showToast('Rien à appliquer.'); return; }
  applyComponentPatch(state.activeId, patch);
  state.aiResult = null;
  render();
  try { await patchComponent(state.activeId, patch); } catch (e) { /* error already surfaced */ }
}

/* ---------- voice note ---------- */

let recognition = null;

function toggleVoice() {
  if (!state.speechSupported || !state.activeId) return;
  if (state.recording) {
    if (recognition) { try { recognition.stop(); } catch (e) {} }
    return;
  }
  if (!state.online) { showToast('Micro indisponible hors connexion.'); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SR();
  recognition.lang = 'fr-CA';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  let transcript = '';
  recognition.onresult = (e) => {
    for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript + ' ';
  };
  recognition.onerror = () => {
    state.recording = false;
    state.error = 'La reconnaissance vocale a échoué. Réessayez.';
    render();
  };
  recognition.onend = () => {
    state.recording = false; render();
    const t = transcript.trim();
    if (t) submitTranscript(t);
  };
  state.recording = true; state.error = null; render();
  try { recognition.start(); } catch (e) { state.recording = false; render(); }
}

async function submitTranscript(transcript) {
  try {
    const data = await apiJson(`/api/components/${state.activeId}/structure-note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript }),
    });
    applyComponentPatch(state.activeId, { note: data.note });
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  }
  render();
}

function onNoteFallbackSend() {
  const val = (state.noteDraft || '').trim();
  if (!val) return;
  if (!state.online) { showToast('Hors connexion : impossible d’envoyer la note.'); return; }
  state.noteDraft = '';
  render();
  submitTranscript(val);
}

async function saveFiche() {
  if (!state.activeId) return;
  if (!state.online) { showToast('Hors connexion : impossible d’enregistrer.'); return; }
  const id = state.activeId;
  applyComponentPatch(id, { done: 1 });
  // En visite par zone, « suivante » ouvre la prochaine composante à faire de la zone.
  const next = state.zone ? nextInZone(id) : null;
  if (next) openFiche(next.id);
  else { state.screen = 'liste'; render(); }
  try { await patchComponent(id, { done: 1 }); } catch (e) { /* error already surfaced */ }
}

/* ============================================================
   Fiche d'immeuble
   ============================================================ */

function immGet(sec, key) {
  const s = state.batiment && state.batiment[sec];
  const v = s ? s[key] : null;
  return v == null ? '' : v;
}

function immSetLocal(sec, key, val) {
  if (!state.batiment || typeof state.batiment !== 'object') state.batiment = {};
  if (!state.batiment[sec]) state.batiment[sec] = {};
  if (val === '' || val == null) delete state.batiment[sec][key];
  else state.batiment[sec][key] = val;
  if (!Object.keys(state.batiment[sec]).length) delete state.batiment[sec];
}

async function saveBatiment() {
  if (!state.dossier) return;
  if (!state.online) { showToast('Hors connexion : modification non enregistrée.'); return; }
  setSaveStatus('immStatus', 'Enregistrement…');
  try {
    const payload = JSON.stringify(state.batiment || {});
    const data = await apiJson(`/api/dossiers/${state.dossier.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batiment_info: payload }),
    });
    if (data && typeof data === 'object') state.dossier = Object.assign({}, state.dossier, data);
    setSaveStatus('immStatus', 'Enregistré');
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
    setSaveStatus('immStatus', '');
  }
}

function onImmChoice(sec, key, val) {
  const cur = immGet(sec, key);
  immSetLocal(sec, key, cur === val ? '' : val);
  render();
  saveBatiment();
}

function onImmTextBlur(sec, key, e) {
  const v = e.target.value.trim();
  if (String(immGet(sec, key)) === v) return;
  immSetLocal(sec, key, v);
  saveBatiment();
}

async function saveDossierField(field, value) {
  if (!state.dossier) return;
  if (!state.online) { showToast('Hors connexion : modification non enregistrée.'); return; }
  setSaveStatus('immStatus', 'Enregistrement…');
  try {
    const patch = {}; patch[field] = value;
    const data = await apiJson(`/api/dossiers/${state.dossier.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    state.dossier = Object.assign({}, state.dossier, patch, (data && typeof data === 'object') ? data : {});
    setSaveStatus('immStatus', 'Enregistré');
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
    setSaveStatus('immStatus', '');
  }
}

function onDossierNumberBlur(field, e) {
  if (!state.dossier) return;
  const v = toInt(e.target.value);
  const cur = state.dossier[field] == null ? null : toInt(state.dossier[field]);
  if (v === cur) return;
  saveDossierField(field, v);
}

/* ============================================================
   Derived view data
   ============================================================ */

function replacementYear(c) {
  const yr = toInt(c && c.install_year);
  const vu = toInt(c && c.useful_life_years);
  if (!yr || !vu) return null;
  const year = yr + vu;
  return { year, delta: year - new Date().getFullYear() };
}

function computeStats() {
  const comps = state.components;
  const total = comps.length;
  const done = comps.filter(c => c.done).length;
  const todo = total - done;
  const critical = comps.filter(c => c.done && c.rating >= 3).length;
  const photosTotal = comps.reduce((a, c) => a + (typeof c.photos === 'number' ? c.photos : (c.photos ? c.photos.length : 0)), 0);
  return { total, done, todo, critical, photosTotal, pct: total ? Math.round((done / total) * 100) : 0 };
}

function statusOk(c, f) {
  if (f === 'todo' && c.done) return false;
  if (f === 'done' && !c.done) return false;
  if (f === 'action' && !(c.done && c.rating >= 3)) return false;
  return true;
}

// Périmètre de la visite en cours : zone choisie et, à l'extérieur, façade.
// Une composante sans position de façade reste visible sur toutes les façades.
function inScope(c) {
  if (!inZone(c, state.zone)) return false;
  if (state.zone === 'exterieur' && state.facade && c.position && c.position !== state.facade) return false;
  return true;
}

function scopeComponents() {
  return state.components.filter(inScope);
}

function filteredComponents() {
  const f = state.filter, q = state.search.trim();
  return state.components.filter(c => inScope(c) && statusOk(c, f) && (!q || matchesSearch(c, q)));
}

// Résultats de recherche hors de la zone en cours, montrés à la suite.
function outOfScopeMatches() {
  const q = state.search.trim();
  if (!q || !state.zone) return [];
  return state.components.filter(c => !inScope(c) && statusOk(c, state.filter) && matchesSearch(c, q));
}

function zoneStats(zone) {
  const all = state.components.filter(c => inZone(c, zone));
  return { total: all.length, done: all.filter(c => c.done).length };
}

function nextInZone(afterId) {
  const scope = scopeComponents();
  const idx = scope.findIndex(c => c.id === afterId);
  const ordered = idx >= 0 ? scope.slice(idx + 1).concat(scope.slice(0, idx)) : scope;
  return ordered.find(c => !c.done && c.id !== afterId) || null;
}

// Zone principale d'une composante : la première de sa liste (ordre de ZONES).
function primaryZone(c) {
  return componentZones(c)[0] || 'communs';
}

function facetSuffix(c) {
  const bits = [];
  if (c.variante) bits.push(c.variante);
  if (c.position) bits.push(c.position);
  if (c.emplacement) {
    const e = EMPLACEMENTS.find(x => x.v === c.emplacement);
    bits.push(e ? e.label : c.emplacement);
  }
  return bits.join(' · ');
}

function rowVals(c) {
  const info = catInfo(c.cat);
  const photoCount = typeof c.photos === 'number' ? c.photos : (c.photos ? c.photos.length : 0);
  let statusLabel, statusColor, statusBg, thumbBg, thumbColor, sub;
  if (c.done) {
    const r = ratingInfo(c.rating) || RATING_NA;
    statusLabel = r.pill; statusColor = r.color; statusBg = r.bg;
    thumbBg = r.bg; thumbColor = r.color;
    const bits = [];
    if (photoCount) bits.push(photoCount + ' photo' + (photoCount > 1 ? 's' : ''));
    if (c.delai_suggere) bits.push(c.delai_suggere);
    else if (c.observation) bits.push(String(c.observation).slice(0, 48));
    sub = bits.join(' · ') || 'Documentée';
  } else {
    statusLabel = 'À documenter'; statusColor = 'var(--ink-500)'; statusBg = 'var(--ink-100)';
    thumbBg = 'var(--ink-050)'; thumbColor = 'var(--ink-400)';
    const f = facetSuffix(c);
    sub = f || (c.qty && c.qty !== '—' ? c.qty : 'À visiter');
  }
  const facets = c.done ? facetSuffix(c) : '';
  return {
    id: c.id, name: c.name, code: c.uniformat_code || '', facets,
    sub, statusLabel, statusColor, statusBg, thumbBg, thumbColor, thumbIcon: info.icon,
    rflag: !!c.r_flag,
    aiTag: !!(c.ai_suggested && !c.done),
    done: !!c.done, rating: c.rating, photoCount,
  };
}

function computeGroups() {
  const fl = filteredComponents();
  if (state.zone) {
    // En zone : liste à plat, « à faire » d'abord, les composantes faites ensuite.
    const todo = fl.filter(c => !c.done), done = fl.filter(c => c.done);
    const groups = [];
    if (todo.length) groups.push({ key: 'z-todo', label: 'À faire', icon: 'circle-dashed', done: 0, total: todo.length, items: todo.map(rowVals) });
    if (done.length) groups.push({ key: 'z-done', label: 'Faites', icon: 'circle-check', done: done.length, total: done.length, items: done.map(rowVals), dim: true });
    const others = outOfScopeMatches();
    if (others.length) groups.push({ key: 'z-other', label: 'Autres zones', icon: 'map', done: others.filter(c => c.done).length, total: others.length, items: others.map(rowVals) });
    return groups;
  }
  const known = Object.keys(CATS);
  const groups = known.map(k => {
    const all = state.components.filter(c => c.cat === k);
    const items = fl.filter(c => c.cat === k);
    return {
      key: k, label: CATS[k].label, icon: CATS[k].icon,
      done: all.filter(c => c.done).length, total: all.length,
      items: items.map(rowVals),
    };
  });
  const isOther = c => !CATS[c.cat];
  const othersAll = state.components.filter(isOther);
  if (othersAll.length) {
    groups.push({
      key: 'autres', label: CAT_AUTRES.label, icon: CAT_AUTRES.icon,
      done: othersAll.filter(c => c.done).length, total: othersAll.length,
      items: fl.filter(isOther).map(rowVals),
    });
  }
  return groups.filter(g => g.items.length > 0);
}

function recommendedScenario(projection) {
  if (!projection || !Array.isArray(projection.scenarios) || !projection.scenarios.length) return null;
  return projection.scenarios.find(s => s.code === projection.recommendedCode) || projection.scenarios[0];
}

function computeDecades(projection) {
  const scenario = recommendedScenario(projection);
  if (!scenario || !Array.isArray(scenario.years) || !scenario.years.length) return [];
  const years = scenario.years;
  const buckets = [];
  for (let i = 0; i < 5; i++) {
    const slice = years.slice(i * 5, i * 5 + 5);
    if (!slice.length) continue;
    const sum = slice.reduce((a, y) => a + (y.debours || 0), 0);
    buckets.push({ label: `${i * 5 + 1}-${Math.min((i + 1) * 5, years.length)}`, sum });
  }
  const max = Math.max(1, ...buckets.map(b => b.sum));
  const colors = ['var(--orange)', '#fff', 'rgba(255,255,255,.5)', '#fff', 'rgba(255,255,255,.5)'];
  return buckets.map((b, i) => ({ label: b.label, h: Math.max(4, Math.round((b.sum / max) * 100)) + '%', color: colors[i % colors.length] }));
}

/* ============================================================
   Reports
   ============================================================ */

async function downloadReport(kind) {
  if (!state.dossier) return;
  if (!state.online) { showToast('Téléchargement indisponible hors connexion.'); return; }
  const key = kind === 'docx' ? 'downloadingDocx' : 'downloadingXlsx';
  state[key] = true; state.error = null; render();
  try {
    const res = await apiFetch(`/api/dossiers/${state.dossier.id}/report.${kind}`);
    if (!res.ok) throw new Error("Le rapport n'est pas disponible pour le moment.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug(state.dossier.name)}-rapport.${kind}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    state[key] = false; render();
  }
}

async function generateReports() {
  await downloadReport('docx');
  await downloadReport('xlsx');
}

/* ============================================================
   Render
   ============================================================ */

function render() {
  const active = document.activeElement;
  const activeId = active && active.id;
  const scrollY = window.scrollY;
  let selStart = null, selEnd = null;
  if (activeId && active && typeof active.selectionStart === 'number') {
    selStart = active.selectionStart; selEnd = active.selectionEnd;
  }
  root.innerHTML = screenHtml();
  if (window.lucide) window.lucide.createIcons();
  if (scrollY) window.scrollTo(0, scrollY);
  if (activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (selStart != null && typeof el.setSelectionRange === 'function') {
        try { el.setSelectionRange(selStart, selEnd); } catch (e) {}
      }
    }
  }
}

function screenHtml() {
  if (state.screen === 'login') return loginHtml() + toastHtml();
  return `<div class="app-shell">${offlineBarHtml()}${errorBannerHtml()}${bodyForScreen()}</div>${toastHtml()}`;
}

function bodyForScreen() {
  switch (state.screen) {
    case 'dossiers': return dossiersHtml();
    case 'accueil': return accueilHtml();
    case 'immeuble': return immeubleHtml();
    case 'liste': return listeHtml();
    case 'fiche': return ficheHtml();
    case 'synthese': return syntheseHtml();
    case 'loading':
    default: return loadingHtml();
  }
}

function offlineBarHtml() {
  if (state.online) return '';
  return `<div class="offline-bar"><i data-lucide="wifi-off"></i>Hors connexion — certaines actions sont indisponibles</div>`;
}

function errorBannerHtml() {
  if (!state.error) return '';
  return `<div class="error-banner"><i data-lucide="alert-triangle"></i><div class="msg">${esc(state.error)}</div><button data-action="dismiss-error" aria-label="Fermer"><i data-lucide="x" style="width:15px;height:15px"></i></button></div>`;
}

function toastHtml() {
  if (!state.toast) return '';
  return `<div class="toast">${esc(state.toast)}</div>`;
}

function loadingHtml() {
  return `<div class="loading-wrap"><i data-lucide="loader-2" class="spin"></i><span>Chargement…</span></div>`;
}

function loginHtml() {
  return `
  <div class="login-screen">
    <div class="login-brand"><img src="../assets/logo-mark.png" alt=""><span>Condo Strat<b>é</b>gis</span></div>
    <div class="login-card">
      <div class="login-eyebrow">Inspection terrain</div>
      <h1 class="login-title">Connexion</h1>
      ${state.loginError ? `<div class="login-error">${esc(state.loginError)}</div>` : ''}
      ${!state.online ? `<div class="login-error"><i data-lucide="wifi-off" style="width:13px;height:13px;vertical-align:-2px;margin-right:5px"></i>Vous êtes hors connexion.</div>` : ''}
      <form id="loginForm">
        <div class="field"><label for="loginEmail">Courriel</label><input id="loginEmail" data-role="login-email" type="email" autocomplete="username" value="${esc(state.loginEmail || '')}" required></div>
        <div class="field"><label for="loginPassword">Mot de passe</label><input id="loginPassword" data-role="login-password" type="password" autocomplete="current-password" value="${esc(state.loginPassword || '')}" required></div>
        <button class="btn-primary" type="submit" ${state.loginLoading || !state.online ? 'disabled' : ''}>
          ${state.loginLoading ? `<i data-lucide="loader-2" class="spin" style="width:17px;height:17px"></i>Connexion…` : `<i data-lucide="log-in" style="width:17px;height:17px"></i>Se connecter`}
        </button>
      </form>
    </div>
  </div>`;
}

function dossiersHtml() {
  const items = state.dossiers.map(d => {
    const pct = d.stats ? d.stats.pct : 0;
    return `<div class="picker-card" data-action="select-dossier" data-id="${esc(d.id)}">
      <h3>${esc(d.name)}</h3>
      <div class="addr">${esc(d.address || '')}${d.city ? ' · ' + esc(d.city) : ''}</div>
      <div class="picker-bar"><div style="width:${pct}%"></div></div>
      <div class="picker-pct">${pct}% complété · ${d.stats ? d.stats.done : 0}/${d.stats ? d.stats.total : 0}</div>
    </div>`;
  }).join('');
  return `<div class="picker-screen">
    <div class="top-row" style="margin-bottom:20px">
      <div class="brand"><img src="${state.companyLogoUrl || '../assets/logo-mark.png'}" alt=""><span>${esc((state.user && state.user.company && state.user.company.name) || 'Condo Stratégis')}</span></div>
      <button data-action="logout" style="border:none;background:none;color:var(--ink-500);font-size:12px;cursor:pointer">Déconnexion</button>
    </div>
    <div class="eyebrow">Étude de fonds de prévoyance</div>
    <h1 class="page-title">Choisir un<br>dossier</h1>
    ${items || '<div class="empty-state">Aucun dossier disponible pour votre compte.</div>'}
  </div>`;
}

function batimentFilled() {
  const b = state.batiment || {};
  return Object.keys(b).reduce((a, sec) => a + Object.keys(b[sec] || {}).length, 0);
}

function accueilHtml() {
  const d = state.dossier;
  if (!d) return loadingHtml();
  const st = computeStats();
  const facts = [];
  if (d.units) facts.push(`${d.units} unités`);
  if (d.floors) facts.push(`${d.floors} étages`);
  if (d.built_year) facts.push(`construit ${d.built_year}`);
  const immCount = batimentFilled();
  return `
  <div class="scr-accueil">
    <div class="top-row">
      <div class="brand"><img src="${state.companyLogoUrl || '../assets/logo-mark.png'}" alt=""><span>${esc((state.user && state.user.company && state.user.company.name) || 'Condo Stratégis')}</span></div>
      <div class="net-badge ${state.online ? 'online' : 'offline'}"><i data-lucide="${state.online ? 'wifi' : 'wifi-off'}"></i>${state.online ? 'En ligne' : 'Hors connexion'}</div>
    </div>
    <div class="eyebrow">Étude de fonds de prévoyance</div>
    <h1 class="page-title">Visite<br>terrain</h1>
    <div class="dossier-card">
      <div class="dossier-content">
        <div class="dossier-top">
          <div>
            <div class="dossier-name">${esc(d.name)}</div>
            <div class="dossier-addr">${esc(d.address || '')}${d.city ? ' · ' + esc(d.city) : ''}</div>
          </div>
          <div class="dossier-no">DOSSIER<br>${esc(d.dossier_no || '')}</div>
        </div>
        ${facts.length ? `<div class="dossier-facts">${facts.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}
      </div>
      <div class="dossier-progress">
        <div class="dossier-progress-row">
          <span class="dossier-progress-label">Progression</span>
          <span class="dossier-progress-val"><b>${st.done}</b> / ${st.total} documentées</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${st.pct}%"></div></div>
      </div>
    </div>
    <div class="stats-grid">
      <div class="stat-tile"><div class="num">${st.photosTotal}</div><div class="lbl">Photos</div></div>
      <div class="stat-tile"><div class="num accent">${st.critical}</div><div class="lbl">À traiter</div></div>
      <div class="stat-tile"><div class="num">${st.todo}</div><div class="lbl">À faire</div></div>
    </div>
    <button class="nav-card" data-action="go-immeuble">
      <div class="icon"><i data-lucide="clipboard-list"></i></div>
      <div class="mid">
        <div class="t">Fiche d'immeuble</div>
        <div class="s">${immCount ? immCount + ' réponse' + (immCount > 1 ? 's' : '') + ' consignée' + (immCount > 1 ? 's' : '') : 'Documents, caractéristiques, derniers remplacements'}</div>
      </div>
      <i data-lucide="chevron-right" class="go"></i>
    </button>
    <div class="ai-banner">
      <div class="icon"><i data-lucide="sparkles"></i></div>
      <div>
        <div class="title">Checklist générée par l'IA</div>
        <div class="body">${st.total} composante${st.total > 1 ? 's' : ''} identifiée${st.total > 1 ? 's' : ''} pour ce dossier. Ajustez sur le terrain au fil de la visite.</div>
      </div>
    </div>
    <button class="btn-cta" data-action="go-liste"><i data-lucide="play"></i>Reprendre la visite</button>
    <button class="btn-outline" data-action="go-synth">Synthèse &amp; rapports</button>
  </div>`;
}

/* ---------- Fiche d'immeuble ---------- */

function triHtml(sec, key, choices) {
  const cur = String(immGet(sec, key));
  return `<div class="seg">${choices.map(ch => {
    const on = cur === ch[0];
    return `<button class="seg-btn ${on ? 'on' : ''}" data-action="imm-choice" data-sec="${esc(sec)}" data-key="${esc(key)}" data-val="${esc(ch[0])}">${esc(ch[1])}</button>`;
  }).join('')}</div>`;
}

function immTextHtml(sec, key, placeholder, mode) {
  const id = `imm_${sec}_${key}`;
  return `<input class="imm-input" id="${id}" data-role="imm-text" data-sec="${esc(sec)}" data-key="${esc(key)}"
    value="${esc(immGet(sec, key))}" placeholder="${esc(placeholder || '')}" ${mode ? `inputmode="${mode}"` : ''}>`;
}

function immeubleHtml() {
  const d = state.dossier;
  if (!d) return loadingHtml();
  const OUI_NON_ND = [['oui', 'Oui'], ['non', 'Non'], ['nd', 'nd']];
  const OUI_NON = [['oui', 'Oui'], ['non', 'Non']];

  const docsHtml = IMM_DOCS.map(([k, label]) => `
    <div class="imm-row">
      <div class="imm-q">${esc(label)}</div>
      ${triHtml('documents', k, OUI_NON_ND)}
    </div>`).join('');

  const caracsHtml = IMM_CARACS.map(cfg => {
    let control;
    if (cfg.type === 'ouinon') control = triHtml('caracteristiques', cfg.k, OUI_NON);
    else if (cfg.type === 'choice') control = triHtml('caracteristiques', cfg.k, cfg.choices);
    else if (cfg.type === 'year') control = immTextHtml('caracteristiques', cfg.k, 'AAAA', 'numeric');
    else if (cfg.type === 'number') control = immTextHtml('caracteristiques', cfg.k, '—', 'numeric');
    else control = immTextHtml('caracteristiques', cfg.k, '—');
    const narrow = cfg.type === 'year' || cfg.type === 'number';
    return `<div class="imm-row ${cfg.sub ? 'sub' : ''} ${narrow ? 'narrow' : ''}">
      <div class="imm-q">${esc(cfg.q)}</div>
      ${control}
    </div>`;
  }).join('');

  const remplHtml = IMM_REMPLACEMENTS.map(([k, label]) => `
    <div class="imm-row narrow">
      <div class="imm-q">${esc(label)}</div>
      ${immTextHtml('remplacements', k, 'AAAA', 'numeric')}
    </div>`).join('');

  const entrHtml = IMM_ENTRETIENS.map(([k, label]) => `
    <div class="imm-row narrow">
      <div class="imm-q">${esc(label)}</div>
      ${immTextHtml('entretiens', k, 'mm/aaaa')}
    </div>`).join('');

  return `
  <div class="scr-immeuble">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-accueil"><i data-lucide="chevron-left"></i>Dossier</button>
        <span class="save-status" id="immStatus"></span>
      </div>
      <h2>Fiche d'immeuble</h2>
      <div class="hdr-sub">${esc(d.name)}${d.address ? ' · ' + esc(d.address) : ''}</div>
    </div>
    <div class="imm-body">
      <div class="imm-section">
        <h3><span class="n">1</span>Documents à fournir avant la visite</h3>
        <p class="imm-hint">Chaque document : reçu, non reçu, ou non disponible.</p>
        ${docsHtml}
      </div>

      <div class="imm-section">
        <h3><span class="n">2</span>Caractéristiques du bâtiment</h3>
        ${caracsHtml}
      </div>

      <div class="imm-section">
        <h3><span class="n">3</span>Années des derniers remplacements</h3>
        <p class="imm-hint">À compléter lors de la visite — année du dernier remplacement ou de la dernière réparation majeure.</p>
        ${remplHtml}
      </div>

      <div class="imm-section">
        <h3><span class="n">4</span>Dates des derniers entretiens</h3>
        <p class="imm-hint">Si l'information est disponible (mois / année).</p>
        ${entrHtml}
      </div>

      <div class="imm-section">
        <h3><span class="n">5</span>Solde et cotisation annuelle — FP</h3>
        <div class="imm-row narrow">
          <div class="imm-q">Solde au fonds de prévoyance en début d'année</div>
          <input class="imm-input" id="fundBalanceInput" data-role="dossier-number" data-field="current_fund_balance" inputmode="numeric" placeholder="$" value="${esc(d.current_fund_balance != null ? d.current_fund_balance : '')}">
        </div>
        <div class="imm-row narrow">
          <div class="imm-q">Cotisation annuelle à ce fonds</div>
          <input class="imm-input" id="cotisationInput" data-role="dossier-number" data-field="cotisation_annuelle" inputmode="numeric" placeholder="$" value="${esc(d.cotisation_annuelle != null ? d.cotisation_annuelle : '')}">
        </div>
      </div>

      <div class="imm-foot">Les réponses sont enregistrées automatiquement au fil de la saisie.</div>
    </div>
  </div>`;
}

/* ---------- Liste des composantes ---------- */

function zoneBarHtml() {
  const all = `<button class="zone-btn ${!state.zone ? 'on' : ''}" data-action="set-zone" data-zone="">
      <i data-lucide="layout-list"></i><span class="z-lbl">Tout</span><span class="z-cnt">${computeStats().done}/${computeStats().total}</span>
    </button>`;
  const btns = ZONES.map(z => {
    const st = zoneStats(z.key);
    if (!st.total && state.zone !== z.key) return '';
    const complete = st.total > 0 && st.done === st.total;
    return `<button class="zone-btn ${state.zone === z.key ? 'on' : ''} ${complete ? 'complete' : ''}" data-action="set-zone" data-zone="${z.key}">
      <i data-lucide="${complete ? 'circle-check' : z.icon}"></i><span class="z-lbl">${esc(z.short)}</span><span class="z-cnt">${st.done}/${st.total}</span>
    </button>`;
  }).join('');
  return `<div class="zone-bar">${all}${btns}</div>`;
}

function zoneContextHtml() {
  if (state.zone === 'exterieur') {
    const opts = [{ v: '', label: 'Toutes' }].concat(POSITIONS);
    return `<div class="zone-ctx">
      <span class="ctx-lbl">Façade</span>
      <div class="seg seg-5">${opts.map(p => `<button class="seg-btn ${(state.facade || '') === p.v ? 'on' : ''}" data-action="set-facade" data-val="${p.v}">${p.v ? `<b>${p.v}</b>` : ''}<span>${esc(p.label)}</span></button>`).join('')}</div>
    </div>`;
  }
  if (state.zone === 'unite') {
    return `<div class="zone-ctx unit-ctx">
      <label for="unitInput" class="ctx-lbl">Unité visitée</label>
      <input id="unitInput" class="unit-input" data-role="unit-input" inputmode="text" maxlength="20" value="${esc(state.unitNo)}" placeholder="ex. 304">
      <span class="ctx-hint">${state.unitNo.trim() ? `Photos étiquetées « Unité ${esc(state.unitNo.trim())} »` : 'Optionnel : étiquette les photos'}</span>
    </div>`;
  }
  return '';
}

function recentHtml() {
  if (state.search.trim()) return '';
  const items = state.recent.map(id => state.components.find(c => c.id === id)).filter(Boolean).slice(0, 5);
  if (!items.length) return '';
  return `<div class="recent-row scr"><span class="ctx-lbl">Récentes</span>${items.map(c =>
    `<button class="recent-chip ${c.done ? 'done' : ''}" data-action="open-fiche" data-id="${esc(c.id)}">${c.done ? '<i data-lucide="check"></i>' : ''}${esc(c.name)}</button>`).join('')}</div>`;
}

function listeHtml() {
  const scope = scopeComponents();
  const st = {
    total: scope.length,
    todo: scope.filter(c => !c.done).length,
    done: scope.filter(c => c.done).length,
    critical: scope.filter(c => c.done && c.rating >= 3).length,
  };
  const all = computeStats();
  const chips = [
    { key: 'all', label: 'Tout', count: st.total },
    { key: 'todo', label: 'À faire', count: st.todo },
    { key: 'done', label: 'Fait', count: st.done },
    { key: 'action', label: 'Action requise', count: st.critical },
  ];
  const chipsHtml = chips.map(c => `<button class="chip ${state.filter === c.key ? 'on' : ''}" data-action="filter" data-filter="${c.key}">${c.label} · ${c.count}</button>`).join('');
  const groups = computeGroups();
  const missingAI = scope.filter(c => c.ai_suggested && !c.done).length;
  const groupsHtml = groups.map(g => `
    <div class="grp ${g.dim ? 'dim' : ''}">
      <div class="grp-hdr"><i data-lucide="${g.icon}"></i><span class="lbl">${esc(g.label)}</span><span class="cnt">${g.key.startsWith('z-') ? g.total : `${g.done}/${g.total}`}</span><div class="rule"></div></div>
      ${g.items.map(rowHtml).join('')}
    </div>`).join('');
  const z = zoneInfo(state.zone);
  const zoneDone = z && st.total > 0 && st.todo === 0;
  return `
  <div class="scr-liste">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-accueil"><i data-lucide="chevron-left"></i>Dossier</button>
        <span class="hdr-count">${all.done}/${all.total}</span>
      </div>
      <h2>${z ? esc(z.label) : 'Composantes'}</h2>
      <div class="ctx-lbl where">Où êtes-vous ?</div>
      ${zoneBarHtml()}
      ${zoneContextHtml()}
      <div class="search-box"><i data-lucide="search"></i><input id="searchInput" data-role="search-input" type="search" autocomplete="off" placeholder="${z ? `Rechercher (${esc(z.short.toLowerCase())} d'abord)…` : 'Rechercher une composante…'}" value="${esc(state.search)}">${state.search ? '<button class="search-clear" data-action="clear-search" aria-label="Effacer la recherche"><i data-lucide="x"></i></button>' : ''}</div>
      <div class="chip-row scr">${chipsHtml}</div>
    </div>
    ${recentHtml()}
    ${zoneDone ? `<div class="zone-done-banner"><i data-lucide="circle-check"></i><div class="txt"><b>${esc(z.label)} : tout est documenté.</b> Vous pouvez passer à la zone suivante.</div></div>` : ''}
    ${missingAI > 0 ? `<div class="missing-banner"><i data-lucide="scan-search"></i><div class="txt"><b>${missingAI} composante${missingAI > 1 ? 's' : ''} suggérée${missingAI > 1 ? 's' : ''}</b> par l'IA, non visitée${missingAI > 1 ? 's' : ''}</div></div>` : ''}
    <div class="list-body">
      ${groupsHtml || `<div class="empty-state">${z && !state.search ? `Aucune composante dans la zone « ${esc(z.label)} ». Corrigez la zone d'une composante depuis sa fiche.` : 'Aucune composante ne correspond à ce filtre.'}</div>`}
    </div>
    <input type="file" accept="image/*" capture="environment" id="quickPhotoInput" data-role="quick-photo-input" style="display:none">
    <div class="bottom-bar">
      <button class="btn-photo-first" data-action="photo-first" ${!state.online ? 'disabled' : ''} aria-label="Prendre une photo puis choisir la composante"><i data-lucide="camera"></i></button>
      <button class="btn-dark" data-action="go-synth"><i data-lucide="flag"></i>Terminer la visite</button>
    </div>
    ${photoPickerHtml()}
  </div>`;
}

function quickRateHtml(r) {
  const naOn = r.done && r.rating == null;
  const opts = RATINGS.map(x => `<button class="qr-opt ${r.done && r.rating === x.v ? 'on' : ''}" data-action="quick-rate" data-id="${esc(r.id)}" data-rating="${x.v}" style="--c:${x.color};--bg:${x.bg}"><b>${x.v}</b><span>${esc(x.pill)}</span></button>`).join('');
  return `<div class="quick-rate">${opts}<button class="qr-opt ${naOn ? 'on' : ''}" data-action="quick-rate" data-id="${esc(r.id)}" data-rating="na" style="--c:${RATING_NA.color};--bg:${RATING_NA.bg}"><b>na</b><span>Non appl.</span></button></div>`;
}

function rowHtml(r) {
  const open = state.quickRateId === r.id;
  const uploading = state.uploadingFor === r.id;
  return `<div class="comp-row ${open ? 'open' : ''} ${r.done ? 'is-done' : ''}">
    <div class="comp-line">
      <button class="comp-main" data-action="open-fiche" data-id="${esc(r.id)}">
        <div class="comp-thumb" style="background:${r.thumbBg};color:${r.thumbColor}"><i data-lucide="${r.thumbIcon}"></i></div>
        <div class="comp-mid">
          <div class="name">${esc(r.name)}${r.code ? `<span class="code">${esc(r.code)}</span>` : ''}</div>
          ${r.facets ? `<div class="facets">${esc(r.facets)}</div>` : ''}
          <div class="sub">${esc(r.sub)}</div>
          ${r.aiTag ? `<div class="ai-tag">Suggéré IA</div>` : ''}
        </div>
      </button>
      <div class="comp-end">
        <button class="status-pill as-btn" data-action="quick-rate-toggle" data-id="${esc(r.id)}" style="background:${r.statusBg};color:${r.statusColor}" aria-expanded="${open}" aria-label="Coter rapidement">${esc(r.done ? r.statusLabel : 'Coter')}<i data-lucide="${open ? 'chevron-up' : 'chevron-down'}"></i></button>
        <div class="end-row">
          ${r.rflag ? `<span class="r-pill">R</span>` : ''}
          <button class="quick-cam ${uploading ? 'busy' : ''}" data-action="quick-photo" data-id="${esc(r.id)}" ${!state.online || uploading ? 'disabled' : ''} aria-label="Photo rapide">
            <i data-lucide="${uploading ? 'loader-2' : 'camera'}" class="${uploading ? 'spin' : ''}"></i>${r.photoCount ? `<span class="n">${r.photoCount}</span>` : ''}
          </button>
        </div>
      </div>
    </div>
    ${open ? quickRateHtml(r) : ''}
  </div>`;
}

// Feuille « photo d'abord » : la photo est prise, on choisit la composante.
// Ordre proposé : récentes, puis la zone en cours (à faire d'abord), puis le reste via la recherche.
function photoPickerHtml() {
  const p = state.pendingPhoto;
  if (!p) return '';
  const q = state.pickerSearch.trim();
  let list;
  if (q) {
    const inS = state.components.filter(c => inScope(c) && matchesSearch(c, q));
    const outS = state.components.filter(c => !inScope(c) && matchesSearch(c, q));
    list = inS.concat(outS);
  } else {
    const rec = state.recent.map(id => state.components.find(c => c.id === id)).filter(Boolean).slice(0, 3);
    const scope = scopeComponents().filter(c => !rec.includes(c));
    list = rec.concat(scope.filter(c => !c.done), scope.filter(c => c.done));
  }
  list = list.slice(0, 40);
  const recIds = new Set(q ? [] : state.recent.slice(0, 3));
  const z = zoneInfo(state.zone);
  return `<div class="sheet-backdrop" data-action="picker-cancel"></div>
  <div class="sheet" role="dialog" aria-label="Associer la photo">
    <div class="sheet-hdr">
      <img class="sheet-thumb" src="${p.url}" alt="">
      <div class="sheet-ttl"><b>Associer la photo à…</b><span>${z ? esc(z.label) : 'Toutes les zones'}${photoUnitLabel() ? ` · Unité ${esc(photoUnitLabel())}` : ''}</span></div>
      <button class="sheet-x" data-action="picker-cancel" aria-label="Annuler"><i data-lucide="x"></i></button>
    </div>
    <div class="search-box"><i data-lucide="search"></i><input id="pickerSearch" data-role="picker-search" type="search" autocomplete="off" placeholder="Rechercher une composante…" value="${esc(state.pickerSearch)}"></div>
    <div class="sheet-list">
      ${list.map(c => `<button class="pick-row" data-action="picker-pick" data-id="${esc(c.id)}">
        <i data-lucide="${recIds.has(c.id) ? 'history' : catInfo(c.cat).icon}"></i>
        <span class="nm">${esc(c.name)}${c.position ? ` <em>${esc(c.position)}</em>` : ''}</span>
        ${c.done ? '<i data-lucide="check" class="ok"></i>' : ''}
      </button>`).join('') || '<div class="empty-state">Aucune composante trouvée.</div>'}
    </div>
  </div>`;
}

/* ---------- Fiche composante ---------- */

function ratingListHtml(c) {
  const naOn = c.rating == null && (!!state.naChosen[c.id] || !!c.done);
  const opts = RATINGS.map(r => {
    const on = c.rating === r.v;
    return `<button class="rating-opt ${on ? 'on' : ''}" data-action="set-rating" data-rating="${r.v}"
      style="${on ? `border-color:${r.color};background:${r.bg}` : ''}">
      <span class="num" style="background:${on ? r.color : 'var(--ink-100)'};color:${on ? '#fff' : 'var(--ink-500)'}">${r.v}</span>
      <span class="lbl" style="${on ? `color:${r.color}` : ''}">${esc(r.label)}</span>
      ${on ? `<i data-lucide="check" style="color:${r.color}"></i>` : ''}
    </button>`;
  }).join('');
  const na = `<button class="rating-opt ${naOn ? 'on' : ''}" data-action="set-rating" data-rating="na"
      style="${naOn ? `border-color:${RATING_NA.color};background:${RATING_NA.bg}` : ''}">
      <span class="num" style="background:${naOn ? RATING_NA.color : 'var(--ink-100)'};color:${naOn ? '#fff' : 'var(--ink-500)'}">na</span>
      <span class="lbl">${esc(RATING_NA.label)}</span>
      ${naOn ? `<i data-lucide="check"></i>` : ''}
    </button>`;
  return `<div class="rating-list">${opts}${na}</div>`;
}

function obsFieldHtml(id, role, field, label, value, placeholder) {
  return `<div class="obs-field">
    <label for="${id}">${esc(label)}</label>
    <textarea id="${id}" data-role="${role}" data-field="${esc(field)}" placeholder="${esc(placeholder)}" rows="3">${esc(value || '')}</textarea>
  </div>`;
}

function facetsHtml(c) {
  const posHtml = POSITIONS.map(p => `<button class="seg-btn ${c.position === p.v ? 'on' : ''}" data-action="set-facet" data-field="position" data-val="${p.v}"><b>${p.v}</b><span>${esc(p.label)}</span></button>`).join('');
  const empHtml = EMPLACEMENTS.map(p => `<button class="seg-btn ${c.emplacement === p.v ? 'on' : ''}" data-action="set-facet" data-field="emplacement" data-val="${p.v}">${esc(p.label)}</button>`).join('');
  return `
  <div class="facet-block">
    <div class="facet-lbl">Position de façade</div>
    <div class="seg seg-4">${posHtml}</div>
  </div>
  <div class="facet-block">
    <div class="facet-lbl">Emplacement</div>
    <div class="seg">${empHtml}</div>
  </div>
  <div class="facet-block">
    <div class="facet-lbl">Variante de matériau ou de type</div>
    <input id="varianteInput" class="fld-input" data-role="comp-text" data-field="variante" value="${esc(c.variante || '')}" placeholder="ex. Modules de béton, Bois traité">
  </div>`;
}

function ficheZonesHtml(c) {
  const zs = componentZones(c);
  const manual = !!manualZones(c);
  const btns = ZONES.map(z => `<button class="zone-pick ${zs.includes(z.key) ? 'on' : ''}" data-action="toggle-comp-zone" data-zone="${z.key}"><i data-lucide="${z.icon}"></i>${esc(z.short)}</button>`).join('');
  return `
      <div class="sec-head" style="margin-top:26px">
        <span class="section-lbl" style="margin:0">Zones de visite</span>
        ${manual ? '<button class="link-btn" data-action="reset-comp-zones">Rétablir automatique</button>' : '<span class="zone-auto">automatique</span>'}
      </div>
      <div class="zone-picks">${btns}</div>`;
}

function onToggleCompZone(zone) {
  const c = state.activeComponent;
  if (!c || !ZONE_KEYS.includes(zone)) return;
  const cur = componentZones(c);
  const next = cur.includes(zone) ? cur.filter(z => z !== zone) : cur.concat([zone]);
  if (!next.length) { showToast('Une composante doit appartenir à au moins une zone.'); return; }
  const ordered = ZONE_KEYS.filter(k => next.includes(k));
  if (saveCompField('zones', JSON.stringify(ordered), { force: true })) render();
}

function onResetCompZones() {
  if (saveCompField('zones', null, { force: true })) render();
}

function attributsHtml(c) {
  const attrs = componentAttrs(c);
  const keys = Object.keys(attrs);
  const rows = keys.map((k, i) => `
    <div class="attr-row">
      <span class="k">${esc(k)}</span>
      <input id="attrVal_${i}" class="v" data-role="attr-value" data-key="${esc(k)}" value="${esc(attrs[k])}" placeholder="—">
      <button class="del" data-action="attr-del" data-key="${esc(k)}" aria-label="Retirer ${esc(k)}"><i data-lucide="x"></i></button>
    </div>`).join('');
  const sugg = ATTR_SUGGESTIONS.map(s => `<button class="quick-chip" data-action="attr-suggest" data-key="${esc(s)}">${esc(s)}</button>`).join('');
  return `
    ${keys.length ? `<div class="attr-list">${rows}</div>` : '<div class="attr-empty">Aucun attribut consigné.</div>'}
    <div class="quick-chips">${sugg}</div>
    <div class="attr-add">
      <input id="attrKeyInput" data-role="attr-key-draft" value="${esc(state.attrKeyDraft)}" placeholder="Champ (ex. Marque)">
      <input id="attrValInput" data-role="attr-val-draft" value="${esc(state.attrValDraft)}" placeholder="Valeur">
      <button data-action="attr-add" aria-label="Ajouter l'attribut"><i data-lucide="plus"></i></button>
    </div>`;
}

function ficheHtml() {
  if (state.ficheLoading || !state.activeComponent) return `<div class="scr-fiche">${loadingHtml()}</div>`;
  const c = state.activeComponent;
  const info = catInfo(c.cat);
  const photos = c.photos || [];

  const photoThumbsHtml = photos.map(p => {
    const url = state.photoBlobUrls[p.id];
    return `<div class="photo-thumb ${url ? '' : 'loading'}">${url ? `<img src="${url}" alt="">` : `<i data-lucide="loader-2"></i>`}${url ? `<div class="tag">${esc(p.tag || '')}</div>` : ''}</div>`;
  }).join('');

  const aiCardHtml = state.aiResult ? aiResultHtml(state.aiResult, c) : '';

  const micSection = state.speechSupported ? `
    <button class="mic-btn ${state.recording ? 'rec' : ''}" data-action="toggle-voice" ${!state.online ? 'disabled' : ''}>
      <i data-lucide="mic" class="${state.recording ? 'pulse' : ''}"></i>${state.recording ? 'Écoute… touchez pour arrêter' : 'Dicter une note'}
    </button>` : `
    <div class="note-fallback">
      <textarea id="noteFallbackText" data-role="note-fallback-text" placeholder="Reconnaissance vocale indisponible sur cet appareil. Écrivez votre note ici…">${esc(state.noteDraft)}</textarea>
      <button class="send" data-action="note-fallback-send" ${!state.online ? 'disabled' : ''}>Envoyer la note</button>
    </div>`;

  const noteCard = c.note ? `<div class="note-card"><div class="note-card-hdr"><i data-lucide="sparkles"></i><span>Note structurée</span></div><div class="note-card-body">${esc(c.note)}</div></div>` : '';

  const delaiChips = DELAIS.map(d => `<button class="quick-chip ${c.delai_suggere === d ? 'on' : ''}" data-action="pick-delai" data-val="${esc(d)}">${esc(d)}</button>`).join('');

  const rep = replacementYear(c);
  const repSub = rep
    ? (rep.delta > 1 ? `dans ${rep.delta} ans` : rep.delta === 1 ? "l'an prochain" : rep.delta === 0 ? 'cette année' : `échu depuis ${Math.abs(rep.delta)} an${Math.abs(rep.delta) > 1 ? 's' : ''}`)
    : 'Renseignez l’année et la durée de vie utile';

  return `
  <div class="scr-fiche">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-liste"><i data-lucide="chevron-left"></i>Composantes</button>
        <span class="save-status" id="ficheStatus"></span>
      </div>
      <div class="tag-row">
        <span class="cat-tag">${esc(info.label)}</span>
        ${c.uniformat_code ? `<span class="code-tag">${esc(c.uniformat_code)}</span>` : ''}
      </div>
      <h2 class="fiche-title">${esc(c.name)}</h2>
    </div>
    <div class="fiche-body">
      <div class="section-lbl">Photos (${photos.length})</div>
      <div class="photo-strip scr">
        <button class="photo-add ${state.uploadingPhoto ? 'uploading' : ''}" data-action="add-photo" ${!state.online ? 'disabled' : ''}>
          <i data-lucide="${state.uploadingPhoto ? 'loader-2' : 'camera'}"></i><span>${state.uploadingPhoto ? 'Envoi…' : 'Photo'}</span>
        </button>
        ${photoThumbsHtml}
      </div>
      <input type="file" accept="image/*" capture="environment" id="photoFileInput" data-role="photo-file-input" style="display:none">

      <button class="btn-analyze" data-action="analyze" ${state.analyzing || !state.online ? 'disabled' : ''}>
        <i data-lucide="${state.analyzing ? 'loader-2' : 'sparkles'}" class="${state.analyzing ? 'spin' : ''}"></i>${state.analyzing ? 'Analyse en cours…' : "Analyser les photos avec l'IA"}
      </button>

      ${aiCardHtml}

      <div class="sec-head" style="margin-top:24px">
        <span class="section-lbl" style="margin:0">Cote de l'élément</span>
        <button class="r-toggle ${c.r_flag ? 'on' : ''}" data-action="toggle-rflag" title="Marqueur R">R</button>
      </div>
      ${ratingListHtml(c)}

      <div class="section-lbl" style="margin-top:26px">Observations</div>
      ${obsFieldHtml('observationInput', 'comp-textarea', 'observation', 'Observation', c.observation, 'Ce qui est constaté sur place…')}
      ${obsFieldHtml('causeInput', 'comp-textarea', 'cause_possible', 'Cause possible', c.cause_possible, 'Origine probable du constat…')}

      <div class="obs-field">
        <label for="delaiInput">Délai suggéré</label>
        <input id="delaiInput" class="fld-input" data-role="comp-text" data-field="delai_suggere" value="${esc(c.delai_suggere || '')}" placeholder="ex. à court terme">
        <div class="quick-chips">${delaiChips}</div>
      </div>

      ${obsFieldHtml('consequencesInput', 'comp-textarea', 'consequences', 'Conséquences additionnelles', c.consequences, 'Si rien n’est fait…')}

      <label class="check-row">
        <input type="checkbox" data-role="comp-check" data-field="travaux_reportes" ${c.travaux_reportes ? 'checked' : ''}>
        <span><span class="t">Travaux majeurs reportés ou rejetés</span><span class="s">Selon l'administration, des travaux majeurs ou projets importants ont été reportés ou rejetés pour cet élément.</span></span>
      </label>

      <div class="sec-head" style="margin-top:26px">
        <span class="section-lbl" style="margin:0">Précisions</span>
        <button class="link-btn" data-action="toggle-facets">${state.facetsOpen ? 'Masquer' : 'Préciser'}</button>
      </div>
      ${state.facetsOpen ? `<div class="facets-wrap">${facetsHtml(c)}</div>` : `<div class="facets-summary">${esc(facetSuffix(c) || 'Position de façade, emplacement, variante — au besoin.')}</div>`}

      ${ficheZonesHtml(c)}

      <div class="section-lbl" style="margin-top:26px">Données techniques</div>
      <div class="field-grid">
        <div>
          <label for="yearInput">Année de construction ou réparation</label>
          <input id="yearInput" data-role="year-input" value="${esc(c.install_year != null ? c.install_year : '')}" inputmode="numeric" placeholder="AAAA">
        </div>
        <div>
          <label for="lifeInput">Durée de vie utile (ans)</label>
          <input id="lifeInput" data-role="comp-number" data-field="useful_life_years" value="${esc(c.useful_life_years != null ? c.useful_life_years : '')}" inputmode="numeric" placeholder="—">
        </div>
        <div>
          <label for="qtyInput">Quantité</label>
          <input id="qtyInput" data-role="comp-text" data-field="qty" value="${esc(c.qty != null ? c.qty : '')}" placeholder="—">
        </div>
        <div>
          <label for="costInput">Coût de remplacement ($)</label>
          <input id="costInput" data-role="comp-number" data-field="replacement_cost" value="${esc(c.replacement_cost != null ? c.replacement_cost : '')}" inputmode="numeric" placeholder="—">
        </div>
      </div>

      <div class="derived-card ${rep && rep.delta < 0 ? 'late' : ''}">
        <div class="k">Année anticipée de remplacement</div>
        <div class="v">${rep ? rep.year : '—'}</div>
        <div class="s">${esc(repSub)}</div>
      </div>

      <div class="section-lbl" style="margin-top:26px">Attributs</div>
      ${attributsHtml(c)}

      <div class="section-lbl" style="margin-top:26px">Note vocale</div>
      ${micSection}
      ${noteCard}
    </div>
    <div class="fiche-bottom">
      <button class="btn-cta" data-action="save-fiche" ${!state.online ? 'disabled' : ''}><i data-lucide="check"></i>Enregistrer &amp; suivante</button>
    </div>
  </div>`;
}

function aiResultHtml(r, c) {
  const rInfo = ratingInfo(r.rating);
  const label = rInfo ? rInfo.label : (r.ratingLabel || 'Non déterminée');
  const conf = r.confidence != null ? (typeof r.confidence === 'number' ? Math.round(r.confidence <= 1 ? r.confidence * 100 : r.confidence) + ' %' : r.confidence) : '';
  const cost = r.cost != null && r.cost !== '' ? String(r.cost) : (typeof r.costEstimate === 'number' ? fmtCAD.format(Math.round(r.costEstimate)) : '—');
  const line = (k, v) => v ? `<div class="ai-line"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>` : '';
  return `<div class="ai-card">
    <div class="ai-card-hdr"><i data-lucide="sparkles"></i><span class="lbl">Analyse IA</span>${conf ? `<span class="conf">confiance ${esc(conf)}</span>` : ''}</div>
    <div class="ai-card-body">
      <div class="ai-grid">
        <div><div class="k">Composante</div><div class="v">${esc(c.name)}</div></div>
        <div><div class="k">Cote proposée</div><div class="v" style="color:${rInfo ? rInfo.color : 'var(--ink-500)'}">${esc(label)}</div></div>
      </div>
      ${line('Observation', r.observation)}
      ${line('Cause possible', r.causePossible)}
      ${line('Délai suggéré', r.delaiSuggere)}
      ${line('Conséquences', r.consequences)}
      ${line('Coût de remplacement', cost)}
      ${r.source ? `<div class="ai-source">Source : ${esc(r.source)}</div>` : ''}
      <button class="btn-apply" data-action="apply-ai">Appliquer ces valeurs</button>
    </div>
  </div>`;
}

function syntheseHtml() {
  const st = computeStats();
  const missing = state.components.filter(c => !c.done);
  // Ce qui manque, regroupé par zone principale : on sait où retourner avant de partir.
  const missingHtml = ZONES.map(z => {
    const items = missing.filter(c => primaryZone(c) === z.key);
    if (!items.length) return '';
    return `<div class="coverage-zone"><i data-lucide="${z.icon}"></i><span>${esc(z.label)}</span><b>${items.length}</b></div>` + items.map(c => {
      const info = catInfo(c.cat);
      return `<button class="coverage-item" data-action="open-fiche" data-id="${esc(c.id)}">
      <i data-lucide="${info.icon}"></i>
      <div class="mid"><div class="n">${esc(c.name)}</div><div class="c">${esc(info.label)}</div></div>
      <span class="go">Documenter →</span>
    </button>`;
    }).join('');
  }).join('');
  const missingZones = ZONES.filter(z => missing.some(c => primaryZone(c) === z.key))
    .map(z => `${missing.filter(c => primaryZone(c) === z.key).length} ${z.short.toLowerCase()}`);

  const proj = state.projection;
  const scenario = recommendedScenario(proj);
  const units = state.dossier ? state.dossier.units : null;
  const fundAmount = proj ? formatMoneyCompact(proj.totalAvecPortionFuture) : (state.projectionLoading ? '…' : '—');
  const monthly = scenario && units > 0 ? fmtCAD.format(Math.round(scenario.years[0].cotisation / 12 / units)) : null;
  const decades = computeDecades(proj);
  const decadesHtml = decades.map(d => `<div class="fund-bar-wrap"><div class="fund-bar" style="height:${d.h};background:${d.color}"></div><span>${d.label}</span></div>`).join('');

  return `
  <div class="scr-synthese">
    <div class="hdr">
      <button class="hdr-back" data-action="go-liste"><i data-lucide="chevron-left"></i>Composantes</button>
      <h2>Synthèse</h2>
    </div>
    <div class="synthese-body">
      <div class="verify-banner"><div class="icon"><i data-lucide="check"></i></div><div class="txt"><b>${st.done} composante${st.done !== 1 ? 's' : ''} documentée${st.done !== 1 ? 's' : ''}</b> sur ${st.total}${st.critical ? ` · <b>${st.critical}</b> en entretien ou remplacement requis` : ''}</div></div>

      ${missing.length ? `
      <div class="coverage-card">
        <div class="coverage-hdr">
          <div class="row"><i data-lucide="alert-triangle"></i><span>Avant de quitter le site</span></div>
          <div class="body">${missing.length} composante${missing.length > 1 ? 's' : ''} non documentée${missing.length > 1 ? 's' : ''} (${esc(missingZones.join(' · '))}). Vérifiez-les maintenant.</div>
        </div>
        ${missingHtml}
      </div>` : ''}

      <div class="fund-card">
        <div class="lbl">Fonds de prévoyance requis · ${proj ? proj.params.projectionYears : 30} ans</div>
        <div class="amount">${fundAmount}</div>
        <div class="sub">Cotisation suggérée · ${monthly ? `<b>${monthly}/mois</b> par unité` : '—'}</div>
        ${decadesHtml ? `<div class="fund-chart">${decadesHtml}</div>` : (state.projectionLoading ? '<div style="font-family:var(--font-mono);font-size:11px;color:rgba(255,255,255,.5)">Calcul en cours…</div>' : '')}
      </div>

      <div class="section-lbl" style="margin:24px 0 12px">Rapports</div>
      <div class="reports-list">
        <div class="report-row">
          <div class="icon" style="background:var(--ink)"><i data-lucide="file-text"></i></div>
          <div class="mid"><div class="t">Étude de fonds de prévoyance</div><div class="s">Word (.docx)</div></div>
          <button class="dl" data-action="download-docx" ${state.downloadingDocx || !state.online ? 'disabled' : ''}><i data-lucide="${state.downloadingDocx ? 'loader-2' : 'download'}"></i>${state.downloadingDocx ? '…' : 'Télécharger'}</button>
        </div>
        <div class="report-row">
          <div class="icon" style="background:var(--green)"><i data-lucide="table-2"></i></div>
          <div class="mid"><div class="t">Durées de vie + carnet</div><div class="s">Excel (.xlsx)</div></div>
          <button class="dl" data-action="download-xlsx" ${state.downloadingXlsx || !state.online ? 'disabled' : ''}><i data-lucide="${state.downloadingXlsx ? 'loader-2' : 'download'}"></i>${state.downloadingXlsx ? '…' : 'Télécharger'}</button>
        </div>
      </div>

      <div class="differentiator">
        <div class="icon"><i data-lucide="calendar-clock"></i></div>
        <div><div class="t">Carnet d'entretien connecté</div><div class="b">Livrez au syndicat une app de suivi : rappels d'entretien, historique et alertes basées sur les durées de vie mesurées aujourd'hui.</div></div>
      </div>
    </div>
    <div class="fiche-bottom">
      <button class="btn-cta" data-action="generate-reports" ${!state.online ? 'disabled' : ''}><i data-lucide="download"></i>Télécharger les rapports</button>
    </div>
  </div>`;
}

/* ============================================================
   Event delegation
   ============================================================ */

function onRootClick(e) {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const action = t.dataset.action;
  switch (action) {
    case 'select-dossier': selectDossier(t.dataset.id); break;
    case 'go-accueil': state.screen = 'accueil'; render(); break;
    case 'go-immeuble': state.screen = 'immeuble'; render(); break;
    case 'go-liste': state.screen = 'liste'; state.quickRateId = null; render(); break;
    case 'go-synth': state.screen = 'synthese'; render(); break;
    case 'open-fiche': openFiche(t.dataset.id); break;
    case 'filter': state.filter = t.dataset.filter; render(); break;
    case 'set-zone': setZone(t.dataset.zone); break;
    case 'set-facade': state.facade = t.dataset.val || null; saveVisite(); render(); break;
    case 'clear-search': state.search = ''; render(); { const el = document.getElementById('searchInput'); if (el) el.focus(); } break;
    case 'quick-rate-toggle': toggleQuickRate(t.dataset.id); break;
    case 'quick-rate': quickRate(t.dataset.id, t.dataset.rating); break;
    case 'quick-photo': triggerQuickPhoto(t.dataset.id); break;
    case 'photo-first': triggerQuickPhoto(null); break;
    case 'picker-pick': attachPendingPhoto(t.dataset.id); break;
    case 'picker-cancel': closePhotoPicker(); render(); break;
    case 'toggle-comp-zone': onToggleCompZone(t.dataset.zone); break;
    case 'reset-comp-zones': onResetCompZones(); break;
    case 'add-photo': triggerPhotoInput(); break;
    case 'analyze': analyze(); break;
    case 'apply-ai': applyAi(); break;
    case 'set-rating': onRatingClick(t.dataset.rating); break;
    case 'toggle-rflag': onRflagClick(); break;
    case 'set-facet': onFacetClick(t.dataset.field, t.dataset.val); break;
    case 'toggle-facets': state.facetsOpen = !state.facetsOpen; render(); break;
    case 'pick-delai': if (saveCompField('delai_suggere', t.dataset.val, { force: true })) render(); break;
    case 'attr-add': onAttrAdd(); break;
    case 'attr-del': onAttrDelete(t.dataset.key); break;
    case 'attr-suggest': {
      state.attrKeyDraft = t.dataset.key;
      const keyEl = document.getElementById('attrKeyInput');
      if (keyEl) keyEl.value = state.attrKeyDraft;
      const valEl = document.getElementById('attrValInput');
      if (valEl) valEl.focus();
      break;
    }
    case 'imm-choice': onImmChoice(t.dataset.sec, t.dataset.key, t.dataset.val); break;
    case 'toggle-voice': toggleVoice(); break;
    case 'note-fallback-send': onNoteFallbackSend(); break;
    case 'save-fiche': saveFiche(); break;
    case 'download-docx': downloadReport('docx'); break;
    case 'download-xlsx': downloadReport('xlsx'); break;
    case 'generate-reports': generateReports(); break;
    case 'dismiss-error': state.error = null; render(); break;
    case 'logout': logout(); break;
  }
}

function onRootInput(e) {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-role="search-input"]')) {
    state.search = t.value;
    render();
  } else if (t.matches('[data-role="picker-search"]')) {
    state.pickerSearch = t.value;
    render();
  } else if (t.matches('[data-role="unit-input"]')) {
    state.unitNo = t.value;
    saveVisite();
    const hint = document.querySelector('.unit-ctx .ctx-hint');
    if (hint) hint.textContent = t.value.trim() ? `Photos étiquetées « Unité ${t.value.trim()} »` : 'Optionnel : étiquette les photos';
  } else if (t.matches('[data-role="note-fallback-text"]')) {
    state.noteDraft = t.value;
  } else if (t.matches('[data-role="attr-key-draft"]')) {
    state.attrKeyDraft = t.value;
  } else if (t.matches('[data-role="attr-val-draft"]')) {
    state.attrValDraft = t.value;
  } else if (t.matches('[data-role="login-email"]')) {
    state.loginEmail = t.value;
  } else if (t.matches('[data-role="login-password"]')) {
    state.loginPassword = t.value;
  }
}

function onRootChange(e) {
  const t = e.target;
  if (t.matches && t.matches('[data-role="photo-file-input"]')) onPhotoFileChange(e);
  else if (t.matches && t.matches('[data-role="quick-photo-input"]')) onQuickPhotoChange(e);
  else if (t.matches && t.matches('[data-role="comp-check"]')) saveCompField(t.dataset.field, t.checked ? 1 : 0, { force: true });
}

function onRootFocusout(e) {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-role="year-input"]')) { onYearBlur(e); return; }
  if (t.matches('[data-role="comp-number"]')) { onNumberBlur(t.dataset.field, e); return; }
  if (t.matches('[data-role="comp-text"]') || t.matches('[data-role="comp-textarea"]')) {
    const v = t.value.trim();
    saveCompField(t.dataset.field, v === '' ? null : v);
    return;
  }
  if (t.matches('[data-role="attr-value"]')) { onAttrValueBlur(t.dataset.key, e); return; }
  if (t.matches('[data-role="imm-text"]')) { onImmTextBlur(t.dataset.sec, t.dataset.key, e); return; }
  if (t.matches('[data-role="dossier-number"]')) { onDossierNumberBlur(t.dataset.field, e); return; }
}

function onRootSubmit(e) {
  if (e.target && e.target.id === 'loginForm') {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    doLogin(email, password);
  }
}

root.addEventListener('click', onRootClick);
root.addEventListener('input', onRootInput);
root.addEventListener('change', onRootChange);
root.addEventListener('focusout', onRootFocusout);
root.addEventListener('submit', onRootSubmit);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.pendingPhoto) { closePhotoPicker(); render(); }
});

window.addEventListener('online', () => { state.online = true; render(); });
window.addEventListener('offline', () => { state.online = false; showToast('Vous êtes hors connexion.'); render(); });

boot();
