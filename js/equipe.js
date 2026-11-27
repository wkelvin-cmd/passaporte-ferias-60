import { getApi, resetDemo } from './api.js?v=3';
import { INK_BY_UNIT } from './card.js?v=3';

const app = document.getElementById('app');
const layer = document.getElementById('layer');
const S = { api: null, cat: null, staff: null, tab: 'carimbar', unit: null, client: null, pass: null, sala: null, results: [], flash: null, email: '' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const unitName = (id) => S.cat.unidades.find((u) => u.id === id)?.nome || '—';
const fmt = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const isManager = () => ['gerente', 'gestor'].includes(S.staff?.perfil);
const isGestor = () => S.staff?.perfil === 'gestor';
const INVITE = new URLSearchParams(location.search).get('convite');
const CODE_CHARS = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;

function toast(t, err = false) { const el = document.createElement('div'); el.className = 'toast' + (err ? ' err' : ''); el.style.bottom = '28px'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 3400); }
const busy = (b, on) => { if (!b) return; b.disabled = on; if (on) { b.dataset.l = b.innerHTML; b.innerHTML = '<span class="spinner"></span>'; } else b.innerHTML = b.dataset.l; };
const avatar = (c, cls = 'mini-av') => `<div class="${cls}">${c.foto_url ? `<img src="${esc(c.foto_url)}" alt="" />` : esc((c.nome_exibicao || c.nome || '?')[0].toUpperCase())}</div>`;
const errMsg = (e) => (e && e.message) || String(e);

async function boot() {
  S.api = await getApi();
  if (S.api.demo) {
    const p = document.createElement('div'); p.className = 'demo-pill'; p.innerHTML = 'MODO DEMO <button>reiniciar</button>';
    document.body.appendChild(p); p.querySelector('button').onclick = () => { resetDemo(); location.reload(); };
  }
  S.cat = await S.api.catalog();
  const user = await S.api.session();
  let entered = false;
  S.api.onLogin?.(() => { if (!entered && !S.staff) { entered = true; afterLogin(); } });
  if (!user) return viewLogin();
  entered = true;
  await afterLogin();
}

async function afterLogin() {
  S.staff = await S.api.staff();
  if (INVITE && (!S.staff || S.api.demo)) return viewInvite();
  if (!S.staff) return viewDenied();
  S.unit = S.staff.unidade_id || S.cat.unidades[0].id;
  viewShell();
}

/* --------------------------------- LOGIN --------------------------------- */
function viewLogin(step = 'email', error = '') {
  app.innerHTML = `<section class="panel login-card">
    <img src="assets/logo.png" alt="60 Minutos" style="width:64px;margin-bottom:14px" />
    <div class="kicker">Passaporte Modo Férias</div>
    <h2 class="display" style="font-size:40px;margin:8px 0 6px">Área da equipe</h2>
    <p class="muted" style="margin:0 0 20px;line-height:1.5">${step === 'email' ? (INVITE ? 'Você recebeu um convite! Entre com o seu e-mail para ativar o acesso. Você recebe um código de 6 dígitos.' : 'Entre com o e-mail cadastrado pelo marketing. Você recebe um código de 6 dígitos.') : `Mandamos um e-mail para <b style="color:var(--text)">${esc(S.email)}</b>. <b style="color:var(--text)">Abra e toque no link para entrar</b>. Se vier um código, digite abaixo.`}</p>
    ${error ? `<div class="err-box">${esc(error)}</div>` : ''}
    ${step === 'email'
      ? `<div class="field"><label>E-mail</label><input class="input" id="em" type="email" value="${esc(S.email)}" placeholder="voce@60minutos.com" /></div><button class="btn btn-primary" id="go">Enviar código</button>`
      : `<div class="field"><label>Código</label><input class="input" id="tk" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="font-size:26px;letter-spacing:.4em;text-align:center" /></div>
         ${S.api.demo ? '<p class="hint warn">Modo demo: qualquer código de 6 números entra como gestor.</p>' : ''}
         <button class="btn btn-primary" id="go">Entrar</button><div style="text-align:center;margin-top:8px"><button class="link-btn" id="bk">Trocar e-mail</button></div>`}
  </section>`;
  const go = app.querySelector('#go');
  if (step === 'email') {
    const em = app.querySelector('#em'); em.focus();
    const send = async () => {
      S.email = em.value.trim().toLowerCase();
      if (!S.email.includes('@')) return viewLogin('email', 'Digite um e-mail válido.');
      busy(go, true);
      try { await S.api.sendCode(S.email); viewLogin('code'); }
      catch (e) { const m = errMsg(e); const sec = m.match(/after (\d+) seconds/i);
        viewLogin('email', sec ? `Aguarde ${sec[1]} segundos para pedir outro e-mail.` : /rate limit/i.test(m) ? 'Limite de e-mails de acesso atingido por agora. Tente de novo daqui a pouco (até 1 hora). Se já recebeu um e-mail, use o link dele.' : m); }
    };
    go.onclick = send; em.onkeydown = (e) => e.key === 'Enter' && send();
  } else {
    const tk = app.querySelector('#tk'); tk.focus();
    const ok = async () => {
      busy(go, true);
      try { await S.api.verifyCode(S.email, tk.value.trim()); await afterLogin(); } catch (e) { viewLogin('code', 'Código inválido ou expirado.'); }
    };
    go.onclick = ok; tk.oninput = () => { tk.value = tk.value.replace(/\D/g, ''); if (tk.value.length === 6) ok(); };
    app.querySelector('#bk').onclick = () => viewLogin('email');
  }
}

