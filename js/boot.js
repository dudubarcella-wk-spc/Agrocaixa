/* ============================================================
   Boot — inicia o app no modo servidor (SQLite + login) ou local
   ============================================================ */
'use strict';

(function () {
  let lastSyncError = 0;

  function updateServerChrome(user) {
    const chip = document.getElementById('userChip');
    const name = document.getElementById('userName');
    const avatar = document.getElementById('userAvatar');
    const logout = document.getElementById('logoutBtn');
    const note = document.getElementById('syncNote');

    if (chip) chip.hidden = false;
    if (name && user) name.textContent = user.name || user.username;
    if (avatar && user) avatar.textContent = U.initials(user.name || user.username);
    if (logout) logout.hidden = false;
    if (note) {
      note.innerHTML = user && user.demo
        ? `${U.icon('info')} Modo demonstração · ambiente separado`
        : `${U.icon('database')} Banco SQLite conectado`;
    }
    document.body.classList.add('server-mode');
    document.body.classList.toggle('demo-mode', Boolean(user && user.demo));
  }

  function updateOfflineChrome() {
    const chip = document.getElementById('userChip');
    const logout = document.getElementById('logoutBtn');
    const note = document.getElementById('syncNote');
    if (chip) chip.hidden = true;
    if (logout) logout.hidden = true;
    if (note) note.innerHTML = `${U.icon('wifi-off')} Modo local · dados neste navegador`;
    document.body.classList.add('offline-mode');
  }

  function registerSync() {
    Api.setSyncHandler((status, extra) => {
      const note = document.getElementById('syncNote');
      const saved = document.getElementById('lastSaved');
      if (status === 'saving') {
        if (note) note.innerHTML = `${U.icon('refresh')} Salvando no banco...`;
        return;
      }
      if (status === 'saved') {
        if (note) note.innerHTML = `${U.icon('database')} Banco SQLite conectado`;
        if (saved && extra && extra.updatedAt) {
          const date = new Date(extra.updatedAt);
          const hora = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
          saved.textContent = `Sincronizado às ${hora}`;
        }
        return;
      }
      if (status === 'merged') {
        if (extra && extra.state) Store.hydrate(extra.state);
        if (note) note.innerHTML = `${U.icon('database')} Banco SQLite conectado`;
        const conflitos = (extra && extra.conflicts) || [];
        C.toast(conflitos.length
          ? `Alterações mescladas. Confira os campos em conflito: ${conflitos.slice(0, 3).join(', ')}.`
          : 'Alterações de outro usuário foram mescladas sem perda.', conflitos.length ? 'error' : 'success');
        return;
      }
      if (status === 'error') {
        if (note) note.innerHTML = `${U.icon('alert')} Falha ao sincronizar · tentando de novo`;
        const now = Date.now();
        if (now - lastSyncError > 20000) {
          lastSyncError = now;
          C.toast('Não foi possível gravar no banco agora. Os dados continuam salvos neste navegador.', 'error');
        }
      }
    });
  }

  async function boot() {
    try { Auth.notifyExpired(); } catch { /* ignora */ }

    // Retorno do login social (Google/Apple) e eventuais erros na URL.
    let socialNotice = '';
    let socialError = '';
    try {
      const query = new URLSearchParams(location.search);
      socialNotice = query.get('social') || '';
      socialError = query.get('authError') || '';
      if (socialNotice || socialError) history.replaceState(null, '', location.pathname + location.hash);
    } catch { /* ignora */ }

    let serverOnline = false;
    try {
      const health = await Api.detect();
      serverOnline = Boolean(health.online);

      if (serverOnline) {
        const status = await Api.status();

        // Reaproveita a sessão do cookie quando ela ainda é válida.
        let user = await Api.me();
        if (!user) {
          await Auth.gate({ mode: status.needsSetup ? 'setup' : 'login' });
          user = await Api.me();
          if (!user) throw new Error('Sessão não confirmada. Entre novamente.');
        }

        const remote = await Api.loadState();
        if (remote) {
          Store.hydrate(remote);
        } else {
          // Conta nova (inclusive a demonstração) começa vazia. Os dados de
          // exemplo são uma escolha explícita do administrador, nunca o padrão.
          Store.clearAll(false);
          await Api.saveState(Store.get());
        }

        Api.setUnauthorizedHandler(() => Auth.handleExpired());
        Store.setServerMode(true);
        registerSync();
        updateServerChrome(user);
        if (socialNotice) {
          setTimeout(() => C.toast(user.demo
            ? 'Você entrou no modo demonstração. Seus dados ficam separados da sua fazenda.'
            : `Entrado com ${socialNotice === 'google' ? 'Google' : 'Apple'}.`), 500);
        }
        if (socialError) setTimeout(() => C.toast(socialError, 'error'), 500);
      } else {
        Store.load();
        updateOfflineChrome();
      }
    } catch (error) {
      console.error('Não foi possível iniciar no modo servidor:', error);
      Store.load();
      updateOfflineChrome();
      if (serverOnline) {
        setTimeout(() => {
          C.toast('O servidor não respondeu. Usando os dados guardados neste navegador.', 'error');
        }, 700);
      }
    }

    App.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
