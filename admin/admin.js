/* ========================================
   YLTA — Dashboard administrateur
   ======================================== */

const db = window.yltaDb;
const esc = window.yltaEsc;
const fmtDate = window.yltaFormatDate;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ETATS = {
  nouveau:   { label: 'Nouvelle',  cls: 'st-new' },
  entretien: { label: 'Entretien', cls: 'st-interview' },
  accepte:   { label: 'Acceptée',  cls: 'st-ok' },
  refuse:    { label: 'Refusée',   cls: 'st-ko' }
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX = 5 * 1024 * 1024;          // taille max stockée (après compression)
const IMAGE_SOURCE_MAX = 25 * 1024 * 1024;  // taille max d'une photo choisie (avant compression)

const state = {
  events: [],
  adhesions: [],
  messages: [],
  filter: { etat: '', pays: '', q: '' },
  eventFilter: { scope: '', type: '' },
  editingEvent: null,     // événement en cours de modification (null = création)
  eventImage: { file: null, remove: false },
  gallery: [],            // photos de la galerie : { path, url } existantes ou { file, preview } nouvelles
  galleryRemoved: [],     // chemins à effacer du stockage après enregistrement
  currentAdhesion: null
};

/* ---------- Utilitaires ---------- */
function toast(text, type = 'ok') {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'toast show ' + type;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 3200);
}

function dateHeure(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function pastille(etat) {
  const e = ETATS[etat] || ETATS.nouveau;
  return `<span class="status ${e.cls}">${e.label}</span>`;
}

function busy(button, on, text) {
  if (on) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.textContent = text || 'Patientez…';
  } else {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}

/* =========================================================
   CONNEXION
   ========================================================= */
/* Sécurité de la connexion :
   mot de passe ;
   blocage après 5 essais ratés ; déconnexion après 30 min sans activité ;
   la session est oubliée à la fermeture de l'onglet (voir js/db.js). */
const INACTIVITE_MAX = 30 * 60 * 1000;
const ESSAIS_MAX = 5;
const DUREE_BLOCAGE = 5 * 60 * 1000;
const CLE_ESSAIS = 'ylta-essais-connexion';

let rechargerALaSortie = true;

async function init() {
  if (!db) {
    $('#configScreen').hidden = false;
    return;
  }

  db.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && rechargerALaSortie) location.reload();
  });

  const { data: { session } } = await db.auth.getSession();
  if (session) await entrer();
  else $('#loginScreen').hidden = false;
}

async function verifierAdmin() {
  const { data, error } = await db.rpc('is_admin');
  if (error) console.error(error);
  return data === true;
}

/* ---------- Blocage après trop d'essais ---------- */
function lireEssais() {
  try { return JSON.parse(localStorage.getItem(CLE_ESSAIS)) || { n: 0, jusqua: 0 }; }
  catch { return { n: 0, jusqua: 0 }; }
}
function minutesDeBlocage() {
  const e = lireEssais();
  return e.jusqua > Date.now() ? Math.ceil((e.jusqua - Date.now()) / 60000) : 0;
}
function essaiRate() {
  const e = lireEssais();
  e.n += 1;
  if (e.n >= ESSAIS_MAX) { e.n = 0; e.jusqua = Date.now() + DUREE_BLOCAGE; }
  localStorage.setItem(CLE_ESSAIS, JSON.stringify(e));
}
function essaiReussi() { localStorage.removeItem(CLE_ESSAIS); }
function messageBlocage() {
  const m = minutesDeBlocage();
  return m ? `Trop d'essais. Réessayez dans ${m} minute${m > 1 ? 's' : ''}.` : '';
}

/* ---------- Étape 1 : mot de passe ---------- */
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button');
  const err = $('#loginError');
  err.textContent = messageBlocage();
  if (err.textContent) return;
  busy(btn, true, 'Connexion…');

  const { error } = await db.auth.signInWithPassword({
    email: form.email.value.trim(),
    password: form.password.value
  });
  form.password.value = '';

  if (error) {
    essaiRate();
    busy(btn, false);
    err.textContent = messageBlocage() || 'Email ou mot de passe incorrect.';
    return;
  }
  busy(btn, false);
  $('#loginScreen').hidden = true;
  await entrer();
});

