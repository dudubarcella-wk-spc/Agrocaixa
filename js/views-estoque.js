/* ============================================================
   Telas — Estoque de insumos
   ============================================================ */
'use strict';

Views.estoque = function () {
  const db = Store.get();
  const filtros = V.VS.estoque;
  const resumo = Store.estoqueResumo();

  const linhas = db.insumos.filter((item) => {
    const calc = Store.calcInsumo(item);
    if (filtros.categoria !== 'todas' && item.categoria !== filtros.categoria) return false;
    if (filtros.situacao === 'baixo' && !calc.baixo) return false;
    if (filtros.situacao === 'validade' && !calc.vencido && !calc.vencendo) return false;
    if (filtros.situacao === 'ok' && (calc.baixo || calc.vencido || calc.vencendo)) return false;
    return true;
  });

  const alerta = resumo.baixos || resumo.vencidos || resumo.vencendo ? `
    <div class="cash-alert ${resumo.vencidos ? 'cash-alert--red' : 'cash-alert--amber'}">
      <span class="cash-alert-ic">${U.icon('alert')}</span>
      <div class="cash-alert-body">
        <strong>${resumo.baixos ? `${resumo.baixos} ${U.plural(resumo.baixos, 'insumo abaixo do mínimo', 'insumos abaixo do mínimo')}` : 'Validade sob atenção'}${resumo.vencidos + resumo.vencendo ? ` · ${resumo.vencidos + resumo.vencendo} ${U.plural(resumo.vencidos + resumo.vencendo, 'próximo do vencimento', 'próximos do vencimento')}` : ''}</strong>
        <span>Revise o estoque antes de programar as próximas aplicações e compras.</span>
      </div>
    </div>` : '';

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Operação · controle de estoque</span>
        <h1>Estoque de insumos</h1>
        <p>Sementes, fertilizantes, agrotóxicos, ração e outros itens: saldo atual, valor parado no estoque, reposição e validade em um só lugar.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="estoque-csv">${U.icon('download')} Baixar CSV</button>
        <button class="btn btn-ghost" data-action="movimento-insumo" data-permission="state.write">${U.icon('boxes')} Movimentar</button>
        <button class="btn btn-primary" data-action="new-insumo" data-permission="state.write">${U.icon('plus')} Novo insumo</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats">
      ${C.stat({ label: 'Itens cadastrados', value: String(resumo.itens), icon: 'boxes', sub: `${resumo.movimentos} ${U.plural(resumo.movimentos, 'movimentação', 'movimentações')}` })}
      ${C.stat({ label: 'Valor em estoque', value: V.short(resumo.valor), icon: 'banknote', tone: 'blue', sub: 'Saldo × preço unitário' })}
      ${C.stat({ label: 'Abaixo do mínimo', value: String(resumo.baixos), icon: 'alert', tone: resumo.baixos ? 'red' : 'lime', sub: resumo.baixos ? 'Repor o quanto antes' : 'Nenhum item crítico' })}
      ${C.stat({ label: 'Validade próxima', value: String(resumo.vencendo + resumo.vencidos), icon: 'clock', tone: resumo.vencidos ? 'red' : resumo.vencendo ? 'amber' : 'lime', sub: resumo.vencidos ? `${resumo.vencidos} ${U.plural(resumo.vencidos, 'vencido', 'vencidos')}` : 'Próximos 30 dias' })}
    </div>`;

  const linhasHtml = linhas.map((item) => {
    const calc = Store.calcInsumo(item);
    const cor = Store.CATEGORIAS_COR[item.categoria] || '#8b948d';
    return `
      <tr data-search="${h(`${item.nome} ${item.categoria} ${item.fornecedor} ${item.local} ${item.observacao}`)}">
        <td>
          <div class="cell-main">${h(item.nome)}</div>
          <div class="cell-sub">${h([item.fornecedor, item.local].filter(Boolean).join(' · ') || 'Sem fornecedor informado')}</div>
        </td>
        <td><span class="badge" style="background:${cor}18;color:${cor}"><span class="dot" style="background:${cor}"></span>${h(item.categoria || 'Outros')}</span></td>
        <td>
          <div class="cell-strong">${U.num(calc.quantidade)} <span class="text-muted">${h(item.unidade || 'un.')}</span></div>
          <div class="stock-meter"><i class="${calc.baixo ? 'low' : ''}" style="width:${Math.min(100, Math.max(2, calc.cobertura))}%"></i></div>
        </td>
        <td class="num">${U.num(calc.minima)} ${h(item.unidade || 'un.')}</td>
        <td class="num">${V.money(calc.valorTotal)}</td>
        <td>${item.validade ? `${U.fmtDate(item.validade)}${calc.vencido ? `<div class="cell-sub">Vencido há ${Math.abs(calc.dias)} ${U.plural(Math.abs(calc.dias), 'dia', 'dias')}</div>` : calc.vencendo ? `<div class="cell-sub">Em ${calc.dias} ${U.plural(calc.dias, 'dia', 'dias')}</div>` : ''}` : '—'}</td>
        <td>${C.badge(calc.status.label, calc.status.tone)}</td>
        <td class="cell-actions">
          <div class="row-actions">
            <button class="mini-btn" data-action="movimento-insumo" data-id="${h(item.id)}" data-permission="state.write" title="Registrar entrada ou saída">${U.icon('boxes')}</button>
            <button class="mini-btn" data-action="edit-insumo" data-id="${h(item.id)}" data-permission="state.write" title="Editar insumo">${U.icon('pencil')}</button>
            <button class="mini-btn danger" data-action="delete-insumo" data-id="${h(item.id)}" data-permission="state.write" title="Excluir insumo">${U.icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const opcoesCategoria = [{ value: 'todas', label: 'Todas as categorias' }]
    .concat(Store.CATEGORIAS_INSUMO.map((categoria) => ({ value: categoria, label: categoria })));
  const opcoesSituacao = [
    { value: 'todas', label: 'Todas as situações' },
    { value: 'ok', label: 'Em dia' },
    { value: 'baixo', label: 'Abaixo do mínimo' },
    { value: 'validade', label: 'Validade próxima' }
  ];

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>Itens em estoque</h2>
          <p>${linhas.length} ${U.plural(linhas.length, 'item exibido', 'itens exibidos')} de ${db.insumos.length} ${U.plural(db.insumos.length, 'cadastrado', 'cadastrados')}</p>
        </div>
      </div>
      ${db.insumos.length ? `
        <div class="toolbar">
          <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar insumo ou fornecedor" data-table-search="estoque" aria-label="Buscar insumos"></div>
          <select class="select-mini" data-filter-view="estoque" data-filter-key="categoria" aria-label="Filtrar categoria">
            ${opcoesCategoria.map((o) => `<option value="${h(o.value)}" ${filtros.categoria === o.value ? 'selected' : ''}>${h(o.label)}</option>`).join('')}
          </select>
          <select class="select-mini" data-filter-view="estoque" data-filter-key="situacao" aria-label="Filtrar situação">
            ${opcoesSituacao.map((o) => `<option value="${h(o.value)}" ${filtros.situacao === o.value ? 'selected' : ''}>${h(o.label)}</option>`).join('')}
          </select>
          <button class="btn btn-ghost btn-sm" data-action="reset-estoque">${U.icon('filter')} Limpar filtros</button>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Insumo</th><th>Categoria</th><th>Saldo</th><th>Mínimo</th><th>Valor</th><th>Validade</th><th>Situação</th><th></th></tr></thead>
            <tbody>${linhasHtml}</tbody>
          </table>
        </div>` : C.empty({
          icon: 'boxes',
          title: 'Nenhum insumo cadastrado',
          text: 'Cadastre sementes, fertilizantes, medicamentos e outros itens para acompanhar o estoque da fazenda.',
          action: `<button class="btn btn-primary" data-action="new-insumo" data-permission="state.write">${U.icon('plus')} Cadastrar primeiro insumo</button>`
        })}
    </section>`;

  const recentes = db.movimentosInsumos.slice().sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 8);
  const movimentos = `
    ${C.card({
      title: 'Últimas movimentações',
      subtitle: `${db.movimentosInsumos.length} ${U.plural(db.movimentosInsumos.length, 'registro', 'registros')}`,
      body: recentes.length ? `
        <div class="mov-list">
          ${recentes.map((m) => {
            const insumo = Store.find('insumos', m.insumoId);
            const entrada = m.tipo === 'entrada';
            return `
              <div class="mov-row">
                <span class="mov-ic ${entrada ? 'in' : 'out'}">${U.icon(entrada ? 'trend-up' : 'trend-down')}</span>
                <div class="mov-info">
                  <strong>${h((insumo && insumo.nome) || 'Insumo removido')}</strong>
                  <span>${U.fmtDate(m.data)} · ${h([m.origem, m.destino, m.notaFiscal].filter(Boolean).join(' · ') || (entrada ? 'Entrada' : 'Saída'))}</span>
                </div>
                <span class="mov-qty ${entrada ? 'positive' : 'negative'}">${entrada ? '+' : '−'} ${U.num(m.quantidade)} ${h((insumo && insumo.unidade) || '')}</span>
              </div>`;
          }).join('')}
        </div>` : `<div class="alert-empty">${U.icon('boxes')} As entradas e saídas registradas aparecem aqui.</div>`
    })}`;

  return `${header}${stats}${alerta}${tabela}${movimentos}`;
};

Views.openInsumoModal = function (id) {
  const insumo = id ? Store.find('insumos', id) : null;
  if (id && !insumo) return;
  const body = `
    <div class="form-grid">
      ${C.formSection('Identificação')}
      ${C.field({ label: 'Nome do insumo', name: 'nome', value: insumo ? insumo.nome : '', placeholder: 'Ex.: Semente de soja Intacta', required: true, full: true })}
      ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', value: insumo ? insumo.categoria : 'Sementes', options: Store.CATEGORIAS_INSUMO, required: true })}
      ${C.field({ label: 'Unidade', name: 'unidade', type: 'select', value: insumo ? insumo.unidade : 'saca', options: Store.UNIDADES_INSUMO, required: true })}
      ${C.formSection('Saldo e reposição')}
      ${C.field({ label: 'Quantidade em estoque', name: 'quantidade', type: 'number', value: insumo ? insumo.quantidade : 0, min: 0, step: '0.01', required: true, hint: 'Saldo atual disponível na fazenda.' })}
      ${C.field({ label: 'Quantidade mínima', name: 'quantidadeMinima', type: 'number', value: insumo ? insumo.quantidadeMinima : 0, min: 0, step: '0.01', hint: 'Abaixo deste valor o item entra na lista de reposição.' })}
      ${C.field({ label: 'Preço unitário (R$)', name: 'precoUnitario', type: 'number', value: insumo ? insumo.precoUnitario : 0, min: 0, step: '0.01', prefix: 'R$', hint: 'Usado para calcular o valor parado em estoque.' })}
      ${C.field({ label: 'Validade', name: 'validade', type: 'date', value: insumo ? insumo.validade : '', hint: 'Opcional. Avisos aparecem com 30 dias de antecedência.' })}
      ${C.formSection('Origem e local')}
      ${C.field({ label: 'Fornecedor', name: 'fornecedor', value: insumo ? insumo.fornecedor : '', placeholder: 'Ex.: Cooperativa Central' })}
      ${C.field({ label: 'Local de guarda', name: 'local', value: insumo ? insumo.local : '', placeholder: 'Ex.: Galpão A' })}
      ${C.field({ label: 'Observações', name: 'observacao', type: 'textarea', value: insumo ? insumo.observacao : '', placeholder: 'Lote, cuidados de armazenamento, instruções de uso...', full: true })}
      ${C.formNote('Depois de cadastrar, use <strong>Movimentar</strong> para registrar entradas e saídas. O saldo é atualizado automaticamente.')}
    </div>`;

  C.openModal({
    title: insumo ? 'Editar insumo' : 'Novo insumo',
    subtitle: insumo ? insumo.nome : 'Controle de estoque da fazenda',
    body,
    submitLabel: insumo ? 'Salvar alterações' : 'Cadastrar insumo',
    onSubmit(values) {
      Store.upsert('insumos', {
        id: insumo ? insumo.id : U.uid('ins'),
        nome: String(values.nome || '').trim(),
        categoria: values.categoria,
        unidade: values.unidade,
        quantidade: U.n(values.quantidade),
        quantidadeMinima: U.n(values.quantidadeMinima),
        precoUnitario: U.n(values.precoUnitario),
        validade: String(values.validade || ''),
        fornecedor: String(values.fornecedor || '').trim(),
        local: String(values.local || '').trim(),
        observacao: String(values.observacao || '').trim(),
        atualizadoEm: new Date().toISOString()
      });
      C.toast(insumo ? 'Insumo atualizado.' : 'Insumo cadastrado.');
      App.render();
    }
  });
};

Views.deleteInsumo = function (id) {
  const insumo = Store.find('insumos', id);
  if (!insumo) return;
  C.confirm({
    title: 'Excluir insumo',
    message: `Excluir <strong>${h(insumo.nome)}</strong> do estoque?`,
    note: 'As movimentações deste insumo também serão removidas do histórico.',
    confirmLabel: 'Excluir insumo',
    onConfirm() {
      Store.remove('insumos', id);
      C.toast('Insumo excluído.');
      App.render();
    }
  });
};

Views.openMovimentoModal = function (insumoId) {
  const db = Store.get();
  if (!db.insumos.length) {
    C.toast('Cadastre um insumo antes de registrar movimentações.', 'error');
    Views.openInsumoModal();
    return;
  }
  const selecionado = insumoId && Store.find('insumos', insumoId) ? insumoId : db.insumos[0].id;
  const body = `
    <div class="form-grid">
      ${C.formNote('Entradas aumentam o saldo; saídas diminuem. Não é possível retirar mais do que existe em estoque.')}
      ${C.field({ label: 'Insumo', name: 'insumoId', type: 'select', value: selecionado, options: db.insumos.map((i) => ({ value: i.id, label: `${i.nome} · ${U.num(i.quantidade)} ${i.unidade || ''}` })), required: true, full: true })}
      ${C.field({ label: 'Tipo de movimentação', name: 'tipo', type: 'select', value: 'entrada', options: [{ value: 'entrada', label: 'Entrada (compra/recebimento)' }, { value: 'saida', label: 'Saída (uso/consumo)' }], required: true })}
      ${C.field({ label: 'Quantidade', name: 'quantidade', type: 'number', value: 1, min: '0.01', step: '0.01', required: true })}
      ${C.field({ label: 'Data', name: 'data', type: 'date', value: U.todayISO(), required: true })}
      ${C.field({ label: 'Preço unitário (R$)', name: 'precoUnitario', type: 'number', value: 0, min: 0, step: '0.01', prefix: 'R$', hint: 'Em entradas, atualiza o preço do insumo.' })}
      ${C.field({ label: 'Nota fiscal', name: 'notaFiscal', value: '', placeholder: 'Ex.: NF 13120' })}
      ${C.field({ label: 'Origem (entrada)', name: 'origem', value: '', placeholder: 'Fornecedor ou procedência' })}
      ${C.field({ label: 'Destino (saída)', name: 'destino', value: '', placeholder: 'Ex.: Talhão 2, Lote de bovinos' })}
      ${C.field({ label: 'Observações', name: 'observacao', type: 'textarea', value: '', placeholder: 'Detalhes da movimentação', full: true })}
      <div class="field full">
        <label class="check-line"><input type="checkbox" name="lancarDespesa"> Lançar esta compra em Despesas</label>
        <span class="hint">Somente para entradas com preço unitário. A categoria da despesa segue a categoria do insumo.</span>
      </div>
    </div>`;

  C.openModal({
    title: 'Movimentar estoque',
    subtitle: 'Registre a entrada ou o consumo de um insumo',
    body,
    submitLabel: 'Registrar movimentação',
    onSubmit(values) {
      const movimento = Store.movimentarInsumo({
        ...values,
        lancarDespesa: values.lancarDespesa !== undefined
      });
      C.toast(`${movimento.tipo === 'entrada' ? 'Entrada registrada' : 'Saída registrada'}: ${U.num(movimento.quantidade)} ${Store.find('insumos', movimento.insumoId).unidade || ''}.`);
      App.render();
    }
  });
};

Views.exportarEstoqueCsv = function () {
  const colunas = ['Insumo', 'Categoria', 'Unidade', 'Saldo', 'Mínimo', 'Preço unitário', 'Valor total', 'Validade', 'Fornecedor', 'Local', 'Situação', 'Atualizado em'];
  const linhas = [colunas];
  Store.get().insumos.forEach((item) => {
    const calc = Store.calcInsumo(item);
    linhas.push([
      item.nome, item.categoria, item.unidade, calc.quantidade, calc.minima,
      calc.preco.toFixed(2), calc.valorTotal.toFixed(2), item.validade,
      item.fornecedor, item.local, calc.status.label, item.atualizadoEm
    ]);
  });
  const csv = linhas.map((linha) => linha.map((celula) => `"${String(celula ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  U.download(`agrocaixa-estoque-${U.todayISO()}.csv`, `\uFEFF${csv}`, 'text/csv');
  C.toast('Estoque em CSV baixado.');
};
