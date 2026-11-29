/* Pocket Budget app: calculation engine.
 * A line-for-line port of the Pocket Budget & Bill Tracker workbook's formulas (build_pocket_budget.py), so the app and the
 * spreadsheet always agree. Pure functions, no DOM: runs in the browser and in Node (tests/engine.test.js).
 *
 * Data (dates are 'YYYY-MM-DD' strings, amounts are numbers):
 *   categories: [{id, name, type: 'Spend'|'Income', budget}]
 *   bills:      [{id, name, amount, firstDue, freq}]   freq: one of FREQS
 *   log:        [{id, date, what, category, amount}]   category blank when `what` is a bill's name
 */
(function (root) {
  'use strict';
  const FREQS = ['Monthly', 'Every 2 months', 'Quarterly', 'Twice a year', 'Yearly'];
  const FREQ_MONTHS = { 'Monthly': 1, 'Every 2 months': 2, 'Quarterly': 3, 'Twice a year': 6, 'Yearly': 12 };

  // ---- dates (plain calendar dates, no time zones) ----
  const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null;
    const d = { y: +m[1], m: +m[2], d: +m[3] }; return d.m >= 1 && d.m <= 12 && d.d >= 1 && d.d <= daysIn(d.y, d.m) ? d : null; };
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const serial = d => Date.UTC(d.y, d.m - 1, d.d) / 864e5;                 // whole days, for differences
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const monthStart = s => { const d = parse(s); return d ? iso(d.y, d.m, 1) : null; };
  const lc = s => String(s == null ? '' : s).toLowerCase();               // Excel's COUNTIF/SUMIFS ignore case
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);         // Excel N()
  const has = v => typeof v === 'number' && isFinite(v);

  /** Everything the This Month tab shows, for the month containing `month` ('YYYY-MM-DD'), seen on `today`. */
  function monthView(state, month, today) {
    const sel = parse(monthStart(month) || monthStart(today)), now = parse(today);
    const selS = serial(sel), eom = { y: sel.y, m: sel.m, d: daysIn(sel.y, sel.m) }, eomS = serial(eom), nowS = serial(now);
    const inMonth = d => { const p = parse(d); if (!p) return false; const s = serial(p); return s >= selS && s <= eomS; };

    const cats = state.categories.filter(c => c.name);
    const billNames = new Set(state.bills.filter(b => b.name).map(b => lc(b.name)));
    const catByName = new Map(cats.map(c => [lc(c.name), c]));

    // Spend Log F (counts under) and G (Spend/Income) for every entry
    const entries = state.log.filter(e => has(e.amount)).map(e => {
      let under = '';
      if (parse(e.date)) {
        if (e.what && billNames.has(lc(e.what))) under = 'Bills';
        else if (e.category && (lc(e.category) === 'bills' || catByName.has(lc(e.category)))) under = lc(e.category) === 'bills' ? 'Bills' : catByName.get(lc(e.category)).name;
      }
      const type = under && under !== 'Bills' && catByName.get(lc(under)).type === 'Income' ? 'Income' : 'Spend';
      return { ...e, under, type, needsFix: under === '' };
    });
    const inSel = entries.filter(e => inMonth(e.date));
    const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);
    const income = sum(inSel.filter(e => e.type === 'Income'), e => e.amount);
    const spent = sum(inSel.filter(e => e.type === 'Spend'), e => e.amount);

    // Bills F..K for the selected month
    const bills = state.bills.filter(b => b.name).map((b, i) => {
      const first = parse(b.firstDue), every = FREQ_MONTHS[b.freq];
      let due = null;
      if (first && every) {
        const diff = (sel.y - first.y) * 12 + sel.m - first.m;
        if ((((diff % every) + every) % every) === 0) due = iso(sel.y, sel.m, Math.min(first.d, eom.d));   // Excel MOD keeps the divisor's sign
      }
      const amountDue = due ? num(b.amount) : 0;
      const logged = sum(inSel.filter(e => lc(e.what) === lc(b.name)), e => e.amount);
      let status = '';
      if (due) {
        const dS = serial(parse(due));
        status = logged > 0 ? '✓ Paid' : dS < nowS ? '⚠ Overdue' : dS === nowS ? 'Due today'
          : `Due in ${dS - nowS} ${dS - nowS === 1 ? 'day' : 'days'}`;
      }
      return { id: b.id, name: b.name, amount: num(b.amount), due, amountDue, logged, status, order: due ? parse(due).d + (i + 5) / 1000 : null };
    });
    const dueBills = bills.filter(b => b.due).sort((a, b) => a.order - b.order);
    const billsBudget = sum(bills, b => b.amountDue);                       // Categories!D5 (the Bills row)
    const billsPaidTotal = sum(bills.filter(b => b.amountDue > 0 && b.logged > 0), b => b.amountDue);
    const billsToGo = bills.filter(b => b.amountDue > 0 && b.logged === 0).length;
    const unpaidDue = sum(bills.filter(b => b.amountDue > 0 && b.logged <= 0), b => b.amountDue);   // I3

    // budget, left, safe to spend
    const budget = billsBudget + sum(cats.filter(c => c.type !== 'Income'), c => num(c.budget));
    const left = budget - spent;
    const daysLeft = eomS - Math.max(nowS, selS) + 1;
    const safePerDay = eomS < nowS ? null : (left - unpaidDue <= 0 ? 0 : (left - unpaidDue) / daysLeft);

    // spending by category: Bills first, then each spending category, then "Not sorted yet"
    const rows = [{ name: 'Bills', budget: billsBudget, spent: sum(inSel.filter(e => e.under === 'Bills'), e => e.amount) }];
    for (const c of cats.filter(c => c.type !== 'Income'))
      rows.push({ name: c.name, budget: num(c.budget), spent: sum(inSel.filter(e => e.under === c.name), e => e.amount) });
    rows.forEach(r => { r.left = r.budget - r.spent; r.level = r.left < 0 ? 'over' : (r.budget > 0 && r.spent >= 0.9 * r.budget ? 'amber' : 'ok'); });
    const notSorted = Math.round((spent - sum(rows, r => r.spent)) * 100) / 100;
    const total = { budget: sum(rows, r => r.budget), spent: sum(rows, r => r.spent) + notSorted }; total.left = total.budget - total.spent;

    // the banner
    const overN = rows.filter(r => r.left < 0).length;
    const overdueN = bills.filter(b => b.status.startsWith('⚠')).length;
    const needN = entries.filter(e => e.needsFix).length;                  // across the whole log, like the sheet
    const fresh = budget === 0 && sum(state.log, e => num(e.amount)) === 0 && sum(state.bills, b => num(b.amount)) === 0;
    const issues = [];
    if (overN) issues.push(`${overN} ${overN === 1 ? 'category' : 'categories'} over budget`);
    if (overdueN) issues.push(`${overdueN} ${overdueN === 1 ? 'bill' : 'bills'} overdue`);
    if (needN) issues.push(`${needN} ${needN === 1 ? 'entry needs' : 'entries need'} a category or date`);
    const banner = fresh ? { kind: 'start', text: 'Start with Categories: give each one a monthly budget, then add your bills.' }
      : issues.length ? { kind: 'warn', text: issues.join(' · ') } : { kind: 'ok', text: `On track: ${left} left in this month's budget`, left };

    return { month: iso(sel.y, sel.m, 1), income, spent, budget, left, unpaidDue, daysLeft, safePerDay,
      bills: dueBills, billsSummary: { due: billsBudget, paid: billsPaidTotal, toGo: billsToGo },
      categories: rows, notSorted, total, banner, entries };
  }

  const api = { FREQS, FREQ_MONTHS, monthView, parse, iso, monthStart, daysIn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PBEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
