# Site da Paróquia — versão online gratuita (Supabase + GitHub Pages)

Nesta versão o site **não depende do seu computador**: ele fica na internet 24 horas.

| Peça | Para quê | Custo |
|---|---|---|
| **GitHub Pages** | guarda e mostra o site (as páginas) | grátis |
| **Supabase** | banco de dados, fotos e login do administrador | grátis |
| **GitHub Actions** | rotina automática diária (leituras do dia + impede a pausa de 7 dias) | grátis |

> Importante: este pacote foi testado com um simulador do Supabase e com um Postgres local, mas **não** contra um projeto Supabase real (não tenho acesso a um daqui). Se algum passo do painel estiver com nome diferente do descrito, me mande um print que eu ajusto.

---

## Passo 1 — Criar o projeto no Supabase
1. Entre em <https://supabase.com>, crie a conta (pode ser com o Google) e clique em **New project**.
2. Nome: `paroquia`. Crie uma **senha do banco** e guarde-a. Região: **South America (São Paulo)**. Plano **Free**.
3. Espere uns 2 minutos até o projeto ficar pronto.

## Passo 2 — Criar as tabelas
1. Menu **SQL Editor** → **New query**.
2. Abra o arquivo `supabase/schema.sql`, copie **tudo**, cole e clique em **Run**.
3. Deve aparecer *Success*. Pode rodar de novo sem medo, ele não apaga nada.

## Passo 3 — Criar os logins dos administradores
1. Menu **Authentication → Sign In / Providers** (ou *Providers*): **desligue "Allow new users to sign up"** (ninguém de fora pode criar conta). Salve.
2. Menu **Authentication → Users → Add user → Create new user**: coloque o e-mail e uma senha (mín. 10 caracteres), marque **Auto Confirm User**. Faça isso para `fleclinhu@gmail.com` e `pascomauxiliadoragama@gmail.com`.
3. Os dois e-mails já foram colocados na lista de administradores pelo `schema.sql`. Para **outro** administrador no futuro: crie o login (acima) **e** adicione o e-mail na aba *Administradores* do painel do site.

## Passo 4 — Pegar as chaves
Em **Project Settings → API** (ou *API Keys*):
- **Project URL** → vai no `config.js`.
- **Publishable key** (`sb_publishable_…`; no painel antigo chama-se *anon public*) → vai no `config.js`. É pública, pode ficar no site.
- **Secret key** (`sb_secret_…`; no antigo *service_role*) → **SEGREDO**. Só vai no GitHub (passo 7) e no script do passo 5. **Nunca** coloque no `config.js` nem em arquivo do site.

Edite o `config.js` com a Project URL e a Publishable key.

## Passo 5 — Levar os dados que já estão no seu computador
Na pasta deste projeto, abra o terminal do VS Code e rode (ajuste os caminhos da sua pasta antiga):

```
py scripts\migrar.py --banco "C:\Users\pedri\Downloads\paroquia\data\paroquia.db" --fotos "C:\Users\pedri\Downloads\paroquia\data\uploads"
```
Ele pergunta o endereço (Project URL) e a chave **secreta** (a digitação fica escondida), pede para você digitar `SIM`, envia as fotos e os cadastros. Para só simular, acrescente `--teste`. Se rodar duas vezes, ele refaz tudo (não duplica).

## Passo 6 — Publicar no GitHub Pages
1. Crie conta em <https://github.com> e um repositório **público** (ex.: `paroquia`).
2. Envie todos os arquivos desta pasta (botão **Add file → Upload files**, arraste tudo). Os arquivos que começam com ponto (`.github`, `.nojekyll`, `.gitignore`) precisam ir também; se o Windows não deixar arrastar `.github`, use **Add file → Create new file**, digite `.github/workflows/diario.yml` no nome e cole o conteúdo (idem `backup.yml`).
3. **Settings → Pages → Build and deployment**: *Deploy from a branch*, branch `main`, pasta `/ (root)` → Save.
4. Em alguns minutos o site aparece em `https://SEU-USUARIO.github.io/paroquia/`.

## Passo 7 — Rotina automática (leituras + anti-pausa)
1. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Crie dois:
   - `SUPABASE_URL` = a Project URL
   - `SUPABASE_SERVICE_KEY` = a chave **secret**
2. Aba **Actions → Rotina diária → Run workflow** para testar. Deve ficar verde, e o site passa a mostrar as leituras do dia.
3. Daí em diante roda sozinha todo dia (00h20 e 06h20 de Brasília). Ela consulta o banco, o que conta como atividade e **impede a pausa por 7 dias**. A aba Actions também gera uma **cópia semanal** dos dados (guardada 90 dias).

**Segunda camada (recomendado, 5 minutos):** o GitHub desliga rotinas de repositórios parados por 60 dias (a rotina já faz um "toque" mensal para evitar isso, mas vale ter reserva). Crie conta grátis em <https://cron-job.org> e um job diário:
- URL: `https://SEU-PROJETO.supabase.co/rest/v1/settings?select=key&limit=1`
- Cabeçalho: `apikey` = sua **publishable key**.

Além disso, cada visita ao site já conta como atividade. Se mesmo assim o projeto pausar, no painel do Supabase há o botão **Restore** (os dados ficam guardados).

## Passo 8 — Informar o endereço do site
Com o endereço final em mãos (ex.: `https://usuario.github.io/paroquia`, sem barra no fim):
1. `config.js` → `SITE_URL`.
2. `404.html` → variável `u` (perto do fim).
3. `robots.txt` e `sitemap.xml` → troque `COLOQUE-AQUI-O-ENDERECO-DO-SITE`.
4. Supabase → **Authentication → URL Configuration**: *Site URL* = o endereço do site; em *Redirect URLs* adicione `https://…/admin.html` (necessário para o "Esqueci minha senha").
5. Google: <https://search.google.com/search-console> → adicionar o site → enviar `sitemap.xml`.

## Usando o painel
Acesse `…/admin.html`. Entre com e-mail e senha. A sessão fica salva no navegador (não precisa digitar sempre; use **Sair** em computador compartilhado).

- **Esqueci a senha**: o link vai por e-mail. O e-mail padrão do Supabase **só entrega para integrantes da sua equipe no Supabase** e tem limite baixo. Se não chegar, apague o usuário em *Authentication → Users* e crie de novo com a senha nova (a lista de administradores do site não é afetada).
- **Cópia de segurança**: aba *Cópia de segurança* baixa um arquivo com todos os dados (fotos ficam no Supabase).
- Fotos grandes são reduzidas automaticamente antes do envio (limite de 5 MB por foto).

## O que mudou em relação à versão que rodava no seu PC
- **Acabou o código de 6 dígitos por e-mail no login.** O login agora é e-mail + senha (do Supabase). O código por e-mail exige configurar um servidor de e-mail próprio (SMTP, ex.: Gmail com senha de app) e editar o modelo de e-mail; se quiser, depois eu configuro com você. Use senhas longas e diferentes.
- Não há mais "dispositivo confiável", backup .zip nem restauração: a cópia agora é um arquivo JSON, e o Supabase guarda o banco.
- Quem edita o site precisa estar na lista de administradores **e** ter login criado no Supabase.

## Testar no seu computador (opcional)
Na pasta do projeto: `py -m http.server 8000` e abra <http://localhost:8000>. Usa o Supabase real, então precisa do `config.js` preenchido.

## Domínio próprio (opcional)
Um `.com.br` custa cerca de R$ 40/ano. Se um dia quiser, GitHub Pages aceita (Settings → Pages → Custom domain). O endereço gratuito `github.io` funciona normalmente, inclusive no Google.
