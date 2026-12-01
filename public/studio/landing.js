// Landing de Gravle Studio: formulario de la lista de espera.
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const source = params.get('ref') || params.get('utm_source') || '';
  const track = (name, data) => { try { if (window.umami && window.umami.track) window.umami.track(name, data); } catch (e) {} };
  const KEY = 'gravle-studio-waitlist';
  const joined = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };

  function showDone(form) {
    const d = document.createElement('div');
    d.className = 'done';
    d.innerHTML = '<b>You’re on the list 🎉</b>We’ll email you the day Gravle Studio opens. Meanwhile, you can <a href="/studio/duel/">try the live duel</a>.';
    form.replaceWith(d);
  }

  document.querySelectorAll('form.wl').forEach((form) => {
    if (joined()) { showDone(form); return; }
    const msg = form.querySelector('.msg'), btn = form.querySelector('button');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.email.value.trim();
      msg.className = 'msg'; msg.textContent = '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.className = 'msg err'; msg.textContent = 'Please enter a valid email address.'; form.email.focus(); return; }
      btn.disabled = true; const label = btn.textContent; btn.textContent = 'Joining…';
      try {
        const res = await fetch('/api/waitlist', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, use: form.use ? form.use.value : '', source, website: form.website.value }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
        try { localStorage.setItem(KEY, '1'); } catch (e2) {}
        track('waitlist-signup', { where: form.dataset.where || '', use: form.use ? form.use.value : '' });
        document.querySelectorAll('form.wl').forEach(showDone);
      } catch (err) {
        msg.className = 'msg err'; msg.textContent = err.message || 'Something went wrong. Please try again.';
        btn.disabled = false; btn.textContent = label;
      }
    });
  });

  // «X people are already waiting»: solo se muestra cuando ya es un número que da confianza.
  fetch('/api/waitlist/count').then((r) => r.json()).then((d) => {
    const el = document.getElementById('count');
    if (el && d.count >= 25) el.textContent = d.count + ' people are already waiting.';
  }).catch(() => {});
})();
