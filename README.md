# Passaporte Modo Férias 2027 · 60 Minutos Escape Game

Protótipo funcional do passaporte digital de férias: o cliente cria o passaporte pelo celular, a equipe da loja carimba pelo código de 6 caracteres e o cliente desbloqueia recompensas e exporta um card para o Instagram.

- **App do cliente:** `index.html` (mobile first)
- **Área da equipe:** `equipe.html` (pensada para o computador da recepção)
- **Banco:** Supabase, projeto `passaporte-ferias-60` (schema em `supabase/schema.sql`, já aplicado)
- **Modo demonstração:** abra qualquer página com `?demo=1` para testar sem backend (dados ficam no navegador)

## Como funciona

| Etapa | Onde |
| --- | --- |
| Cadastro com o e-mail do site + código de 6 dígitos no e-mail | Cliente |
| Passaporte com as salas das 4 unidades, código do passaporte, anel de progresso | Cliente |
| Carimbo: equipe digita o código, escolhe a sala e confirma | Equipe |
| Carimbo aparece na hora no celular do cliente, com animação | Cliente |
| Fase 3 (bottom + card dos 10 anos) só libera após a pesquisa | Cliente e equipe |
| Entrega de recompensas registrada por unidade e funcionário | Equipe |
| Card para Stories (1080x1920) e Feed (1080x1350) | Cliente |
| Painel com funil, unidades, salas, pesquisa e exportação CSV | Gerente e gestor |
| Aprovação dos nomes do Hall das Férias | Gestor |

Regras garantidas no banco (não dá para burlar pelo app): só funcionário carimba, só salas da própria unidade (gestor carimba em qualquer uma), um carimbo por sala por cliente, até 3 carimbos por dia, período da campanha, pesquisa obrigatória na fase 3, uma entrega por fase.

## Login

E-mail + senha, com a confirmação por e-mail desligada no Supabase (Authentication > Sign In / Providers > Email). Assim nenhum e-mail é enviado no cadastro nem no login, e o limite de e-mails do plano grátis não trava o app. A mesma conta vale para o passaporte e para a área da equipe. "Esqueci minha senha" ainda usa e-mail: para janeiro, configurar um SMTP próprio (Resend ou Brevo) em Authentication > Emails > SMTP Settings.

## Cadastrar a equipe

Pela própria área da equipe: o gestor abre a aba **Equipe**, escolhe o perfil (recepção, gerente ou gestor) e a unidade, e gera um **link de convite**. A pessoa abre o link, entra com o próprio e-mail e o acesso fica liberado. Cada link vale para 1 pessoa, por 14 dias. Na mesma aba dá para desativar quem saiu.

## Antes do lançamento

- Trocar o início da campanha (hoje liberado para testes): `update public.config set inicio = '2027-01-02' where id = 1;`
- Validar os nomes oficiais das salas: `update public.salas set nome = '...' where id = ...;`
- Validar o regulamento e a política de privacidade com o jurídico (texto provisório no app).
- Ativar o GitHub Pages em *Settings > Pages > Deploy from branch > main / root*.

## Estrutura

```
index.html          app do cliente
equipe.html         área da equipe
css/app.css         visual (mobile first)
css/equipe.css      layout da equipe
js/config.js        URL e chave publicável do Supabase
js/api.js           camada de dados (Supabase + modo demo)
js/cliente.js       telas do cliente
js/equipe.js        telas da equipe
js/card.js          gerador do card do Instagram (canvas)
supabase/schema.sql tabelas, segurança e funções
assets/logo.png     logotipo oficial (sem alteração)
```
