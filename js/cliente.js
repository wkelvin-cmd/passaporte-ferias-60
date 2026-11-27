import { getApi, resetDemo } from './api.js?v=3';
import { renderCard, canvasToFile, ensureFonts } from './card.js?v=3';
import { INSTAGRAM_60 } from './config.js?v=3';

const app = document.getElementById('app');
const layer = document.getElementById('layer');
const S = { api: null, cat: null, user: null, me: null, stamps: [], resg: [], survey: null, hall: [], tab: 'passaporte', unit: null, email: '' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const fmtDate = (d) => new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const unitName = (id) => S.cat.unidades.find((u) => u.id === id)?.nome || '';
const sala = (id) => S.cat.salas.find((s) => s.id === id);
const total = () => S.stamps.length;
const isMinor = (d) => d && new Date(d) > new Date(Date.now() - 18 * 365.25 * 864e5);

function toast(text, err = false) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}
const busy = (btn, on, label) => { if (!btn) return; btn.disabled = on; if (on) { btn.dataset.l = btn.innerHTML; btn.innerHTML = '<span class="spinner"></span>'; } else btn.innerHTML = label || btn.dataset.l; };

/* --------------------------------- BOOT --------------------------------- */
async function boot() {
  S.api = await getApi();
  if (S.api.demo) {
    const p = document.createElement('div'); p.className = 'demo-pill';
    p.innerHTML = 'MODO DEMO <button id="demoReset">reiniciar</button>';
    document.body.appendChild(p);
    p.querySelector('button').onclick = () => { resetDemo(); location.reload(); };
  }
  S.cat = await S.api.catalog();
  S.user = await S.api.session();
  S.api.onLogin?.(() => { if (S.view === 'otp' || S.view === 'email' || S.view === 'landing') afterLogin(); });
  if (!S.user) return viewLanding();
  await afterLogin();
}

async function afterLogin() {
  S.user = await S.api.session();
  S.me = await S.api.me();
  if (!S.me) return viewCadastro();
  await refresh();
  S.unit = S.unit || S.me.unidade_preferida || S.cat.unidades[0].id;
  viewApp();
  S.api.onStamp(S.me.id, onRemoteStamp);
  setInterval(() => { if (document.visibilityState === 'visible') onRemoteStamp(true); }, 20000);
}

async function refresh() {
  const [st, rs, sv] = await Promise.all([S.api.myStamps(), S.api.myRedemptions(), S.api.mySurvey()]);
  S.stamps = st || []; S.resg = rs || []; S.survey = sv;
}

async function onRemoteStamp(silent) {
  const before = total();
  await refresh();
  if (total() > before && silent !== true) celebrate(S.stamps.at(-1));
  else if (total() > before) celebrate(S.stamps.at(-1));
  if (S.view === 'app') renderTab();
}

/* -------------------------------- LANDING -------------------------------- */
function viewLanding() {
  S.view = 'landing';
  app.className = 'shell no-tabs';
  app.innerHTML = `
  <section class="landing">
    <img class="logo" src="assets/logo.png" alt="60 Minutos Escape Game" />
    <h1 class="display hero-title">Modo<br/>Férias</h1>
    <div><span class="hero-year">2027</span></div>
    <p class="hero-sub">Cada missão nova vale um carimbo no seu passaporte. Junte carimbos nas férias e desbloqueie recompensas exclusivas.</p>
    <div class="passport-mock" aria-hidden="true">
      <div class="pm-in"><img src="assets/logo.png" alt="" /><div class="pm-t">PASSAPORTE</div><div class="pm-s">MODO FÉRIAS 2027</div></div>
      <div class="mock-stamp"><div><b>12</b>JAN · 27</div></div>
    </div>
    <div class="phases">
      ${S.cat.recompensas.map((r) => `<div class="phase-mini"><div class="ic">${['🏷️', '📸', '🎖️', '🏆'][r.fase - 1]}</div><b>${r.carimbos_necessarios}×</b><span>${esc(shortReward(r.fase))}</span></div>`).join('')}
    </div>
    <div class="actions">
      <button class="btn btn-primary" id="go">Pegar meu passaporte</button>
      <button class="btn btn-ghost" id="have">Já tenho passaporte</button>
      <p class="hint" style="margin-top:6px">Válido de ${fmtDate(S.cat.config.inicio)} a ${fmtDate(S.cat.config.fim)} nas unidades do 60.</p>
    </div>
  </section>`;
  app.querySelector('#go').onclick = () => viewEmail(true);
  app.querySelector('#have').onclick = () => viewEmail(false);
}
const shortReward = (f) => ['Adesivo', 'Foto do time', 'Bottom + card 10 anos', 'Card Férias + Hall'][f - 1];

/* --------------------------------- LOGIN --------------------------------- */
function topbar(title, sub, back) {
  return `<header class="topbar">${back ? '<button class="back" id="back" aria-label="Voltar">←</button>' : '<img src="assets/logo.png" alt="" />'}
    <div><div class="tb-t">${esc(title)}</div>${sub ? `<div class="tb-s">${esc(sub)}</div>` : ''}</div></header>`;
}

