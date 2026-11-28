// Commentaire de l'ingénieur sur une section du texte (écrit ou dicté) :
// l'IA réécrit la section. La route valide sa demande et reste cloisonnée
// par entreprise ; sans clé d'IA (tests locaux), elle le dit clairement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, jeton, IDS } from './outils.mjs';

const ingA = jeton(IDS.ingA), ingB = jeton(IDS.ingB);

test('réviser une section avec un commentaire', async () => {
  const r = await api('/api/dossiers', { methode: 'POST', session: ingA, corps: { dossier_no: `T-COM-${Date.now()}`, name: 'Commentaires', units: 6 } });
  const [comp] = (await api(`/api/dossiers/${r.json.id}/components`, { session: ingA })).json.filter((c) => c.actif !== 0);
  const url = `/api/components/${comp.id}/redaction/reviser`;
  const ok = { cle: 'etat', texte: 'Le revêtement est en bon état.', commentaire: 'Ajouter que le gazon est clairsemé côté nord.' };

  assert.equal((await api(url, { methode: 'POST', session: ingA, corps: { ...ok, commentaire: '  ' } })).statut, 400, 'commentaire requis');
  assert.equal((await api(url, { methode: 'POST', session: ingA, corps: { ...ok, cle: 'inconnue' } })).statut, 400, 'section inconnue');
  assert.equal((await api(url, { methode: 'POST', session: ingB, corps: ok })).statut, 404, 'composante d\'une autre firme');
  const rep = await api(url, { methode: 'POST', session: ingA, corps: ok });
  assert.ok([200, 503].includes(rep.statut), `statut ${rep.statut}`);
  if (rep.statut === 503) assert.match(rep.json.error, /IA/);
  else assert.ok(rep.json.texte.length >= 20);
});
