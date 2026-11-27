/* ============================================================
   Tela — Visão geral
   ============================================================ */
'use strict';

Views.dashboard = function () {
  const db = Store.get();
  const r = Store.resumo();
  const culturas = Store.culturasResumo();
  const categorias = Store.despesasPorCategoria();
  const alertas = Store.alertas();
  const boletos = Store.proximosBoletos(4);
  const qtdDespesas = Store.despesasDetalhadas().length;
  const maquinasAlerta = db.maquinas.filter((m) => {
    const c = Store.calcMaquina(m);
    return c.fuelKey !== 'ok' || c.revisaoKey === 'atrasada';
  });
  const nome = V.firstName(db.meta.owner);
  const saudacao = nome ? `${U.greeting()}, ${nome}.` : `${U.greeting()}.`;
  const semDados = !db.talhoes.length && !db.bovinos.length && !db.ovinos.length && !db.maquinas.length;

  const demoBanner = db.meta.demo ? `
    <div class="demo-banner">
      ${U.icon('info')}
      <div class="demo-banner-text"><strong>Você está explorando dados de exemplo.</strong> Navegue à vontade para conhecer cada aba. Quando quiser, limpe tudo e cadastre a sua fazenda.</div>
      <button class="btn btn-ghost btn-sm" data-action="hide-demo">Ocultar aviso</button>
      <button class="btn btn-primary btn-sm" data-action="demo-clear">Começar do zero</button>
    </div>` : '';

  const alertasHtml = alertas.length ? alertas.map((a) => `
    <a class="alert-item" href="${a.route}">
      <span class="alert-ic ${a.tone === 'red' ? 'red' : ''}">${U.icon(a.icon)}</span>
      <span class="alert-body">
        <span class="alert-title" style="display:block">${U.esc(a.title)}</span>
        <span class="alert-desc" style="display:block">${U.esc(a.desc)}</span>
      </span>
      <span class="alert-chev">${U.icon('chevron-right')}</span>
    </a>`).join('') : `
    <div class="alert-empty">${U.icon('check')} Nada urgente por aqui. Boletos, revisões e combustível estão em dia.</div>`;

  const hero = `
    <section class="hero">
      <div class="hero-main">
        <span class="hero-kicker"><span class="dot"></span>${U.todayLabel()} · ${U.esc(db.meta.city || 'Gestão da fazenda')}</span>
        <h1>${U.esc(saudacao)}</h1>
        <p class="hero-sub">
          ${semDados
            ? 'Comece cadastrando a lavoura, os lotes de animais e as máquinas para ver o resultado da fazenda se formar aqui.'
            : `Sua operação reúne <strong>${V.short(r.receitaTotal)}</strong> em receita prevista e <strong>${V.short(r.despesaTotal)}</strong> em custos. ${r.lucroTotal >= 0 ? 'O resultado está no positivo.' : 'Atenção: o resultado está negativo.'}`}
        </p>
        <div class="hero-actions">
          <button class="btn btn-light" data-action="new-despesa">${U.icon('plus')} Lançar despesa</button>
          <a class="btn btn-outline-light" href="#/boletos">${U.icon('receipt')} Ver boletos</a>
        </div>
      </div>
      <div class="hero-side">
        <span class="hero-side-label">Resultado estimado</span>
        <strong class="hero-side-value ${r.lucroTotal < 0 ? 'neg' : ''}">${V.short(r.lucroTotal)}</strong>
        <div class="hero-side-meta">
          <span class="pill-light">${U.icon(r.lucroTotal >= 0 ? 'trend-up' : 'trend-down')} margem ${U.pct(r.margem)}</span>
          <span>receita − despesas</span>
        </div>
        <div class="hero-mini">
          <div><span>Receita</span><strong>${V.short(r.receitaTotal)}</strong></div>
          <div><span>Despesas</span><strong>${V.short(r.despesaTotal)}</strong></div>
        </div>
      </div>
    </section>`;

  const stats = `
    <div class="stats">
      ${C.stat({
        label: 'Receita prevista',
        value: V.short(r.receitaTotal),
        icon: 'trend-up',
        tone: 'lime',
        sub: `Lavoura + pecuária · ${U.num(r.hectares)} ha`
      })}
      ${C.stat({
        label: 'Despesas totais',
        value: V.short(r.despesaTotal),
        icon: 'wallet',
        tone: 'amber',
        sub: `${U.num(qtdDespesas)} lançamentos consolidados`
      })}
      ${C.stat({
        label: 'Resultado da fazenda',
        value: V.short(r.lucroTotal),
        icon: 'target',
        accent: true,
        sub: `Margem de ${U.pct(r.margem)} sobre a receita`
      })}
      ${C.stat({
        label: 'Boletos em aberto',
        value: V.short(r.boletos.aberto),
        icon: 'receipt',
        tone: r.boletos.atrasadoQtd ? 'red' : 'blue',
        sub: r.boletos.atrasadoQtd
          ? `<span class="down">${r.boletos.atrasadoQtd} em atraso</span>`
          : `${r.boletos.abertoQtd} ${U.plural(r.boletos.abertoQtd, 'conta a pagar', 'contas a pagar')}`
      })}
    </div>`;

  const alertsCard = C.card({
    title: 'Pontos de atenção',
    subtitle: alertas.length ? `O que merece uma olhada hoje (${alertas.length})` : 'Tudo tranquilo na operação',
    actions: `<a class="btn-link" href="#/boletos">Boletos ${U.icon('arrow-right')}</a>`,
    body: `<div class="alert-list">${alertasHtml}</div>`
  });

  const donutCard = C.card({
    title: 'Despesas por categoria',
    subtitle: 'Todos os custos da fazenda, sem duplicidade',
    actions: `<a class="btn-link" href="#/despesas">Detalhar ${U.icon('arrow-right')}</a>`,
    body: C.donut(categorias, r.despesaTotal, 'Despesas')
  });

  const lavouraCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Lavoura</h2><p>${db.talhoes.length} ${U.plural(db.talhoes.length, 'talhão', 'talhões')} cadastrados</p></div>
        <a class="btn-link" href="#/lavoura">Ver lavoura ${U.icon('arrow-right')}</a>
      </div>
      <div class="card-body">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px">
          <div>
            <span class="stat-label">Área plantada</span>
            <div style="font-size:25px;font-weight:700;letter-spacing:-.035em">${U.num(r.hectares)} <small style="font-size:12px;color:var(--muted);font-weight:600">hectares</small></div>
          </div>
          ${culturas.length ? `<span class="badge badge--lime">${culturas.length} ${U.plural(culturas.length, 'cultura', 'culturas')}</span>` : ''}
        </div>
        ${V.stackedCulturas(culturas, r.hectares)}
        ${db.talhoes.length ? `
          <div class="summary-list" style="margin-top:12px">
            <div class="summary-row">
              <span class="summary-body"><span class="summary-title">Receita da lavoura</span><span class="summary-sub">Produção × preço da saca</span></span>
              <span class="summary-val">${V.short(r.lavoura.receita)}</span>
            </div>
            <div class="summary-row">
              <span class="summary-body"><span class="summary-title">Custo da lavoura</span><span class="summary-sub">Sementes, agrotóxicos e outros</span></span>
              <span class="summary-val">${V.short(r.lavoura.custo)}</span>
            </div>
          </div>` : ''}
      </div>
    </section>`;

  const rebanhoCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Rebanho</h2><p>Bovinos e ovinos com custo e lucro por arroba</p></div>
        <a class="btn-link" href="#/bovinos">Ver rebanho ${U.icon('arrow-right')}</a>
      </div>
      <div class="card-body">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px">
          <div>
            <span class="stat-label">Animais no rebanho</span>
            <div style="font-size:25px;font-weight:700;letter-spacing:-.035em">${U.num(r.cabecas)} <small style="font-size:12px;color:var(--muted);font-weight:600">cabeças</small></div>
          </div>
          <span class="badge">${U.num(r.arrobas, 1)} @</span>
        </div>
        <div class="summary-list">
          <div class="summary-row">
            <span class="summary-ic">${U.icon('cow')}</span>
            <span class="summary-body"><span class="summary-title">Bovinos</span><span class="summary-sub">${U.num(r.bovinos.cabecas)} cabeças · ${U.num(r.bovinos.arrobas, 1)} arrobas</span></span>
            <span class="summary-val ${r.bovinos.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(r.bovinos.lucro)}<small>lucro estimado</small></span>
          </div>
          <div class="summary-row">
            <span class="summary-ic amber">${U.icon('sheep')}</span>
            <span class="summary-body"><span class="summary-title">Ovinos</span><span class="summary-sub">${U.num(r.ovinos.cabecas)} cabeças · ${U.num(r.ovinos.arrobas, 1)} arrobas</span></span>
            <span class="summary-val ${r.ovinos.lucro >= 0 ? 'cell-pos' : 'cell-neg'}">${V.short(r.ovinos.lucro)}<small>lucro estimado</small></span>
          </div>
        </div>
      </div>
    </section>`;

  const maquinasCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Máquinas</h2><p>Combustível, revisões e abastecimentos</p></div>
        <a class="btn-link" href="#/maquinas">Ver máquinas ${U.icon('arrow-right')}</a>
      </div>
      <div class="card-body">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px">
          <div>
            <span class="stat-label">Frota cadastrada</span>
            <div style="font-size:25px;font-weight:700;letter-spacing:-.035em">${U.num(db.maquinas.length)} <small style="font-size:12px;color:var(--muted);font-weight:600">${U.plural(db.maquinas.length, 'máquina', 'máquinas')}</small></div>
          </div>
          <span class="badge badge--blue">${U.num(r.maquinas.litros)} L abastecidos</span>
        </div>
        <div class="summary-list">
          <div class="summary-row">
            <span class="summary-ic blue">${U.icon('fuel')}</span>
            <span class="summary-body"><span class="summary-title">Gasto com combustível</span><span class="summary-sub">${U.num(r.maquinas.litros)} litros registrados</span></span>
            <span class="summary-val">${V.short(r.maquinas.custo)}</span>
          </div>
          <div class="summary-row">
            <span class="summary-ic ${maquinasAlerta.length ? 'amber' : ''}">${U.icon('gauge')}</span>
            <span class="summary-body"><span class="summary-title">Precisam de atenção</span><span class="summary-sub">${maquinasAlerta.length ? maquinasAlerta.slice(0, 3).map((m) => h(m.abrev || m.nome)).join(', ') : 'Revisões e tanques em dia'}</span></span>
            <span class="summary-val">${maquinasAlerta.length ? `${maquinasAlerta.length} ${U.plural(maquinasAlerta.length, 'item', 'itens')}` : '—'}</span>
          </div>
        </div>
      </div>
    </section>`;

  const atividades = r.porAtividade.filter((a) => a.receita > 0 || a.custo > 0);
  const cmpCard = C.card({
    title: 'Receita × despesa por atividade',
    subtitle: 'Comparativo do período cadastrado',
    body: atividades.length
      ? C.cmpBars(atividades)
      : `<div class="alert-empty">${U.icon('trend-up')} Cadastre talhões ou lotes para comparar a receita e a despesa de cada atividade.</div>`,
    flush: false
  });

  const boletosCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Próximos boletos</h2><p>Contas a pagar por ordem de vencimento</p></div>
        <a class="btn-link" href="#/boletos">Ver todos ${U.icon('arrow-right')}</a>
      </div>
      <div class="card-body">
        ${boletos.length ? `
          <div class="summary-list">
            ${boletos.map((b) => {
              const st = Store.statusBoleto(b);
              return `
                <a class="summary-row" href="#/boletos">
                  <span class="summary-ic ${st.tone === 'red' ? 'amber' : 'blue'}">${U.icon('receipt')}</span>
                  <span class="summary-body">
                    <span class="summary-title">${h(b.descricao)}</span>
                    <span class="summary-sub">${h(b.fornecedor || 'Sem fornecedor')} · ${h(st.text)}</span>
                  </span>
                  <span class="summary-val">${V.money(b.valor)}<small>${U.fmtDate(b.vencimento)}</small></span>
                </a>`;
            }).join('')}
          </div>` : `<div class="alert-empty">${U.icon('check')} Nenhum boleto em aberto. Tudo pago!</div>`}
      </div>
    </section>`;

  return `
    ${demoBanner}
    ${hero}
    ${stats}
    <div class="section-grid grid-2">
      ${Views.integracoes.climaCard()}
      ${Views.integracoes.mercadoCard()}
    </div>
    <div class="section-grid grid-2-1">
      ${alertsCard}
      ${donutCard}
    </div>
    <div class="section-grid grid-3">
      ${lavouraCard}
      ${rebanhoCard}
      ${maquinasCard}
    </div>
    <div class="section-grid grid-2-1">
      ${cmpCard}
      ${boletosCard}
    </div>
    <p class="mini-note">
      ${U.icon('info')} O resultado usa a receita prevista da lavoura e da pecuária menos todos os custos cadastrados.
      Os boletos são um controle separado de contas a pagar e não entram no resultado, evitando duplicidade com os custos já lançados em cada setor.
    </p>`;
};

/** Carrega clima e cotações depois que a tela do painel é montada. */
Views.afterRender = function (route) {
  if (route === 'inicio') Views.integracoes.carregar();
  if (route === 'nfce' && Views.nfce) Views.nfce.afterRender(route);
};
