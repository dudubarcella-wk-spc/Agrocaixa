/* ============================================================
   Telas — Usuários, papéis e trilha de auditoria
   ============================================================ */
'use strict';

const AUDIT_TONES = {
  criou: 'lime',
  atualizou: 'blue',
  alterou: 'blue',
  excluiu: 'red',
  removeu: 'red',
  restaurou: 'amber',
  entrou: 'gray',
  salvou: 'blue',
  conciliou: 'purple'
};

let ultimasAuditorias = [];

function auditTone(action) {
  const texto = String(action || '').toLowerCase();
  const found = Object.keys(AUDIT_TONES).find((key) => texto.startsWith(key));
  return found ? AUDIT_TONES[found] : '';
}

function valorDiff(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function semServidor(titulo, texto) {
  return `
    <div class="page-head">
      <div>
        <span class="page-kicker">Acesso · servidor local</span>
        <h1>${U.esc(titulo)}</h1>
        <p>${U.esc(texto)}</p>
      </div>
    </div>
    ${C.card({
      title: 'Disponível no modo servidor',
      body: C.empty({
        icon: 'lock',
        title: 'Entre com o servidor local',
        text: 'Usuários, papéis e auditoria ficam no SQLite protegido por login. Abra o AgroCaixa pelo servidor para usar estes recursos.',
        action: '<a class="btn btn-primary" href="#/inicio">Voltar à visão geral</a>'
      })
    })}`;
}

Views.usuarios = async function () {
  if (typeof Api === 'undefined' || !Api.isOnline() || !Auth.can('admin')) {
    return semServidor('Usuários e permissões', 'Gerencie quem acessa a fazenda e o que cada pessoa pode fazer.');
  }

  let data;
  try {
    data = await Api.users();
  } catch (error) {
    return C.card({
      title: 'Não foi possível carregar os usuários',
      body: C.empty({ icon: 'alert', title: 'Falha de comunicação', text: error.message || 'Tente novamente em instantes.' })
    });
  }

  const users = data.users || [];
  const ativos = users.filter((u) => u.active).length;
  const admins = users.filter((u) => u.role === 'admin' && u.active).length;
  const inativos = users.length - ativos;

  const head = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Acesso · administração</span>
        <h1>Usuários e permissões</h1>
        <p>Cada pessoa vê os dados da fazenda conforme seu perfil. Somente administradores podem criar usuários ou mudar papéis.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="#/auditoria" data-permission="audit.read">${U.icon('clock')} Auditoria</a>
        <button class="btn btn-primary" data-action="new-user" data-permission="admin">${U.icon('plus')} Novo usuário</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats no-print">
      ${C.stat({ label: 'Usuários', value: String(users.length), raw: true, icon: 'users', sub: 'Contas cadastradas' })}
      ${C.stat({ label: 'Ativos', value: String(ativos), raw: true, icon: 'check', tone: 'lime', sub: 'Podem entrar' })}
      ${C.stat({ label: 'Administradores', value: String(admins), raw: true, icon: 'shield', tone: 'blue', sub: 'Acesso completo' })}
      ${C.stat({ label: 'Inativos', value: String(inativos), raw: true, icon: 'lock', tone: inativos ? 'red' : '', sub: 'Sem acesso' })}
    </div>`;

  const linhas = users.map((item) => `
    <tr data-search="${h(`${item.name} ${item.username} ${Auth.roleLabel(item.role)} ${item.email}`)}">
      <td>
        <div class="cell-main">${h(item.name)}${item.demo ? ' ' + C.badge('Demo', 'gray') : ''}</div>
        <div class="cell-sub">${h(item.username)}</div>
      </td>
      <td>${C.badge(Auth.roleLabel(item.role), item.role === 'admin' ? 'blue' : item.role === 'demo' ? 'gray' : 'lime')}</td>
      <td>${item.active ? C.badge('Ativo', 'lime') : C.badge('Inativo', 'red')}</td>
      <td>${h(item.provider === 'local' ? 'Local' : item.provider === 'google' ? 'Google' : item.provider === 'apple' ? 'Apple' : item.provider || '—')}</td>
      <td>${item.lastLoginAt ? U.fmtDate(item.lastLoginAt) : '—'}</td>
      <td class="cell-actions">
        <div class="row-actions">
          <button class="mini-btn" data-action="edit-user" data-permission="admin" data-id="${h(item.id)}" title="Editar usuário">${U.icon('pencil')}</button>
          <button class="mini-btn danger" data-action="delete-user" data-permission="admin" data-id="${h(item.id)}" title="Excluir usuário">${U.icon('trash')}</button>
        </div>
      </td>
    </tr>`).join('');

  const perfis = (data.roles || Auth.roles).map((role) => `
    <div class="profile-card">
      <strong>${h(Auth.roleLabel(role))}</strong>
      <span>${h({
        admin: 'Tudo, inclusive usuários e segurança.',
        gestor: 'Dados, backups e auditoria; não gerencia usuários.',
        operador: 'Lançamentos e consulta de backups.',
        contador: 'Dados, auditoria e relatórios.',
        leitura: 'Somente consulta, sem alterações.',
        demo: 'Sandbox isolado de demonstração.'
      }[role] || '')}</span>
    </div>`).join('');

  return `${head}${stats}
    ${C.card({
      title: 'Perfis disponíveis',
      subtitle: 'As permissões são conferidas também no servidor',
      body: `<div class="profile-grid">${perfis}</div>`
    })}
    <section class="card">
      <div class="card-head">
        <div><h2>Contas cadastradas</h2><p>${users.length} ${U.plural(users.length, 'usuário', 'usuários')}</p></div>
      </div>
      <div class="toolbar">
        <div class="search">${U.icon('search')}<input type="search" placeholder="Buscar usuário" data-table-search="usuarios" aria-label="Buscar usuários"></div>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Usuário</th><th>Perfil</th><th>Situação</th><th>Origem</th><th>Último acesso</th><th></th></tr></thead>
          <tbody>${linhas}</tbody>
        </table>
      </div>
    </section>`;
};

Views.openUserModal = async function (id) {
  if (!Auth.can('admin')) return;
  let usuario = null;
  try {
    const data = await Api.users();
    usuario = (data.users || []).find((item) => item.id === id) || null;
  } catch (error) {
    C.toast(error.message || 'Não foi possível carregar o usuário.', 'error');
    return;
  }
  if (id && !usuario) {
    C.toast('Usuário não encontrado.', 'error');
    return;
  }

  const perfis = Auth.roles.map((role) => ({
    value: role,
    label: Auth.roleLabel(role)
  }));
  const body = `
    <div class="form-grid">
      ${C.field({ label: 'Nome', name: 'name', value: usuario ? usuario.name : '', placeholder: 'Nome completo', required: true, full: true })}
      ${C.field({ label: 'Usuário', name: 'username', value: usuario ? usuario.username : '', placeholder: 'Ex.: joao.pereira', required: true, hint: 'Use letras sem espaços; e-mail também funciona.' })}
      ${C.field({ label: 'Perfil', name: 'role', type: 'select', value: usuario ? usuario.role : 'leitura', options: perfis, required: true })}
      ${C.field({ label: 'Situação', name: 'active', type: 'select', value: usuario ? String(usuario.active) : 'true', options: [{ value: 'true', label: 'Ativo' }, { value: 'false', label: 'Inativo' }] })}
      ${C.formSection('Senha')}
      ${C.field({
        label: usuario ? 'Nova senha (opcional)' : 'Senha',
        name: 'password', type: 'password', required: !usuario,
        placeholder: 'Mínimo de 8 caracteres', full: true,
        hint: usuario ? 'Deixe em branco para manter a senha atual.' : 'A senha será usada para entrar no servidor local.'
      })}
      ${C.formNote('Contas inativas não conseguem entrar e têm as sessões atuais encerradas.')}
    </div>`;

  C.openModal({
    title: usuario ? 'Editar usuário' : 'Novo usuário',
    subtitle: usuario ? `${usuario.name} · ${Auth.roleLabel(usuario.role)}` : 'Permissões de acesso à fazenda',
    body,
    submitLabel: usuario ? 'Salvar alterações' : 'Criar usuário',
    onSubmit: async (values) => {
      const payload = {
        name: String(values.name || '').trim(),
        role: values.role,
        active: values.active === 'true'
      };
      if (!usuario) {
        payload.username = String(values.username || '').trim();
        payload.password = String(values.password || '');
      } else if (values.password) {
        payload.password = String(values.password);
      }
      if (usuario) delete payload.username;
      if (usuario) {
        await Api.updateUser(usuario.id, payload);
        C.toast('Usuário atualizado.');
      } else {
        await Api.createUser(payload);
        C.toast('Usuário criado.');
      }
      App.render();
    }
  });
};

Views.deleteUser = async function (id) {
  if (!Auth.can('admin')) return;
  let data;
  try { data = await Api.users(); } catch { data = { users: [] }; }
  const usuario = (data.users || []).find((item) => item.id === id);
  if (!usuario) return;
  C.confirm({
    title: 'Excluir usuário',
    message: `Excluir <strong>${h(usuario.name)}</strong> (${h(usuario.username)})?`,
    note: 'As sessões ativas deste usuário serão encerradas. Os dados da fazenda permanecem intactos.',
    confirmLabel: 'Excluir usuário',
    onConfirm: async () => {
      try {
        await Api.deleteUser(id);
        C.toast('Usuário excluído.');
        App.render();
      } catch (error) {
        C.toast(error.message || 'Não foi possível excluir o usuário.', 'error');
      }
    }
  });
};

Views.auditoria = async function () {
  if (typeof Api === 'undefined' || !Api.isOnline() || !Auth.can('audit.read')) {
    return semServidor('Trilha de auditoria', 'Histórico de alterações feitas pelos usuários da fazenda.');
  }
  const filtros = V.VS.audit;
  let data;
  try {
    data = await Api.audit(filtros);
  } catch (error) {
    return C.card({
      title: 'Não foi possível carregar a auditoria',
      body: C.empty({ icon: 'alert', title: 'Falha de comunicação', text: error.message || 'Tente novamente em instantes.' })
    });
  }
  ultimasAuditorias = data.entries || [];
  const entradas = ultimasAuditorias;
  const usuarios = new Set(entradas.map((item) => item.userName)).size;
  const alteracoes = entradas.filter((item) => item.diff && item.diff.length).length;

  const head = `
    <div class="page-head no-print">
      <div>
        <span class="page-kicker">Acesso · histórico</span>
        <h1>Trilha de auditoria</h1>
        <p>Quem entrou, o que mudou e quando. Alterações de dados mostram o valor anterior e o novo em cada campo.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="#/usuarios" data-permission="admin">${U.icon('users')} Usuários</a>
        <button class="btn btn-ghost" data-action="audit-csv" data-permission="audit.read">${U.icon('download')} Baixar CSV</button>
      </div>
    </div>`;

  const stats = `
    <div class="stats stats--3 no-print">
      ${C.stat({ label: 'Registros exibidos', value: String(entradas.length), raw: true, icon: 'clock', sub: `${data.total || 0} no filtro` })}
      ${C.stat({ label: 'Usuários', value: String(usuarios), raw: true, icon: 'users', tone: 'blue', sub: 'Nestes registros' })}
      ${C.stat({ label: 'Alterações de dados', value: String(alteracoes), raw: true, icon: 'pencil', tone: 'amber', sub: 'Com detalhe de campos' })}
    </div>`;

  const acoes = ['salvou alterações nos dados', 'criou usuário', 'atualizou usuário', 'excluiu usuário', 'entrou no sistema', 'restaurou backup'];
  const entidades = ['dados', 'usuario', 'backup', 'sessao', 'seguranca'];

  const linhas = entradas.map((item) => `
    <tr data-search="${h(`${item.userName} ${item.action} ${item.summary} ${U.fmtDate(item.createdAt)}`)}">
      <td>${U.fmtDate(item.createdAt)}<div class="cell-sub">${new Date(item.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div></td>
      <td>${h(item.userName)}${item.demo ? ' ' + C.badge('Demo', 'gray') : ''}</td>
      <td>${C.badge(item.action, auditTone(item.action))}</td>
      <td>${h(ENTITY_LABEL_VIEW[item.entity] || item.entity)}</td>
      <td><div class="cell-main">${h(item.summary || '—')}</div></td>
      <td class="cell-actions">
        ${item.diff && item.diff.length ? `<button class="mini-btn" data-action="audit-detail" data-id="${h(item.id)}" title="Ver mudanças">${U.icon('info')}</button>` : ''}
      </td>
    </tr>`).join('');

  return `${head}${stats}
    <section class="card">
      <div class="card-head">
        <div><h2>Histórico</h2><p>Mais recentes primeiro</p></div>
      </div>
      <div class="toolbar">
        <div class="search">${U.icon('search')}<input type="search" value="${h(filtros.q || '')}" placeholder="Buscar registro" data-table-search="audit" aria-label="Buscar auditoria"></div>
        <select class="select-mini" data-filter-view="audit" data-filter-key="action" aria-label="Filtrar ação">
          <option value="">Todas as ações</option>
          ${acoes.map((acao) => `<option value="${h(acao)}" ${filtros.action === acao ? 'selected' : ''}>${h(acao)}</option>`).join('')}
        </select>
        <select class="select-mini" data-filter-view="audit" data-filter-key="entity" aria-label="Filtrar área">
          <option value="">Todas as áreas</option>
          ${entidades.map((ent) => `<option value="${h(ent)}" ${filtros.entity === ent ? 'selected' : ''}>${h(ENTITY_LABEL_VIEW[ent] || ent)}</option>`).join('')}
        </select>
        <select class="select-mini" data-filter-view="audit" data-filter-key="limit" aria-label="Quantidade de registros">
          ${[50, 100, 200].map((n) => `<option value="${n}" ${String(filtros.limit) === String(n) ? 'selected' : ''}>${n} registros</option>`).join('')}
        </select>
      </div>
      ${entradas.length ? `
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Área</th><th>Resumo</th><th></th></tr></thead>
            <tbody>${linhas}</tbody>
          </table>
        </div>` : C.empty({ icon: 'clock', title: 'Nenhum registro ainda', text: 'As alterações feitas no servidor aparecerão aqui.' })}
    </section>`;
};

const ENTITY_LABEL_VIEW = {
  meta: 'Configurações', dados: 'Dados', usuario: 'Usuário', backup: 'Backup',
  sessao: 'Acesso', seguranca: 'Segurança', talhoes: 'Talhões', safras: 'Safras',
  bovinos: 'Bovinos', ovinos: 'Ovinos', maquinas: 'Máquinas', abastecimentos: 'Abastecimentos',
  despesas: 'Despesas', notas: 'Notas', boletos: 'Boletos', contratos: 'Contratos',
  checklists: 'Checklists', lancamentos: 'Lançamentos',
  insumos: 'Insumos', movimentosInsumos: 'Movimentações de estoque'
};

Views.openAuditDetail = function (id) {
  const entry = ultimasAuditorias.find((item) => item.id === id);
  if (!entry) return;
  const linhas = (entry.diff || []).map((change) => {
    const campos = Object.entries(change.fields || {}).map(([field, values]) => `
      <tr>
        <td>${h(field)}</td>
        <td>${h(valorDiff(values.from))}</td>
        <td>${h(valorDiff(values.to))}</td>
      </tr>`).join('');
    return `
      <div class="audit-change">
        <h3>${h(ENTITY_LABEL_VIEW[change.entity] || change.entity)} · ${h(change.action)}</h3>
        <table class="tbl"><thead><tr><th>Campo</th><th>Antes</th><th>Depois</th></tr></thead><tbody>${campos}</tbody></table>
      </div>`;
  }).join('');
  C.openModal({
    title: 'Detalhes da alteração',
    subtitle: `${entry.userName} · ${U.fmtDate(entry.createdAt)}`,
    body: `<div class="audit-detail">${linhas || '<p class="report-text">Sem mudanças de campo registradas.</p>'}</div>`,
    submitLabel: 'Fechar',
    hideSubmit: true,
    cancelLabel: 'Fechar'
  });
};

Views.exportarAuditoriaCsv = function () {
  if (!Auth.can('audit.read')) return;
  const linhas = [['Data', 'Usuário', 'Ação', 'Área', 'Resumo']];
  ultimasAuditorias.forEach((item) => linhas.push([
    item.createdAt, item.userName, item.action,
    ENTITY_LABEL_VIEW[item.entity] || item.entity, item.summary || ''
  ]));
  const csv = linhas.map((linha) => linha.map((celula) => `"${String(celula).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  U.download(`agrocaixa-auditoria-${U.todayISO()}.csv`, `\uFEFF${csv}`, 'text/csv');
  C.toast('Auditoria em CSV baixada.');
};
