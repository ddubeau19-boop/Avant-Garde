// Condo Stratégis — Inspection terrain (mobile field app)
// Vanilla JS SPA, no build step. Wires les écrans de visite au backend /api/*.
//
// Modèle d'inspection maison (feuille « Relevé ») :
//   cote 1-4 + na, marqueur R,
//   observation → cause possible → délai suggéré → conséquences,
//   facettes optionnelles (position de façade, emplacement, variante de matériau),
//   attributs typés libres, et l'année anticipée de remplacement dérivée de
//   « année de construction ou réparation + durée de vie utile ».

import * as HL from './hors-ligne.js';
import * as NATIF from './natif.js';

const TOKEN_KEY = 'cs_terrain_token';

/* ---------- Taxonomie maison : 11 catégories ---------- */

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
  piscines:    { label: 'Piscines et centre aquatique',                            pill: 'Piscines',       icon: 'waves' },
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

/* ---------- Facettes ----------
   Conservé pour l'affichage en lecture seule (liste, étude précédente) —
   la saisie terrain ne les propose plus (voir ficheHtml). */
const EMPLACEMENTS = [
  { v: 'corridors',    label: 'Corridors' },
  { v: 'escaliers',    label: 'Escaliers' },
  { v: 'stationnement',label: 'Stationnement' },
];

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

// Repris aux pages d'identification, 1.0, 1.6 et 8.0 du rapport. Le NEQ et
// le représentant viennent de la fiche client quand elle existe : ces champs
// les complètent ou les remplacent. La date de visite reste au dossier.
const IMM_MANDAT = [
  { k: 'contact_nom',          q: 'Représentant du mandant (ex. Monsieur Pierre Tremblay)' },
  { k: 'contact_titre',        q: 'Titre du représentant (ex. Administrateur)' },
  { k: 'neq',                  q: "NEQ du syndicat (si absent de la fiche client)" },
  { k: 'date_immatriculation', q: "Date d'immatriculation (AAAA-MM-JJ)" },
  { k: 'visite_heures',        q: 'Heures de la visite (ex. entre 10 h et 13 h 30)' },
  { k: 'meteo',                q: 'Conditions météo (ex. Ensoleillée, 30 degrés Celsius)' },
  { k: 'intervenants',         q: 'Autres intervenants présents' },
  { k: 'unites_visitees',      q: "Nombre d'unités privatives visitées", mode: 'numeric' },
  { k: 'source_fp',            q: 'Source du solde et de la cotisation (ex. prévu pour 2026 selon le courriel du 28 octobre 2026)' },
  { k: 'description',          q: "Description de l'immeuble (fondations, revêtement, toiture, mitoyenneté…)", long: true },
  { k: 'documents_detail',     q: 'Documents de référence détaillés — un par ligne (auteur, date, numéro)', long: true },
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
  screen: 'loading', // loading | login | dossiers | accueil | immeuble | reperage | liste | ajout | fiche | synthese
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
  tacheForm: null,       // { x, f, q, mois: [] } — ajout d'une tâche au carnet
  components: [],        // composantes actives de la visite
  inactifs: [],          // composantes retirées de la visite, réactivables
  catalogue: null,       // bibliothèque de la firme : [{ cat, name, vu, code }]
  ajout: null,           // { q, cat, vu } — ajout d'une composante trouvée sur place
  reperage: null,        // repérage Google Maps avant la visite (voir chargerReperage)
  ficheEntree: null,     // 'gauche' | 'droite' : côté d'où arrive la fiche après un glissement
  filter: 'all',
  search: '',

  activeId: null,
  activeComponent: null,
  ficheLoading: false,
  photoBlobUrls: {},
  uploadingPhoto: false,
  naChosen: {},          // id -> true : « na » choisi dans la session courante

  recording: false,
  speechSupported: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  noteDraft: '',

  batiment: {},          // contenu de dossiers.batiment_info

  projection: null,
  projectionLoading: false,
  downloadingDocx: false,
  downloadingXlsx: false,

  analyzingVisit: false, // analyse groupée par l'IA, lancée une fois la visite terminée
  analyzeProgress: { done: 0, total: 0 },

  // Hors connexion
  envois: [],            // modifications en attente d'envoi (copie de la file IndexedDB)
  synchro: false,        // envoi de la file en cours
  reseauInstable: false, // le navigateur se dit en ligne, mais les requêtes échouent
  rejets: [],            // modifications refusées par le serveur à la synchronisation
  prepa: null,           // { dossierId, etat, faites, total, … } — visite préparée hors connexion
  photoIndispo: {},      // id -> true : photo absente de l'appareil et pas de réseau

  rafale: null,          // photos en rafale, voir rafaleVide()
  rafaleRetour: null,    // écran à retrouver en quittant la rafale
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
let toastAction = null;
function showToast(msg) {
  toastAction = null;
  state.toast = msg;
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; render(); }, 2600);
}
// Toast avec un bouton (« Annuler ») : reste plus longtemps, le temps de se raviser.
function showToastAction(msg, label, fn) {
  toastAction = fn;
  state.toast = { msg, label };
  renderSiPossible();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; toastAction = null; renderSiPossible(); }, 5000);
}

function friendlyError(e) {
  if (!e) return 'Une erreur est survenue.';
  if (e.message === 'OFFLINE') return 'Vous êtes hors connexion.';
  if (e.message === 'SESSION_EXPIRED') return 'Votre session a expiré.';
  if (e.message === 'PAS_EN_CACHE') return "Ces données n'ont pas encore été téléchargées sur l'appareil. Ouvrez-les une fois avec du réseau pour les avoir hors connexion.";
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
  // Un sous-sol ou un garage laisse souvent une connexion qui ne répond plus :
  // passé le délai, la requête compte comme hors connexion.
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const minuterie = ctrl ? setTimeout(() => ctrl.abort(), config.timeout || 20000) : null;
  try {
    res = await fetch(NATIF.SITE + path, Object.assign({}, opts, { headers }, ctrl ? { signal: ctrl.signal } : {}));
  } catch (e) {
    const err = new Error('Erreur réseau. Vérifiez votre connexion.');
    err.reseau = true;
    throw err;
  } finally {
    if (minuterie) clearTimeout(minuterie);
  }
  if (auth && res.status === 401) {
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    state.token = null; state.user = null; state.dossier = null; state.dossiers = []; state.components = []; state.inactifs = [];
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
  if (!res.ok) {
    const err = new Error((data && data.error) || `Erreur (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ============================================================
   Hors connexion : copies locales, file d'envois, synchronisation
   ------------------------------------------------------------
   Chaque lecture passe par le serveur quand c'est possible et garde une
   copie sur l'appareil ; sans réseau, la copie répond. Chaque
   modification faite sans réseau entre dans une file, rejouée dans
   l'ordre au retour de la connexion. Tant que la file n'est pas vide,
   les nouvelles modifications s'y ajoutent aussi, pour qu'une ancienne
   valeur ne passe jamais après une plus récente.
   ============================================================ */

function sansReseau(e) {
  return !!e && (e.message === 'OFFLINE' || e.reseau === true);
}

async function lireApi(cle, path, config) {
  try {
    const data = await apiJson(path, null, config);
    HL.ecrire(cle, data);
    state.reseauInstable = false;
    return data;
  } catch (e) {
    if (!sansReseau(e)) throw e;
    if (state.online) state.reseauInstable = true;
    const copie = await HL.lire(cle);
    if (copie == null) throw new Error('PAS_EN_CACHE');
    return copie;
  }
}

let envoiEnCours = null;

async function chargerEnvois() {
  state.envois = await HL.envoisTous();
}

async function enfiler(op) {
  op.userId = state.user && state.user.id;
  if (!op.dossierId && state.dossier) op.dossierId = state.dossier.id;
  op.cree_le = new Date().toISOString();
  // Une modification du même objet encore en attente absorbe la nouvelle :
  // une seule requête partira au retour du réseau.
  if (op.kind === 'patch-component' || op.kind === 'patch-dossier') {
    for (let i = state.envois.length - 1; i >= 0; i--) {
      const a = state.envois[i];
      if (a.kind === op.kind && a.id === op.id && a.n !== envoiEnCours) {
        a.body = Object.assign({}, a.body, op.body);
        await HL.envoiRemplacer(a);
        paintNetBar();
        return a;
      }
    }
  }
  const enregistre = await HL.envoiAjouter(op);
  // Sans IndexedDB, la file vit en mémoire : elle tient jusqu'au rechargement.
  state.envois.push(enregistre || Object.assign(op, { n: Date.now() + Math.random() }));
  paintNetBar();
  return enregistre || op;
}

async function retirerEnvoi(n) {
  state.envois = state.envois.filter(o => o.n !== n);
  await HL.envoiRetirer(n);
}

// Les modifications en attente, appliquées par-dessus la copie du serveur.
function avecEnAttente(comp) {
  let c = Object.assign({}, comp);
  for (const op of state.envois) {
    if (op.kind === 'patch-component' && op.id === c.id) {
      const entretien = op.body.taches_entretien != null && Array.isArray(c.entretien)
        ? { entretien: entretienLocal(c.entretien, op.body.taches_entretien) } : {};
      c = Object.assign(c, op.body, entretien);
    } else if (op.kind === 'photo' && op.componentId === c.id) {
      if (Array.isArray(c.photos)) {
        if (!c.photos.some(p => p.id === op.photoId)) c.photos = c.photos.concat([{ id: op.photoId, component_id: c.id, tag: "En attente d'envoi", local: true }]);
      } else {
        c.photos = (c.photos || 0) + 1;
      }
    }
  }
  return c;
}

function dossierAvecEnAttente(d) {
  const r = Object.assign({}, d);
  for (const op of state.envois) if (op.kind === 'patch-dossier' && op.id === d.id) Object.assign(r, op.body);
  return r;
}

// Tâches du carnet recalculées sur l'appareil après un retrait, un
// rétablissement ou un ajout fait hors connexion. Le serveur refait le
// calcul exact à la synchronisation.
function entretienLocal(entretien, persoBrut) {
  const p = parseJsonObject(persoBrut);
  const retirees = new Set(Array.isArray(p.retirees) ? p.retirees : []);
  const ajoutees = Array.isArray(p.ajoutees) ? p.ajoutees : [];
  const idsAjoutees = new Set(ajoutees.map(t => t.id));
  const liste = entretien
    .filter(t => !t.perso || idsAjoutees.has(t.id))
    .map(t => (t.perso ? t : Object.assign({}, t, { retiree: retirees.has(t.id) })));
  for (const t of ajoutees) if (!liste.some(x => x.id === t.id)) liste.push(tacheLocale(t));
  return liste;
}
function tacheLocale(t) {
  const mois = (t.mois || []).map(Number).sort((a, b) => a - b);
  const freq = FREQ_TACHE.find(f => f[0] === t.f);
  const qui = QUI_TACHE.find(q => q[0] === (t.q || ''));
  return {
    id: t.id, texte: t.x, element: '', code: t.f, mois,
    frequence: freq ? freq[1] : 'Aux mois indiqués',
    quand: mois.map(m => MOIS_COURTS[m - 1]).join(', '),
    responsable: qui ? qui[1] : 'Syndicat / gestionnaire',
    perso: true, retiree: false, aPreciser: false,
  };
}

function idAleatoire(prefixe, n, alphabet) {
  const octets = new Uint8Array(n);
  crypto.getRandomValues(octets);
  return prefixe + Array.from(octets, b => alphabet[b % alphabet.length]).join('');
}
const nouvelIdPhoto = () => idAleatoire('pho_', 20, '0123456789abcdef');
const nouvelIdTache = () => idAleatoire('p_', 10, 'abcdefghijklmnopqrstuvwxyz0123456789');
const nouvelIdComposante = () => idAleatoire('cmp_', 20, '0123456789abcdef');

// Composantes créées sur l'appareil et pas encore reçues par le serveur.
function creationEnAttente(id) {
  return state.envois.find(o => o.kind === 'create-component' && o.id === id) || null;
}
function avecCreations(liste, dossierId) {
  const connus = new Set(liste.map(c => c.id));
  const nouvelles = state.envois
    .filter(o => o.kind === 'create-component' && o.dossierId === dossierId && !connus.has(o.id))
    .map(o => o.local);
  return liste.concat(nouvelles);
}

// Copie locale d'une composante et de sa ligne dans la liste du dossier,
// mises à jour avec ce que le serveur vient de confirmer.
async function fusionnerCacheComposante(id, champs, dossierId) {
  if (!champs || typeof champs !== 'object') return;
  const cle = `component:${id}`;
  const actuelle = await HL.lire(cle);
  if (actuelle) await HL.ecrire(cle, Object.assign({}, actuelle, champs, { photos: actuelle.photos, guide: actuelle.guide }));
  const cleListe = `components:${dossierId || champs.dossier_id || (state.dossier && state.dossier.id)}`;
  const liste = await HL.lire(cleListe);
  if (Array.isArray(liste)) {
    const i = liste.findIndex(x => x.id === id);
    if (i >= 0) {
      const { photos, guide, entretien, ...ligne } = champs;
      liste[i] = Object.assign({}, liste[i], ligne, typeof photos === 'number' ? { photos } : {});
      await HL.ecrire(cleListe, liste);
    }
  }
}

async function ajouterPhotoAuCache(compId, photo, dossierId) {
  const cle = `component:${compId}`;
  const comp = await HL.lire(cle);
  if (comp && Array.isArray(comp.photos) && !comp.photos.some(p => p.id === photo.id)) {
    comp.photos.push(photo);
    await HL.ecrire(cle, comp);
  }
  const cleListe = `components:${dossierId}`;
  const liste = await HL.lire(cleListe);
  if (Array.isArray(liste)) {
    const ligne = liste.find(x => x.id === compId);
    if (ligne) { ligne.photos = (ligne.photos || 0) + 1; await HL.ecrire(cleListe, liste); }
  }
}

async function envoyerPhoto(compId, photoId, blob, dossierId) {
  const fd = new FormData();
  fd.append('id', photoId);
  fd.append('file', blob, (blob && blob.name) || 'photo.jpg');
  const res = await apiFetch(`/api/components/${compId}/photos`, { method: 'POST', body: fd }, { timeout: 90000 });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error((data && data.error) || 'Le téléversement de la photo a échoué.');
    err.status = res.status;
    throw err;
  }
  await ajouterPhotoAuCache(compId, data, dossierId);
  return data;
}

function descriptionEnvoi(op) {
  if (op.kind === 'photo') return 'Photo';
  if (op.kind === 'create-component') return `Nouvelle composante « ${op.body.name} »`;
  if (op.kind === 'patch-dossier') return "Fiche d'immeuble";
  const c = state.components.concat(state.inactifs).find(x => x.id === op.id);
  return c ? c.name : 'Composante';
}

async function executerEnvoi(op) {
  if (op.kind === 'create-component') {
    const data = await apiJson(`/api/dossiers/${op.dossierId}/components`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(op.body),
    }, { timeout: 20000 });
    if (data) {
      await HL.ecrire(`component:${op.id}`, data);
      const c = state.activeComponent;
      if (c && c.id === op.id) state.activeComponent = avecEnAttente(Object.assign({}, data, { photos: c.photos }));
    }
    return;
  }
  if (op.kind === 'patch-component') {
    const data = await apiJson(`/api/components/${op.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(op.body),
    }, { timeout: 20000 });
    await fusionnerCacheComposante(op.id, data, op.dossierId);
    // Les tâches du carnet recalculées par le serveur remplacent le calcul
    // local, sauf si une autre modification du carnet attend encore.
    const autre = state.envois.some(o => o.n !== op.n && o.kind === 'patch-component' && o.id === op.id && o.body.taches_entretien != null);
    if (data && data.entretien && !autre && state.activeComponent && state.activeComponent.id === op.id) {
      state.activeComponent = Object.assign({}, state.activeComponent, { entretien: data.entretien });
    }
    return;
  }
  if (op.kind === 'patch-dossier') {
    const data = await apiJson(`/api/dossiers/${op.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(op.body),
    }, { timeout: 20000 });
    if (data) await HL.ecrire(`dossier:${op.id}`, data);
    return;
  }
  if (op.kind === 'photo') {
    const blob = await HL.photoLire(op.photoId);
    if (!blob) return; // fichier disparu de l'appareil : rien à envoyer
    const photo = await envoyerPhoto(op.componentId, op.photoId, blob, op.dossierId);
    const c = state.activeComponent;
    if (c && c.id === op.componentId && Array.isArray(c.photos)) {
      state.activeComponent = Object.assign({}, c, { photos: c.photos.map(p => (p.id === photo.id ? photo : p)) });
    }
  }
}

let synchroEnCours = false;
async function synchroniser() {
  if (synchroEnCours || !state.online || !state.token || !state.envois.length) return;
  synchroEnCours = true;
  state.synchro = true;
  paintNetBar();
  const touches = new Set();
  let envoyes = 0;
  try {
    while (state.envois.length && state.online) {
      const op = state.envois[0];
      if (op.userId && state.user && op.userId !== state.user.id) { await retirerEnvoi(op.n); continue; }
      envoiEnCours = op.n;
      try {
        await executerEnvoi(op);
      } catch (e) {
        envoiEnCours = null;
        if (sansReseau(e)) { state.reseauInstable = true; break; }
        if (e.message === 'SESSION_EXPIRED') break;
        // Refus définitif (composante supprimée, valeur invalide…) : on le
        // signale et on passe à la suite plutôt que de bloquer toute la file.
        if (e.status >= 400 && e.status < 500 && ![408, 425, 429].includes(e.status)) {
          state.rejets.push(`${descriptionEnvoi(op)} : ${e.message}`);
          await retirerEnvoi(op.n);
          continue;
        }
        break; // erreur du serveur : on réessaiera plus tard
      }
      envoiEnCours = null;
      await retirerEnvoi(op.n);
      envoyes += 1;
      if (op.dossierId) touches.add(op.dossierId);
      state.reseauInstable = false;
      paintNetBar();
    }
  } finally {
    envoiEnCours = null;
    synchroEnCours = false;
    state.synchro = false;
  }
  if (envoyes && state.dossier && touches.has(state.dossier.id)) await rafraichirDossier();
  if (envoyes && !state.envois.length) state.toast = 'Modifications hors connexion envoyées';
  renderSiPossible();
  if (state.toast === 'Modifications hors connexion envoyées') {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { state.toast = null; renderSiPossible(); }, 2600);
  }
}

// Après une synchronisation : la liste et le dossier tels que le serveur les
// voit maintenant (règles de la fiche d'immeuble, tâches recalculées…).
async function rafraichirDossier() {
  const id = state.dossier && state.dossier.id;
  if (!id) return;
  try {
    const [dossier, components] = await Promise.all([
      apiJson(`/api/dossiers/${id}`),
      apiJson(`/api/dossiers/${id}/components`),
    ]);
    HL.ecrire(`dossier:${id}`, dossier);
    HL.ecrire(`components:${id}`, components);
    if (!state.dossier || state.dossier.id !== id) return;
    state.dossier = dossierAvecEnAttente(dossier);
    state.batiment = parseJsonObject(state.dossier.batiment_info);
    const tous = avecCreations(components, id).map(avecEnAttente);
    state.components = tous.filter(c => c.actif !== 0);
    state.inactifs = tous.filter(c => c.actif === 0);
  } catch (e) { /* on garde l'affichage actuel */ }
}

// Toute la visite sur l'appareil : fiches complètes et photos, en arrière-plan.
let prepaEnCours = null;
async function preparerHorsLigne(id) {
  if (prepaEnCours === id || !state.online) return;
  prepaEnCours = id;
  const maj = (p) => {
    if (state.dossier && state.dossier.id === id) { state.prepa = p; paintPrepa(); }
  };
  try {
    maj({ dossierId: id, etat: 'fiches' });
    const lot = await apiJson(`/api/dossiers/${id}/hors-ligne`, null, { timeout: 60000 });
    await HL.ecrireLot(lot.composantes.map(c => [`component:${c.id}`, c]));
    // Les photos de l'étude précédente aussi, pour comparer sur place.
    const photos = lot.composantes.flatMap(c => (c.photos || []).concat(c.precedent ? c.precedent.photos || [] : []));
    const presentes = await HL.photosPresentes();
    const manquantes = photos.filter(p => !presentes.has(p.id));
    let faites = photos.length - manquantes.length;
    maj({ dossierId: id, etat: 'photos', faites, total: photos.length });
    let i = 0;
    const travailleur = async () => {
      while (i < manquantes.length && state.online) {
        const p = manquantes[i++];
        try {
          const res = await apiFetch(`/api/photos/${p.id}/file`, null, { timeout: 45000 });
          if (res.ok) { await HL.photoEcrire(p.id, await res.blob()); faites += 1; }
        } catch (e) { /* photo réessayée à la prochaine préparation */ }
        maj({ dossierId: id, etat: 'photos', faites, total: photos.length });
      }
    };
    await Promise.all([travailleur(), travailleur(), travailleur()]);
    const fin = {
      dossierId: id, etat: faites >= photos.length ? 'pret' : 'partiel',
      faites, total: photos.length, fiches: lot.composantes.length, le: new Date().toISOString(),
    };
    await HL.ecrire(`prepa:${id}`, fin);
    maj(fin);
  } catch (e) {
    maj(Object.assign({}, state.prepa && state.prepa.le ? state.prepa : {}, { dossierId: id, etat: 'erreur' }));
  } finally {
    prepaEnCours = null;
  }
}

function enregistrerServiceWorker() {
  // Dans l'app Android, les fichiers sont déjà sur le téléphone.
  if (NATIF.estNatif || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => { /* l'application reste utilisable en ligne */ });
}

async function loadCompanyLogo() {
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  const co = state.user && state.user.company;
  if (!co || !co.hasLogo) { render(); return; }
  let blob = null;
  try {
    const res = await apiFetch(`/api/companies/${co.id}/logo`);
    if (!res.ok) throw new Error('logo indisponible');
    blob = await res.blob();
    HL.photoEcrire(`logo:${co.id}`, blob);
  } catch (e) {
    blob = await HL.photoLire(`logo:${co.id}`);
  }
  state.companyLogoUrl = blob ? URL.createObjectURL(blob) : null;
  render();
}

/* ============================================================
   Boot / auth / dossiers
   ============================================================ */

// Bouton retour d'Android : ferme la caméra, sinon fait comme la flèche de
// retour de l'écran. Sur le premier écran, l'app passe en arrière-plan.
function retourAndroid() {
  if (camera.el) {
    const fermer = camera.el.querySelector('[data-cam="fermer"]');
    if (fermer) fermer.click();
    return true;
  }
  const fleche = document.querySelector('.hdr-back');
  if (!fleche) return false;
  // Quitter un champ l'enregistre (blur) avant de changer d'écran.
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  fleche.click();
  return true;
}

async function boot() {
  enregistrerServiceWorker();
  NATIF.surRetour(retourAndroid);
  await chargerEnvois();
  if (state.token) {
    state.screen = 'loading';
    render();
    try {
      state.user = await lireApi('me', '/api/auth/me');
      loadCompanyLogo();
      await loadDossiers();
      synchroniser();
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') {
        state.screen = 'login';
        if (e.message === 'PAS_EN_CACHE') state.loginError = "Connectez-vous une première fois avec du réseau pour utiliser l'application hors connexion.";
        render();
      }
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
    const precedent = await HL.lire('me');
    if (precedent && data.user && precedent.id !== data.user.id) {
      await HL.toutEffacer();
      state.envois = [];
    }
    if (data.user) HL.ecrire('me', data.user);
    loadCompanyLogo();
    await loadDossiers();
    synchroniser();
  } catch (e) {
    state.loginError = friendlyError(e);
    state.loginPassword = '';
  } finally {
    state.loginLoading = false; render();
  }
}

async function logout() {
  const n = state.envois.length;
  if (n && !confirm(`${n} modification${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''} hors connexion ${n > 1 ? "n'ont" : "n'a"} pas encore été envoyée${n > 1 ? 's' : ''}. Vous déconnecter l${n > 1 ? 'es' : 'a'} effacera de cet appareil. Continuer ?`)) return;
  // Les données de visite ne restent pas sur l'appareil après la déconnexion.
  await HL.toutEffacer();
  state.envois = [];
  state.prepa = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  if (state.companyLogoUrl) { URL.revokeObjectURL(state.companyLogoUrl); state.companyLogoUrl = null; }
  Object.assign(state, {
    token: null, user: null, dossier: null, dossiers: [], components: [],
    activeComponent: null, activeId: null, projection: null, error: null,
    batiment: {}, naChosen: {}, loginError: null, screen: 'login',
  });
  state.rafale = rafaleVide();
  render();
}

async function loadDossiers() {
  state.screen = 'loading'; state.error = null; render();
  try {
    const dossiers = await lireApi('dossiers', '/api/dossiers');
    state.dossiers = dossiers;
    if (dossiers.length === 1) {
      await selectDossier(dossiers[0].id);
      return;
    }
    state.screen = 'dossiers';
    render();
  } catch (e) {
    if (e.message === 'PAS_EN_CACHE') {
      state.dossiers = []; state.error = friendlyError(e); state.screen = 'dossiers'; render();
      return;
    }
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

async function selectDossier(id) {
  state.screen = 'loading'; render();
  try {
    const [dossierBrut, componentsBruts] = await Promise.all([
      lireApi(`dossier:${id}`, `/api/dossiers/${id}`),
      lireApi(`components:${id}`, `/api/dossiers/${id}/components`),
    ]);
    const dossier = dossierAvecEnAttente(dossierBrut);
    const components = avecCreations(componentsBruts, id).map(avecEnAttente);
    state.dossier = dossier;
    state.components = components.filter(c => c.actif !== 0);
    state.inactifs = components.filter(c => c.actif === 0);
    state.batiment = parseJsonObject(dossier.batiment_info);
    state.naChosen = {};
    state.filter = 'all'; state.search = ''; state.ajout = null;
    state.rafale = rafaleVide();
    chargerCatalogue(id);
    state.prepa = (await HL.lire(`prepa:${id}`)) || null;
    state.screen = 'accueil';
    render();
    loadProjection(id);
    chargerRafale(id);
    if (state.online) preparerHorsLigne(id);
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
    state.projection = await lireApi(`projection:${id}`, `/api/dossiers/${id}/projection`);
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
  state.activeId = id; state.screen = 'fiche';
  state.recording = false; state.noteDraft = ''; state.tacheForm = null;
  state.ficheLoading = true; state.activeComponent = null; state.error = null;
  render();
  try {
    const enAttente = creationEnAttente(id);
    const comp = avecEnAttente(enAttente
      ? ((await HL.lire(`component:${id}`)) || enAttente.local)
      : await lireApi(`component:${id}`, `/api/components/${id}`));
    if (state.activeId !== id) return; // une autre fiche a été ouverte entre-temps
    state.activeComponent = comp;
    state.ficheLoading = false;
    render();
    state.ficheEntree = null;
    loadPhotoBlobs(comp.photos || []);
  } catch (e) {
    state.ficheLoading = false;
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

async function loadPhotoBlobs(photos) {
  for (const p of photos) {
    if (state.photoBlobUrls[p.id]) continue;
    // La copie de l'appareil d'abord : elle s'affiche sans réseau.
    let blob = await HL.photoLire(p.id);
    if (!blob && !p.local && state.online) {
      try {
        const res = await apiFetch(`/api/photos/${p.id}/file`);
        if (res.ok) { blob = await res.blob(); HL.photoEcrire(p.id, blob); }
      } catch (e) { /* ignore individual photo failures */ }
    }
    if (blob) {
      state.photoBlobUrls[p.id] = URL.createObjectURL(blob);
      delete state.photoIndispo[p.id];
    } else if (!state.online || state.reseauInstable) {
      state.photoIndispo[p.id] = true;
    }
    renderSiPossible();
  }
}

function applyComponentPatch(id, patch) {
  const appliquer = (c) => {
    const suivant = Object.assign({}, c, patch);
    if (patch.taches_entretien != null && !patch.entretien && Array.isArray(c.entretien)) {
      suivant.entretien = entretienLocal(c.entretien, patch.taches_entretien);
    }
    return suivant;
  };
  if (state.activeComponent && state.activeComponent.id === id) {
    state.activeComponent = appliquer(state.activeComponent);
  }
  state.components = state.components.map(c => (c.id === id ? appliquer(c) : c));
}

// Rend la réponse du serveur, ou { enAttente: true } quand la modification
// est gardée sur l'appareil pour être envoyée plus tard.
async function patchComponent(id, patch) {
  const garder = async () => {
    await enfiler({ kind: 'patch-component', id, body: patch });
    applyComponentPatch(id, patch);
    synchroniser();
    return { enAttente: true };
  };
  if (!state.online || state.envois.length) return garder();
  try {
    const data = await apiJson(`/api/components/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }, { timeout: 15000 });
    const merged = Object.assign({}, patch, (data && typeof data === 'object') ? data : {});
    applyComponentPatch(id, merged);
    state.reseauInstable = false;
    fusionnerCacheComposante(id, data);
    return merged;
  } catch (e) {
    if (sansReseau(e)) { state.reseauInstable = true; return garder(); }
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
    throw e;
  }
}

