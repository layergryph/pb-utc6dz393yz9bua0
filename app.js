/* LayerGryph Budget Planner (named Pocket Budget until 2026-11-29). All budget maths comes from engine.js, the spreadsheet's own logic. */
(function () {
  'use strict';
  const E = window.PBEngine, S = window.PBStore, LG = window.LG;
  const $ = s => document.querySelector(s), app = $('#app'), layer = $('#layer');
  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const esc = LG.esc;
  const money = (n, cents) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const uid = LG.uid;
  const monthLabel = m => { const p = E.parse(m); return `${MON[p.m - 1]} ${p.y}`; };
  const shortDate = d => { const p = E.parse(d); return p ? `${MON[p.m - 1].slice(0, 3)} ${p.d}` : 'No date'; };
  const addMonths = (m, k) => { const p = E.parse(m); const t = p.y * 12 + p.m - 1 + k; return E.iso(Math.floor(t / 12), t % 12 + 1, 1); };
  const addDays = (d, k) => { const p = E.parse(d), x = new Date(Date.UTC(p.y, p.m - 1, p.d + k)); return E.iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
  const dayName = d => { if (d === todayISO()) return 'Today'; if (d === addDays(todayISO(), -1)) return 'Yesterday'; const p = E.parse(d); return p ? new Date(Date.UTC(p.y, p.m - 1, p.d)).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No date'; };

  const COLORS = ['#E07A5F', '#3D9970', '#5B7FDB', '#D9A441', '#9B6ADE', '#2CA6A4', '#C1666B', '#6C8EAD', '#B5654A', '#7FB069', '#D17BC6', '#8A90A0'];
  const EMOJI = { groceries: '🛒', gas: '⛽', transport: '⛽', dining: '🍽️', kids: '🎒', school: '🎒', shopping: '🛍️', health: '💊', personal: '💇', entertainment: '🎬',
    fun: '🎬', pets: '🐾', gifts: '🎁', giving: '🎁', home: '🏠', savings: '🐷', misc: '📦', paycheck: '💼', side: '💡', income: '💵', coffee: '☕', travel: '✈️', bills: '🧾' };
  const EMOJI_PICK = ['🛒', '⛽', '🍽️', '☕', '🎒', '🛍️', '💊', '💇', '🎬', '🐾', '🎁', '🏠', '🐷', '📦', '💼', '💡', '💵', '✈️', '🚗', '📱', '💡', '🧾', '🎮', '🏋️', '📚', '👶', '🍼', '🧹', '🎉', '⭐'];
  const guessEmoji = n => { const k = Object.keys(EMOJI).find(k => n.toLowerCase().includes(k)); return k ? EMOJI[k] : '•'; };
  const catOf = name => name === 'Bills' ? { name: 'Bills', emoji: '🧾', color: '#6C7A96' } : (state.categories.find(c => c.name === name) || { name, emoji: '⚠️', color: '#C2412D' });
  const icon = (c, size) => `<span class="ico" style="background:${c.color}22;${size ? `width:${size}px;height:${size}px` : ''}">${esc(c.emoji || '•')}</span>`;

  // the looks this app ships (themes/<key>.css); app.json "themes" decides which are included and the default
  const LOOKS = {
    studio: { name: 'Studio', sub: 'Cream & terracotta', dots: ['#FBFAF7', '#B5654A', '#141B2D'] },
    bold: { name: 'Bold', sub: 'Outlines & two-tone shadows', dots: ['#86D9B2', '#111111', '#FF8A3D'] },
    ledger: { name: 'Ledger', sub: 'Printed account book', dots: ['#F3EEE1', '#1F3A2E', '#B04A26'] },
    oxblood: { name: 'Oxblood', sub: 'Cream paper, black print', dots: ['#F6EEDC', '#1B1714', '#7A1E1E'] },
    blush: { name: 'Blush', sub: 'Blush paper, plum & berry', dots: ['#FBEDE8', '#3A2230', '#A53860'] },
    'ledger-shadow': { name: 'Ledger + Shadow', sub: 'Account book, two-tone shadows', dots: ['#F3EEE1', '#1F3A2E', '#B04A26'] },
    riso: { name: 'Riso', sub: 'Two-ink print, bold outlines', dots: ['#F5F0E6', '#2E4BD1', '#FF5C9A'] },
  };
  let calDay = null, chartMonth = null, state = null, meta = {}, tab = 'home', month = E.monthStart(todayISO()), query = '', filter = 'all', planSeg = 'budgets';

  // ---------- theme ----------
  // mode = light/dark/auto; skin = the look (themes/<skin>.css). Both live in settings; ?theme=<skin> previews a look.
  function applyTheme() { LG.applyTheme((state && state.settings.theme) || 'auto', state && state.settings.skin); if (isSimple()) document.documentElement.dataset.calm = '1'; else delete document.documentElement.dataset.calm; }
  let forceSimple = false;   // ?simple=1 direct link (screenshots), never saved
  const isSimple = () => forceSimple || !!(state && state.settings.simple);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (state) render(); });

  // ---------- data ----------
  function upgrade(s) {     // older saves: add emoji / colours / goals / settings
    s.settings = { theme: 'auto', onboarded: true, ...(s.settings || {}) };
    s.goals = (s.goals || []).map(g => window.PBGoals.upgradeGoal(g, todayISO()));
    s.wishes = s.wishes || [];
    s.categories.forEach((c, i) => { if (!c.emoji) c.emoji = guessEmoji(c.name); if (!c.color) c.color = COLORS[i % COLORS.length]; });
    s.version = 2; return s;
  }
  async function commit(next, msg) {
    const before = state; state = next; await S.save(state); render();
    if (msg) toast(msg, async () => { state = before; await S.save(state); render(); toast('Undone'); });
  }
  const toast = LG.toast;

  // ---------- render ----------
  function render() {
    applyTheme();
    document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const v = E.monthView(state, month, todayISO());
    app.innerHTML = ({ home, activity, insights, plan })[tab](v);
    countUp();
  }
  function countUp() {
    document.querySelectorAll('[data-count]').forEach(el => {
      const to = +el.dataset.count, t0 = performance.now(), dur = 650;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = money(to * e); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  const logo = `<img class="logo" src="logo-160.png" alt="" width="28" height="28">`;   // the LayerGryph gryphon
  const topbar = () => `<div class="bar"><div class="brand">${logo}<span class="bt"><span>BUDGET <b>PLANNER</b></span><small>by LayerGryph</small></span></div>
    <div style="display:flex;gap:8px"><button class="iconbtn" data-act="theme" aria-label="Light or dark">${document.documentElement.dataset.theme === 'dark'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'}</button>
    <button class="iconbtn" data-act="settings" aria-label="Settings and backup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div></div>`;
  const monthPicker = () => `<div class="month"><button data-act="prev" aria-label="Previous month">‹</button><span>${monthLabel(month)}</span><button data-act="next" aria-label="Next month">›</button></div>`;
  function backupNudge() {
    if (!state.log.length) return '';
    const days = meta.lastBackup ? (Date.now() - new Date(meta.lastBackup)) / 864e5 : Infinity;
    if (days < 7) return '';
    return `<div class="card" style="margin-top:12px"><div class="row"><span class="ico" style="background:var(--warn-bg)">💾</span><div class="main"><div class="t">${meta.lastBackup ? `Last backup ${Math.floor(days)} days ago` : 'Back up your budget'}</div><div class="s">Your data lives only on this phone.</div></div><button class="pay" data-act="backup">Back up</button></div></div>`;
  }

  // HOME
  function home(v) {
    if (isSimple() && v.month === E.monthStart(todayISO())) return simpleHome(v);
    const leftToSpend = v.left - v.unpaidDue, pct = v.budget > 0 ? Math.min(1, v.spent / v.budget) : 0, C = 2 * Math.PI * 34;
    const b = v.banner, isNow = v.month === E.monthStart(todayISO());
    const status = kindStatus(v);
    const line = v.safePerDay === null ? 'This month is over.' : leftToSpend > 0 ? `About <b>${money(v.safePerDay)}</b> a day for ${v.daysLeft} ${v.daysLeft === 1 ? 'day' : 'days'}` : 'Nothing left to spend this month';
    const bills = v.bills.slice().sort((a, c) => (a.status.startsWith('✓') - c.status.startsWith('✓')) || a.order - c.order);
    const billCards = bills.map(x => {
      const paid = x.status.startsWith('✓'), over = x.status.startsWith('⚠');
      return `<div class="bill ${paid ? 'paid' : over ? 'over' : ''}"><div class="d">${paid ? '✓ Paid' : over ? 'Past due' : esc(x.status)}</div><div class="n">${esc(x.name)}</div><div class="a num">${money(x.amountDue)}</div>
        <div class="s">${shortDate(x.due)}</div><div class="act">${paid ? '' : `<button class="pay" data-act="pay" data-id="${x.id}">Mark paid</button>`}</div></div>`;
    }).join('');
    const cats = v.categories.filter(c => c.budget || c.spent).sort((a, c) => (c.spent / (c.budget || 1)) - (a.spent / (a.budget || 1))).slice(0, 5);
    const recent = [...v.entries].filter(e => E.monthStart(e.date || '') === v.month).sort((a, c) => (c.date || '').localeCompare(a.date || '')).slice(0, 4);
    return `${topbar()}<div style="display:flex;justify-content:space-between;align-items:center"><h1>${isNow ? 'This month' : monthLabel(month)}</h1>${monthPicker()}</div>
      ${freshCard()}${backupNudge()}
      <div class="hero">
        <div class="k">Left to spend</div>
        <div class="big num ${leftToSpend < 0 ? 'neg' : ''}" data-count="${leftToSpend}">${money(leftToSpend)}</div>
        <div class="line">${line}</div>${status}
        ${runway(v)}
        <div class="trio"><div><div class="k">Income</div><div class="v num">${money(v.income)}</div></div><div><div class="k">Spent</div><div class="v num">${money(v.spent)}</div></div><div><div class="k">Bills still due</div><div class="v num">${money(v.unpaidDue)}</div></div></div>
      </div>
      ${isNow ? affordButton() + dueSoonCard(v) + remindersCard() + wishCard() : ''}
      <h2>Bills this month <button data-act="go" data-tab="plan" data-seg="bills">${v.billsSummary.due ? `${money(v.billsSummary.paid)} of ${money(v.billsSummary.due)} paid` : 'Add bills'}</button></h2>
      ${billCards ? `<div class="strip">${billCards}</div>` : `<div class="card"><div class="empty">No bills due in ${monthLabel(month)}.</div></div>`}
      <h2>Budgets <button data-act="go" data-tab="plan" data-seg="budgets">See all</button></h2>
      <div class="card">${cats.map(catRow).join('') || '<div class="empty">Give your categories a monthly budget in Plan.</div>'}${v.notSorted ? `<div class="row tap" data-act="go" data-tab="activity"><span class="ico" style="background:var(--warn-bg)">📝</span><div class="main"><div class="t">Needs a category</div><div class="s">Tap to tidy when you're ready</div></div><span class="amt">${money(v.notSorted)}</span></div>` : ''}</div>
      ${goalsCard()}
      <h2>Recent <button data-act="go" data-tab="activity">See all</button></h2>
      <div class="card">${recent.map(entryRow).join('') || '<div class="empty">Nothing yet this month. Tap ＋ to add your first expense.</div>'}</div>`;
  }
  // The month runway (LayerGryph's own hero, 2026-11-29 novelty check): one block per day of the month.
  // Days gone show what was spent (red when a day went past the daily pace); days ahead each hold their share of
  // what's left, so "about $X a day" is something you can see, and the blocks shrink when you overspend.
  function runway(v) {
    const p = E.parse(v.month), days = E.daysIn(p.y, p.m), tdy = todayISO(), cur = E.monthStart(tdy);
    const daily = {}; v.entries.filter(e => e.type === 'Spend' && e.date && E.monthStart(e.date) === v.month).forEach(e => { daily[e.date] = (daily[e.date] || 0) + e.amount; });
    const pace = v.budget > 0 ? v.budget / days : 0, ahead = v.safePerDay == null ? 0 : v.safePerDay;
    const future = v.month > cur, past = v.month < cur, share = future ? pace : ahead;
    const scale = Math.max(pace * 2, share, ...Object.values(daily), 1), h = x => Math.max(6, Math.min(100, Math.sqrt(x / scale) * 100)).toFixed(0);   // sqrt: a rent day doesn't flatten the rest
    let cells = '', spentDays = 0;
    for (let d = 1; d <= days; d++) {
      const iso = E.iso(p.y, p.m, d), gone = past || (!future && iso < tdy), amt = daily[iso] || 0;
      if (gone) { spentDays++; const over = pace > 0 && amt > pace;
        cells += `<i class="gone ${over ? 'over' : ''}" style="height:${h(amt)}%" title="${shortDate(iso)}: ${money(amt)}"></i>`; }
      else cells += `<i class="ahead ${iso === tdy ? 'now' : ''}" style="height:${h(share)}%" title="${shortDate(iso)}: ${money(share)}"></i>`;
    }
    const label = past ? 'Month closed' : future ? `${money(pace)} a day if spent evenly` : ahead > 0 ? `${days - spentDays} ${days - spentDays === 1 ? 'day' : 'days'} ahead · ${money(ahead)} each` : 'Nothing left for the days ahead';
    return `<div class="runway" role="img" aria-label="Month runway: ${esc(label)}">${cells}</div>
      <div class="rwkey"><span>${MON[p.m - 1].slice(0, 3)} 1</span><span><i class="kg"></i>spent <i class="ko"></i>over pace <i class="ka"></i>ahead</span><span>${MON[p.m - 1].slice(0, 3)} ${days}</span></div>`;
  }
  // ---------- calm money (2026-11-29, ADHD-friendly research: Web Apps\_research\ADHD-friendly budgeting research 2026-11-29.md) ----------
  // Kind wording, never alarms or counts of what was missed; nothing here ever blocks logging.
  const K = window.PBCalm;
  function kindStatus(v) {
    if (v.banner.kind === 'start') return `<span class="status start">Set a budget to get started</span>`;
    const st = K.toSort(v);
    return st.items.length ? `<button class="status sort" data-act="sort">${esc(st.text)} ›</button>` : `<span class="status ok">✓ On track</span>`;
  }
  function freshCard() {
    if (!K.needsFreshStart(state, todayISO(), 4)) return '';
    return `<div class="card fresh"><div class="row"><span class="ico" style="background:var(--good-bg)">👋</span><div class="main"><div class="t">Welcome back</div><div class="s">Want to pick up from today? Your history stays.</div></div></div>
      <div class="freshbtns"><button class="pay" data-act="catchup">Catch up</button><button class="pay" data-act="fresh">Start fresh</button><button class="linkbtn" data-act="freshno">Not now</button></div></div>`;
  }
  const affordButton = () => `<button class="btn afford" data-act="afford">🤔 Can I afford this?</button>`;
  function wishCard() {
    const W = K.wishes(state.wishes, Date.now());
    if (!W.ready.length && !W.waiting.length && !W.letGoTotal) return '';
    const when = ms => { const d = new Date(ms); return d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
    const rows = W.ready.map(w => `<div class="row wish"><span class="ico" style="background:var(--soft)">🤔</span><div class="main"><div class="t">${esc(w.what || 'Something')} · ${money(w.amount, true)}</div><div class="s">Still want it?</div></div>
        <button class="pay" data-act="wishbuy" data-id="${w.id}">Buy</button><button class="linkbtn" data-act="wishgo" data-id="${w.id}">Let it go</button></div>`)
      .concat(W.waiting.map(w => `<div class="row wish"><span class="ico" style="background:var(--soft)">⏳</span><div class="main"><div class="t">${esc(w.what || 'Something')} · ${money(w.amount, true)}</div><div class="s">Decide after ${esc(when(w.readyAt))}</div></div>
        <button class="linkbtn" data-act="wishgo" data-id="${w.id}">Let it go</button></div>`)).join('');
    return `<h2>Thinking about it</h2><div class="card">${rows}${W.letGoTotal ? `<div class="row"><span class="ico" style="background:var(--good-bg)">🌱</span><div class="main"><div class="t">${money(W.letGoTotal, true)} kept</div><div class="s">from things you decided to let go</div></div></div>` : ''}</div>`;
  }
  // Simple Home: today's money, the next bill, the afford check and ＋. Calm visuals (see app.css [data-calm]).
  function simpleHome(v) {
    const t = todayISO(), d = K.today(v, t);
    const next = v.bills.filter(x => !x.status.startsWith('✓')).sort((a, c) => (a.due || '').localeCompare(c.due || ''))[0];
    const dayLine = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    return `${topbar()}<h1>Today</h1><p class="sub">${esc(dayLine)}</p>
      ${freshCard()}
      <div class="hero">
        <div class="k">Left for today</div>
        <div class="big num ${d.leftToday < 0 ? 'neg' : ''}">${money(d.leftToday)}</div>
        <div class="line">${d.closed ? 'This month is over.' : `of <b>${money(d.share)}</b> for today · <b>${money(d.leftToSpend)}</b> left this month`}</div>
        ${kindStatus(v)}
      </div>
      ${affordButton()}
      <h2>Next bill</h2>
      <div class="card">${next ? `<div class="row"><span class="ico" style="background:var(--soft)">🧾</span><div class="main"><div class="t">${esc(next.name)} · ${money(next.amountDue)}</div><div class="s">${next.status.startsWith('⚠') ? 'Past due, ' + shortDate(next.due) : shortDate(next.due)}</div></div><button class="pay" data-act="pay" data-id="${next.id}">Mark paid</button></div>` : '<div class="empty">No more bills this month.</div>'}</div>
      ${wishCard()}
      <button class="linkbtn more" data-act="fullhome">Show everything</button>`;
  }
  function affordSheet() {
    const t = todayISO(), v = E.monthView(state, E.monthStart(t), t);
    openSheet(`<h3>Can I afford this?</h3>
      <div class="field"><label for="af-a">Price</label><input id="af-a" type="text" inputmode="decimal" placeholder="$0" style="font-size:26px;font-weight:700"></div>
      <div class="field"><label for="af-w">What is it? (optional)</label><input id="af-w" type="text" placeholder="e.g. new headphones"></div>
      <div class="card affordres" id="af-r"><div class="empty">Type a price to see what it does to this month.</div></div>
      <p class="note">Just a check. Nothing is logged until you choose.</p>
      <div class="sticky twobtn"><button class="btn" id="af-wait">Wait 24 hours</button><button class="btn primary" id="af-buy">Buy it</button></div>`, sh => {
      const A = () => parseFloat((sh.querySelector('#af-a').value || '').replace(/[$,\s]/g, ''));
      const show = () => {
        const a = A(), box = sh.querySelector('#af-r');
        if (!isFinite(a) || a <= 0) { box.innerHTML = '<div class="empty">Type a price to see what it does to this month.</div>'; return; }
        const r = K.afford(v, a, t);
        box.innerHTML = r.verdict === 'fits' ? `<div class="afv fits">✓ Yes, it fits</div><p>You'd still have <b>${money(r.leftAfter)}</b> this month, about <b>${money(r.perDayAfter)}</b> a day.</p>`
          : r.verdict === 'stretch' ? `<div class="afv stretch">It fits this month</div><p>It's more than today's <b>${money(Math.max(0, r.leftToday))}</b>, so the days ahead get a little less: about <b>${money(r.perDayAfter)}</b> a day instead of ${money(r.perDayBefore)}.</p>`
          : `<div class="afv short">Not this month</div><p>It's <b>${money(-r.leftAfter)}</b> more than what's left. Waiting a day or two is an option.</p>`;
      };
      setTimeout(() => sh.querySelector('#af-a').focus(), 200);
      sh.querySelector('#af-a').addEventListener('input', show);
      sh.querySelector('#af-buy').onclick = () => { const a = A(); if (!isFinite(a) || a <= 0) return sh.querySelector('#af-a').focus(); const w = sh.querySelector('#af-w').value.trim();
        closeSheet(); entrySheet({ id: uid(), date: t, what: w, category: '', amount: a, _new: true }); };
      sh.querySelector('#af-wait').onclick = () => { const a = A(); if (!isFinite(a) || a <= 0) return sh.querySelector('#af-a').focus(); const w = sh.querySelector('#af-w').value.trim();
        closeSheet(); commit({ ...state, wishes: (state.wishes || []).concat({ id: uid(), what: w, amount: Math.round(a * 100) / 100, at: Date.now() }) }, 'Saved to "Thinking about it". Decide tomorrow.'); };
    });
  }
  function sortSheet() {
    const t = todayISO(), v = E.monthView(state, month, t), st = K.toSort(v);
    const rows = st.items.map(x => x.kind === 'bill' ? `<div class="row"><span class="ico" style="background:var(--soft)">🧾</span><div class="main"><div class="t">${esc(x.name)} · ${money(x.amount)}</div><div class="s">Was due ${shortDate(x.due)}</div></div><button class="pay" data-sp="${x.id}">Mark paid</button></div>`
      : x.kind === 'over' ? `<div class="row tap" data-sc="${esc(x.name)}"><span class="ico" style="background:var(--soft)">${esc(catOf(x.name).emoji || '•')}</span><div class="main"><div class="t">${esc(x.name)}</div><div class="s">${money(x.amount, true)} past its plan · tap to adjust</div></div></div>`
      : `<div class="row tap" data-sf="1"><span class="ico" style="background:var(--soft)">📝</span><div class="main"><div class="t">${x.n} ${x.n === 1 ? 'entry needs' : 'entries need'} a category</div><div class="s">Tap to see ${x.n === 1 ? 'it' : 'them'}</div></div></div>`).join('');
    openSheet(`<h3>Things to sort</h3>
      <p class="note">Nothing here is a problem. Tidy what you can, when you're ready.</p>
      <div class="card">${rows || '<div class="empty">All sorted. ✓</div>'}</div>
      <button class="btn" data-scatch="1">Catch up on missed days</button>
      <button class="btn" data-sfresh="1">Start fresh from today</button>`, sh => {
      sh.addEventListener('click', ev => {
        const p = ev.target.closest('[data-sp]');
        if (p) { const b = state.bills.find(x => x.id === p.dataset.sp), due = (st.items.find(x => x.id === b.id) || {}).due || t; closeSheet();
          return commit({ ...state, log: state.log.concat({ id: uid(), date: due, what: b.name, category: '', amount: +b.amount }) }, `✓ ${b.name} checked off`); }
        const c = ev.target.closest('[data-sc]'); if (c) return catSheet(state.categories.find(x => x.name === c.dataset.sc));
        if (ev.target.closest('[data-sf]')) { closeSheet(); tab = 'activity'; return render(); }
        if (ev.target.closest('[data-sfresh]')) return freshSheet();
        if (ev.target.closest('[data-scatch]')) return catchUpSheet();
      });
    });
  }
  function freshSheet() {
    const t = todayISO(), v = E.monthView(state, E.monthStart(t), t), past = v.bills.filter(x => x.status.startsWith('⚠'));
    const spendCats = state.categories.filter(c => c.type !== 'Income' && !/saving/i.test(c.name));
    let paid = new Set(), cat = (spendCats.find(c => /misc/i.test(c.name)) || spendCats[0] || {}).name || '';
    const chips = () => spendCats.map(c => `<button class="chip ${cat === c.name ? 'on' : ''}" data-fc="${esc(c.name)}">${esc(c.emoji || '')} ${esc(c.name)}</button>`).join('');
    openSheet(`<h3>Start fresh from today</h3>
      <p class="note">Everything you've logged stays. This just gets today's numbers right so you can carry on.</p>
      ${past.length ? `<h2>Bills you may have paid</h2><div class="card">${past.map(b => `<div class="row tap" data-fb="${b.id}"><span class="ico" style="background:var(--soft)">🧾</span><div class="main"><div class="t">${esc(b.name)} · ${money(b.amountDue)}</div><div class="s">Tap if it's already paid</div></div><span class="tick" data-tick="${b.id}"></span></div>`).join('')}</div>` : ''}
      <h2>Spent money you didn't log?</h2>
      <div class="field"><label for="fr-a">Add it as one amount (optional)</label><input id="fr-a" type="text" inputmode="decimal" placeholder="$0"></div>
      <div class="field"><label>Count it under</label><div class="chips" id="fr-c">${chips()}</div></div>
      <div class="sticky"><button class="btn primary" id="fr-go">Start fresh</button></div>`, sh => {
      sh.addEventListener('click', ev => {
        const b = ev.target.closest('[data-fb]'); if (b) { const id = b.dataset.fb; paid.has(id) ? paid.delete(id) : paid.add(id); sh.querySelector(`[data-tick="${id}"]`).classList.toggle('on', paid.has(id)); return; }
        const c = ev.target.closest('[data-fc]'); if (c) { cat = c.dataset.fc; sh.querySelector('#fr-c').innerHTML = chips(); }
      });
      sh.querySelector('#fr-go').onclick = () => {
        const a = parseFloat((sh.querySelector('#fr-a').value || '').replace(/[$,\s]/g, ''));
        let log = state.log.concat(past.filter(x => paid.has(x.id)).map(x => ({ id: uid(), date: x.due, what: x.name, category: '', amount: +x.amountDue })));
        if (isFinite(a) && a > 0 && cat) log = log.concat({ id: uid(), date: t, what: 'Catch-up (not itemised)', category: cat, amount: Math.round(a * 100) / 100 });
        closeSheet(); commit({ ...state, log, settings: { ...state.settings, freshAt: t } }, 'Fresh start from today ✨');
      };
    });
  }

  // Coming up: bills due in the next 3 days, with Mark paid (in the app, since a web app can't push reliably on iPhone)
  function dueSoonCard(v) {
    const t = todayISO(), list = K.dueSoon(v, t, 3);
    if (!list.length) return '';
    const day = d => d === t ? 'Today' : d === addDays(t, 1) ? 'Tomorrow' : new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    return `<h2>Coming up</h2><div class="card">${list.map(x => `<div class="row"><span class="ico" style="background:var(--soft)">🗓️</span><div class="main"><div class="t">${esc(x.name)} · ${money(x.amountDue)}</div><div class="s">${day(x.due)}</div></div><button class="pay" data-act="pay" data-id="${x.id}">Mark paid</button></div>`).join('')}</div>`;
  }
  // after calendar reminders were added, a bill change means the calendar is out of date: offer a fresh file
  function remindersCard() {
    const st = state.settings, sig = K.billsSig(state.bills);
    if (!st.icsSig || st.icsSig === sig || st.icsSnooze === sig) return '';
    return `<div class="card fresh"><div class="row"><span class="ico" style="background:var(--soft)">📅</span><div class="main"><div class="t">Your bills changed</div><div class="s">Update your calendar reminders so they match.</div></div></div>
      <div class="freshbtns"><button class="pay" data-act="icsnew">Update calendar</button><button class="linkbtn" data-act="icsno">Not now</button></div></div>`;
  }
  // Catch up: log several missed purchases quickly (day chips, amount, category), then save them together
  function catchUpSheet() {
    const t = todayISO(), days = [0, 1, 2, 3, 4, 5, 6].map(k => addDays(t, -k));
    const label = d => d === t ? 'Today' : d === addDays(t, -1) ? 'Yesterday' : new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const cats = state.categories.filter(c => c.type !== 'Income');
    let day = addDays(t, -1), cat = '', items = [];
    const draw = sh => {
      sh.querySelector('#cu-d').innerHTML = days.map(d => `<button class="chip ${d === day ? 'on' : ''}" data-cd="${d}">${esc(label(d))}</button>`).join('');
      sh.querySelector('#cu-c').innerHTML = cats.map(c => `<button class="cat ${c.name === cat ? 'on' : ''}" data-cc="${esc(c.name)}">${icon(c, 34)}<span>${esc(c.name)}</span></button>`).join('');
      sh.querySelector('#cu-l').innerHTML = items.length ? items.map((x, i) => `<div class="row"><div class="main"><div class="t">${esc(x.category)} · ${money(x.amount, true)}</div><div class="s">${esc(label(x.date))}${x.what ? ' · ' + esc(x.what) : ''}</div></div><button class="linkbtn" data-cx="${i}">Remove</button></div>`).join('') : '<div class="empty">Add what you remember. Rough amounts are fine.</div>';
      sh.querySelector('#cu-save').textContent = items.length ? `Save ${items.length} ${items.length === 1 ? 'entry' : 'entries'}` : 'Save';
    };
    openSheet(`<h3>Catch up</h3>
      <p class="note">Add purchases from the last few days, one after another. Rough is fine.</p>
      <div class="field"><label>Day</label><div class="scroller" id="cu-d"></div></div>
      <div class="twocol"><div class="field"><label for="cu-a">Amount</label><input id="cu-a" type="text" inputmode="decimal" placeholder="$0"></div>
      <div class="field"><label for="cu-w">What (optional)</label><input id="cu-w" type="text" placeholder="e.g. groceries"></div></div>
      <div class="field"><label>Category</label><div class="cats" id="cu-c"></div></div>
      <button class="btn" id="cu-add">＋ Add to the list</button>
      <h2>To save</h2><div class="card" id="cu-l"></div>
      <div class="sticky"><button class="btn primary" id="cu-save">Save</button></div>`, sh => {
      draw(sh);
      sh.addEventListener('click', ev => {
        const d = ev.target.closest('[data-cd]'); if (d) { day = d.dataset.cd; return draw(sh); }
        const c = ev.target.closest('[data-cc]'); if (c) { cat = c.dataset.cc; return draw(sh); }
        const x = ev.target.closest('[data-cx]'); if (x) { items.splice(+x.dataset.cx, 1); return draw(sh); }
      });
      sh.querySelector('#cu-add').onclick = () => {
        const a = parseFloat((sh.querySelector('#cu-a').value || '').replace(/[$,\s]/g, ''));
        if (!isFinite(a) || a <= 0) return sh.querySelector('#cu-a').focus();
        if (!cat) return toast('Pick a category');
        items.push({ id: uid(), date: day, what: sh.querySelector('#cu-w').value.trim(), category: cat, amount: Math.round(a * 100) / 100 });
        sh.querySelector('#cu-a').value = ''; sh.querySelector('#cu-w').value = ''; draw(sh); sh.querySelector('#cu-a').focus();
      };
      sh.querySelector('#cu-save').onclick = () => {
        if (!items.length) return closeSheet();
        const n = items.length; closeSheet(); commit({ ...state, log: state.log.concat(items), settings: { ...state.settings, freshAt: t } }, `${n} ${n === 1 ? 'entry' : 'entries'} added. All caught up ✨`);
      };
    });
  }
  function goalsCard() {
    const G = window.PBGoals, t = todayISO();
    const rows = state.goals.map(g => { const st = G.status(g, t), pct = g.target > 0 ? Math.min(100, st.balance / g.target * 100) : 0, done = g.target > 0 && st.balance >= g.target;
      return `<div class="row tap goal" data-act="goal" data-id="${g.id}"><span class="ico" style="background:var(--good-bg)">${esc(g.emoji || '⭐')}</span><div class="main">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="t">${esc(g.name)}</span><span class="lft num">${money(st.balance)} <span style="color:var(--mute);font-weight:600">/ ${money(g.target)}</span></span></div>
        <div class="prog"><i style="width:${pct.toFixed(1)}%;background:var(--good)"></i></div>
        <div class="s" style="margin-top:4px">${done ? '🎉 Reached!' : `${Math.round(pct)}% there`}${g.apy ? ` · ${+g.apy}% ${g.kind === 'invest' ? 'est.' : 'APY'}` : ''}${st.interest > 0 ? ` · <span style="color:var(--good);font-weight:700">+${money(st.interest, true)} interest</span>` : ''}</div></div>
        <button class="pay" data-act="contrib" data-id="${g.id}" aria-label="Add to ${esc(g.name)}">＋</button></div>`; }).join('');
    return `<h2>Savings goals <button data-act="go" data-tab="plan" data-seg="goals">Manage</button></h2>
      <div class="card">${rows || `<div class="empty">Saving for something? Set a goal (emergency fund, trip, car) and add your account's APY so it grows like your real balance.</div>`}
        <div class="row tap" data-act="${state.goals.length ? 'savenow' : 'goal'}" data-id="" style="justify-content:center;color:var(--accent);font-weight:700">${state.goals.length ? '🐷 Add to savings' : '＋ Set a savings goal'}</div></div>`;
  }
  function catRow(c) {
    const cat = catOf(c.name), pct = c.budget > 0 ? Math.min(100, c.spent / c.budget * 100) : (c.spent > 0 ? 100 : 0);
    const col = c.level === 'over' ? 'var(--bad)' : c.level === 'amber' ? 'var(--warn)' : cat.color;
    const real = state.categories.find(x => x.name === c.name);
    const act = c.name === 'Bills' ? 'data-act="go" data-tab="plan" data-seg="bills"' : real && /saving/i.test(real.name) ? `data-act="savings" data-id="${real.id}"` : real ? `data-act="cat" data-id="${real.id}"` : '';
    const pencil = `<svg class="pen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;
    return `<div class="row ${act ? 'tap' : ''}" ${act} aria-label="Edit ${esc(c.name)}">${icon(cat)}<div class="main"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="t">${esc(c.name)}</span>
      <span class="lft ${c.level}">${c.left < 0 ? money(-c.left) + ' over' : money(c.left) + ' left'}</span></div>
      <div class="prog"><i style="width:${pct.toFixed(1)}%;background:${col}"></i></div><div class="s num" style="margin-top:4px">${money(c.spent)} of ${money(c.budget)}</div></div>${act ? `<span class="penwrap">${pencil}</span>` : ''}</div>`;
  }
  function entryRow(e) {
    const inc = e.type === 'Income', cat = e.under ? catOf(e.under) : { emoji: '⚠️', color: '#C2412D' };
    const sub = e.needsFix ? `<span style="color:var(--bad);font-weight:700">Needs a ${e.date ? 'category' : 'date'}</span>` : esc(e.under === 'Bills' ? 'Bill' : e.under) + (e.date ? ` · ${shortDate(e.date)}` : '');
    return `<div class="row tap" data-act="edit" data-id="${e.id}">${icon(cat)}<div class="main"><div class="t">${esc(e.what || e.under || 'Entry')}</div><div class="s">${sub}</div></div>
      <span class="amt num ${inc ? 'inc' : ''}">${inc ? '+' : '-'}${money(Math.abs(e.amount), true).replace('-', '')}</span></div>`;
  }

  // ACTIVITY
  function activity(v) {
    const q = query.trim().toLowerCase();
    let items = q ? E.monthView(state, month, todayISO()).entries : v.entries.filter(e => !e.date || E.monthStart(e.date) === v.month || e.needsFix);
    if (q) items = items.filter(e => `${e.what} ${e.category} ${e.under} ${e.amount}`.toLowerCase().includes(q));
    if (filter === 'income') items = items.filter(e => e.type === 'Income'); else if (filter === 'bills') items = items.filter(e => e.under === 'Bills');
    else if (filter === 'fix') items = items.filter(e => e.needsFix); else if (filter !== 'all') items = items.filter(e => e.under === filter);
    items.sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'));
    const used = [...new Set(v.entries.filter(e => e.under && e.under !== 'Bills' && e.type !== 'Income').map(e => e.under))];
    const chips = [['all', 'All'], ['income', 'Income'], ['bills', 'Bills'], ...(v.entries.some(e => e.needsFix) ? [['fix', '⚠ Needs a fix']] : []), ...used.map(u => [u, `${catOf(u).emoji} ${u}`])]
      .map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="filter" data-f="${esc(k)}">${esc(l)}</button>`).join('');
    let html = '', day = null, group = [];
    const flush = () => { if (!group.length) return; const tot = group.reduce((t, e) => t + (e.type === 'Income' ? 0 : e.amount), 0);
      html += `<div class="day"><span>${day ? dayName(day) : 'No date'}</span><span class="num">${tot ? money(tot, true) : ''}</span></div><div class="card">${group.map(entryRow).join('')}</div>`; group = []; };
    for (const e of items) { if (e.date !== day) { flush(); day = e.date; } group.push(e); }
    flush();
    return `${topbar()}<div style="display:flex;justify-content:space-between;align-items:center"><h1>Activity</h1>${q ? '' : monthPicker()}</div>
      <input class="search" type="search" placeholder="Search everything…" value="${esc(query)}" data-act="search" aria-label="Search">
      <div class="scroller">${chips}</div>
      ${html || `<div class="card" style="margin-top:12px"><div class="empty">${q ? 'Nothing matches that search.' : 'Nothing here for ' + monthLabel(month) + '.'}</div></div>`}`;
  }

  // INSIGHTS
  function insights(v) {
    const slices = v.categories.filter(c => c.spent > 0).map(c => ({ ...c, cat: catOf(c.name) })).sort((a, b) => b.spent - a.spent);
    const total = slices.reduce((t, c) => t + c.spent, 0), C = 2 * Math.PI * 46;
    let off = 0;
    const arcs = slices.map(c => { const len = c.spent / total * C, s = `<circle cx="66" cy="66" r="46" stroke="${c.cat.color}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 66 66)"/>`; off += len; return s; }).join('');
    const legend = slices.slice(0, 6).map(c => `<div><i style="background:${c.cat.color}"></i><span>${esc(c.name)}</span><b class="num">${money(c.spent)}</b></div>`).join('');
    const months = Array.from({ length: 6 }, (_, i) => addMonths(v.month, i - 5)).map(m => ({ m, v: E.monthView(state, m, todayISO()) }));
    // Saved = income minus everyday spending. Money moved into a savings category counts as saved, not spent.
    const isSav = n => /saving/i.test(n);
    months.forEach(x => { const intoSav = x.v.categories.filter(c => isSav(c.name)).reduce((t, c) => t + c.spent, 0);
      x.inc = x.v.income; x.out = x.v.spent - intoSav; x.saved = x.inc - x.out; });
    const top = Math.max(1, ...months.map(x => Math.max(x.inc, x.out, x.saved)));
    const step = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000].find(st => top / st <= 4) || 100000, mx = Math.ceil(top / step) * step;
    const compact = n => (n < 0 ? '-' : '') + (Math.abs(n) >= 1000 ? '$' + (Math.abs(n) / 1000).toFixed(Math.abs(n) >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : '$' + Math.round(Math.abs(n)));
    const sel = months.find(x => x.m === chartMonth) || months[months.length - 1];
    const h = n => Math.max(0, n) / mx * 100;
    const grid = Array.from({ length: Math.round(mx / step) + 1 }, (_, k) => `<div class="gl" style="bottom:${(k * step / mx * 100).toFixed(1)}%"><span>${compact(k * step)}</span></div>`).join('');
    const bars = months.map(x => `<button class="col ${x === sel ? 'sel' : ''}" data-act="chartm" data-m="${x.m}" aria-label="${MON[E.parse(x.m).m - 1].slice(0, 3)} ${E.parse(x.m).y}: income ${money(x.inc)}, spent ${money(x.out)}, saved ${money(x.saved)}">
      <div class="pair"><i style="height:${h(x.inc).toFixed(1)}%;background:var(--good)"></i><i style="height:${h(x.out).toFixed(1)}%;background:var(--accent)"></i><i style="height:${h(x.saved).toFixed(1)}%;background:var(--sav)"></i></div>
      <div class="lab">${MON[E.parse(x.m).m - 1].slice(0, 3)}</div></button>`).join('');
    const withData = months.filter(x => x.inc || x.out), avgSaved = withData.length ? withData.reduce((t, x) => t + x.saved, 0) / withData.length : 0;
    const rate = sel.inc > 0 ? Math.round(sel.saved / sel.inc * 100) : null;
    // calendar heatmap of daily spending
    const p = E.parse(v.month), days = E.daysIn(p.y, p.m), first = new Date(Date.UTC(p.y, p.m - 1, 1)).getUTCDay();
    const daily = {}; v.entries.filter(e => e.type === 'Spend' && e.date && E.monthStart(e.date) === v.month).forEach(e => { daily[e.date] = (daily[e.date] || 0) + e.amount; });
    const dmax = Math.max(1, ...Object.values(daily)), tdy = todayISO();
    let cal = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<div class="h">${d}</div>`).join('') + '<div class="c blank"></div>'.repeat(first);
    for (let d = 1; d <= days; d++) { const iso = E.iso(p.y, p.m, d), amt = daily[iso] || 0, a = amt ? 0.2 + 0.6 * Math.sqrt(amt / dmax) : 0;   // soft scale: one big rent day doesn't wash out the rest
      const short = amt >= 1000 ? '$' + (amt / 1000).toFixed(amt >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : amt ? '$' + Math.round(amt) : '';
      cal += `<button class="c ${iso === tdy ? 'today' : ''} ${iso === calDay ? 'sel' : ''}" data-act="day" data-d="${iso}" aria-label="${d}${short ? ' ' + short : ''}: ${shortDate(iso)}, ${money(amt, true)} spent" style="${amt ? `background:color-mix(in srgb,var(--heat) ${Math.round(a * 100)}%,var(--soft));color:${a > .5 ? 'var(--heat-ink,#fff)' : 'var(--ink)'}` : ''}"><span>${d}</span>${short ? `<em>${short}</em>` : ''}</button>`; }
    const spendDays = Object.keys(daily).length, big = Object.entries(daily).sort((a, b) => b[1] - a[1])[0];
    const elapsed = v.month === E.monthStart(tdy) ? E.parse(tdy).d : (v.month < E.monthStart(tdy) ? days : 0);
    return `${topbar()}<div style="display:flex;justify-content:space-between;align-items:center"><h1>Insights</h1>${monthPicker()}</div>
      <div class="hero" style="padding:14px 16px"><div class="trio" style="border:0;margin:0;padding:0"><div><div class="k">Avg / day</div><div class="v num">${elapsed ? money(v.spent / elapsed) : '–'}</div></div>
        <div><div class="k">Biggest day</div><div class="v num">${big ? money(big[1]) : '–'}</div></div><div><div class="k">Top category</div><div class="v">${slices[0] ? esc(slices[0].cat.emoji + ' ' + slices[0].name) : '–'}</div></div></div></div>
      <h2>Where it went</h2>
      <div class="card">${total ? `<div class="donut"><svg viewBox="0 0 132 132">${arcs}<text x="66" y="60" text-anchor="middle" style="font:700 17px var(--font);fill:var(--ink)">${money(total)}</text><text x="66" y="80" text-anchor="middle" style="font:600 11px var(--font);fill:var(--sub)">spent</text></svg><div class="legend">${legend}</div></div>` : '<div class="empty">No spending this month yet.</div>'}</div>
      <h2>Last 6 months</h2>
      <div class="card">
        <div class="mfig"><div class="mname">${monthLabel(sel.m)}</div>
          <div class="figs"><div><i style="background:var(--good)"></i><span>Income</span><b class="num">${money(sel.inc)}</b></div>
          <div><i style="background:var(--accent)"></i><span>Spent</span><b class="num">${money(sel.out)}</b></div>
          <div><i style="background:var(--sav)"></i><span>Saved</span><b class="num" style="${sel.saved < 0 ? 'color:var(--bad)' : ''}">${money(sel.saved)}</b></div></div>
          <div class="s">${rate === null ? 'No income logged this month.' : sel.saved < 0 ? 'Spent more than came in.' : `You kept ${rate}% of what came in.`} Tap a month to compare.</div></div>
        <div class="chart"><div class="grid">${grid}</div><div class="bars">${bars}</div></div>
        <div class="keyline"><span><i style="background:var(--good)"></i>Income</span><span><i style="background:var(--accent)"></i>Spent</span><span><i style="background:var(--sav)"></i>Saved</span><span style="margin-left:auto">Avg saved <b class="num">${compact(avgSaved)}</b>/mo</span></div>
        <p class="note" style="margin:0 16px 14px">Money moved into Savings counts as saved, not spent.</p></div>
      <h2>Spending by day <span style="text-transform:none;letter-spacing:0;font-weight:600">${spendDays} spending ${spendDays === 1 ? 'day' : 'days'}</span></h2>
      <div class="card"><div class="cal">${cal}</div><div class="calkey"><span><i class="k-today"></i>Today</span><span><i class="k-sel"></i>Selected</span><span><i class="k-heat"></i>Darker = more spent</span></div>
        <p class="note" style="margin:0 14px 12px">${calDay && E.monthStart(calDay) === v.month ? `Selected: <b>${esc(dayName(calDay))}</b>, ${money(daily[calDay] || 0, true)} spent. Tap it again to see what you bought.` : 'Tap a day to see what you bought.'}</p></div>`;
  }

  // PLAN
  function plan(v) {
    const seg = `<div class="seg">${[['budgets', 'Budgets'], ['bills', 'Bills'], ['goals', 'Goals']].map(([k, l]) => `<button class="${planSeg === k ? 'on' : ''}" data-act="seg" data-seg="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (planSeg === 'budgets') {
      const spend = state.categories.filter(c => c.type !== 'Income'), inc = state.categories.filter(c => c.type === 'Income');
      const total = spend.reduce((t, c) => t + (+c.budget || 0), 0);
      const row = c => `<div class="row tap" data-act="cat" data-id="${c.id}">${icon(c)}<div class="main"><div class="t">${esc(c.name)}</div></div><span class="amt num">${c.type === 'Income' ? '' : money(+c.budget || 0) + '<span class="s"> /mo</span>'}</span></div>`;
      body = `<p class="sub">A monthly amount for each category. Bills are budgeted automatically from your bill list (${money(v.billsSummary.due)} this month).</p>
        <h2>Spending <span class="num" style="letter-spacing:0;text-transform:none">${money(total + v.billsSummary.due)} / mo with bills</span></h2><div class="card">${spend.map(row).join('')}<div class="row tap" data-act="cat" data-id="" data-type="Spend" style="justify-content:center;color:var(--accent);font-weight:700">＋ Add a category</div></div>
        <h2>Income types</h2><div class="card">${inc.map(row).join('')}<div class="row tap" data-act="cat" data-id="" data-type="Income" style="justify-content:center;color:var(--accent);font-weight:700">＋ Add an income type</div></div>`;
    } else if (planSeg === 'bills') {
      const t = todayISO();
      const rows = state.bills.map(b => { const nd = nextDue(b, t); return `<div class="row tap" data-act="bill" data-id="${b.id}"><span class="ico" style="background:#6C7A9622">🧾</span><div class="main"><div class="t">${esc(b.name)}</div><div class="s">${esc(b.freq)} · next ${nd ? shortDate(nd) : '–'}</div></div><span class="amt num">${money(+b.amount || 0, true)}</span></div>`; }).join('');
      const yearly = state.bills.reduce((t, b) => t + (+b.amount || 0) * 12 / (E.FREQ_MONTHS[b.freq] || 12), 0);
      body = `<p class="sub">Add each bill once. Pay it with <b>Mark paid</b> on Home, or pick it when adding. ${state.bills.length ? `Your bills cost about <b>${money(yearly)}</b> a year.` : ''}</p>
        <div class="card">${rows}<div class="row tap" data-act="bill" data-id="" style="justify-content:center;color:var(--accent);font-weight:700">＋ Add a bill</div></div>
        ${state.bills.length ? '<button class="btn" data-act="ics">📅 Add bill reminders to my calendar</button><p class="note">Saves a calendar file with every bill repeating on its due date and a reminder the day before. Open it to add the reminders to your phone\'s calendar.</p>' : ''}`;
    } else {
      const t = todayISO(), G = window.PBGoals;
      const rows = state.goals.map(g => {
        const st = G.status(g, t), need = G.monthlyNeeded(g, t), pct = g.target > 0 ? Math.min(100, st.balance / g.target * 100) : 0;
        const rateTag = g.apy ? `<span class="pill due" style="padding:2px 8px;font-size:11px">${g.kind === 'invest' ? '~' : ''}${+g.apy}% ${g.kind === 'invest' ? 'growth est.' : 'APY'}</span>` : '';
        const line = need.reached ? '🎉 Reached!' : need.perMonth != null ? `${money(need.perMonth)}/mo to reach it by ${shortDate(g.date)}` : `${money(need.left)} to go`;
        return `<div class="row tap goal" data-act="goal" data-id="${g.id}"><span class="ico" style="background:var(--good-bg)">${esc(g.emoji || '⭐')}</span><div class="main">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="t">${esc(g.name)}</span><span class="lft num">${money(st.balance)} / ${money(g.target)}</span></div>
          <div class="prog"><i style="width:${pct.toFixed(1)}%;background:var(--good)"></i></div>
          <div class="s" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px">${rateTag}${st.interest > 0 ? `<span style="color:var(--good);font-weight:700">+${money(st.interest, true)} interest</span>` : ''}<span>${line}</span></div></div>
          ${need.reached ? '' : `<button class="pay" data-act="fund" data-id="${g.id}">＋ Add</button>`}</div>`;
      }).join('');
      body = `<p class="sub">Save toward something: an emergency fund, a trip, a car. Add your account's interest rate (APY) and the goal grows like your real balance.</p>
        <div class="card">${rows || '<div class="empty">No goals yet.</div>'}<div class="row tap" data-act="goal" data-id="" style="justify-content:center;color:var(--accent);font-weight:700">＋ Add a goal</div></div>
        ${state.goals.some(g => g.apy) ? '<p class="note">Interest is an estimate from your APY, compounded daily. Banks round and post interest their own way, so tap a goal and use <b>Match my balance</b> whenever you check your account.</p>' : ''}`;
    }
    return `${topbar()}<h1>Plan</h1>${seg}${body}`;
  }
  function nextDue(b, from) {
    const f = E.parse(from); let m = E.iso(f.y, f.m, 1);
    for (let k = 0; k < 13; k++) { const x = E.monthView({ categories: [], bills: [b], log: [] }, m, from); if (x.bills[0] && x.bills[0].due >= from) return x.bills[0].due; m = addMonths(m, 1); }
    return null;
  }

  // ---------- sheets ----------
  // sheets, toasts, themes, build check: the shared shell (lib/lg-shell.js)
  const openSheet = LG.openSheet, closeSheet = LG.closeSheet;

  // quick add / edit: keypad first, then a category tile
  function entrySheet(e, kind0) {
    const isNew = !e || !!e._new; if (e && e._new) { e = { ...e }; delete e._new; }
    const presetGoal = e && e.goalId; if (e && e.goalId) { e = { ...e }; delete e.goalId; } const isBillName = n => state.bills.some(b => b.name.toLowerCase() === String(n || '').toLowerCase());
    e = e || { id: uid(), date: todayISO(), what: '', category: '', amount: null };
    let kind = kind0 || (!isNew && !e.category && isBillName(e.what) ? 'bill' : (state.categories.find(c => c.name === e.category) || {}).type === 'Income' ? 'income' : 'expense');
    const savCat = state.categories.find(c => c.type !== 'Income' && /saving/i.test(c.name));
    let amt = e.amount == null ? '' : String(Math.abs(e.amount)), pick = kind === 'bill' ? e.what : kind === 'save' ? (presetGoal ? 'g:' + presetGoal : (state.goals[0] ? 'g:' + state.goals[0].id : 'g:')) : e.category, date = e.date;
    const counts = {}; state.log.slice(-80).forEach(x => { if (x.category) counts[x.category] = (counts[x.category] || 0) + 1; });
    const draw = sh => {
      const list = kind === 'bill' ? state.bills.map(b => ({ name: b.name, emoji: '🧾', color: '#6C7A96', amount: b.amount }))
        : kind === 'save' ? state.goals.map(g => ({ key: 'g:' + g.id, name: g.name, emoji: g.emoji || '⭐', color: '#3D9970' })).concat([{ key: 'g:', name: 'Just savings', emoji: '🐷', color: '#5B7FDB' }], [{ key: 'new', name: 'New goal', emoji: '＋', color: '#8A90A0' }])
        : state.categories.filter(c => (c.type === 'Income') === (kind === 'income')).slice().sort((a, b) => (counts[b.name] || 0) - (counts[a.name] || 0));
      sh.querySelector('#amt').innerHTML = amt ? `$${esc(amt)}` : '<small>$</small>0';
      sh.querySelector('#tiles').innerHTML = list.map(c => { const k = c.key != null ? c.key : c.name; return `<button class="cat ${pick === k ? 'on' : ''}" data-pick="${esc(k)}" ${c.amount != null ? `data-amt="${c.amount}"` : ''}>${icon(c, 40)}<span>${esc(c.name)}</span></button>`; }).join('')
        || `<div class="empty" style="grid-column:1/-1">${kind === 'bill' ? 'No bills yet. Add them in Plan.' : 'No categories yet.'}</div>`;
      sh.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
      sh.querySelectorAll('[data-date]').forEach(b => b.classList.toggle('on', b.dataset.date === date));
      sh.querySelector('#f-date').value = date;
      sh.querySelector('#what').placeholder = kind === 'income' ? 'e.g. Paycheck (optional)' : kind === 'bill' ? 'Bill name' : 'e.g. Trader Joe\'s (optional)';
      sh.querySelector('#whatwrap').classList.toggle('hide', kind === 'bill' || kind === 'save');
      sh.querySelector('#savehint').classList.toggle('hide', kind !== 'save');
    };
    const t = todayISO(), y = addDays(t, -1);
    openSheet(`<div class="sheethead"><div class="seg">${[['expense', 'Expense'], ['income', 'Income'], ['save', 'Save'], ['bill', 'Bill']].map(([k, l]) => `<button data-k="${k}">${l}</button>`).join('')}</div>
      <div class="amount num" id="amt" aria-live="polite"></div></div>
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(k => `<button class="key" data-key="${k}">${k}</button>`).join('')}</div>
      <div class="cats" id="tiles"></div>
      <p class="note hide" id="savehint">Pick the goal it's for. ${savCat ? `It also counts as saved this month (${esc(savCat.name)} budget).` : 'Tip: add a Savings category in Plan so it counts toward this month too.'}</p>
      <div class="field" id="whatwrap"><label>Note</label><input id="what" type="text" value="${esc(kind === 'bill' ? '' : e.what)}" autocomplete="off"></div>
      <div class="field"><label>Date</label><div class="chips"><button class="chip" data-date="${t}">Today</button><button class="chip" data-date="${y}">Yesterday</button>
        <input id="f-date" type="date" aria-label="Date" style="flex:1;min-width:140px;padding:7px 10px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:14px"></div></div>
      ${isNew ? '' : '<button class="btn danger" id="del">Delete</button>'}
      <div class="sticky"><button class="btn primary" id="save">${isNew ? 'Add' : 'Save'}</button></div>`, sh => {
      draw(sh);
      const press = k => { if (k === '⌫') amt = amt.slice(0, -1); else if (k === '.') { if (!amt.includes('.')) amt = (amt || '0') + '.'; }
        else if (!(amt.includes('.') && amt.split('.')[1].length >= 2) && amt.replace('.', '').length < 8) amt = amt === '0' ? k : amt + k;
        draw(sh); const a = sh.querySelector('#amt'); a.classList.remove('bump'); void a.offsetWidth; a.classList.add('bump'); };
      // visible + felt press: flash the key on touch (iPhone shows no press state by default), buzz on Android
      sh.querySelectorAll('[data-key]').forEach(b => {
        LG.pressable(b);
        b.onclick = () => press(b.dataset.key);
      });
      document.onkeydown = ev => { if (ev.target.tagName === 'INPUT') return; if (/^[0-9.]$/.test(ev.key)) press(ev.key); else if (ev.key === 'Backspace') press('⌫'); else if (ev.key === 'Enter') sh.querySelector('#save').click(); else if (ev.key === 'Escape') closeSheet(); };
      sh.querySelectorAll('.seg button').forEach(b => b.onclick = () => { kind = b.dataset.k; pick = ''; draw(sh); });
      sh.querySelector('#tiles').onclick = ev => { const b = ev.target.closest('[data-pick]'); if (!b) return;
        if (b.dataset.pick === 'new') { closeSheet(); return goalSheet(null); }
        pick = b.dataset.pick; if (b.dataset.amt && !amt) amt = String(+b.dataset.amt);
        if (kind === 'expense' && isNew && savCat && pick === savCat.name && state.goals.length) { kind = 'save'; pick = 'g:' + state.goals[0].id; toast('Saving: pick the goal it\'s for'); }
        draw(sh); };
      sh.querySelectorAll('[data-date]').forEach(b => b.onclick = () => { date = b.dataset.date; draw(sh); });
      sh.querySelector('#f-date').onchange = ev => { date = ev.target.value; draw(sh); };
      sh.querySelector('#save').onclick = () => {
        const a = parseFloat(amt);
        if (!isFinite(a) || a === 0) { const el = sh.querySelector('#amt'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); return toast('Type an amount'); }
        if (kind === 'save') {
          const g = state.goals.find(x => 'g:' + x.id === pick);
          if (!g && !savCat) return toast('Pick a goal');
          const log = savCat ? state.log.concat({ id: uid(), date, what: g ? g.name : 'Savings', category: savCat.name, amount: a }) : state.log;
          const goals = g ? state.goals.map(x => x.id === g.id ? { ...x, entries: (x.entries || []).concat({ id: uid(), date, amount: Math.round(a * 100) / 100, type: 'deposit' }) } : x) : state.goals;
          closeSheet(); return commit({ ...state, log, goals }, `🐷 ${money(a, true)} saved${g ? ' toward ' + g.name : ''}`);
        }
        if (!pick) return toast(kind === 'bill' ? 'Pick which bill' : 'Pick a category');
        const note = sh.querySelector('#what').value.trim();
        const item = kind === 'bill' ? { ...e, amount: a, what: pick, category: '', date } : { ...e, amount: a, what: note, category: pick, date };
        const log = isNew ? state.log.concat(item) : state.log.map(x => x.id === e.id ? item : x);
        closeSheet(); commit({ ...state, log }, isNew ? `${kind === 'income' ? 'Income' : kind === 'bill' ? pick + ' paid' : 'Expense'} · ${money(a, true)} added` : 'Saved');
      };
      const del = sh.querySelector('#del'); if (del) del.onclick = () => { closeSheet(); commit({ ...state, log: state.log.filter(x => x.id !== e.id) }, 'Deleted'); };
    });
  }

  function billSheet(b) {
    const isNew = !b; b = b || { id: uid(), name: '', amount: null, firstDue: todayISO(), freq: 'Monthly' };
    openSheet(`<h3>${isNew ? 'Add a bill' : 'Edit bill'}</h3>
      <div class="field"><label>Bill</label><input id="b-name" type="text" value="${esc(b.name)}" placeholder="e.g. Phone"></div>
      <div class="twocol"><div class="field"><label>Amount</label><input id="b-amt" type="text" inputmode="decimal" value="${b.amount == null ? '' : b.amount}"></div>
      <div class="field"><label>How often</label><select id="b-freq">${E.FREQS.map(f => `<option ${f === b.freq ? 'selected' : ''}>${f}</option>`).join('')}</select></div></div>
      <div class="field"><label>Any date it's due</label><input id="b-date" type="date" value="${esc(b.firstDue)}"></div>
      ${isNew ? '' : '<button class="btn danger" id="b-del">Delete bill</button>'}<div class="sticky"><button class="btn primary" id="b-save">${isNew ? 'Add bill' : 'Save'}</button></div>`, sh => {
      sh.querySelector('#b-save').onclick = () => {
        const name = sh.querySelector('#b-name').value.trim(), a = parseFloat(sh.querySelector('#b-amt').value.replace(/[$,\s]/g, ''));
        if (!name) return sh.querySelector('#b-name').focus();
        if (state.bills.some(x => x.id !== b.id && x.name.toLowerCase() === name.toLowerCase())) return toast('Each bill needs its own name');
        if (name.toLowerCase() === 'bills' || state.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) return toast("That's already a category name");
        const item = { ...b, name, amount: isFinite(a) ? a : 0, freq: sh.querySelector('#b-freq').value, firstDue: sh.querySelector('#b-date').value || todayISO() };
        const log = isNew || b.name === name ? state.log : state.log.map(e => (e.what || '').toLowerCase() === b.name.toLowerCase() ? { ...e, what: name } : e);
        closeSheet(); commit({ ...state, log, bills: isNew ? state.bills.concat(item) : state.bills.map(x => x.id === b.id ? item : x) }, 'Bill saved');
      };
      const del = sh.querySelector('#b-del'); if (del) del.onclick = () => { closeSheet(); commit({ ...state, bills: state.bills.filter(x => x.id !== b.id) }, 'Bill deleted'); };
    });
  }

  function catSheet(c, type) {
    const isNew = !c; c = c || { id: uid(), name: '', type: type || 'Spend', budget: null, emoji: type === 'Income' ? '💵' : '🛒', color: COLORS[state.categories.length % COLORS.length] };
    let emoji = c.emoji, color = c.color;
    openSheet(`<h3>${isNew ? 'Add' : 'Edit'} ${c.type === 'Income' ? 'income type' : 'category'}</h3>
      <div class="field"><label>Name</label><input id="c-name" type="text" value="${esc(c.name)}"></div>
      ${c.type === 'Income' ? '' : `<div class="field"><label>Monthly budget</label><input id="c-bud" type="text" inputmode="decimal" value="${c.budget == null ? '' : c.budget}" placeholder="$0"></div>`}
      <div class="field"><label>Icon</label><div class="emojis">${EMOJI_PICK.map(x => `<button class="emo ${x === emoji ? 'on' : ''}" data-e="${x}">${x}</button>`).join('')}</div></div>
      <div class="field"><label>Colour</label><div class="swatches">${COLORS.map(x => `<button class="swatch ${x === color ? 'on' : ''}" data-c="${x}" style="background:${x}" aria-label="colour"></button>`).join('')}</div></div>
      ${isNew ? '' : '<button class="btn danger" id="c-del">Delete</button><p class="note">Renaming keeps every entry. Deleting leaves its entries as "Not sorted yet".</p>'}
      <div class="sticky"><button class="btn primary" id="c-save">Save</button></div>`, sh => {
      sh.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { emoji = b.dataset.e; sh.querySelectorAll('[data-e]').forEach(x => x.classList.toggle('on', x === b)); });
      sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; sh.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); });
      sh.querySelector('#c-save').onclick = () => {
        const name = sh.querySelector('#c-name').value.trim(); if (!name) return sh.querySelector('#c-name').focus();
        if (name.toLowerCase() === 'bills' || state.categories.some(x => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase()) || state.bills.some(b => b.name.toLowerCase() === name.toLowerCase())) return toast('That name is already used');
        const bud = sh.querySelector('#c-bud'), item = { ...c, name, emoji, color, budget: bud ? (parseFloat(bud.value.replace(/[$,\s]/g, '')) || 0) : null };
        const log = isNew || c.name === name ? state.log : state.log.map(e => e.category === c.name ? { ...e, category: name } : e);
        closeSheet(); commit({ ...state, log, categories: isNew ? state.categories.concat(item) : state.categories.map(x => x.id === c.id ? item : x) }, 'Saved');
      };
      const del = sh.querySelector('#c-del'); if (del) del.onclick = () => { closeSheet(); commit({ ...state, categories: state.categories.filter(x => x.id !== c.id) }, 'Deleted'); };
    });
  }

  const INVEST_NOTE = 'Investments rise and fall. This only estimates steady growth so the goal moves; it is not a forecast. Match your balance from each statement.', SAV_NOTE = 'Use the APY your bank shows for this account. If it changes, update it here.';
  function goalSheet(g) {
    const G = window.PBGoals, t = todayISO(), isNew = !g;
    g = g || { id: uid(), name: '', emoji: '⭐', target: null, date: '', apy: 0, kind: 'savings', entries: [] };
    let emoji = g.emoji, kind = g.kind || 'savings';
    const st = isNew ? null : G.status(g, t);
    const hist = isNew ? '' : (g.entries || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8).map(e =>
      `<div class="row" style="min-height:44px"><div class="main"><div class="t" style="font-size:14px">${e.type === 'set' ? 'Matched to bank balance' : e.type === 'withdraw' ? 'Took out' : 'Added'}</div><div class="s">${shortDate(e.date)}</div></div><span class="amt num" style="${e.type === 'withdraw' ? 'color:var(--bad)' : ''}">${e.type === 'withdraw' ? '-' : e.type === 'set' ? '= ' : '+'}${money(e.amount, true)}</span></div>`).join('');
    const rateLabel = () => kind === 'invest' ? 'Expected yearly growth % (estimate)' : 'Interest rate (APY %)';
    openSheet(`<h3>${isNew ? 'New goal' : esc(g.emoji + ' ' + g.name)}</h3>
      ${st ? `<div class="hero" style="margin:0 0 6px;padding:14px 16px"><div class="k">${g.apy ? 'Estimated balance today' : 'Saved'}</div><div class="big num" style="font-size:34px">${money(st.balance, true)}</div>
        <div class="line">${st.interest > 0 ? `includes <b style="color:var(--good)">${money(st.interest, true)}</b> interest${st.matched ? ' since you matched it on ' + shortDate(st.matched) : ''}` : 'No interest yet'}</div></div>
        <div class="twocol"><button class="btn" id="g-match" style="margin:6px 0">🏦 Match my balance</button><button class="btn" id="g-out" style="margin:6px 0">Take money out</button></div>` : ''}
      <div class="field"><label>Goal</label><input id="g-name" type="text" value="${esc(g.name)}" placeholder="e.g. Emergency fund"></div>
      <div class="twocol"><div class="field"><label>Target</label><input id="g-t" type="text" inputmode="decimal" value="${g.target == null ? '' : g.target}" placeholder="$0"></div>
      ${isNew ? '<div class="field"><label>Saved so far</label><input id="g-s" type="text" inputmode="decimal" placeholder="$0"></div>' : `<div class="field"><label>By (optional)</label><input id="g-d" type="date" value="${esc(g.date)}"></div>`}</div>
      ${isNew ? '<div class="field"><label>By (optional)</label><input id="g-d" type="date" value=""></div>' : ''}
      <div class="field"><label>Where is this money?</label><div class="seg" style="margin:0">${[['savings', '🏦 Savings account'], ['invest', '📈 Investing / retirement']].map(([k, l]) => `<button data-kind="${k}" class="${kind === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="field"><label id="g-rl">${rateLabel()}</label><input id="g-apy" type="text" inputmode="decimal" value="${g.apy ? g.apy : ''}" placeholder="e.g. 4.1 (leave blank for none)"></div>
      <p class="note" id="g-rnote">${kind === 'invest' ? INVEST_NOTE : SAV_NOTE}</p>
      <div class="field"><label>Icon</label><div class="emojis">${['⭐', '🛟', '✈️', '🚗', '🏠', '🎓', '💍', '🎁', '🐷', '🏖️', '👶', '💻', '📈', '🏦'].map(x => `<button class="emo ${x === emoji ? 'on' : ''}" data-e="${x}">${x}</button>`).join('')}</div></div>
      ${hist ? `<h2>History</h2><div class="card">${hist}</div>` : ''}
      ${isNew ? '' : '<button class="btn danger" id="g-del">Delete goal</button>'}<div class="sticky"><button class="btn primary" id="g-save">Save</button></div>`, sh => {
      sh.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { emoji = b.dataset.e; sh.querySelectorAll('[data-e]').forEach(x => x.classList.toggle('on', x === b)); });
      sh.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; sh.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('on', x === b));
        sh.querySelector('#g-rl').textContent = rateLabel(); sh.querySelector('#g-rnote').textContent = kind === 'invest' ? INVEST_NOTE : SAV_NOTE; });
      const n = id => { const el = sh.querySelector(id); return el ? parseFloat(el.value.replace(/[$,%\s]/g, '')) || 0 : 0; };
      sh.querySelector('#g-save').onclick = () => {
        const name = sh.querySelector('#g-name').value.trim(); if (!name) return sh.querySelector('#g-name').focus();
        const apy = Math.min(50, Math.max(0, n('#g-apy')));
        let entries = g.entries || [];
        if (isNew && n('#g-s') > 0) entries = [{ id: uid(), date: t, amount: n('#g-s'), type: 'deposit' }];
        const item = { ...g, name, emoji, kind, apy, target: n('#g-t'), date: sh.querySelector('#g-d').value, entries };
        delete item.saved;
        closeSheet(); commit({ ...state, goals: isNew ? state.goals.concat(item) : state.goals.map(x => x.id === g.id ? item : x) }, 'Goal saved');
      };
      const del = sh.querySelector('#g-del'); if (del) del.onclick = () => { closeSheet(); commit({ ...state, goals: state.goals.filter(x => x.id !== g.id) }, 'Goal deleted'); };
      const mb = sh.querySelector('#g-match'); if (mb) mb.onclick = () => amountSheet(g, 'set');
      const ob = sh.querySelector('#g-out'); if (ob) ob.onclick = () => amountSheet(g, 'withdraw');
    });
  }
  // Savings hub (Home > Budgets > Savings): this month's saving, goals with interest, recent contributions
  function savingsSheet(catId) {
    const G = window.PBGoals, t = todayISO(), cat = state.categories.find(c => c.id === catId) || state.categories.find(c => /saving/i.test(c.name));
    const v = E.monthView(state, month, t), row = v.categories.find(c => c.name === (cat && cat.name)) || { spent: 0, budget: 0 };
    const goals = state.goals.map(g => ({ g, st: G.status(g, t) })), inGoals = goals.reduce((a, x) => a + x.st.balance, 0), interest = goals.reduce((a, x) => a + Math.max(0, x.st.interest), 0);
    // one contribution is usually two records (logged in Savings + added to a goal): show it once
    const goalItems = state.goals.flatMap(g => (g.entries || []).filter(e => e.type !== 'set').map(e => ({ date: e.date, amount: e.type === 'withdraw' ? -e.amount : e.amount, name: g.name, label: g.emoji + ' ' + g.name, sub: e.type === 'withdraw' ? 'Taken out' : 'Added to goal' })));
    const logItems = state.log.filter(e => cat && e.category === cat.name && e.date).map(e => ({ date: e.date, amount: e.amount, name: e.what, label: e.what || cat.name, sub: 'Logged in ' + cat.name }));
    const used = new Set();
    goalItems.forEach(gi => { const k = logItems.findIndex((li, i) => !used.has(i) && li.date === gi.date && Math.abs(li.amount - gi.amount) < 0.005 && (li.name || '').toLowerCase() === gi.name.toLowerCase());
      if (k >= 0) { used.add(k); gi.sub = 'Added to goal · logged in ' + cat.name; } });
    const recent = goalItems.concat(logItems.filter((_, i) => !used.has(i))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    const goalRows = goals.map(({ g, st }) => `<div class="row tap" data-sg="${g.id}"><span class="ico" style="background:var(--good-bg)">${esc(g.emoji || '⭐')}</span><div class="main"><div class="t">${esc(g.name)}</div>
      <div class="s">${g.apy ? `${+g.apy}% ${g.kind === 'invest' ? 'growth est.' : 'APY'}` : 'No interest rate'}${st.interest > 0 ? ` · <span style="color:var(--good);font-weight:700">+${money(st.interest, true)}</span>` : ''}</div></div>
      <span class="amt num">${money(st.balance)}</span><button class="pay" data-sfund="${g.id}" style="margin-left:4px">＋</button></div>`).join('');
    openSheet(`<h3>${esc(cat ? cat.emoji + ' ' + cat.name : '🐷 Savings')}</h3>
      <div class="hero" style="margin:0 0 4px;padding:14px 16px"><div class="trio" style="border:0;margin:0;padding:0">
        <div><div class="k">Saved in ${MON[E.parse(month).m - 1].slice(0, 3)}</div><div class="v num">${money(row.spent)}</div><div class="s">of ${money(row.budget)} budget</div></div>
        <div><div class="k">In goals</div><div class="v num">${money(inGoals)}</div><div class="s">${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}</div></div>
        <div><div class="k">Interest</div><div class="v num" style="color:var(--good)">${money(interest, true)}</div><div class="s">estimated</div></div></div></div>
      <button class="btn primary" data-sadd="1">＋ Add a contribution</button>
      <h2>Goals <button data-snew="1">＋ New goal</button></h2>
      <div class="card">${goalRows || '<div class="empty">No goals yet. Add one to track an emergency fund, a trip or retirement, with its interest rate.</div>'}</div>
      <p class="note">Tap a goal to change its target, date or APY, match it to your bank balance, or take money out.</p>
      <h2>Recent contributions</h2>
      <div class="card">${recent.map(r => `<div class="row" style="min-height:48px"><div class="main"><div class="t" style="font-size:15px">${esc(r.label)}</div><div class="s">${shortDate(r.date)} · ${esc(r.sub)}</div></div><span class="amt num" style="${r.amount < 0 ? 'color:var(--bad)' : 'color:var(--good)'}">${r.amount < 0 ? '-' : '+'}${money(Math.abs(r.amount), true)}</span></div>`).join('') || '<div class="empty">Nothing saved yet.</div>'}</div>
      <div class="sticky"><button class="btn" data-sedit="1">✏️ Edit savings budget</button></div>`, sh => {
      sh.addEventListener('click', ev => {
        const f = ev.target.closest('[data-sfund]'); if (f) { ev.stopPropagation(); return contributionSheet(f.dataset.sfund); }
        const g = ev.target.closest('[data-sg]'); if (g) return goalSheet(state.goals.find(x => x.id === g.dataset.sg));
        if (ev.target.closest('[data-sadd]')) return contributionSheet(null);
        if (ev.target.closest('[data-snew]')) return goalSheet(null);
        if (ev.target.closest('[data-sedit]') && cat) return catSheet(cat);
      });
    });
  }
  // one contribution: logged in the Savings category (so it counts as saved this month) and, optionally, added to a goal
  function contributionSheet(goalId) {
    const cat = state.categories.find(c => c.type !== 'Income' && /saving/i.test(c.name));
    let pickGoal = goalId || (state.goals[0] ? state.goals[0].id : '');
    const chips = () => [['', 'Just savings'], ...state.goals.map(g => [g.id, g.emoji + ' ' + g.name])].map(([id, l]) => `<button class="chip ${pickGoal === id ? 'on' : ''}" data-cg="${id}">${esc(l)}</button>`).join('');
    openSheet(`<h3>Add a contribution</h3>
      <div class="field"><label>Amount</label><input id="ca" type="text" inputmode="decimal" placeholder="$0" style="font-size:24px;font-weight:700"></div>
      <div class="field"><label>Toward</label><div class="chips" id="cgs">${chips()}</div></div>
      <div class="field"><label>Date</label><input id="cd" type="date" value="${todayISO()}"></div>
      ${cat ? `<p class="note">It's logged in ${esc(cat.name)}, so it counts as saved this month.</p>` : '<p class="note">Tip: add a Savings category in Plan so contributions count toward this month too.</p>'}
      <div class="sticky"><button class="btn primary" id="csave">Add contribution</button></div>`, sh => {
      setTimeout(() => sh.querySelector('#ca').focus(), 200);
      sh.querySelector('#cgs').onclick = ev => { const b = ev.target.closest('[data-cg]'); if (!b) return; pickGoal = b.dataset.cg; sh.querySelector('#cgs').innerHTML = chips(); };
      sh.querySelector('#csave').onclick = () => {
        const a = parseFloat(sh.querySelector('#ca').value.replace(/[$,\s]/g, '')), d = sh.querySelector('#cd').value || todayISO();
        if (!isFinite(a) || a <= 0) return sh.querySelector('#ca').focus();
        const g = state.goals.find(x => x.id === pickGoal);
        const log = cat ? state.log.concat({ id: uid(), date: d, what: g ? g.name : 'Savings', category: cat.name, amount: a }) : state.log;
        const goals = g ? state.goals.map(x => x.id === g.id ? { ...x, entries: (x.entries || []).concat({ id: uid(), date: d, amount: Math.round(a * 100) / 100, type: 'deposit' }) } : x) : state.goals;
        closeSheet(); commit({ ...state, log, goals }, `${money(a, true)} saved${g ? ' toward ' + g.name : ''}`);
      };
    });
  }
  function fundSheet(g) { amountSheet(g, 'deposit'); }
  // add to a goal, take money out, or match it to the real balance the bank shows
  function amountSheet(g, type) {
    const sav = state.categories.find(c => c.type !== 'Income' && /saving/i.test(c.name)), st = window.PBGoals.status(g, todayISO());
    const title = type === 'set' ? 'Match my balance' : type === 'withdraw' ? 'Take money out' : 'Add to ' + g.name;
    openSheet(`<h3>${esc(g.emoji)} ${esc(title)}</h3>
      ${type === 'set' ? `<p class="note">Type the balance your bank or account shows right now. The goal jumps to that number and keeps earning interest from there. (The app estimates ${money(st.balance, true)}.)</p>` : ''}
      <div class="field"><label>${type === 'set' ? 'Balance today' : 'Amount'}</label><input id="fa" type="text" inputmode="decimal" placeholder="$0" style="font-size:24px;font-weight:700"></div>
      <div class="field"><label>Date</label><input id="fd" type="date" value="${todayISO()}"></div>
      ${type === 'deposit' && sav ? `<label class="note" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="flog" checked style="width:20px;height:20px"> Also log it in ${esc(sav.name)}, so it counts as saved this month</label>` : ''}
      <div class="sticky"><button class="btn primary" id="fsave">${type === 'set' ? 'Match balance' : type === 'withdraw' ? 'Take out' : 'Add'}</button></div>`, sh => {
      setTimeout(() => sh.querySelector('#fa').focus(), 200);
      sh.querySelector('#fsave').onclick = () => {
        const a = parseFloat(sh.querySelector('#fa').value.replace(/[$,\s]/g, '')), d = sh.querySelector('#fd').value || todayISO();
        if (!isFinite(a) || a < 0 || (a === 0 && type !== 'set')) return sh.querySelector('#fa').focus();
        const goals = state.goals.map(x => x.id === g.id ? { ...x, entries: (x.entries || []).concat({ id: uid(), date: d, amount: Math.round(a * 100) / 100, type }) } : x);
        const lg = sh.querySelector('#flog');
        const log = lg && lg.checked ? state.log.concat({ id: uid(), date: d, what: g.name, category: sav.name, amount: a }) : state.log;
        closeSheet(); commit({ ...state, goals, log }, type === 'set' ? `${g.name} matched to ${money(a, true)}` : type === 'withdraw' ? `${money(a, true)} taken out` : `${money(a, true)} added to ${g.name}`);
      };
    });
  }
  function settingsSheet() {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const th = state.settings.theme;
    openSheet(`<h3>Settings</h3>
      <h2 style="margin-top:6px">Your data</h2>
      <p class="note">🔒 Everything stays on this device: no account, no bank login, nothing sent anywhere. ${meta.lastBackup ? 'Last backup ' + new Date(meta.lastBackup).toLocaleDateString() + '.' : 'No backup yet.'}</p>
      <button class="btn primary" data-s="backup">💾 Back up now</button>
      <button class="btn" data-s="restore">Restore from a backup</button>
      <button class="btn" data-s="csv">Export activity (CSV for Excel or Sheets)</button>
      <input type="file" id="restoreFile" accept=".json,application/json" class="hide">
      <h2>Appearance</h2><div class="seg">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="${th === k ? 'on' : ''}" data-th="${k}">${l}</button>`).join('')}</div>
      ${LG.themes().length > 1 ? `<h2>Look</h2><div class="looks">${LG.themes().map(k => { const t = LOOKS[k] || { name: k, sub: '', dots: [] };
        return `<button class="look ${(document.documentElement.dataset.skin === k) ? 'on' : ''}" data-look="${k}"><span class="lookdots">${t.dots.map(c => `<i style="background:${c}"></i>`).join('')}</span><b>${esc(t.name)}</b><small>${esc(t.sub)}</small></button>`; }).join('')}</div>` : ''}
      <h2>Home</h2><div class="seg">${[['full', 'Everything'], ['simple', 'Simple']].map(([k, l]) => `<button class="${(state.settings.simple ? 'simple' : 'full') === k ? 'on' : ''}" data-hm="${k}">${l}</button>`).join('')}</div>
      <p class="note">Simple shows today's money, the next bill and the afford check, with calmer visuals (no texture or motion).</p>
      <h2>Install</h2>
      <p class="note">${standalone ? '✓ Installed on your Home Screen.' : ios ? 'In Safari, tap <b>Share</b> then <b>Add to Home Screen</b>. Please do: iPhone keeps an app\'s data safe only when it\'s on the Home Screen.' : 'Open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.'}</p>
      <h2>Start over</h2>
      <button class="btn" data-s="catchup">Catch up on missed days</button>
      <button class="btn" data-s="freshstart">Start fresh from today</button>
      <button class="btn" data-s="demo">${SAMPLE_FULL ? 'Load the sample household' : 'Use suggested budgets'}</button>
      <button class="btn danger" data-s="fresh">Clear everything</button>
      <div class="signoff"><img src="logo-160.png" alt="LayerGryph" width="48" height="48"><div><b>Budget Planner</b> by LAYER<span style="color:var(--gold)">GRYPH</span><br><span>Smarter sheets. Better systems.</span></div></div>
      <p class="note" style="text-align:center">Works offline · one-time purchase · no account<br>A budgeting tool, not financial advice.</p>
      <div class="sticky"><button class="btn primary" data-s="done">Done</button></div>`, sh => {
      sh.onclick = async ev => {
        const hm = ev.target.closest('[data-hm]');
        if (hm) { state.settings.simple = hm.dataset.hm === 'simple'; forceSimple = false; await S.save(state); sh.querySelectorAll('[data-hm]').forEach(x => x.classList.toggle('on', x === hm)); return render(); }
        const lk = ev.target.closest('[data-look]');
        if (lk) { state.settings.skin = lk.dataset.look; await S.save(state); applyTheme(); sh.querySelectorAll('[data-look]').forEach(x => x.classList.toggle('on', x === lk)); return render(); }
        const b = ev.target.closest('[data-s],[data-th]'); if (!b) return;
        if (b.dataset.s === 'done') return closeSheet();
        if (b.dataset.th) { state.settings.theme = b.dataset.th; await S.save(state); applyTheme(); sh.querySelectorAll('[data-th]').forEach(x => x.classList.toggle('on', x === b)); return render(); }
        const s = b.dataset.s;
        if (s === 'backup') return doBackup();
        if (s === 'freshstart') return freshSheet();
        if (s === 'catchup') return catchUpSheet();
        if (s === 'csv') return S.download(S.logCsv(state), `budget-planner-activity-${todayISO()}.csv`);
        if (s === 'restore') { const f = sh.querySelector('#restoreFile'); f.onchange = async () => { try { const st = upgrade(S.parseBackup(await f.files[0].text())); closeSheet(); await commit(st, 'Restored from backup'); } catch (e) { toast(e.message); } }; return f.click(); }
        if (s === 'demo') { if (state.log.length && !confirm('Replace your data with the sample household? You can undo right after.')) return; closeSheet(); return commit(demoState(), 'Sample household loaded'); }
        if (s === 'fresh') { if (!confirm('Clear everything? Back up first if you want to keep it. You can undo right after.')) return; closeSheet(); return commit(starterState(), 'Cleared'); }
      };
    });
  }

  function daySheet(d) {
    const v = E.monthView(state, E.monthStart(d), todayISO());
    const items = v.entries.filter(e => e.date === d).sort((a, b) => (b.type === 'Spend') - (a.type === 'Spend') || b.amount - a.amount);
    const spent = items.filter(e => e.type === 'Spend').reduce((t, e) => t + e.amount, 0), inc = items.filter(e => e.type === 'Income').reduce((t, e) => t + e.amount, 0);
    openSheet(`<h3>${esc(dayName(d))}</h3>
      <div class="hero" style="margin:0 0 12px;padding:14px 16px"><div class="trio" style="border:0;margin:0;padding:0;grid-template-columns:1fr 1fr">
        <div><div class="k">Spent</div><div class="v num">${money(spent, true)}</div></div><div><div class="k">Came in</div><div class="v num">${money(inc, true)}</div></div></div></div>
      <div class="card">${items.map(entryRow).join('') || '<div class="empty">Nothing logged on this day.</div>'}</div>
      <div class="sticky"><button class="btn primary" data-day-add="${d}">＋ Add for this day</button></div>`, sh => {
      sh.addEventListener('click', ev => {
        const r = ev.target.closest('[data-act=edit]'); if (r) { const e = state.log.find(x => x.id === r.dataset.id); return entrySheet(e); }
        const a = ev.target.closest('[data-day-add]'); if (a) return entrySheet({ id: uid(), date: a.dataset.dayAdd, what: '', category: '', amount: null, _new: true });
      });
    });
  }

  // ---------- onboarding ----------
  function onboarding() {
    const slides = [
      ['💸', 'Know what\'s left to spend', 'Log a purchase in two taps. Budget Planner keeps your bills back and tells you what you can really spend, today and this month.'],
      ['🔒', 'Private by design', 'No account. No bank login. No subscription. Your budget stays on this phone and works offline. Back it up to a file anytime.'],
      ['🚀', 'Ready when you are', SAMPLE_FULL ? 'Start with your own numbers, or explore with a sample household first.' : 'Start from scratch, or with suggested monthly budgets you can change.']];
    let i = 0;
    const el = document.createElement('div'); el.className = 'onb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Welcome to LayerGryph Budget Planner');
    const draw = () => { const [art, h, p] = slides[i];
      el.innerHTML = `<div class="onbmark"><img src="logo-400.png" alt="LayerGryph" width="88" height="88"><div class="wm">LAYER<b>GRYPH</b></div><div class="tag">BUDGET PLANNER</div></div>
        <div class="art"><div><div style="font-size:72px" class="pop">${art}</div><h1>${h}</h1><p>${p}</p></div></div>
        <div class="dots">${slides.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        ${i < 2 ? '<button class="btn primary" data-o="next">Continue</button>' : '<button class="btn primary" data-o="fresh">Start my budget</button><button class="btn" data-o="demo">' + (SAMPLE_FULL ? 'Explore the sample first' : 'Start with suggested budgets') + '</button>'}`; };
    el.onclick = async ev => { const b = ev.target.closest('[data-o]'); if (!b) return;
      if (b.dataset.o === 'next') { i++; return draw(); }
      state = b.dataset.o === 'demo' ? demoState() : starterState(); state.settings.onboarded = true; await S.save(state); el.remove(); tab = b.dataset.o === 'demo' ? 'home' : 'plan'; planSeg = 'budgets'; render();
      toast(b.dataset.o === 'demo' ? 'Sample household loaded' : 'Set a monthly budget for each category'); };
    draw(); document.body.appendChild(el);
  }

  // ---------- data actions ----------
  // RELEASE SWITCH (owner, 2026-11-29): the full sample household (purchases, bills, goals, history) is for OUR testing only.
  // Before selling, set SAMPLE_FULL = false: the sample then loads only preset budget limits for each category.
  const SAMPLE_FULL = false;   // release build
  function demoState() {
    if (!SAMPLE_FULL) {
      const s = starterState(), budgets = Object.fromEntries(window.PB_DEMO.categories.map(c => [c.name, c.budget]));
      s.categories.forEach(c => { if (c.type !== 'Income' && budgets[c.name] != null) c.budget = budgets[c.name]; });
      const have = new Set(s.categories.map(c => c.name));
      window.PB_DEMO.categories.filter(c => c.type !== 'Income' && !have.has(c.name) && c.budget).forEach((c, i) =>
        s.categories.push({ id: uid(), name: c.name, type: 'Spend', budget: c.budget, emoji: guessEmoji(c.name), color: COLORS[(i + 3) % COLORS.length] }));
      return s;
    }
    const d = JSON.parse(JSON.stringify(window.PB_DEMO)), t = E.parse(todayISO()), shift = (t.y * 12 + t.m) - (2026 * 12 + 11);
    d.log.forEach(e => { const p = E.parse(e.date); if (!p) return; const k = p.y * 12 + p.m - 1 + shift, y = Math.floor(k / 12), m = k % 12 + 1; e.date = E.iso(y, m, Math.min(p.d, E.daysIn(y, m))); });
    // five earlier months of history so Insights has trends to show (same household, amounts varied a little)
    const base = d.log.filter(e => E.parse(e.date)), hist = [];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let back = 1; back <= 5; back++) base.forEach(e => {
      const p = E.parse(e.date), k = p.y * 12 + p.m - 1 - back, y = Math.floor(k / 12), m = k % 12 + 1;
      const isBill = d.bills.some(b => b.name.toLowerCase() === (e.what || '').toLowerCase()), isInc = /pay|income|babysit/i.test(e.category || '');
      const amt = isBill || isInc ? e.amount : Math.round(e.amount * (0.75 + rnd() * 0.5) * 100) / 100;
      if (!isBill && !isInc && rnd() < 0.15) return;                         // not every purchase happens every month
      hist.push({ ...e, id: 'h' + back + e.id, date: E.iso(y, m, Math.min(p.d, E.daysIn(y, m))), amount: amt });
    });
    d.log = hist.concat(d.log);
    const s = upgrade({ ...S.blank(), ...d, settings: { ...(state ? state.settings : {}), onboarded: true } });
    const mAgo = k => addMonths(E.monthStart(todayISO()), -k);
    s.goals = [
      { id: uid(), name: 'Emergency fund', emoji: '🛟', target: 5000, date: addMonths(E.monthStart(todayISO()), 12), apy: 4.1, kind: 'savings',
        entries: [{ id: uid(), date: mAgo(11), amount: 600, type: 'deposit' }].concat([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(k => ({ id: uid(), date: mAgo(k), amount: 100, type: 'deposit' }))) },
      { id: uid(), name: 'Summer trip', emoji: '🏖️', target: 1200, date: addMonths(E.monthStart(todayISO()), 7), apy: 0, kind: 'savings',
        entries: [3, 2, 1, 0].map(k => ({ id: uid(), date: mAgo(k), amount: 112.5, type: 'deposit' })) }];
    const H = 36e5, now = Date.now();
    s.wishes = [{ id: uid(), what: 'New headphones', amount: 79, at: now - 30 * H }, { id: uid(), what: 'Throw blanket', amount: 34, at: now - 3 * H },
      { id: uid(), what: 'Phone case', amount: 25, at: now - 72 * H, done: 'letgo', doneAt: now - 40 * H }];
    return s;
  }
  function starterState() {
    const s = S.blank();
    [['Groceries', '🛒'], ['Gas & Transport', '⛽'], ['Dining Out', '🍽️'], ['Shopping', '🛍️'], ['Health', '💊'], ['Entertainment', '🎬'], ['Home', '🏠'], ['Savings', '🐷'], ['Miscellaneous', '📦']]
      .forEach(([n, em], i) => s.categories.push({ id: uid(), name: n, type: 'Spend', budget: null, emoji: em, color: COLORS[i % COLORS.length] }));
    [['Paycheck', '💼'], ['Other Income', '💵']].forEach(([n, em], i) => s.categories.push({ id: uid(), name: n, type: 'Income', budget: null, emoji: em, color: COLORS[(i + 9) % COLORS.length] }));
    return upgrade({ ...s, settings: { ...(state ? state.settings : {}), onboarded: true } });
  }
  async function doBackup() {
    S.download(S.backupBlob(state), `budget-planner-backup-${todayISO()}.json`);
    meta.lastBackup = new Date().toISOString(); await S.setMeta({ lastBackup: meta.lastBackup }); render(); toast('Backup saved to your downloads');
  }
  function billsIcs() {
    const pad2 = n => String(n).padStart(2, '0'), d = s => s.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LayerGryph//Budget Planner//EN', 'CALSCALE:GREGORIAN'];
    for (const b of state.bills) {
      const p = E.parse(b.firstDue); if (!p) continue;
      const next = addDays(b.firstDue, 1), every = E.FREQ_MONTHS[b.freq] || 1;
      lines.push('BEGIN:VEVENT', `UID:${b.id}@pocket-budget`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(b.firstDue)}`, `DTEND;VALUE=DATE:${d(next)}`,
        `RRULE:FREQ=MONTHLY;INTERVAL=${every}${p.d > 28 ? ';BYMONTHDAY=-1' : ''}`, `SUMMARY:Pay ${b.name.replace(/[,;]/g, ' ')} (${money(+b.amount || 0, true)})`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Bill due tomorrow', 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  }

  // ---------- events ----------
  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act],[data-tab]'); if (!el || layer.contains(el) || el.closest('.onb')) return;
    const act = el.dataset.act;
    if (!act && el.dataset.tab) { tab = el.dataset.tab; query = ''; filter = 'all'; window.scrollTo(0, 0); return render(); }
    if (act === 'go') { tab = el.dataset.tab; if (el.dataset.seg) planSeg = el.dataset.seg; window.scrollTo(0, 0); return render(); }
    if (act === 'prev' || act === 'next') { month = addMonths(month, act === 'prev' ? -1 : 1); return render(); }
    if (act === 'seg') { planSeg = el.dataset.seg; return render(); }
    if (act === 'filter') { filter = el.dataset.f; return render(); }
    if (act === 'chartm') { chartMonth = el.dataset.m; return render(); }
    if (act === 'prev' || act === 'next') chartMonth = null;
    if (act === 'theme') { state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; await S.save(state); return render(); }
    if (act === 'settings') return settingsSheet();
    if (act === 'sort') return sortSheet();
    if (act === 'afford') return affordSheet();
    if (act === 'fresh') return freshSheet();
    if (act === 'catchup') return catchUpSheet();
    if (act === 'freshno') { return commit({ ...state, settings: { ...state.settings, freshSnooze: todayISO() } }); }
    if (act === 'fullhome') { forceSimple = false; return commit({ ...state, settings: { ...state.settings, simple: false } }, 'Showing everything. Switch back in Settings.'); }
    if (act === 'wishgo') { const w = state.wishes.find(x => x.id === el.dataset.id); return commit({ ...state, wishes: state.wishes.map(x => x.id === w.id ? { ...x, done: 'letgo', doneAt: Date.now() } : x) }, `Let go. ${money(w.amount, true)} stays with you.`); }
    if (act === 'wishbuy') { const w = state.wishes.find(x => x.id === el.dataset.id); state = { ...state, wishes: state.wishes.map(x => x.id === w.id ? { ...x, done: 'bought', doneAt: Date.now() } : x) }; await S.save(state); render();
      return entrySheet({ id: uid(), date: todayISO(), what: w.what, category: '', amount: w.amount, _new: true }); }
    if (act === 'pay') {
      const b = state.bills.find(x => x.id === el.dataset.id), v = E.monthView(state, month, todayISO()).bills.find(x => x.id === b.id);
      const t = todayISO(), date = E.monthStart(t) === month ? t : v.due;
      return commit({ ...state, log: state.log.concat({ id: uid(), date, what: b.name, category: '', amount: +b.amount }) }, `✓ ${b.name} marked paid`);
    }
    if (act === 'edit') return entrySheet(state.log.find(x => x.id === el.dataset.id));
    if (act === 'bill') return billSheet(state.bills.find(x => x.id === el.dataset.id));
    if (act === 'cat') return catSheet(state.categories.find(x => x.id === el.dataset.id), el.dataset.type);
    if (act === 'savings') return savingsSheet(el.dataset.id);
    if (act === 'contrib') { ev.stopPropagation(); return entrySheet({ id: uid(), date: todayISO(), what: '', category: '', amount: null, goalId: el.dataset.id, _new: true }, 'save'); }
    if (act === 'savenow') return entrySheet(null, 'save');
    if (act === 'goal') return goalSheet(state.goals.find(x => x.id === el.dataset.id));
    if (act === 'fund') { ev.stopPropagation(); return fundSheet(state.goals.find(x => x.id === el.dataset.id)); }
    if (act === 'backup') return doBackup();
    if (act === 'ics' || act === 'icsnew') { S.download(billsIcs(), 'budget-planner-bills.ics'); return commit({ ...state, settings: { ...state.settings, icsSig: K.billsSig(state.bills), icsSnooze: '' } }, act === 'icsnew' ? 'Calendar file saved. Open it to update your reminders.' : null); }
    if (act === 'icsno') return commit({ ...state, settings: { ...state.settings, icsSnooze: K.billsSig(state.bills) } });
    if (act === 'day') { calDay = el.dataset.d; render(); return daySheet(el.dataset.d); }
  }, true);
  document.addEventListener('input', ev => { if (ev.target.dataset.act === 'search') { query = ev.target.value; const pos = ev.target.selectionStart; render(); const s = $('.search'); s.focus(); s.setSelectionRange(pos, pos); } });
  $('#fab').onclick = ev => { ev.stopPropagation(); entrySheet(null); };

  // ---------- build check ----------
  // The page (index.html: styles) and this file (logic) must be the same build. A browser can serve a cached older page
  // with a newer script (seen 2026-11-29 on iPhone): then reload once, bypassing the cache, so they match again.
  const APP_BUILD = '26';   // stamped by _shell/tools/build.js
  if (!LG.buildCheck(APP_BUILD)) return;

  // ---------- start ----------
  (async () => {
    state = await S.load(); meta = await S.meta();
    if (state) state = upgrade(state);
    applyTheme();
    if (!state) { state = starterState(); state.settings.onboarded = false; }
    if (location.hash === '#demo') { state = demoState(); await S.save(state); }
    const qp = LG.params; if (qp.get('tab')) tab = qp.get('tab'); if (qp.get('seg')) planSeg = qp.get('seg');   // direct links (screenshots, help)
    if (qp.get('sheet') === 'add') setTimeout(() => entrySheet(null), 50);
    if (qp.get('sheet') === 'save') setTimeout(() => entrySheet(null, 'save'), 50);
    if (qp.get('sheet') === 'settings') setTimeout(() => settingsSheet(), 50);
    if (qp.get('onb') === '1') setTimeout(() => onboarding(), 50);
    if (qp.get('simple') === '1') forceSimple = true;
    if (qp.get('sheet') === 'afford') setTimeout(() => { affordSheet(); const i = document.querySelector('#af-a'); if (qp.get('amt') && i) { i.value = qp.get('amt'); i.dispatchEvent(new Event('input')); } }, 50);
    if (qp.get('sheet') === 'sort') setTimeout(() => sortSheet(), 50);
    if (qp.get('sheet') === 'fresh') setTimeout(() => freshSheet(), 50);
    if (qp.get('sheet') === 'catchup') setTimeout(() => catchUpSheet(), 50);
    render();
    if (!state.settings.onboarded) onboarding();
    S.persist();
    LG.registerSW();
  })();
})();
