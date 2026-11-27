/* ============================================================
   Auth — tela de acesso do produtor (login e primeiro acesso)
   ============================================================ */
'use strict';

const Auth = (() => {
  let resolveGate = null;
  let mode = 'login';
  let providers = [];

  function shell(content) {
    return `
      <div class="auth-screen" role="dialog" aria-modal="true" aria-labelledby="authTitle">
        <div class="auth-brand">
          <div class="auth-brand-top">
            <div class="brand-mark"><svg class="ic"><use href="#i-sprout"></use></svg></div>
            <div class="brand-text"><strong>AgroCaixa</strong><span>Gestão da fazenda</span></div>
          </div>
          <div class="auth-brand-copy">
            <span class="page-kicker">Acesso protegido</span>
            <h2>Os números da fazenda ficam só com você.</h2>
            <p>O AgroCaixa guarda tudo em um banco SQLite no seu computador. O login impede que outras pessoas abram os dados, mesmo usando o mesmo navegador.</p>
            <ul class="auth-list">
              <li>${U.icon('database')} Banco de dados local, sem nuvem obrigatória</li>
              <li>${U.icon('lock')} Senha protegida com criptografia</li>
              <li>${U.icon('shield')} Sessão segura por 30 dias neste dispositivo</li>
            </ul>
          </div>
          <div class="auth-brand-foot">${U.icon('leaf')} Feito para o dia a dia no campo</div>
        </div>
        <div class="auth-panel">
          <div class="auth-card">
            ${content}
          </div>
          <p class="auth-credit">AgroCaixa · sistema local de gestão financeira</p>
        </div>
      </div>`;
  }

  function field(opts) {
    const { label, name, type = 'text', autocomplete = 'off', placeholder = '', icon = '' } = opts;
    return `
      <div class="auth-field">
        <label for="auth_${name}">${U.esc(label)}</label>
        <div class="auth-input">
          ${icon ? U.icon(icon) : ''}
          <input id="auth_${name}" name="${name}" type="${type}" placeholder="${U.esc(placeholder)}"
            autocomplete="${autocomplete}" ${type === 'password' ? 'data-password' : ''}>
          ${type === 'password' ? `<button type="button" class="auth-eye" data-auth-eye="${name}" aria-label="Mostrar senha">${U.icon('eye')}</button>` : ''}
        </div>
      </div>`;
  }

  function providerOf(id) {
    return providers.find((item) => item.id === id) || {
      id, label: id === 'google' ? 'Google' : 'Apple', demo: true, configured: false
    };
  }

  function socialButton(id) {
    const provider = providerOf(id);
    const label = provider.configured ? `Entrar com ${provider.label}` : `Entrar com ${provider.label} (demonstração)`;
    return `
      <button type="button" class="auth-social-btn" data-social="${id}">
        <span class="auth-social-ic ${id}">${U.icon(id)}</span>
        <span>${U.esc(label)}</span>
        ${provider.configured ? '' : '<small>demo</small>'}
      </button>`;
  }

  function socialHtml() {
    const temDemo = providers.some((provider) => provider.demo);
    const googleCallback = `${location.origin}/api/auth/social/google/callback`;
    const appleCallback = `${location.origin}/api/auth/social/apple/callback`;
    return `
      <div class="auth-social">
        <div class="auth-divider"><span>ou entre sem senha</span></div>
        ${socialButton('google')}
        ${socialButton('apple')}
        ${temDemo ? `<p class="auth-social-note">${U.icon('info')} Modo demonstração: um clique abre um ambiente separado, começando vazio. Os dados de exemplo completo ficam disponíveis para o administrador.</p>` : ''}
        <details class="auth-creds">
          <summary>${U.icon('settings')} Cadastrar credenciais Google/Apple</summary>
          <form id="authCredsForm" novalidate>
            <div class="auth-field">
              <label for="auth_provider">Provedor</label>
              <div class="auth-input">
                <select id="auth_provider" name="provider">
                  <option value="google">Google</option>
                  <option value="apple">Apple</option>
                </select>
              </div>
            </div>
            <div class="auth-field">
              <label for="auth_clientId">Client ID</label>
              <div class="auth-input"><input id="auth_clientId" name="clientId" autocomplete="off" placeholder="xxx.apps.googleusercontent.com"></div>
            </div>
            <div class="auth-field auth-google-only" hidden>
              <label for="auth_clientSecret">Client secret (opcional no Google)</label>
              <div class="auth-input"><input id="auth_clientSecret" name="clientSecret" type="password" autocomplete="off" placeholder="Deixe em branco para manter"></div>
            </div>
            <div class="auth-field auth-apple-only" hidden>
              <label for="auth_teamId">Team ID (Apple)</label>
              <div class="auth-input"><input id="auth_teamId" name="teamId" autocomplete="off" placeholder="ABCDE12345"></div>
            </div>
            <div class="auth-field auth-apple-only" hidden>
              <label for="auth_keyId">Key ID (Apple)</label>
              <div class="auth-input"><input id="auth_keyId" name="keyId" autocomplete="off" placeholder="ABCDEF1234"></div>
            </div>
            <div class="auth-field auth-apple-only" hidden>
              <label for="auth_privateKey">Chave privada .p8 (Apple)</label>
              <div class="auth-input"><textarea id="auth_privateKey" name="privateKey" rows="3" placeholder="-----BEGIN PRIVATE KEY-----"></textarea></div>
            </div>
            <div class="auth-creds-actions">
              <button type="submit" class="btn btn-soft btn-sm">${U.icon('check')} Salvar credenciais</button>
              <button type="button" class="btn-link" id="authCredsClear">Limpar</button>
            </div>
            <p class="mini-note">Google: crie um cliente OAuth no Console e autorize <code>${U.esc(googleCallback)}</code>. Apple: use um Services ID com a chave .p8 e autorize <code>${U.esc(appleCallback)}</code>.</p>
          </form>
        </details>
      </div>`;
  }

  function bindSocial() {
    const buttons = Array.from(document.querySelectorAll('[data-social]'));
    buttons.forEach((button) => {
      button.addEventListener('click', async () => {
        const id = button.dataset.social;
        const provider = providerOf(id);
        if (provider.configured) {
          window.location.assign(Api.socialStartUrl(id));
          return;
        }
        buttons.forEach((item) => { item.disabled = true; });
        try {
          await Api.socialDemo(id);
          close();
        } catch (error) {
          showError(error.message || 'Não foi possível entrar com esta conta.');
          buttons.forEach((item) => { item.disabled = false; });
        }
      });
    });

    const form = document.getElementById('authCredsForm');
    if (!form) return;
    const select = form.querySelector('[name="provider"]');
    const toggleProviderFields = () => {
      form.querySelectorAll('.auth-google-only').forEach((item) => { item.hidden = select.value !== 'google'; });
      form.querySelectorAll('.auth-apple-only').forEach((item) => { item.hidden = select.value !== 'apple'; });
    };
    select?.addEventListener('change', toggleProviderFields);
    toggleProviderFields();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errorBox = document.getElementById('authError');
      if (errorBox) errorBox.hidden = true;
      const values = Object.fromEntries(new FormData(form).entries());
      const submit = form.querySelector('button[type="submit"]');
      if (submit) { submit.disabled = true; submit.innerHTML = '<span class="auth-spinner"></span> Salvando...'; }
      try {
        await Api.saveSocialCredentials(values);
        providers = (await Api.socialProviders()).providers || [];
        render(mode);
        C.toast('Credenciais salvas no servidor local.');
      } catch (error) {
        showError(error.message || 'Não foi possível salvar as credenciais.');
      } finally {
        if (submit) submit.disabled = false;
      }
    });

    form.querySelector('#authCredsClear')?.addEventListener('click', async () => {
      try {
        await Api.saveSocialCredentials({ provider: select.value, clear: true });
        providers = (await Api.socialProviders()).providers || [];
        render(mode);
        C.toast('Credenciais removidas. Voltou ao modo demonstração.');
      } catch (error) {
        showError(error.message || 'Não foi possível remover as credenciais.');
      }
    });
  }

  function loginForm() {
    return `
      <span class="auth-kicker">${U.icon('lock')} Acesso do produtor</span>
      <h1 id="authTitle">Entrar no AgroCaixa</h1>
      <p class="auth-sub">Use o usuário e a senha que você criou no primeiro acesso.</p>
      <form id="authForm" novalidate>
        ${field({ label: 'Usuário ou e-mail', name: 'username', autocomplete: 'username', placeholder: 'Ex.: joao.pereira', icon: 'user' })}
        ${field({ label: 'Senha', name: 'password', type: 'password', autocomplete: 'current-password', placeholder: 'Sua senha', icon: 'key' })}
        <div class="auth-error" id="authError" hidden></div>
        <button type="submit" class="btn btn-primary auth-submit">${U.icon('arrow-right')} Entrar</button>
      </form>
      ${socialHtml()}
      <p class="auth-help">${U.icon('info')} Esqueceu a senha? No computador onde o servidor está instalado, rode <code>node server.js --reset-password</code>.</p>`;
  }

  function setupForm() {
    return `
      <span class="auth-kicker">${U.icon('shield')} Primeiro acesso</span>
      <h1 id="authTitle">Criar o acesso do produtor</h1>
      <p class="auth-sub">Defina quem pode abrir os dados da fazenda. A senha precisa ter pelo menos 8 caracteres.</p>
      <form id="authForm" novalidate>
        ${field({ label: 'Nome do produtor', name: 'name', autocomplete: 'name', placeholder: 'Ex.: João Pereira', icon: 'user' })}
        ${field({ label: 'Usuário ou e-mail', name: 'username', autocomplete: 'username', placeholder: 'Ex.: joao.pereira', icon: 'user' })}
        ${field({ label: 'Senha', name: 'password', type: 'password', autocomplete: 'new-password', placeholder: 'Mínimo de 8 caracteres', icon: 'key' })}
        ${field({ label: 'Repetir a senha', name: 'confirm', type: 'password', autocomplete: 'new-password', placeholder: 'Digite a senha novamente', icon: 'key' })}
        <div class="auth-error" id="authError" hidden></div>
        <button type="submit" class="btn btn-primary auth-submit">${U.icon('shield')} Criar acesso e entrar</button>
      </form>
      ${socialHtml()}
      <p class="auth-help">${U.icon('database')} Ao criar o acesso, a fazenda começa vazia. Depois você pode importar um backup ou carregar o exemplo pelo menu do administrador.</p>`;
  }

  function showError(message) {
    const box = document.getElementById('authError');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = `${U.icon('alert')}<span>${U.esc(message)}</span>`;
  }

  function setBusy(form, busy) {
    const button = form.querySelector('button[type="submit"]');
    if (!button) return;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="auth-spinner"></span> Verificando...';
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  }

  function bind() {
    const form = document.getElementById('authForm');
    if (!form) return;

    form.querySelectorAll('[data-auth-eye]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = form.querySelector(`input[name="${button.dataset.authEye}"]`);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.innerHTML = U.icon(show ? 'eye-off' : 'eye');
        button.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errorBox = document.getElementById('authError');
      if (errorBox) errorBox.hidden = true;
      const values = Object.fromEntries(new FormData(form).entries());
      const username = String(values.username || '').trim();
      const password = String(values.password || '');

      try {
        setBusy(form, true);
        if (mode === 'setup') {
          const name = String(values.name || '').trim();
          if (name.length < 2) throw new Error('Informe o nome do produtor.');
          if (username.length < 3 || /\s/.test(username)) throw new Error('Informe um usuário ou e-mail válido, sem espaços.');
          if (password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
          if (password !== String(values.confirm || '')) throw new Error('As duas senhas não são iguais.');
          await Api.setup({ name, username, password });
        } else {
          if (!username) throw new Error('Informe o usuário.');
          if (!password) throw new Error('Informe a senha.');
          await Api.login({ username, password });
        }
        close();
      } catch (error) {
        showError(error.message || 'Não foi possível entrar.');
        setBusy(form, false);
      }
    });

    bindSocial();

    setTimeout(() => {
      const first = form.querySelector('input');
      if (first) first.focus({ preventScroll: true });
    }, 80);
  }

  function render(nextMode) {
    mode = nextMode === 'setup' ? 'setup' : 'login';
    let host = document.getElementById('authRoot');
    if (!host) {
      host = document.createElement('div');
      host.id = 'authRoot';
      document.body.appendChild(host);
    }
    host.innerHTML = shell(mode === 'setup' ? setupForm() : loginForm());
    document.body.classList.add('auth-locked');
    bind();
  }

  /** Mostra a tela e resolve quando o produtor entrar. */
  function gate(options = {}) {
    return new Promise((resolve) => {
      resolveGate = resolve;
      const nextMode = options.mode || 'login';
      (async () => {
        try {
          const data = await Api.socialProviders();
          providers = Array.isArray(data.providers) ? data.providers : [];
        } catch {
          providers = [];
        }
        render(nextMode);
      })();
    });
  }

  function close() {
    const host = document.getElementById('authRoot');
    if (host) host.innerHTML = '';
    document.body.classList.remove('auth-locked');
    const resolve = resolveGate;
    resolveGate = null;
    if (resolve) resolve(true);
  }

  function handleExpired() {
    if (resolveGate) return;
    try {
      sessionStorage.setItem('agrocaixa.session.expired', '1');
    } catch { /* ignora */ }
    location.reload();
  }

  /** Aviso de sessão expirada ao recarregar. */
  function notifyExpired() {
    try {
      if (sessionStorage.getItem('agrocaixa.session.expired')) {
        sessionStorage.removeItem('agrocaixa.session.expired');
        setTimeout(() => C.toast('Sua sessão expirou. Entre novamente.', 'error'), 600);
      }
    } catch { /* ignora */ }
  }

  const ROLE_LABELS = {
    admin: 'Administrador',
    gestor: 'Gestor',
    operador: 'Operador',
    contador: 'Contador',
    leitura: 'Leitura',
    demo: 'Demonstração'
  };

  const PERMISSIONS = {
    admin: ['*'],
    gestor: ['state.write', 'backup.read', 'backup.write', 'audit.read', 'settings.write'],
    operador: ['state.write', 'backup.read'],
    contador: ['state.write', 'backup.read', 'audit.read'],
    leitura: ['backup.read'],
    demo: ['state.write', 'backup.read', 'backup.write']
  };

  /** Espelha a checagem do servidor; a autoridade real está no SQLite. */
  function can(permission) {
    if (typeof Api === 'undefined' || !Api.isOnline()) return true;
    const user = typeof Api !== 'undefined' ? Api.currentUser() : null;
    if (!user || user.active === false) return false;
    const granted = PERMISSIONS[user.role || 'leitura'] || [];
    return granted.includes('*') || granted.includes(permission);
  }

  function roleLabel(role) {
    return ROLE_LABELS[role] || 'Leitura';
  }

  return {
    gate, render, close, handleExpired, notifyExpired,
    can, roleLabel, roles: Object.keys(ROLE_LABELS),
    isOpen: () => Boolean(resolveGate)
  };
})();
