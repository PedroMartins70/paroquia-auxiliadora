-- =====================================================================
--  Paróquia Nossa Senhora Auxiliadora dos Cristãos — banco de dados
--  Cole TUDO isto no Supabase: menu "SQL Editor" > New query > Run.
--  Pode rodar de novo sem medo: ele não apaga nada que já existe.
-- =====================================================================

-- ---------- Tabelas ----------
create table if not exists public.settings (
  key   text primary key,
  value text not null default ''
);
create table if not exists public.padres (
  id bigint generated always as identity primary key,
  nome text not null check (char_length(nome) between 1 and 120),
  cargo text not null default '' check (char_length(cargo) <= 80),
  foto text not null default '' check (char_length(foto) <= 400),
  bio text not null default '' check (char_length(bio) <= 800),
  ordem int not null default 0
);
create table if not exists public.pastorais (
  id bigint generated always as identity primary key,
  nome text not null check (char_length(nome) between 1 and 120),
  descricao text not null default '' check (char_length(descricao) <= 600),
  logo text not null default '' check (char_length(logo) <= 400),
  ordem int not null default 0
);
create table if not exists public.galeria (
  id bigint generated always as identity primary key,
  foto text not null check (char_length(foto) <= 400),
  descricao text not null default '' check (char_length(descricao) <= 300),
  ordem int not null default 0
);
create table if not exists public.galeria_eventos (
  id bigint generated always as identity primary key,
  foto text not null check (char_length(foto) <= 400),
  titulo text not null default '' check (char_length(titulo) <= 120),
  descricao text not null default '' check (char_length(descricao) <= 600),
  ordem int not null default 0
);
create table if not exists public.avisos (
  id bigint generated always as identity primary key,
  titulo text not null check (char_length(titulo) between 1 and 140),
  texto text not null default '' check (char_length(texto) <= 800),
  ate text not null default '' check (ate = '' or ate ~ '^\d{4}-\d{2}-\d{2}$'),
  ordem int not null default 0
);
create table if not exists public.festas (
  id bigint generated always as identity primary key,
  ano int not null check (ano between 1990 and 2100),
  titulo text not null check (char_length(titulo) between 1 and 160),
  periodo text not null default '' check (char_length(periodo) <= 200),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  ordem int not null default 0
);
create table if not exists public.festa_fotos (
  id bigint generated always as identity primary key,
  festa_id bigint not null references public.festas(id) on delete cascade,
  arquivo text not null check (char_length(arquivo) <= 400),
  legenda text not null default '' check (char_length(legenda) <= 160),
  ordem int not null default 0
);
create table if not exists public.horarios (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('missa','confissao')),
  dia int not null check (dia between 0 and 6),
  hora text not null check (char_length(hora) between 1 and 40),
  obs text not null default '' check (char_length(obs) <= 120),
  ordem int not null default 0
);
create table if not exists public.eventos (
  id bigint generated always as identity primary key,
  mes int not null check (mes between 1 and 12),
  dia int not null check (dia between 1 and 31),
  titulo text not null check (char_length(titulo) between 1 and 160),
  tipo text not null default 'memoria' check (tipo in ('solenidade','festa','memoria','paroquia')),
  descricao text not null default '' check (char_length(descricao) <= 400)
);
-- e-mails de quem pode editar o site (a senha fica no Supabase Auth, não aqui)
create table if not exists public.admins (
  email text primary key check (email = lower(email))
);
-- leituras do dia (preenchida todo dia pela rotina automática)
create table if not exists public.leituras (
  id int primary key default 1 check (id = 1),
  dados jsonb,
  atualizado timestamptz not null default now()
);

