/* home-ui.js — UI Beranda CendekiaLab (tanpa cloud) */
(function () {
  const HOME_HTML = `
  <div id="view-home" class="ch-home">
    <header class="ch-header">
      <div class="ch-brand">
        <button class="ch-icon-btn" data-action="open-all-menu" aria-label="Menu" style="margin-right:4px">☰</button>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M12 3 2 8l10 5 10-5-10-5Z" fill="#237a5c"/>
          <path d="M5 10.5V16l7 3.5 7-3.5v-5.5" stroke="#237a5c" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
        Cendekia<span>Lab</span>
      </div>
      <div style="display:flex;gap:8px">
        <button class="ch-icon-btn" data-action="open-search" aria-label="Cari">🔍</button>
        <button class="ch-icon-btn" data-action="nav" data-id="notif" aria-label="Notifikasi">🔔</button>
      </div>
    </header>

    <section class="ch-hero">
      <div>
        <h1>Halo, Fauzan!</h1>
        <p>Terus belajar, wujudkan<br>masa depan terbaikmu ✨</p>
      </div>
      <svg class="ch-hero-art" viewBox="0 0 120 110" fill="none" aria-hidden="true">
        <rect x="18" y="70" width="76" height="18" rx="6" fill="#237a5c"/>
        <rect x="24" y="60" width="64" height="12" rx="4" fill="#e9f5ef" stroke="#237a5c" stroke-width="2"/>
        <path d="M30 48 58 34l30 14-30 14-28-14Z" fill="#1d2b26"/>
        <path d="M82 48v18" stroke="#d9a441" stroke-width="3" stroke-linecap="round"/>
        <circle cx="82" cy="68" r="4" fill="#d9a441"/>
      </svg>
    </section>

    <section class="ch-card ch-progress" data-action="nav" data-id="rapor" role="button" tabindex="0">
      <div class="ch-ring">
        <svg width="74" height="74">
          <circle cx="37" cy="37" r="30" stroke="#e8efec" stroke-width="7" fill="none"/>
          <circle id="ch-ring-val" cx="37" cy="37" r="30" stroke="#237a5c" stroke-width="7"
            fill="none" stroke-linecap="round" stroke-dasharray="188.5" stroke-dashoffset="52.8"/>
        </svg>
        <strong id="ch-progress-pct">72%</strong>
      </div>
      <div class="ch-progress-body">
        <small>Progres Belajar Kamu</small>
        <h3 id="ch-progress-label">Kelas 3 · 12 dari 16 materi</h3>
        <div class="ch-bar"><i id="ch-progress-bar" style="width:72%"></i></div>
      </div>
      <span aria-hidden="true">›</span>
    </section>

    <div class="ch-section-head">
      <h2>Akses Cepat</h2>
      <button class="ch-link" data-action="open-all-menu">Lihat Semua ›</button>
    </div>

    <nav class="ch-quick" aria-label="Akses Cepat">
      <button data-action="nav" data-id="peta"><span class="q-ico">📖</span><span>Pelajaran<br>&amp; Peta</span></button>
      <button data-action="nav" data-id="modul"><span class="q-ico">📄</span><span>Modul &amp;<br>Rangkuman</span></button>
      <button data-action="nav" data-id="tryout"><span class="q-ico">☑️</span><span>Tryout &amp;<br>Bank Soal</span></button>
      <button data-action="nav" data-id="rapor"><span class="q-ico">📊</span><span>Rapor &amp;<br>Statistik</span></button>
      <button data-action="nav" data-id="global"><span class="q-ico">🌐</span><span>Analisis<br>Global</span></button>
    </nav>

    <div class="ch-section-head">
      <h2>Belajar Sekarang</h2>
    </div>

    <article class="ch-card ch-continue">
      <div class="ch-thumb" aria-hidden="true">
        <svg width="76" height="60" viewBox="0 0 76 60" fill="none">
          <rect x="6" y="8" width="64" height="42" rx="8" fill="#fff" stroke="#237a5c" stroke-width="3"/>
          <path d="M33 22l14 8-14 8V22Z" fill="#237a5c"/>
        </svg>
      </div>
      <div class="ch-continue-body">
        <span class="ch-badge" id="ch-continue-subj">Matematika</span>
        <h3 id="ch-continue-title">Bab 1: Mengenal Perangkat Digital</h3>
        <div class="ch-meta">⏱ ± 20 menit</div>
      </div>
      <button class="ch-play" id="ch-continue-btn" data-action="continue-learn" aria-label="Lanjut Belajar">▶</button>
    </article>

    <div class="ch-tips" data-action="open-tips" role="button" tabindex="0">
      <div style="font-size:24px">💡</div>
      <div class="ch-tips-body">
        <strong>Tips Hari Ini</strong>
        <p>Konsisten belajar 30 menit setiap hari akan membuatmu lebih unggul!</p>
      </div>
      <span aria-hidden="true">›</span>
    </div>

    <nav class="ch-bottom-nav" aria-label="Navigasi Bawah">
      <button class="active" data-action="nav" data-id="home"><span class="nav-ico">🏠</span>Beranda</button>
      <button data-action="nav" data-id="modul"><span class="nav-ico">🔖</span>Jurnal</button>
      <button data-action="nav" data-id="notif"><span class="nav-ico">🔔</span>Notifikasi</button>
      <button data-action="nav" data-id="settings"><span class="nav-ico">👤</span>Profil</button>
    </nav>
  </div>`;

  function showHome() {
    const home = document.getElementById('view-home');
    if (home) home.classList.remove('hidden');
    document.body.classList.add('cendekia-home');
  }

  function hideHome() {
    const home = document.getElementById('view-home');
    if (home) home.classList.add('hidden');
    document.body.classList.remove('cendekia-home');
  }

  function clickOldNav(id) {
    const keywords = {
      peta: ['peta', 'pelajaran'],
      modul: ['modul', 'rangkuman', 'jurnal'],
      tryout: ['tryout', 'bank soal'],
      rapor: ['rapor', 'statistik'],
      global: ['global', 'lomba', 'analisis'],
      settings: ['pengaturan', 'profil', 'backup'],
      notif: ['notif']
    };
    const cands = [
      `[data-action="nav"][data-id="${id}"]`,
      `[data-nav="${id}"]`,
      `[data-view="${id}"]`,
      `[data-route="${id}"]`,
      `#sidebar [data-id="${id}"]`,
      `.sidebar [data-id="${id}"]`
    ];
    for (const sel of cands) {
      const el = document.querySelector(sel);
      if (el && !el.closest('#view-home')) { el.click(); return true; }
    }
    const kws = keywords[id] || [id];
    const nodes = document.querySelectorAll('button, a, [role="button"]');
    for (const n of nodes) {
      if (n.closest('#view-home')) continue;
      const t = (n.textContent || '').toLowerCase();
      if (kws.some(k => t.includes(k))) { n.click(); return true; }
    }
    return false;
  }

  function mount() {
    if (!document.getElementById('view-home')) {
      document.body.insertAdjacentHTML('beforeend', HOME_HTML);
    }
    showHome();
  }

  function bind() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el) {
        const act = el.dataset.action;
        const id = el.dataset.id;
        if (act === 'open-tips') {
          alert('Tips CendekiaLab:\nKonsisten belajar 30 menit setiap hari lebih efektif daripada semalam suntuk.');
          return;
        }
        if (act === 'open-all-menu') {
          hideHome();
          setTimeout(() => {
            const btn = document.querySelector(
              '[data-action="toggle-sidebar"], #menuBtn, .menu-btn, .hamburger, [aria-label*="menu" i]'
            );
            if (btn && !btn.closest('#view-home')) btn.click();
          }, 30);
          return;
        }
        if (act === 'nav' && id) {
          if (id === 'home' || id === 'beranda') {
            showHome();
            return;
          }
          hideHome();
          setTimeout(() => {
            if (!clickOldNav(id)) {
              const btn = document.querySelector('[data-action="toggle-sidebar"], #menuBtn, .menu-btn, .hamburger');
              if (btn && !btn.closest('#view-home')) btn.click();
            }
          }, 30);
          return;
        }
        if (act === 'continue-learn') {
          hideHome();
          setTimeout(() => {
            if (!clickOldNav('peta')) clickOldNav('modul');
          }, 30);
        }
      }

      // Jika user klik menu Beranda bawaan app.js, tampilkan lagi UI baru
      const old = e.target.closest('button, a, [role="button"]');
      if (old && !old.closest('#view-home')) {
        const txt = (old.textContent || '').toLowerCase().trim();
        const id = (old.dataset.id || old.dataset.view || '').toLowerCase();
        if (id === 'home' || id === 'beranda' || txt === 'beranda') {
          setTimeout(showHome, 50);
        }
      }
    }, { passive: true });
  }

  function init() {
    mount();
    bind();
  }

  window.CendekiaHomeUI = { showHome, hideHome };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
