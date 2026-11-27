/* ============================================================
   Integrações — clima e cotações ao vivo no painel
   ============================================================ */
'use strict';

Views.integracoes = (() => {
  let climaCache = null;
  let climaAt = 0;
  let mercadoCache = null;
  let mercadoAt = 0;
  const CLIMA_TTL = 10 * 60 * 1000;
  const MERCADO_TTL = 15 * 60 * 1000;

  function climaInfo(code) {
    const c = Number(code);
    if (c === 0) return { label: 'Céu limpo', icon: 'sun' };
    if (c === 1) return { label: 'Poucas nuvens', icon: 'cloud-sun' };
    if (c === 2) return { label: 'Parcialmente nublado', icon: 'cloud-sun' };
    if (c === 3) return { label: 'Nublado', icon: 'cloud' };
    if (c === 45 || c === 48) return { label: 'Neblina', icon: 'fog' };
    if (c >= 51 && c <= 57) return { label: 'Garoa', icon: 'rain' };
    if (c >= 61 && c <= 67) return { label: 'Chuva', icon: 'rain' };
    if (c >= 71 && c <= 77) return { label: 'Neve', icon: 'snow' };
    if (c >= 80 && c <= 82) return { label: 'Pancadas de chuva', icon: 'rain' };
    if (c === 85 || c === 86) return { label: 'Neve', icon: 'snow' };
    if (c >= 95) return { label: 'Tempestade', icon: 'storm' };
    return { label: 'Tempo variável', icon: 'cloud' };
  }

  function loading(label) {
    return `
      <div class="integration-loading">
        <span class="auth-spinner"></span>
        <span>${U.esc(label)}</span>
      </div>`;
  }

  function offlineNotice() {
    return `
      <div class="alert-empty">${U.icon('wifi-off')}
        Clima e cotações precisam do servidor local. Inicie com <code>node server.js</code> e abra <strong>http://127.0.0.1:3000</strong>.
      </div>`;
  }

  function erroNotice(message, action) {
    return `
      <div class="alert-empty">${U.icon('alert')} ${U.esc(message || 'Não foi possível carregar agora.')}
        <button class="btn btn-ghost btn-sm" data-action="${action}">${U.icon('refresh')} Tentar de novo</button>
      </div>`;
  }

  // ------------------------------------------------------------------
  // Cartões (placeholders)
  // ------------------------------------------------------------------
  function climaCard() {
    return `
      <section class="card integration-card" id="climaCard">
        <div class="card-head">
          <div><h2>Clima na fazenda</h2><p id="climaSub">Previsão para os próximos dias</p></div>
          <button class="icon-btn" data-action="refresh-weather" title="Atualizar clima" aria-label="Atualizar clima">${U.icon('refresh')}</button>
        </div>
        <div class="card-body" id="climaBody">${loading('Buscando a previsão...')}</div>
      </section>`;
  }

  function mercadoCard() {
    return `
      <section class="card integration-card" id="mercadoCard">
        <div class="card-head">
          <div><h2>Cotações do dia</h2><p id="mercadoSub">Dólar e grãos convertidos por saca</p></div>
          <button class="icon-btn" data-action="refresh-market" title="Atualizar cotações" aria-label="Atualizar cotações">${U.icon('refresh')}</button>
        </div>
        <div class="card-body" id="mercadoBody">${loading('Buscando cotações...')}</div>
      </section>`;
  }

  // ------------------------------------------------------------------
  // Clima
  // ------------------------------------------------------------------
  function renderClima(data) {
    const current = data.current || {};
    const daily = Array.isArray(data.daily) ? data.daily : [];
    const hoje = daily[0] || {};
    const info = climaInfo(current.code);
    const local = data.location || {};
    const dica = dicaCampo(current, hoje);

    const forecast = daily.slice(0, 5).map((day) => {
      const ic = climaInfo(day.code);
      const date = U.parseISO(day.date);
      const dia = date ? `${U.WEEKDAYS[date.getDay()].slice(0, 3)}` : '—';
      const diaLabel = dia[0].toUpperCase() + dia.slice(1);
      return `
        <div class="forecast-day">
          <span class="forecast-name">${diaLabel}</span>
          <span class="forecast-ic" title="${U.esc(ic.label)}">${U.icon(ic.icon)}</span>
          <strong>${U.num(day.max)}°</strong>
          <span class="forecast-min">${U.num(day.min)}°</span>
          <span class="forecast-rain">${U.icon('droplet')}${U.num(day.rainChance)}%</span>
        </div>`;
    }).join('');

    return `
      <div class="weather-now">
        <div class="weather-main">
          <span class="weather-icon">${U.icon(info.icon)}</span>
          <div>
            <strong class="weather-temp">${U.num(current.temperature)}°</strong>
            <span class="weather-label">${U.esc(info.label)}</span>
            <span class="weather-range">Máx ${U.num(hoje.max)}° · Mín ${U.num(hoje.min)}°</span>
          </div>
        </div>
        <div class="weather-facts">
          <div><span>${U.icon('droplet')} Chuva hoje</span><strong>${U.num(hoje.rain, 1)} mm</strong><small>${U.num(hoje.rainChance)}% de chance</small></div>
          <div><span>${U.icon('wind')} Vento</span><strong>${U.num(current.wind)} km/h</strong><small>Umidade ${U.num(current.humidity)}%</small></div>
        </div>
      </div>
      <div class="forecast">${forecast || `<span class="text-muted">Previsão indisponível.</span>`}</div>
      <div class="weather-tip ${dica.tone}">${U.icon(dica.icon)}<span>${U.esc(dica.text)}</span></div>
      <div class="integration-foot">
        <span>${U.icon('map-pin')} ${U.esc(local.name || 'Fazenda')}${local.admin1 ? ` · ${U.esc(local.admin1)}` : ''} · ${U.esc(data.source || 'Open-Meteo')}</span>
        <span>Atualizado ${horaDe(data.fetchedAt)}</span>
      </div>`;
  }

  function dicaCampo(current, hoje) {
    const chuva = U.n(hoje.rainChance);
    const volume = U.n(hoje.rain);
    const vento = U.n(current.wind);
    const temperatura = U.n(current.temperature);
    if (chuva >= 60 || volume >= 5) {
      return { tone: 'rain', icon: 'rain', text: 'Chuva provável: evite pulverização e operações pesadas no campo hoje.' };
    }
    if (vento >= 20) {
      return { tone: 'wind', icon: 'wind', text: 'Vento forte: cuidado redobrado ao pulverizar para não deriva o produto.' };
    }
    if (temperatura >= 32) {
      return { tone: 'heat', icon: 'thermometer', text: 'Calor intenso: prefira manejo no início da manhã ou no fim da tarde.' };
    }
    return { tone: 'good', icon: 'check', text: 'Boa janela para pulverização e manejo a campo. Confira a umidade do solo.' };
  }

  function horaDe(iso) {
    const date = iso ? new Date(iso) : new Date();
    if (isNaN(date.getTime())) return '—';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')} às ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  async function carregarClima(force = false) {
    const body = document.getElementById('climaBody');
    if (!body) return;
    if (!Api.isOnline()) { body.innerHTML = offlineNotice(); return; }
    if (!force && climaCache && Date.now() - climaAt < CLIMA_TTL) {
      body.innerHTML = renderClima(climaCache);
      return;
    }
    body.innerHTML = loading('Buscando a previsão...');
    try {
      const data = await Api.weather(force);
      climaCache = data;
      climaAt = Date.now();
      const target = document.getElementById('climaBody');
      if (target) target.innerHTML = renderClima(data);
      const sub = document.getElementById('climaSub');
      if (sub) sub.textContent = `Previsão para ${(data.location && data.location.name) || 'a fazenda'}`;
    } catch (error) {
      const target = document.getElementById('climaBody');
      if (target) target.innerHTML = erroNotice(error.message, 'refresh-weather');
      if (force) C.toast(error.message || 'Não foi possível atualizar o clima.', 'error');
    }
  }

  // ------------------------------------------------------------------
  // Cotações
  // ------------------------------------------------------------------
  function variacao(valor) {
    const n = U.n(valor);
    const cls = n >= 0 ? 'up' : 'down';
    return `<span class="quote-var ${cls}">${n >= 0 ? '▲' : '▼'} ${U.num(Math.abs(n), 2)}%</span>`;
  }

  function renderMercado(data) {
    const dollar = data.dollar || {};
    const commodities = Array.isArray(data.commodities) ? data.commodities : [];
    const warnings = Array.isArray(data.warnings) ? data.warnings : [];

    return `
      <div class="quotes">
        <div class="quote quote--dollar">
          <span class="quote-label">${U.icon('banknote')} Dólar</span>
          <strong>${U.brl(dollar.bid)}</strong>
          ${variacao(dollar.pctChange)}
        </div>
        ${commodities.map((item) => `
          <div class="quote">
            <span class="quote-label">${U.icon('wheat')} ${U.esc(item.label)}</span>
            <strong>${U.brl(item.brlPerSaca)}<small>/saca</small></strong>
            ${variacao(item.changePct)}
            <span class="quote-usd">US$ ${U.num(item.usdPerBushel, 2)}/bushel</span>
          </div>`).join('')}
      </div>
      ${warnings.length ? `<div class="quote-warning">${U.icon('alert')} ${U.esc(warnings.join(' '))}</div>` : ''}
      <div class="integration-foot">
        <span>${U.icon('info')} Referência internacional; não inclui frete, impostos ou prêmio local.</span>
        <span>${U.esc(data.source || 'CBOT')} · ${horaDe(data.fetchedAt)}</span>
      </div>`;
  }

  async function carregarMercado(force = false) {
    const body = document.getElementById('mercadoBody');
    if (!body) return;
    if (!Api.isOnline()) { body.innerHTML = offlineNotice(); return; }
    if (!force && mercadoCache && Date.now() - mercadoAt < MERCADO_TTL) {
      body.innerHTML = renderMercado(mercadoCache);
      return;
    }
    body.innerHTML = loading('Buscando cotações...');
    try {
      const data = await Api.market(force);
      mercadoCache = data;
      mercadoAt = Date.now();
      const target = document.getElementById('mercadoBody');
      if (target) target.innerHTML = renderMercado(data);
    } catch (error) {
      const target = document.getElementById('mercadoBody');
      if (target) target.innerHTML = erroNotice(error.message, 'refresh-market');
      if (force) C.toast(error.message || 'Não foi possível atualizar as cotações.', 'error');
    }
  }

  function carregar(force = false) {
    carregarClima(force);
    carregarMercado(force);
  }

  /** Preenche um campo de preço com a cotação convertida para R$/saca. */
  async function preencherPreco(input, cultura) {
    if (!input) return;
    if (!Api.isOnline()) {
      C.toast('A cotação automática precisa do servidor local.', 'error');
      return;
    }
    const texto = String(cultura || '').toLowerCase();
    const chave = ['soja', 'milho', 'trigo'].find((item) => texto.includes(item));
    if (!chave) {
      C.toast('A cotação automática vale para soja, milho e trigo. Preencha o preço manualmente.', 'error');
      return;
    }
    try {
      C.toast('Buscando a cotação atual...');
      const data = await Api.market();
      const item = (data.commodities || []).find((quote) => quote.key === chave);
      if (!item || !Number.isFinite(Number(item.brlPerSaca))) {
        throw new Error(`A cotação de ${chave} está indisponível agora.`);
      }
      input.value = Number(item.brlPerSaca).toFixed(2);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      C.toast(`Preço de ${item.label}: ${U.brl(item.brlPerSaca)} por saca (referência ${item.contrato}).`);
    } catch (error) {
      C.toast(error.message || 'Não foi possível buscar a cotação.', 'error');
    }
  }

  return {
    climaCard, mercadoCard, carregarClima, carregarMercado, carregar,
    preencherPreco, climaInfo, horaDe
  };
})();