/* ---------- Entrée dans le dashboard ---------- */
async function entrer() {
  if (!await verifierAdmin()) {
    rechargerALaSortie = false;
    await db.auth.signOut({ scope: 'local' });
    rechargerALaSortie = true;
    $('#loginScreen').hidden = false;
    $('#loginError').textContent = "Ce compte n'a pas accès au dashboard.";
    return;
  }
  essaiReussi();
  const { data: { user } } = await db.auth.getUser();
  $('#loginScreen').hidden = true;
  demarrerApp(user);
  surveillerInactivite();
}

$('#logoutBtn').addEventListener('click', () => db.auth.signOut());

/* ---------- Déconnexion automatique après 30 min sans activité ---------- */
function surveillerInactivite() {
  let derniereActivite = Date.now();
  const actif = () => { derniereActivite = Date.now(); };
  ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'].forEach(ev =>
    document.addEventListener(ev, actif, { passive: true, capture: true }));
  setInterval(() => {
    if (Date.now() - derniereActivite > INACTIVITE_MAX) db.auth.signOut();
  }, 30000);
}

function demarrerApp(user) {
  $('#app').hidden = false;
  $('#userEmail').textContent = user.email;
  afficherVue('overview');
}

/* =========================================================
   NAVIGATION
   ========================================================= */
const chargeurs = {
  overview: chargerVueEnsemble,
  events: chargerEvenements,
  adhesions: chargerAdhesions,
  messages: chargerMessages
};