function viewEmail(isNew) {
  S.view = 'email';
  app.className = 'shell no-tabs';
  app.innerHTML = `${topbar('Passaporte', 'Modo Férias 2027', true)}
  <section class="screen">
    <div class="kicker">${isNew ? 'Passo 1 de 3' : 'Entrar'}</div>
    <h2 class="display">${isNew ? 'Qual é o seu e-mail?' : 'Bem-vindo de volta'}</h2>
    <p class="lead">Vamos mandar um código de 6 dígitos para confirmar que o e-mail é seu. Sem senha.</p>
    <div class="notice"><span class="ic">💡</span><div>Use <b>o mesmo e-mail da sua conta no site do 60</b>. É assim que seu nome aparece no Hall das Férias. Ainda não tem conta? Crie depois com este mesmo e-mail.</div></div>
    <div id="err"></div>
    <div class="field"><label for="email">E-mail</label>
      <input class="input" id="email" type="email" inputmode="email" autocomplete="email" placeholder="seuemail@exemplo.com" value="${esc(S.email)}" /></div>
    <button class="btn btn-primary" id="send">Enviar código</button>
  </section>`;
  app.querySelector('#back').onclick = viewLanding;
  const input = app.querySelector('#email');
  input.focus();
  const go = async () => {
    const email = input.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('Digite um e-mail válido.');
    const b = app.querySelector('#send'); busy(b, true);
    try { await S.api.sendCode(email); S.email = email; viewOtp(); }
    catch (e) { busy(b, false); showErr(friendly(e)); }
  };
  app.querySelector('#send').onclick = go;
  input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

function showErr(t) { const el = app.querySelector('#err'); if (el) el.innerHTML = t ? `<div class="err-box">${esc(t)}</div>` : ''; }
function friendly(e) {
  const m = (e && e.message) || String(e);
  const sec = m.match(/after (\d+) seconds/i);
  if (sec) return `Aguarde ${sec[1]} segundos para pedir outro e-mail.`;
  if (/rate limit|over_email/i.test(m)) return 'Limite de e-mails de acesso atingido por agora. Tente de novo daqui a pouco (até 1 hora). Se já recebeu um e-mail, use o link dele.';
  if (/expired|invalid|otp/i.test(m)) return 'Código inválido ou expirado. Confira o e-mail ou peça um novo.';
  return m;
}

function viewOtp() {
  S.view = 'otp';
  app.innerHTML = `${topbar('Passaporte', 'Confirmação', true)}
  <section class="screen">
    <div class="kicker">Confira seu e-mail</div>
    <h2 class="display">Abra o seu e-mail</h2>
    <p class="lead">Mandamos um e-mail para <b style="color:var(--text)">${esc(S.email)}</b>. <b style="color:var(--text)">Abra e toque no link para entrar</b>: você volta logado para cá. Se o e-mail trouxer um código, pode digitar abaixo. Pode levar até 1 minuto. Olhe também o spam.</p>
    <div id="err"></div>
    <div class="otp">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="1" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" aria-label="Dígito ${i + 1}" />`).join('')}</div>
    ${S.api.demo ? '<p class="hint warn">Modo demo: digite qualquer código de 6 números.</p>' : ''}
    <button class="btn btn-primary" id="ok" style="margin-top:14px">Confirmar</button>
    <div style="text-align:center;margin-top:12px"><button class="link-btn" id="resend">Reenviar código</button></div>
  </section>`;
  app.querySelector('#back').onclick = () => viewEmail(false);
  const ins = [...app.querySelectorAll('.otp input')];
  ins[0].focus();
  ins.forEach((inp, i) => {
    inp.oninput = () => {
      const v = inp.value.replace(/\D/g, '');
      if (v.length > 1) { v.slice(0, 6).split('').forEach((d, j) => { if (ins[j]) ins[j].value = d; }); ins[Math.min(v.length, 5)].focus(); }
      else { inp.value = v; if (v && ins[i + 1]) ins[i + 1].focus(); }
      if (ins.every((x) => x.value)) confirm();
    };
    inp.onkeydown = (e) => { if (e.key === 'Backspace' && !inp.value && ins[i - 1]) ins[i - 1].focus(); };
  });
  const confirm = async () => {
    const token = ins.map((x) => x.value).join('');
    if (token.length !== 6) return showErr('Digite os 6 números.');
    const b = app.querySelector('#ok'); busy(b, true);
    try { await S.api.verifyCode(S.email, token); await afterLogin(); }
    catch (e) { busy(b, false); showErr(friendly(e)); ins.forEach((x) => (x.value = '')); ins[0].focus(); }
  };
  app.querySelector('#ok').onclick = confirm;
  app.querySelector('#resend').onclick = async () => { try { await S.api.sendCode(S.email); toast('Código reenviado!'); } catch (e) { toast(friendly(e), true); } };
}

/* -------------------------------- CADASTRO -------------------------------- */
function viewCadastro() {
  S.view = 'cadastro';
  app.className = 'shell no-tabs';
  app.innerHTML = `${topbar('Passaporte', 'Cadastro')}
  <section class="screen">
    <div class="kicker">Último passo</div>
    <h2 class="display">Crie seu passaporte</h2>
    <p class="lead">Leva 30 segundos. Seu código de jogador sai na hora.</p>
    <div id="err"></div>
    <div class="field"><label for="nome">Nome completo</label><input class="input" id="nome" autocomplete="name" placeholder="Como no seu documento" /></div>
    <div class="field"><label for="wpp">WhatsApp</label><input class="input" id="wpp" inputmode="tel" autocomplete="tel" placeholder="(61) 99999-9999" /></div>
    <div class="field"><label for="nasc">Data de nascimento</label><input class="input" id="nasc" type="date" max="${new Date().toISOString().slice(0, 10)}" /></div>
    <div class="field"><label for="uni">Unidade onde você mais joga</label>
      <select class="input" id="uni"><option value="">Escolher depois</option>${S.cat.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)} · ${esc(u.cidade)}</option>`).join('')}</select></div>
    <div id="minorBox" class="notice hidden"><span class="ic">👨‍👩‍👧</span><div>Você é menor de idade. Peça para seu responsável ler e marcar as autorizações com você.</div></div>
    <label class="check"><input type="checkbox" id="aceite" /><span>Li e aceito o <a href="#" id="reg">regulamento</a> e a política de privacidade do Passaporte Modo Férias.</span></label>
    <label class="check"><input type="checkbox" id="hall" /><span id="hallTxt">Quero meu nome no Hall das Férias se completar o passaporte (aparece só primeiro nome + inicial).</span></label>
    <label class="check"><input type="checkbox" id="optin" /><span>Quero receber novidades do 60 no WhatsApp.</span></label>
    <button class="btn btn-primary" id="create" style="margin-top:12px">Criar meu passaporte</button>
  </section>`;
  const wpp = app.querySelector('#wpp');
  wpp.oninput = () => {
    const d = wpp.value.replace(/\D/g, '').slice(0, 11);
    wpp.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
  };
  const nasc = app.querySelector('#nasc');
  nasc.onchange = () => {
    const m = isMinor(nasc.value);
    app.querySelector('#minorBox').classList.toggle('hidden', !m);
    app.querySelector('#hallTxt').textContent = m
      ? 'Meu responsável autoriza meu nome no Hall das Férias se eu completar o passaporte (só primeiro nome + inicial).'
      : 'Quero meu nome no Hall das Férias se completar o passaporte (aparece só primeiro nome + inicial).';
  };
  app.querySelector('#reg').onclick = (e) => { e.preventDefault(); openRegulamento(); };
  app.querySelector('#create').onclick = async (ev) => {
    const d = {
      nome: app.querySelector('#nome').value.trim(), whatsapp: wpp.value.trim(), nascimento: nasc.value,
      unidade: app.querySelector('#uni').value, aceite: app.querySelector('#aceite').checked,
      autorizaHall: app.querySelector('#hall').checked, optin: app.querySelector('#optin').checked,
    };
    if (d.nome.split(/\s+/).length < 2) return showErr('Digite seu nome e sobrenome.');
    if (wpp.value.replace(/\D/g, '').length < 10) return showErr('Digite um WhatsApp válido com DDD.');
    if (!d.nascimento) return showErr('Informe sua data de nascimento.');
    if (!d.aceite) return showErr('Para continuar, aceite o regulamento.');
    busy(ev.currentTarget, true);
    try { await S.api.createPassport(d); S.unit = d.unidade || null; await afterLogin(); setTimeout(() => welcome(), 300); }
    catch (e) { busy(ev.currentTarget, false); showErr(friendly(e)); }
  };
}

