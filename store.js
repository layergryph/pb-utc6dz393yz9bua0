/* LayerGryph Budget Planner storage (named Pocket Budget until 2026-11-29): the shared store (lib/lg-store.js).
 * NEVER change `db`: data lives under 'layergryph-pocket-budget' (the working name, kept on purpose).
 * Backups are written as 'LayerGryph Budget Planner'; files from the old name still restore (aliases). */
(function (root) {
  'use strict';
  const S = root.LGStore.create({
    db: 'layergryph-pocket-budget-staging',
    app: 'LayerGryph Budget Planner',
    aliases: ['LayerGryph Pocket Budget'],
    blank: () => ({ version: 1, categories: [], bills: [], log: [], settings: { currency: 'USD' } }),
    validate: s => Array.isArray(s.categories) && Array.isArray(s.bills) && Array.isArray(s.log),
  });
  // CSV of the Spend Log, columns matching the spreadsheet (Date, What, Category, Amount)
  S.logCsv = state => {
    const us = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : ''; };
    return S.csv([['Date', 'What', 'Category', 'Amount']].concat([...state.log].sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(e => [us(e.date), e.what, e.category, e.amount])));
  };
  root.PBStore = S;
})(window);
