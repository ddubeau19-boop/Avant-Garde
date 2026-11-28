// Visite par zone (venue de la branche great-dirac) : zones corrigées à la
// main sur la fiche, numéro d'unité dans l'étiquette des photos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, jeton, IDS } from './outils.mjs';

const ingA = jeton(IDS.ingA);
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

async function composante() {
  const d = await api('/api/dossiers', { methode: 'POST', session: ingA, corps: { dossier_no: `T-ZN-${Date.now()}`, name: 'Zones', units: 4 } });
  assert.equal(d.statut, 201);
  const c = await api(`/api/dossiers/${d.json.id}/components`, { methode: 'POST', session: ingA, corps: { name: 'Fenêtres', cat: 'enveloppe' } });
  assert.equal(c.statut, 201);
  return c.json.id;
}

function photo(id, unite) {
  const f = new FormData();
  f.append('file', new File([PNG], 'p.png', { type: 'image/png' }));
  if (unite !== undefined) f.append('unite', unite);
  return api(`/api/components/${id}/photos`, { methode: 'POST', session: ingA, formulaire: f });
}

test('les zones saisies sur la fiche sont enregistrées', async () => {
  const id = await composante();
  const zones = JSON.stringify(['exterieur', 'unite']);
  const r = await api(`/api/components/${id}`, { methode: 'PATCH', session: ingA, corps: { zones } });
  assert.equal(r.statut, 200);
  assert.equal(r.json.zones, zones);
  assert.equal((await api(`/api/components/${id}`, { session: ingA })).json.zones, zones);
});

test("une photo prise dans une unité porte son numéro, nettoyé", async () => {
  const id = await composante();
  const a = await photo(id, '304');
  assert.equal(a.statut, 201);
  assert.match(a.json.tag, / · Unité 304$/);
  const b = await photo(id, '<b>12</b>');
  assert.match(b.json.tag, / · Unité b12b$/);
  const c = await photo(id);
  assert.doesNotMatch(c.json.tag, /Unité/);
});