function welcome() {
  openSheet(`
    <div style="text-align:center;padding:6px 0 4px">
      <div style="font-size:48px">🎟️</div>
      <h3 class="display" style="font-size:34px;margin-top:8px">Passaporte criado!</h3>
      <p class="muted" style="line-height:1.5">Na recepção, é só dizer seu código. A equipe carimba na hora e ele aparece aqui.</p>
      <div class="code-card" style="text-align:left;margin:16px 0 18px"><div class="kicker">Seu código</div><div class="code-row"><div class="code">${esc(S.me.codigo)}</div></div></div>
      <button class="btn btn-gold" data-close>Bora pra missão</button>
      <button class="link-btn" id="goProfile" style="margin-top:8px">Colocar minha foto agora</button>
    </div>`, (sh) => { sh.querySelector('#goProfile').onclick = () => { closeSheet(); S.tab = 'perfil'; viewApp(); }; });
}

/* ---------------------------------- APP ---------------------------------- */
function viewApp() {
  S.view = 'app';
  app.className = 'shell';
  app.innerHTML = `<header class="topbar"><img src="assets/logo.png" alt="60 Minutos" />
      <div style="flex:1"><div class="tb-t">Modo Férias</div><div class="tb-s">Passaporte 2027</div></div>
      <button class="chip on" id="codeChip" style="font-family:var(--display);letter-spacing:.14em;font-size:16px">${esc(S.me.codigo)}</button>
    </header>
    <div id="tab"></div>
    <nav class="tabbar">
      ${[['passaporte', '🎟️', 'Passaporte'], ['recompensas', '🎁', 'Recompensas'], ['hall', '🏆', 'Hall'], ['perfil', '🙂', 'Perfil']]
        .map(([k, i, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}"><span class="ti">${i}</span>${l}${k === 'recompensas' && pendingReward() ? '<span class="dot"></span>' : ''}</button>`).join('')}
    </nav>`;
  app.querySelectorAll('.tabbar button').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; viewApp(); window.scrollTo({ top: 0 }); }));
  app.querySelector('#codeChip').onclick = () => copyCode();
  renderTab();
}

const pendingReward = () => S.cat.recompensas.some((r) => total() >= r.carimbos_necessarios && !S.resg.some((x) => x.fase === r.fase) && r.fase !== 4);

function renderTab() {
  const el = app.querySelector('#tab'); if (!el) return;
  ({ passaporte: tabPassaporte, recompensas: tabRecompensas, hall: tabHall, perfil: tabPerfil })[S.tab](el);
}

function ringSvg(n) {
  const R = 74, C = 84, gap = 0.17, segs = [];
  for (let i = 0; i < 4; i++) {
    const a0 = -Math.PI / 2 + i * (Math.PI / 2) + gap / 2, a1 = a0 + Math.PI / 2 - gap;
    const p = (a) => `${(C + Math.cos(a) * R).toFixed(2)} ${(C + Math.sin(a) * R).toFixed(2)}`;
    segs.push(`<path class="ring-seg ${i < n ? 'on' : ''}" d="M ${p(a0)} A ${R} ${R} 0 0 1 ${p(a1)}" />`);
  }
  return `<svg viewBox="0 0 168 168" aria-hidden="true"><defs><linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD983"/><stop offset="1" stop-color="#F2B544"/></linearGradient></defs>${segs.join('')}</svg>`;
}
function avatarHtml() {
  return S.me.foto_url ? `<img src="${esc(S.me.foto_url)}" alt="Sua foto" />` : esc((S.me.nome_exibicao || S.me.nome || '?')[0].toUpperCase());
}
const faseTxt = (n) => (n >= 4 ? '★ PASSAPORTE COMPLETO' : n === 0 ? 'MISSÃO INICIADA' : `FASE ${n} DESBLOQUEADA`);

