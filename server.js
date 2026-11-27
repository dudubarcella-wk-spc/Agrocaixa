/* ============================================================
   AgroCaixa — servidor local
   - Banco SQLite (node:sqlite)
   - Login do produtor com sessão em cookie HttpOnly
   - API de estado, clima, cotações e geocodificação
   ============================================================ */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dns = require('node:dns');
const https = require('node:https');
const { DatabaseSync } = require('node:sqlite');
const { createSefaz } = require('./sefaz');

// Alguns serviços externos têm IPv6 instável; prefere IPv4 para evitar timeouts.
if (typeof dns.setDefaultResultOrder === 'function') dns.setDefaultResultOrder('ipv4first');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = process.env.AGROCAIXA_DB || path.join(DATA_DIR, 'agrocaixa.db');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const SESSION_COOKIE = 'agrocaixa_session';
const OAUTH_STATE_SECONDS = 10 * 60;
const OAUTH_KEY_PATH = path.join(DATA_DIR, '.oauth-key');
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MAX_BODY = 6 * 1024 * 1024;
const LOGIN_WINDOW = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 6;

// Banco, chaves e certificados ficam acessíveis apenas ao dono da conta.
process.umask(0o077);
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

/** Corrige permissões de instalações antigas (644/755) para 600/700. */
function restrictPermissions() {
  try { fs.chmodSync(DATA_DIR, 0o700); } catch { /* pasta ainda não existe */ }
  for (const file of [
    DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`,
    OAUTH_KEY_PATH, path.join(DATA_DIR, '.sefaz-key')
  ]) {
    try { fs.chmodSync(file, 0o600); } catch { /* criado depois ou inexistente */ }
  }
}
restrictPermissions();

// ------------------------------------------------------------------
// Esquema do estado (uma tabela por coleção)
// ------------------------------------------------------------------
const COLLECTIONS = {
  talhoes: {
    fields: {
      nome: 'TEXT', cultura: 'TEXT', safra: 'TEXT', dataPlantio: 'TEXT',
      hectares: 'REAL', produtividade: 'REAL', precoSaca: 'REAL',
      custoSementes: 'REAL', custoAgrotoxicos: 'REAL', custoOutros: 'REAL', obs: 'TEXT'
    }
  },
  safras: {
    fields: {
      nome: 'TEXT', cultura: 'TEXT', hectares: 'REAL', produtividade: 'REAL',
      precoSaca: 'REAL', custoSementes: 'REAL', custoAgrotoxicos: 'REAL',
      custoOutros: 'REAL', obs: 'TEXT'
    }
  },
  bovinos: {
    fields: {
      nome: 'TEXT', categoria: 'TEXT', quantidade: 'INTEGER', pesoEntrada: 'REAL',
      pesoAtual: 'REAL', dataEntrada: 'TEXT', dataPesagem: 'TEXT', precoArroba: 'REAL',
      rendimento: 'REAL', aquisicao: 'REAL', racao: 'REAL', agua: 'REAL',
      suplemento: 'REAL', medicamento: 'REAL', veterinario: 'REAL', obs: 'TEXT'
    }
  },
  ovinos: {
    fields: {
      nome: 'TEXT', categoria: 'TEXT', quantidade: 'INTEGER', pesoEntrada: 'REAL',
      pesoAtual: 'REAL', dataEntrada: 'TEXT', dataPesagem: 'TEXT', precoArroba: 'REAL',
      rendimento: 'REAL', aquisicao: 'REAL', racao: 'REAL', agua: 'REAL',
      suplemento: 'REAL', medicamento: 'REAL', veterinario: 'REAL', obs: 'TEXT'
    }
  },
  maquinas: {
    fields: {
      nome: 'TEXT', abrev: 'TEXT', ano: 'INTEGER', ultimaRevisao: 'TEXT',
      combustivel: 'REAL', capacidade: 'REAL', horimetro: 'REAL', obs: 'TEXT',
      intervaloHoras: 'REAL', intervaloDias: 'INTEGER'
    }
  },
  abastecimentos: {
    fields: {
      maquinaId: 'TEXT', data: 'TEXT', litros: 'REAL', precoLitro: 'REAL', horimetro: 'REAL'
    }
  },
  manutencoes: {
    fields: {
      maquinaId: 'TEXT', tipo: 'TEXT', descricao: 'TEXT', status: 'TEXT',
      abertura: 'TEXT', conclusao: 'TEXT', horimetro: 'REAL', horimetroConclusao: 'REAL',
      custoPecas: 'REAL', custoMaoObra: 'REAL', responsavel: 'TEXT',
      notaFiscal: 'TEXT', observacao: 'TEXT'
    }
  },
  despesas: {
    fields: {
      data: 'TEXT', categoria: 'TEXT', descricao: 'TEXT', valor: 'REAL', centro: 'TEXT',
      nfceChave: 'TEXT'
    }
  },
  notas: {
    fields: {
      chave: 'TEXT', numero: 'TEXT', serie: 'TEXT', modelo: 'TEXT', dataEmissao: 'TEXT',
      emitente: 'TEXT', cnpj: 'TEXT', valor: 'REAL', situacao: 'TEXT', codigoSituacao: 'TEXT',
      protocolo: 'TEXT', cfop: 'TEXT', csosn: 'TEXT', despesaId: 'TEXT', observacao: 'TEXT'
    }
  },
  boletos: {
    fields: {
      descricao: 'TEXT', fornecedor: 'TEXT', valor: 'REAL', vencimento: 'TEXT',
      observacao: 'TEXT', status: 'TEXT', pagoEm: 'TEXT'
    }
  },
  contratos: {
    fields: {
      tipo: 'TEXT', produto: 'TEXT', quantidade: 'REAL', unidade: 'TEXT',
      preco: 'REAL', dataContrato: 'TEXT', dataEntrega: 'TEXT', parte: 'TEXT',
      status: 'TEXT', safra: 'TEXT', observacao: 'TEXT',
      recebidoEm: 'TEXT', valorRecebido: 'REAL', notaFiscal: 'TEXT'
    }
  },
  checklists: {
    fields: {
      titulo: 'TEXT', categoria: 'TEXT', data: 'TEXT', responsavel: 'TEXT',
      itens: 'JSON', observacao: 'TEXT'
    }
  },
  lancamentos: {
    fields: {
      data: 'TEXT', tipo: 'TEXT', descricao: 'TEXT', categoria: 'TEXT',
      valor: 'REAL', recorrencia: 'TEXT', ate: 'TEXT', observacao: 'TEXT'
    }
  },
  insumos: {
    fields: {
      nome: 'TEXT', categoria: 'TEXT', unidade: 'TEXT', quantidade: 'REAL',
      quantidadeMinima: 'REAL', precoUnitario: 'REAL', validade: 'TEXT',
      fornecedor: 'TEXT', local: 'TEXT', observacao: 'TEXT', atualizadoEm: 'TEXT'
    }
  },
  movimentosInsumos: {
    fields: {
      insumoId: 'TEXT', tipo: 'TEXT', quantidade: 'REAL', data: 'TEXT',
      notaFiscal: 'TEXT', origem: 'TEXT', destino: 'TEXT', observacao: 'TEXT',
      precoUnitario: 'REAL', atualizadoEm: 'TEXT'
    }
  }
};

// Campos JSON são gravados como texto e devolvidos como array/objeto.
const isJsonField = (type) => type === 'JSON';

// ------------------------------------------------------------------
// Perfis e permissões
// ------------------------------------------------------------------
const ROLES = ['admin', 'gestor', 'operador', 'contador', 'leitura', 'demo'];
const PERMISSIONS = {
  admin: ['*'],
  gestor: ['state.write', 'backup.read', 'backup.write', 'audit.read', 'settings.write'],
  operador: ['state.write', 'backup.read'],
  contador: ['state.write', 'backup.read', 'audit.read'],
  leitura: ['backup.read'],
  demo: ['state.write', 'backup.read', 'backup.write']
};

function validRole(value) {
  return ROLES.includes(String(value || ''));
}

function can(user, permission) {
  if (!user || !user.active) return false;
  const granted = PERMISSIONS[user.role || 'leitura'] || [];
  return granted.includes('*') || granted.includes(permission);
}

/** Demo pode vir do login social (coluna demo) ou de um usuário local com perfil demo. */
function isDemoUser(user) {
  return Boolean(user && (user.demo || user.role === 'demo'));
}

db.exec(`
  CREATE TABLE IF NOT EXISTS meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    farmName TEXT NOT NULL DEFAULT 'Minha Fazenda',
    owner TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    latitude REAL,
    longitude REAL,
    carNumero TEXT NOT NULL DEFAULT '',
    areaTotal REAL NOT NULL DEFAULT 0,
    areaProdutiva REAL NOT NULL DEFAULT 0,
    areaAPP REAL NOT NULL DEFAULT 0,
    areaRL REAL NOT NULL DEFAULT 0,
    areaVegetacao REAL NOT NULL DEFAULT 0,
    areaILP REAL NOT NULL DEFAULT 0,
    certificacoes TEXT NOT NULL DEFAULT '',
    saldoInicial REAL NOT NULL DEFAULT 0,
    saldoInicialEm TEXT NOT NULL DEFAULT '',
    horizonteDias INTEGER NOT NULL DEFAULT 90,
    alertaDias INTEGER NOT NULL DEFAULT 15,
    demo INTEGER NOT NULL DEFAULT 0,
    revision INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    active INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL,
    lastLoginAt TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    tokenHash TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    expiresAt TEXT NOT NULL,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expiresAt);

  CREATE TABLE IF NOT EXISTS social_credentials (
    provider TEXT PRIMARY KEY,
    clientId TEXT NOT NULL DEFAULT '',
    secretEnc TEXT NOT NULL DEFAULT '',
    extraEnc TEXT NOT NULL DEFAULT '',
    demo INTEGER NOT NULL DEFAULT 0,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT);
`);

Object.entries(COLLECTIONS).forEach(([name, def]) => {
  const columns = Object.entries(def.fields)
    .map(([field, type]) => `${field} ${isJsonField(type) ? 'TEXT' : type}`)
    .join(', ');
  db.exec(`CREATE TABLE IF NOT EXISTS ${name} (id TEXT PRIMARY KEY${columns ? `, ${columns}` : ''})`);
});

// Garante colunas novas em bancos criados por versões anteriores.
function ensureColumn(table, column, type) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!rows.some((row) => row.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}
ensureColumn('meta', 'latitude', 'REAL');
ensureColumn('meta', 'longitude', 'REAL');
ensureColumn('despesas', 'nfceChave', 'TEXT');
ensureColumn('users', 'provider', "TEXT NOT NULL DEFAULT 'local'");
ensureColumn('users', 'providerId', 'TEXT');
ensureColumn('users', 'email', 'TEXT');
ensureColumn('users', 'demo', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('meta', 'carNumero', "TEXT NOT NULL DEFAULT ''");
ensureColumn('meta', 'areaTotal', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'areaProdutiva', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'areaAPP', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'areaRL', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'areaVegetacao', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'areaILP', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'certificacoes', "TEXT NOT NULL DEFAULT ''");
ensureColumn('meta', 'saldoInicial', 'REAL NOT NULL DEFAULT 0');
ensureColumn('meta', 'saldoInicialEm', "TEXT NOT NULL DEFAULT ''");
ensureColumn('meta', 'horizonteDias', 'INTEGER NOT NULL DEFAULT 90');
ensureColumn('meta', 'alertaDias', 'INTEGER NOT NULL DEFAULT 15');
ensureColumn('meta', 'revision', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('contratos', 'recebidoEm', "TEXT NOT NULL DEFAULT ''");
ensureColumn('contratos', 'valorRecebido', 'REAL NOT NULL DEFAULT 0');
ensureColumn('contratos', 'notaFiscal', "TEXT NOT NULL DEFAULT ''");
ensureColumn('maquinas', 'intervaloHoras', 'REAL NOT NULL DEFAULT 250');
ensureColumn('maquinas', 'intervaloDias', 'INTEGER NOT NULL DEFAULT 365');
ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'leitura'");
ensureColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');
db.prepare("UPDATE users SET role = 'demo', demo = 1 WHERE demo = 1 OR role = 'demo'").run();
db.prepare("UPDATE users SET demo = 0 WHERE role <> 'demo'").run();
db.prepare("UPDATE users SET active = 1 WHERE active IS NULL").run();
if (!db.prepare("SELECT 1 FROM users WHERE demo = 0 AND role <> 'demo' AND active = 1 AND role = 'admin' LIMIT 1").get()) {
  const primeiro = db.prepare("SELECT id FROM users WHERE demo = 0 AND role <> 'demo' ORDER BY createdAt LIMIT 1").get();
  if (primeiro) db.prepare("UPDATE users SET role = 'admin', active = 1 WHERE id = ?").run(primeiro.id);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    userId TEXT,
    userName TEXT NOT NULL,
    userDemo INTEGER NOT NULL DEFAULT 0,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entityId TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    diff TEXT NOT NULL DEFAULT '[]',
    createdAt TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(createdAt DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(userId, createdAt DESC);

  CREATE TABLE IF NOT EXISTS backups (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    demo INTEGER NOT NULL DEFAULT 0,
    label TEXT NOT NULL,
    data TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_backups_user ON backups(userId, createdAt);

  CREATE TABLE IF NOT EXISTS demo_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
`);

const sefaz = createSefaz({ db, dataDir: DATA_DIR, env: process.env });

const stmts = {};
Object.entries(COLLECTIONS).forEach(([name, def]) => {
  const fields = Object.keys(def.fields);
  stmts[name] = {
    insert: db.prepare(
      `INSERT OR REPLACE INTO ${name} (id${fields.length ? `, ${fields.join(', ')}` : ''})
       VALUES (${Array(fields.length + 1).fill('?').join(', ')})`
    ),
    select: db.prepare(`SELECT * FROM ${name}`),
    clear: db.prepare(`DELETE FROM ${name}`)
  };
});

const META_FIELDS = [
  'farmName', 'owner', 'city', 'latitude', 'longitude',
  'carNumero', 'areaTotal', 'areaProdutiva', 'areaAPP', 'areaRL',
  'areaVegetacao', 'areaILP', 'certificacoes',
  'saldoInicial', 'saldoInicialEm', 'horizonteDias', 'alertaDias',
  'demo', 'createdAt', 'updatedAt', 'revision'
];
const metaInsert = db.prepare(`
  INSERT OR REPLACE INTO meta
    (id, ${META_FIELDS.join(', ')})
  VALUES (1, ${META_FIELDS.map(() => '?').join(', ')})
`);
const metaSelect = db.prepare('SELECT * FROM meta WHERE id = 1');
const metaClear = db.prepare('DELETE FROM meta');

// ------------------------------------------------------------------
// Utilidades HTTP
// ------------------------------------------------------------------
function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw httpError(413, 'Os dados enviados são grandes demais.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw httpError(400, 'O corpo da requisição não é um JSON válido.');
  }
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index < 0) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  });
  return out;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function isLoopbackAddress(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

/**
 * Requisições feitas na própria máquina.
 *
 * Atrás de um proxy local (Caddy/nginx), o socket sempre parece loopback. Nesse
 * caso usamos o X-Forwarded-For informado pelo proxy. A última entrada é a
 * que o proxy viu — a primeira pode ter sido forjada pelo cliente.
 */
function isLoopback(req) {
  const remote = String(req.socket.remoteAddress || '');
  if (!isLoopbackAddress(remote)) return false;
  const encaminhados = String(req.headers['x-forwarded-for'] || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!encaminhados.length) return true;
  return isLoopbackAddress(encaminhados[encaminhados.length - 1]);
}

function cookieHeader(req, token, maxAge) {
  const secure = req.socket.encrypted || String(req.headers['x-forwarded-proto']).includes('https');
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// ------------------------------------------------------------------
// Senhas e sessões
// ------------------------------------------------------------------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, N, r, p, salt, hash] = String(stored || '').split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function publicUser(row) {
  return row ? {
    id: row.id, name: row.name, username: row.username,
    provider: row.provider || 'local', email: row.email || '',
    role: validRole(row.role) ? row.role : 'leitura',
    active: row.active == null ? true : Boolean(row.active),
    demo: isDemoUser(row),
    createdAt: row.createdAt, lastLoginAt: row.lastLoginAt || null
  } : null;
}

// ------------------------------------------------------------------
// Login com Google/Apple (OAuth 2.0 + OIDC, PKCE)
// ------------------------------------------------------------------
const SOCIAL_PROVIDERS = {
  google: {
    label: 'Google',
    authorize: process.env.AGROCAIXA_GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    token: process.env.AGROCAIXA_GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    jwks: process.env.AGROCAIXA_GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    scope: 'openid email profile'
  },
  apple: {
    label: 'Apple',
    authorize: process.env.AGROCAIXA_APPLE_AUTH_URL || 'https://appleid.apple.com/auth/authorize',
    token: process.env.AGROCAIXA_APPLE_TOKEN_URL || 'https://appleid.apple.com/auth/token',
    jwks: process.env.AGROCAIXA_APPLE_JWKS_URL || 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
    scope: 'name email'
  }
};

function oauthKey() {
  if (!fs.existsSync(OAUTH_KEY_PATH)) fs.writeFileSync(OAUTH_KEY_PATH, crypto.randomBytes(32), { mode: 0o600 });
  try { fs.chmodSync(OAUTH_KEY_PATH, 0o600); } catch { /* ignora */ }
  return fs.readFileSync(OAUTH_KEY_PATH);
}

function encryptSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', oauthKey(), iv);
  const body = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${body.toString('base64')}`;
}

function decryptSecret(value) {
  try {
    const [version, iv, tag, body] = String(value || '').split(':');
    if (version !== 'v1') return '';
    const decipher = crypto.createDecipheriv('aes-256-gcm', oauthKey(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

function socialConfig(id) {
  const base = SOCIAL_PROVIDERS[id];
  if (!base) return null;
  const row = db.prepare('SELECT * FROM social_credentials WHERE provider = ?').get(id);
  const prefix = id === 'google' ? 'GOOGLE' : 'APPLE';
  let extra = {};
  try { extra = JSON.parse(decryptSecret(row && row.extraEnc) || '{}') || {}; } catch { /* ignora */ }
  const clientId = String((row && row.clientId) || process.env[`${prefix}_CLIENT_ID`] || '').trim();
  const secret = String(decryptSecret(row && row.secretEnc) || process.env[`${prefix}_CLIENT_SECRET`] || '');
  const teamId = String(extra.teamId || process.env.APPLE_TEAM_ID || '').trim();
  const keyId = String(extra.keyId || process.env.APPLE_KEY_ID || '').trim();
  let privateKey = String(extra.privateKey || '').trim();
  if (!privateKey && process.env.APPLE_PRIVATE_KEY_PATH) {
    try { privateKey = fs.readFileSync(process.env.APPLE_PRIVATE_KEY_PATH, 'utf8'); } catch { /* ignora */ }
  }
  // Google aceita cliente "Desktop" sem secret; Apple exige JWT assinado.
  const configured = Boolean(clientId && (id !== 'apple' || (teamId && keyId && privateKey)));
  const demo = !configured && String(process.env.AGROCAIXA_SOCIAL_DEMO || '1') !== '0';
  return { ...base, id, clientId, secret, teamId, keyId, privateKey, configured, demo };
}

function publicProvider(id) {
  const conf = socialConfig(id);
  if (!conf) return null;
  const clientId = conf.clientId;
  const masked = clientId
    ? (clientId.length > 12 ? `${clientId.slice(0, 6)}…${clientId.slice(-4)}` : clientId)
    : '';
  return {
    id, label: conf.label, configured: conf.configured, demo: conf.demo,
    clientId: masked, needsSecret: id === 'apple'
  };
}

/**
 * Estado OAuth guardado só na memória do servidor e usado uma única vez.
 * Vai para o provedor apenas como um identificador opaco: o code_verifier
 * do PKCE nunca aparece na URL e não pode ser capturado junto com o code.
 */
const oauthStates = new Map();

function createOAuthState(payload) {
  const now = Date.now();
  for (const [key, value] of oauthStates) {
    if (now - Number(value.at || 0) > OAUTH_STATE_SECONDS * 1000) oauthStates.delete(key);
  }
  const id = crypto.randomBytes(32).toString('base64url');
  oauthStates.set(id, { ...payload, at: now });
  return id;
}

function consumeOAuthState(id) {
  const key = String(id || '');
  const saved = oauthStates.get(key);
  if (!saved) return {};
  oauthStates.delete(key); // impede repetição do mesmo retorno
  if (Date.now() - Number(saved.at || 0) > OAUTH_STATE_SECONDS * 1000) return {};
  return saved;
}

function localBase(req) {
  const override = String(process.env.AGROCAIXA_BASE_URL || '').replace(/\/+$/, '');
  if (override) return override;
  return `http://${String(req.headers.host || `127.0.0.1:${PORT}`)}`;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw httpError(413, 'Os dados enviados são grandes demais.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function postForm(url, params) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(12000)
  });
  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* resposta não JSON */ }
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error || `Falha ao trocar o código (${response.status}).`);
  }
  return data;
}