function afficherVue(nom) {
  $$('.view').forEach(v => v.hidden = v.id !== 'view-' + nom);
  $$('.sidebar-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === nom));
  chargeurs[nom]();
  window.scrollTo(0, 0);
}

$$('.sidebar-nav button').forEach(b => b.addEventListener('click', () => afficherVue(b.dataset.view)));

document.addEventListener('click', (e) => {
  const lien = e.target.closest('[data-goto]');
  if (!lien) return;
  if (lien.dataset.filter !== undefined) {
    state.filter.etat = lien.dataset.filter;
    $$('#stateChips button').forEach(c => c.classList.toggle('active', c.dataset.state === state.filter.etat));
  }
  afficherVue(lien.dataset.goto);
});

async function majBadges() {
  const [a, m] = await Promise.all([
    db.from('adhesions').select('id', { count: 'exact', head: true }).eq('etat', 'nouveau'),
    db.from('messages').select('id', { count: 'exact', head: true }).eq('lu', false)
  ]);
  const poser = (el, n) => { el.hidden = !n; el.textContent = n || ''; };
  poser($('#badgeAdhesions'), a.count);
  poser($('#badgeMessages'), m.count);
  return { nouvelles: a.count || 0, nonLus: m.count || 0 };
}

/* =========================================================
   VUE D'ENSEMBLE
   ========================================================= */
async function chargerVueEnsemble() {
  const compter = (table, col, val) =>
    db.from(table).select('id', { count: 'exact', head: true }).eq(col, val);

  const [badges, entretien, accepte, publies, recents] = await Promise.all([
    majBadges(),
    compter('adhesions', 'etat', 'entretien'),
    compter('adhesions', 'etat', 'accepte'),
    compter('evenements', 'publie', true),
    db.from('adhesions').select('id, nom_complet, pays, statut, etat, created_at')
      .order('created_at', { ascending: false }).limit(6)
  ]);

  $('#kpiNew').textContent = badges.nouvelles;
  $('#kpiMessages').textContent = badges.nonLus;
  $('#kpiInterview').textContent = entretien.count ?? '–';
  $('#kpiAccepted').textContent = accepte.count ?? '–';
  $('#kpiEvents').textContent = publies.count ?? '–';

  const liste = recents.data || [];
  $('#recentAdhesions').innerHTML = liste.length
    ? liste.map(a => `
        <button class="row-item" data-open-adhesion="${a.id}">
          <span class="avatar">${esc(a.nom_complet.charAt(0).toUpperCase())}</span>
          <span class="row-main"><strong>${esc(a.nom_complet)}</strong><small>${esc(a.statut)} · ${esc(a.pays)}</small></span>
          <span class="row-date">${dateHeure(a.created_at)}</span>
          ${pastille(a.etat)}
        </button>`).join('')
    : '<p class="empty">Aucune demande pour le moment.</p>';
}

/* =========================================================
   ÉVÉNEMENTS
   ========================================================= */
async function chargerEvenements() {
  const { data, error } = await db.from('evenements').select('*')
    .order('date_evenement', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) return toast('Erreur de chargement : ' + error.message, 'err');
  state.events = data;
  afficherEvenements();
}

const FILTRES_EVENEMENTS = {
  '':         () => true,
  avenir:     (ev) => window.yltaIsUpcoming(ev),
  passees:    (ev) => !window.yltaIsUpcoming(ev),
  brouillons: (ev) => !ev.publie
};

function afficherEvenements() {
  const el = $('#eventsList');
  const { scope, type } = state.eventFilter;

  // Compteurs des filtres (selon le type choisi)
  const duType = state.events.filter(ev => !type || ev.type === type);
  $$('#eventChips b').forEach(b => { b.textContent = duType.filter(FILTRES_EVENEMENTS[b.dataset.ecount]).length; });

  if (!state.events.length) {
    el.innerHTML = '<div class="empty-block"><p>Aucune activité.</p><p class="muted">Cliquez sur « Ajouter une activité » pour publier la première (date passée ou à venir).</p></div>';
    return;
  }

  let liste = duType.filter(FILTRES_EVENEMENTS[scope]);
  // À venir : la plus proche d'abord
  if (scope === 'avenir') liste = [...liste].sort((a, b) => a.date_evenement.localeCompare(b.date_evenement));

  if (!liste.length) {
    el.innerHTML = '<div class="empty-block"><p>Aucune activité dans ce filtre.</p></div>';
    return;
  }

  el.innerHTML = liste.map(ev => `
    <article class="event-card ${ev.publie ? '' : 'is-draft'}">
      <div class="event-thumb">
        ${ev.image_url ? `<img src="${esc(ev.image_url)}" alt="" loading="lazy">` : '<span class="no-img">Pas d\'image</span>'}
        <span class="event-type">${esc(ev.type)}</span>
        ${window.yltaIsUpcoming(ev) ? `<span class="event-soon">À venir · ${esc(window.yltaCountdown(ev.date_evenement))}</span>` : ''}
      </div>
      <div class="event-body">
        <div class="event-meta">
          <span>${ev.date_evenement ? esc(fmtDate(ev.date_evenement)) : 'Sans date'}</span>
          ${ev.lieu ? `<span>· ${esc(ev.lieu)}</span>` : ''}
        </div>
        <h3>${esc(ev.titre)}</h3>
        ${(ev.galerie || []).length ? `<span class="event-photos">📷 ${ev.galerie.length} photo${ev.galerie.length > 1 ? 's' : ''} dans la galerie</span>` : ''}
        <p>${esc(ev.description)}</p>
      </div>
      <footer class="event-foot">
        <label class="switch small" title="Afficher sur le site">
          <input type="checkbox" data-toggle-publish="${ev.id}" ${ev.publie ? 'checked' : ''}>
          <span class="switch-ui"></span>
          ${ev.publie ? 'Publié' : 'Brouillon'}
        </label>
        <span class="event-actions">
          <button class="btn btn-ghost small" data-edit-event="${ev.id}">Modifier · Photos</button>
          <button class="icon-btn danger" data-delete-event="${ev.id}" title="Supprimer" aria-label="Supprimer">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>
          </button>
        </span>
      </footer>
    </article>`).join('');
}

$('#eventChips').addEventListener('click', (e) => {
  const chip = e.target.closest('button');
  if (!chip) return;
  state.eventFilter.scope = chip.dataset.scope;
  $$('#eventChips button').forEach(c => c.classList.toggle('active', c === chip));
  afficherEvenements();
});
$('#eventTypeFilter').addEventListener('change', (e) => { state.eventFilter.type = e.target.value; afficherEvenements(); });

$('#eventsList').addEventListener('click', (e) => {
  const edit = e.target.closest('[data-edit-event]');
  const del = e.target.closest('[data-delete-event]');
  if (edit) ouvrirEvenement(state.events.find(ev => ev.id === edit.dataset.editEvent));
  if (del) supprimerEvenement(state.events.find(ev => ev.id === del.dataset.deleteEvent));
});

/* Aide sous la date : où l'activité apparaîtra sur le site */
function majAideDate() {
  const date = $('#eventForm').date_evenement.value;
  const aide = $('#dateHint');
  if (date && date >= window.yltaToday()) {
    aide.className = 'date-hint soon';
    aide.textContent = `📅 Date à venir (${window.yltaCountdown(date).toLowerCase()}) : l'activité apparaîtra dans « Prochains événements ». Après l'événement, revenez ici pour ajouter les photos : elle passera automatiquement dans « Nos réalisations ».`;
  } else {
    aide.className = 'date-hint';
    aide.textContent = date
      ? '✅ Activité réalisée : elle apparaît dans « Nos réalisations » de son type. Ajoutez-y les photos ci-dessous.'
      : 'Sans date : elle apparaît dans « Nos réalisations ». Indiquez une date future pour l\'annoncer comme événement à venir.';
  }
}
$('#eventForm').date_evenement.addEventListener('input', majAideDate);

$('#eventsList').addEventListener('change', async (e) => {
  const cb = e.target.closest('[data-toggle-publish]');
  if (!cb) return;
  const { error } = await db.from('evenements')
    .update({ publie: cb.checked, updated_at: new Date().toISOString() })
    .eq('id', cb.dataset.togglePublish);
  if (error) { cb.checked = !cb.checked; return toast('Erreur : ' + error.message, 'err'); }
  toast(cb.checked ? 'Activité publiée sur le site' : 'Activité masquée du site (brouillon)');
  chargerEvenements();
});

$('#newEventBtn').addEventListener('click', () => ouvrirEvenement(null));

function ouvrirEvenement(ev) {
  const form = $('#eventForm');
  form.reset();
  state.editingEvent = ev;
  state.eventImage = { file: null, remove: false };
  $('#eventError').textContent = '';
  $('#eventModalTitle').textContent = ev ? "Modifier l'activité" : 'Nouvelle activité';
  state.gallery = (ev?.galerie || []).map(p => ({ ...p }));
  state.galleryRemoved = [];
  afficherGalerie();
  $('#deleteEventBtn').hidden = !ev;

  if (ev) {
    form.titre.value = ev.titre;
    form.type.value = ev.type;
    form.date_evenement.value = ev.date_evenement || '';
    form.lieu.value = ev.lieu || '';
    form.description.value = ev.description;
    form.lien.value = ev.lien || '';
    form.publie.checked = ev.publie;
  }
  apercuImage(ev?.image_url || null);
  majAideDate();
  $('#eventModal').showModal();
}

function apercuImage(src) {
  $('#imagePreview').hidden = !src;
  $('#imagePlaceholder').hidden = !!src;
  $('#removeImageBtn').hidden = !src;
  if (src) $('#imagePreview').src = src;
  else $('#imagePreview').removeAttribute('src');
}

$('#eventForm').image.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!IMAGE_TYPES.includes(file.type)) { e.target.value = ''; return toast('Format accepté : JPG, PNG ou WEBP', 'err'); }
  if (file.size > IMAGE_SOURCE_MAX) { e.target.value = ''; return toast("L'image dépasse 25 Mo", 'err'); }
  state.eventImage = { file, remove: false };
  apercuImage(URL.createObjectURL(file));
});