function tabPassaporte(el) {
  const n = total();
  const counts = Object.fromEntries(S.cat.unidades.map((u) => [u.id, S.stamps.filter((k) => k.unidade_id === u.id).length]));
  const salas = S.cat.salas.filter((s) => s.unidade_id === S.unit);
  const next = n >= 4 ? 'Você completou! Cada sala nova ainda vale carimbo.' : `Falta${4 - n > 1 ? 'm' : ''} ${4 - n} carimbo${4 - n > 1 ? 's' : ''} para ${shortReward(Math.min(n + 1, 4)).toLowerCase()}`;
  el.innerHTML = `<section class="tab-page">
    <div class="hero-card">
      <div class="ring-wrap">${ringSvg(n)}<div class="av">${avatarHtml()}</div></div>
      <div class="phase-badge">${faseTxt(n)}</div>
      <div class="hero-name">${esc(S.me.nome_exibicao || S.me.nome)}</div>
      ${S.me.instagram ? `<div class="hero-ig">@${esc(S.me.instagram)}</div>` : ''}
      <div class="progress"><div class="bar"><i style="width:${Math.min(n, 4) * 25}%"></i></div>
        <div class="lbl"><span><b>${n}</b> de 4 carimbos</span><span>${esc(next)}</span></div></div>
    </div>
    <div class="code-card">
      <div class="kicker">Código do passaporte</div>
      <div class="code-row"><div class="code">${esc(S.me.codigo)}</div><button class="copy-btn" id="copy" aria-label="Copiar código">⧉</button></div>
      <div class="hint">Informe este código na recepção depois da missão para ganhar seu carimbo.</div>
    </div>
    <div class="section-h"><h3>Minhas missões</h3><span class="small muted">${n} carimbo${n === 1 ? '' : 's'}</span></div>
    <div class="chips">${S.cat.unidades.map((u) => `<button class="chip ${u.id === S.unit ? 'on' : ''}" data-u="${u.id}">${esc(u.nome)}<span class="n">${counts[u.id]}</span></button>`).join('')}</div>
    <div class="pages">${salas.map((s) => pageHtml(s)).join('')}</div>
    <p class="hint" style="text-align:center;margin:18px 8px 6px">Cada sala diferente vale um carimbo. Valem carimbos de qualquer unidade.</p>
  </section>`;
  el.querySelector('#copy').onclick = copyCode;
  el.querySelectorAll('.chip[data-u]').forEach((c) => (c.onclick = () => { S.unit = c.dataset.u; tabPassaporte(el); }));
}

