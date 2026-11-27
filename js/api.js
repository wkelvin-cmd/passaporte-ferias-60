import { SUPABASE_URL, SUPABASE_KEY, DEMO } from './config.js?v=4';

/* =====================================================================
   Camada de dados. Duas implementações com a mesma interface:
   - Supabase (produção)
   - Demo (localStorage), para testar o protótipo sem backend
   ===================================================================== */

const msg = (e) => (e && (e.message || e.error_description)) || String(e);

/* ---------------------------- SUPABASE ---------------------------- */
async function supabaseApi() {
  let mod;
  try { mod = await import('https://esm.sh/@supabase/supabase-js@2'); }
  catch { mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'); }
  const { createClient } = mod;
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  const ok = ({ data, error }) => { if (error) throw new Error(msg(error)); return data; };

  return {
    demo: false,
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
    async sendCode(email) { ok(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.href.split('#')[0] } })); },
    onLogin(cb) { sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_IN' && session) cb(); }); },
    async verifyCode(email, token) { ok(await sb.auth.verifyOtp({ email, token, type: 'email' })); },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(email, password) {
      const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } }));
      if (d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0) throw new Error('User already registered');
      return { needsConfirm: !d.session };
    },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] })); },
    async setPassword(password) { ok(await sb.auth.updateUser({ password })); },
    onRecovery(cb) { sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') cb(); }); },
    async signOut() { await sb.auth.signOut(); },

    async catalog() {
      const [u, s, r, c] = await Promise.all([
        sb.from('unidades').select('*').order('ordem'),
        sb.from('salas').select('*').eq('ativa', true).order('ordem'),
        sb.from('recompensas').select('*').order('fase'),
        sb.from('config').select('*').eq('id', 1).maybeSingle(),
      ]);
      return { unidades: ok(u), salas: ok(s), recompensas: ok(r), config: ok(c) };
    },

    // cliente
    async me() { return ok(await sb.from('clientes').select('*').maybeSingle()); },
    async createPassport(d) {
      return ok(await sb.rpc('criar_passaporte', {
        p_nome: d.nome, p_whatsapp: d.whatsapp, p_nascimento: d.nascimento, p_unidade: d.unidade,
        p_aceite: d.aceite, p_autoriza_hall: d.autorizaHall, p_optin: d.optin,
      }));
    },
    async myStamps() { return ok(await sb.from('carimbos').select('id,sala_id,unidade_id,tempo_time,criado_em').eq('cancelado', false).order('criado_em')); },
    async myRedemptions() { return ok(await sb.from('resgates').select('fase,unidade_id,criado_em')); },
    async mySurvey() { return ok(await sb.from('respostas_pesquisa').select('cliente_id').maybeSingle()); },
    async updateProfile(p) {
      const { data: u } = await sb.auth.getUser();
      return ok(await sb.from('clientes').update(p).eq('id', u.user.id).select().single());
    },
    async submitSurvey(s) {
      ok(await sb.rpc('responder_pesquisa', {
        p_nota: s.nota, p_curtiu: s.curtiu, p_voltaria: s.voltaria, p_recomendaria: s.recomendaria,
        p_prime: s.prime, p_melhorar: s.melhorar,
      }));
    },
    async hall() { return ok(await sb.rpc('hall_ferias')); },
    onStamp(clienteId, cb) {
      const ch = sb.channel('carimbos-' + clienteId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'carimbos', filter: `cliente_id=eq.${clienteId}` }, cb)
        .subscribe();
      return () => sb.removeChannel(ch);
    },

    // equipe
    async staff() { const d = ok(await sb.rpc('func_atual')); return d && d.email ? d : null; },
    async searchClients(t) { return ok(await sb.rpc('buscar_clientes', { p_termo: t })); },
    async staffPassport(id) { return ok(await sb.rpc('passaporte_staff', { p_cliente: id })); },
    async stamp(code, salaId, tempo) { return ok(await sb.rpc('carimbar', { p_codigo: code, p_sala_id: salaId, p_tempo: tempo || null })); },
    async deliver(id, fase, unidade) { ok(await sb.rpc('entregar_recompensa', { p_cliente: id, p_fase: fase, p_unidade: unidade || null })); },
    async cancelStamp(id, motivo) { ok(await sb.rpc('cancelar_carimbo', { p_id: id, p_motivo: motivo })); },
    async panel(unidade) { return ok(await sb.rpc('painel_dados', { p_unidade: unidade || null })); },
    async exportClients() { return ok(await sb.rpc('clientes_export')); },
    async hallAdmin() { return ok(await sb.rpc('hall_gestao')); },
    async approveHall(id, v) { ok(await sb.rpc('aprovar_hall', { p_cliente: id, p_aprovado: v })); },
    async acceptInvite(token, nome) { return ok(await sb.rpc('aceitar_convite', { p_token: token, p_nome: nome })); },
    async createInvite(perfil, unidade) { return ok(await sb.rpc('criar_convite', { p_perfil: perfil, p_unidade: unidade || null })); },
    async team() { return ok(await sb.rpc('listar_equipe')); },
    async setStaffActive(email, v) { ok(await sb.rpc('alterar_funcionario', { p_email: email, p_ativo: v })); },
    async cancelInvite(token) { ok(await sb.rpc('cancelar_convite', { p_token: token })); },
  };
}