/* ---------- Galerie photos ---------- */
const GALERIE_MAX = 30;

function afficherGalerie() {
  const n = state.gallery.length;
  $('#galleryCount').textContent = n ? `(${n})` : '';
  $('#galleryGrid').innerHTML = state.gallery.map((p, i) => `
    <figure class="gallery-item ${p.file ? 'is-new' : ''}">
      <img src="${esc(p.preview || p.url)}" alt="">
      <button type="button" class="gallery-remove" data-remove-photo="${i}" aria-label="Retirer cette photo">✕</button>
      ${p.file ? '<span class="gallery-new">Nouvelle</span>' : ''}
    </figure>`).join('');
}

$('#galleryInput').addEventListener('change', (e) => {
  const fichiers = [...e.target.files];
  e.target.value = '';
  let refuses = 0;
  for (const file of fichiers) {
    if (state.gallery.length >= GALERIE_MAX) { toast(`Maximum ${GALERIE_MAX} photos par activité`, 'err'); break; }
    if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_SOURCE_MAX) { refuses++; continue; }
    state.gallery.push({ file, preview: URL.createObjectURL(file) });
  }
  if (refuses) toast(`${refuses} fichier(s) ignoré(s) : JPG, PNG ou WEBP de 25 Mo max`, 'err');
  afficherGalerie();
});

$('#galleryGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-photo]');
  if (!btn) return;
  const [retiree] = state.gallery.splice(+btn.dataset.removePhoto, 1);
  if (retiree.path) state.galleryRemoved.push(retiree.path);
  afficherGalerie();
});

/* Compression avant envoi : 1600 px max de côté, WEBP (ou JPEG si le navigateur
   ne sait pas produire du WEBP). Une photo de téléphone de 4 Mo passe à ~200-400 Ko,
   ce qui préserve l'espace gratuit de Supabase (1 Go). */
