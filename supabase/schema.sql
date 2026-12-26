-- =====================================================================
--  YLTA — Schéma Supabase
--  À coller en une fois dans : Supabase > SQL Editor > New query > Run
--  Le script peut être relancé sans risque (il ne supprime aucune donnée).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Administrateurs
--    Seuls les emails présents dans cette table ont accès au dashboard.
--    Aucune règle d'accès public : la table n'est lisible que par la
--    fonction is_admin() ci-dessous.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- Vrai seulement si la personne est connectée avec un compte dont l'email
-- est dans "admins" (vérifié sur le vrai compte, pas sur une donnée envoyée
-- par le navigateur).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
       select 1
       from public.admins a
       join auth.users u on lower(u.email) = lower(a.email)
       where u.id = auth.uid()
     );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Événements (affichés sur la page Actualités)
-- ---------------------------------------------------------------------
create table if not exists public.evenements (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null check (char_length(titre) between 3 and 150),
  type           text not null default 'Événement'
                 check (type in ('Événement','Webinaire','Formation','Atelier','Conférence','Visite d''entreprise','Réseautage')),
  date_evenement date,
  lieu           text check (char_length(lieu) <= 150),
  description    text not null check (char_length(description) between 10 and 5000),
  image_path     text,
  image_url      text,
  lien           text check (lien is null or lien ~* '^https?://'),
  publie         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
alter table public.evenements enable row level security;

-- Galerie photos : liste de { "path": "...", "url": "..." } (ajoutée en v2)
alter table public.evenements
  add column if not exists galerie jsonb not null default '[]'::jsonb;
alter table public.evenements drop constraint if exists evenements_galerie_tableau;
alter table public.evenements
  add constraint evenements_galerie_tableau
  check (jsonb_typeof(galerie) = 'array' and jsonb_array_length(galerie) <= 30);

drop policy if exists "evenements_lecture_publique" on public.evenements;
create policy "evenements_lecture_publique" on public.evenements
  for select to anon, authenticated
  using (publie or public.is_admin());

drop policy if exists "evenements_admin" on public.evenements;
create policy "evenements_admin" on public.evenements
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.evenements to anon, authenticated;
grant insert, update, delete on public.evenements to authenticated;


-- ---------------------------------------------------------------------
-- 3. Demandes d'adhésion
--    Le public peut uniquement CRÉER une demande (pas la relire).
-- ---------------------------------------------------------------------
create table if not exists public.adhesions (
  id           uuid primary key default gen_random_uuid(),
  nom_complet  text not null check (char_length(nom_complet) between 2 and 120),
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  telephone    text not null check (char_length(telephone) between 6 and 30),
  pays         text not null check (char_length(pays) between 2 and 80),
  ville        text not null check (char_length(ville) between 1 and 80),
  statut       text not null check (statut in ('Étudiant','Jeune professionnel')),
  niveau       text not null check (char_length(niveau) between 2 and 60),
  ecole        text not null check (char_length(ecole) between 2 and 150),
  competences  text not null check (char_length(competences) between 2 and 1000),
  motivation   text not null check (char_length(motivation) between 20 and 3000),
  cv_path      text check (cv_path is null or cv_path ~ '^[0-9a-f-]{36}\.pdf$'),
  etat         text not null default 'nouveau'
               check (etat in ('nouveau','entretien','accepte','refuse')),
  notes        text,
  created_at   timestamptz not null default now()
);
alter table public.adhesions enable row level security;

drop policy if exists "adhesions_depot_public" on public.adhesions;
create policy "adhesions_depot_public" on public.adhesions
  for insert to anon, authenticated
  with check (etat = 'nouveau' and notes is null);

drop policy if exists "adhesions_admin" on public.adhesions;
create policy "adhesions_admin" on public.adhesions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant insert on public.adhesions to anon, authenticated;
grant select, update, delete on public.adhesions to authenticated;


-- ---------------------------------------------------------------------
-- 4. Messages du formulaire de contact
-- ---------------------------------------------------------------------
create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  nom        text not null check (char_length(nom) between 2 and 120),
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  sujet      text check (char_length(sujet) <= 60),
  message    text not null check (char_length(message) between 5 and 5000),
  lu         boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;

drop policy if exists "messages_depot_public" on public.messages;
create policy "messages_depot_public" on public.messages
  for insert to anon, authenticated
  with check (lu = false);

drop policy if exists "messages_admin" on public.messages;
create policy "messages_admin" on public.messages
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant insert on public.messages to anon, authenticated;
grant select, update, delete on public.messages to authenticated;


-- ---------------------------------------------------------------------
-- 5. Stockage des fichiers
--    - "evenements" : images publiques des événements (5 Mo max)
--    - "cvs"        : CV des candidats, PRIVÉ (lisible par l'admin seulement)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evenements', 'evenements', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 5242880, array['application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Images d'événements : gérées par l'admin uniquement (lecture publique via URL)
drop policy if exists "evenements_images_admin" on storage.objects;
create policy "evenements_images_admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'evenements' and public.is_admin())
  with check (bucket_id = 'evenements' and public.is_admin());

-- CV : tout le monde peut DÉPOSER, seul l'admin peut lire / supprimer
drop policy if exists "cvs_depot_public" on storage.objects;
create policy "cvs_depot_public" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'cvs');

drop policy if exists "cvs_admin" on storage.objects;
create policy "cvs_admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'cvs' and public.is_admin())
  with check (bucket_id = 'cvs' and public.is_admin());


-- ---------------------------------------------------------------------
-- 5 bis. SÉCURITÉ RENFORCÉE
-- ---------------------------------------------------------------------

-- a) Droits au strict minimum.
--    Supabase donne par défaut TOUS les droits sur les nouvelles tables :
--    on les retire, puis on ne rend que le nécessaire. Le public ne peut
--    remplir que les champs du formulaire : il ne peut choisir ni l'état
--    de la demande, ni les notes, ni la date.
revoke all on public.evenements from anon, authenticated;
grant select on public.evenements to anon, authenticated;
grant insert, update, delete on public.evenements to authenticated;

revoke all on public.adhesions from anon, authenticated;
grant insert (nom_complet, email, telephone, pays, ville, statut, niveau,
              ecole, competences, motivation, cv_path)
  on public.adhesions to anon, authenticated;
grant select, update, delete on public.adhesions to authenticated;

revoke all on public.messages from anon, authenticated;
grant insert (nom, email, sujet, message) on public.messages to anon, authenticated;
grant select, update, delete on public.messages to authenticated;

-- b) Liens et images : uniquement des adresses https://
--    (empêche d'injecter un lien « javascript: » sur le site public).
alter table public.evenements drop constraint if exists evenements_image_https;
alter table public.evenements
  add constraint evenements_image_https
  check (image_url is null or image_url ~* '^https://');

alter table public.evenements drop constraint if exists evenements_galerie_https;
alter table public.evenements
  add constraint evenements_galerie_https
  check (not jsonb_path_exists(galerie, '$[*] ? (!(@.url like_regex "^https://"))'));

-- c) Anti-spam : un robot ne peut pas inonder la base.
--    - Adhésions : 2 demandes max par email et par 24 h, 40 max par heure au total.
--    - Messages  : 5 max par email et par heure, 60 max par heure au total.
--    - CV        : 40 fichiers max par heure, nom imposé (identifiant.pdf).
create or replace function public.limiter_adhesions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.created_at := now();
  new.etat := 'nouveau';
  new.notes := null;
  if (select count(*) from public.adhesions
      where lower(email) = lower(new.email)
        and created_at > now() - interval '24 hours') >= 2 then
    raise exception 'YLTA: Une demande a déjà été envoyée avec cet email. Nous vous recontacterons.';
  end if;
  if (select count(*) from public.adhesions
      where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'YLTA: Trop de demandes en ce moment. Réessayez dans une heure.';
  end if;
  return new;
end;
$$;
revoke all on function public.limiter_adhesions() from public, anon, authenticated;

drop trigger if exists adhesions_anti_spam on public.adhesions;
create trigger adhesions_anti_spam
  before insert on public.adhesions
  for each row execute function public.limiter_adhesions();

create or replace function public.limiter_messages()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.created_at := now();
  new.lu := false;
  if (select count(*) from public.messages
      where lower(email) = lower(new.email)
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'YLTA: Vous avez déjà envoyé plusieurs messages. Réessayez plus tard.';
  end if;
  if (select count(*) from public.messages
      where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'YLTA: Trop de messages en ce moment. Réessayez dans une heure.';
  end if;
  return new;
end;
$$;
revoke all on function public.limiter_messages() from public, anon, authenticated;

drop trigger if exists messages_anti_spam on public.messages;
create trigger messages_anti_spam
  before insert on public.messages
  for each row execute function public.limiter_messages();

create or replace function public.cv_depot_autorise(nom text)
returns boolean
language sql
stable
security definer
set search_path = public, storage
as $$
  select nom ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'
     and (select count(*) from storage.objects
          where bucket_id = 'cvs'
            and created_at > now() - interval '1 hour') < 40;
$$;
revoke all on function public.cv_depot_autorise(text) from public;
grant execute on function public.cv_depot_autorise(text) to anon, authenticated;

drop policy if exists "cvs_depot_public" on storage.objects;
create policy "cvs_depot_public" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'cvs' and public.cv_depot_autorise(name));

-- d) Journal des actions de l'admin (qui a supprimé / modifié quoi, et quand).
--    Lecture seule, même pour l'admin : personne ne peut effacer ses traces
--    depuis le site.
create table if not exists public.journal (
  id         bigint generated always as identity primary key,
  quand      timestamptz not null default now(),
  compte     text,
  action     text not null,
  table_nom  text not null,
  ligne_id   text,
  avant      jsonb
);
alter table public.journal enable row level security;
revoke all on public.journal from anon, authenticated;
grant select on public.journal to authenticated;

drop policy if exists "journal_lecture_admin" on public.journal;
create policy "journal_lecture_admin" on public.journal
  for select to authenticated
  using (public.is_admin());

create or replace function public.journaliser()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.journal (compte, action, table_nom, ligne_id, avant)
  values (
    auth.jwt() ->> 'email',
    tg_op,
    tg_table_name,
    coalesce(old.id::text, new.id::text),
    -- Copie d'une activité supprimée, pour pouvoir la retrouver en cas d'erreur.
    -- Les données personnelles (adhésions, messages) ne sont PAS recopiées :
    -- une demande supprimée l'est vraiment.
    case when tg_op = 'DELETE' and tg_table_name = 'evenements' then to_jsonb(old) else null end
  );
  return coalesce(new, old);
end;
$$;
revoke all on function public.journaliser() from public, anon, authenticated;

drop trigger if exists evenements_journal on public.evenements;
create trigger evenements_journal
  after insert or update or delete on public.evenements
  for each row execute function public.journaliser();

drop trigger if exists adhesions_journal on public.adhesions;
create trigger adhesions_journal
  after update or delete on public.adhesions
  for each row execute function public.journaliser();

drop trigger if exists messages_journal on public.messages;
create trigger messages_journal
  after delete on public.messages
  for each row execute function public.journaliser();


-- ---------------------------------------------------------------------
-- 6. Événements de départ (repris de l'ancienne page, à modifier
--    ensuite dans le dashboard). Insérés une seule fois.
-- ---------------------------------------------------------------------
insert into public.evenements (titre, type, date_evenement, description)
select * from (values
  ('Lancement Officiel de YLTA', 'Événement', null::date,
   'L''association Youth in Logistics & Transport - Africa est officiellement lancée par ses 7 membres fondateurs avec pour ambition de connecter les jeunes du secteur à travers le continent.'),
  ('Ouverture de la chaîne WhatsApp', 'Réseautage', null::date,
   'Rejoignez notre chaîne WhatsApp pour échanger avec d''autres passionnés de logistique et transport, partager des opportunités et rester informés de nos activités.')
) as v(titre, type, date_evenement, description)
where not exists (select 1 from public.evenements);


-- ---------------------------------------------------------------------
-- 7. DERNIÈRE ÉTAPE — à faire après avoir créé le compte admin
--    (Authentication > Users > Add user). Remplacez l'email puis
--    exécutez seulement cette ligne :
--
--    insert into public.admins (email) values ('admin@ylta-africa.org');
-- ---------------------------------------------------------------------