function viewInvite(error = '') {
  app.innerHTML = `<section class="panel login-card"><div style="font-size:42px">🎟️</div>
    <div class="kicker" style="margin-top:8px">Convite da equipe</div>
    <h2 class="display" style="font-size:36px;margin:8px 0">Bem-vindo ao Passaporte</h2>
    <p class="muted" style="line-height:1.5;margin:0 0 18px">Confirme seu nome para ativar seu acesso à área da equipe.</p>
    ${error ? `<div class="err-box">${esc(error)}</div>` : ''}
    <div class="field"><label>Seu nome</label><input class="input" id="nm" placeholder="Como a equipe te chama" /></div>
    <button class="btn btn-primary" id="ok">Ativar meu acesso</button></section>`;
  const nm = app.querySelector('#nm'); nm.focus();
  app.querySelector('#ok').onclick = async (ev) => {
    if (nm.value.trim().length < 2) return viewInvite('Digite seu nome.');
    busy(ev.currentTarget, true);
    try {
      await S.api.acceptInvite(INVITE, nm.value.trim());
      history.replaceState(null, '', location.pathname + (S.api.demo ? '?demo=1' : ''));
      S.staff = await S.api.staff();
      S.unit = S.staff.unidade_id || S.cat.unidades[0].id;
      toast('Acesso ativado!'); viewShell();
    } catch (e) { viewInvite(errMsg(e)); }
  };
}

function viewDenied() {
  app.innerHTML = `<section class="panel login-card"><div style="font-size:42px">🔒</div><h2 class="display" style="font-size:34px;margin:10px 0">Acesso restrito</h2>
    <p class="muted" style="line-height:1.5">Este e-mail não está cadastrado na equipe do Passaporte. Peça ao marketing para liberar seu acesso.</p>
    <button class="btn btn-ghost" id="out">Sair</button></section>`;
  app.querySelector('#out').onclick = async () => { await S.api.signOut(); location.reload(); };
}

/* --------------------------------- SHELL --------------------------------- */
function viewShell() {
  const tabs = [['carimbar', 'Carimbar']];
  if (isManager()) tabs.push(['painel', 'Painel']);
  if (isGestor()) tabs.push(['hall', 'Hall das Férias'], ['time', 'Equipe']);
  app.innerHTML = `<header class="s-top"><img src="assets/logo.png" alt="" />
      <div><div class="tb-t" style="font-family:var(--display);font-size:20px;letter-spacing:.05em">Passaporte · Equipe</div><div class="tb-s" style="font-size:11px;color:var(--muted);font-weight:700;letter-spacing:.12em;text-transform:uppercase">${esc(S.staff.unidade_id ? unitName(S.staff.unidade_id) : 'Todas as unidades')}</div></div>
      <nav class="s-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="who"><b>${esc(S.staff.nome)}</b>${esc(S.staff.perfil)} · <button class="link-btn" id="out" style="padding:0;font-size:12px">sair</button></div>
    </header><div class="shell-in" id="body"></div>`;
  app.querySelectorAll('.s-tabs button').forEach((b) => (b.onclick = () => { S.tab = b.dataset.t; viewShell(); }));
  app.querySelector('#out').onclick = async () => { await S.api.signOut(); location.reload(); };
  const body = app.querySelector('#body');
  ({ carimbar: tabCarimbar, painel: tabPainel, hall: tabHall, time: tabTime })[S.tab](body);
}