const COMPRESSION = { maxCote: 1600, qualite: 0.82 };

async function compresserImage(file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, COMPRESSION.maxCote / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';                     // fond blanc pour les PNG transparents passés en JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    const versBlob = (type) => new Promise(r => canvas.toBlob(r, type, COMPRESSION.qualite));
    let blob = await versBlob('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await versBlob('image/jpeg');

    // On garde l'original s'il est déjà plus léger (petite image déjà optimisée)
    if (!blob || (blob.size >= file.size && file.size <= IMAGE_MAX)) return file;
    return blob;
  } catch (err) {
    console.warn('[YLTA] Compression impossible, envoi de l\'original :', err);
    return file;
  }
}

async function envoyerImage(file) {
  const image = await compresserImage(file);
  if (image.size > IMAGE_MAX) throw new Error("une image dépasse 5 Mo même après compression");
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[image.type];
  const path = `${window.yltaUuid()}.${ext}`;
  const { error } = await db.storage.from('evenements').upload(path, image, { contentType: image.type });
  if (error) throw error;
  return { path, url: db.storage.from('evenements').getPublicUrl(path).data.publicUrl };
}

$('#removeImageBtn').addEventListener('click', () => {
  state.eventImage = { file: null, remove: true };
  $('#eventForm').image.value = '';
  apercuImage(null);
});

$('#eventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!form.checkValidity()) return form.reportValidity();

  const btn = $('#saveEventBtn');
  busy(btn, true, 'Enregistrement…');
  $('#eventError').textContent = '';

  const ancien = state.editingEvent;
  const valeurs = {
    titre: form.titre.value.trim(),
    type: form.type.value,
    date_evenement: form.date_evenement.value || null,
    lieu: form.lieu.value.trim() || null,
    description: form.description.value.trim(),
    lien: form.lien.value.trim() || null,
    publie: form.publie.checked,
    updated_at: new Date().toISOString()
  };

  try {
    // Image de couverture : nouvelle, retirée ou inchangée
    const ancienneImage = ancien?.image_path || null;
    if (state.eventImage.file) {
      const envoyee = await envoyerImage(state.eventImage.file);
      valeurs.image_path = envoyee.path;
      valeurs.image_url = envoyee.url;
    } else if (state.eventImage.remove) {
      valeurs.image_path = null;
      valeurs.image_url = null;
    }

    // Galerie : envoi des nouvelles photos (une fois envoyée, une photo n'est pas renvoyée en cas de nouvel essai)
    const aEnvoyer = state.gallery.filter(p => p.file).length;
    let envoyees = 0;
    for (const photo of state.gallery) {
      if (!photo.file) continue;
      btn.textContent = `Photos ${++envoyees}/${aEnvoyer}…`;
      const { path, url } = await envoyerImage(photo.file);
      delete photo.file;
      delete photo.preview;
      Object.assign(photo, { path, url });
    }
    valeurs.galerie = state.gallery.map(({ path, url }) => ({ path, url }));

    const { error } = ancien
      ? await db.from('evenements').update(valeurs).eq('id', ancien.id)
      : await db.from('evenements').insert(valeurs);
    if (error) throw error;

    // Nettoyage du stockage : ancienne couverture remplacée et photos retirées
    const aEffacer = [...state.galleryRemoved];
    if (ancienneImage && (state.eventImage.file || state.eventImage.remove)) aEffacer.push(ancienneImage);
    if (aEffacer.length) await db.storage.from('evenements').remove(aEffacer);

    $('#eventModal').close();
    toast(ancien ? 'Activité mise à jour' : 'Activité ajoutée');
    chargerEvenements();
  } catch (err) {
    $('#eventError').textContent = "Impossible d'enregistrer : " + err.message;
  } finally {
    busy(btn, false);
  }
});

$('#deleteEventBtn').addEventListener('click', () => supprimerEvenement(state.editingEvent));

async function supprimerEvenement(ev) {
  if (!ev || !confirm(`Supprimer définitivement « ${ev.titre} » et toutes ses photos ?`)) return;
  const { error } = await db.from('evenements').delete().eq('id', ev.id);
  if (error) return toast('Erreur : ' + error.message, 'err');
  const fichiers = [ev.image_path, ...(ev.galerie || []).map(p => p.path)].filter(Boolean);
  if (fichiers.length) await db.storage.from('evenements').remove(fichiers);
  if ($('#eventModal').open) $('#eventModal').close();
  toast('Activité supprimée');
  chargerEvenements();
}

