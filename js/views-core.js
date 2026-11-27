/* ============================================================
   Views — núcleo compartilhado (estado de filtros e helpers)
   ============================================================ */
'use strict';

const V = (() => {
  const VS = {
    lavoura: { q: '', safra: 'todas' },
    abastecimentos: { q: '' },
    despesas: { q: '', categoria: 'todas', origem: 'todas' },
    safras: { q: '' },
    boletos: { q: '', filtro: 'abertos' },
    fluxo: { q: '', periodo: 'todos', tipo: 'todos', origem: 'todas' },
    contratos: { q: '', filtro: 'aberto' },
    estoque: { q: '', categoria: 'todas', situacao: 'todas' },
    manutencao: { q: '', status: 'todas', tipo: 'todos', maquina: 'todas' },
    audit: { q: '', action: '', entity: '', limit: 100 },
    usuarios: { q: '' },
    checklists: { q: '' },
    relatorios: { periodo: '12m' }
  };

  const ORIGENS = [
    { key: 'lavoura', label: 'Lavoura', icon: 'sprout' },
    { key: 'bovinos', label: 'Bovinos', icon: 'cow' },
    { key: 'ovinos', label: 'Ovinos', icon: 'sheep' },
    { key: 'maquinas', label: 'Máquinas', icon: 'tractor' },
    { key: 'manutencao', label: 'Manutenção', icon: 'wrench' },
    { key: 'manual', label: 'Manual', icon: 'wallet' }
  ];

  const CUSTOS_LOTE = [
    { key: 'aquisicao', label: 'Compra de animais', curto: 'Aquisição' },
    { key: 'racao', label: 'Alimentação', curto: 'Alimentação' },
    { key: 'agua', label: 'Água', curto: 'Água' },
    { key: 'suplemento', label: 'Suplementos', curto: 'Suplementos' },
    { key: 'medicamento', label: 'Medicamentos', curto: 'Medicamentos' },
    { key: 'veterinario', label: 'Veterinário', curto: 'Veterinário' }
  ];

  const h = (value) => U.esc(value);
  const short = (value) => U.brlShort(U.n(value));
  const money = (value) => U.brl(U.n(value));

  function normalize(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function firstName(name) {
    return String(name || '').trim().split(/\s+/)[0] || '';
  }

  function signed(value, digits = 0) {
    const number = U.n(value);
    return `${number > 0 ? '+' : ''}${U.num(number, digits)}`;
  }

  function culturaCor(nome) {
    const found = Store.CULTURAS.find((c) => c.nome === nome);
    return found ? found.cor : '#98a29b';
  }

  function culturaTag(nome) {
    return `<span class="crop-tag"><span class="crop-dot" style="background:${culturaCor(nome)}"></span>${h(nome || 'Outra')}</span>`;
  }

  function categoriaBadge(categoria) {
    const cor = Store.CATEGORIAS_COR[categoria] || '#8b948d';
    return `<span class="badge" style="background:${cor}18;color:${cor}"><span class="dot" style="background:${cor}"></span>${h(categoria)}</span>`;
  }

  function origemInfo(key) {
    return ORIGENS.find((o) => o.key === key) || ORIGENS[4];
  }

  function origemTag(key) {
    const info = origemInfo(key);
    return `<span class="origin-tag ${key}">${U.icon(info.icon)}${h(info.label)}</span>`;
  }

  function statusBadge(status) {
    const map = {
      pago: { tone: 'gray', icon: 'check' },
      atrasado: { tone: 'red', icon: 'alert' },
      hoje: { tone: 'red', icon: 'clock' },
      proximo: { tone: 'amber', icon: 'clock' },
      aberto: { tone: 'green', icon: 'calendar' }
    };
    const cfg = map[status.key] || map.aberto;
    return C.badge(status.label, cfg.tone, cfg.icon);
  }

  function stackedCulturas(culturas, totalHa) {
    if (!culturas.length) {
      return `<div class="alert-empty">${U.icon('sprout')} Nenhum talhão cadastrado ainda.</div>`;
    }
    return `
      <div class="stacked">
        ${culturas.map((c) => `<span style="width:${totalHa ? (c.hectares / totalHa) * 100 : 0}%;background:${culturaCor(c.nome)}" title="${h(c.nome)}: ${U.num(c.hectares)} ha"></span>`).join('')}
      </div>
      <div class="stacked-legend">
        ${culturas.map((c) => `
          <span class="legend-item">
            <span class="legend-dot" style="background:${culturaCor(c.nome)}"></span>
            <span class="legend-label">${h(c.nome)}</span>
            <span class="legend-val">${U.num(c.hectares)} ha</span>
          </span>`).join('')}
      </div>`;
  }

  // ------------------------------------------------------------------
  // Busca nas tabelas (filtra no DOM, sem recarregar a tela)
  // ------------------------------------------------------------------
  function applySearch(input) {
    const view = input.dataset.tableSearch;
    if (VS[view]) VS[view].q = input.value;
    const card = input.closest('.card');
    const table = card ? card.querySelector('table') : null;
    if (!table) return;
    const term = normalize(input.value);
    let visible = 0;
    let total = 0;
    table.querySelectorAll('tbody tr[data-search]').forEach((row) => {
      total += 1;
      const haystack = normalize(row.dataset.search || row.textContent);
      const show = !term || haystack.includes(term);
      row.style.display = show ? '' : 'none';
      if (show) visible += 1;
    });
    const counter = card.querySelector('[data-search-count]');
    if (counter) counter.textContent = term ? `${visible} de ${total}` : `${total}`;
  }

  function afterRender() {
    document.querySelectorAll('[data-table-search]').forEach((input) => {
      const state = VS[input.dataset.tableSearch];
      if (state && state.q) {
        input.value = state.q;
        applySearch(input);
      }
    });
    // O servidor é a autoridade final; aqui apenas escondemos o que não se aplica.
    document.querySelectorAll('[data-permission]').forEach((el) => {
      const allowed = typeof Auth === 'undefined' || !Auth.can || Auth.can(el.dataset.permission);
      el.hidden = !allowed;
    });
  }

  function setFilter(view, key, value) {
    if (VS[view]) VS[view][key] = value;
  }

  // ------------------------------------------------------------------
  // Configurações da fazenda
  // ------------------------------------------------------------------
  function openSettings() {
    const db = Store.get();
    const user = typeof Api !== 'undefined' ? Api.currentUser() : null;
    const conectado = typeof Api !== 'undefined' && Api.isOnline();
    // No servidor, só a conta local de administração pode carregar o exemplo.
    const podeExemplo = !conectado || Boolean(user && !user.demo && user.provider === 'local');
    const totalRegistros = db.talhoes.length + db.safras.length + db.bovinos.length + db.ovinos.length +
      db.maquinas.length + db.abastecimentos.length + db.manutencoes.length + db.despesas.length + db.boletos.length +
      db.notas.length + db.contratos.length + db.checklists.length + db.lancamentos.length +
      db.insumos.length + db.movimentosInsumos.length;

    const body = `
      <div class="form-grid">
        ${C.formSection('Identificação da fazenda')}
        ${C.field({ label: 'Nome da fazenda', name: 'farmName', value: db.meta.farmName, required: true, placeholder: 'Ex.: Fazenda Santa Luzia' })}
        ${C.field({ label: 'Produtor responsável', name: 'owner', value: db.meta.owner, placeholder: 'Seu nome' })}
        ${C.field({ label: 'Cidade / estado', name: 'city', value: db.meta.city, placeholder: 'Ex.: Cruz Alta · RS', full: true, hint: 'Usada para localizar a fazenda e buscar a previsão do tempo.' })}

        ${C.formSection('Localização para o clima')}
        ${C.field({ label: 'Latitude', name: 'latitude', type: 'number', value: db.meta.latitude == null ? '' : db.meta.latitude, step: '0.0001', min: -90, max: 90, placeholder: '-28.6386', hint: 'Opcional. Se preenchida, tem prioridade sobre a cidade.' })}
        ${C.field({ label: 'Longitude', name: 'longitude', type: 'number', value: db.meta.longitude == null ? '' : db.meta.longitude, step: '0.0001', min: -180, max: 180, placeholder: '-53.6069' })}
        <div class="field full">
          <div class="coord-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-action="geocode-city">${U.icon('map-pin')} Localizar cidade</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="use-location">${U.icon('target')} Usar localização atual</button>
          </div>
          <span class="hint">As coordenadas deixam o clima mais preciso. Sem elas, o sistema usa a cidade informada.</span>
        </div>

        ${C.formSection('Dados e backup')}
        ${C.formNote(conectado
          ? `Você tem <strong>${totalRegistros}</strong> registros gravados no banco SQLite do servidor. O backup em arquivo continua disponível como segurança extra.`
          : `Você tem <strong>${totalRegistros}</strong> registros salvos neste navegador. Para usar o banco SQLite e o login, inicie o servidor com <code>node server.js</code>.`)}
        <div class="field full">
          <label>Backup dos dados</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" data-action="export">${U.icon('download')} Baixar backup</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="import">${U.icon('upload')} Restaurar backup</button>
            ${podeExemplo ? `<button type="button" class="btn btn-ghost btn-sm" data-action="restore-demo">${U.icon('leaf')} Restaurar exemplo</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" data-action="clear-data">${U.icon('trash')} Limpar tudo</button>
          </div>
          <span class="hint">O backup é um arquivo .json com todos os cadastros. Guarde em local seguro.</span>
        </div>

        ${conectado ? `
          ${C.formSection('Acesso e segurança')}
          <div class="field full">
            <div class="account-box">
              <span class="account-avatar">${U.esc(U.initials((user && (user.name || user.username)) || 'Produtor'))}</span>
              <span class="account-info">
                <strong>${U.esc((user && user.name) || 'Produtor')}</strong>
                <span>${U.esc((user && user.username) || '')} · sessão protegida por senha</span>
              </span>
              <span class="account-actions">
                ${typeof Auth !== 'undefined' && Auth.can('admin') ? `<button type="button" class="btn btn-ghost btn-sm" data-action="goto-close" data-route="usuarios">${U.icon('users')} Usuários</button>` : ''}
                ${typeof Auth !== 'undefined' && Auth.can('audit.read') ? `<button type="button" class="btn btn-ghost btn-sm" data-action="goto-close" data-route="auditoria">${U.icon('clock')} Auditoria</button>` : ''}
                <button type="button" class="btn btn-ghost btn-sm" data-action="open-password">${U.icon('key')} Trocar senha</button>
                <button type="button" class="btn btn-ghost btn-sm" data-action="logout">${U.icon('log-out')} Sair</button>
              </span>
            </div>
          </div>` : ''}
      </div>`;

    C.openModal({
      title: 'Configurações da fazenda',
      subtitle: conectado ? 'Identificação, localização, backup e acesso' : 'Identificação, localização e backup do sistema',
      body,
      submitLabel: 'Salvar alterações',
      onSubmit(values) {
        if (!String(values.farmName || '').trim()) throw new Error('Informe o nome da fazenda.');
        const latitude = String(values.latitude || '').trim() === '' ? null : Number(values.latitude);
        const longitude = String(values.longitude || '').trim() === '' ? null : Number(values.longitude);
        if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
          throw new Error('A latitude precisa estar entre -90 e 90.');
        }
        if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
          throw new Error('A longitude precisa estar entre -180 e 180.');
        }
        Store.setMeta({
          farmName: String(values.farmName).trim(),
          owner: String(values.owner || '').trim(),
          city: String(values.city || '').trim(),
          latitude,
          longitude
        });
        C.toast('Dados da fazenda atualizados.');
        App.render();
      }
    });
  }

  /** Troca de senha do produtor (somente no modo servidor). */
  function openPasswordModal() {
    if (typeof Api === 'undefined' || !Api.isOnline()) {
      C.toast('A troca de senha precisa do servidor local.', 'error');
      return;
    }
    const body = `
      <div class="form-grid">
        ${C.formNote('A senha protege o acesso ao banco de dados da fazenda. Use pelo menos 8 caracteres e não compartilhe com outras pessoas.')}
        ${C.field({ label: 'Senha atual', name: 'currentPassword', type: 'password', required: true, full: true, autocomplete: 'current-password' })}
        ${C.field({ label: 'Nova senha', name: 'newPassword', type: 'password', required: true, full: true, autocomplete: 'new-password', hint: 'Mínimo de 8 caracteres.' })}
        ${C.field({ label: 'Repetir a nova senha', name: 'confirmPassword', type: 'password', required: true, full: true, autocomplete: 'new-password' })}
      </div>`;
    C.openModal({
      title: 'Trocar a senha',
      subtitle: 'Atualize a senha de acesso do produtor',
      body,
      submitLabel: 'Salvar nova senha',
      onSubmit: async (values) => {
        const current = String(values.currentPassword || '');
        const next = String(values.newPassword || '');
        if (!current) throw new Error('Informe a senha atual.');
        if (next.length < 8) throw new Error('A nova senha precisa ter pelo menos 8 caracteres.');
        if (next !== String(values.confirmPassword || '')) throw new Error('As duas senhas novas não são iguais.');
        await Api.changePassword({ currentPassword: current, newPassword: next });
        C.toast('Senha atualizada. As outras sessões foram encerradas.');
      }
    });
  }

  return {
    VS, ORIGENS, CUSTOS_LOTE,
    h, short, money, normalize, firstName, signed,
    culturaCor, culturaTag, categoriaBadge, origemInfo, origemTag, statusBadge, stackedCulturas,
    applySearch, afterRender, setFilter, openSettings, openPasswordModal
  };
})();

const Views = {};