const jwksCache = new Map();

async function jwksFor(conf) {
  const cached = jwksCache.get(conf.id);
  if (cached && Date.now() - cached.at < 3600_000) return cached.jwks;
  const response = await fetch(conf.jwks, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Não foi possível buscar as chaves do provedor.');
  const jwks = await response.json();
  if (!Array.isArray(jwks.keys) || !jwks.keys.length) throw new Error('O provedor não informou chaves válidas.');
  jwksCache.set(conf.id, { jwks, at: Date.now() });
  return jwks;
}

function verifyIdToken(conf, token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('O provedor não devolveu um token de identidade válido.');
  let header, claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('O token de identidade está corrompido.');
  }
  if (header.alg !== 'RS256') throw new Error('Algoritmo do token não suportado.');
  return jwksFor(conf).then((jwks) => {
    const jwk = jwks.keys.find((key) => key.kid === header.kid) || jwks.keys[0];
    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const valid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url')
    );
    if (!valid) throw new Error('Assinatura do token de identidade inválida.');
    const now = Math.floor(Date.now() / 1000);
    if (!claims.exp || claims.exp + 60 < now) throw new Error('O token de identidade expirou.');
    if (!conf.issuers.includes(claims.iss)) throw new Error('Emissor do token não reconhecido.');
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audience.includes(conf.clientId)) throw new Error('O token não foi emitido para este aplicativo.');
    if (!claims.sub) throw new Error('O token não identificou a conta.');
    return claims;
  });
}