/* =========================================================
   ADHÉSIONS
   ========================================================= */
async function chargerAdhesions() {
  const { data, error } = await db.from('adhesions').select('*').order('created_at', { ascending: false });
  if (error) return toast('Erreur de chargement : ' + error.message, 'err');
  state.adhesions = data;

  // Liste des pays présents
  const select = $('#filterPays');
  const pays = [...new Set(data.map(a => a.pays))].sort((a, b) => a.localeCompare(b, 'fr'));
  select.innerHTML = '<option value="">Tous les pays</option>' +
    pays.map(p => `<option ${p === state.filter.pays ? 'selected' : ''}>${esc(p)}</option>`).join('');

  // Compteurs par état
  $$('#stateChips b').forEach(b => {
    const etat = b.dataset.count;
    b.textContent = etat ? data.filter(a => a.etat === etat).length : data.length;
  });

  afficherAdhesions();
  majBadges();
}

function adhesionsFiltrees() {
  const { etat, pays, q } = state.filter;
  const terme = q.toLowerCase();
  return state.adhesions.filter(a =>
    (!etat || a.etat === etat) &&
    (!pays || a.pays === pays) &&
    (!terme || [a.nom_complet, a.email, a.ecole, a.competences, a.ville, a.telephone]
      .some(v => (v || '').toLowerCase().includes(terme)))
  );
}

function afficherAdhesions() {
  const liste = adhesionsFiltrees();
  $('#adhesionsBody').innerHTML = liste.length
    ? liste.map(a => `
        <tr data-open-adhesion="${a.id}" class="${a.etat === 'nouveau' ? 'is-new' : ''}">
          <td class="nowrap">${dateHeure(a.created_at)}</td>
          <td><strong>${esc(a.nom_complet)}</strong><small>${esc(a.email)}</small></td>
          <td>${esc(a.statut)}<small>${esc(a.niveau)}</small></td>
          <td>${esc(a.pays)}<small>${esc(a.ville)}</small></td>
          <td>${esc(a.ecole)}</td>
          <td>${pastille(a.etat)}</td>
        </tr>`).join('')
    : '<tr><td colspan="6" class="empty">Aucune demande ne correspond.</td></tr>';
}

$('#stateChips').addEventListener('click', (e) => {
  const chip = e.target.closest('button');
  if (!chip) return;
  state.filter.etat = chip.dataset.state;
  $$('#stateChips button').forEach(c => c.classList.toggle('active', c === chip));
  afficherAdhesions();
});
$('#filterPays').addEventListener('change', (e) => { state.filter.pays = e.target.value; afficherAdhesions(); });
$('#filterSearch').addEventListener('input', (e) => { state.filter.q = e.target.value.trim(); afficherAdhesions(); });

// Ouvrir une fiche (depuis le tableau ou la vue d'ensemble)
document.addEventListener('click', async (e) => {
  const row = e.target.closest('[data-open-adhesion]');
  if (!row) return;
  let a = state.adhesions.find(x => x.id === row.dataset.openAdhesion);
  if (!a) {
    const { data } = await db.from('adhesions').select('*').eq('id', row.dataset.openAdhesion).single();
    a = data;
  }
  if (a) ouvrirAdhesion(a);
});