-- ---------- Acesso à API (garante o que o site precisa, mesmo que o padrão do Supabase mude) ----------
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon;
revoke all on public.admins from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ---------- Quem é administrador ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Permissões (RLS): todos leem, só admin escreve ----------
do $$
declare t text;
begin
  foreach t in array array['settings','padres','pastorais','galeria','galeria_eventos','avisos',
                           'festas','festa_fotos','horarios','eventos','leituras']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "leitura publica" on public.%I', t);
    execute format('create policy "leitura publica" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
  foreach t in array array['settings','padres','pastorais','galeria','galeria_eventos','avisos',
                           'festas','festa_fotos','horarios','eventos']
  loop
    execute format('drop policy if exists "admin escreve" on public.%I', t);
    execute format('create policy "admin escreve" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

alter table public.admins enable row level security;
drop policy if exists "admin ve admins" on public.admins;
create policy "admin ve admins" on public.admins for select to authenticated using (public.is_admin());
drop policy if exists "admin gerencia admins" on public.admins;
create policy "admin gerencia admins" on public.admins for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- 'leituras' só é escrita pela rotina automática (chave service_role, que ignora o RLS)

-- ---------- Tudo do site numa chamada só ----------
create or replace function public.site_data() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'settings',  (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.settings where key not like '\_%'),
    'padres',    (select coalesce(jsonb_agg(to_jsonb(p) order by p.ordem, p.id), '[]'::jsonb) from public.padres p),
    'pastorais', (select coalesce(jsonb_agg(to_jsonb(p) order by p.ordem, p.id), '[]'::jsonb) from public.pastorais p),
    'galeria',   (select coalesce(jsonb_agg(to_jsonb(g) order by g.ordem, g.id), '[]'::jsonb) from public.galeria g),
    'galeria_eventos', (select coalesce(jsonb_agg(to_jsonb(g) order by g.ordem, g.id), '[]'::jsonb) from public.galeria_eventos g),
    'avisos',    (select coalesce(jsonb_agg(to_jsonb(a) order by a.ordem, a.id desc), '[]'::jsonb)
                    from public.avisos a
                   where a.ate = '' or a.ate >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')),
    'horarios',  (select coalesce(jsonb_agg(to_jsonb(h) order by h.tipo, h.dia, h.ordem, h.hora), '[]'::jsonb) from public.horarios h),
    'eventos',   (select coalesce(jsonb_agg(to_jsonb(e) order by e.mes, e.dia, e.id), '[]'::jsonb) from public.eventos e),
    'festas',    (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('fotos',
                      (select coalesce(jsonb_agg(to_jsonb(x) order by x.ordem, x.id), '[]'::jsonb)
                         from public.festa_fotos x where x.festa_id = f.id))
                    order by f.ano desc, f.ordem, f.id), '[]'::jsonb) from public.festas f)
  );
$$;
grant execute on function public.site_data() to anon, authenticated;

-- ---------- Fotos (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "fotos admin envia" on storage.objects;
create policy "fotos admin envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_admin());
drop policy if exists "fotos admin altera" on storage.objects;
create policy "fotos admin altera" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.is_admin());
drop policy if exists "fotos admin apaga" on storage.objects;
create policy "fotos admin apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.is_admin());

-- ---------- Administradores iniciais ----------
-- (depois crie a SENHA de cada um em Authentication > Users > Add user)
insert into public.admins (email) values
  ('fleclinhu@gmail.com'),
  ('pascomauxiliadoragama@gmail.com')
on conflict do nothing;

-- ---------- Conteúdo inicial (só entra se ainda estiver vazio) ----------

