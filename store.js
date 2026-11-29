/* Pocket Budget app: storage, backup and export.
 * Data lives only on this device (IndexedDB, with localStorage as a fallback). Nothing is sent anywhere.
 * Every save keeps a rolling copy of the last 10 versions, so a bad edit can be undone even without a backup file.
 */
(function (root) {
  'use strict';
  const DB = 'layergryph-pocket-budget', STORE = 'kv', KEY = 'state', HIST = 'history', META = 'meta';
  const blank = () => ({ version: 1, categories: [], bills: [], log: [], settings: { currency: 'USD' } });

  function idb() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in root)) return rej(new Error('no IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function get(k) {
    try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
    catch (e) { try { const v = localStorage.getItem(DB + ':' + k); return v ? JSON.parse(v) : undefined; } catch (_) { return undefined; } }
  }
  async function put(k, v) {
    try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
    catch (e) { localStorage.setItem(DB + ':' + k, JSON.stringify(v)); }
  }

  const Store = {
    blank,
    async load() { const s = await get(KEY); return s && s.version ? s : null; },
    async save(state) {
      const prev = await get(KEY);
      if (prev) { const h = (await get(HIST)) || []; h.unshift({ at: new Date().toISOString(), state: prev }); await put(HIST, h.slice(0, 10)); }
      await put(KEY, state);
    },
    async history() { return (await get(HIST)) || []; },
    async meta() { return (await get(META)) || {}; },
    async setMeta(m) { await put(META, { ...(await Store.meta()), ...m }); },
    /** Ask the browser not to clear our data when space is low (Chrome/Edge/Android grant this; iOS needs Add to Home Screen). */
    async persist() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } },
    async persisted() { try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) { return false; } },

    // ---- backup file: everything, as one JSON file the user keeps ----
    backupBlob(state) { return new Blob([JSON.stringify({ app: 'LayerGryph Pocket Budget', backup: 1, saved: new Date().toISOString(), state }, null, 1)], { type: 'application/json' }); },
    parseBackup(text) {
      const j = JSON.parse(text); const s = j && j.state;
      if (!j || j.app !== 'LayerGryph Pocket Budget' || !s || !Array.isArray(s.categories) || !Array.isArray(s.bills) || !Array.isArray(s.log)) throw new Error("This isn't a Pocket Budget backup file.");
      return { ...blank(), ...s };
    },
    // ---- CSV of the Spend Log, columns matching the spreadsheet (Date, What, Category, Amount) ----
    logCsv(state) {
      const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const us = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : ''; };
      const rows = [['Date', 'What', 'Category', 'Amount']].concat([...state.log].sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(e => [us(e.date), e.what, e.category, e.amount]));
      return new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' });
    },
    download(blob, name) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },
  };
  root.PBStore = Store;
})(typeof window !== 'undefined' ? window : globalThis);
