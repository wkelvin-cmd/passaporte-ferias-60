/* Login por e-mail + senha, compartilhado pelo app do cliente e pela área da equipe.
   Uma conta serve para os dois: quem é da equipe usa o mesmo e-mail e senha no passaporte. */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function authError(e) {
  const m = (e && e.message) || String(e);
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos. Se você entrou antes pelo link do e-mail, toque em "Esqueci minha senha" ou crie a senha pelo app onde já está logado.';
  if (/already registered|already been registered|user already exists/i.test(m)) return 'Esse e-mail já tem conta. Use "Entrar" com sua senha.';
  if (/password should be at least|weak password/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/email not confirmed/i.test(m)) return 'Seu e-mail ainda não foi confirmado. Confira a caixa de entrada.';
  const sec = m.match(/after (\d+) seconds/i);
  if (sec) return `Aguarde ${sec[1]} segundos e tente de novo.`;
  if (/rate limit|over_email/i.test(m)) return 'Muitos e-mails enviados agora. Tente de novo em alguns minutos.';
  if (/valid email|invalid email|email address/i.test(m)) return 'Digite um e-mail válido.';
  return m;
}

/**
 * Renderiza o formulário de acesso.
 * opts: { api, kicker, title, intro, notice, defaultMode: 'entrar'|'criar', email, onSuccess(), demoHint }
 */
export function renderAuth(container, opts) {
  let mode = opts.defaultMode || 'entrar';
  let email = opts.email || '';
  const draw = (error = '', info = '') => {
    const criar = mode === 'criar';
    container.innerHTML = `
      ${opts.kicker ? `<div class="kicker">${esc(opts.kicker)}</div>` : ''}
      <h2 class="display" style="margin:10px 0 8px">${esc(criar ? (opts.titleCreate || 'Crie sua conta') : (opts.title || 'Entrar'))}</h2>
      <p class="lead" style="color:var(--muted);line-height:1.5;margin:0 0 20px">${criar ? 'Escolha uma senha. Ela vale para o passaporte e, se você for da equipe, para a área da equipe.' : esc(opts.intro || 'Entre com seu e-mail e senha.')}</p>
      ${opts.notice ? `<div class="notice"><span class="ic">💡</span><div>${opts.notice}</div></div>` : ''}
      ${error ? `<div class="err-box">${esc(error)}</div>` : ''}
      ${info ? `<div class="notice"><span class="ic">✉️</span><div>${esc(info)}</div></div>` : ''}
      <div class="field"><label for="au-em">E-mail</label><input class="input" id="au-em" type="email" inputmode="email" autocomplete="email" placeholder="seuemail@exemplo.com" value="${esc(email)}" /></div>
      <div class="field"><label for="au-pw">Senha</label>
        <div style="position:relative"><input class="input" id="au-pw" type="password" autocomplete="${criar ? 'new-password' : 'current-password'}" placeholder="${criar ? 'Mínimo de 6 caracteres' : 'Sua senha'}" style="padding-right:64px" />
        <button type="button" class="link-btn" id="au-eye" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);text-decoration:none;font-size:13px">ver</button></div></div>
      ${criar ? `<div class="field"><label for="au-pw2">Repita a senha</label><input class="input" id="au-pw2" type="password" autocomplete="new-password" /></div>` : ''}
      ${opts.demoHint ? `<p class="hint warn">${esc(opts.demoHint)}</p>` : ''}
      <button class="btn btn-primary" id="au-go" style="margin-top:6px">${criar ? 'Criar conta e entrar' : 'Entrar'}</button>
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="link-btn" id="au-sw">${criar ? 'Já tenho conta: entrar' : 'Primeira vez? Criar conta'}</button>
        ${criar ? '' : '<button class="link-btn" id="au-fg">Esqueci minha senha</button>'}
      </div>`;
    const em = container.querySelector('#au-em'), pw = container.querySelector('#au-pw'), pw2 = container.querySelector('#au-pw2');
    (email ? pw : em).focus();
    container.querySelector('#au-eye').onclick = (e) => { const show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; if (pw2) pw2.type = pw.type; e.currentTarget.textContent = show ? 'ocultar' : 'ver'; };
    container.querySelector('#au-sw').onclick = () => { email = em.value.trim(); mode = criar ? 'entrar' : 'criar'; draw(); };
    container.querySelector('#au-fg')?.addEventListener('click', async () => {
      email = em.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return draw('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
      try { await opts.api.resetPassword(email); draw('', 'Mandamos um link para criar uma nova senha. Abra o e-mail neste aparelho e toque no link.'); }
      catch (e) { draw(authError(e)); }
    });
    const go = async () => {
      email = em.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return draw('Digite um e-mail válido.');
      if (pw.value.length < 6) return draw('A senha precisa ter pelo menos 6 caracteres.');
      if (criar && pw.value !== pw2.value) return draw('As duas senhas não são iguais.');
      const b = container.querySelector('#au-go'); b.disabled = true; b.innerHTML = '<span class="spinner"></span>';
      try {
        if (criar) {
          const r = await opts.api.signUp(email, pw.value);
          if (r && r.needsConfirm) { mode = 'entrar'; return draw('', 'Conta criada! Confirme pelo link que mandamos no seu e-mail e depois entre com sua senha.'); }
        } else await opts.api.signIn(email, pw.value);
        await opts.onSuccess();
      } catch (e) { draw(authError(e)); }
    };
    container.querySelector('#au-go').onclick = go;
    [em, pw, pw2].forEach((i) => i && (i.onkeydown = (e) => e.key === 'Enter' && go()));
  };
  draw();
}

/** Folha para criar ou trocar a senha de quem já está logado (inclui quem entrou pelo link do e-mail). */
export function passwordForm(container, api, { title = 'Senha de acesso', onDone } = {}) {
  container.innerHTML = `<div class="field"><label for="np1">${esc(title)}</label>
      <input class="input" id="np1" type="password" autocomplete="new-password" placeholder="Nova senha (mínimo 6)" /></div>
    <div class="field"><input class="input" id="np2" type="password" autocomplete="new-password" placeholder="Repita a nova senha" /></div>
    <div id="npErr"></div>
    <button class="btn btn-ghost" id="npGo">Salvar senha</button>`;
  container.querySelector('#npGo').onclick = async (ev) => {
    const a = container.querySelector('#np1').value, b = container.querySelector('#np2').value, err = container.querySelector('#npErr');
    if (a.length < 6) { err.innerHTML = '<div class="err-box">A senha precisa ter pelo menos 6 caracteres.</div>'; return; }
    if (a !== b) { err.innerHTML = '<div class="err-box">As duas senhas não são iguais.</div>'; return; }
    const btn = ev.currentTarget; btn.disabled = true;
    try { await api.setPassword(a); err.innerHTML = ''; container.querySelector('#np1').value = ''; container.querySelector('#np2').value = ''; onDone?.(); }
    catch (e) { err.innerHTML = `<div class="err-box">${esc(authError(e))}</div>`; }
    btn.disabled = false;
  };
}
