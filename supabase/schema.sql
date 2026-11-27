-- =====================================================================
-- Passaporte Modo Férias 2027 · 60 Minutos Escape Game
-- Schema completo: tabelas, segurança (RLS), funções e dados iniciais
-- =====================================================================

-- ---------- TABELAS ----------

create table if not exists public.unidades (
  id      text primary key,
  nome    text not null,
  cidade  text not null,
  ordem   int  not null default 0
);

create table if not exists public.salas (
  id            serial primary key,
  unidade_id    text not null references public.unidades(id),
  nome          text not null,
  genero        text,
  classificacao text not null default 'Livre',
  dificuldade   int,
  ordem         int  not null default 0,
  ativa         boolean not null default true
);

create table if not exists public.config (
  id              int primary key default 1 check (id = 1),
  campanha        text not null,
  inicio          date not null,
  fim             date not null,
  limite_resgate  date not null,
  limite_diario   int  not null default 3
);

create table if not exists public.recompensas (
  fase                 int primary key,
  carimbos_necessarios int not null,
  nome                 text not null,
  descricao            text,
  exige_pesquisa       boolean not null default false
);

create table if not exists public.clientes (
  id                 uuid primary key references auth.users(id) on delete cascade,
  email              text not null unique,
  nome               text not null,
  nome_exibicao      text,
  whatsapp           text not null,
  data_nascimento    date not null,
  unidade_preferida  text references public.unidades(id),
  instagram          text,
  foto_url           text,          -- imagem reduzida (data URL), usada no perfil e no card
  codigo             text not null unique,
  aceite_regulamento boolean not null default false,
  autoriza_hall      boolean not null default false,
  optin_whatsapp     boolean not null default false,
  hall_aprovado      boolean not null default false,
  criado_em          timestamptz not null default now()
);

create table if not exists public.funcionarios (
  email      text primary key,
  nome       text not null,
  perfil     text not null check (perfil in ('equipe','gerente','gestor')),
  unidade_id text references public.unidades(id),
  ativo      boolean not null default true
);

create table if not exists public.carimbos (
  id                  bigserial primary key,
  cliente_id          uuid not null references public.clientes(id) on delete cascade,
  sala_id             int  not null references public.salas(id),
  unidade_id          text not null references public.unidades(id),
  funcionario_email   text not null,
  tempo_time          text,
  criado_em           timestamptz not null default now(),
  cancelado           boolean not null default false,
  motivo_cancelamento text
);
create unique index if not exists carimbos_unico_por_sala
  on public.carimbos (cliente_id, sala_id) where not cancelado;
create index if not exists carimbos_cliente on public.carimbos (cliente_id);

create table if not exists public.resgates (
  id                bigserial primary key,
  cliente_id        uuid not null references public.clientes(id) on delete cascade,
  fase              int  not null references public.recompensas(fase),
  unidade_id        text references public.unidades(id),
  funcionario_email text not null,
  criado_em         timestamptz not null default now(),
  unique (cliente_id, fase)
);

create table if not exists public.respostas_pesquisa (
  cliente_id       uuid primary key references public.clientes(id) on delete cascade,
  nota             int  not null check (nota between 0 and 10),
  curtiu           text[] not null default '{}',
  voltaria         text not null,
  recomendaria     text not null,
  apresentou_prime text not null,
  melhorar         text,
  criado_em        timestamptz not null default now()
);

-- ---------- SEGURANÇA ----------

alter table public.unidades           enable row level security;
alter table public.salas              enable row level security;
alter table public.config             enable row level security;
alter table public.recompensas        enable row level security;
alter table public.clientes           enable row level security;
alter table public.funcionarios       enable row level security;
alter table public.carimbos           enable row level security;
alter table public.resgates           enable row level security;
alter table public.respostas_pesquisa enable row level security;

-- leitura pública do catálogo
create policy "catalogo unidades" on public.unidades    for select to anon, authenticated using (true);
create policy "catalogo salas"    on public.salas       for select to anon, authenticated using (true);
create policy "catalogo config"   on public.config      for select to anon, authenticated using (true);
create policy "catalogo fases"    on public.recompensas for select to anon, authenticated using (true);