// Retire une composante de la visite (elle n'existe pas dans l'immeuble) ou l'y
// remet. Elle n'est jamais supprimée : ses données restent si on la réactive.
async function setActif(id, actif) {
  try {
    await patchComponent(id, { actif: actif ? 1 : 0 });
  } catch (e) { return; }
  const tous = state.components.concat(state.inactifs).map(c => (c.id === id ? Object.assign({}, c, { actif: actif ? 1 : 0 }) : c));
  const ordre = (a, b) => (a.sort_order || 0) - (b.sort_order || 0);
  state.components = tous.filter(c => c.actif !== 0).sort(ordre);
  state.inactifs = tous.filter(c => c.actif === 0).sort(ordre);
  if (actif) {
    showToast('Composante réactivée');
    if (!state.inactifs.length && state.filter === 'inactifs') state.filter = 'all';
  } else {
    if (state.screen === 'fiche') state.screen = 'liste';
    const nom = (tous.find(c => c.id === id) || {}).name;
    showToastAction(nom ? `« ${nom} » retirée de la visite` : 'Composante retirée de la visite', 'Annuler', () => setActif(id, true));
    return;
  }
  render();
}

/* ---------- Ajout d'une composante trouvée sur place ---------- */

async function chargerCatalogue(id) {
  try {
    const liste = await lireApi(`catalogue:${id}`, `/api/dossiers/${id}/catalogue`);
    if (state.dossier && state.dossier.id === id) { state.catalogue = liste; if (state.screen === 'ajout') renderSiPossible(); }
  } catch (e) { /* l'ajout libre reste possible */ }
}

const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function ouvrirAjout() {
  state.ajout = { q: state.search || '', cat: '', vu: '', libre: false };
  state.screen = 'ajout';
  render();
  const el = document.getElementById('ajoutSearch');
  if (el) el.focus();
}

// Crée la composante et ouvre sa fiche. Sans réseau, elle existe tout de
// suite sur l'appareil et part au serveur avec le reste de la file.
async function creerComposante(modele) {
  const d = state.dossier;
  if (!d) return;
  const name = String(modele.name || '').replace(/\s+/g, ' ').trim();
  if (!name) { showToast('Donnez un nom à la composante.'); return; }
  const cat = CATS[modele.cat] ? modele.cat : 'equipements';
  const vu = toInt(modele.vu);
  const id = nouvelIdComposante();
  const body = { id, name, cat };
  if (vu && vu > 0) body.useful_life_years = vu;
  const ordre = state.components.concat(state.inactifs).reduce((m, c) => Math.max(m, c.sort_order || 0), -1) + 1;
  const local = {
    id, dossier_id: d.id, cat, name, qty: '—', done: 0, actif: 1, ai_suggested: 0, sort_order: ordre,
    useful_life_years: vu || null, uniformat_code: modele.code || null, photos: [], entretien: [],
    guide: { element: '', points: [], defauts: [], constats: [] },
  };
  let comp = null;
  if (state.online && !state.envois.length) {
    try {
      comp = await apiJson(`/api/dossiers/${d.id}/components`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, { timeout: 15000 });
      HL.ecrire(`component:${id}`, comp);
      const cle = `components:${d.id}`;
      const liste = await HL.lire(cle);
      if (Array.isArray(liste) && !liste.some(x => x.id === id)) {
        const { guide, entretien, precedent, ...ligne } = comp;
        HL.ecrire(cle, liste.concat([Object.assign(ligne, { photos: 0 })]));
      }
    } catch (e) {
      if (!sansReseau(e)) {
        if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
        return;
      }
      state.reseauInstable = true;
    }
  }
  if (!comp) {
    await enfiler({ kind: 'create-component', id, dossierId: d.id, body, local });
    await HL.ecrire(`component:${id}`, local);
    comp = local;
    synchroniser();
  }
  const { guide, entretien, precedent, ...ligne } = comp;
  state.components = state.components.concat([Object.assign(ligne, { photos: Array.isArray(comp.photos) ? comp.photos.length : 0 })]);
  state.ajout = null;
  state.filter = 'all'; state.search = '';
  showToast('Composante ajoutée à la visite');
  openFiche(id);
}

async function reactiverEtOuvrir(id) {
  await setActif(id, true);
  if (state.inactifs.some(c => c.id === id)) return;
  state.ajout = null;
  openFiche(id);
}

