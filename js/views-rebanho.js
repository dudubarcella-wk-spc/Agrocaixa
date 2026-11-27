/* ============================================================
   Telas — Bovinos e Ovinos
   ============================================================ */
'use strict';

Views.rebanho = function (kind) {
  const isOvino = kind === 'ovinos';
  const db = Store.get();
  const lotes = isOvino ? db.ovinos : db.bovinos;
  const config = isOvino
    ? { titulo: 'Ovinos', singular: 'lote de ovinos', criatura: 'ovinos', icon: 'sheep', novo: 'new-ovino', acaoNova: 'Novo lote de ovinos' }
    : { titulo: 'Bovinos', singular: 'lote de bovinos', criatura: 'bovinos', icon: 'cow', novo: 'new-bovino', acaoNova: 'Novo lote de bovinos' };

  const total = { cabecas: 0, arrobas: 0, receita: 0, custo: 0, lucro: 0, gmdPonderado: 0, rendPonderado: 0, precoPonderado: 0 };
  lotes.forEach((l) => {
    const c = Store.calcLote(l);
    total.cabecas += c.quantidade;
    total.arrobas += c.arrobas;
    total.receita += c.receita;
    total.custo += c.custos;
    total.lucro += c.lucro;
    total.gmdPonderado += c.gmd * c.quantidade;
    total.rendPonderado += c.rendimento * c.quantidade;
    total.precoPonderado += c.precoArroba * c.arrobas;
  });
  const gmd = total.cabecas ? total.gmdPonderado / total.cabecas : 0;
  const rendimento = total.cabecas ? total.rendPonderado / total.cabecas : 0;
  const precoMedio = total.arrobas ? total.precoPonderado / total.arrobas : 0;
  const custoArroba = total.arrobas ? total.custo / total.arrobas : 0;
  const lucroArroba = total.arrobas ? total.lucro / total.arrobas : 0;
  const margem = total.receita ? (total.lucro / total.receita) * 100 : 0;

  const custos = V.CUSTOS_LOTE.map((cat) => ({
    label: cat.curto,
    valor: U.sum(lotes, (l) => l[cat.key])
  })).filter((item) => item.valor > 0);

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Pecuária · ${isOvino ? 'ovinos' : 'bovinos'}</span>
        <h1>${config.titulo}</h1>
        <p>${isOvino
          ? 'Controle os custos do rebanho de ovinos e acompanhe o lucro pelo ganho de peso, por quilo e por arroba.'
          : 'Controle os custos do rebanho bovino e acompanhe o lucro pelo ganho de peso, por quilo e por arroba.'}</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" data-action="${config.novo}">${U.icon('plus')} ${config.acaoNova}</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--5">
      ${C.stat({ label: 'Cabeças', value: `${U.num(total.cabecas)} <small>cab.</small>`, raw: true, icon: config.icon, sub: `${lotes.length} ${U.plural(lotes.length, 'lote', 'lotes')} em acompanhamento` })}
      ${C.stat({ label: 'Arrobas produzidas', value: `${U.num(total.arrobas, 1)} <small>@</small>`, raw: true, icon: 'scale', tone: 'amber', sub: 'Peso vivo convertido em arrobas' })}
      ${C.stat({ label: 'Receita prevista', value: V.short(total.receita), icon: 'trend-up', tone: 'lime', sub: `${V.money(precoMedio)} por arroba` })}
      ${C.stat({ label: 'Custo total', value: V.short(total.custo), icon: 'wallet', tone: 'amber', sub: `${V.money(custoArroba)} de custo por arroba` })}
      ${C.stat({ label: 'Resultado do rebanho', value: V.short(total.lucro), icon: 'target', accent: true, sub: `Lucro de ${V.money(lucroArroba)} por arroba` })}
    </div>`;

  let analise = '';
  if (lotes.length) {
    const custoCard = `
      <section class="card">
        <div class="card-head">
          <div><h2>Área de custo do rebanho</h2><p>Onde o dinheiro está sendo aplicado</p></div>
          <span class="badge badge--amber">${U.brlShort(total.custo)} no total</span>
        </div>
        <div class="card-body">
          ${custos.length
            ? C.barList(custos.map((c) => ({ ...c, tone: c.label === 'Aquisição' ? 'blue' : '' })), (v) => U.brlShort(v))
            : `<div class="alert-empty">${U.icon('wallet')} Nenhum custo lançado nos lotes ainda.</div>`}
          <div class="calc-preview" style="margin-top:16px">
            <span>Custo total <strong>${V.short(total.custo)}</strong></span>
            <span>Custo por @ <strong>${V.money(custoArroba)}</strong></span>
          </div>
        </div>
      </section>`;

    const indicadoresCard = `
      <section class="card">
        <div class="card-head">
          <div><h2>Área de lucro e eficiência</h2><p>Ganho de peso e retorno por arroba</p></div>
        </div>
        <div class="card-body">
          <div class="summary-list">
            <div class="summary-row">
              <span class="summary-ic">${U.icon('scale')}</span>
              <span class="summary-body"><span class="summary-title">Arrobas por cabeça</span><span class="summary-sub">Média do rebanho</span></span>
              <span class="summary-val">${U.num(total.cabecas ? total.arrobas / total.cabecas : 0, 2)} @</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic">${U.icon('trend-up')}</span>
              <span class="summary-body"><span class="summary-title">Ganho médio diário</span><span class="summary-sub">Média ponderada dos lotes</span></span>
              <span class="summary-val">${U.num(gmd, 2)} kg/dia</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic amber">${U.icon('target')}</span>
              <span class="summary-body"><span class="summary-title">Lucro por arroba</span><span class="summary-sub">Receita menos o custo de cada @</span></span>
              <span class="summary-val ${lucroArroba >= 0 ? 'cell-pos' : 'cell-neg'}">${V.money(lucroArroba)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic purple">${U.icon('gauge')}</span>
              <span class="summary-body"><span class="summary-title">Rendimento de carcaça</span><span class="summary-sub">Média ponderada informada</span></span>
              <span class="summary-val">${U.num(rendimento, 1)}%</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic blue">${U.icon('coins')}</span>
              <span class="summary-body"><span class="summary-title">Preço médio da arroba</span><span class="summary-sub">Referência dos lotes</span></span>
              <span class="summary-val">${V.money(precoMedio)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic">${U.icon('leaf')}</span>
              <span class="summary-body"><span class="summary-title">Margem do rebanho</span><span class="summary-sub">Lucro sobre a receita prevista</span></span>
              <span class="summary-val ${margem >= 0 ? 'cell-pos' : 'cell-neg'}">${U.pct(margem)}</span>
            </div>
          </div>
        </div>
      </section>`;

    analise = `<div class="section-grid grid-2">${custoCard}${indicadoresCard}</div>`;
  }

  const cards = lotes.map((lote) => loteCard(kind, lote)).join('');

  const lista = lotes.length
    ? `<div class="lote-grid">${cards}</div>`
    : `<section class="card">${C.empty({
        icon: config.icon,
        title: `Nenhum ${config.singular} cadastrado`,
        text: 'Cadastre um lote com peso de entrada, peso atual e custos para ver o lucro por quilo e por arroba se formar automaticamente.',
        action: `<button class="btn btn-primary" data-action="${config.novo}">${U.icon('plus')} Cadastrar primeiro lote</button>`
      })}</section>`;

  return `${header}${stats}${analise}${lista}
    <p class="mini-note">
      ${U.icon('info')} Arrobas = peso vivo × rendimento de carcaça ÷ 15 kg. O lucro por quilo considera o ganho de peso total do lote.
      Ajuste o rendimento conforme a realidade da sua região.
    </p>`;
};

function loteCard(kind, lote) {
  const isOvino = kind === 'ovinos';
  const c = Store.calcLote(lote);
  const negativo = c.lucro < 0;
  const dataEntrada = U.fmtDateShort(lote.dataEntrada);
  const dataPesagem = U.fmtDateShort(lote.dataPesagem);

  const custoLinhas = V.CUSTOS_LOTE.map((cat) => {
    const valor = U.n(lote[cat.key]);
    return `<div class="cost-line"><span>${U.esc(cat.label)}</span><strong>${valor > 0 ? V.money(valor) : '—'}</strong></div>`;
  }).join('');

  return `
    <article class="card lote">
      <div class="lote-head">
        <div class="lote-avatar ${isOvino ? 'ovino' : ''}">${U.icon(isOvino ? 'sheep' : 'cow')}</div>
        <div class="lote-title-wrap">
          <div class="lote-title">${h(lote.nome)}</div>
          <div class="lote-meta">
            ${C.badge(lote.categoria || 'Lote')}
            <span>${U.num(c.quantidade)} cabeças</span>
            <span>·</span>
            <span>rend. ${U.num(c.rendimento, 1)}%</span>
          </div>
        </div>
        <div class="row-actions">
          <button class="mini-btn" data-action="edit-lote" data-kind="${kind}" data-id="${lote.id}" title="Editar lote">${U.icon('pencil')}</button>
          <button class="mini-btn danger" data-action="delete-lote" data-kind="${kind}" data-id="${lote.id}" title="Excluir lote">${U.icon('trash')}</button>
        </div>
      </div>

      <div class="lote-body">
        <div class="lote-pesos">
          <div class="peso-box">
            <span>Peso de entrada</span>
            <strong>${U.num(c.pesoEntrada)} <small>kg</small></strong>
            <small>${dataEntrada}</small>
          </div>
          <div class="peso-arrow">
            ${U.icon('arrow-right')}
            <span>${V.signed(c.ganhoCabeca)} kg</span>
          </div>
          <div class="peso-box">
            <span>Peso atual</span>
            <strong>${U.num(c.pesoAtual)} <small>kg</small></strong>
            <small>${dataPesagem}</small>
          </div>
        </div>

        <div class="lote-split">
          <div class="lote-block">
            <h4>${U.icon('wallet')} Área de custo</h4>
            <div class="cost-lines">
              ${custoLinhas}
              <div class="cost-line total"><span>Custo total</span><strong>${V.money(c.custos)}</strong></div>
            </div>
          </div>
          <div class="lote-result ${negativo ? 'neg' : ''}">
            <h4>${U.icon(negativo ? 'trend-down' : 'trend-up')} Área de lucro</h4>
            <div class="result-main">
              <span>Lucro do lote</span>
              <strong>${V.short(c.lucro)}</strong>
            </div>
            <div class="cell-sub">${U.num(c.arrobas, 1)} arrobas · receita ${V.short(c.receita)}</div>
            <div class="result-mini">
              <div><span>Lucro por @</span><strong>${V.money(c.lucroArroba)}</strong></div>
              <div><span>Lucro por kg</span><strong>${V.money(c.lucroKg)}</strong></div>
              <div><span>Custo por @</span><strong>${V.money(c.custoArroba)}</strong></div>
              <div><span>Margem</span><strong>${U.pct(c.margem)}</strong></div>
            </div>
            <div class="result-bar"><span style="width:${U.clamp(c.margem, 0, 100)}%"></span></div>
          </div>
        </div>
      </div>

      <div class="lote-foot">
        <span>${U.num(c.dias)} dias · GMD ${U.num(c.gmd, 2)} kg/dia · ${U.num(c.ganhoTotal)} kg ganhos no lote</span>
        <div class="row-actions">
          <button class="btn btn-sm btn-soft" data-action="pesar-lote" data-kind="${kind}" data-id="${lote.id}">${U.icon('scale')} Registrar pesagem</button>
        </div>
      </div>
    </article>`;
}

// ------------------------------------------------------------------
// Formulário de lote
// ------------------------------------------------------------------
Views.openLoteModal = function (kind, id) {
  const isOvino = kind === 'ovinos';
  const colecao = isOvino ? 'ovinos' : 'bovinos';
  const lote = id ? Store.find(colecao, id) : null;
  const categorias = isOvino ? Store.CATEGORIAS_OVINO : Store.CATEGORIAS_BOVINO;
  const precoPadrao = isOvino ? 460 : 318;
  const rendimentoPadrao = isOvino ? 48 : 50;

  const body = `
    <div class="form-grid">
      ${C.formSection('Identificação do lote')}
      ${C.field({ label: 'Nome do lote', name: 'nome', value: lote ? lote.nome : '', placeholder: isOvino ? 'Ex.: Cordeiros — Terminação' : 'Ex.: Nelore — Engorda', required: true })}
      ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', value: lote ? lote.categoria : categorias[0], options: categorias })}
      ${C.field({ label: 'Quantidade de animais', name: 'quantidade', type: 'number', value: lote ? lote.quantidade : '', required: true, min: 1, step: '1', hint: 'Cabeças no lote.' })}
      ${C.field({ label: 'Data de entrada', name: 'dataEntrada', type: 'date', value: lote && lote.dataEntrada ? lote.dataEntrada : U.todayISO() })}

      ${C.formSection('Peso e avaliação')}
      ${C.field({ label: 'Peso de entrada', name: 'pesoEntrada', type: 'number', value: lote ? lote.pesoEntrada : '', min: 0, step: '0.1', hint: 'Peso médio por animal, em kg.' })}
      ${C.field({ label: 'Peso atual', name: 'pesoAtual', type: 'number', value: lote ? lote.pesoAtual : '', required: true, min: 0, step: '0.1', hint: 'Peso médio atual por animal, em kg.' })}
      ${C.field({ label: 'Data da pesagem', name: 'dataPesagem', type: 'date', value: lote && lote.dataPesagem ? lote.dataPesagem : U.todayISO() })}
      ${C.field({ label: 'Rendimento de carcaça', name: 'rendimento', type: 'number', value: lote ? lote.rendimento : rendimentoPadrao, required: true, min: 1, max: 100, step: '0.1', hint: `% do peso vivo que vira carcaça (padrão ${rendimentoPadrao}%).` })}
      ${C.field({ label: 'Preço da arroba', name: 'precoArroba', type: 'number', value: lote ? lote.precoArroba : precoPadrao, required: true, min: 0, step: '0.01', prefix: 'R$', hint: 'Valor de venda por arroba.' })}

      ${C.formSection('Custos do lote')}
      ${C.field({ label: 'Compra de animais', name: 'aquisicao', type: 'number', value: lote ? lote.aquisicao : '', min: 0, step: '0.01', prefix: 'R$', hint: 'Deixe 0 se os animais nasceram na fazenda.' })}
      ${C.field({ label: 'Alimentação / comida', name: 'racao', type: 'number', value: lote ? lote.racao : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Água', name: 'agua', type: 'number', value: lote ? lote.agua : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Suplementos', name: 'suplemento', type: 'number', value: lote ? lote.suplemento : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Medicamentos', name: 'medicamento', type: 'number', value: lote ? lote.medicamento : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Veterinário', name: 'veterinario', type: 'number', value: lote ? lote.veterinario : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Observações', name: 'obs', type: 'textarea', value: lote ? (lote.obs || '') : '', placeholder: 'Manejo, pastagem, vacinação, observações do lote...', full: true })}

      <div class="calc-preview" id="previewLote">
        <span>Arrobas <strong>—</strong></span>
        <span>Receita <strong>—</strong></span>
        <span>Custo <strong>—</strong></span>
        <span>Lucro <strong>—</strong></span>
      </div>
      ${C.formNote('O lucro é calculado pela receita (arrobas × preço da arroba) menos todos os custos do lote. O lucro por kg usa o ganho total de peso dos animais.')}
    </div>`;

  C.openModal({
    title: lote ? 'Editar lote' : `Novo ${isOvino ? 'lote de ovinos' : 'lote de bovinos'}`,
    subtitle: lote ? 'Atualize pesos, preços e custos do lote' : 'Registre o lote para calcular custo e lucro por arroba',
    body,
    submitLabel: lote ? 'Salvar alterações' : 'Cadastrar lote',
    size: 'lg',
    onSubmit(values) {
      const nome = String(values.nome || '').trim();
      if (!nome) throw new Error('Informe o nome do lote.');
      const quantidade = U.n(values.quantidade);
      if (quantidade <= 0) throw new Error('Informe a quantidade de animais.');
      const pesoAtual = U.n(values.pesoAtual);
      if (pesoAtual <= 0) throw new Error('Informe o peso atual dos animais.');

      const entity = {
        id: lote ? lote.id : U.uid(isOvino ? 'ovi' : 'bov'),
        nome,
        categoria: values.categoria,
        quantidade,
        dataEntrada: values.dataEntrada || U.todayISO(),
        pesoEntrada: U.n(values.pesoEntrada),
        pesoAtual,
        dataPesagem: values.dataPesagem || U.todayISO(),
        rendimento: U.n(values.rendimento) || rendimentoPadrao,
        precoArroba: U.n(values.precoArroba),
        aquisicao: U.n(values.aquisicao),
        racao: U.n(values.racao),
        agua: U.n(values.agua),
        suplemento: U.n(values.suplemento),
        medicamento: U.n(values.medicamento),
        veterinario: U.n(values.veterinario),
        obs: String(values.obs || '').trim()
      };
      Store.upsert(colecao, entity);
      C.toast(lote ? 'Lote atualizado.' : 'Lote cadastrado.');
      App.render();
    }
  });

  binderPreviewLote();
};

function binderPreviewLote() {
  const form = document.getElementById('modalForm');
  const preview = document.getElementById('previewLote');
  if (!form || !preview) return;

  const update = () => {
    const values = Object.fromEntries(new FormData(form).entries());
    const c = Store.calcLote({
      quantidade: values.quantidade,
      pesoEntrada: values.pesoEntrada,
      pesoAtual: values.pesoAtual,
      rendimento: values.rendimento,
      precoArroba: values.precoArroba,
      aquisicao: values.aquisicao,
      racao: values.racao,
      agua: values.agua,
      suplemento: values.suplemento,
      medicamento: values.medicamento,
      veterinario: values.veterinario,
      dataEntrada: values.dataEntrada,
      dataPesagem: values.dataPesagem
    });
    preview.innerHTML = `
      <span>Arrobas <strong>${U.num(c.arrobas, 1)}</strong></span>
      <span>Receita <strong>${V.short(c.receita)}</strong></span>
      <span>Custo <strong>${V.short(c.custos)}</strong></span>
      <span>Lucro <strong style="color:${c.lucro >= 0 ? 'var(--green-700)' : 'var(--red)'}">${V.short(c.lucro)}</strong></span>`;
  };

  form.addEventListener('input', update);
  update();
}

Views.deleteLote = function (kind, id) {
  const colecao = kind === 'ovinos' ? 'ovinos' : 'bovinos';
  const lote = Store.find(colecao, id);
  if (!lote) return;
  C.confirm({
    title: 'Excluir lote',
    message: `Excluir o lote <strong>${h(lote.nome)}</strong>?`,
    note: 'Os custos do lote deixarão de aparecer em Despesas. Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir lote',
    onConfirm() {
      Store.remove(colecao, id);
      C.toast('Lote excluído.');
      App.render();
    }
  });
};

Views.openPesagemModal = function (kind, id) {
  const colecao = kind === 'ovinos' ? 'ovinos' : 'bovinos';
  const lote = Store.find(colecao, id);
  if (!lote) return;
  const c = Store.calcLote(lote);

  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Novo peso médio por animal', name: 'pesoAtual', type: 'number', value: lote.pesoAtual, required: true, min: 0, step: '0.1', hint: `Peso registrado anteriormente: ${U.num(lote.pesoAtual)} kg.` })}
      ${C.field({ label: 'Data da pesagem', name: 'dataPesagem', type: 'date', value: U.todayISO(), required: true })}
      <div class="calc-preview" id="previewPesagem">
        <span>Ganho <strong>—</strong></span>
        <span>Arrobas do lote <strong>—</strong></span>
      </div>
      ${C.formNote(`O lote tem ${U.num(c.quantidade)} animais e está em ${h(lote.nome)}.`)}
    </div>`;

  C.openModal({
    title: 'Registrar pesagem',
    subtitle: 'Atualize o peso para recalcular o lucro do lote',
    body,
    submitLabel: 'Salvar pesagem',
    size: 'sm',
    onSubmit(values) {
      const peso = U.n(values.pesoAtual);
      if (peso <= 0) throw new Error('Informe o novo peso.');
      Store.upsert(colecao, {
        id: lote.id,
        pesoAtual: peso,
        dataPesagem: values.dataPesagem || U.todayISO()
      });
      C.toast('Pesagem registrada e lucro recalculado.');
      App.render();
    }
  });

  const form = document.getElementById('modalForm');
  const preview = document.getElementById('previewPesagem');
  if (!form || !preview) return;
  const update = () => {
    const peso = U.n(new FormData(form).get('pesoAtual'));
    const ganho = peso - U.n(lote.pesoEntrada);
    const arrobas = U.n(lote.quantidade) * ((peso * (U.n(lote.rendimento) / 100)) / 15);
    preview.innerHTML = `
      <span>Ganho por cabeça <strong>${V.signed(ganho, 1)} kg</strong></span>
      <span>Arrobas do lote <strong>${U.num(arrobas, 1)}</strong></span>`;
  };
  form.addEventListener('input', update);
  update();
};
