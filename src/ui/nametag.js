// Pseudo modifiable : le nom du joueur et un crayon qui ouvre la saisie sur place.
import { h } from './dom.js';
import { presence } from './contacts.js';
import { profile } from '../meta/profile.js';
import { ranked } from '../meta/ranked.js';
import { rankOnline } from '../net/rankonline.js';
import { sfx } from '../audio/audio.js';

const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

// Enregistre le pseudo partout : appareil, amis connectés, classement en ligne.
export function saveName(n) {
  const name = profile.setName(n);
  presence.beat();
  const sent = rankOnline.rename(ranked.pts);
  return { name, sent };
}

// onClose() : saisie finie, enregistrée ou non.
// onSaved(sent) : sent se résout quand le classement en ligne est à jour.
export function nameTag({ onSaved = null, onClose = null } = {}) {
  const el = h('div', { class: 'nt' });
  const tag = { el, editing: false, edit, show };

  function show() {
    tag.editing = false;
    const chosen = !!profile.get().name;
    const btn = h('button', { class: 'nt-btn' + (chosen ? '' : ' todo'), type: 'button', title: 'Changer de pseudo', 'aria-label': 'Changer de pseudo' },
      h('span', { class: 'nt-name' }, chosen ? profile.name : 'Choisis ton pseudo'), h('i', { class: 'nt-pen', html: PENCIL }));
    btn.addEventListener('click', () => { sfx.confirm(); edit(); });
    el.replaceChildren(btn);
  }

  function edit() {
    if (tag.editing) return;
    tag.editing = true;
    const field = h('input', { class: 'ct-input', maxlength: '16', placeholder: 'Ton pseudo', 'aria-label': 'Ton pseudo', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    field.value = profile.get().name;
    const ok = h('button', { class: 'ol-copy', type: 'button' }, 'OK');
    const close = (save) => {
      if (!tag.editing) return;
      const before = profile.get().name;
      // Champ vide : on garde l'ancien pseudo.
      const res = save && field.value.trim() && field.value !== before ? saveName(field.value) : null;
      show();
      if (onClose) onClose();
      if (res && res.name !== before && onSaved) onSaved(res.sent);
    };
    field.addEventListener('keydown', (e) => {
      if (e.repeat || e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); close(true); }
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
    });
    field.addEventListener('blur', () => close(true));
    ok.addEventListener('click', () => close(true));
    el.replaceChildren(field, ok);
    field.focus();
    field.select();
  }

  show();
  return tag;
}