function ajoutHtml() {
  const a = state.ajout || { q: '', cat: '', vu: '' };
  const q = sansAccents(a.q);
  const trouve = (nom) => q.length >= 2 && q.split(' ').every(mot => sansAccents(nom).includes(mot));
  const presents = new Set(state.components.concat(state.inactifs).map(c => sansAccents(c.name)));
  const actives = state.components.filter(c => trouve(c.name)).slice(0, 5);
  const inactives = state.inactifs.filter(c => trouve(c.name)).slice(0, 5);
  const catalogue = (state.catalogue || [])
    .map((item, i) => Object.assign({ i }, item))
    .filter(item => trouve(item.name) && !presents.has(sansAccents(item.name)))
    .slice(0, 12);
  const ligne = (icone, nom, sous, bouton) => `
    <div class="comp-row ajout-row">
      <div class="comp-thumb" style="background:var(--ink-050);color:var(--ink-500)"><i data-lucide="${icone}"></i></div>
      <div class="comp-mid"><div class="name">${esc(nom)}</div><div class="sub">${esc(sous)}</div></div>
      <div class="comp-end">${bouton}</div>
    </div>`;
  const resultats = [
    ...actives.map(c => ligne(catInfo(c.cat).icon, c.name, 'Déjà dans la visite',
      `<button class="reactiver" data-action="open-fiche" data-id="${esc(c.id)}"><i data-lucide="chevron-right"></i>Ouvrir</button>`)),
    ...inactives.map(c => ligne(catInfo(c.cat).icon, c.name, 'Désactivée pour cet immeuble',
      `<button class="reactiver" data-action="ajout-reactiver" data-id="${esc(c.id)}"><i data-lucide="rotate-ccw"></i>Réactiver</button>`)),
    ...catalogue.map(item => ligne(catInfo(item.cat).icon, item.name, `${catInfo(item.cat).pill}${item.vu ? ` · vie utile ${item.vu} ans` : ''}`,
      `<button class="reactiver" data-action="ajout-catalogue" data-i="${item.i}"><i data-lucide="plus"></i>Ajouter</button>`)),
  ].join('');
  const nomLibre = a.q.replace(/\s+/g, ' ').trim();
  const catChoisie = a.cat || '';
  const replie = resultats && !a.libre;
  const libre = nomLibre.length < 2 ? '' : replie
    ? `<button class="btn-outline ajout-btn" data-action="ajout-ouvrir-libre"><i data-lucide="pencil"></i>Autre chose : créer « ${esc(nomLibre)} »</button>`
    : `
    <div class="card ajout-libre">
      <div class="guide-lbl">Composante hors bibliothèque</div>
      <div class="ajout-nom">« ${esc(nomLibre)} »</div>
      <div class="guide-lbl">Catégorie</div>
      <div class="quick-chips">${Object.keys(CATS).map(k => `<button class="quick-chip ${catChoisie === k ? 'on' : ''}" data-action="ajout-cat" data-val="${k}">${esc(CATS[k].pill)}</button>`).join('')}</div>
      <div class="guide-lbl">Vie utile (années, facultatif)</div>
      <input class="fld-input" id="ajoutVu" data-role="ajout-vu" inputmode="numeric" value="${esc(a.vu)}" placeholder="ex. 25">
      <button class="btn-cta" data-action="ajout-libre" ${catChoisie ? '' : 'disabled'}><i data-lucide="plus"></i>Créer cette composante</button>
      ${catChoisie ? '' : '<div class="attr-empty">Choisissez une catégorie.</div>'}
    </div>`;
  return `
  <div class="scr-liste">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-liste"><i data-lucide="chevron-left"></i>Composantes</button>
      </div>
      <h2>Ajouter une composante</h2>
      <div class="search-box"><i data-lucide="search"></i><input id="ajoutSearch" data-role="ajout-q" placeholder="Ce que vous voyez — ex. génératrice" value="${esc(a.q)}" autocomplete="off"></div>
    </div>
    <div class="list-body">
      ${q.length < 2
        ? `<div class="empty-state">Tapez le nom de la composante trouvée sur place. La bibliothèque de votre firme est proposée d'abord${state.catalogue ? '' : ' (non disponible sur cet appareil pour l\'instant)'}.</div>`
        : (resultats ? `<div class="grp"><div class="grp-hdr"><i data-lucide="library"></i><span class="lbl">Bibliothèque et visite</span><div class="rule"></div></div>${resultats}</div>` : `<div class="empty-state">Rien de semblable dans la bibliothèque.</div>`)}
      ${libre}
    </div>
  </div>`;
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
  const patch = {}; patch[field] = value;
  applyComponentPatch(id, patch);
  setSaveStatus('ficheStatus', 'Enregistrement…');
  patchComponent(id, patch)
    .then((r) => setSaveStatus('ficheStatus', r && r.enAttente ? "Gardé sur l'appareil" : 'Enregistré'))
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


/* ---------- photos ---------- */

function triggerPhotoInput() {
  // Dans l'app Android : l'appareil photo du téléphone, pleine qualité,
  // avec une copie de sauvegarde dans la galerie.
  if (NATIF.photoNativeDisponible()) { photoSysteme(); return; }
  const input = document.getElementById('photoFileInput');
  if (input) input.click();
}

async function photoSysteme() {
  if (!state.activeId) return;
  try {
    const fichier = await NATIF.prendrePhotoNative();
    if (fichier) await ajouterPhotos([fichier]);
  } catch (e) {
    state.error = friendlyError(e);
    render();
  }
}

// Réduit une photo de téléphone (souvent 3 à 8 Mo) à 2048 px de côté en JPEG
// avant l'envoi : environ 0,6 à 1 Mo, assez net pour lire une plaque
// signalétique ou une fissure. Le rapport Word plafonne lui-même ce qu'il
// intègre (4 photos par fiche, budget de 40 Mo) pour rester dans la mémoire
// d'un Worker. En cas d'échec (format non décodable), l'original part.
async function reduirePhoto(file) {
  const COTE_MAX = 2048;
  try {
    if (!window.createImageBitmap || !file.type.startsWith('image/')) return file;
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const echelle = Math.min(1, COTE_MAX / Math.max(bitmap.width, bitmap.height));
    if (echelle === 1 && file.size < 700 * 1024 && file.type === 'image/jpeg') { bitmap.close && bitmap.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * echelle);
    canvas.height = Math.round(bitmap.height * echelle);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close && bitmap.close();
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.88));
    if (!blob) return file;
    return new File([blob], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (err) {
    return file;
  }
}

async function onPhotoFileChange(e) {
  const files = Array.from((e.target.files) || []);
  e.target.value = '';
  ajouterPhotos(files);
}

// Plusieurs photos (caméra continue, galerie) : envoyées une à une, dans
// l'ordre, sur la composante ouverte au moment du dépôt.
async function ajouterPhotos(files) {
  if (!files.length || !state.activeId) return;
  const compId = state.activeId;
  const dossierId = state.dossier && state.dossier.id;
  state.error = null;
  for (let i = 0; i < files.length; i++) {
    state.uploadingPhoto = files.length > 1 ? `${i + 1}/${files.length}` : true;
    render();
    const ok = await ajouterPhoto(files[i], compId, dossierId);
    if (!ok) break;
  }
  state.uploadingPhoto = false;
  render();
  synchroniser();
}

async function ajouterPhoto(file, compId, dossierId) {
  const photo = await reduirePhoto(file);
  // Choisi par l'appareil : l'envoi peut être rejoué sans créer de doublon.
  const photoId = nouvelIdPhoto();
  await HL.photoEcrire(photoId, photo);
  state.photoBlobUrls[photoId] = URL.createObjectURL(photo);
  let envoyee = null;
  if (state.online && !state.envois.length) {
    try {
      envoyee = await envoyerPhoto(compId, photoId, photo, dossierId);
      state.reseauInstable = false;
    } catch (e2) {
      if (!sansReseau(e2)) {
        HL.photoEffacer(photoId);
        if (e2.message !== 'SESSION_EXPIRED') state.error = friendlyError(e2);
        return false;
      }
      state.reseauInstable = true;
    }
  }
  if (!envoyee) await enfiler({ kind: 'photo', componentId: compId, photoId, dossierId });
  const affichee = envoyee || { id: photoId, component_id: compId, tag: "En attente d'envoi", local: true };
  if (state.activeComponent && state.activeComponent.id === compId) {
    state.activeComponent = Object.assign({}, state.activeComponent, { photos: (state.activeComponent.photos || []).concat([affichee]) });
  }
  state.components = state.components.map(c => (c.id === compId ? Object.assign({}, c, { photos: (c.photos || 0) + 1 }) : c));
  return true;
}

/* ---------- Caméra continue ---------- */

// La caméra reste ouverte dans l'app : on appuie autant de fois qu'il faut,
// les photos s'empilent en vignettes, « Terminer » les joint toutes à la
// composante. L'écran vit hors du rendu de l'app (un <video> recréé à chaque
// rendu couperait l'image) et se gère lui-même.
const camera = { el: null, flux: null, prises: [], torche: false, compId: null, enPrise: false, mode: null };

function cameraDisponible() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext);
}

