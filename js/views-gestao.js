/* ============================================================
   Telas — Comercialização, Relatórios, Ambiental e Checklists
   ============================================================ */
'use strict';

const MODELOS_CHECKLIST = [
  {
    titulo: 'Sanidade do rebanho', categoria: 'Sanidade',
    itens: [
      'Revisar o calendário sanitário com o médico-veterinário',
      'Vacinar bezerras de 3 a 8 meses contra brucelose',
      'Verificar vacina antirrábica nas áreas de risco',
      'Aplicar clostridioses, com reforço 30 dias após a 1ª dose',
      'Programar verminose no início da seca, pico da seca e início das águas',
      'Conferir carência dos animais antes de separar a carga para abate',
      'Registrar produto, dose, lote, data e responsável de cada aplicação'
    ]
  },
  {
    titulo: 'Recebimento de insumos', categoria: 'Insumos',
    itens: [
      'Conferir NF-e com o pedido: produto, quantidade, unidade e valor',
      'Verificar validade e estado físico dos produtos recebidos',
      'Checar lote e marca recebidos',
      'Registrar a entrada no estoque com fornecedor e nota fiscal',
      'Guardar sementes em local seco e defensivos em local trancado e ventilado',
      'Ordenar o uso dos produtos por validade (PEPS)'
    ]
  },
  {
    titulo: 'Regularidade ambiental', categoria: 'Ambiental',
    itens: [
      'CAR cadastrado e com os dados atualizados',
      'APPs isoladas e protegidas contra a entrada de animais',
      'Reserva Legal registrada e conferida em campo',
      'Área de vegetação nativa conferida',
      'Práticas de conservação do solo adotadas',
      'Notas de insumos arquivadas para fiscalização'
    ]
  },
  {
    titulo: 'Máquinas e manutenção', categoria: 'Máquinas',
    itens: [
      'Conferir horímetro e registrar as revisões devidas',
      'Verificar combustível, óleo e filtros antes da operação',
      'Registrar abastecimentos com data, litros e preço por litro',
      'Conferir pneus, correias e sistema de frenagem',
      'Separar as peças de reposição necessárias para a safra'
    ]
  },
  {
    titulo: 'Fechamento mensal', categoria: 'Financeiro',
    itens: [
      'Lançar todas as despesas do mês',
      'Conferir boletos pagos e em aberto',
      'Registrar as notas fiscais recebidas',
      'Comparar o fluxo de caixa previsto com o realizado',
      'Separar as despesas da fazenda das despesas pessoais'
    ]
  },
  { titulo: 'Checklist personalizado', categoria: 'Geral', itens: [] }
];