-- cliente vê e edita só o próprio passaporte
create policy "cliente le o proprio"      on public.clientes for select to authenticated using (id = auth.uid());
create policy "cliente edita o proprio"   on public.clientes for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "cliente le seus carimbos"  on public.carimbos for select to authenticated using (cliente_id = auth.uid());
create policy "cliente le seus resgates"  on public.resgates for select to authenticated using (cliente_id = auth.uid());
create policy "cliente le sua pesquisa"   on public.respostas_pesquisa for select to authenticated using (cliente_id = auth.uid());
create policy "funcionario le o proprio"  on public.funcionarios for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

-- o cliente só pode alterar os campos do perfil (nunca código, carimbos etc.)
revoke insert, update, delete on public.clientes from anon, authenticated;
grant update (nome_exibicao, instagram, foto_url, unidade_preferida) on public.clientes to authenticated;
revoke insert, update, delete on public.carimbos, public.resgates, public.respostas_pesquisa,
  public.funcionarios, public.unidades, public.salas, public.config, public.recompensas from anon, authenticated;

-- projetos novos do Supabase não liberam leitura por padrão
grant usage on schema public to anon, authenticated;
grant select on public.unidades, public.salas, public.config, public.recompensas to anon, authenticated;
grant select on public.clientes, public.carimbos, public.resgates, public.respostas_pesquisa, public.funcionarios to authenticated;

-- carimbo em tempo real no celular do cliente
alter publication supabase_realtime add table public.carimbos;

-- ---------- FUNÇÕES AUXILIARES ----------

create or replace function public.func_atual()
returns public.funcionarios language sql stable security definer set search_path = public as $$
  select * from public.funcionarios
  where lower(email) = lower(auth.jwt() ->> 'email') and ativo
  limit 1
$$;

create or replace function public.hoje_br()
returns date language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function public.gerar_codigo()
returns text language plpgsql volatile set search_path = public as $$
declare
  chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- sem 0, O, 1, I, L
  c text;
  i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.clientes where codigo = c);
  end loop;
  return c;
end $$;

