/* home-ui.js — Binding UI Beranda baru, event delegation aman */
(function () {
  function setProgress(pct, label) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    const ring = document.getElementById('ch-ring-val');
    const pctEl = document.getElementById('ch-progress-pct');
    const bar = document.getElementById('ch-progress-bar');
    const lbl = document.getElementById('ch-progress-label');
    if (ring) {
      const C = 2 * Math.PI * 30; // 188.5
      ring.style.strokeDasharray = String(C);
      ring.style.strokeDashoffset = String(C * (1 - p / 100));
    }
    if (pctEl) pctEl.textContent = p + '%';
    if (bar) bar.style.width = p + '%';
    if (lbl && label) lbl.textContent = label;
  }

  function bindHomeEvents() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const act = el.dataset.action;
      const id = el.dataset.id;

      if (act === 'continue-learn') {
        const targetId = el.dataset.packId || localStorage.getItem('cendekia_last_pack') || '';
        if (targetId && typeof window.openReader === 'function') {
          window.openReader(targetId);
        } else {
          document.dispatchEvent(new CustomEvent('cendekia:navigate', { detail: { view: 'peta' } }));
        }
      }
      if (act === 'open-all-menu') {
        const sb = document.querySelector('.sidebar, #sidebar, .drawer');
        if (sb) sb.classList.toggle('open');
        document.dispatchEvent(new CustomEvent('cendekia:toggle-sidebar'));
      }
      if (act === 'open-tips') {
        alert('Tips CendekiaLab:\nKonsisten belajar 30 menit setiap hari + istirahat 5 menit (Pomodoro) lebih efektif daripada belajar semalam suntuk.');
      }
    }, { passive: true });
  }

  window.CendekiaHomeUI = { setProgress };
  document.addEventListener('DOMContentLoaded', bindHomeEvents);
  if (document.readyState !== 'loading') bindHomeEvents();
})();