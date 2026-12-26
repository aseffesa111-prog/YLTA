/* ========================================
   YLTA — Connexion à la base de données (Supabase)
   ----------------------------------------
   À REMPLIR une seule fois avec les valeurs de votre projet :
   Supabase > Project Settings > API
     - "Project URL"            -> url
     - "anon public" (API key)  -> anonKey
   La clé "anon" est faite pour être publique : la sécurité est assurée
   par les règles de la base (voir supabase/schema.sql).
   Ne mettez JAMAIS ici la clé "service_role".
   ======================================== */

const YLTA_SUPABASE = {
  url: 'https://canufemgcakfvkvzivyj.supabase.co',
  anonKey: 'sb_publishable_DDsag46mHcqyEs8kGowA3Q_PhtWw0sx'
};

/* ---------- Ne rien modifier en dessous ---------- */
(function () {
  const configured =
    YLTA_SUPABASE.url.startsWith('https://') &&
    !YLTA_SUPABASE.url.includes('VOTRE-PROJET') &&
    !YLTA_SUPABASE.anonKey.includes('VOTRE_CLE');

  window.yltaDb = (configured && window.supabase)
    ? window.supabase.createClient(YLTA_SUPABASE.url, YLTA_SUPABASE.anonKey,
        // Dashboard : la session est oubliée dès que l'onglet est fermé.
        /\/admin(\/|$)/.test(location.pathname) ? { auth: { storage: window.sessionStorage } } : undefined)
    : null;

  if (!window.yltaDb) {
    console.warn('[YLTA] Base de données non configurée : renseignez js/db.js');
  }

  /* Échappe le texte avant de l'insérer dans la page (protection XSS) */
  window.yltaEsc = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  /* N'accepte que les liens https:// (ou http://) : jamais « javascript: », « data: »… */
  window.yltaSafeUrl = (url) => {
    try {
      const u = new URL(String(url || ''), location.href);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch { return ''; }
  };

  /* Anti-robot : champ invisible rempli ou formulaire envoyé en moins de 3 s */
  const ouvertureDeLaPage = Date.now();
  window.yltaEstUnRobot = (form) => {
    const piege = form.querySelector('[name="site_web"]');
    return !!(piege && piege.value) || Date.now() - ouvertureDeLaPage < 3000;
  };

  /* Message lisible renvoyé par la base (anti-spam), sinon null */
  window.yltaMessageBase = (err) => {
    const m = /YLTA:\s*(.+)$/.exec((err && err.message) || '');
    return m ? m[1] : null;
  };

  /* "2026-03-14" -> "14 mars 2026" */
  window.yltaFormatDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  /* Date du jour (heure locale) au format "2026-12-09" */
  window.yltaToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  /* Un événement est « à venir » si sa date est aujourd'hui ou plus tard */
  window.yltaIsUpcoming = (evt) => !!(evt && evt.date_evenement && evt.date_evenement >= window.yltaToday());

  /* "Aujourd'hui", "Demain", "Dans 5 jours" (ou "" si passé / sans date) */
  window.yltaCountdown = (iso) => {
    if (!iso) return '';
    const jours = Math.round((new Date(iso + 'T00:00:00') - new Date(window.yltaToday() + 'T00:00:00')) / 86400000);
    if (jours < 0) return '';
    if (jours === 0) return "Aujourd'hui";
    if (jours === 1) return 'Demain';
    return `Dans ${jours} jours`;
  };

  /* Identifiant aléatoire pour nommer les fichiers envoyés */
  window.yltaUuid = () => (crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      }));
})();
