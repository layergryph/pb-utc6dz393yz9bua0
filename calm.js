/* Pocket Budget: calm-money helpers (2026-11-29, from the ADHD-friendly research). Pure functions, no DOM.
 * Works on top of engine.js's monthView (`v`); the spreadsheet maths itself is never changed here.
 *   today(v, today)            today's share of what's left, and what's left of it after today's spending
 *   afford(v, amount, today)   what a purchase would do to this month and to each day ahead
 *   toSort(v)                  the things that need a look, worded kindly (no alarm wording)
 *   needsFreshStart(state, today, gapDays)   true after a gap in logging (offer "start fresh", never count missed days)
 *   wishes(list, nowMs)        the 24-hour "thinking about it" list: waiting / ready to decide / let go total
 *   dueSoon(v, today, days)    unpaid bills due from today through today + days (not past due: those are in toSort)
 *   billsSig(bills)            a fingerprint of the bill list, to notice when calendar reminders are out of date
 */
(function (root) {
  'use strict';
  const r2 = n => Math.round(n * 100) / 100;
  const DAY = 864e5;
  const serial = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; };

  // Left to spend = left in budget - bills still due (as the hero shows). It already has today's spending taken off,
  // so today's share at the start of the day = (left to spend + spent today) / days left including today.
  function today(v, t) {
    const leftToSpend = v.left - v.unpaidDue;
    const spentToday = r2(v.entries.filter(e => e.type === 'Spend' && e.date === t && e.under !== 'Bills').reduce((a, e) => a + e.amount, 0));
    if (v.safePerDay === null || !(v.daysLeft > 0)) return { closed: true, share: 0, spentToday, leftToday: 0, leftToSpend };
    const share = Math.max(0, r2((leftToSpend + spentToday) / v.daysLeft));
    return { closed: false, share, spentToday, leftToday: r2(share - spentToday), leftToSpend, daysLeft: v.daysLeft };
  }

  function afford(v, amount, t) {
    const a = Math.abs(+amount || 0), d = today(v, t), after = r2(d.leftToSpend - a);
    const daysAfter = d.closed ? 0 : d.daysLeft;                     // the purchase is today, so today still counts
    const perDayAfter = daysAfter > 0 ? Math.max(0, r2(after / daysAfter)) : 0;
    const verdict = after < 0 ? 'short' : (!d.closed && a > d.leftToday) ? 'stretch' : 'fits';
    return { amount: a, leftAfter: after, perDayBefore: d.closed ? 0 : r2(d.leftToSpend / Math.max(1, d.daysLeft)), perDayAfter, leftToday: d.leftToday, verdict, daysLeft: d.daysLeft || 0 };
  }

  function toSort(v) {
    const items = [];
    v.bills.filter(b => String(b.status).startsWith('⚠')).forEach(b => items.push({ kind: 'bill', id: b.id, name: b.name, amount: b.amountDue, due: b.due }));
    v.categories.filter(c => c.left < 0).forEach(c => items.push({ kind: 'over', name: c.name, amount: r2(-c.left) }));
    const fix = v.entries.filter(e => e.needsFix).length;
    if (fix) items.push({ kind: 'fix', n: fix });
    let text = '';
    if (items.length === 1) {
      const x = items[0];
      text = x.kind === 'bill' ? `${x.name} to check off` : x.kind === 'over' ? `${x.name} went past its plan` : `${x.n} ${x.n === 1 ? 'entry needs' : 'entries need'} a category`;
    } else if (items.length) text = `${items.length} things to sort`;
    return { items, text };
  }

  function needsFreshStart(state, t, gapDays) {
    const gap = gapDays || 4, s = state.settings || {};
    if (!state.log || !state.log.length) return false;
    const last = state.log.reduce((m, e) => (e.date && e.date > m ? e.date : m), '');
    const since = [last, s.freshAt || '', s.freshSnooze || ''].sort().pop();   // ISO dates sort as text
    const a = serial(since), b = serial(t);
    return a !== null && b !== null && b - a >= gap;
  }

  // wishes: [{ id, what, amount, at (ms), done: undefined | 'bought' | 'letgo', doneAt }]
  function wishes(list, now) {
    const open = (list || []).filter(w => !w.done);
    return {
      waiting: open.filter(w => now - w.at < DAY).map(w => ({ ...w, readyAt: w.at + DAY })),
      ready: open.filter(w => now - w.at >= DAY),
      letGoTotal: r2((list || []).filter(w => w.done === 'letgo').reduce((a, w) => a + (+w.amount || 0), 0)),
    };
  }

  function dueSoon(v, t, days) {
    const a = serial(t), n = days == null ? 3 : days;
    return v.bills.filter(b => !String(b.status).startsWith('✓') && !String(b.status).startsWith('⚠') && b.due && serial(b.due) >= a && serial(b.due) - a <= n)
      .sort((x, y) => x.due.localeCompare(y.due));
  }
  const billsSig = bills => JSON.stringify((bills || []).map(b => [b.id, b.name, +b.amount || 0, b.firstDue, b.freq]).sort());

  const api = { today, afford, toSort, needsFreshStart, wishes, dueSoon, billsSig };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PBCalm = api;
})(typeof window !== 'undefined' ? window : globalThis);
