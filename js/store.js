/* ============================================================
   Store — dados, persistência, cálculos e alertas
   ============================================================ */
'use strict';

const Store = (() => {
  const KEY = 'agrocaixa.v1';
  const VERSION = 2;
  const COLECOES = [
    'talhoes', 'safras', 'bovinos', 'ovinos', 'maquinas', 'abastecimentos',
    'manutencoes', 'despesas', 'boletos', 'notas', 'contratos', 'checklists',
    'lancamentos', 'insumos', 'movimentosInsumos'
  ];

  const RECORRENCIAS = [
    { value: 'unica', label: 'Única' },
    { value: 'mensal', label: 'Mensal' },
    { value: 'trimestral', label: 'Trimestral' },
    { value: 'semestral', label: 'Semestral' },
    { value: 'anual', label: 'Anual' }
  ];

  const CATEGORIAS_CAIXA = [
    'Folha de pagamento', 'Arrendamento', 'ITR / impostos', 'Energia',
    'Financiamento', 'Insumos', 'Venda de grãos', 'Venda de animais',
    'Serviços', 'Outras entradas', 'Outras saídas'
  ];

  const CATEGORIAS_INSUMO = [
    'Sementes', 'Fertilizantes', 'Agrotóxicos', 'Ração', 'Suplementos',
    'Medicamentos', 'Combustível', 'Peças e manutenção', 'Outros'
  ];

  const UNIDADES_INSUMO = ['saca', 'kg', 'g', 'L', 'mL', 'tonelada', 'unidade', 'caixa'];

  const CATEGORIAS_DESPESA = [
    'Sementes', 'Agrotóxicos', 'Fertilizantes', 'Combustível', 'Ração', 'Água',
    'Suplementos', 'Medicamentos', 'Veterinário', 'Compra de animais',
    'Manutenção', 'Pessoal', 'Estrutura', 'Outros'
  ];

  const CATEGORIAS_COR = {
    'Sementes': '#2f8a5c',
    'Agrotóxicos': '#c0a044',
    'Fertilizantes': '#76a98c',
    'Combustível': '#5688a8',
    'Ração': '#c98a3d',
    'Água': '#7fb6c9',
    'Suplementos': '#8f7bb5',
    'Medicamentos': '#c46a5f',
    'Veterinário': '#b6869d',
    'Compra de animais': '#1f5a3e',
    'Manutenção': '#8b948d',
    'Pessoal': '#a07850',
    'Estrutura': '#6f8b95',
    'Outros': '#b5afa1'
  };

  const CULTURAS = [
    { nome: 'Soja', cor: '#5f9145' },
    { nome: 'Milho', cor: '#d9a94d' },
    { nome: 'Trigo', cor: '#c2a061' },
    { nome: 'Feijão', cor: '#98704f' },
    { nome: 'Arroz', cor: '#83a89c' },
    { nome: 'Sorgo', cor: '#b08050' },
    { nome: 'Aveia', cor: '#c3b488' },
    { nome: 'Cevada', cor: '#b6a46b' },
    { nome: 'Pastagem', cor: '#6fa274' },
    { nome: 'Outra', cor: '#98a29b' }
  ];

  const CATEGORIAS_BOVINO = ['Boi gordo', 'Boi magro', 'Novilha', 'Vaca', 'Bezerro', 'Touro', 'Cria'];
  const CATEGORIAS_OVINO = ['Cordeiro', 'Cordeira', 'Borrego', 'Ovelha', 'Carneiro', 'Matriz'];

  let data = null;
  let serverMode = false;

  // ------------------------------------------------------------------
  // Estrutura
  // ------------------------------------------------------------------
  function emptyData() {
    return {
      meta: {
        farmName: 'Minha Fazenda',
        owner: '',
        city: '',
        latitude: null,
        longitude: null,
        carNumero: '',
        areaTotal: 0,
        areaProdutiva: 0,
        areaAPP: 0,
        areaRL: 0,
        areaVegetacao: 0,
        areaILP: 0,
        certificacoes: '',
        saldoInicial: 0,
        saldoInicialEm: '',
        horizonteDias: 90,
        alertaDias: 15,
        demo: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      talhoes: [],
      safras: [],
      bovinos: [],
      ovinos: [],
      maquinas: [],
      abastecimentos: [],
      manutencoes: [],
      despesas: [],
      boletos: [],
      notas: [],
      contratos: [],
      checklists: [],
      lancamentos: [],
      insumos: [],
      movimentosInsumos: []
    };
  }

  function normalizar(raw) {
    const base = emptyData();
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = { ...base, ...src };
    out.meta = { ...base.meta, ...(src.meta || {}) };
    COLECOES.forEach((k) => {
      out[k] = Array.isArray(src[k]) ? src[k].filter((x) => x && typeof x === 'object') : [];
    });
    out.checklists = out.checklists.map((c) => ({
      ...c,
      itens: Array.isArray(c.itens) ? c.itens.filter((i) => i && typeof i === 'object') : []
    }));
    return out;
  }

  function load() {
    if (data) return;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        data = normalizar(JSON.parse(raw));
        return;
      }
    } catch (error) {
      console.warn('Não foi possível ler os dados salvos.', error);
    }
    // Primeiro acesso começa vazio: o exemplo só entra quando o produtor pede.
    data = emptyData();
    save();
  }

  function save() {
    if (!data) return false;
    data.meta.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (error) {
      console.warn('Não foi possível salvar os dados.', error);
    }
    if (serverMode && typeof Api !== 'undefined') Api.queueSave(data);
    return true;
  }

  /** Substitui o estado local pelo estado vindo do banco SQLite. */
  function hydrate(state) {
    data = normalizar(state);
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (error) {
      console.warn('Não foi possível guardar a cópia local.', error);
    }
    return data;
  }

  /** Liga a gravação automática no servidor (SQLite). */
  function setServerMode(on) {
    serverMode = Boolean(on);
  }

  function isServerMode() {
    return serverMode;
  }

  function get() {
    if (!data) load();
    return data;
  }

  function setMeta(patch) {
    Object.assign(get().meta, patch || {});
    save();
  }

  function find(collection, id) {
    return (get()[collection] || []).find((item) => item.id === id) || null;
  }

  function upsert(collection, entity) {
    const list = get()[collection];
    if (!Array.isArray(list)) return;
    const index = list.findIndex((item) => item.id === entity.id);
    if (index >= 0) list[index] = { ...list[index], ...entity };
    else list.push(entity);
    save();
  }

  function remove(collection, id) {
    const db = get();
    const list = db[collection] || [];
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return false;
    list.splice(index, 1);
    if (collection === 'maquinas') {
      db.abastecimentos = db.abastecimentos.filter((a) => a.maquinaId !== id);
      db.manutencoes = (db.manutencoes || []).filter((m) => m.maquinaId !== id);
    }
    if (collection === 'insumos') {
      db.movimentosInsumos = (db.movimentosInsumos || []).filter((m) => m.insumoId !== id);
    }
    save();
    return true;
  }

  /** Soma (ou desconta) litros do tanque de uma máquina, respeitando a capacidade. */
  function ajustarCombustivel(maquinaId, delta) {
    const maquina = find('maquinas', maquinaId);
    if (!maquina) return;
    const capacidade = U.n(maquina.capacidade);
    const atual = U.n(maquina.combustivel) + U.n(delta);
    maquina.combustivel = capacidade > 0 ? U.clamp(atual, 0, capacidade) : Math.max(0, atual);
    save();
  }

  function clearAll(keepFarm = true) {
    const meta = get().meta;
    data = emptyData();
    if (keepFarm) {
      data.meta.farmName = meta.farmName === 'Minha Fazenda' ? 'Minha Fazenda' : meta.farmName;
      data.meta.owner = meta.owner || '';
      data.meta.city = meta.city || '';
      data.meta.latitude = meta.latitude == null ? null : meta.latitude;
      data.meta.longitude = meta.longitude == null ? null : meta.longitude;
    }
    data.meta.demo = false;
    save();
  }

  function restoreDemo() {
    data = demoData();
    data.meta.demo = true;
    save();
  }

  // ------------------------------------------------------------------
  // Cálculos — lavoura
  // ------------------------------------------------------------------
  function calcTalhao(t) {
    const hectares = U.n(t.hectares);
    const produtividade = U.n(t.produtividade);
    const precoSaca = U.n(t.precoSaca);
    const sacas = hectares * produtividade;
    const receita = sacas * precoSaca;
    const custos = U.n(t.custoSementes) + U.n(t.custoAgrotoxicos) + U.n(t.custoOutros);
    const lucro = receita - custos;
    return {
      hectares,
      sacas,
      receita,
      custos,
      lucro,
      margem: receita ? (lucro / receita) * 100 : 0,
      lucroHa: hectares ? lucro / hectares : 0,
      custoHa: hectares ? custos / hectares : 0,
      custoSaca: sacas ? custos / sacas : 0
    };
  }

  // ------------------------------------------------------------------
  // Cálculos — safras (lavoura por período)
  // ------------------------------------------------------------------
  function calcSafra(s) {
    const base = calcTalhao(s);
    return {
      ...base,
      produtividade: U.n(s.produtividade),
      precoSaca: U.n(s.precoSaca)
    };
  }

  function safraAno(nome) {
    const match = String(nome || '').match(/(?:19|20)\d{2}/);
    return match ? Number(match[0]) : 0;
  }

  function chaveSafra(nome) {
    return String(nome || 'Sem safra').trim().toLowerCase();
  }

  /**
   * Junta as safras em andamento (derivadas dos talhões) com as safras
   * passadas cadastradas manualmente. A mais recente aparece primeiro.
   */
  function safrasResumo() {
    const db = get();
    const grupos = new Map();

    db.talhoes.forEach((t) => {
      const nome = String(t.safra || 'Sem safra').trim() || 'Sem safra';
      const key = chaveSafra(nome);
      const grupo = grupos.get(key) || {
        nome,
        hectares: 0,
        sacas: 0,
        receita: 0,
        custos: 0,
        lucro: 0,
        talhoes: 0,
        culturas: new Map(),
        ultimoPlantio: ''
      };
      const c = calcTalhao(t);
      grupo.hectares += c.hectares;
      grupo.sacas += c.sacas;
      grupo.receita += c.receita;
      grupo.custos += c.custos;
      grupo.lucro += c.lucro;
      grupo.talhoes += 1;
      const cultura = t.cultura || 'Outra';
      grupo.culturas.set(cultura, (grupo.culturas.get(cultura) || 0) + c.hectares);
      if (t.dataPlantio && t.dataPlantio > grupo.ultimoPlantio) grupo.ultimoPlantio = t.dataPlantio;
      grupos.set(key, grupo);
    });

    const automaticas = Array.from(grupos.values()).map((grupo) => {
      const margem = grupo.receita ? (grupo.lucro / grupo.receita) * 100 : 0;
      return {
        id: `auto_${chaveSafra(grupo.nome).replace(/[^a-z0-9]+/g, '_')}`,
        nome: grupo.nome,
        cultura: '',
        hectares: grupo.hectares,
        sacas: grupo.sacas,
        produtividade: grupo.hectares ? grupo.sacas / grupo.hectares : 0,
        precoSaca: grupo.sacas ? grupo.receita / grupo.sacas : 0,
        receita: grupo.receita,
        custos: grupo.custos,
        lucro: grupo.lucro,
        margem,
        lucroHa: grupo.hectares ? grupo.lucro / grupo.hectares : 0,
        custoHa: grupo.hectares ? grupo.custos / grupo.hectares : 0,
        custoSaca: grupo.sacas ? grupo.custos / grupo.sacas : 0,
        talhoes: grupo.talhoes,
        culturas: Array.from(grupo.culturas.entries())
          .map(([nome, hectares]) => ({ nome, hectares }))
          .sort((a, b) => b.hectares - a.hectares),
        ultimoPlantio: grupo.ultimoPlantio,
        automatica: true,
        status: 'Em andamento',
        statusKey: 'andamento'
      };
    });

    const manuais = db.safras
      .filter((s) => s && s.nome && !grupos.has(chaveSafra(s.nome)))
      .map((s) => {
        const c = calcSafra(s);
        return {
          ...c,
          id: s.id,
          nome: s.nome,
          cultura: s.cultura || '',
          culturas: s.cultura ? [{ nome: s.cultura, hectares: c.hectares }] : [],
          talhoes: 0,
          ultimoPlantio: '',
          obs: s.obs || '',
          automatica: false,
          status: 'Fechada',
          statusKey: 'fechada'
        };
      });

    return automaticas.concat(manuais).sort((a, b) => {
      return safraAno(b.nome) - safraAno(a.nome) ||
        String(b.nome).localeCompare(String(a.nome), 'pt-BR');
    });
  }

  // ------------------------------------------------------------------
  // Cálculos — lotes (bovinos e ovinos)
  // ------------------------------------------------------------------
  function calcLote(lote) {
    const quantidade = U.n(lote.quantidade);
    const pesoEntrada = U.n(lote.pesoEntrada);
    const pesoAtual = U.n(lote.pesoAtual);
    const rendimento = U.n(lote.rendimento) || 50;
    const precoArroba = U.n(lote.precoArroba);

    const arrobasCabeca = (pesoAtual * (rendimento / 100)) / 15;
    const arrobas = arrobasCabeca * quantidade;
    const receita = arrobas * precoArroba;
    const custos = U.n(lote.aquisicao) + U.n(lote.racao) + U.n(lote.agua) +
      U.n(lote.suplemento) + U.n(lote.medicamento) + U.n(lote.veterinario);
    const lucro = receita - custos;
    const ganhoCabeca = pesoAtual - pesoEntrada;
    const ganhoTotal = ganhoCabeca * quantidade;
    const dias = Math.max(0, U.diffDays(lote.dataEntrada, lote.dataPesagem || U.todayISO()));
    const gmd = dias > 0 ? ganhoCabeca / dias : 0;

    return {
      quantidade,
      arrobas,
      arrobasCabeca,
      receita,
      custos,
      lucro,
      margem: receita ? (lucro / receita) * 100 : 0,
      custoArroba: arrobas ? custos / arrobas : 0,
      lucroArroba: arrobas ? lucro / arrobas : 0,
      custoPorCabeca: quantidade ? custos / quantidade : 0,
      receitaPorCabeca: quantidade ? receita / quantidade : 0,
      ganhoCabeca,
      ganhoTotal,
      dias,
      gmd,
      lucroKg: ganhoTotal > 0 ? lucro / ganhoTotal : 0,
      pesoEntrada,
      pesoAtual,
      rendimento,
      precoArroba
    };
  }

  // ------------------------------------------------------------------
  // Cálculos — máquinas e manutenção preventiva
  // ------------------------------------------------------------------
  /**
   * Cruza o intervalo da máquina com a última preventiva concluída.
   * A revisão vence pelo que acontecer primeiro: horas de uso ou calendário.
   */
  function calcManutencao(m, lista) {
    const osList = (lista || get().manutencoes || []).filter((o) => o && o.maquinaId === m.id);
    const concluidas = osList.filter((o) => o.status === 'concluida');
    const preventivas = concluidas.filter((o) => o.tipo === 'preventiva');
    const ultima = preventivas.slice().sort((a, b) => {
      const da = String(a.conclusao || a.abertura || '');
      const db = String(b.conclusao || b.abertura || '');
      if (da !== db) return db.localeCompare(da);
      return U.n(b.horimetroConclusao || b.horimetro) - U.n(a.horimetroConclusao || a.horimetro);
    })[0] || null;

    const intervaloHoras = U.n(m.intervaloHoras) || 250;
    const intervaloDias = U.n(m.intervaloDias) || 365;
    const baseData = String((ultima && (ultima.conclusao || ultima.abertura)) || m.ultimaRevisao || '');
    const baseHorasRaw = ultima ? U.n(ultima.horimetroConclusao || ultima.horimetro) : 0;
    const baseHoras = baseHorasRaw > 0 ? baseHorasRaw : null;
    const proximaData = baseData ? U.addDaysISO(intervaloDias, baseData) : '';
    const proximaHoras = baseHoras !== null ? baseHoras + intervaloHoras : null;
    const diasRestantes = proximaData ? U.daysUntil(proximaData) : null;
    const horasRestantes = proximaHoras !== null ? proximaHoras - U.n(m.horimetro) : null;

    let statusKey = 'ok';
    let statusLabel = 'Em dia';
    if (!baseData && proximaHoras === null) {
      statusKey = 'sem';
      statusLabel = 'Sem plano';
    } else if ((diasRestantes !== null && diasRestantes < 0) || (horasRestantes !== null && horasRestantes <= 0)) {
      statusKey = 'atrasada';
      statusLabel = 'Revisão atrasada';
    } else if ((diasRestantes !== null && diasRestantes <= 30) || (horasRestantes !== null && horasRestantes <= 50)) {
      statusKey = 'atencao';
      statusLabel = 'Revisão próxima';
    }

    const progressoDias = baseData
      ? U.clamp(((intervaloDias - Math.max(0, diasRestantes)) / intervaloDias) * 100, 0, 100)
      : 0;
    const progressoHoras = baseHoras !== null
      ? U.clamp(((U.n(m.horimetro) - baseHoras) / intervaloHoras) * 100, 0, 100)
      : 0;

    return {
      os: osList,
      abertas: osList.filter((o) => o.status === 'aberta'),
      concluidas,
      preventivas,
      ultima,
      intervaloHoras,
      intervaloDias,
      baseData,
      baseHoras,
      proximaData,
      proximaHoras,
      diasRestantes,
      horasRestantes,
      statusKey,
      statusLabel,
      progresso: Math.max(progressoDias, progressoHoras),
      custoTotal: U.sum(concluidas, (o) => U.n(o.custoPecas) + U.n(o.custoMaoObra))
    };
  }

  /** Mantém a última revisão e o horímetro da máquina alinhados às OS concluídas. */
  function sincronizarManutencaoMaquina(maquinaId) {
    const maquina = find('maquinas', maquinaId);
    if (!maquina) return;
    const preventivas = get().manutencoes
      .filter((o) => o.maquinaId === maquinaId && o.status === 'concluida' && o.tipo === 'preventiva')
      .sort((a, b) => String(b.conclusao || b.abertura || '').localeCompare(String(a.conclusao || a.abertura || '')));
    const ultima = preventivas[0];
    if (ultima) {
      maquina.ultimaRevisao = ultima.conclusao || ultima.abertura || maquina.ultimaRevisao || '';
      const horas = U.n(ultima.horimetroConclusao || ultima.horimetro);
      if (horas > U.n(maquina.horimetro)) maquina.horimetro = horas;
      save();
    }
  }

  /** Totais da frota: preventivas, OS em aberto, custo e horas acompanhadas. */
  function manutencaoResumo() {
    const db = get();
    const hoje = U.todayISO();
    const limite = U.addDaysISO(-365, hoje);
    const calculos = db.maquinas.map((m) => ({ maquina: m, calc: calcManutencao(m) }));
    const osAbertas = db.manutencoes.filter((o) => o.status === 'aberta');
    const concluidas = db.manutencoes.filter((o) => o.status === 'concluida');
    const custo12m = U.sum(concluidas.filter((o) => {
      const data = o.conclusao || o.abertura || '';
      return !data || data >= limite;
    }), (o) => U.n(o.custoPecas) + U.n(o.custoMaoObra));
    const diasParados = U.sum(db.manutencoes, (o) => {
      if (!o.abertura) return 0;
      const fim = o.status === 'concluida' ? (o.conclusao || o.abertura) : hoje;
      return Math.max(0, U.diffDays(o.abertura, fim));
    });

    // Horas acompanhadas: diferenças positivas entre leituras de horímetro.
    let horasTrabalhadas = 0;
    db.maquinas.forEach((m) => {
      const leituras = [];
      db.abastecimentos.forEach((a) => {
        if (a.maquinaId === m.id && U.n(a.horimetro) > 0 && a.data) leituras.push({ data: a.data, horas: U.n(a.horimetro) });
      });
      db.manutencoes.forEach((o) => {
        if (o.maquinaId !== m.id) return;
        if (U.n(o.horimetro) > 0 && o.abertura) leituras.push({ data: o.abertura, horas: U.n(o.horimetro) });
        if (U.n(o.horimetroConclusao) > 0 && o.conclusao) leituras.push({ data: o.conclusao, horas: U.n(o.horimetroConclusao) });
      });
      if (U.n(m.horimetro) > 0) leituras.push({ data: hoje, horas: U.n(m.horimetro) });
      leituras.sort((a, b) => String(a.data).localeCompare(String(b.data)) || a.horas - b.horas);
      for (let i = 1; i < leituras.length; i += 1) {
        const anterior = leituras[i - 1];
        const atual = leituras[i];
        if (atual.data < limite) continue;
        const delta = atual.horas - anterior.horas;
        if (delta > 0) horasTrabalhadas += delta;
      }
    });

    return {
      maquinas: db.maquinas.length,
      preventivasAtrasadas: calculos.filter((x) => x.calc.statusKey === 'atrasada').length,
      preventivasProximas: calculos.filter((x) => x.calc.statusKey === 'atencao').length,
      osAbertas: osAbertas.length,
      osAtrasadas: osAbertas.filter((o) => o.abertura && U.daysSince(o.abertura) > 30).length,
      custo12m,
      custoTotal: U.sum(concluidas, (o) => U.n(o.custoPecas) + U.n(o.custoMaoObra)),
      diasParados,
      horasTrabalhadas,
      custoPorHora: horasTrabalhadas > 0 ? custo12m / horasTrabalhadas : 0
    };
  }

  function calcMaquina(m) {
    const capacidade = U.n(m.capacidade);
    const combustivel = U.n(m.combustivel);
    const fuelPct = capacidade ? U.clamp((combustivel / capacidade) * 100, 0, 100) : 0;
    const manutencao = calcManutencao(m);
    const diasRevisao = manutencao.baseData ? U.daysSince(manutencao.baseData) : null;
    let fuelKey = 'ok';
    if (fuelPct <= 20) fuelKey = 'critical';
    else if (fuelPct <= 35) fuelKey = 'low';

    return {
      capacidade,
      combustivel,
      fuelPct,
      fuelKey,
      diasRevisao,
      revisaoKey: manutencao.statusKey,
      revisaoLabel: manutencao.statusLabel,
      manutencao,
      abastecimentos: get().abastecimentos.filter((a) => a.maquinaId === m.id)
    };
  }

  // ------------------------------------------------------------------
  // Despesas consolidadas (todas as origens, sem duplicidade)
  // ------------------------------------------------------------------
  function despesasDetalhadas() {
    const db = get();
    const rows = [];

    db.talhoes.forEach((t) => {
      const nome = t.nome || 'Talhão';
      const date = t.dataPlantio || '';
      const parts = [
        { categoria: 'Sementes', valor: U.n(t.custoSementes), desc: `Sementes · ${nome}` },
        { categoria: 'Agrotóxicos', valor: U.n(t.custoAgrotoxicos), desc: `Agrotóxicos · ${nome}` },
        { categoria: 'Outros', valor: U.n(t.custoOutros), desc: `Outros custos · ${nome}` }
      ];
      parts.forEach((p, i) => {
        if (p.valor <= 0) return;
        rows.push({
          id: `lavoura_${t.id}_${i}`,
          date,
          categoria: p.categoria,
          descricao: p.desc,
          valor: p.valor,
          origem: 'Lavoura',
          origemKey: 'lavoura',
          refId: t.id,
          editavel: false
        });
      });
    });

    [['bovinos', 'Bovinos'], ['ovinos', 'Ovinos']].forEach(([colecao, rotulo]) => {
      db[colecao].forEach((l) => {
        const nome = l.nome || 'Lote';
        const date = l.dataEntrada || '';
        const parts = [
          { categoria: 'Compra de animais', valor: U.n(l.aquisicao), desc: `Compra de animais · ${nome}` },
          { categoria: 'Ração', valor: U.n(l.racao), desc: `Alimentação · ${nome}` },
          { categoria: 'Água', valor: U.n(l.agua), desc: `Água · ${nome}` },
          { categoria: 'Suplementos', valor: U.n(l.suplemento), desc: `Suplementos · ${nome}` },
          { categoria: 'Medicamentos', valor: U.n(l.medicamento), desc: `Medicamentos · ${nome}` },
          { categoria: 'Veterinário', valor: U.n(l.veterinario), desc: `Veterinário · ${nome}` }
        ];
        parts.forEach((p, i) => {
          if (p.valor <= 0) return;
          rows.push({
            id: `${colecao}_${l.id}_${i}`,
            date,
            categoria: p.categoria,
            descricao: p.desc,
            valor: p.valor,
            origem: rotulo,
            origemKey: colecao,
            refId: l.id,
            editavel: false
          });
        });
      });
    });

    db.abastecimentos.forEach((a) => {
      const maquina = db.maquinas.find((m) => m.id === a.maquinaId);
      const litros = U.n(a.litros);
      const preco = U.n(a.precoLitro);
      const valor = litros * preco;
      if (valor <= 0) return;
      rows.push({
        id: `maquina_${a.id}`,
        date: a.data || '',
        categoria: 'Combustível',
        descricao: `Abastecimento · ${maquina ? (maquina.abrev || maquina.nome) : 'Máquina'}`,
        detalhe: `${U.num(litros, 1)} L × ${U.brl(preco)}`,
        valor,
        origem: 'Máquinas',
        origemKey: 'maquinas',
        refId: a.id,
        editavel: false
      });
    });

    db.manutencoes.forEach((o) => {
      if (o.status !== 'concluida') return;
      const valor = U.n(o.custoPecas) + U.n(o.custoMaoObra);
      if (valor <= 0) return;
      const maquina = db.maquinas.find((m) => m.id === o.maquinaId);
      rows.push({
        id: `manutencao_${o.id}`,
        date: o.conclusao || o.abertura || '',
        categoria: 'Manutenção',
        descricao: `Manutenção · ${maquina ? (maquina.abrev || maquina.nome) : 'Máquina'}`,
        detalhe: o.descricao || (o.tipo === 'preventiva' ? 'Preventiva' : 'Corretiva'),
        valor,
        origem: 'Manutenção',
        origemKey: 'manutencao',
        refId: o.id,
        editavel: false
      });
    });

    db.despesas.forEach((d) => {
      if (U.n(d.valor) <= 0) return;
      rows.push({
        id: d.id,
        date: d.data || '',
        categoria: d.categoria || 'Outros',
        descricao: d.descricao || 'Despesa',
        detalhe: d.centro || '',
        valor: U.n(d.valor),
        origem: 'Manual',
        origemKey: 'manual',
        refId: d.id,
        editavel: true
      });
    });

    rows.sort((a, b) => {
      const da = U.parseISO(a.date);
      const dbb = U.parseISO(b.date);
      return (dbb ? dbb.getTime() : 0) - (da ? da.getTime() : 0);
    });
    return rows;
  }

  function despesasPorCategoria() {
    const rows = despesasDetalhadas();
    const map = new Map();
    rows.forEach((r) => {
      const key = r.categoria || 'Outros';
      map.set(key, (map.get(key) || 0) + r.valor);
    });
    const total = U.sum(rows, (r) => r.valor);
    return Array.from(map.entries())
      .map(([categoria, valor]) => ({
        categoria,
        valor,
        pct: total ? (valor / total) * 100 : 0,
        cor: CATEGORIAS_COR[categoria] || '#b5afa1'
      }))
      .sort((a, b) => b.valor - a.valor);
  }

  // ------------------------------------------------------------------
  // Boletos
  // ------------------------------------------------------------------
  function statusBoleto(b) {
    if (b.status === 'pago') {
      return { key: 'pago', label: 'Pago', tone: 'gray', dias: null, text: b.pagoEm ? `Pago em ${U.fmtDateShort(b.pagoEm)}` : 'Pago' };
    }
    const dias = U.daysUntil(b.vencimento);
    if (!b.vencimento) return { key: 'aberto', label: 'Em aberto', tone: 'gray', dias: null, text: 'Sem vencimento' };
    if (dias < 0) return { key: 'atrasado', label: 'Atrasado', tone: 'red', dias, text: `Venceu há ${Math.abs(dias)} ${U.plural(Math.abs(dias), 'dia')}` };
    if (dias === 0) return { key: 'hoje', label: 'Vence hoje', tone: 'red', dias, text: 'Vence hoje' };
    if (dias <= 7) return { key: 'proximo', label: 'A vencer', tone: 'amber', dias, text: `Vence em ${dias} ${U.plural(dias, 'dia')}` };
    return { key: 'aberto', label: 'Em aberto', tone: 'green', dias, text: `Vence em ${dias} dias` };
  }

  // ------------------------------------------------------------------
  // Estoque de insumos
  // ------------------------------------------------------------------
  function calcInsumo(item) {
    const quantidade = U.n(item.quantidade);
    const minima = U.n(item.quantidadeMinima);
    const preco = U.n(item.precoUnitario);
    const dias = item.validade ? U.daysUntil(item.validade) : null;
    const vencido = dias !== null && dias < 0;
    const vencendo = dias !== null && dias >= 0 && dias <= 30;
    const baixo = minima > 0 && quantidade <= minima;
    let status = { key: 'ok', label: 'Em dia', tone: 'lime' };
    if (vencido) status = { key: 'vencido', label: 'Vencido', tone: 'red' };
    else if (vencido === false && baixo && vencendo) status = { key: 'atencao', label: 'Atenção', tone: 'red' };
    else if (baixo) status = { key: 'baixo', label: 'Estoque baixo', tone: 'amber' };
    else if (vencendo) status = { key: 'vencendo', label: 'Vence em breve', tone: 'amber' };
    return {
      quantidade, minima, preco,
      valorTotal: quantidade * preco,
      dias, vencido, vencendo, baixo, status,
      cobertura: minima > 0 ? (quantidade / minima) * 100 : 100
    };
  }

  function estoqueResumo(lista) {
    const itens = lista || get().insumos;
    const calculos = itens.map(calcInsumo);
    return {
      itens: itens.length,
      valor: calculos.reduce((total, c) => total + c.valorTotal, 0),
      baixos: calculos.filter((c) => c.baixo).length,
      vencidos: calculos.filter((c) => c.vencido).length,
      vencendo: calculos.filter((c) => c.vencendo).length,
      movimentos: get().movimentosInsumos.length
    };
  }

  /** Registra entrada/saída, atualiza o saldo e opcionalmente lança a despesa da compra. */
  function movimentarInsumo(values) {
    const db = get();
    const insumo = find('insumos', values && values.insumoId);
    if (!insumo) throw new Error('Escolha um insumo cadastrado.');
    const quantidade = Math.abs(U.n(values.quantidade));
    if (!(quantidade > 0)) throw new Error('Informe uma quantidade maior que zero.');
    const tipo = values.tipo === 'saida' ? 'saida' : 'entrada';
    const atual = U.n(insumo.quantidade);
    if (tipo === 'saida' && quantidade > atual) {
      throw new Error(`Não há ${U.num(quantidade)} ${insumo.unidade || 'unidade(s)'} de ${insumo.nome} em estoque.`);
    }
    const precoUnitario = U.n(values.precoUnitario);
    const movimento = {
      id: U.uid('mov'),
      insumoId: insumo.id,
      tipo,
      quantidade,
      data: values.data || U.todayISO(),
      notaFiscal: String(values.notaFiscal || ''),
      origem: String(values.origem || ''),
      destino: String(values.destino || ''),
      observacao: String(values.observacao || ''),
      precoUnitario,
      atualizadoEm: new Date().toISOString()
    };
    insumo.quantidade = tipo === 'entrada' ? atual + quantidade : atual - quantidade;
    insumo.atualizadoEm = movimento.atualizadoEm;
    if (tipo === 'entrada' && precoUnitario > 0) {
      insumo.precoUnitario = precoUnitario;
    }
    db.movimentosInsumos.push(movimento);
    if (tipo === 'entrada' && values.lancarDespesa && precoUnitario > 0) {
      db.despesas.push({
        id: U.uid('des'),
        data: movimento.data,
        categoria: insumo.categoria || 'Outros',
        descricao: `Compra de ${insumo.nome}`,
        valor: quantidade * precoUnitario,
        centro: 'Geral',
        nfceChave: movimento.notaFiscal || ''
      });
    }
    save();
    return movimento;
  }

  // ------------------------------------------------------------------
  // Fluxo de caixa projetado
  // ------------------------------------------------------------------
  const PASSOS_RECORRENCIA = {
    unica: 0, mensal: 1, trimestral: 3, semestral: 6, anual: 12
  };

  /** Expande um lançamento recorrente até a data limite, sem duplicar ocorrências. */
  function expandirLancamento(lancamento, limiteISO) {
    const inicio = U.parseISO(lancamento && lancamento.data);
    if (!inicio) return [];
    const passo = PASSOS_RECORRENCIA[lancamento.recorrencia] || 0;
    const limite = U.parseISO(limiteISO);
    const ate = U.parseISO(lancamento.ate);
    const fim = ate && (!limite || ate < limite) ? ate : limite;
    if (!fim || inicio > fim) return [];
    if (passo <= 0) return [U.toISO(inicio)];

    const dia = inicio.getDate();
    const datas = [];
    for (let i = 0; i < 240; i += 1) {
      const alvo = new Date(inicio.getFullYear(), inicio.getMonth() + passo * i, 1, 12);
      if (alvo > fim) break;
      const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
      alvo.setDate(Math.min(dia, ultimoDia));
      datas.push(U.toISO(alvo));
    }
    return datas;
  }

  /**
   * Cruza boletos, contratos, despesas e lançamentos recorrentes numa linha
   * do tempo. Realizado = entre a data do saldo inicial e hoje; previsto =
   * daí até o fim do horizonte. Nunca soma a mesma origem duas vezes.
   */
  function fluxoCaixa(options = {}) {
    const db = get();
    const hoje = U.todayISO();
    const horizonteDias = U.clamp(Math.round(U.n(options.horizonte || db.meta.horizonteDias || 90)), 7, 365);
    const alertaDias = U.clamp(Math.round(U.n(options.alertaDias || db.meta.alertaDias || 15)), 1, 90);
    const fim = U.addDaysISO(horizonteDias, hoje);
    const inicio = db.meta.saldoInicialEm || hoje;
    const saldoInicial = U.n(db.meta.saldoInicial);
    const linhas = [];

    function add(row) {
      if (!row.data || !Number.isFinite(row.valor) || row.valor === 0) return;
      linhas.push(row);
    }

    db.despesas.forEach((d) => {
      const valor = U.n(d.valor);
      const data = d.data || '';
      if (!data || valor <= 0) return;
      if (data > inicio && data <= hoje) {
        add({
          id: `real_des_${d.id}`, data, descricao: d.descricao || 'Despesa',
          origem: 'Despesa', origemKey: 'despesa', tipo: 'saida',
          categoria: d.categoria || 'Outros', valor,
          previsto: false, realizado: true, detalhe: d.centro || '',
          editavel: true, refId: d.id
        });
      } else if (data > hoje && data <= fim) {
        add({
          id: `prev_des_${d.id}`, data, descricao: d.descricao || 'Despesa',
          origem: 'Despesa', origemKey: 'despesa', tipo: 'saida',
          categoria: d.categoria || 'Outros', valor,
          previsto: true, realizado: false, detalhe: 'Despesa com data futura',
          editavel: true, refId: d.id
        });
      }
    });

    db.manutencoes.forEach((o) => {
      const valor = U.n(o.custoPecas) + U.n(o.custoMaoObra);
      if (valor <= 0) return;
      const maquina = db.maquinas.find((m) => m.id === o.maquinaId);
      const rotulo = `Manutenção · ${maquina ? (maquina.abrev || maquina.nome) : 'Máquina'}`;
      const detalhe = o.descricao || (o.tipo === 'preventiva' ? 'Preventiva' : 'Corretiva');
      if (o.status === 'concluida') {
        const data = o.conclusao || o.abertura || '';
        if (data > inicio && data <= hoje) {
          add({
            id: `real_man_${o.id}`, data, descricao: rotulo,
            origem: 'Manutenção', origemKey: 'manutencao', tipo: 'saida',
            categoria: 'Manutenção', valor,
            previsto: false, realizado: true, detalhe,
            editavel: false, refId: o.id
          });
        }
        return;
      }
      const data = o.abertura && o.abertura < hoje ? hoje : (o.abertura || hoje);
      if (data > fim) return;
      add({
        id: `prev_man_${o.id}`, data, descricao: rotulo,
        origem: 'Manutenção', origemKey: 'manutencao', tipo: 'saida',
        categoria: 'Manutenção', valor,
        previsto: true, realizado: false,
        detalhe: `${detalhe}${o.abertura && o.abertura < hoje ? ' · em aberto' : ''}`,
        editavel: false, refId: o.id
      });
    });

    db.boletos.forEach((b) => {
      const valor = U.n(b.valor);
      if (valor <= 0) return;
      if (b.status === 'pago') {
        const data = b.pagoEm || '';
        if (data > inicio && data <= hoje) {
          add({
            id: `real_bol_${b.id}`, data, descricao: b.descricao || 'Boleto',
            origem: 'Boleto', origemKey: 'boleto', tipo: 'saida',
            categoria: 'Financiamento', valor,
            previsto: false, realizado: true, detalhe: b.fornecedor || '',
            editavel: true, refId: b.id
          });
        }
        return;
      }
      const vencimento = b.vencimento || '';
      if (!vencimento) return;
      const data = vencimento < hoje ? hoje : vencimento;
      if (data > fim) return;
      add({
        id: `prev_bol_${b.id}`, data, descricao: b.descricao || 'Boleto',
        origem: 'Boleto', origemKey: 'boleto', tipo: 'saida',
        categoria: 'Financiamento', valor,
        previsto: true, realizado: false,
        detalhe: `${b.fornecedor || 'Boleto'}${vencimento < hoje ? ' · vencido' : ''}`,
        atrasado: vencimento < hoje, editavel: true, refId: b.id
      });
    });

    db.contratos.forEach((c) => {
      if (String(c.status || '') === 'Cancelado') return;
      const valor = U.n(c.quantidade) * U.n(c.preco);
      if (valor <= 0) return;
      const entrada = String(c.tipo || 'Venda') !== 'Compra';
      const liquidado = U.n(c.valorRecebido);
      const rotulo = `${c.produto || 'Produto'} · ${c.parte || 'Contrato'}`;
      const categoria = entrada ? 'Venda de grãos' : 'Insumos';

      if (liquidado > 0 && c.recebidoEm && c.recebidoEm > inicio && c.recebidoEm <= hoje) {
        add({
          id: `real_con_${c.id}`, data: c.recebidoEm, descricao: rotulo,
          origem: 'Contrato', origemKey: 'contrato', tipo: entrada ? 'entrada' : 'saida',
          categoria, valor: liquidado, previsto: false, realizado: true,
          detalhe: `${entrada ? 'Recebimento' : 'Pagamento'}${c.notaFiscal ? ` · NF ${c.notaFiscal}` : ''}`,
          editavel: true, refId: c.id
        });
      }
      const restante = Math.max(0, valor - liquidado);
      if (restante <= 0) return;
      const entrega = c.dataEntrega || hoje;
      const data = entrega < hoje ? hoje : entrega;
      if (data > fim) return;
      add({
        id: `prev_con_${c.id}`, data, descricao: rotulo,
        origem: 'Contrato', origemKey: 'contrato', tipo: entrada ? 'entrada' : 'saida',
        categoria, valor: restante, previsto: true, realizado: false,
        detalhe: `${entrada ? 'A receber' : 'A pagar'}${liquidado > 0 ? ' · saldo' : ''}`,
        atrasado: entrega < hoje, editavel: true, refId: c.id
      });
    });

    db.lancamentos.forEach((l) => {
      const valor = U.n(l.valor);
      if (valor <= 0) return;
      expandirLancamento(l, fim).forEach((data, index) => {
        if (data <= inicio) return;
        const realizado = data <= hoje;
        add({
          id: `lanc_${l.id}_${index}`, data,
          descricao: l.descricao || 'Lançamento',
          origem: 'Lançamento', origemKey: 'lancamento',
          tipo: l.tipo === 'saida' ? 'saida' : 'entrada',
          categoria: l.categoria || 'Outros', valor,
          previsto: !realizado, realizado,
          detalhe: `${l.recorrencia === 'unica' || !l.recorrencia ? 'Único' : U.titleCase(l.recorrencia)}${l.observacao ? ` · ${l.observacao}` : ''}`,
          editavel: true, refId: l.id
        });
      });
    });

    linhas.sort((a, b) => {
      const diff = String(a.data).localeCompare(String(b.data));
      if (diff) return diff;
      if (a.tipo !== b.tipo) return a.tipo === 'entrada' ? -1 : 1;
      return String(a.descricao).localeCompare(String(b.descricao), 'pt-BR');
    });

    let saldo = saldoInicial;
    linhas.forEach((row) => {
      saldo += row.tipo === 'entrada' ? row.valor : -row.valor;
      row.saldoApos = saldo;
    });

    const realizadas = linhas.filter((row) => row.realizado);
    const previstas = linhas.filter((row) => row.previsto);
    const saldoAtual = saldoInicial
      + U.sum(realizadas.filter((row) => row.tipo === 'entrada'), (row) => row.valor)
      - U.sum(realizadas.filter((row) => row.tipo === 'saida'), (row) => row.valor);
    const entradasPrevistas = U.sum(previstas.filter((row) => row.tipo === 'entrada'), (row) => row.valor);
    const saidasPrevistas = U.sum(previstas.filter((row) => row.tipo === 'saida'), (row) => row.valor);

    const porDia = new Map();
    previstas.forEach((row) => {
      const atual = porDia.get(row.data) || { entradas: 0, saidas: 0 };
      if (row.tipo === 'entrada') atual.entradas += row.valor;
      else atual.saidas += row.valor;
      porDia.set(row.data, atual);
    });

    let menorSaldo = saldoAtual;
    let dataCritica = saldoAtual < 0 ? hoje : '';
    let cursor = saldoAtual;
    for (let offset = 0; offset <= horizonteDias; offset += 1) {
      const data = U.addDaysISO(offset, hoje);
      const dia = porDia.get(data);
      if (dia) cursor += dia.entradas - dia.saidas;
      if (cursor < menorSaldo) {
        menorSaldo = cursor;
        dataCritica = data;
      }
    }

    const porMesMap = new Map();
    previstas.forEach((row) => {
      const chave = String(row.data).slice(0, 7);
      const atual = porMesMap.get(chave) || { entradas: 0, saidas: 0 };
      if (row.tipo === 'entrada') atual.entradas += row.valor;
      else atual.saidas += row.valor;
      porMesMap.set(chave, atual);
    });
    const porMes = Array.from(porMesMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([chave, valor]) => ({
      chave,
      label: U.fmtMonth(`${chave}-01`),
      entradas: valor.entradas,
      saidas: valor.saidas,
      liquido: valor.entradas - valor.saidas
    }));

    return {
      hoje, inicio, fim, horizonteDias, alertaDias,
      saldoInicial, saldoAtual,
      entradasRealizadas: U.sum(realizadas.filter((row) => row.tipo === 'entrada'), (row) => row.valor),
      saidasRealizadas: U.sum(realizadas.filter((row) => row.tipo === 'saida'), (row) => row.valor),
      entradasPrevistas, saidasPrevistas,
      menorSaldo, dataCritica,
      diasAteCritica: dataCritica ? Math.max(0, U.diffDays(hoje, dataCritica)) : null,
      risco: menorSaldo < 0,
      linhas, porMes, previstas, realizadas
    };
  }

  // ------------------------------------------------------------------
  // Resumos
  // ------------------------------------------------------------------
  function resumo() {
    const db = get();

    const lavoura = { receita: 0, custo: 0, lucro: 0, hectares: 0, sacas: 0 };
    db.talhoes.forEach((t) => {
      const c = calcTalhao(t);
      lavoura.receita += c.receita;
      lavoura.custo += c.custos;
      lavoura.lucro += c.lucro;
      lavoura.hectares += c.hectares;
      lavoura.sacas += c.sacas;
    });

    const bovinos = { receita: 0, custo: 0, lucro: 0, cabecas: 0, arrobas: 0 };
    db.bovinos.forEach((l) => {
      const c = calcLote(l);
      bovinos.receita += c.receita;
      bovinos.custo += c.custos;
      bovinos.lucro += c.lucro;
      bovinos.cabecas += c.quantidade;
      bovinos.arrobas += c.arrobas;
    });

    const ovinos = { receita: 0, custo: 0, lucro: 0, cabecas: 0, arrobas: 0 };
    db.ovinos.forEach((l) => {
      const c = calcLote(l);
      ovinos.receita += c.receita;
      ovinos.custo += c.custos;
      ovinos.lucro += c.lucro;
      ovinos.cabecas += c.quantidade;
      ovinos.arrobas += c.arrobas;
    });

    const maquinas = { custo: 0, litros: 0 };
    db.abastecimentos.forEach((a) => {
      maquinas.custo += U.n(a.litros) * U.n(a.precoLitro);
      maquinas.litros += U.n(a.litros);
    });

    const manutencao = { custo: 0, osAbertas: 0, preventivasAtrasadas: 0 };
    db.manutencoes.forEach((o) => {
      if (o.status === 'concluida') manutencao.custo += U.n(o.custoPecas) + U.n(o.custoMaoObra);
      if (o.status === 'aberta') manutencao.osAbertas += 1;
    });
    manutencao.preventivasAtrasadas = db.maquinas.filter((m) => calcManutencao(m).statusKey === 'atrasada').length;
    maquinas.custo += manutencao.custo;

    const manuais = { custo: U.sum(db.despesas, (d) => d.valor), receita: 0, lucro: 0 };
    manuais.lucro = -manuais.custo;

    const receitaTotal = lavoura.receita + bovinos.receita + ovinos.receita;
    const despesaTotal = lavoura.custo + bovinos.custo + ovinos.custo + maquinas.custo + manuais.custo;
    const lucroTotal = receitaTotal - despesaTotal;

    const boletos = { aberto: 0, atrasado: 0, proximo: 0, pago: 0, abertoQtd: 0, atrasadoQtd: 0, proximoQtd: 0 };
    db.boletos.forEach((b) => {
      const st = statusBoleto(b);
      if (st.key === 'pago') {
        boletos.pago += U.n(b.valor);
        return;
      }
      boletos.aberto += U.n(b.valor);
      boletos.abertoQtd += 1;
      if (st.key === 'atrasado' || st.key === 'hoje') {
        boletos.atrasado += U.n(b.valor);
        boletos.atrasadoQtd += 1;
      }
      if (st.key === 'proximo' || st.key === 'hoje') {
        boletos.proximo += U.n(b.valor);
        boletos.proximoQtd += 1;
      }
    });

    return {
      lavoura, bovinos, ovinos, maquinas, manutencao, manuais,
      receitaTotal, despesaTotal, lucroTotal,
      margem: receitaTotal ? (lucroTotal / receitaTotal) * 100 : 0,
      hectares: lavoura.hectares,
      cabecas: bovinos.cabecas + ovinos.cabecas,
      arrobas: bovinos.arrobas + ovinos.arrobas,
      boletos,
      porAtividade: [
        { nome: 'Lavoura', receita: lavoura.receita, custo: lavoura.custo },
        { nome: 'Bovinos', receita: bovinos.receita, custo: bovinos.custo },
        { nome: 'Ovinos', receita: ovinos.receita, custo: ovinos.custo },
        { nome: 'Máquinas', receita: 0, custo: maquinas.custo },
        { nome: 'Despesas gerais', receita: 0, custo: manuais.custo }
      ]
    };
  }

  // ------------------------------------------------------------------
  // Alertas
  // ------------------------------------------------------------------
  function alertas() {
    const db = get();
    const r = resumo();
    const list = [];

    if (r.boletos.atrasadoQtd > 0) {
      list.push({
        tone: 'red',
        icon: 'alert',
        title: `${r.boletos.atrasadoQtd} ${U.plural(r.boletos.atrasadoQtd, 'boleto atrasado', 'boletos atrasados')}`,
        desc: `${U.brl(r.boletos.atrasado)} em atraso — regularize para evitar juros.`,
        route: '#/boletos'
      });
    }
    if (r.boletos.proximoQtd > 0) {
      list.push({
        tone: 'amber',
        icon: 'calendar',
        title: `${r.boletos.proximoQtd} ${U.plural(r.boletos.proximoQtd, 'boleto vence', 'boletos vencem')} em até 7 dias`,
        desc: `Total de ${U.brl(r.boletos.proximo)} para os próximos vencimentos.`,
        route: '#/boletos'
      });
    }

    const revisoes = db.maquinas.filter((m) => calcManutencao(m).statusKey === 'atrasada');
    if (revisoes.length) {
      list.push({
        tone: 'red',
        icon: 'wrench',
        title: `${revisoes.length} ${U.plural(revisoes.length, 'máquina com revisão atrasada', 'máquinas com revisão atrasada')}`,
        desc: revisoes.map((m) => m.abrev || m.nome).join(', ') + '.',
        route: '#/manutencao'
      });
    } else {
      const proximas = db.maquinas.filter((m) => calcManutencao(m).statusKey === 'atencao');
      if (proximas.length) {
        list.push({
          tone: 'amber',
          icon: 'wrench',
          title: `${proximas.length} ${U.plural(proximas.length, 'máquina com revisão próxima', 'máquinas com revisão próxima')}`,
          desc: proximas.map((m) => m.abrev || m.nome).join(', ') + '. Programe a preventiva.',
          route: '#/manutencao'
        });
      }
    }

    const osAbertas = db.manutencoes.filter((o) => o.status === 'aberta');
    if (osAbertas.length) {
      list.push({
        tone: osAbertas.some((o) => o.abertura && U.daysSince(o.abertura) > 30) ? 'red' : 'amber',
        icon: 'wrench',
        title: `${osAbertas.length} ${U.plural(osAbertas.length, 'ordem de serviço em aberto', 'ordens de serviço em aberto')}`,
        desc: `${osAbertas.slice(0, 4).map((o) => o.descricao || 'Manutenção').join(', ')}${osAbertas.length > 4 ? ' e outras.' : '.'}`,
        route: '#/manutencao'
      });
    }

    const tanqueBaixo = db.maquinas.filter((m) => {
      const c = calcMaquina(m);
      return c.fuelKey === 'low' || c.fuelKey === 'critical';
    });
    if (tanqueBaixo.length) {
      list.push({
        tone: 'amber',
        icon: 'fuel',
        title: `${tanqueBaixo.length} ${U.plural(tanqueBaixo.length, 'máquina com combustível baixo', 'máquinas com combustível baixo')}`,
        desc: tanqueBaixo.map((m) => `${m.abrev || m.nome} (${U.num(calcMaquina(m).fuelPct)}%)`).join(', ') + '.',
        route: '#/maquinas'
      });
    }

    const estoque = estoqueResumo();
    if (estoque.baixos) {
      const nomes = db.insumos.filter((i) => calcInsumo(i).baixo).slice(0, 4).map((i) => i.nome);
      list.push({
        tone: 'amber',
        icon: 'boxes',
        title: `${estoque.baixos} ${U.plural(estoque.baixos, 'insumo abaixo do mínimo', 'insumos abaixo do mínimo')}`,
        desc: nomes.join(', ') + (estoque.baixos > nomes.length ? ' e outros.' : '.') + ' Reponha antes de usar.',
        route: '#/estoque'
      });
    }
    if (estoque.vencidos + estoque.vencendo) {
      const total = estoque.vencidos + estoque.vencendo;
      list.push({
        tone: estoque.vencidos ? 'red' : 'amber',
        icon: 'clock',
        title: `${total} ${U.plural(total, 'insumo com validade próxima', 'insumos com validade próxima')}`,
        desc: estoque.vencidos
          ? `${estoque.vencidos} ${U.plural(estoque.vencidos, 'vencido', 'vencidos')}. Confira o prazo antes de aplicar.`
          : 'Vencem em até 30 dias. Organize o uso por ordem de validade.',
        route: '#/estoque'
      });
    }

    const lotesPrejuizo = [];
    db.bovinos.forEach((l) => { if (calcLote(l).lucro < 0) lotesPrejuizo.push(l); });
    db.ovinos.forEach((l) => { if (calcLote(l).lucro < 0) lotesPrejuizo.push(l); });
    if (lotesPrejuizo.length) {
      list.push({
        tone: 'amber',
        icon: 'trend-down',
        title: `${lotesPrejuizo.length} ${U.plural(lotesPrejuizo.length, 'lote no prejuízo', 'lotes no prejuízo')}`,
        desc: lotesPrejuizo.map((l) => l.nome).join(', ') + '.',
        route: '#/bovinos'
      });
    }

    const fluxo = fluxoCaixa();
    if (fluxo.risco) {
      list.push({
        tone: 'red',
        icon: 'trend-down',
        title: 'Ruptura de caixa projetada',
        desc: fluxo.dataCritica
          ? `Menor saldo de ${U.brl(fluxo.menorSaldo)} previsto para ${U.fmtDate(fluxo.dataCritica)}.`
          : `Saldo projetado de ${U.brl(fluxo.menorSaldo)} no horizonte de ${fluxo.horizonteDias} dias.`,
        route: '#/fluxo-caixa'
      });
    }

    return list;
  }

  function proximosBoletos(limit = 4) {
    return get().boletos
      .filter((b) => b.status !== 'pago')
      .sort((a, b) => {
        const da = U.parseISO(a.vencimento);
        const dbb = U.parseISO(b.vencimento);
        return (da ? da.getTime() : Infinity) - (dbb ? dbb.getTime() : Infinity);
      })
      .slice(0, limit);
  }

  function culturasResumo(lista) {
    const map = new Map();
    (lista || get().talhoes).forEach((t) => {
      const nome = t.cultura || 'Outra';
      const atual = map.get(nome) || { nome, hectares: 0, talhoes: 0 };
      atual.hectares += U.n(t.hectares);
      atual.talhoes += 1;
      map.set(nome, atual);
    });
    return Array.from(map.values()).sort((a, b) => b.hectares - a.hectares);
  }

  // ------------------------------------------------------------------
  // Backup
  // ------------------------------------------------------------------
  function exportar() {
    return JSON.stringify({
      app: 'AgroCaixa',
      versao: VERSION,
      geradoEm: new Date().toISOString(),
      dados: get()
    }, null, 2);
  }

  /**
   * Restaura um backup .json. No modo servidor, a gravação passa pela API para
   * que um ponto de restauração seja criado antes de substituir os dados.
   */
  async function importar(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error('O arquivo não é um JSON válido.');
    }
    const source = parsed && parsed.dados ? parsed.dados : parsed;
    if (!source || typeof source !== 'object' || !source.meta || typeof source.meta !== 'object') {
      throw new Error('O arquivo não parece ser um backup do AgroCaixa.');
    }
    const restored = normalizar(source);
    if (serverMode && typeof Api !== 'undefined' && Api.isOnline()) {
      Api.discardPending();
      const result = await Api.restoreBackup(restored);
      hydrate(restored);
      return result;
    }
    data = restored;
    data.meta.demo = false;
    save();
    return { ok: true, local: true };
  }

  // ------------------------------------------------------------------
  // Dados de exemplo
  // ------------------------------------------------------------------
  function demoData() {
    const d = (offset) => U.addDaysISO(offset);
    const base = emptyData();
    base.meta.farmName = 'Fazenda Santa Luzia';
    base.meta.owner = 'João Pereira';
    base.meta.city = 'Cruz Alta · RS';
    base.meta.latitude = -28.6386;
    base.meta.longitude = -53.6069;
    base.meta.saldoInicial = 18000;
    base.meta.saldoInicialEm = d(-15);
    base.meta.horizonteDias = 90;
    base.meta.alertaDias = 15;
    base.meta.createdAt = new Date().toISOString();

    base.talhoes = [
      {
        id: 'tal_1', nome: 'Talhão 01', hectares: 120, cultura: 'Soja', safra: '2026/27',
        produtividade: 68, precoSaca: 131, custoSementes: 58000, custoAgrotoxicos: 96000,
        custoOutros: 172000, dataPlantio: d(-78), obs: 'Soja sobre soja, plantio direto.'
      },
      {
        id: 'tal_2', nome: 'Talhão 02', hectares: 80, cultura: 'Milho', safra: '2026/27',
        produtividade: 105, precoSaca: 64, custoSementes: 34000, custoAgrotoxicos: 48000,
        custoOutros: 96000, dataPlantio: d(-55), obs: 'Milho safra, irrigação por pivô.'
      },
      {
        id: 'tal_3', nome: 'Talhão 03', hectares: 45, cultura: 'Trigo', safra: '2026/27',
        produtividade: 62, precoSaca: 71, custoSementes: 19000, custoAgrotoxicos: 33000,
        custoOutros: 41500, dataPlantio: d(-120), obs: 'Trigo após soja.'
      }
    ];

    base.safras = [
      {
        id: 'saf_1', nome: '2025/26', cultura: 'Soja e trigo', hectares: 245,
        produtividade: 56, precoSaca: 129, custoSementes: 125000,
        custoAgrotoxicos: 215000, custoOutros: 365000,
        obs: 'Veranico em janeiro pesou na produtividade, mas o preço ajudou no resultado.'
      },
      {
        id: 'saf_2', nome: '2024/25', cultura: 'Soja, milho e trigo', hectares: 250,
        produtividade: 62, precoSaca: 123, custoSementes: 116000,
        custoAgrotoxicos: 198000, custoOutros: 326000,
        obs: 'Melhor resultado da propriedade até agora.'
      },
      {
        id: 'saf_3', nome: '2023/24', cultura: 'Soja e milho', hectares: 240,
        produtividade: 58, precoSaca: 118, custoSementes: 109000,
        custoAgrotoxicos: 186000, custoOutros: 305000,
        obs: 'Primeira safra com controle de custos por talhão.'
      }
    ];

    base.bovinos = [
      {
        id: 'bov_1', nome: 'Nelore — Engorda', categoria: 'Boi gordo', quantidade: 45,
        pesoEntrada: 330, pesoAtual: 468, dataEntrada: d(-150), dataPesagem: d(-4),
        precoArroba: 318, rendimento: 52, aquisicao: 160000, racao: 16800, agua: 2100,
        suplemento: 8900, medicamento: 1650, veterinario: 1250,
        obs: 'Confinamento em terminação.'
      },
      {
        id: 'bov_2', nome: 'Novilhas — Recria', categoria: 'Novilha', quantidade: 30,
        pesoEntrada: 210, pesoAtual: 286, dataEntrada: d(-120), dataPesagem: d(-3),
        precoArroba: 318, rendimento: 50, aquisicao: 68670, racao: 9400, agua: 1400,
        suplemento: 5200, medicamento: 980, veterinario: 600,
        obs: 'Pastagem + suplementação mineral.'
      },
      {
        id: 'bov_3', nome: 'Bezerros — Desmama', categoria: 'Bezerro', quantidade: 25,
        pesoEntrada: 160, pesoAtual: 198, dataEntrada: d(-80), dataPesagem: d(-6),
        precoArroba: 318, rendimento: 50, aquisicao: 0, racao: 7200, agua: 900,
        suplemento: 2600, medicamento: 640, veterinario: 380,
        obs: 'Cria própria — sem custo de aquisição.'
      }
    ];

    base.ovinos = [
      {
        id: 'ovi_1', nome: 'Cordeiros — Terminação', categoria: 'Cordeiro', quantidade: 60,
        pesoEntrada: 24, pesoAtual: 42, dataEntrada: d(-90), dataPesagem: d(-5),
        precoArroba: 460, rendimento: 48, aquisicao: 18720, racao: 6800, agua: 900,
        suplemento: 2400, medicamento: 780, veterinario: 450,
        obs: 'Lote para abate no fim do mês.'
      },
      {
        id: 'ovi_2', nome: 'Matrizes — Reposição', categoria: 'Matriz', quantidade: 45,
        pesoEntrada: 52, pesoAtual: 58, dataEntrada: d(-365), dataPesagem: d(-10),
        precoArroba: 460, rendimento: 45, aquisicao: 0, racao: 4800, agua: 700,
        suplemento: 1900, medicamento: 620, veterinario: 380,
        obs: 'Matrizes para reposição do rebanho.'
      }
    ];

    base.maquinas = [
      { id: 'maq_1', nome: 'John Deere 6110J', abrev: 'JD 6110J', ano: 2019, ultimaRevisao: d(-72), combustivel: 145, capacidade: 220, horimetro: 4820, intervaloHoras: 250, intervaloDias: 365 },
      { id: 'maq_2', nome: 'Massey Ferguson 4275', abrev: 'MF 4275', ano: 2015, ultimaRevisao: d(-430), combustivel: 38, capacidade: 180, horimetro: 9870, intervaloHoras: 250, intervaloDias: 365 },
      { id: 'maq_3', nome: 'Pulverizador Jacto Uniport 2000', abrev: 'PU 2000', ano: 2021, ultimaRevisao: d(-45), combustivel: 92, capacidade: 150, horimetro: 2140, intervaloHoras: 200, intervaloDias: 365 },
      { id: 'maq_4', nome: 'Colheitadeira Case IH 6130', abrev: 'CH 6130', ano: 2018, ultimaRevisao: d(-140), combustivel: 300, capacidade: 400, horimetro: 3650, intervaloHoras: 300, intervaloDias: 365 },
      { id: 'maq_5', nome: 'Toyota Hilux', abrev: 'HILUX', ano: 2022, ultimaRevisao: d(-68), combustivel: 45, capacidade: 80, horimetro: 64200, intervaloHoras: 500, intervaloDias: 365 }
    ];

    base.abastecimentos = [
      { id: 'ab_1', maquinaId: 'maq_1', data: d(-12), litros: 120, precoLitro: 6.39, horimetro: 4820 },
      { id: 'ab_2', maquinaId: 'maq_1', data: d(-28), litros: 80, precoLitro: 6.29, horimetro: 4775 },
      { id: 'ab_3', maquinaId: 'maq_2', data: d(-5), litros: 60, precoLitro: 6.19, horimetro: 9870 },
      { id: 'ab_4', maquinaId: 'maq_3', data: d(-9), litros: 100, precoLitro: 6.49, horimetro: 2140 },
      { id: 'ab_5', maquinaId: 'maq_4', data: d(-15), litros: 150, precoLitro: 6.29, horimetro: 3650 },
      { id: 'ab_6', maquinaId: 'maq_5', data: d(-6), litros: 45, precoLitro: 6.39, horimetro: 64200 },
      { id: 'ab_7', maquinaId: 'maq_1', data: d(-42), litros: 100, precoLitro: 6.19, horimetro: 4700 }
    ];

    base.manutencoes = [
      {
        id: 'man_demo_1', maquinaId: 'maq_1', tipo: 'preventiva', status: 'concluida',
        descricao: 'Revisão preventiva — óleo, filtros e correias', abertura: d(-74), conclusao: d(-72),
        horimetro: 4570, horimetroConclusao: 4575, custoPecas: 1280, custoMaoObra: 650,
        responsavel: 'Oficina Rural', notaFiscal: 'NF 12990', observacao: 'Próxima revisão aos 4.825 h.'
      },
      {
        id: 'man_demo_2', maquinaId: 'maq_2', tipo: 'corretiva', status: 'concluida',
        descricao: 'Troca da bomba d’água', abertura: d(-32), conclusao: d(-29),
        horimetro: 9820, horimetroConclusao: 9835, custoPecas: 2140, custoMaoObra: 980,
        responsavel: 'Mecânica São João', notaFiscal: 'NF 13120', observacao: 'A máquina ficou 3 dias parada.'
      },
      {
        id: 'man_demo_3', maquinaId: 'maq_3', tipo: 'preventiva', status: 'concluida',
        descricao: 'Revisão do pulverizador e calibragem', abertura: d(-47), conclusao: d(-45),
        horimetro: 2090, horimetroConclusao: 2095, custoPecas: 740, custoMaoObra: 420,
        responsavel: 'Jacto Assistência', notaFiscal: 'NF 13055', observacao: ''
      },
      {
        id: 'man_demo_4', maquinaId: 'maq_4', tipo: 'corretiva', status: 'aberta',
        descricao: 'Vazamento no sistema hidráulico', abertura: d(-6), conclusao: '',
        horimetro: 3640, horimetroConclusao: 0, custoPecas: 890, custoMaoObra: 0,
        responsavel: 'Equipe da fazenda', notaFiscal: '', observacao: 'Aguardando chegada da peça.'
      }
    ];

    base.despesas = [
      { id: 'des_1', data: d(-10), categoria: 'Pessoal', descricao: 'Folha de pagamento — equipe', valor: 8400, centro: 'Geral' },
      { id: 'des_2', data: d(-15), categoria: 'Estrutura', descricao: 'Energia elétrica da sede', valor: 1870, centro: 'Geral' },
      { id: 'des_3', data: d(-32), categoria: 'Manutenção', descricao: 'Manutenção de cercas', valor: 2350, centro: 'Geral' },
      { id: 'des_4', data: d(-8), categoria: 'Outros', descricao: 'Frete de grãos', valor: 3100, centro: 'Lavoura' },
      { id: 'des_5', data: d(-50), categoria: 'Manutenção', descricao: 'Licenciamento da caminhonete', valor: 780, centro: 'Máquinas' },
      { id: 'des_6', data: d(-20), categoria: 'Pessoal', descricao: 'Diárias de safra', valor: 2200, centro: 'Lavoura' }
    ];

    base.boletos = [
      { id: 'bol_1', descricao: 'Sementes de soja', fornecedor: 'AgroSementes', valor: 18400, vencimento: d(3), status: 'pendente', observacao: 'Parcela única da safra 2026/27.' },
      { id: 'bol_2', descricao: 'Parcela do financiamento do trator', fornecedor: 'Banco Cooperativo', valor: 12750, vencimento: d(-4), status: 'pendente', observacao: 'Parcela 8/24.' },
      { id: 'bol_3', descricao: 'Fertilizante NPK', fornecedor: 'AgroInsumos', valor: 9860, vencimento: d(12), status: 'pendente', observacao: '' },
      { id: 'bol_4', descricao: 'Ração para confinamento', fornecedor: 'NutriBoi', valor: 7400, vencimento: d(-20), status: 'pago', pagoEm: d(-19), observacao: '' },
      { id: 'bol_5', descricao: 'Serviço veterinário', fornecedor: 'VetCampo', valor: 1250, vencimento: d(1), status: 'pendente', observacao: 'Vacinação do lote de novilhas.' },
      { id: 'bol_6', descricao: 'Energia rural', fornecedor: 'Cooperativa de Energia', valor: 1870, vencimento: d(8), status: 'pendente', observacao: '' }
    ];

    // Ambiente e comercialização: números sorteados uma vez, estáveis depois de salvos.
    Object.assign(base.meta, {
      carNumero: 'RS-4305102-1484.3',
      areaTotal: 319.8,
      areaProdutiva: 245,
      areaAPP: 24.1,
      areaRL: 40.6,
      areaVegetacao: 56.3,
      areaILP: 39.6,
      certificacoes: 'Soja Responsável (RTRS) em 120 ha da safra 2026/27; adesão ao programa municipal de pagamento por serviços ambientais; auditoria interna registrada em 18/11.'
    });

    base.contratos = [
      {
        id: 'con_demo_1',
        tipo: 'Venda',
        produto: 'Soja',
        quantidade: 8700,
        unidade: 'sc',
        preco: 130.87,
        parte: 'Cooperativa Santa Cruz',
        status: 'Aberto',
        safra: '2026/27',
        observacao: 'Entrega programada após a colheita; preço fixado na assinatura.',
        dataContrato: d(-41),
        dataEntrega: d(24)
      },
      {
        id: 'con_demo_2',
        tipo: 'Venda',
        produto: 'Milho',
        quantidade: 5500,
        unidade: 'sc',
        preco: 66.61,
        parte: 'Grãos Sul Comércio',
        status: 'Aberto',
        safra: '2026/27',
        observacao: 'Milho do Talhão 02, com entrega em janeiro.',
        dataContrato: d(-27),
        dataEntrega: d(52)
      },
      {
        id: 'con_demo_3',
        tipo: 'Compra',
        produto: 'Fertilizante NPK 32%',
        quantidade: 44,
        unidade: 't',
        preco: 3381,
        parte: 'AgroInsumos',
        status: 'Aberto',
        safra: '2026/27',
        observacao: 'Compra confirmada, aguardando liberação do fornecedor.',
        dataContrato: d(-11),
        dataEntrega: d(6)
      },
      {
        id: 'con_demo_4',
        tipo: 'Venda',
        produto: 'Boi gordo',
        quantidade: 49,
        unidade: 'cabeça',
        preco: 10089,
        parte: 'Frigorífico Vale Verde',
        status: 'Aberto',
        safra: '2026/27',
        observacao: 'Lote Nelore do confinamento, peso médio conferido.',
        dataContrato: d(-19),
        dataEntrega: d(14)
      },
      {
        id: 'con_demo_5',
        tipo: 'Venda',
        produto: 'Trigo',
        quantidade: 3000,
        unidade: 'sc',
        preco: 67.17,
        parte: 'Moinho Central',
        status: 'Entregue',
        safra: '2025/26',
        observacao: 'Contrato encerrado, nota e recebimento conferidos.',
        dataContrato: d(-104),
        dataEntrega: d(-22),
        recebidoEm: d(-20),
        valorRecebido: 201510,
        notaFiscal: 'NF 1187'
      },
      {
        id: 'con_demo_6',
        tipo: 'Compra',
        produto: 'Sementes de soja',
        quantidade: 270,
        unidade: 'sc',
        preco: 204.98,
        parte: 'AgroSementes',
        status: 'Entregue',
        safra: '2026/27',
        observacao: 'Sementes recebidas e armazenadas no galpão.',
        dataContrato: d(-58),
        dataEntrega: d(-44),
        recebidoEm: d(-42),
        valorRecebido: 55344.6,
        notaFiscal: 'NF 1102'
      },
      {
        id: 'con_demo_7',
        tipo: 'Venda',
        produto: 'Soja',
        quantidade: 1300,
        unidade: 'sc',
        preco: 131.98,
        parte: 'Exportadora Horizonte',
        status: 'Cancelado',
        safra: '2026/27',
        observacao: 'Cancelado pelo comprador após revisão de logística.',
        dataContrato: d(-33),
        dataEntrega: d(65)
      }
    ];

    base.checklists = [
      {
        id: 'chk_demo_1',
        titulo: 'Sanidade do rebanho',
        categoria: 'Sanidade',
        responsavel: 'Marcos · veterinário',
        data: d(-3),
        itens: [
          { texto: 'Revisar o calendário sanitário com o médico-veterinário', feito: true },
          { texto: 'Vacinar bezerras de 3 a 8 meses contra brucelose', feito: true },
          { texto: 'Verificar vacina antirrábica nas áreas de risco', feito: true },
          { texto: 'Aplicar clostridioses, com reforço 30 dias após a 1ª dose', feito: true },
          { texto: 'Programar verminose no início da seca, pico da seca e início das águas', feito: true },
          { texto: 'Conferir carência dos animais antes de separar a carga para abate', feito: true },
          { texto: 'Registrar produto, dose, lote, data e responsável de cada aplicação', feito: false }
        ],
        observacao: 'Revisar os itens pendentes na próxima reunião da equipe.'
      },
      {
        id: 'chk_demo_2',
        titulo: 'Regularidade ambiental',
        categoria: 'Ambiental',
        responsavel: 'Ana Paula',
        data: d(-9),
        itens: [
          { texto: 'CAR cadastrado e com os dados atualizados', feito: true },
          { texto: 'APPs isoladas e protegidas contra a entrada de animais', feito: true },
          { texto: 'Reserva Legal registrada e conferida em campo', feito: false },
          { texto: 'Área de vegetação nativa conferida', feito: true },
          { texto: 'Práticas de conservação do solo adotadas', feito: true },
          { texto: 'Notas de insumos arquivadas para fiscalização', feito: true }
        ],
        observacao: 'Revisar os itens pendentes na próxima reunião da equipe.'
      },
      {
        id: 'chk_demo_3',
        titulo: 'Máquinas e manutenção',
        categoria: 'Máquinas',
        responsavel: 'João Pereira',
        data: d(-1),
        itens: [
          { texto: 'Conferir horímetro e registrar as revisões devidas', feito: true },
          { texto: 'Verificar combustível, óleo e filtros antes da operação', feito: true },
          { texto: 'Registrar abastecimentos com data, litros e preço por litro', feito: false },
          { texto: 'Conferir pneus, correias e sistema de frenagem', feito: true },
          { texto: 'Separar as peças de reposição necessárias para a safra', feito: false }
        ],
        observacao: 'Revisar os itens pendentes na próxima reunião da equipe.'
      },
      {
        id: 'chk_demo_4',
        titulo: 'Recebimento de insumos',
        categoria: 'Insumos',
        responsavel: 'Ana Paula',
        data: d(-14),
        itens: [
          { texto: 'Conferir NF-e com o pedido: produto, quantidade, unidade e valor', feito: true },
          { texto: 'Verificar validade e estado físico dos produtos recebidos', feito: true },
          { texto: 'Checar lote e marca recebidos', feito: true },
          { texto: 'Registrar a entrada no estoque com fornecedor e nota fiscal', feito: true },
          { texto: 'Guardar sementes em local seco e defensivos em local trancado e ventilado', feito: true },
          { texto: 'Ordenar o uso dos produtos por validade (PEPS)', feito: true }
        ],
        observacao: 'Rotina conferida na última entrega.'
      },
      {
        id: 'chk_demo_5',
        titulo: 'Fechamento mensal',
        categoria: 'Financeiro',
        responsavel: 'João Pereira',
        data: d(-6),
        itens: [
          { texto: 'Lançar todas as despesas do mês', feito: false },
          { texto: 'Conferir boletos pagos e em aberto', feito: true },
          { texto: 'Registrar as notas fiscais recebidas', feito: true },
          { texto: 'Comparar o fluxo de caixa previsto com o realizado', feito: false },
          { texto: 'Separar as despesas da fazenda das despesas pessoais', feito: true }
        ],
        observacao: 'Revisar os itens pendentes na próxima reunião da equipe.'
      }
    ];

    base.lancamentos = [
      {
        id: 'lan_demo_1', data: d(5), tipo: 'entrada', descricao: 'Aluguel de pasto',
        categoria: 'Serviços', valor: 3200, recorrencia: 'mensal', ate: d(95),
        observacao: 'Repasse mensal da área cedida.'
      },
      {
        id: 'lan_demo_2', data: d(8), tipo: 'saida', descricao: 'Energia rural',
        categoria: 'Energia', valor: 1980, recorrencia: 'mensal', ate: d(95),
        observacao: 'Estimativa da cooperativa.'
      },
      {
        id: 'lan_demo_3', data: d(11), tipo: 'saida', descricao: 'Manutenção preventiva',
        categoria: 'Outras saídas', valor: 2400, recorrencia: 'trimestral', ate: d(95),
        observacao: 'Revisão de implementos e cercas.'
      },
      {
        id: 'lan_demo_4', data: d(33), tipo: 'saida', descricao: 'ITR 2026',
        categoria: 'ITR / impostos', valor: 4300, recorrencia: 'unica', ate: '',
        observacao: 'Parcela única estimada.'
      }
    ];

    base.insumos = [
      {
        id: 'ins_demo_1', nome: 'Semente de soja Intacta', categoria: 'Sementes', unidade: 'saca',
        quantidade: 42, quantidadeMinima: 20, precoUnitario: 248, validade: d(210),
        fornecedor: 'Cooperativa Central', local: 'Galpão A', observacao: 'Lote 2026/01', atualizadoEm: d(-2)
      },
      {
        id: 'ins_demo_2', nome: 'Fertilizante NPK 20-10-10', categoria: 'Fertilizantes', unidade: 'kg',
        quantidade: 850, quantidadeMinima: 1000, precoUnitario: 4.8, validade: d(400),
        fornecedor: 'AgroInsumos', local: 'Galpão B', observacao: 'Repor antes da próxima adubação.', atualizadoEm: d(-5)
      },
      {
        id: 'ins_demo_3', nome: 'Herbicida glifosato', categoria: 'Agrotóxicos', unidade: 'L',
        quantidade: 18, quantidadeMinima: 25, precoUnitario: 42, validade: d(12),
        fornecedor: 'AgroInsumos', local: 'Depósito de químicos', observacao: 'Usar primeiro os frascos mais antigos.', atualizadoEm: d(-3)
      },
      {
        id: 'ins_demo_4', nome: 'Ração proteinada 14%', categoria: 'Ração', unidade: 'kg',
        quantidade: 1200, quantidadeMinima: 800, precoUnitario: 2.35, validade: d(45),
        fornecedor: 'Fazenda vizinha', local: 'Silo do rebanho', observacao: 'Conferir umidade antes de usar.', atualizadoEm: d(-4)
      },
      {
        id: 'ins_demo_5', nome: 'Diesel S10', categoria: 'Combustível', unidade: 'L',
        quantidade: 320, quantidadeMinima: 200, precoUnitario: 4.1, validade: '',
        fornecedor: 'Posto Rural', local: 'Tanque da fazenda', observacao: 'Abastecimento da frota.', atualizadoEm: d(-1)
      }
    ];

    base.movimentosInsumos = [
      { id: 'mov_demo_1', insumoId: 'ins_demo_1', tipo: 'entrada', quantidade: 60, data: d(-12), notaFiscal: 'NF 12883', origem: 'Cooperativa Central', destino: '', observacao: 'Compra da safra', precoUnitario: 242, atualizadoEm: d(-12) },
      { id: 'mov_demo_2', insumoId: 'ins_demo_1', tipo: 'saida', quantidade: 18, data: d(-2), notaFiscal: '', origem: '', destino: 'Talhão 1', observacao: 'Plantio de soja', precoUnitario: 248, atualizadoEm: d(-2) },
      { id: 'mov_demo_3', insumoId: 'ins_demo_2', tipo: 'entrada', quantidade: 1000, data: d(-20), notaFiscal: 'NF 12710', origem: 'AgroInsumos', destino: '', observacao: 'Adubação de base', precoUnitario: 4.8, atualizadoEm: d(-20) },
      { id: 'mov_demo_4', insumoId: 'ins_demo_2', tipo: 'saida', quantidade: 150, data: d(-5), notaFiscal: '', origem: '', destino: 'Talhão 2', observacao: 'Aplicação no milho', precoUnitario: 4.8, atualizadoEm: d(-5) },
      { id: 'mov_demo_5', insumoId: 'ins_demo_3', tipo: 'saida', quantidade: 7, data: d(-3), notaFiscal: '', origem: '', destino: 'Talhão 1', observacao: 'Controle de plantas daninhas', precoUnitario: 42, atualizadoEm: d(-3) },
      { id: 'mov_demo_6', insumoId: 'ins_demo_4', tipo: 'entrada', quantidade: 1500, data: d(-9), notaFiscal: 'NF 13012', origem: 'Fazenda vizinha', destino: '', observacao: 'Compra para o rebanho', precoUnitario: 2.35, atualizadoEm: d(-9) },
      { id: 'mov_demo_7', insumoId: 'ins_demo_4', tipo: 'saida', quantidade: 300, data: d(-4), notaFiscal: '', origem: '', destino: 'Lote bovinos 1', observacao: 'Consumo semanal', precoUnitario: 2.35, atualizadoEm: d(-4) }
    ];

    return base;
  }

  return {
    KEY,
    CATEGORIAS_DESPESA,
    CATEGORIAS_CAIXA,
    CATEGORIAS_COR,
    CULTURAS,
    CATEGORIAS_BOVINO,
    CATEGORIAS_OVINO,
    CATEGORIAS_INSUMO,
    UNIDADES_INSUMO,
    RECORRENCIAS,
    load, save, get, setMeta, find, upsert, remove, ajustarCombustivel, clearAll, restoreDemo,
    calcInsumo, estoqueResumo, movimentarInsumo,
    hydrate, setServerMode, isServerMode,
    calcTalhao, calcSafra, calcLote, calcMaquina, calcManutencao, manutencaoResumo,
    sincronizarManutencaoMaquina,
    despesasDetalhadas, despesasPorCategoria, statusBoleto,
    resumo, alertas, proximosBoletos, culturasResumo, safrasResumo,
    fluxoCaixa, expandirLancamento,
    exportar, importar
  };
})();
