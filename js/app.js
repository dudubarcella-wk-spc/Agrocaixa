/* ============================================================
   App — rotas, navegação e ações globais
   ============================================================ */
'use strict';

const App = (() => {
  const ROUTES = {
    inicio: { title: 'Visão geral', render: () => Views.dashboard() },
    lavoura: { title: 'Lavoura', render: () => Views.lavoura() },
    safras: { title: 'Safras', render: () => Views.safras() },
    bovinos: { title: 'Bovinos', render: () => Views.rebanho('bovinos') },
    ovinos: { title: 'Ovinos', render: () => Views.rebanho('ovinos') },
    maquinas: { title: 'Máquinas', render: () => Views.maquinas() },
    manutencao: { title: 'Manutenção preventiva', render: () => Views.manutencao() },
    despesas: { title: 'Despesas', render: () => Views.despesas() },
    boletos: { title: 'Boletos', render: () => Views.boletos() },
    'fluxo-caixa': { title: 'Fluxo de caixa', render: () => Views.fluxoCaixa() },
    contratos: { title: 'Comercialização', render: () => Views.contratos() },
    estoque: { title: 'Estoque de insumos', render: () => Views.estoque() },
    relatorios: { title: 'Relatórios', render: () => Views.relatorios() },
    ambiental: { title: 'Ambiental / CAR', render: () => Views.ambiental() },
    checklists: { title: 'Checklists', render: () => Views.checklists() },
    nfce: { title: 'NFC-e / SEFAZ', render: () => Views.nfce.view() },
    usuarios: { title: 'Usuários e permissões', render: () => Views.usuarios() },
    auditoria: { title: 'Trilha de auditoria', render: () => Views.auditoria() }
  };

  function currentRoute() {
    const hash = location.hash.replace(/^#\/?/, '').split('?')[0];
    return ROUTES[hash] ? hash : 'inicio';
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  let renderSeq = 0;

  async function render(options = {}) {
    const route = currentRoute();
    const seq = ++renderSeq;
    const view = document.getElementById('view');
    let html = '';
    try {
      const result = ROUTES[route].render();
      if (result && typeof result.then === 'function') html = await result;
      else html = result;
    } catch (error) {
      console.error(error);
      html = `
        <div class="card" style="margin-top:20px">
          <div class="empty">
            <div class="empty-ic">${U.icon('alert')}</div>
            <h3>Não foi possível carregar esta tela</h3>
            <p>${U.esc(error.message || 'Erro inesperado.')}</p>
            <button class="btn btn-primary" data-action="reload-app">Recarregar</button>
          </div>
        </div>`;
    }
    // Uma navegação mais recente cancela a conclusão desta renderização.
    if (seq !== renderSeq || !view) return;
    view.innerHTML = html;
    updateChrome(route);
    V.afterRender();
    if (Views.afterRender) Views.afterRender(route);
    if (options.scroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateChrome(route) {
    const db = Store.get();
    const r = Store.resumo();
    const pageTitle = document.getElementById('pageTitle');
    const farmName = document.getElementById('farmName');
    const farmCity = document.getElementById('farmCity');
    const farmAvatar = document.getElementById('farmAvatar');
    const todayLabel = document.getElementById('todayLabel');
    const lastSaved = document.getElementById('lastSaved');
    const badge = document.getElementById('boletosBadge');

    if (pageTitle) pageTitle.textContent = ROUTES[route].title;
    document.title = `${ROUTES[route].title} · AgroCaixa`;

    if (farmName) farmName.textContent = db.meta.farmName || 'Minha Fazenda';
    if (farmCity) farmCity.textContent = db.meta.city || 'Configurar fazenda';
    if (farmAvatar) farmAvatar.textContent = U.initials(db.meta.farmName || 'AgroCaixa');
    if (todayLabel) todayLabel.textContent = U.todayLabel();

    if (badge) {
      const pendentes = r.boletos.abertoQtd;
      badge.textContent = pendentes;
      badge.hidden = pendentes === 0;
      badge.title = `${pendentes} ${U.plural(pendentes, 'boleto em aberto', 'boletos em aberto')}`;
    }

    if (lastSaved) {
      const updated = db.meta.updatedAt ? new Date(db.meta.updatedAt) : new Date();
      const hora = `${String(updated.getHours()).padStart(2, '0')}:${String(updated.getMinutes()).padStart(2, '0')}`;
      lastSaved.textContent = `Dados salvos em ${U.fmtDate(U.toISO(new Date(updated)))} às ${hora}`;
    }

    document.querySelectorAll('.nav-item').forEach((link) => {
      const active = link.dataset.route === route;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  // ------------------------------------------------------------------
  // Sidebar e menu rápido
  // ------------------------------------------------------------------
  function toggleSidebar(open) {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const shouldOpen = open === undefined ? !sidebar.classList.contains('open') : open;
    sidebar.classList.toggle('open', shouldOpen);
    overlay.classList.toggle('show', shouldOpen);
  }

  function closeQuickMenu() {
    const menu = document.getElementById('quickMenu');
    const button = document.getElementById('quickAddBtn');
    if (menu) menu.hidden = true;
    if (button) button.setAttribute('aria-expanded', 'false');
  }

  // ------------------------------------------------------------------
  // Backup
  // ------------------------------------------------------------------
  function exportBackup() {
    U.download(`agrocaixa-backup-${U.todayISO()}.json`, Store.exportar());
    C.toast('Backup baixado. Guarde o arquivo em local seguro.');
  }

  async function importBackup(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await Store.importar(String(reader.result));
        render();
        C.toast(result && result.snapshot
          ? 'Backup restaurado. Criamos um ponto para voltar atrás, se precisar.'
          : 'Backup restaurado com sucesso.');
      } catch (error) {
        C.toast(error.message || 'Não foi possível restaurar o backup.', 'error');
      }
    };
    reader.onerror = () => C.toast('Não foi possível ler o arquivo.', 'error');
    reader.readAsText(file);
  }

  function confirmClear() {
    C.closeModal();
    C.confirm({
      title: 'Começar do zero',
      message: 'Limpar todos os dados de exemplo e começar a cadastrar a sua fazenda?',
      note: 'Talhões, lotes, máquinas, abastecimentos, despesas e boletos serão apagados. Baixe um backup antes, se precisar.',
      confirmLabel: 'Limpar todos os dados',
      onConfirm() {
        Store.clearAll(true);
        render({ scroll: true });
        C.toast('Tudo limpo. Agora é só cadastrar a sua fazenda.');
      }
    });
  }

  function confirmRestoreDemo() {
    C.closeModal();
    const user = typeof Api !== 'undefined' ? Api.currentUser() : null;
    if (typeof Api !== 'undefined' && Api.isOnline() && !(user && !user.demo && user.provider === 'local')) {
      C.toast('Os dados de exemplo só podem ser carregados pelo administrador.', 'error');
      return;
    }
    C.confirm({
      title: 'Restaurar dados de exemplo',
      message: 'Substituir os dados atuais pelos dados de exemplo?',
      note: 'Tudo o que você cadastrou será perdido. Baixe um backup antes, se precisar.',
      confirmLabel: 'Restaurar exemplo',
      danger: false,
      onConfirm() {
        Store.restoreDemo();
        go('#/inicio');
        render({ scroll: true });
        C.toast('Dados de exemplo restaurados.');
      }
    });
  }

  function confirmLogout() {
    C.closeModal();
    C.confirm({
      title: 'Sair da conta',
      message: 'Fechar a sessão neste dispositivo?',
      note: 'Os dados continuam no banco SQLite. Para entrar de novo, você vai precisar do usuário e da senha.',
      confirmLabel: 'Sair agora',
      onConfirm: async () => {
        try {
          await Api.logout();
        } catch (error) {
          console.warn('Não foi possível encerrar a sessão no servidor.', error);
        }
        try {
          localStorage.removeItem(Store.KEY);
        } catch { /* ignora */ }
        location.hash = '#/inicio';
        location.reload();
      }
    });
  }

  async function geocodeCity() {
    const cityInput = document.getElementById('f_city');
    const latInput = document.getElementById('f_latitude');
    const lonInput = document.getElementById('f_longitude');
    if (!cityInput || !latInput || !lonInput) return;
    const city = String(cityInput.value || '').trim();
    if (!city) {
      C.toast('Informe a cidade antes de localizar.', 'error');
      cityInput.focus();
      return;
    }
    if (!Api.isOnline()) {
      C.toast('A busca de localização precisa do servidor local.', 'error');
      return;
    }
    try {
      C.toast('Localizando a cidade...');
      const place = await Api.geocode(city);
      latInput.value = Number(place.latitude).toFixed(4);
      lonInput.value = Number(place.longitude).toFixed(4);
      cityInput.value = [place.name, place.admin1].filter(Boolean).join(' · ');
      C.toast('Coordenadas encontradas. Salve para atualizar o clima.');
    } catch (error) {
      C.toast(error.message || 'Não foi possível localizar a cidade.', 'error');
    }
  }

  function useLocation() {
    const latInput = document.getElementById('f_latitude');
    const lonInput = document.getElementById('f_longitude');
    if (!latInput || !lonInput) return;
    if (!navigator.geolocation) {
      C.toast('Este navegador não oferece localização.', 'error');
      return;
    }
    C.toast('Pedindo a localização do dispositivo...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        latInput.value = position.coords.latitude.toFixed(4);
        lonInput.value = position.coords.longitude.toFixed(4);
        C.toast('Localização capturada. Salve para atualizar o clima.');
      },
      () => C.toast('Não foi possível obter a localização. Informe as coordenadas manualmente.', 'error'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  // ------------------------------------------------------------------
  // Ações
  // ------------------------------------------------------------------
  function openAbastecimento(maquinaId) {
    if (!Store.get().maquinas.length) {
      C.toast('Cadastre uma máquina antes de registrar abastecimentos.', 'error');
      Views.openMaquinaModal();
      return;
    }
    Views.openAbastecimentoModal(null, maquinaId);
  }

  function openManutencao(maquinaId) {
    if (!Store.get().maquinas.length) {
      C.toast('Cadastre uma máquina antes de abrir uma ordem de serviço.', 'error');
      Views.openMaquinaModal();
      return;
    }
    Views.openManutencaoModal(null, maquinaId);
  }

  function openOrigin(origin, refId) {
    switch (origin) {
      case 'lavoura':
        go('#/lavoura');
        Views.openTalhaoModal(refId);
        break;
      case 'bovinos':
        go('#/bovinos');
        Views.openLoteModal('bovinos', refId);
        break;
      case 'ovinos':
        go('#/ovinos');
        Views.openLoteModal('ovinos', refId);
        break;
      case 'maquinas':
        go('#/maquinas');
        Views.openAbastecimentoModal(refId);
        break;
      case 'manutencao':
        go('#/manutencao');
        Views.openManutencaoModal(refId);
        break;
      case 'manual':
        go('#/despesas');
        Views.openDespesaModal(refId);
        break;
      default:
        go('#/despesas');
    }
  }

  function openFluxoOrigin(origin, refId) {
    switch (origin) {
      case 'despesa':
        go('#/despesas');
        Views.openDespesaModal(refId);
        break;
      case 'boleto':
        go('#/boletos');
        Views.openBoletoModal(refId);
        break;
      case 'contrato':
        go('#/contratos');
        Views.openContratoModal(refId);
        break;
      case 'lancamento':
        Views.openLancamentoModal(refId);
        break;
      case 'manutencao':
        go('#/manutencao');
        Views.openManutencaoModal(refId);
        break;
      default:
        go('#/fluxo-caixa');
    }
  }

  function handleAction(action, el) {
    const id = el.dataset.id;
    const kind = el.dataset.kind;
    closeQuickMenu();

    switch (action) {
      case 'close-modal': C.closeModal(); break;
      case 'reload-app': location.reload(); break;

      case 'open-settings': V.openSettings(); break;
      case 'open-password': V.openPasswordModal(); break;
      case 'logout': confirmLogout(); break;
      case 'geocode-city': geocodeCity(); break;
      case 'use-location': useLocation(); break;
      case 'refresh-weather': Views.integracoes.carregarClima(true); break;
      case 'refresh-market': Views.integracoes.carregarMercado(true); break;
      case 'export': exportBackup(); break;
      case 'import': document.getElementById('importFile').click(); break;
      case 'clear-data':
      case 'demo-clear': confirmClear(); break;
      case 'restore-demo': confirmRestoreDemo(); break;
      case 'hide-demo':
        Store.setMeta({ demo: false });
        render();
        C.toast('Aviso ocultado. Os dados de exemplo continuam disponíveis.');
        break;

      case 'new-talhao': Views.openTalhaoModal(); break;
      case 'edit-talhao': Views.openTalhaoModal(id); break;
      case 'delete-talhao': Views.deleteTalhao(id); break;

      case 'new-safra': Views.openSafraModal(); break;
      case 'edit-safra': Views.openSafraModal(id); break;
      case 'delete-safra': Views.deleteSafra(id); break;
      case 'safra-detail': Views.openSafraDetail(id); break;
      case 'ver-safra-lavoura':
        V.setFilter('lavoura', 'safra', el.dataset.safra || 'todas');
        go('#/lavoura');
        break;

      case 'new-bovino': Views.openLoteModal('bovinos'); break;
      case 'new-ovino': Views.openLoteModal('ovinos'); break;
      case 'edit-lote': Views.openLoteModal(kind, id); break;
      case 'delete-lote': Views.deleteLote(kind, id); break;
      case 'pesar-lote': Views.openPesagemModal(kind, id); break;

      case 'new-maquina': Views.openMaquinaModal(); break;
      case 'edit-maquina': Views.openMaquinaModal(id); break;
      case 'delete-maquina': Views.deleteMaquina(id); break;
      case 'new-abastecimento': openAbastecimento(); break;
      case 'abastecer': openAbastecimento(id); break;
      case 'edit-abastecimento': Views.openAbastecimentoModal(id); break;
      case 'delete-abastecimento': Views.deleteAbastecimento(id); break;

      case 'new-manutencao': openManutencao(); break;
      case 'edit-manutencao': Views.openManutencaoModal(id); break;
      case 'concluir-manutencao': Views.concluirManutencao(id); break;
      case 'reabrir-manutencao': Views.reabrirManutencao(id); break;
      case 'delete-manutencao': Views.deleteManutencao(id); break;
      case 'manutencao-csv': Views.exportarManutencaoCsv(); break;
      case 'reset-manutencao':
        V.VS.manutencao = { q: '', status: 'todas', tipo: 'todos', maquina: 'todas' };
        render();
        break;

      case 'new-despesa': Views.openDespesaModal(); break;
      case 'edit-despesa': Views.openDespesaModal(id); break;
      case 'delete-despesa': Views.deleteDespesa(id); break;
      case 'reset-despesas':
        V.VS.despesas = { q: '', categoria: 'todas', origem: 'todas' };
        render();
        break;

      case 'new-boleto': Views.openBoletoModal(); break;
      case 'edit-boleto': Views.openBoletoModal(id); break;
      case 'delete-boleto': Views.deleteBoleto(id); break;
      case 'pay-boleto': Views.pagarBoleto(id); break;
      case 'unpay-boleto': Views.desmarcarBoleto(id); break;
      case 'filter-boletos':
        V.setFilter('boletos', 'filtro', el.dataset.value);
        render();
        break;

      case 'fluxo-settings': Views.openFluxoSettings(); break;
      case 'fluxo-csv': Views.exportarFluxoCsv(); break;
      case 'fluxo-print': Views.imprimirFluxo(); break;
      case 'new-lancamento': Views.openLancamentoModal(); break;
      case 'edit-lancamento': Views.openLancamentoModal(id); break;
      case 'delete-lancamento': Views.deleteLancamento(id); break;
      case 'open-fluxo-origin': openFluxoOrigin(el.dataset.origin, el.dataset.ref); break;
      case 'reset-fluxo':
        V.VS.fluxo = { q: '', periodo: 'todos', tipo: 'todos', origem: 'todas' };
        render();
        break;

      case 'open-origin': openOrigin(el.dataset.origin, el.dataset.ref); break;

      case 'new-contrato': Views.openContratoModal(); break;
      case 'edit-contrato': Views.openContratoModal(id); break;
      case 'deliver-contrato': Views.marcarContratoEntregue(id); break;
      case 'receive-contrato': Views.registrarRecebimentoContrato(id); break;
      case 'delete-contrato': Views.deleteContrato(id); break;
      case 'reset-contratos':
        V.VS.contratos = { q: '', filtro: 'todos' };
        render();
        break;

      case 'open-ambiental': Views.openAmbientalModal(); break;

      case 'new-checklist': Views.openChecklistModal(); break;
      case 'edit-checklist': Views.openChecklistModal(id); break;
      case 'delete-checklist': Views.deleteChecklist(id); break;

      case 'new-insumo': Views.openInsumoModal(); break;
      case 'edit-insumo': Views.openInsumoModal(id); break;
      case 'delete-insumo': Views.deleteInsumo(id); break;
      case 'movimento-insumo': Views.openMovimentoModal(id); break;
      case 'estoque-csv': Views.exportarEstoqueCsv(); break;
      case 'reset-estoque':
        V.VS.estoque = { q: '', categoria: 'todas', situacao: 'todas' };
        render();
        break;

      case 'report-csv': Views.exportarRelatorioCsv(); break;
      case 'report-print': Views.imprimirRelatorio(); break;
      case 'snapshot-create': Views.openSnapshotModal(); break;
      case 'snapshot-restore': Views.restaurarSnapshot(id); break;
      case 'snapshot-delete': Views.excluirSnapshot(id); break;

      case 'new-user': Views.openUserModal(); break;
      case 'edit-user': Views.openUserModal(id); break;
      case 'delete-user': Views.deleteUser(id); break;
      case 'audit-detail': Views.openAuditDetail(id); break;
      case 'audit-csv': Views.exportarAuditoriaCsv(); break;

      case 'goto': go(el.dataset.route); break;
      case 'goto-close': C.closeModal(); go(el.dataset.route); break;

      default:
        console.warn('Ação não reconhecida:', action);
    }
  }

  // ------------------------------------------------------------------
  // Eventos
  // ------------------------------------------------------------------
  function bindEvents() {
    const menuBtn = document.getElementById('menuBtn');
    const overlay = document.getElementById('sidebarOverlay');
    const quickBtn = document.getElementById('quickAddBtn');
    const quickMenu = document.getElementById('quickMenu');
    const importFile = document.getElementById('importFile');

    if (menuBtn) menuBtn.addEventListener('click', () => toggleSidebar());
    if (overlay) overlay.addEventListener('click', () => toggleSidebar(false));

    if (quickBtn && quickMenu) {
      quickBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        const willOpen = quickMenu.hidden;
        quickMenu.hidden = !willOpen;
        quickBtn.setAttribute('aria-expanded', String(willOpen));
      });
    }

    document.querySelectorAll('.nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        toggleSidebar(false);
        closeQuickMenu();
      });
    });

    if (importFile) {
      importFile.addEventListener('change', () => {
        const file = importFile.files && importFile.files[0];
        if (file) importBackup(file);
        importFile.value = '';
      });
    }

    document.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        event.preventDefault();
        handleAction(actionEl.dataset.action, actionEl);
        return;
      }
      if (quickMenu && !quickMenu.hidden && !event.target.closest('.quick-wrap')) closeQuickMenu();
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('[data-table-search]')) V.applySearch(event.target);
    });

    document.addEventListener('change', (event) => {
      const filter = event.target.closest('[data-filter-view]');
      if (!filter) return;
      V.setFilter(filter.dataset.filterView, filter.dataset.filterKey, filter.value);
      render();
    });

    window.addEventListener('hashchange', () => {
      toggleSidebar(false);
      closeQuickMenu();
      render({ scroll: true });
    });
  }

  function init() {
    Store.load();
    bindEvents();
    render();
  }

  return { go, render, init, currentRoute };
})();