const G = (() => {
  const h = (value) => U.esc(value);
  const money = (value) => U.brl(U.n(value));

  function valorContrato(c) {
    return U.n(c && c.quantidade) * U.n(c && c.preco);
  }

  function infoContrato(c) {
    const status = String((c && c.status) || 'Aberto');
    if (status === 'Entregue') return { label: 'Entregue', tone: 'lime', key: 'entregue' };
    if (status === 'Cancelado') return { label: 'Cancelado', tone: 'gray', key: 'cancelado' };
    if (c && c.dataEntrega) {
      const dias = U.daysUntil(c.dataEntrega);
      if (dias < 0) return { label: 'Entrega atrasada', tone: 'red', key: 'aberto' };
      if (dias <= 7) return { label: `Entrega em ${dias} ${U.plural(dias, 'dia', 'dias')}`, tone: 'amber', key: 'aberto' };
    }
    return { label: 'Em aberto', tone: 'green', key: 'aberto' };
  }

  function progresso(c) {
    const itens = Array.isArray(c && c.itens) ? c.itens : [];
    const feitos = itens.filter((item) => item && item.feito).length;
    return { total: itens.length, feitos, pct: itens.length ? Math.round((feitos / itens.length) * 100) : 0 };
  }

  function periodo(chave) {
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    let label;
    switch (chave) {
      case 'mes': label = 'Mês atual'; break;
      case '3m': inicio.setMonth(inicio.getMonth() - 2); label = 'Últimos 3 meses'; break;
      case '6m': inicio.setMonth(inicio.getMonth() - 5); label = 'Últimos 6 meses'; break;
      case 'ano': inicio.setMonth(0, 1); label = 'Ano atual'; break;
      case 'tudo': return { inicio: '', fim: '', label: 'Todo o período' };
      case '12m':
      default: inicio.setMonth(inicio.getMonth() - 11); label = 'Últimos 12 meses'; break;
    }
    return { inicio: U.toISO(inicio), fim: U.toISO(hoje), label };
  }

  function noPeriodo(data, faixa) {
    if (!faixa.inicio && !faixa.fim) return true;
    if (!data) return false;
    return String(data).slice(0, 10) >= faixa.inicio && String(data).slice(0, 10) <= faixa.fim;
  }

  // Um contrato entra no período quando foi fechado ou quando a entrega acontece
  // nele. Assim contratos com entrega futura não desaparecem do relatório.
  function contratoNoPeriodo(c, faixa) {
    if (!faixa.inicio && !faixa.fim) return true;
    return noPeriodo(c && c.dataContrato, faixa) || noPeriodo(c && c.dataEntrega, faixa);
  }

  function csvCell(value) {
    return `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
  }

  function online() {
    return typeof Api !== 'undefined' && Api.isOnline();
  }

  return { h, money, valorContrato, infoContrato, progresso, periodo, noPeriodo, contratoNoPeriodo, csvCell, online };
})();

// ==================================================================
// COMERCIALIZAÇÃO / CONTRATOS A TERMO
// ==================================================================
Views.contratos = function () {
  const db = Store.get();
  const filtros = V.VS.contratos;
  const termo = V.normalize(filtros.q);

  const todos = db.contratos.map((c) => ({ ...c, info: G.infoContrato(c), valor: G.valorContrato(c) }));
  const filtrados = todos.filter((c) => {
    if (filtros.filtro !== 'todos' && c.info.key !== filtros.filtro) return false;
    if (!termo) return true;
    return V.normalize(`${c.produto} ${c.parte} ${c.safra} ${c.tipo} ${c.observacao}`).includes(termo);
  }).sort((a, b) => String(b.dataEntrega || '').localeCompare(String(a.dataEntrega || '')));

  const abertos = todos.filter((c) => c.info.key === 'aberto');
  const entregues = todos.filter((c) => c.info.key === 'entregue');
  const previsto = U.sum(abertos, (c) => c.valor);
  const entregueValor = U.sum(entregues, (c) => c.valor);
  const porTipo = ['Venda', 'Compra'].map((tipo) => ({
    label: `${tipo}s a termo`,
    valor: U.sum(abertos.filter((c) => c.tipo === tipo), (c) => c.valor),
    tone: tipo === 'Venda' ? '' : 'blue'
  })).filter((item) => item.valor > 0);

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Financeiro · comercialização</span>
        <h1>Comercialização</h1>
        <p>Grãos, animais e outros produtos negociados antes da entrega. O valor previsto ajuda a planejar o caixa da entressafra.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-contrato">${U.icon('plus')} Novo contrato</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--4">
      ${C.stat({ label: 'A entregar', value: U.num(abertos.length), icon: 'box', sub: `${U.plural(abertos.length, 'contrato aberto', 'contratos abertos')}` })}
      ${C.stat({ label: 'Valor previsto', value: V.short(previsto), icon: 'banknote', tone: 'lime', sub: 'Contratos em aberto' })}
      ${C.stat({ label: 'Já entregue', value: V.short(entregueValor), icon: 'check', tone: 'blue', sub: `${U.num(entregues.length)} ${U.plural(entregues.length, 'contrato', 'contratos')}` })}
      ${C.stat({ label: 'Total negociado', value: V.short(U.sum(todos, (c) => c.valor)), icon: 'coins', tone: 'amber', sub: 'Inclui contratos encerrados' })}
    </div>`;

  const analise = porTipo.length ? `
    <div class="section-grid grid-2-1">
      ${C.card({
        title: 'Compromissos em aberto',
        subtitle: 'Valor previsto por tipo de operação',
        body: C.barList(porTipo, (v) => U.brlShort(v))
      })}
      ${C.card({
        title: 'Como usar',
        body: `<p class="mini-note">Registre a quantidade, o preço e a data de entrega. O valor previsto entra no planejamento do caixa e aparece no relatório gerencial.</p>
               <p class="mini-note">Ao entregar, marque como entregue. Registre a liquidação para que o valor apareça como realizado no <a href="#/fluxo-caixa">Fluxo de caixa</a>.</p>`
      })}
    </div>` : '';

  const rows = filtrados.map((c) => `
    <tr data-search="${G.h(`${c.produto} ${c.parte} ${c.safra} ${c.tipo} ${c.observacao}`)}">
      <td>
        <div class="cell-main">${G.h(c.produto || 'Produto')}</div>
        <div class="cell-sub">${G.h(c.tipo || 'Venda')} · ${G.h(c.safra || 'Sem safra')}</div>
      </td>
      <td>${G.h(c.parte || '—')}</td>
      <td class="num">${U.num(c.quantidade)} ${G.h(c.unidade || '')}</td>
      <td class="num">${G.money(c.preco)}</td>
      <td>${c.dataEntrega ? U.fmtDate(c.dataEntrega) : '—'}</td>
      <td class="num"><span class="cell-strong">${G.money(c.valor)}</span></td>
      <td>${C.badge(c.info.label, c.info.tone)}</td>
      <td class="cell-actions">
        <div class="row-actions">
          ${c.info.key === 'aberto' ? `<button class="mini-btn" data-action="deliver-contrato" data-id="${G.h(c.id)}" title="Marcar como entregue">${U.icon('check')}</button>` : ''}
          ${U.n(c.valorRecebido) < c.valor - 0.01 ? `<button class="mini-btn ok" data-action="receive-contrato" data-id="${G.h(c.id)}" title="Registrar recebimento ou pagamento">${U.icon('banknote')}</button>` : ''}
          <button class="mini-btn" data-action="edit-contrato" data-id="${G.h(c.id)}" title="Editar contrato">${U.icon('pencil')}</button>
          <button class="mini-btn danger" data-action="delete-contrato" data-id="${G.h(c.id)}" title="Excluir contrato">${U.icon('trash')}</button>
        </div>
      </td>
    </tr>`).join('');

  const filtrosHtml = [
    { value: 'aberto', label: 'Em aberto' },
    { value: 'entregue', label: 'Entregues' },
    { value: 'cancelado', label: 'Cancelados' },
    { value: 'todos', label: 'Todos' }
  ];

  const tabela = `
    <section class="card no-print">
      <div class="card-head">
        <div><h2>Contratos cadastrados</h2><p>Quantidade, preço e prazo de cada negócio</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-contrato">${U.icon('plus')} Novo contrato</button>
      </div>
      <div class="toolbar">
        <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar contrato" data-table-search="contratos" aria-label="Buscar contratos"></div>
        <select class="select-mini" data-filter-view="contratos" data-filter-key="filtro" aria-label="Filtrar contratos">
          ${filtrosHtml.map((f) => `<option value="${f.value}" ${filtros.filtro === f.value ? 'selected' : ''}>${f.label}</option>`).join('')}
        </select>
        <span class="spacer"></span>
        <span class="text-muted" style="font-size:11.5px"><span data-search-count>${filtrados.length}</span> contratos</span>
      </div>
      ${todos.length ? (filtrados.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr>
              <th>Produto</th><th>Contratado com</th><th class="num">Quantidade</th>
              <th class="num">Preço</th><th>Entrega</th><th class="num">Valor previsto</th><th>Status</th><th></th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong>${filtrados.length}</strong> ${U.plural(filtrados.length, 'contrato exibido', 'contratos exibidos')}</span>
          <span>Valor exibido <strong>${G.money(U.sum(filtrados, (c) => c.valor))}</strong></span>
        </div>` : `
        <div class="empty">
          <div class="empty-ic">${U.icon('search')}</div>
          <h3>Nenhum contrato com esse filtro</h3>
          <p>Troque o filtro ou limpe a busca para ver os demais contratos.</p>
          <button class="btn btn-ghost" data-action="reset-contratos">${U.icon('filter')} Ver todos</button>
        </div>`) : C.empty({
          icon: 'box',
          title: 'Nenhum contrato a termo',
          text: 'Cadastre vendas ou compras combinadas com antecedência para enxergar o caixa futuro da fazenda.',
          action: `<button class="btn btn-primary" data-action="new-contrato">${U.icon('plus')} Cadastrar contrato</button>`
        })}
    </section>`;

  return `${header}${stats}${analise}${tabela}`;
};

Views.openContratoModal = function (id) {
  const contrato = id ? Store.find('contratos', id) : null;
  const unidades = ['sc', '@', 'kg', 'ha', 'cabeça', 'L', 'un'];
  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Tipo', name: 'tipo', type: 'select', value: contrato ? contrato.tipo : 'Venda', options: ['Venda', 'Compra'] })}
      ${C.field({ label: 'Safra', name: 'safra', value: contrato ? contrato.safra : '', placeholder: 'Ex.: 2026/27' })}
      ${C.field({ label: 'Produto', name: 'produto', value: contrato ? contrato.produto : '', placeholder: 'Ex.: Soja, boi gordo, milho', required: true, full: true })}
      ${C.field({ label: 'Quantidade', name: 'quantidade', type: 'number', value: contrato ? contrato.quantidade : '', min: 0, step: '0.01', required: true })}
      ${C.field({ label: 'Unidade', name: 'unidade', type: 'select', value: contrato ? contrato.unidade : 'sc', options: unidades })}
      ${C.field({ label: 'Preço unitário', name: 'preco', type: 'number', value: contrato ? contrato.preco : '', min: 0, step: '0.01', prefix: 'R$', required: true })}
      ${C.field({ label: 'Contratado com', name: 'parte', value: contrato ? contrato.parte : '', placeholder: 'Cooperativa, frigorífico, cliente...' })}
      ${C.field({ label: 'Data do contrato', name: 'dataContrato', type: 'date', value: contrato ? contrato.dataContrato : U.todayISO() })}
      ${C.field({ label: 'Previsão de entrega', name: 'dataEntrega', type: 'date', value: contrato ? contrato.dataEntrega : '', hint: 'Usada para avisar sobre prazos próximos.' })}

      ${C.formSection('Liquidação')}
      ${C.field({ label: 'Data do recebimento / pagamento', name: 'recebidoEm', type: 'date', value: contrato ? (contrato.recebidoEm || '') : '' })}
      ${C.field({ label: 'Valor recebido / pago', name: 'valorRecebido', type: 'number', value: contrato ? (contrato.valorRecebido || '') : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Nota fiscal', name: 'notaFiscal', value: contrato ? (contrato.notaFiscal || '') : '', placeholder: 'Ex.: NF 1187' })}

      ${C.formSection('Detalhes')}
      ${C.field({ label: 'Observação', name: 'observacao', type: 'textarea', value: contrato ? contrato.observacao : '', full: true, placeholder: 'Condições, pagamento, qualidade...' })}
      ${C.formNote('O valor liquidado sai da projeção e aparece como realizado na data informada. O restante continua previsto para a data de entrega.')}
    </div>`;

  C.openModal({
    title: contrato ? 'Editar contrato' : 'Novo contrato a termo',
    subtitle: 'Venda ou compra combinada com antecedência',
    body,
    submitLabel: contrato ? 'Salvar alterações' : 'Cadastrar contrato',
    onSubmit(values) {
      const produto = String(values.produto || '').trim();
      if (!produto) throw new Error('Informe o produto do contrato.');
      const quantidade = U.n(values.quantidade);
      const preco = U.n(values.preco);
      if (quantidade <= 0) throw new Error('A quantidade precisa ser maior que zero.');
      if (preco <= 0) throw new Error('Informe o preço unitário.');
      const total = G.valorContrato({ quantidade, preco });
      const recebidoEm = values.recebidoEm || '';
      const informado = U.n(values.valorRecebido);
      const recebido = informado || (recebidoEm ? total : 0);
      if (recebidoEm && !U.isValidISODate(recebidoEm)) throw new Error('Informe uma data de liquidação válida.');
      if (recebido > total + 0.01) throw new Error('O valor liquidado não pode passar do total do contrato.');
      if (recebido > 0 && !recebidoEm) throw new Error('Informe a data do recebimento ou pagamento.');
      Store.upsert('contratos', {
        id: contrato ? contrato.id : U.uid('con'),
        tipo: values.tipo || 'Venda',
        produto,
        quantidade,
        unidade: values.unidade || 'sc',
        preco,
        dataContrato: values.dataContrato || U.todayISO(),
        dataEntrega: values.dataEntrega || '',
        parte: String(values.parte || '').trim(),
        status: contrato ? contrato.status : 'Aberto',
        safra: String(values.safra || '').trim(),
        observacao: String(values.observacao || '').trim(),
        recebidoEm,
        valorRecebido: recebido,
        notaFiscal: String(values.notaFiscal || '').trim()
      });
      C.toast(contrato ? 'Contrato atualizado.' : 'Contrato cadastrado.');
      App.render();
    }
  });
};