function appleClientSecret(conf) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: conf.keyId };
  const payload = {
    iss: conf.teamId, iat: now, exp: now + 300,
    aud: 'https://appleid.apple.com', sub: conf.clientId
  };
  const input = `${Buffer.from(JSON.stringify(header)).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  const signature = crypto.sign('SHA256', Buffer.from(input), {
    key: conf.privateKey, dsaEncoding: 'ieee-p1363'
  });
  return `${input}.${signature.toString('base64url')}`;
}

function upsertSocialUser(conf, claims, nameHint = '', { demo = false } = {}) {
  const subject = String(claims.sub || '');
  if (!subject) throw new Error('A conta do provedor não pôde ser identificada.');
  const providerId = sha256(`${conf.id}:${subject}`);
  const username = `${conf.id}_${providerId.slice(0, 16)}`;
  const email = String(claims.email || '').trim().toLowerCase();
  const name = String(nameHint || claims.name || email.split('@')[0] || `Conta ${conf.label}`)
    .trim().slice(0, 120) || `Conta ${conf.label}`;
  const now = new Date().toISOString();
  let user = db.prepare('SELECT * FROM users WHERE provider = ? AND providerId = ?').get(conf.id, providerId);
  if (user) {
    db.prepare(`UPDATE users SET name = ?, email = ?, lastLoginAt = ?, demo = ?,
      role = CASE WHEN ? = 1 THEN 'demo' WHEN role = 'demo' THEN 'leitura' ELSE role END WHERE id = ?`)
      .run(name, email || user.email || '', now, demo ? 1 : 0, demo ? 1 : 0, user.id);
  } else {
    const id = crypto.randomUUID();
    const total = Number(db.prepare("SELECT COUNT(*) AS total FROM users WHERE demo = 0 AND role <> 'demo'").get().total);
    const role = demo ? 'demo' : total === 0 ? 'admin' : 'leitura';
    db.prepare(`INSERT INTO users
      (id, name, username, passwordHash, role, active, createdAt, lastLoginAt, provider, providerId, email, demo)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`)
      .run(id, name, username, hashPassword(crypto.randomUUID()), role, now, now, conf.id, providerId, email, demo ? 1 : 0);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }
  return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
}

function socialRedirect(res, params = {}, cookie = '') {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value) query.set(key, String(value)); });
  res.writeHead(302, {
    Location: `/${query.toString() ? `?${query}` : ''}`,
    'Cache-Control': 'no-store',
    ...(cookie ? { 'Set-Cookie': cookie } : {})
  });
  res.end();
}

function currentUser(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return null;
  const hash = sha256(token);
  const row = db.prepare(`
    SELECT u.*, s.expiresAt
    FROM sessions s JOIN users u ON u.id = s.userId
    WHERE s.tokenHash = ?
  `).get(hash);
  if (!row) return null;
  if (Date.parse(row.expiresAt) <= Date.now() || !row.active) {
    db.prepare('DELETE FROM sessions WHERE tokenHash = ?').run(hash);
    return null;
  }
  return row;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_SECONDS * 1000);
  db.prepare('DELETE FROM sessions WHERE expiresAt < ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (tokenHash, userId, createdAt, expiresAt) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, now.toISOString(), expires.toISOString());
  return token;
}

function requireAuth(req, res) {
  const user = currentUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Faça login para acessar os dados da fazenda.' });
    return null;
  }
  return user;
}

function requirePermission(req, res, permission, message) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!can(user, permission)) {
    sendJson(res, 403, { error: message || 'Seu perfil não tem permissão para esta ação.' });
    return null;
  }
  return user;
}

/** Confere de novo depois de aguardar o corpo: a sessão pode ter sido revogada nesse intervalo. */
function revalidateUser(req, res, permission) {
  const fresh = currentUser(req);
  if (!fresh) {
    sendJson(res, 401, { error: 'A sessão foi encerrada durante a requisição.' });
    return null;
  }
  if (permission && !can(fresh, permission)) {
    sendJson(res, 403, { error: 'Seu acesso foi alterado durante a requisição.' });
    return null;
  }
  return fresh;
}

// Limite simples de tentativas de login por usuário/IP.
const loginAttempts = new Map();

function attemptBlock(userKey) {
  const record = loginAttempts.get(userKey);
  if (!record) return 0;
  const now = Date.now();
  if (record.blockedUntil > now) return Math.ceil((record.blockedUntil - now) / 60000);
  if (now - record.first > LOGIN_WINDOW) loginAttempts.delete(userKey);
  return 0;
}

function registerFailure(userKey) {
  const now = Date.now();
  const record = loginAttempts.get(userKey) || { count: 0, first: now, blockedUntil: 0 };
  if (now - record.first > LOGIN_WINDOW) {
    record.count = 0;
    record.first = now;
  }
  record.count += 1;
  if (record.count >= LOGIN_MAX_FAILS) record.blockedUntil = now + LOGIN_WINDOW;
  loginAttempts.set(userKey, record);
}

// ------------------------------------------------------------------
// Leitura e gravação do estado no SQLite
// ------------------------------------------------------------------
function mapRow(def, row) {
  const out = { id: row.id };
  Object.entries(def.fields).forEach(([field, type]) => {
    const value = row[field];
    if (isJsonField(type)) {
      try { out[field] = value ? JSON.parse(value) : []; }
      catch { out[field] = []; }
    } else if (type === 'TEXT') out[field] = value == null ? '' : String(value);
    else out[field] = value == null ? 0 : Number(value);
  });
  return out;
}

function readState() {
  const meta = metaSelect.get();
  if (!meta) return null;
  const state = {
    meta: {
      farmName: meta.farmName || 'Minha Fazenda',
      owner: meta.owner || '',
      city: meta.city || '',
      latitude: meta.latitude == null ? null : Number(meta.latitude),
      longitude: meta.longitude == null ? null : Number(meta.longitude),
      carNumero: meta.carNumero || '',
      areaTotal: Number(meta.areaTotal) || 0,
      areaProdutiva: Number(meta.areaProdutiva) || 0,
      areaAPP: Number(meta.areaAPP) || 0,
      areaRL: Number(meta.areaRL) || 0,
      areaVegetacao: Number(meta.areaVegetacao) || 0,
      areaILP: Number(meta.areaILP) || 0,
      certificacoes: meta.certificacoes || '',
      saldoInicial: Number(meta.saldoInicial) || 0,
      saldoInicialEm: meta.saldoInicialEm || '',
      horizonteDias: Number(meta.horizonteDias) || 90,
      alertaDias: Number(meta.alertaDias) || 15,
      demo: Boolean(meta.demo),
      revision: Number(meta.revision) || 1,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt
    }
  };
  Object.entries(COLLECTIONS).forEach(([name, def]) => {
    state[name] = stmts[name].select.all().map((row) => mapRow(def, row));
  });
  return state;
}

function writeState(state) {
  if (!state || typeof state !== 'object' || !state.meta || typeof state.meta !== 'object') {
    throw httpError(400, 'Estado inválido: o objeto meta é obrigatório.');
  }
  const now = new Date().toISOString();
  const meta = state.meta;
  db.exec('BEGIN IMMEDIATE');
  try {
    // A revisão é controlada pelo servidor: o cliente nunca a escolhe.
    const linhaAtual = metaSelect.get();
    const atual = Number(linhaAtual && linhaAtual.revision) || 0;
    const proxima = atual + 1;
    metaClear.run();
    metaInsert.run(
      String(meta.farmName || 'Minha Fazenda'),
      String(meta.owner || ''),
      String(meta.city || ''),
      Number.isFinite(Number(meta.latitude)) ? Number(meta.latitude) : null,
      Number.isFinite(Number(meta.longitude)) ? Number(meta.longitude) : null,
      String(meta.carNumero || ''),
      Number.isFinite(Number(meta.areaTotal)) ? Number(meta.areaTotal) : 0,
      Number.isFinite(Number(meta.areaProdutiva)) ? Number(meta.areaProdutiva) : 0,
      Number.isFinite(Number(meta.areaAPP)) ? Number(meta.areaAPP) : 0,
      Number.isFinite(Number(meta.areaRL)) ? Number(meta.areaRL) : 0,
      Number.isFinite(Number(meta.areaVegetacao)) ? Number(meta.areaVegetacao) : 0,
      Number.isFinite(Number(meta.areaILP)) ? Number(meta.areaILP) : 0,
      String(meta.certificacoes || ''),
      Number.isFinite(Number(meta.saldoInicial)) ? Number(meta.saldoInicial) : 0,
      String(meta.saldoInicialEm || ''),
      Number.isFinite(Number(meta.horizonteDias)) && Number(meta.horizonteDias) > 0 ? Number(meta.horizonteDias) : 90,
      Number.isFinite(Number(meta.alertaDias)) && Number(meta.alertaDias) > 0 ? Number(meta.alertaDias) : 15,
      meta.demo ? 1 : 0,
      meta.createdAt || now,
      now,
      proxima
    );

    Object.entries(COLLECTIONS).forEach(([name, def]) => {
      stmts[name].clear.run();
      const rows = Array.isArray(state[name]) ? state[name] : [];
      const fields = Object.keys(def.fields);
      rows.forEach((entity) => {
        if (!entity || typeof entity !== 'object' || !entity.id) return;
        const values = [String(entity.id)];
        fields.forEach((field) => {
          const type = def.fields[field];
          if (isJsonField(type)) values.push(JSON.stringify(entity[field] ?? []));
          else if (type === 'TEXT') values.push(entity[field] == null ? '' : String(entity[field]));
          else {
            const number = Number(entity[field]);
            values.push(Number.isFinite(number) ? number : 0);
          }
        });
        stmts[name].insert.run(...values);
      });
    });

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return now;
}

// ------------------------------------------------------------------
// Trilha de auditoria: diff semântico entre dois estados
// ------------------------------------------------------------------
function normalizeMetaForDiff(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
  return {
    farmName: String(meta.farmName || 'Minha Fazenda'),
    owner: String(meta.owner || ''),
    city: String(meta.city || ''),
    latitude: meta.latitude == null ? null : number(meta.latitude, null),
    longitude: meta.longitude == null ? null : number(meta.longitude, null),
    carNumero: String(meta.carNumero || ''),
    areaTotal: number(meta.areaTotal, 0),
    areaProdutiva: number(meta.areaProdutiva, 0),
    areaAPP: number(meta.areaAPP, 0),
    areaRL: number(meta.areaRL, 0),
    areaVegetacao: number(meta.areaVegetacao, 0),
    areaILP: number(meta.areaILP, 0),
    certificacoes: String(meta.certificacoes || ''),
    saldoInicial: number(meta.saldoInicial, 0),
    saldoInicialEm: String(meta.saldoInicialEm || ''),
    horizonteDias: number(meta.horizonteDias, 90),
    alertaDias: number(meta.alertaDias, 15),
    demo: Boolean(meta.demo)
  };
}

function normalizeForDiff(state) {
  if (!state || typeof state !== 'object' || !state.meta) return null;
  const out = { meta: normalizeMetaForDiff(state.meta) };
  Object.entries(COLLECTIONS).forEach(([name, def]) => {
    const rows = Array.isArray(state[name]) ? state[name] : [];
    out[name] = rows.map((entity) => {
      const row = { id: String((entity && entity.id) || '') };
      Object.entries(def.fields).forEach(([field, type]) => {
        const value = entity ? entity[field] : undefined;
        if (type === 'JSON') row[field] = JSON.stringify(value ?? []);
        else if (type === 'TEXT') row[field] = String(value ?? '');
        else row[field] = Number.isFinite(Number(value)) ? Number(value) : 0;
      });
      return row;
    }).filter((row) => row.id).sort((a, b) => a.id.localeCompare(b.id));
  });
  return out;
}

function diffStates(before, after) {
  const a = normalizeForDiff(before);
  const b = normalizeForDiff(after);
  if (!a || !b) return [];
  const changes = [];
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  const metaFields = new Set([...Object.keys(a.meta), ...Object.keys(b.meta)]);
  const metaDiff = {};
  metaFields.forEach((field) => {
    if (!same(a.meta[field], b.meta[field])) {
      metaDiff[field] = { from: a.meta[field] ?? null, to: b.meta[field] ?? null };
    }
  });
  if (Object.keys(metaDiff).length) {
    changes.push({ entity: 'meta', entityId: '1', action: 'updated', fields: metaDiff });
  }

  Object.keys(COLLECTIONS).forEach((name) => {
    const antes = new Map(a[name].map((row) => [row.id, row]));
    const depois = new Map(b[name].map((row) => [row.id, row]));
    depois.forEach((row, id) => {
      if (!antes.has(id)) {
        const fields = {};
        Object.keys(row).forEach((field) => {
          if (field !== 'id') fields[field] = { from: null, to: row[field] };
        });
        changes.push({ entity: name, entityId: id, action: 'added', fields });
        return;
      }
      const fields = {};
      Object.keys(row).forEach((field) => {
        if (field === 'id' || same(antes.get(id)[field], row[field])) return;
        fields[field] = { from: antes.get(id)[field], to: row[field] };
      });
      if (Object.keys(fields).length) {
        changes.push({ entity: name, entityId: id, action: 'updated', fields });
      }
    });
    antes.forEach((row, id) => {
      if (!depois.has(id)) changes.push({ entity: name, entityId: id, action: 'removed', fields: {} });
    });
  });
  return changes;
}

const ENTITY_LABELS = {
  meta: 'Configurações', talhoes: 'Talhões', safras: 'Safras', bovinos: 'Bovinos',
  ovinos: 'Ovinos', maquinas: 'Máquinas', abastecimentos: 'Abastecimentos',
  manutencoes: 'Manutenções',
  despesas: 'Despesas', notas: 'Notas', boletos: 'Boletos',
  contratos: 'Contratos', checklists: 'Checklists', lancamentos: 'Lançamentos',
  insumos: 'Insumos', movimentosInsumos: 'Movimentações de estoque'
};

function describeChanges(changes) {
  const counts = new Map();
  changes.forEach((change) => {
    const key = `${change.action}:${change.entity}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const verbos = { added: 'incluiu', updated: 'alterou', removed: 'excluiu' };
  const partes = Array.from(counts.entries()).map(([key, total]) => {
    const [action, entity] = key.split(':');
    return `${verbos[action] || 'alterou'} ${total} ${ENTITY_LABELS[entity] || entity}`;
  });
  return partes.slice(0, 4).join(', ') + (partes.length > 4 ? ` e mais ${partes.length - 4} grupo(s)` : '');
}

