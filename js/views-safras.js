/* ============================================================
   Tela — Safras (histórico e comparação)
   ============================================================ */
'use strict';

Views.safras = function () {
  const db = Store.get();
  const safras = Store.safrasResumo();
  const emAndamento = safras.filter((s) => s.automatica);
  const fechadas = safras.filter((s) => !s.automatica);
  const totalHa = U.sum(safras, (s) => s.hectares);
  const totalLucro = U.sum(safras, (s) => s.lucro);
  const lucroMedioHa = totalHa ? totalLucro / totalHa : 0;
  const melhor = safras.slice().sort((a, b) => b.lucro - a.lucro)[0] || null;
  const ultima = safras[0] || null;
  const anterior = safras[1] || null;
  const variacao = ultima && anterior && anterior.lucro
    ? ((ultima.lucro - anterior.lucro) / Math.abs(anterior.lucro)) * 100
    : null;
  const varProd = ultima && anterior && anterior.produtividade
    ? ((ultima.produtividade - anterior.produtividade) / Math.abs(anterior.produtividade)) * 100
    : null;
  const varCustoHa = ultima && anterior && anterior.custoHa
    ? ((ultima.custoHa - anterior.custoHa) / Math.abs(anterior.custoHa)) * 100
    : null;

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Produção · histórico</span>
        <h1>Safras</h1>
        <p>Compare o resultado da safra atual com as safras passadas. A área, a produtividade e os custos de cada período ficam lado a lado para você ver o que evoluiu e o que precisa melhorar.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="goto" data-route="#/lavoura">${U.icon('sprout')} Ver lavoura</button>
        <button class="btn btn-primary" data-action="new-safra">${U.icon('plus')} Registrar safra passada</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats">
      ${C.stat({
        label: 'Safras no histórico',
        value: `${U.num(safras.length)} <small>safras</small>`,
        raw: true,
        icon: 'calendar',
        sub: `${emAndamento.length} em andamento · ${fechadas.length} ${U.plural(fechadas.length, 'fechada', 'fechadas')}`
      })}
      ${C.stat({
        label: 'Melhor resultado',
        value: melhor ? V.short(melhor.lucro) : '—',
        icon: 'target',
        tone: 'lime',
        sub: melhor ? `${h(melhor.nome)} · ${V.money(melhor.lucroHa)} por hectare` : 'Cadastre uma safra para comparar'
      })}
      ${C.stat({
        label: 'Lucro médio por hectare',
        value: V.short(lucroMedioHa),
        icon: 'trend-up',
        tone: 'amber',
        sub: `Média ponderada de ${U.num(totalHa)} ha registrados`
      })}
      ${C.stat({
        label: 'Variação da última safra',
        value: variacao === null ? '—' : `${variacao >= 0 ? '+' : ''}${U.num(variacao, 1)}%`,
        raw: true,
        icon: variacao !== null && variacao < 0 ? 'trend-down' : 'trend-up',
        tone: variacao === null ? '' : (variacao >= 0 ? 'lime' : 'red'),
        sub: anterior ? `${h(ultima.nome)} comparada a ${h(anterior.nome)}` : 'É preciso pelo menos duas safras'
      })}
    </div>`;

  if (!safras.length) {
    return `${header}${stats}
      <section class="card" style="margin-top:20px">
        ${C.empty({
          icon: 'wheat',
          title: 'Nenhuma safra registrada',
          text: 'Cadastre os totais das safras anteriores para comparar com a safra atual. Você pode registrar área, produtividade, preço da saca e custos de cada período.',
          action: `<button class="btn btn-primary" data-action="new-safra">${U.icon('plus')} Registrar primeira safra</button>`
        })}
      </section>`;
  }

  const comparison = safras.map((s, index) => {
    const older = safras[index + 1];
    const delta = older && older.lucro ? ((s.lucro - older.lucro) / Math.abs(older.lucro)) * 100 : null;
    const largura = Math.max(3, (Math.abs(s.lucro) / Math.max(1, ...safras.map((x) => Math.abs(x.lucro)))) * 100);
    return `
      <div class="safra-compare-row">
        <div class="safra-compare-head">
          <div class="safra-compare-name">
            <strong>${h(s.nome)}</strong>
            ${C.badge(s.status, s.automatica ? 'green' : 'gray', s.automatica ? 'leaf' : 'check')}
            ${delta === null ? '' : `<span class="safra-delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${U.num(Math.abs(delta), 1)}% vs anterior</span>`}
          </div>
          <div class="safra-compare-result">
            <span class="${s.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(s.lucro)}</span>
            <small>${V.money(s.lucroHa)}/ha</small>
          </div>
        </div>
        <div class="safra-bar-track">
          <div class="safra-bar-fill ${s.lucro < 0 ? 'neg' : ''}" style="width:${largura}%"></div>
        </div>
        <div class="safra-compare-meta">
          <span>${U.num(s.hectares)} ha</span>
          <span>${U.num(s.produtividade, 1)} sc/ha</span>
          <span>Receita ${V.short(s.receita)}</span>
          <span>Custo ${V.short(s.custos)}</span>
          <span>Margem ${U.pct(s.margem)}</span>
        </div>
        ${s.culturas.length ? `<div class="safra-crops">${s.culturas.map((c) => V.culturaTag(c.nome)).join('')}</div>` : ''}
      </div>`;
  }).join('');

  const comparativoCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Comparativo de resultado</h2><p>Lucro de cada safra, da mais recente para a mais antiga</p></div>
        <span class="badge badge--outline">${U.num(safras.length)} ${U.plural(safras.length, 'safra', 'safras')}</span>
      </div>
      <div class="card-body">
        <div class="safra-compare">${comparison}</div>
      </div>
    </section>`;

  const evolucaoCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>${h(ultima.nome)} vs ${anterior ? h(anterior.nome) : '—'}</h2><p>O que mudou de uma safra para outra</p></div>
      </div>
      <div class="card-body">
        ${anterior ? `
          <div class="summary-list">
            <div class="summary-row">
              <span class="summary-ic">${U.icon('trend-up')}</span>
              <span class="summary-body"><span class="summary-title">Resultado</span><span class="summary-sub">${V.short(ultima.lucro)} contra ${V.short(anterior.lucro)}</span></span>
              <span class="summary-val ${variacao >= 0 ? 'cell-pos' : 'cell-neg'}">${variacao >= 0 ? '+' : ''}${U.num(variacao, 1)}%</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic amber">${U.icon('wheat')}</span>
              <span class="summary-body"><span class="summary-title">Produtividade</span><span class="summary-sub">${U.num(ultima.produtividade, 1)} contra ${U.num(anterior.produtividade, 1)} sc/ha</span></span>
              <span class="summary-val ${varProd >= 0 ? 'cell-pos' : 'cell-neg'}">${varProd >= 0 ? '+' : ''}${U.num(varProd, 1)}%</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic blue">${U.icon('wallet')}</span>
              <span class="summary-body"><span class="summary-title">Custo por hectare</span><span class="summary-sub">${V.money(ultima.custoHa)} contra ${V.money(anterior.custoHa)}</span></span>
              <span class="summary-val ${varCustoHa <= 0 ? 'cell-pos' : 'cell-neg'}">${varCustoHa >= 0 ? '+' : ''}${U.num(varCustoHa, 1)}%</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic purple">${U.icon('scale')}</span>
              <span class="summary-body"><span class="summary-title">Custo por saca</span><span class="summary-sub">Quanto custa produzir uma saca</span></span>
              <span class="summary-val">${V.money(ultima.custoSaca)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-ic">${U.icon('target')}</span>
              <span class="summary-body"><span class="summary-title">Margem</span><span class="summary-sub">Lucro sobre a receita</span></span>
              <span class="summary-val ${ultima.margem >= 0 ? 'cell-pos' : 'cell-neg'}">${U.pct(ultima.margem)}</span>
            </div>
          </div>
          <div class="calc-preview" style="margin-top:14px">
            <span>Área atual <strong>${U.num(ultima.hectares)} ha</strong></span>
            <span>Área anterior <strong>${U.num(anterior.hectares)} ha</strong></span>
          </div>` : `
          <div class="alert-empty">${U.icon('info')} Registre uma safra anterior para ver a evolução de produtividade, custo e lucro.</div>`}
      </div>
    </section>`;

  const rows = safras.map((s) => `
    <tr data-search="${h(`${s.nome} ${s.cultura} ${s.culturas.map((c) => c.nome).join(' ')} ${s.status}`)}">
      <td>
        <div class="cell-main">${h(s.nome)}</div>
        <div class="cell-sub">${s.automatica ? `${s.talhoes} ${U.plural(s.talhoes, 'talhão', 'talhões')} · em andamento` : 'Safra fechada'}</div>
      </td>
      <td>${C.badge(s.status, s.automatica ? 'green' : 'gray')}</td>
      <td class="num"><span class="cell-strong">${U.num(s.hectares)}</span> ha</td>
      <td class="num"><span class="cell-strong">${U.num(s.produtividade, 1)}</span> sc/ha<div class="cell-sub">${U.num(s.sacas)} sc</div></td>
      <td class="num">${V.short(s.receita)}</td>
      <td class="num">${V.short(s.custos)}</td>
      <td class="num"><span class="${s.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(s.lucro)}</span><div class="cell-sub">${U.pct(s.margem)} de margem</div></td>
      <td class="num"><span class="cell-strong">${V.money(s.lucroHa)}</span><div class="cell-sub">${V.money(s.custoHa)} de custo</div></td>
      <td class="cell-actions">
        <div class="row-actions">
          <button class="mini-btn" data-action="safra-detail" data-id="${s.id}" title="Ver detalhes da safra">${U.icon('arrow-right')}</button>
          ${s.automatica
            ? `<button class="mini-btn" data-action="ver-safra-lavoura" data-safra="${h(s.nome)}" title="Ver talhões desta safra">${U.icon('sprout')}</button>`
            : `<button class="mini-btn" data-action="edit-safra" data-id="${s.id}" title="Editar safra">${U.icon('pencil')}</button>
               <button class="mini-btn danger" data-action="delete-safra" data-id="${s.id}" title="Excluir safra">${U.icon('trash')}</button>`}
        </div>
      </td>
    </tr>`).join('');

  const tabela = `
    <section class="card">
      <div class="card-head">
        <div><h2>Histórico detalhado</h2><p>Todos os números das safras registradas</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-safra">${U.icon('plus')} Adicionar safra</button>
      </div>
      <div class="toolbar">
        <div class="search">
          ${U.icon('search')}
          <input type="search" placeholder="Buscar safra ou cultura" data-table-search="safras" aria-label="Buscar safras">
        </div>
        <span class="spacer"></span>
        <span class="text-muted" style="font-size:11.5px"><span data-search-count>${safras.length}</span> safras</span>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Safra</th>
              <th>Status</th>
              <th class="num">Área</th>
              <th class="num">Produtividade</th>
              <th class="num">Receita</th>
              <th class="num">Custo</th>
              <th class="num">Resultado</th>
              <th class="num">Por hectare</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="table-foot">
        <span><strong>${safras.length}</strong> ${U.plural(safras.length, 'safra registrada', 'safras registradas')}</span>
        <span>${U.num(totalHa)} ha · Lucro acumulado <strong class="${totalLucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(totalLucro)}</strong></span>
      </div>
    </section>`;

  const aviso = safras.length < 2
    ? `<div class="alert-empty" style="margin-top:16px">${U.icon('info')} Registre pelo menos uma safra passada com área, produtividade e custos para liberar a comparação completa.</div>`
    : '';

  return `${header}${stats}
    <div class="section-grid grid-2-1">${comparativoCard}${evolucaoCard}</div>
    ${aviso}
    ${tabela}
    <p class="mini-note">${U.icon('info')} Safras em andamento são calculadas automaticamente a partir dos talhões da Lavoura. Safras fechadas usam os totais que você registra aqui e não entram no resultado atual da fazenda.</p>`;
};

// ------------------------------------------------------------------
// Detalhe de uma safra
// ------------------------------------------------------------------
Views.openSafraDetail = function (id) {
  const safra = Store.safrasResumo().find((s) => s.id === id);
  if (!safra) return;

  const talhoes = safra.automatica
    ? Store.get().talhoes.filter((t) => (String(t.safra || 'Sem safra').trim() || 'Sem safra') === safra.nome)
    : [];

  const resumo = `
    <div class="calc-preview" style="margin-bottom:16px">
      <span>Receita <strong>${V.short(safra.receita)}</strong></span>
      <span>Custo <strong>${V.short(safra.custos)}</strong></span>
      <span>Lucro <strong class="${safra.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(safra.lucro)}</strong></span>
      <span>Lucro/ha <strong>${V.money(safra.lucroHa)}</strong></span>
    </div>`;

  const indicadores = `
    <div class="summary-list">
      <div class="summary-row">
        <span class="summary-ic">${U.icon('map-pin')}</span>
        <span class="summary-body"><span class="summary-title">Área da safra</span><span class="summary-sub">${safra.talhoes ? `${safra.talhoes} ${U.plural(safra.talhoes, 'talhão', 'talhões')}` : 'Área total registrada'}</span></span>
        <span class="summary-val">${U.num(safra.hectares)} ha</span>
      </div>
      <div class="summary-row">
        <span class="summary-ic amber">${U.icon('wheat')}</span>
        <span class="summary-body"><span class="summary-title">Produtividade média</span><span class="summary-sub">${U.num(safra.sacas)} sacas no total</span></span>
        <span class="summary-val">${U.num(safra.produtividade, 1)} sc/ha</span>
      </div>
      <div class="summary-row">
        <span class="summary-ic blue">${U.icon('coins')}</span>
        <span class="summary-body"><span class="summary-title">Preço médio da saca</span><span class="summary-sub">Referência do período</span></span>
        <span class="summary-val">${V.money(safra.precoSaca)}</span>
      </div>
      <div class="summary-row">
        <span class="summary-ic">${U.icon('wallet')}</span>
        <span class="summary-body"><span class="summary-title">Custo por saca</span><span class="summary-sub">${V.money(safra.custoHa)} de custo por hectare</span></span>
        <span class="summary-val">${V.money(safra.custoSaca)}</span>
      </div>
      <div class="summary-row">
        <span class="summary-ic purple">${U.icon('target')}</span>
        <span class="summary-body"><span class="summary-title">Margem da safra</span><span class="summary-sub">Lucro sobre a receita</span></span>
        <span class="summary-val ${safra.margem >= 0 ? 'cell-pos' : 'cell-neg'}">${U.pct(safra.margem)}</span>
      </div>
    </div>`;

  const custos = safra.automatica
    ? ''
    : `
      <div class="form-section">Composição dos custos</div>
      <div class="cost-lines">
        <div class="cost-line"><span>Sementes</span><strong>${V.money(safra.custoSementes)}</strong></div>
        <div class="cost-line"><span>Agrotóxicos</span><strong>${V.money(safra.custoAgrotoxicos)}</strong></div>
        <div class="cost-line"><span>Outros custos</span><strong>${V.money(safra.custoOutros)}</strong></div>
        <div class="cost-line total"><span>Custo total</span><strong>${V.money(safra.custos)}</strong></div>
      </div>`;

  const listaTalhoes = talhoes.length ? `
    <div class="form-section">Talhões da safra</div>
    <div class="table-wrap" style="border:1px solid var(--line);border-radius:12px">
      <table class="tbl tbl--compact">
        <thead><tr><th>Talhão</th><th>Cultura</th><th class="num">Área</th><th class="num">Produção</th><th class="num">Resultado</th></tr></thead>
        <tbody>
          ${talhoes.map((t) => {
            const c = Store.calcTalhao(t);
            return `<tr>
              <td>${h(t.nome)}</td>
              <td>${V.culturaTag(t.cultura)}</td>
              <td class="num">${U.num(c.hectares, 1)} ha</td>
              <td class="num">${U.num(c.sacas)} sc</td>
              <td class="num ${c.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(c.lucro)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>` : '';

  const obs = !safra.automatica && safra.obs
    ? C.formNote(`<strong>Observações:</strong> ${h(safra.obs)}`)
    : '';

  C.openModal({
    title: `Safra ${safra.nome}`,
    subtitle: safra.automatica ? 'Safra em andamento · calculada a partir dos talhões' : 'Safra fechada · totais registrados manualmente',
    body: `<div class="form-grid">${resumo}${indicadores}${custos}${listaTalhoes}${obs}</div>`,
    hideSubmit: true,
    cancelLabel: 'Fechar',
    size: 'lg'
  });
};

// ------------------------------------------------------------------
// Cadastro de safra passada
// ------------------------------------------------------------------
Views.openSafraModal = function (id) {
  const safra = id ? Store.find('safras', id) : null;

  const body = `
    <div class="form-grid">
      ${C.formSection('Identificação da safra')}
      ${C.field({ label: 'Nome da safra', name: 'nome', value: safra ? safra.nome : '', placeholder: 'Ex.: 2024/25', required: true, hint: 'Use o mesmo padrão dos talhões: 2024/25, 2025 ou 2025/26.' })}
      ${C.field({ label: 'Culturas principais', name: 'cultura', value: safra ? (safra.cultura || '') : '', placeholder: 'Ex.: Soja, milho e trigo', hint: 'Opcional. Ajuda a identificar a safra no histórico.' })}

      ${C.formSection('Área e produção')}
      ${C.field({ label: 'Área total plantada (ha)', name: 'hectares', type: 'number', value: safra ? safra.hectares : '', required: true, min: 0, step: '0.01' })}
      ${C.field({ label: 'Produtividade média (sc/ha)', name: 'produtividade', type: 'number', value: safra ? safra.produtividade : '', required: true, min: 0, step: '0.01' })}
      <div class="field">
        <label for="f_precoSaca">Preço médio da saca</label>
        <div class="price-fill">
          <div class="input-prefix"><span>R$</span><input type="number" name="precoSaca" id="f_precoSaca" value="${U.esc(safra ? safra.precoSaca : '')}" required min="0" step="0.01" placeholder="0,00"></div>
          <button type="button" class="btn btn-ghost btn-sm" data-quote-fill title="Buscar cotação atual">${U.icon('refresh')} Cotação</button>
        </div>
        <span class="hint">Para safras passadas, use o preço realizado na época. A cotação atual serve só como referência.</span>
      </div>

      ${C.formSection('Custos da safra')}
      ${C.field({ label: 'Sementes', name: 'custoSementes', type: 'number', value: safra ? safra.custoSementes : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Agrotóxicos', name: 'custoAgrotoxicos', type: 'number', value: safra ? safra.custoAgrotoxicos : '', min: 0, step: '0.01', prefix: 'R$' })}
      ${C.field({ label: 'Outros custos', name: 'custoOutros', type: 'number', value: safra ? safra.custoOutros : '', min: 0, step: '0.01', prefix: 'R$', hint: 'Fertilizantes, combustível, frete, serviços, pessoal...', full: true })}
      ${C.field({ label: 'Observações', name: 'obs', type: 'textarea', value: safra ? (safra.obs || '') : '', placeholder: 'Clima, produtividade, manejo, o que funcionou...', full: true })}

      <div class="calc-preview" id="previewSafra">
        <span>Receita <strong>—</strong></span>
        <span>Custo <strong>—</strong></span>
        <span>Lucro <strong>—</strong></span>
        <span>Lucro/ha <strong>—</strong></span>
      </div>
      ${C.formNote('A safra passada é guardada como histórico e não altera o resultado atual da fazenda. Use os totais reais do período para a comparação ficar correta.')}
    </div>`;

  C.openModal({
    title: safra ? 'Editar safra passada' : 'Registrar safra passada',
    subtitle: safra ? 'Atualize os totais da safra no histórico' : 'Guarde os números de uma safra anterior para comparar',
    body,
    submitLabel: safra ? 'Salvar alterações' : 'Registrar safra',
    size: 'lg',
    onSubmit(values) {
      const nome = String(values.nome || '').trim();
      if (!nome) throw new Error('Informe o nome da safra.');
      const hectares = U.n(values.hectares);
      if (hectares <= 0) throw new Error('Informe a área total plantada.');
      const produtividade = U.n(values.produtividade);
      if (produtividade <= 0) throw new Error('Informe a produtividade média da safra.');
      const precoSaca = U.n(values.precoSaca);
      if (precoSaca <= 0) throw new Error('Informe o preço médio da saca.');

      const existente = Store.safrasResumo().find((s) =>
        s.id !== (safra ? safra.id : '') &&
        String(s.nome).trim().toLowerCase() === nome.toLowerCase()
      );
      if (existente) {
        throw new Error(existente.automatica
          ? 'Já existe uma safra em andamento com esse nome nos talhões.'
          : 'Já existe uma safra cadastrada com esse nome.');
      }

      Store.upsert('safras', {
        id: safra ? safra.id : U.uid('saf'),
        nome,
        cultura: String(values.cultura || '').trim(),
        hectares,
        produtividade,
        precoSaca,
        custoSementes: U.n(values.custoSementes),
        custoAgrotoxicos: U.n(values.custoAgrotoxicos),
        custoOutros: U.n(values.custoOutros),
        obs: String(values.obs || '').trim()
      });
      C.toast(safra ? 'Safra atualizada.' : 'Safra registrada no histórico.');
      App.render();
    }
  });

  const form = document.getElementById('modalForm');
  const preview = document.getElementById('previewSafra');
  if (!form || !preview) return;
  const update = () => {
    const values = Object.fromEntries(new FormData(form).entries());
    const c = Store.calcSafra(values);
    preview.innerHTML = `
      <span>Receita <strong>${V.short(c.receita)}</strong></span>
      <span>Custo <strong>${V.short(c.custos)}</strong></span>
      <span>Lucro <strong style="color:${c.lucro >= 0 ? 'var(--green-700)' : 'var(--red)'}">${V.short(c.lucro)}</strong></span>
      <span>Lucro/ha <strong>${V.money(c.lucroHa)}</strong></span>`;
  };
  const quoteBtn = form.querySelector('[data-quote-fill]');
  if (quoteBtn) quoteBtn.addEventListener('click', () => {
    const culturaInput = form.querySelector('[name="cultura"]');
    Views.integracoes.preencherPreco(form.querySelector('[name="precoSaca"]'), culturaInput ? culturaInput.value : '');
  });

  form.addEventListener('input', update);
  update();
};

Views.deleteSafra = function (id) {
  const safra = Store.find('safras', id);
  if (!safra) return;
  C.confirm({
    title: 'Excluir safra do histórico',
    message: `Excluir a safra <strong>${h(safra.nome)}</strong>?`,
    note: 'Ela deixará de aparecer na comparação. Essa ação não pode ser desfeita.',
    confirmLabel: 'Excluir safra',
    onConfirm() {
      Store.remove('safras', id);
      C.toast('Safra excluída do histórico.');
      App.render();
    }
  });
};