/* ------------------------------ DEMO ------------------------------ */
const UNIDADES = [
  { id: 'pier21', nome: 'Pier 21', cidade: 'Brasília', ordem: 1 },
  { id: 'park', nome: 'Park Shopping', cidade: 'Brasília', ordem: 2 },
  { id: 'santaursula', nome: 'Santa Úrsula', cidade: 'Ribeirão Preto', ordem: 3 },
  { id: 'taguatinga', nome: 'Taguatinga Shopping', cidade: 'Brasília', ordem: 4 },
];
const SALAS_RAW = [
  ['pier21', 'Hora Zero', 'Investigação', 'Livre', 3], ['pier21', 'A Casa do Will', 'Suspense leve', 'Livre', 3],
  ['pier21', 'Mundo Invertido', 'Suspense', 'Livre', 4], ['pier21', 'Antártida', 'Ficção científica', 'Livre', 4],
  ['pier21', 'Chronnos', 'Ficção científica', 'Livre', 4], ['pier21', 'Santo Graal', 'Aventura', 'Livre', 3],
  ['pier21', 'O Esfolador: A Cabana', 'Terror', '12+', 5],
  ['park', 'Resgate na Base Imperial', 'Ficção científica', 'Livre', 3], ['park', 'Sala Comunal da Grifinória', 'Suspense leve', 'Livre', 3],
  ['park', 'O Condado', 'Aventura', 'Livre', 4], ['park', 'Grand Line', 'Aventura', 'Livre', 3],
  ['park', 'Pizzaria dos Animatronics', 'Suspense', '12+', 4], ['park', 'Ala J', 'Zumbi', '12+', 4],
  ['park', 'O Esfolador: Capítulo Final', 'Terror', '12+', 5],
  ['santaursula', 'O Condado', 'Aventura', 'Livre', 4], ['santaursula', 'Pizzaria dos Animatronics', 'Suspense', '12+', 4],
  ['santaursula', 'Grand Line', 'Aventura', 'Livre', 3], ['santaursula', 'Santo Graal', 'Aventura', 'Livre', 3],
  ['santaursula', 'O Esfolador: A Cabana', 'Terror', '12+', 5], ['santaursula', 'Hora Zero', 'Investigação', 'Livre', 3],
  ['taguatinga', 'O Quarto do Andy', 'Aventura leve', 'Livre', 3], ['taguatinga', 'Museu dos Mistérios', 'Investigação leve', 'Livre', 3],
];
const SALAS = SALAS_RAW.map((s, i) => ({ id: i + 1, unidade_id: s[0], nome: s[1], genero: s[2], classificacao: s[3], dificuldade: s[4], ordem: i, ativa: true }));
const RECOMPENSAS = [
  { fase: 1, carimbos_necessarios: 1, nome: 'Adesivo Modo Férias', descricao: 'Retire na recepção de qualquer unidade.', exige_pesquisa: false },
  { fase: 2, carimbos_necessarios: 2, nome: 'Foto do time no Instagram', descricao: 'Seu time no destaque Passaportes de Férias.', exige_pesquisa: false },
  { fase: 3, carimbos_necessarios: 3, nome: 'Bottom + card dos 10 anos', descricao: 'Itens exclusivos dos 10 anos do 60. Responda a pesquisa para liberar.', exige_pesquisa: true },
  { fase: 4, carimbos_necessarios: 4, nome: 'Card Férias 2027 + Hall das Férias', descricao: 'Card de edição limitada e seu nome no Hall das Férias.', exige_pesquisa: false },
];
const CONFIG = { id: 1, campanha: 'Passaporte Modo Férias 2027', inicio: '2026-11-27', fim: '2027-01-31', limite_resgate: '2027-02-07', limite_diario: 3 };
const KEY = 'pf_demo_v2';

