/* ============================================================
   Tela — Manutenção preventiva e ordens de serviço
   ============================================================ */
'use strict';

const TIPOS_MANUTENCAO = [
  { value: 'preventiva', label: 'Preventiva' },
  { value: 'corretiva', label: 'Corretiva' },
  { value: 'revisao', label: 'Revisão geral' }
];

const STATUS_MANUTENCAO = [
  { value: 'aberta', label: 'Em aberto' },
  { value: 'concluida', label: 'Concluída' }
];

function statusManutencao(status) {
  if (status === 'concluida') return { key: 'concluida', label: 'Concluída', tone: 'lime' };
  return { key: 'aberta', label: 'Em aberto', tone: 'amber' };
}

function tipoManutencao(tipo) {
  if (tipo === 'preventiva') return 'Preventiva';
  if (tipo === 'revisao') return 'Revisão geral';
  return 'Corretiva';
}

Views.manutencao = function () {
  const db = Store.get();
  const filtros = V.VS.manutencao;
  const resumo = Store.manutencaoResumo();

  const linhas = db.manutencoes.slice().sort((a, b) => {
    const da = String(a.abertura || '');
    const db2 = String(b.abertura || '');
    if (da !== db2) return db2.localeCompare(da);
    return String(b.id || '').localeCompare(String(a.id || ''));
  }).filter((o) => {
    const maquina = Store.find('maquinas', o.maquinaId);
    const texto = `${o.descricao || ''} ${o.responsavel || ''} ${o.notaFiscal || ''} ${maquina ? maquina.nome : ''}`;
    if (filtros.q && !V.normalize(texto).includes(V.normalize(filtros.q))) return false;
    if (filtros.status !== 'todas' && statusManutencao(o.status).key !== filtros.status) return false;
    if (filtros.tipo !== 'todos' && (o.tipo || 'corretiva') !== filtros.tipo) return false;
    if (filtros.maquina !== 'todas' && o.maquinaId !== filtros.maquina) return false;
    return true;
  });

  const header = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Operação · plano de manutenção</span>
        <h1>Manutenção preventiva</h1>
        <p>Ordens de serviço, revisões por horas ou calendário, custo de peças e mão de obra e o custo por hora trabalhada da frota.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="manutencao-csv">${U.icon('download')} Baixar CSV</button>
        <button class="btn btn-primary" data-action="new-manutencao" data-permission="state.write">${U.icon('plus')} Nova ordem de serviço</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats">
      ${C.stat({ label: 'Máquinas no plano', value: String(resumo.maquinas), icon: 'tractor', sub: 'Frota acompanhada' })}
      ${C.stat({ label: 'Preventivas atrasadas', value: String(resumo.preventivasAtrasadas), icon: 'alert', tone: resumo.preventivasAtrasadas ? 'red' : 'lime', sub: resumo.preventivasAtrasadas ? 'Agendar revisão' : 'Todas em dia' })}
      ${C.stat({ label: 'Revisões próximas', value: String(resumo.preventivasProximas), icon: 'clock', tone: resumo.preventivasProximas ? 'amber' : 'lime', sub: 'Próximos 30 dias / 50 h' })}
      ${C.stat({ label: 'OS em aberto', value: String(resumo.osAbertas), icon: 'wrench', tone: resumo.osAbertas ? 'amber' : 'lime', sub: resumo.osAtrasadas ? `${resumo.osAtrasadas} ${U.plural(resumo.osAtrasadas, 'aberta há mais de 30 dias', 'abertas há mais de 30 dias')}` : 'Sem OS antigas' })}
      ${C.stat({ label: 'Custo em 12 meses', value: V.short(resumo.custo12m), icon: 'coins', tone: 'blue', sub: resumo.custoPorHora ? `${V.money(resumo.custoPorHora)} / hora` : 'Sem horas apuradas' })}
    </div>`;

  const alerta = resumo.preventivasAtrasadas || resumo.osAtrasadas ? `
    <div class="cash-alert cash-alert--red">
      <span class="cash-alert-ic">${U.icon('alert')}</span>
      <div class="cash-alert-body">
        <strong>${resumo.preventivasAtrasadas ? `${resumo.preventivasAtrasadas} ${U.plural(resumo.preventivasAtrasadas, 'preventiva atrasada', 'preventivas atrasadas')}` : 'Ordens de serviço antigas'}</strong>
        <span>${resumo.preventivasAtrasadas ? 'Regularize as revisões vencidas para evitar paradas maiores.' : 'Existem OS abertas há mais de 30 dias. Revise o andamento.'}</span>
      </div>
    </div>` : '';

  const planos = db.maquinas.map((m) => {
    const calc = Store.calcManutencao(m);
    const tone = calc.statusKey === 'atrasada' ? 'red' : calc.statusKey === 'atencao' ? 'amber' : calc.statusKey === 'sem' ? 'gray' : 'lime';
    const vencimento = calc.proximaData
      ? `Em ${calc.diasRestantes} ${U.plural(Math.abs(calc.diasRestantes), 'dia', 'dias')} · ${U.fmtDate(calc.proximaData)}`
      : 'Sem data de referência';
    const horas = calc.proximaHoras !== null
      ? `${U.num(calc.proximaHoras)} h · faltam ${U.num(Math.max(0, calc.horasRestantes))} h`
      : 'Horímetro sem leitura';
    return `
      <div class="maint-card">
        <div class="maint-card-top">
          <div>
            <strong>${h(m.abrev || m.nome)}</strong>
            <span>${h(m.nome)}</span>
          </div>
          ${C.badge(calc.statusLabel, tone)}
        </div>
        <div class="maint-meter"><i class="${calc.statusKey === 'atrasada' ? 'late' : calc.statusKey === 'atencao' ? 'soon' : ''}" style="width:${Math.round(calc.progress)}%"></i></div>
        <div class="maint-card-info">
          <span>${U.icon('calendar')} ${vencimento}</span>
          <span>${U.icon('gauge')} ${horas}</span>
        </div>
        <div class="maint-card-foot">
          <span>${U.icon('wrench')} ${calc.abertas.length} ${U.plural(calc.abertas.length, 'OS aberta', 'OS abertas')} · ${V.short(calc.custoTotal)} em manutenção</span>
          <button class="mini-btn" data-action="new-manutencao" data-id="${h(m.id)}" data-permission="state.write" title="Abrir ordem de serviço para ${h(m.abrev || m.nome)}">${U.icon('plus')}</button>
        </div>
      </div>`;
  }).join('');

  const plano = C.card({
    title: 'Plano preventivo por máquina',
    subtitle: 'A revisão vence pelo que acontecer primeiro: horas de uso ou calendário.',
    body: db.maquinas.length ? `<div class="maint-grid">${planos}</div>` : C.empty({
      icon: 'tractor',
      title: 'Nenhuma máquina cadastrada',
      text: 'Cadastre as máquinas e defina o intervalo de revisão para montar o plano preventivo.',
      action: `<button class="btn btn-primary" data-action="new-maquina" data-permission="state.write">${U.icon('plus')} Cadastrar máquina</button>`
    })
  });

  const linhasHtml = linhas.map((o) => {
    const maquina = Store.find('maquinas', o.maquinaId);
    const status = statusManutencao(o.status);
    const custo = U.n(o.custoPecas) + U.n(o.custoMaoObra);
    const dias = o.status === 'aberta' && o.abertura ? U.daysSince(o.abertura) : null;
    return `
      <tr data-search="${h(`${o.descricao || ''} ${o.responsavel || ''} ${o.notaFiscal || ''} ${maquina ? maquina.nome : ''}`)}">
        <td>
          <div class="cell-main">${h(o.descricao || 'Manutenção')}</div>
          <div class="cell-sub">${h(tipoManutencao(o.tipo))}${o.notaFiscal ? ` · ${h(o.notaFiscal)}` : ''}</div>
        </td>
        <td>
          <div class="cell-strong">${h(maquina ? (maquina.abrev || maquina.nome) : 'Máquina removida')}</div>
          <div class="cell-sub">${h(maquina ? maquina.nome : '')}</div>
        </td>
        <td>${U.fmtDate(o.abertura)}${dias !== null && dias > 30 ? `<div class="cell-sub is-overdue-text">${dias} dias em aberto</div>` : ''}</td>
        <td>${o.conclusao ? U.fmtDate(o.conclusao) : '—'}</td>
        <td>${C.badge(status.label, status.tone)}</td>
        <td class="num">${V.money(custo)}</td>
        <td>${h(o.responsavel || '—')}</td>
        <td class="cell-actions">
          <div class="row-actions">
            ${o.status === 'aberta' ? `<button class="mini-btn" data-action="concluir-manutencao" data-id="${h(o.id)}" data-permission="state.write" title="Concluir ordem de serviço">${U.icon('check')}</button>` : `<button class="mini-btn" data-action="reabrir-manutencao" data-id="${h(o.id)}" data-permission="state.write" title="Reabrir ordem de serviço">${U.icon('refresh')}</button>`}
            <button class="mini-btn" data-action="edit-manutencao" data-id="${h(o.id)}" data-permission="state.write" title="Editar ordem de serviço">${U.icon('pencil')}</button>
            <button class="mini-btn danger" data-action="delete-manutencao" data-id="${h(o.id)}" data-permission="state.write" title="Excluir ordem de serviço">${U.icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const opcoesStatus = [
    { value: 'todas', label: 'Todas as situações' },
    { value: 'aberta', label: 'Em aberto' },
    { value: 'concluida', label: 'Concluída' }
  ];
  const opcoesTipo = [{ value: 'todos', label: 'Todos os tipos' }]
    .concat(TIPOS_MANUTENCAO.map((t) => ({ value: t.value, label: t.label })));
  const opcoesMaquina = [{ value: 'todas', label: 'Todas as máquinas' }]
    .concat(db.maquinas.map((m) => ({ value: m.id, label: m.abrev || m.nome })));

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>Ordens de serviço</h2>
          <p>${linhas.length} ${U.plural(linhas.length, 'ordem exibida', 'ordens exibidas')} de ${db.manutencoes.length} ${U.plural(db.manutencoes.length, 'registrada', 'registradas')} · ${V.money(U.sum(linhas, (o) => U.n(o.custoPecas) + U.n(o.custoMaoObra)))}</p>
        </div>
      </div>
      ${db.manutencoes.length ? `
        <div class="toolbar">
          <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar OS, máquina ou responsável" data-table-search="manutencao" aria-label="Buscar ordens de serviço"></div>
          <select class="select-mini" data-filter-view="manutencao" data-filter-key="status" aria-label="Filtrar situação">
            ${opcoesStatus.map((o) => `<option value="${h(o.value)}" ${filtros.status === o.value ? 'selected' : ''}>${h(o.label)}</option>`).join('')}
          </select>
          <select class="select-mini" data-filter-view="manutencao" data-filter-key="tipo" aria-label="Filtrar tipo">
            ${opcoesTipo.map((o) => `<option value="${h(o.value)}" ${filtros.tipo === o.value ? 'selected' : ''}>${h(o.label)}</option>`).join('')}
          </select>
          <select class="select-mini" data-filter-view="manutencao" data-filter-key="maquina" aria-label="Filtrar máquina">
            ${opcoesMaquina.map((o) => `<option value="${h(o.value)}" ${filtros.maquina === o.value ? 'selected' : ''}>${h(o.label)}</option>`).join('')}
          </select>
          <button class="btn btn-ghost btn-sm" data-action="reset-manutencao">${U.icon('filter')} Limpar filtros</button>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Serviço</th><th>Máquina</th><th>Abertura</th><th>Conclusão</th><th>Situação</th><th>Custo</th><th>Responsável</th><th></th></tr></thead>
            <tbody>${linhasHtml}</tbody>
          </table>
        </div>` : C.empty({
          icon: 'wrench',
          title: 'Nenhuma ordem de serviço',
          text: 'Registre a primeira manutenção para acompanhar custos, paradas e revisões preventivas.',
          action: `<button class="btn btn-primary" data-action="new-manutencao" data-permission="state.write">${U.icon('plus')} Abrir ordem de serviço</button>`
        })}
    </section>`;

  const rodape = C.card({
    title: 'Indicadores da frota',
    subtitle: 'Apurados a partir das ordens de serviço e das leituras de horímetro.',
    body: `
      <div class="maint-summary">
        <div><span>Custo total em manutenção</span><strong>${V.money(resumo.custoTotal)}</strong></div>
        <div><span>Custo por hora trabalhada (12 meses)</span><strong>${V.money(resumo.custoPorHora)}</strong></div>
        <div><span>Horas apuradas (12 meses)</span><strong>${U.num(resumo.horasTrabalhadas)} h</strong></div>
        <div><span>Dias de máquina parada</span><strong>${U.num(resumo.diasParados)} ${U.plural(resumo.diasParados, 'dia', 'dias')}</strong></div>
      </div>
      <p class="maint-hint">${U.icon('info')} Os custos das OS concluídas também aparecem em Despesas, Relatórios e Fluxo de caixa, na categoria Manutenção. A conclusão de uma preventiva atualiza automaticamente a última revisão e o horímetro da máquina.</p>`
  });

  return `${header}${stats}${alerta}${plano}${tabela}${rodape}`;
};

function maquinasOptions(selecionado) {
  const db = Store.get();
  if (!db.maquinas.length) return [];
  const escolhido = selecionado && Store.find('maquinas', selecionado) ? selecionado : db.maquinas[0].id;
  return { selecionado: escolhido, options: db.maquinas.map((m) => ({ value: m.id, label: m.abrev ? `${m.abrev} — ${m.nome}` : m.nome })) };
}

Views.openManutencaoModal = function (id, maquinaId) {
  const db = Store.get();
  const os = id ? Store.find('manutencoes', id) : null;
  if (id && !os) return;
  if (!db.maquinas.length) {
    C.toast('Cadastre uma máquina antes de abrir uma ordem de serviço.', 'error');
    Views.openMaquinaModal();
    return;
  }
  const selecao = maquinasOptions(os ? os.maquinaId : maquinaId);
  const maquina = Store.find('maquinas', selecao.selecionado);
  const body = `
    <div class="form-grid">
      ${C.formNote('A OS registra o serviço e seus custos. Ao concluir uma preventiva, o plano da máquina é reiniciado a partir da data e do horímetro informados.')}
      ${C.field({ label: 'Máquina', name: 'maquinaId', type: 'select', value: selecao.selecionado, options: selecao.options, required: true, full: true })}
      ${C.field({ label: 'Tipo de manutenção', name: 'tipo', type: 'select', value: os ? os.tipo : 'preventiva', options: TIPOS_MANUTENCAO, required: true })}
      ${C.field({ label: 'Situação', name: 'status', type: 'select', value: os ? os.status : 'aberta', options: STATUS_MANUTENCAO, required: true })}
      ${C.field({ label: 'Descrição do serviço', name: 'descricao', value: os ? os.descricao : '', placeholder: 'Ex.: Troca de óleo, filtros e correias', required: true, full: true })}
      ${C.formSection('Execução')}
      ${C.field({ label: 'Abertura', name: 'abertura', type: 'date', value: os ? os.abertura : U.todayISO(), required: true })}
      ${C.field({ label: 'Conclusão', name: 'conclusao', type: 'date', value: os ? os.conclusao : '', hint: 'Preencha somente quando o serviço terminar.' })}
      ${C.field({ label: 'Horímetro na abertura', name: 'horimetro', type: 'number', value: os ? os.horimetro : (maquina ? maquina.horimetro : 0), min: 0, step: '1' })}
      ${C.field({ label: 'Horímetro na conclusão', name: 'horimetroConclusao', type: 'number', value: os ? os.horimetroConclusao : '', min: 0, step: '1', hint: 'Usado como base da próxima revisão preventiva.' })}
      ${C.formSection('Custos e responsável')}
      ${C.field({ label: 'Peças (R$)', name: 'custoPecas', type: 'number', value: os ? os.custoPecas : 0, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Mão de obra (R$)', name: 'custoMaoObra', type: 'number', value: os ? os.custoMaoObra : 0, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Responsável / oficina', name: 'responsavel', value: os ? os.responsavel : '', placeholder: 'Ex.: Oficina Rural' })}
      ${C.field({ label: 'Nota fiscal', name: 'notaFiscal', value: os ? os.notaFiscal : '', placeholder: 'Ex.: NF 13120' })}
      ${C.field({ label: 'Observações', name: 'observacao', type: 'textarea', value: os ? os.observacao : '', placeholder: 'Peças trocadas, tempo de parada, próximos cuidados...', full: true })}
    </div>`;

  C.openModal({
    title: os ? 'Editar ordem de serviço' : 'Nova ordem de serviço',
    subtitle: os ? (Store.find('maquinas', os.maquinaId) ? Store.find('maquinas', os.maquinaId).nome : '') : 'Manutenção preventiva ou corretiva da frota',
    body,
    submitLabel: os ? 'Salvar alterações' : 'Abrir ordem de serviço',
    onSubmit(values) {
      const maquinaIdFinal = values.maquinaId;
      if (!maquinaIdFinal) {
        C.toast('Selecione uma máquina.', 'error');
        return false;
      }
      const concluida = values.status === 'concluida';
      const conclusao = String(values.conclusao || '');
      if (concluida && !conclusao) {
        C.toast('Informe a data de conclusão para uma OS concluída.', 'error');
        return false;
      }
      Store.upsert('manutencoes', {
        id: os ? os.id : U.uid('man'),
        maquinaId: maquinaIdFinal,
        tipo: values.tipo,
        descricao: String(values.descricao || '').trim(),
        status: values.status,
        abertura: String(values.abertura || U.todayISO()),
        conclusao: concluida ? conclusao : '',
        horimetro: U.n(values.horimetro),
        horimetroConclusao: concluida ? U.n(values.horimetroConclusao) : 0,
        custoPecas: U.n(values.custoPecas),
        custoMaoObra: U.n(values.custoMaoObra),
        responsavel: String(values.responsavel || '').trim(),
        notaFiscal: String(values.notaFiscal || '').trim(),
        observacao: String(values.observacao || '').trim(),
        atualizadoEm: new Date().toISOString()
      });
      if (concluida) Store.sincronizarManutencaoMaquina(maquinaIdFinal);
      C.toast(os ? 'Ordem de serviço atualizada.' : 'Ordem de serviço aberta.');
      App.render();
    }
  });
};

Views.concluirManutencao = function (id) {
  const os = Store.find('manutencoes', id);
  if (!os || os.status === 'concluida') return;
  const maquina = Store.find('maquinas', os.maquinaId);
  const body = `
    <div class="form-grid">
      ${C.formNote('Ao concluir, a preventiva reinicia o plano da máquina e o custo passa a aparecer em Despesas, Relatórios e Fluxo de caixa.')}
      ${C.field({ label: 'Data de conclusão', name: 'conclusao', type: 'date', value: U.todayISO(), required: true })}
      ${C.field({ label: 'Horímetro na conclusão', name: 'horimetroConclusao', type: 'number', value: maquina ? maquina.horimetro : U.n(os.horimetro), min: 0, step: '1', required: true })}
      ${C.field({ label: 'Peças (R$)', name: 'custoPecas', type: 'number', value: os.custoPecas, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Mão de obra (R$)', name: 'custoMaoObra', type: 'number', value: os.custoMaoObra, min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Nota fiscal', name: 'notaFiscal', value: os.notaFiscal || '', placeholder: 'Ex.: NF 13120' })}
      ${C.field({ label: 'Observações finais', name: 'observacao', type: 'textarea', value: os.observacao || '', placeholder: 'Serviços executados, tempo de parada...', full: true })}
    </div>`;

  C.openModal({
    title: 'Concluir ordem de serviço',
    subtitle: os.descricao || 'Manutenção da frota',
    body,
    submitLabel: 'Concluir OS',
    onSubmit(values) {
      Store.upsert('manutencoes', {
        id: os.id,
        status: 'concluida',
        conclusao: String(values.conclusao || U.todayISO()),
        horimetroConclusao: U.n(values.horimetroConclusao),
        custoPecas: U.n(values.custoPecas),
        custoMaoObra: U.n(values.custoMaoObra),
        notaFiscal: String(values.notaFiscal || '').trim(),
        observacao: String(values.observacao || '').trim(),
        atualizadoEm: new Date().toISOString()
      });
      Store.sincronizarManutencaoMaquina(os.maquinaId);
      C.toast('Ordem de serviço concluída. Plano de manutenção atualizado.');
      App.render();
    }
  });
};

Views.reabrirManutencao = function (id) {
  const os = Store.find('manutencoes', id);
  if (!os) return;
  C.confirm({
    title: 'Reabrir ordem de serviço',
    message: `Reabrir <strong>${h(os.descricao || 'Manutenção')}</strong>?`,
    note: 'A data e o horímetro de conclusão serão removidos. O plano preventivo voltará a usar a revisão anterior como referência.',
    confirmLabel: 'Reabrir OS',
    danger: false,
    onConfirm() {
      Store.upsert('manutencoes', {
        id: os.id,
        status: 'aberta',
        conclusao: '',
        horimetroConclusao: 0,
        atualizadoEm: new Date().toISOString()
      });
      C.toast('Ordem de serviço reaberta.');
      App.render();
    }
  });
};

Views.deleteManutencao = function (id) {
  const os = Store.find('manutencoes', id);
  if (!os) return;
  C.confirm({
    title: 'Excluir ordem de serviço',
    message: `Excluir <strong>${h(os.descricao || 'Manutenção')}</strong>?`,
    note: 'O custo desta OS deixará de aparecer em Despesas, Relatórios e Fluxo de caixa.',
    confirmLabel: 'Excluir OS',
    onConfirm() {
      Store.remove('manutencoes', id);
      C.toast('Ordem de serviço excluída.');
      App.render();
    }
  });
};

Views.exportarManutencaoCsv = function () {
  const colunas = ['Abertura', 'Conclusão', 'Máquina', 'Tipo', 'Serviço', 'Situação', 'Horímetro abertura', 'Horímetro conclusão', 'Peças', 'Mão de obra', 'Custo total', 'Responsável', 'Nota fiscal', 'Observação'];
  const linhas = [colunas];
  Store.get().manutencoes.slice().sort((a, b) => String(b.abertura || '').localeCompare(String(a.abertura || ''))).forEach((o) => {
    const maquina = Store.find('maquinas', o.maquinaId);
    linhas.push([
      o.abertura, o.conclusao, maquina ? (maquina.abrev || maquina.nome) : 'Máquina removida',
      tipoManutencao(o.tipo), o.descricao, statusManutencao(o.status).label,
      U.n(o.horimetro), U.n(o.horimetroConclusao), U.n(o.custoPecas).toFixed(2),
      U.n(o.custoMaoObra).toFixed(2), (U.n(o.custoPecas) + U.n(o.custoMaoObra)).toFixed(2),
      o.responsavel, o.notaFiscal, o.observacao
    ]);
  });
  const csv = linhas.map((linha) => linha.map((celula) => `"${String(celula ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  U.download(`agrocaixa-manutencao-${U.todayISO()}.csv`, `\uFEFF${csv}`, 'text/csv');
  C.toast('Manutenções em CSV baixadas.');
};