Views.marcarContratoEntregue = function (id) {
  const contrato = Store.find('contratos', id);
  if (!contrato) return;
  C.confirm({
    title: 'Marcar como entregue',
    message: `Confirmar a entrega de <strong>${G.h(contrato.produto)}</strong> (${G.money(G.valorContrato(contrato))})?`,
    note: 'O contrato deixará de contar como compromisso em aberto.',
    danger: false,
    confirmLabel: 'Marcar entregue',
    onConfirm() {
      Store.upsert('contratos', { ...contrato, status: 'Entregue' });
      C.toast('Contrato marcado como entregue.');
      App.render();
    }
  });
};

Views.registrarRecebimentoContrato = function (id) {
  const contrato = Store.find('contratos', id);
  if (!contrato) return;
  const total = G.valorContrato(contrato);
  const jaLiquidado = U.n(contrato.valorRecebido);
  const restante = Math.max(0, total - jaLiquidado);
  const body = `
    <div class="form-grid">
      ${C.formNote(`${G.h(contrato.tipo || 'Venda')} de ${G.h(contrato.produto)} com ${G.h(contrato.parte || 'contratado')}. Restante de <strong>${G.money(restante)}</strong> para liquidar.`)}
      ${C.field({ label: 'Data do recebimento / pagamento', name: 'recebidoEm', type: 'date', value: U.todayISO(), required: true })}
      ${C.field({ label: 'Valor', name: 'valorRecebido', type: 'number', value: restante.toFixed(2), min: 0, step: '0.01', prefix: 'R$', required: true })}
      ${C.field({ label: 'Nota fiscal', name: 'notaFiscal', value: contrato.notaFiscal || '', placeholder: 'Ex.: NF 1187', full: true })}
      ${C.field({ label: 'Situação do contrato', name: 'status', type: 'select', value: contrato.status || 'Aberto', options: ['Aberto', 'Entregue', 'Cancelado'], full: true })}
      ${C.formNote('O valor informado vira movimento realizado na data escolhida; o saldo restante, se houver, segue previsto.')}
    </div>`;

  C.openModal({
    title: 'Registrar liquidação',
    subtitle: 'Baixa do contrato no fluxo de caixa',
    body,
    submitLabel: 'Registrar liquidação',
    onSubmit(values) {
      const data = values.recebidoEm || '';
      if (!U.isValidISODate(data)) throw new Error('Informe uma data válida.');
      const valor = U.n(values.valorRecebido);
      if (valor <= 0) throw new Error('Informe um valor maior que zero.');
      if (valor > restante + 0.01) throw new Error(`O valor não pode passar de ${G.money(restante)}.`);
      Store.upsert('contratos', {
        ...contrato,
        recebidoEm: data,
        valorRecebido: jaLiquidado + valor,
        notaFiscal: String(values.notaFiscal || '').trim(),
        status: values.status || contrato.status || 'Aberto'
      });
      C.toast('Liquidação registrada. O caixa foi atualizado.');
      App.render();
    }
  });
};

