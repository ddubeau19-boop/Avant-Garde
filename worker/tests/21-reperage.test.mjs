// Repérage Google Maps avant la visite : captures, pré-tri de l'IA, tri de
// l'ingénieur carte par carte. Sans clé API, l'analyse est refusée (503) ;
// le tri, lui, fonctionne et décide de ce qui reste dans la visite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, jeton, IDS } from './outils.mjs';

const ingA = jeton(IDS.ingA), ingB = jeton(IDS.ingB);
const JPEG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');

async function nouveauDossier() {
  const r = await api('/api/dossiers', { methode: 'POST', session: ingA, corps: { dossier_no: `T-REP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: 'Repérage', units: 12, address: '1 rue Test', city: 'Québec' } });
  assert.equal(r.statut, 201);
  return r.json.id;
}

function deposer(dossierId, session, nom = 'streetview.jpg', type = 'image/jpeg', octets = JPEG) {
  const f = new FormData();
  f.append('file', new Blob([octets], { type }), nom);
  return api(`/api/dossiers/${dossierId}/reperage/photos`, { methode: 'POST', session, formulaire: f });
}

test('les captures se déposent, se relisent et se retirent', async () => {
  const id = await nouveauDossier();
  const vide = await api(`/api/dossiers/${id}/reperage`, { session: ingA });
  assert.equal(vide.statut, 200);
  assert.deepEqual(vide.json.photos, []);
  assert.equal(vide.json.analyse, null);
  assert.ok(vide.json.max_photos >= 1);

  const r = await deposer(id, ingA);
  assert.equal(r.statut, 201);
  assert.match(r.json.id, /^rep_/);
  assert.equal(r.json.nom_fichier, 'streetview.jpg');
  const fichier = await api(`/api/dossiers/${id}/reperage/photos/${r.json.id}/fichier`, { session: ingA, brut: true });
  assert.equal(fichier.status, 200);
  assert.deepEqual(Buffer.from(await fichier.arrayBuffer()), JPEG);
  assert.equal((await api(`/api/dossiers/${id}/reperage`, { session: ingA })).json.photos.length, 1);

  assert.equal((await api(`/api/dossiers/${id}/reperage/photos/${r.json.id}`, { methode: 'DELETE', session: ingA })).statut, 200);
  assert.equal((await api(`/api/dossiers/${id}/reperage`, { session: ingA })).json.photos.length, 0);
  assert.equal((await api(`/api/dossiers/${id}/reperage/photos/${r.json.id}/fichier`, { session: ingA, brut: true })).status, 404);
});

test('seules les images sont acceptées, en nombre limité', async () => {
  const id = await nouveauDossier();
  assert.equal((await deposer(id, ingA, 'plan.pdf', 'application/pdf', Buffer.from('%PDF-1.4'))).statut, 400);
  const max = (await api(`/api/dossiers/${id}/reperage`, { session: ingA })).json.max_photos;
  for (let i = 0; i < max; i++) assert.equal((await deposer(id, ingA, `c${i}.jpg`)).statut, 201);
  assert.equal((await deposer(id, ingA, 'de-trop.jpg')).statut, 400);
});

test("une autre firme ne voit ni ne trie rien", async () => {
  const id = await nouveauDossier();
  const p = (await deposer(id, ingA)).json;
  const [c1] = (await api(`/api/dossiers/${id}/components`, { session: ingA })).json;
  assert.equal((await api(`/api/dossiers/${id}/reperage`, { session: ingB })).statut, 404);
  assert.equal((await deposer(id, ingB)).statut, 404);
  assert.equal((await api(`/api/dossiers/${id}/reperage/photos/${p.id}/fichier`, { session: ingB, brut: true })).status, 404);
  assert.equal((await api(`/api/dossiers/${id}/reperage/photos/${p.id}`, { methode: 'DELETE', session: ingB })).statut, 404);
  assert.equal((await api(`/api/dossiers/${id}/reperage/analyser`, { methode: 'POST', session: ingB })).statut, 404);
  assert.equal((await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingB, corps: { cle: c1.id, decision: 'retirer' } })).statut, 404);
  assert.equal((await api(`/api/components/${c1.id}`, { session: ingA })).json.actif, 1, 'rien changé');
});

test("le pré-tri se fait avec ou sans capture, mais demande l'IA", async () => {
  const id = await nouveauDossier();
  const sans = await api(`/api/dossiers/${id}/reperage/analyser`, { methode: 'POST', session: ingA });
  assert.equal(sans.statut, 503, 'sans capture, le profil du syndicat suffit : seule la clé API manque');
  await deposer(id, ingA);
  const r = await api(`/api/dossiers/${id}/reperage/analyser`, { methode: 'POST', session: ingA });
  assert.equal(r.statut, 503, 'sans clé API, refus explicite plutôt qu’un faux pré-tri');
  assert.ok(r.json.error);
});

test('le tri retire, garde et s’annule en revenant à l’état de départ', async () => {
  const id = await nouveauDossier();
  const liste = (await api(`/api/dossiers/${id}/components`, { session: ingA })).json;
  const active = liste.find((c) => c.actif === 1);
  const inactive = liste.find((c) => c.actif === 0);

  let r = await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: active.id, decision: 'retirer' } });
  assert.equal(r.statut, 200);
  assert.equal(r.json.composante.actif, 0);
  assert.equal(r.json.decisions[active.id].decision, 'retirer');
  assert.equal((await api(`/api/components/${active.id}`, { session: ingA })).json.actif, 0);
  const journal = (await api(`/api/dossiers/${id}/journal`, { session: ingA })).json;
  assert.ok(JSON.stringify(journal).includes(active.id), 'le retrait est consigné au journal');

  // Annuler : la composante revient comme elle était avant le tri.
  r = await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: active.id, decision: null } });
  assert.equal(r.statut, 200);
  assert.equal(r.json.decisions[active.id], undefined);
  assert.equal((await api(`/api/components/${active.id}`, { session: ingA })).json.actif, 1);

  if (inactive) {
    r = await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: inactive.id, decision: 'garder' } });
    assert.equal(r.json.composante.actif, 1, 'garder une composante désactivée la réactive');
    r = await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: inactive.id, decision: null } });
    assert.equal((await api(`/api/components/${inactive.id}`, { session: ingA })).json.actif, 0);
  }

  const etat = (await api(`/api/dossiers/${id}/reperage`, { session: ingA })).json;
  assert.deepEqual(etat.analyse.decisions, {});
});

test('le tri refuse une décision inconnue ou une composante d’un autre dossier', async () => {
  const id = await nouveauDossier();
  const autre = await nouveauDossier();
  const [c] = (await api(`/api/dossiers/${autre}/components`, { session: ingA })).json;
  assert.equal((await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: c.id, decision: 'retirer' } })).statut, 404);
  const [d] = (await api(`/api/dossiers/${id}/components`, { session: ingA })).json;
  assert.equal((await api(`/api/dossiers/${id}/reperage/decision`, { methode: 'POST', session: ingA, corps: { cle: d.id, decision: 'peut-etre' } })).statut, 400);
});