function recordAudit(user, action, options = {}) {
  try {
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO audit_log
      (id, userId, userName, userDemo, action, entity, entityId, summary, diff, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      user && user.id ? String(user.id) : '',
      String((user && user.name) || 'Sistema'),
      isDemoUser(user) ? 1 : 0,
      String(action || 'ação').slice(0, 120),
      String(options.entity || 'sistema').slice(0, 60),
      String(options.entityId || '').slice(0, 120),
      String(options.summary || '').slice(0, 500),
      JSON.stringify(Array.isArray(options.diff) ? options.diff : []),
      now
    );
  } catch (error) {
    console.warn('Não foi possível registrar a auditoria:', error.message);
  }
}

function auditStateChange(user, before, after, action) {
  const changes = diffStates(before, after);
  if (!changes.length) return;
  recordAudit(user, action || 'salvou alterações nos dados', {
    entity: 'dados',
    summary: describeChanges(changes),
    diff: changes
  });
}

// ------------------------------------------------------------------
// Modo demonstração: estado isolado, nunca toca nos dados reais
// ------------------------------------------------------------------
function readDemoState() {
  const row = db.prepare('SELECT data FROM demo_state WHERE id = 1').get();
  if (!row) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}

function writeDemoState(state) {
  if (!state || typeof state !== 'object' || !state.meta || typeof state.meta !== 'object') {
    throw httpError(400, 'Estado inválido: o objeto meta é obrigatório.');
  }
  const now = new Date().toISOString();
  const anterior = readDemoState();
  const revisao = (Number(anterior && anterior.meta && anterior.meta.revision) || 0) + 1;
  const snapshot = { ...state, meta: { ...state.meta, demo: true, revision: revisao, updatedAt: now } };
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > MAX_BODY) throw httpError(413, 'Os dados enviados são grandes demais.');
  db.prepare(`INSERT INTO demo_state (id, data, updatedAt) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updatedAt = excluded.updatedAt`)
    .run(serialized, now);
  return now;
}

/** Usuário de demonstração lê e grava em um banco de exemplo separado. */
function readStateFor(user) {
  return isDemoUser(user) ? readDemoState() : readState();
}

function writeStateFor(user, state) {
  return isDemoUser(user) ? writeDemoState(state) : writeState(state);
}

// ------------------------------------------------------------------
// Backups com pontos de restauração (o arquivo .json continua disponível)
// ------------------------------------------------------------------
const MAX_SNAPSHOTS = 12;

function snapshotPublic(row) {
  return { id: row.id, label: row.label, createdAt: row.createdAt };
}