Views.deleteContrato = function (id) {
  const contrato = Store.find('contratos', id);
  if (!contrato) return;
  C.confirm({
    title: 'Excluir contrato',
    message: `Excluir o contrato de <strong>${G.h(contrato.produto)}</strong>?`,
    note: 'Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir contrato',
    onConfirm() {
      Store.remove('contratos', id);
      C.toast('Contrato excluído.');
      App.render();
    }
  });
};

// ==================================================================
// AMBIENTAL / CAR
// ==================================================================
Views.ambiental = function () {
  const meta = Store.get().meta;
  const total = U.n(meta.areaTotal);
  const produtiva = U.n(meta.areaProdutiva);
  const app = U.n(meta.areaAPP);
  const rl = U.n(meta.areaRL);
  const vegetacao = U.n(meta.areaVegetacao);
  const ilp = U.n(meta.areaILP);
  const outros = Math.max(0, total - produtiva - app - rl);
  const preservada = Math.max(app + rl, vegetacao);
  const pctPreservada = total ? Math.min(100, (preservada / total) * 100) : 0;
  const somaInformada = produtiva + app + rl;
  const consistente = !total || somaInformada <= total + 0.01;

  const checks = [
    { label: 'CAR cadastrado', ok: Boolean(String(meta.carNumero || '').trim()), hint: 'Número do Cadastro Ambiental Rural' },
    { label: 'Área total informada', ok: total > 0, hint: 'Base para os percentuais' },
    { label: 'APP delimitada', ok: app > 0, hint: 'Áreas de Preservação Permanente' },
    { label: 'Reserva Legal informada', ok: rl > 0, hint: 'RL da propriedade' },
    { label: 'Áreas somam menos que o total', ok: consistente, hint: 'Produção + APP + RL não podem passar da área total' }
  ];
  const okCount = checks.filter((c) => c.ok).length;

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Propriedade · sustentabilidade</span>
        <h1>Ambiental / CAR</h1>
        <p>Um panorama simples da regularidade ambiental da fazenda: CAR, APP, Reserva Legal, vegetação nativa e integração lavoura-pecuária.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="open-ambiental">${U.icon('pencil')} Editar áreas</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--4">
      ${C.stat({ label: 'Área total', value: `${U.num(total)} ha`, icon: 'map-pin', sub: meta.carNumero ? `CAR ${G.h(meta.carNumero)}` : 'CAR não informado' })}
      ${C.stat({ label: 'Área produtiva', value: `${U.num(produtiva)} ha`, icon: 'sprout', tone: 'lime', sub: total ? `${U.num((produtiva / total) * 100)}% da propriedade` : 'Informe a área total' })}
      ${C.stat({ label: 'Preservação', value: `${U.num(preservada)} ha`, icon: 'leaf', tone: 'blue', sub: `${U.num(pctPreservada)}% da área` })}
      ${C.stat({ label: 'Integração L/P', value: `${U.num(ilp)} ha`, icon: 'wheat', tone: 'amber', sub: 'Lavoura-pecuária integrada' })}
    </div>`;

  const segmentos = (total > 0 ? [
    { nome: 'Produção', ha: produtiva, cor: '#5f9145' },
    { nome: 'APP', ha: app, cor: '#376d94' },
    { nome: 'Reserva Legal', ha: rl, cor: '#1f6a47' },
    { nome: 'Outras áreas', ha: outros, cor: '#c9c4b4' }
  ] : []).filter((s) => s.ha > 0);

  const distribuicaoHtml = segmentos.length ? `
    <div class="stacked" role="img" aria-label="Distribuição das áreas da propriedade">
      ${segmentos.map((s) => `<span style="width:${(s.ha / total) * 100}%;background:${s.cor}" title="${G.h(s.nome)}: ${U.num(s.ha)} ha"></span>`).join('')}
    </div>
    <div class="stacked-legend">
      ${segmentos.map((s) => `
        <span class="legend-item">
          <span class="legend-dot" style="background:${s.cor}"></span>
          <span class="legend-label">${G.h(s.nome)}</span>
          <span class="legend-val">${U.num(s.ha)} ha</span>
        </span>`).join('')}
    </div>` : `<div class="alert-empty">${U.icon('map-pin')} Informe a área total e as áreas da propriedade para ver a distribuição.</div>`;

  const distribuicao = C.card({
    title: 'Uso da terra',
    subtitle: 'Como a área da propriedade está dividida',
    body: distribuicaoHtml
  });

  const regularidade = C.card({
    title: 'Regularidade',
    subtitle: `${okCount} de ${checks.length} itens conferidos`,
    body: `
      <div class="check-list">
        ${checks.map((c) => `
          <div class="check-row">
            <span class="check-ic ${c.ok ? 'ok' : 'pending'}">${U.icon(c.ok ? 'check' : 'alert')}</span>
            <span><strong>${G.h(c.label)}</strong><small>${G.h(c.hint)}</small></span>
            ${C.badge(c.ok ? 'Em dia' : 'Pendente', c.ok ? 'green' : 'amber')}
          </div>`).join('')}
      </div>
      <p class="mini-note">Este painel é um apoio visual, não substitui o CAR, o PRA nem a orientação do órgão ambiental estadual.</p>`
  });

  const certificacoes = C.card({
    title: 'Certificações e observações',
    subtitle: 'Selos, programas e notas da propriedade',
    body: meta.certificacoes
      ? `<p class="report-text">${G.h(meta.certificacoes)}</p>`
      : `<div class="alert-empty">${U.icon('info')} Nenhuma certificação cadastrada.</div>`
  });

  return `${header}${stats}\n    <div class="section-grid grid-2-1">\n      ${distribuicao}\n      ${regularidade}\n    </div>\n    ${certificacoes}`;
};

Views.openAmbientalModal = function () {
  const meta = Store.get().meta;
  const body = `
    <div class="form-grid">
      ${C.formSection('Cadastro ambiental')}
      ${C.field({ label: 'Número do CAR', name: 'carNumero', value: meta.carNumero, placeholder: 'Ex.: RS-4305102-XXXX', full: true })}
      ${C.field({ label: 'Área total (ha)', name: 'areaTotal', type: 'number', value: meta.areaTotal, min: 0, step: '0.01' })}
      ${C.field({ label: 'Área produtiva (ha)', name: 'areaProdutiva', type: 'number', value: meta.areaProdutiva, min: 0, step: '0.01' })}
      ${C.formSection('Áreas protegidas e práticas')}
      ${C.field({ label: 'APP (ha)', name: 'areaAPP', type: 'number', value: meta.areaAPP, min: 0, step: '0.01', hint: 'Áreas de Preservação Permanente' })}
      ${C.field({ label: 'Reserva Legal (ha)', name: 'areaRL', type: 'number', value: meta.areaRL, min: 0, step: '0.01' })}
      ${C.field({ label: 'Vegetação nativa (ha)', name: 'areaVegetacao', type: 'number', value: meta.areaVegetacao, min: 0, step: '0.01' })}
      ${C.field({ label: 'Integração lavoura-pecuária (ha)', name: 'areaILP', type: 'number', value: meta.areaILP, min: 0, step: '0.01' })}
      ${C.field({ label: 'Certificações / programas', name: 'certificacoes', type: 'textarea', value: meta.certificacoes, full: true, placeholder: 'Ex.: RTRS, orgânico, produção integrada...' })}
      ${C.formNote('Os valores são informados pelo produtor. Consulte o CAR e o órgão ambiental do seu estado antes de usar estes números em relatórios oficiais.')}
    </div>`;

  C.openModal({
    title: 'Áreas e regularidade ambiental',
    subtitle: 'Cadastro Ambiental Rural e áreas da propriedade',
    body,
    submitLabel: 'Salvar áreas',
    onSubmit(values) {
      const campos = ['areaTotal', 'areaProdutiva', 'areaAPP', 'areaRL', 'areaVegetacao', 'areaILP'];
      const numeros = {};
      campos.forEach((campo) => {
        const valor = Number(values[campo]);
        if (!Number.isFinite(valor) || valor < 0) throw new Error(`O campo ${campo} precisa ser um número maior ou igual a zero.`);
        numeros[campo] = valor;
      });
      Store.setMeta({
        carNumero: String(values.carNumero || '').trim(),
        ...numeros,
        certificacoes: String(values.certificacoes || '').trim()
      });
      C.toast('Informações ambientais atualizadas.');
      App.render();
    }
  });
};

// ==================================================================
// CHECKLISTS
// ==================================================================
Views.checklists = function () {
  const db = Store.get();
  const termo = V.normalize(V.VS.checklists.q);
  const todos = db.checklists.map((c) => ({ ...c, progresso: G.progresso(c) }));
  const filtrados = todos.filter((c) => !termo || V.normalize(`${c.titulo} ${c.categoria} ${c.responsavel}`).includes(termo))
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
  const feitos = U.sum(todos, (c) => c.progresso.feitos);
  const itens = U.sum(todos, (c) => c.progresso.total);
  const pct = itens ? Math.round((feitos / itens) * 100) : 0;

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Rotina · boas práticas</span>
        <h1>Checklists</h1>
        <p>Roteiros curtos para não esquecer o que importa: sanidade, insumos, máquinas, ambiente e fechamento do mês.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="new-checklist">${U.icon('plus')} Novo checklist</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--4">
      ${C.stat({ label: 'Checklists', value: U.num(todos.length), icon: 'file', sub: 'Rotinas cadastradas' })}
      ${C.stat({ label: 'Itens concluídos', value: U.num(feitos), icon: 'check', tone: 'lime', sub: `de ${U.num(itens)} itens` })}
      ${C.stat({ label: 'Progresso geral', value: `${U.num(pct)}%`, icon: 'trend-up', tone: 'blue', sub: 'Conclusão de todas as rotinas' })}
      ${C.stat({ label: 'Pendências', value: U.num(Math.max(0, itens - feitos)), icon: 'alert', tone: 'amber', sub: 'Itens ainda não marcados' })}
    </div>`;

  const rows = filtrados.map((c) => `
    <tr data-search="${G.h(`${c.titulo} ${c.categoria} ${c.responsavel}`)}">
      <td>
        <div class="cell-main">${G.h(c.titulo || 'Checklist')}</div>
        <div class="cell-sub">${G.h(c.responsavel || 'Sem responsável')}</div>
      </td>
      <td>${C.badge(c.categoria || 'Geral', 'gray')}</td>
      <td>${c.data ? U.fmtDate(c.data) : '—'}</td>
      <td style="min-width:170px">
        <div class="check-progress">
          <span class="check-track"><span style="width:${c.progresso.pct}%"></span></span>
          <span class="check-pct">${U.num(c.progresso.pct)}%</span>
        </div>
        <div class="cell-sub">${U.num(c.progresso.feitos)} de ${U.num(c.progresso.total)} itens</div>
      </td>
      <td class="cell-actions">
        <div class="row-actions">
          <button class="mini-btn" data-action="edit-checklist" data-id="${G.h(c.id)}" title="Abrir e marcar itens">${U.icon('check')}</button>
          <button class="mini-btn danger" data-action="delete-checklist" data-id="${G.h(c.id)}" title="Excluir checklist">${U.icon('trash')}</button>
        </div>
      </td>
    </tr>`).join('');

  const tabela = `
    <section class="card no-print">
      <div class="card-head">
        <div><h2>Rotinas cadastradas</h2><p>Abra um checklist para marcar os itens concluídos</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-checklist">${U.icon('plus')} Novo checklist</button>
      </div>
      <div class="toolbar">
        <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar checklist" data-table-search="checklists" aria-label="Buscar checklists"></div>
        <span class="spacer"></span>
        <span class="text-muted" style="font-size:11.5px"><span data-search-count>${filtrados.length}</span> checklists</span>
      </div>
      ${todos.length ? (filtrados.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Rotina</th><th>Categoria</th><th>Data</th><th>Progresso</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : `
        <div class="empty">
          <div class="empty-ic">${U.icon('search')}</div>
          <h3>Nenhum checklist encontrado</h3>
          <p>Tente outro termo de busca.</p>
        </div>`) : C.empty({
          icon: 'check',
          title: 'Nenhuma rotina cadastrada',
          text: 'Comece por um modelo pronto — sanidade, insumos, máquinas, ambiental ou fechamento mensal — e adapte à sua fazenda.',
          action: `<button class="btn btn-primary" data-action="new-checklist">${U.icon('plus')} Criar primeiro checklist</button>`
        })}
    </section>`;

  return `${header}${stats}${tabela}`;
};