function pageHtml(s) {
  const k = S.stamps.find((x) => x.sala_id === s.id);
  const meta = `<div class="p-meta">${esc(s.genero || '')}${s.classificacao === '12+' ? '<span class="tag12">12+</span>' : ''}</div>`;
  if (!k) return `<article class="page locked"><div class="p-name">${esc(s.nome)}</div>${meta}<div class="p-slot"><div class="empty-slot">MISSÃO<br/>DISPONÍVEL</div></div></article>`;
  const d = new Date(k.criado_em); const rot = ((s.id * 37) % 24) - 12;
  return `<article class="page"><div class="p-name">${esc(s.nome)}</div>${meta}
    <div class="p-slot"><div class="stamp u-${k.unidade_id}" style="--rot:${rot}deg"><div><div class="s-d">${String(d.getDate()).padStart(2, '0')}</div><div class="s-m">${MESES[d.getMonth()]} · ${String(d.getFullYear()).slice(2)}</div><div class="s-u">${esc(unitName(k.unidade_id))}</div></div></div></div>
    ${k.tempo_time ? `<div class="p-time">⏱ ${esc(k.tempo_time)}</div>` : ''}</article>`;
}

async function copyCode() {
  try { await navigator.clipboard.writeText(S.me.codigo); toast('Código copiado: ' + S.me.codigo); } catch { toast(S.me.codigo); }
}

/* ----------------------------- RECOMPENSAS ----------------------------- */
function tabRecompensas(el) {
  const n = total();
  el.innerHTML = `<section class="tab-page">
    <div class="section-h" style="margin-top:4px"><h3>Recompensas</h3><span class="small muted">${n} carimbo${n === 1 ? '' : 's'}</span></div>
    <div class="rewards">${S.cat.recompensas.map((r) => rewardHtml(r, n)).join('')}</div>
    <p class="hint" style="text-align:center;margin:18px 6px">Retire na recepção de qualquer unidade até ${fmtDate(S.cat.config.limite_resgate)}. Bottons, cards e adesivos enquanto durarem os estoques.</p>
  </section>`;
  el.querySelector('#doSurvey')?.addEventListener('click', openSurvey);
}

function rewardHtml(r, n) {
  const got = S.resg.find((x) => x.fase === r.fase);
  const reached = n >= r.carimbos_necessarios;
  const blocked = reached && r.exige_pesquisa && !S.survey;
  const cls = got ? 'done' : reached ? 'avail' : 'locked';
  let status;
  if (got) status = `<span class="status ok">✓ Resgatada em ${fmtDate(got.criado_em)} · ${esc(unitName(got.unidade_id))}</span>`;
  else if (blocked) status = `<span class="status av">🔒 Responda a pesquisa para liberar</span><button class="btn btn-gold" id="doSurvey">Responder pesquisa (1 min)</button>`;
  else if (reached) status = `<span class="status av">● Disponível: mostre esta tela na recepção</span>`;
  else { const f = r.carimbos_necessarios - n; status = `<span class="status lk">${f > 1 ? 'Faltam' : 'Falta'} ${f} carimbo${f > 1 ? 's' : ''}</span>`; }
  return `<article class="reward ${cls}"><div class="r-ic">${got ? '✅' : ['🏷️', '📸', '🎖️', '🏆'][r.fase - 1]}</div>
    <div><div class="r-f">Fase ${r.fase} · ${r.carimbos_necessarios} carimbo${r.carimbos_necessarios > 1 ? 's' : ''}</div><div class="r-n">${esc(r.nome)}</div><div class="r-d">${esc(r.descricao || '')}</div>${status}</div></article>`;
}

/* --------------------------------- HALL --------------------------------- */
async function tabHall(el) {
  el.innerHTML = `<section class="tab-page"><div class="hall-head"><div class="tro">🏆</div><h2>Hall das Férias</h2><p class="muted small" style="margin:6px 0 0">Quem completou o passaporte de 2027</p></div><div class="hall-list" id="hl"><div class="empty-state"><div class="spinner" style="margin:auto"></div></div></div></section>`;
  try { S.hall = (await S.api.hall()) || []; } catch { S.hall = []; }
  const n = total();
  const missing = n >= 4 ? '' : `<div class="notice" style="margin-top:14px"><span class="ic">🎯</span><div>Falta${4 - n > 1 ? 'm' : ''} <b>${4 - n} carimbo${4 - n > 1 ? 's' : ''}</b> para o seu nome entrar aqui.</div></div>`;
  el.querySelector('#hl').innerHTML = (S.hall.length
    ? S.hall.map((h, i) => `<div class="hall-item"><div class="pos">${i + 1}</div><div><div class="hn">${esc(h.nome)}</div><div class="hu">${esc(h.unidades)}</div></div></div>`).join('')
    : '<div class="empty-state">Ninguém completou ainda.<br/>Que tal ser o primeiro nome do Hall? 👀</div>') + missing;
}

