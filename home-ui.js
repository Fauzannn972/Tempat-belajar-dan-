/* home-ui.js — Bank Soal & alur belajar ala aimasukptn (local-first, tanpa cloud) */
(function () {
  'use strict';

  const OWN_DB = 'cendekia_bank_v1';
  const FILTERS = ['TKA', 'SEMUA', 'SD', 'SMP', 'SMA', 'OSN', 'KULIAH'];
  const SUBJ_META = {
    'Bahasa Indonesia': { ico: '📕', cls: 'ak-ico-bindo' },
    'Matematika': { ico: '🧮', cls: 'ak-ico-mat' },
    'Bahasa Inggris': { ico: '🌐', cls: 'ak-ico-bing' },
    'Antropologi': { ico: '👥', cls: 'ak-ico-antro' },
    'Fisika': { ico: '⚛️', cls: 'ak-ico-default' },
    'Kimia': { ico: '🧪', cls: 'ak-ico-default' },
    'Biologi': { ico: '🧬', cls: 'ak-ico-default' },
    'IPA': { ico: '🔬', cls: 'ak-ico-default' },
    'Informatika': { ico: '💻', cls: 'ak-ico-default' },
    'Teknik Elektro': { ico: '⚡', cls: 'ak-ico-default' },
    'Ekonomi': { ico: '📈', cls: 'ak-ico-default' },
    'Hukum': { ico: '⚖️', cls: 'ak-ico-default' },
    'Psikologi': { ico: '🧠', cls: 'ak-ico-default' }
  };

  const state = {
    tab: 'latihan',
    filter: 'TKA',
    query: '',
    selectedSubject: 'Matematika',
    sets: [],
    progress: {},
    history: [],
    runner: null
  };

  let ownDB = null;
  let bound = false;

  /* ---------- IndexedDB ---------- */
  function openOwnDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(OWN_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('sets')) db.createObjectStore('sets', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('progress')) db.createObjectStore('progress', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('history')) db.createObjectStore('history', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function dbAll(db, store) {
    if (!db || !db.objectStoreNames.contains(store)) return Promise.resolve([]);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }

  function dbPut(db, store, val) {
    if (!db || !db.objectStoreNames.contains(store)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(val);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (e) { reject(e); }
    });
  }

  function dbClear(db, store) {
    if (!db || !db.objectStoreNames.contains(store)) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) { resolve(); }
    });
  }

  function openExistingDB(name) {
    return new Promise((resolve) => {
      let settled = false;
      try {
        const req = indexedDB.open(name);
        req.onupgradeneeded = () => {};
        req.onsuccess = () => {
          if (settled) return;
          settled = true;
          const db = req.result;
          if (db.objectStoreNames.contains('packs') || db.objectStoreNames.contains('syll')) resolve(db);
          else { db.close(); resolve(null); }
        };
        req.onerror = () => { if (!settled) { settled = true; resolve(null); } };
        req.onblocked = () => { if (!settled) { settled = true; resolve(null); } };
        setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 900);
      } catch (e) { resolve(null); }
    });
  }

  async function findAppDB() {
    let names = [];
    if (indexedDB.databases) {
      try {
        const arr = await indexedDB.databases();
        names = arr.map((d) => d.name).filter(Boolean);
      } catch (e) {}
    }
    const preferred = [
      window.CENDEKIA_DB_NAME,
      ...names,
      'cendekia_lab_db', 'cendekia_db', 'cendekia', 'tempat-belajar'
    ].filter(Boolean);
    const uniq = [...new Set(preferred)];
    for (const name of uniq) {
      if (name === OWN_DB) continue;
      if (names.length && !names.includes(name)) continue;
      const db = await openExistingDB(name);
      if (db) return db;
    }
    return null;
  }

  /* ---------- Sync dari packs aplikasi ---------- */
  function buildSyllMap(rows) {
    const map = {};
    function walk(node, ctx) {
      if (!node || typeof node !== 'object') return;
      const lvl = node.lvl || ctx.lvl;
      const grd = node.grd || ctx.grd;
      const subj = node.subj || ctx.subj;
      if (Array.isArray(node.chs)) {
        node.chs.forEach((ch) => {
          const chName = ch.ch || ch.title || '';
          (ch.subs || []).forEach((sub) => {
            let sid = null, title = '';
            if (Array.isArray(sub)) { sid = sub[0]; title = sub[1]; }
            else if (sub && typeof sub === 'object') { sid = sub.id; title = sub.title || sub.name || ''; }
            if (sid) map[sid] = { lvl, grd, subj, ch: chName, title: title || sid };
          });
        });
      }
    }
    rows.forEach((row) => walk(row, {}));
    return map;
  }

  function guessSubject(id, extra) {
    const s = ((id || '') + ' ' + (extra || '')).toLowerCase();
    const rules = [
      [/mat|aljabar|geometri|kalkulus|pecahan|bilangan|trigonometri/, 'Matematika'],
      [/fis/, 'Fisika'],
      [/kim/, 'Kimia'],
      [/bio/, 'Biologi'],
      [/bindo|bahasa indonesia|indo/, 'Bahasa Indonesia'],
      [/bing|bahasa inggris|english/, 'Bahasa Inggris'],
      [/inf|komputer|algoritma|pemrograman/, 'Informatika'],
      [/ipa/, 'IPA'],
      [/eko|ekonomi/, 'Ekonomi'],
      [/huk/, 'Hukum'],
      [/psi/, 'Psikologi'],
      [/antro/, 'Antropologi'],
      [/elek|listrik|elektro/, 'Teknik Elektro'],
      [/stat/, 'Statistika'],
      [/sej/, 'Sejarah'],
      [/geo/, 'Geografi'],
      [/sos/, 'Sosiologi']
    ];
    for (const [re, name] of rules) if (re.test(s)) return name;
    return 'Umum';
  }

  function guessLevel(id, info) {
    if (info && info.lvl) return String(info.lvl).toUpperCase();
    const s = ((id || '') + ' ' + ((info && info.grd) || '')).toLowerCase();
    if (/(^|[^a-z])(sd|kelas ?[1-6])([^a-z]|$)/.test(s)) return 'SD';
    if (/(^|[^a-z])(smp|kelas ?[7-9])([^a-z]|$)/.test(s)) return 'SMP';
    if (/(^|[^a-z])(sma|kelas ?1[0-2])([^a-z]|$)/.test(s)) return 'SMA';
    if (/(kul|univ|semester|s1|informatika|elektro)/.test(s)) return 'KULIAH';
    return 'SMA';
  }

  async function syncFromApp() {
    let appDB = null;
    let packs = [];
    for (let i = 0; i < 8; i++) {
      appDB = await findAppDB();
      if (appDB) {
        packs = await dbAll(appDB, 'packs');
        if (packs.length) break;
      }
      await new Promise((r) => setTimeout(r, 350));
    }

    const existing = await dbAll(ownDB, 'sets');
    if (!appDB || !packs.length) {
      if (!existing.length) await seedDemoSets();
      return;
    }

    const syllRows = await dbAll(appDB, 'syll');
    const syllMap = buildSyllMap(syllRows);
    const newSets = [];

    packs.forEach((p) => {
      if (!p || !Array.isArray(p.quiz) || !p.quiz.length) return;
      const info = syllMap[p.id] || {};
      const titleRaw = info.title || p.id;
      const subject = info.subj || guessSubject(p.id, titleRaw + ' ' + (p.src || ''));
      const level = guessLevel(p.id, info);
      const isOsn = /osn|olimpiade/i.test(p.id + ' ' + titleRaw + ' ' + (p.src || ''));
      const questions = p.quiz.map((q, i) => ({
        id: `${p.id}#q${i}`,
        q: String(q.q || '').trim(),
        opt: (q.opt || []).map((x) => String(x)),
        a: Number.isInteger(q.a) ? q.a : 0,
        exp: String(q.exp || '')
      })).filter((q) => q.q && q.opt.length >= 2);

      if (!questions.length) return;
      newSets.push({
        id: `pack:${p.id}`,
        packId: p.id,
        title: String(titleRaw).length > 70 ? String(titleRaw).slice(0, 70) + '…' : String(titleRaw),
        subject,
        level,
        isOsn,
        questions,
        updatedAt: Date.now()
      });
    });

    if (newSets.length) {
      await dbClear(ownDB, 'sets');
      for (const s of newSets) await dbPut(ownDB, 'sets', s);
    } else if (!existing.length) {
      await seedDemoSets();
    }
  }

  async function seedDemoSets() {
    const now = Date.now();
    const mk = (id, title, subject, level, questions) => ({
      id, title, subject, level, isOsn: false, questions, updatedAt: now
    });
    const q = (id, text, opt, a, exp) => ({ id, q: text, opt, a, exp });

    const sets = [
      mk('seed:tka-mat-1', 'Set TKA SMA 2026: Matematika - Gelombang 1', 'Matematika', 'SMA', [
        q('seed:tka-mat-1#q0', 'Jika 2x + 5 = 17, maka nilai x adalah ...', ['4', '5', '6', '7'], 2, '2x = 12 sehingga x = 6.'),
        q('seed:tka-mat-1#q1', 'Nilai dari 3² + 4² adalah ...', ['12', '20', '25', '30'], 2, '9 + 16 = 25.'),
        q('seed:tka-mat-1#q2', 'Gradien garis y = 2x − 3 adalah ...', ['−3', '2', '−2', '3'], 1, 'Bentuk y = mx + c, gradien m = 2.'),
        q('seed:tka-mat-1#q3', 'Rata-rata dari 4, 6, 8, 10 adalah ...', ['6', '7', '8', '9'], 1, '(4+6+8+10)/4 = 7.')
      ]),
      mk('seed:tka-mat-2', 'Set TKA SMA 2026: Matematika - Gelombang 2', 'Matematika', 'SMA', [
        q('seed:tka-mat-2#q0', 'Jika f(x) = 2x + 1, maka f(3) = ...', ['5', '6', '7', '8'], 2, 'f(3) = 2(3)+1 = 7.'),
        q('seed:tka-mat-2#q1', 'Akar-akar dari x² − 5x + 6 = 0 adalah ...', ['2 dan 3', '1 dan 6', '−2 dan −3', '2 dan −3'], 0, 'Faktorkan (x−2)(x−3)=0 → x=2 atau x=3.')
      ]),
      mk('seed:tka-bindo-1', 'Set TKA SMA 2026: Bahasa Indonesia - Gelombang 1', 'Bahasa Indonesia', 'SMA', [
        q('seed:tka-bindo-1#q0', 'Ide pokok sebuah paragraf biasanya terdapat pada ...', ['kalimat penjelas', 'kalimat utama', 'kalimat terakhir', 'kata hubung'], 1, 'Ide pokok terdapat pada kalimat utama.'),
        q('seed:tka-bindo-1#q1', 'Kata baku dari "aktifitas" adalah ...', ['aktifitas', 'aktivitas', 'aktif', 'aktifan'], 1, 'Kata baku yang benar adalah aktivitas.'),
        q('seed:tka-bindo-1#q2', 'Teks yang bertujuan memengaruhi pembaca agar melakukan sesuatu disebut teks ...', ['narasi', 'deskripsi', 'persuasi', 'eksposisi'], 2, 'Teks persuasi bertujuan membujuk/memengaruhi pembaca.')
      ]),
      mk('seed:tka-bing-1', 'Set TKA SMA 2026: Bahasa Inggris - Gelombang 1', 'Bahasa Inggris', 'SMA', [
        q('seed:tka-bing-1#q0', 'She ___ to school every day.', ['go', 'goes', 'going', 'gone'], 1, 'Subjek she memakai verb+s: goes.'),
        q('seed:tka-bing-1#q1', 'The opposite of "big" is ...', ['tall', 'small', 'long', 'wide'], 1, 'Antonim big adalah small.'),
        q('seed:tka-bing-1#q2', 'They ___ playing football now.', ['is', 'am', 'are', 'be'], 2, 'Subjek they memakai are.')
      ]),
      mk('seed:tka-antro-1', 'Set TKA SMA 2026: Antropologi - Gelombang 1', 'Antropologi', 'SMA', [
        q('seed:tka-antro-1#q0', 'Ilmu yang mempelajari manusia dan kebudayaannya disebut ...', ['Sosiologi', 'Antropologi', 'Psikologi', 'Arkeologi'], 1, 'Antropologi mempelajari manusia dan kebudayaan.'),
        q('seed:tka-antro-1#q1', 'Ciri kebudayaan yang diwariskan dari generasi ke generasi disebut ...', ['difusi', 'enkulturasi', 'pewarisan', 'akulturasi'], 2, 'Pewarisan adalah proses kebudayaan diteruskan antargenerasi.')
      ])
    ];
    for (const s of sets) await dbPut(ownDB, 'sets', s);
  }

  /* ---------- Load & helper ---------- */
  async function loadOwnData() {
    state.sets = await dbAll(ownDB, 'sets');
    const progs = await dbAll(ownDB, 'progress');
    state.progress = {};
    progs.forEach((p) => { state.progress[p.id] = p; });
    const hist = await dbAll(ownDB, 'history');
    hist.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    state.history = hist;
  }

  async function saveProgress(rec) {
    rec.updatedAt = Date.now();
    state.progress[rec.id] = rec;
    await dbPut(ownDB, 'progress', rec);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function matchesFilter(s, filter) {
    if (filter === 'SEMUA') return true;
    if (filter === 'TKA') return (s.level === 'SMA' || s.level === 'SMP') && !s.isOsn;
    if (filter === 'OSN') return !!s.isOsn;
    return s.level === filter;
  }

  function setsForFilter(filter) {
    return state.sets.filter((s) => matchesFilter(s, filter));
  }

  function uniqueSubjects(sets) {
    return [...new Set(sets.map((s) => s.subject).filter(Boolean))];
  }

  function isWajib(subject) {
    if (state.filter === 'SD') return ['Matematika', 'Bahasa Indonesia', 'IPA'].includes(subject);
    return ['Bahasa Indonesia', 'Matematika', 'Bahasa Inggris'].includes(subject);
  }

  function wajibSort(a, b) {
    const order = ['Bahasa Indonesia', 'Matematika', 'Bahasa Inggris', 'IPA'];
    const ia = order.indexOf(a), ib = order.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  }

  function subjectStats(subject, sets) {
    const subjSets = sets.filter((s) => s.subject === subject);
    let total = 0, answered = 0;
    subjSets.forEach((s) => {
      total += s.questions.length;
      const rec = state.progress[s.id];
      if (rec && rec.answers) answered += Object.keys(rec.answers).length;
    });
    answered = Math.min(answered, total);
    return { total, answered, pct: total ? Math.round((answered / total) * 100) : 0 };
  }

  function subjectQuestions(subject, sets) {
    const out = [];
    sets.filter((s) => s.subject === subject).forEach((s) => {
      s.questions.forEach((q) => out.push(q));
    });
    return out;
  }

  function filterLabel() {
    const map = { TKA: 'TKA', SEMUA: 'Semua', SD: 'SD', SMP: 'SMP', SMA: 'SMA', OSN: 'OSN', KULIAH: 'Kuliah' };
    return map[state.filter] || state.filter;
  }

  function iconMeta(subject) {
    return SUBJ_META[subject] || { ico: '📘', cls: 'ak-ico-default' };
  }

  function randomId(filter, subject) {
    return `random:${filter}:${subject}`;
  }

  /* ---------- HTML Bank Soal ---------- */
  function subjectBtnHTML(subject, sets) {
    const st = subjectStats(subject, sets);
    const active = subject === state.selectedSubject ? ' active' : '';
    const im = iconMeta(subject);
    return `<button class="ak-subj${active}" data-action="ak-subj" data-id="${esc(subject)}">
      <span class="ico ${im.cls}">${im.ico}</span>
      <span>${esc(subject)}</span>
      <span class="cnt">${st.answered}/${st.total}</span>
    </button>`;
  }

  function groupHTML(label, subjects, sets) {
    if (!subjects.length) return '';
    return `<div class="ak-subj-group">
      <div class="ak-group-label">${label}</div>
      <div class="ak-subj-row">${subjects.map((s) => subjectBtnHTML(s, sets)).join('')}</div>
    </div>`;
  }

  function setListItemHTML(set) {
    const total = set.questions.length;
    const rec = state.progress[set.id];
    const answered = rec && rec.answers ? Object.keys(rec.answers).length : 0;
    return `<button class="ak-list-item" data-action="ak-open-set" data-id="${esc(set.id)}">
      <div>
        <h4>${esc(set.title)}</h4>
        <p>${esc(set.subject)} · ${answered}/${total} dijawab</p>
      </div>
      <span class="ak-arrow">›</span>
    </button>`;
  }

  function pickContinueSet(subject, sets) {
    const subjSets = sets.filter((s) => s.subject === subject);
    if (!subjSets.length) return null;
    let best = null, bestTs = -1;
    for (const s of subjSets) {
      const rec = state.progress[s.id];
      if (rec && !rec.finished && (rec.updatedAt || 0) > bestTs) {
        best = s; bestTs = rec.updatedAt || 0;
      }
    }
    if (best) return best;
    for (const s of subjSets) {
      const rec = state.progress[s.id];
      if (rec && (rec.updatedAt || 0) > bestTs) {
        best = s; bestTs = rec.updatedAt || 0;
      }
    }
    return best || subjSets[0];
  }

  function continueHTML(set) {
    if (!set) return '';
    const total = set.questions.length;
    const rec = state.progress[set.id];
    const answered = rec && rec.answers ? Object.keys(rec.answers).length : 0;
    const finished = !!(rec && rec.finished);
    const btnText = finished ? 'Ulangi →' : (answered > 0 ? 'Lanjut →' : 'Mulai →');
    const action = finished ? 'ak-restart-set' : 'ak-open-set';
    return `<div class="ak-sec-head">
      <span>Lanjutkan</span>
      <button class="ak-link" data-action="ak-open-sets">Semua paket ›</button>
    </div>
    <div class="ak-card-green">
      <div>
        <h3>${esc(set.title)}</h3>
        <p>${esc(set.subject)} · ${answered}/${total} dijawab</p>
      </div>
      <button class="ak-btn-green" data-action="${action}" data-id="${esc(set.id)}">${btnText}</button>
    </div>`;
  }

  function randomHTML(sets) {
    const subject = state.selectedSubject;
    if (!subject) return '';
    const qs = subjectQuestions(subject, sets);
    if (!qs.length) return '';
    const rid = randomId(state.filter, subject);
    const rec = state.progress[rid];
    const answered = rec && rec.answers ? Object.keys(rec.answers).length : 0;
    const total = qs.length;
    const pct = total ? Math.round((answered / total) * 100) : 0;
    return `<div class="ak-sec-head"><span>Latihan acak</span></div>
    <div class="ak-card-random">
      <div class="ak-random-left">
        <h3>${esc(subject)}</h3>
        <div class="ak-bar-row">
          <div class="ak-bar"><i style="width:${pct}%"></i></div>
          <span class="ak-random-count">${answered}/${total}</span>
        </div>
      </div>
      <button class="ak-btn-play" data-action="ak-random" aria-label="Mulai latihan acak">▶</button>
    </div>`;
  }

  function bankBodyHTML() {
    const baseSets = setsForFilter(state.filter);
    const q = state.query.trim().toLowerCase();

    if (q) {
      const results = baseSets.filter((s) =>
        (s.title + ' ' + s.subject + ' ' + s.level).toLowerCase().includes(q)
      );
      if (!results.length) {
        return `<div class="ak-empty">Tidak ada paket yang cocok dengan “${esc(state.query)}”.</div>`;
      }
      return `<div class="ak-sec-head"><span>Hasil Pencarian (${results.length})</span></div>
        <div class="ak-list">${results.map(setListItemHTML).join('')}</div>`;
    }

    const subjects = uniqueSubjects(baseSets);
    if (!subjects.length) {
      return `<div class="ak-empty">Belum ada paket soal untuk filter <b>${esc(filterLabel())}</b>.<br>
        <button class="ak-link" data-action="ak-sync">Sinkron ulang dari data pack</button>
      </div>`;
    }

    if (!subjects.includes(state.selectedSubject)) state.selectedSubject = subjects[0];
    const wajib = subjects.filter(isWajib).sort(wajibSort);
    const pilihan = subjects.filter((s) => !isWajib(s)).sort((a, b) => a.localeCompare(b));

    const contSet = pickContinueSet(state.selectedSubject, baseSets);
    return `${groupHTML('Wajib', wajib, baseSets)}${groupHTML('Pilihan', pilihan, baseSets)}
      ${continueHTML(contSet)}
      ${randomHTML(baseSets)}`;
  }

  function bankTabHTML() {
    return `<div class="ak-title-row">
      <h1>Bank Soal</h1>
      <button class="ak-icon-btn" data-action="ak-history" aria-label="Riwayat">↻</button>
    </div>
    <button class="ak-pill" data-action="ak-filter">
      <span>⚛</span><span>${esc(filterLabel())}</span><span>▾</span>
    </button>
    <div class="ak-search">
      <span>🔍</span>
      <input id="ak-search-input" type="search" placeholder="Cari paket soal ${esc(filterLabel())}..." value="${esc(state.query)}">
    </div>
    <div id="ak-bank-body">${bankBodyHTML()}</div>`;
  }

  /* ---------- HTML tab lain ---------- */
  function overallStats() {
    let totalQs = 0, answered = 0;
    state.sets.forEach((s) => {
      totalQs += s.questions.length;
      const rec = state.progress[s.id];
      if (rec && rec.answers) answered += Object.keys(rec.answers).length;
    });
    const hist = state.history || [];
    const avg = hist.length ? Math.round(hist.reduce((n, h) => n + (h.score || 0), 0) / hist.length) : 0;
    return {
      totalSets: state.sets.length,
      totalQs,
      answered,
      sessions: hist.length,
      avg
    };
  }

  function allSubjectStats() {
    const subjects = uniqueSubjects(state.sets);
    return subjects.map((subject) => {
      const st = subjectStats(subject, state.sets);
      return { subject, ...st };
    }).sort((a, b) => a.subject.localeCompare(b.subject));
  }

  function formatDate(ts) {
    try {
      return new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function historyItemHTML(h) {
    const mode = h.mode === 'tryout' ? 'Tryout' : (h.mode === 'random' ? 'Acak' : 'Latihan');
    return `<div class="ak-list-item static">
      <div>
        <h4>${esc(h.title || 'Latihan')}</h4>
        <p>${mode} · ${h.correct}/${h.total} benar · ${formatDate(h.ts)}</p>
      </div>
      <span class="ak-badge-green">${h.score}%</span>
    </div>`;
  }

  function berandaTabHTML() {
    const st = overallStats();
    let lastSet = null, lastTs = 0;
    state.sets.forEach((s) => {
      const rec = state.progress[s.id];
      if (rec && !rec.finished && (rec.updatedAt || 0) > lastTs) {
        lastSet = s; lastTs = rec.updatedAt || 0;
      }
    });

    let cont;
    if (lastSet) {
      const rec = state.progress[lastSet.id];
      const ans = rec && rec.answers ? Object.keys(rec.answers).length : 0;
      cont = `<div class="ak-card-green">
        <div><h3>${esc(lastSet.title)}</h3><p>${esc(lastSet.subject)} · ${ans}/${lastSet.questions.length} dijawab</p></div>
        <button class="ak-btn-green" data-action="ak-open-set" data-id="${esc(lastSet.id)}">Lanjut →</button>
      </div>`;
    } else {
      cont = `<div class="ak-card-green">
        <div><h3>Mulai belajar hari ini</h3><p>Pilih paket di Bank Soal</p></div>
        <button class="ak-btn-green" data-action="ak-tab" data-id="latihan">Buka →</button>
      </div>`;
    }

    return `<div class="ak-title-row"><h1>Beranda</h1></div>
    <section class="ak-hero-dark">
      <h2>Halo, Fauzan!</h2>
      <p>Terus belajar, wujudkan masa depan terbaikmu ✨</p>
    </section>
    ${cont}
    <div class="ak-stats-grid">
      <div class="ak-stat"><strong>${st.totalSets}</strong><span>Paket</span></div>
      <div class="ak-stat"><strong>${st.totalQs}</strong><span>Soal</span></div>
      <div class="ak-stat"><strong>${st.sessions}</strong><span>Sesi</span></div>
      <div class="ak-stat"><strong>${st.avg}%</strong><span>Rata²</span></div>
    </div>
    <div class="ak-sec-head"><span>Akses Cepat</span></div>
    <div class="ak-menu-list">
      <button class="ak-list-item" data-action="ak-tab" data-id="latihan"><div><h4>🎮 Latihan & Bank Soal</h4><p>Pilih mapel, paket, dan latihan acak</p></div><span class="ak-arrow">›</span></button>
      <button class="ak-list-item" data-action="ak-tab" data-id="tryout"><div><h4>📝 Tryout</h4><p>Kerjakan paket dengan timer</p></div><span class="ak-arrow">›</span></button>
      <button class="ak-list-item" data-action="ak-tab" data-id="premium"><div><h4>📊 Rapor & Statistik</h4><p>Lihat progres dan riwayat</p></div><span class="ak-arrow">›</span></button>
      <button class="ak-list-item" data-action="ak-open-engine" data-id="peta"><div><h4>📖 Pelajaran & Peta</h4><p>Buka peta belajar engine lama</p></div><span class="ak-arrow">›</span></button>
    </div>`;
  }

  function tryoutTabHTML() {
    const sets = state.sets.slice().sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title));
    return `<div class="ak-title-row"><h1>Tryout</h1></div>
    <p class="ak-desc">Mode tryout memakai timer 30 menit dan penilaian otomatis.</p>
    ${sets.length ? `<div class="ak-list">${sets.map((s) => `
      <button class="ak-list-item" data-action="ak-start-tryout" data-id="${esc(s.id)}">
        <div><h4>${esc(s.title)}</h4><p>${esc(s.level)} · ${esc(s.subject)} · ${s.questions.length} soal</p></div>
        <span class="ak-badge-green">Mulai</span>
      </button>`).join('')}</div>` : `<div class="ak-empty">Belum ada paket soal.</div>`}`;
  }

  function statsTabHTML() {
    const st = overallStats();
    const subjects = allSubjectStats();
    const hist = state.history || [];
    return `<div class="ak-title-row"><h1>Rapor & Statistik</h1></div>
    <p class="ak-desc">Semua fitur CendekiaLab gratis. Progres tersimpan lokal di HP.</p>
    <div class="ak-stats-grid">
      <div class="ak-stat"><strong>${st.totalSets}</strong><span>Paket</span></div>
      <div class="ak-stat"><strong>${st.totalQs}</strong><span>Soal</span></div>
      <div class="ak-stat"><strong>${st.sessions}</strong><span>Sesi</span></div>
      <div class="ak-stat"><strong>${st.avg}%</strong><span>Rata²</span></div>
    </div>
    <div class="ak-sec-head"><span>Progres per Mapel</span></div>
    <div class="ak-progress-list">
      ${subjects.length ? subjects.map((s) => `
        <div class="ak-progress-item">
          <div class="ak-progress-top"><span>${esc(s.subject)}</span><span>${s.answered}/${s.total}</span></div>
          <div class="ak-bar"><i style="width:${s.pct}%"></i></div>
        </div>`).join('') : `<div class="ak-empty">Belum ada data.</div>`}
    </div>
    <div class="ak-sec-head">
      <span>Riwayat Terakhir</span>
      ${hist.length ? `<button class="ak-link" data-action="ak-history">Lihat semua ›</button>` : ''}
    </div>
    <div class="ak-list">
      ${hist.length ? hist.slice(0, 8).map(historyItemHTML).join('') : `<div class="ak-empty">Belum ada riwayat.</div>`}
    </div>`;
  }

  function lainnyaTabHTML() {
    const menu = [
      ['peta', '📖', 'Pelajaran & Peta', 'Jelajahi SD–Kuliah di engine lama'],
      ['modul', '📄', 'Modul & Rangkuman', 'Materi, rangkuman, contoh soal'],
      ['global', '🌐', 'Analisis Global & Lomba', 'Perbandingan & OSN'],
      ['direktori', '🏫', 'Direktori OSN/Jurnal/7 Kampus', 'Referensi'],
      ['pengaturan', '⚙️', 'Pengaturan & Backup', 'Import/Export JSON']
    ];
    return `<div class="ak-title-row"><h1>Lainnya</h1></div>
    <div class="ak-menu-list">
      ${menu.map(([id, ico, title, desc]) => `
        <button class="ak-list-item" data-action="ak-open-engine" data-id="${id}">
          <div><h4>${ico} ${title}</h4><p>${desc}</p></div>
          <span class="ak-arrow">›</span>
        </button>`).join('')}
    </div>
    <div class="ak-sec-head"><span>Data Bank Soal</span></div>
    <div class="ak-list">
      <button class="ak-list-item" data-action="ak-sync">
        <div><h4>🔄 Sinkron dari Pack Materi</h4><p>Ambil kuis dari data pack aplikasi</p></div>
        <span class="ak-arrow">›</span>
      </button>
      <button class="ak-list-item" data-action="ak-reset-bank">
        <div><h4>🗑️ Reset Progres Bank Soal</h4><p>Hapus progres & riwayat bank soal lokal</p></div>
        <span class="ak-arrow">›</span>
      </button>
    </div>
    <p class="ak-desc" style="margin-top:14px">Data lokal-first: tetap jalan offline. Backup penuh lewat Pengaturan & Backup.</p>`;
  }

  function tabContentHTML() {
    if (state.tab === 'latihan') return bankTabHTML();
    if (state.tab === 'tryout') return tryoutTabHTML();
    if (state.tab === 'premium') return statsTabHTML();
    if (state.tab === 'lainnya') return lainnyaTabHTML();
    return berandaTabHTML();
  }

  function bottomNavHTML() {
    const tabs = [
      ['beranda', '🏠', 'Beranda'],
      ['latihan', '🎮', 'Latihan'],
      ['tryout', '📝', 'Tryout'],
      ['premium', '👑', 'Premium'],
      ['lainnya', '▦', 'Lainnya']
    ];
    return `<nav class="ak-bottom" aria-label="Navigasi">${tabs.map(([id, ico, label]) => `
      <button class="${state.tab === id ? 'active' : ''}" data-action="ak-tab" data-id="${id}">
        <span class="ico">${ico}</span>${label}
      </button>`).join('')}</nav>`;
  }

  /* ---------- Render main ---------- */
  function renderMain() {
    const root = document.getElementById('view-home');
    if (!root) return;
    root.innerHTML = `<div class="ak-top"><div class="ak-logo">CL</div><div class="ak-brand">CendekiaLab</div></div>
      ${tabContentHTML()}
      ${bottomNavHTML()}`;
  }

  function ensureHome() {
    let el = document.getElementById('view-home');
    if (!el) {
      el = document.createElement('div');
      el.id = 'view-home';
      el.className = 'ak-home';
      document.body.appendChild(el);
    }
    el.classList.remove('hidden');
    return el;
  }

  function showHome() {
    ensureHome();
    renderMain();
  }

  function hideHome() {
    const el = document.getElementById('view-home');
    if (el) el.classList.add('hidden');
  }

  function ensureOverlays() {
    if (!document.getElementById('ak-modal')) {
      const m = document.createElement('div');
      m.id = 'ak-modal';
      m.className = 'ak-modal hidden';
      document.body.appendChild(m);
    }
    if (!document.getElementById('ak-runner')) {
      const r = document.createElement('div');
      r.id = 'ak-runner';
      r.className = 'ak-runner hidden';
      document.body.appendChild(r);
    }
  }

  function openModal(html) {
    ensureOverlays();
    const m = document.getElementById('ak-modal');
    m.innerHTML = `<div class="ak-modal-card">${html}</div>`;
    m.classList.remove('hidden');
  }

  function closeModal() {
    const m = document.getElementById('ak-modal');
    if (m) {
      m.classList.add('hidden');
      m.innerHTML = '';
    }
  }

  /* ---------- Modal ---------- */
  function openFilterModal() {
    const items = FILTERS.map((f) => `
      <button class="ak-list-item" data-action="ak-filter-set" data-id="${f}">
        <div><h4>${f === 'SEMUA' ? 'Semua Jenjang' : (f === 'KULIAH' ? 'Kuliah' : f)}</h4>
        <p>${f === 'TKA' ? 'SMA & SMP (TKA)' : (f === 'OSN' ? 'Olimpiade Sains' : f)}</p></div>
        <span class="ak-arrow">${state.filter === f ? '✓' : '›'}</span>
      </button>`).join('');
    openModal(`<div class="ak-modal-head"><h3>Pilih Filter</h3>
      <button class="ak-icon-btn" data-action="ak-close-modal">✕</button></div>
      <div class="ak-list">${items}</div>`);
  }

  function openSetsModal() {
    const sets = setsForFilter(state.filter).filter((s) => s.subject === state.selectedSubject);
    openModal(`<div class="ak-modal-head"><h3>Paket ${esc(state.selectedSubject)}</h3>
      <button class="ak-icon-btn" data-action="ak-close-modal">✕</button></div>
      ${sets.length ? `<div class="ak-list">${sets.map(setListItemHTML).join('')}</div>`
        : `<div class="ak-empty">Belum ada paket.</div>`}`);
  }

  function openHistoryModal() {
    const hist = state.history || [];
    openModal(`<div class="ak-modal-head"><h3>Riwayat Latihan</h3>
      <button class="ak-icon-btn" data-action="ak-close-modal">✕</button></div>
      ${hist.length ? `<div class="ak-list">${hist.map(historyItemHTML).join('')}</div>
        <button class="ak-btn full" style="margin-top:12px" data-action="ak-clear-history">Hapus Riwayat</button>`
        : `<div class="ak-empty">Belum ada riwayat.</div>`}`);
  }

  /* ---------- Runner ---------- */
  function stopRunnerTimer() {
    if (state.runner && state.runner.timerId) {
      clearInterval(state.runner.timerId);
      state.runner.timerId = null;
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function startRunnerTimer() {
    const r = state.runner;
    if (!r) return;
    r.timeLeft = 30 * 60;
    r.timerId = setInterval(() => {
      if (!state.runner || state.runner !== r) return;
      r.timeLeft -= 1;
      const el = document.getElementById('ak-timer');
      if (el) el.textContent = formatTime(r.timeLeft);
      if (r.timeLeft <= 0) {
        stopRunnerTimer();
        finishRunner();
      }
    }, 1000);
  }

  async function saveRunnerProgress() {
    const r = state.runner;
    if (!r || !r.persist) return;
    let rec = state.progress[r.setId];
    if (!rec) {
      rec = { id: r.setId, answers: {}, index: 0, updatedAt: Date.now(), finished: false };
      state.progress[r.setId] = rec;
    }
    if (r.isRandom) {
      rec.answers = { ...(r.answers || {}) };
      rec.order = r.order || [];
      rec.index = r.index || 0;
      rec.finished = false;
    } else {
      rec.answers = { ...(r.answers || {}) };
      rec.index = r.index || 0;
      rec.finished = !!r.finished;
    }
    await saveProgress(rec);
  }

  function renderRunner() {
    ensureOverlays();
    const el = document.getElementById('ak-runner');
    const r = state.runner;
    if (!r) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.classList.remove('hidden');

    if (r.finished) {
      el.innerHTML = resultHTML(r);
      return;
    }

    const q = r.questions[r.index];
    if (!q) { finishRunner(); return; }

    const total = r.questions.length;
    const pct = total ? Math.round(((r.index + 1) / total) * 100) : 0;
    const timer = r.mode === 'tryout' ? `<span id="ak-timer" class="ak-timer">${formatTime(r.timeLeft)}</span>` : '';
    const opts = (q.opt || []).map((text, i) => {
      const letter = String.fromCharCode(65 + i);
      const selected = r.answers[q.id] === i ? ' selected' : '';
      return `<button class="ak-opt${selected}" data-action="ak-runner-opt" data-id="${i}">
        <span class="letter">${letter}</span>
        <span>${esc(text)}</span>
      </button>`;
    }).join('');

    el.innerHTML = `
      <div class="ak-runner-head">
        <button class="ak-icon-btn" data-action="ak-runner-close" aria-label="Tutup">✕</button>
        <h2>${esc(r.title)}</h2>
        ${timer}
      </div>
      <div class="ak-runner-meta">
        <span>Soal ${r.index + 1} dari ${total}</span>
        <span>Terjawab ${Object.keys(r.answers || {}).length}</span>
      </div>
      <div class="ak-runner-progress"><i style="width:${pct}%"></i></div>
      <div class="ak-q-card"><h3>${esc(q.q)}</h3></div>
      <div class="ak-opts">${opts}</div>
      <div class="ak-runner-foot">
        <button class="ak-btn" data-action="ak-runner-prev" ${r.index === 0 ? 'disabled' : ''}>‹ Sebelumnya</button>
        <button class="ak-btn primary" data-action="ak-runner-next">${r.index === total - 1 ? 'Selesai' : 'Lanjut ›'}</button>
      </div>`;
  }

  function resultHTML(r) {
    const total = r.questions.length;
    const correct = r.questions.reduce((n, q) => n + (r.answers[q.id] === q.a ? 1 : 0), 0);
    const pct = total ? Math.round((correct / total) * 100) : 0;
    const review = r.questions.map((q, i) => {
      const user = r.answers[q.id];
      if (user === q.a) return '';
      const ua = user === undefined ? 'Tidak dijawab' : `${String.fromCharCode(65 + user)}. ${esc(q.opt[user] || '')}`;
      const ca = `${String.fromCharCode(65 + q.a)}. ${esc(q.opt[q.a] || '')}`;
      return `<div class="ak-review-item">
        <strong>${i + 1}. ${esc(q.q)}</strong>
        <p>Jawabanmu: ${ua}</p>
        <p>Kunci: ${ca}</p>
        ${q.exp ? `<p class="ak-exp">${esc(q.exp)}</p>` : ''}
      </div>`;
    }).join('');

    return `<div class="ak-runner-head">
      <button class="ak-icon-btn" data-action="ak-runner-close">✕</button>
      <h2>Hasil ${esc(r.title)}</h2>
    </div>
    <div class="ak-result-card">
      <div class="ak-result-score">${pct}%</div>
      <p>Benar ${correct} dari ${total} soal</p>
    </div>
    ${review ? `<div class="ak-sec-head"><span>Pembahasan soal salah</span></div>
      <div class="ak-review-list">${review}</div>` : ''}
    <div class="ak-result-actions">
      <button class="ak-btn" data-action="ak-runner-restart">Ulangi</button>
      <button class="ak-btn primary" data-action="ak-runner-close">Tutup</button>
    </div>`;
  }

  async function openSetRunner(setId, mode, reset) {
    const set = state.sets.find((s) => s.id === setId);
    if (!set) return;
    let rec;
    if (mode === 'tryout') {
      rec = { id: `tryout:${setId}:${Date.now()}`, answers: {}, index: 0 };
    } else {
      rec = state.progress[setId];
      if (!rec) {
        rec = { id: setId, answers: {}, index: 0, updatedAt: Date.now(), finished: false };
        state.progress[setId] = rec;
      }
      if (reset || rec.finished) {
        rec.answers = {};
        rec.index = 0;
        rec.finished = false;
        await saveProgress(rec);
      }
    }
    const index = Math.min(rec.index || 0, Math.max(0, set.questions.length - 1));
    state.runner = {
      mode,
      isRandom: false,
      persist: mode !== 'tryout',
      setId,
      title: set.title,
      subject: set.subject,
      questions: set.questions,
      index,
      answers: { ...(rec.answers || {}) },
      finished: false,
      timeLeft: 0,
      timerId: null
    };
    renderRunner();
    if (mode === 'tryout') startRunnerTimer();
  }

  async function startRandom() {
    const sets = setsForFilter(state.filter);
    const subject = state.selectedSubject;
    const qs = subjectQuestions(subject, sets);
    if (!qs.length) return;
    const rid = randomId(state.filter, subject);
    let rec = state.progress[rid];
    if (!rec) {
      rec = { id: rid, answers: {}, order: [], index: 0, updatedAt: Date.now() };
      state.progress[rid] = rec;
    }

    const qmap = {};
    qs.forEach((q) => { qmap[q.id] = q; });
    let order = (rec.order || []).filter((id) => qmap[id]);
    let idx = rec.index || 0;

    let remaining = qs.filter((q) => rec.answers[q.id] === undefined);
    if (!order.length || idx >= order.length) {
      if (!remaining.length) {
        rec.answers = {};
        await saveProgress(rec);
        remaining = qs.slice();
      }
      shuffle(remaining);
      order = remaining.map((q) => q.id);
      idx = 0;
    }

    const questions = order.map((id) => qmap[id]).filter(Boolean);
    if (!questions.length) return;

    state.runner = {
      mode: 'random',
      isRandom: true,
      persist: true,
      setId: rid,
      title: `Latihan Acak ${subject}`,
      subject,
      questions,
      order,
      index: Math.min(idx, questions.length - 1),
      answers: { ...(rec.answers || {}) },
      finished: false,
      timeLeft: 0,
      timerId: null
    };
    await saveRunnerProgress();
    renderRunner();
  }

  async function finishRunner() {
    const r = state.runner;
    if (!r || r.finished) return;
    stopRunnerTimer();
    r.finished = true;

    const total = r.questions.length;
    const correct = r.questions.reduce((n, q) => n + (r.answers[q.id] === q.a ? 1 : 0), 0);
    const score = total ? Math.round((correct / total) * 100) : 0;

    if (r.persist) {
      let rec = state.progress[r.setId];
      if (!rec) {
        rec = { id: r.setId, answers: {}, index: 0, updatedAt: Date.now(), finished: false };
        state.progress[r.setId] = rec;
      }
      rec.answers = { ...(r.answers || {}) };
      rec.updatedAt = Date.now();
      if (r.isRandom) {
        rec.order = [];
        rec.index = 0;
        rec.finished = false;
      } else {
        rec.index = Math.max(0, total - 1);
        rec.finished = true;
      }
      await saveProgress(rec);
    }

    const hist = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      setId: r.setId,
      title: r.title,
      subject: r.subject,
      mode: r.mode,
      score,
      correct,
      total,
      ts: Date.now()
    };
    await dbPut(ownDB, 'history', hist);
    state.history.unshift(hist);
    renderRunner();
  }

  async function closeRunner() {
    if (state.runner && !state.runner.finished) await saveRunnerProgress();
    stopRunnerTimer();
    state.runner = null;
    const el = document.getElementById('ak-runner');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
    renderMain();
  }

  async function restartRunner() {
    const r = state.runner;
    if (!r) return;
    const mode = r.mode;
    const isRandom = r.isRandom;
    const setId = r.setId;
    stopRunnerTimer();
    state.runner = null;
    const el = document.getElementById('ak-runner');
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }

    if (isRandom) {
      await startRandom();
    } else if (mode === 'tryout') {
      await openSetRunner(setId, 'tryout');
    } else {
      await openSetRunner(setId, 'latihan', true);
    }
  }

  /* ---------- Navigasi ke engine lama ---------- */
  function clickOld(id) {
    const map = {
      peta: ['peta', 'pelajaran'],
      modul: ['modul', 'rangkuman', 'jurnal'],
      tryout: ['tryout', 'bank soal'],
      rapor: ['rapor', 'statistik'],
      global: ['global', 'lomba', 'analisis'],
      direktori: ['direktori', 'kampus', 'jurnal'],
      pengaturan: ['pengaturan', 'profil', 'backup']
    };
    const kws = map[id] || [id];
    const sels = [
      `[data-action="nav"][data-id="${id}"]`,
      `[data-nav="${id}"]`,
      `[data-view="${id}"]`,
      `[data-route="${id}"]`,
      `#sidebar [data-id="${id}"]`,
      `.sidebar [data-id="${id}"]`
    ];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el && !el.closest('#view-home,#ak-runner,#ak-modal')) {
        el.click();
        return true;
      }
    }
    for (const n of document.querySelectorAll('button,a,[role="button"]')) {
      if (n.closest('#view-home,#ak-runner,#ak-modal')) continue;
      const t = (n.textContent || '').toLowerCase();
      const d = (n.dataset.id || n.dataset.view || '').toLowerCase();
      if (kws.some((k) => t.includes(k) || d.includes(k))) {
        n.click();
        return true;
      }
    }
    return false;
  }

  /* ---------- Action handler ---------- */
  async function handleAction(act, el) {
    const id = el.dataset.id || '';

    if (act === 'ak-tab') {
      state.tab = id || 'beranda';
      state.query = '';
      renderMain();
      const root = document.getElementById('view-home');
      if (root) root.scrollTop = 0;
      return;
    }

    if (act === 'ak-subj') {
      state.selectedSubject = id;
      const body = document.getElementById('ak-bank-body');
      if (body) body.innerHTML = bankBodyHTML();
      return;
    }

    if (act === 'ak-filter') {
      openFilterModal();
      return;
    }

    if (act === 'ak-filter-set') {
      state.filter = id;
      state.query = '';
      closeModal();
      renderMain();
      return;
    }

    if (act === 'ak-close-modal') {
      closeModal();
      return;
    }

    if (act === 'ak-open-sets') {
      openSetsModal();
      return;
    }

    if (act === 'ak-open-set') {
      await openSetRunner(id, 'latihan', false);
      return;
    }

    if (act === 'ak-restart-set') {
      await openSetRunner(id, 'latihan', true);
      return;
    }

    if (act === 'ak-random') {
      await startRandom();
      return;
    }

    if (act === 'ak-start-tryout') {
      await openSetRunner(id, 'tryout');
      return;
    }

    if (act === 'ak-history') {
      openHistoryModal();
      return;
    }

    if (act === 'ak-clear-history') {
      if (!confirm('Hapus semua riwayat latihan?')) return;
      await dbClear(ownDB, 'history');
      state.history = [];
      closeModal();
      renderMain();
      return;
    }

    if (act === 'ak-sync') {
      await syncFromApp();
      await loadOwnData();
      renderMain();
      return;
    }

    if (act === 'ak-reset-bank') {
      if (!confirm('Hapus semua progres dan riwayat Bank Soal?')) return;
      await dbClear(ownDB, 'progress');
      await dbClear(ownDB, 'history');
      state.progress = {};
      state.history = [];
      renderMain();
      return;
    }

    if (act === 'ak-open-engine') {
      hideHome();
      setTimeout(() => { clickOld(id); }, 40);
      return;
    }

    if (act === 'ak-runner-opt') {
      const r = state.runner;
      if (!r || r.finished) return;
      const q = r.questions[r.index];
      if (!q) return;
      r.answers[q.id] = Number(id);
      await saveRunnerProgress();
      renderRunner();
      return;
    }

    if (act === 'ak-runner-next') {
      const r = state.runner;
      if (!r || r.finished) return;
      if (r.index < r.questions.length - 1) {
        r.index += 1;
        await saveRunnerProgress();
        renderRunner();
      } else {
        await finishRunner();
      }
      return;
    }

    if (act === 'ak-runner-prev') {
      const r = state.runner;
      if (!r || r.finished || r.index <= 0) return;
      r.index -= 1;
      await saveRunnerProgress();
      renderRunner();
      return;
    }

    if (act === 'ak-runner-close') {
      await closeRunner();
      return;
    }

    if (act === 'ak-runner-restart') {
      await restartRunner();
      return;
    }
  }

  /* ---------- Bind events ---------- */
  function bindOnce() {
    if (bound) return;
    bound = true;

    document.addEventListener('click', async (e) => {
      const modal = document.getElementById('ak-modal');
      if (modal && !modal.classList.contains('hidden') && e.target === modal) {
        closeModal();
        return;
      }
      const el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      const act = el.dataset.action || '';
      if (!act.startsWith('ak-')) return;
      e.preventDefault();
      await handleAction(act, el);
    });

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'ak-search-input') {
        state.query = e.target.value || '';
        const body = document.getElementById('ak-bank-body');
        if (body) body.innerHTML = bankBodyHTML();
      }
    });

    // Kalau user kembali lewat menu Beranda engine lama, tampilkan overlay baru
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('#view-home,#ak-runner,#ak-modal')) return;
      const el = e.target.closest ? e.target.closest('button,a,[role="button"]') : null;
      if (!el) return;
      const txt = (el.textContent || '').toLowerCase().trim();
      const id = (el.dataset.id || el.dataset.view || '').toLowerCase();
      if (id === 'home' || id === 'beranda' || txt === 'beranda') {
        setTimeout(showHome, 60);
      }
    });
  }

  /* ---------- Init ---------- */
  async function init() {
    try {
      ownDB = await openOwnDB();
      await syncFromApp();
      await loadOwnData();
    } catch (e) {
      console.warn('[CendekiaBank]', e);
    }
    ensureOverlays();
    ensureHome();
    renderMain();
    bindOnce();

    setInterval(() => {
      if (!document.getElementById('view-home')) {
        ensureHome();
        renderMain();
      }
    }, 1500);
  }

  window.CendekiaHomeUI = { showHome, hideHome, renderMain };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
