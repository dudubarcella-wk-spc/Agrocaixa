/* ============================================================
   Componentes de interface — modais, campos, avisos e gráficos
   ============================================================ */
'use strict';

const C = (() => {
  const root = () => document.getElementById('modalRoot');
  let lastFocus = null;
  let escBound = false;

  function ensureEsc() {
    if (escBound) return;
    escBound = true;
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && root().children.length) closeModal();
    });
  }

  function closeModal() {
    const container = root();
    container.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }
  }

  function openModal(opts) {
    ensureEsc();
    const {
      title = '',
      subtitle = '',
      body = '',
      submitLabel = 'Salvar',
      cancelLabel = 'Cancelar',
      onSubmit = null,
      size = '',
      danger = false,
      footerLeft = '',
      hideSubmit = false
    } = opts || {};

    lastFocus = document.activeElement;
    const container = root();
    container.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal ${size ? `modal--${size}` : ''}" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
          <div class="modal-head">
            <div>
              <h2 id="modalTitle">${U.esc(title)}</h2>
              ${subtitle ? `<p>${U.esc(subtitle)}</p>` : ''}
            </div>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="Fechar">
              ${U.icon('x')}
            </button>
          </div>
          <form id="modalForm" novalidate>
            <div class="modal-body">${body}</div>
            <div class="modal-foot">
              ${footerLeft ? `<div class="danger-note">${footerLeft}</div>` : ''}
              <button type="button" class="btn btn-ghost" data-action="close-modal">${U.esc(cancelLabel)}</button>
              ${hideSubmit ? '' : `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${U.esc(submitLabel)}</button>`}
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.style.overflow = 'hidden';

    const backdrop = container.querySelector('[data-modal-backdrop]');
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });

    const form = container.querySelector('#modalForm');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (onSubmit) {
        const button = form.querySelector('button[type="submit"]');
        const original = button ? button.innerHTML : '';
        if (button) { button.disabled = true; button.style.opacity = '0.7'; }
        try {
          const values = Object.fromEntries(new FormData(form).entries());
          const result = await onSubmit(values, form);
          if (result === false) {
            if (button) { button.disabled = false; button.style.opacity = ''; button.innerHTML = original; }
            return;
          }
          closeModal();
        } catch (error) {
          console.error(error);
          toast(error.message || 'Não foi possível salvar.', 'error');
          if (button) { button.disabled = false; button.style.opacity = ''; button.innerHTML = original; }
        }
      } else {
        closeModal();
      }
    });

    setTimeout(() => {
      const first = form.querySelector('input:not([type="hidden"]), select, textarea');
      if (first) first.focus({ preventScroll: true });
    }, 60);
  }

  function confirm(opts) {
    ensureEsc();
    const {
      title = 'Confirmar ação',
      message = '',
      note = '',
      confirmLabel = 'Confirmar',
      cancelLabel = 'Cancelar',
      danger = true,
      onConfirm = () => {}
    } = opts || {};

    lastFocus = document.activeElement;
    const container = root();
    container.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal modal--sm" role="alertdialog" aria-modal="true" aria-labelledby="confirmTitle">
          <div class="modal-head">
            <div><h2 id="confirmTitle">${U.esc(title)}</h2></div>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="Fechar">${U.icon('x')}</button>
          </div>
          <div class="confirm-body">
            <p class="confirm-text">${message}</p>
            ${note ? `<p class="confirm-note">${U.esc(note)}</p>` : ''}
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-ghost" data-action="close-modal">${U.esc(cancelLabel)}</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmBtn">${U.esc(confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;
    document.body.style.overflow = 'hidden';
    const backdrop = container.querySelector('[data-modal-backdrop]');
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    container.querySelector('#confirmBtn').addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
    setTimeout(() => {
      const btn = container.querySelector('#confirmBtn');
      if (btn) btn.focus({ preventScroll: true });
    }, 60);
  }

  function toast(message, type = 'success') {
    const holder = document.getElementById('toastRoot');
    if (!holder) return;
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'error' : ''}`;
    el.innerHTML = `${U.icon(type === 'error' ? 'alert' : 'check')}<span>${U.esc(message)}</span>`;
    holder.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 220);
    }, 3400);
    while (holder.children.length > 3) holder.firstElementChild.remove();
  }

  // ------------------------------------------------------------------
  // Campos de formulário
  // ------------------------------------------------------------------
  function field(opts) {
    const {
      label, name, type = 'text', value = '', placeholder = '', required = false,
      options = [], hint = '', full = false, min, max, step, rows = 3, prefix,
      autocomplete = 'off', inputmode
    } = opts;
    const id = `f_${name}`;
    const req = required ? '<span class="req">*</span>' : '';
    const labelHtml = label ? `<label for="${id}">${label}${req}</label>` : '';
    const hintHtml = hint ? `<span class="hint">${hint}</span>` : '';
    const attrs = [
      `name="${name}"`, `id="${id}"`,
      required ? 'required' : '',
      min !== undefined ? `min="${min}"` : '',
      max !== undefined ? `max="${max}"` : '',
      step !== undefined ? `step="${step}"` : '',
      autocomplete !== 'off' ? `autocomplete="${autocomplete}"` : '',
      inputmode ? `inputmode="${inputmode}"` : ''
    ].filter(Boolean).join(' ');

    let control;
    if (type === 'select') {
      const optionHtml = options.map((opt) => {
        const optValue = typeof opt === 'string' ? opt : opt.value;
        const optLabel = typeof opt === 'string' ? opt : opt.label;
        return `<option value="${U.esc(optValue)}" ${String(value) === String(optValue) ? 'selected' : ''}>${U.esc(optLabel)}</option>`;
      }).join('');
      control = `<select ${attrs}>${optionHtml}</select>`;
    } else if (type === 'textarea') {
      control = `<textarea ${attrs} rows="${rows}" placeholder="${U.esc(placeholder)}">${U.esc(value)}</textarea>`;
    } else {
      const input = `<input type="${type}" ${attrs} value="${U.esc(value)}" placeholder="${U.esc(placeholder)}">`;
      control = prefix ? `<div class="input-prefix"><span>${U.esc(prefix)}</span>${input}</div>` : input;
    }

    return `<div class="field ${full ? 'full' : ''}">${labelHtml}${control}${hintHtml}</div>`;
  }

  function formSection(title) {
    return `<div class="form-section">${U.esc(title)}</div>`;
  }

  function formNote(text) {
    return `<div class="form-note">${text}</div>`;
  }

  // ------------------------------------------------------------------
  // Peças de conteúdo
  // ------------------------------------------------------------------
  function badge(text, tone = '', iconName = '') {
    return `<span class="badge ${tone ? `badge--${tone}` : ''}">${iconName ? U.icon(iconName) : ''}${U.esc(text)}</span>`;
  }

  function originTag(label, key, iconName) {
    return `<span class="origin-tag ${key || ''}">${iconName ? U.icon(iconName) : ''}${U.esc(label)}</span>`;
  }

  function empty(opts) {
    const { icon = 'leaf', title = '', text = '', action = '' } = opts || {};
    return `
      <div class="empty">
        <div class="empty-ic">${U.icon(icon)}</div>
        <h3>${U.esc(title)}</h3>
        <p>${U.esc(text)}</p>
        ${action}
      </div>`;
  }

  function stat(opts) {
    const { label, value, sub = '', icon = 'trend-up', tone = '', accent = false, raw = false, foot = '' } = opts;
    return `
      <div class="stat ${accent ? 'stat--accent' : ''}">
        <div class="stat-top">
          <span class="stat-label">${U.esc(label)}</span>
          <span class="stat-icon ${tone}">${U.icon(icon)}</span>
        </div>
        <div class="stat-value">${raw ? value : U.esc(value)}</div>
        <div class="stat-foot">${sub || foot || ''}</div>
      </div>`;
  }

  function card(opts) {
    const { title = '', subtitle = '', actions = '', body = '', flush = false, id = '' } = opts || {};
    return `
      <section class="card" ${id ? `id="${id}"` : ''}>
        ${(title || actions) ? `
          <div class="card-head">
            <div>
              ${title ? `<h2>${U.esc(title)}</h2>` : ''}
              ${subtitle ? `<p>${U.esc(subtitle)}</p>` : ''}
            </div>
            ${actions ? `<div class="card-actions">${actions}</div>` : ''}
          </div>` : ''}
        <div class="card-body ${flush ? 'flush' : ''}">${body}</div>
      </section>`;
  }

  // ------------------------------------------------------------------
  // Gráficos
  // ------------------------------------------------------------------
  function donut(items, total, centerLabel = 'Total') {
    const list = (items || []).filter((item) => item.valor > 0);
    if (!list.length || !total) {
      return `
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(#e9e6db 0 100%)">
            <div class="donut-center"><span>${U.esc(centerLabel)}</span><strong>R$ 0</strong></div>
          </div>
          <div class="legend"><span class="text-muted" style="font-size:12px">Nenhuma despesa lançada ainda.</span></div>
        </div>`;
    }

    let visible = list.slice(0, 5);
    if (list.length > 5) {
      const others = list.slice(5);
      visible = visible.concat([{
        categoria: 'Demais categorias',
        valor: U.sum(others, (item) => item.valor),
        pct: U.sum(others, (item) => item.pct),
        cor: '#cfcabd'
      }]);
    }

    let cursor = 0;
    const stops = visible.map((item) => {
      const start = cursor;
      const share = total ? (item.valor / total) * 100 : 0;
      cursor += share;
      return `${item.cor} ${start}% ${cursor}%`;
    }).join(', ');

    return `
      <div class="donut-wrap">
        <div class="donut" style="background:conic-gradient(${stops})">
          <div class="donut-center"><span>${U.esc(centerLabel)}</span><strong>${U.brlShort(total)}</strong></div>
        </div>
        <div class="legend">
          ${visible.map((item) => `
            <div class="legend-item">
              <span class="legend-dot" style="background:${item.cor}"></span>
              <span class="legend-label">${U.esc(item.categoria)}</span>
              <span class="legend-val">${U.brlShort(item.valor)}</span>
              <span class="legend-pct">${U.num(item.pct)}%</span>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function cmpBars(items, maxOverride) {
    const max = maxOverride || Math.max(
      1,
      ...items.map((item) => Math.max(U.n(item.receita), U.n(item.custo)))
    );
    return `
      <div class="cmp">
        ${items.map((item) => {
          const receita = U.n(item.receita);
          const custo = U.n(item.custo);
          return `
            <div class="cmp-row">
              <div class="cmp-head">
                <strong>${U.esc(item.nome)}</strong>
                <span>${receita > 0 ? `${U.brlShort(receita)} × ${U.brlShort(custo)}` : `Custo ${U.brlShort(custo)}`}</span>
              </div>
              <div class="cmp-tracks">
                <div class="cmp-track">
                  <span class="cmp-tag r">Rec.</span>
                  <div class="cmp-track" style="flex:1">
                    <span class="cmp-bar" style="width:${Math.max(2, (receita / max) * 100)}%"></span>
                  </div>
                </div>
                <div class="cmp-track">
                  <span class="cmp-tag r">Custo</span>
                  <div class="cmp-track" style="flex:1">
                    <span class="cmp-bar cost" style="width:${Math.max(custo > 0 ? 2 : 0, (custo / max) * 100)}%"></span>
                  </div>
                </div>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  function barList(items, formatter = (v) => U.brlShort(v)) {
    const max = Math.max(1, ...items.map((item) => U.n(item.valor)));
    return `
      <div class="bars">
        ${items.map((item) => `
          <div class="bar-row">
            <span class="bar-label">${U.esc(item.label)}</span>
            <div class="bar-track">
              <div class="bar-fill ${item.tone || ''}" style="width:${Math.max(2, (U.n(item.valor) / max) * 100)}%"></div>
            </div>
            <span class="bar-val">${formatter(item.valor)}</span>
          </div>`).join('')}
      </div>`;
  }

  return {
    openModal, closeModal, confirm, toast,
    field, formSection, formNote,
    badge, originTag, empty, stat, card, donut, cmpBars, barList
  };
})();
