/* Pocket Budget: savings goals with interest (APY). Pure functions, tested in tests/goals.test.js.
 *
 * goal: {id, name, emoji, target, date, apy, kind: 'savings'|'invest', entries:[{id, date, amount, type}]}
 *   apy   yearly rate in percent (4.1 = 4.1% APY). For 'invest' it is the expected yearly growth: an estimate only.
 *   type  'deposit' adds, 'withdraw' takes out, 'set' = "Match my balance": the balance becomes exactly `amount` that day.
 * Interest compounds daily at the APY's daily equivalent, (1 + APY)^(1/365) - 1, so a full year of compounding equals the APY.
 */
(function (root) {
  'use strict';
  const MS = 864e5;
  const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS : null; };
  const grow = (bal, apy, days) => (apy && days > 0 && bal > 0) ? bal * Math.pow(1 + apy / 100, days / 365) : bal;
  const r2 = n => Math.round(n * 100) / 100;

  /** Older saves stored only `saved`: turn it into one starting deposit. */
  function upgradeGoal(g, today) {
    if (Array.isArray(g.entries)) return g;
    const amt = +g.saved || 0;
    return { ...g, apy: g.apy || 0, kind: g.kind || 'savings', entries: amt ? [{ id: 'start', date: g.started || today, amount: amt, type: 'deposit' }] : [] };
  }

  /** Balance on `asOf`, with how much of it is interest (since the last "Match my balance"). */
  function status(g, asOf) {
    const evs = (g.entries || []).filter(e => day(e.date) != null && day(e.date) <= day(asOf)).slice().sort((a, b) => day(a.date) - day(b.date));
    let bal = 0, principal = 0, last = null, matched = null;
    for (const e of evs) {
      const d = day(e.date);
      if (last != null) bal = grow(bal, g.apy, d - last);
      last = d;
      if (e.type === 'set') { bal = +e.amount || 0; principal = bal; matched = e.date; }
      else if (e.type === 'withdraw') { bal -= +e.amount || 0; principal -= +e.amount || 0; }
      else { bal += +e.amount || 0; principal += +e.amount || 0; }
    }
    if (last != null) bal = grow(bal, g.apy, day(asOf) - last);
    return { balance: r2(bal), interest: r2(bal - principal), principal: r2(principal), matched };
  }

  /** What to add each month to reach the target by the goal date, counting the interest the balance will earn. */
  function monthlyNeeded(g, asOf) {
    const st = status(g, asOf), need = (+g.target || 0) - st.balance;
    if (need <= 0) return { reached: true, perMonth: 0, months: 0 };
    if (!g.date || day(g.date) == null || day(g.date) <= day(asOf)) return { reached: false, perMonth: null, months: 0, left: r2(need) };
    const a = new Date(day(asOf) * MS), b = new Date(day(g.date) * MS);
    const n = Math.max(1, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth());
    const r = g.apy ? Math.pow(1 + g.apy / 100, 1 / 12) - 1 : 0;           // monthly equivalent of the APY
    const fvNow = st.balance * Math.pow(1 + r, n);
    const p = r ? (g.target - fvNow) * r / (Math.pow(1 + r, n) - 1) : (g.target - st.balance) / n;
    return { reached: false, perMonth: Math.max(0, r2(p)), months: n, left: r2(need) };
  }

  const api = { status, monthlyNeeded, upgradeGoal, grow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PBGoals = api;
})(typeof window !== 'undefined' ? window : globalThis);