Views.openChecklistModal = function (id) {
  const atual = id ? Store.find('checklists', id) : null;

  if (atual) {
    const itens = Array.isArray(atual.itens) ? atual.itens : [];
    const corpo = `
      <div class="form-grid">
        ${C.field({ label: 'Título', name: 'titulo', value: atual.titulo, required: true, full: true })}
        ${C.field({ label: 'Responsável', name: 'responsavel', value: atual.responsavel })}
        ${C.field({ label: 'Data', name: 'data', type: 'date', value: atual.data || U.todayISO() })}
        ${C.formSection('Itens da rotina')}
        <div class="field full">
          ${itens.length ? itens.map((item, index) => `
            <div class="check-edit-row">
              <input type="checkbox" name="feito_${index}" id="f_feito_${index}" ${item.feito ? 'checked' : ''} aria-label="Item concluído">
              <input type="text" name="item_${index}" value="${G.h(item.texto || '')}" aria-label="Texto do item">
            </div>`).join('') : `<div class="form-note">Este checklist não tem itens. Adicione um abaixo.</div>`}
          <input class="check-new" type="text" name="novoItem" placeholder="Adicionar novo item (opcional)">
          <span class="hint">Marque a caixa para concluir. Apague o texto de um item para removê-lo.</span>
        </div>
        ${C.field({ label: 'Observação', name: 'observacao', type: 'textarea', value: atual.observacao, full: true })}
      </div>`;
    C.openModal({
      title: 'Checklist',
      subtitle: atual.titulo,
      body: corpo,
      submitLabel: 'Salvar checklist',
      onSubmit(values) {
        const itensNovos = itens.map((item, index) => ({
          texto: String(values[`item_${index}`] || '').trim(),
          feito: values[`feito_${index}`] === 'on'
        })).filter((item) => item.texto);
        const extra = String(values.novoItem || '').trim();
        if (extra) itensNovos.push({ texto: extra, feito: false });
        Store.upsert('checklists', {
          ...atual,
          titulo: String(values.titulo || '').trim() || atual.titulo,
          responsavel: String(values.responsavel || '').trim(),
          data: values.data || atual.data,
          observacao: String(values.observacao || '').trim(),
          itens: itensNovos
        });
        C.toast('Checklist atualizado.');
        App.render();
      }
    });
    return;
  }

  const primeiro = MODELOS_CHECKLIST[0];
  const corpo = `
    <div class="form-grid">
      ${C.field({
        label: 'Modelo', name: 'modelo', type: 'select', full: true,
        value: '0', options: MODELOS_CHECKLIST.map((m, i) => ({ value: String(i), label: m.titulo })),
        hint: 'Escolha um roteiro pronto ou um checklist personalizado.'
      })}
      ${C.field({ label: 'Título', name: 'titulo', value: primeiro.titulo, required: true, full: true })}
      ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', value: primeiro.categoria, options: ['Sanidade', 'Insumos', 'Ambiental', 'Máquinas', 'Financeiro', 'Geral'] })}
      ${C.field({ label: 'Responsável', name: 'responsavel', value: '', placeholder: 'Quem vai conferir' })}
      ${C.field({ label: 'Data', name: 'data', type: 'date', value: U.todayISO() })}
      ${C.field({
        label: 'Itens (um por linha)', name: 'itens', type: 'textarea', rows: 7, full: true,
        value: primeiro.itens.join('\n'), hint: 'Você pode acrescentar ou remover linhas antes de salvar.'
      })}
      ${C.formNote('Os modelos são sugestões baseadas em boas práticas de manejo. Adapte-os à realidade e à orientação técnica da sua propriedade.')}
    </div>`;

  C.openModal({
    title: 'Novo checklist',
    subtitle: 'Rotina de boas práticas para a fazenda',
    body: corpo,
    submitLabel: 'Criar checklist',
    onSubmit(values) {
      const titulo = String(values.titulo || '').trim();
      if (!titulo) throw new Error('Informe o título do checklist.');
      const itens = String(values.itens || '').split('\n')
        .map((linha) => linha.trim()).filter(Boolean)
        .map((texto) => ({ texto, feito: false }));
      if (!itens.length) throw new Error('Informe pelo menos um item.');
      Store.upsert('checklists', {
        id: U.uid('chk'),
        titulo,
        categoria: values.categoria || 'Geral',
        responsavel: String(values.responsavel || '').trim(),
        data: values.data || U.todayISO(),
        observacao: '',
        itens
      });
      C.toast('Checklist criado.');
      App.render();
    }
  });

  const form = document.querySelector('#modalForm');
  if (!form) return;
  const select = form.querySelector('[name="modelo"]');
  const campoItens = form.querySelector('[name="itens"]');
  const campoTitulo = form.querySelector('[name="titulo"]');
  const campoCategoria = form.querySelector('[name="categoria"]');
  if (select && campoItens) {
    select.addEventListener('change', () => {
      const modelo = MODELOS_CHECKLIST[Number(select.value)] || MODELOS_CHECKLIST[0];
      campoItens.value = modelo.itens.join('\n');
      if (campoTitulo) campoTitulo.value = modelo.titulo;
      if (campoCategoria) campoCategoria.value = modelo.categoria;
    });
  }
};