function createSnapshot(user, label, state) {
  const atual = readStateFor(user);
  const serialized = JSON.stringify(state || atual || { meta: { farmName: 'Minha Fazenda' } });
  if (serialized.length > MAX_BODY) throw httpError(413, 'O estado é grande demais para um ponto de restauração.');
  const row = {
    id: crypto.randomUUID(),
    userId: user.id,
    demo: isDemoUser(user) ? 1 : 0,
    label: String(label || 'Ponto de restauração').slice(0, 120),
    data: serialized,
    createdAt: new Date().toISOString()
  };
  db.prepare('INSERT INTO backups (id, userId, demo, label, data, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
    .run(row.id, row.userId, row.demo, row.label, row.data, row.createdAt);
  const older = db.prepare(`SELECT id FROM backups WHERE userId = ? AND demo = ?
    ORDER BY createdAt DESC LIMIT -1 OFFSET ${MAX_SNAPSHOTS}`).all(user.id, row.demo);
  const remove = db.prepare('DELETE FROM backups WHERE id = ?');
  older.forEach((item) => remove.run(item.id));
  return snapshotPublic(row);
}

function listSnapshots(user) {
  return db.prepare(`SELECT id, label, createdAt FROM backups
    WHERE userId = ? AND demo = ? ORDER BY createdAt DESC`)
    .all(user.id, isDemoUser(user) ? 1 : 0).map(snapshotPublic);
}

function findSnapshot(user, id) {
  return db.prepare('SELECT * FROM backups WHERE id = ? AND userId = ? AND demo = ?')
    .get(id, user.id, isDemoUser(user) ? 1 : 0) || null;
}

function stateFromBackup(body) {
  const candidate = body && (body.dados || body.state || (body.backup && body.backup.dados) || body.backup);
  if (!candidate || typeof candidate !== 'object' || !candidate.meta || typeof candidate.meta !== 'object') {
    throw httpError(400, 'Arquivo de backup inválido: falta a seção "meta".');
  }
  return candidate;
}

// ------------------------------------------------------------------
// Integrações externas (clima, cotações e geocodificação)
// ------------------------------------------------------------------
const integrationCache = new Map();

function fetchExternalJson(url) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const fail = (message) => {
      if (finished) return;
      finished = true;
      reject(httpError(502, message));
    };
    const done = (data) => {
      if (finished) return;
      finished = true;
      resolve(data);
    };

    const req = https.get(url, {
      family: 4,
      timeout: 12000,
      headers: {
        'User-Agent': 'AgroCaixa/2.0 (aplicativo local de gestão da fazenda)',
        'Accept': 'application/json'
      }
    }, (res) => {
      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        fail(`O serviço externo respondeu ${res.statusCode || 'erro'}.`);
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2 * 1024 * 1024) {
          res.destroy();
          fail('O serviço externo devolveu uma resposta grande demais.');
        }
      });
      res.on('error', () => fail('Não foi possível ler a resposta do serviço externo.'));
      res.on('end', () => {
        try {
          done(JSON.parse(body));
        } catch {
          fail('O serviço externo devolveu uma resposta inválida.');
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      fail('O serviço externo não respondeu a tempo. Tente novamente em instantes.');
    });
    req.on('error', (error) => {
      console.warn('[integrações] falha de rede:', error.message);
      fail('O serviço externo não respondeu. Tente novamente em instantes.');
    });
  });
}

async function cachedIntegration(key, ttl, force, loader) {
  const hit = integrationCache.get(key);
  if (!force && hit && Date.now() - hit.at < ttl) return hit.data;
  try {
    const data = await loader();
    integrationCache.set(key, { at: Date.now(), data });
    return data;
  } catch (error) {
    if (hit) return hit.data; // usa o último dado válido quando o serviço falha
    throw error;
  }
}

