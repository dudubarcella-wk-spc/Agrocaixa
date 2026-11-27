/* ============================================================
   Telas — Despesas e Boletos
   ============================================================ */
'use strict';

Views.despesas = function () {
  const db = Store.get();
  const todas = Store.despesasDetalhadas();
  const r = Store.resumo();
  const filtros = V.VS.despesas;

  const filtradas = todas.filter((row) => {
    if (filtros.categoria !== 'todas' && row.categoria !== filtros.categoria) return false;
    if (filtros.origem !== 'todas' && row.origemKey !== filtros.origem) return false;
    return true;
  });
  const totalFiltrado = U.sum(filtradas, (row) => row.valor);
  const categorias = Store.despesasPorCategoria();
  const porOrigem = V.ORIGENS.map((origem) => ({
    label: origem.label,
    valor: U.sum(todas.filter((row) => row.origemKey === origem.key), (row) => row.valor),
    tone: origem.key === 'maquinas' ? 'blue' : (origem.key === 'bovinos' ? 'amber' : (origem.key === 'ovinos' ? 'red' : ''))
  })).filter((item) => item.valor > 0);
  const maiorCategoria = categorias[0];

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Financeiro · contas</span>
        <h1>Despesas</h1>
        <p>Todos os custos da fazenda em um só lugar: lavoura, pecuária, combustível e despesas gerais. Custos cadastrados nos módulos aparecem aqui automaticamente.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-despesa">${U.icon('plus')} Nova despesa</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--5">
      ${C.stat({ label: 'Despesas totais', value: V.short(r.despesaTotal), icon: 'wallet', sub: `${U.num(todas.length)} lançamentos` })}
      ${C.stat({ label: 'Lavoura', value: V.short(r.lavoura.custo), icon: 'sprout', tone: 'lime', sub: `${U.num(r.hectares)} ha · ${U.brlShort(r.lavoura.custo / (r.hectares || 1))}/ha` })}
      ${C.stat({ label: 'Pecuária', value: V.short(r.bovinos.custo + r.ovinos.custo), icon: 'cow', tone: 'amber', sub: `${U.num(r.bovinos.cabecas + r.ovinos.cabecas)} cabeças` })}
      ${C.stat({ label: 'Máquinas', value: V.short(r.maquinas.custo), icon: 'tractor', tone: 'blue', sub: `${U.num(r.maquinas.litros)} L de combustível` })}
      ${C.stat({ label: 'Despesas gerais', value: V.short(r.manuais.custo), icon: 'receipt', tone: 'purple', sub: 'Lançamentos manuais' })}
    </div>`;

  const analise = `
    <div class="section-grid grid-2-1">
      ${C.card({
        title: 'Despesas por categoria',
        subtitle: 'Participação de cada tipo de custo',
        body: C.donut(categorias, r.despesaTotal, 'Despesas')
      })}
      <section class="card">
        <div class="card-head">
          <div><h2>Onde está o custo</h2><p>Distribuição por setor da fazenda</p></div>
        </div>
        <div class="card-body">
          ${porOrigem.length
            ? C.barList(porOrigem, (v) => U.brlShort(v))
            : `<div class="alert-empty">${U.icon('wallet')} Nenhuma despesa lançada.</div>`}
          ${maiorCategoria ? `
            <div class="calc-preview" style="margin-top:16px">
              <span>Maior categoria <strong>${h(maiorCategoria.categoria)}</strong></span>
              <span>${U.brlShort(maiorCategoria.valor)} <small>(${U.pct(maiorCategoria.pct)})</small></span>
            </div>` : ''}
          <p class="mini-note">Sementes, agrotóxicos, ração, medicamentos e combustível entram automaticamente a partir dos cadastros de cada setor.</p>
        </div>
      </section>
    </div>`;

  const optionsCategoria = [{ value: 'todas', label: 'Todas as categorias' }]
    .concat(Store.CATEGORIAS_DESPESA.map((cat) => ({ value: cat, label: cat })));
  const optionsOrigem = [{ value: 'todas', label: 'Todas as origens' }]
    .concat(V.ORIGENS.map((o) => ({ value: o.key, label: o.label })));

  const rows = filtradas.map((row) => `
    <tr data-search="${h(`${row.descricao} ${row.categoria} ${row.origem} ${U.fmtDate(row.date)} ${row.valor}`)}">
      <td>${row.date ? U.fmtDate(row.date) : '—'}</td>
      <td>
        <div class="cell-main">${h(row.descricao)}</div>
        ${row.detalhe ? `<div class="cell-sub">${h(row.detalhe)}</div>` : ''}
      </td>
      <td>${V.categoriaBadge(row.categoria)}</td>
      <td>${V.origemTag(row.origemKey)}</td>
      <td class="num"><span class="cell-strong">${V.money(row.valor)}</span></td>
      <td class="cell-actions">
        <div class="row-actions">
          ${row.editavel
            ? `<button class="mini-btn" data-action="edit-despesa" data-id="${row.refId}" title="Editar despesa">${U.icon('pencil')}</button>
               <button class="mini-btn danger" data-action="delete-despesa" data-id="${row.refId}" title="Excluir despesa">${U.icon('trash')}</button>`
            : `<button class="mini-btn" data-action="open-origin" data-origin="${row.origemKey}" data-ref="${row.refId}" title="Abrir origem do lançamento">${U.icon('arrow-right')}</button>`}
        </div>
      </td>
    </tr>`).join('');

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div><h2>Lançamentos de despesa</h2><p>Origem, categoria e valor de cada custo</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-despesa">${U.icon('plus')} Nova despesa</button>
      </div>
      <div class="toolbar">
        <div class="search">
          ${U.icon('search')}
          <input type="search" placeholder="Buscar despesa" data-table-search="despesas" aria-label="Buscar despesas">
        </div>
        <select class="select-mini" data-filter-view="despesas" data-filter-key="categoria" aria-label="Filtrar por categoria">
          ${optionsCategoria.map((opt) => `<option value="${opt.value}" ${filtros.categoria === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
        <select class="select-mini" data-filter-view="despesas" data-filter-key="origem" aria-label="Filtrar por origem">
          ${optionsOrigem.map((opt) => `<option value="${opt.value}" ${filtros.origem === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
        <span class="spacer"></span>
        <span class="text-muted" style="font-size:11.5px"><span data-search-count>${filtradas.length}</span> lançamentos</span>
      </div>
      ${todas.length ? (filtradas.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Origem</th>
                <th class="num">Valor</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong>${filtradas.length}</strong> ${U.plural(filtradas.length, 'lançamento exibido', 'lançamentos exibidos')}</span>
          <span>Total exibido <strong>${V.money(totalFiltrado)}</strong> · Total geral <strong>${V.money(r.despesaTotal)}</strong></span>
        </div>` : `
        <div class="empty">
          <div class="empty-ic">${U.icon('search')}</div>
          <h3>Nenhum lançamento com esses filtros</h3>
          <p>Ajuste a busca ou selecione outra categoria e origem.</p>
          <button class="btn btn-ghost" data-action="reset-despesas">${U.icon('filter')} Limpar filtros</button>
        </div>`) : C.empty({
          icon: 'wallet',
          title: 'Nenhuma despesa lançada',
          text: 'Cadastre uma despesa geral ou preencha os custos nos módulos de lavoura, pecuária e máquinas. Tudo se soma aqui.',
          action: `<button class="btn btn-primary" data-action="new-despesa">${U.icon('plus')} Lançar primeira despesa</button>`
        })}
    </section>`;

  return `${header}${stats}${analise}${tabela}`;
};

Views.openDespesaModal = function (id) {
  const despesa = id ? Store.find('despesas', id) : null;
  const centros = ['Geral', 'Lavoura', 'Bovinos', 'Ovinos', 'Máquinas'];

  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Data', name: 'data', type: 'date', value: despesa && despesa.data ? despesa.data : U.todayISO(), required: true })}
      ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', value: despesa ? despesa.categoria : 'Outros', options: Store.CATEGORIAS_DESPESA })}
      ${C.field({ label: 'Descrição', name: 'descricao', value: despesa ? despesa.descricao : '', placeholder: 'Ex.: Manutenção de cerca, energia, frete...', required: true, full: true })}
      ${C.field({ label: 'Valor', name: 'valor', type: 'number', value: despesa ? despesa.valor : '', required: true, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Centro de custo', name: 'centro', type: 'select', value: despesa ? (despesa.centro || 'Geral') : 'Geral', options: centros })}
      ${C.formNote('Use este cadastro para despesas que não estão ligadas a um talhão, lote ou máquina. Custos desses módulos são somados automaticamente.')}
    </div>`;

  C.openModal({
    title: despesa ? 'Editar despesa' : 'Nova despesa',
    subtitle: 'Lançamento manual de custo',
    body,
    submitLabel: despesa ? 'Salvar alterações' : 'Lançar despesa',
    onSubmit(values) {
      const descricao = String(values.descricao || '').trim();
      if (!descricao) throw new Error('Informe a descrição da despesa.');
      const valor = U.n(values.valor);
      if (valor <= 0) throw new Error('Informe um valor maior que zero.');

      Store.upsert('despesas', {
        id: despesa ? despesa.id : U.uid('des'),
        data: values.data || U.todayISO(),
        categoria: values.categoria,
        descricao,
        valor,
        centro: values.centro
      });
      C.toast(despesa ? 'Despesa atualizada.' : 'Despesa lançada.');
      App.render();
    }
  });
};

Views.deleteDespesa = function (id) {
  const despesa = Store.find('despesas', id);
  if (!despesa) return;
  C.confirm({
    title: 'Excluir despesa',
    message: `Excluir a despesa <strong>${h(despesa.descricao)}</strong> de <strong>${V.money(despesa.valor)}</strong>?`,
    note: 'Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir despesa',
    onConfirm() {
      Store.remove('despesas', id);
      C.toast('Despesa excluída.');
      App.render();
    }
  });
};

// ==================================================================
// BOLETOS
// ==================================================================
Views.boletos = function () {
  const db = Store.get();
  const r = Store.resumo();
  const filtro = V.VS.boletos.filtro;
  const todos = db.boletos.map((b) => ({ ...b, statusInfo: Store.statusBoleto(b) }));

  todos.sort((a, b) => {
    if (a.status === 'pago' && b.status !== 'pago') return 1;
    if (a.status !== 'pago' && b.status === 'pago') return -1;
    const da = U.parseISO(a.vencimento);
    const dbb = U.parseISO(b.vencimento);
    return (da ? da.getTime() : Infinity) - (dbb ? dbb.getTime() : Infinity);
  });

  const abertos = todos.filter((b) => b.status !== 'pago');
  const atrasados = todos.filter((b) => b.status !== 'pago' && (b.statusInfo.key === 'atrasado' || b.statusInfo.key === 'hoje'));
  const vencendo = todos.filter((b) => b.status !== 'pago' && (b.statusInfo.key === 'proximo' || b.statusInfo.key === 'hoje'));
  const pagos = todos.filter((b) => b.status === 'pago');

  const filtradas = todos.filter((b) => {
    if (filtro === 'abertos') return b.status !== 'pago';
    if (filtro === 'atrasados') return b.status !== 'pago' && (b.statusInfo.key === 'atrasado' || b.statusInfo.key === 'hoje');
    if (filtro === 'vencendo') return b.status !== 'pago' && (b.statusInfo.key === 'proximo' || b.statusInfo.key === 'hoje');
    if (filtro === 'pagos') return b.status === 'pago';
    return true;
  });
  const totalFiltrado = U.sum(filtradas, (b) => b.valor);

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Financeiro · contas a pagar</span>
        <h1>Boletos</h1>
        <p>Organize os boletos da fazenda, acompanhe vencimentos e evite atrasos. O sistema avisa quando uma data está chegando.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-boleto">${U.icon('plus')} Novo boleto</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats">
      ${C.stat({ label: 'Em aberto', value: V.short(r.boletos.aberto), icon: 'receipt', tone: 'blue', sub: `${r.boletos.abertoQtd} ${U.plural(r.boletos.abertoQtd, 'boleto pendente', 'boletos pendentes')}` })}
      ${C.stat({ label: 'Em atraso', value: V.short(r.boletos.atrasado), icon: 'alert', tone: 'red', sub: r.boletos.atrasadoQtd ? `${r.boletos.atrasadoQtd} ${U.plural(r.boletos.atrasadoQtd, 'vencido', 'vencidos')}` : 'Nenhum atraso' })}
      ${C.stat({ label: 'Vencem em 7 dias', value: V.short(r.boletos.proximo), icon: 'calendar', tone: 'amber', sub: `${r.boletos.proximoQtd} ${U.plural(r.boletos.proximoQtd, 'vencimento próximo', 'vencimentos próximos')}` })}
      ${C.stat({ label: 'Já pagos', value: V.short(r.boletos.pago), icon: 'check', tone: 'lime', sub: 'Total quitado' })}
    </div>`;

  const alerta = atrasados.length ? `
    <div class="boleto-alert">
      <span class="boleto-alert-ic">${U.icon('alert')}</span>
      <div class="boleto-alert-text">
        <strong>${atrasados.length} ${U.plural(atrasados.length, 'boleto vencido', 'boletos vencidos')}</strong>
        <span>${V.money(U.sum(atrasados, (b) => b.valor))} em atraso. Regularize para evitar juros e multa.</span>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="filter-boletos" data-value="atrasados">Ver atrasados</button>
    </div>` : '';

  const chips = [
    { key: 'abertos', label: 'Em aberto', count: abertos.length },
    { key: 'atrasados', label: 'Atrasados', count: atrasados.length },
    { key: 'vencendo', label: 'Vencendo', count: vencendo.length },
    { key: 'pagos', label: 'Pagos', count: pagos.length },
    { key: 'todos', label: 'Todos', count: todos.length }
  ].map((chip) => `
    <button class="chip ${filtro === chip.key ? 'active' : ''}" data-action="filter-boletos" data-value="${chip.key}">
      ${chip.label}<span class="count">${chip.count}</span>
    </button>`).join('');

  const rows = filtradas.map((b) => {
    const st = b.statusInfo;
    const vencido = st.key === 'atrasado' || st.key === 'hoje';
    return `
      <tr class="${st.key === 'pago' ? 'is-paid' : (vencido ? 'is-overdue' : '')}" data-search="${h(`${b.descricao} ${b.fornecedor || ''} ${b.valor} ${st.label}`)}">
        <td>
          <div class="cell-main">${h(b.descricao)}</div>
          <div class="cell-sub">${h(b.fornecedor || 'Sem fornecedor')}${b.observacao ? ` · ${h(b.observacao)}` : ''}</div>
        </td>
        <td>
          <div class="due-date ${vencido ? 'overdue' : (st.key === 'proximo' ? 'soon' : '')}">
            <strong>${U.fmtDate(b.vencimento)}</strong>
            <span>${h(st.text)}</span>
          </div>
        </td>
        <td class="num"><span class="cell-strong">${V.money(b.valor)}</span></td>
        <td>${V.statusBadge(st)}</td>
        <td class="cell-actions">
          <div class="row-actions">
            ${b.status === 'pago'
              ? `<button class="mini-btn" data-action="unpay-boleto" data-id="${b.id}" title="Marcar como pendente">${U.icon('arrow-left')}</button>`
              : `<button class="mini-btn ok" data-action="pay-boleto" data-id="${b.id}" title="Marcar como pago">${U.icon('check')}</button>`}
            <button class="mini-btn" data-action="edit-boleto" data-id="${b.id}" title="Editar boleto">${U.icon('pencil')}</button>
            <button class="mini-btn danger" data-action="delete-boleto" data-id="${b.id}" title="Excluir boleto">${U.icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div><h2>Boletos cadastrados</h2><p>${todos.length} ${U.plural(todos.length, 'boleto no total', 'boletos no total')}</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-boleto">${U.icon('plus')} Adicionar boleto</button>
      </div>
      <div class="toolbar">
        <div class="search">
          ${U.icon('search')}
          <input type="search" placeholder="Buscar boleto ou fornecedor" data-table-search="boletos" aria-label="Buscar boletos">
        </div>
        <span class="spacer"></span>
        <div class="chip-filters">${chips}</div>
      </div>
      ${todos.length ? (filtradas.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Boleto</th>
                <th>Vencimento</th>
                <th class="num">Valor</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong>${filtradas.length}</strong> ${U.plural(filtradas.length, 'boleto exibido', 'boletos exibidos')}</span>
          <span>Total exibido <strong>${V.money(totalFiltrado)}</strong></span>
        </div>` : `
        <div class="empty">
          <div class="empty-ic">${U.icon('check')}</div>
          <h3>Nada por aqui</h3>
          <p>Não há boletos nessa situação. Escolha outro filtro para ver os demais.</p>
        </div>`) : C.empty({
          icon: 'receipt',
          title: 'Nenhum boleto cadastrado',
          text: 'Cadastre seus boletos com valor e vencimento para receber avisos e manter as contas da fazenda organizadas.',
          action: `<button class="btn btn-primary" data-action="new-boleto">${U.icon('plus')} Cadastrar primeiro boleto</button>`
        })}
    </section>`;

  return `${header}${stats}${alerta}${tabela}`;
};

Views.openBoletoModal = function (id) {
  const boleto = id ? Store.find('boletos', id) : null;

  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Descrição', name: 'descricao', value: boleto ? boleto.descricao : '', placeholder: 'Ex.: Sementes de soja, parcela do financiamento...', required: true, full: true })}
      ${C.field({ label: 'Fornecedor / beneficiário', name: 'fornecedor', value: boleto ? (boleto.fornecedor || '') : '', placeholder: 'Ex.: AgroSementes' })}
      ${C.field({ label: 'Valor', name: 'valor', type: 'number', value: boleto ? boleto.valor : '', required: true, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Data de vencimento', name: 'vencimento', type: 'date', value: boleto ? boleto.vencimento : U.addDaysISO(7), required: true })}
      ${C.field({ label: 'Observações', name: 'observacao', type: 'textarea', value: boleto ? (boleto.observacao || '') : '', placeholder: 'Número do boleto, parcela, código de barras...', full: true })}
      ${C.formNote('O sistema destaca boletos vencidos e avisa quando o vencimento está a até 7 dias. Ao receber o pagamento, use o botão de check na lista.')}
    </div>`;

  C.openModal({
    title: boleto ? 'Editar boleto' : 'Novo boleto',
    subtitle: boleto ? 'Atualize os dados do boleto' : 'Cadastre uma conta a pagar',
    body,
    submitLabel: boleto ? 'Salvar alterações' : 'Cadastrar boleto',
    onSubmit(values) {
      const descricao = String(values.descricao || '').trim();
      if (!descricao) throw new Error('Informe a descrição do boleto.');
      const valor = U.n(values.valor);
      if (valor <= 0) throw new Error('Informe o valor do boleto.');
      if (!U.isValidISODate(values.vencimento)) throw new Error('Informe uma data de vencimento válida.');

      Store.upsert('boletos', {
        id: boleto ? boleto.id : U.uid('bol'),
        descricao,
        fornecedor: String(values.fornecedor || '').trim(),
        valor,
        vencimento: values.vencimento,
        observacao: String(values.observacao || '').trim(),
        status: boleto ? boleto.status : 'pendente',
        pagoEm: boleto ? (boleto.pagoEm || '') : ''
      });
      C.toast(boleto ? 'Boleto atualizado.' : 'Boleto cadastrado.');
      App.render();
    }
  });
};

Views.pagarBoleto = function (id) {
  const boleto = Store.find('boletos', id);
  if (!boleto) return;
  Store.upsert('boletos', { id, status: 'pago', pagoEm: U.todayISO() });
  C.toast(`Boleto "${boleto.descricao}" marcado como pago.`);
  App.render();
};

Views.desmarcarBoleto = function (id) {
  const boleto = Store.find('boletos', id);
  if (!boleto) return;
  Store.upsert('boletos', { id, status: 'pendente', pagoEm: '' });
  C.toast('Boleto voltou para pendente.');
  App.render();
};

Views.deleteBoleto = function (id) {
  const boleto = Store.find('boletos', id);
  if (!boleto) return;
  C.confirm({
    title: 'Excluir boleto',
    message: `Excluir o boleto <strong>${h(boleto.descricao)}</strong> de <strong>${V.money(boleto.valor)}</strong>?`,
    note: 'Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir boleto',
    onConfirm() {
      Store.remove('boletos', id);
      C.toast('Boleto excluído.');
      App.render();
    }
  });
};

// ==================================================================
// FLUXO DE CAIXA PROJETADO
// ==================================================================
const ORIGENS_CAIXA = {
  despesa: { label: 'Despesa', tone: 'amber' },
  boleto: { label: 'Boleto', tone: 'blue' },
  contrato: { label: 'Contrato', tone: 'lime' },
  manutencao: { label: 'Manutenção', tone: 'gray' },
  lancamento: { label: 'Lançamento', tone: '' }
};

Views.fluxoCaixa = function () {
  const db = Store.get();
  const f = Store.fluxoCaixa();
  const filtros = V.VS.fluxo;

  const linhas = f.linhas.filter((row) => {
    if (filtros.periodo === 'realizado' && !row.realizado) return false;
    if (filtros.periodo === 'previsto' && !row.previsto) return false;
    if (filtros.tipo !== 'todos' && row.tipo !== filtros.tipo) return false;
    if (filtros.origem !== 'todas' && row.origemKey !== filtros.origem) return false;
    return true;
  });

  const criticoProximo = !f.risco && f.dataCritica && f.diasAteCritica !== null && f.diasAteCritica <= f.alertaDias;
  const alerta = f.risco ? `
    <div class="cash-alert cash-alert--red">
      <span class="cash-alert-ic">${U.icon('alert')}</span>
      <div class="cash-alert-body">
        <strong>Ruptura de caixa projetada${f.dataCritica ? ` em ${U.fmtDate(f.dataCritica)}` : ''}</strong>
        <span>O saldo chega a ${V.money(f.menorSaldo)} dentro do horizonte de ${f.horizonteDias} dias. Antecipe recebimentos ou negocie prazos.</span>
      </div>
      <a class="btn btn-ghost btn-sm" href="#/boletos">Ver contas</a>
    </div>` : (criticoProximo ? `
    <div class="cash-alert cash-alert--amber">
      <span class="cash-alert-ic">${U.icon('clock')}</span>
      <div class="cash-alert-body">
        <strong>Menor saldo previsto em ${U.fmtDate(f.dataCritica)}</strong>
        <span>Saldo de ${V.money(f.menorSaldo)} em ${f.diasAteCritica} ${U.plural(f.diasAteCritica, 'dia', 'dias')}. Fique de olho nos vencimentos.</span>
      </div>
    </div>` : '');

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Financeiro · planejamento</span>
        <h1>Fluxo de caixa</h1>
        <p>O que já entrou, o que vai entrar e quando o caixa pode apertar. Contratos, boletos, despesas e lançamentos recorrentes alimentam a projeção sem contar duas vezes a mesma origem.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="fluxo-settings">${U.icon('settings')} Parâmetros</button>
        <button class="btn btn-ghost" data-action="fluxo-csv">${U.icon('download')} Baixar CSV</button>
        <button class="btn btn-ghost" data-action="fluxo-print">${U.icon('file')} Imprimir / PDF</button>
        <button class="btn btn-primary" data-action="new-lancamento">${U.icon('plus')} Novo lançamento</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--5 no-print">
      ${C.stat({ label: 'Saldo inicial', value: V.short(f.saldoInicial), icon: 'banknote', sub: f.saldoInicialEm ? `Base em ${U.fmtDate(f.saldoInicialEm)}` : 'Defina a data base nos parâmetros' })}
      ${C.stat({ label: 'Saldo atual', value: V.short(f.saldoAtual), icon: 'wallet', tone: f.saldoAtual < 0 ? 'red' : 'lime', sub: `Realizado até ${U.fmtDateShort(f.hoje)}` })}
      ${C.stat({ label: 'Entradas previstas', value: V.short(f.entradasPrevistas), icon: 'trend-up', tone: 'lime', sub: `${f.previstas.filter((r) => r.tipo === 'entrada').length} ${U.plural(f.previstas.filter((r) => r.tipo === 'entrada').length, 'item', 'itens')}` })}
      ${C.stat({ label: 'Saídas previstas', value: V.short(f.saidasPrevistas), icon: 'trend-down', tone: 'amber', sub: `${f.previstas.filter((r) => r.tipo === 'saida').length} ${U.plural(f.previstas.filter((r) => r.tipo === 'saida').length, 'item', 'itens')}` })}
      ${C.stat({ label: 'Menor saldo', value: V.short(f.menorSaldo), icon: 'gauge', tone: f.risco ? 'red' : 'blue', sub: f.dataCritica ? `Ponto crítico em ${U.fmtDateShort(f.dataCritica)}` : 'Sem risco no horizonte' })}
    </div>`;

  const maxMes = Math.max(1, ...f.porMes.map((m) => Math.max(m.entradas, m.saidas)));
  const meses = f.porMes.length ? f.porMes.map((m) => `
    <div class="cash-month">
      <div class="cash-month-head">
        <strong>${h(m.label)}</strong>
        <span class="${m.liquido >= 0 ? 'positive' : 'negative'}">${m.liquido >= 0 ? '+' : '−'} ${V.short(Math.abs(m.liquido))}</span>
      </div>
      <div class="cash-bar-line">
        <span>Entradas</span>
        <div class="cash-track"><i class="in" style="width:${Math.max(2, (m.entradas / maxMes) * 100)}%"></i></div>
        <b>${V.short(m.entradas)}</b>
      </div>
      <div class="cash-bar-line">
        <span>Saídas</span>
        <div class="cash-track"><i class="out" style="width:${Math.max(2, (m.saidas / maxMes) * 100)}%"></i></div>
        <b>${V.short(m.saidas)}</b>
      </div>
    </div>`).join('') : `<div class="alert-empty">${U.icon('calendar')} Cadastre contratos, boletos ou lançamentos futuros para ver a projeção mensal.</div>`;

  const projecao = C.card({
    title: 'Entradas e saídas por mês',
    subtitle: `Previsão para os próximos ${f.horizonteDias} dias · aviso com ${f.alertaDias} dias de antecedência`,
    body: `<div class="cash-grid">${meses}</div>`
  });

  const opcoesPeriodo = [
    { value: 'todos', label: 'Todos os movimentos' },
    { value: 'realizado', label: 'Realizado' },
    { value: 'previsto', label: 'Previsto' }
  ];
  const opcoesTipo = [
    { value: 'todos', label: 'Entradas e saídas' },
    { value: 'entrada', label: 'Somente entradas' },
    { value: 'saida', label: 'Somente saídas' }
  ];
  const opcoesOrigem = [{ value: 'todas', label: 'Todas as origens' }]
    .concat(Object.entries(ORIGENS_CAIXA).map(([key, value]) => ({ value: key, label: value.label })));

  const rows = linhas.map((row) => {
    const origem = ORIGENS_CAIXA[row.origemKey] || { label: row.origem, tone: '' };
    return `
      <tr class="${row.atrasado ? 'is-overdue' : ''}" data-search="${h(`${row.descricao} ${row.categoria} ${row.origem} ${row.detalhe} ${U.fmtDate(row.data)}`)}">
        <td>${U.fmtDate(row.data)}</td>
        <td>
          <div class="cell-main">${h(row.descricao)}</div>
          ${row.detalhe ? `<div class="cell-sub">${h(row.detalhe)}</div>` : ''}
          <div class="cell-sub">${h(row.categoria)}</div>
        </td>
        <td>${C.badge(origem.label, origem.tone)}</td>
        <td><span class="cash-tipo ${row.tipo === 'entrada' ? 'in' : 'out'}">${row.tipo === 'entrada' ? U.icon('trend-up') : U.icon('trend-down')}${row.tipo === 'entrada' ? 'Entrada' : 'Saída'}</span></td>
        <td>${row.realizado ? C.badge('Realizado', 'gray') : C.badge(row.atrasado ? 'Previsto · atrasado' : 'Previsto', row.atrasado ? 'red' : 'blue')}</td>
        <td class="num"><span class="cell-strong ${row.tipo === 'entrada' ? 'positive' : 'negative'}">${row.tipo === 'entrada' ? '+' : '−'} ${V.money(row.valor)}</span></td>
        <td class="num"><span class="cash-saldo ${row.saldoApos < 0 ? 'negative' : ''}">${V.money(row.saldoApos)}</span></td>
        <td class="cell-actions">
          <div class="row-actions">
            <button class="mini-btn" data-action="open-fluxo-origin" data-origin="${row.origemKey}" data-ref="${h(row.refId)}" title="Abrir origem do movimento">${U.icon('arrow-right')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const tabela = `
    <section class="card no-print">
      <div class="card-head">
        <div><h2>Movimentos do caixa</h2><p>${f.linhas.length} ${U.plural(f.linhas.length, 'movimento apurado', 'movimentos apurados')} entre realizado e previsto</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-lancamento">${U.icon('plus')} Novo lançamento</button>
      </div>
      <div class="toolbar">
        <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar movimento" data-table-search="fluxo" aria-label="Buscar movimentos"></div>
        <select class="select-mini" data-filter-view="fluxo" data-filter-key="periodo" aria-label="Filtrar por situação">
          ${opcoesPeriodo.map((o) => `<option value="${o.value}" ${filtros.periodo === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
        <select class="select-mini" data-filter-view="fluxo" data-filter-key="tipo" aria-label="Filtrar por tipo">
          ${opcoesTipo.map((o) => `<option value="${o.value}" ${filtros.tipo === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
        <select class="select-mini" data-filter-view="fluxo" data-filter-key="origem" aria-label="Filtrar por origem">
          ${opcoesOrigem.map((o) => `<option value="${o.value}" ${filtros.origem === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
      </div>
      ${f.linhas.length ? (linhas.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr>
              <th>Data</th><th>Lançamento</th><th>Origem</th><th>Tipo</th><th>Situação</th>
              <th class="num">Valor</th><th class="num">Saldo acumulado</th><th></th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong data-search-count>${linhas.length}</strong> ${U.plural(linhas.length, 'movimento exibido', 'movimentos exibidos')}</span>
          <span>Saldo final projetado <strong>${V.money(f.linhas.length ? f.linhas[f.linhas.length - 1].saldoApos : f.saldoAtual)}</strong></span>
        </div>` : `
        <div class="empty">
          <div class="empty-ic">${U.icon('filter')}</div>
          <h3>Nenhum movimento com esses filtros</h3>
          <p>Ajuste a busca ou escolha outro filtro para ver os demais movimentos.</p>
          <button class="btn btn-ghost" data-action="reset-fluxo">${U.icon('filter')} Limpar filtros</button>
        </div>`) : C.empty({
          icon: 'banknote',
          title: 'Nenhum movimento de caixa ainda',
          text: 'Defina o saldo inicial e cadastre contratos, boletos ou lançamentos recorrentes para acompanhar a projeção.',
          action: `<button class="btn btn-primary" data-action="new-lancamento">${U.icon('plus')} Criar primeiro lançamento</button>`
        })}
    </section>`;

  const imprimir = `
    <section id="fluxoPrint" class="report-print" aria-hidden="true">
      <div class="report-head">
        <h1>Fluxo de caixa projetado</h1>
        <p>${h(db.meta.farmName)} · ${h(db.meta.owner || 'Produtor')}</p>
        <p>Horizonte de ${f.horizonteDias} dias · base em ${f.saldoInicialEm ? U.fmtDateLong(f.saldoInicialEm) : 'não informada'} · Emitido em ${U.fmtDateLong(U.todayISO())}</p>
      </div>
      <div class="report-summary">
        <div><span>Saldo inicial</span><strong>${V.money(f.saldoInicial)}</strong></div>
        <div><span>Saldo atual</span><strong>${V.money(f.saldoAtual)}</strong></div>
        <div><span>Entradas previstas</span><strong>${V.money(f.entradasPrevistas)}</strong></div>
        <div><span>Saídas previstas</span><strong>${V.money(f.saidasPrevistas)}</strong></div>
        <div><span>Menor saldo</span><strong>${V.money(f.menorSaldo)}</strong></div>
        <div><span>Data crítica</span><strong>${f.dataCritica ? U.fmtDate(f.dataCritica) : '—'}</strong></div>
      </div>
      <h2>Movimentos</h2>
      <table>
        <thead><tr><th>Data</th><th>Lançamento</th><th>Origem</th><th>Situação</th><th>Valor</th><th>Saldo</th></tr></thead>
        <tbody>
          ${f.linhas.map((r) => `<tr><td>${U.fmtDate(r.data)}</td><td>${h(r.descricao)}</td><td>${h(r.origem)}</td><td>${r.realizado ? 'Realizado' : 'Previsto'}</td><td>${V.money(r.valor)}</td><td>${V.money(r.saldoApos)}</td></tr>`).join('') || `<tr><td colspan="6">Sem movimentos apurados</td></tr>`}
        </tbody>
      </table>
      <p class="report-foot">AgroCaixa · projeção orientativa. Confira recebimentos e pagamentos com o contador antes de decisões financeiras.</p>
    </section>`;

  return `${header}${stats}${alerta}${projecao}${tabela}${imprimir}`;
};

Views.openFluxoSettings = function () {
  const meta = Store.get().meta;
  const body = `
    <div class="form-grid">
      ${C.formNote('O saldo inicial é o dinheiro disponível na data base. A partir dela, o sistema soma o realizado até hoje e projeta os compromissos futuros.')}
      ${C.field({ label: 'Saldo inicial', name: 'saldoInicial', type: 'number', value: meta.saldoInicial || 0, min: 0, step: '0.01', prefix: 'R$', required: true })}
      ${C.field({ label: 'Data base do saldo', name: 'saldoInicialEm', type: 'date', value: meta.saldoInicialEm || U.todayISO(), required: true, hint: 'Movimentos anteriores a esta data já estão embutidos no saldo inicial.' })}
      ${C.field({ label: 'Horizonte da projeção', name: 'horizonteDias', type: 'number', value: meta.horizonteDias || 90, min: 7, max: 365, step: 1, required: true, hint: 'De 7 a 365 dias.' })}
      ${C.field({ label: 'Aviso de caixa', name: 'alertaDias', type: 'number', value: meta.alertaDias || 15, min: 1, max: 90, step: 1, required: true, hint: 'Dias de antecedência para destacar a data crítica.' })}
    </div>`;

  C.openModal({
    title: 'Parâmetros do fluxo de caixa',
    subtitle: 'Saldo base, horizonte e aviso de ruptura',
    body,
    submitLabel: 'Salvar parâmetros',
    onSubmit(values) {
      const saldo = U.n(values.saldoInicial);
      if (saldo < 0) throw new Error('O saldo inicial não pode ser negativo.');
      if (!U.isValidISODate(values.saldoInicialEm)) throw new Error('Informe uma data base válida.');
      const horizonte = Math.round(U.n(values.horizonteDias));
      const alerta = Math.round(U.n(values.alertaDias));
      if (horizonte < 7 || horizonte > 365) throw new Error('O horizonte precisa ficar entre 7 e 365 dias.');
      if (alerta < 1 || alerta > 90) throw new Error('O aviso precisa ficar entre 1 e 90 dias.');
      Store.setMeta({
        saldoInicial: saldo,
        saldoInicialEm: values.saldoInicialEm,
        horizonteDias: horizonte,
        alertaDias: alerta
      });
      C.toast('Parâmetros do caixa atualizados.');
      App.render();
    }
  });
};

Views.openLancamentoModal = function (id) {
  const lancamento = id ? Store.find('lancamentos', id) : null;
  const categorias = Array.from(new Set(Store.CATEGORIAS_CAIXA.concat(
    lancamento && lancamento.categoria ? [lancamento.categoria] : []
  )));
  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Tipo', name: 'tipo', type: 'select', value: lancamento ? lancamento.tipo : 'saida', options: [{ value: 'entrada', label: 'Entrada' }, { value: 'saida', label: 'Saída' }] })}
      ${C.field({ label: 'Data', name: 'data', type: 'date', value: lancamento ? lancamento.data : U.todayISO(), required: true, hint: 'Primeira ocorrência do lançamento.' })}
      ${C.field({ label: 'Descrição', name: 'descricao', value: lancamento ? lancamento.descricao : '', placeholder: 'Ex.: Folha de pagamento, arrendamento, venda de animais...', required: true, full: true })}
      ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', value: lancamento ? lancamento.categoria : 'Outras saídas', options: categorias })}
      ${C.field({ label: 'Valor', name: 'valor', type: 'number', value: lancamento ? lancamento.valor : '', min: 0, step: '0.01', prefix: 'R$', required: true })}
      ${C.field({ label: 'Recorrência', name: 'recorrencia', type: 'select', value: lancamento ? (lancamento.recorrencia || 'unica') : 'unica', options: Store.RECORRENCIAS })}
      ${C.field({ label: 'Repetir até', name: 'ate', type: 'date', value: lancamento ? (lancamento.ate || '') : '', hint: 'Opcional. Limita as recorrências; sem data, vale até o fim do horizonte.' })}
      ${C.field({ label: 'Observação', name: 'observacao', type: 'textarea', value: lancamento ? (lancamento.observacao || '') : '', placeholder: 'Parcela, contrato de referência, responsável...', full: true })}
      ${C.formNote('Lançamentos recorrentes são expandidos até o fim do horizonte. O caixa separa automaticamente o que já aconteceu do que está previsto.')}
    </div>`;

  C.openModal({
    title: lancamento ? 'Editar lançamento' : 'Novo lançamento de caixa',
    subtitle: 'Entrada ou saída com recorrência opcional',
    body,
    submitLabel: lancamento ? 'Salvar alterações' : 'Adicionar lançamento',
    onSubmit(values) {
      const descricao = String(values.descricao || '').trim();
      if (!descricao) throw new Error('Informe a descrição do lançamento.');
      const valor = U.n(values.valor);
      if (valor <= 0) throw new Error('Informe um valor maior que zero.');
      if (!U.isValidISODate(values.data)) throw new Error('Informe uma data válida.');
      if (values.ate && !U.isValidISODate(values.ate)) throw new Error('Informe uma data limite válida.');
      if (values.ate && values.ate < values.data) throw new Error('A data limite não pode vir antes da primeira ocorrência.');
      Store.upsert('lancamentos', {
        id: lancamento ? lancamento.id : U.uid('lan'),
        data: values.data,
        tipo: values.tipo === 'entrada' ? 'entrada' : 'saida',
        descricao,
        categoria: values.categoria || 'Outras saídas',
        valor,
        recorrencia: values.recorrencia || 'unica',
        ate: values.ate || '',
        observacao: String(values.observacao || '').trim()
      });
      C.toast(lancamento ? 'Lançamento atualizado.' : 'Lançamento adicionado ao caixa.');
      App.render();
    }
  });
};

Views.deleteLancamento = function (id) {
  const lancamento = Store.find('lancamentos', id);
  if (!lancamento) return;
  C.confirm({
    title: 'Excluir lançamento',
    message: `Excluir o lançamento <strong>${h(lancamento.descricao)}</strong> de <strong>${V.money(lancamento.valor)}</strong>?`,
    note: 'As recorrências desse lançamento também saem da projeção.',
    confirmLabel: 'Excluir lançamento',
    onConfirm() {
      Store.remove('lancamentos', id);
      C.toast('Lançamento excluído.');
      App.render();
    }
  });
};

Views.exportarFluxoCsv = function () {
  const f = Store.fluxoCaixa();
  const linhas = [['Data', 'Lançamento', 'Origem', 'Categoria', 'Tipo', 'Situação', 'Valor', 'Saldo acumulado']];
  f.linhas.forEach((r) => linhas.push([
    r.data, r.descricao, r.origem, r.categoria,
    r.tipo === 'entrada' ? 'Entrada' : 'Saída',
    r.realizado ? 'Realizado' : 'Previsto',
    r.valor.toFixed(2), r.saldoApos.toFixed(2)
  ]));
  const csv = linhas.map((linha) => linha.map((celula) => `"${String(celula).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  U.download(`agrocaixa-fluxo-caixa-${U.todayISO()}.csv`, `\uFEFF${csv}`, 'text/csv');
  C.toast('Fluxo de caixa em CSV baixado.');
};

Views.imprimirFluxo = function () {
  window.print();
};
