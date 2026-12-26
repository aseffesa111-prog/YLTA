/* ========================================
   YLTA — Fiche d'une activité / d'un événement
   Fenêtre partagée par les pages Activités et Actualités :
   description complète + galerie photos.
   ======================================== */
(function () {
  const ICONES = {
    'Webinaire':           '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="m10 8 5 2.5-5 2.5z"/>',
    'Formation':           '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
    'Atelier':             '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    'Conférence':          '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
    "Visite d'entreprise": '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8M7 17h10"/>',
    'Réseautage':          '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.8 7.2 6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9"/>',
    'Événement':           '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'
  };

  /* Icône SVG d'un type d'activité */
  window.yltaTypeIcon = (type) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[type] || ICONES['Événement']}</svg>`;

  /* Toutes les photos d'un événement : couverture puis galerie */
  window.yltaEventPhotos = (evt) => {
    const photos = [];
    if (evt.image_url) photos.push(evt.image_url);
    (Array.isArray(evt.galerie) ? evt.galerie : []).forEach(p => {
      if (p && p.url && !photos.includes(p.url)) photos.push(p.url);
    });
    return photos;
  };

  let dialog, photos = [], index = 0;

  function construire() {
    dialog = document.createElement('dialog');
    dialog.className = 'event-viewer';
    dialog.innerHTML = `
      <div class="ev-inner">
        <button class="ev-close" type="button" aria-label="Fermer">✕</button>
        <div class="ev-media">
          <div class="ev-stage">
            <img class="ev-photo" alt="">
            <div class="ev-noimg"></div>
            <button class="ev-nav ev-prev" type="button" aria-label="Photo précédente">‹</button>
            <button class="ev-nav ev-next" type="button" aria-label="Photo suivante">›</button>
            <span class="ev-counter"></span>
          </div>
          <div class="ev-thumbs"></div>
        </div>
        <div class="ev-text">
          <span class="ev-type"></span>
          <h2 class="ev-title"></h2>
          <div class="ev-meta"></div>
          <p class="ev-desc"></p>
          <a class="ev-link btn btn-blue" target="_blank" rel="noopener">En savoir plus →</a>
        </div>
      </div>`;
    document.body.appendChild(dialog);

    dialog.querySelector('.ev-close').addEventListener('click', () => dialog.close());
    dialog.querySelector('.ev-prev').addEventListener('click', () => montrer(index - 1));
    dialog.querySelector('.ev-next').addEventListener('click', () => montrer(index + 1));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') montrer(index - 1);
      if (e.key === 'ArrowRight') montrer(index + 1);
    });
    dialog.querySelector('.ev-thumbs').addEventListener('click', (e) => {
      const t = e.target.closest('[data-i]');
      if (t) montrer(+t.dataset.i);
    });
    dialog.addEventListener('close', () => { document.body.style.overflow = ''; });
  }

  function montrer(i) {
    if (!photos.length) return;
    index = (i + photos.length) % photos.length;
    dialog.querySelector('.ev-photo').src = photos[index];
    dialog.querySelector('.ev-counter').textContent = `${index + 1} / ${photos.length}`;
    dialog.querySelectorAll('.ev-thumbs button').forEach((b, k) => b.classList.toggle('active', k === index));
  }

  window.yltaOpenEvent = (evt) => {
    if (!dialog) construire();
    const esc = window.yltaEsc;
    photos = window.yltaEventPhotos(evt);
    index = 0;

    const plusieurs = photos.length > 1;
    dialog.classList.toggle('no-photo', !photos.length);
    dialog.querySelector('.ev-noimg').innerHTML = photos.length ? '' : window.yltaTypeIcon(evt.type);
    dialog.querySelectorAll('.ev-nav, .ev-counter').forEach(el => el.hidden = !plusieurs);
    dialog.querySelector('.ev-thumbs').hidden = !plusieurs;
    dialog.querySelector('.ev-thumbs').innerHTML = plusieurs
      ? photos.map((src, k) => `<button type="button" data-i="${k}" aria-label="Photo ${k + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('')
      : '';

    dialog.querySelector('.ev-type').textContent = evt.type || 'Événement';
    dialog.querySelector('.ev-title').textContent = evt.titre;
    const date = window.yltaFormatDate(evt.date_evenement);
    const bientot = window.yltaCountdown(evt.date_evenement);
    dialog.querySelector('.ev-meta').innerHTML = [
      bientot ? `<span class="ev-soon">À venir · ${esc(bientot)}</span>` : '',
      date ? `<span>📅 ${esc(date)}</span>` : '',
      evt.lieu ? `<span>📍 ${esc(evt.lieu)}</span>` : '',
      photos.length ? `<span>📷 ${photos.length} photo${photos.length > 1 ? 's' : ''}</span>` : ''
    ].join('');
    dialog.querySelector('.ev-desc').textContent = evt.description;

    const lien = dialog.querySelector('.ev-link');
    const lienSur = window.yltaSafeUrl(evt.lien);
    lien.hidden = !lienSur;
    if (lienSur) lien.href = lienSur;
    lien.textContent = window.yltaIsUpcoming(evt) ? "S'inscrire / Participer →" : 'En savoir plus →';

    if (photos.length) montrer(0);
    document.body.style.overflow = 'hidden';
    dialog.showModal();
  };
})();