function ouvrirAdhesion(a) {
  state.currentAdhesion = a;
  $('#drawerName').textContent = a.nom_complet;
  $('#drawerDate').textContent = 'Reçue le ' + dateHeure(a.created_at);

  const champ = (label, valeur, plein = false) =>
    `<div class="field ${plein ? 'full' : ''}"><span>${label}</span><p>${esc(valeur) || '—'}</p></div>`;

  const tel = a.telephone.replace(/[^\d+]/g, '');
  const wa = tel.replace(/^\+/, '');

  $('#drawerBody').innerHTML = `
    <div class="quick-actions">
      <a class="btn btn-ghost small" href="mailto:${esc(a.email)}">✉ Email</a>
      <a class="btn btn-ghost small" href="tel:${esc(tel)}">☎ Appeler</a>
      <a class="btn btn-ghost small" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>
      ${a.cv_path ? '<button class="btn btn-blue small" id="openCvBtn">📄 Ouvrir le CV</button>' : '<span class="muted small">Pas de CV joint</span>'}
    </div>

    <div class="fields">
      ${champ('Email', a.email)}
      ${champ('Téléphone', a.telephone)}
      ${champ('Pays', a.pays)}
      ${champ('Ville', a.ville)}
      ${champ('Statut', a.statut)}
      ${champ("Niveau d'études", a.niveau)}
      ${champ('École / Université', a.ecole, true)}
      ${champ('Compétences', a.competences, true)}
      ${champ('Motivation', a.motivation, true)}
    </div>

    <div class="decision">
      <label>État de la demande
        <select id="drawerEtat">
          ${Object.entries(ETATS).map(([k, v]) => `<option value="${k}" ${k === a.etat ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </label>
      <label>Notes internes (entretien, remarques…)
        <textarea id="drawerNotes" rows="4" placeholder="Visibles uniquement dans le dashboard">${esc(a.notes || '')}</textarea>
      </label>
    </div>`;

  const cvBtn = $('#openCvBtn');
  if (cvBtn) cvBtn.addEventListener('click', ouvrirCv);

  $('#adhesionDrawer').showModal();
}

async function ouvrirCv() {
  const a = state.currentAdhesion;
  // Ouvrir l'onglet tout de suite (sinon le navigateur le bloque), puis y charger le lien
  const onglet = window.open('', '_blank');
  const { data, error } = await db.storage.from('cvs').createSignedUrl(a.cv_path, 120);
  if (error) {
    if (onglet) onglet.close();
    return toast('CV introuvable : ' + error.message, 'err');
  }
  if (onglet) onglet.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

$('#saveAdhesionBtn').addEventListener('click', async () => {
  const a = state.currentAdhesion;
  const btn = $('#saveAdhesionBtn');
  busy(btn, true, 'Enregistrement…');
  const { error } = await db.from('adhesions').update({
    etat: $('#drawerEtat').value,
    notes: $('#drawerNotes').value.trim() || null
  }).eq('id', a.id);
  busy(btn, false);
  if (error) return toast('Erreur : ' + error.message, 'err');
  $('#adhesionDrawer').close();
  toast('Demande mise à jour');
  if (!$('#view-adhesions').hidden) chargerAdhesions();
  else chargerVueEnsemble();
});

$('#deleteAdhesionBtn').addEventListener('click', async () => {
  const a = state.currentAdhesion;
  if (!confirm(`Supprimer définitivement la demande de ${a.nom_complet} ?`)) return;
  const { error } = await db.from('adhesions').delete().eq('id', a.id);
  if (error) return toast('Erreur : ' + error.message, 'err');
  if (a.cv_path) await db.storage.from('cvs').remove([a.cv_path]);
  $('#adhesionDrawer').close();
  toast('Demande supprimée');
  if (!$('#view-adhesions').hidden) chargerAdhesions();
  else chargerVueEnsemble();
});

$('#exportBtn').addEventListener('click', () => {
  const liste = adhesionsFiltrees();
  if (!liste.length) return toast('Rien à exporter', 'err');
  const colonnes = [
    ['created_at', 'Date'], ['nom_complet', 'Nom complet'], ['email', 'Email'], ['telephone', 'Téléphone'],
    ['pays', 'Pays'], ['ville', 'Ville'], ['statut', 'Statut'], ['niveau', 'Niveau'], ['ecole', 'École'],
    ['competences', 'Compétences'], ['motivation', 'Motivation'], ['etat', 'État'], ['notes', 'Notes']
  ];
  const cellule = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;          // évite l'exécution de formules dans Excel
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const lignes = [
    colonnes.map(c => cellule(c[1])).join(';'),
    ...liste.map(a => colonnes.map(([k]) =>
      cellule(k === 'etat' ? ETATS[a.etat]?.label : k === 'created_at' ? dateHeure(a.created_at) : a[k])
    ).join(';'))
  ];
  const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(blob);
  lien.download = `ylta-adhesions-${new Date().toISOString().slice(0, 10)}.csv`;
  lien.click();
  URL.revokeObjectURL(lien.href);
});

/* =========================================================
   MESSAGES
   ========================================================= */
async function chargerMessages() {
  const { data, error } = await db.from('messages').select('*').order('created_at', { ascending: false });
  if (error) return toast('Erreur de chargement : ' + error.message, 'err');
  state.messages = data;
  majBadges();

  $('#messagesList').innerHTML = data.length
    ? data.map(m => `
        <article class="message ${m.lu ? '' : 'unread'}">
          <header>
            <span class="avatar">${esc(m.nom.charAt(0).toUpperCase())}</span>
            <div class="row-main">
              <strong>${esc(m.nom)}</strong>
              <small>${esc(m.email)}${m.sujet ? ' · ' + esc(m.sujet) : ''}</small>
            </div>
            <span class="row-date">${dateHeure(m.created_at)}</span>
          </header>
          <p>${esc(m.message)}</p>
          <footer>
            <a class="btn btn-ghost small" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + (m.sujet || 'Votre message à YLTA'))}">Répondre</a>
            <button class="btn btn-ghost small" data-toggle-read="${m.id}" data-lu="${m.lu}">${m.lu ? 'Marquer non lu' : 'Marquer comme lu'}</button>
            <button class="btn btn-ghost small danger" data-delete-message="${m.id}">Supprimer</button>
          </footer>
        </article>`).join('')
    : '<div class="empty-block"><p>Aucun message.</p></div>';
}

$('#messagesList').addEventListener('click', async (e) => {
  const lu = e.target.closest('[data-toggle-read]');
  const del = e.target.closest('[data-delete-message]');
  if (lu) {
    const { error } = await db.from('messages').update({ lu: lu.dataset.lu !== 'true' }).eq('id', lu.dataset.toggleRead);
    if (error) return toast('Erreur : ' + error.message, 'err');
    chargerMessages();
  }
  if (del) {
    if (!confirm('Supprimer ce message ?')) return;
    const { error } = await db.from('messages').delete().eq('id', del.dataset.deleteMessage);
    if (error) return toast('Erreur : ' + error.message, 'err');
    toast('Message supprimé');
    chargerMessages();
  }
});

/* =========================================================
   SAUVEGARDE COMPLÈTE
   L'offre gratuite de Supabase ne fait pas de sauvegarde automatique :
   ce bouton télécharge toutes les données dans un fichier .json
   (activités, demandes d'adhésion, messages). Les fichiers eux-mêmes
   (photos, CV) restent dans Supabase ; leurs liens sont dans le fichier.
   ========================================================= */
const CLE_SAUVEGARDE = 'ylta-derniere-sauvegarde';

function majInfoSauvegarde() {
  const derniere = localStorage.getItem(CLE_SAUVEGARDE);
  const info = $('#backupInfo');
  const box = $('#backupBox');
  if (!derniere) {
    info.textContent = 'Aucune sauvegarde depuis cet ordinateur';
    box.classList.add('warn');
    return;
  }
  const jours = Math.floor((Date.now() - new Date(derniere)) / 86400000);
  info.textContent = 'Dernière sauvegarde : ' +
    (jours === 0 ? "aujourd'hui" : jours === 1 ? 'hier' : `il y a ${jours} jours`);
  box.classList.toggle('warn', jours > 30);
}

$('#backupBtn').addEventListener('click', async () => {
  const btn = $('#backupBtn');
  busy(btn, true, 'Préparation…');
  try {
    const tout = async (table) => {
      const { data, error } = await db.from(table).select('*').order('created_at', { ascending: true });
      if (error) throw new Error(table + ' : ' + error.message);
      return data;
    };
    const [evenements, adhesions, messages] = await Promise.all([
      tout('evenements'), tout('adhesions'), tout('messages')
    ]);

    const sauvegarde = {
      application: 'YLTA — dashboard',
      date: new Date().toISOString(),
      version: 1,
      note: 'Sauvegarde des données. Les photos et CV restent dans Supabase Storage (voir image_url, galerie, cv_path).',
      totaux: { evenements: evenements.length, adhesions: adhesions.length, messages: messages.length },
      evenements, adhesions, messages
    };

    const blob = new Blob([JSON.stringify(sauvegarde, null, 2)], { type: 'application/json' });
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(blob);
    lien.download = `ylta-sauvegarde-${window.yltaToday()}.json`;
    lien.click();
    URL.revokeObjectURL(lien.href);

    localStorage.setItem(CLE_SAUVEGARDE, new Date().toISOString());
    majInfoSauvegarde();
    toast(`Sauvegarde téléchargée : ${evenements.length} activités, ${adhesions.length} demandes, ${messages.length} messages`);
  } catch (err) {
    toast('Sauvegarde impossible : ' + err.message, 'err');
  } finally {
    busy(btn, false);
  }
});

majInfoSauvegarde();

/* ---------- Fenêtres ---------- */
$$('dialog').forEach(d => {
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || e.target === d) d.close();
  });
});

init();
