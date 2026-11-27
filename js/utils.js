/* ============================================================
   Utilitários gerais — formatação, datas, ícones e helpers
   ============================================================ */
'use strict';

const U = (() => {

  const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brlShortFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const numFmt = new Intl.NumberFormat('pt-BR');

  /** Converte qualquer entrada em número seguro (NaN => 0). */
  function n(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (value === null || value === undefined || value === '') return 0;
    const parsed = Number(String(value).replace(/\s/g, '').replace(/\./g, (m, i, s) => (s.indexOf(',') > -1 ? '' : m)).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  /** Formata valor em reais com centavos. */
  function brl(value) {
    return brlFmt.format(n(value));
  }

  /** Formata valor em reais sem centavos (para painéis e resumos). */
  function brlShort(value) {
    return brlShortFmt.format(n(value));
  }

  function num(value, decimals = 0) {
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(n(value));
  }

  function pct(value, decimals = 1) {
    return `${num(value, decimals)}%`;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** Soma um array usando seletor opcional. */
  function sum(list, selector) {
    return (list || []).reduce((acc, item) => acc + n(selector ? selector(item) : item), 0);
  }

  // ------------------------------------------------------------------
  // Datas (sempre tratadas ao meio-dia local para evitar fuso horário)
  // ------------------------------------------------------------------
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

  function parseISO(iso) {
    if (!iso) return null;
    const parts = String(iso).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    const date = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    return isNaN(date.getTime()) ? null : date;
  }

  function toISO(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function todayISO() {
    return toISO(new Date());
  }

  function addDaysISO(days, fromISO) {
    const base = fromISO ? parseISO(fromISO) : new Date();
    if (!base) return '';
    base.setDate(base.getDate() + n(days));
    return toISO(base);
  }

  function fmtDate(iso) {
    const date = parseISO(iso);
    if (!date) return '—';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  }

  function fmtDateShort(iso) {
    const date = parseISO(iso);
    if (!date) return '—';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function fmtDateLong(iso) {
    const date = parseISO(iso);
    if (!date) return '—';
    return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
  }

  function fmtMonth(iso) {
    const date = parseISO(iso);
    if (!date) return '—';
    return `${MONTHS[date.getMonth()][0].toUpperCase()}${MONTHS[date.getMonth()].slice(1)} ${date.getFullYear()}`;
  }

  /** Diferença em dias inteiros entre duas datas (padrão: hoje). */
  function diffDays(fromISO, toISOValue) {
    const from = parseISO(fromISO);
    const to = toISOValue === undefined ? new Date() : parseISO(toISOValue);
    if (!from || !to) return 0;
    const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((b - a) / 86400000);
  }

  /** Dias entre hoje e a data (negativo = passado). */
  function daysUntil(iso) {
    return diffDays(todayISO(), iso);
  }

  /** Dias desde uma data até hoje. */
  function daysSince(iso) {
    return diffDays(iso, todayISO());
  }

  function todayLabel() {
    const d = new Date();
    const wd = WEEKDAYS[d.getDay()];
    return `${wd[0].toUpperCase()}${wd.slice(1)}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Bom dia';
    if (h < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  // ------------------------------------------------------------------
  // Texto / HTML
  // ------------------------------------------------------------------
  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'AF';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function icon(name, cls = '') {
    return `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function plural(count, singular, pluralForm) {
    return n(count) === 1 ? singular : (pluralForm || singular + 's');
  }

  function titleCase(text) {
    return String(text || '').replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  function debounce(fn, wait = 200) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  function download(filename, content, mime = 'application/json') {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /** Valida uma data ISO. */
  function isValidISODate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && parseISO(value) !== null;
  }

  return {
    n, brl, brlShort, num, pct, clamp, sum,
    parseISO, toISO, todayISO, addDaysISO, fmtDate, fmtDateShort, fmtDateLong, fmtMonth,
    diffDays, daysUntil, daysSince, todayLabel, greeting,
    esc, initials, icon, plural, titleCase, uid, debounce, download, isValidISODate,
    MONTHS, WEEKDAYS
  };
})();

/** Atalho global de escape de HTML, usado nas telas. */
const h = (value) => U.esc(value);
