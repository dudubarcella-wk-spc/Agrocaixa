/* ============================================================
   Tela — Lavoura
   ============================================================ */
'use strict';

Views.lavoura = function () {
  const db = Store.get();
  const safrasDisponiveis = Array.from(new Set(
    db.talhoes.map((t) => String(t.safra || '').trim()).filter(Boolean)
  )).sort((a, b) => {
    const ano = (nome) => {
      const match = String(nome).match(/(?:19|20)\d{2}/);
      return match ? Number(match[0]) : 0;
    };
    return ano(b) - ano(a) || String(b).localeCompare(String(a), 'pt-BR');
  });

  if (V.VS.lavoura.safra !== 'todas' && !safrasDisponiveis.includes(V.VS.lavoura.safra)) {
    V.VS.lavoura.safra = 'todas';
  }
  const safraFiltro = V.VS.lavoura.safra;
  const talhoes = safraFiltro === 'todas'
    ? db.talhoes
    : db.talhoes.filter((t) => String(t.safra || '').trim() === safraFiltro);

  const totals = talhoes.reduce((acc, t) => {
    const c = Store.calcTalhao(t);
    acc.receita += c.receita;
    acc.custos += c.custos;
    acc.lucro += c.lucro;
    acc.hectares += c.hectares;
    acc.sacas += c.sacas;
    return acc;
  }, { receita: 0, custos: 0, lucro: 0, hectares: 0, sacas: 0 });
  const culturas = Store.culturasResumo(talhoes);
  const margem = totals.receita ? (totals.lucro / totals.receita) * 100 : 0;
  const lucroHa = totals.hectares ? totals.lucro / totals.hectares : 0;
  const custoHa = totals.hectares ? totals.custos / totals.hectares : 0;
  const receitaHa = totals.hectares ? totals.receita / totals.hectares : 0;
  const custoSaca = totals.sacas ? totals.custos / totals.sacas : 0;

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Produção agrícola${safraFiltro !== 'todas' ? ` · safra ${h(safraFiltro)}` : ''}</span>
        <h1>Lavoura</h1>
        <p>Área total, culturas plantadas e resultado por talhão. O lucro é calculado pela produção estimada menos os custos da safra.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="goto" data-route="#/safras">${U.icon('calendar')} Comparar safras</button>
        <button class="btn btn-primary" data-action="new-talhao">${U.icon('plus')} Novo talhão</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--5">
      ${C.stat({ label: 'Área plantada', value: `${U.num(totals.hectares)} <small>ha</small>`, raw: true, icon: 'sprout', sub: `${talhoes.length} ${U.plural(talhoes.length, 'talhão', 'talhões')}` })}
      ${C.stat({ label: 'Produção estimada', value: `${U.num(totals.sacas)} <small>sc</small>`, raw: true, icon: 'wheat', tone: 'amber', sub: 'Soma de toda a lavoura' })}
      ${C.stat({ label: 'Receita prevista', value: V.short(totals.receita), icon: 'trend-up', tone: 'lime', sub: `${U.brlShort(receitaHa)} por hectare` })}
      ${C.stat({ label: 'Custo total', value: V.short(totals.custos), icon: 'wallet', tone: 'amber', sub: `${U.brlShort(custoHa)} por hectare` })}
      ${C.stat({ label: 'Resultado da lavoura', value: V.short(totals.lucro), icon: 'target', accent: true, sub: `Margem de ${U.pct(margem)}` })}
    </div>`;

  let analise = '';
  if (talhoes.length) {
    const culturaRows = culturas.map((c) => {
      const cor = V.culturaCor(c.nome);
      return `
        <div class="summary-row">
          <span class="summary-ic" style="background:${cor}1c;color:${cor}">${U.icon('wheat')}</span>
          <span class="summary-body">
            <span class="summary-title">${h(c.nome)}</span>
            <span class="summary-sub">${c.talhoes} ${U.plural(c.talhoes, 'talhão', 'talhões')} · ${U.pct(totals.hectares ? (c.hectares / totals.hectares) * 100 : 0)} da área</span>
          </span>
          <span class="summary-val">${U.num(c.hectares, 1)} ha</span>
        </div>`;
    }).join('');

    const ocupacao = `
      <section class="card">
        <div class="card-head">
          <div><h2>Ocupação da lavoura</h2><p>O que está plantado em cada área</p></div>
          <span class="badge badge--lime">${U.num(totals.hectares)} ha no total</span>
        </div>
        <div class="card-body">
          ${V.stackedCulturas(culturas, totals.hectares)}
          <div class="summary-list" style="margin-top:14px">${culturaRows}</div>
        </div>
      </section>`;

    const indicadores = `
      <section class="card">
        <div class="card-head">
          <div><h2>Indicadores da lavoura</h2><p>Números médios por hectare e por saca</p></div>
        </div>
        <div class="card-body">
          <div class="summary-list">
            <div class="summary-row">
              <span class="summary-ic">${U.icon('trend-up')}</span>
              <span class="summary-body"><span class="summary-title">Receita média</span><span class="summary-sub">Por hectare plantado</span></span>
              <span class="summary-val">${U.brl(receitaHa)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic amber">${U.icon('wallet')}</span>
              <span class="summary-body"><span class="summary-title">Custo médio</span><span class="summary-sub">Por hectare plantado</span></span>
              <span class="summary-val">${U.brl(custoHa)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic">${U.icon('target')}</span>
              <span class="summary-body"><span class="summary-title">Lucro médio</span><span class="summary-sub">Por hectare plantado</span></span>
              <span class="summary-val ${lucroHa >= 0 ? 'cell-pos' : 'cell-neg'}">${U.brl(lucroHa)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic blue">${U.icon('scale')}</span>
              <span class="summary-body"><span class="summary-title">Custo por saca</span><span class="summary-sub">Quanto custa produzir cada saca</span></span>
              <span class="summary-val">${U.brl(custoSaca)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic">${U.icon('leaf')}</span>
              <span class="summary-body"><span class="summary-title">Margem da lavoura</span><span class="summary-sub">Lucro sobre a receita prevista</span></span>
              <span class="summary-val ${margem >= 0 ? 'cell-pos' : 'cell-neg'}">${U.pct(margem)}</span>
            </div>
          </div>
        </div>
      </section>`;

    analise = `<div class="section-grid grid-2">${ocupacao}${indicadores}</div>`;
  }

  const rows = talhoes.map((t) => {
    const c = Store.calcTalhao(t);
    return `
      <tr data-search="${h(`${t.nome} ${t.cultura} ${t.safra || ''}`)}">
        <td>
          <div class="cell-main">${h(t.nome)}</div>
          <div class="cell-sub">${h(t.safra || 'Safra não informada')} · plantio ${U.fmtDate(t.dataPlantio)}</div>
        </td>
        <td>${V.culturaTag(t.cultura)}</td>
        <td class="num"><span class="cell-strong">${U.num(c.hectares, 1)}</span> ha</td>
        <td class="num"><span class="cell-strong">${U.num(t.produtividade, 1)}</span> sc/ha<div class="cell-sub">${U.num(c.sacas)} sc no total</div></td>
        <td class="num"><span class="cell-strong">${V.short(c.custos)}</span><div class="cell-sub">${U.brlShort(c.custoHa)}/ha</div></td>
        <td class="num"><span class="cell-strong">${V.short(c.receita)}</span><div class="cell-sub">${U.brl(t.precoSaca)}/sc</div></td>
        <td class="num">
          <span class="${c.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(c.lucro)}</span>
          <div class="cell-sub">margem ${U.pct(c.margem)}</div>
        </td>
        <td class="cell-actions">
          <div class="row-actions">
            <button class="mini-btn" data-action="edit-talhao" data-id="${t.id}" title="Editar talhão">${U.icon('pencil')}</button>
            <button class="mini-btn danger" data-action="delete-talhao" data-id="${t.id}" title="Excluir talhão">${U.icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div><h2>Talhões cadastrados</h2><p>Detalhamento por área, cultura e resultado</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-talhao">${U.icon('plus')} Adicionar talhão</button>
      </div>
      ${talhoes.length ? `
        <div class="toolbar">
          <div class="search">
            ${U.icon('search')}
            <input type="search" placeholder="Buscar por talhão ou cultura" data-table-search="lavoura" aria-label="Buscar talhões">
          </div>
          ${safrasDisponiveis.length ? `
            <select class="select-mini" data-filter-view="lavoura" data-filter-key="safra" aria-label="Filtrar por safra">
              <option value="todas" ${safraFiltro === 'todas' ? 'selected' : ''}>Todas as safras</option>
              ${safrasDisponiveis.map((s) => `<option value="${h(s)}" ${safraFiltro === s ? 'selected' : ''}>Safra ${h(s)}</option>`).join('')}
            </select>` : ''}
          <span class="spacer"></span>
          <span class="text-muted" style="font-size:11.5px"><span data-search-count>${talhoes.length}</span> talhões</span>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Talhão</th>
                <th>Cultura</th>
                <th class="num">Área</th>
                <th class="num">Produtividade</th>
                <th class="num">Custos</th>
                <th class="num">Receita</th>
                <th class="num">Resultado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong>${talhoes.length}</strong> ${U.plural(talhoes.length, 'talhão', 'talhões')}${safraFiltro !== 'todas' ? ` na safra ${h(safraFiltro)}` : ''} · <strong>${U.num(totals.hectares)}</strong> ha</span>
          <span>Receita <strong>${V.short(totals.receita)}</strong> · Custos <strong>${V.short(totals.custos)}</strong> · Resultado <strong class="${totals.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(totals.lucro)}</strong></span>
        </div>` : C.empty({
          icon: 'sprout',
          title: 'Nenhum talhão cadastrado',
          text: 'Cadastre o primeiro talhão com área, cultura e custos para acompanhar a produção e o lucro da lavoura.',
          action: `<button class="btn btn-primary" data-action="new-talhao">${U.icon('plus')} Cadastrar primeiro talhão</button>`
        })}
    </section>`;

  return `${header}${stats}${analise}${tabela}`;
};

// ------------------------------------------------------------------
// Formulário de talhão
// ------------------------------------------------------------------
Views.openTalhaoModal = function (id) {
  const talhao = id ? Store.find('talhoes', id) : null;
  const ano = new Date().getFullYear();
  const safraPadrao = `${ano}/${String(ano + 1).slice(2)}`;

  const body = `
    <div class="form-grid">
      ${C.formSection('Identificação')}
      ${C.field({ label: 'Nome do talhão', name: 'nome', value: talhao ? talhao.nome : '', placeholder: 'Ex.: Talhão 01', required: true })}
      ${C.field({
        label: 'Cultura plantada', name: 'cultura', type: 'select', required: true,
        value: talhao ? talhao.cultura : 'Soja',
        options: Store.CULTURAS.map((c) => c.nome)
      })}
      ${C.field({ label: 'Safra', name: 'safra', value: talhao ? (talhao.safra || safraPadrao) : safraPadrao, placeholder: '2026/27' })}
      ${C.field({ label: 'Data de plantio', name: 'dataPlantio', type: 'date', value: talhao && talhao.dataPlantio ? talhao.dataPlantio : U.todayISO() })}

      ${C.formSection('Área e produtividade')}
      ${C.field({ label: 'Área do talhão (ha)', name: 'hectares', type: 'number', value: talhao ? talhao.hectares : '', required: true, min: 0, step: '0.01', hint: 'Hectares plantados neste talhão.' })}
      ${C.field({ label: 'Produtividade estimada', name: 'produtividade', type: 'number', value: talhao ? talhao.produtividade : '', min: 0, step: '0.01', hint: 'Sacas por hectare (sc/ha).' })}
      <div class="field">
        <label for="f_precoSaca">Preço da saca</label>
        <div class="price-fill">
          <div class="input-prefix"><span>R$</span><input type="number" name="precoSaca" id="f_precoSaca" value="${U.esc(talhao ? talhao.precoSaca : '')}" min="0" step="0.01" placeholder="0,00"></div>
          <button type="button" class="btn btn-ghost btn-sm" data-quote-fill title="Buscar cotação atual">${U.icon('refresh')} Cotação</button>
        </div>
        <span class="hint">Opcional: traga a cotação de soja, milho ou trigo convertida por saca.</span>
      </div>
      ${C.field({ label: 'Observações', name: 'obs', type: 'textarea', value: talhao ? (talhao.obs || '') : '', placeholder: 'Anotações sobre o talhão, variedade, manejo...', full: true })}

      ${C.formSection('Custos da safra')}
      ${C.field({ label: 'Sementes', name: 'custoSementes', type: 'number', value: talhao ? talhao.custoSementes : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Agrotóxicos', name: 'custoAgrotoxicos', type: 'number', value: talhao ? talhao.custoAgrotoxicos : '', min: 0, step: '0.01', prefix: 'R$', hint: 'Herbicidas, fungicidas, inseticidas...' })}
      ${C.field({ label: 'Outros custos da lavoura', name: 'custoOutros', type: 'number', value: talhao ? talhao.custoOutros : '', min: 0, step: '0.01', prefix: 'R$', hint: 'Fertilizantes, frete, serviços, óleo diesel...', full: true })}

      <div class="calc-preview" id="previewTalhao">
        <span>Receita <strong>—</strong></span>
        <span>Custo <strong>—</strong></span>
        <span>Lucro <strong>—</strong></span>
      </div>
      ${C.formNote('O resultado da lavoura é estimado por: hectares × produtividade × preço da saca − custos da safra.')}
    </div>`;

  C.openModal({
    title: talhao ? 'Editar talhão' : 'Novo talhão',
    subtitle: talhao ? 'Atualize área, cultura ou custos da safra' : 'Cadastre uma área plantada e acompanhe o lucro',
    body,
    submitLabel: talhao ? 'Salvar alterações' : 'Cadastrar talhão',
    size: 'lg',
    onSubmit(values) {
      const nome = String(values.nome || '').trim();
      if (!nome) throw new Error('Informe o nome do talhão.');
      const hectares = U.n(values.hectares);
      if (hectares <= 0) throw new Error('Informe uma área maior que zero.');

      const entity = {
        id: talhao ? talhao.id : U.uid('tal'),
        nome,
        cultura: values.cultura,
        safra: String(values.safra || '').trim(),
        dataPlantio: values.dataPlantio || U.todayISO(),
        hectares,
        produtividade: U.n(values.produtividade),
        precoSaca: U.n(values.precoSaca),
        custoSementes: U.n(values.custoSementes),
        custoAgrotoxicos: U.n(values.custoAgrotoxicos),
        custoOutros: U.n(values.custoOutros),
        obs: String(values.obs || '').trim()
      };
      Store.upsert('talhoes', entity);
      C.toast(talhao ? 'Talhão atualizado.' : 'Talhão cadastrado.');
      App.render();
    }
  });

  binderPreviewTalhao();
};

function binderPreviewTalhao() {
  const form = document.getElementById('modalForm');
  const preview = document.getElementById('previewTalhao');
  if (!form || !preview) return;

  const update = () => {
    const values = Object.fromEntries(new FormData(form).entries());
    const c = Store.calcTalhao({
      hectares: values.hectares,
      produtividade: values.produtividade,
      precoSaca: values.precoSaca,
      custoSementes: values.custoSementes,
      custoAgrotoxicos: values.custoAgrotoxicos,
      custoOutros: values.custoOutros
    });
    preview.innerHTML = `
      <span>Receita <strong>${V.short(c.receita)}</strong></span>
      <span>Custo <strong>${V.short(c.custos)}</strong></span>
      <span>Lucro <strong style="color:${c.lucro >= 0 ? 'var(--green-700)' : 'var(--red)'}">${V.short(c.lucro)}</strong></span>`;
  };

  const quoteBtn = form.querySelector('[data-quote-fill]');
  if (quoteBtn) quoteBtn.addEventListener('click', () => {
    const culturaInput = form.querySelector('[name="cultura"]');
    Views.integracoes.preencherPreco(form.querySelector('[name="precoSaca"]'), culturaInput ? culturaInput.value : '');
  });

  form.addEventListener('input', update);
  update();
}

Views.deleteTalhao = function (id) {
  const talhao = Store.find('talhoes', id);
  if (!talhao) return;
  C.confirm({
    title: 'Excluir talhão',
    message: `Excluir o talhão <strong>${h(talhao.nome)}</strong>?`,
    note: 'Os custos desse talhão deixarão de aparecer em Despesas. Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir talhão',
    onConfirm() {
      Store.remove('talhoes', id);
      C.toast('Talhão excluído.');
      App.render();
    }
  });
};
