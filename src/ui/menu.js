// Liste de menu navigable au clavier, à la manette et à la souris.
import { h } from './dom.js';
import { isTouch } from '../engine/device.js';
import { sfx } from '../audio/audio.js';

export class MenuList {
  constructor(items, { onBack = null, className = '', tapToPreview = false } = {}) {
    this.items = items = items.filter(Boolean);
    this.onBack = onBack;
    this.index = Math.max(0, items.findIndex((i) => !i.disabled));
    this.el = h('div', { class: 'menu ' + className });
    this.rows = items.map((it, i) => {
      const row = h('button', { class: 'menu-item' + (it.big ? ' big' : ''), type: 'button' });
      // Souris seulement : au doigt, iOS prendrait ce survol pour le toucher et
      // avalerait le premier appui.
      row.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; if (this.index !== i) { this.index = i; sfx.move(); this.render(); } });
      row.addEventListener('click', (e) => {
        const seen = this.index === i;
        this.index = i;
        if (tapToPreview && isTouch && !seen) { sfx.move(); this.render(); return; }
        if (it.options) {
          const r = row.getBoundingClientRect();
          this.change(e.clientX < r.left + r.width * 0.5 ? -1 : 1);
        } else this.select();
      });
      this.el.appendChild(row);
      return row;
    });
    this.render();
  }

  get current() { return this.items[this.index]; }

  render() {
    this.items.forEach((it, i) => {
      const row = this.rows[i];
      row.className = 'menu-item' + (it.big ? ' big' : '') + (i === this.index ? ' focus' : '') + (it.disabled ? ' disabled' : '') + (it.options ? ' option' : '');
      row.innerHTML = '';
      if (it.icon) row.appendChild(h('span', { class: 'mi-icon', html: it.icon }));
      row.appendChild(h('span', { class: 'mi-label' }, it.label));
      if (it.options) {
        const val = it.options[it.value];
        const locked = it.isLocked && it.isLocked(it.value);
        row.appendChild(h('span', { class: 'mi-value' + (locked ? ' locked' : '') }, h('i', { class: 'arr' }, '◀'), h('b', {}, locked ? '🔒 ' + val : val), h('i', { class: 'arr' }, '▶')));
      } else if (it.badge) row.appendChild(h('span', { class: 'mi-badge' }, it.badge));
      if (it.sub && i === this.index) row.appendChild(h('span', { class: 'mi-sub' }, it.sub));
    });
  }

  move(d) {
    const n = this.items.length;
    let i = this.index;
    for (let k = 0; k < n; k++) {
      i = (i + d + n) % n;
      if (!this.items[i].hidden) break;
    }
    if (i !== this.index) { this.index = i; sfx.move(); this.render(); if (this.el.closest('.ol-menu')) this.rows[i].scrollIntoView({ block: 'nearest' }); }
  }

  change(d) {
    const it = this.current;
    if (!it.options || it.disabled) return;
    it.value = (it.value + d + it.options.length) % it.options.length;
    sfx.move();
    it.onChange && it.onChange(it.value);
    this.render();
  }

  select() {
    const it = this.current;
    if (it.disabled) { sfx.locked(); return; }
    if (it.options) { this.change(1); return; }
    sfx.confirm();
    it.onSelect && it.onSelect();
  }

  handle(ev) {
    switch (ev.type) {
      case 'up': this.move(-1); break;
      case 'down': this.move(1); break;
      case 'left': this.change(-1); break;
      case 'right': this.change(1); break;
      case 'confirm': this.select(); break;
      case 'back': if (this.onBack) { sfx.back(); this.onBack(); } break;
      default:
    }
  }
}
