/* ========================================
   YLTA — Page Activités
   - « Prochains événements » : les activités à date future (tous types)
   - « Nos réalisations » : sous chaque type, les activités déjà passées
   Une activité passe automatiquement de l'un à l'autre quand sa date est dépassée.
   Tout se gère depuis le dashboard (onglet Activités).
   ======================================== */

document.addEventListener('DOMContentLoaded', async () => {
  const blocs = [...document.querySelectorAll('.realisations[data-type]')];
  const agenda = document.getElementById('agenda');
  if (!window.yltaDb) return;

  const { data, error } = await window.yltaDb
    .from('evenements')
    .select('id, titre, type, date_evenement, lieu, description, image_url, lien, galerie')
    .eq('publie', true)
    .order('date_evenement', { ascending: false, nullsFirst: false });

  if (error) {
    console.error('[YLTA] Activités :', error.message);
    return;
  }

  const esc = window.yltaEsc;
  const parId = new Map(data.map(e => [e.id, e]));
  const ouvrir = (ev) => {
    const carte = ev.target.closest('[data-event]');
    if (carte) window.yltaOpenEvent(parId.get(carte.dataset.event));
  };

  const aVenir = data.filter(window.yltaIsUpcoming)
    .sort((a, b) => a.date_evenement.localeCompare(b.date_evenement));
  const passees = data.filter(e => !window.yltaIsUpcoming(e));

  /* ---------- Prochains événements ---------- */
  if (agenda && aVenir.length) {
    const liste = document.getElementById('agendaList');
    liste.innerHTML = aVenir.map(e => {
      const d = new Date(e.date_evenement + 'T00:00:00');
      const jour = d.getDate();
      const mois = d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
      const jourSemaine = d.toLocaleDateString('fr-FR', { weekday: 'long' });
      const photo = window.yltaEventPhotos(e)[0];
      return `
        <button type="button" class="agenda-card" data-event="${esc(e.id)}">
          <span class="agenda-date">
            <b>${jour}</b>
            <span>${esc(mois)}</span>
            <small>${d.getFullYear()}</small>
          </span>
          ${photo ? `<span class="agenda-photo"><img src="${esc(photo)}" alt="" loading="lazy"></span>` : ''}
          <span class="agenda-body">
            <span class="agenda-type">${window.yltaTypeIcon(e.type)}${esc(e.type)}</span>
            <strong>${esc(e.titre)}</strong>
            <em>${esc(jourSemaine)}${e.lieu ? ' · ' + esc(e.lieu) : ''}</em>
          </span>
          <span class="agenda-side">
            <span class="agenda-countdown">${esc(window.yltaCountdown(e.date_evenement))}</span>
            <span class="agenda-cta">${e.lien ? "S'inscrire →" : 'Détails →'}</span>
          </span>
        </button>`;
    }).join('');
    liste.addEventListener('click', ouvrir);
    agenda.hidden = false;
  }

  /* ---------- Nos réalisations (par type) ---------- */
  blocs.forEach(bloc => {
    const liste = passees.filter(e => e.type === bloc.dataset.type);
    if (!liste.length) return;

    bloc.innerHTML = `
      <div class="realisations-head">
        <span>Nos réalisations</span>
        <b>${liste.length}</b>
      </div>
      <div class="realisations-track">
        ${liste.map(e => {
          const photos = window.yltaEventPhotos(e);
          const date = window.yltaFormatDate(e.date_evenement);
          return `
            <button type="button" class="real-card" data-event="${esc(e.id)}">
              <span class="real-img">
                ${photos.length ? `<img src="${esc(photos[0])}" alt="" loading="lazy">` : window.yltaTypeIcon(e.type)}
                ${photos.length > 1 ? `<span class="real-count">📷 ${photos.length}</span>` : ''}
              </span>
              <span class="real-body">
                ${date ? `<small>${esc(date)}</small>` : ''}
                <strong>${esc(e.titre)}</strong>
                ${e.lieu ? `<em>${esc(e.lieu)}</em>` : ''}
              </span>
            </button>`;
        }).join('')}
      </div>`;

    bloc.addEventListener('click', ouvrir);
  });
});