create or replace function public.total_carimbos(p_cliente uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.carimbos where cliente_id = p_cliente and not cancelado
$$;

-- ---------- FUNÇÕES DO CLIENTE ----------

create or replace function public.criar_passaporte(
  p_nome text, p_whatsapp text, p_nascimento date, p_unidade text,
  p_aceite boolean, p_autoriza_hall boolean, p_optin boolean
) returns public.clientes
language plpgsql security definer set search_path = public as $$
declare
  v public.clientes;
begin
  if auth.uid() is null then raise exception 'Faça login para criar o passaporte'; end if;
  select * into v from public.clientes where id = auth.uid();
  if found then return v; end if;
  if not coalesce(p_aceite, false) then raise exception 'É preciso aceitar o regulamento'; end if;
  if length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Informe seu nome completo'; end if;

  insert into public.clientes (id, email, nome, nome_exibicao, whatsapp, data_nascimento,
    unidade_preferida, codigo, aceite_regulamento, autoriza_hall, optin_whatsapp)
  values (auth.uid(), lower(auth.jwt() ->> 'email'), trim(p_nome), split_part(trim(p_nome), ' ', 1),
    trim(p_whatsapp), p_nascimento, nullif(p_unidade, ''), public.gerar_codigo(),
    true, coalesce(p_autoriza_hall, false), coalesce(p_optin, false))
  returning * into v;
  return v;
end $$;

create or replace function public.responder_pesquisa(
  p_nota int, p_curtiu text[], p_voltaria text, p_recomendaria text, p_prime text, p_melhorar text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  if not exists (select 1 from public.clientes where id = auth.uid()) then raise exception 'Passaporte não encontrado'; end if;
  insert into public.respostas_pesquisa (cliente_id, nota, curtiu, voltaria, recomendaria, apresentou_prime, melhorar)
  values (auth.uid(), p_nota, coalesce(p_curtiu, '{}'), p_voltaria, p_recomendaria, p_prime, nullif(trim(p_melhorar), ''))
  on conflict (cliente_id) do nothing;
end $$;

-- Hall das Férias (público): só quem completou, autorizou e foi aprovado
create or replace function public.hall_ferias()
returns table (nome text, unidades text, completou_em timestamptz)
language sql stable security definer set search_path = public as $$
  with t as (
    select c.id, c.nome, count(k.id) as n, max(k.criado_em) as ultimo,
           string_agg(distinct u.nome, ' · ') as unidades
    from public.clientes c
    join public.carimbos k on k.cliente_id = c.id and not k.cancelado
    join public.unidades u on u.id = k.unidade_id
    where c.autoriza_hall and c.hall_aprovado
    group by c.id, c.nome
  )
  select split_part(t.nome, ' ', 1) ||
         case when position(' ' in t.nome) > 0
              then ' ' || left(regexp_replace(t.nome, '^.* ', ''), 1) || '.' else '' end,
         t.unidades, t.ultimo
  from t where t.n >= (select carimbos_necessarios from public.recompensas where fase = 4)
  order by t.ultimo desc
$$;

-- ---------- FUNÇÕES DA EQUIPE ----------

create or replace function public.buscar_clientes(p_termo text)
returns table (id uuid, nome text, nome_exibicao text, codigo text, foto_url text, menor boolean, total int)
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios := public.func_atual();
begin
  if f.email is null then raise exception 'Acesso restrito à equipe'; end if;
  return query
    select c.id, c.nome, c.nome_exibicao, c.codigo, c.foto_url,
           (c.data_nascimento > (current_date - interval '18 years')) as menor,
           public.total_carimbos(c.id)
    from public.clientes c
    where c.codigo = upper(trim(p_termo))
       or (length(trim(p_termo)) >= 3 and (c.nome ilike '%' || trim(p_termo) || '%' or c.email ilike '%' || trim(p_termo) || '%'))
    order by (c.codigo = upper(trim(p_termo))) desc, c.nome
    limit 10;
end $$;

create or replace function public.passaporte_staff(p_cliente uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios := public.func_atual();
begin
  if f.email is null then raise exception 'Acesso restrito à equipe'; end if;
  return json_build_object(
    'total', public.total_carimbos(p_cliente),
    'pesquisa', exists (select 1 from public.respostas_pesquisa where cliente_id = p_cliente),
    'carimbos', coalesce((select json_agg(json_build_object(
        'id', k.id, 'sala_id', k.sala_id, 'sala', s.nome, 'unidade_id', k.unidade_id, 'unidade', u.nome,
        'tempo', k.tempo_time, 'criado_em', k.criado_em, 'por', k.funcionario_email) order by k.criado_em)
      from public.carimbos k join public.salas s on s.id = k.sala_id join public.unidades u on u.id = k.unidade_id
      where k.cliente_id = p_cliente and not k.cancelado), '[]'::json),
    'resgates', coalesce((select json_agg(json_build_object('fase', r.fase, 'unidade_id', r.unidade_id, 'criado_em', r.criado_em))
      from public.resgates r where r.cliente_id = p_cliente), '[]'::json)
  );
end $$;

create or replace function public.carimbar(p_codigo text, p_sala_id int, p_tempo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  f   public.funcionarios := public.func_atual();
  cfg public.config;
  cli public.clientes;
  s   public.salas;
  n_hoje int;
  total int;
begin
  if f.email is null then raise exception 'Acesso restrito à equipe'; end if;
  select * into cfg from public.config where id = 1;
  if public.hoje_br() not between cfg.inicio and cfg.fim then
    raise exception 'Fora do período da campanha (% a %)', to_char(cfg.inicio, 'DD/MM'), to_char(cfg.fim, 'DD/MM');
  end if;
  select * into cli from public.clientes where codigo = upper(trim(p_codigo));
  if not found then raise exception 'Código não encontrado'; end if;
  select * into s from public.salas where id = p_sala_id and ativa;
  if not found then raise exception 'Sala inválida'; end if;
  if f.perfil <> 'gestor' and s.unidade_id is distinct from f.unidade_id then
    raise exception 'Você só pode carimbar salas da sua unidade';
  end if;
  if exists (select 1 from public.carimbos where cliente_id = cli.id and sala_id = s.id and not cancelado) then
    raise exception 'Esta sala já foi carimbada para este cliente';
  end if;
  select count(*) into n_hoje from public.carimbos
   where cliente_id = cli.id and not cancelado and (criado_em at time zone 'America/Sao_Paulo')::date = public.hoje_br();
  if n_hoje >= cfg.limite_diario then
    raise exception 'Limite de % carimbos por dia atingido', cfg.limite_diario;
  end if;

  insert into public.carimbos (cliente_id, sala_id, unidade_id, funcionario_email, tempo_time)
  values (cli.id, s.id, s.unidade_id, f.email, nullif(trim(p_tempo), ''));

  total := public.total_carimbos(cli.id);
  return json_build_object('cliente_id', cli.id, 'cliente', cli.nome_exibicao, 'sala', s.nome, 'total', total);
end $$;

create or replace function public.entregar_recompensa(p_cliente uuid, p_fase int, p_unidade text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  f   public.funcionarios := public.func_atual();
  cfg public.config;
  r   public.recompensas;
  v_unidade text;
begin
  if f.email is null then raise exception 'Acesso restrito à equipe'; end if;
  select * into cfg from public.config where id = 1;
  if public.hoje_br() > cfg.limite_resgate then raise exception 'Prazo de resgate encerrado'; end if;
  select * into r from public.recompensas where fase = p_fase;
  if not found then raise exception 'Fase inválida'; end if;
  if public.total_carimbos(p_cliente) < r.carimbos_necessarios then raise exception 'Carimbos insuficientes para esta fase'; end if;
  if r.exige_pesquisa and not exists (select 1 from public.respostas_pesquisa where cliente_id = p_cliente) then
    raise exception 'Pesquisa pendente: o cliente precisa responder no app';
  end if;
  v_unidade := coalesce(nullif(p_unidade, ''), f.unidade_id);
  if v_unidade is null then raise exception 'Informe a unidade da entrega'; end if;
  insert into public.resgates (cliente_id, fase, unidade_id, funcionario_email)
  values (p_cliente, p_fase, v_unidade, f.email);
exception when unique_violation then
  raise exception 'Esta recompensa já foi entregue';
end $$;

create or replace function public.cancelar_carimbo(p_id bigint, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  f public.funcionarios := public.func_atual();
  k public.carimbos;
begin
  if f.email is null or f.perfil not in ('gerente', 'gestor') then raise exception 'Só gerentes podem desfazer carimbos'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'Informe o motivo'; end if;
  select * into k from public.carimbos where id = p_id and not cancelado;
  if not found then raise exception 'Carimbo não encontrado'; end if;
  if f.perfil = 'gerente' and k.unidade_id is distinct from f.unidade_id then raise exception 'Carimbo de outra unidade'; end if;
  update public.carimbos set cancelado = true, motivo_cancelamento = trim(p_motivo) || ' (' || f.email || ')' where id = p_id;
end $$;

-- ---------- PAINEL (gerente e gestor) ----------

create or replace function public.painel_dados(p_unidade text default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  f public.funcionarios := public.func_atual();
  u text;
begin
  if f.email is null or f.perfil not in ('gerente', 'gestor') then raise exception 'Acesso restrito a gerentes'; end if;
  u := case when f.perfil = 'gerente' then f.unidade_id else nullif(p_unidade, '') end;
  return (
    with k as (select * from public.carimbos where not cancelado and (u is null or unidade_id = u)),
    por_cliente as (select cliente_id, count(*) n from public.carimbos where not cancelado group by cliente_id),
    clientes_u as (select c.* from public.clientes c where u is null
                   or exists (select 1 from k where k.cliente_id = c.id) or c.unidade_preferida = u)
    select json_build_object(
      'passaportes', (select count(*) from clientes_u),
      'carimbos', (select count(*) from k),
      'multiunidade', (select count(*) from (select cliente_id from public.carimbos where not cancelado
                        group by cliente_id having count(distinct unidade_id) > 1) x),
      'funil', json_build_array(
        (select count(*) from por_cliente p join clientes_u c on c.id = p.cliente_id where p.n >= 1),
        (select count(*) from por_cliente p join clientes_u c on c.id = p.cliente_id where p.n >= 2),
        (select count(*) from por_cliente p join clientes_u c on c.id = p.cliente_id where p.n >= 3),
        (select count(*) from por_cliente p join clientes_u c on c.id = p.cliente_id where p.n >= 4)),
      'por_unidade', coalesce((select json_agg(x order by x.ordem) from (
          select un.id, un.nome, un.ordem, (select count(*) from k where k.unidade_id = un.id) carimbos,
                 (select count(*) from public.resgates r where r.unidade_id = un.id and r.fase = 3) bottons,
                 (select count(*) from public.resgates r where r.unidade_id = un.id and r.fase = 4) cards_ferias,
                 (select count(*) from public.resgates r where r.unidade_id = un.id and r.fase = 1) adesivos
          from public.unidades un where u is null or un.id = u) x), '[]'::json),
      'por_sala', coalesce((select json_agg(x) from (
          select s.nome || ' · ' || un.nome as sala, count(k.id) n
          from public.salas s join public.unidades un on un.id = s.unidade_id
          left join k on k.sala_id = s.id
          where u is null or s.unidade_id = u
          group by s.id, s.nome, un.nome order by count(k.id) desc, s.nome limit 12) x), '[]'::json),
      'pesquisa', (select json_build_object(
          'respostas', count(*), 'nota_media', round(avg(nota)::numeric, 1),
          'prime_sim', count(*) filter (where apresentou_prime = 'Sim'),
          'voltaria_sim', count(*) filter (where voltaria = 'Sim'))
        from public.respostas_pesquisa rp join clientes_u c on c.id = rp.cliente_id),
      'alertas', coalesce((select json_agg(x) from (
          select c.nome, c.whatsapp, rp.nota, rp.voltaria, rp.recomendaria, rp.melhorar, rp.criado_em
          from public.respostas_pesquisa rp join clientes_u c on c.id = rp.cliente_id
          where rp.nota <= 6 or rp.voltaria = 'Não' or rp.recomendaria = 'Não'
          order by rp.criado_em desc limit 30) x), '[]'::json)
    )
  );
end $$;

create or replace function public.clientes_export()
returns table (nome text, email text, whatsapp text, nascimento date, unidade_preferida text, codigo text,
               carimbos int, salas text, fase_max_resgatada int, pesquisa_nota int, optin_whatsapp boolean,
               autoriza_hall boolean, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios := public.func_atual();
begin
  if f.email is null or f.perfil <> 'gestor' then raise exception 'Acesso restrito ao gestor'; end if;
  return query
    select c.nome, c.email, c.whatsapp, c.data_nascimento, c.unidade_preferida, c.codigo,
           public.total_carimbos(c.id),
           (select string_agg(s.nome || ' (' || un.nome || ')', '; ' order by k.criado_em)
              from public.carimbos k join public.salas s on s.id = k.sala_id join public.unidades un on un.id = k.unidade_id
              where k.cliente_id = c.id and not k.cancelado),
           (select max(r.fase) from public.resgates r where r.cliente_id = c.id),
           (select rp.nota from public.respostas_pesquisa rp where rp.cliente_id = c.id),
           c.optin_whatsapp, c.autoriza_hall, c.criado_em
    from public.clientes c order by c.criado_em desc;
end $$;

create or replace function public.hall_gestao()
returns table (id uuid, nome text, unidades text, aprovado boolean, menor boolean)
language plpgsql stable security definer set search_path = public as $$
declare f public.funcionarios := public.func_atual();
begin
  if f.email is null or f.perfil <> 'gestor' then raise exception 'Acesso restrito ao gestor'; end if;
  return query
    select c.id, c.nome,
           (select string_agg(distinct un.nome, ' · ') from public.carimbos k join public.unidades un on un.id = k.unidade_id
             where k.cliente_id = c.id and not k.cancelado),
           c.hall_aprovado, (c.data_nascimento > (current_date - interval '18 years'))
    from public.clientes c
    where c.autoriza_hall and public.total_carimbos(c.id) >= (select carimbos_necessarios from public.recompensas where fase = 4)
    order by c.hall_aprovado, c.nome;
end $$;

create or replace function public.aprovar_hall(p_cliente uuid, p_aprovado boolean)
returns void language plpgsql security definer set search_path = public as $$
declare f public.funcionarios := public.func_atual();
begin
  if f.email is null or f.perfil <> 'gestor' then raise exception 'Acesso restrito ao gestor'; end if;
  update public.clientes set hall_aprovado = p_aprovado where id = p_cliente;
end $$;

-- permissões das funções
revoke execute on all functions in schema public from public, anon;
grant execute on function public.hall_ferias() to anon, authenticated;
grant execute on function public.func_atual(), public.criar_passaporte(text, text, date, text, boolean, boolean, boolean),
  public.responder_pesquisa(int, text[], text, text, text, text), public.buscar_clientes(text),
  public.passaporte_staff(uuid), public.carimbar(text, int, text), public.entregar_recompensa(uuid, int, text),
  public.cancelar_carimbo(bigint, text), public.painel_dados(text), public.clientes_export(),
  public.hall_gestao(), public.aprovar_hall(uuid, boolean), public.hoje_br()
  to authenticated;

-- ---------- DADOS INICIAIS ----------

insert into public.unidades (id, nome, cidade, ordem) values
  ('pier21',      'Pier 21',             'Brasília',       1),
  ('park',        'Park Shopping',       'Brasília',       2),
  ('santaursula', 'Santa Úrsula',        'Ribeirão Preto', 3),
  ('taguatinga',  'Taguatinga Shopping', 'Brasília',       4)
on conflict (id) do nothing;

-- nomes de trabalho: validar os nomes oficiais antes do lançamento
insert into public.salas (unidade_id, nome, genero, classificacao, dificuldade, ordem) values
  ('pier21', 'Hora Zero',                   'Investigação',      'Livre', 3, 1),
  ('pier21', 'A Casa do Will',              'Suspense leve',     'Livre', 3, 2),
  ('pier21', 'Mundo Invertido',             'Suspense',          'Livre', 4, 3),
  ('pier21', 'Antártida',                   'Ficção científica', 'Livre', 4, 4),
  ('pier21', 'Chronnos',                    'Ficção científica', 'Livre', 4, 5),
  ('pier21', 'Santo Graal',                 'Aventura',          'Livre', 3, 6),
  ('pier21', 'O Esfolador: A Cabana',       'Terror',            '12+',   5, 7),
  ('park', 'Resgate na Base Imperial',      'Ficção científica', 'Livre', 3, 1),
  ('park', 'Sala Comunal da Grifinória',    'Suspense leve',     'Livre', 3, 2),
  ('park', 'O Condado',                     'Aventura',          'Livre', 4, 3),
  ('park', 'Grand Line',                    'Aventura',          'Livre', 3, 4),
  ('park', 'Pizzaria dos Animatronics',     'Suspense',          '12+',   4, 5),
  ('park', 'Ala J',                         'Zumbi',             '12+',   4, 6),
  ('park', 'O Esfolador: Capítulo Final',   'Terror',            '12+',   5, 7),
  ('santaursula', 'O Condado',              'Aventura',          'Livre', 4, 1),
  ('santaursula', 'Pizzaria dos Animatronics', 'Suspense',       '12+',   4, 2),
  ('santaursula', 'Grand Line',             'Aventura',          'Livre', 3, 3),
  ('santaursula', 'Santo Graal',            'Aventura',          'Livre', 3, 4),
  ('santaursula', 'O Esfolador: A Cabana',  'Terror',            '12+',   5, 5),
  ('santaursula', 'Hora Zero',              'Investigação',      'Livre', 3, 6),
  ('taguatinga', 'O Quarto do Andy',        'Aventura leve',     'Livre', 3, 1),
  ('taguatinga', 'Museu dos Mistérios',     'Investigação leve', 'Livre', 3, 2);

insert into public.recompensas (fase, carimbos_necessarios, nome, descricao, exige_pesquisa) values
  (1, 1, 'Adesivo Modo Férias',              'Retire na recepção de qualquer unidade.', false),
  (2, 2, 'Foto do time no Instagram',        'Seu time no destaque Passaportes de Férias.', false),
  (3, 3, 'Bottom + card dos 10 anos',        'Itens exclusivos dos 10 anos do 60. Responda a pesquisa para liberar.', true),
  (4, 4, 'Card Férias 2027 + Hall das Férias','Card de edição limitada e seu nome no Hall das Férias.', false)
on conflict (fase) do nothing;

-- PROTÓTIPO: início liberado desde já para testes. Antes do lançamento, trocar inicio para 2027-01-02.
insert into public.config (id, campanha, inicio, fim, limite_resgate, limite_diario) values
  (1, 'Passaporte Modo Férias 2027', '2026-11-27', '2027-01-31', '2027-02-07', 3)
on conflict (id) do nothing;

-- ---------- CONVITES DA EQUIPE ----------
-- (aplicado na migração passaporte_convites_equipe: tabela convites e funções
--  criar_convite, aceitar_convite, listar_equipe, alterar_funcionario, cancelar_convite)