/* -------------------------------- CARIMBAR -------------------------------- */
function tabCarimbar(body) {
  body.innerHTML = `<div class="grid2">
    <section class="panel">
      <h3>Buscar passaporte</h3>
      ${!S.staff.unidade_id ? `<div class="field"><label>Unidade em que você está</label><select class="input" id="unitSel">${S.cat.unidades.map((u) => `<option value="${u.id}" ${u.id === S.unit ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>` : ''}
      <label class="small muted" style="font-weight:700">Código do cliente</label>
      <input class="code-input" id="code" maxlength="6" autocomplete="off" spellcheck="false" placeholder="······" style="margin-top:8px" />
      <p class="hint" style="margin-top:8px">O código não usa 0, O, 1, I nem L. Busca automática ao completar 6 caracteres.</p>
      <div class="or">OU</div>
      <div class="row"><input class="input" id="q" placeholder="Nome ou e-mail" /><button class="btn btn-ghost btn-sm" id="qb">Buscar</button></div>
      <div class="results" id="res"></div>
    </section>
    <section id="detail">${S.client ? '' : `<div class="panel" style="min-height:360px;display:grid;place-items:center;text-align:center"><div><div style="font-size:46px">🎟️</div><h3 style="margin-top:10px">Nenhum passaporte aberto</h3><p class="muted">Peça o código ao cliente e digite ao lado.</p></div></div>`}</section>
  </div>`;
  const code = body.querySelector('#code');
  const unitSel = body.querySelector('#unitSel');
  if (unitSel) unitSel.onchange = () => { S.unit = unitSel.value; S.sala = null; if (S.client) renderDetail(); };
  code.oninput = async () => {
    code.value = code.value.toUpperCase().replace(CODE_CHARS, '');
    if (code.value.length === 6) await search(code.value);
  };
  const q = body.querySelector('#q');
  const doQ = () => q.value.trim().length >= 3 ? search(q.value.trim()) : toast('Digite pelo menos 3 letras', true);
  body.querySelector('#qb').onclick = doQ; q.onkeydown = (e) => e.key === 'Enter' && doQ();
  renderResults();
  if (S.client) renderDetail(); else code.focus();
}

async function search(term) {
  try {
    S.results = (await S.api.searchClients(term)) || [];
    if (!S.results.length) toast('Nenhum passaporte encontrado', true);
    if (S.results.length === 1) return openClient(S.results[0]);
    renderResults();
  } catch (e) { toast(errMsg(e), true); }
}

function renderResults() {
  const el = app.querySelector('#res'); if (!el) return;
  el.innerHTML = S.results.map((c, i) => `<button class="res ${S.client?.id === c.id ? 'on' : ''}" data-i="${i}">${avatar(c)}<div><div class="rn">${esc(c.nome)}${c.menor ? '<span class="badge-minor">MENOR</span>' : ''}</div><div class="rs">${esc(c.codigo)}</div></div><div class="rc">${c.total}/4</div></button>`).join('');
  el.querySelectorAll('.res').forEach((b) => (b.onclick = () => openClient(S.results[+b.dataset.i])));
}

async function openClient(c) {
  S.client = c; S.flash = null;
  try { S.pass = await S.api.staffPassport(c.id); } catch (e) { return toast(errMsg(e), true); }
  if (S.sala && S.pass.carimbos.some((k) => k.sala_id === S.sala)) S.sala = null;
  renderResults(); renderDetail();
}

function renderDetail() {
  const el = app.querySelector('#detail'); if (!el || !S.client) return;
  const c = S.client, P = S.pass;
  const salas = S.cat.salas.filter((s) => s.unidade_id === S.unit);
  const done = new Set(P.carimbos.map((k) => k.sala_id));
  el.innerHTML = `
    ${S.flash ? `<div class="success-flash"><div class="ic">✅</div><div><b>Carimbo dado: ${esc(S.flash.sala)}</b><span class="small muted">${esc(S.flash.cliente)} agora tem ${S.flash.total} carimbo${S.flash.total > 1 ? 's' : ''}.${S.flash.total <= 4 ? ' Recompensa da fase ' + Math.min(S.flash.total, 4) + ' liberada.' : ''}</span></div>
      <button class="btn btn-gold btn-sm" id="nextTeam" style="margin-left:auto">Carimbar próximo do time</button></div>` : ''}
    <section class="panel">
      <div class="client-head">${avatar(c, 'big-av')}<div><div class="cn">${esc(c.nome)}${c.menor ? '<span class="badge-minor">MENOR</span>' : ''}</div><div class="cc">${esc(c.codigo)}</div>
        <div class="small muted" style="margin-top:6px">${P.total} carimbo${P.total === 1 ? '' : 's'} · pesquisa ${P.pesquisa ? 'respondida ✓' : 'pendente'}</div></div>
        <div class="verify">Confira o nome e a foto com quem está no balcão antes de carimbar.</div></div>
      <h3>1. Sala jogada · ${esc(unitName(S.unit))}</h3>
      <div class="sala-grid">${salas.map((s) => `<button class="sala-btn ${done.has(s.id) ? 'done' : ''} ${S.sala === s.id ? 'on' : ''}" data-s="${s.id}" ${done.has(s.id) ? 'disabled' : ''}><b>${esc(s.nome)}</b><span>${done.has(s.id) ? '✓ Já carimbada' : esc(s.genero || '')}</span></button>`).join('')}</div>
      <h3 style="margin-top:20px">2. Tempo do time (opcional)</h3>
      <div class="row"><input class="input" id="tempo" placeholder="ex.: 52:30" maxlength="5" inputmode="numeric" /><button class="btn btn-primary" id="stampBtn" style="width:auto;padding:0 30px" ${S.sala ? '' : 'disabled'}>Carimbar</button></div>
    </section>
    <section class="panel" style="margin-top:18px"><h3>Recompensas</h3><div class="rw-grid">${S.cat.recompensas.map((r) => rewardBox(r)).join('')}</div></section>
    <section class="panel" style="margin-top:18px"><h3>Carimbos do passaporte</h3>
      <div class="stamp-list">${P.carimbos.length ? P.carimbos.map((k) => `<div class="stamp-li"><span class="dotu" style="background:${INK_BY_UNIT[k.unidade_id]}"></span><b>${esc(k.sala)}</b><span class="muted">${esc(k.unidade)}</span>${k.tempo ? `<span class="muted">⏱ ${esc(k.tempo)}</span>` : ''}<span class="sm">${fmt(k.criado_em)}</span>${isManager() ? `<button class="mini-x" data-k="${k.id}">desfazer</button>` : ''}</div>`).join('') : '<p class="muted small">Ainda sem carimbos.</p>'}</div>
    </section>`;
  el.querySelectorAll('.sala-btn:not(.done)').forEach((b) => (b.onclick = () => { S.sala = +b.dataset.s; renderDetail(); }));
  const tempo = el.querySelector('#tempo');
  tempo.oninput = () => { const d = tempo.value.replace(/\D/g, '').slice(0, 4); tempo.value = d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d; };
  el.querySelector('#stampBtn').onclick = async (ev) => {
    busy(ev.currentTarget, true);
    try {
      const r = await S.api.stamp(c.codigo, S.sala, tempo.value);
      S.flash = r; S.pass = await S.api.staffPassport(c.id); S.client.total = S.pass.total; renderResults(); renderDetail();
    } catch (e) { busy(ev.currentTarget, false); toast(errMsg(e), true); }
  };
  el.querySelector('#nextTeam')?.addEventListener('click', () => {
    S.client = null; S.pass = null; S.results = []; S.flash = null;
    tabCarimbar(app.querySelector('#body'));
    toast(`Sala mantida: ${S.cat.salas.find((s) => s.id === S.sala)?.nome}. Digite o próximo código.`);
  });
  el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = async () => {
    busy(b, true);
    try { await S.api.deliver(c.id, +b.dataset.f, S.unit); S.pass = await S.api.staffPassport(c.id); toast('Entrega registrada!'); renderDetail(); }
    catch (e) { busy(b, false); toast(errMsg(e), true); }
  }));
  el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = async () => {
    const row = b.closest('.stamp-li');
    if (!row.querySelector('.motivo')) { row.insertAdjacentHTML('beforeend', '<input class="input motivo" placeholder="Motivo e Enter" style="min-height:36px;max-width:220px;font-size:13px" />'); const mi = row.querySelector('.motivo'); mi.focus(); mi.onkeydown = (e) => { if (e.key === 'Enter' && mi.value.trim()) b.click(); }; return; }
    const motivo = row.querySelector('.motivo').value.trim();
    if (!motivo) return;
    try { await S.api.cancelStamp(+b.dataset.k, motivo); S.pass = await S.api.staffPassport(c.id); toast('Carimbo desfeito'); renderDetail(); }
    catch (e) { toast(errMsg(e), true); }
  }));
}

function rewardBox(r) {
  const P = S.pass;
  const got = P.resgates.find((x) => x.fase === r.fase);
  const reached = P.total >= r.carimbos_necessarios;
  const blocked = reached && r.exige_pesquisa && !P.pesquisa;
  let action;
  if (got) action = `<span class="status ok">✓ Entregue ${fmt(got.criado_em)} · ${esc(unitName(got.unidade_id))}</span>`;
  else if (blocked) action = `<span class="status av">🔒 Pesquisa pendente no app</span>`;
  else if (reached) action = `<button class="btn btn-gold btn-sm" data-f="${r.fase}" style="width:100%">Entregar</button>`;
  else { const f = r.carimbos_necessarios - P.total; action = `<span class="status lk">${f > 1 ? 'Faltam' : 'Falta'} ${f} carimbo${f > 1 ? 's' : ''}</span>`; }
  return `<div class="rw ${reached && !got && !blocked ? 'avail' : ''}"><div class="rf">FASE ${r.fase} · ${r.carimbos_necessarios} CARIMBO${r.carimbos_necessarios > 1 ? 'S' : ''}</div><div class="rn">${esc(r.nome)}</div>${action}</div>`;
}

/* --------------------------------- PAINEL --------------------------------- */
async function tabPainel(body, unidade = '') {
  body.innerHTML = '<div class="center-load" style="min-height:40vh"><div class="spinner"></div></div>';
  let D;
  try { D = await S.api.panel(unidade); } catch (e) { body.innerHTML = `<div class="err-box">${esc(errMsg(e))}</div>`; return; }
  const f = D.funil, max = Math.max(D.passaportes, 1);
  body.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:16px">
      <h2 class="display" style="font-size:34px">Painel do passaporte</h2>
      <div class="row">${isGestor() ? `<select class="input" id="pu" style="min-width:220px"><option value="">Todas as unidades</option>${S.cat.unidades.map((u) => `<option value="${u.id}" ${u.id === unidade ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select><button class="btn btn-gold btn-sm" id="csv">Exportar clientes (CSV)</button>` : ''}</div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="kv">${D.passaportes}</div><div class="kl">Passaportes criados</div></div>
      <div class="kpi"><div class="kv">${D.carimbos}</div><div class="kl">Carimbos dados</div></div>
      <div class="kpi"><div class="kv">${f[3]}</div><div class="kl">Passaportes completos</div></div>
      <div class="kpi"><div class="kv">${D.multiunidade}</div><div class="kl">Jogaram em mais de uma unidade</div></div>
      <div class="kpi"><div class="kv">${D.pesquisa?.nota_media ?? '—'}</div><div class="kl">Nota média da pesquisa (${D.pesquisa?.respostas || 0} respostas)</div></div>
    </div>
    <div class="grid-p">
      <section class="panel"><h3>Funil de fases</h3><div class="funnel">${['1 carimbo', '2 carimbos', '3 carimbos', '4 carimbos'].map((l, i) => {
        const prev = i === 0 ? D.passaportes : f[i - 1]; const drop = prev ? Math.round((1 - f[i] / prev) * 100) : 0;
        return `<div class="f-row"><div>${l}<span class="fd">${i === 0 ? 'dos passaportes' : `queda de ${drop}%`}</span></div><div class="f-bar"><i style="width:${(f[i] / max) * 100}%"></i></div><div class="fn">${f[i]}</div></div>`; }).join('')}</div></section>
      <section class="panel"><h3>Por unidade</h3><table class="tbl"><thead><tr><th>Unidade</th><th style="text-align:right">Carimbos</th><th style="text-align:right">Adesivos</th><th style="text-align:right">Bottons</th><th style="text-align:right">Cards Férias</th></tr></thead>
        <tbody>${D.por_unidade.map((u) => `<tr><td>${esc(u.nome)}</td><td class="n">${u.carimbos}</td><td class="n">${u.adesivos}</td><td class="n">${u.bottons}</td><td class="n">${u.cards_ferias}</td></tr>`).join('')}</tbody></table></section>
      <section class="panel"><h3>Salas mais carimbadas</h3><table class="tbl"><tbody>${D.por_sala.map((s) => `<tr><td>${esc(s.sala)}</td><td class="n">${s.n}</td></tr>`).join('')}</tbody></table></section>
      <section class="panel"><h3>Pesquisa</h3>
        <div class="kpis" style="margin-bottom:10px"><div class="kpi"><div class="kv">${D.pesquisa?.voltaria_sim || 0}</div><div class="kl">Voltariam</div></div><div class="kpi"><div class="kv">${D.pesquisa?.prime_sim || 0}</div><div class="kl">Ouviram falar do Prime</div></div></div>
        <h3 style="font-size:18px;margin-top:6px">Alertas para retorno</h3>
        ${D.alertas.length ? `<table class="tbl"><tbody>${D.alertas.map((a) => `<tr><td><b>${esc(a.nome)}</b><div class="small muted">${esc(a.whatsapp)} · nota ${a.nota} · voltaria: ${esc(a.voltaria)}</div>${a.melhorar ? `<div class="small" style="margin-top:4px">“${esc(a.melhorar)}”</div>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Nenhuma nota baixa até agora. 🙌</p>'}
      </section>
    </div>`;
  body.querySelector('#pu')?.addEventListener('change', (e) => tabPainel(body, e.target.value));
  body.querySelector('#csv')?.addEventListener('click', exportCsv);
}

async function exportCsv() {
  try {
    const rows = await S.api.exportClients();
    if (!rows.length) return toast('Nenhum cliente ainda', true);
    const cols = Object.keys(rows[0]);
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => q(r[c])).join(';'))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `passaporte-ferias-clientes-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  } catch (e) { toast(errMsg(e), true); }
}

/* ---------------------------------- HALL ---------------------------------- */
async function tabHall(body) {
  body.innerHTML = '<div class="center-load" style="min-height:40vh"><div class="spinner"></div></div>';
  let rows;
  try { rows = await S.api.hallAdmin(); } catch (e) { body.innerHTML = `<div class="err-box">${esc(errMsg(e))}</div>`; return; }
  body.innerHTML = `<h2 class="display" style="font-size:34px;margin-bottom:6px">Hall das Férias</h2>
    <p class="muted" style="margin:0 0 18px">Quem completou os 4 carimbos e autorizou. Aprove para aparecer no app (primeiro nome + inicial).</p>
    <section class="panel">${rows.length ? `<table class="tbl"><thead><tr><th>Cliente</th><th>Unidades</th><th>Exibe como</th><th style="text-align:right">Aprovado</th></tr></thead><tbody>
      ${rows.map((r) => { const p = r.nome.trim().split(/\s+/); const show = p.length > 1 ? `${p[0]} ${p.at(-1)[0]}.` : p[0];
        return `<tr><td><b>${esc(r.nome)}</b>${r.menor ? '<span class="badge-minor">MENOR</span>' : ''}</td><td class="muted">${esc(r.unidades)}</td><td>${esc(show)}</td><td style="text-align:right"><button class="toggle ${r.aprovado ? 'on' : ''}" data-id="${r.id}" data-v="${r.aprovado ? 1 : 0}" aria-label="Aprovar"></button></td></tr>`; }).join('')}
    </tbody></table>` : '<p class="muted">Ninguém completou o passaporte ainda.</p>'}</section>`;
  body.querySelectorAll('.toggle').forEach((t) => (t.onclick = async () => {
    const v = t.dataset.v !== '1';
    try { await S.api.approveHall(t.dataset.id, v); t.dataset.v = v ? '1' : '0'; t.classList.toggle('on', v); } catch (e) { toast(errMsg(e), true); }
  }));
}

/* --------------------------------- EQUIPE --------------------------------- */
const PERFIS = { equipe: 'Recepção (carimba e entrega)', gerente: 'Gerente (carimba, desfaz e vê o painel da unidade)', gestor: 'Gestor (acesso total)' };
const inviteLink = (t) => `${location.origin}${location.pathname}?convite=${t}`;

async function tabTime(body, novo = null) {
  body.innerHTML = '<div class="center-load" style="min-height:40vh"><div class="spinner"></div></div>';
  let T;
  try { T = await S.api.team(); } catch (e) { body.innerHTML = `<div class="err-box">${esc(errMsg(e))}</div>`; return; }
  body.innerHTML = `<h2 class="display" style="font-size:34px;margin-bottom:6px">Equipe</h2>
    <p class="muted" style="margin:0 0 18px">Gere um link de convite e mande para a pessoa pelo WhatsApp. Ela entra com o próprio e-mail e o acesso já fica liberado no perfil escolhido. Cada link vale para 1 pessoa, por 14 dias.</p>
    <div class="grid-p">
      <section class="panel"><h3>Novo convite</h3>
        <div class="field"><label>Perfil</label><select class="input" id="ip">${Object.entries(PERFIS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
        <div class="field" id="iuBox"><label>Unidade</label><select class="input" id="iu">${S.cat.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select></div>
        <button class="btn btn-gold" id="gen">Gerar link de convite</button>
        ${novo ? `<div class="success-flash" style="margin:16px 0 0;flex-wrap:wrap"><div class="ic">🔗</div><div style="flex:1;min-width:200px"><b>Link pronto</b><span class="small muted" style="word-break:break-all">${esc(inviteLink(novo))}</span></div>
          <button class="btn btn-ghost btn-sm" id="cp">Copiar</button><a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Seu acesso à área da equipe do Passaporte Modo Férias do 60: ' + inviteLink(novo))}">Mandar no WhatsApp</a></div>` : ''}
      </section>
      <section class="panel"><h3>Convites em aberto</h3>${T.convites.length ? `<table class="tbl"><tbody>${T.convites.map((c) => `<tr><td><b>${esc(PERFIS[c.perfil].split(' (')[0])}</b><div class="small muted">${esc(c.unidade_id ? unitName(c.unidade_id) : 'Todas as unidades')} · vence ${new Date(c.expira_em).toLocaleDateString('pt-BR')}</div></td>
        <td style="text-align:right;white-space:nowrap"><button class="btn btn-ghost btn-sm" data-copy="${c.token}">Copiar link</button> <button class="mini-x" data-del="${c.token}">cancelar</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Nenhum convite em aberto.</p>'}</section>
    </div>
    <section class="panel" style="margin-top:18px"><h3>Quem tem acesso</h3><table class="tbl"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Unidade</th><th style="text-align:right">Ativo</th></tr></thead><tbody>
      ${T.funcionarios.map((f) => `<tr><td><b>${esc(f.nome)}</b></td><td class="muted">${esc(f.email)}</td><td>${esc(f.perfil)}</td><td>${esc(f.unidade_id ? unitName(f.unidade_id) : 'Todas')}</td>
        <td style="text-align:right"><button class="toggle ${f.ativo ? 'on' : ''}" data-em="${esc(f.email)}" data-v="${f.ativo ? 1 : 0}" aria-label="Ativo"></button></td></tr>`).join('')}
    </tbody></table></section>`;
  const ip = body.querySelector('#ip'), iuBox = body.querySelector('#iuBox');
  ip.onchange = () => iuBox.classList.toggle('hidden', ip.value === 'gestor');
  body.querySelector('#gen').onclick = async (ev) => {
    busy(ev.currentTarget, true);
    try { const t = await S.api.createInvite(ip.value, ip.value === 'gestor' ? null : body.querySelector('#iu').value); tabTime(body, t); }
    catch (e) { busy(ev.currentTarget, false); toast(errMsg(e), true); }
  };
  const copy = async (t) => { try { await navigator.clipboard.writeText(inviteLink(t)); toast('Link copiado!'); } catch { toast(inviteLink(t)); } };
  body.querySelector('#cp')?.addEventListener('click', () => copy(novo));
  body.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copy(b.dataset.copy)));
  body.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { try { await S.api.cancelInvite(b.dataset.del); tabTime(body); } catch (e) { toast(errMsg(e), true); } }));
  body.querySelectorAll('.toggle[data-em]').forEach((t) => (t.onclick = async () => {
    const v = t.dataset.v !== '1';
    try { await S.api.setStaffActive(t.dataset.em, v); t.dataset.v = v ? '1' : '0'; t.classList.toggle('on', v); } catch (e) { toast(errMsg(e), true); }
  }));
}

boot().catch((e) => { app.innerHTML = `<div class="panel login-card"><div class="err-box">${esc(errMsg(e))}</div></div>`; });