// mode 'rafale' : aucune composante, les photos partent aux photos à classer.
async function ouvrirCamera(mode) {
  const rafale = mode === 'rafale';
  if ((!rafale && !state.activeId) || camera.el) return;
  if (!cameraDisponible()) { if (rafale) rafaleSysteme(); else triggerPhotoInput(); return; }
  camera.mode = rafale ? 'rafale' : 'fiche';
  camera.compId = rafale ? null : state.activeId;
  camera.prises = [];
  camera.torche = false;
  const el = document.createElement('div');
  el.className = 'cam';
  el.innerHTML = `
    <video class="cam-video" playsinline autoplay muted></video>
    <div class="cam-flash"></div>
    <div class="cam-haut">
      <button class="cam-btn" data-cam="fermer" aria-label="Fermer la caméra"><i data-lucide="x"></i></button>
      <div class="cam-titre">${rafale ? 'Rafale · sans composante' : esc(state.activeComponent ? state.activeComponent.name : '')}</div>
      <button class="cam-btn cam-torche" data-cam="torche" aria-label="Lampe" hidden><i data-lucide="flashlight"></i></button>
    </div>
    <div class="cam-msg" hidden></div>
    <div class="cam-bas">
      <div class="cam-vignettes"></div>
      <div class="cam-commandes">
        <button class="cam-btn cam-galerie" data-cam="systeme" aria-label="Appareil photo du téléphone"><i data-lucide="smartphone"></i></button>
        <button class="cam-declencheur" data-cam="prendre" aria-label="Prendre une photo"><span></span></button>
        <button class="cam-terminer" data-cam="terminer" disabled>Terminer</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  camera.el = el;
  el.addEventListener('click', onCameraClick);
  if (window.lucide) window.lucide.createIcons();
  document.addEventListener('visibilitychange', onCameraVisibilite);
  await demarrerFlux();
}

async function demarrerFlux() {
  if (!camera.el) return;
  arreterFlux();
  try {
    camera.flux = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } },
    });
  } catch (e) {
    const refus = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    cameraMessage(refus
      ? "L'accès à la caméra est refusé. Autorisez-le dans les réglages du navigateur, ou utilisez l'appareil photo du téléphone (bouton à gauche)."
      : "La caméra n'a pas pu démarrer. Utilisez l'appareil photo du téléphone (bouton à gauche).");
    return;
  }
  if (!camera.el) { arreterFlux(); return; }
  const video = camera.el.querySelector('.cam-video');
  video.srcObject = camera.flux;
  try { await video.play(); } catch (e) { /* lecture auto refusée : l'image démarre au premier toucher */ }
  // Caméra fermée pendant le démarrage (bouton 📱, retour) : plus rien à régler.
  if (!camera.el || !camera.flux) return;
  if (captureNativeDisponible()) cameraMessage('');
  else {
    // Conseil affiché quelques secondes seulement : il ne doit pas cacher l'aperçu.
    cameraMessage("Sur cet appareil, la caméra de l'app donne des photos moins nettes. Pour une photo importante (plaque, défaut), utilisez l'appareil photo du téléphone : bouton à gauche.");
    const el = camera.el;
    setTimeout(() => { if (camera.el === el) cameraMessage(''); }, 6000);
  }
  const piste = camera.flux.getVideoTracks()[0];
  const capacites = piste && piste.getCapabilities ? piste.getCapabilities() : {};
  camera.el.querySelector('.cam-torche').hidden = !capacites.torch;
  // Mise au point continue quand le téléphone la propose : l'aperçu reste net
  // en passant d'un équipement à l'autre.
  if (piste && Array.isArray(capacites.focusMode) && capacites.focusMode.includes('continuous')) {
    try { await piste.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { /* facultatif */ }
  }
}

function arreterFlux() {
  if (camera.flux) camera.flux.getTracks().forEach(t => t.stop());
  camera.flux = null;
}

function cameraMessage(texte) {
  if (!camera.el) return;
  const m = camera.el.querySelector('.cam-msg');
  m.textContent = texte;
  m.hidden = !texte;
}

// Au retour dans l'app (appel, autre app), le téléphone a souvent coupé le flux.
function onCameraVisibilite() {
  if (!camera.el || document.visibilityState !== 'visible') return;
  const piste = camera.flux && camera.flux.getVideoTracks()[0];
  if (!piste || piste.readyState === 'ended') demarrerFlux();
}

// Une vraie photo, pas une image du flux vidéo. Le flux d'aperçu n'a ni mise
// au point au déclenchement, ni HDR, ni réduction du bruit, et sa résolution
// est souvent bien plus basse que celle du capteur : c'est ce qui donnait des
// photos floues et granuleuses. ImageCapture.takePhoto() (Chrome sur Android)
// demande au téléphone une photo comme son app photo la prendrait.
// Sans ImageCapture (iPhone, Firefox) ou si la prise échoue, on retombe sur
// l'image du flux, et l'écran conseille l'appareil photo du téléphone.
function captureNativeDisponible() {
  return typeof window.ImageCapture === 'function';
}

async function photoNative(piste) {
  const capteur = new window.ImageCapture(piste);
  let reglages;
  try {
    const cap = await capteur.getPhotoCapabilities();
    if (cap && cap.imageWidth && cap.imageWidth.max) {
      reglages = { imageWidth: cap.imageWidth.max, imageHeight: cap.imageHeight && cap.imageHeight.max };
    }
    if (camera.torche && cap && Array.isArray(cap.fillLightMode) && cap.fillLightMode.includes('flash')) {
      reglages = Object.assign(reglages || {}, { fillLightMode: 'flash' });
    }
  } catch (e) { /* réglages inconnus : la photo par défaut du téléphone suffit */ }
  const prise = reglages ? capteur.takePhoto(reglages).catch(() => capteur.takePhoto()) : capteur.takePhoto();
  // Une prise qui ne répond pas (pilote capricieux) ne doit pas bloquer le déclencheur.
  const delai = new Promise((_, rej) => setTimeout(() => rej(new Error('délai')), 8000));
  return Promise.race([prise, delai]);
}

function imageDuFlux(video) {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.92));
}

async function prendrePhoto() {
  const video = camera.el && camera.el.querySelector('.cam-video');
  if (!video || !video.videoWidth || camera.enPrise) return;
  camera.enPrise = true;
  const declencheur = camera.el.querySelector('.cam-declencheur');
  if (declencheur) declencheur.classList.add('occupe');
  const flash = camera.el.querySelector('.cam-flash');
  flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
  if (navigator.vibrate) navigator.vibrate(30);
  let blob = null;
  const piste = camera.flux && camera.flux.getVideoTracks()[0];
  if (piste && piste.readyState === 'live' && captureNativeDisponible()) {
    try { blob = await photoNative(piste); } catch (e) { blob = null; }
  }
  if (!blob && camera.el) blob = await imageDuFlux(video);
  camera.enPrise = false;
  if (declencheur) declencheur.classList.remove('occupe');
  if (!blob || !camera.el) return;
  const n = camera.prises.length + 1;
  const fichier = new File([blob], `photo-${Date.now()}-${n}.jpg`, { type: 'image/jpeg' });
  camera.prises.push({ fichier, url: URL.createObjectURL(blob) });
  dessinerPrises();
}

function dessinerPrises() {
  const zone = camera.el.querySelector('.cam-vignettes');
  zone.innerHTML = camera.prises.map((p, i) => `<button class="cam-vignette" data-cam="retirer" data-i="${i}" aria-label="Retirer cette photo"><img src="${p.url}" alt=""><span>×</span></button>`).join('');
  zone.scrollLeft = zone.scrollWidth;
  const fin = camera.el.querySelector('.cam-terminer');
  fin.disabled = !camera.prises.length;
  fin.textContent = camera.prises.length ? `Terminer (${camera.prises.length})` : 'Terminer';
}

function fermerCamera() {
  arreterFlux();
  camera.prises.forEach(p => URL.revokeObjectURL(p.url));
  camera.prises = [];
  camera.enPrise = false;
  document.removeEventListener('visibilitychange', onCameraVisibilite);
  if (camera.el) camera.el.remove();
  camera.el = null;
}

async function basculerTorche() {
  const piste = camera.flux && camera.flux.getVideoTracks()[0];
  if (!piste) return;
  camera.torche = !camera.torche;
  try { await piste.applyConstraints({ advanced: [{ torch: camera.torche }] }); } catch (e) { camera.torche = false; }
  camera.el.querySelector('.cam-torche').classList.toggle('on', camera.torche);
}

function onCameraClick(e) {
  const b = e.target.closest('[data-cam]');
  if (!b) return;
  const action = b.getAttribute('data-cam');
  if (action === 'prendre') prendrePhoto();
  else if (action === 'torche') basculerTorche();
  else if (action === 'retirer') {
    const i = Number(b.getAttribute('data-i'));
    const p = camera.prises[i];
    if (p) { URL.revokeObjectURL(p.url); camera.prises.splice(i, 1); dessinerPrises(); }
  } else if (action === 'fermer') {
    if (camera.prises.length && !confirm(`Abandonner les ${camera.prises.length} photo(s) prises ?`)) return;
    fermerCamera();
  } else if (action === 'systeme') {
    // L'app photo du téléphone : plus de réglages, une photo à la fois. Les
    // photos déjà prises ici sont gardées et jointes d'abord.
    const fichiers = camera.prises.map(p => p.fichier);
    const compId = camera.compId;
    const rafale = camera.mode === 'rafale';
    fermerCamera();
    if (rafale) { deposerRafale(fichiers); rafaleSysteme(); return; }
    if (fichiers.length && state.activeId === compId) ajouterPhotos(fichiers);
    triggerPhotoInput();
  } else if (action === 'terminer') {
    const fichiers = camera.prises.map(p => p.fichier);
    const compId = camera.compId;
    const rafale = camera.mode === 'rafale';
    fermerCamera();
    if (rafale) deposerRafale(fichiers);
    else if (state.activeId === compId) ajouterPhotos(fichiers);
  }
}

/* ---------- Photos en rafale ---------- */

// L'ingénieur photographie sans choisir de composante : la caméra continue
// s'ouvre en mode « rafale », les photos partent dans les photos à classer du
// dossier (le même bac que le dépôt en lot du bureau), et l'IA propose une
// composante pour chacune à leur arrivée. Une fois la rafale terminée,
// l'ingénieur revoit les propositions et confirme : rien n'est rattaché sans lui.
// L'IA travaille à l'envoi, donc la rafale demande le réseau ; une photo qui
// n'a pas pu partir reste dans l'app et se renvoie d'un geste.

const RAFALE_ENVOIS_SIMULTANES = 3;

function rafaleVide() {
  return {
    photos: [],            // photos à classer du dossier (vue serveur)
    seuil: 80,             // confiance à partir de laquelle l'IA se dit sûre
    charge: false,
    attente: [],           // fichiers pas encore envoyés : [{ cle, fichier, url, echec }]
    envoi: false,
    choix: {},             // id photo -> id composante retenue ('' : ne pas associer)
    confirmation: false,
  };
}
state.rafale = rafaleVide();

function rafaleEnAttente() {
  return state.rafale.photos.length;
}

async function chargerRafale(dossierId) {
  if (!state.online) return;
  try {
    const data = await apiJson(`/api/dossiers/${dossierId}/photos-a-classer`);
    if (!state.dossier || state.dossier.id !== dossierId) return;
    state.rafale.photos = (data && data.photos) || [];
    if (data && data.seuil) state.rafale.seuil = data.seuil;
    state.rafale.charge = true;
    initChoixRafale();
    renderSiPossible();
  } catch (e) { /* le bac reste vide ; la visite n'en dépend pas */ }
}

function ouvrirRafale() {
  state.rafaleRetour = state.screen === 'rafale' ? (state.rafaleRetour || 'accueil') : state.screen;
  state.screen = 'rafale';
  window.scrollTo(0, 0);
  render();
  if (state.dossier) chargerRafale(state.dossier.id).then(() => chargerApercusRafale());
}

function fermerRafale() {
  state.screen = state.rafaleRetour || 'accueil';
  render();
}

function demarrerRafale() {
  if (!state.online) { showToast('La rafale demande le réseau : l’IA classe chaque photo à son arrivée.'); return; }
  ouvrirCamera('rafale');
}

// Appareil photo du téléphone ou galerie : mêmes fichiers, même chemin.
async function rafaleSysteme() {
  if (NATIF.photoNativeDisponible()) {
    try {
      const fichier = await NATIF.prendrePhotoNative();
      if (fichier) deposerRafale([fichier]);
    } catch (e) { state.error = friendlyError(e); render(); }
    return;
  }
  rafaleChamp('rafaleCameraInput', true).click();
}

// Les champs fichier vivent hors de #app : un envoi qui se termine pendant que
// l'appareil photo est ouvert relance render(), qui remplacerait le champ — et
// la photo prise serait perdue sans un mot.
function rafaleChamp(id, camera) {
  let input = document.getElementById(id);
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.id = id;
    input.style.display = 'none';
    if (camera) input.setAttribute('capture', 'environment');
    else input.multiple = true;
    input.addEventListener('change', (e) => {
      const fichiers = Array.from(e.target.files || []);
      e.target.value = '';
      deposerRafale(fichiers);
    });
    document.body.appendChild(input);
  }
  return input;
}

let rafaleCompteur = 0;
function deposerRafale(fichiers) {
  if (!fichiers.length || !state.dossier) return;
  for (const fichier of fichiers) {
    state.rafale.attente.push({ cle: ++rafaleCompteur, fichier, url: URL.createObjectURL(fichier), echec: false });
  }
  if (state.screen !== 'rafale') ouvrirRafale();
  else render();
  envoyerRafale();
}

async function envoyerUnePhotoRafale(item, dossierId) {
  const photo = await reduirePhoto(item.fichier);
  const fd = new FormData();
  fd.append('file', photo, photo.name || 'rafale.jpg');
  const res = await apiFetch(`/api/dossiers/${dossierId}/photos-a-classer`, { method: 'POST', body: fd }, { timeout: 90000 });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error((data && data.error) || "L'envoi de la photo a échoué.");
  return data;
}

async function envoyerRafale() {
  const r = state.rafale;
  if (r.envoi || !state.dossier) return;
  const dossierId = state.dossier.id;
  r.envoi = true;
  r.attente.forEach(it => { it.echec = false; });
  render();
  const prochain = () => r.attente.find(it => !it.echec && !it.enCours);
  const ouvrier = async () => {
    let it;
    while ((it = prochain()) && state.dossier && state.dossier.id === dossierId) {
      it.enCours = true;
      try {
        const data = await envoyerUnePhotoRafale(it, dossierId);
        r.attente = r.attente.filter(x => x !== it);
        state.photoBlobUrls[data.id] = it.url;     // l'aperçu local sert tel quel
        r.photos.push(data);
        initChoixRafale();
      } catch (e) {
        it.echec = true;
        if (e.message === 'SESSION_EXPIRED') return;
        if (!sansReseau(e)) state.error = friendlyError(e);
      } finally {
        it.enCours = false;
      }
      renderSiPossible();
    }
  };
  await Promise.all(Array.from({ length: RAFALE_ENVOIS_SIMULTANES }, ouvrier));
  r.envoi = false;
  const echecs = r.attente.filter(it => it.echec).length;
  if (echecs) showToast(`${echecs} photo${echecs > 1 ? 's' : ''} non envoyée${echecs > 1 ? 's' : ''} — réessayez quand le réseau revient.`);
  render();
}

function retirerAttenteRafale(cle) {
  const r = state.rafale;
  const it = r.attente.find(x => String(x.cle) === String(cle));
  if (!it || it.enCours) return;
  URL.revokeObjectURL(it.url);
  r.attente = r.attente.filter(x => x !== it);
  render();
}

async function chargerApercusRafale() {
  for (const p of state.rafale.photos) {
    if (state.photoBlobUrls[p.id] || !state.online || !state.dossier) continue;
    try {
      const res = await apiFetch(`/api/dossiers/${state.dossier.id}/photos-a-classer/${p.id}/fichier`);
      if (!res.ok) continue;
      state.photoBlobUrls[p.id] = URL.createObjectURL(await res.blob());
      renderSiPossible();
    } catch (e) { /* aperçu manquant : la photo reste classable */ }
  }
}

// La proposition de l'IA présélectionnée, si la composante est toujours de la visite.
function initChoixRafale() {
  const actives = new Set(state.components.map(c => c.id));
  const choix = {};
  for (const p of state.rafale.photos) {
    if (p.id in state.rafale.choix) choix[p.id] = state.rafale.choix[p.id];
    else choix[p.id] = p.suggestion_id && actives.has(p.suggestion_id) ? p.suggestion_id : '';
  }
  state.rafale.choix = choix;
}

async function supprimerPhotoRafale(id) {
  if (!state.dossier || !confirm('Supprimer cette photo de la rafale ?')) return;
  if (!state.online) { showToast('Hors connexion : suppression indisponible.'); return; }
  try {
    await apiJson(`/api/dossiers/${state.dossier.id}/photos-a-classer/${id}`, { method: 'DELETE' });
    state.rafale.photos = state.rafale.photos.filter(p => p.id !== id);
    delete state.rafale.choix[id];
    render();
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

async function confirmerRafale() {
  const r = state.rafale;
  if (r.confirmation || !state.dossier) return;
  if (!state.online) { showToast('Hors connexion : impossible de confirmer.'); return; }
  const affectations = r.photos.filter(p => r.choix[p.id]).map(p => ({ id: p.id, component_id: r.choix[p.id] }));
  if (!affectations.length) { showToast('Choisissez une composante pour au moins une photo.'); return; }
  const dossierId = state.dossier.id;
  r.confirmation = true; state.error = null; render();
  try {
    const data = await apiJson(`/api/dossiers/${dossierId}/photos-a-classer/classer`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ affectations }),
    });
    const classees = (data && data.classees) || [];
    const parComp = {};
    for (const x of classees) {
      parComp[x.component_id] = (parComp[x.component_id] || 0) + 1;
      // La photo change d'identifiant en passant dans la fiche : l'aperçu suit.
      if (state.photoBlobUrls[x.id]) state.photoBlobUrls[x.photo_id] = state.photoBlobUrls[x.id];
      await ajouterPhotoAuCache(x.component_id, { id: x.photo_id, component_id: x.component_id }, dossierId);
    }
    const faites = new Set(classees.map(x => x.id));
    r.photos = r.photos.filter(p => !faites.has(p.id));
    for (const id of faites) delete r.choix[id];
    state.components = state.components.map(c => (parComp[c.id]
      ? Object.assign({}, c, { photos: (typeof c.photos === 'number' ? c.photos : (c.photos || []).length) + parComp[c.id] })
      : c));
    const nComp = Object.keys(parComp).length;
    const refusees = ((data && data.refusees) || []).length;
    showToast(`${classees.length} photo${classees.length > 1 ? 's' : ''} ajoutée${classees.length > 1 ? 's' : ''} à ${nComp} composante${nComp > 1 ? 's' : ''}${refusees ? ` · ${refusees} refusée${refusees > 1 ? 's' : ''}` : ''}.`);
    if (!r.photos.length && !r.attente.length) fermerRafale();
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    r.confirmation = false; render();
  }
}

function rafaleNavCardHtml() {
  const n = rafaleEnAttente() + state.rafale.attente.length;
  return `<button class="nav-card" data-action="go-rafale">
      <div class="icon ${n ? 'accent' : ''}"><i data-lucide="camera"></i></div>
      <div class="mid">
        <div class="t">Photos en rafale${n ? ` · ${n}` : ''}</div>
        <div class="s">${n ? `${n} photo${n > 1 ? 's' : ''} à associer à une composante` : "Photographiez sans choisir la composante — l'IA proposera l'association"}</div>
      </div>
      <i data-lucide="chevron-right" class="go"></i>
    </button>`;
}

function rafaleSyntheseHtml() {
  const n = rafaleEnAttente() + state.rafale.attente.length;
  if (!n) return '';
  return `<div class="coverage-card rafale-synth">
    <div class="coverage-hdr">
      <div class="row"><i data-lucide="images"></i><span>${n} photo${n > 1 ? 's' : ''} en rafale non associée${n > 1 ? 's' : ''}</span></div>
      <div class="body">L'IA propose une composante pour chacune ; vous confirmez avant l'ajout.</div>
    </div>
    <button class="coverage-item" data-action="go-rafale">
      <i data-lucide="sparkles"></i>
      <div class="mid"><div class="n">Associer les photos</div></div>
      <span class="go">Ouvrir →</span>
    </button>
  </div>`;
}

function rafaleSelectHtml(p) {
  const cur = state.rafale.choix[p.id] || '';
  const groupes = {};
  for (const c of state.components) {
    const k = CATS[c.cat] ? c.cat : 'autres';
    (groupes[k] = groupes[k] || []).push(c);
  }
  const ordre = Object.keys(CATS).concat(['autres']).filter(k => groupes[k]);
  const opts = ordre.map(k => `<optgroup label="${esc(k === 'autres' ? CAT_AUTRES.label : CATS[k].label)}">${groupes[k].map(c => {
    const f = facetSuffix(c);
    return `<option value="${esc(c.id)}" ${cur === c.id ? 'selected' : ''}>${esc(c.name)}${f ? ' · ' + esc(f) : ''}</option>`;
  }).join('')}</optgroup>`).join('');
  return `<select class="rafale-select ${cur ? 'on' : ''}" data-role="rafale-choix" data-id="${esc(p.id)}" aria-label="Composante de la photo">
    <option value="" ${cur ? '' : 'selected'}>— Ne pas associer pour l’instant —</option>${opts}
  </select>`;
}

function rafaleCarteHtml(p, parId) {
  const r = state.rafale;
  const url = state.photoBlobUrls[p.id];
  const sug = p.suggestion_id ? parId.get(p.suggestion_id) : null;
  const choix = r.choix[p.id] || '';
  let badge;
  if (!sug) badge = `<span class="rafale-badge none">Aucune proposition</span>`;
  else if (choix && choix !== sug.id) badge = `<span class="rafale-badge edit">Modifié</span>`;
  else {
    const sure = (p.confiance || 0) >= r.seuil;
    badge = `<span class="rafale-badge ${sure ? 'ok' : 'low'}"><i data-lucide="sparkles"></i>${p.confiance != null ? p.confiance + ' %' : 'IA'}${sure ? '' : ' · à vérifier'}</span>`;
  }
  // Les autres composantes plausibles selon l'IA : un toucher pour les choisir.
  const autres = (p.autres || []).map(id => parId.get(id)).filter(Boolean).filter(c => c.id !== choix);
  const autresHtml = autres.length
    ? `<div class="rafale-autres">${autres.map(c => `<button class="quick-chip" data-action="rafale-choisir" data-id="${esc(p.id)}" data-comp="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>`
    : '';
  return `<div class="rafale-card">
    <div class="rafale-thumb big ${url ? '' : 'loading'}">
      ${url ? `<img src="${url}" alt="">` : `<i data-lucide="loader-2"></i>`}
      <button class="rafale-del" data-action="rafale-suppr" data-id="${esc(p.id)}" aria-label="Supprimer la photo"><i data-lucide="x"></i></button>
    </div>
    <div class="rafale-card-body">
      <div>${badge}</div>
      ${sug ? `<div class="rafale-sug">Proposé : <b>${esc(sug.name)}</b></div>` : ''}
      ${p.description ? `<div class="rafale-raison">${esc(p.description)}</div>` : (!sug && p.erreur ? `<div class="rafale-raison">À associer à la main.</div>` : '')}
      ${rafaleSelectHtml(p)}
      ${autresHtml}
    </div>
  </div>`;
}

function rafaleHtml() {
  const r = state.rafale;
  if (!state.dossier) return loadingHtml();
  const retour = { liste: 'Composantes', synthese: 'Synthèse', fiche: 'Fiche' }[state.rafaleRetour] || 'Dossier';
  const parId = new Map(state.components.map(c => [c.id, c]));
  const nChoisies = r.photos.filter(p => r.choix[p.id]).length;
  const enCours = r.attente.filter(it => !it.echec).length;
  const echecs = r.attente.filter(it => it.echec).length;
  const attenteHtml = r.attente.map(it => `
    <div class="rafale-thumb ${it.echec ? 'echec' : 'loading'}">
      <img src="${it.url}" alt="">
      <span class="etat"><i data-lucide="${it.echec ? 'cloud-off' : 'loader-2'}" class="${it.echec ? '' : 'spin'}"></i></span>
      ${it.echec ? `<button class="rafale-del" data-action="rafale-retirer" data-cle="${it.cle}" aria-label="Retirer la photo"><i data-lucide="x"></i></button>` : ''}
    </div>`).join('');
  const cartes = r.photos.map(p => rafaleCarteHtml(p, parId)).join('');
  const vide = !r.photos.length && !r.attente.length;
  return `
  <div class="scr-rafale">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="rafale-fermer"><i data-lucide="chevron-left"></i>${retour}</button>
        <span class="hdr-count">${r.photos.length ? `${nChoisies}/${r.photos.length}` : ''}</span>
      </div>
      <h2>Photos en rafale</h2>
      <div class="hdr-sub">Photographiez tout sans choisir de composante. L'IA propose une association pour chaque photo ; vous vérifiez, puis confirmez.</div>
    </div>
    <div class="rafale-body">
      <button class="rafale-shoot" data-action="rafale-camera" ${!state.online ? 'disabled' : ''}>
        <i data-lucide="camera"></i><span>${vide ? 'Démarrer la rafale' : 'Reprendre des photos'}</span>
      </button>
      <button class="rafale-galerie" data-action="rafale-galerie" ${!state.online ? 'disabled' : ''}><i data-lucide="images"></i>Importer depuis la galerie</button>
      ${!state.online ? `<div class="rafale-note">Hors connexion : la rafale reprend dès le retour du réseau.</div>` : ''}
      ${r.attente.length ? `
        <div class="section-lbl rafale-titre">${enCours ? `Envoi et analyse IA · ${enCours}` : ''}${enCours && echecs ? ' · ' : ''}${echecs ? `${echecs} non envoyée${echecs > 1 ? 's' : ''}` : ''}</div>
        <div class="rafale-grid">${attenteHtml}</div>
        ${echecs && !r.envoi ? `<button class="btn-outline" data-action="rafale-reessayer" ${!state.online ? 'disabled' : ''}><i data-lucide="refresh-cw"></i>Réessayer l'envoi</button>` : ''}` : ''}
      ${r.photos.length ? `<div class="section-lbl rafale-titre">À associer · ${r.photos.length}</div>${cartes}` : ''}
      ${vide ? `<div class="empty-state">Aucune photo en attente d'association.</div>` : ''}
    </div>
    ${r.photos.length ? `
    <div class="fiche-bottom">
      <button class="btn-cta" data-action="rafale-confirmer" ${r.confirmation || !nChoisies || !state.online ? 'disabled' : ''}>
        <i data-lucide="${r.confirmation ? 'loader-2' : 'check'}" class="${r.confirmation ? 'spin' : ''}"></i>${r.confirmation ? 'Ajout en cours…' : `Confirmer ${nChoisies} association${nChoisies > 1 ? 's' : ''}`}
      </button>
    </div>` : ''}
  </div>`;
}

/* ---------- Analyse IA groupée (déclenchée une fois la visite terminée) ---------- */

// La visite terrain ne capture que photos, cote, quantité et note. L'IA
// remplit ensuite constats, étendue, cause, limite d'observation, nature du
// risque, délai, conséquences et coût de remplacement à partir des photos —
// une seule passe, pour toutes les composantes documentées, plutôt qu'une
// analyse par fiche sur le terrain. Le serveur valide déjà chaque valeur
// contre son propre vocabulaire fermé (etendue, limiteObservation, etc.),
// donc le client applique la réponse telle quelle plutôt que de la
// revalider avec les listes qui servaient à afficher les choix.
function pendingAnalysisComponents() {
  // delai_suggere est renseigné par toute analyse (IA ou repli heuristique),
  // contrairement à observation qui peut rester vide sans photo — c'est
  // donc le marqueur fiable d'une composante déjà passée par l'IA.
  return state.components.filter(c => c.done && !c.delai_suggere);
}

async function analyzeVisit() {
  if (state.analyzingVisit) return;
  if (!state.online) { showToast('Analyse indisponible hors connexion.'); return; }
  const todo = pendingAnalysisComponents();
  if (!todo.length) return;
  state.analyzingVisit = true; state.error = null;
  state.analyzeProgress = { done: 0, total: todo.length };
  render();
  for (const comp of todo) {
    try {
      const result = await apiJson(`/api/components/${comp.id}/analyze`, { method: 'POST' });
      const patch = {};
      if (typeof result.observation === 'string' && result.observation.trim()) patch.observation = result.observation.trim();
      if (typeof result.causePossible === 'string' && result.causePossible.trim()) patch.cause_possible = result.causePossible.trim();
      if (typeof result.delaiSuggere === 'string' && result.delaiSuggere.trim()) patch.delai_suggere = result.delaiSuggere.trim();
      if (result.etendue) patch.etendue = result.etendue;
      if (typeof result.etendueQte === 'string' && result.etendueQte.trim()) patch.etendue_qte = result.etendueQte.trim();
      if (result.limiteObservation) patch.limite_observation = result.limiteObservation;
      if (result.natureRisque) patch.nature_risque = result.natureRisque;
      if (typeof result.consequences === 'string' && result.consequences.trim()) patch.consequences = result.consequences.trim();
      if (typeof result.costEstimate === 'number' && !isNaN(result.costEstimate)) patch.replacement_cost = Math.round(result.costEstimate);
      if (comp.note && comp.note.trim()) {
        try {
          const noteData = await apiJson(`/api/components/${comp.id}/structure-note`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transcript: comp.note }),
          });
          if (noteData && typeof noteData.note === 'string') patch.note = noteData.note;
        } catch (e) { /* la note reste telle quelle si la reformulation échoue */ }
      }
      if (Object.keys(patch).length) await patchComponent(comp.id, patch);
    } catch (e) { /* on continue avec les composantes suivantes */ }
    state.analyzeProgress = { done: state.analyzeProgress.done + 1, total: todo.length };
    render();
  }
  state.analyzingVisit = false;
  render();
  showToast('Analyse de la visite terminée.');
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

// La note est enregistrée telle quelle (ajoutée à la suite d'une note
// existante), sans reformulation IA — celle-ci a lieu en une seule passe
// pour toute la visite (voir analyzeVisit). Fonctionne donc identiquement
// en ligne ou hors connexion : c'est patchComponent qui gère la file d'attente.
function submitTranscript(transcript) {
  const c = state.activeComponent;
  const val = (c && c.note ? c.note + '\n' : '') + transcript;
  if (saveCompField('note', val, { force: true })) render();
}

function onNoteFallbackSend() {
  const val = (state.noteDraft || '').trim();
  if (!val) return;
  state.noteDraft = '';
  render();
  submitTranscript(val);
}

async function saveFiche() {
  if (!state.activeId) return;
  const id = state.activeId;
  // La suivante, c'est la prochaine à documenter dans l'ordre de la liste.
  const suivante = voisineFiche(1, c => !c.done && c.id !== id);
  applyComponentPatch(id, { done: 1 });
  if (suivante) allerFiche(suivante, 1);
  else { state.screen = 'liste'; render(); showToast('Toutes les composantes de la liste sont documentées.'); }
  try { await patchComponent(id, { done: 1 }); } catch (e) { /* error already surfaced */ }
}

/* ---------- Passer d'une fiche à l'autre (glisser, flèches) ---------- */

// Ordre de la liste à l'écran : par catégorie, puis dans l'ordre du dossier.
function ordreListe() {
  const cles = Object.keys(CATS);
  const rang = c => { const i = cles.indexOf(c.cat); return i < 0 ? cles.length : i; };
  return state.components
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (rang(a.c) - rang(b.c)) || (a.i - b.i))
    .map(x => x.c);
}

// Voisine de la fiche ouverte dans la liste filtrée (sens : 1 suivante, -1
// précédente). La fiche ouverte peut ne plus correspondre au filtre (« À
// faire » qu'on vient de documenter) : on part quand même de sa place.
function voisineFiche(sens, critere) {
  const ordre = ordreListe();
  const visibles = new Set(filteredComponents().map(c => c.id));
  const i = ordre.findIndex(c => c.id === state.activeId);
  if (i < 0) return null;
  for (let j = i + sens; j >= 0 && j < ordre.length; j += sens) {
    const c = ordre[j];
    if (critere ? critere(c) : visibles.has(c.id)) return c.id;
  }
  return null;
}

function positionFiche() {
  const liste = ordreListe().filter(c => filteredComponents().some(f => f.id === c.id));
  const i = liste.findIndex(c => c.id === state.activeId);
  return i < 0 ? null : { n: i + 1, total: liste.length };
}

// sens 1 : la nouvelle fiche arrive par la droite (on avance), -1 par la gauche.
function allerFiche(id, sens) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  state.ficheEntree = sens > 0 ? 'droite' : 'gauche';
  window.scrollTo(0, 0);
  openFiche(id);
}

function ficheVoisine(sens) {
  const id = voisineFiche(sens);
  if (id) { allerFiche(id, sens); return true; }
  showToast(sens > 0 ? 'Dernière composante de la liste' : 'Première composante de la liste');
  return false;
}

/* ============================================================
   Repérage Google Maps, avant la visite
   ------------------------------------------------------------
   Captures de Street View et de la vue satellite → pré-tri par l'IA
   (présente, absente, incertaine, plus ce qui manque à la liste) → tri
   de l'ingénieur, une carte à la fois : glisser à droite pour garder dans
   la visite, à gauche pour retirer. Demande du réseau.
   ============================================================ */

function nouvelEtatReperage(dossierId) {
  return { dossierId, chargement: true, photos: [], max: 8, analyse: null, blobs: {}, envoi: 0, analyseEnCours: false, tri: false, tout: false, historique: [], decisionEnCours: false };
}

async function ouvrirReperage() {
  const d = state.dossier;
  if (!d) return;
  if (!state.reperage || state.reperage.dossierId !== d.id) state.reperage = nouvelEtatReperage(d.id);
  state.reperage.tri = false;
  state.screen = 'reperage';
  render();
  if (!state.online) { state.reperage.chargement = false; render(); return; }
  try {
    const r = await apiJson(`/api/dossiers/${d.id}/reperage`);
    if (!state.reperage || state.reperage.dossierId !== d.id) return;
    Object.assign(state.reperage, { photos: r.photos || [], max: r.max_photos || 8, analyse: r.analyse || null, chargement: false });
    renderSiPossible();
    chargerBlobsReperage();
  } catch (e) {
    if (state.reperage) state.reperage.chargement = false;
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

async function chargerBlobsReperage() {
  const R = state.reperage;
  if (!R) return;
  for (const p of R.photos) {
    if (R.blobs[p.id]) continue;
    try {
      const res = await apiFetch(`/api/dossiers/${R.dossierId}/reperage/photos/${p.id}/fichier`);
      if (!res.ok) continue;
      R.blobs[p.id] = URL.createObjectURL(await res.blob());
      if (state.screen === 'reperage') renderSiPossible();
    } catch (e) { /* vignette manquante : pas grave */ }
  }
}

async function ajouterCapturesReperage(files) {
  const R = state.reperage;
  if (!R || !files.length) return;
  if (!state.online) { showToast('Le repérage demande du réseau.'); return; }
  const place = Math.max(0, R.max - R.photos.length);
  const lot = Array.from(files).slice(0, place);
  if (lot.length < files.length) showToast(`${R.max} captures au plus : ${files.length - lot.length} ignorée${files.length - lot.length > 1 ? 's' : ''}.`);
  for (const f of lot) {
    R.envoi += 1; render();
    try {
      const fichier = await reduirePhoto(f);
      const fd = new FormData();
      fd.append('file', fichier, fichier.name || 'capture.jpg');
      const p = await apiJson(`/api/dossiers/${R.dossierId}/reperage/photos`, { method: 'POST', body: fd }, { timeout: 60000 });
      R.photos.push(p);
      R.blobs[p.id] = URL.createObjectURL(fichier);
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
    } finally {
      R.envoi -= 1; render();
    }
  }
}

async function retirerCaptureReperage(pid) {
  const R = state.reperage;
  if (!R) return;
  try {
    await apiJson(`/api/dossiers/${R.dossierId}/reperage/photos/${pid}`, { method: 'DELETE' });
    R.photos = R.photos.filter(p => p.id !== pid);
    if (R.blobs[pid]) { URL.revokeObjectURL(R.blobs[pid]); delete R.blobs[pid]; }
    render();
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

async function analyserReperage() {
  const R = state.reperage;
  if (!R || R.analyseEnCours) return;
  if (!state.online) { showToast('Le pré-tri par l’IA demande du réseau.'); return; }
  R.analyseEnCours = true; state.error = null; render();
  try {
    const r = await apiJson(`/api/dossiers/${R.dossierId}/reperage/analyser`, { method: 'POST' }, { timeout: 240000 });
    R.analyse = r.analyse || null;
    R.historique = [];
    R.tri = cartesReperage().length > 0;
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    R.analyseEnCours = false; render();
  }
}

// Une composante du dossier, où qu'elle soit (dans la visite ou retirée).
function composanteDuDossier(id) {
  return state.components.find(c => c.id === id) || state.inactifs.find(c => c.id === id) || null;
}

// Place une composante reçue du serveur dans la bonne liste, à son rang.
function integrerComposante(comp) {
  if (!comp) return;
  const existante = composanteDuDossier(comp.id);
  const fusion = Object.assign({ photos: 0 }, existante || {}, comp, existante ? { photos: existante.photos } : {});
  const tous = state.components.concat(state.inactifs).filter(c => c.id !== comp.id).concat([fusion]);
  const ordre = (a, b) => (a.sort_order || 0) - (b.sort_order || 0);
  state.components = tous.filter(c => c.actif !== 0).sort(ordre);
  state.inactifs = tous.filter(c => c.actif === 0).sort(ordre);
}

// L'IA juge la probabilité dans cet immeuble (gabarit + indices des captures).
const LIBELLES_VERDICT = {
  present:   { txt: 'Probable dans cet immeuble', couleur: 'var(--green)' },
  absent:    { txt: 'Peu probable dans cet immeuble', couleur: 'var(--orange)' },
  incertain: { txt: 'À vérifier sur place', couleur: 'var(--ink-500)' },
};

// Les cartes à trier. Par défaut, seulement celles où l'IA propose un
// changement : retirer une composante qu'elle ne voit pas, réactiver une
// composante désactivée qu'elle voit, ajouter ce qui manque à la liste.
// « Tout trier » ajoute les autres.
function cartesReperage(opts) {
  const R = state.reperage;
  const a = R && R.analyse;
  if (!a) return [];
  const tout = opts && opts.tout != null ? opts.tout : R.tout;
  const dec = a.decisions || {};
  const cartes = [];
  for (const n of a.nouvelles || []) {
    if (dec[n.cle]) continue;
    cartes.push({ cle: n.cle, nom: n.name, cat: n.cat, verdict: 'present', confiance: null, raison: n.raison, etat: 'nouvelle', propose: 'garder', rang: 1 });
  }
  for (const p of a.propositions || []) {
    if (dec[p.component_id]) continue;
    const c = composanteDuDossier(p.component_id);
    if (!c) continue;
    const actif = c.actif !== 0;
    const change = (p.verdict === 'absent' && actif) || (p.verdict === 'present' && !actif);
    if (!change && !tout) continue;
    cartes.push({
      cle: c.id, nom: c.name, cat: c.cat, verdict: p.verdict, confiance: p.confiance, raison: p.raison,
      etat: actif ? 'active' : 'inactive',
      propose: p.verdict === 'absent' ? 'retirer' : p.verdict === 'present' ? 'garder' : null,
      rang: change ? 0 : 2,
    });
  }
  // D'abord les changements proposés (les plus sûrs en tête), puis les
  // nouvelles, puis le reste.
  return cartes.sort((x, y) => (x.rang - y.rang) || ((y.confiance || 0) - (x.confiance || 0)));
}

function bilanReperage() {
  const R = state.reperage;
  const a = R && R.analyse;
  if (!a) return null;
  const dec = a.decisions || {};
  const props = a.propositions || [];
  const nb = v => props.filter(p => p.verdict === v).length;
  const valeurs = Object.values(dec);
  return {
    presentes: nb('present'), absentes: nb('absent'), incertaines: nb('incertain'), nouvelles: (a.nouvelles || []).length,
    triees: valeurs.length,
    gardees: valeurs.filter(d => d.decision === 'garder').length,
    retirees: valeurs.filter(d => d.decision === 'retirer').length,
    aTrier: cartesReperage({ tout: false }).length,
    autres: cartesReperage({ tout: true }).length - cartesReperage({ tout: false }).length,
  };
}

async function deciderCarte(cle, decision) {
  const R = state.reperage;
  if (!R || !cle) return;
  if (!state.online) { showToast('Le tri demande du réseau.'); render(); return; }
  if (R.decisionEnCours) { render(); return; }
  R.decisionEnCours = true;
  // La carte quitte la pile tout de suite ; le serveur confirme derrière.
  const decisionsAvant = Object.assign({}, R.analyse.decisions || {});
  R.analyse.decisions = Object.assign({}, decisionsAvant, { [cle]: { decision } });
  R.historique.push(cle);
  render();
  try {
    const r = await apiJson(`/api/dossiers/${R.dossierId}/reperage/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cle, decision }),
    });
    R.analyse.decisions = r.decisions || {};
    integrerComposante(r.composante);
  } catch (e) {
    R.analyse.decisions = decisionsAvant;
    R.historique = R.historique.filter(x => x !== cle);
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    R.decisionEnCours = false;
    render();
  }
}