insert into public.settings (key, value) values
  ('nome', 'Paróquia Nossa Senhora Auxiliadora dos Cristãos'),
  ('subtitulo', 'Arquidiocese de Brasília · Gama, DF'),
  ('frase_hero', 'Uma comunidade de fé, oração e serviço desde 2001.'),
  ('foto_hero', 'static/img/igreja-noite.jpg'),
  ('foto_sobre', 'static/img/torre-antiga.jpg'),
  ('imagem_padroeira', 'static/img/auxiliadora.png'),
  ('sobre', 'A Paróquia Nossa Senhora Auxiliadora dos Cristãos nasceu em 2001, no Setor Oeste do Gama, depois de um momento de fé e oração: o então padre Euclides Gonçalves Ferreira, ao passar em frente a um campo de futebol de terra, lançou ali uma medalha de Nossa Senhora Auxiliadora. Era o começo do sonho de uma comunidade trabalhadora e, acima de tudo, de muita fé.

Depois de uma procissão pelas ruas do bairro, a Cruz foi fincada, em 4 de agosto de 2001, no terreno onde seria construída a sede da paróquia, sobre um morro de terra. No dia seguinte, 5 de agosto, foi celebrada a primeira Santa Missa e, em 6 de agosto, rezou-se aos pés da Cruz o primeiro Terço.

Desde então, a comunidade cresceu, construiu seu templo e segue acolhendo famílias, jovens e crianças sob o manto de Maria, Auxiliadora dos Cristãos.'),
  ('galeria_titulo', 'Nossa comunidade em ação'),
  ('galeria_texto', 'Momentos das celebrações, encontros e atividades que vivemos juntos na paróquia.'),
  ('missas_extra', 'Comunidade Santo Expedito: toda 3ª segunda-feira do mês, às 19h30.'),
  ('festas_aviso', 'As festas da paróquia começam no segundo fim de semana de maio, todos os anos. Antes delas, acontece a novena.'),
  ('atividades_titulo', 'Eventos da paróquia'),
  ('atividades_texto', 'Casamentos comunitários, batismos, crismas, primeira eucaristia, MAC, EJC, ECC e outros encontros que vivemos na paróquia.'),
  ('leituras_url', 'https://liturgia.cancaonova.com/pb/'),
  ('dizimo_titulo', 'Dízimo e ofertas'),
  ('dizimo_texto', 'Sua contribuição ajuda a manter a vida da comunidade, as obras da paróquia e a evangelização. Deus abençoe a sua generosidade!'),
  ('pix_chave', ''),
  ('pix_favorecido', ''),
  ('pix_qr', ''),
  ('youtube', 'https://youtube.com/@paroquianossasenhoraauxili5849'),
  ('youtube_titulo', 'Acompanhe a paróquia no YouTube'),
  ('youtube_texto', 'Missas, celebrações e momentos da nossa comunidade em vídeo. Inscreva-se no canal e ative o sininho para não perder nada.'),
  ('youtube_video', ''),
  ('vicariato', 'Vicariato Leste · Setor VII'),
  ('capelas', 'Comunidade Dom Bosco, Comunidade Santo Expedito e Comunidade Nossa Senhora das Graças'),
  ('endereco', 'EQ 26/29, Setor Oeste, Gama, DF — CEP 72.420-265'),
  ('maps_url', 'https://maps.app.goo.gl/vfT8FsQzEjseDUjy9'),
  ('lat', '-16.016383'),
  ('lng', '-48.077131'),
  ('secretaria_fone', '(61) 3484-5757'),
  ('secretaria_horario', 'Terça a sábado, das 8h às 12h e das 14h às 18h'),
  ('secretaria_texto', 'Por este número você fala diretamente com a secretaria da paróquia: tire dúvidas, agende intenções de missa, batizados, casamentos e demais serviços paroquiais.'),
  ('whatsapp', '556134845757'),
  ('whatsapp_msg', 'Olá! Gostaria de falar com a secretaria da Paróquia Nossa Senhora Auxiliadora dos Cristãos.'),
  ('instagram', 'https://www.instagram.com/auxiliadoradoscristaos/'),
  ('facebook', 'https://www.facebook.com/auxiliadoradoscristaos/'),
  ('arq_url', 'https://arqbrasilia.com.br/todas_paroquias/nossa-senhora-auxiliadora-dos-cristaos/'),
  ('arq_texto', 'A Arquidiocese de Brasília mantém uma página oficial da nossa paróquia, com endereço, horários de missa, confissões, contatos e a organização do Vicariato Leste. Visite para conferir as informações e conhecer o restante da Arquidiocese.')
on conflict (key) do nothing;

do $$ begin if not exists (select 1 from public.horarios) then
  insert into public.horarios (tipo, dia, hora, obs, ordem) values
    ('missa', 0, '08:00', '', 0),
    ('missa', 0, '10:00', '', 1),
    ('missa', 0, '19:00', '', 2),
    ('missa', 3, '19:30', '', 3),
    ('missa', 4, '19:30', '', 4),
    ('missa', 5, '19:30', '', 5),
    ('missa', 6, '19:00', '', 6),
    ('confissao', 2, '14h às 18h', '', 7),
    ('confissao', 4, '14h às 18h', '', 8);
end if; end $$;

do $$ begin if not exists (select 1 from public.padres) then
  insert into public.padres (nome, cargo, foto, ordem) values
    ('Pe. José Luiz Fontenele Portela', 'Pároco', '', 0),
    ('Pe. Alexis Ramon Rodrigues Batista', 'Vigário paroquial', '', 1);
end if; end $$;

do $$ begin if not exists (select 1 from public.pastorais) then
  insert into public.pastorais (nome, descricao, ordem) values
    ('Pastoral da Liturgia', 'Prepara e anima as celebrações, cuidando para que a Missa seja vivida com beleza, reverência e participação de todos.', 0),
    ('Pastoral da Catequese', 'Acompanha crianças, jovens e adultos na iniciação à vida cristã, preparando para a Primeira Eucaristia e a Crisma.', 1),
    ('Ministério de Música', 'Serve a liturgia com o canto e os instrumentos, ajudando a assembleia a rezar cantando.', 2),
    ('Pastoral da Criança', 'Acompanha famílias com crianças pequenas, promovendo saúde, nutrição, educação e a vivência da fé desde a primeira infância.', 3),
    ('Pastoral da Juventude', 'Reúne jovens para viver a fé, formar amizades e assumir o protagonismo na missão da Igreja.', 4),
    ('Pastoral do Dízimo', 'Educa para a partilha e a corresponsabilidade, sustentando a evangelização e as obras da paróquia.', 5),
    ('Pastoral da Saúde', 'Visita e reza com enfermos e idosos, levando conforto, escuta e a comunhão àqueles que não podem ir à igreja.', 6),
    ('Pastoral Familiar', 'Acompanha casais e famílias, preparando noivos para o matrimônio e fortalecendo a Igreja doméstica.', 7),
    ('Ministros Extraordinários da Sagrada Comunhão', 'Auxiliam na distribuição da Eucaristia nas missas e levam a comunhão aos enfermos.', 8),
    ('Coroinhas e Acólitos', 'Servem ao altar ao lado do padre, aprendendo a amar a liturgia e a viver o serviço desde cedo.', 9),
    ('Pastoral da Acolhida', 'Recebe com carinho quem chega à igreja, orienta os fiéis e cuida para que todos se sintam em casa.', 10);
end if; end $$;

do $$ begin if not exists (select 1 from public.eventos) then
  insert into public.eventos (mes, dia, titulo, tipo, descricao) values
    (1, 1, 'Santa Maria, Mãe de Deus', 'solenidade', 'Dia Mundial da Paz.'),
    (1, 20, 'São Sebastião', 'memoria', ''),
    (1, 25, 'Conversão de São Paulo', 'festa', ''),
    (1, 31, 'São João Bosco', 'memoria', 'Pai e mestre da juventude; a paróquia tem uma comunidade com seu nome.'),
    (2, 2, 'Apresentação do Senhor', 'festa', 'Dia da Vida Consagrada.'),
    (2, 11, 'Nossa Senhora de Lourdes', 'memoria', 'Dia Mundial do Enfermo.'),
    (3, 19, 'São José, esposo de Maria', 'solenidade', ''),
    (3, 25, 'Anunciação do Senhor', 'solenidade', ''),
    (4, 23, 'São Jorge', 'memoria', ''),
    (4, 29, 'Santa Catarina de Sena', 'festa', 'Padroeira da Itália e da Europa.'),
    (5, 1, 'São José Operário', 'memoria', ''),
    (5, 13, 'Nossa Senhora de Fátima', 'memoria', ''),
    (5, 24, 'Nossa Senhora Auxiliadora', 'paroquia', 'Padroeira da nossa paróquia. Dia da grande festa.'),
    (5, 31, 'Visitação de Nossa Senhora', 'festa', ''),
    (6, 13, 'Santo Antônio', 'memoria', ''),
    (6, 24, 'Natividade de São João Batista', 'solenidade', ''),
    (6, 29, 'São Pedro e São Paulo', 'solenidade', 'Dia do Papa.'),
    (7, 11, 'São Bento', 'memoria', ''),
    (7, 16, 'Nossa Senhora do Carmo', 'memoria', ''),
    (7, 26, 'São Joaquim e Sant''Ana', 'memoria', 'Pais de Nossa Senhora; dia dos avós.'),
    (8, 4, 'Dia do Padre (São João Maria Vianney)', 'memoria', 'Rezemos pelos nossos sacerdotes.'),
    (8, 4, 'Implantação da Cruz da paróquia (2001)', 'paroquia', 'Aniversário do início da comunidade.'),
    (8, 5, 'Primeira Missa da paróquia (2001)', 'paroquia', ''),
    (8, 6, 'Transfiguração do Senhor', 'festa', ''),
    (8, 10, 'São Lourenço', 'festa', ''),
    (8, 15, 'Assunção de Nossa Senhora', 'solenidade', ''),
    (9, 8, 'Natividade de Nossa Senhora', 'festa', ''),
    (9, 14, 'Exaltação da Santa Cruz', 'festa', ''),
    (9, 15, 'Nossa Senhora das Dores', 'memoria', ''),
    (9, 29, 'São Miguel, São Gabriel e São Rafael', 'festa', 'Arcanjos.'),
    (10, 1, 'Santa Teresinha do Menino Jesus', 'memoria', 'Padroeira das missões.'),
    (10, 4, 'São Francisco de Assis', 'memoria', ''),
    (10, 7, 'Nossa Senhora do Rosário', 'memoria', ''),
    (10, 12, 'Nossa Senhora Aparecida', 'solenidade', 'Padroeira do Brasil.'),
    (10, 15, 'Santa Teresa de Ávila', 'memoria', ''),
    (10, 28, 'São Judas Tadeu e São Simão', 'festa', ''),
    (11, 1, 'Todos os Santos', 'solenidade', ''),
    (11, 2, 'Finados — Fiéis Defuntos', 'memoria', 'Dia de rezar pelos que partiram.'),
    (11, 21, 'Apresentação de Nossa Senhora', 'memoria', ''),
    (11, 30, 'Santo André', 'festa', ''),
    (12, 8, 'Imaculada Conceição', 'solenidade', ''),
    (12, 12, 'Nossa Senhora de Guadalupe', 'festa', 'Padroeira da América Latina.'),
    (12, 13, 'Santa Luzia', 'memoria', ''),
    (12, 25, 'Natal do Senhor', 'solenidade', ''),
    (12, 26, 'Santo Estêvão', 'festa', 'Primeiro mártir.'),
    (12, 27, 'São João Evangelista', 'festa', ''),
    (12, 28, 'Santos Inocentes', 'festa', '');
end if; end $$;

do $$ declare fid bigint; begin if not exists (select 1 from public.festas) then
  insert into public.festas (ano, titulo, periodo, descricao) values
    (2026, 'Festa da Padroeira — Nossa Senhora Auxiliadora', 'Novena a partir de 14 de maio · Festa em 15, 16, 17, 22, 23 e 24 de maio', 'Todos os anos, em maio, a comunidade se reúne para louvar a Padroeira. A programação começa com a novena de Nossa Senhora Auxiliadora e segue com as noites de festa, às 19h30. No dia 23 acontecem a carreata e a coroação, e a celebração principal é no dia 24, Dia de Nossa Senhora Auxiliadora.') returning id into fid;
  insert into public.festa_fotos (festa_id, arquivo, legenda) values
    (fid, 'static/img/cartaz-festa-padroeira.jpg', 'Cartaz da Festa da Padroeira');
end if; end $$;
