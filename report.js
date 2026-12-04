// "Report a problem". Everything here is user-triggered; see report.py for what is removed from the text.
(() => {
  const css = `
  #rp-btn{display:none !important;position:fixed;right:14px;bottom:14px;z-index:-1;opacity:0;pointer-events:none}
  #rp-dlg{width:min(720px,94vw);max-height:90vh;overflow:auto;background:var(--blue-surface-solid,#0d152e);color:var(--text-primary,#f8fafc);border:1px solid var(--blue-border-bright,rgba(30,96,255,.38));border-radius:var(--radius-xl,20px);padding:24px;font:14px/1.5 var(--font-sans,system-ui,sans-serif);box-shadow:var(--shadow-lg,0 16px 40px rgba(0,0,0,.65))}
  #rp-dlg::backdrop{background:rgba(3,6,15,.78);backdrop-filter:blur(6px)}
  #rp-dlg h2{margin:0 0 6px;font-family:var(--font-display,inherit);font-size:20px;font-weight:800;color:var(--white,#f4f6fb)}
  #rp-dlg .rp-card{background:var(--ink-dark,#060a16);border:1px solid var(--blue-border,rgba(30,96,255,.18));border-radius:var(--radius-lg,14px);padding:14px 16px;margin:12px 0}
  #rp-dlg .rp-card b{display:block;margin-bottom:4px;color:var(--yellow,#ffd000);font-size:14px}
  #rp-dlg .rp-safe{border-color:var(--saffron,#ff6f00);box-shadow:0 0 18px var(--saffron-glow-subtle,rgba(255,111,0,.16))}
  #rp-dlg p{margin:4px 0;color:var(--text-muted,#94a3b8);font-size:13px}
  #rp-dlg textarea{width:100%;box-sizing:border-box;background:var(--ink-slate,#040814);color:var(--text-primary,#f8fafc);border:1px solid var(--border-glass-bright,rgba(255,255,255,.16));border-radius:var(--radius-md,10px);padding:10px 12px;font:12px/1.45 var(--font-mono,ui-monospace,Consolas,monospace)}
  #rp-dlg textarea:focus{outline:2px solid var(--saffron,#ff6f00);outline-offset:2px}
  #rp-dlg button,#rp-dlg a.rp-a{background:var(--saffron-gradient,linear-gradient(135deg,#ff6f00 0%,#ff8c00 100%));color:var(--white,#f4f6fb);border:1px solid var(--saffron-bright,#ff8c00);border-radius:var(--radius-md,10px);padding:9px 16px;font:700 13px var(--font-sans,system-ui,sans-serif);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px;margin-top:8px;box-shadow:0 2px 10px var(--saffron-glow,rgba(255,111,0,.4))}
  #rp-dlg button:hover:not([disabled]),#rp-dlg a.rp-a:hover{background:var(--saffron-gradient-hover,linear-gradient(135deg,#ff8c00 0%,#ff5100 100%))}
  #rp-dlg button[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none}
  #rp-dlg .rp-x{background:var(--blue-surface-solid,#0d152e);color:var(--text-primary,#f8fafc);border:1px solid var(--blue-border-bright,rgba(30,96,255,.38));box-shadow:none}
  #rp-dlg .rp-x:hover{background:var(--blue-surface-hover,rgba(17,29,66,.9));border-color:var(--blue-accent,#1e60ff)}
  #rp-dlg label.rp-c{display:flex;gap:8px;align-items:center;margin-top:8px;color:var(--text-secondary,#cbd5e1);font-size:13px}
  #rp-msg{margin-top:8px;color:var(--yellow,#ffd000);font-size:12.5px;font-weight:600}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    kids.forEach(k => n.append(k)); return n;
  };
  const en = t => el('p', { textContent: t });

  const btn = el('button', { id: 'rp-btn', type: 'button', textContent: '⚑ Report a Problem' });
  const dlg = el('dialog', { id: 'rp-dlg' });
  const note = el('textarea', { rows: 2, placeholder: 'What went wrong? (optional)' });
  const diag = el('textarea', { rows: 9, readOnly: true });
  const consent = el('input', { type: 'checkbox', id: 'rp-consent' });
  const sendBtn = el('button', { type: 'button', textContent: 'Send directly', disabled: true });
  const issueA = el('a', { className: 'rp-a', target: '_blank', rel: 'noopener', textContent: 'Open GitHub issue' });
  const dlA = el('a', { className: 'rp-a', textContent: 'Download diagnostics' });
  const msg = el('div', { id: 'rp-msg' });
  let canSend = false, timer = 0;

  const card = (cls, title, ...body) => el('div', { className: 'rp-card ' + cls },
    el('b', { textContent: title }), ...body);

  dlg.append(
    el('h2', { textContent: 'Report a Problem' }),
    en('Something broke? Let us know so it can be fixed. You choose how much to share. Nothing is sent unless you press a button.'),
    note,
    card('rp-safe', '1 · GitHub issue (safest)',
      en('Opens a pre-filled page on GitHub. You can read it, edit it, and press Submit yourself. It is public, so links, usernames, e-mails, and IP addresses are removed first.'),
      issueA),
    card('', '2 · Download the diagnostics file',
      en('Saves the same technical log as a local file. Send it manually if needed. Your log stays strictly on your computer until you share it.'),
      dlA),
    card('', '3 · Send directly to the developer (optional)',
      en('If you want a fix quickly, send the text below straight to the developer. Only technical details: versions and error messages. No personal data, no videos, no links.'),
      diag,
      el('label', { className: 'rp-c' }, consent, el('span', { textContent: 'I have read this text and allow sending it.' })),
      sendBtn, msg),
    el('button', { className: 'rp-x', type: 'button', textContent: 'Close', onclick: () => dlg.close() }));
  document.body.append(btn, dlg);

  const refresh = async () => {
    try {
      const r = await fetch('/report/info?note=' + encodeURIComponent(note.value));
      const j = await r.json();
      diag.value = j.diagnostics; issueA.href = j.issue_url;
      dlA.href = '/report/download?note=' + encodeURIComponent(note.value); dlA.download = 'saffronclipper-diagnostics.txt';
      canSend = !!j.can_send;
      if (!canSend) msg.textContent = 'Direct sending is not set up in this version. Use option 1 or 2.';
      sendBtn.disabled = !(consent.checked && canSend);
    } catch (e) { diag.value = 'Could not read diagnostics: ' + e.message; }
  };
  btn.onclick = () => { msg.textContent = ''; dlg.showModal(); refresh(); };
  note.oninput = () => { clearTimeout(timer); timer = setTimeout(refresh, 400); };
  consent.onchange = () => { sendBtn.disabled = !(consent.checked && canSend); };
  sendBtn.onclick = async () => {
    sendBtn.disabled = true; msg.textContent = '…';
    try {
      const r = await fetch('/report/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consent: consent.checked, note: note.value }) });
      const j = await r.json();
      msg.textContent = j.message || j.detail || 'Done';
    } catch (e) { msg.textContent = 'Could not send: ' + e.message; }
    sendBtn.disabled = !(consent.checked && canSend);
  };

  // Errors the page itself catches are written to the local log (server removes links/paths). Never loops on its own failures.
  let logging = false;
  const logErr = (stage, error) => {
    if (logging) return; logging = true;
    fetch('/report/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stage, error: String(error).slice(0, 600) }) })
      .catch(() => {}).finally(() => { logging = false; });
  };
  addEventListener('unhandledrejection', e => logErr('page', (e.reason && e.reason.message) || e.reason));
  addEventListener('error', e => logErr('page', e.message));
})();
