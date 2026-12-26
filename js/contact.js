/* ========================================
   YLTA — Formulaire de contact
   Les messages arrivent dans le dashboard (onglet Messages).
   ======================================== */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('contactForm');
  if (!form) return;

  const status = document.getElementById('contactStatus');
  const subject = document.getElementById('subject');
  const hint = document.getElementById('adhesionHint');
  const button = form.querySelector('button[type="submit"]');
  const buttonText = button.innerHTML;

  const setStatus = (type, text) => {
    status.className = 'form-status ' + type;
    status.textContent = text;
  };

  subject.addEventListener('change', () => {
    hint.hidden = subject.value !== 'adhesion';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!window.yltaDb) {
      setStatus('error', "L'envoi en ligne n'est pas encore disponible. Écrivez-nous à contact@ylta-africa.org.");
      return;
    }

    if (window.yltaEstUnRobot(form)) {
      // On fait comme si tout allait bien : le robot ne saura pas qu'il est bloqué.
      form.reset();
      setStatus('success', 'Merci ! Votre message a bien été envoyé. Nous vous répondrons rapidement.');
      return;
    }

    button.disabled = true;
    button.textContent = 'Envoi en cours…';
    setStatus('', '');

    const sujetLabel = subject.value ? subject.options[subject.selectedIndex].text : null;

    const champ = (name) => form.elements.namedItem(name).value.trim();
    const { error } = await window.yltaDb.from('messages').insert({
      nom: champ('name'),
      email: champ('email'),
      sujet: sujetLabel,
      message: champ('message')
    });

    button.disabled = false;
    button.innerHTML = buttonText;

    if (error) {
      console.error('[YLTA] Message :', error.message);
      setStatus('error', window.yltaMessageBase(error) ||
        "Le message n'a pas pu être envoyé. Vérifiez les champs ou écrivez-nous à contact@ylta-africa.org.");
      return;
    }

    form.reset();
    hint.hidden = true;
    setStatus('success', 'Merci ! Votre message a bien été envoyé. Nous vous répondrons rapidement.');
  });
});
