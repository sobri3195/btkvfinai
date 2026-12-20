import { useMemo } from 'react';
import { useStore } from './store.jsx';
import { predictCost, expectedReimbursement } from './models.js';
import { checkClaim } from './claims.js';

/** Pure derivation of per-episode predictions and per-claim checks. */
export function derive(data) {
  const ep = {};
  for (const e of data.episodes) {
    const pre = predictCost(e.patient, { phase: 'preop', rates: data.rates });
    const post = e.intra ? predictCost(e.patient, { phase: 'postop', intra: e.intra, rates: data.rates }) : null;
    const discharged = e.status === 'discharged';
    const cost = discharged ? e.outcome.actualCost : (post || pre).total;
    const reimbursement = expectedReimbursement(e, cost, data.tariffs);
    ep[e.id] = { pre, post, cost, costIsActual: discharged, reimbursement, gap: reimbursement - cost };
  }
  const claim = {};
  for (const c of data.claims) {
    const e = data.episodes.find((x) => x.id === c.episodeId);
    if (!e) continue;
    claim[c.id] = checkClaim(c, e, data.claims, { predictedLos: ep[e.id].pre.res.losDays, cost: ep[e.id].cost, reimbursement: ep[e.id].reimbursement });
  }
  return { ep, claim };
}

export function useDerived() {
  const { data } = useStore();
  return useMemo(() => derive(data), [data]);
}