/* -------------------------------- PERFIL -------------------------------- */
function tabPerfil(el) {
  const n = total();
  el.innerHTML = `<section class="tab-page">
    <div class="profile-top"><div class="ring-wrap">${ringSvg(n)}<div class="av">${avatarHtml()}</div><button class="av-edit" id="photo" aria-label="Trocar foto">📷</button></div>
      <div class="phase-badge" style="margin-top:0">${faseTxt(n)}</div></div>
    <div class="card-cta"><div><b>Gerar meu card</b><span>Sua foto, seus carimbos e seu @ numa arte pronta pros Stories.</span></div><div class="mini-card"><i></i></div></div>
    <div class="field"><label for="pn">Nome de exibição</label><input class="input" id="pn" maxlength="24" value="${esc(S.me.nome_exibicao || '')}" /></div>
    <div class="field"><label for="pig">Seu @ do Instagram</label><div class="input-at"><input class="input" id="pig" maxlength="30" autocapitalize="off" placeholder="seuusuario" value="${esc(S.me.instagram || '')}" /></div></div>
    <div class="field"><label for="pu">Unidade favorita</label><select class="input" id="pu"><option value="">—</option>${S.cat.unidades.map((u) => `<option value="${u.id}" ${u.id === S.me.unidade_preferida ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>
    <button class="btn btn-ghost" id="saveP">Salvar perfil</button>
    <div style="display:flex;justify-content:space-between;margin-top:22px"><button class="link-btn" id="regBtn">Regulamento</button><button class="link-btn" id="out">Sair</button></div>
    <p class="hint" style="text-align:center">${esc(S.me.email)} · Para corrigir ou excluir seus dados, fale com o 60.</p>
  </section>`;
  el.querySelector('#photo').onclick = openCrop;
  el.querySelector('.card-cta').onclick = openCard;
  el.querySelector('#regBtn').onclick = openRegulamento;
  el.querySelector('#out').onclick = async () => { await S.api.signOut(); location.reload(); };
  el.querySelector('#saveP').onclick = async (ev) => {
    const p = { nome_exibicao: el.querySelector('#pn').value.trim() || S.me.nome.split(' ')[0], instagram: el.querySelector('#pig').value.trim().replace(/^@/, '') || null, unidade_preferida: el.querySelector('#pu').value || null };
    busy(ev.currentTarget, true);
    try { S.me = await S.api.updateProfile(p); toast('Perfil salvo!'); viewApp(); }
    catch (e) { busy(ev.currentTarget, false); toast(friendly(e), true); }
  };
}

/* --------------------------------- SHEETS --------------------------------- */
function openSheet(html, init) {
  layer.innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  const m = layer.querySelector('.modal');
  m.onclick = (e) => { if (e.target === m || e.target.closest('[data-close]')) closeSheet(); };
  init?.(m.querySelector('.sheet'));
}
const closeSheet = () => (layer.innerHTML = '');

function openRegulamento() {
  openSheet(`<div class="sheet-h"><h3>Regulamento</h3><button class="x-btn" data-close>✕</button></div>
  <div class="small muted" style="line-height:1.6">
    <p><b style="color:var(--text)">Período:</b> carimbos de ${fmtDate(S.cat.config.inicio)} a ${fmtDate(S.cat.config.fim)}. Resgate de recompensas até ${fmtDate(S.cat.config.limite_resgate)}.</p>
    <p><b style="color:var(--text)">Carimbos:</b> cada sala diferente jogada nas unidades do 60 vale um carimbo, dado pela equipe da recepção ao informar o código do passaporte. Máximo de ${S.cat.config.limite_diario} carimbos por dia.</p>
    <p><b style="color:var(--text)">Recompensas:</b> 1 carimbo, adesivo; 2, foto do time no Instagram; 3, bottom e card dos 10 anos (após responder a pesquisa no app); 4, card Férias 2027 e nome no Hall das Férias. Itens físicos enquanto durarem os estoques.</p>
    <p><b style="color:var(--text)">Dados:</b> usamos nome, e-mail, WhatsApp e data de nascimento para o passaporte, as recompensas e a pesquisa. Mensagens de novidades só com sua autorização. No Hall aparece só primeiro nome e inicial. Menores de 12 anos: cadastro feito pelo responsável.</p>
    <p style="color:var(--gold)">Texto provisório do protótipo: validar com o jurídico antes do lançamento.</p>
  </div>`);
}

/* ------------------------------- FOTO / CROP ------------------------------- */
function openCrop() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = () => {
    const file = f.files[0]; if (!file) return;
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => cropSheet(img); img.src = url;
  };
  f.click();
}

function cropSheet(img) {
  openSheet(`<div class="sheet-h"><h3>Sua foto</h3><button class="x-btn" data-close>✕</button></div>
    <p class="muted small" style="margin:-6px 0 16px;text-align:center">Arraste para enquadrar e use o controle para dar zoom.</p>
    <div class="crop-area" id="ca"><canvas width="560" height="560"></canvas></div>
    <input type="range" class="zoom" id="z" min="1" max="3" step="0.01" value="1" aria-label="Zoom" />
    <button class="btn btn-gold" id="usePh">Usar esta foto</button>`, (sh) => {
    const cv = sh.querySelector('canvas'), ctx = cv.getContext('2d'), Z = sh.querySelector('#z');
    const base = Math.max(cv.width / img.width, cv.height / img.height);
    let zoom = 1, ox = 0, oy = 0, drag = null;
    const clamp = () => {
      const s = base * zoom, w = img.width * s, h = img.height * s;
      ox = Math.min(0, Math.max(cv.width - w, ox)); oy = Math.min(0, Math.max(cv.height - h, oy));
    };
    const center = () => { const s = base * zoom; ox = (cv.width - img.width * s) / 2; oy = (cv.height - img.height * s) / 2; };
    const draw = () => { clamp(); const s = base * zoom; ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, ox, oy, img.width * s, img.height * s); };
    center(); draw();
    Z.oninput = () => {
      const prev = base * zoom; zoom = +Z.value; const s = base * zoom;
      const cx = cv.width / 2, cy = cv.height / 2;
      ox = cx - ((cx - ox) / prev) * s; oy = cy - ((cy - oy) / prev) * s; draw();
    };
    const area = sh.querySelector('#ca');
    area.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; area.setPointerCapture(e.pointerId); };
    area.onpointermove = (e) => { if (!drag) return; const k = cv.width / area.clientWidth; ox = drag.ox + (e.clientX - drag.x) * k; oy = drag.oy + (e.clientY - drag.y) * k; draw(); };
    area.onpointerup = () => (drag = null);
    sh.querySelector('#usePh').onclick = async (ev) => {
      const out = document.createElement('canvas'); out.width = out.height = 480;
      out.getContext('2d').drawImage(cv, 0, 0, 480, 480);
      const dataUrl = out.toDataURL('image/jpeg', 0.86);
      busy(ev.currentTarget, true);
      try { S.me = await S.api.updateProfile({ foto_url: dataUrl }); closeSheet(); toast('Foto atualizada!'); viewApp(); }
      catch (e) { busy(ev.currentTarget, false); toast(friendly(e), true); }
    };
  });
}

/* ---------------------------------- CARD ---------------------------------- */
function stampsForCard() {
  return S.stamps.map((k) => ({ sala: sala(k.sala_id)?.nome || 'Missão', unidade: unitName(k.unidade_id), unidade_id: k.unidade_id, data: k.criado_em }));
}

function openCard() {
  let fmt = 'story';
  openSheet(`<div class="sheet-h"><h3>Meu card</h3><button class="x-btn" data-close>✕</button></div>
    <div class="seg"><button class="on" data-f="story">Stories</button><button data-f="feed">Feed</button></div>
    <div class="card-preview"><canvas id="cardCv"></canvas></div>
    <div class="btn-row"><button class="btn btn-gold" id="share">Compartilhar</button><button class="btn btn-ghost" id="dl">Baixar</button></div>
    <p class="hint" style="text-align:center;margin-top:12px">Postou? Marca o <b style="color:var(--gold)">${INSTAGRAM_60}</b> que a gente reposta os melhores!</p>`, async (sh) => {
    const cv = sh.querySelector('#cardCv');
    const draw = async () => {
      cv.style.opacity = '.5';
      await renderCard(cv, { format: fmt, foto: S.me.foto_url, nome: S.me.nome_exibicao || S.me.nome, instagram: S.me.instagram, total: total(), stamps: stampsForCard(), logo: 'assets/logo.png' });
      cv.style.opacity = '1';
    };
    sh.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { fmt = b.dataset.f; sh.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    await draw();
    const name = () => `passaporte-60-${fmt}.png`;
    sh.querySelector('#dl').onclick = () => { const a = document.createElement('a'); a.download = name(); a.href = cv.toDataURL('image/png'); a.click(); };
    sh.querySelector('#share').onclick = async () => {
      const file = await canvasToFile(cv, name());
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Meu Passaporte Modo Férias', text: `Meu passaporte de férias no 60 ✦ ${INSTAGRAM_60}` }); } catch {}
      } else { sh.querySelector('#dl').click(); toast('Imagem salva! Agora é só postar.'); }
    };
  });
}

/* -------------------------------- PESQUISA -------------------------------- */
function openSurvey() {
  const A = { nota: null, curtiu: [], voltaria: null, recomendaria: null, prime: null, melhorar: '' };
  let step = 0;
  const Q = [
    { k: 'nota', t: 'De 0 a 10, que nota você dá pras suas missões nessas férias?', type: 'nps' },
    { k: 'curtiu', t: 'O que você mais curtiu?', type: 'multi', o: ['Cenário', 'Enigmas', 'História da sala', 'Atendimento', 'Jogar com os amigos'] },
    { k: 'voltaria', t: 'Você voltaria pra jogar outra sala?', type: 'one', o: ['Sim', 'Talvez', 'Não'] },
    { k: 'recomendaria', t: 'Você indicaria o 60 pra um amigo?', type: 'one', o: ['Sim', 'Talvez', 'Não'] },
    { k: 'prime', t: 'A equipe te apresentou o Escape Prime?', type: 'one', o: ['Sim', 'Não', 'Não lembro'] },
    { k: 'melhorar', t: 'Quer contar o que podemos melhorar?', type: 'text' },
  ];
  const render = (sh) => {
    const q = Q[step];
    let body = '';
    if (q.type === 'nps') body = `<div class="nps">${Array.from({ length: 11 }, (_, i) => `<button data-v="${i}" class="${A.nota === i ? 'on' : ''}">${i}</button>`).join('')}</div><div class="nps-l"><span>Não curti</span><span>Amei</span></div>`;
    if (q.type === 'multi') body = `<div class="opts">${q.o.map((o) => `<button class="opt ${A.curtiu.includes(o) ? 'on' : ''}" data-v="${esc(o)}">${esc(o)}<span>${A.curtiu.includes(o) ? '✓' : ''}</span></button>`).join('')}</div>`;
    if (q.type === 'one') body = `<div class="opts">${q.o.map((o) => `<button class="opt ${A[q.k] === o ? 'on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    if (q.type === 'text') body = `<textarea class="input" id="mt" placeholder="Opcional">${esc(A.melhorar)}</textarea>`;
    const can = q.type === 'nps' ? A.nota !== null : q.type === 'multi' ? A.curtiu.length > 0 : q.type === 'one' ? !!A[q.k] : true;
    sh.innerHTML = `<div class="grab"></div><div class="sheet-h"><span class="kicker">Pesquisa · ${step + 1} de ${Q.length}</span><button class="x-btn" data-close>✕</button></div>
      <div class="survey-progress">${Q.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
      <div class="survey-q">${esc(q.t)}</div>${body}
      <div class="btn-row" style="margin-top:22px">${step > 0 ? '<button class="btn btn-ghost" id="prev">Voltar</button>' : '<span></span>'}
      <button class="btn btn-gold" id="next" ${can ? '' : 'disabled'}>${step === Q.length - 1 ? 'Enviar e liberar' : 'Continuar'}</button></div>`;
    sh.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => {
      const v = b.dataset.v;
      if (q.type === 'nps') A.nota = +v;
      else if (q.type === 'multi') A.curtiu = A.curtiu.includes(v) ? A.curtiu.filter((x) => x !== v) : [...A.curtiu, v];
      else A[q.k] = v;
      render(sh);
      if (q.type === 'one' || q.type === 'nps') setTimeout(() => { if (step < Q.length - 1) { step++; render(sh); } }, 220);
    }));
    sh.querySelector('#prev')?.addEventListener('click', () => { step--; render(sh); });
    sh.querySelector('#next').onclick = async (ev) => {
      if (q.type === 'text') A.melhorar = sh.querySelector('#mt').value;
      if (step < Q.length - 1) { step++; return render(sh); }
      busy(ev.currentTarget, true);
      try {
        await S.api.submitSurvey(A); S.survey = { ok: true };
        sh.innerHTML = `<div class="grab"></div><div style="text-align:center;padding:16px 0 6px"><div style="font-size:52px">🎖️</div><h3 class="display" style="font-size:34px;margin-top:10px">Bottom liberado!</h3>
          <p class="muted" style="line-height:1.5">Valeu pela resposta! Mostre a tela de recompensas na recepção para retirar o bottom e o card dos 10 anos.</p>
          <button class="btn btn-gold" data-close style="margin-top:10px">Ver minhas recompensas</button></div>`;
        renderTab();
      } catch (e) { busy(ev.currentTarget, false); toast(friendly(e), true); }
    };
  };
  openSheet('', (sh) => render(sh));
}

/* ------------------------------ CELEBRAÇÃO ------------------------------ */
function celebrate(k) {
  if (!k) return;
  const n = total(); const s = sala(k.sala_id);
  const color = getComputedStyle(document.documentElement).getPropertyValue(`--ink-${k.unidade_id}`) || '#B3232B';
  const d = new Date(k.criado_em);
  const reward = S.cat.recompensas.find((r) => r.carimbos_necessarios === n);
  const c = document.createElement('div'); c.className = 'celebrate';
  c.innerHTML = `<div><div class="big-stamp" style="color:${color}"><div><b>${String(d.getDate()).padStart(2, '0')}</b>${MESES[d.getMonth()]} · ${String(d.getFullYear()).slice(2)}<small>${esc(s?.nome || '')}</small></div></div>
    <h2>${reward ? (n >= 4 ? 'Passaporte completo!' : `Fase ${n} desbloqueada!`) : 'Novo carimbo!'}</h2>
    <p>${reward ? `${esc(reward.nome)} liberado.${reward.exige_pesquisa && !S.survey ? ' Responda a pesquisa rapidinho para retirar.' : ' Retire na recepção.'}` : `${n} carimbos no seu passaporte. Bora pra próxima missão?`}</p>
    <button class="btn btn-gold" id="cOk">${reward ? 'Ver recompensa' : 'Gerar meu card atualizado'}</button>
    <div style="margin-top:10px"><button class="link-btn" id="cX">Fechar</button></div></div>`;
  document.body.appendChild(c);
  confetti();
  if (navigator.vibrate) navigator.vibrate([30, 40, 80]);
  c.querySelector('#cX').onclick = () => c.remove();
  c.querySelector('#cOk').onclick = () => { c.remove(); if (reward) { S.tab = 'recompensas'; viewApp(); } else { S.tab = 'perfil'; viewApp(); openCard(); } };
}
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#F2B544', '#FFD983', '#E0353F', '#FBF1E4', '#B3232B'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw'; p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.8 + Math.random() * 1.6 + 's'; p.style.animationDelay = Math.random() * 0.4 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 4000);
}

ensureFonts();
boot().catch((e) => { app.innerHTML = `<section class="screen"><div class="err-box">Não foi possível carregar o passaporte: ${esc(e.message || e)}</div><button class="btn btn-ghost" onclick="location.reload()">Tentar de novo</button></section>`; });
