/* ========================================
   YLTA — Page Actualités
   Les événements sont gérés depuis le dashboard (/admin/).
   La liste ci-dessous ne sert que si la base n'est pas joignable.
   ======================================== */

const EVENEMENTS_SECOURS = [
  {
    titre: "Lancement Officiel de YLTA",
    type: "Événement",
    date_evenement: null,
    description: "L'association Youth in Logistics & Transport - Africa est officiellement lancée par ses 7 membres fondateurs avec pour ambition de connecter les jeunes du secteur à travers le continent."
  },
  {
    titre: "Ouverture de la chaîne WhatsApp",
    type: "Réseautage",
    date_evenement: null,
    description: "Rejoignez notre chaîne WhatsApp pour échanger avec d'autres passionnés de logistique et transport, partager des opportunités et rester informés de nos activités."
  }
];

function estAVenir(evt) {
  return window.yltaIsUpcoming(evt);
}

function carteEvenement(evt) {
  const esc = window.yltaEsc;
  const aVenir = estAVenir(evt);
  const date = window.yltaFormatDate(evt.date_evenement);

  const photos = window.yltaEventPhotos(evt);
  const visuel = photos.length
    ? `<div class="news-img has-photo"><img src="${esc(photos[0])}" alt="${esc(evt.titre)}" loading="lazy">${photos.length > 1 ? `<span class="real-count">📷 ${photos.length}</span>` : ''}</div>`
    : `<div class="news-img">${window.yltaTypeIcon(evt.type)}</div>`;

  const meta = [
    date ? `<span class="news-date">${esc(date)}</span>` : '',
    evt.lieu ? `<span class="news-place">${esc(evt.lieu)}</span>` : ''
  ].join('');

  const lien = evt.lien
    ? `<a class="news-link" href="${esc(window.yltaSafeUrl(evt.lien))}" target="_blank" rel="noopener">${aVenir ? "S'inscrire →" : 'En savoir plus →'}</a>`
    : '';

  return `
    <article class="news-card reveal" data-event="${esc(evt.id || '')}" tabindex="0" role="button" aria-label="Voir ${esc(evt.titre)}">
      ${visuel}
      <span class="news-type">${esc(evt.type || 'Événement')}</span>
      ${aVenir ? '<span class="news-status">À venir</span>' : ''}
      <div class="news-body">
        ${meta ? `<div class="news-meta">${meta}</div>` : ''}
        <h3>${esc(evt.titre)}</h3>
        <p>${esc(evt.description)}</p>
        ${lien}
      </div>
    </article>`;
}

function afficherEvenements(container, liste) {
  if (!liste.length) {
    container.innerHTML = `
      <div class="news-empty">
        <div class="empty-icon">📰</div>
        <h3>Les actualités arrivent bientôt !</h3>
        <p>Rejoignez YLTA pour être informé de nos prochains événements.</p>
      </div>`;
    return;
  }

  // Événements à venir d'abord (le plus proche en premier), puis les passés (le plus récent en premier)
  const aVenir = liste.filter(estAVenir)
    .sort((a, b) => a.date_evenement.localeCompare(b.date_evenement));
  const passes = liste.filter(e => !estAVenir(e))
    .sort((a, b) => (b.date_evenement || '').localeCompare(a.date_evenement || ''));

  const tries = [...aVenir, ...passes];
  tries.forEach((e, i) => { if (!e.id) e.id = 'local-' + i; });
  container.innerHTML = tries.map(carteEvenement).join('');

  // Ouvrir la fiche complète (description + photos) au clic ou avec Entrée
  const ouvrir = (ev) => {
    if (ev.target.closest('a')) return;
    const carte = ev.target.closest('[data-event]');
    if (!carte) return;
    if (ev.type === 'keydown' && ev.key !== 'Enter') return;
    window.yltaOpenEvent(tries.find(e => e.id === carte.dataset.event));
  };
  container.onclick = ouvrir;
  container.onkeydown = ouvrir;

  const cartes = [...container.querySelectorAll('.reveal')];
  cartes.forEach((c, i) => c.classList.add('stagger-' + Math.min(i + 1, 7)));
  if (window.yltaReveal) window.yltaReveal(cartes);
  else cartes.forEach(c => c.classList.add('visible'));
}

document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('events-container');
  if (!container) return;

  container.innerHTML = '<div class="news-loading">Chargement des événements…</div>';

  let liste = EVENEMENTS_SECOURS;
  if (window.yltaDb) {
    const { data, error } = await window.yltaDb
      .from('evenements')
      .select('id, titre, type, date_evenement, lieu, description, image_url, lien, galerie')
      .eq('publie', true);
    if (error) console.error('[YLTA] Événements :', error.message);
    else liste = data;
  }

  afficherEvenements(container, liste);
});
