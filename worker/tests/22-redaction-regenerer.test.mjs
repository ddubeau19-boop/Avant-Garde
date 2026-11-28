// Rédaction au bureau : « Régénérer » est accepté par le serveur, et l'année
// de remplacement déduite de la construction d'un immeuble ancien ne tombe
// jamais dans le passé (1820 + 25 imprimait « 1845 » au tableau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, jeton, IDS } from './outils.mjs';

const ingA = jeton(IDS.ingA);

test('immeuble de 1820 sans année de remplacement : échéance ramenée à l’an prochain', async () => {
  const id = (await api('/api/dossiers', { methode: 'POST', session: ingA, corps: { dossier_no: `T-RG-${Date.now()}`, name: 'Panet ancien', units: 4, built_year: 1820 } })).json.id;
  const comps = (await api(`/api/dossiers/${id}/components`, { session: ingA })).json.filter((c) => c.actif !== 0);
  const c = comps[0];
  await api(`/api/components/${c.id}`, { methode: 'PATCH', session: ingA, corps: { install_year: null, useful_life_years: 25, replacement_cost: 5000, rating: 1, done: 1 } });

  const r = await api(`/api/components/${c.id}/redaction`, { methode: 'POST', session: ingA, corps: { regenerer: true } });
  assert.equal(r.statut, 200);
  assert.ok(Array.isArray(r.json.alertes), 'la réponse porte la liste des alertes photos');
  const duree = r.json.sections.find((s) => s.cle === 'duree_vie');
  const annee = Number(duree.tableau.lignes[0][1]);
  const premiere = new Date().getFullYear() + 1;
  if (duree.tableau.entetes[0] === 'Durée de vie') {
    assert.equal(annee, premiere, `année au tableau : ${annee}`);
    assert.match(duree.texte, /durée de vie comptée depuis la construction/);
  } else {
    assert.ok(annee >= premiere, `allocation : ${annee}`);
  }
});
