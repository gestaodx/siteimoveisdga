#!/usr/bin/env node
/* DGA Imóveis — gerador do site estático.
   Uso: node build.js   →   gera a pasta site/ pronta para publicar. */
'use strict';
const fs = require('fs');
const path = require('path');

// ZIP sem compressão, sem dependências (usado para a extensão do garimpo); data fixa para o arquivo só mudar quando o conteúdo mudar
function zipSimples(arquivos) {
  const tab = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tab[n] = c >>> 0; }
  const crc = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = tab[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const hora = 0, dia = ((2026 - 1980) << 9) | (11 << 5) | 25;
  const locais = [], centrais = []; let pos = 0;
  for (const [nome, dados] of arquivos) {
    const n = Buffer.from(nome, 'utf8'), c = crc(dados);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(0, 8);
    l.writeUInt16LE(hora, 10); l.writeUInt16LE(dia, 12); l.writeUInt32LE(c, 14); l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(dados.length, 22); l.writeUInt16LE(n.length, 26);
    const ce = Buffer.alloc(46); ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt16LE(0x0800, 8);
    ce.writeUInt16LE(hora, 12); ce.writeUInt16LE(dia, 14); ce.writeUInt32LE(c, 16); ce.writeUInt32LE(dados.length, 20); ce.writeUInt32LE(dados.length, 24); ce.writeUInt16LE(n.length, 28); ce.writeUInt32LE(pos, 42);
    locais.push(l, n, dados); centrais.push(ce, n); pos += 30 + n.length + dados.length;
  }
  const dir = Buffer.concat(centrais), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, dir, fim]);
}
const C = require('./src/assets/js/card.js');

const RAIZ = __dirname;
const SAIDA = path.join(RAIZ, 'site');
const S = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/site.json'), 'utf8'));
const IMS = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/imoveis.json'), 'utf8'));
// imóveis vendidos ("vendido": true, pedido do cliente em 25/11/2026): continuam no site com a faixa "Imóvel Vendido",
// no fim das listas, e ficam fora de tudo que fala em imóveis disponíveis (destaques, buscas, "Disponíveis agora", llms.txt)
IMS.sort((a, b) => (a.vendido ? 1 : 0) - (b.vendido ? 1 : 0));
const DISP = IMS.filter((im) => !im.vendido);
const DIC = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/dicionario.json'), 'utf8'));
const SEO = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/seo.json'), 'utf8')); // buscas, guia e textos de SEO/GEO
const { esc, icon, fmt, fmtCurto, plural } = C;
// Versão dos arquivos CSS/JS = resumo do conteúdo: só muda quando o estilo, os scripts ou os dados mudam,
// assim uma publicação sem alteração não reescreve as páginas e o navegador/CDN renovam o cache na hora certa.
const VERSAO = (() => {
  const h = require('crypto').createHash('sha1');
  const juntar = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).forEach((e) => {
    const p = path.join(d, e.name);
    if (/^seo/.test(e.name)) return; // o banco de SEO muda todo dia e não afeta CSS/JS
    if (e.isDirectory()) juntar(p); else h.update(e.name).update(fs.readFileSync(p));
  });
  ['src/assets/css', 'src/assets/js', 'data'].forEach((d) => juntar(path.join(RAIZ, d)));
  return h.digest('hex').slice(0, 8);
})();
// Domínio do site. Vazio em data/site.json = o instalar.php grava o domínio definitivo no servidor.
const MARCADOR = 'dominio-do-site.invalid';
const DOMINIO = (S.dominio || 'https://' + MARCADOR).replace(/\/$/, '');

const X = require('./src/seo.js')({ S, SEO, DOMINIO }); // títulos, descrições, perguntas e dados estruturados
// tag do Google (Google Ads, contêiner AW-17927346762), enviada pelo cliente em 18/11: logo após o <head> de cada página, uma vez só
const TAG_GOOGLE = fs.readFileSync(path.join(RAIZ, 'src/tag-google.html'), 'utf8');
// Pixel da Meta (Meta Ads, id 1150695619826366), enviado pelo cliente em 21/11: o script vai no <head> de cada página, uma vez só;
// a parte <noscript> (imagem 1x1 para quem está sem JavaScript) vai logo após o <body>, porque imagem não é permitida dentro do <head>
const PIXEL_META = fs.readFileSync(path.join(RAIZ, 'src/pixel-meta.html'), 'utf8');
const PIXEL_META_HEAD = PIXEL_META.replace(/<noscript>[\s\S]*?<\/noscript>\n?/, '');
// alt="" na imagem 1x1: leitores de tela a ignoram (e a conferência do site exige alt em toda imagem); não muda o funcionamento do pixel
const PIXEL_META_BODY = (PIXEL_META.match(/<noscript>[\s\S]*?<\/noscript>/) || [''])[0].replace('<img ', '<img alt="" ');
if (!/fbq\('init', '\d+'\)/.test(PIXEL_META_HEAD) || !PIXEL_META_BODY) throw new Error('src/pixel-meta.html fora do formato do Pixel da Meta');
// conversão do Google Ads (lead): só vale no formato AW-<id>/<rótulo>
const CONVERSAO_ADS = /^AW-\d+\/[\w-]+$/.test(((S.googleAds || {}).conversao || '').trim()) ? S.googleAds.conversao.trim() : '';
if ((S.googleAds || {}).conversao && !CONVERSAO_ADS) console.warn('AVISO: googleAds.conversao fora do formato AW-<id>/<rótulo>; conversão desligada.');

fs.rmSync(SAIDA, { recursive: true, force: true });

/* ---------- imagens: usa a versão tratada local, se existir ---------- */
function foto(nome) {
  const base = nome.replace(/\.[a-z]+$/i, '');
  for (const ext of ['.webp', '.jpg', '.png']) {
    if (fs.existsSync(path.join(RAIZ, 'src/assets/img/imoveis', base + ext))) return 'assets/img/imoveis/' + base + ext;
  }
  return 'admin/imovel/mini/' + nome; // mesma estrutura do site antigo; o instalar.php traz os arquivos
}
const LOGOMARCA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'src/logo-dga.json'), 'utf8'));
const LOGO = fs.existsSync(path.join(RAIZ, 'src/assets/img/logo-hd.png')) ? 'assets/img/logo-hd.png' : 'img/logo-topo.png';
const logoSrc = (r) => /^https?:/.test(LOGO) ? LOGO : r + LOGO;

IMS.forEach((im) => {
  im.id = im.id || String(parseInt(im.codigo, 10));
  im.url = `${im.id}/imoveis/${im.slug}.html`;
  im.urlOriginal = `${DOMINIO}/${im.id}/imoveis/${im.slug}`;
  im.href = `${im.id}/imoveis/${im.slug}`; // links internos iguais ao endereço oficial (sem .html)
  im.fotos = im.fotos.map(foto);
});

/* ---------- utilidades ---------- */
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };
const waLink = (t) => 'https://api.whatsapp.com/send?phone=' + S.whatsapp + (t ? '&text=' + encodeURIComponent(t) : '');
const endereco = `${S.endereco.logradouro}, ${S.endereco.bairro}, ${S.endereco.cidade} - ${S.endereco.uf}`;
function seeded(n) { let x = n * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); }

/* ---------- ícones, padrões de azulejo e filtro de nitidez ---------- */
const SPRITE = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
<defs>
<filter id="f-nitidez" color-interpolation-filters="sRGB"><feConvolveMatrix order="3" kernelMatrix="0 -0.55 0 -0.55 3.2 -0.55 0 -0.55 0" preserveAlpha="true" edgeMode="duplicate"/></filter>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
<symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 7.5 2.6C19.5 15.6 12 20 12 20Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-bed" viewBox="0 0 24 24"><path d="M3 18.5V6.5M3 15h18v3.5M21 15v-3.2a2.8 2.8 0 0 0-2.8-2.8H11v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7" cy="11.4" r="1.9" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-bath" viewBox="0 0 24 24"><path d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5V12ZM6 12V6.2A2.2 2.2 0 0 1 8.2 4h0a2.2 2.2 0 0 1 2.2 2.2M7.5 19 7 20.5M16.5 19l.5 1.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-car" viewBox="0 0 24 24"><path d="M5 16.5h14M5 16.5v2M19 16.5v2M4 16.5v-3.6c0-.6.2-1.2.6-1.7L7 8.2A2.5 2.5 0 0 1 9 7h6a2.5 2.5 0 0 1 2 1.2l2.4 3c.4.5.6 1.1.6 1.7v3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.8" cy="13.6" r="1" fill="currentColor"/><circle cx="16.2" cy="13.6" r="1" fill="currentColor"/></symbol>
<symbol id="i-area" viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><rect x="8.5" y="8.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-chev-left" viewBox="0 0 24 24"><path d="m14.5 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-chev-right" viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-chev-down" viewBox="0 0 24 24"><path d="m6 9.5 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-close" viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-whatsapp" viewBox="0 0 24 24"><path d="M12 3.2a8.8 8.8 0 0 0-7.6 13.2L3.2 20.8l4.5-1.2A8.8 8.8 0 1 0 12 3.2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.7 7.8c.2-.4.4-.4.7-.4h.6c.2 0 .4 0 .5.4l.8 1.9c.1.2 0 .4-.1.6l-.6.7c-.1.1-.2.3 0 .5a6.7 6.7 0 0 0 2.9 2.7c.2.1.4.1.5-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.3.5v.6c0 .4-.2.8-.6 1-.6.3-1.6.5-2.9 0a8.8 8.8 0 0 1-4.6-4.1c-.7-1.3-.8-2.4-.6-3.1l.4-.8Z" fill="currentColor"/></symbol>
<symbol id="i-phone" viewBox="0 0 24 24"><path d="M6.6 3.8h2.6l1.3 3.6-1.8 1.2a10.5 10.5 0 0 0 6.7 6.7l1.2-1.8 3.6 1.3v2.6a2 2 0 0 1-2 2A15.6 15.6 0 0 1 4.6 5.8a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-mail" viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-share" viewBox="0 0 24 24"><circle cx="17.5" cy="5.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="6.5" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="17.5" cy="18.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m8.7 10.7 6.6-3.9M8.7 13.3l6.6 3.9" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-facebook" viewBox="0 0 24 24"><path d="M13.4 20.5v-7h2.4l.4-2.8h-2.8V8.9c0-.8.3-1.4 1.4-1.4h1.5V5a19 19 0 0 0-2.2-.1c-2.2 0-3.6 1.3-3.6 3.7v2.1H8v2.8h2.5v7h2.9Z" fill="currentColor"/></symbol>
<symbol id="i-instagram" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="16.6" cy="7.4" r="1.05" fill="currentColor"/></symbol>
<symbol id="i-twitter" viewBox="0 0 24 24"><path d="M17.3 4h2.9l-6.3 7.2L21.3 20h-5.8l-4.5-5.9L5.8 20H2.9l6.7-7.7L2.5 4h5.9l4.1 5.4L17.3 4Zm-1 14.3h1.6L7.7 5.6H6l10.3 12.7Z" fill="currentColor"/></symbol>
<symbol id="i-linkedin" viewBox="0 0 24 24"><path d="M6.9 19H4V9.5h2.9V19ZM5.4 8.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4ZM20 19h-2.9v-4.6c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4V19H11V9.5h2.8v1.3c.4-.7 1.3-1.5 2.8-1.5 3 0 3.5 2 3.5 4.5V19Z" fill="currentColor"/></symbol>
<symbol id="i-home" viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-building" viewBox="0 0 24 24"><path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 15 5v15.5M15 10h3.5A1.5 1.5 0 0 1 20 11.5v9M3.5 20.5h17M8 7.5h1M11 7.5h1M8 11h1M11 11h1M8 14.5h1M11 14.5h1M9 20.5v-3h2v3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m11 12 8.5-8.5M16.5 6.5l2.5 2.5M14 9l2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-doc" viewBox="0 0 24 24"><path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8l-4.5-4.5Z M14 3.5V8h4.5M9 12.5h6M9 16h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="i-stamp" viewBox="0 0 24 24"><path d="M9.5 12.5 9 8a3 3 0 1 1 6 0l-.5 4.5M5 15.5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1V18H5v-2.5ZM6 20.5h12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="i-tree" viewBox="0 0 24 24"><path d="M12 21v-6M12 15a5 5 0 0 0 4.9-6A4.5 4.5 0 0 0 12 3.5 4.5 4.5 0 0 0 7.1 9 5 5 0 0 0 12 15ZM9.5 11.5 12 13.5l2.5-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="i-calc" viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 7.5h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-camera" viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="12.8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-list" viewBox="0 0 24 24"><rect x="4" y="5" width="6" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="14" width="6" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M13 6.5h7M13 9h4.5M13 15.5h7M13 18h4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
<symbol id="i-sparkle" viewBox="0 0 24 24"><path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5ZM18.5 15.5c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8Z" fill="currentColor"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-calendar" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3.5 5 6.2v5.3c0 4.4 3 7.7 7 9 4-1.3 7-4.6 7-9V6.2l-7-2.7Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m9 12 2.2 2.2L15.5 10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/></symbol>
<symbol id="i-print" viewBox="0 0 24 24"><path d="M7 9V3.5h10V9M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2M7 14h10v6.5H7V14Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5v5.5M12 16.2v.3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
<symbol id="i-external" viewBox="0 0 24 24"><path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1H10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-expand" viewBox="0 0 24 24"><path d="M4.5 9.5v-5h5M19.5 9.5v-5h-5M4.5 14.5v5h5M19.5 14.5v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
<symbol id="i-map" viewBox="0 0 24 24"><path d="m9 4.5-5 2v13l5-2 6 2 5-2v-13l-5 2-6-2ZM9 4.5v13M15 6.5v13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-layers" viewBox="0 0 24 24"><path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4ZM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-book" viewBox="0 0 24 24"><path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h5.5v15.5H6a1.5 1.5 0 0 0-1.5 1.5V5.5ZM19.5 5.5A1.5 1.5 0 0 0 18 4h-5.5v15.5H18a1.5 1.5 0 0 1 1.5 1.5V5.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
<symbol id="i-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-news" viewBox="0 0 24 24"><path d="M5 5.5h11.5v13a1.5 1.5 0 0 0 1.5 1.5H6.5A1.5 1.5 0 0 1 5 18.5v-13ZM16.5 9H19v9.5a1.5 1.5 0 0 1-3 0M8 9h5.5M8 12.5h5.5M8 16h3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></symbol>
<symbol id="i-briefcase" viewBox="0 0 24 24"><rect x="3.5" y="7.5" width="17" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 7.5V5.8A1.3 1.3 0 0 1 10.3 4.5h3.4A1.3 1.3 0 0 1 15 5.8v1.7M3.5 12.5h17" fill="none" stroke="currentColor" stroke-width="1.7"/></symbol>
<symbol id="i-tag" viewBox="0 0 24 24"><path d="M4 12.6V5.5A1.5 1.5 0 0 1 5.5 4h7.1l7.4 7.4a1.5 1.5 0 0 1 0 2.1l-6 6a1.5 1.5 0 0 1-2.1 0L4 12.6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor"/></symbol>
<!-- logomarca: DGA IMÓVEIS em Cormorant Garamond (curvas) -->
<symbol id="logo-dga" viewBox="${LOGOMARCA.viewBox}"><path d="${LOGOMARCA.d}"/></symbol>
<!-- símbolo da marca: azulejo + serras de Minas + sol de ipê -->
<clipPath id="marca-recorte"><rect width="100" height="100" rx="24"/></clipPath>
<symbol id="marca-dga" viewBox="0 0 100 100"><g clip-path="url(#marca-recorte)">
  <rect width="100" height="100" style="fill:var(--marca-fundo,#1F3D8F)"/>
  <path d="M0 0h46A46 46 0 0 1 0 46Z" style="fill:var(--marca-azulejo,#2F52B0)"/>
  <circle cx="73" cy="27" r="9" fill="#F2C230"/>
  <path d="M0 64 L16 54 L28 60 L46 40 L58 52 L70 46 L86 58 L100 50 V100 H0Z" fill="#DDE4F4"/>
  <path d="M0 82 L18 70 L32 78 L54 62 L72 76 L88 68 L100 74 V100 H0Z" fill="#FFFFFF"/>
