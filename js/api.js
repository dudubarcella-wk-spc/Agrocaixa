/* ============================================================
   Api — cliente do servidor local (SQLite + login + integrações)
   ============================================================ */
'use strict';

const Api = (() => {
  let online = false;
  let user = null;
  let saveTimer = null;
  let pending = null;
  let saving = false;
  let onSync = null;
  let onUnauthorized = null;
  let syncedState = null;
  let syncedRevision = 0;

  const SYNC_COLLECTIONS = [
    'talhoes', 'safras', 'bovinos', 'ovinos', 'maquinas', 'abastecimentos',
    'manutencoes', 'despesas', 'boletos', 'notas', 'contratos', 'checklists',
    'lancamentos', 'insumos', 'movimentosInsumos'
  ];

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keysA = Object.keys(a).sort();
    const keysB = Object.keys(b).sort();
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key, index) => key === keysB[index] && equal(a[key], b[key]));
  }

  function notify(status, extra = {}) {
    if (typeof onSync === 'function') {
      try { onSync(status, extra); } catch (error) { console.warn(error); }
    }
  }

  async function request(path, options = {}) {
    const init = {
      method: options.method || 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(options.headers || {}) }
    };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    if (options.signal) init.signal = options.signal;

    let response;
    try {
      response = await fetch(path, init);
    } catch (error) {
      const blocked = new Error('Não foi possível falar com o servidor local. Verifique se ele está ligado.');
      blocked.offline = true;
      throw blocked;
    }

    let payload = null;
    try { payload = await response.json(); } catch { /* resposta sem JSON */ }

    if (!response.ok) {
      const error = new Error((payload && payload.error) || `O servidor respondeu ${response.status}.`);
      error.status = response.status;
      error.payload = payload;
      if (response.status === 401) {
        online = false;
        if (typeof onUnauthorized === 'function') {
          try { onUnauthorized(error); } catch (e) { console.warn(e); }
        }
      }
      throw error;
    }
    return payload || {};
  }

  /** Verifica se o app está sendo servido pelo servidor local. */
  async function detect() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    try {
      const data = await request('/api/health', { signal: controller ? controller.signal : undefined });
      online = Boolean(data && data.ok && data.database === 'sqlite');
      return { online, database: data && data.database, time: data && data.time };
    } catch {
      online = false;
      return { online: false, database: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function isOnline() {
    return online;
  }

  function currentUser() {
    return user;
  }

  async function status() {
    const data = await request('/api/auth/status');
    return { needsSetup: Boolean(data.needsSetup), server: Boolean(data.server) };
  }

  async function me() {
    try {
      const data = await request('/api/auth/me');
      user = data.user || null;
      online = Boolean(user);
      return user;
    } catch (error) {
      user = null;
      if (error.status !== 401) throw error;
      return null;
    }
  }

  async function setup(values) {
    const data = await request('/api/auth/setup', { method: 'POST', body: values });
    user = data.user || null;
    online = true;
    return user;
  }

  async function login(values) {
    const data = await request('/api/auth/login', { method: 'POST', body: values });
    user = data.user || null;
    online = true;
    return user;
  }

  async function logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      user = null;
      pending = null;
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  async function changePassword(values) {
    return request('/api/auth/password', { method: 'POST', body: values });
  }

  /** Provedores sociais disponíveis (Google/Apple) e se estão em modo demo. */
  async function socialProviders() {
    return request('/api/auth/social/providers');
  }

  /** URL que inicia o fluxo OAuth real com PKCE. */
  function socialStartUrl(provider) {
    return `/api/auth/social/${encodeURIComponent(provider)}/start`;
  }

  /** Entrada em um clique quando o provedor não tem credenciais cadastradas. */
  async function socialDemo(provider) {
    const data = await request('/api/auth/social/demo', { method: 'POST', body: { provider } });
    user = data.user || null;
    online = true;
    return user;
  }

  /** Cadastra ou atualiza Client ID/Secret no servidor local. */
  async function saveSocialCredentials(values) {
    return request('/api/auth/social/credentials', { method: 'POST', body: values });
  }

  async function loadState() {
    const data = await request('/api/state');
    if (data.user) user = data.user;
    syncedState = clone(data.state || null);
    syncedRevision = Number(syncedState && syncedState.meta && syncedState.meta.revision) || 0;
    return data.state || null;
  }

  /** Mescla duas alterações que partiram da mesma revisão (três vias). */
  function mergeStates(base, local, remote) {
    const conflicts = [];
    const b = base && typeof base === 'object' ? base : { meta: {} };
    const l = local && typeof local === 'object' ? local : {};
    const r = remote && typeof remote === 'object' ? remote : { meta: {} };
    const out = clone(r);

    out.meta = mergeEntity(b.meta, l.meta, r.meta, conflicts, 'meta');
    out.meta.revision = Number(r.meta && r.meta.revision) || Number(b.meta && b.meta.revision) || 0;
    out.meta.createdAt = (r.meta && r.meta.createdAt) || (b.meta && b.meta.createdAt);
    out.meta.updatedAt = r.meta && r.meta.updatedAt;

    SYNC_COLLECTIONS.forEach((key) => {
      const baseList = Array.isArray(b[key]) ? b[key] : [];
      const localList = Array.isArray(l[key]) ? l[key] : [];
      const remoteList = Array.isArray(r[key]) ? r[key] : [];
      const byId = (list) => {
        const map = new Map();
        list.forEach((item) => {
          if (item && item.id) map.set(String(item.id), item);
        });
        return map;
      };
      const bMap = byId(baseList);
      const lMap = byId(localList);
      const rMap = byId(remoteList);
      const ids = [];
      remoteList.forEach((item) => {
        if (item && item.id && !ids.includes(String(item.id))) ids.push(String(item.id));
      });
      localList.forEach((item) => {
        if (item && item.id && !ids.includes(String(item.id))) ids.push(String(item.id));
      });

      const merged = [];
      ids.forEach((id) => {
        const inBase = bMap.has(id);
        const inLocal = lMap.has(id);
        const inRemote = rMap.has(id);
        if (inLocal && inRemote) {
          merged.push(inBase
            ? mergeEntity(bMap.get(id), lMap.get(id), rMap.get(id), conflicts, `${key}:${id}`)
            : mergeEntity({}, lMap.get(id), rMap.get(id), conflicts, `${key}:${id}`));
        } else if (inLocal && !inRemote) {
          // O servidor removeu o registro; local só o removeu se não mudou nada.
          if (inBase && equal(lMap.get(id), bMap.get(id))) return;
          if (inBase) conflicts.push(`${key}:${id} (removido no servidor e alterado aqui)`);
          merged.push(clone(lMap.get(id)));
        } else if (inRemote && !inLocal) {
          // Aqui removeu o registro; o servidor só o removeu se não mudou nada.
          if (inBase && equal(rMap.get(id), bMap.get(id))) return;
          if (inBase) conflicts.push(`${key}:${id} (removido aqui e alterado no servidor)`);
          merged.push(clone(rMap.get(id)));
        }
      });
      out[key] = merged;
    });

    return { state: out, conflicts };
  }

  function mergeEntity(base, local, remote, conflicts, path) {
    const b = base && typeof base === 'object' ? base : {};
    const l = local && typeof local === 'object' ? local : {};
    const r = remote && typeof remote === 'object' ? remote : {};
    const out = clone(r);
    const fields = Array.from(new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)]));
    fields.forEach((field) => {
      if (field === 'revision' || field === 'updatedAt') return;
      const localChanged = !equal(l[field], b[field]);
      const remoteChanged = !equal(r[field], b[field]);
      if (localChanged && !remoteChanged) out[field] = clone(l[field]);
      else if (localChanged && remoteChanged && !equal(l[field], r[field])) {
        conflicts.push(`${path}.${field}`);
        out[field] = clone(l[field]);
      }
      // Se apenas o remoto mudou, o valor remoto já está em out.
    });
    return out;
  }

  function rememberSaved(state, payload) {
    const revision = Number(payload && payload.revision)
      || Number(state && state.meta && state.meta.revision)
      || syncedRevision + 1;
    const sincronizado = (payload && payload.state) || state;
    syncedRevision = revision;
    syncedState = clone({
      ...sincronizado,
      meta: { ...((sincronizado && sincronizado.meta) || {}), revision }
    });
    return (payload && payload.updatedAt) || null;
  }

  async function saveState(state, options = {}) {
    const body = { state };
    if (!options.force && syncedRevision > 0) body.baseRevision = syncedRevision;
    try {
      const payload = await request('/api/state', { method: 'PUT', body });
      return rememberSaved(state, payload);
    } catch (error) {
      if (error.status !== 409 || !error.payload || !error.payload.state || options.noRetry) throw error;
      const remote = error.payload.state;
      const merged = mergeStates(syncedState, state, remote);
      syncedState = clone(remote);
      syncedRevision = Number(error.payload.revision)
        || Number(remote.meta && remote.meta.revision)
        || syncedRevision;
      notify('merged', { state: merged.state, conflicts: merged.conflicts });
      const payload = await request('/api/state', {
        method: 'PUT',
        body: { state: merged.state, baseRevision: syncedRevision }
      });
      return rememberSaved(merged.state, payload);
    }
  }

  /**
   * Salva no servidor com debounce para não enviar uma requisição a cada
   * tecla digitada. Se uma gravação falhar, a próxima alteração tenta de novo.
   */
  function queueSave(state) {
    if (!online) return;
    try {
      pending = JSON.stringify(state);
    } catch (error) {
      console.warn('Não foi possível preparar os dados para envio.', error);
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 450);
  }

  /** Cancela uma gravação agendada (usada antes de restaurar um backup). */
  function discardPending() {
    clearTimeout(saveTimer);
    saveTimer = null;
    pending = null;
  }

  async function flush() {
    if (saving || pending === null) return;
    saving = true;
    const body = pending;
    pending = null;
    notify('saving');
    try {
      const updatedAt = await saveState(JSON.parse(body));
      notify('saved', { updatedAt });
      if (pending !== null) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flush, 250);
      }
    } catch (error) {
      console.error('Falha ao sincronizar com o banco SQLite.', error);
      notify('error', { error });
      if (error.status !== 401) {
        // Guarda novamente para tentar na próxima alteração.
        if (pending === null) pending = body;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flush, 2500);
      }
    } finally {
      saving = false;
    }
  }

  // ------------------------------------------------------------------
  // Backup e pontos de restauração (modo servidor)
  // ------------------------------------------------------------------
  function backup() {
    return request('/api/backup');
  }

  async function restoreBackup(state) {
    const result = await request('/api/backup/restore', { method: 'POST', body: { state } });
    await loadState();
    return result;
  }

  function snapshots() {
    return request('/api/backup/snapshots');
  }

  function createSnapshot(label) {
    return request('/api/backup/snapshots', { method: 'POST', body: { label } });
  }

  async function restoreSnapshot(id) {
    const result = await request(`/api/backup/snapshots/${encodeURIComponent(id)}/restore`, { method: 'POST', body: {} });
    await loadState();
    return result;
  }

  function deleteSnapshot(id) {
    return request(`/api/backup/snapshots/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async function weather(force = false) {
    return request(`/api/integrations/weather${force ? '?force=1' : ''}`);
  }

  async function market(force = false) {
    return request(`/api/integrations/market${force ? '?force=1' : ''}`);
  }

  async function geocode(city) {
    return request(`/api/integrations/geocode?q=${encodeURIComponent(city)}`);
  }

  function sefazConfig() {
    return request('/api/sefaz/config');
  }

  function saveSefazConfig(values) {
    return request('/api/sefaz/config', { method: 'POST', body: values });
  }

  function removeSefazConfig() {
    return request('/api/sefaz/config', { method: 'DELETE' });
  }

  function sefazStatus() {
    return request('/api/sefaz/status', { method: 'POST', body: {} });
  }

  function sefazConsulta(values) {
    return request('/api/sefaz/consulta', { method: 'POST', body: values });
  }

  function validarChave(chave) {
    return request(`/api/sefaz/validar-chave?chave=${encodeURIComponent(chave)}`);
  }

  function reconciliarNfce(values) {
    return request('/api/sefaz/reconciliar', { method: 'POST', body: values });
  }

  // ------------------------------------------------------------------
  // Administração de usuários e auditoria
  // ------------------------------------------------------------------
  function users() {
    return request('/api/users');
  }

  function createUser(values) {
    return request('/api/users', { method: 'POST', body: values });
  }

  function updateUser(id, values) {
    return request(`/api/users/${encodeURIComponent(id)}`, { method: 'PUT', body: values });
  }

  function deleteUser(id) {
    return request(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  function audit(filtros = {}) {
    const params = new URLSearchParams();
    Object.entries(filtros).forEach(([key, value]) => {
      if (value) params.set(key, String(value));
    });
    const query = params.toString() ? `?${params}` : '';
    return request(`/api/audit${query}`);
  }

  function setSyncHandler(handler) {
    onSync = handler;
  }

  function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
  }

  return {
    detect, status, me, setup, login, logout, changePassword,
    socialProviders, socialStartUrl, socialDemo, saveSocialCredentials,
    loadState, saveState, queueSave, flush, discardPending,
    backup, restoreBackup, snapshots, createSnapshot, restoreSnapshot, deleteSnapshot,
    weather, market, geocode,
    sefazConfig, saveSefazConfig, removeSefazConfig, sefazStatus,
    sefazConsulta, validarChave, reconciliarNfce,
    users, createUser, updateUser, deleteUser, audit,
    isOnline, currentUser, setSyncHandler, setUnauthorizedHandler
  };
})();
