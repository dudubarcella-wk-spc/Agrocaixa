/* ============================================================
   NFC-e / SEFAZ — consulta sem certificado e conciliação
   (certificado A1 é opcional, para consulta direta)
   ============================================================ */
'use strict';

Views.nfce = (() => {
  const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
  let config = null;
  let status = null;
  let consulta = null;
  let chaveValida = null;
  let xmlColado = '';
  let loadedConfigKey = '';

  function badge(tone, label) {
    return `<span class="sefaz-badge ${tone || ''}">${U.esc(label)}</span>`;
  }

  function offline() {
    return `
      <div class="card">
        <div class="empty">
          <div class="empty-ic">${U.icon('wifi-off')}</div>
          <h3>Consulta exige o servidor local</h3>
          <p>Inicie o AgroCaixa com <code>node server.js</code> e abra <strong>http://127.0.0.1:3000</strong> para ler XMLs de nota e abrir a consulta pública da SEFAZ.</p>
        </div>
      </div>`;
  }

  function configCard() {
    const cert = config && config.certificate;
    const dias = cert && Number.isFinite(cert.expiresInDays) ? cert.expiresInDays : null;
    return `
      <section class="card sefaz-config-card">
        <div class="card-head">
          <div>
            <h2>${U.icon('shield')} Certificado digital <small class="sefaz-optional">opcional</small></h2>
            <p>Usado apenas para consultar diretamente os Web Services da SEFAZ (modelos 55 e 65)</p>
          </div>
          ${config && config.configured
            ? badge(config.readable ? 'ok' : 'warn', config.readable ? 'Certificado ativo' : 'Certificado salvo')
            : badge('muted', 'Não usado')}
        </div>
        <div class="card-body" id="sefazConfigBody">
          ${config && config.configured ? `
            <div class="sefaz-kv">
              <div><span>UF</span><strong>${U.esc(config.uf)}</strong></div>
              <div><span>Ambiente</span><strong>${U.esc(config.environmentLabel || (config.environment === '1' ? 'Produção' : 'Homologação'))}</strong></div>
              <div><span>Autorizador</span><strong class="sefaz-endpoint">${U.esc((config.endpoint || '').replace(/^https?:\/\//, '').split('/')[0])}</strong></div>
              <div><span>Atualizado em</span><strong>${U.esc(U.fmtDate(config.updatedAt))}</strong></div>
            </div>
            ${cert ? `
              <div class="sefaz-cert">
                <div>${U.icon('key')}<div><strong>${U.esc(cert.subject || 'Certificado A1')}</strong><span>${U.esc(cert.issuer || '')}</span></div></div>
                <div class="sefaz-cert-valid ${cert.expired ? 'expired' : ''}">
                  ${U.icon(cert.expired ? 'alert' : 'calendar')}
                  ${cert.expired ? 'Vencido' : dias !== null ? `Vence em ${dias} ${U.plural(dias, 'dia', 'dias')}` : 'Validade não informada'}
                  <small>${U.esc(cert.validTo || '')}</small>
                </div>
              </div>` : ''}
            <div class="sefaz-actions">
              <button class="btn btn-soft btn-sm" id="sefazTestBtn">${U.icon('refresh')} Testar conexão</button>
              <button class="btn btn-ghost btn-sm" id="sefazEditCertBtn">${U.icon('pencil')} Trocar certificado</button>
              <button class="btn btn-ghost btn-sm danger-text" id="sefazRemoveCertBtn">${U.icon('trash')} Remover</button>
            </div>
          ` : `
            <div class="alert-empty">${U.icon('info')}
              Você <strong>não precisa de certificado</strong> para consultar: importe o XML da nota ou use a consulta pública da SEFAZ.
              O certificado só é necessário para a consulta direta aos Web Services.
            </div>
            <div class="sefaz-actions">
              <button class="btn btn-soft btn-sm" id="sefazEditCertBtn">${U.icon('plus')} Configurar certificado (opcional)</button>
            </div>
          `}
          ${status ? `
            <div class="sefaz-status ${status.operando ? 'ok' : 'warn'}">
              ${U.icon(status.operando ? 'check' : 'alert')}
              <div>
                <strong>${U.esc(status.motivo || 'Sem retorno do autorizador')}</strong>
                <span>Código ${U.esc(status.codigo || '—')} · ${U.esc(status.ambiente || '')} · ${U.esc(U.fmtDate(status.consultadoAt || status.consultadoEm))}</span>
              </div>
            </div>` : ''}
        </div>
      </section>`;
  }

  function consultaCard() {
    return `
      <section class="card sefaz-consulta-card">
        <div class="card-head">
          <div><h2>${U.icon('search')} Consultar NFC-e</h2><p>Sem certificado: abra a consulta pública ou leia o XML da nota aqui</p></div>
        </div>
        <div class="card-body">
          <div class="form-grid">
            <div class="field full">
              <label for="sefazChave">Chave de acesso</label>
              <input id="sefazChave" type="text" inputmode="numeric" autocomplete="off" maxlength="44" placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000" value="${U.esc(consulta ? (consulta.nota?.chave || consulta.chave || '') : '')}">
              <span class="hint" id="sefazChaveHint">A chave fica no DANFE da NFC-e. Com ela, abrimos a consulta pública do estado.</span>
            </div>
            <div class="field full">
              <label for="sefazXmlText">Ou cole o XML / texto do cupom</label>
              <textarea id="sefazXmlText" rows="3" placeholder="Cole aqui o conteúdo do arquivo XML da NFC-e (ou o texto do DANFE)">${U.esc(xmlColado)}</textarea>
              <span class="hint">Se houver XML, os dados são lidos na hora, sem precisar de certificado.</span>
            </div>
          </div>
          <div class="sefaz-actions">
            <button class="btn btn-primary" id="sefazConsultarBtn">${U.icon('search')} Consultar</button>
            <label class="btn btn-soft btn-sm file-btn" for="sefazXmlFile">${U.icon('upload')} Importar XML</label>
            <input id="sefazXmlFile" type="file" accept=".xml,.txt,text/xml,application/xml" hidden>
            <span class="text-muted" id="sefazXmlName"></span>
          </div>
          <div id="sefazResultado">${resultadoHtml()}</div>
        </div>
      </section>`;
  }

  function portalHtml() {
    const portal = consulta.portal || {};
    const chave = consulta.chave || '';
    return `
      <div class="sefaz-portal">
        <h3>${U.icon('external')} Consulte na SEFAZ ${portal.uf ? `de ${U.esc(portal.uf)}` : ''}</h3>
        <p>A consulta pública oficial identifica a UF pelos dois primeiros dígitos da chave. Ela pode pedir um código de imagem (captcha).</p>
        <div class="sefaz-portal-chave"><span>Chave de acesso</span><strong>${U.esc(chave)}</strong></div>
        <div class="sefaz-actions">
          ${portal.url ? `<button class="btn btn-primary btn-sm" data-portal-url="${U.esc(portal.url)}">${U.icon('external')} Abrir consulta pública</button>
          <button class="btn btn-soft btn-sm" data-copiar-chave="${U.esc(chave)}">${U.icon('copy')} Copiar chave</button>` : ''}
        </div>
        <p class="mini-note">${U.icon('info')} Se você tiver o XML ou o texto do cupom, cole acima para ver emitente, itens e valores aqui mesmo — também sem certificado.</p>
        ${consulta.aviso ? `<div class="sefaz-motivo">${U.icon('info')} ${U.esc(consulta.aviso)}</div>` : ''}
      </div>`;
  }

  function resultadoHtml() {
    if (!consulta) return '';
    if (!consulta.nota) return portalHtml();
    const nota = consulta.nota;
    const sugestoes = Array.isArray(consulta.sugestoes) ? consulta.sugestoes : [];
    const itens = Array.isArray(nota.itens) ? nota.itens : [];
    const sit = nota.situacao || {};
    const origem = consulta.origem === 'xml' ? 'Lido do XML (sem confirmação online)' : 'Consultado na SEFAZ';
    return `
      <div class="sefaz-result">
        <div class="sefaz-origem ${consulta.origem === 'xml' ? 'local' : ''}">
          ${U.icon(consulta.verificadoOnline ? 'shield' : 'file')}
          <span>${origem}</span>
          ${consulta.portal?.url ? `<button class="btn-link" data-portal-url="${U.esc(consulta.portal.url)}">Conferir na SEFAZ ${U.icon('external')}</button>` : ''}
        </div>
        ${consulta.aviso ? `<div class="sefaz-motivo">${U.icon('alert')} ${U.esc(consulta.aviso)}</div>` : ''}
        <div class="sefaz-result-head">
          <div>
            <span class="text-muted">NFC-e / NF-e nº ${U.esc(nota.numero || '—')} · Série ${U.esc(nota.serie || '—')}</span>
            <h3>${U.esc(nota.emitente?.nome || 'Emitente não informado')}</h3>
            <span class="text-muted">CNPJ ${U.esc(nota.emitente?.cnpj || '—')} · ${U.esc(nota.emitente?.municipio || '')}/${U.esc(nota.emitente?.uf || '')}</span>
          </div>
          ${badge(sit.autorizada ? 'ok' : sit.codigo ? 'warn' : 'muted', `${sit.codigo || ''} ${sit.label || ''}`.trim() || 'Sem situação')}
        </div>
        <div class="sefaz-kv">
          <div><span>Emissão</span><strong>${U.esc(U.fmtDate(nota.dataEmissao))}</strong></div>
          <div><span>Valor total</span><strong>${U.brl(nota.valores?.total)}</strong></div>
          <div><span>ICMS</span><strong>${U.brl(nota.valores?.icms)}</strong></div>
          <div><span>CFOP / CSOSN</span><strong>${U.esc(nota.cfop || '—')} / ${U.esc(nota.csosn || '—')}</strong></div>
          <div><span>Protocolo</span><strong>${U.esc(nota.protocolo || '—')}</strong></div>
          <div><span>Modelo</span><strong>${U.esc(nota.modelo || '—')}</strong></div>
        </div>
        <div class="sefaz-motivo">${U.icon('info')} ${U.esc(sit.motivo || '')}</div>
        ${itens.length ? `
          <details class="sefaz-details">
            <summary>${U.icon('box')} ${itens.length} ${U.plural(itens.length, 'item', 'itens')} da nota</summary>
            <div class="table-wrap sefaz-items">
              <table><thead><tr><th>Item</th><th>Descrição</th><th>CFOP</th><th>Qtd.</th><th>Valor</th></tr></thead>
              <tbody>${itens.map((item) => `
                <tr><td>${U.esc(item.numero)}</td><td>${U.esc(item.descricao)}</td><td>${U.esc(item.cfop)}</td><td>${U.num(item.quantidade, 2)}</td><td>${U.brl(item.valorTotal)}</td></tr>`).join('')}
              </tbody></table>
            </div>
          </details>` : ''}
        ${nota.eventos?.length ? `
          <details class="sefaz-details">
            <summary>${U.icon('clock')} Eventos registrados</summary>
            <div class="sefaz-events">${nota.eventos.map((evento) => `
              <div><strong>${U.esc(evento.descricao || evento.tipo)}</strong><span>${U.esc(U.fmtDate(evento.data))} · ${U.esc(evento.protocolo || '')}</span></div>`).join('')}</div>
          </details>` : ''}
        <div class="sefaz-reconcile">
          <h4>${U.icon('scale')} Conciliação com despesas</h4>
          ${sugestoes.length ? `
            <div class="sefaz-matches">
              ${sugestoes.map((item) => `
                <label class="sefaz-match">
                  <input type="radio" name="sefazDespesa" value="${U.esc(item.id)}">
                  <span><strong>${U.esc(item.descricao)}</strong><small>${U.esc(U.fmtDate(item.data))} · ${U.esc(item.categoria)}</small></span>
                  <b>${U.brl(item.valor)}</b>
                </label>`).join('')}
            </div>` : `
            <p class="text-muted">Nenhuma despesa parecida encontrada. Você pode criar uma a partir desta nota.</p>`}
          <div class="sefaz-actions">
            <button class="btn btn-primary btn-sm" id="sefazReconciliarBtn">${U.icon('check')} Conciliar selecionada</button>
            <button class="btn btn-soft btn-sm" id="sefazCriarDespesaBtn">${U.icon('plus')} Criar despesa da nota</button>
            <button class="btn btn-ghost btn-sm" id="sefazSalvarNotaBtn">Salvar sem despesa</button>
          </div>
        </div>
      </div>`;
  }

  function notasCard() {
    const notas = (Store.get().notas || []).slice().sort((a, b) => String(b.dataEmissao || '').localeCompare(String(a.dataEmissao || '')));
    return `
      <section class="card">
        <div class="card-head">
          <div><h2>${U.icon('database')} Notas conciliadas</h2><p>${notas.length} ${U.plural(notas.length, 'nota salva', 'notas salvas')} no AgroCaixa</p></div>
        </div>
        <div class="card-body">
          ${notas.length ? `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Nota</th><th>Emitente</th><th>Emissão</th><th>Valor</th><th>Situação</th><th>Despesa</th><th></th></tr></thead>
                <tbody>${notas.map((nota) => {
                  const despesa = nota.despesaId ? Store.find('despesas', nota.despesaId) : null;
                  return `<tr>
                    <td><strong>${U.esc(nota.numero || '—')}</strong><small class="table-sub">${U.esc(nota.chave)}</small></td>
                    <td>${U.esc(nota.emitente || '—')}</td>
                    <td>${U.esc(U.fmtDate(nota.dataEmissao))}</td>
                    <td>${U.brl(nota.valor)}</td>
                    <td>${badge(nota.codigoSituacao === '100' ? 'ok' : 'warn', nota.situacao || '—')}</td>
                    <td>${despesa ? U.esc(despesa.descricao) : '<span class="text-muted">Não vinculada</span>'}</td>
                    <td><button class="mini-btn danger" data-action="nfce-excluir-nota" data-id="${U.esc(nota.id)}" title="Remover nota">${U.icon('trash')}</button></td>
                  </tr>`;
                }).join('')}</tbody>
              </table>
            </div>` : `
            <div class="empty empty-sm">
              <div class="empty-ic">${U.icon('receipt')}</div>
              <h3>Nenhuma nota conciliada</h3>
              <p>Consulte uma NFC-e acima e vincule a uma despesa para acompanhar aqui.</p>
            </div>`}
        </div>
      </section>`;
  }

  function view() {
    if (!Api.isOnline()) return offline();
    return `
      <div class="page-head">
        <div>
          <h1>NFC-e e SEFAZ</h1>
          <p>Consulte notas sem certificado — importe o XML ou abra a consulta pública da SEFAZ — e cruze os dados com as despesas da fazenda.</p>
        </div>
      </div>
      ${consultaCard()}
      ${configCard()}
      ${notasCard()}
      <div class="mini-note">
        ${U.icon('info')} Com a chave, o app abre a consulta pública oficial do estado (sem certificado). Com o XML, lê emitente,
        itens e valores na hora. Se você tiver um certificado A1, pode configurá-lo para consultar diretamente os Web Services da SEFAZ
        (TLS mútuo, sem assinatura XML). O certificado e a senha ficam apenas no servidor local, em arquivos com permissão restrita.
      </div>`;
  }

  async function loadConfig() {
    if (!Api.isOnline()) return;
    try {
      config = await Api.sefazConfig();
      const key = JSON.stringify(config);
      if (key !== loadedConfigKey && /#\/nfce/.test(location.hash)) {
        loadedConfigKey = key;
        App.render();
      }
    } catch (error) {
      console.warn(error);
    }
  }

  function openConfigModal() {
    const atual = config || {};
    const body = `
      <div class="form-note">
        Use um certificado digital A1 de pessoa jurídica (<strong>.pfx</strong> ou <strong>.p12</strong>) com a senha de instalação.
        Ele fica salvo apenas neste computador.
      </div>
      <div class="form-grid">
        ${C.field({ label: 'UF do certificado', name: 'uf', type: 'select', value: atual.uf || 'SC', options: UFS, full: true, required: true })}
        ${C.field({ label: 'Ambiente', name: 'environment', type: 'select', value: atual.environment || '2', options: [
          { value: '2', label: 'Homologação (testes)' },
          { value: '1', label: 'Produção (notas reais)' }
        ], full: true })}
        <div class="field full">
          <label for="sefazCertFile">Arquivo do certificado <span class="req">*</span></label>
          <input type="file" id="sefazCertFile" accept=".pfx,.p12,application/x-pkcs12">
          <span class="hint">Necessário apenas quando quiser trocar o certificado atual.</span>
        </div>
        ${C.field({ label: 'Senha do certificado', name: 'password', type: 'password', required: true, placeholder: 'Senha do .pfx', full: true, autocomplete: 'off' })}
        ${C.formNote('A consulta de situação e o status do serviço não exigem assinatura XML. A emissão de notas não faz parte desta integração.')}
      </div>`;

    C.openModal({
      title: 'Certificado da SEFAZ',
      subtitle: 'Conexão direta com o Web Service da sua UF',
      body,
      submitLabel: 'Salvar certificado',
      onSubmit: async (values, form) => {
        const file = form.querySelector('#sefazCertFile')?.files?.[0];
        if (!file && atual.configured) {
          throw new Error('Selecione o arquivo .pfx para trocar o certificado.');
        }
        if (!file) throw new Error('Selecione o arquivo .pfx do certificado.');
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
          reader.onerror = () => reject(new Error('Não foi possível ler o arquivo do certificado.'));
          reader.readAsDataURL(file);
        });
        const saved = await Api.saveSefazConfig({
          uf: values.uf,
          environment: values.environment,
          certificateBase64: base64,
          password: values.password
        });
        config = saved;
        loadedConfigKey = JSON.stringify(saved);
        status = null;
        consulta = null;
        C.toast('Certificado configurado. As consultas passam a ser confirmadas diretamente na SEFAZ.');
        App.render();
      }
    });
  }

  async function testarStatus() {
    try {
      C.toast('Consultando o autorizador...');
      status = await Api.sefazStatus();
      App.render();
      C.toast(status.operando ? 'Autorizador operando normalmente.' : `SEFAZ: ${status.motivo || status.codigo}`, status.operando ? 'success' : 'error');
    } catch (error) {
      C.toast(error.message || 'Não foi possível consultar o status.', 'error');
    }
  }

  function removerCertificado() {
    C.confirm({
      title: 'Remover certificado',
      message: 'Remover o certificado digital salvo neste computador?',
      note: 'As notas já conciliadas permanecem salvas e a consulta continua funcionando pela página pública da SEFAZ ou pelo XML.',
      confirmLabel: 'Remover certificado',
      onConfirm: async () => {
        try {
          await Api.removeSefazConfig();
          config = null;
          loadedConfigKey = '';
          status = null;
          App.render();
          C.toast('Certificado removido.');
        } catch (error) {
          C.toast(error.message || 'Não foi possível remover o certificado.', 'error');
        }
      }
    });
  }

  async function validarChave() {
    const input = document.getElementById('sefazChave');
    const hint = document.getElementById('sefazChaveHint');
    if (!input || !hint) return;
    const digits = input.value.replace(/\D/g, '');
    chaveValida = null;
    if (digits.length !== 44) {
      hint.textContent = `${digits.length}/44 dígitos`;
      hint.className = 'hint';
      return;
    }
    try {
      const resultado = await Api.validarChave(digits);
      chaveValida = resultado.valida;
      hint.textContent = resultado.valida ? 'Chave válida · pronta para consultar.' : resultado.motivo;
      hint.className = `hint ${resultado.valida ? 'key-ok' : 'key-bad'}`;
    } catch (error) {
      hint.textContent = 'Não foi possível validar a chave agora.';
      hint.className = 'hint key-bad';
    }
  }

  async function consultar() {
    const input = document.getElementById('sefazChave');
    const file = document.getElementById('sefazXmlFile')?.files?.[0];
    const colado = document.getElementById('sefazXmlText');
    const chave = input ? input.value.replace(/\s/g, '') : '';
    let xml = colado ? colado.value.trim() : '';
    if (file) {
      const reader = new FileReader();
      const conteudo = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Não foi possível ler o XML da nota.'));
        reader.readAsText(file);
      });
      xml = [xml, conteudo].filter(Boolean).join('\n');
    }
    xmlColado = xml;
    if (!chave && !xml) {
      C.toast('Informe a chave de acesso ou cole/importe o XML da nota.', 'error');
      return;
    }
    const button = document.getElementById('sefazConsultarBtn');
    if (button) { button.disabled = true; button.innerHTML = `${U.icon('refresh')} Consultando...`; }
    try {
      const data = await Api.sefazConsulta({ chave, xml });
      consulta = data;
      const holder = document.getElementById('sefazResultado');
      if (holder) holder.innerHTML = resultadoHtml();
      if (!data.nota) C.toast('Consulta pública pronta. Abra o site da SEFAZ para ver a nota.');
      else if (data.origem === 'xml') C.toast('Dados da nota lidos do XML.');
      else if (data.nota.situacao?.autorizada) C.toast('Nota autorizada na SEFAZ.');
      else C.toast('Consulta concluída.');
      bindResultados();
      holder?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      C.toast(error.message || 'Não foi possível consultar a nota.', 'error');
    } finally {
      if (button) { button.disabled = false; button.innerHTML = `${U.icon('search')} Consultar`; }
    }
  }

  function bindResultados() {
    document.querySelectorAll('[data-portal-url]').forEach((button) => {
      button.addEventListener('click', () => window.open(button.dataset.portalUrl, '_blank', 'noopener,noreferrer'));
    });
    document.querySelectorAll('[data-copiar-chave]').forEach((button) => {
      button.addEventListener('click', async () => {
        const chave = button.dataset.copiarChave || '';
        try {
          await navigator.clipboard.writeText(chave);
          C.toast('Chave copiada.');
        } catch {
          C.toast(chave, 'error');
        }
      });
    });
  }

  function despesaSelecionada() {
    const marcada = document.querySelector('input[name="sefazDespesa"]:checked');
    return marcada ? marcada.value : '';
  }

  async function conciliar(despesaId, observacao = '') {
    if (!consulta) return;
    try {
      const resposta = await Api.reconciliarNfce({ nota: consulta.nota, despesaId, observacao });
      Store.upsert('notas', resposta.nota);
      if (despesaId) {
        const despesa = Store.find('despesas', despesaId);
        if (despesa) {
          despesa.nfceChave = consulta.nota.chave;
          Store.save();
        }
      }
      C.toast(despesaId ? 'Nota conciliada com a despesa.' : 'Nota salva no AgroCaixa.');
      App.render();
    } catch (error) {
      C.toast(error.message || 'Não foi possível conciliar a nota.', 'error');
    }
  }

  function criarDespesaDaNota() {
    if (!consulta) return;
    const nota = consulta.nota;
    const descricao = `NFC-e ${nota.numero || ''} · ${nota.emitente?.nome || 'Nota fiscal'}`.trim();
    const categorias = Store.CATEGORIAS_DESPESA || ['Outros'];
    C.openModal({
      title: 'Criar despesa da nota',
      subtitle: 'Os dados foram lidos da nota fiscal',
      body: `<div class="form-grid">
        ${C.field({ label: 'Data', name: 'data', type: 'date', value: String(nota.dataEmissao || U.todayISO()).slice(0, 10), required: true })}
        ${C.field({ label: 'Categoria', name: 'categoria', type: 'select', options: categorias.includes('Nota fiscal') ? categorias : ['Nota fiscal', ...categorias] })}
        ${C.field({ label: 'Descrição', name: 'descricao', value: descricao, required: true, full: true })}
        ${C.field({ label: 'Valor', name: 'valor', type: 'number', step: '0.01', min: 0, value: Number(nota.valores?.total || 0).toFixed(2), prefix: 'R$', required: true })}
        ${C.field({ label: 'Centro de custo', name: 'centro', type: 'select', options: ['Geral', 'Lavoura', 'Bovinos', 'Ovinos', 'Máquinas'] })}
      </div>`,
      submitLabel: 'Criar e conciliar',
      onSubmit: async (values) => {
        const despesaId = U.uid('des');
        Store.upsert('despesas', {
          id: despesaId,
          data: values.data,
          categoria: values.categoria,
          descricao: String(values.descricao || '').trim(),
          valor: U.n(values.valor),
          centro: values.centro,
          nfceChave: nota.chave
        });
        await conciliar(despesaId, `Despesa criada da NFC-e ${nota.numero || ''}`.trim());
      }
    });
  }

  function excluirNota(id) {
    const nota = Store.find('notas', id);
    if (!nota) return;
    C.confirm({
      title: 'Remover nota conciliada',
      message: `Remover a nota <strong>${U.esc(nota.numero || nota.chave)}</strong> do AgroCaixa?`,
      note: 'A despesa vinculada continuará salva, apenas o vínculo com a nota será removido.',
      confirmLabel: 'Remover nota',
      onConfirm: () => {
        if (nota.despesaId) {
          const despesa = Store.find('despesas', nota.despesaId);
          if (despesa && despesa.nfceChave === nota.chave) {
            despesa.nfceChave = '';
          }
        }
        Store.remove('notas', id);
        Store.save();
        App.render();
        C.toast('Nota removida.');
      }
    });
  }

  function afterRender(route) {
    if (route !== 'nfce' || !Api.isOnline()) return;
    document.getElementById('sefazEditCertBtn')?.addEventListener('click', openConfigModal);
    document.getElementById('sefazTestBtn')?.addEventListener('click', testarStatus);
    document.getElementById('sefazRemoveCertBtn')?.addEventListener('click', removerCertificado);
    document.getElementById('sefazConsultarBtn')?.addEventListener('click', consultar);
    document.getElementById('sefazChave')?.addEventListener('input', U.debounce(validarChave, 350));
    document.getElementById('sefazXmlText')?.addEventListener('input', (event) => { xmlColado = event.target.value; });
    bindResultados();
    document.getElementById('sefazXmlFile')?.addEventListener('change', (event) => {
      const nome = event.target.files?.[0]?.name || '';
      const label = document.getElementById('sefazXmlName');
      if (label) label.textContent = nome ? `XML: ${nome}` : '';
    });
    document.getElementById('sefazReconciliarBtn')?.addEventListener('click', () => conciliar(despesaSelecionada()));
    document.getElementById('sefazSalvarNotaBtn')?.addEventListener('click', () => conciliar(''));
    document.getElementById('sefazCriarDespesaBtn')?.addEventListener('click', criarDespesaDaNota);
    document.querySelectorAll('[data-action="nfce-excluir-nota"]').forEach((button) => {
      button.addEventListener('click', () => excluirNota(button.dataset.id));
    });
    loadConfig();
  }

  return { view, afterRender, loadConfig, openConfigModal };
})();
