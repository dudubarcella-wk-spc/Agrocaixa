/* ============================================================
   Tela — Máquinas e combustível
   ============================================================ */
'use strict';

Views.maquinas = function () {
  const db = Store.get();
  const maquinas = db.maquinas;
  const abastecimentos = [...db.abastecimentos].sort((a, b) => {
    const da = U.parseISO(a.data);
    const dbb = U.parseISO(b.data);
    return (dbb ? dbb.getTime() : 0) - (da ? da.getTime() : 0);
  });

  const totalTanque = U.sum(maquinas, (m) => m.combustivel);
  const totalCapacidade = U.sum(maquinas, (m) => m.capacidade);
  const pctTanque = totalCapacidade ? (totalTanque / totalCapacidade) * 100 : 0;
  const totalLitros = U.sum(abastecimentos, (a) => a.litros);
  const totalGasto = U.sum(abastecimentos, (a) => U.n(a.litros) * U.n(a.precoLitro));
  const atrasadas = maquinas.filter((m) => Store.calcMaquina(m).revisaoKey === 'atrasada');

  const header = `
    <div class="page-head">
      <div>
        <span class="page-kicker">Operação · frota</span>
        <h1>Máquinas</h1>
        <p>Cadastre tratores, pulverizadores, colheitadeiras e veículos. Acompanhe revisões, horímetro e todo o combustível usado na fazenda.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" data-action="new-abastecimento">${U.icon('fuel')} Abastecimento</button>
        <button class="btn btn-ghost" data-action="new-manutencao">${U.icon('wrench')} Ordem de serviço</button>
        <button class="btn btn-primary" data-action="new-maquina">${U.icon('plus')} Nova máquina</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats">
      ${C.stat({ label: 'Máquinas na frota', value: `${U.num(maquinas.length)} <small>máq.</small>`, raw: true, icon: 'tractor', sub: `${U.num(totalCapacidade)} L de capacidade total` })}
      ${C.stat({ label: 'Combustível no tanque', value: `${U.num(totalTanque)} <small>L</small>`, raw: true, icon: 'fuel', tone: 'blue', sub: `${U.pct(pctTanque)} da capacidade da frota` })}
      ${C.stat({ label: 'Gasto com combustível', value: V.short(totalGasto), icon: 'coins', tone: 'amber', sub: `${U.num(totalLitros)} litros abastecidos` })}
      ${C.stat({ label: 'Revisões atrasadas', value: `${atrasadas.length} <small>máq.</small>`, raw: true, icon: 'alert', tone: atrasadas.length ? 'red' : 'lime', sub: atrasadas.length ? atrasadas.map((m) => h(m.abrev || m.nome)).join(', ') : 'Toda a frota em dia' })}
    </div>`;

  const cards = maquinas.map((m) => machineCard(m)).join('');
  const grid = maquinas.length
    ? `<div class="machine-grid">${cards}</div>`
    : `<section class="card">${C.empty({
        icon: 'tractor',
        title: 'Nenhuma máquina cadastrada',
        text: 'Cadastre o primeiro trator ou veículo com ano, última revisão e nível de combustível para organizar a operação.',
        action: `<button class="btn btn-primary" data-action="new-maquina">${U.icon('plus')} Cadastrar máquina</button>`
      })}</section>`;

  const mapaMaquinas = new Map(maquinas.map((m) => [m.id, m]));
  const rows = abastecimentos.map((a) => {
    const maquina = mapaMaquinas.get(a.maquinaId);
    const litros = U.n(a.litros);
    const preco = U.n(a.precoLitro);
    const total = litros * preco;
    return `
      <tr data-search="${h(`${a.data} ${maquina ? `${maquina.nome} ${maquina.abrev || ''}` : 'máquina'} ${litros} ${preco}`)}">
        <td>${U.fmtDate(a.data)}</td>
        <td>
          <div class="cell-main">${maquina ? h(maquina.nome) : 'Máquina removida'}</div>
          <div class="cell-sub">${maquina ? h(maquina.abrev || '') : ''}</div>
        </td>
        <td class="num">${U.num(litros, 1)} L</td>
        <td class="num">${U.brl(preco)}</td>
        <td class="num"><span class="cell-strong">${V.money(total)}</span></td>
        <td class="num">${U.n(a.horimetro) ? `${U.num(a.horimetro)} h` : '—'}</td>
        <td class="cell-actions">
          <div class="row-actions">
            <button class="mini-btn" data-action="edit-abastecimento" data-id="${a.id}" title="Editar abastecimento">${U.icon('pencil')}</button>
            <button class="mini-btn danger" data-action="delete-abastecimento" data-id="${a.id}" title="Excluir abastecimento">${U.icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  const abastecimentosCard = `
    <section class="card">
      <div class="card-head">
        <div><h2>Abastecimentos</h2><p>Cada abastecimento entra automaticamente em Despesas → Combustível</p></div>
        <button class="btn btn-soft btn-sm" data-action="new-abastecimento">${U.icon('plus')} Registrar</button>
      </div>
      ${abastecimentos.length ? `
        <div class="toolbar">
          <div class="search">
            ${U.icon('search')}
            <input type="search" placeholder="Buscar por máquina ou data" data-table-search="abastecimentos" aria-label="Buscar abastecimentos">
          </div>
          <span class="spacer"></span>
          <span class="text-muted" style="font-size:11.5px"><span data-search-count>${abastecimentos.length}</span> registros</span>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Data</th>
                <th>Máquina</th>
                <th class="num">Litros</th>
                <th class="num">Preço/L</th>
                <th class="num">Total</th>
                <th class="num">Horímetro</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="table-foot">
          <span><strong>${abastecimentos.length}</strong> abastecimentos · <strong>${U.num(totalLitros)}</strong> litros</span>
          <span>Total gasto <strong>${V.money(totalGasto)}</strong></span>
        </div>` : C.empty({
          icon: 'fuel',
          title: 'Nenhum abastecimento registrado',
          text: 'Registre litros e preço do combustível para atualizar o tanque da máquina e lançar a despesa automaticamente.',
          action: maquinas.length
            ? `<button class="btn btn-primary" data-action="new-abastecimento">${U.icon('fuel')} Registrar abastecimento</button>`
            : `<button class="btn btn-primary" data-action="new-maquina">${U.icon('plus')} Cadastrar máquina primeiro</button>`
        })}
    </section>`;

  return `${header}${stats}${grid}
    <div class="section-grid" style="margin-top:20px">${abastecimentosCard}</div>
    <p class="mini-note">${U.icon('info')} O nível de combustível é atualizado ao registrar abastecimentos. As revisões preventivas são configuradas em <a href="#/manutencao">Manutenção preventiva</a>.</p>`;
};

function machineCard(m) {
  const c = Store.calcMaquina(m);
  const fuelClass = c.fuelKey === 'critical' ? 'critical' : (c.fuelKey === 'low' ? 'low' : '');
  const revisaoTone = c.revisaoKey === 'atrasada' ? 'red' : (c.revisaoKey === 'atencao' ? 'amber' : (c.revisaoKey === 'sem' ? 'gray' : ''));
  const revisaoIcon = c.revisaoKey === 'atrasada' ? 'alert' : (c.revisaoKey === 'sem' ? 'clock' : 'check');
  const diasTexto = c.diasRevisao === null
    ? 'Sem registro'
    : (c.diasRevisao === 0 ? 'Hoje' : `Há ${U.num(c.diasRevisao)} dias`);
  const manut = c.manutencao;
  const proximaTexto = manut.proximaData
    ? U.fmtDate(manut.proximaData)
    : (manut.proximaHoras !== null ? `${U.num(manut.proximaHoras)} h` : 'Não definida');

  return `
    <article class="card machine">
      <div class="machine-head">
        <div class="machine-avatar">${h(m.abrev || U.initials(m.nome))}</div>
        <div class="machine-title">
          <h3>${h(m.nome)}</h3>
          <div class="machine-sub">
            <span>Ano ${h(m.ano || '—')}</span>
            <span>·</span>
            <span>${U.num(m.horimetro)} h</span>
          </div>
        </div>
        ${C.badge(c.revisaoLabel, revisaoTone, revisaoIcon)}
      </div>

      <div class="machine-body">
        <div class="machine-facts">
          <div class="mfact">
            <span>Última revisão</span>
            <strong>${U.fmtDate(m.ultimaRevisao)}</strong>
          </div>
          <div class="mfact">
            <span>Revisão</span>
            <strong>${diasTexto}</strong>
          </div>
          <div class="mfact">
            <span>Horímetro</span>
            <strong>${U.num(m.horimetro)} h</strong>
          </div>
          <div class="mfact">
            <span>Próx. preventiva</span>
            <strong>${proximaTexto}</strong>
          </div>
          <div class="mfact">
            <span>OS em aberto</span>
            <strong>${U.num(manut.abertas.length)} ${U.plural(manut.abertas.length, 'ordem', 'ordens')}</strong>
          </div>
        </div>

        <div class="fuel">
          <div class="fuel-top">
            <span style="display:inline-flex;align-items:center;gap:5px">${U.icon('fuel')} Combustível</span>
            <strong>${U.num(c.combustivel)} / ${U.num(c.capacidade)} L</strong>
          </div>
          <div class="fuel-track">
            <div class="fuel-fill ${fuelClass}" style="width:${c.fuelPct}%"></div>
          </div>
          <div class="fuel-meta">
            <span>${U.pct(c.fuelPct)} do tanque</span>
            <span>${c.fuelKey === 'critical' ? 'Nível crítico' : (c.fuelKey === 'low' ? 'Nível baixo' : 'Nível ok')}</span>
          </div>
        </div>
      </div>

      <div class="machine-foot">
        <button class="btn btn-sm btn-soft" data-action="abastecer" data-id="${m.id}">${U.icon('fuel')} Abastecer</button>
        <button class="btn btn-sm btn-soft" data-action="new-manutencao" data-id="${m.id}">${U.icon('wrench')} Manutenção</button>
        <button class="mini-btn" data-action="edit-maquina" data-id="${m.id}" title="Editar máquina">${U.icon('pencil')}</button>
        <button class="mini-btn danger" data-action="delete-maquina" data-id="${m.id}" title="Excluir máquina">${U.icon('trash')}</button>
      </div>
    </article>`;
}

// ------------------------------------------------------------------
// Formulário de máquina
// ------------------------------------------------------------------
function sugerirAbreviatura(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '';
  return partes.map((parte) => {
    if (/\d/.test(parte)) return parte.toUpperCase();
    return parte[0].toUpperCase();
  }).join(' ').slice(0, 14);
}

Views.openMaquinaModal = function (id) {
  const maquina = id ? Store.find('maquinas', id) : null;
  const body = `
    <div class="form-grid">
      ${C.formSection('Identificação')}
      ${C.field({ label: 'Nome da máquina', name: 'nome', value: maquina ? maquina.nome : '', placeholder: 'Ex.: John Deere 6110J', required: true })}
      ${C.field({ label: 'Abreviação', name: 'abrev', value: maquina ? (maquina.abrev || '') : '', placeholder: 'Ex.: JD 6110J', hint: 'Como a máquina aparece nos lançamentos. Você pode editar.' })}
      ${C.field({ label: 'Ano', name: 'ano', type: 'number', value: maquina ? maquina.ano : '', min: 1950, max: new Date().getFullYear() + 1, step: '1', placeholder: String(new Date().getFullYear() - 5) })}
      ${C.field({ label: 'Horímetro / quilometragem', name: 'horimetro', type: 'number', value: maquina ? maquina.horimetro : '', min: 0, step: '0.1', hint: 'Horas de uso ou km do veículo.' })}

      ${C.formSection('Revisão e combustível')}
      ${C.field({ label: 'Última data de revisão', name: 'ultimaRevisao', type: 'date', value: maquina && maquina.ultimaRevisao ? maquina.ultimaRevisao : '', hint: 'Usada como referência inicial do plano preventivo.' })}
      ${C.field({ label: 'Intervalo da preventiva (horas)', name: 'intervaloHoras', type: 'number', value: maquina ? (maquina.intervaloHoras || 250) : 250, min: 1, step: '1', hint: 'A revisão vence ao atingir esta marca no horímetro.' })}
      ${C.field({ label: 'Intervalo da preventiva (dias)', name: 'intervaloDias', type: 'number', value: maquina ? (maquina.intervaloDias || 365) : 365, min: 1, step: '1', hint: 'Ou após este número de dias, o que vier primeiro.' })}
      ${C.field({ label: 'Combustível no tanque', name: 'combustivel', type: 'number', value: maquina ? maquina.combustivel : '', min: 0, step: '0.1', hint: 'Litros disponíveis agora.' })}
      ${C.field({ label: 'Capacidade do tanque', name: 'capacidade', type: 'number', value: maquina ? maquina.capacidade : '', min: 0, step: '0.1', hint: 'Litros que cabem no tanque.' })}
      ${C.field({ label: 'Observações', name: 'obs', type: 'textarea', value: maquina ? (maquina.obs || '') : '', placeholder: 'Placa, número de série, histórico...', full: true })}

      ${C.formNote('Para lançar gasto de combustível e atualizar o tanque automaticamente, use o botão <strong>Abastecer</strong> na máquina. O campo acima é um ajuste manual do nível atual.')}
    </div>`;

  C.openModal({
    title: maquina ? 'Editar máquina' : 'Nova máquina',
    subtitle: maquina ? 'Atualize os dados da máquina e o nível do tanque' : 'Cadastre um trator, veículo ou implemento',
    body,
    submitLabel: maquina ? 'Salvar alterações' : 'Cadastrar máquina',
    size: 'lg',
    onSubmit(values) {
      const nome = String(values.nome || '').trim();
      if (!nome) throw new Error('Informe o nome da máquina.');

      const entity = {
        id: maquina ? maquina.id : U.uid('maq'),
        nome,
        abrev: String(values.abrev || '').trim() || sugerirAbreviatura(nome) || U.initials(nome),
        ano: U.n(values.ano),
        ultimaRevisao: values.ultimaRevisao || '',
        intervaloHoras: U.n(values.intervaloHoras) || 250,
        intervaloDias: U.n(values.intervaloDias) || 365,
        combustivel: U.n(values.combustivel),
        capacidade: U.n(values.capacidade),
        horimetro: U.n(values.horimetro),
        obs: String(values.obs || '').trim()
      };
      Store.upsert('maquinas', entity);
      C.toast(maquina ? 'Máquina atualizada.' : 'Máquina cadastrada.');
      App.render();
    }
  });

  if (!maquina) {
    const nomeInput = document.getElementById('f_nome');
    const abrevInput = document.getElementById('f_abrev');
    if (nomeInput && abrevInput) {
      let editouAbrev = false;
      abrevInput.addEventListener('input', () => { editouAbrev = true; });
      nomeInput.addEventListener('input', () => {
        if (!editouAbrev) abrevInput.value = sugerirAbreviatura(nomeInput.value);
      });
    }
  }
};

Views.deleteMaquina = function (id) {
  const maquina = Store.find('maquinas', id);
  if (!maquina) return;
  const db = Store.get();
  const qtd = db.abastecimentos.filter((a) => a.maquinaId === id).length;
  const osQtd = (db.manutencoes || []).filter((o) => o.maquinaId === id).length;
  C.confirm({
    title: 'Excluir máquina',
    message: `Excluir a máquina <strong>${h(maquina.nome)}</strong>?`,
    note: `${qtd} ${U.plural(qtd, 'abastecimento', 'abastecimentos')} e ${osQtd} ${U.plural(osQtd, 'ordem de serviço', 'ordens de serviço')} vinculados serão excluídos.`,
    confirmLabel: 'Excluir máquina',
    onConfirm() {
      Store.remove('maquinas', id);
      C.toast('Máquina excluída.');
      App.render();
    }
  });
};

// ------------------------------------------------------------------
// Abastecimentos
// ------------------------------------------------------------------
Views.openAbastecimentoModal = function (id, maquinaPreSelecionada) {
  const abastecimento = id ? Store.find('abastecimentos', id) : null;
  const maquinas = Store.get().maquinas;
  if (!maquinas.length) {
    C.toast('Cadastre uma máquina antes de registrar abastecimentos.', 'error');
    return;
  }
  const maquinaId = abastecimento ? abastecimento.maquinaId : (maquinaPreSelecionada || maquinas[0].id);
  const maquina = maquinas.find((m) => m.id === maquinaId);

  const body = `
    <div class="form-grid">
      ${C.field({
        label: 'Máquina', name: 'maquinaId', type: 'select', required: true, value: maquinaId,
        options: maquinas.map((m) => ({ value: m.id, label: `${m.nome}${m.abrev ? ` (${m.abrev})` : ''}` })),
        full: true
      })}
      ${C.field({ label: 'Data do abastecimento', name: 'data', type: 'date', value: abastecimento && abastecimento.data ? abastecimento.data : U.todayISO(), required: true })}
      ${C.field({ label: 'Litros abastecidos', name: 'litros', type: 'number', value: abastecimento ? abastecimento.litros : '', min: 0, step: '0.1', required: true })}
      ${C.field({ label: 'Preço do litro', name: 'precoLitro', type: 'number', value: abastecimento ? abastecimento.precoLitro : '', min: 0, step: '0.01', prefix: 'R$', required: true })}
      ${C.field({ label: 'Horímetro no abastecimento', name: 'horimetro', type: 'number', value: abastecimento ? abastecimento.horimetro : (maquina ? maquina.horimetro : ''), min: 0, step: '0.1', hint: 'Opcional, ajuda a acompanhar o consumo.' })}

      <div class="calc-preview" id="previewAbastecimento">
        <span>Total <strong>—</strong></span>
        <span>Tanque após abastecer <strong>—</strong></span>
      </div>
      ${C.formNote('O valor total entra automaticamente em <strong>Despesas → Combustível</strong>. Os litros são somados ao tanque da máquina selecionada.')}
    </div>`;

  C.openModal({
    title: abastecimento ? 'Editar abastecimento' : 'Registrar abastecimento',
    subtitle: 'Controle o diesel usado em cada máquina',
    body,
    submitLabel: abastecimento ? 'Salvar abastecimento' : 'Registrar abastecimento',
    onSubmit(values) {
      const destino = Store.find('maquinas', values.maquinaId);
      if (!destino) throw new Error('Selecione uma máquina válida.');
      const litros = U.n(values.litros);
      if (litros <= 0) throw new Error('Informe a quantidade de litros.');
      const precoLitro = U.n(values.precoLitro);
      if (precoLitro <= 0) throw new Error('Informe o preço do litro.');

      if (abastecimento) {
        Store.ajustarCombustivel(abastecimento.maquinaId, -U.n(abastecimento.litros));
      }
      Store.ajustarCombustivel(destino.id, litros);

      const novo = {
        id: abastecimento ? abastecimento.id : U.uid('ab'),
        maquinaId: destino.id,
        data: values.data || U.todayISO(),
        litros,
        precoLitro,
        horimetro: U.n(values.horimetro)
      };
      Store.upsert('abastecimentos', novo);

      if (U.n(values.horimetro) > U.n(destino.horimetro)) {
        destino.horimetro = U.n(values.horimetro);
        Store.upsert('maquinas', destino);
      }

      C.toast(abastecimento ? 'Abastecimento atualizado.' : 'Abastecimento registrado.');
      App.render();
    }
  });

  const form = document.getElementById('modalForm');
  const preview = document.getElementById('previewAbastecimento');
  if (!form || !preview) return;
  const update = () => {
    const values = Object.fromEntries(new FormData(form).entries());
    const destino = Store.find('maquinas', values.maquinaId);
    const litros = U.n(values.litros);
    const total = litros * U.n(values.precoLitro);
    let depois = destino ? U.n(destino.combustivel) : 0;
    if (abastecimento) depois = Math.max(0, depois - U.n(abastecimento.litros));
    if (destino) {
      const cap = U.n(destino.capacidade);
      depois = cap > 0 ? U.clamp(depois + litros, 0, cap) : depois + litros;
    }
    preview.innerHTML = `
      <span>Total <strong>${V.money(total)}</strong></span>
      <span>Tanque após abastecer <strong>${U.num(depois)} L</strong></span>`;
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
};

Views.deleteAbastecimento = function (id) {
  const abastecimento = Store.find('abastecimentos', id);
  if (!abastecimento) return;
  const maquina = Store.find('maquinas', abastecimento.maquinaId);
  C.confirm({
    title: 'Excluir abastecimento',
    message: `Excluir o abastecimento de <strong>${U.num(abastecimento.litros, 1)} L</strong>${maquina ? ` da máquina <strong>${h(maquina.nome)}</strong>` : ''}?`,
    note: 'O valor sairá de Despesas → Combustível e os litros serão descontados do tanque.',
    confirmLabel: 'Excluir abastecimento',
    onConfirm() {
      Store.ajustarCombustivel(abastecimento.maquinaId, -U.n(abastecimento.litros));
      Store.remove('abastecimentos', id);
      C.toast('Abastecimento excluído.');
      App.render();
    }
  });
};