</g></symbol>
<!-- azulejos (desenho original inspirado no modernismo de Belo Horizonte) -->
<symbol id="az-a" viewBox="0 0 100 100"><rect width="100" height="100" style="fill:var(--az-fundo,#fff)"/><path d="M0 0h50a50 50 0 0 1-50 50Z" style="fill:var(--az-cor,#1F3D8F)"/><path d="M100 100H76a24 24 0 0 1 24-24Z" style="fill:var(--az-cor,#1F3D8F)"/><circle cx="74" cy="26" r="7" style="fill:var(--az-cor,#1F3D8F)"/></symbol>
<symbol id="az-b" viewBox="0 0 100 100"><rect width="100" height="100" style="fill:var(--az-fundo,#fff)"/><path d="M50 0A50 50 0 0 1 0 50" style="fill:none;stroke:var(--az-cor,#1F3D8F)" stroke-width="14"/><path d="M100 50a50 50 0 0 0-50 50" style="fill:none;stroke:var(--az-cor,#1F3D8F)" stroke-width="14"/></symbol>
<symbol id="az-c" viewBox="0 0 100 100"><rect width="100" height="100" style="fill:var(--az-cor,#1F3D8F)"/><path d="M50 22 78 50 50 78 22 50Z" style="fill:var(--az-fundo,#fff)"/><path d="M0 0h16A16 16 0 0 1 0 16ZM100 0v16A16 16 0 0 1 84 0ZM100 100H84a16 16 0 0 1 16-16ZM0 100V84a16 16 0 0 1 16 16Z" style="fill:var(--az-fundo,#fff)"/></symbol>
<symbol id="az-d" viewBox="0 0 100 100"><rect width="100" height="100" style="fill:var(--az-fundo,#fff)"/><path d="M0 100V0l100 100Z" style="fill:var(--az-cor,#1F3D8F)"/><circle cx="72" cy="28" r="15" style="fill:var(--az-acento,#F2C230)"/></symbol>
</defs></svg>`;
// Ícones: saem do sprite e passam a ser desenhados direto em cada página (ver icon() em card.js).
const ICONES = {};
const SPRITE_PAGINA = SPRITE.replace(/<symbol id="i-([\w-]+)" viewBox="0 0 24 24">([\s\S]*?)<\/symbol>\n?/g, (_, id, corpo) => { ICONES[id] = corpo; return ''; });
C.usarIcones(ICONES);

/* ---------- cabeçalho / rodapé ---------- */
const CATS = ['apartamentos', 'casas', 'comerciais', 'rurais', 'terrenos'];
function navLinks(r) {
  const comprar = CATS.map((c) => [S.categorias[c].nome, `${r}imoveis.html${qs({ transacao: 'venda', cat: c })}`]);
  const alugar = CATS.concat('temporada').map((c) => [S.categorias[c].nome, `${r}imoveis.html${qs({ transacao: c === 'temporada' ? '' : 'locacao', cat: c })}`]);
  const inst = [['Quem somos', `${r}quem-somos.html`], ['Serviços', `${r}servicos.html`], ['Equipe', `${r}equipe.html`], ['Trabalhe conosco', `${r}trabalhe-conosco.html`], ['Guia do comprador', `${r}guia/`], ['Dicionário imobiliário', `${r}dicionario.html`], ['Links úteis', `${r}links-uteis.html`], ['Notícias', `${r}noticias.html`]];
  const contato = [['Fale conosco', `${r}contato.html#fale-conosco`], ['Ligamos para você', `${r}contato.html#ligamos-para-voce`], ['Anuncie seu imóvel', `${r}anuncie.html`], ['Simule seu financiamento', `${r}financiamento.html`]];
  comprar.push(['Por cidade, bairro e preço', `${r}venda/`]);
  return { comprar, alugar, inst, contato };
}
function sub(id, rotulo, itens, extra) {
  return `<li class="nav__item"><button class="nav__sub-btn" type="button" aria-expanded="false" aria-controls="sub-${id}">${rotulo}${icon('chev-down', 'i--s')}</button>
  <ul class="nav__sub" id="sub-${id}">${itens.map(([t, h]) => `<li><a href="${esc(h)}">${esc(t)}</a></li>`).join('')}${extra || ''}</ul></li>`;
}
function logo(r, claro) {
  if (S.logoModo === 'imagem') {
    return `<a class="logo${claro ? ' logo--claro' : ''}" href="${r}index.html">
    <img class="logo__img" src="${esc(logoSrc(r))}" alt="${esc(S.nome)}" height="52" data-hd onerror="if(!this.dataset.r){this.dataset.r=1;this.src='${esc(S.logo)}'}">
    <span class="sr"> (página inicial)</span></a>`;
  }
  const [, , vw, vh] = LOGOMARCA.viewBox.split(' ').map(Number);
  return `<a class="logo${claro ? ' logo--claro' : ''}" href="${r}index.html"><svg class="logo__marca" viewBox="0 0 ${vw} ${vh}" width="${Math.round(vw / vh * 30)}" height="30" role="img" aria-label="${esc(S.nome)}"><use href="#logo-dga"/></svg><span class="sr"> (página inicial)</span></a>`;
}
function serras(classe) {
  // "mar de morros": três camadas de serras mineiras, a da frente na cor da faixa seguinte
  return `<svg class="${classe}" viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M0 92 L60 70 L110 78 L170 52 L220 64 L280 40 L330 58 L400 46 L460 66 L520 38 L590 56 L650 30 L720 52 L790 44 L850 62 L910 36 L980 58 L1050 48 L1110 70 L1180 42 L1250 60 L1320 46 L1380 64 L1440 54 V150 H0Z" class="serras__fundo"/>
    <path d="M0 118 L80 98 L150 108 L230 86 L300 100 L380 80 L450 98 L530 90 L600 104 L690 78 L760 96 L840 88 L920 108 L1000 84 L1080 100 L1160 92 L1240 106 L1330 86 L1440 100 V150 H0Z" class="serras__meio"/>
    <path d="M0 138 L120 124 L240 130 L380 118 L520 128 L660 116 L800 126 L960 114 L1100 126 L1260 118 L1440 128 V150 H0Z" class="serras__frente"/>
  </svg>`;
}
function cabecalho(r, ativo) {
  const n = navLinks(r);
  const a = (k) => (ativo === k ? ' aria-current="page"' : '');
  return `<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<aside class="topo" aria-label="Contato rápido">
  <div class="wrap topo__in">
    <span>${icon('shield', 'i--s')}CRECI ${S.creci}</span>
    <a href="tel:${S.telefoneLink}">${icon('phone', 'i--s')}${S.telefone}</a>
    <span class="topo__end">${icon('pin', 'i--s')}${esc(S.endereco.logradouro)}, ${esc(S.endereco.bairro)}, ${esc(S.endereco.cidade)}</span>
    <a class="topo__cli" href="${r}favoritos.html">${icon('user', 'i--s')}Área do cliente</a>
  </div>
</aside>
<header class="cab">
  <div class="wrap cab__in">
    ${logo(r)}
    <nav class="nav" id="nav-principal" aria-label="Principal">
      <ul class="nav__lista">
        <li class="nav__item nav__item--m"><a href="${r}index.html"${a('inicio')}>Início</a></li>
        ${sub('comprar', 'Comprar', n.comprar, `<li class="nav__todos"><a href="${r}imoveis.html?transacao=venda">Todos os imóveis à venda</a></li>`)}
        <li class="nav__item"><a href="${r}imoveis.html"${a('imoveis')}>Imóveis</a></li>
        ${sub('inst', 'Institucional', n.inst)}
        <li class="nav__item"><a href="${r}financiamento.html"${a('financiamento')}>Financiamento</a></li>
        ${sub('contato', 'Contato', n.contato)}
      </ul>
      <div class="nav__rodape">
        <a class="btn btn--wa" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Fale no WhatsApp</a>
        <a class="btn btn--linha" href="tel:${S.telefoneLink}">${icon('phone')}${S.telefone}</a>
      </div>
    </nav>
    <div class="cab__acoes">
      <button class="ic-btn" id="busca-rapida-btn" type="button" aria-expanded="false" aria-controls="busca-rapida" aria-label="Buscar imóveis">${icon('search')}</button>
      <a class="ic-btn" href="${r}favoritos.html" aria-label="Meus favoritos">${icon('heart')}<span class="ic-btn__n" data-fav-count hidden></span></a>
      <a class="btn btn--wa cab__wa" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a>
      <button class="ic-btn cab__menu" id="menu-btn" type="button" aria-expanded="false" aria-controls="nav-principal" aria-label="Abrir menu">${icon('menu')}</button>
    </div>
  </div>
  <div class="busca-rapida" id="busca-rapida" hidden>
    <form class="wrap busca-rapida__in" id="busca-rapida-form" role="search">
      <label class="sr" for="busca-rapida-input">Buscar imóveis</label>
      <div class="campo-busca">${icon('search')}<input id="busca-rapida-input" type="search" autocomplete="off" placeholder="Bairro, cidade, tipo, código ou “casa 3 quartos até 600 mil”"></div>
      <button class="btn btn--pri" type="submit">Buscar</button>
    </form>
  </div>
</header>`;
}
function rodape(r) {
  const n = navLinks(r);
  const col = (t, itens) => `<div class="rod__col"><h2 class="rod__tit">${t}</h2><ul>${itens.map(([a, h]) => `<li><a href="${esc(h)}">${esc(a)}</a></li>`).join('')}</ul></div>`;
  return `<footer class="rod">
  ${serras('rod__serras')}
  <div class="rod__corpo">
  <div class="wrap rod__in">
    <div class="rod__marca">
      ${logo(r, true)}
      <p>Há ${S.quemSomos.anos} anos em compra, venda, aluguel e regularização de imóveis urbanos e rurais em Minas Gerais.</p>
      <p class="rod__creci">CRECI ${S.creci}</p>
      ${S.perfis ? `<p class="rod__perfis">${[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['google', 'Google']].filter(([k]) => S.perfis[k]).map(([k, n]) => `<a href="${esc(S.perfis[k])}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</p>` : ''}
      <div class="selos">
        <a class="selo" href="https://transparencyreport.google.com/safe-browsing/search?url=${esc(DOMINIO)}/" target="_blank" rel="noopener">${icon('shield')}<span><strong>Google Safe Browsing</strong><small>Site verificado</small></span></a>
        <a class="selo" href="https://www.sslshopper.com/ssl-checker.html#hostname=${esc(DOMINIO.replace(/^https?:\/\//, ''))}" target="_blank" rel="noopener">${icon('lock')}<span><strong>SSL</strong><small>Conexão segura</small></span></a>
      </div>
    </div>
    ${col('Comprar', n.comprar)}
    ${col('Institucional', n.inst)}
    <div class="rod__col rod__contato">
      <h2 class="rod__tit">Contato</h2>
      <ul>
        <li><a href="tel:${S.telefoneLink}">${icon('phone', 'i--s')}${S.telefoneExibicao}</a></li>
        <li><a href="${waLink()}" target="_blank" rel="noopener">${icon('whatsapp', 'i--s')}WhatsApp ${S.whatsappExibicao}</a></li>
        <li><span>${icon('pin', 'i--s')}${esc(endereco)}</span></li>
        <li><a href="${r}contato.html#fale-conosco">Fale conosco</a></li>
        <li><a href="${r}contato.html#ligamos-para-voce">Ligamos para você</a></li>
        <li><a href="${r}financiamento.html">Simule seu financiamento</a></li>
        <li><a href="${r}favoritos.html">Área do cliente</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap rod__base">
    <p>© <span data-ano>${new Date().getFullYear()}</span> ${esc(S.razao)}. Todos os direitos reservados.</p>
    <a href="${r}privacidade.html">Política de privacidade</a>
  </div>
  </div>
<a class="wa-flutuante" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener" aria-label="Conversar no WhatsApp">${icon('whatsapp')}</a>
</footer>
${leadModal(r)}
<div class="cookies" id="cookies" hidden role="region" aria-label="Aviso de cookies">
  <p>Usamos cookies para melhorar sua experiência. Ao continuar, você concorda com a nossa <a href="${r}privacidade.html">Política de privacidade</a>.</p>
  <button class="btn btn--pri btn--p" type="button" data-aceitar>Aceitar</button>
</div>`;
}

function pagina({ arquivo, titulo, descricao, ativo, corpo, scripts = [], classe = '', og = '', jsonld = null, canonical, raizAbsoluta, dados = '', robots = 'index, follow', trilhaLd = null }) {
  const depth = arquivo.split('/').length - 1;
  const r = raizAbsoluta ? '/' : '../'.repeat(depth);
  const url = canonical || `${DOMINIO}/${arquivo.replace(/index\.html$/, '')}`;
  const ld = [X.ldImobiliaria()]
    .concat(arquivo === 'index.html' ? [{ '@context': 'https://schema.org', '@type': 'WebSite', '@id': DOMINIO + '/#site', name: S.nome, alternateName: SEO.nomesAlternativos, url: DOMINIO + '/', inLanguage: 'pt-BR', publisher: { '@id': X.ID_AG },
      potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: DOMINIO + '/imoveis.html?q={search_term_string}' }, 'query-input': 'required name=search_term_string' } }] : [])
    .concat(trilhaLd ? [X.ldTrilha([['Início', DOMINIO + '/']].concat(trilhaLd))] : [])
    .concat(jsonld || []);
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
${TAG_GOOGLE}${PIXEL_META_HEAD}<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="${robots}">
<meta name="theme-color" content="#1F3D8F">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="${esc(S.nome)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${esc(url)}">
${og || `<meta property="og:image" content="${esc(DOMINIO)}/assets/img/og-dga.png">`}
<link rel="icon" href="${r}assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${r}assets/img/icone-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${r}assets/img/icone-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&display=swap">
<link rel="stylesheet" href="${r}assets/css/estilo.css?v=${VERSAO}">
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld)}</script>
</head>
<body class="${classe}" data-root="${r}"${dados ? ' ' + dados : ''}>
${PIXEL_META_BODY}
${SPRITE_PAGINA}
${cabecalho(r, ativo)}
<main id="conteudo" tabindex="-1">
${corpo(r)}
</main>
${rodape(r)}
<script src="${r}assets/js/dados.js?v=${VERSAO}"></script>
<script src="${r}assets/js/card.js?v=${VERSAO}"></script>
<script src="${r}assets/js/app.js?v=${VERSAO}"></script>
<script src="${r}assets/js/busca.js?v=${VERSAO}"></script>
${scripts.map((s) => `<script src="${r}assets/js/${s}?v=${VERSAO}"></script>`).join('\n')}
</body>
</html>`;
  const destino = path.join(SAIDA, arquivo);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, html);
  return arquivo;
}

function cabPagina(r, { titulo, sub: subt, trilha = [], classe = '' }) {
  return `<section class="pcab ${classe}">
  <div class="wrap">
    <nav class="trilha" aria-label="Você está em"><ol><li><a href="${r}index.html">Início</a></li>${trilha.map(([t, h]) => h === undefined ? `<li aria-current="page">${esc(t)}</li>` : h ? `<li><a href="${esc(h)}">${esc(t)}</a></li>` : `<li><span>${esc(t)}</span></li>`).join('')}</ol></nav>
    <h1>${titulo}</h1>
    ${subt ? `<p class="pcab__sub">${subt}</p>` : ''}
  </div>
  <div class="pcab__az" aria-hidden="true">${azulejos(6, 7)}</div>
</section>`;
}

function azulejos(n, semente) {
  const rnd = seeded(semente);
  const motivos = ['az-a', 'az-b', 'az-a', 'az-c', 'az-b', 'az-d'];
  let s = '';
  for (let i = 0; i < n; i++) {
    const m = motivos[Math.floor(rnd() * motivos.length)];
    const rot = [0, 90, 180, 270][Math.floor(rnd() * 4)];
    s += `<svg class="az" style="--r:${rot}deg;--d:${i}" viewBox="0 0 100 100"><use href="#${m}"/></svg>`;
  }
  return s;
}