function seed() {
  const lucas = 'demo-lucas';
  const now = Date.now();
  return {
    user: null,
    staffEmail: null,
    clientes: [
      { id: lucas, email: 'lucas@exemplo.com', nome: 'Lucas Martins', nome_exibicao: 'Lucas', whatsapp: '(61) 99999-0000',
        data_nascimento: '2009-03-14', unidade_preferida: 'pier21', instagram: 'lucasmartins', foto_url: null, codigo: 'K7M4PX',
        autoriza_hall: true, hall_aprovado: false, optin_whatsapp: true, criado_em: new Date(now - 6 * 864e5).toISOString() },
      { id: 'demo-bia', email: 'bia@exemplo.com', nome: 'Beatriz Costa', nome_exibicao: 'Bia', whatsapp: '(61) 98888-1111',
        data_nascimento: '2008-07-02', unidade_preferida: 'park', instagram: 'biacosta', foto_url: null, codigo: 'R3TQ9W',
        autoriza_hall: true, hall_aprovado: true, optin_whatsapp: false, criado_em: new Date(now - 9 * 864e5).toISOString() },
    ],
    carimbos: [
      { id: 1, cliente_id: lucas, sala_id: 2, unidade_id: 'pier21', funcionario_email: 'equipe@60', tempo_time: '48:12', criado_em: new Date(now - 5 * 864e5).toISOString(), cancelado: false },
      { id: 2, cliente_id: lucas, sala_id: 11, unidade_id: 'park', funcionario_email: 'equipe@60', tempo_time: '55:40', criado_em: new Date(now - 2 * 864e5).toISOString(), cancelado: false },
      ...[1, 3, 4, 6].map((s, i) => ({ id: 10 + i, cliente_id: 'demo-bia', sala_id: s, unidade_id: 'pier21', funcionario_email: 'equipe@60', tempo_time: null, criado_em: new Date(now - (8 - i) * 864e5).toISOString(), cancelado: false })),
    ],
    resgates: [{ cliente_id: lucas, fase: 1, unidade_id: 'pier21', criado_em: new Date(now - 5 * 864e5).toISOString() }],
    pesquisas: [{ cliente_id: 'demo-bia', nota: 10, curtiu: ['Enigmas'], voltaria: 'Sim', recomendaria: 'Sim', apresentou_prime: 'Sim', melhorar: null, criado_em: new Date().toISOString() }],
    seq: 100,
  };
}
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } };
const save = (db) => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const total = (db, id) => db.carimbos.filter((k) => k.cliente_id === id && !k.cancelado).length;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const isMinor = (d) => new Date(d) > new Date(Date.now() - 18 * 365.25 * 864e5);
const hallName = (n) => { const p = n.trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p.at(-1)[0]}.` : p[0]; };

function demoApi() {
  const role = location.pathname.includes('equipe') ? 'staff' : 'client';
  return {
    demo: true,
    async session() {
      const db = load();
      if (role === 'staff') return db.staffEmail ? { email: db.staffEmail } : null;
      return db.user ? { id: db.user.id, email: db.user.email } : null;
    },
    async sendCode() { await wait(500); },
    onLogin() {},
    async signIn(email) { await this.verifyCode(email, '123456'); },
    async signUp(email) { await this.verifyCode(email, '123456'); return { needsConfirm: false }; },
    async resetPassword() { await wait(300); },
    async setPassword() { await wait(300); },
    async verifyCode(email, token) {
      await wait(400);
      if (!/^\d{6}$/.test(token)) throw new Error('Código inválido');
      const db = load();
      if (role === 'staff') { db.staffEmail = email; }
      else {
        const c = db.clientes.find((x) => x.email === email.toLowerCase());
        db.user = { id: c ? c.id : 'demo-' + Math.random().toString(36).slice(2, 8), email: email.toLowerCase() };
      }
      save(db);
    },
    async signOut() { const db = load(); if (role === 'staff') db.staffEmail = null; else db.user = null; save(db); },
    async catalog() { return { unidades: UNIDADES, salas: SALAS, recompensas: RECOMPENSAS, config: CONFIG }; },

    async me() { const db = load(); return db.clientes.find((c) => c.id === db.user?.id) || null; },
    async createPassport(d) {
      await wait();
      const db = load();
      if (!d.aceite) throw new Error('É preciso aceitar o regulamento');
      const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const codigo = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
      const c = { id: db.user.id, email: db.user.email, nome: d.nome.trim(), nome_exibicao: d.nome.trim().split(' ')[0], whatsapp: d.whatsapp,
        data_nascimento: d.nascimento, unidade_preferida: d.unidade || null, instagram: null, foto_url: null, codigo,
        autoriza_hall: !!d.autorizaHall, hall_aprovado: false, optin_whatsapp: !!d.optin, criado_em: new Date().toISOString() };
      db.clientes.push(c); save(db); return c;
    },
    async myStamps() { const db = load(); return db.carimbos.filter((k) => k.cliente_id === db.user?.id && !k.cancelado); },
    async myRedemptions() { const db = load(); return db.resgates.filter((r) => r.cliente_id === db.user?.id); },
    async mySurvey() { const db = load(); return db.pesquisas.find((p) => p.cliente_id === db.user?.id) || null; },
    async updateProfile(p) { await wait(); const db = load(); const c = db.clientes.find((x) => x.id === db.user.id); Object.assign(c, p); save(db); return c; },
    async submitSurvey(s) { await wait(); const db = load(); db.pesquisas.push({ cliente_id: db.user.id, ...s, apresentou_prime: s.prime, criado_em: new Date().toISOString() }); save(db); },
    async hall() {
      const db = load();
      return db.clientes.filter((c) => c.autoriza_hall && c.hall_aprovado && total(db, c.id) >= 4).map((c) => ({
        nome: hallName(c.nome),
        unidades: [...new Set(db.carimbos.filter((k) => k.cliente_id === c.id && !k.cancelado).map((k) => UNIDADES.find((u) => u.id === k.unidade_id).nome))].join(' · '),
        completou_em: db.carimbos.filter((k) => k.cliente_id === c.id).at(-1).criado_em,
      }));
    },
    onStamp(_id, cb) {
      const h = (e) => { if (e.key === KEY) cb(); };
      window.addEventListener('storage', h);
      return () => window.removeEventListener('storage', h);
    },

    async staff() { const db = load(); return db.staffEmail ? { email: db.staffEmail, nome: 'Equipe Demo', perfil: 'gestor', unidade_id: null } : null; },
    async searchClients(t) {
      await wait(200); const db = load(); const q = t.trim().toLowerCase();
      return db.clientes.filter((c) => c.codigo === t.trim().toUpperCase() || (q.length >= 3 && (c.nome.toLowerCase().includes(q) || c.email.includes(q))))
        .map((c) => ({ id: c.id, nome: c.nome, nome_exibicao: c.nome_exibicao, codigo: c.codigo, foto_url: c.foto_url, menor: isMinor(c.data_nascimento), total: total(db, c.id) }));
    },
    async staffPassport(id) {
      const db = load();
      return {
        total: total(db, id),
        pesquisa: db.pesquisas.some((p) => p.cliente_id === id),
        carimbos: db.carimbos.filter((k) => k.cliente_id === id && !k.cancelado).map((k) => ({ ...k, sala: SALAS.find((s) => s.id === k.sala_id).nome, unidade: UNIDADES.find((u) => u.id === k.unidade_id).nome, por: k.funcionario_email, tempo: k.tempo_time })),
        resgates: db.resgates.filter((r) => r.cliente_id === id),
      };
    },
    async stamp(code, salaId, tempo) {
      await wait(300); const db = load();
      const c = db.clientes.find((x) => x.codigo === code.trim().toUpperCase());
      if (!c) throw new Error('Código não encontrado');
      if (db.carimbos.some((k) => k.cliente_id === c.id && k.sala_id === salaId && !k.cancelado)) throw new Error('Esta sala já foi carimbada para este cliente');
      const today = new Date().toDateString();
      if (db.carimbos.filter((k) => k.cliente_id === c.id && !k.cancelado && new Date(k.criado_em).toDateString() === today).length >= 3) throw new Error('Limite de 3 carimbos por dia atingido');
      const s = SALAS.find((x) => x.id === salaId);
      db.carimbos.push({ id: ++db.seq, cliente_id: c.id, sala_id: salaId, unidade_id: s.unidade_id, funcionario_email: db.staffEmail, tempo_time: tempo || null, criado_em: new Date().toISOString(), cancelado: false });
      save(db); return { cliente_id: c.id, cliente: c.nome_exibicao, sala: s.nome, total: total(db, c.id) };
    },
    async deliver(id, fase, unidade) {
      await wait(); const db = load(); const r = RECOMPENSAS.find((x) => x.fase === fase);
      if (total(db, id) < r.carimbos_necessarios) throw new Error('Carimbos insuficientes para esta fase');
      if (r.exige_pesquisa && !db.pesquisas.some((p) => p.cliente_id === id)) throw new Error('Pesquisa pendente: o cliente precisa responder no app');
      if (db.resgates.some((x) => x.cliente_id === id && x.fase === fase)) throw new Error('Esta recompensa já foi entregue');
      if (!unidade) throw new Error('Informe a unidade da entrega');
      db.resgates.push({ cliente_id: id, fase, unidade_id: unidade, criado_em: new Date().toISOString() }); save(db);
    },
    async cancelStamp(id, motivo) { if (!motivo || motivo.length < 3) throw new Error('Informe o motivo'); const db = load(); const k = db.carimbos.find((x) => x.id === id); k.cancelado = true; k.motivo_cancelamento = motivo; save(db); },
    async panel(unidade) {
      const db = load(); const ks = db.carimbos.filter((k) => !k.cancelado && (!unidade || k.unidade_id === unidade));
      const per = db.clientes.map((c) => total(db, c.id));
      const ps = db.pesquisas;
      return {
        passaportes: db.clientes.length, carimbos: ks.length,
        multiunidade: db.clientes.filter((c) => new Set(db.carimbos.filter((k) => k.cliente_id === c.id && !k.cancelado).map((k) => k.unidade_id)).size > 1).length,
        funil: [1, 2, 3, 4].map((n) => per.filter((t) => t >= n).length),
        por_unidade: UNIDADES.filter((u) => !unidade || u.id === unidade).map((u) => ({ id: u.id, nome: u.nome, carimbos: ks.filter((k) => k.unidade_id === u.id).length,
          adesivos: db.resgates.filter((r) => r.unidade_id === u.id && r.fase === 1).length, bottons: db.resgates.filter((r) => r.unidade_id === u.id && r.fase === 3).length,
          cards_ferias: db.resgates.filter((r) => r.unidade_id === u.id && r.fase === 4).length })),
        por_sala: SALAS.filter((s) => !unidade || s.unidade_id === unidade).map((s) => ({ sala: `${s.nome} · ${UNIDADES.find((u) => u.id === s.unidade_id).nome}`, n: ks.filter((k) => k.sala_id === s.id).length }))
          .sort((a, b) => b.n - a.n).slice(0, 12),
        pesquisa: { respostas: ps.length, nota_media: ps.length ? (ps.reduce((a, p) => a + p.nota, 0) / ps.length).toFixed(1) : null,
          prime_sim: ps.filter((p) => p.apresentou_prime === 'Sim').length, voltaria_sim: ps.filter((p) => p.voltaria === 'Sim').length },
        alertas: ps.filter((p) => p.nota <= 6 || p.voltaria === 'Não' || p.recomendaria === 'Não').map((p) => { const c = db.clientes.find((x) => x.id === p.cliente_id); return { nome: c.nome, whatsapp: c.whatsapp, ...p }; }),
      };
    },
    async exportClients() {
      const db = load();
      return db.clientes.map((c) => ({ nome: c.nome, email: c.email, whatsapp: c.whatsapp, nascimento: c.data_nascimento, unidade_preferida: c.unidade_preferida, codigo: c.codigo,
        carimbos: total(db, c.id), salas: db.carimbos.filter((k) => k.cliente_id === c.id && !k.cancelado).map((k) => SALAS.find((s) => s.id === k.sala_id).nome).join('; '),
        fase_max_resgatada: Math.max(0, ...db.resgates.filter((r) => r.cliente_id === c.id).map((r) => r.fase)) || null,
        pesquisa_nota: db.pesquisas.find((p) => p.cliente_id === c.id)?.nota ?? null, optin_whatsapp: c.optin_whatsapp, autoriza_hall: c.autoriza_hall, criado_em: c.criado_em }));
    },
    async hallAdmin() {
      const db = load();
      return db.clientes.filter((c) => c.autoriza_hall && total(db, c.id) >= 4).map((c) => ({ id: c.id, nome: c.nome, aprovado: c.hall_aprovado, menor: isMinor(c.data_nascimento),
        unidades: [...new Set(db.carimbos.filter((k) => k.cliente_id === c.id && !k.cancelado).map((k) => UNIDADES.find((u) => u.id === k.unidade_id).nome))].join(' · ') }));
    },
    async approveHall(id, v) { const db = load(); db.clientes.find((c) => c.id === id).hall_aprovado = v; save(db); },
    async acceptInvite() { return this.staff(); },
    async createInvite() { return 'demo' + Math.random().toString(36).slice(2, 12); },
    async team() { const db = load(); return { funcionarios: [{ email: db.staffEmail, nome: 'Equipe Demo', perfil: 'gestor', unidade_id: null, ativo: true }], convites: [] }; },
    async setStaffActive() {},
    async cancelInvite() {},
  };
}

export async function getApi() {
  return DEMO ? demoApi() : supabaseApi();
}

export function resetDemo() { localStorage.removeItem(KEY); }
