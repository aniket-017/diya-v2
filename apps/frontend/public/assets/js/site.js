// Diya website: tiny progressive enhancement. Every page works without JS.

// Footer year + nav border on scroll
document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = String(new Date().getFullYear())));
const nav = document.querySelector('.nav');
if (nav) {
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// Reveal sections as they scroll into view
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: 0.12 })
  : null;
document.querySelectorAll('.reveal').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));

// Forms (support + account deletion) → POST /v1/requests on the Diya server
document.querySelectorAll('form[data-request]').forEach((form) => {
  const msg = form.querySelector('.form-msg');
  const btn = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    if (data.website) return; // honeypot: bots fill hidden fields
    msg.className = 'form-msg';
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Sending…';
    try {
      const res = await fetch('/v1/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: form.dataset.request,
          email: data.email,
          accountId: data.accountId || undefined,
          message: data.message || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Something went wrong');
      form.reset();
      msg.className = 'form-msg ok';
      msg.textContent =
        form.dataset.request === 'delete'
          ? `Request received (ref ${body.ref}). We’ll confirm by email and delete your data within 30 days.`
          : `Thanks! We got your message (ref ${body.ref}) and will reply by email.`;
    } catch (e) {
      msg.className = 'form-msg err';
      msg.textContent = e.message === 'invalid input' ? 'Please check your email address and try again.' : e.message;
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
});

// Invite page: /i/DIYA-XXXX
const invite = document.querySelector('[data-invite]');
if (invite) {
  const code = decodeURIComponent(location.pathname.split('/').pop() || '').toUpperCase().slice(0, 12);
  const codeEl = invite.querySelector('.code');
  const title = invite.querySelector('h1');
  const open = invite.querySelector('[data-open]');
  codeEl.textContent = code || 'DIYA-····';
  open.href = `diya://invite?code=${encodeURIComponent(code)}`;
  if (/^DIYA-[A-Z2-9]{4}$/.test(code)) {
    fetch(`/v1/invites/${encodeURIComponent(code)}/preview`)
      .then((r) => r.json())
      .then((p) => {
        if (p.valid && p.inviterName) title.innerHTML = `<em></em> invited you to light a diya together`, (title.querySelector('em').textContent = p.inviterName);
        else if (!p.valid) invite.querySelector('[data-status]').textContent = 'This invite has expired or was already used. Ask your friend for a new link.';
      })
      .catch(() => {});
  }
}