async function geocodeQuery(city, force = false) {
  const term = String(city || '').trim();
  if (!term) throw httpError(400, 'Informe a cidade da fazenda nas configurações.');
  return cachedIntegration(`geo:${term.toLowerCase()}`, 24 * 60 * 60 * 1000, force, async () => {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=5&language=pt&format=json`;
    const raw = await fetchExternalJson(url);
    const results = raw && Array.isArray(raw.results) ? raw.results : [];
    if (!results.length) throw httpError(404, `Não encontrei a localidade "${term}". Informe latitude e longitude nas configurações.`);
    // Prefere uma localidade brasileira quando a busca não especifica o país.
    const first = results.find((item) => String(item.country_code || '').toUpperCase() === 'BR') || results[0];
    return {
      name: first.name,
      admin1: first.admin1 || '',
      country: first.country || '',
      latitude: Number(first.latitude),
      longitude: Number(first.longitude),
      timezone: first.timezone || ''
    };
  });
}

async function getWeather(meta, force = false) {
  let latitude = Number(meta.latitude);
  let longitude = Number(meta.longitude);
  let place = null;

  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && !(latitude === 0 && longitude === 0);

  if (!hasCoords) {
    place = await geocodeQuery(meta.city, force);
    latitude = place.latitude;
    longitude = place.longitude;
  }

  const key = `weather:${latitude.toFixed(3)}:${longitude.toFixed(3)}`;
  const data = await cachedIntegration(key, 10 * 60 * 1000, force, async () => {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(latitude));
    url.searchParams.set('longitude', String(longitude));
    url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m');
    url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max');
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', '7');
    const raw = await fetchExternalJson(url.toString());
    const daily = raw.daily || {};
    return {
      current: {
        temperature: Number(raw.current?.temperature_2m ?? 0),
        humidity: Number(raw.current?.relative_humidity_2m ?? 0),
        wind: Number(raw.current?.wind_speed_10m ?? 0),
        code: Number(raw.current?.weather_code ?? 0),
        time: raw.current?.time || ''
      },
      daily: (daily.time || []).map((date, index) => ({
        date,
        code: Number(daily.weather_code?.[index] ?? 0),
        max: Number(daily.temperature_2m_max?.[index] ?? 0),
        min: Number(daily.temperature_2m_min?.[index] ?? 0),
        rain: Number(daily.precipitation_sum?.[index] ?? 0),
        rainChance: Number(daily.precipitation_probability_max?.[index] ?? 0)
      })),
      timezone: raw.timezone || '',
      source: 'Open-Meteo'
    };
  });

  return {
    location: {
      name: place ? place.name : (meta.city || meta.farmName || 'Fazenda'),
      admin1: place ? place.admin1 : '',
      country: place ? place.country : '',
      latitude,
      longitude
    },
    current: data.current,
    daily: data.daily,
    timezone: data.timezone,
    source: data.source,
    fetchedAt: new Date().toISOString()
  };
}

const COMMODITIES = [
  { key: 'soja', label: 'Soja', symbol: 'ZS=F', kgPorBushel: 27.2155, contrato: 'CBOT' },
  { key: 'milho', label: 'Milho', symbol: 'ZC=F', kgPorBushel: 25.4012, contrato: 'CBOT' },
  { key: 'trigo', label: 'Trigo', symbol: 'ZW=F', kgPorBushel: 27.2155, contrato: 'CBOT' }
];

async function yahooQuote(symbol, force) {
  return cachedIntegration(`yahoo:${symbol}`, 15 * 60 * 1000, force, async () => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const raw = await fetchExternalJson(url);
    const meta = raw?.chart?.result?.[0]?.meta;
    if (!meta || !Number.isFinite(Number(meta.regularMarketPrice))) {
      throw httpError(502, 'Cotação indisponível no momento.');
    }
    return {
      price: Number(meta.regularMarketPrice),
      changePct: Number(meta.regularMarketChangePercent ?? 0),
      currency: meta.currency || 'USD',
      updatedAt: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : new Date().toISOString()
    };
  });
}

async function getMarket(force = false) {
  const dollarRaw = await cachedIntegration('dollar:USDBRL', 15 * 60 * 1000, force, async () => {
    const raw = await fetchExternalJson('https://economia.awesomeapi.com.br/last/USD-BRL');
    const item = raw?.USDBRL;
    if (!item || !item.bid) throw httpError(502, 'Cotação do dólar indisponível no momento.');
    return {
      bid: Number(item.bid),
      pctChange: Number(item.pctChange ?? 0),
      updatedAt: item.create_date ? new Date(`${item.create_date.replace(' ', 'T')}-03:00`).toISOString() : new Date().toISOString()
    };
  });

  const warnings = [];
  const quotes = await Promise.allSettled(COMMODITIES.map((item) => yahooQuote(item.symbol, force)));
  const commodities = [];

  quotes.forEach((result, index) => {
    const item = COMMODITIES[index];
    if (result.status !== 'fulfilled') {
      warnings.push(`${item.label}: cotação indisponível agora.`);
      return;
    }
    // Os futuros da CBOT chegam em centavos de dólar por bushel.
    const usdPerBushel = result.value.price / 100;
    const usdPerSaca = (usdPerBushel / item.kgPorBushel) * 60;
    commodities.push({
      key: item.key,
      label: item.label,
      contrato: item.contrato,
      usdPerBushel,
      usdPerSaca,
      brlPerSaca: usdPerSaca * dollarRaw.bid,
      changePct: result.value.changePct,
      updatedAt: result.value.updatedAt
    });
  });

  return {
    dollar: dollarRaw,
    commodities,
    warnings,
    source: 'AwesomeAPI (dólar) e CBOT/Yahoo Finance (grãos)',
    fetchedAt: new Date().toISOString()
  };
}

/** Cruza os dados da nota com despesas já lançadas no AgroCaixa. */
function sugerirDespesas(nota, user) {
  const state = readStateFor(user);
  if (!state) return [];
  const valorNota = Number(nota?.valores?.total || 0);
  const emissao = Date.parse(String(nota?.dataEmissao || '').slice(0, 10));
  const emitente = String(nota?.emitente?.nome || '').toLowerCase();
  return (state.despesas || []).map((despesa) => {
    let score = 0;
    const valor = Number(despesa.valor || 0);
    if (despesa.nfceChave === nota.chave) score += 100;
    if (valorNota && Math.abs(valor - valorNota) <= 0.01) score += 60;
    else if (valorNota && Math.abs(valor - valorNota) / valorNota <= 0.05) score += 20;
    if (Number.isFinite(emissao)) {
      const data = Date.parse(String(despesa.data || '').slice(0, 10));
      if (Number.isFinite(data) && Math.abs(data - emissao) <= 7 * 86400000) score += 30;
    }
    if (emitente && emitente.length > 3 && String(despesa.descricao || '').toLowerCase().includes(emitente.slice(0, 12))) score += 10;
    return {
      id: despesa.id,
      data: despesa.data,
      descricao: despesa.descricao,
      valor,
      categoria: despesa.categoria,
      score
    };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 6);
}

// ------------------------------------------------------------------
// Estático
// ------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Método não permitido');
    return;
  }
  const allowed = pathname === '/' || pathname === '/index.html' ||
    pathname.startsWith('/css/') || pathname.startsWith('/js/');
  if (!allowed) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
    return;
  }
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, relative);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) && filePath !== path.join(ROOT, 'index.html')) {
    res.writeHead(403);
    res.end('Acesso negado');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end('Não encontrado');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': pathname === '/' || pathname === '/index.html' ? 'no-store' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'"
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

// ------------------------------------------------------------------
// Rotas da API
// ------------------------------------------------------------------
async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;

  // O retorno da Apple usa POST form_post, vindos de appleid.apple.com.
  const isSocialCallback = /^\/api\/auth\/social\/(google|apple)\/callback$/.test(pathname);
  if (!['GET', 'HEAD'].includes(method) && !sameOrigin(req) && !isSocialCallback) {
    return sendJson(res, 403, { error: 'Origem da requisição não autorizada.' });
  }

  // Público
  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, app: 'AgroCaixa', database: 'sqlite', time: new Date().toISOString() });
  }

  if (pathname === '/api/auth/status' && method === 'GET') {
    const count = db.prepare("SELECT COUNT(*) AS total FROM users WHERE demo = 0 AND role <> 'demo'").get().total;
    return sendJson(res, 200, { server: true, needsSetup: Number(count) === 0 });
  }

  // Login social: provedores disponíveis e cadastro de credenciais.
  if (pathname === '/api/auth/social/providers' && method === 'GET') {
    return sendJson(res, 200, {
      providers: Object.keys(SOCIAL_PROVIDERS).map(publicProvider).filter(Boolean)
    });
  }

  if (pathname === '/api/auth/social/credentials' && method === 'POST') {
    // Antes do primeiro login, só a própria máquina configura os provedores.
    const sessionUser = currentUser(req);
    if (!sessionUser && !isLoopback(req)) {
      return sendJson(res, 403, { error: 'Entre no AgroCaixa para alterar as credenciais de login social.' });
    }
    if (sessionUser && !can(sessionUser, 'admin')) {
      return sendJson(res, 403, { error: 'Somente administradores podem alterar credenciais de login social.' });
    }
    const body = await readJson(req);
    const autor = sessionUser ? revalidateUser(req, res, 'admin') : null;
    if (sessionUser && !autor) return;
    const id = String(body.provider || '').toLowerCase();
    if (!SOCIAL_PROVIDERS[id]) return sendJson(res, 400, { error: 'Provedor desconhecido.' });
    const previous = db.prepare('SELECT * FROM social_credentials WHERE provider = ?').get(id);
    let previousExtra = {};
    try { previousExtra = JSON.parse(decryptSecret(previous && previous.extraEnc) || '{}') || {}; } catch { /* ignora */ }
    const clearing = Boolean(body.clear);
    const clientId = clearing ? '' : String(body.clientId || '').trim();
    const secret = String(body.clientSecret || '').trim();
    const secretEnc = clearing ? '' : (secret ? encryptSecret(secret) : (previous ? previous.secretEnc : ''));
    const extra = clearing ? {} : {
      teamId: String(body.teamId || '').trim() || String(previousExtra.teamId || ''),
      keyId: String(body.keyId || '').trim() || String(previousExtra.keyId || ''),
      privateKey: String(body.privateKey || '').trim() || String(previousExtra.privateKey || '')
    };
    if (clientId && id === 'apple' && (!extra.teamId || !extra.keyId || !extra.privateKey)) {
      return sendJson(res, 400, { error: 'Para a Apple informe Client ID, Team ID, Key ID e a chave privada (.p8).' });
    }
    db.prepare(`INSERT INTO social_credentials (provider, clientId, secretEnc, extraEnc, demo, updatedAt)
      VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT(provider) DO UPDATE SET
        clientId = excluded.clientId, secretEnc = excluded.secretEnc,
        extraEnc = excluded.extraEnc, demo = 1, updatedAt = excluded.updatedAt`)
      .run(id, clientId, secretEnc,
        Object.values(extra).some(Boolean) ? encryptSecret(JSON.stringify(extra)) : '',
        new Date().toISOString());
    jwksCache.delete(id);
    recordAudit(autor || { id: '', name: 'Configuração local' },
      clearing ? 'removeu credenciais sociais' : 'atualizou credenciais sociais',
      { entity: 'seguranca', entityId: id, summary: `Provedor ${id}` });
    return sendJson(res, 200, { ok: true, provider: publicProvider(id) });
  }

  // Entrada sem senha: modo demonstração quando não há credenciais reais.
  if (pathname === '/api/auth/social/demo' && method === 'POST') {
    // O login de demonstração é um atalho da própria máquina, não um login remoto.
    if (!isLoopback(req)) {
      return sendJson(res, 403, { error: 'O modo demonstração só pode ser iniciado na própria máquina.' });
    }
    const body = await readJson(req);
    const id = String(body.provider || '').toLowerCase();
    const conf = socialConfig(id);
    if (!conf || !conf.demo) return sendJson(res, 403, { error: 'Configure as credenciais reais deste provedor para entrar.' });
    const user = upsertSocialUser(conf, {
      sub: `demo-${id}`,
      email: `demo.${id}@agrocaixa.local`,
      name: `Conta ${conf.label} (demonstração)`
    }, '', { demo: true });
    const token = createSession(user.id);
    recordAudit(user, 'entrou na demonstração', { entity: 'sessao', summary: `Login demo ${id}` });
    return sendJson(res, 200, {
      ok: true, user: publicUser(user), demo: true, provider: id
    }, { 'Set-Cookie': cookieHeader(req, token, SESSION_SECONDS) });
  }

  // Início do fluxo OAuth: state + PKCE e redirecionamento ao provedor.
  const socialStart = pathname.match(/^\/api\/auth\/social\/(google|apple)\/start$/);
  if (socialStart && method === 'GET') {
    const conf = socialConfig(socialStart[1]);
    if (!conf || !conf.configured) {
      return sendJson(res, 400, { error: 'Cadastre as credenciais do provedor antes de entrar.' });
    }
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const redirectUri = `${localBase(req)}/api/auth/social/${conf.id}/callback`;
    const state = createOAuthState({ p: conf.id, v: verifier, r: redirectUri });
    const params = new URLSearchParams({
      client_id: conf.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: conf.scope,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256'
    });
    if (conf.id === 'google') params.set('prompt', 'select_account');
    if (conf.id === 'apple') params.set('response_mode', 'form_post');
    res.writeHead(302, {
      Location: `${conf.authorize}?${params}`,
      'Cache-Control': 'no-store'
    });
    return res.end();
  }

  // Retorno do provedor (Google: query; Apple: POST form_post).
  const socialCallback = pathname.match(/^\/api\/auth\/social\/(google|apple)\/callback$/);
  if (socialCallback && (method === 'GET' || method === 'POST')) {
    const conf = socialConfig(socialCallback[1]);
    const params = method === 'POST'
      ? new URLSearchParams(await readBody(req))
      : url.searchParams;
    const saved = consumeOAuthState(params.get('state'));
    const failed = (message) => socialRedirect(res, { authError: String(message || '').slice(0, 160) });

    if (params.get('error')) return failed('Login cancelado ou negado pelo provedor.');
    if (!conf || !conf.configured) return failed('Credenciais do provedor não cadastradas.');
    if (!saved.v || saved.p !== conf.id) {
      return failed('Falha de segurança: estado da autorização não confere. Tente novamente.');
    }
    const code = String(params.get('code') || '');
    if (!code) return failed('O provedor não devolveu o código de autorização.');

    try {
      const form = {
        grant_type: 'authorization_code',
        code,
        redirect_uri: saved.r,
        client_id: conf.clientId,
        code_verifier: saved.v
      };
      if (conf.id === 'google' && conf.secret) form.client_secret = conf.secret;
      if (conf.id === 'apple') form.client_secret = appleClientSecret(conf);
      const tokens = await postForm(conf.token, form);
      const claims = verifyIdToken(conf, tokens.id_token);
      let nameHint = '';
      const rawUser = params.get('user');
      if (rawUser) {
        try {
          const appleUser = JSON.parse(rawUser);
          nameHint = [appleUser.name?.firstName, appleUser.name?.lastName].filter(Boolean).join(' ');
        } catch { /* ignora */ }
      }
      const user = upsertSocialUser(conf, await claims, nameHint);
      if (!user.active) return failed('Este usuário foi desativado. Procure o administrador.');
      const token = createSession(user.id);
      recordAudit(user, 'entrou com login social', { entity: 'sessao', summary: `Login ${conf.id}` });
      return socialRedirect(res, { social: conf.id }, cookieHeader(req, token, SESSION_SECONDS));
    } catch (error) {
      return failed(error.message || 'Não foi possível concluir o login social.');
    }
  }

  if (pathname === '/api/auth/setup' && method === 'POST') {
    const total = Number(db.prepare("SELECT COUNT(*) AS total FROM users WHERE demo = 0 AND role <> 'demo'").get().total);
    if (total > 0) return sendJson(res, 409, { error: 'O acesso já foi criado. Faça login para continuar.' });
    const body = await readJson(req);
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (name.length < 2) return sendJson(res, 400, { error: 'Informe o nome do produtor.' });
    if (username.length < 3 || /\s/.test(username)) return sendJson(res, 400, { error: 'Informe um usuário ou e-mail válido (sem espaços).' });
    if (password.length < 8) return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 8 caracteres.' });
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO users (id, name, username, passwordHash, role, active, createdAt, lastLoginAt)
      VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)`)
      .run(id, name, username, hashPassword(password), now, now);
    const token = createSession(id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    recordAudit(user, 'criou o acesso', { entity: 'usuario', entityId: user.id, summary: `Administrador ${user.username}` });
    return sendJson(res, 201, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookieHeader(req, token, SESSION_SECONDS) });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJson(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const ip = req.socket.remoteAddress || 'local';
    const key = `${ip}|${username}`;
    const blocked = attemptBlock(key);
    if (blocked) {
      return sendJson(res, 429, { error: `Muitas tentativas. Tente novamente em ${blocked} minuto(s).` });
    }
    const user = username ? db.prepare('SELECT * FROM users WHERE username = ?').get(username) : null;
    if (user && !user.active) {
      return sendJson(res, 403, { error: 'Este usuário foi desativado. Procure o administrador.' });
    }
    if (!user || !verifyPassword(password, user.passwordHash)) {
      registerFailure(key);
      return sendJson(res, 401, { error: 'Usuário ou senha incorretos.' });
    }
    loginAttempts.delete(key);
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET lastLoginAt = ? WHERE id = ?').run(now, user.id);
    const token = createSession(user.id);
    user.lastLoginAt = now;
    recordAudit(user, 'entrou no sistema', { entity: 'sessao', summary: `Login de ${user.username}` });
    return sendJson(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookieHeader(req, token, SESSION_SECONDS) });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE tokenHash = ?').run(sha256(token));
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, '', 0) });
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: 'Não autenticado.' });
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (pathname === '/api/auth/password' && method === 'POST') {
    const user = requireAuth(req, res, true);
    if (!user) return;
    const body = await readJson(req);
    const atual = revalidateUser(req, res);
    if (!atual) return;
    const current = String(body.currentPassword || '');
    const next = String(body.newPassword || '');
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(atual.id);
    if (!row || !verifyPassword(current, row.passwordHash)) {
      return sendJson(res, 401, { error: 'A senha atual está incorreta.' });
    }
    if (next.length < 8) return sendJson(res, 400, { error: 'A nova senha precisa ter pelo menos 8 caracteres.' });
    db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hashPassword(next), atual.id);
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    db.prepare('DELETE FROM sessions WHERE userId = ? AND tokenHash <> ?').run(atual.id, sha256(token || ''));
    recordAudit(atual, 'alterou a senha', { entity: 'usuario', entityId: atual.id, summary: 'Senha atualizada pelo próprio usuário' });
    return sendJson(res, 200, { ok: true });
  }

  // A partir daqui tudo exige login.
  let user = requireAuth(req, res);
  if (!user) return;

  const allow = (permission, message) => {
    if (can(user, permission)) return true;
    sendJson(res, 403, { error: message || 'Seu perfil não tem permissão para esta ação.' });
    return false;
  };

  if (pathname === '/api/state' && method === 'GET') {
    return sendJson(res, 200, { state: readStateFor(user), user: publicUser(user) });
  }

  if (pathname === '/api/state' && (method === 'PUT' || method === 'POST')) {
    if (!allow('state.write')) return;
    const body = await readJson(req);
    user = revalidateUser(req, res, 'state.write');
    if (!user) return;
    const state = body && body.state ? body.state : body;
    const anterior = readStateFor(user);
    const revisaoAtual = Number(anterior && anterior.meta && anterior.meta.revision) || 0;
    const base = body && body.baseRevision;
    const informouBase = base !== undefined && base !== null && base !== '' && Number.isFinite(Number(base));
    const forcar = Boolean(body && body.force);

    // Cliente antigo (sem baseRevision) e restaurações continuam substituindo
    // o estado. Clientes novos recebem 409 quando partiram de uma revisão
    // antiga e mesclam antes de reenviar.
    if (informouBase && !forcar && Number(base) !== revisaoAtual) {
      return sendJson(res, 409, {
        error: 'Outro usuário salvou alterações. Mescle as mudanças antes de salvar.',
        code: 'revision_conflict',
        revision: revisaoAtual,
        state: anterior
      });
    }

    const updatedAt = writeStateFor(user, state);
    const gravado = readStateFor(user);
    const revisao = Number(gravado && gravado.meta && gravado.meta.revision) || revisaoAtual + 1;
    const auditado = { ...state, meta: { ...state.meta, revision: revisao, demo: isDemoUser(user) } };
    auditStateChange(user, anterior, auditado, 'salvou alterações nos dados');
    return sendJson(res, 200, { ok: true, updatedAt, revision: revisao, demo: isDemoUser(user), state: gravado });
  }

  // ----------------------------------------------------------------
  // Backup / pontos de restauração
  // ----------------------------------------------------------------
  if (pathname === '/api/backup' && method === 'GET') {
    if (!allow('backup.read')) return;
    return sendJson(res, 200, {
      ok: true,
      backup: { app: 'AgroCaixa', versao: 2, geradoEm: new Date().toISOString(), dados: readStateFor(user) }
    });
  }

  if (pathname === '/api/backup/restore' && method === 'POST') {
    if (!allow('backup.write')) return;
    const body = await readJson(req);
    user = revalidateUser(req, res, 'backup.write');
    if (!user) return;
    const state = stateFromBackup(body);
    const anterior = readStateFor(user);
    const snapshot = createSnapshot(user, 'Antes da restauração de arquivo');
    const updatedAt = writeStateFor(user, state);
    auditStateChange(user, anterior, { ...state, meta: { ...state.meta, demo: isDemoUser(user) } }, 'restaurou um arquivo de backup');
    recordAudit(user, 'restaurou backup', { entity: 'backup', entityId: snapshot.id, summary: 'Restauração de arquivo .json' });
    return sendJson(res, 200, { ok: true, updatedAt, snapshot, snapshots: listSnapshots(user) });
  }

  if (pathname === '/api/backup/snapshots' && method === 'GET') {
    if (!allow('backup.read')) return;
    return sendJson(res, 200, { ok: true, snapshots: listSnapshots(user) });
  }

  if (pathname === '/api/backup/snapshots' && method === 'POST') {
    if (!allow('backup.write')) return;
    const body = await readJson(req);
    user = revalidateUser(req, res, 'backup.write');
    if (!user) return;
    const snapshot = createSnapshot(user, body && body.label);
    recordAudit(user, 'criou ponto de restauração', { entity: 'backup', entityId: snapshot.id, summary: snapshot.label });
    return sendJson(res, 200, { ok: true, snapshot, snapshots: listSnapshots(user) });
  }

  const snapshotRestore = pathname.match(/^\/api\/backup\/snapshots\/([^/]+)\/restore$/);
  if (snapshotRestore && method === 'POST') {
    if (!allow('backup.write')) return;
    user = revalidateUser(req, res, 'backup.write');
    if (!user) return;
    const row = findSnapshot(user, decodeURIComponent(snapshotRestore[1]));
    if (!row) return sendJson(res, 404, { error: 'Ponto de restauração não encontrado.' });
    let state;
    try { state = JSON.parse(row.data); }
    catch { return sendJson(res, 500, { error: 'O ponto de restauração está corrompido.' }); }
    const anterior = readStateFor(user);
    createSnapshot(user, `Antes de "${row.label}"`);
    const updatedAt = writeStateFor(user, state);
    auditStateChange(user, anterior, { ...state, meta: { ...state.meta, demo: isDemoUser(user) } }, `restaurou o ponto "${row.label}"`);
    return sendJson(res, 200, { ok: true, updatedAt, snapshots: listSnapshots(user) });
  }

  const snapshotDelete = pathname.match(/^\/api\/backup\/snapshots\/([^/]+)$/);
  if (snapshotDelete && method === 'DELETE') {
    if (!allow('backup.write')) return;
    user = revalidateUser(req, res, 'backup.write');
    if (!user) return;
    const row = findSnapshot(user, decodeURIComponent(snapshotDelete[1]));
    if (!row) return sendJson(res, 404, { error: 'Ponto de restauração não encontrado.' });
    db.prepare('DELETE FROM backups WHERE id = ?').run(row.id);
    recordAudit(user, 'excluiu ponto de restauração', { entity: 'backup', entityId: row.id, summary: row.label });
    return sendJson(res, 200, { ok: true, snapshots: listSnapshots(user) });
  }

  if (pathname === '/api/integrations/weather' && method === 'GET') {
    const state = readStateFor(user);
    if (!state) return sendJson(res, 400, { error: 'Configure a fazenda antes de buscar o clima.' });
    const force = url.searchParams.get('force') === '1';
    const data = await getWeather(state.meta, force);
    return sendJson(res, 200, data);
  }

  if (pathname === '/api/integrations/geocode' && method === 'GET') {
    const force = url.searchParams.get('force') === '1';
    const place = await geocodeQuery(url.searchParams.get('q'), force);
    return sendJson(res, 200, place);
  }

  if (pathname === '/api/integrations/market' && method === 'GET') {
    const force = url.searchParams.get('force') === '1';
    const data = await getMarket(force);
    return sendJson(res, 200, data);
  }

  // ----------------------------------------------------------------
  // Usuários, papéis e auditoria
  // ----------------------------------------------------------------
  if (pathname === '/api/users' && method === 'GET') {
    if (!allow('admin', 'Somente administradores podem gerenciar usuários.')) return;
    const users = db.prepare('SELECT * FROM users ORDER BY demo, createdAt, name').all().map(publicUser);
    return sendJson(res, 200, { ok: true, users, roles: ROLES });
  }

  if (pathname === '/api/users' && method === 'POST') {
    if (!allow('admin', 'Somente administradores podem criar usuários.')) return;
    const body = await readJson(req);
    user = revalidateUser(req, res, 'admin');
    if (!user) return;
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const role = String(body.role || 'leitura');
    const active = body.active === undefined ? true : Boolean(body.active);
    if (name.length < 2) return sendJson(res, 400, { error: 'Informe o nome do usuário.' });
    if (username.length < 3 || /\s/.test(username)) return sendJson(res, 400, { error: 'Informe um usuário válido, sem espaços.' });
    if (password.length < 8) return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 8 caracteres.' });
    if (!validRole(role)) return sendJson(res, 400, { error: 'Perfil inválido.' });
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) {
      return sendJson(res, 409, { error: 'Esse nome de usuário já está em uso.' });
    }
    const id = crypto.randomUUID();
    const demo = role === 'demo' ? 1 : 0;
    db.prepare(`INSERT INTO users (id, name, username, passwordHash, role, active, demo, createdAt, lastLoginAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`)
      .run(id, name, username, hashPassword(password), role, active ? 1 : 0, demo, new Date().toISOString());
    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    recordAudit(user, 'criou usuário', {
      entity: 'usuario', entityId: id,
      summary: `${name} (${username}) · ${role}${active ? '' : ' · inativo'}`
    });
    return sendJson(res, 201, { ok: true, user: publicUser(created) });
  }

  const userRoute = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userRoute && (method === 'PUT' || method === 'DELETE')) {
    if (!allow('admin', 'Somente administradores podem gerenciar usuários.')) return;
    if (method === 'DELETE') {
      user = revalidateUser(req, res, 'admin');
      if (!user) return;
    }
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(decodeURIComponent(userRoute[1]));
    if (!target) return sendJson(res, 404, { error: 'Usuário não encontrado.' });
    const adminsAtivos = Number(db.prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1 AND demo = 0").get().total);
    const ultimoAdmin = target.role === 'admin' && target.active && !isDemoUser(target) && adminsAtivos <= 1;

    if (method === 'DELETE') {
      if (target.id === user.id) return sendJson(res, 400, { error: 'Você não pode excluir o próprio usuário.' });
      if (ultimoAdmin) return sendJson(res, 400, { error: 'Não é possível excluir o último administrador ativo.' });
      db.prepare('DELETE FROM sessions WHERE userId = ?').run(target.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
      recordAudit(user, 'excluiu usuário', { entity: 'usuario', entityId: target.id, summary: target.username });
      return sendJson(res, 200, { ok: true });
    }

    const body = await readJson(req);
    user = revalidateUser(req, res, 'admin');
    if (!user) return;
    const name = body.name === undefined ? target.name : String(body.name || '').trim();
    const role = body.role === undefined ? target.role : String(body.role);
    const active = body.active === undefined ? Boolean(target.active) : Boolean(body.active);
    if (name.length < 2) return sendJson(res, 400, { error: 'Informe o nome do usuário.' });
    if (!validRole(role)) return sendJson(res, 400, { error: 'Perfil inválido.' });
    if (ultimoAdmin && (role !== 'admin' || !active)) {
      return sendJson(res, 400, { error: 'O último administrador ativo não pode ser desativado nem mudar de perfil.' });
    }
    if (body.password !== undefined && String(body.password) && String(body.password).length < 8) {
      return sendJson(res, 400, { error: 'A nova senha precisa ter pelo menos 8 caracteres.' });
    }
    const demo = role === 'demo' ? 1 : 0;
    db.prepare('UPDATE users SET name = ?, role = ?, active = ?, demo = ? WHERE id = ?')
      .run(name, role, active ? 1 : 0, demo, target.id);
    if (body.password) {
      db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hashPassword(String(body.password)), target.id);
      db.prepare('DELETE FROM sessions WHERE userId = ?').run(target.id);
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id);
    const diff = {};
    if (name !== target.name) diff.name = { from: target.name, to: name };
    if (role !== target.role) diff.role = { from: target.role, to: role };
    if (Boolean(demo) !== isDemoUser(target)) diff.demo = { from: isDemoUser(target), to: Boolean(demo) };
    if (active !== Boolean(target.active)) diff.active = { from: Boolean(target.active), to: active };
    if (body.password) diff.password = { from: '***', to: '***' };
    recordAudit(user, 'atualizou usuário', {
      entity: 'usuario', entityId: target.id,
      summary: `${updated.username}${Object.keys(diff).length ? ` · ${Object.keys(diff).join(', ')}` : ''}`,
      diff: Object.keys(diff).length ? [{ entity: 'usuario', entityId: target.id, action: 'updated', fields: diff }] : []
    });
    return sendJson(res, 200, { ok: true, user: publicUser(updated) });
  }

  if (pathname === '/api/audit' && method === 'GET') {
    if (!allow('audit.read', 'Seu perfil não pode consultar a auditoria.')) return;
    const where = [];
    const params = [];
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const action = String(url.searchParams.get('action') || '').trim();
    const entity = String(url.searchParams.get('entity') || '').trim();
    const userId = String(url.searchParams.get('userId') || '').trim();
    if (q) { where.push('(LOWER(userName) LIKE ? OR LOWER(action) LIKE ? OR LOWER(summary) LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    if (action) { where.push('action = ?'); params.push(action); }
    if (entity) { where.push('entity = ?'); params.push(entity); }
    if (userId) { where.push('userId = ?'); params.push(userId); }
    const limit = Math.min(300, Math.max(1, Number(url.searchParams.get('limit')) || 100));
    const rows = db.prepare(`SELECT * FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY createdAt DESC, rowid DESC LIMIT ?`).all(...params, limit);
    const total = Number(db.prepare(`SELECT COUNT(*) AS total FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`)
      .get(...params).total);
    return sendJson(res, 200, {
      ok: true, total,
      entries: rows.map((row) => {
        let diff = [];
        try { diff = JSON.parse(row.diff || '[]'); } catch { /* ignora */ }
        return {
          id: row.id, userId: row.userId, userName: row.userName, demo: Boolean(row.userDemo),
          action: row.action, entity: row.entity, entityId: row.entityId,
          summary: row.summary, diff, createdAt: row.createdAt
        };
      })
    });
  }

  // ----------------------------------------------------------------
  // SEFAZ / NFC-e
  // ----------------------------------------------------------------
  if (pathname === '/api/sefaz/config') {
    if (method === 'GET') return sendJson(res, 200, await sefaz.getConfig());
    if (!allow('settings.write', 'Seu perfil não pode alterar a configuração da SEFAZ.')) return;
    if (method === 'POST') {
      const body = await readJson(req);
      user = revalidateUser(req, res, 'settings.write');
      if (!user) return;
      await sefaz.saveConfig({
        uf: body.uf,
        environment: body.environment,
        certificateBase64: body.certificateBase64,
        password: body.password
      });
      recordAudit(user, 'atualizou configuração SEFAZ', { entity: 'seguranca', summary: `UF ${body.uf || '—'} · ${body.environment || '—'}` });
      return sendJson(res, 200, await sefaz.getConfig());
    }
    if (method === 'DELETE') {
      user = revalidateUser(req, res, 'settings.write');
      if (!user) return;
      sefaz.deleteConfig();
      recordAudit(user, 'removeu configuração SEFAZ', { entity: 'seguranca', summary: 'Certificado e parâmetros removidos' });
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/sefaz/validar-chave' && method === 'GET') {
    const check = sefaz.validarChave(url.searchParams.get('chave'));
    return sendJson(res, 200, check);
  }

  if (pathname === '/api/sefaz/status' && method === 'POST') {
    return sendJson(res, 200, await sefaz.status());
  }

  if (pathname === '/api/sefaz/consulta' && method === 'POST') {
    const body = await readJson(req);
    const resultado = await sefaz.consultar(body.chave, { xml: body.xml });
    return sendJson(res, 200, { ...resultado, sugestoes: resultado.nota ? sugerirDespesas(resultado.nota, user) : [] });
  }

  if (pathname === '/api/sefaz/reconciliar' && method === 'POST') {
    if (!allow('state.write')) return;
    const body = await readJson(req);
    user = revalidateUser(req, res, 'state.write');
    if (!user) return;
    const nota = body.nota;
    if (!nota || !nota.chave) return sendJson(res, 400, { error: 'Consulte uma nota antes de conciliar.' });
    const state = readStateFor(user);
    if (!state) return sendJson(res, 400, { error: 'Configure a fazenda antes de conciliar notas.' });
    const existente = (state.notas || []).find((item) => item.chave === nota.chave);
    const registro = {
      id: existente ? existente.id : crypto.randomUUID(),
      chave: nota.chave,
      numero: String(nota.numero || ''),
      serie: String(nota.serie || ''),
      modelo: String(nota.modelo || ''),
      dataEmissao: String(nota.dataEmissao || ''),
      emitente: String(nota.emitente?.nome || ''),
      cnpj: String(nota.emitente?.cnpj || ''),
      valor: Number(nota.valores?.total || 0),
      situacao: String(nota.situacao?.label || ''),
      codigoSituacao: String(nota.situacao?.codigo || ''),
      protocolo: String(nota.protocolo || ''),
      cfop: String(nota.cfop || ''),
      csosn: String(nota.csosn || ''),
      despesaId: String(body.despesaId || existente?.despesaId || ''),
      observacao: String(body.observacao || existente?.observacao || '')
    };
    const indice = state.notas.findIndex((item) => item.chave === nota.chave);
    if (indice >= 0) state.notas[indice] = registro;
    else state.notas.push(registro);
    if (registro.despesaId) {
      const despesa = state.despesas.find((item) => item.id === registro.despesaId);
      if (despesa) despesa.nfceChave = nota.chave;
    }
    const anterior = readStateFor(user);
    const updatedAt = writeStateFor(user, state);
    auditStateChange(user, anterior, { ...state, meta: { ...state.meta, demo: isDemoUser(user) } }, 'conciliou nota fiscal');
    return sendJson(res, 200, { ok: true, nota: registro, updatedAt });
  }

  return sendJson(res, 404, { error: 'Rota não encontrada.' });
}

// ------------------------------------------------------------------
// Servidor
// ------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');

  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400);
    res.end('Requisição inválida');
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, url);
    } catch (error) {
      const status = error.status || 500;
      if (status >= 500) console.error('[api]', error);
      if (!res.headersSent) sendJson(res, status, { error: error.message || 'Erro interno do servidor.' });
    }
    return;
  }

  serveStatic(req, res, url.pathname);
});