/* ---------- PÁGINA INICIAL ---------- */
/* ---------- SEO/GEO: buscas (páginas por cidade, bairro, tipo e preço) e guia do comprador ---------- */
const BUSCAS = SEO.paginas.filter((e) => e.publicadoEm).map((e) => {
  const ims = DISP.filter((im) => X.casa(e.filtro, im));
  return Object.assign({}, e, { ims, n: X.numeros(e, ims), indexar: ims.length >= (e.minimo || 2), href: `${e.grupo}/${e.slug}` });
});
// imóveis à venda por cidade (BH, Contagem e o resto), para a página inicial e o llms.txt
const POR_CIDADE = (() => {
  const venda = DISP.filter((im) => im.transacoes.includes('venda')), grupos = [];
  const pagina = (slug) => (BUSCAS.find((b) => b.indexar && b.href === slug) ? slug : 'imoveis.html');
  [['Belo Horizonte', (im) => im.cidade === 'Belo Horizonte', pagina('venda/imoveis-em-belo-horizonte')],
    ['Contagem', (im) => im.cidade === 'Contagem', pagina('venda/imoveis-em-contagem')],
    ['Região metropolitana e interior de MG', (im) => !['Belo Horizonte', 'Contagem'].includes(im.cidade), 'imoveis.html']]
    .forEach(([nome, f, href]) => { const ims = venda.filter(f); if (ims.length) grupos.push({ nome, ims, href }); });
  return grupos;
})();
const GUIA = SEO.guia.filter((g) => g.publicadoEm);
// as mais novas primeiro (no mesmo dia, a que saiu por último na fila): é o que a página inicial e as outras respostas destacam
const recentes = (lista) => lista.map((x, i) => [x, i]).sort((a, b) => String(b[0].publicadoEm || '').localeCompare(String(a[0].publicadoEm || '')) || b[1] - a[1]).map(([x]) => x);
const GUIA_NOVAS = recentes(GUIA);
const EIXOS = [['cidade', 'Por cidade'], ['tipo', 'Por tipo de imóvel'], ['bairro', 'Por bairro e região'], ['preco', 'Por preço'], ['perfil', 'Por característica']];
const lk = (r, h) => (/^https?:/.test(h) ? h : r + h.replace(/^((?:venda|aluguel|guia)\/[^?#]+)\.html/, '$1'));
const linksBuscas = (r, lista) => (lista.length ? `<ul class="buscas-links">${lista.map((e) => `<li><a href="${r}${e.href}">${esc(e.h1)} <small>${e.ims.length}</small></a></li>`).join('')}</ul>` : '');
const faqHtml = (qs, id) => `<div class="faq">${qs.map((x) => `<div class="faq__item"><h3>${esc(x.p)}</h3><p>${esc(x.r)}</p></div>`).join('')}</div>`;

const destaques = DISP.filter((i) => i.destaque);
const oportunidades = DISP.filter((i) => i.oportunidade);
const outros = IMS.filter((i) => !destaques.includes(i));
const bairrosLista = (() => {
  const m = {};
  IMS.forEach((i) => { if (i.bairro) { m[i.bairro] = m[i.bairro] || { n: 0, cidade: i.cidade, foto: i.fotos[0] }; if (!m[i.bairro].foto) m[i.bairro].foto = i.fotos[0]; m[i.bairro].n++; } });
  return Object.entries(m).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0], 'pt-BR'));
})();
const tiposLista = [...new Set(IMS.map((i) => i.tipo))];
const cidadesLista = [...new Set(IMS.map((i) => i.cidade))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function mosaico(r) {
  const fotosHero = ['9', '001', '8'].map((c) => IMS.find((i) => i.codigo === c)).filter((i) => i && !i.vendido)
    .concat(DISP.filter((i) => !['9', '001', '8'].includes(i.codigo) && i.fotos.length)).slice(0, 3);
  const rnd = seeded(3);
  const mot = ['az-a', 'az-b', 'az-c', 'az-a', 'az-d', 'az-b', 'az-a'];
  // grade 4x4: fotos ocupam áreas fixas, azulejos preenchem o resto
  const ocup = { '0-2': 'f0', '0-3': 'x', '1-2': 'x', '1-3': 'x', '2-0': 'f1', '2-1': 'x', '3-0': 'x', '3-1': 'x', '3-3': 'f2' };
  let celulas = '', d = 0;
  for (let l = 0; l < 4; l++) for (let c = 0; c < 4; c++) {
    const k = ocup[`${l}-${c}`];
    if (k === 'x') continue;
    if (k && k[0] === 'f') {
      const im = fotosHero[Number(k[1])]; if (!im) continue;
      const p = C.precoInfo(im);
      celulas += `<a class="mos__foto mos__foto--${k}" href="${r}${im.href}" style="--d:${d++}">
        <img src="${esc(C.src(im.fotos[0], r))}" alt="${esc(im.titulo)}" width="480" height="480" data-hd>
        <span class="mos__rot"><strong>${fmtCurto(p.valor)}</strong><span>${esc(im.tipo)} · ${esc(im.bairro || im.cidade)}</span></span></a>`;
    } else {
      const m = mot[Math.floor(rnd() * mot.length)], rot = [0, 90, 180, 270][Math.floor(rnd() * 4)];
      celulas += `<svg class="mos__az" style="--r:${rot}deg;--d:${d++}" viewBox="0 0 100 100" aria-hidden="true"><use href="#${m}"/></svg>`;
    }
  }
  return `<div class="mos">${celulas}</div>`;
}

pagina({
  arquivo: 'index.html', ativo: 'inicio', classe: 'pg-home',
  titulo: SEO.home.titulo,
  descricao: SEO.home.descricao,
  corpo: (r) => `
<section class="hero">
  <div class="wrap hero__in">
    <div class="hero__txt">
      <h1>${esc(S.nome)}</h1>
      <p class="hero__lema">${esc(S.slogan)}</p>
      <p class="hero__sub">${esc(S.subtitulo)}. Há ${S.quemSomos.anos} anos em compra e venda de imóveis urbanos e rurais.</p>
      <form class="busca" id="busca-home" role="search" aria-label="Buscar imóveis">
        <div class="busca__abas" role="tablist" aria-label="Formas de buscar">
          <button type="button" role="tab" id="aba-campos" data-aba="campos" aria-controls="painel-campos" aria-selected="true">Encontre seu imóvel</button>
          <button type="button" role="tab" id="aba-intel" data-aba="intel" aria-controls="painel-intel" aria-selected="false" tabindex="-1">${icon('sparkle', 'i--s')}Busca inteligente</button>
          <button type="button" role="tab" id="aba-cod" data-aba="cod" aria-controls="painel-cod" aria-selected="false" tabindex="-1">Busca por código</button>
        </div>
        <div class="busca__painel" id="painel-campos" role="tabpanel" aria-labelledby="aba-campos">
          <input type="radio" name="transacao" value="venda" checked hidden aria-hidden="true" tabindex="-1">
          <div class="busca__grade">
            <label class="campo"><span>Tipo</span><select name="tipo"><option value="">Todos os tipos</option>${tiposLista.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
            <label class="campo"><span>Cidade</span><select name="cidade"><option value="">Todas as cidades</option>${cidadesLista.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
            <label class="campo"><span>Bairro</span><select name="bairro"><option value="">Todos os bairros</option></select></label>
            <label class="campo"><span>Quartos</span><select name="quartos"><option value="">Qualquer</option><option value="1">1 ou mais</option><option value="2">2 ou mais</option><option value="3">3 ou mais</option><option value="4">4 ou mais</option></select></label>
            <label class="campo"><span>Valor</span><select name="max"></select></label>
          </div>
        </div>
        <div class="busca__painel" id="painel-intel" role="tabpanel" aria-labelledby="aba-intel" hidden>
          <label class="campo campo--grande"><span>Descreva o imóvel que você procura</span>
            <input id="busca-intel" type="search" autocomplete="off" placeholder="Ex.: apartamento 3 quartos até 900 mil no Álvaro Camargos"></label>
          <p class="busca__ex"><span>Experimente:</span>
            <button type="button" class="chip chip--mini" data-exemplo>casa com 4 quartos e churrasqueira</button>
            <button type="button" class="chip chip--mini" data-exemplo>apartamento em Contagem até 300 mil</button>
            <button type="button" class="chip chip--mini" data-exemplo>aceita financiamento com 2 vagas</button>
            <button type="button" class="chip chip--mini" data-exemplo>área privativa com 2 quartos</button>
          </p>
          <p class="busca__saida" data-busca-saida aria-live="polite"></p>
        </div>
        <div class="busca__painel" id="painel-cod" role="tabpanel" aria-labelledby="aba-cod" hidden>
          <label class="campo campo--grande"><span>Código do imóvel</span><input id="busca-cod" type="text" inputmode="numeric" autocomplete="off" placeholder="Ex.: 9"></label>
          <div data-cod-res aria-live="polite"></div>
        </div>
        <button class="btn btn--ipe btn--g busca__btn" type="submit" data-busca-btn>${icon('search')}<span>Buscar</span></button>
      </form>
    </div>
    <div class="hero__mos">${mosaico(r)}</div>
  </div>
  ${serras('hero__serras')}
</section>

<section class="intencoes" aria-labelledby="t-intencoes">
  <h2 class="sr" id="t-intencoes">O que você precisa?</h2>
  <div class="wrap intencoes__in">
    <a class="intencao" href="${r}imoveis.html?transacao=venda">${icon('home')}<span><strong>Quero comprar um imóvel</strong><small>Apartamentos, casas, lotes e chácaras à venda</small></span>${icon('chev-right', 'intencao__seta')}</a>
    <a class="intencao" href="${r}anuncie.html">${icon('tag')}<span><strong>Quero vender um imóvel</strong><small>Anuncie com quem conhece a região</small></span>${icon('chev-right', 'intencao__seta')}</a>
  </div>
</section>

<section class="secao" aria-labelledby="t-destaques">
  <div class="wrap">
    <div class="secao__cab"><h2 id="t-destaques">Destaques</h2><a class="link-seta" href="${r}imoveis.html">Ver todos os ${IMS.length} imóveis${icon('chev-right', 'i--s')}</a></div>
    <div class="grade-imoveis">${destaques.map((im) => C.card(im, { root: r })).join('')}</div>
  </div>
</section>

<section class="secao secao--pedra" aria-labelledby="t-oport">
  <div class="wrap">
    <div class="secao__cab"><h2 id="t-oport">Oportunidades</h2><p class="secao__desc">Condições especiais: aceitam financiamento ou estudam permuta.</p></div>
    <div class="grade-oport">${oportunidades.map((im) => C.card(im, { root: r, variante: 'largo' })).join('')}</div>
  </div>
</section>

<section class="secao" aria-labelledby="t-bairros">
  <div class="wrap bairros">
    <div class="bairros__txt">
      <h2 id="t-bairros">Os melhores bairros</h2>
      <p>Imóveis urbanos e rurais em Minas Gerais. Hoje temos opções em Belo Horizonte, Contagem, Lagoa Santa e Funilândia.</p>
      <div class="bairros__cidades"><span>Por cidade</span>${cidadesLista.map((c) => `<a href="${r}imoveis.html${qs({ cidade: c })}">${esc(c)} <small>${IMS.filter((i) => i.cidade === c).length}</small></a>`).join('')}</div>
    </div>
    <ul class="bairros__lista">
      ${bairrosLista.map(([b, v]) => `<li><a href="${r}imoveis.html${qs({ bairro: b })}"><span class="bairros__nome">${esc(b)}</span><span class="bairros__cid">${esc(v.cidade)}</span><span class="bairros__n">${plural(v.n, 'imóvel', 'imóveis')}</span>${icon('chev-right', 'i--s')}</a></li>`).join('')}
    </ul>
  </div>
</section>

<section class="faixa-az" aria-labelledby="t-anuncie">
  <div class="wrap faixa-az__in">
    <div>
      <h2 id="t-anuncie">Quer alugar ou vender seu imóvel?</h2>
      <p>Cuidamos do anúncio, das visitas e da documentação, com serviço completo de despachante imobiliário.</p>
    </div>
    <div class="faixa-az__acoes">
      <a class="btn btn--ipe btn--g" href="${r}anuncie.html">Anuncie aqui</a>
      <a class="btn btn--claro" href="${waLink('Olá! Quero anunciar meu imóvel com a DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Falar no WhatsApp</a>
    </div>
  </div>
</section>

<section class="secao" aria-labelledby="t-mais">
  <div class="wrap">
    <div class="secao__cab"><h2 id="t-mais">Mais imóveis</h2><a class="link-seta" href="${r}imoveis.html">Ver todos${icon('chev-right', 'i--s')}</a></div>
    <div class="grade-imoveis">${outros.map((im) => C.card(im, { root: r })).join('')}</div>
  </div>
</section>

<section class="secao" aria-labelledby="t-buscas">
  <div class="wrap">
    <div class="secao__cab"><h2 id="t-buscas">Buscas mais procuradas</h2><a class="link-seta" href="${r}venda/">Ver por cidade, bairro e preço${icon('chev-right', 'i--s')}</a></div>
    ${linksBuscas(r, (() => { const no = BUSCAS.filter((e) => e.indexar), base = no.slice(0, 8); return base.concat(recentes(no).filter((e) => !base.includes(e)).slice(0, 4)); })())}
    <div class="guia-home resumo-cidades">
      <h3>Disponíveis agora na DGA Imóveis</h3>
      <ul>${POR_CIDADE.map((g) => `<li><strong>${esc(g.nome)}:</strong> ${esc(X.listaFrases(g.ims, false, 3))}. <a href="${r}${g.href}">${g.href === 'imoveis.html' ? 'Ver todos os imóveis' : g.ims.length === 1 ? 'Ver o imóvel' : `Ver ${g.ims.length === 2 ? 'os dois' : `todos os ${g.ims.length}`}`}</a></li>`).join('')}</ul>
    </div>
    <div class="guia-home">
      <h3>Guia do comprador: respostas mais recentes</h3>
      <ul>${GUIA_NOVAS.slice(0, 4).map((g) => `<li><a href="${r}guia/${g.slug}">${esc(g.pergunta)}</a> <time class="guia-home__data" datetime="${g.publicadoEm}">${X.dataBR(g.publicadoEm).slice(0, 5)}</time></li>`).join('')}<li><a class="link-seta" href="${r}guia/">Todas as respostas${icon('chev-right', 'i--s')}</a></li></ul>
    </div>
  </div>
</section>
<section class="secao secao--pedra" aria-labelledby="t-equipe">
  <div class="wrap equipe-home">
    <div class="equipe-home__txt">
      <h2 id="t-equipe">Equipe</h2>
      <p class="lead">${esc(S.quemSomos.texto[0])} ${esc(S.quemSomos.texto[1])}</p>
      <a class="link-seta" href="${r}quem-somos.html">Saiba mais sobre a DGA${icon('chev-right', 'i--s')}</a>
    </div>
    ${corretorCard(r)}
  </div>
</section>

<section class="secao" aria-labelledby="t-fav">
  <div class="wrap duas">
    <div class="painel-fav">
      ${icon('heart', 'painel-fav__ic')}
      <h2 id="t-fav">Salve seus imóveis favoritos</h2>
      <p>Toque no coração de qualquer imóvel para guardá-lo. Depois, envie a lista inteira para nós pelo WhatsApp. Não precisa de cadastro.</p>
      <a class="btn btn--sec" href="${r}favoritos.html">Ver meus favoritos</a>
    </div>
    <div class="painel-dep">
      <h2>Depoimentos</h2>
      <p>Já fez negócio com a DGA Imóveis? Conte como foi a sua experiência. Sua opinião ajuda outras famílias a escolherem com segurança.</p>
      <a class="btn btn--linha" href="${waLink('Olá! Quero deixar um depoimento sobre a DGA Imóveis:')}" target="_blank" rel="noopener">${icon('whatsapp')}Enviar depoimento</a>
    </div>
  </div>
</section>`,
});

function corretorCard(r, nivel = 'h3') {
  return `<article class="corretor">
    <div class="corretor__av" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#az-a"/></svg><span>CA</span></div>
    <div class="corretor__info">
      <${nivel}>${esc(S.responsavel)}</${nivel}>
      <p class="corretor__cargo">${esc(S.cargo)}, ${esc(S.razao)}</p>
      <p class="corretor__creci">CRECI ${S.creci}</p>
      <p>${esc(S.bioCorretor)}</p>
      <p class="corretor__areas">${icon('pin', 'i--s')}Atuação: ${S.areasAtuacao.map(esc).join(', ')}</p>
      <div class="corretor__acoes">
        <a class="btn btn--wa btn--p" href="${waLink('Olá, Carlos! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp</a>
        <a class="btn btn--linha btn--p" href="tel:${S.telefoneLink}">${icon('phone')}${S.telefoneExibicao}</a>
        <a class="btn btn--linha btn--p" href="${r}equipe.html">Ver imóveis (${IMS.length})</a>
      </div>
    </div>
  </article>`;
}

/* ---------- LISTAGEM ---------- */
pagina({
  arquivo: 'imoveis.html', ativo: 'imoveis', classe: 'pg-lista',
  titulo: SEO.lista.titulo,
  descricao: SEO.lista.descricao,
  trilhaLd: [['Imóveis', DOMINIO + '/imoveis.html']],
  scripts: [],
  corpo: (r) => `
<section class="lista-cab">
  <div class="wrap">
    <nav class="trilha" aria-label="Você está em"><ol><li><a href="${r}index.html">Início</a></li><li aria-current="page">Imóveis</li></ol></nav>
    <div class="lista-cab__lin">
      <h1>Imóveis</h1>
      <form class="busca-lista" id="form-busca-lista" role="search">
        <label class="sr" for="busca-lista">Buscar imóveis</label>
        <div class="campo-busca">${icon('search')}<input id="busca-lista" type="search" autocomplete="off" placeholder="Busque por bairro, tipo, código ou descreva: “casa 4 quartos com quintal”"></div>
        <button class="btn btn--pri" type="submit">Buscar</button>
      </form>
    </div>
    <p class="nota-intel" id="busca-nota" hidden></p>
  </div>
</section>
<div class="wrap lista">
  <aside class="filtros" id="filtros" aria-label="Filtros">
    <div class="filtros__topo"><h2>Filtros</h2><button class="ic-btn" type="button" data-fechar-filtros aria-label="Fechar filtros">${icon('close')}</button></div>
    <div class="filtros__corpo">
      <details class="fgrupo" open><summary class="fgrupo__t">Tipo de imóvel <span class="fgrupo__n" data-conta="tipos" hidden></span></summary><div class="cklist" data-grupo="tipos"></div></details>
      <details class="fgrupo" open><summary class="fgrupo__t">Localização <span class="fgrupo__n" data-conta="cidade,bairros,regiao" hidden></span></summary>
        <label class="campo"><span>Cidade</span><select name="cidade"></select></label>
        <label class="campo"><span>Região</span><select name="regiao"></select></label>
        <p class="campo__rot">Bairros</p><div class="cklist" data-grupo="bairros"></div>
      </details>
      <details class="fgrupo" open><summary class="fgrupo__t">Valor <span class="fgrupo__n" data-conta="precoMin,precoMax" hidden></span></summary>
        <div class="duplo"><label class="campo"><span>De</span><select name="precoMin"></select></label><label class="campo"><span>Até</span><select name="precoMax"></select></label></div>
      </details>
      <details class="fgrupo" open><summary class="fgrupo__t">Cômodos <span class="fgrupo__n" data-conta="quartos,suites,banheiros,vagas,vagasCobertas" hidden></span></summary>
        <p class="campo__rot">Quartos</p><div data-grupo="quartos" data-rotulo="Quartos"></div>
        <p class="campo__rot">Suítes</p><div data-grupo="suites" data-rotulo="Suítes"></div>
        <p class="campo__rot">Banheiros</p><div data-grupo="banheiros" data-rotulo="Banheiros"></div>
        <p class="campo__rot">Vagas de garagem</p><div data-grupo="vagas" data-rotulo="Vagas"></div>
        <p class="campo__rot">Vagas cobertas</p><div data-grupo="vagasCobertas" data-rotulo="Vagas cobertas"></div>
      </details>
      <details class="fgrupo"><summary class="fgrupo__t">Área <span class="fgrupo__n" data-conta="areaMin,areaMax,terrenoMin" hidden></span></summary>
        <div class="duplo"><label class="campo"><span>Área útil mín. (m²)</span><input name="areaMin" type="number" min="0" inputmode="numeric" placeholder="0"></label><label class="campo"><span>Área útil máx. (m²)</span><input name="areaMax" type="number" min="0" inputmode="numeric" placeholder="Sem limite"></label></div>
        <label class="campo"><span>Área do terreno mín. (m²)</span><input name="terrenoMin" type="number" min="0" inputmode="numeric" placeholder="0"></label>
      </details>
      <details class="fgrupo"><summary class="fgrupo__t">Finalidade <span class="fgrupo__n" data-conta="finalidade" hidden></span></summary><div class="cklist" data-grupo="finalidade"></div></details>
      <details class="fgrupo" open><summary class="fgrupo__t">Condições <span class="fgrupo__n" data-conta="financiamento,permuta,comFoto,condominio" hidden></span></summary>
        <div class="cklist">
          ${[['financiamento', 'Aceita financiamento'], ['permuta', 'Estuda permuta'], ['comFoto', 'Imóvel com foto'], ['condominio', 'Em condomínio']].map(([k, t]) => `<label class="ck"><input type="checkbox" data-f="${k}" value="1"><span class="ck__box">${icon('check')}</span><span class="ck__t">${t}</span><span class="ck__n"></span></label>`).join('')}
        </div>
      </details>
      <details class="fgrupo"><summary class="fgrupo__t">Características <span class="fgrupo__n" data-conta="caracts" hidden></span></summary>
        <label class="campo campo--mini"><span class="sr">Filtrar características</span><input type="search" data-filtra-caracts placeholder="Filtrar características"></label>
        <div class="cklist cklist--rolagem" data-grupo="caracts"></div>
      </details>
      <details class="fgrupo"><summary class="fgrupo__t">Código do imóvel <span class="fgrupo__n" data-conta="codigo" hidden></span></summary>
        <label class="campo"><span class="sr">Código</span><input name="codigo" type="text" inputmode="numeric" placeholder="Ex.: 9"></label>
      </details>
    </div>
    <div class="filtros__pe"><button class="btn btn--pri btn--bloco" type="button" data-fechar-filtros id="ver-resultados">Ver imóveis</button></div>
  </aside>
  <section class="resultados" aria-labelledby="t-resultados">
    <h2 class="sr" id="t-resultados">Resultados da busca</h2>
    <div class="barra">
      <p class="barra__total" id="total" aria-live="polite"></p>
      <div class="barra__acoes">
        <button class="btn btn--linha btn--p barra__filtros" id="abrir-filtros" type="button" aria-controls="filtros" aria-expanded="false">${icon('sliders')}Filtros <span class="badge" id="n-filtros" hidden></span></button>
        <label class="ordem"><span>Ordenar por</span><select id="ordem"><option value="relevancia">Mais relevantes</option><option value="recentes">Mais recentes</option><option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="maior-area">Maior área</option><option value="menor-area">Menor área</option></select></label>
        <div class="vista" role="group" aria-label="Visualização">
          <button type="button" class="ic-btn" data-vista="grade" aria-pressed="true" aria-label="Ver em grade">${icon('grid')}</button>
          <button type="button" class="ic-btn" data-vista="lista" aria-pressed="false" aria-label="Ver em lista">${icon('list')}</button>
        </div>
      </div>
    </div>
    <div class="chips" id="chips" hidden></div>
    <div class="grade-imoveis" id="resultados" aria-live="polite">${IMS.map((im) => C.card(im, { root: r })).join('')}</div>
    <button class="btn btn--sec btn--g carregar" id="carregar-mais" type="button" hidden><span>Mostrar mais</span></button>
  </section>
</div>
<div class="filtros-veu" data-fechar-filtros></div>`,
});

/* ---------- PÁGINAS DOS IMÓVEIS ---------- */
const ROT_AREA = { util: 'Área útil', privativa: 'Área privativa', construida: 'Área construída', total: 'Área total', lote: 'Lote' };
IMS.forEach((im) => {
  const p = C.precoInfo(im);
  const relacionados = DISP.filter((o) => o !== im).map((o) => ({ o, s: (o.tipo === im.tipo ? 3 : 0) + (o.cidade === im.cidade ? 2 : 0) + (o.bairro && o.bairro === im.bairro ? 2 : 0) - Math.abs((o.precoVenda || 0) - (im.precoVenda || 0)) / 1e6 })).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.o);
  const localTxt = C.local(im);
  const tituloSEO = X.titulo(im);
  const descSEO = X.descricao(im);
  const perguntas = X.faq(im);
  const fotosAbs = im.fotos.map((f) => (/^https?:/.test(f) ? f : DOMINIO + '/' + f));
  const buscasDoImovel = BUSCAS.filter((e) => e.indexar && e.ims.includes(im));
  const altFoto = (k) => `${X.nome(im)} ${X.trans(im)} ${X.onde(im)}: foto ${k + 1} de ${im.fotos.length} (cód. ${im.codigo})`;
  const ficha = [
    ['Código', im.codigo], ['Tipo', im.tipo + (im.subtipo ? ` (${im.subtipo.toLowerCase()})` : '')], ['Finalidade', im.finalidade], ['Transação', C.transacaoLabel(im)],
    ['Cidade', `${im.cidade} - ${im.uf}`], ['Bairro', im.bairro], ['Região', im.regiao], ['Endereço', im.endereco], ['Ponto de referência', im.referencia],
    ['Andar', im.andar], ['Condomínio', im.condominioNome], ['Estágio', im.estagio],
    ...Object.entries(im.areas || {}).map(([k, v]) => [ROT_AREA[k] || k, C.m2(v)]),
    ['Pé-direito', im.peDireito ? im.peDireito + ' m' : ''],
    ['Quartos', im.quartos ? im.quartos + (im.suites ? ` (${plural(im.suites, 'suíte', 'suítes')})` : '') : ''],
    ['Banheiros', im.banheiros ? im.banheiros + (im.lavabos ? ` + ${plural(im.lavabos, 'lavabo', 'lavabos')}` : '') : ''],
    ['Vagas', im.vagas ? im.vagas + (im.vagasCobertas == null ? '' : im.vagasCobertas ? ` (${im.vagasCobertas === im.vagas ? (im.vagas > 1 ? 'todas cobertas' : 'coberta') : im.vagasCobertas + ' cobertas'})` : ' (descoberta)') : ''],
  ].filter(([, v]) => v);
  const destaquesSpec = [];
  const areaRot = im.areas.privativa && im.tipo === 'Apartamento' ? 'privativa' : im.areas.util ? 'útil' : im.areas.construida ? 'construída' : 'total';
  if (im.areaPrincipal) destaquesSpec.push(['area', C.m2(im.areaPrincipal), 'área ' + areaRot]);
  if (im.areaTerreno && im.areaTerreno !== im.areaPrincipal) destaquesSpec.push(['layers', C.m2(im.areaTerreno), 'terreno']);
  if (im.quartos) destaquesSpec.push(['bed', im.quartos, im.quartos > 1 ? 'quartos' : 'quarto']);
  if (im.suites) destaquesSpec.push(['key', im.suites, im.suites > 1 ? 'suítes' : 'suíte']);
  if (im.banheiros) destaquesSpec.push(['bath', im.banheiros, im.banheiros > 1 ? 'banheiros' : 'banheiro']);
  if (im.vagas) destaquesSpec.push(['car', im.vagas, im.vagas > 1 ? 'vagas' : 'vaga']);
  const msgInteresse = im.vendido ? `Olá! Vi no site que o imóvel cód. ${im.codigo} (${im.titulo}, ${localTxt}) foi vendido. Procuro um imóvel parecido. ${im.urlOriginal}`
    : `Olá! Tenho interesse no imóvel cód. ${im.codigo}: ${im.titulo} (${localTxt}) - ${p.valor ? fmt(p.valor) : ''}. ${im.urlOriginal}`;
  const mapaQ = encodeURIComponent([im.endereco, im.bairro, im.cidade, im.uf].filter(Boolean).join(', '));
  const nf = im.fotos.length;
  const tags = im.vendido ? ['<span class="tag tag--vendido">Imóvel vendido</span>'] : [`<span class="tag tag--cob">${C.transacaoLabel(im)}</span>`];
  if (im.oportunidade && !im.vendido) tags.push('<span class="tag tag--ipe">Oportunidade</span>');
  if (im.aceitaFinanciamento && !im.vendido) tags.push(`<span class="tag tag--linha">${icon('check', 'i--s')}Aceita financiamento</span>`);
  if (im.estudaPermuta && !im.vendido) tags.push(`<span class="tag tag--linha">${icon('check', 'i--s')}Estuda permuta</span>`);
  if (im.estagio) tags.push(`<span class="tag tag--linha">${esc(im.estagio)}</span>`);

  pagina({
    arquivo: im.url, ativo: 'imoveis', classe: 'pg-imovel',
    dados: `data-imovel-cod="${esc(im.codigo)}" data-imovel-tipo="${esc(im.tipo)}" data-imovel-titulo="${esc(im.titulo)}"`,
    titulo: tituloSEO, descricao: descSEO, scripts: ['imovel.js'],
    canonical: im.urlOriginal,
    og: `<meta property="og:image" content="${esc(!nf ? DOMINIO + '/assets/img/og-dga.png' : /^https?:/.test(im.fotos[0]) ? im.fotos[0] : DOMINIO + '/' + im.fotos[0])}">`,
    jsonld: [X.ldImovel(im, fotosAbs), X.ldFaq(perguntas)],
    trilhaLd: [['Imóveis', DOMINIO + '/imoveis.html'], [`${im.tipo} em ${im.cidade}`, DOMINIO + '/imoveis.html' + qs({ tipo: im.tipo, cidade: im.cidade })], [`Cód. ${im.codigo}`]],
    corpo: (r) => `
<div class="wrap imovel">
  <nav class="trilha" aria-label="Você está em"><ol><li><a href="${r}index.html">Início</a></li><li><a href="${r}imoveis.html">Imóveis</a></li><li><a href="${r}imoveis.html${qs({ tipo: im.tipo })}">${esc(im.tipo)}</a></li><li aria-current="page">Cód. ${esc(im.codigo)}</li></ol></nav>
  <header class="imovel__cab">
    <div>
      <div class="imovel__tags">${tags.join('')}</div>
      <h1>${esc(im.titulo)} <span class="h1__local">${esc(`${X.trans(im)} ${X.onde(im)}`)}</span></h1>
      <p class="imovel__local">${icon('pin')}${esc(localTxt)}<span class="imovel__cod">Cód. ${esc(im.codigo)}</span></p>
    </div>
    <div class="imovel__acoes">
      <button class="btn btn--linha btn--p" type="button" data-fav="${esc(im.codigo)}" aria-pressed="false">${icon('heart')}<span data-fav-txt>Salvar</span></button>
      <button class="btn btn--linha btn--p" type="button" data-share="nativo" data-titulo="${esc(im.titulo)}">${icon('share')}Compartilhar</button>
      <button class="btn btn--linha btn--p so-desk" type="button" data-imprimir>${icon('print')}Imprimir ficha</button>
    </div>
  </header>

  ${nf ? `  <section class="galeria galeria--${Math.min(nf, 5)}" aria-labelledby="t-fotos-${esc(im.codigo)}">
    <h2 class="sr" id="t-fotos-${esc(im.codigo)}">Fotos do imóvel</h2>
    ${im.fotos.slice(0, 5).map((f, k) => `<button type="button" class="galeria__item${k === 0 ? ' galeria__item--prin' : ''}" data-lb="${k}" aria-label="${k === 4 && nf > 5 ? `+${nf - 5} fotos: ver galeria completa` : `Ampliar foto ${k + 1} de ${nf}`}">
      <img src="${esc(C.src(f, r))}" alt="${esc(altFoto(k))}" ${k === 0 ? 'loading="eager"' : 'loading="lazy"'} decoding="async" width="800" height="600" data-hd>
      ${k === 4 && nf > 5 ? `<span class="galeria__mais">+${nf - 5} fotos</span>` : ''}${k === 0 && im.vendido ? '<span class="vendido-faixa vendido-faixa--g">Imóvel Vendido</span>' : ''}</button>`).join('')}
    <button type="button" class="btn btn--claro btn--p galeria__todas" data-lb="0">${icon('camera')}${nf === 1 ? 'Ver foto' : 'Ver todas as ' + nf + ' fotos'}</button>
  </section>` : `<section class="galeria-vazia" aria-label="Fotos do imóvel">${icon('camera')}<p><strong>Fotos em breve</strong>Peça fotos ou agende uma visita pelo WhatsApp.</p></section>`}

  <div class="imovel__grade">
    <div class="imovel__conteudo">
      <ul class="destaques-spec">${destaquesSpec.map(([i, v, t]) => `<li>${icon(i)}<strong>${esc(v)}</strong><span>${esc(t)}</span></li>`).join('')}</ul>

      <section class="bloco" aria-labelledby="t-desc"><h2 id="t-desc">Descrição</h2>
        <p class="resumo">${esc(X.resumo(im))}</p>
        ${im.descricao.map((d) => `<p>${esc(d)}</p>`).join('')}
        ${im.extras && im.extras.length ? `<ul class="lista-check">${im.extras.map((e) => `<li>${icon('check', 'i--s')}${esc(e)}</li>`).join('')}</ul>` : ''}
      </section>

      ${Object.keys(im.caracteristicas || {}).length ? `<section class="bloco" aria-labelledby="t-car"><h2 id="t-car">Características</h2>
        <div class="caracts">${Object.entries(im.caracteristicas).map(([g, l]) => `<div class="caracts__g"><h3>${esc(g)}</h3><ul class="lista-check">${l.map((x) => `<li>${icon('check', 'i--s')}${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
      </section>` : ''}

      <section class="bloco" aria-labelledby="t-ficha"><h2 id="t-ficha">Ficha do imóvel</h2>
        <dl class="ficha">${ficha.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </section>

      <section class="bloco" aria-labelledby="t-valores"><h2 id="t-valores">Valores</h2>
        <dl class="ficha ficha--valores">
          ${im.precoVenda ? `<div><dt>Venda</dt><dd>${fmt(im.precoVenda)}</dd></div>` : ''}
          ${im.precoLocacao ? `<div><dt>Locação</dt><dd>${fmt(im.precoLocacao)}/mês</dd></div>` : ''}
          <div><dt>Condomínio</dt><dd>${im.condominio ? fmt(im.condominio) + '/mês' : 'Não informado'}</dd></div>
          <div><dt>IPTU</dt><dd>${im.iptu ? fmt(im.iptu) : 'Não informado'}</dd></div>
          <div><dt>Aceita financiamento</dt><dd>${im.aceitaFinanciamento ? 'Sim' : 'Consulte'}</dd></div>
          <div><dt>Estuda permuta</dt><dd>${im.estudaPermuta ? 'Sim' : 'Consulte'}</dd></div>
        </dl>
      </section>

      <section class="bloco" aria-labelledby="t-faq"><h2 id="t-faq">Perguntas frequentes sobre este imóvel</h2>
        ${faqHtml(perguntas)}
        <p class="atualizado">Anúncio atualizado em <time datetime="${X.atualizado(im)}">${X.dataBR(X.atualizado(im))}</time>.</p>
      </section>

      ${im.semMapa ? '' : `<section class="bloco" aria-labelledby="t-mapa"><h2 id="t-mapa">Localização</h2>
        <p class="bloco__sub">${esc(localTxt)}${im.endereco ? '' : '. A localização no mapa é aproximada, pelo bairro e cidade.'}</p>
        <div class="mapa" data-mapa-src="https://maps.google.com/maps?q=${mapaQ}&amp;z=${im.endereco ? 16 : 14}&amp;output=embed" data-mapa-tit="Mapa: ${esc(localTxt)}">
          <button type="button" class="mapa__btn">${icon('map')}<span>Mostrar no mapa</span><small>${esc(localTxt)}</small></button>
        </div>
      </section>`}

      ${im.precoVenda && !im.vendido ? `<section class="bloco" aria-labelledby="t-sim"><h2 id="t-sim">Simule o financiamento</h2>
        <div class="sim-rapida" id="sim-rapida" data-valor="${im.precoVenda}">
          <label class="campo"><span>Entrada: <strong data-sim-ent-pct>20%</strong> (<span data-sim-ent></span>)</span><input type="range" name="entrada" min="10" max="90" step="5" value="20"></label>
          <label class="campo"><span>Prazo</span><select name="prazo"><option value="10">10 anos</option><option value="15">15 anos</option><option value="20">20 anos</option><option value="30" selected>30 anos</option><option value="35">35 anos</option></select></label>
          <label class="campo"><span>Juros (% ao ano)</span><input name="taxa" type="text" inputmode="decimal" value="11,5"></label>
          <div class="sim-rapida__res"><span>Parcela estimada (Price)</span><strong data-sim-parcela></strong><small>Renda familiar sugerida: <span data-sim-renda></span></small></div>
          <a class="link-seta" data-sim-link data-base="${r}financiamento.html" href="${r}financiamento.html">Simulação completa, com SAC e bancos${icon('chev-right', 'i--s')}</a>
        </div>
        <p class="aviso">Valores estimados. As condições reais dependem da análise de crédito do banco.</p>
      </section>` : ''}
    </div>

    <aside class="imovel__lado">
      <div class="caixa-preco">
        ${im.vendido ? '<p class="caixa-preco__vendido">Imóvel vendido</p><p class="caixa-preco__vendido-txt">Este imóvel já foi vendido. A DGA encontra um parecido para você.</p>' : ''}
        <p class="caixa-preco__rot">${im.vendido ? 'Valor anunciado' : esc(p.rotulo || 'Valor')}</p>
        <p class="caixa-preco__valor">${p.valor ? fmt(p.valor) : 'Consulte'}${p.sufixo ? `<small>${p.sufixo}</small>` : ''}</p>
        ${p.secundario ? `<p class="caixa-preco__sec">${esc(p.secundario)}</p>` : ''}
        <dl class="caixa-preco__taxas">
          ${im.condominio ? `<div><dt>Condomínio</dt><dd>${fmt(im.condominio)}</dd></div>` : ''}
          ${im.iptu ? `<div><dt>IPTU</dt><dd>${fmt(im.iptu)}</dd></div>` : ''}
        </dl>
        <a class="btn btn--wa btn--bloco btn--g" href="${waLink(msgInteresse)}" target="_blank" rel="noopener">${icon('whatsapp')}${im.vendido ? 'Quero um imóvel parecido' : 'Tenho interesse'}</a>
        <div class="caixa-preco__duas"${im.vendido ? ' hidden' : ''}>
          <button class="btn btn--sec btn--bloco" type="button" data-modal="m-visita">${icon('calendar')}Agendar visita</button>
          <button class="btn btn--sec btn--bloco" type="button" data-modal="m-proposta">${icon('doc')}Fazer proposta</button>
        </div>
        <a class="caixa-preco__tel" href="tel:${S.telefoneLink}">${icon('phone', 'i--s')}Ligar: ${S.telefoneExibicao}</a>
        <div class="caixa-preco__corretor">
          <div class="corretor__av corretor__av--p" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#az-a"/></svg><span>CA</span></div>
          <p><strong>${esc(S.responsavel)}</strong><span>${esc(S.razao)} · CRECI ${S.creci}</span></p>
        </div>
        <div class="partilha" role="group" aria-labelledby="t-partilha">
          <p class="partilha__tit" id="t-partilha">Compartilhar este imóvel</p>
          <div class="partilha__btns">
            <button type="button" class="soc soc--wa" data-share="whatsapp" data-titulo="${esc(im.titulo)}"><span class="soc__ic">${icon('whatsapp')}</span>WhatsApp</button>
            <button type="button" class="soc soc--fb" data-share="facebook"><span class="soc__ic">${icon('facebook')}</span>Facebook</button>
            <button type="button" class="soc soc--x" data-share="twitter" data-titulo="${esc(im.titulo)}"><span class="soc__ic">${icon('twitter')}</span>X</button>
            <button type="button" class="soc soc--in" data-share="linkedin"><span class="soc__ic">${icon('linkedin')}</span>LinkedIn</button>
            <button type="button" class="soc soc--link" data-share="copiar"><span class="soc__ic">${icon('copy')}</span>Copiar link</button>
          </div>
        </div>
      </div>
    </aside>
  </div>
</div>

<section class="secao secao--pedra" aria-labelledby="t-rel">
  <div class="wrap">
    <div class="secao__cab"><h2 id="t-rel">Veja também</h2><a class="link-seta" href="${r}imoveis.html">Todos os imóveis${icon('chev-right', 'i--s')}</a></div>
    <div class="grade-imoveis">${relacionados.map((o) => C.card(o, { root: r })).join('')}</div>
    ${buscasDoImovel.length ? `<h3 class="buscas-tit">Buscas relacionadas</h3>${linksBuscas(r, buscasDoImovel.slice(0, 8))}` : ''}
  </div>
</section>

<dialog class="lb" id="lightbox" aria-label="Fotos: ${esc(im.titulo)}" data-titulo="${esc(im.titulo)}" data-fotos='${esc(JSON.stringify(im.fotos.map((f) => C.src(f, r))))}'>
  <div class="lb__fundo" data-lb-fundo></div>
  <div class="lb__topo"><span data-lb-cont></span><p class="lb__tit">${esc(im.titulo)}</p><button type="button" class="ic-btn ic-btn--claro" data-fechar aria-label="Fechar fotos">${icon('close')}</button></div>
  <div class="lb__palco">
    <button type="button" class="lb__nav lb__nav--prev" data-lb-nav="prev" aria-label="Foto anterior">${icon('chev-left')}</button>
    <img data-lb-img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-hd>
    <button type="button" class="lb__nav lb__nav--next" data-lb-nav="next" aria-label="Próxima foto">${icon('chev-right')}</button>
  </div>
  <div class="lb__tira" data-lb-tira></div>
</dialog>

${modalForm('m-visita', 'Agendar visita', `Visita ao imóvel cód. ${im.codigo}`, `Olá! Gostaria de agendar uma visita ao imóvel cód. ${im.codigo} — ${im.titulo} (${localTxt}).`, `
  <label class="campo"><span>Seu nome *</span><input name="nome" required autocomplete="name"></label>
  <label class="campo"><span>Telefone / WhatsApp *</span><input name="telefone" type="tel" required autocomplete="tel" inputmode="tel"></label>
  <div class="duplo">
    <label class="campo"><span>Data pretendida *</span><input name="data" type="date" required></label>
    <label class="campo"><span>Horário pretendido de visita *</span><select name="horario" required><option value="">Escolha</option><option>Manhã (8h às 12h)</option><option>Tarde (12h às 18h)</option><option>Noite (após 18h)</option></select></label>
  </div>
  <label class="campo"><span>Mensagem</span><textarea name="mensagem" rows="3"></textarea></label>`, 'Solicitar', 'Solicitação enviada com sucesso.')}

${modalForm('m-proposta', 'Fazer proposta', `Proposta para o imóvel cód. ${im.codigo}`, `Olá! Quero fazer uma proposta para o imóvel cód. ${im.codigo} — ${im.titulo} (${localTxt}), anunciado por ${p.valor ? fmt(p.valor) : 'consulte'}.`, `
  <label class="campo"><span>Seu nome *</span><input name="nome" required autocomplete="name"></label>
  <label class="campo"><span>Telefone / WhatsApp *</span><input name="telefone" type="tel" required autocomplete="tel" inputmode="tel"></label>
  <label class="campo"><span>Valor da proposta (R$) *</span><input name="valor" required inputmode="numeric" placeholder="Ex.: 780.000"></label>
  <label class="campo"><span>Forma de pagamento</span><select name="pagamento"><option>À vista</option><option>Financiamento</option><option>Permuta</option><option>Outra</option></select></label>
  <div class="duplo">
    <label class="campo"><span>Data da proposta *</span><input name="dataProposta" type="date" required data-hoje></label>
    <label class="campo"><span>Validade *</span><input name="validade" type="date" required></label>
  </div>
  <label class="campo"><span>Observações</span><textarea name="obs" rows="3"></textarea></label>`, 'Enviar proposta', 'Proposta enviada com sucesso.')}
<script>document.querySelectorAll('[data-hoje]').forEach(function(i){i.valueAsDate=new Date();});</script>`,
  });
});

/* ---------- pop-up antes do WhatsApp: dados do lead (todas as páginas) ---------- */
function leadModal(r) {
  const INTERESSES = ['Apartamento', 'Casa', 'Terreno', 'Lote', 'Cobertura', 'Condomínio', 'Fazenda', 'Outro'];
  return `<dialog class="modal modal--lead" id="m-lead" aria-labelledby="m-lead-t" aria-describedby="m-lead-d">
  <div class="modal__cab lead__cab">
    <span class="lead__selo" aria-hidden="true">${icon('whatsapp')}</span>
    <div><h2 id="m-lead-t">Fale com um corretor</h2><p id="m-lead-d" data-lead-sub>Preencha seus dados e escolha: conversar no WhatsApp ou reservar um horário.</p></div>
    <button type="button" class="ic-btn" data-fechar aria-label="Fechar">${icon('close')}</button>
  </div>
  <form class="form lead" id="lead-form">
    <label class="campo"><span>Nome completo *</span><input name="nome" required autocomplete="name" maxlength="120"></label>
    <div class="duplo">
      <label class="campo"><span>Telefone de WhatsApp *</span><input name="whatsapp" type="tel" required autocomplete="tel" inputmode="tel" placeholder="(31) 99999-9999" maxlength="20" pattern="[^0-9]*([0-9][^0-9]*){10,13}" title="DDD e número, por exemplo (31) 99999-9999"></label>
      <label class="campo"><span>E-mail *</span><input name="email" type="email" required autocomplete="email" maxlength="160"></label>
    </div>
    <label class="campo"><span>Imóvel de interesse *</span><select name="interesse" required><option value="">Selecione</option>${INTERESSES.map((t) => `<option>${t}</option>`).join('')}</select></label>
    <div class="lead__hp" aria-hidden="true"><label>Empresa <input name="empresa" tabindex="-1" autocomplete="off"></label></div>
    <div class="lead__rodape">
      <button class="btn btn--pri btn--bloco btn--g" type="submit">Enviar e continuar</button>
      <label class="lead__lgpd"><input type="checkbox" name="consentimento" value="1" required><span>Autorizo a ${esc(S.nome)} a usar estes dados para retornar meu contato sobre imóveis, conforme a LGPD (Lei 13.709/2018) e a <a href="${r}privacidade.html" data-sem-lead>Política de privacidade</a>.</span></label>
    </div>
  </form>
  <div class="lead__escolha" hidden tabindex="-1">
    <h3><span data-lead-ola>Dados recebidos!</span> Como prefere continuar?</h3>
    <div class="lead__opcoes">
      <a class="opcao opcao--wa" href="${esc(waLink('Olá! Vim pelo site DGA Imóveis e gostaria de agendar uma visita'))}" target="_blank" rel="noopener" data-sem-lead data-lead-opcao="whatsapp">
        <span class="opcao__ic">${icon('whatsapp')}</span><span class="opcao__txt"><strong>Conversar no WhatsApp</strong><span>Mensagem pronta com o endereço do imóvel, para ${S.whatsappExibicao.replace(' ', '\u00a0')}</span></span></a>
      <a class="opcao opcao--agenda" href="${esc(S.agenda)}" target="_blank" rel="noopener" data-sem-lead data-lead-opcao="agenda">
        <span class="opcao__ic">${icon('calendar')}</span><span class="opcao__txt"><strong>Reservar um horário</strong><span>Escolha o dia e a hora na agenda da DGA Imóveis</span></span></a>
    </div>
    <p class="lead__nota" data-lead-nota aria-live="polite"></p>
    <button type="button" class="btn btn--linha btn--bloco" data-fechar>Fechar</button>
  </div>
</dialog>`;
}

function modalForm(id, titulo, sub, msg, campos, botao, ok) {
  return `<dialog class="modal" id="${id}" aria-labelledby="${id}-t">
  <div class="modal__cab"><div><h2 id="${id}-t">${esc(titulo)}</h2><p>${esc(sub)}</p></div><button type="button" class="ic-btn" data-fechar aria-label="Fechar">${icon('close')}</button></div>
  <form class="form" data-wa="${esc(msg)}" data-ok="${esc(ok)} Confirme o envio no WhatsApp.">
    ${campos}
    <p class="form__nota">${icon('whatsapp', 'i--s')}Ao enviar, abrimos o WhatsApp com sua mensagem pronta para ${S.whatsappExibicao}.</p>
    <button class="btn btn--pri btn--bloco" type="submit">${esc(botao)}</button>
  </form>
  <div class="form-ok" hidden tabindex="-1">${icon('check')}<h3>${esc(ok)}</h3><p>Abrimos o WhatsApp ${S.whatsappExibicao} com a sua mensagem. Se a janela não abriu, <a href="${waLink(msg)}" target="_blank" rel="noopener" data-sem-lead>toque aqui</a>.</p><button type="button" class="btn btn--linha" data-fechar>Fechar</button></div>
</dialog>`;
}

/* ---------- INSTITUCIONAIS ---------- */
pagina({
  arquivo: 'quem-somos.html', ativo: 'inst', titulo: 'Imobiliária em Belo Horizonte há 15 anos | DGA Imóveis', descricao: 'A DGA Imóveis atua há 15 anos em compra, venda e aluguel de imóveis urbanos e rurais em Belo Horizonte, Contagem e região, com regularização e despachante.', trilhaLd: [['Quem somos']],
  corpo: (r) => `${cabPagina(r, { titulo: esc(S.quemSomos.titulo), trilha: [['Institucional', ''], ['Quem somos']] })}
<section class="secao"><div class="wrap duas duas--txt">
  <div class="texto">
    <h2>${esc(S.razao)}</h2>
    ${S.quemSomos.texto.map((t) => `<p class="lead">${esc(t)}</p>`).join('')}
    <p>Nosso escritório fica na ${esc(endereco)}. De lá, atendemos imóveis urbanos e rurais em ${esc(S.estado)}.</p>
    <div class="botoes"><a class="btn btn--pri" href="${r}imoveis.html">Ver imóveis</a><a class="btn btn--linha" href="${r}servicos.html">Nossos serviços</a></div>
  </div>
  <ul class="fatos">
    <li><strong>${S.quemSomos.anos} anos</strong><span>atuando em compra, venda e aluguel</span></li>
    <li><strong>Urbanos e rurais</strong><span>loteamentos, fazendas e chácaras</span></li>
    <li><strong>Regularização</strong><span>e despachante imobiliário completo</span></li>
    <li><strong>CRECI ${S.creci}</strong><span>${esc(S.responsavel)}, ${esc(S.cargo.toLowerCase())}</span></li>
  </ul>
</div></section>`,
});

pagina({
  arquivo: 'servicos.html', ativo: 'inst', titulo: 'Compra, venda, aluguel e regularização de imóveis | DGA Imóveis', descricao: 'Serviços da DGA Imóveis em Belo Horizonte, Contagem e região: compra e venda, aluguel, imóveis rurais, regularização e despachante imobiliário.', trilhaLd: [['Serviços']],
  corpo: (r) => `${cabPagina(r, { titulo: esc(S.servicos.titulo), sub: esc(S.servicos.resumo), trilha: [['Institucional', ''], ['Serviços']] })}
<section class="secao"><div class="wrap">
  <ul class="servicos">${S.servicos.lista.map((s) => `<li class="servico">${icon(s.icone)}<h2>${esc(s.nome)}</h2><p>${esc(s.texto)}</p></li>`).join('')}</ul>
  <div class="cta-linha"><p>Precisa de um desses serviços?</p><a class="btn btn--wa" href="${waLink('Olá! Gostaria de saber mais sobre os serviços da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Fale com a gente</a><a class="btn btn--linha" href="${r}contato.html">Outras formas de contato</a></div>
</div></section>`,
});

pagina({
  arquivo: 'equipe.html', ativo: 'inst', titulo: `Equipe e corretor responsável, CRECI ${S.creci} | DGA Imóveis`, trilhaLd: [['Equipe']], descricao: `${S.responsavel}, ${S.cargo}. CRECI ${S.creci}. ${S.bioCorretor}`,
  corpo: (r) => `${cabPagina(r, { titulo: 'Equipe', sub: 'Quem cuida do seu imóvel', trilha: [['Institucional', ''], ['Equipe']] })}
<section class="secao"><div class="wrap">
  ${corretorCard(r, 'h2').replace(`<a class="btn btn--linha btn--p" href="${r}equipe.html">Ver imóveis (${IMS.length})</a>`, '')}
  <div class="secao__cab secao__cab--top"><h2>Imóveis de ${esc(S.razao)} <span class="contador">${IMS.length}</span></h2></div>
  <div class="grade-imoveis">${IMS.map((im) => C.card(im, { root: r })).join('')}</div>
</div></section>`,
});

pagina({
  arquivo: 'trabalhe-conosco.html', ativo: 'inst', titulo: 'Trabalhe conosco | DGA Imóveis', descricao: 'Trabalhe com a DGA Imóveis, imobiliária em Belo Horizonte (MG): envie seus dados e sua experiência pelo formulário desta página.',
  corpo: (r) => `${cabPagina(r, { titulo: 'Trabalhe com a DGA Imóveis', sub: 'Preencha seus dados. Entraremos em contato.', trilha: [['Institucional', ''], ['Trabalhe conosco']] })}
<section class="secao"><div class="wrap estreito">
  <form class="form form--secoes" data-wa="Olá! Quero trabalhar com a DGA Imóveis. Seguem meus dados:" data-ok="Cadastro pronto no WhatsApp. É só enviar.">
    <fieldset><legend>Vaga</legend><div class="duplo">
      <label class="campo"><span>Área pretendida *</span><select name="area" required><option value="">Escolha</option><option>Corretor(a) de imóveis</option><option>Captação de imóveis</option><option>Administrativo</option><option>Despachante imobiliário</option><option>Outra</option></select></label>
      <label class="campo"><span>CRECI</span><input name="creci" placeholder="Se tiver"></label></div></fieldset>
    <fieldset><legend>Informações pessoais</legend>
      <label class="campo"><span>Nome *</span><input name="nome" required autocomplete="name"></label>
      <div class="duplo"><label class="campo"><span>Estado civil</span><select name="estadoCivil"><option value="">Escolha</option><option>Solteiro(a)</option><option>Casado(a)</option><option>União estável</option><option>Divorciado(a)</option><option>Viúvo(a)</option></select></label>
      <label class="campo"><span>Data de nascimento</span><input name="nascimento" type="date"></label></div></fieldset>
    <fieldset><legend>Endereço residencial</legend>
      <div class="duplo"><label class="campo"><span>CEP</span><input name="cep" inputmode="numeric" autocomplete="postal-code"></label><label class="campo"><span>Estado</span><input name="estado" value="MG" autocomplete="address-level1"></label></div>
      <div class="duplo"><label class="campo"><span>Cidade</span><input name="cidade" autocomplete="address-level2"></label><label class="campo"><span>Bairro</span><input name="bairro"></label></div>
      <div class="duplo"><label class="campo"><span>Endereço</span><input name="endereco" autocomplete="address-line1"></label><label class="campo"><span>Complemento</span><input name="complemento"></label></div></fieldset>
    <fieldset><legend>Contato</legend>
      <div class="duplo"><label class="campo"><span>Telefone</span><input name="telefone" type="tel" autocomplete="tel"></label><label class="campo"><span>Celular *</span><input name="celular" type="tel" required autocomplete="tel"></label></div>
      <label class="campo"><span>E-mail *</span><input name="email" type="email" required autocomplete="email"></label></fieldset>
    <fieldset><legend>Formação</legend>
      <div class="duplo"><label class="campo"><span>Escolaridade</span><select name="escolaridade"><option value="">Escolha</option><option>Ensino fundamental</option><option>Ensino médio</option><option>Técnico</option><option>Superior incompleto</option><option>Superior completo</option><option>Pós-graduação</option></select></label>
      <label class="campo"><span>Curso</span><input name="curso"></label></div>
      <label class="campo"><span>Instituição</span><input name="instituicao"></label></fieldset>
    <fieldset><legend>Experiência profissional</legend><label class="campo"><span class="sr">Experiência profissional</span><textarea name="experiencia" rows="4" placeholder="Empresas, cargos e período"></textarea></label></fieldset>
    <fieldset><legend>Cursos</legend><label class="campo"><span class="sr">Cursos</span><textarea name="cursos" rows="3" placeholder="Cursos livres, TTI, especializações"></textarea></label></fieldset>
    <fieldset><legend>Conhecimentos</legend><label class="campo"><span class="sr">Conhecimentos</span><textarea name="conhecimentos" rows="3" placeholder="Informática, idiomas, regiões que conhece"></textarea></label></fieldset>
    <p class="form__nota">${icon('whatsapp', 'i--s')}Ao enviar, abrimos o WhatsApp com seus dados prontos para ${S.whatsappExibicao}.</p>
    <button class="btn btn--pri btn--g" type="submit">Enviar</button>
  </form>
  <div class="form-ok" hidden tabindex="-1">${icon('check')}<h3>Cadastro enviado</h3><p>Confirme o envio na conversa do WhatsApp que abrimos.</p></div>
</div></section>`,
});

const letras = [...new Set(DIC.map(([t]) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')[0].toUpperCase()))];
pagina({
  arquivo: 'dicionario.html', ativo: 'inst', trilhaLd: [['Dicionário imobiliário']],
  jsonld: [{ '@context': 'https://schema.org', '@type': 'DefinedTermSet', '@id': DOMINIO + '/dicionario.html#termos', name: 'Dicionário imobiliário da DGA Imóveis', inLanguage: 'pt-BR', hasDefinedTerm: DIC.map(([t, d]) => ({ '@type': 'DefinedTerm', name: t, description: d })) }],
  titulo: 'Dicionário imobiliário: ' + DIC.length + ' termos explicados | DGA Imóveis', descricao: `Glossário com ${DIC.length} termos do mercado imobiliário: financiamento, escritura, IPTU, usucapião e mais.`,
  corpo: (r) => `${cabPagina(r, { titulo: 'Dicionário imobiliário', sub: `${DIC.length} termos do mercado imobiliário explicados de forma simples`, trilha: [['Institucional', ''], ['Dicionário imobiliário']] })}
<section class="secao secao--curta"><div class="wrap">
  <div class="dic-barra">
    <label class="campo-busca">${icon('search')}<span class="sr">Buscar termo</span><input type="search" placeholder="Buscar termo, ex.: escritura, IPTU, fiador" data-filtra="#dic" data-filtra-info="#dic-info"></label>
    <p class="dic-info" id="dic-info" aria-live="polite"></p>
  </div>
  <nav class="az-nav" aria-label="Letras">${letras.map((l) => `<a href="#letra-${l}">${l}</a>`).join('')}</nav>
  <div class="dic" id="dic">
    ${letras.map((l) => `<section class="dic__sec" id="letra-${l}" data-secao><h2 class="dic__letra">${l}</h2><dl>${DIC.filter(([t]) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')[0].toUpperCase() === l).map(([t, d]) => `<div class="dic__item" data-item><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></section>`).join('')}
  </div>
</div></section>`,
});

pagina({
  arquivo: 'links-uteis.html', ativo: 'inst', titulo: 'Links úteis | DGA Imóveis', descricao: 'Links úteis para quem compra, vende ou aluga imóveis em Minas Gerais: cartório 24 horas, consulta de CEP, sindicato da habitação e portal de imóveis.',
  corpo: (r) => `${cabPagina(r, { titulo: 'Links úteis', sub: 'Para quem compra, vende ou aluga imóveis em Minas Gerais', trilha: [['Institucional', ''], ['Links úteis']] })}
<section class="secao"><div class="wrap estreito">
  <ul class="links">${S.linksUteis.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${icon('link')}<span><strong>${esc(l.nome)}</strong><small>${esc(l.categoria)} · ${esc(l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</small></span>${icon('external', 'i--s')}</a></li>`).join('')}</ul>
</div></section>`,
});

pagina({
  arquivo: 'noticias.html', ativo: 'inst', robots: 'noindex, follow', /* sem notícias ainda: fica fora do Google até ter conteúdo */ titulo: 'Notícias do mercado imobiliário | DGA Imóveis', descricao: 'Notícias e novidades do mercado imobiliário de Minas Gerais, pela DGA Imóveis: compra, venda, aluguel e financiamento.',
  corpo: (r) => `${cabPagina(r, { titulo: 'Notícias do mercado imobiliário', trilha: [['Institucional', ''], ['Notícias']] })}
<section class="secao"><div class="wrap estreito">
  <h2>Últimas notícias</h2>
  <div class="vazio vazio--esq"><div class="vazio__ic">${icon('news')}</div><h3>Nenhuma notícia publicada ainda</h3><p>Em breve, novidades sobre o mercado imobiliário de Minas Gerais. Enquanto isso, confira os imóveis disponíveis ou consulte o dicionário imobiliário.</p>
  <div class="vazio__acoes"><a class="btn btn--pri" href="${r}imoveis.html">Ver imóveis</a><a class="btn btn--linha" href="${r}dicionario.html">Dicionário imobiliário</a></div></div>
</div></section>`,
});

pagina({
  arquivo: 'contato.html', ativo: 'contato', titulo: 'Contato e endereço em Belo Horizonte | DGA Imóveis', trilhaLd: [['Contato']], descricao: `Entre em contato com a DGA Imóveis: ${S.whatsappExibicao === S.telefone ? 'telefone e WhatsApp ' + S.telefone : 'telefone ' + S.telefone + ', WhatsApp ' + S.whatsappExibicao} e ${endereco}.`,
  corpo: (r) => `${cabPagina(r, { titulo: 'Entre em contato com a DGA Imóveis', trilha: [['Contato']] })}
<section class="secao"><div class="wrap contato">
  <div class="contato__dados">
    <a class="cdado" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}<span><small>WhatsApp</small><strong>${S.whatsappExibicao}</strong></span></a>
    <a class="cdado" href="tel:${S.telefoneLink}">${icon('phone')}<span><small>Telefone</small><strong>${S.telefone}</strong></span></a>
    <div class="cdado">${icon('pin')}<span><small>Endereço</small><strong>${esc(S.endereco.logradouro)}</strong>${esc(S.endereco.bairro)}, ${esc(S.endereco.cidade)} - ${S.endereco.uf}</span></div>
    <div class="cdado">${icon('shield')}<span><small>Registro</small><strong>CRECI ${S.creci}</strong>${esc(S.responsavel)}</span></div>
    ${S.perfis && S.perfis.google ? `<a class="cdado" href="${esc(S.perfis.google)}" target="_blank" rel="noopener">${icon('map')}<span><small>Google</small><strong>Ver a DGA no Google Maps</strong>Endereço, horário e avaliações</span></a>` : ''}
    ${S.perfis && S.perfis.avaliarGoogle ? `<a class="cdado" href="${esc(S.perfis.avaliarGoogle)}" target="_blank" rel="noopener">${icon('sparkle')}<span><small>Já é cliente?</small><strong>Avalie a DGA no Google</strong>Leva menos de 1 minuto</span></a>` : ''}
    ${S.perfis && S.perfis.instagram ? `<a class="cdado" href="${esc(S.perfis.instagram)}" target="_blank" rel="noopener">${icon('instagram')}<span><small>Instagram</small><strong>@${esc(S.perfis.instagram.replace(/\/+$/, '').split('/').pop())}</strong>Siga a DGA no Instagram</span></a>` : ''}
    <div class="mapa mapa--contato"><iframe title="Mapa do escritório da DGA Imóveis" src="https://maps.google.com/maps?q=${encodeURIComponent(endereco)}&z=16&output=embed" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
  </div>
  <div class="contato__forms" data-abas>
    <div class="abas" role="tablist" aria-label="Como prefere falar com a gente?">
      <button type="button" role="tab" id="tab-fale" data-hash="fale-conosco" aria-controls="p-fale" aria-selected="true">${icon('mail', 'i--s')}Fale conosco</button>
      <button type="button" role="tab" id="tab-ligamos" data-hash="ligamos-para-voce" aria-controls="p-ligamos" aria-selected="false" tabindex="-1">${icon('phone', 'i--s')}Ligamos para você</button>
    </div>
    <div id="p-fale" role="tabpanel" aria-labelledby="tab-fale">
      <form class="form" data-wa="Olá! Mensagem enviada pelo formulário Fale conosco:">
        <label class="campo"><span>Nome *</span><input name="nome" required autocomplete="name"></label>
        <div class="duplo"><label class="campo"><span>Telefone *</span><input name="telefone" type="tel" required autocomplete="tel"></label><label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email"></label></div>
        <label class="campo"><span>Assunto</span><select name="assunto"><option>Quero comprar</option><option>Quero alugar</option><option>Quero vender</option><option>Quero anunciar para alugar</option><option>Regularização / despachante</option><option>Outro assunto</option></select></label>
        <label class="campo"><span>Mensagem *</span><textarea name="mensagem" rows="5" required></textarea></label>
        <p class="form__nota">${icon('whatsapp', 'i--s')}Ao enviar, abrimos o WhatsApp com sua mensagem pronta.</p>
        <button class="btn btn--pri btn--g" type="submit">Enviar</button>
      </form>
      <div class="form-ok" hidden tabindex="-1">${icon('check')}<h3>Mensagem pronta</h3><p>Confirme o envio na conversa do WhatsApp que abrimos.</p></div>
    </div>
    <div id="p-ligamos" role="tabpanel" aria-labelledby="tab-ligamos" hidden>
      <form class="form" data-wa="Olá! Gostaria que vocês me ligassem:">
        <label class="campo"><span>Nome *</span><input name="nome" required autocomplete="name"></label>
        <label class="campo"><span>Telefone para retorno *</span><input name="telefone" type="tel" required autocomplete="tel"></label>
        <label class="campo"><span>Melhor horário</span><select name="horario"><option>Manhã</option><option>Tarde</option><option>Noite</option><option>Qualquer horário</option></select></label>
        <label class="campo"><span>Assunto</span><input name="assunto" placeholder="Ex.: quero vender meu apartamento"></label>
        <p class="form__nota">${icon('whatsapp', 'i--s')}Ao enviar, abrimos o WhatsApp com seu pedido pronto.</p>
        <button class="btn btn--pri btn--g" type="submit">Pedir ligação</button>
      </form>
      <div class="form-ok" hidden tabindex="-1">${icon('check')}<h3>Pedido pronto</h3><p>Confirme o envio na conversa do WhatsApp que abrimos. Retornamos a ligação no horário escolhido.</p></div>
    </div>
  </div>
</div></section>`,
});

pagina({
  arquivo: 'anuncie.html', ativo: 'contato', titulo: 'Anuncie seu imóvel em BH e Contagem | DGA Imóveis', descricao: 'Quer vender ou alugar seu imóvel em Belo Horizonte, Contagem ou região? Anuncie com a DGA Imóveis: envie os dados pelo formulário ou fale pelo WhatsApp.', trilhaLd: [['Anuncie seu imóvel']],
  corpo: (r) => `${cabPagina(r, { titulo: 'Quer alugar ou vender seu imóvel?', sub: 'Escolha o tipo de ficha e conte sobre o imóvel. Retornamos para combinar a avaliação.', trilha: [['Contato', `${r}contato.html`], ['Anuncie seu imóvel']] })}
<section class="secao"><div class="wrap estreito">
  <form class="form form--secoes" data-wa="Olá! Quero anunciar meu imóvel com a DGA Imóveis:" data-ok="Ficha pronta no WhatsApp. É só enviar.">
    <fieldset><legend>Escolha o tipo de ficha</legend>
      <div class="fichas" role="radiogroup">
        ${[['Apartamento', 'building'], ['Casa', 'home'], ['Comercial', 'briefcase'], ['Rural', 'tree'], ['Terreno', 'layers']].map(([t, i], k) => `<label class="ficha-op"><input type="radio" name="tipoFicha" value="${t}" data-rotulo="Tipo de ficha" ${k === 0 ? 'checked' : ''} required>${icon(i)}<span>${t}</span></label>`).join('')}
      </div></fieldset>
    <fieldset><legend>O que você quer fazer?</legend>
      <div class="seg seg--radio"><label><input type="radio" name="finalidade" value="Vender" data-rotulo="Quero" checked><span>Vender</span></label><label><input type="radio" name="finalidade" value="Alugar" data-rotulo="Quero"><span>Alugar</span></label><label><input type="radio" name="finalidade" value="Vender ou alugar" data-rotulo="Quero"><span>Os dois</span></label></div></fieldset>
    <fieldset><legend>Sobre o imóvel</legend>
      <div class="duplo"><label class="campo"><span>Cidade *</span><input name="cidade" required value="Belo Horizonte"></label><label class="campo"><span>Bairro *</span><input name="bairro" required></label></div>
      <label class="campo"><span>Endereço</span><input name="endereco"></label>
      <div class="trio"><label class="campo"><span>Área (m²)</span><input name="area" inputmode="numeric"></label><label class="campo"><span>Quartos</span><input name="quartos" type="number" min="0"></label><label class="campo"><span>Vagas</span><input name="vagas" type="number" min="0"></label></div>
      <label class="campo"><span>Valor pretendido (R$)</span><input name="valor" inputmode="numeric"></label>
      <label class="campo"><span>Descrição</span><textarea name="descricao" rows="4" placeholder="Estado do imóvel, diferenciais, documentação"></textarea></label></fieldset>
    <fieldset><legend>Seus dados</legend>
      <label class="campo"><span>Nome *</span><input name="nome" required autocomplete="name"></label>
      <div class="duplo"><label class="campo"><span>Telefone / WhatsApp *</span><input name="telefone" type="tel" required autocomplete="tel"></label><label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email"></label></div></fieldset>
    <p class="form__nota">${icon('whatsapp', 'i--s')}Ao enviar, abrimos o WhatsApp com a ficha pronta para ${S.whatsappExibicao}.</p>
    <button class="btn btn--ipe btn--g" type="submit">Enviar ficha do imóvel</button>
  </form>
  <div class="form-ok" hidden tabindex="-1">${icon('check')}<h3>Ficha pronta</h3><p>Confirme o envio na conversa do WhatsApp que abrimos. Retornamos para combinar a avaliação.</p></div>
</div></section>`,
});

pagina({
  arquivo: 'financiamento.html', ativo: 'financiamento', titulo: 'Simulador de financiamento imobiliário: SAC e Price | DGA Imóveis', descricao: 'Simule o financiamento do seu imóvel pelos sistemas SAC e Price, veja a parcela e os juros mês a mês e acesse os simuladores dos principais bancos.', trilhaLd: [['Simulador de financiamento']],
  scripts: ['financiamento.js'],
  corpo: (r) => `${cabPagina(r, { titulo: 'Simule seu financiamento', sub: 'Compare os sistemas Price e SAC e veja a parcela estimada.', trilha: [['Simule seu financiamento']] })}
<section class="secao"><div class="wrap">
  <form class="simulador" id="simulador">
    <div class="simulador__campos">
      <div class="seg" role="group" aria-label="Sistema de amortização"><button type="button" data-sistema="price" aria-pressed="true">Price</button><button type="button" data-sistema="sac" aria-pressed="false">SAC</button></div>
      <label class="campo"><span>Valor do imóvel (R$)</span><input name="valor" inputmode="numeric" value="500.000"></label>
      <label class="campo"><span>Entrada (%)</span><input name="entrada" inputmode="decimal" value="20"></label>
      <label class="campo"><span>Prazo (anos)</span><input name="prazo" inputmode="numeric" value="30"></label>
      <label class="campo"><span>Taxa de juros (% a.a.)</span><input name="taxa" inputmode="decimal" value="11,5"></label>
      <p class="aviso">Use a taxa informada pelo seu banco. Seguros e taxas administrativas não estão incluídos.</p>
    </div>
    <div class="simulador__res" aria-live="polite">
      <p class="simulador__rot" data-out="parcela-rot">Sua parcela estimada</p>
      <p class="simulador__parcela" data-out="parcela"></p>
      <p class="simulador__ult" data-out="ultima"></p>
      <p class="simulador__renda">Renda mínima: <strong data-out="renda"></strong><small>Parcela de até 30% da renda</small></p>
      <dl class="ficha ficha--res">
        <div><dt>Total financiado</dt><dd data-out="financiado"></dd></div>
        <div><dt>Entrada</dt><dd data-out="entrada-v"></dd></div>
        <div><dt>Número de parcelas</dt><dd data-out="n"></dd></div>
        <div><dt>Total de juros</dt><dd data-out="juros"></dd></div>
        <div><dt>Custo total do imóvel</dt><dd data-out="total"></dd></div>
      </dl>
      <div class="botoes">
        <a class="btn btn--ipe" href="#" data-sim-wa target="_blank" rel="noopener">${icon('whatsapp')}Falar com um corretor sobre este valor</a>
        <button class="btn btn--claro" type="button" data-share="copiar">${icon('share')}Compartilhar simulação</button>
      </div>
    </div>
  </form>
  <h2 class="titulo-sec">Simule também nos bancos</h2>
  <ul class="bancos">${S.bancos.map((b) => `<li><a href="${esc(b.url)}" target="_blank" rel="noopener"><strong>${esc(b.nome)}</strong><span>Abrir simulador${icon('external', 'i--s')}</span></a></li>`).join('')}</ul>
</div></section>`,
});

pagina({
  arquivo: 'privacidade.html', titulo: 'Política de privacidade | DGA Imóveis', descricao: 'Como a DGA Imóveis coleta, usa e protege os seus dados neste site: formulários, cookies, anúncios e links para outros sites.',
  corpo: (r) => `${cabPagina(r, { titulo: 'Política de privacidade da DGA Imóveis', trilha: [['Política de privacidade']] })}
<section class="secao"><div class="wrap estreito texto">
  ${S.privacidade.map((s) => `<h2>${esc(s.titulo)}</h2>${s.texto.map((t) => `<p>${esc(t)}</p>`).join('')}`).join('')}
  <h2>Contato</h2><p>Dúvidas sobre esta política: ${S.telefone} ou ${esc(endereco)}.</p>
</div></section>`,
});

pagina({
  arquivo: 'favoritos.html', robots: 'noindex, follow', titulo: 'Meus favoritos | DGA Imóveis', descricao: 'Seus imóveis favoritos salvos na DGA Imóveis. Compare as opções e envie a lista ao corretor pelo WhatsApp.',
  corpo: (r) => `${cabPagina(r, { titulo: 'Área do cliente', sub: 'Seus imóveis favoritos ficam salvos neste navegador.', trilha: [['Área do cliente']] })}
<section class="secao"><div class="wrap">
  <div class="secao__cab"><h2>Meus favoritos <span class="contador" id="fav-total"></span></h2><a class="btn btn--wa btn--p" id="fav-share" href="#" target="_blank" rel="noopener" hidden>${icon('whatsapp')}Enviar lista para o corretor</a></div>
  <div class="grade-imoveis" id="lista-favoritos"></div>
</div></section>`,
});

pagina({
  arquivo: '404.html', robots: 'noindex, follow', titulo: 'Página não encontrada | DGA Imóveis', descricao: 'Página não encontrada. Busque o imóvel pelo código ou veja todos os imóveis disponíveis na DGA Imóveis.',
  canonical: DOMINIO + '/', raizAbsoluta: true,
  corpo: (r) => `<section class="secao"><div class="wrap estreito vazio">
  <div class="vazio__ic">${icon('search')}</div><h1>Página não encontrada</h1><p>O endereço pode ter mudado. Busque o imóvel pelo código ou veja todos os disponíveis.</p>
  <div class="vazio__acoes"><a class="btn btn--pri" href="${r}imoveis.html">Ver imóveis</a><a class="btn btn--linha" href="${r}index.html">Ir para o início</a></div></div></section>`,
});

/* ---------- dados para o navegador ---------- */
fs.mkdirSync(path.join(SAIDA, 'assets/js'), { recursive: true });
const publicos = IMS.map((im) => { const o = { ...im }; delete o.fonte; delete o.fotosOrigem; delete o.seo; return o; }); // fonte do anúncio fica só no cadastro interno
fs.writeFileSync(path.join(SAIDA, 'assets/js/dados.js'), `/* gerado por build.js */\nwindow.DGAicones=${JSON.stringify(ICONES)};\nwindow.DGA=${JSON.stringify({ site: { fotosRemotas: S.fotosBase, conversaoAds: CONVERSAO_ADS, agenda: S.agenda || '', whatsapp: S.whatsapp, telefone: S.telefone, faixasVenda: S.faixasVenda, faixasLocacao: S.faixasLocacao, caracteristicasFiltro: S.caracteristicasFiltro, categorias: S.categorias }, imoveis: publicos })};\n`);

/* ---------- copia assets ---------- */
function copia(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const f of fs.readdirSync(de)) {
    const a = path.join(de, f), b = path.join(para, f);
    if (fs.statSync(a).isDirectory()) copia(a, b); else fs.copyFileSync(a, b);
  }
}
copia(path.join(RAIZ, 'src/assets'), path.join(SAIDA, 'assets'));

/* ---------- SEO/GEO: páginas de busca (cidade, bairro, tipo, preço), índices e guia do comprador ---------- */
const HUBS = { venda: ['Imóveis à venda', 'Imóveis à venda por cidade, bairro, tipo e preço'], aluguel: ['Imóveis para alugar', 'Imóveis para alugar por cidade e tipo'] };
BUSCAS.forEach((e) => {
  const n = e.n, url = `${DOMINIO}/${e.href}`, hubNome = HUBS[e.grupo][0], alugar = e.grupo === 'aluguel';
  // sem nenhuma busca indexada no grupo (ex.: nenhum imóvel para alugar), o índice da pasta não existe: a trilha aponta para a lista de imóveis
  const temHub = BUSCAS.some((b) => b.grupo === e.grupo && b.indexar);
  const hubLd = temHub ? `${DOMINIO}/${e.grupo}/` : `${DOMINIO}/imoveis.html`, hubRel = (r) => (temHub ? `${r}${e.grupo}/` : `${r}imoveis.html`);
  const precoDe = (im) => (alugar ? im.precoLocacao : im.precoVenda);
  const fin = e.ims.filter((im) => im.aceitaFinanciamento);
  const barato = e.ims.slice().sort((a, b) => (precoDe(a) || 9e12) - (precoDe(b) || 9e12))[0];
  const minusc = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const perguntas = !e.ims.length ? [] : [
    { p: `Quais ${minusc(e.h1)} a ${S.nome} tem hoje?`, r: `${X.cap(n.opcoes)}: ${X.listaFrases(e.ims, alugar)}. Veja as fotos e agende a visita pelo site ou pelo WhatsApp ${S.whatsappExibicao}.` },
    { p: e.pergunta, r: `Na ${S.nome}, ${e.ims.length > 1 ? 'são' : 'há'} ${n.opcoes} ${n.faixa} (consulta em ${X.dataBR(n.atualizado)}).${e.ims.length > 1 && precoDe(barato) ? ` A de menor valor é o imóvel cód. ${barato.codigo} (${X.tituloCurto(barato)}), por ${X.brl(precoDe(barato))}.` : ''}` },
    { p: 'Em quais bairros ficam esses imóveis?', r: `Em ${X.lista(n.bairros)}.` },
    alugar ? null : { p: 'Esses imóveis aceitam financiamento?', r: !fin.length ? `Os anúncios não informam. Consulte a ${S.nome} pelo WhatsApp ${S.whatsappExibicao}.`
      : fin.length === e.ims.length ? 'Sim. Todos os anúncios desta lista informam que aceitam financiamento bancário.'
        : `${fin.length} de ${e.ims.length} informam que aceitam financiamento bancário: ${X.lista(fin.map((im) => 'cód. ' + im.codigo))}. Para os demais, consulte a ${S.nome}.` },
    { p: 'Como agendar uma visita?', r: `Abra o imóvel e toque em "Agendar visita", ou fale com a ${S.nome} pelo WhatsApp ${S.whatsappExibicao} informando o código do imóvel.` },
  ].filter(Boolean);
  pagina({
    arquivo: `${e.href}.html`, canonical: url, ativo: 'imoveis', classe: 'pg-busca', robots: e.indexar ? 'index, follow' : 'noindex, follow',
    titulo: X.cabe(e.titulo), descricao: X.descBusca(e, n),
    trilhaLd: [[hubNome, hubLd], [e.h1]],
    jsonld: !e.ims.length ? null : [{ '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url + '#lista', name: e.h1, url, dateModified: n.atualizado, inLanguage: 'pt-BR', about: e.palavra,
      mainEntity: { '@type': 'ItemList', numberOfItems: e.ims.length, itemListElement: e.ims.map((im, k) => ({ '@type': 'ListItem', position: k + 1, url: im.urlOriginal, name: X.tituloCurto(im), description: X.cap(X.frase(im, alugar)) })) } }, X.ldFaq(perguntas)],
    corpo: (r) => `${cabPagina(r, { titulo: esc(e.h1), sub: esc(e.ims.length ? `${X.cap(n.opcoes)} ${n.faixa}` : 'Sem imóveis com esse perfil no momento'), trilha: [[hubNome, hubRel(r)], [e.h1]] })}
<section class="secao"><div class="wrap busca">
  <div class="busca__intro">
    ${e.ims.length ? `<p class="busca__resposta">${esc(`${e.h1} na ${S.nome} (CRECI ${S.creci}): ${X.listaFrases(e.ims, alugar, 5)}${e.ims.length > 5 ? ' na lista abaixo' : ''}.`)}</p>` : `<p>No momento não temos imóveis com esse perfil. Fale com a ${esc(S.nome)} pelo WhatsApp e avisamos quando entrar uma opção. Enquanto isso, veja outros imóveis disponíveis.</p>`}
    ${e.texto ? `<p>${esc(e.texto)}</p>` : ''}
    <p class="atualizado">Lista atualizada em <time datetime="${n.atualizado}">${X.dataBR(n.atualizado)}</time>. <a href="${r}imoveis.html">Ver todos os imóveis com filtros</a></p>
  </div>
  <h2 class="sr">${e.ims.length ? 'Imóveis desta busca' : 'Outros imóveis disponíveis'}</h2>
  <div class="grade-imoveis">${(e.ims.length ? e.ims : DISP.slice(0, 3)).map((im) => C.card(im, { root: r })).join('')}</div>
  ${e.ims.length ? `<h2>Resumo dos imóveis</h2>
  <div class="tab-rolagem" tabindex="0" role="region" aria-label="Resumo dos imóveis"><table class="tab-busca"><thead><tr><th scope="col">Imóvel</th><th scope="col">Local</th><th scope="col">Quartos</th><th scope="col">Área</th><th scope="col">${alugar ? 'Aluguel' : 'Preço'}</th></tr></thead><tbody>
  ${e.ims.map((im) => `<tr><th scope="row"><a href="${r}${im.href}">${esc(X.nome(im))}, cód. ${esc(im.codigo)}</a></th><td>${esc(im.bairro ? `${im.bairro}, ${im.cidade}` : im.cidade)}</td><td>${im.quartos || 'Não se aplica'}</td><td>${im.areaPrincipal ? X.m2(im.areaPrincipal) : 'Não informada'}</td><td>${precoDe(im) ? X.brl(precoDe(im)) : 'Sob consulta'}</td></tr>`).join('\n  ')}
  </tbody></table></div>
  <h2>Perguntas frequentes</h2>
  ${faqHtml(perguntas)}` : ''}
  <h2>Outras buscas</h2>
  ${linksBuscas(r, BUSCAS.filter((o) => o !== e && o.indexar).slice(0, 10))}
  <div class="cta-linha"><p>Não achou o que procura?</p><a class="btn btn--wa" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Fale com um corretor</a></div>
</div></section>`,
  });
});
Object.keys(HUBS).forEach((gp) => {
  const doGrupo = BUSCAS.filter((e) => e.grupo === gp && e.indexar);
  if (!doGrupo.length) return;
  const [nomeHub, h1] = HUBS[gp];
  pagina({
    arquivo: `${gp}/index.html`, canonical: `${DOMINIO}/${gp}/`, ativo: 'imoveis', titulo: `${h1} | ${S.nome}`, trilhaLd: [[nomeHub]],
    descricao: `${nomeHub} em Belo Horizonte, Contagem e região: escolha a cidade, o bairro, o tipo ou a faixa de preço e veja as opções da ${S.nome}.`,
    corpo: (r) => `${cabPagina(r, { titulo: esc(h1), sub: 'Belo Horizonte, Contagem e região metropolitana', trilha: [[nomeHub]] })}
<section class="secao"><div class="wrap busca">
  ${EIXOS.map(([k, t]) => { const l = doGrupo.filter((e) => e.eixo === k); return l.length ? `<h2>${t}</h2>${linksBuscas(r, l)}` : ''; }).join('\n  ')}
  <p class="atualizado"><a href="${r}imoveis.html">Ver todos os ${IMS.length} imóveis com filtros</a></p>
</div></section>`,
  });
});

const PUBLICADOS = new Set(BUSCAS.filter((e) => e.indexar).map((e) => e.href).concat(GUIA.map((g) => `guia/${g.slug}`)));
const linkValido = (h) => !/^(venda|aluguel|guia)\//.test(h) || PUBLICADOS.has(h.replace(/\.html.*$/, ''));
const modGuia = (g) => g.atualizadoEm || g.publicadoEm;
GUIA.forEach((g) => {
  const url = `${DOMINIO}/guia/${g.slug}`;
  const desc = g.descricao || (g.resposta[0].length > 158 ? g.resposta[0].slice(0, 155).replace(/\s+\S*$/, '') + '…' : g.resposta[0]);
  const tag = g.lista && g.lista.ordenada ? 'ol' : 'ul';
  pagina({
    arquivo: `guia/${g.slug}.html`, canonical: url, ativo: 'inst', classe: 'pg-guia', titulo: X.cabe(g.titulo), descricao: desc,
    trilhaLd: [['Guia do comprador', `${DOMINIO}/guia/`], [g.pergunta]],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', '@id': url + '#artigo', headline: g.pergunta, description: desc, url, mainEntityOfPage: url, inLanguage: 'pt-BR', datePublished: g.publicadoEm, dateModified: modGuia(g),
      author: { '@id': X.ID_AG }, publisher: { '@id': X.ID_AG }, image: `${DOMINIO}/assets/img/og-dga.png`, about: g.palavra }, X.ldFaq([{ p: g.pergunta, r: g.resposta.join(' ') }])],
    corpo: (r) => `${cabPagina(r, { titulo: esc(g.pergunta), trilha: [['Guia do comprador', `${r}guia/`], [g.pergunta]] })}
<section class="secao"><div class="wrap estreito"><article class="guia">
  <p class="guia__resposta">${esc(g.resposta[0])}</p>
  ${g.lista ? `<h2>${esc(g.lista.titulo)}</h2><${tag} class="guia__lista">${g.lista.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</${tag}>` : ''}
  ${g.resposta.slice(1).map((t) => `<p>${esc(t)}</p>`).join('\n  ')}
  ${g.fontes.length ? `<p class="guia__fontes">Fontes: ${g.fontes.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>`).join(', ')}.</p>` : ''}
  <p class="atualizado">Atualizado em <time datetime="${modGuia(g)}">${X.dataBR(modGuia(g))}</time> pela ${esc(S.nome)}, CRECI ${esc(S.creci)}. Conteúdo informativo: confirme as regras na fonte oficial antes de decidir.</p>
  <div class="guia__acoes">${g.links.filter(([, h]) => linkValido(h)).map(([t, h]) => `<a class="btn btn--sec" href="${esc(lk(r, h))}">${esc(t)}</a>`).join('')}<a class="btn btn--wa" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Falar com um corretor</a></div>
</article>
<h2 class="guia-outras">Outras dúvidas de quem está comprando</h2>
<ul class="guia-lista">${GUIA_NOVAS.filter((o) => o !== g).slice(0, 6).map((o) => `<li><a href="${r}guia/${o.slug}">${esc(o.pergunta)}</a></li>`).join('')}</ul>
</div></section>`,
  });
});
if (GUIA.length) pagina({
  arquivo: 'guia/index.html', canonical: `${DOMINIO}/guia/`, ativo: 'inst', classe: 'pg-guia', trilhaLd: [['Guia do comprador']],
  titulo: `Guia do comprador de imóveis em BH e Contagem | ${S.nome}`,
  descricao: 'Respostas diretas para quem vai comprar imóvel em Belo Horizonte, Contagem e região: entrada, FGTS, parcela, ITBI, documentos e visita.',
  jsonld: [X.ldFaq(GUIA.map((g) => ({ p: g.pergunta, r: g.resposta[0] })))],
  corpo: (r) => `${cabPagina(r, { titulo: 'Guia do comprador', sub: 'Respostas diretas para quem vai comprar imóvel em Belo Horizonte, Contagem e região', trilha: [['Guia do comprador']] })}
<section class="secao"><div class="wrap estreito">
  <div class="faq faq--guia">${GUIA.map((g) => `<div class="faq__item"><h2><a href="${r}guia/${g.slug}">${esc(g.pergunta)}</a></h2><p>${esc(g.resposta[0])}</p><a class="link-seta" href="${r}guia/${g.slug}" aria-label="Ler a resposta completa: ${esc(g.pergunta)}">Resposta completa${icon('chev-right', 'i--s')}</a></div>`).join('\n  ')}</div>
  <div class="cta-linha"><p>Tem outra dúvida?</p><a class="btn btn--wa" href="${waLink('Olá! Vim pelo site da DGA Imóveis.')}" target="_blank" rel="noopener">${icon('whatsapp')}Pergunte a um corretor</a></div>
</div></section>`,
});

/* ---------- SEO e servidor ---------- */
const ultimaMudanca = IMS.map(X.atualizado).concat(BUSCAS.map((e) => e.publicadoEm), GUIA.map(modGuia)).filter(Boolean).sort().pop();
const SM = [[`${DOMINIO}/`, ultimaMudanca], [`${DOMINIO}/imoveis.html`, IMS.map(X.atualizado).sort().pop()]]
  .concat(['quem-somos.html', 'servicos.html', 'equipe.html', 'trabalhe-conosco.html', 'dicionario.html', 'links-uteis.html', 'contato.html', 'anuncie.html', 'financiamento.html', 'privacidade.html'].map((u) => [`${DOMINIO}/${u}`]))
  .concat(IMS.map((im) => [im.urlOriginal, X.atualizado(im), im.fotos.slice(0, 30).map((f) => (/^https?:/.test(f) ? f : DOMINIO + '/' + f))]))
  .concat(Object.keys(HUBS).filter((gp) => BUSCAS.some((e) => e.grupo === gp && e.indexar)).map((gp) => [`${DOMINIO}/${gp}/`, BUSCAS.filter((e) => e.grupo === gp).map((e) => e.publicadoEm).sort().pop()]))
  .concat(BUSCAS.filter((e) => e.indexar).map((e) => [`${DOMINIO}/${e.href}`, e.n.atualizado]))
  .concat(GUIA.length ? [[`${DOMINIO}/guia/`, GUIA.map(modGuia).sort().pop()]] : [], GUIA.map((g) => [`${DOMINIO}/guia/${g.slug}`, modGuia(g)]));
fs.writeFileSync(path.join(SAIDA, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${SM.map(([u, d, fotos]) => `  <url><loc>${esc(u)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}${(fotos || []).map((f) => `<image:image><image:loc>${esc(f)}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`);
// Buscadores e assistentes de IA liberados por nome (OAI-SearchBot é o que leva o site às respostas do ChatGPT)
const ROBOS_IA = ['Googlebot', 'Google-Extended', 'bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Applebot', 'Applebot-Extended', 'DuckDuckBot'];
const REGRAS = 'Allow: /\nDisallow: /lead.php\nDisallow: /cadastro.txt'; // favoritos fica fora do Google pelo noindex da própria página
fs.writeFileSync(path.join(SAIDA, 'robots.txt'), `User-agent: *\n${REGRAS}\n\n${ROBOS_IA.map((b) => `User-agent: ${b}`).join('\n')}\n${REGRAS}\n\nSitemap: ${DOMINIO}/sitemap.xml\n`);
// Situação do cadastro diário (tarefa "Cadastro Site DGA Imóveis"), para a conferência automática: sem fonte nem dados do dono
{
  const reg = fs.existsSync(path.join(RAIZ, 'data/importados.json')) ? JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/importados.json'), 'utf8')) : { dias: {} };
  const dias = Object.keys(reg.dias || {}).sort().reverse().slice(0, 7);
  const linha = (d) => {
    const x = reg.dias[d] || {};
    const im = x.novo && IMS.find((i) => i.codigo === x.novo.codigo);
    const novo = im ? `novo cód. ${im.codigo} (${im.fotos.length} fotos): ${im.urlOriginal}` : x.novo ? `novo cód. ${x.novo.codigo} (fora do site)` : 'nenhum imóvel novo';
    const at = x.atualizado && x.atualizado.codigo ? `atualização cód. ${x.atualizado.codigo}: ${(x.atualizado.mudancas || []).join(', ')}` : 'atualização: nenhuma';
    return `${d} | ${novo} | ${at}${(x.correcoes || []).length ? ' | correções: ' + x.correcoes.join('; ') : ''}`;
  };
  fs.writeFileSync(path.join(SAIDA, 'cadastro.txt'), `DGA Imóveis: cadastro diário de imóveis (últimos 7 dias)\n${dias.length ? dias.map(linha).join('\n') : 'ainda sem cadastros'}\n`);
}
// Resumo do site em texto simples para assistentes de IA (o Google não usa este arquivo; custa nada manter)
fs.writeFileSync(path.join(SAIDA, 'llms.txt'), `# ${S.nome}\n\n> ${SEO.descricaoMarca} CRECI ${S.creci}. Telefone e WhatsApp: ${S.whatsappExibicao}. Endereço: ${endereco}.\n\n## Imóveis à venda por cidade (atualizado em ${X.dataBR(ultimaMudanca)})\n\n${POR_CIDADE.map((g) => `- ${g.nome}: a ${S.nome} tem ${X.pl(g.ims.length, 'imóvel', 'imóveis')} à venda: ${X.listaFrases(g.ims)}. Lista: ${DOMINIO}/${g.href.replace(/\.html$/, g.href === 'imoveis.html' ? '.html' : '')}`).join('\n')}\n\n## Imóveis disponíveis (atualizado em ${X.dataBR(ultimaMudanca)})\n\n${DISP.map((im) => `- [${X.tituloCurto(im)}](${im.urlOriginal}): ${X.resumo(im)}`).join('\n')}\n\n## Buscas por cidade, bairro, tipo e preço\n\n${BUSCAS.filter((e) => e.indexar).map((e) => `- [${e.h1}](${DOMINIO}/${e.href}): ${e.n.opcoes} ${e.n.faixa}`).join('\n')}\n\n## Guia do comprador\n\n${GUIA.map((g) => `- [${g.pergunta}](${DOMINIO}/guia/${g.slug}): ${g.resposta[0]}`).join('\n')}\n\n## Outras páginas\n\n- [Todos os imóveis](${DOMINIO}/imoveis.html)\n- [Simulador de financiamento](${DOMINIO}/financiamento.html)\n- [Dicionário imobiliário](${DOMINIO}/dicionario.html)\n- [Contato](${DOMINIO}/contato.html)\n${S.perfis ? `\n## Perfis oficiais\n\n${[['google', 'Google Maps (Perfil da Empresa no Google)'], ['googleBusca', 'Google (painel da empresa na busca)'], ['instagram', 'Instagram'], ['facebook', 'Facebook']].filter(([k]) => S.perfis[k]).map(([k, n]) => `- ${n}: ${S.perfis[k]}`).join('\n')}\n` : ''}`);
// IndexNow: avisa o Bing (base do Copilot e de outros assistentes) quando uma página entra ou muda
{
  const chave = fs.readFileSync(path.join(RAIZ, 'src/chave-indexnow.txt'), 'utf8').trim();
  fs.writeFileSync(path.join(SAIDA, `${chave}.txt`), chave);
  fs.writeFileSync(path.join(SAIDA, 'seo-ping.php'), fs.readFileSync(path.join(RAIZ, 'src/seo-ping.php'), 'utf8').replace('__CHAVE__', chave).replace('__HOST__', DOMINIO.replace(/^https?:\/\//, '')));
}
fs.writeFileSync(path.join(SAIDA, '.htaccess'), `# DGA Imóveis — Apache / LiteSpeed (Hostinger)
Options -MultiViews -Indexes
AddDefaultCharset UTF-8
RewriteEngine On
ErrorDocument 404 /404.html

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
</IfModule>

# Outros endereços da marca (dgaimoveis.com.br e www) -> endereço oficial, na mesma página
RewriteCond %{HTTP_HOST} ^(www\\.)?dgaimoveis\\.com\\.br\\.?$ [NC,OR]
RewriteCond %{HTTP_HOST} ^www\\.dgaimoveis\\.com\\.?$ [NC]
RewriteRule ^ https://dgaimoveis.com%{REQUEST_URI} [R=301,L,NE]

# Endereços do site antigo -> novas páginas (mantém o posicionamento no Google)
Redirect 301 /imoveis.php /imoveis.html
Redirect 301 /quem-somos.php /quem-somos.html
Redirect 301 /servicos.php /servicos.html
Redirect 301 /equipe.php /equipe.html
Redirect 301 /equipe/dga-imveis-bh /equipe.html
Redirect 301 /trabalhe.php /trabalhe-conosco.html
Redirect 301 /dicionario.php /dicionario.html
Redirect 301 /links-uteis.php /links-uteis.html
Redirect 301 /noticia.php /noticias.html
Redirect 301 /contato.php /contato.html
Redirect 301 /financiamento.php /financiamento.html
Redirect 301 /privacy.php /privacidade.html
Redirect 301 /client-area/login /favoritos.html
Redirect 301 /client-area/register /favoritos.html

# Fotos dos imóveis: ficam fora da pasta publicada (fotos-dga/) e são entregues pelo foto.php
RewriteCond %{REQUEST_FILENAME} !-f
RewriteRule ^admin/imovel/(mini|original)/([A-Za-z0-9._-]+\\.(jpe?g|png|webp))$ foto.php?d=$1&f=$2 [L,QSA,NC]

# Endereço oficial sem .html (imóveis, buscas e guia): quem chega pelo .html é levado para ele
RewriteCond %{THE_REQUEST} \\s/+((?:[0-9]+/imoveis|venda|aluguel|guia)/[^\\s?]+)\\.html[\\s?] [NC]
RewriteCond %{REQUEST_URI} !/index\\.html$
RewriteRule ^ /%1 [R=301,L]

# Arquivos internos: não abrem pelo navegador
<FilesMatch "^(((seguranca|leads|autorizacoes)-relatorio|autorizacao-comum|garimpo-analise|porteiro-robos)\\.php|garimpo-(favorito|leitor)\\.js|garimpo-extensao\\.zip)$">
  Require all denied
</FilesMatch>

# Porteiro: toda página passa pelo porteiro.php, que bloqueia o IP que abrir o site em 3 navegadores
# diferentes em até 10 segundos: 7 dias, ou para sempre se for datacenter ou reincidente (robôs de busca, de IA e prévias não contam)
# - página inicial e índices das pastas (venda/, aluguel/, guia/)
RewriteRule ^((?:[A-Za-z0-9_-]+/)*)$ porteiro.php?p=$1index.html [L]
# - páginas .html que existem (menos a página de erro, que o próprio servidor usa)
RewriteCond %{REQUEST_FILENAME} -f
RewriteCond %{REQUEST_URI} !^/404\\.html$
RewriteRule ^(.+\\.html)$ porteiro.php?p=$1 [L]
# - páginas sem a extensão .html (imóveis, buscas e guia; mesmo endereço do site antigo)
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME}.html -f
RewriteRule ^(.+)$ porteiro.php?p=$1.html [L]

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css application/javascript image/svg+xml
</IfModule>
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType text/html "access plus 0 seconds"
  ExpiresByType application/xml "access plus 0 seconds"
  ExpiresByType text/xml "access plus 0 seconds"
  ExpiresByType text/plain "access plus 0 seconds"
  ExpiresByType text/css "access plus 1 month"
  ExpiresByType application/javascript "access plus 1 month"
  ExpiresByType image/svg+xml "access plus 6 months"
  ExpiresByType image/png "access plus 6 months"
  ExpiresByType image/webp "access plus 6 months"
  ExpiresByType image/jpeg "access plus 6 months"
</IfModule>
`);

// Instalador manual (instalar-XXXX.php): só é gerado enquanto o domínio não estiver definido em data/site.json.
// Com o domínio definido, as fotos vêm pelo importador automático (importar-fotos.php + agendador da Hostinger).
if (!S.dominio) {
  // só as fotos do site antigo (as de anúncios importados têm fotosOrigem e vêm pelo importador)
  const nomes = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/imoveis.json'), 'utf8')).filter((i) => !i.fotosOrigem).flatMap((i) => i.fotos);
  const php = fs.readFileSync(path.join(RAIZ, 'src/instalar.php'), 'utf8')
    .replace('__ORIGEM__', S.dominioAntigo)
    .replace('__MARCADOR__', MARCADOR)
    .replace('__FOTOS__', '[\n  ' + nomes.map((n) => `'${n.replace(/'/g, '')}'`).join(',\n  ') + '\n]');
  // nome com código aleatório: só quem tem o pacote sabe o endereço do instalador
  const arqChave = path.join(RAIZ, 'src/chave-instalador.txt');
  if (!fs.existsSync(arqChave)) fs.writeFileSync(arqChave, require('crypto').randomBytes(3).toString('hex'));
  const nome = `instalar-${fs.readFileSync(arqChave, 'utf8').trim()}.php`;
  fs.writeFileSync(path.join(SAIDA, nome), php);
  console.log(`Instalador: ${nome}`);
}

// Importador automático de fotos (roda pelo agendador da Hostinger): traz e trata as fotos
// do site antigo e as dos anúncios cadastrados a partir de um link (campo fotosOrigem).
{
  const PASTAS_ANTIGAS = ['/admin/imovel/mini/', '/admin/imovel/', '/admin/imovel/big/', '/admin/imovel/grande/', '/admin/imovel/original/'];
  const antigo = S.dominioAntigo.replace(/\/$/, '');
  const lista = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/imoveis.json'), 'utf8')).flatMap((im) => im.fotos.map((nome, k) =>
    im.fotosOrigem
      ? { arquivo: nome, origens: [im.fotosOrigem[k]] }
      : { arquivo: nome, siteAntigo: true, origens: PASTAS_ANTIGAS.map((p) => antigo + p + encodeURIComponent(nome)) }));
  if (lista.some((f) => !f.origens[0])) throw new Error('fotosOrigem com menos endereços do que fotos');
  const php = fs.readFileSync(path.join(RAIZ, 'src/importar-fotos.php'), 'utf8').replace('__LISTA__', JSON.stringify(lista, null, 1));
  fs.writeFileSync(path.join(SAIDA, 'importar-fotos.php'), php);
  fs.copyFileSync(path.join(RAIZ, 'src/foto.php'), path.join(SAIDA, 'foto.php'));
  // porteiro (bloqueio de robôs e invasões) e o relatório dele, lido pelo agendador da Hostinger
  const SEG = Object.assign({ modo: 'observar', proxies: [] }, S.seguranca || {});
  const proxies = '[' + SEG.proxies.map((x) => `'${String(x).replace(/[^0-9a-fA-F.:/]/g, '')}'`).join(', ') + ']';
  fs.writeFileSync(path.join(SAIDA, 'porteiro.php'), fs.readFileSync(path.join(RAIZ, 'src/porteiro.php'), 'utf8').replace("'__MODO__'", `'${SEG.modo === 'bloquear' ? 'bloquear' : 'observar'}'`).replace('__PROXIES__', proxies));
  fs.copyFileSync(path.join(RAIZ, 'src/leads-relatorio.php'), path.join(SAIDA, 'leads-relatorio.php'));
  fs.copyFileSync(path.join(RAIZ, 'src/porteiro-robos.php'), path.join(SAIDA, 'porteiro-robos.php'));
  fs.writeFileSync(path.join(SAIDA, 'seguranca-relatorio.php'), fs.readFileSync(path.join(RAIZ, 'src/seguranca-relatorio.php'), 'utf8').replace('__MODO__', SEG.modo === 'bloquear' ? 'bloquear' : 'observar'));
  fs.writeFileSync(path.join(SAIDA, 'lead.php'), fs.readFileSync(path.join(RAIZ, 'src/lead.php'), 'utf8').replace('__EMAIL_LEADS__', (S.emailLeads || '').replace(/'/g, '')));
  // autorização de cadastro no site com assinatura (páginas privadas, fora do menu e do Google; pedido do cliente em 22/11/2026)
  const HASH_PAINEL = fs.readFileSync(path.join(RAIZ, 'src/autorizacao-painel.hash'), 'utf8').trim();
  if (!/^\$2y\$\d\d\$[./A-Za-z0-9]{53}$/.test(HASH_PAINEL)) throw new Error('src/autorizacao-painel.hash inválido');
  fs.writeFileSync(path.join(SAIDA, 'autorizacao-comum.php'), fs.readFileSync(path.join(RAIZ, 'src/autorizacao-comum.php'), 'utf8').replace('__HASH_PAINEL__', HASH_PAINEL));
  for (const f of ['autorizacao.php', 'autorizacao-painel.php', 'autorizacoes-relatorio.php']) fs.copyFileSync(path.join(RAIZ, 'src', f), path.join(SAIDA, f));
  // garimpo de anúncios da OLX (página privada para administradores e parceiros; pedido do cliente em 23/11/2026)
  for (const f of ['garimpo.php', 'garimpo-analise.php', 'garimpo-favorito.js', 'garimpo-leitor.js']) fs.copyFileSync(path.join(RAIZ, 'src', f), path.join(SAIDA, f));
  // extensão do Chrome para a análise automática pelo endereço (25/11/2026): ZIP baixado só pelo administrador, em garimpo.php?extensao=1
  const ext = path.join(RAIZ, 'src/garimpo-extensao'), lerExt = (f) => fs.readFileSync(path.join(ext, f));
  fs.writeFileSync(path.join(SAIDA, 'garimpo-extensao.zip'), zipSimples([
    ['manifest.json', lerExt('manifest.json')], ['fundo.js', lerExt('fundo.js')], ['ponte.js', lerExt('ponte.js')],
    ['olx.js', Buffer.concat([fs.readFileSync(path.join(RAIZ, 'src/garimpo-leitor.js')), lerExt('olx-cola.js')])], ['LEIA-ME.txt', lerExt('LEIA-ME.txt')],
  ].map(([n, b]) => ['dga-garimpo-extensao/' + n, b])));
  console.log(`Importador de fotos: ${lista.length} fotos na lista`);
}

// Netlify / Cloudflare Pages: mesmos redirecionamentos do .htaccess
fs.writeFileSync(path.join(SAIDA, '_redirects'), [
  ['/imoveis.php', '/imoveis.html'], ['/quem-somos.php', '/quem-somos.html'], ['/servicos.php', '/servicos.html'], ['/equipe.php', '/equipe.html'],
  ['/equipe/dga-imveis-bh', '/equipe.html'], ['/trabalhe.php', '/trabalhe-conosco.html'], ['/dicionario.php', '/dicionario.html'], ['/links-uteis.php', '/links-uteis.html'],
  ['/noticia.php', '/noticias.html'], ['/contato.php', '/contato.html'], ['/financiamento.php', '/financiamento.html'], ['/privacy.php', '/privacidade.html'],
  ['/client-area/*', '/favoritos.html'],
].map(([a, b]) => `${a}  ${b}  301`).join('\n') + '\n');

console.log(`Site gerado em ${path.relative(process.cwd(), SAIDA) || 'site'}/ — ${IMS.length} imóveis, ${DIC.length} termos no dicionário.`);