async function annulerDerniereCarte() {
  const R = state.reperage;
  if (!R || !R.historique.length || R.decisionEnCours) return;
  if (!state.online) { showToast('Le tri demande du réseau.'); return; }
  const cle = R.historique[R.historique.length - 1];
  R.decisionEnCours = true; render();
  try {
    const r = await apiJson(`/api/dossiers/${R.dossierId}/reperage/decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cle, decision: null }),
    });
    R.analyse.decisions = r.decisions || {};
    integrerComposante(r.composante);
    R.historique.pop();
    R.tri = true;
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') state.error = friendlyError(e);
  } finally {
    R.decisionEnCours = false; render();
  }
}

// Au retour du repérage, la liste et sa copie hors connexion suivent le tri.
function quitterReperage() {
  state.screen = 'accueil';
  render();
  const d = state.dossier;
  if (d && state.online && !state.envois.length) {
    lireApi(`components:${d.id}`, `/api/dossiers/${d.id}/components`).then(liste => {
      if (!state.dossier || state.dossier.id !== d.id || state.envois.length) return;
      const comps = avecCreations(liste, d.id).map(avecEnAttente);
      state.components = comps.filter(c => c.actif !== 0);
      state.inactifs = comps.filter(c => c.actif === 0);
      renderSiPossible();
    }).catch(() => { /* la liste locale reste valable */ });
  }
}

function lienGoogleMaps(d) {
  const q = encodeURIComponent([d.address, d.city].filter(Boolean).join(', ') || d.name || '');
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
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

// Une réponse de la fiche d'immeuble (« piscine extérieure : non », nombre
// d'ascenseurs…) peut activer ou désactiver des composantes côté serveur :
// on recharge alors la liste pour que l'écran suive.
async function suivreRegles(data) {
  const n = data && data.composantes_mises_a_jour;
  if (!n || !state.dossier) return;
  try {
    const components = await apiJson(`/api/dossiers/${state.dossier.id}/components`);
    state.components = components.filter(c => c.actif !== 0);
    state.inactifs = components.filter(c => c.actif === 0);
    showToast(`${n} composante${n > 1 ? 's' : ''} ajustée${n > 1 ? 's' : ''} selon la fiche d'immeuble`);
    render();
  } catch (e) {
    if (e.message !== 'SESSION_EXPIRED') { state.error = friendlyError(e); render(); }
  }
}

// Rend la réponse du serveur, ou { enAttente: true } si la modification est
// gardée sur l'appareil.
async function patchDossier(body) {
  const id = state.dossier.id;
  const garder = async () => {
    await enfiler({ kind: 'patch-dossier', id, body, dossierId: id });
    state.dossier = Object.assign({}, state.dossier, body);
    synchroniser();
    return { enAttente: true };
  };
  if (!state.online || state.envois.length) return garder();
  try {
    const data = await apiJson(`/api/dossiers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, { timeout: 15000 });
    state.dossier = Object.assign({}, state.dossier, body, (data && typeof data === 'object') ? data : {});
    if (data) HL.ecrire(`dossier:${id}`, data);
    state.reseauInstable = false;
    return data || {};
  } catch (e) {
    if (sansReseau(e)) { state.reseauInstable = true; return garder(); }
    throw e;
  }
}

async function saveBatiment() {
  if (!state.dossier) return;
  setSaveStatus('immStatus', 'Enregistrement…');
  try {
    const data = await patchDossier({ batiment_info: JSON.stringify(state.batiment || {}) });
    setSaveStatus('immStatus', data.enAttente ? "Gardé sur l'appareil" : 'Enregistré');
    if (!data.enAttente) await suivreRegles(data);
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
  setSaveStatus('immStatus', 'Enregistrement…');
  try {
    const patch = {}; patch[field] = value;
    const data = await patchDossier(patch);
    setSaveStatus('immStatus', data.enAttente ? "Gardé sur l'appareil" : 'Enregistré');
    if (!data.enAttente) await suivreRegles(data);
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

function computeStats() {
  const comps = state.components;
  const total = comps.length;
  const done = comps.filter(c => c.done).length;
  const todo = total - done;
  const critical = comps.filter(c => c.done && c.rating >= 3).length;
  const photosTotal = comps.reduce((a, c) => a + (typeof c.photos === 'number' ? c.photos : (c.photos ? c.photos.length : 0)), 0);
  return { total, done, todo, critical, photosTotal, pct: total ? Math.round((done / total) * 100) : 0 };
}

function filteredComponents() {
  const f = state.filter, q = state.search.trim().toLowerCase();
  return state.components.filter(c => {
    if (f === 'todo' && c.done) return false;
    if (f === 'done' && !c.done) return false;
    if (f === 'action' && !(c.done && c.rating >= 3)) return false;
    if (q) {
      const hay = `${c.name || ''} ${c.uniformat_code || ''} ${c.variante || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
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
    travauxTag: !!(c.precedent && c.precedent.travaux_a_verifier && !c.travaux_periode),
  };
}

function computeGroups() {
  const fl = filteredComponents();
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
  // Le rapport se génère sur le serveur : ce qui attend encore sur l'appareil n'y serait pas.
  if (state.envois.length) await synchroniser();
  if (state.envois.length) showToast("Des modifications attendent encore l'envoi : le rapport ne les contient pas.");
  const key = kind === 'docx' ? 'downloadingDocx' : kind === 'suivi' ? 'downloadingSuivi' : 'downloadingXlsx';
  state[key] = true; state.error = null; render();
  try {
    const chemin = kind === 'suivi' ? 'suivi-entretien.xlsx' : `report.${kind}`;
    const res = await apiFetch(`/api/dossiers/${state.dossier.id}/${chemin}`, null, { timeout: 180000 });
    if (!res.ok) throw new Error("Le rapport n'est pas disponible pour le moment.");
    const blob = await res.blob();
    const nom = kind === 'suivi' ? `${slug(state.dossier.name)}-suivi-entretien.xlsx` : `${slug(state.dossier.name)}-rapport.${kind}`;
    if (await NATIF.partagerFichier(blob, nom)) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nom;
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

// Un rendu complet pendant la saisie effacerait le texte pas encore
// enregistré (il l'est à la sortie du champ) : il attend la sortie du champ.
let renduDiffere = false;
function renderSiPossible() {
  const a = document.activeElement;
  const saisie = a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'file', 'submit'].includes(a.type)));
  if (saisie) { renduDiffere = true; paintNetBar(); paintPrepa(); return; }
  render();
}

function screenHtml() {
  if (state.screen === 'login') return loginHtml() + toastHtml();
  return `<div class="app-shell">${offlineBarHtml()}${errorBannerHtml()}${rejetsHtml()}${bodyForScreen()}</div>${toastHtml()}`;
}

function bodyForScreen() {
  switch (state.screen) {
    case 'dossiers': return dossiersHtml();
    case 'accueil': return accueilHtml();
    case 'immeuble': return immeubleHtml();
    case 'reperage': return reperageHtml();
    case 'liste': return listeHtml();
    case 'ajout': return ajoutHtml();
    case 'fiche': return ficheHtml();
    case 'synthese': return syntheseHtml();
    case 'rafale': return rafaleHtml();
    case 'loading':
    default: return loadingHtml();
  }
}

function offlineBarHtml() {
  const n = state.envois.length;
  const attente = n ? ` · ${n} en attente d'envoi` : '';
  if (!state.online || state.reseauInstable) {
    return `<div class="offline-bar" id="barreReseau"><i data-lucide="wifi-off"></i>${state.online ? 'Connexion instable' : 'Hors connexion'} — vos modifications sont gardées sur l'appareil${attente}</div>`;
  }
  if (n) {
    return `<div class="offline-bar sync-bar" id="barreReseau"><i data-lucide="refresh-cw" class="${state.synchro ? 'spin' : ''}"></i>${state.synchro ? 'Envoi de' : 'En attente :'} ${n} modification${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''} hors connexion</div>`;
  }
  return '<div id="barreReseau" hidden></div>';
}
// Met la barre à jour sans redessiner l'écran (saisie en cours préservée).
function paintNetBar() {
  const el = document.getElementById('barreReseau');
  if (!el) return;
  el.outerHTML = offlineBarHtml();
  if (window.lucide) window.lucide.createIcons();
}

function rejetsHtml() {
  if (!state.rejets.length) return '';
  const n = state.rejets.length;
  return `<div class="error-banner"><i data-lucide="alert-triangle"></i><div class="msg">${n} modification${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''} hors connexion ${n > 1 ? 'ont été refusées' : 'a été refusée'} par le serveur :<br>${state.rejets.slice(0, 5).map(esc).join('<br>')}</div><button data-action="dismiss-rejets" aria-label="Fermer"><i data-lucide="x" style="width:15px;height:15px"></i></button></div>`;
}

function prepaTexte() {
  const p = state.prepa;
  if (!p) {
    return state.online
      ? { icone: 'loader-2', classe: 'spin', texte: 'Préparation de la visite hors connexion…' }
      : { icone: 'cloud-off', classe: '', texte: 'Visite non préparée : seules les fiches déjà ouvertes sont disponibles hors connexion.' };
  }
  if (p.etat === 'fiches') return { icone: 'loader-2', classe: 'spin', texte: 'Préparation hors connexion : téléchargement des fiches…' };
  if (p.etat === 'photos') return { icone: 'loader-2', classe: 'spin', texte: `Préparation hors connexion : photos ${p.faites}/${p.total}` };
  if (p.etat === 'pret') return { icone: 'check-circle-2', classe: 'ok', texte: `Visite disponible hors connexion · ${p.fiches} fiches, ${p.total} photo${p.total > 1 ? 's' : ''}` };
  if (p.etat === 'partiel') return { icone: 'check-circle-2', classe: 'ok', texte: `Visite disponible hors connexion, sauf ${p.total - p.faites} photo${p.total - p.faites > 1 ? 's' : ''} (reprise avec le réseau)` };
  return { icone: 'alert-triangle', classe: '', texte: p.le ? 'Mise à jour hors connexion interrompue : la dernière préparation reste disponible.' : 'Préparation hors connexion interrompue : elle reprendra avec le réseau.' };
}
function prepaHtml() {
  const t = prepaTexte();
  return `<div class="prepa-ligne" id="prepaLigne"><i data-lucide="${t.icone}" class="${t.classe}"></i><span>${esc(t.texte)}</span></div>`;
}
function paintPrepa() {
  const el = document.getElementById('prepaLigne');
  if (!el) return;
  el.outerHTML = prepaHtml();
  if (window.lucide) window.lucide.createIcons();
}

function errorBannerHtml() {
  if (!state.error) return '';
  return `<div class="error-banner"><i data-lucide="alert-triangle"></i><div class="msg">${esc(state.error)}</div><button data-action="dismiss-error" aria-label="Fermer"><i data-lucide="x" style="width:15px;height:15px"></i></button></div>`;
}

function toastHtml() {
  if (!state.toast) return '';
  if (typeof state.toast === 'object') {
    return `<div class="toast toast-action"><span>${esc(state.toast.msg)}</span><button data-action="toast-action">${esc(state.toast.label)}</button></div>`;
  }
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
        <a href="${NATIF.lienSite('/compte/?retour=/terrain/')}" style="display:block;text-align:center;margin-top:14px;font-size:12.5px;color:var(--ink-500)">Mot de passe oublié ?</a>
      </form>
    </div>
  </div>`;
}

function dossiersHtml() {
  const items = state.dossiers.map(d => {
    const pct = d.stats ? d.stats.pct : 0;
    return `<div class="picker-card" data-action="select-dossier" data-id="${esc(d.id)}">
      <h3>${esc(d.name)}</h3>
      ${d.revision_source ? `<div class="addr" style="color:var(--orange)">Révision de l'étude ${esc(d.revision_source.dossier_no)} (${esc(d.revision_source.annee)})</div>` : ''}
      <div class="addr">${esc(d.address || '')}${d.city ? ' · ' + esc(d.city) : ''}</div>
      <div class="picker-bar"><div style="width:${pct}%"></div></div>
      <div class="picker-pct">${pct}% complété · ${d.stats ? d.stats.done : 0}/${d.stats ? d.stats.total : 0}</div>
    </div>`;
  }).join('');
  return `<div class="picker-screen">
    ${state.dossier ? `<button class="hdr-back" data-action="go-accueil"><i data-lucide="chevron-left"></i>${esc(state.dossier.name)}</button>` : ''}
    <div class="top-row" style="margin-bottom:20px">
      <div class="brand"><img src="${state.companyLogoUrl || '../assets/logo-mark.png'}" alt=""><span>${esc((state.user && state.user.company && state.user.company.name) || 'Condo Stratégis')}</span></div>
      <div style="display:flex;gap:14px;align-items:center">
        <a href="${NATIF.lienSite('/compte/?changer=1&retour=/terrain/')}" style="color:var(--ink-500);font-size:12px;text-decoration:none">Mot de passe</a>
        <button data-action="logout" style="border:none;background:none;color:var(--ink-500);font-size:12px;cursor:pointer">Déconnexion</button>
      </div>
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
      <div class="top-actions">
        ${state.dossiers.length > 1 ? `<button class="switch-btn" data-action="go-dossiers" title="Changer de dossier"><i data-lucide="building-2"></i></button>` : ''}
        <div class="net-badge ${state.online ? 'online' : 'offline'}"><i data-lucide="${state.online ? 'wifi' : 'wifi-off'}"></i>${state.online ? 'En ligne' : 'Hors connexion'}</div>
      </div>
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
    ${prepaHtml()}
    <div class="stats-grid">
      <div class="stat-tile"><div class="num">${st.photosTotal}</div><div class="lbl">Photos</div></div>
      <div class="stat-tile"><div class="num accent">${st.critical}</div><div class="lbl">À traiter</div></div>
      <div class="stat-tile"><div class="num">${st.todo}</div><div class="lbl">À faire</div></div>
    </div>
    <button class="nav-card" data-action="go-reperage">
      <div class="icon"><i data-lucide="map"></i></div>
      <div class="mid">
        <div class="t">Repérage Google Maps</div>
        <div class="s">${esc(reperageResumeAccueil())}</div>
      </div>
      <i data-lucide="chevron-right" class="go"></i>
    </button>
    <button class="nav-card" data-action="go-immeuble">
      <div class="icon"><i data-lucide="clipboard-list"></i></div>
      <div class="mid">
        <div class="t">Fiche d'immeuble</div>
        <div class="s">${immCount ? immCount + ' réponse' + (immCount > 1 ? 's' : '') + ' consignée' + (immCount > 1 ? 's' : '') : 'Documents, caractéristiques, derniers remplacements'}</div>
      </div>
      <i data-lucide="chevron-right" class="go"></i>
    </button>
    ${rafaleNavCardHtml()}
    <div class="ai-banner">
      <div class="icon"><i data-lucide="clipboard-list"></i></div>
      <div>
        <div class="title">Liste des composantes</div>
        <div class="body">${st.total} composante${st.total > 1 ? 's' : ''} pour ce dossier${state.inactifs.length ? `, ${state.inactifs.length} autre${state.inactifs.length > 1 ? 's' : ''} désactivée${state.inactifs.length > 1 ? 's' : ''} selon la taille de l'immeuble et réactivable${state.inactifs.length > 1 ? 's' : ''} depuis la liste` : ''}. Retirez sur le terrain celles qui ne s'appliquent pas.</div>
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

  const mandatHtml = IMM_MANDAT.map(cfg => {
    const control = cfg.long
      ? `<textarea class="imm-input imm-area" id="imm_mandat_${esc(cfg.k)}" data-role="imm-text" data-sec="mandat" data-key="${esc(cfg.k)}" rows="3">${esc(immGet('mandat', cfg.k))}</textarea>`
      : immTextHtml('mandat', cfg.k, '—', cfg.mode);
    return `<div class="imm-row"><div class="imm-q">${esc(cfg.q)}</div>${control}</div>`;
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
        <h3><span class="n">0</span>Mandat et visite</h3>
        <p class="imm-hint">Repris à la page d'identification, aux sections 1.0, 1.4, 1.5 et 1.6 et à la déclaration du rapport.</p>
        ${mandatHtml}
      </div>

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

/* ---------- Repérage Google Maps ---------- */

function reperageResumeAccueil() {
  const R = state.reperage;
  if (!R || !state.dossier || R.dossierId !== state.dossier.id || !R.analyse) return 'L’IA pré-trie la liste selon le gabarit du syndicat et les captures Street View';
  const b = bilanReperage();
  if (b.aTrier) return `${b.aTrier} carte${b.aTrier > 1 ? 's' : ''} à trier · ${b.triees} triée${b.triees > 1 ? 's' : ''}`;
  return `Pré-tri fait · ${b.triees} carte${b.triees > 1 ? 's' : ''} triée${b.triees > 1 ? 's' : ''}`;
}

function carteHtml(carte, i) {
  const info = catInfo(carte.cat);
  const v = LIBELLES_VERDICT[carte.verdict] || LIBELLES_VERDICT.incertain;
  const etat = carte.etat === 'nouvelle' ? 'Pas dans la liste — l’IA propose de l’ajouter'
    : carte.etat === 'inactive' ? 'Actuellement désactivée' : 'Actuellement dans la visite';
  const conseil = carte.propose === 'retirer' ? 'Proposé : retirer' : carte.propose === 'garder' ? (carte.etat === 'active' ? 'Proposé : garder' : carte.etat === 'nouvelle' ? 'Proposé : ajouter' : 'Proposé : réactiver') : 'À vous de voir';
  // Seule la carte du dessus se glisse ; les deux suivantes font la pile.
  return `<div class="carte ${i === 0 ? 'dessus' : 'dessous d' + i}" ${i === 0 ? `data-swipe="carte" data-cle="${esc(carte.cle)}"` : ''}>
    <div class="tampon garder">Garder</div>
    <div class="tampon retirer">Retirer</div>
    <div class="carte-cat"><i data-lucide="${info.icon}"></i>${esc(info.label)}</div>
    <div class="carte-nom">${esc(carte.nom)}</div>
    <div class="carte-etat">${esc(etat)}</div>
    <div class="carte-ia">
      <div class="carte-ia-hdr"><i data-lucide="sparkles"></i><span style="color:${v.couleur}">${esc(v.txt)}</span>${carte.confiance != null ? `<span class="conf">${carte.confiance} %</span>` : ''}</div>
      ${carte.raison ? `<div class="carte-raison">${esc(carte.raison)}</div>` : ''}
      <div class="carte-conseil ${carte.propose || ''}">${esc(conseil)}</div>
    </div>
  </div>`;
}

function reperageHtml() {
  const d = state.dossier;
  const R = state.reperage;
  if (!d || !R) return loadingHtml();
  const entete = (titre, sous) => `
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="${R.tri ? 'reperage-fin-tri' : 'reperage-quitter'}"><i data-lucide="chevron-left"></i>${R.tri ? 'Repérage' : 'Dossier'}</button>
      </div>
      <h2>${titre}</h2>
      <div class="hdr-sub">${sous}</div>
    </div>`;
  if (!state.online) {
    return `<div class="scr-reperage">${entete('Repérage Google Maps', esc(d.name))}<div class="rep-body"><div class="empty-state">Le repérage demande du réseau. Faites-le au bureau, avant de partir.</div></div></div>`;
  }
  if (R.chargement) return `<div class="scr-reperage">${entete('Repérage Google Maps', esc(d.name))}${loadingHtml()}</div>`;

  if (R.tri) {
    const cartes = cartesReperage();
    const b = bilanReperage();
    const pile = cartes.slice(0, 3).map(carteHtml).reverse().join('');
    const fin = !cartes.length ? `
      <div class="rep-fini">
        <div class="icon"><i data-lucide="check"></i></div>
        <div class="t">Tri terminé</div>
        <div class="s">${b.gardees} gardée${b.gardees > 1 ? 's' : ''} · ${b.retirees} retirée${b.retirees > 1 ? 's' : ''}. Tout reste modifiable pendant la visite.</div>
        <button class="btn-cta" data-action="reperage-quitter"><i data-lucide="play"></i>Retour au dossier</button>
        ${!R.tout && b.autres ? `<button class="btn-outline" data-action="reperage-tout"><i data-lucide="layers"></i>Trier aussi les ${b.autres} autres</button>` : ''}
        ${R.historique.length ? `<button class="btn-outline" data-action="carte-annuler" ${R.decisionEnCours ? 'disabled' : ''}><i data-lucide="undo-2"></i>Annuler la dernière carte</button>` : ''}
      </div>` : '';
    return `
    <div class="scr-reperage">
      ${entete('Tri des composantes', cartes.length ? `${cartes.length} carte${cartes.length > 1 ? 's' : ''} · glissez à droite pour garder, à gauche pour retirer` : esc(d.name))}
      <div class="rep-body">
        ${cartes.length ? `<div class="pile">${pile}</div>
        <div class="pile-actions">
          <button class="rond retirer" data-action="carte-retirer" aria-label="Retirer de la visite" ${R.decisionEnCours ? 'disabled' : ''}><i data-lucide="x"></i></button>
          <button class="rond annuler" data-action="carte-annuler" aria-label="Annuler la dernière carte" ${R.historique.length && !R.decisionEnCours ? '' : 'disabled'}><i data-lucide="undo-2"></i></button>
          <button class="rond garder" data-action="carte-garder" aria-label="Garder dans la visite" ${R.decisionEnCours ? 'disabled' : ''}><i data-lucide="check"></i></button>
        </div>` : fin}
      </div>
    </div>`;
  }

  const photosHtml = R.photos.map(p => {
    const url = R.blobs[p.id];
    return `<div class="rep-photo">${url ? `<img src="${url}" alt="">` : `<i data-lucide="loader-2" class="spin"></i>`}
      <button class="del" data-action="reperage-del" data-id="${esc(p.id)}" aria-label="Retirer cette capture"><i data-lucide="x"></i></button></div>`;
  }).join('');
  const plein = R.photos.length >= R.max;
  const b = bilanReperage();
  const a = R.analyse;
  const bilanHtml = a ? `
    <div class="rep-bilan">
      <div class="rep-bilan-hdr"><i data-lucide="sparkles"></i>Pré-tri de l'IA${a.nb_photos ? ` · ${a.nb_photos} capture${a.nb_photos > 1 ? 's' : ''}` : ' · profil seulement'}</div>
      ${a.resume ? `<div class="rep-resume">${esc(a.resume)}</div>` : ''}
      <div class="rep-chiffres">
        <div><b>${b.presentes}</b><span>probables</span></div>
        <div><b>${b.absentes}</b><span>peu probables</span></div>
        <div><b>${b.incertaines}</b><span>à vérifier</span></div>
        <div><b>${b.nouvelles}</b><span>à ajouter</span></div>
      </div>
      ${b.aTrier ? `<button class="btn-cta" data-action="reperage-trier"><i data-lucide="layers"></i>Trier ${b.aTrier} carte${b.aTrier > 1 ? 's' : ''}</button>`
        : `<div class="rep-ok"><i data-lucide="check"></i>${b.triees} carte${b.triees > 1 ? 's' : ''} triée${b.triees > 1 ? 's' : ''}${b.autres ? '' : ' — rien d’autre à trier'}</div>
           ${b.autres ? `<button class="btn-outline" data-action="reperage-tout"><i data-lucide="layers"></i>Revoir les ${b.autres} autres</button>` : ''}`}
    </div>` : '';

  return `
  <div class="scr-reperage">
    ${entete('Repérage Google Maps', `${esc(d.name)}${d.address ? ' · ' + esc(d.address) : ''}`)}
    <div class="rep-body">
      <p class="imm-hint">Avant la visite, l'IA trie toute la liste comme un ingénieur : selon le gabarit du syndicat (unités, étages, année, fiche d'immeuble) et ce que les captures laissent deviner — 2 étages, pas d'ascenseur ; petit immeuble, pas de piscine ; toit en pente, pas de membrane. Les captures (Street View, vue satellite) sont facultatives mais affinent le tri. Vous tranchez ensuite, carte par carte.</p>
      <div class="rep-profil">${esc([d.units ? d.units + ' unités' : 'unités ?', d.floors ? d.floors + ' étages' : 'étages ?', d.built_year ? 'construit ' + d.built_year : null].filter(Boolean).join(' · '))}${batimentFilled() ? ` · ${batimentFilled()} réponse${batimentFilled() > 1 ? 's' : ''} de la fiche d'immeuble` : ''}</div>
      <a class="btn-outline rep-maps" href="${esc(lienGoogleMaps(d))}" target="_blank" rel="noopener"><i data-lucide="map"></i>Ouvrir l'adresse dans Google Maps</a>

      <div class="section-lbl" style="margin-top:22px">Captures Google Maps — facultatives (${R.photos.length}/${R.max})</div>
      <div class="rep-photos">
        ${photosHtml}
        ${plein ? '' : `<button class="rep-ajout" data-action="reperage-ajout" ${R.envoi ? 'disabled' : ''}><i data-lucide="${R.envoi ? 'loader-2' : 'image-plus'}" class="${R.envoi ? 'spin' : ''}"></i><span>${R.envoi ? 'Envoi…' : 'Ajouter'}</span></button>`}
      </div>
      <input type="file" accept="image/*" multiple id="reperageInput" data-role="reperage-input" style="display:none">

      <button class="btn-cta" data-action="reperage-analyser" ${R.analyseEnCours || R.envoi ? 'disabled' : ''} style="margin-top:18px">
        <i data-lucide="${R.analyseEnCours ? 'loader-2' : 'sparkles'}" class="${R.analyseEnCours ? 'spin' : ''}"></i>${R.analyseEnCours ? 'Tri de la liste en cours… (jusqu’à 2 min)' : (a ? 'Refaire le pré-tri' : `Pré-trier les ${state.components.length + state.inactifs.length} composantes`)}
      </button>
      ${bilanHtml}
    </div>
  </div>`;
}

/* ---------- Liste des composantes ---------- */

function inactifsGroups() {
  const q = state.search.trim().toLowerCase();
  const fl = state.inactifs.filter(c => !q || `${c.name || ''} ${c.uniformat_code || ''}`.toLowerCase().includes(q));
  const cles = Object.keys(CATS);
  const groups = cles.map(k => ({ key: k, label: CATS[k].label, icon: CATS[k].icon, items: fl.filter(c => c.cat === k) }));
  groups.push({ key: 'autres', label: CAT_AUTRES.label, icon: CAT_AUTRES.icon, items: fl.filter(c => !CATS[c.cat]) });
  return groups
    .filter(g => g.items.length > 0)
    .map(g => Object.assign(g, { inactifs: true, done: 0, total: g.items.length }));
}

// Glisser vers la droite la remet dans la visite.
function inactifRowHtml(c) {
  return `<div class="swipe-wrap" data-swipe="reactiver" data-id="${esc(c.id)}">
    <div class="swipe-fond reactiver-fond"><i data-lucide="rotate-ccw"></i>Réactiver</div>
    <div class="comp-row inactif">
    <div class="comp-thumb" style="background:var(--ink-050);color:var(--ink-300)"><i data-lucide="${catInfo(c.cat).icon}"></i></div>
    <div class="comp-mid">
      <div class="name">${esc(c.name)}</div>
      <div class="sub">Désactivée</div>
    </div>
    <div class="comp-end">
      <button class="reactiver" data-action="reactiver" data-id="${esc(c.id)}"><i data-lucide="rotate-ccw"></i>Réactiver</button>
    </div>
  </div>
  </div>`;
}

function listeHtml() {
  const st = computeStats();
  const chips = [
    { key: 'all', label: 'Tout', count: st.total },
    { key: 'todo', label: 'À faire', count: st.todo },
    { key: 'done', label: 'Fait', count: st.done },
    { key: 'action', label: 'Action requise', count: st.critical },
  ];
  if (state.inactifs.length) chips.push({ key: 'inactifs', label: 'Désactivées', count: state.inactifs.length });
  const chipsHtml = chips.map(c => `<button class="chip ${state.filter === c.key ? 'on' : ''}" data-action="filter" data-filter="${c.key}">${c.label} · ${c.count}</button>`).join('');
  const groups = state.filter === 'inactifs' ? inactifsGroups() : computeGroups();
  const missingAI = state.components.filter(c => c.ai_suggested && !c.done).length;
  const groupsHtml = groups.map(g => `
    <div class="grp">
      <div class="grp-hdr"><i data-lucide="${g.icon}"></i><span class="lbl">${esc(g.label)}</span><span class="cnt">${g.done}/${g.total}</span><div class="rule"></div></div>
      ${g.items.map(g.inactifs ? inactifRowHtml : rowHtml).join('')}
    </div>`).join('');
  const inactifsNote = state.filter === 'inactifs'
    ? `<div class="missing-banner"><i data-lucide="eye-off"></i><div class="txt">Composantes jugées peu probables pour cet immeuble. <b>Réactivez</b> celles que vous trouvez sur place.</div></div>`
    : '';
  return `
  <div class="scr-liste">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-accueil"><i data-lucide="chevron-left"></i>Dossier</button>
        <span class="hdr-count">${st.done}/${st.total}</span>
      </div>
      <h2>Composantes</h2>
      <div class="search-box"><i data-lucide="search"></i><input id="searchInput" data-role="search-input" placeholder="Rechercher une composante…" value="${esc(state.search)}"></div>
      <div class="chip-row scr">${chipsHtml}</div>
    </div>
    ${inactifsNote}
    ${missingAI > 0 ? `<div class="missing-banner"><i data-lucide="scan-search"></i><div class="txt"><b>${missingAI} composante${missingAI > 1 ? 's' : ''} suggérée${missingAI > 1 ? 's' : ''}</b> par l'IA, non visitée${missingAI > 1 ? 's' : ''}</div></div>` : ''}
    <div class="list-body">
      ${groupsHtml ? `<div class="swipe-astuce"><i data-lucide="move-horizontal"></i>${state.filter === 'inactifs' ? 'Glissez une ligne vers la droite pour la réactiver' : 'Glissez une ligne vers la gauche pour la retirer de la visite'}</div>` : ''}
      ${groupsHtml || `<div class="empty-state">Aucune composante ne correspond à ce filtre.</div>`}
      <button class="btn-outline ajout-btn" data-action="go-ajout"><i data-lucide="plus"></i>Ajouter une composante trouvée sur place</button>
    </div>
    <div class="bottom-bar"><button class="btn-rafale" data-action="go-rafale" aria-label="Photos en rafale"><i data-lucide="camera"></i>${(rafaleEnAttente() + state.rafale.attente.length) ? `<span class="n">${rafaleEnAttente() + state.rafale.attente.length}</span>` : ''}</button><button class="btn-dark" data-action="go-synth"><i data-lucide="flag"></i>Terminer la visite</button></div>
  </div>`;
}

// Glisser une ligne vers la gauche la retire de la visite (avec « Annuler »).
function rowHtml(r) {
  return `<div class="swipe-wrap" data-swipe="retirer" data-id="${esc(r.id)}">
    <div class="swipe-fond retirer"><i data-lucide="eye-off"></i>Retirer</div>
    <button class="comp-row" data-action="open-fiche" data-id="${esc(r.id)}">
    <div class="comp-thumb" style="background:${r.thumbBg};color:${r.thumbColor}"><i data-lucide="${r.thumbIcon}"></i></div>
    <div class="comp-mid">
      <div class="name">${esc(r.name)}${r.code ? `<span class="code">${esc(r.code)}</span>` : ''}</div>
      ${r.facets ? `<div class="facets">${esc(r.facets)}</div>` : ''}
      <div class="sub">${esc(r.sub)}</div>
      ${r.aiTag ? `<div class="ai-tag">Suggéré IA</div>` : ''}
      ${r.travauxTag ? `<div class="ai-tag">Travaux à vérifier</div>` : ''}
    </div>
    <div class="comp-end">
      <span class="status-pill" style="background:${r.statusBg};color:${r.statusColor}">${esc(r.statusLabel)}</span>
      ${r.rflag ? `<span class="r-pill">R</span>` : ''}
    </div>
  </button>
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


/* ---------- Carnet d'entretien de la composante ---------- */

const FREQ_TACHE = [['H', 'Chaque semaine'], ['M', 'Chaque mois'], ['S', 'Une fois dans la saison'], ['A', 'Annuelle'], ['AS', 'Annuelle, par un entrepreneur'], ['A5', 'Aux 5 ans']];
const QUI_TACHE = [['', 'Syndicat / gestionnaire'], ['Ménagers', 'Entretien ménager'], ['Contrat', 'Entrepreneur (contrat)']];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function persoEntretien(c) {
  const p = parseJsonObject(c && c.taches_entretien);
  return { retirees: Array.isArray(p.retirees) ? p.retirees.slice() : [], ajoutees: Array.isArray(p.ajoutees) ? p.ajoutees.slice() : [] };
}
// Retirer, rétablir ou ajouter : on renvoie tout le réglage de la composante ;
// le serveur le valide et répond avec la liste de tâches recalculée.
async function enregistrerEntretien(perso) {
  const c = state.activeComponent;
  if (!c) return;
  try {
    await patchComponent(c.id, { taches_entretien: JSON.stringify(perso) });
    render();
  } catch (e) { /* erreur déjà affichée */ }
}
function retirerTache(id) {
  const c = state.activeComponent; if (!c) return;
  const p = persoEntretien(c);
  if (id.startsWith('p_')) p.ajoutees = p.ajoutees.filter(t => t.id !== id);
  else if (!p.retirees.includes(id)) p.retirees.push(id);
  enregistrerEntretien(p);
}
function retablirTache(id) {
  const c = state.activeComponent; if (!c) return;
  const p = persoEntretien(c);
  p.retirees = p.retirees.filter(x => x !== id);
  enregistrerEntretien(p);
}
function ajouterTache() {
  const c = state.activeComponent; const f = state.tacheForm;
  if (!c || !f) return;
  if (!f.x.trim()) { showToast('Décrivez la tâche.'); return; }
  if (!f.mois.length) { showToast('Choisissez au moins un mois.'); return; }
  const p = persoEntretien(c);
  p.ajoutees.push({ id: nouvelIdTache(), x: f.x.trim(), f: f.f, q: f.q, mois: f.mois.slice().sort((a, b) => a - b) });
  state.tacheForm = null;
  enregistrerEntretien(p);
}

function carnetHtml(c) {
  const toutes = Array.isArray(c.entretien) ? c.entretien : [];
  const actives = toutes.filter(t => !t.retiree);
  const retirees = toutes.filter(t => t.retiree);
  const ligne = (t) => `
    <div class="tache-row">
      <div class="tache-mid">
        <div class="tache-texte">${esc(t.texte)}${t.perso ? '<span class="tache-perso">ajoutée</span>' : ''}</div>
        <div class="tache-sub">${esc(t.frequence)} · ${esc(t.quand)} · ${esc(t.responsable)}${t.aPreciser ? ' · <b>mois à préciser</b>' : ''}</div>
      </div>
      <button class="tache-x" data-action="tache-retirer" data-id="${esc(t.id)}" aria-label="Retirer cette tâche"><i data-lucide="x"></i></button>
    </div>`;
  const f = state.tacheForm;
  const formulaire = f ? `
    <div class="tache-form">
      <input class="fld-input" data-role="tache-texte" value="${esc(f.x)}" placeholder="Tâche — ex. Vérifier l'étanchéité des joints de la margelle">
      <div class="guide-lbl">Fréquence</div>
      <div class="quick-chips">${FREQ_TACHE.map(([k, l]) => `<button class="quick-chip ${f.f === k ? 'on' : ''}" data-action="tache-freq" data-val="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="guide-lbl">Mois</div>
      <div class="quick-chips">${MOIS_COURTS.map((m, i) => `<button class="quick-chip ${f.mois.includes(i + 1) ? 'on' : ''}" data-action="tache-mois" data-val="${i + 1}">${m}</button>`).join('')}</div>
      <div class="guide-lbl">Responsable</div>
      <div class="quick-chips">${QUI_TACHE.map(([k, l]) => `<button class="quick-chip ${f.q === k ? 'on' : ''}" data-action="tache-qui" data-val="${esc(k)}">${esc(l)}</button>`).join('')}</div>
      <div class="tache-actions">
        <button class="btn-outline" style="margin-top:0" data-action="tache-annuler">Annuler</button>
        <button class="btn-cta" data-action="tache-ajouter"><i data-lucide="plus"></i>Ajouter</button>
      </div>
    </div>` : `<button class="btn-outline" data-action="tache-form"><i data-lucide="plus"></i>Ajouter une tâche</button>`;
  return `
    ${actives.length ? actives.map(ligne).join('') : '<div class="attr-empty">Aucune tâche du carnet pour cette composante.</div>'}
    ${retirees.length ? `<details class="tache-retirees"><summary>Tâches retirées (${retirees.length})</summary>${retirees.map(t => `
      <div class="tache-row retiree"><div class="tache-mid"><div class="tache-texte">${esc(t.texte)}</div><div class="tache-sub">${esc(t.frequence)} · ${esc(t.quand)}</div></div>
      <button class="reactiver" data-action="tache-retablir" data-id="${esc(t.id)}"><i data-lucide="rotate-ccw"></i>Rétablir</button></div>`).join('')}</details>` : ''}
    ${formulaire}`;
}


function ficheHtml() {
  if (state.ficheLoading || !state.activeComponent) return `<div class="scr-fiche">${loadingHtml()}</div>`;
  const c = state.activeComponent;
  const info = catInfo(c.cat);
  const photos = c.photos || [];

  const photoThumbsHtml = photos.map(p => {
    const url = state.photoBlobUrls[p.id];
    if (!url && state.photoIndispo[p.id]) return `<div class="photo-thumb indispo" title="Photo pas encore téléchargée sur l'appareil"><i data-lucide="image-off"></i></div>`;
    return `<div class="photo-thumb ${url ? '' : 'loading'} ${p.local ? 'en-attente' : ''}">${url ? `<img src="${url}" alt="">` : `<i data-lucide="loader-2"></i>`}${url ? `<div class="tag">${esc(p.local ? "En attente d'envoi" : (p.tag || ''))}</div>` : ''}</div>`;
  }).join('');

  const micSection = state.speechSupported ? `
    <button class="mic-btn ${state.recording ? 'rec' : ''}" data-action="toggle-voice" ${!state.online ? 'disabled' : ''}>
      <i data-lucide="mic" class="${state.recording ? 'pulse' : ''}"></i>${state.recording ? 'Écoute… touchez pour arrêter' : 'Dicter une note'}
    </button>` : `
    <div class="note-fallback">
      <textarea id="noteFallbackText" data-role="note-fallback-text" placeholder="Reconnaissance vocale indisponible sur cet appareil. Écrivez votre note ici…">${esc(state.noteDraft)}</textarea>
      <button class="send" data-action="note-fallback-send">Enregistrer la note</button>
    </div>`;

  const noteCard = c.note ? `<div class="note-card"><div class="note-card-hdr"><i data-lucide="mic"></i><span>Note</span></div><div class="note-card-body">${esc(c.note)}</div></div>` : '';

  const pos = positionFiche();
  const prec = voisineFiche(-1), suiv = voisineFiche(1);
  const navHtml = pos ? `
        <div class="fiche-nav" title="Glissez la fiche vers la gauche ou la droite pour changer de composante">
          <button data-action="fiche-prec" aria-label="Composante précédente" ${prec ? '' : 'disabled'}><i data-lucide="chevron-left"></i></button>
          <span>${pos.n} / ${pos.total}</span>
          <button data-action="fiche-suiv" aria-label="Composante suivante" ${suiv ? '' : 'disabled'}><i data-lucide="chevron-right"></i></button>
        </div>` : '';

  return `
  <div class="scr-fiche ${state.ficheEntree ? 'entree-' + state.ficheEntree : ''}" data-swipe="fiche">
    <div class="hdr">
      <div class="hdr-row">
        <button class="hdr-back" data-action="go-liste"><i data-lucide="chevron-left"></i>Composantes</button>
        <span class="save-status" id="ficheStatus"></span>
        ${navHtml}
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
        <button class="photo-add ${state.uploadingPhoto ? 'uploading' : ''}" data-action="add-photo" ${state.uploadingPhoto ? 'disabled' : ''}>
          <i data-lucide="${state.uploadingPhoto ? 'loader-2' : 'camera'}"></i><span>${state.uploadingPhoto ? (state.uploadingPhoto === true ? 'Envoi…' : `Envoi ${state.uploadingPhoto}`) : 'Photos'}</span>
        </button>
        <button class="photo-add photo-galerie" data-action="add-galerie" ${state.uploadingPhoto ? 'disabled' : ''}>
          <i data-lucide="images"></i><span>Galerie</span>
        </button>
        ${photoThumbsHtml}
      </div>
      <input type="file" accept="image/*" capture="environment" id="photoFileInput" data-role="photo-file-input" style="display:none">
      <input type="file" accept="image/*" multiple id="photoGalerieInput" data-role="photo-file-input" style="display:none">

      <div class="section-lbl" style="margin-top:24px">Cote de l'élément</div>
      ${ratingListHtml(c)}

      <div class="section-lbl" style="margin-top:26px">Quantité nécessaire</div>
      <input id="qtyInput" class="fld-input" data-role="comp-text" data-field="qty" value="${esc(c.qty != null ? c.qty : '')}" placeholder="ex. 12 unités, 40 m²">

      <div class="section-lbl" style="margin-top:26px">Note</div>
      ${micSection}
      ${noteCard}

      <button class="btn-outline btn-retirer" data-action="desactiver" data-id="${esc(c.id)}"><i data-lucide="eye-off"></i>Retirer de la visite (absente de l'immeuble)</button>
    </div>
    <div class="fiche-bottom">
      <button class="btn-cta" data-action="save-fiche"><i data-lucide="check"></i>Enregistrer &amp; suivante</button>
    </div>
  </div>`;
}

function analyseVisiteHtml() {
  const pending = pendingAnalysisComponents().length;
  const label = state.analyzingVisit
    ? `Analyse ${state.analyzeProgress.done}/${state.analyzeProgress.total}…`
    : (pending ? "Lancer l'analyse IA" : 'Visite analysée');
  return `
  <div class="ai-banner">
    <div class="icon"><i data-lucide="sparkles"></i></div>
    <div>
      <div class="title">Analyse IA</div>
      <div class="body">${pending
        ? `${pending} composante${pending > 1 ? 's' : ''} documentée${pending > 1 ? 's' : ''} en attente. L'IA complète l'observation, la cause, le délai et le coût de remplacement à partir des photos.`
        : "Toutes les composantes documentées ont été analysées."}</div>
    </div>
  </div>
  <button class="btn-cta" data-action="analyze-visit" ${state.analyzingVisit || !state.online || !pending ? 'disabled' : ''}>
    <i data-lucide="${state.analyzingVisit ? 'loader-2' : 'sparkles'}" class="${state.analyzingVisit ? 'spin' : ''}"></i>${label}
  </button>`;
}

function syntheseHtml() {
  const st = computeStats();
  const missing = state.components.filter(c => !c.done);
  const missingHtml = missing.map(c => {
    const info = catInfo(c.cat);
    return `<button class="coverage-item" data-action="open-fiche" data-id="${esc(c.id)}">
      <i data-lucide="${info.icon}"></i>
      <div class="mid"><div class="n">${esc(c.name)}</div><div class="c">${esc(info.label)}</div></div>
      <span class="go">Documenter →</span>
    </button>`;
  }).join('');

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

      ${rafaleSyntheseHtml()}

      ${missing.length ? `
      <div class="coverage-card">
        <div class="coverage-hdr">
          <div class="row"><i data-lucide="alert-triangle"></i><span>Avant de quitter le site</span></div>
          <div class="body">${missing.length} composante${missing.length > 1 ? 's' : ''} non documentée${missing.length > 1 ? 's' : ''}. Vérifiez-les maintenant.</div>
        </div>
        ${missingHtml}
      </div>` : ''}

      ${analyseVisiteHtml()}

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
        <div class="report-row">
          <div class="icon" style="background:var(--orange)"><i data-lucide="calendar-check"></i></div>
          <div class="mid"><div class="t">Tableur suivi d'entretien</div><div class="s">Excel (.xlsx) · tâches par saison</div></div>
          <button class="dl" data-action="download-suivi" ${state.downloadingSuivi || !state.online ? 'disabled' : ''}><i data-lucide="${state.downloadingSuivi ? 'loader-2' : 'download'}"></i>${state.downloadingSuivi ? '…' : 'Télécharger'}</button>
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
    case 'go-dossiers': state.screen = 'dossiers'; render(); break;
    case 'go-immeuble': state.screen = 'immeuble'; render(); break;
    case 'go-reperage': ouvrirReperage(); break;
    case 'reperage-quitter': quitterReperage(); break;
    case 'reperage-ajout': { const el = document.getElementById('reperageInput'); if (el) el.click(); break; }
    case 'reperage-del': retirerCaptureReperage(t.dataset.id); break;
    case 'reperage-analyser': analyserReperage(); break;
    case 'reperage-trier': if (state.reperage) { state.reperage.tri = true; state.reperage.tout = false; window.scrollTo(0, 0); render(); } break;
    case 'reperage-tout': if (state.reperage) { state.reperage.tri = true; state.reperage.tout = true; window.scrollTo(0, 0); render(); } break;
    case 'reperage-fin-tri': if (state.reperage) { state.reperage.tri = false; render(); } break;
    case 'carte-garder': case 'carte-retirer': {
      const dessus = document.querySelector('.carte.dessus');
      if (!dessus || (state.reperage && state.reperage.decisionEnCours)) break;
      const sens = action === 'carte-garder' ? 1 : -1;
      dessus.style.transition = 'transform .25s ease-out, opacity .25s ease-out';
      dessus.style.transform = `translateX(${sens * (window.innerWidth + 80)}px) rotate(${sens * 18}deg)`;
      setTimeout(() => deciderCarte(dessus.dataset.cle, sens > 0 ? 'garder' : 'retirer'), 200);
      break;
    }
    case 'carte-annuler': annulerDerniereCarte(); break;
    case 'go-liste': state.screen = 'liste'; render(); break;
    case 'go-synth': state.screen = 'synthese'; render(); break;
    case 'go-rafale': ouvrirRafale(); break;
    case 'rafale-fermer': fermerRafale(); break;
    case 'rafale-camera': demarrerRafale(); break;
    case 'rafale-galerie': if (state.online) rafaleChamp('rafaleGalerieInput', false).click(); break;
    case 'rafale-reessayer': envoyerRafale(); break;
    case 'rafale-retirer': e.stopPropagation(); retirerAttenteRafale(t.dataset.cle); break;
    case 'rafale-suppr': e.stopPropagation(); supprimerPhotoRafale(t.dataset.id); break;
    case 'rafale-choisir': state.rafale.choix[t.dataset.id] = t.dataset.comp; render(); break;
    case 'rafale-confirmer': confirmerRafale(); break;
    case 'open-fiche': openFiche(t.dataset.id); break;
    case 'filter': state.filter = t.dataset.filter; render(); break;
    case 'desactiver': setActif(t.dataset.id, false); break;
    case 'fiche-prec': ficheVoisine(-1); break;
    case 'fiche-suiv': ficheVoisine(1); break;
    case 'toast-action': { const fn = toastAction; toastAction = null; state.toast = null; clearTimeout(toastTimer); if (fn) fn(); else render(); break; }
    case 'reactiver': setActif(t.dataset.id, true); break;
    case 'go-ajout': ouvrirAjout(); break;
    case 'ajout-reactiver': reactiverEtOuvrir(t.dataset.id); break;
    case 'ajout-catalogue': { const item = (state.catalogue || [])[Number(t.dataset.i)]; if (item) creerComposante(item); break; }
    case 'ajout-ouvrir-libre': if (state.ajout) { state.ajout.libre = true; render(); } break;
    case 'ajout-cat': if (state.ajout) { state.ajout.cat = t.dataset.val; render(); } break;
    case 'ajout-libre': if (state.ajout && state.ajout.cat) creerComposante({ name: state.ajout.q, cat: state.ajout.cat, vu: state.ajout.vu }); break;
    case 'add-photo': ouvrirCamera(); break;
    case 'add-galerie': { const g = document.getElementById('photoGalerieInput'); if (g) g.click(); break; }
    case 'analyze-visit': analyzeVisit(); break;
    case 'set-rating': onRatingClick(t.dataset.rating); break;
    case 'tache-retirer': retirerTache(t.dataset.id); break;
    case 'tache-retablir': retablirTache(t.dataset.id); break;
    case 'tache-form': state.tacheForm = { x: '', f: 'S', q: '', mois: [] }; render(); break;
    case 'tache-annuler': state.tacheForm = null; render(); break;
    case 'tache-ajouter': ajouterTache(); break;
    case 'tache-freq': if (state.tacheForm) { state.tacheForm.f = t.dataset.val; render(); } break;
    case 'tache-qui': if (state.tacheForm) { state.tacheForm.q = t.dataset.val; render(); } break;
    case 'tache-mois': if (state.tacheForm) {
      const m = Number(t.dataset.val); const l = state.tacheForm.mois;
      state.tacheForm.mois = l.includes(m) ? l.filter(x => x !== m) : l.concat([m]);
      render();
    } break;
    case 'imm-choice': onImmChoice(t.dataset.sec, t.dataset.key, t.dataset.val); break;
    case 'toggle-voice': toggleVoice(); break;
    case 'note-fallback-send': onNoteFallbackSend(); break;
    case 'save-fiche': saveFiche(); break;
    case 'download-docx': downloadReport('docx'); break;
    case 'download-xlsx': downloadReport('xlsx'); break;
    case 'download-suivi': downloadReport('suivi'); break;
    case 'generate-reports': generateReports(); break;
    case 'dismiss-error': state.error = null; render(); break;
    case 'dismiss-rejets': state.rejets = []; render(); break;
    case 'logout': logout(); break;
  }
}

function onRootInput(e) {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-role="search-input"]')) {
    state.search = t.value;
    render();
  } else if (t.matches('[data-role="note-fallback-text"]')) {
    state.noteDraft = t.value;
  } else if (t.matches('[data-role="ajout-q"]')) {
    if (state.ajout) { state.ajout.q = t.value; render(); }
  } else if (t.matches('[data-role="ajout-vu"]')) {
    if (state.ajout) state.ajout.vu = t.value;
  } else if (t.matches('[data-role="tache-texte"]')) {
    if (state.tacheForm) state.tacheForm.x = t.value;
  } else if (t.matches('[data-role="login-email"]')) {
    state.loginEmail = t.value;
  } else if (t.matches('[data-role="login-password"]')) {
    state.loginPassword = t.value;
  }
}

function onRootChange(e) {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-role="photo-file-input"]')) onPhotoFileChange(e);
  else if (t.matches('[data-role="rafale-choix"]')) { state.rafale.choix[t.dataset.id] = t.value; render(); }
  else if (t.matches('[data-role="reperage-input"]')) { const f = Array.from(t.files || []); t.value = ''; ajouterCapturesReperage(f); }
}

function onRootFocusout(e) {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-role="comp-text"]') || t.matches('[data-role="comp-textarea"]')) {
    const v = t.value.trim();
    saveCompField(t.dataset.field, v === '' ? null : v);
    return;
  }
  if (t.matches('[data-role="imm-text"]')) { onImmTextBlur(t.dataset.sec, t.dataset.key, e); return; }
  if (t.matches('[data-role="dossier-number"]')) { onDossierNumberBlur(t.dataset.field, e); return; }
}
// Un rendu reporté pendant la saisie a lieu à la sortie du champ.
root.addEventListener('focusout', () => {
  if (!renduDiffere) return;
  setTimeout(() => { if (renduDiffere) { renduDiffere = false; renderSiPossible(); } }, 60);
});

function onRootSubmit(e) {
  if (e.target && e.target.id === 'loginForm') {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    doLogin(email, password);
  }
}

/* ============================================================
   Glisser (swipe) : lignes de la liste, fiche, cartes du repérage
   ------------------------------------------------------------
   Un seul moteur à base de Pointer Events. Le geste ne démarre que s'il
   est franchement horizontal : un défilement vertical reste au navigateur
   (touch-action: pan-y). Un geste glissé n'est jamais pris pour un clic.
   ============================================================ */

const glisse = { zone: null, type: null, els: [], x0: 0, y0: 0, t0: 0, dx: 0, parti: false, pointeur: null, seuilPasse: false, bloqueClic: false };

const SEUIL_DEMARRAGE = 12;
const ZONES_SANS_GLISSER = 'input, textarea, select, [contenteditable], .photo-strip, .chip-row, .quick-chips, details, .imm-input';

function largeurGlisse() { return glisse.zone ? glisse.zone.getBoundingClientRect().width || window.innerWidth : window.innerWidth; }
function seuilGlisse() { return Math.min(140, Math.max(80, largeurGlisse() * 0.3)); }

// Sens permis par type : -1 gauche, 1 droite.
const SENS_GLISSE = { retirer: [-1], reactiver: [1], fiche: [-1, 1], carte: [-1, 1] };

function onGlisseDown(e) {
  if (e.button != null && e.button !== 0) return;
  if (glisse.pointeur != null) return;
  const zone = e.target.closest && e.target.closest('[data-swipe]');
  if (!zone || !root.contains(zone)) return;
  if (e.target.closest(ZONES_SANS_GLISSER)) return;
  const type = zone.dataset.swipe;
  if (type === 'fiche' && (state.ficheLoading || !state.activeComponent)) return;
  let els;
  if (type === 'fiche') els = Array.from(zone.querySelectorAll(':scope > .hdr, :scope > .fiche-body'));
  else if (type === 'carte') els = [zone];
  else els = [zone.querySelector('.comp-row')].filter(Boolean);
  if (!els.length) return;
  Object.assign(glisse, { zone, type, els, x0: e.clientX, y0: e.clientY, t0: Date.now(), dx: 0, parti: false, pointeur: e.pointerId, seuilPasse: false });
}

function poserGlisse(dx, transition) {
  const t = glisse.type;
  const rot = t === 'carte' ? dx / 18 : 0;
  for (const el of glisse.els) {
    el.style.transition = transition || 'none';
    el.style.transform = dx ? `translateX(${dx}px)${rot ? ` rotate(${rot}deg)` : ''}` : '';
    if (t === 'fiche') el.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / (largeurGlisse() * 1.2)));
  }
  const p = Math.min(1, Math.abs(dx) / seuilGlisse());
  if (t === 'retirer' || t === 'reactiver') {
    const fond = glisse.zone.querySelector('.swipe-fond');
    if (fond) { fond.style.opacity = String(Math.min(1, p * 1.2)); fond.classList.toggle('pret', p >= 1); }
  } else if (t === 'carte') {
    const g = glisse.zone.querySelector('.tampon.garder'), r = glisse.zone.querySelector('.tampon.retirer');
    if (g) g.style.opacity = dx > 0 ? String(p) : '0';
    if (r) r.style.opacity = dx < 0 ? String(p) : '0';
  }
}

function onGlisseMove(e) {
  if (glisse.pointeur !== e.pointerId || !glisse.zone) return;
  const dx = e.clientX - glisse.x0, dy = e.clientY - glisse.y0;
  if (!glisse.parti) {
    if (Math.abs(dy) > SEUIL_DEMARRAGE && Math.abs(dy) > Math.abs(dx)) { finGlisse(); return; }
    if (Math.abs(dx) < SEUIL_DEMARRAGE || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    glisse.parti = true;
    glisse.zone.classList.add('en-glisse');
    // Le champ en cours de saisie s'enregistre avant que la fiche ne parte.
    if (glisse.type === 'fiche' && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    try { glisse.zone.setPointerCapture(e.pointerId); } catch (err) { /* pas grave */ }
  }
  if (e.cancelable) e.preventDefault();
  const sens = SENS_GLISSE[glisse.type] || [];
  let d = dx;
  // Dans un sens non permis, on résiste (élastique) au lieu de suivre le doigt.
  if (!sens.includes(Math.sign(d))) d = d / 5;
  glisse.dx = d;
  const passe = Math.abs(d) >= seuilGlisse() && sens.includes(Math.sign(d));
  if (passe && !glisse.seuilPasse && navigator.vibrate) { try { navigator.vibrate(12); } catch (err) { /* non supporté */ } }
  glisse.seuilPasse = passe;
  poserGlisse(d);
}

function onGlisseUp(e) {
  if (glisse.pointeur !== e.pointerId) return;
  if (!glisse.parti) { finGlisse(); return; }
  glisse.bloqueClic = true;
  setTimeout(() => { glisse.bloqueClic = false; }, 350);
  const d = glisse.dx;
  const sensD = Math.sign(d);
  const vitesse = Math.abs(d) / Math.max(1, Date.now() - glisse.t0);
  const permis = (SENS_GLISSE[glisse.type] || []).includes(sensD);
  const valide = permis && e.type !== 'pointercancel' && (Math.abs(d) >= seuilGlisse() || (vitesse > 0.6 && Math.abs(d) > 50));
  const { type, zone } = glisse;
  const auBout = valide && type === 'fiche' && !voisineFiche(-sensD);
  if (!valide || auBout) {
    if (auBout) showToast(sensD < 0 ? 'Dernière composante de la liste' : 'Première composante de la liste');
    poserGlisse(0, 'transform .22s ease, opacity .22s ease');
    finGlisse();
    return;
  }
  const sortie = sensD * (largeurGlisse() + 80);
  poserGlisse(sortie, 'transform .2s ease-out, opacity .2s ease-out');
  finGlisse();
  setTimeout(() => validerGlisse(type, zone, sensD), 190);
}

function finGlisse() {
  if (glisse.zone) glisse.zone.classList.remove('en-glisse');
  Object.assign(glisse, { zone: null, type: null, els: [], pointeur: null, parti: false, dx: 0, seuilPasse: false });
}

function validerGlisse(type, zone, sens) {
  const id = zone.dataset.id;
  if (type === 'retirer') {
    zone.style.height = zone.offsetHeight + 'px';
    requestAnimationFrame(() => { zone.classList.add('replie'); zone.style.height = '0px'; });
    setTimeout(() => setActif(id, false), 180);
  } else if (type === 'reactiver') {
    setActif(id, true);
  } else if (type === 'fiche') {
    // Comme une pile de cartes : vers la gauche, la suivante ; vers la droite, la précédente.
    if (!ficheVoisine(-sens)) render();
  } else if (type === 'carte') {
    deciderCarte(zone.dataset.cle, sens > 0 ? 'garder' : 'retirer');
  }
}

root.addEventListener('pointerdown', onGlisseDown);
window.addEventListener('pointermove', onGlisseMove, { passive: false });
window.addEventListener('pointerup', onGlisseUp);
window.addEventListener('pointercancel', onGlisseUp);
// Le clic qui suit un glissement n'ouvre rien.
root.addEventListener('click', (e) => {
  if (!glisse.bloqueClic) return;
  glisse.bloqueClic = false;
  e.stopPropagation();
  e.preventDefault();
}, true);

root.addEventListener('click', onRootClick);
root.addEventListener('input', onRootInput);
root.addEventListener('change', onRootChange);
root.addEventListener('focusout', onRootFocusout);
root.addEventListener('submit', onRootSubmit);

window.addEventListener('online', () => {
  state.online = true;
  state.reseauInstable = false;
  renderSiPossible();
  synchroniser();
  if (state.dossier && !(state.prepa && state.prepa.etat === 'pret')) preparerHorsLigne(state.dossier.id);
});
window.addEventListener('offline', () => {
  state.online = false;
  state.toast = "Hors connexion : vos modifications sont gardées sur l'appareil.";
  renderSiPossible();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; renderSiPossible(); }, 3200);
});
// Filet de sécurité : l'événement « online » ne vient pas toujours (réseau
// revenu sans changement d'interface, connexion instable qui se rétablit).
setInterval(() => { if (state.online && state.envois.length) synchroniser(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) synchroniser(); });

boot();