// ------------------------------------------------------------------
// Reset de senha pela linha de comando
// ------------------------------------------------------------------
async function resetPasswordCli() {
  const { createInterface } = require('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let username = process.argv[3];
    let password = process.argv[4];
    if (!username) username = await rl.question('Usuário do produtor: ');
    if (!password) password = await rl.question('Nova senha (mínimo 8 caracteres): ');
    username = String(username || '').trim().toLowerCase();
    password = String(password || '');
    if (password.length < 8) {
      console.error('A senha precisa ter pelo menos 8 caracteres.');
      process.exitCode = 1;
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
      console.error(`Usuário "${username}" não encontrado.`);
      process.exitCode = 1;
      return;
    }
    db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hashPassword(password), user.id);
    db.prepare('DELETE FROM sessions WHERE userId = ?').run(user.id);
    console.log(`Senha de "${username}" atualizada. Todas as sessões foram encerradas.`);
  } finally {
    rl.close();
  }
}

if (process.argv.includes('--reset-password')) {
  resetPasswordCli().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  sefaz.initFromEnv().catch((error) => console.warn('[sefaz]', error.message));
  server.listen(PORT, HOST, () => {
    console.log(`AgroCaixa rodando em http://${HOST}:${PORT}`);
    console.log(`Banco SQLite: ${DB_PATH}`);
  });
}

process.on('SIGINT', () => {
  server.close(() => {
    try { db.close(); } catch {}
    process.exit(0);
  });
});
