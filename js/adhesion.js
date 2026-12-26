/* ========================================
   YLTA — Formulaire d'adhésion
   Les demandes arrivent dans le dashboard (onglet Adhésions).
   ======================================== */

const PAYS_AFRIQUE = [
  "Afrique du Sud", "Algérie", "Angola", "Bénin", "Botswana", "Burkina Faso", "Burundi",
  "Cabo Verde", "Cameroun", "Centrafrique", "Comores", "Congo", "Côte d'Ivoire", "Djibouti",
  "Égypte", "Érythrée", "Eswatini", "Éthiopie", "Gabon", "Gambie", "Ghana", "Guinée",
  "Guinée-Bissau", "Guinée équatoriale", "Kenya", "Lesotho", "Liberia", "Libye", "Madagascar",
  "Malawi", "Mali", "Maroc", "Maurice", "Mauritanie", "Mozambique", "Namibie", "Niger",
  "Nigeria", "Ouganda", "RD Congo", "Rwanda", "Sao Tomé-et-Principe", "Sénégal", "Seychelles",
  "Sierra Leone", "Somalie", "Soudan", "Soudan du Sud", "Tanzanie", "Tchad", "Togo", "Tunisie",
  "Zambie", "Zimbabwe"
];

const CV_TAILLE_MAX = 5 * 1024 * 1024;

// Lien WhatsApp de la communauté YLTA (proposé après l'envoi de la demande).
const WHATSAPP_COMMUNAUTE = 'https://whatsapp.com/channel/0029VbAE8HH8fewltM6diC1O';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('adhesionForm');
  if (!form) return;

  const status = document.getElementById('adhesionStatus');
  const button = form.querySelector('button[type="submit"]');
  const buttonText = button.innerHTML;
  const cvInput = document.getElementById('cv');
  const cvLabel = document.getElementById('cvLabel');
  const motivation = document.getElementById('motivation');
  const motivationCount = document.getElementById('motivationCount');

  // Liste des pays
  const paysSelect = document.getElementById('pays');
  [...PAYS_AFRIQUE, 'Autre (hors Afrique)'].forEach(p => paysSelect.add(new Option(p, p)));

  // Compteur de caractères
  motivation.addEventListener('input', () => {
    motivationCount.textContent = motivation.value.length;
  });

  // Fichier CV
  cvInput.addEventListener('change', () => {
    const file = cvInput.files[0];
    cvInput.setCustomValidity('');
    if (!file) {
      cvLabel.textContent = 'Cliquez pour choisir votre CV';
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      cvInput.setCustomValidity('Le CV doit être un fichier PDF.');
    } else if (file.size > CV_TAILLE_MAX) {
      cvInput.setCustomValidity('Le CV ne doit pas dépasser 5 Mo.');
    }
    cvLabel.textContent = cvInput.validationMessage || `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} Mo)`;
    cvLabel.parentElement.classList.toggle('has-error', !!cvInput.validationMessage);
    cvLabel.parentElement.classList.toggle('has-file', !cvInput.validationMessage);
  });

  const setStatus = (type, text) => {
    status.className = 'form-status ' + type;
    status.textContent = text;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (!window.yltaDb) {
      setStatus('error', "Les demandes en ligne ne sont pas encore ouvertes. Écrivez-nous à contact@ylta-africa.org.");
      return;
    }

    button.disabled = true;
    button.textContent = 'Envoi en cours…';
    setStatus('', '');

    if (window.yltaEstUnRobot(form)) {
      // On fait comme si tout allait bien : le robot ne saura pas qu'il est bloqué.
      setTimeout(() => setStatus('success', 'Merci, votre demande est bien arrivée !'), 800);
      return;
    }

    try {
      // 1. Envoi du CV (facultatif)
      let cvPath = null;
      const file = cvInput.files[0];
      if (file) {
        cvPath = window.yltaUuid() + '.pdf';
        const { error: uploadError } = await window.yltaDb.storage
          .from('cvs')
          .upload(cvPath, file, { contentType: 'application/pdf', upsert: false });
        if (uploadError) throw new Error('CV : ' + uploadError.message);
      }

      // 2. Enregistrement de la demande
      const valeur = (name) => form.elements[name].value.trim();
      const { error } = await window.yltaDb.from('adhesions').insert({
        nom_complet: valeur('nom_complet'),
        email: valeur('email'),
        telephone: valeur('telephone'),
        pays: valeur('pays'),
        ville: valeur('ville'),
        statut: valeur('statut'),
        niveau: valeur('niveau'),
        ecole: valeur('ecole'),
        competences: valeur('competences'),
        motivation: valeur('motivation'),
        cv_path: cvPath
      });
      if (error) throw error;

      // 3. Confirmation
      form.innerHTML = `
        <div class="adhesion-success">
          <div class="success-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>
          </div>
          <span class="section-label">Demande enregistrée</span>
          <h3>Merci, votre demande est bien arrivée !</h3>
          <p>L'équipe YLTA va l'étudier et vous recontactera par email ou téléphone pour la prochaine étape : <strong>les entretiens</strong>.</p>
          <div class="whatsapp-box">
            <span class="whatsapp-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3Z"/></svg></span>
            <div>
              <h4>En attendant, rejoignez la communauté YLTA</h4>
              <p>La communauté WhatsApp est ouverte à tous les passionnés de logistique et de transport : actualités, opportunités, événements. Elle ne remplace pas l'adhésion, qui est validée après les entretiens.</p>
              <a href="${WHATSAPP_COMMUNAUTE}" target="_blank" rel="noopener" class="btn btn-whatsapp">Rejoindre la communauté WhatsApp →</a>
            </div>
          </div>
          <a href="index.html" class="btn-link-home">← Retour à l'accueil</a>
        </div>`;
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      console.error('[YLTA] Adhésion :', err.message);
      setStatus('error', window.yltaMessageBase(err) ||
        "Votre demande n'a pas pu être envoyée. Vérifiez les champs et réessayez, ou écrivez-nous à contact@ylta-africa.org.");
      button.disabled = false;
      button.innerHTML = buttonText;
    }
  });
});
