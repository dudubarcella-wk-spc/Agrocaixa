/* ============================================================
   AgroCaixa — integração direta com Web Services da SEFAZ
   - Consulta de situação de NF-e/NFC-e (modelo 55/65) pela chave
   - Consulta de status do autorizador
   - TLS com certificado digital A1 (.pfx) e SOAP 1.2
   - Sem assinatura XML: consultas e status não exigem XMLDSig
   ============================================================ */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const tls = require('node:tls');
const https = require('node:https');
const dns = require('node:dns');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
if (typeof dns.setDefaultResultOrder === 'function') dns.setDefaultResultOrder('ipv4first');

const SOAP_ENVELOPE = 'http://www.w3.org/2003/05/soap-envelope';
const NFE_NS = 'http://www.portalfiscal.inf.br/nfe';
const WSDL_CONSULTA = `${NFE_NS}/wsdl/NFeConsultaProtocolo4`;
const WSDL_STATUS = `${NFE_NS}/wsdl/NFeStatusServico4`;
const ACTIONS = {
  consulta: `${WSDL_CONSULTA}/nfeConsultaNF`,
  status: `${WSDL_STATUS}/nfeStatusServicoNF`
};

// Endpoints oficiais compilados dos catálogos do nfephp-org/sped-nfe
// (wsnfe_4.00_mod55.xml e wsnfe_4.00_mod65.xml). UFs sem serviço próprio
// usam o autorizador indicado pelo catálogo (SVRS ou SVAN).
const UFS = {
  AC: { cUF: 12, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  AL: { cUF: 27, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  AM: { cUF: 13, homologacao: { consulta: 'https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4', status: 'https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4' }, producao: { consulta: 'https://nfce.sefaz.am.gov.br/nfce-services/services/NfeConsulta4', status: 'https://nfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4' } },
  AP: { cUF: 16, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  BA: { cUF: 29, homologacao: { consulta: 'https://hnfe.sefaz.ba.gov.br/webservices/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx', status: 'https://hnfe.sefaz.ba.gov.br/webservices/NFeStatusServico4/NFeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.sefaz.ba.gov.br/webservices/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx', status: 'https://nfe.sefaz.ba.gov.br/webservices/NFeStatusServico4/NFeStatusServico4.asmx' } },
  CE: { cUF: 23, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  DF: { cUF: 53, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  ES: { cUF: 32, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  GO: { cUF: 52, homologacao: { consulta: 'https://homolog.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4', status: 'https://homolog.sefaz.go.gov.br/nfe/services/NFeStatusServico4' }, producao: { consulta: 'https://nfe.sefaz.go.gov.br/nfe/services/NFeConsultaProtocolo4', status: 'https://nfe.sefaz.go.gov.br/nfe/services/NFeStatusServico4' } },
  MA: { cUF: 21, homologacao: { consulta: 'https://hom.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx', status: 'https://hom.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx' }, producao: { consulta: 'https://www.sefazvirtual.fazenda.gov.br/NFeConsultaProtocolo4/NFeConsultaProtocolo4.asmx', status: 'https://www.sefazvirtual.fazenda.gov.br/NFeStatusServico4/NFeStatusServico4.asmx' } },
  MG: { cUF: 31, homologacao: { consulta: 'https://hnfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4', status: 'https://hnfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4' }, producao: { consulta: 'https://nfce.fazenda.mg.gov.br/nfce/services/NFeConsultaProtocolo4', status: 'https://nfce.fazenda.mg.gov.br/nfce/services/NFeStatusServico4' } },
  MS: { cUF: 50, homologacao: { consulta: 'https://hom.nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4', status: 'https://hom.nfce.sefaz.ms.gov.br/ws/NFeStatusServico4' }, producao: { consulta: 'https://nfce.sefaz.ms.gov.br/ws/NFeConsultaProtocolo4', status: 'https://nfce.sefaz.ms.gov.br/ws/NFeStatusServico4' } },
  MT: { cUF: 51, homologacao: { consulta: 'https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeConsulta4', status: 'https://homologacao.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4' }, producao: { consulta: 'https://nfce.sefaz.mt.gov.br/nfcews/services/NfeConsulta4', status: 'https://nfce.sefaz.mt.gov.br/nfcews/services/NfeStatusServico4' } },
  PA: { cUF: 15, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  PB: { cUF: 25, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  PE: { cUF: 26, homologacao: { consulta: 'https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeConsultaProtocolo4', status: 'https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/NFeStatusServico4' }, producao: { consulta: 'https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeConsultaProtocolo4', status: 'https://nfe.sefaz.pe.gov.br/nfe-service/services/NFeStatusServico4' } },
  PI: { cUF: 22, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  PR: { cUF: 41, homologacao: { consulta: 'https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4', status: 'https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeStatusServico4' }, producao: { consulta: 'https://nfce.sefa.pr.gov.br/nfce/NFeConsultaProtocolo4', status: 'https://nfce.sefa.pr.gov.br/nfce/NFeStatusServico4' } },
  RJ: { cUF: 33, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  RN: { cUF: 24, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  RO: { cUF: 11, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  RR: { cUF: 14, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  RS: { cUF: 43, homologacao: { consulta: 'https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfce-homologacao.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfce.sefazrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfce.sefazrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' } },
  // NFC-e de SC usa o autorizador SVRS específico de varejo.
  SC: { cUF: 42, homologacao: { consulta: 'https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfce-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfce.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' } },
  SE: { cUF: 28, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } },
  SP: { cUF: 35, homologacao: { consulta: 'https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx', status: 'https://homologacao.nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx' }, producao: { consulta: 'https://nfce.fazenda.sp.gov.br/ws/NFeConsultaProtocolo4.asmx', status: 'https://nfce.fazenda.sp.gov.br/ws/NFeStatusServico4.asmx' } },
  TO: { cUF: 17, homologacao: { consulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeStatusServico/NfeStatusServico4.asmx' }, producao: { consulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NfeConsulta4.asmx', status: 'https://nfe.svrs.rs.gov.br/ws/NfeStatusServico/NFeStatusServico4.asmx' } }
};

const SITUACOES = {
  '100': 'Autorizada', '101': 'Cancelada', '110': 'Inutilizada',
  '150': 'Suspensa', '151': 'Cancelada por evento', '155': 'Cancelada (substituição)',
  '205': 'Não encontrada na SEFAZ', '217': 'Não encontrada na SEFAZ'
};

// Páginas oficiais de consulta pública por chave de acesso (sem certificado).
// Publicadas no Portal Nacional da NFC-e (Encat) e nos portais das SEFAZ estaduais.
const PORTAL_CONSULTA = {
  11: 'https://nfce.sefin.ro.gov.br/home.jsp',
  12: 'https://sefaznet.ac.gov.br/nfce/consulta.xhtml',
  13: 'https://sistemas.sefaz.am.gov.br/nfceweb/formConsulta.do',
  14: 'https://portalweb.sefaz.rr.gov.br/nfce/servlet/wp_consulta_nfce',
  15: 'https://app.sefa.pa.gov.br/consulta-nfce/#/consulta',
  16: 'https://sefaz.ap.gov.br/sate/seg/SEGf_AcessarFuncao.jsp?cdFuncao=FIS_1261',
  17: 'https://sefaz.to.gov.br/nfce',
  21: 'https://nfce.sefaz.ma.gov.br/portal/consultarnfce.jsp',
  22: 'https://sefaz.pi.gov.br/nfce/consulta/',
  23: 'https://nfce.sefaz.ce.gov.br/pages/consultaNota.jsf',
  24: 'https://nfce.sefaz.rn.gov.br/portalDFE/NFCe/ConsultaNFCe.aspx',
  25: 'https://sefaz.pb.gov.br/servirtual/documentos-fiscais/nfc-e/consultar-nfc-e',
  26: 'https://nfce.sefaz.pe.gov.br/nfce/consulta',
  27: 'https://nfce.sefaz.al.gov.br/consultaNFCe.htm',
  28: 'https://nfce.sefaz.se.gov.br/portal/portalNoticias.jsp',
  29: 'https://nfe.sefaz.ba.gov.br/servicos/nfce/Modulos/Geral/NFCEC_consulta_chave_acesso.aspx',
  31: 'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/consultaarg.xhtml',
  32: 'https://app.sefaz.es.gov.br/ConsultaNFCe/Default.aspx',
  33: 'https://consultadfe.fazenda.rj.gov.br/consultaDFe/paginas/consultaChaveAcesso.faces',
  35: 'https://nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaPublica.aspx',
  41: 'https://sped.fazenda.pr.gov.br/NFCe/webservices/sped/nfce/completa',
  42: 'https://sat.sef.sc.gov.br/tax.net/Sat.Dfe.NFCe.Web/Consultas/ConsultaPublicaNFCe.aspx',
  43: 'https://dfe-portal.svrs.rs.gov.br/NFCE/Consulta',
  50: 'https://dfe.ms.gov.br/nfce/consulta/',
  51: 'https://sefaz.mt.gov.br/nfce/consultanfce',
  52: 'https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfe/consulta-completa',
  53: 'https://ww1.receita.fazenda.df.gov.br/documentosfiscais/consultar'
};

/** Identifica a UF pela chave e devolve o portal público de consulta daquela UF. */
function portalDaChave(chave) {
  const raw = String(chave || '').replace(/\s/g, '');
  const cUF = Number(raw.slice(0, 2));
  const sigla = Object.keys(UFS).find((uf) => UFS[uf].cUF === cUF) || '';
  return { uf: sigla, cUF, url: PORTAL_CONSULTA[cUF] || 'https://www.nfce.fazenda.gov.br/' };
}

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Valida a chave de acesso de 44 dígitos, incluindo o dígito verificador. */
function validarChave(value) {
  const chave = digits(value);
  if (chave.length !== 44) return { valida: false, chave, motivo: 'A chave precisa ter 44 dígitos.' };
  const pesos = [2, 3, 4, 5, 6, 7, 8, 9];
  let soma = 0;
  for (let i = 42, p = 0; i >= 0; i -= 1, p += 1) {
    soma += Number(chave[i]) * pesos[p % pesos.length];
  }
  const resto = soma % 11;
  let digito = 11 - resto;
  if (digito >= 10) digito = 0;
  if (digito !== Number(chave[43])) {
    return { valida: false, chave, motivo: 'Dígito verificador inválido. Confira a chave digitada.' };
  }
  const uf = chave.slice(0, 2).padStart(2, '0');
  const cuf = Number(uf);
  const modelo = chave.slice(20, 22);
  if (modelo !== '55' && modelo !== '65') {
    return { valida: false, chave, motivo: 'Modelo de documento não suportado (use NF-e 55 ou NFC-e 65).' };
  }
  if (!Object.values(UFS).some((item) => item.cUF === cuf)) {
    return { valida: false, chave, motivo: 'UF da chave não reconhecida.' };
  }
  return { valida: true, chave, modelo, cUF: cuf };
}

/** Extrai uma chave de um XML de NFC-e, DANFE ou texto colado. */
function extrairChave(texto) {
  const raw = String(texto || '');
  const chave = /[0-9A-Z]{44}/i;
  const tags = raw.match(new RegExp(`<chNFe[^>]*>\\s*(${chave.source})\\s*</chNFe>`, 'gi')) || [];
  if (tags[0]) {
    const found = tags[0].match(chave);
    if (found) return found[0].toUpperCase();
  }
  const ids = raw.match(/Id\s*=\s*["']NFe([0-9A-Z]{44})["']/i) || [];
  if (ids[1]) return ids[1].toUpperCase();
  const plain = raw.match(new RegExp(`\\b${chave.source}\\b`, 'i'));
  return plain ? plain[0].toUpperCase() : '';
}

/** Parser XML mínimo, suficiente para os retornos SOAP da SEFAZ. */
function parseXml(source) {
  let xml = String(source || '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, value) => value)
    .replace(/(<\/?)([A-Za-z_][\w.-]*):/g, '$1');

  const root = { __children: {}, __text: '' };
  const stack = [root];
  const token = /<(\/?)([A-Za-z_][\w.-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let match;
  while ((match = token.exec(xml)) !== null) {
    const [full, closing, name, attrs, selfClosing, text] = match;
    if (text !== undefined) {
      const value = text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .replace(/&amp;/g, '&');
      stack[stack.length - 1].__text += value;
      continue;
    }
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const node = { __children: {}, __text: '', __attrs: attrs || '' };
    const parent = stack[stack.length - 1];
    if (!parent.__children[name]) parent.__children[name] = [];
    parent.__children[name].push(node);
    if (!selfClosing && !/\/\s*>$/.test(full)) stack.push(node);
  }

  function simplify(node) {
    const keys = Object.keys(node.__children);
    const text = node.__text.trim();
    if (!keys.length) return text;
    const out = {};
    keys.forEach((key) => {
      const values = node.__children[key].map(simplify);
      out[key] = values.length === 1 ? values[0] : values;
    });
    if (text) out.__text = text;
    return out;
  }
  return simplify(root);
}

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function asArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

function text(value) {
  const item = first(value);
  if (item === undefined || item === null) return '';
  return typeof item === 'object' ? String(item.__text || '') : String(item);
}

function number(value) {
  const n = Number(String(text(value)).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function isoDate(value) {
  const raw = text(value);
  const match = raw.match(/(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?/);
  if (!match) return raw;
  return `${match[1]}-${match[2]}-${match[3]}${match[4] ? `T${match[4]}:${match[5]}:${match[6]}` : ''}`;
}

/** Converte um retorno SOAP ou um XML solto de NFC-e/NF-e em dados amigáveis. */
function normalizarConsulta(xml, chave) {
  const parsed = parseXml(xml);
  const envelope = parsed.Envelope || parsed['soap12:Envelope'];
  // XMLs baixados costumam vir com raiz nfeProc (NFe + protNFe) ou NFe.
  const root = envelope || (parsed.nfeProc ? first(parsed.nfeProc) : null) || parsed;
  const body = root.Body || root;
  let ret = first(body.retConsSitNFe) || first(body.retConsNF) || first(body.retorno);
  let local = false;
  let protInf = {};
  let proc = {};
  let infNFe = {};
  let eventosBrutos = [];

  if (ret) {
    protInf = first(first(ret.protNFe)?.infProt) || {};
    proc = first(ret.procNFe) || first(ret.nfe) || {};
    infNFe = first(proc.infNFe) || first(first(proc.NFe)?.infNFe) || {};
    eventosBrutos = asArray(first(ret.procEventoNFe)?.evento || ret.evento);
  } else {
    // XML baixado pelo contribuinte: procNFe, nfeProc, NFe ou apenas infNFe.
    local = true;
    protInf = first(first(body.protNFe)?.infProt) || first(body.infProt) || {};
    ret = first(body.NFe) || first(body.nfe) || first(body.procNFe) || body;
    proc = ret;
    infNFe = first(ret.infNFe) || first(first(ret.NFe)?.infNFe) || first(first(ret.nfe)?.infNFe) || {};
    eventosBrutos = asArray(
      first(body.procEventoNFe)?.evento || body.evento ||
      first(ret.procEventoNFe)?.evento || ret.evento
    );
  }

  const situationCode = text(protInf.cStat) || text(ret.cStat);
  const ide = first(infNFe.ide) || {};
  const emit = first(infNFe.emit) || {};
  const dest = first(infNFe.dest) || {};
  const total = first(first(infNFe.total)?.ICMSTot) || {};
  const detalhes = asArray(infNFe.det).map((item) => {
    const prod = first(item.prod) || {};
    const imposto = first(item.imposto) || {};
    const icms = first(first(imposto.ICMS)?.ICMS00) || first(first(imposto.ICMS)?.ICMS60) ||
      first(first(imposto.ICMS)?.ICMS90) || first(first(imposto.ICMS)?.ICMSSN102) ||
      first(first(imposto.ICMS)?.ICMSSN500) || first(first(imposto.ICMS)?.ICMSSN900) || {};
    return {
      numero: text(prod.nItem),
      descricao: text(prod.xProd),
      codigo: text(prod.cProd),
      ncm: text(prod.NCM),
      cfop: text(prod.CFOP),
      quantidade: number(prod.qCom),
      unidade: text(prod.uCom),
      valorUnitario: number(prod.vUnCom),
      valorTotal: number(prod.vProd),
      csosn: text(icms.CSOSN),
      cst: text(icms.CST),
      aliquotaIcms: number(icms.pICMS),
      valorIcms: number(icms.vICMS)
    };
  }).filter((item) => item.descricao || item.valorTotal);

  const eventos = [];
  eventosBrutos.forEach((evento) => {
    const info = first(evento.infEvento) || {};
    if (!info || !Object.keys(info).length) return;
    eventos.push({
      tipo: text(info.tpEvento),
      descricao: text(info.xEvento),
      data: isoDate(info.dhEvento),
      protocolo: text(info.nProt),
      sequencia: text(info.nSeqEvento)
    });
  });

  const situacao = local && !situationCode ? {
    codigo: '',
    motivo: 'Dados lidos do arquivo informado. Para conferir a situação na SEFAZ, abra a consulta pública do estado.',
    label: 'Lido do XML',
    autorizada: false
  } : {
    codigo: situationCode,
    motivo: text(protInf.xMotivo) || text(ret.xMotivo) || 'Situação não informada pela SEFAZ.',
    label: SITUACOES[situationCode] || (Number(situationCode) >= 100 ? 'Situação informada pela SEFAZ' : 'Sem retorno da SEFAZ'),
    autorizada: situationCode === '100'
  };

  return {
    chave: text(protInf.chNFe) || chave || text(ret.chNFe) || text(infNFe.Id).replace(/^NFe/i, ''),
    modelo: text(ide.mod) || (chave ? chave.slice(20, 22) : ''),
    serie: text(ide.serie),
    numero: text(ide.nNF),
    dataEmissao: isoDate(ide.dhEmi),
    tpAmb: text(ide.tpAmb) || text(ret.tpAmb),
    situacao,
    protocolo: text(protInf.nProt),
    protocoloData: isoDate(protInf.dhRecbto),
    emitente: { nome: text(emit.xNome), fantasia: text(emit.xFant), cnpj: digits(emit.CNPJ) || digits(emit.CPF), uf: text(emit.UF), municipio: text(emit.xMun) },
    destinatario: { nome: text(dest.xNome), cnpj: digits(dest.CNPJ) || digits(dest.CPF), uf: text(dest.UF) },
    valores: {
      total: number(total.vNF),
      produtos: number(total.vProd),
      desconto: number(total.vDesc),
      frete: number(total.vFrete),
      icms: number(total.vICMS),
      ipi: number(total.vIPI),
      pis: number(total.vPIS),
      cofins: number(total.vCOFINS)
    },
    itens: detalhes,
    cfop: detalhes[0]?.cfop || '',
    csosn: detalhes[0]?.csosn || '',
    eventos,
    autorizador: text(ret.xServ) || text(ret.verAplic),
    consultadoEm: new Date().toISOString()
  };
}

function normalizarStatus(xml) {
  const parsed = parseXml(xml);
  const envelope = parsed.Envelope || parsed;
  const body = envelope.Body || envelope;
  const ret = first(body.retConsStatServ) || first(body.retorno) || {};
  const codigo = text(ret.cStat);
  return {
    codigo,
    motivo: text(ret.xMotivo),
    operando: codigo === '107',
    ambiente: text(ret.tpAmb) === '1' ? 'produção' : 'homologação',
    uf: text(ret.cUF),
    data: isoDate(ret.dhRecbto),
    versao: text(ret.verAplic),
    observacao: text(ret.xObs)
  };
}

function envelopeSoap(servico, cUF, ambiente, chave) {
  const wsdl = servico === 'status' ? WSDL_STATUS : WSDL_CONSULTA;
  const dados = servico === 'status'
    ? `<consStatServ xmlns="${NFE_NS}" versao="4.00"><tpAmb>${ambiente}</tpAmb><cUF>${cUF}</cUF><xServ>STATUS</xServ></consStatServ>`
    : `<consSitNFe xmlns="${NFE_NS}" versao="4.00"><tpAmb>${ambiente}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${chave}</chNFe></consSitNFe>`;
  return `<?xml version="1.0" encoding="UTF-8"?>` +
    `<soap12:Envelope xmlns:soap12="${SOAP_ENVELOPE}"><soap12:Body>` +
    `<nfeDadosMsg xmlns="${wsdl}">${dados}</nfeDadosMsg>` +
    `</soap12:Body></soap12:Envelope>`;
}

/** Cria a camada de integração ligada ao SQLite do AgroCaixa. */
function createSefaz({ db, dataDir, env = process.env }) {
  const CERT_DIR = path.join(dataDir, 'certificates');
  const CONFIG_PATH = path.join(dataDir, '.sefaz-key');
  const TEST_ENDPOINT = env.AGROCAIXA_SEFAZ_ENDPOINT || '';
  fs.mkdirSync(CERT_DIR, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(CERT_DIR, 0o700); } catch { /* permissão do sistema de arquivos */ }

  db.exec(`
    CREATE TABLE IF NOT EXISTS sefaz_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      uf TEXT NOT NULL DEFAULT 'SC',
      environment TEXT NOT NULL DEFAULT '2',
      certFile TEXT NOT NULL,
      passwordEnc TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    )
  `);

  function key() {
    if (!fs.existsSync(CONFIG_PATH)) {
      fs.writeFileSync(CONFIG_PATH, crypto.randomBytes(32), { mode: 0o600 });
    }
    try { fs.chmodSync(CONFIG_PATH, 0o600); } catch { /* ignora */ }
    return fs.readFileSync(CONFIG_PATH);
  }

  function encrypt(value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const body = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
    return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${body.toString('base64')}`;
  }

  function decrypt(value) {
    try {
      const [version, iv, tag, body] = String(value || '').split(':');
      if (version !== 'v1') return '';
      const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  function row() {
    return db.prepare('SELECT * FROM sefaz_config WHERE id = 1').get() || null;
  }

  function caBundle() {
    const caPath = env.AGROCAIXA_SEFAZ_CA;
    if (!caPath) return undefined;
    try { return fs.readFileSync(caPath); } catch { return undefined; }
  }

  function endpoint(config, servico) {
    if (TEST_ENDPOINT) return TEST_ENDPOINT;
    const uf = UFS[String(config.uf || '').toUpperCase()];
    if (!uf) throw fail(400, 'UF do certificado não configurada.');
    const ambiente = String(config.environment) === '1' ? 'producao' : 'homologacao';
    const url = uf[ambiente]?.[servico];
    if (!url) throw fail(400, 'Endpoint da SEFAZ não disponível para esta UF.');
    return url;
  }

  /** Lê metadados do PFX. Usa openssl quando disponível; nunca é obrigatório. */
  async function certificateInfo(file, password) {
    let stdout = '';
    try {
      stdout = (await execFileAsync('openssl', ['pkcs12', '-in', file, '-nokeys', '-clcerts', '-passin', 'env:AGROCAIXA_PFX_PASS'], {
        env: { ...process.env, AGROCAIXA_PFX_PASS: password }
      })).stdout;
    } catch {
      try {
        stdout = (await execFileAsync('openssl', ['pkcs12', '-legacy', '-in', file, '-nokeys', '-clcerts', '-passin', 'env:AGROCAIXA_PFX_PASS'], {
          env: { ...process.env, AGROCAIXA_PFX_PASS: password }
        })).stdout;
      } catch { /* metadados opcionais */ }
    }
    const pem = (stdout.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/) || [])[0] || '';
    try {
      const cert = new crypto.X509Certificate(pem);
      const dias = Math.ceil((Date.parse(cert.validTo) - Date.now()) / 86400000);
      return {
        subject: cert.subject.replace(/\n/g, ', '),
        issuer: cert.issuer.replace(/\n/g, ', '),
        serialNumber: cert.serialNumber,
        validFrom: cert.validFrom,
        validTo: cert.validTo,
        expiresInDays: dias,
        expired: dias < 0
      };
    } catch {
      return null;
    }
  }

  async function saveConfig({ uf, environment, certificateBase64, password }) {
    const sigla = String(uf || '').trim().toUpperCase();
    if (!UFS[sigla]) throw fail(400, 'Escolha uma UF válida.');
    const amb = String(environment) === '1' ? '1' : '2';
    const pass = String(password || '');
    let pfx;
    try {
      pfx = Buffer.from(String(certificateBase64 || '').replace(/^data:[^;]+;base64,/, ''), 'base64');
    } catch {
      throw fail(400, 'Arquivo de certificado inválido.');
    }
    if (!pfx.length || pfx.length > 2 * 1024 * 1024) throw fail(400, 'Envie um certificado .pfx de até 2 MB.');
    try {
      tls.createSecureContext({ pfx, passphrase: pass, ca: caBundle() });
    } catch (error) {
      throw fail(400, 'Não foi possível abrir o certificado. Confira o arquivo .pfx e a senha.');
    }

    const nome = `${crypto.randomUUID()}.pfx`;
    const destino = path.join(CERT_DIR, nome);
    fs.writeFileSync(destino, pfx, { mode: 0o600 });
    try {
      const info = await certificateInfo(destino, pass);
      if (info && info.expired) throw fail(400, 'Este certificado está vencido.');
      const now = new Date().toISOString();
      const anterior = row();
      db.prepare(`INSERT OR REPLACE INTO sefaz_config (id, uf, environment, certFile, passwordEnc, updatedAt)
        VALUES (1, ?, ?, ?, ?, ?)`).run(sigla, amb, nome, encrypt(pass), now);
      if (anterior && anterior.certFile !== nome) {
        try { fs.unlinkSync(path.join(CERT_DIR, anterior.certFile)); } catch { /* ignora */ }
      }
      return publicConfig();
    } catch (error) {
      try { fs.unlinkSync(destino); } catch { /* ignora */ }
      throw error;
    }
  }

  function deleteConfig() {
    const atual = row();
    if (atual) {
      try { fs.unlinkSync(path.join(CERT_DIR, atual.certFile)); } catch { /* ignora */ }
      db.prepare('DELETE FROM sefaz_config WHERE id = 1').run();
    }
  }

  async function publicConfig() {
    const config = row();
    if (!config) return { configured: false, uf: '', environment: '2', certificate: null, updatedAt: null, testEndpoint: Boolean(TEST_ENDPOINT) };
    const file = path.join(CERT_DIR, config.certFile);
    if (!fs.existsSync(file)) return { configured: false, uf: config.uf, environment: config.environment, certificate: null, updatedAt: config.updatedAt, testEndpoint: Boolean(TEST_ENDPOINT) };
    const password = decrypt(config.passwordEnc);
    let metadata = null;
    try {
      tls.createSecureContext({ pfx: fs.readFileSync(file), passphrase: password, ca: caBundle() });
      metadata = await certificateInfo(file, password);
    } catch { /* senha inválida ou arquivo corrompido */ }
    return {
      configured: true,
      uf: config.uf,
      environment: String(config.environment),
      environmentLabel: String(config.environment) === '1' ? 'Produção' : 'Homologação',
      endpoint: endpoint(config, 'consulta'),
      certificate: metadata,
      readable: Boolean(metadata),
      updatedAt: config.updatedAt,
      testEndpoint: Boolean(TEST_ENDPOINT)
    };
  }

  function active() {
    const config = row();
    if (!config) throw fail(400, 'Configure o certificado digital antes de consultar a SEFAZ.');
    const file = path.join(CERT_DIR, config.certFile);
    if (!fs.existsSync(file)) throw fail(400, 'Arquivo do certificado não encontrado. Configure o certificado novamente.');
    return { config, file, password: decrypt(config.passwordEnc) };
  }

  function soap(servico, config, file, password, chave) {
    const url = endpoint(config, servico);
    const body = envelopeSoap(servico, UFS[config.uf].cUF, String(config.environment), chave);
    const ca = caBundle();
    return new Promise((resolve, reject) => {
      const target = new URL(url);
      const req = https.request(target, {
        method: 'POST',
        family: 4,
        pfx: fs.readFileSync(file),
        passphrase: password,
        ...(ca ? { ca } : {}),
        headers: {
          'Content-Type': `application/soap+xml; charset=utf-8; action="${ACTIONS[servico]}"`,
          'Content-Length': Buffer.byteLength(body),
          Accept: 'application/soap+xml, text/xml'
        },
        timeout: 20000
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            const fault = (raw.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i) || [])[1] || '';
            return reject(fail(502, `A SEFAZ respondeu ${res.statusCode}. ${fault}`.trim()));
          }
          if (/<soap12:Fault|<Fault/i.test(raw)) {
            const detail = (raw.match(/<xMotivo[^>]*>([\s\S]*?)<\/xMotivo>/i) || raw.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i) || [])[1] || 'Falha no Web Service da SEFAZ.';
            return reject(fail(502, detail.replace(/<[^>]+>/g, '').trim()));
          }
          resolve(raw);
        });
      });
      req.on('timeout', () => req.destroy(fail(504, 'A SEFAZ não respondeu a tempo. Tente novamente.')));
      req.on('error', (error) => {
        if (error.status) return reject(error);
        const message = /certificate|ssl|tls|mac verify|bad decrypt|unknown ca|unable to verify/i.test(error.message)
          ? 'Falha no TLS com o certificado digital. Confira o certificado, a senha e a CA da UF.'
          : `Não foi possível conectar à SEFAZ: ${error.message}`;
        reject(fail(502, message));
      });
      req.write(body);
      req.end();
    });
  }

  async function status() {
    const { config, file, password } = active();
    const raw = await soap('status', config, file, password);
    const result = normalizarStatus(raw);
    result.endpoint = endpoint(config, 'status');
    result.consultadoEm = new Date().toISOString();
    return result;
  }

  /**
   * Consulta sem exigir certificado:
   * - com XML/texto do DANFE, os dados são lidos localmente na hora;
   * - com apenas a chave, devolve o link da consulta pública oficial da UF;
   * - se houver certificado configurado, a consulta direta à SEFAZ é usada
   *   para confirmar os dados (e o XML local serve como fallback).
   */
  async function consultar(chave, { xml = '', somenteLocal = false } = {}) {
    const texto = String(xml || '').trim();
    const check = validarChave(chave || extrairChave(texto));
    const chaveFinal = check.valida ? check.chave : (extrairChave(texto) || String(chave || '').replace(/\s/g, '').toUpperCase());
    if (!chaveFinal) throw fail(400, check.motivo || 'Informe a chave de acesso ou o XML da nota.');
    const portal = portalDaChave(chaveFinal);
    const temCertificado = Boolean(row());

    if (texto) {
      const nota = normalizarConsulta(texto, chaveFinal);
      if (!nota.chave) throw fail(400, 'Não foi possível localizar a chave no arquivo informado.');
      nota.uf = portal.uf || nota.emitente.uf || '';
      nota.ambiente = nota.tpAmb || '';
      const resultado = { nota, chave: chaveFinal, portal, origem: 'xml', verificadoOnline: false };
      if (temCertificado && !somenteLocal) {
        try {
          const { config, file, password } = active();
          const raw = await soap('consulta', config, file, password, chaveFinal);
          const confirmada = normalizarConsulta(raw, chaveFinal);
          confirmada.uf = config.uf;
          confirmada.ambiente = String(config.environment);
          return { nota: confirmada, chave: chaveFinal, portal, origem: 'sefaz', verificadoOnline: true, xmlBruto: raw };
        } catch (error) {
          resultado.aviso = `Não foi possível confirmar online: ${error.message}`;
        }
      }
      return resultado;
    }

    if (!check.valida) throw fail(400, check.motivo);

    if (!temCertificado) {
      return {
        nota: null,
        chave: chaveFinal,
        portal,
        origem: 'portal',
        verificadoOnline: false,
        aviso: 'Sem certificado, a consulta é feita na página oficial da SEFAZ do estado. Você também pode colar ou importar o XML para ler os dados aqui.'
      };
    }

    const { config, file, password } = active();
    const raw = await soap('consulta', config, file, password, chaveFinal);
    const nota = normalizarConsulta(raw, chaveFinal);
    nota.ambiente = String(config.environment);
    nota.uf = config.uf;
    return { nota, chave: chaveFinal, portal, origem: 'sefaz', verificadoOnline: true, xmlBruto: raw };
  }

  async function initFromEnv() {
    if (row() || !env.AGROCAIXA_SEFAZ_CERT) return false;
    const certPath = env.AGROCAIXA_SEFAZ_CERT;
    try {
      const pfx = fs.readFileSync(certPath).toString('base64');
      await saveConfig({
        uf: env.AGROCAIXA_SEFAZ_UF || 'SC',
        environment: env.AGROCAIXA_SEFAZ_ENV === '1' ? '1' : '2',
        certificateBase64: pfx,
        password: env.AGROCAIXA_SEFAZ_PASSWORD || ''
      });
      console.log(`[sefaz] Certificado carregado de ${certPath} (UF ${env.AGROCAIXA_SEFAZ_UF || 'SC'}).`);
      return true;
    } catch (error) {
      console.warn(`[sefaz] Não foi possível carregar o certificado: ${error.message}`);
      return false;
    }
  }

  return {
    UFS, validarChave, extrairChave, portalDaChave, normalizarConsulta, normalizarStatus, parseXml,
    getConfig: publicConfig, saveConfig, deleteConfig, status, consultar, initFromEnv
  };
}

module.exports = { createSefaz, UFS, validarChave, extrairChave, portalDaChave, parseXml, normalizarConsulta };