Views.deleteChecklist = function (id) {
  const checklist = Store.find('checklists', id);
  if (!checklist) return;
  C.confirm({
    title: 'Excluir checklist',
    message: `Excluir a rotina <strong>${G.h(checklist.titulo)}</strong>?`,
    note: 'Os itens marcados também serão apagados.',
    confirmLabel: 'Excluir checklist',
    onConfirm() {
      Store.remove('checklists', id);
      C.toast('Checklist excluído.');
      App.render();
    }
  });
};

// ==================================================================
// RELATÓRIOS E BACKUP
// ==================================================================
Views.relatorios = function () {
  const db = Store.get();
  const faixa = G.periodo(V.VS.relatorios.periodo);
  const despesas = Store.despesasDetalhadas().filter((d) => G.noPeriodo(d.date, faixa));
  const totalDespesas = U.sum(despesas, (d) => d.valor);
  const r = Store.resumo();
  const contratos = db.contratos.filter((c) => G.contratoNoPeriodo(c, faixa));
  const previstoContratos = U.sum(contratos.filter((c) => c.status === 'Aberto'), G.valorContrato);
  const categorias = Store.despesasPorCategoria()
    .map((c) => ({ ...c, valor: U.sum(despesas.filter((d) => d.categoria === c.categoria), (d) => d.valor) }))
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor);
  const receita = r.lavoura.receita + r.bovinos.receita + r.ovinos.receita;
  const saldo = receita - totalDespesas;

  const opcoes = [
    { value: 'mes', label: 'Mês atual' }, { value: '3m', label: 'Últimos 3 meses' },
    { value: '6m', label: 'Últimos 6 meses' }, { value: '12m', label: 'Últimos 12 meses' },
    { value: 'ano', label: 'Ano atual' }, { value: 'tudo', label: 'Todo o período' }
  ];

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Gestão · relatórios</span>
        <h1>Relatórios</h1>
        <p>Um resumo gerencial para acompanhar a fazenda e levar ao contador. Exporte em CSV ou imprima em PDF.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="report-csv">${U.icon('download')} Baixar CSV</button>
        <button class="btn btn-ghost" data-action="report-print">${U.icon('file')} Imprimir / PDF</button>
        <button class="btn btn-primary" data-action="snapshot-create">${U.icon('database')} Salvar ponto</button>
      </div>
    </div>`;

  const toolbar = `
    <div class="card no-print">
      <div class="card-body report-toolbar">
        <label for="reportPeriodo"><strong>Período do relatório</strong></label>
        <select id="reportPeriodo" class="select-mini" data-filter-view="relatorios" data-filter-key="periodo">
          ${opcoes.map((o) => `<option value="${o.value}" ${V.VS.relatorios.periodo === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
        <span class="report-period">${G.h(faixa.label)}${faixa.inicio ? ` · ${U.fmtDateShort(faixa.inicio)} a ${U.fmtDateShort(faixa.fim)}` : ''}</span>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--4 no-print">
      ${C.stat({ label: 'Despesas no período', value: V.short(totalDespesas), icon: 'wallet', tone: 'amber', sub: `${U.num(despesas.length)} ${U.plural(despesas.length, 'lançamento', 'lançamentos')}` })}
      ${C.stat({ label: 'Receita cadastrada', value: V.short(receita), icon: 'trend-up', tone: 'lime', sub: 'Lavoura + rebanhos' })}
      ${C.stat({ label: 'Saldo estimado', value: V.short(saldo), icon: 'coins', tone: saldo >= 0 ? '' : 'red', sub: 'Receita menos despesas' })}
      ${C.stat({ label: 'Contratos em aberto', value: V.short(previstoContratos), icon: 'box', tone: 'blue', sub: 'Valor previsto a receber/pagar' })}
    </div>`;

  const tabelaCategorias = `
    <section class="card no-print">
      <div class="card-head"><div><h2>Despesas por categoria</h2><p>Valores apurados no período escolhido</p></div></div>
      ${categorias.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Categoria</th><th class="num">Lançamentos</th><th class="num">Valor</th><th class="num">Participação</th></tr></thead>
            <tbody>
              ${categorias.map((c) => `
                <tr>
                  <td>${V.categoriaBadge(c.categoria)}</td>
                  <td class="num">${U.num(despesas.filter((d) => d.categoria === c.categoria).length)}</td>
                  <td class="num"><span class="cell-strong">${G.money(c.valor)}</span></td>
                  <td class="num">${U.pct(totalDespesas ? (c.valor / totalDespesas) * 100 : 0)}</td>
                </tr>`).join('')}
            </tbody>
            <tfoot><tr><td><strong>Total</strong></td><td class="num"><strong>${U.num(despesas.length)}</strong></td><td class="num"><strong>${G.money(totalDespesas)}</strong></td><td class="num"><strong>100%</strong></td></tr></tfoot>
          </table>
        </div>` : C.empty({ icon: 'wallet', title: 'Sem despesas no período', text: 'Escolha outro período ou lance as despesas da fazenda.' })}
    </section>`;

  const tabelaContratos = `
    <section class="card no-print">
      <div class="card-head"><div><h2>Contratos no período</h2><p>Vendas e compras com entrega prevista</p></div></div>
      ${contratos.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Produto</th><th>Contratado com</th><th>Entrega</th><th class="num">Valor</th><th>Status</th></tr></thead>
            <tbody>
              ${contratos.map((c) => `
                <tr>
                  <td><div class="cell-main">${G.h(c.produto)}</div><div class="cell-sub">${G.h(c.tipo || 'Venda')} · ${U.num(c.quantidade)} ${G.h(c.unidade || '')}</div></td>
                  <td>${G.h(c.parte || '—')}</td>
                  <td>${c.dataEntrega ? U.fmtDate(c.dataEntrega) : '—'}</td>
                  <td class="num">${G.money(G.valorContrato(c))}</td>
                  <td>${C.badge(G.infoContrato(c).label, G.infoContrato(c).tone)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : C.empty({ icon: 'box', title: 'Sem contratos no período', text: 'Cadastre contratos em Comercialização para vê-los aqui.' })}
    </section>`;

  const backups = `
    <section class="card no-print">
      <div class="card-head">
        <div><h2>Backup e pontos de restauração</h2><p>${G.online() ? 'Cada ponto guarda uma cópia completa dos dados no servidor.' : 'No modo local, use os botões Backup e Restaurar na barra lateral.'}</p></div>
        ${G.online() ? `<button class="btn btn-soft btn-sm" data-action="snapshot-create">${U.icon('plus')} Salvar ponto agora</button>` : ''}
      </div>
      <div class="card-body">
        <div id="snapshotList" class="snapshot-list">
          ${G.online() ? `<div class="alert-empty">${U.icon('refresh')} Carregando pontos de restauração...</div>` : `<div class="alert-empty">${U.icon('wifi-off')} Os pontos de restauração exigem o servidor local. O arquivo .json continua disponível.</div>`}
        </div>
        <p class="mini-note">A restauração de um ponto sempre cria um novo ponto com os dados atuais antes de substituir os dados atuais. Guarde também um arquivo .json fora do computador.</p>
      </div>
    </section>`;

  const imprimir = `
    <section id="reportPrint" class="report-print" aria-hidden="true">
      <div class="report-head">
        <h1>Relatório gerencial</h1>
        <p>${G.h(db.meta.farmName)} · ${G.h(db.meta.owner || 'Produtor')}</p>
        <p>${G.h(faixa.label)}${faixa.inicio ? ` · ${U.fmtDateShort(faixa.inicio)} a ${U.fmtDateShort(faixa.fim)}` : ''} · Emitido em ${U.fmtDateLong(U.todayISO())}</p>
      </div>
      <div class="report-summary">
        <div><span>Receita cadastrada</span><strong>${G.money(receita)}</strong></div>
        <div><span>Despesas no período</span><strong>${G.money(totalDespesas)}</strong></div>
        <div><span>Saldo estimado</span><strong>${G.money(saldo)}</strong></div>
        <div><span>Contratos em aberto</span><strong>${G.money(previstoContratos)}</strong></div>
      </div>
      <h2>Despesas por categoria</h2>
      <table>
        <thead><tr><th>Categoria</th><th>Lançamentos</th><th>Valor</th></tr></thead>
        <tbody>
          ${categorias.map((c) => `<tr><td>${G.h(c.categoria)}</td><td>${U.num(despesas.filter((d) => d.categoria === c.categoria).length)}</td><td>${G.money(c.valor)}</td></tr>`).join('') || `<tr><td colspan="3">Sem despesas no período</td></tr>`}
        </tbody>
      </table>
      <h2>Contratos no período</h2>
      <table>
        <thead><tr><th>Produto</th><th>Entrega</th><th>Valor</th><th>Status</th></tr></thead>
        <tbody>
          ${contratos.map((c) => `<tr><td>${G.h(c.produto)}</td><td>${c.dataEntrega ? U.fmtDate(c.dataEntrega) : '—'}</td><td>${G.money(G.valorContrato(c))}</td><td>${G.h(G.infoContrato(c).label)}</td></tr>`).join('') || `<tr><td colspan="4">Sem contratos no período</td></tr>`}
        </tbody>
      </table>
      <p class="report-foot">AgroCaixa · relatório gerencial simples. Confira os valores com o contador antes de uso contábil ou fiscal.</p>
    </section>`;

  return `${header}${toolbar}${stats}${tabelaCategorias}${tabelaContratos}${backups}${imprimir}`;
};

Views.exportarRelatorioCsv = function () {
  const faixa = G.periodo(V.VS.relatorios.periodo);
  const despesas = Store.despesasDetalhadas().filter((d) => G.noPeriodo(d.date, faixa));
  const contratos = Store.get().contratos.filter((c) => G.contratoNoPeriodo(c, faixa));
  const linhas = [['Tipo', 'Data', 'Descrição', 'Categoria', 'Quantidade', 'Valor', 'Origem']];
  despesas.forEach((d) => linhas.push([
    'Despesa', d.date || '', d.descricao || '', d.categoria || '', '', U.n(d.valor).toFixed(2), d.origem || ''
  ]));
  contratos.forEach((c) => linhas.push([
    `Contrato ${c.tipo || 'Venda'}`, c.dataEntrega || c.dataContrato || '', c.produto || '',
    c.safra || '', `${U.n(c.quantidade)} ${c.unidade || ''}`, G.valorContrato(c).toFixed(2), c.parte || ''
  ]));
  const csv = linhas.map((linha) => linha.map(G.csvCell).join(';')).join('\r\n');
  U.download(`agrocaixa-relatorio-${U.todayISO()}.csv`, `\uFEFF${csv}`, 'text/csv');
  C.toast('Relatório CSV baixado.');
};

Views.imprimirRelatorio = function () {
  window.print();
};

async function carregarSnapshots() {
  const holder = document.getElementById('snapshotList');
  if (!holder || !G.online()) return;
  try {
    const data = await Api.snapshots();
    const lista = data.snapshots || [];
    if (!document.getElementById('snapshotList')) return;
    holder.innerHTML = lista.length ? `
      <div class="table-wrap">
        <table class="tbl snapshot-table">
          <thead><tr><th>Data</th><th>Ponto de restauração</th><th></th></tr></thead>
          <tbody>
            ${lista.map((s) => `
              <tr>
                <td>${U.fmtDateShort(s.createdAt)}</td>
                <td>${G.h(s.label)}</td>
                <td class="cell-actions"><div class="row-actions">
                  <button class="mini-btn" data-action="snapshot-restore" data-id="${G.h(s.id)}" title="Restaurar este ponto">${U.icon('refresh')}</button>
                  <button class="mini-btn danger" data-action="snapshot-delete" data-id="${G.h(s.id)}" title="Excluir este ponto">${U.icon('trash')}</button>
                </div></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : `<div class="alert-empty">${U.icon('database')} Nenhum ponto salvo. Clique em "Salvar ponto agora" para criar um.</div>`;
  } catch (error) {
    holder.innerHTML = `<div class="alert-empty">${U.icon('alert')} ${G.h(error.message || 'Não foi possível carregar os pontos.')}</div>`;
  }
}

Views.openSnapshotModal = function () {
  if (!G.online()) {
    C.toast('Os pontos de restauração exigem o servidor local.', 'error');
    return;
  }
  C.openModal({
    title: 'Salvar ponto de restauração',
    subtitle: 'Uma cópia completa dos dados no servidor',
    body: `<div class="form-grid">
      ${C.field({ label: 'Nome do ponto', name: 'label', full: true, placeholder: 'Ex.: Antes da safra 2027', hint: 'O servidor guarda até 12 pontos por usuário.' })}
      ${C.formNote('Você poderá voltar a este ponto a qualquer momento pela tela de Relatórios.')}
    </div>`,
    submitLabel: 'Salvar ponto',
    onSubmit: async (values) => {
      const result = await Api.createSnapshot(String(values.label || '').trim() || 'Ponto manual');
      C.toast('Ponto de restauração salvo.');
      carregarSnapshots();
      return result;
    }
  });
};

Views.restaurarSnapshot = async function (id) {
  if (!G.online() || !id) return;
  C.confirm({
    title: 'Restaurar ponto',
    message: 'Substituir todos os dados atuais pelo ponto escolhido?',
    note: 'Antes de restaurar, o servidor salva automaticamente os dados atuais como um novo ponto.',
    danger: false,
    confirmLabel: 'Restaurar ponto',
    onConfirm: async () => {
      try {
        Api.discardPending();
        await Api.restoreSnapshot(id);
        const state = await Api.loadState();
        if (state) Store.hydrate(state);
        App.render();
        C.toast('Ponto restaurado com sucesso.');
      } catch (error) {
        C.toast(error.message || 'Não foi possível restaurar o ponto.', 'error');
      }
    }
  });
};

Views.excluirSnapshot = function (id) {
  if (!G.online() || !id) return;
  C.confirm({
    title: 'Excluir ponto',
    message: 'Excluir este ponto de restauração?',
    note: 'Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir ponto',
    onConfirm: async () => {
      try {
        await Api.deleteSnapshot(id);
        carregarSnapshots();
        C.toast('Ponto excluído.');
      } catch (error) {
        C.toast(error.message || 'Não foi possível excluir o ponto.', 'error');
      }
    }
  });
};

// A tela de dashboard já define Views.afterRender; aqui apenas a estendemos.
const afterRenderAnterior = Views.afterRender;
Views.afterRender = function (route) {
  if (typeof afterRenderAnterior === 'function') afterRenderAnterior(route);
  if (route === 'relatorios') carregarSnapshots();
};
