#!/usr/bin/env node
'use strict';
/*
 * DGA Imóveis — lista diária de SEO/GEO (sem modelo de IA).
 *
 * Todo dia monta uma lista curta de palavras-chave NOVAS, cada uma com título e descrição prontos,
 * para BH, Contagem e Grande BH. Combina o banco fixo (data/seo-banco.json: cidades, bairros, tipos,
 * características, faixas de preço e temas das personas) com o estoque do dia (data/imoveis.json).
 * Nada se repete: as palavras já usadas ficam em data/seo-ideias.json, e as que já têm página ou
 * resposta no site (data/seo.json) ficam de fora.
 *
 * Saída (no repositório, a "parte de trás" do site; nada disso é publicado):
 *   seo/ULTIMO.md                — a lista de hoje
 *   seo/diario/AAAA-MM-DD.md     — a lista de cada dia
 *   seo/palavras-chave.csv       — todas as listas, para abrir no Excel ou no Google Planilhas
 *
 * Uso:  node ferramentas/seo_ideias.js [--data=AAAA-MM-DD] [--simular] [--forcar]
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const arq = (f) => path.join(RAIZ, f);
const ler = (f, padrao) => (fs.existsSync(arq(f)) ? JSON.parse(fs.readFileSync(arq(f), 'utf8')) : padrao);
const args = process.argv.slice(2);
const opcao = (n) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : null; };
const SIMULAR = args.includes('--simular');
const FORCAR = args.includes('--forcar');
const hoje = opcao('data') || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(hoje)) { console.error('Data inválida: ' + hoje); process.exit(2); }

const S = ler('data/site.json');
const SEO = ler('data/seo.json');
const IMS = ler('data/imoveis.json');
const B = ler('data/seo-banco.json');
const DOMINIO = (S.dominio || '').replace(/\/$/, '');
const X = require('../src/seo.js')({ S, SEO, DOMINIO });
const USADAS = ler('data/seo-ideias.json', { nota: 'Palavras-chave já entregues pela lista diária (ferramentas/seo_ideias.js). Apagar uma linha faz a palavra poder voltar.', usadas: {} });

const chave = (t) => X.semAcento(t).replace(/belo horizonte/g, 'bh').replace(/[^a-z0-9$ ]+/g, ' ').replace(/\s+/g, ' ').trim();
// "imóveis no Álvaro Camargos BH" e "imóveis no Álvaro Camargos" contam como a mesma busca
const nucleo = (k) => k.replace(/(?<! em| na| no) (bh|contagem)$/, '');
const slug = (t) => X.semAcento(t).replace(/r\$ ?/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const corta = (t, n = 155) => (t.length > n ? t.slice(0, n - 1).replace(/[\s,;:]+\S*$/, '') + '…' : t);
const junta = (...p) => p.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const primeiro = (ops, n) => ops.map((o) => o.replace(/\s+/g, ' ').trim()).find((o) => o.length <= n);
// título no tamanho que o Google mostra (até 66 caracteres): tira a marca antes de cortar o assunto; se não couber, a ideia é descartada
const tituloDe = (corpo) => primeiro([`${corpo} | ${S.nome}`, `${corpo} | DGA`, corpo], 66);
// descrição até 155 caracteres, da versão mais completa para a mais curta
const descDe = (ops) => primeiro(ops, 155) || corta(ops[ops.length - 1].replace(/\s+/g, ' ').trim());
const mil = (v) => (v >= 1000000 ? `R$ ${String(v / 1000000).replace('.', ',')} ${v === 1000000 ? 'milhão' : 'milhões'}` : `R$ ${Math.round(v / 1000)} mil`);
const curta = (c) => (c === 'Belo Horizonte' ? 'BH' : c);

// sorteio que muda a cada dia, mas é sempre o mesmo para a mesma data (a lista pode ser refeita igual)
let semente = [...hoje].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
const sorte = () => { semente = (semente + 0x6d2b79f5) >>> 0; let t = semente; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// o que já existe no site ou já foi entregue não volta
const bloqueadas = new Set();
SEO.paginas.concat(SEO.guia).forEach((e) => [e.palavra].concat(e.variantes || []).forEach((p) => bloqueadas.add(nucleo(chave(p)))));
Object.entries(USADAS.usadas).forEach(([k, d]) => { if (!(FORCAR && d === hoje)) bloqueadas.add(nucleo(k)); });

const TIPO = B.tipos;
const filtroTipo = (k) => Object.assign({}, TIPO[k].tipos ? { tipos: TIPO[k].tipos } : {}, TIPO[k].termo ? { termo: TIPO[k].termo } : {});
const filtroAtrib = (a) => Object.assign({}, a.termo ? { termo: a.termo } : {}, a.suite ? { suite: true } : {}, a.financiamento ? { financiamento: true } : {}, a.vagasMin ? { vagasMin: a.vagasMin } : {});
// "termo" do tipo e da característica precisam valer os dois
const combina = (f, g) => { const o = Object.assign({}, f, g); if (f.termo && g.termo) o.termo = `(?=[\\s\\S]*(?:${f.termo}))(?=[\\s\\S]*(?:${g.termo}))`; return o; };
const doFiltro = (f) => IMS.filter((im) => X.casa(f, im));
const codigos = (ims) => ims.map((im) => String(im.codigo));
const transTxt = (t) => (t === 'locacao' ? 'para alugar' : 'à venda');
const urlImovel = (im) => `${DOMINIO}/${String(im.codigo).replace(/^0+(?=\d)/, '')}/imoveis/${im.slug}`;
const precoDe = (im, t) => (t === 'locacao' ? im.precoLocacao : im.precoVenda);
const teto = (v) => Math.ceil(v / 50000) * 50000;
const fim = ['Veja fotos e agende a visita pelo WhatsApp.', 'Veja fotos e agende a visita.', ''];

// páginas de busca que já existem (no ar ou na fila): uma ideia com os mesmos imóveis só reforça a página existente
const conjunto = (ims) => codigos(ims).sort().join(',');
const paginasPorConjunto = {};
SEO.paginas.forEach((e) => { const ims = doFiltro(e.filtro); if (ims.length) { const k = ((e.filtro && e.filtro.transacao) || 'venda') + ':' + conjunto(ims); if (!paginasPorConjunto[k] || e.publicadoEm) paginasPorConjunto[k] = e; } });

function texto(filtro, ims) {
  const n = X.numeros({ filtro }, ims);
  return `${n.opcoes} na ${S.nome}, ${n.faixa}`;
}
function uso(ideia) {
  const n = ideia.ims.length;
  if (ideia.categoria === 'tema') return 'Nova resposta para o guia do comprador: conferir os dados em fonte oficial antes de publicar.';
  if (ideia.categoria === 'estoque') return `Anúncio Cód. ${ideia.ims[0].codigo}: usar no texto do anúncio, nas legendas das fotos, nos portais e em post no Perfil da Empresa no Google.`;
  if (n >= 2) {
    const e = paginasPorConjunto[(ideia.transacao || 'venda') + ':' + conjunto(ideia.ims)];
    if (e) return `Mesmos imóveis da página ${DOMINIO}/${e.grupo}/${e.slug}${e.publicadoEm ? '' : ' (na fila de publicação)'}: usar como variante dessa página, sem criar outra.`;
    return `Pode virar página de busca (${DOMINIO}/${ideia.transacao === 'locacao' ? 'aluguel' : 'venda'}/${slug(ideia.palavra)}): já há ${n} imóveis.`;
  }
  if (n === 1) return `Usar como variante no anúncio Cód. ${ideia.ims[0].codigo} e em post no Perfil da Empresa no Google.`;
  return 'Captação: nenhum imóvel com este perfil no estoque. Vale captar e usar esta palavra no anúncio quando ele entrar.';
}

/* ---------- 1. imóveis do estoque: buscas longas que levam direto a um imóvel ---------- */
function deEstoque() {
  const out = [];
  IMS.forEach((im) => {
    const t = im.transacoes.includes('venda') ? 'venda' : 'locacao', tr = transTxt(t), p = precoDe(im, t);
    const base = X.nome(im), sub = im.subtipo || '';
    const nomes = /privativa/i.test(base) ? [{ k: 'área privativa', t: 'Área privativa' }, { k: 'apartamento', t: 'Apartamento' }] : [{ k: base.toLowerCase(), t: base }];
    if (/garden/i.test(sub)) nomes.splice(1, 0, { k: 'apartamento garden', t: 'Apartamento garden' });
    if (/geminada/i.test(sub)) nomes.push({ k: 'casa geminada', t: 'Casa geminada' });
    if (/condom/i.test(sub)) nomes.push({ k: `${base.toLowerCase()} em condomínio`, t: `${base} em condomínio` });
    const q = im.quartos ? `${im.quartos} quartos` : '';
    const cid = curta(im.cidade);
    const lugares = [];
    if (im.bairro) lugares.push({ id: 'bairro', k: `${X.prep(im.bairro)} ${im.bairro} ${cid}`, t: `${X.prep(im.bairro)} ${im.bairro}, ${cid}` });
    if (im.regiao && im.cidade === 'Belo Horizonte' && im.regiao !== im.bairro) {
      const r = (B.regioes && B.regioes[im.regiao]) || `na região ${im.regiao}`;
      lugares.push({ id: 'regiao', k: `${r} BH`, t: `${r}, BH` });
    }
    lugares.push({ id: 'cidade', k: `em ${cid}`, t: `em ${cid}` });
    const atribs = B.atributos.filter((a) => X.casa(Object.assign({ transacao: t }, filtroAtrib(a)), im));
    const faixa = p ? `até ${mil(teto(p))}` : '';
    const combos = [];
    nomes.forEach((n, i) => lugares.forEach((l) => {
      combos.push({ n, l, meio: tr });
      if (i < 2) atribs.forEach((a) => { if (l.id !== 'regiao') combos.push({ n, l, a }); });
      if (faixa && i < 2 && l.id !== 'bairro') combos.push({ n, l, meio: faixa });
    }));
    const fatos = X.specs(im), curtos = fatos.filter((f) => !/banheiro/.test(f));
    combos.forEach(({ n, l, a, meio }) => {
      const palavra = junta(n.k, q, a && a.texto, meio, l.k);
      if (palavra.split(' ').length > 11) return;
      const titulo = tituloDe(junta(n.t, q && (a && /^com /.test(a.texto) ? `de ${q}` : `com ${q}`), a && a.texto, meio, l.t));
      if (!titulo) return;
      const nd = !a || a.id === 'financiamento' ? base : / com /.test(base) && /^com /.test(a.texto) ? `${base} e ${a.texto.slice(4)}` : `${base} ${a.texto}`;
      const ini = (sp) => `${nd} ${tr} ${X.onde(im, true)} por ${X.brl(p)}${t === 'locacao' ? ' por mês' : ''}: ${sp.join(', ')}.`;
      const fin = im.aceitaFinanciamento ? 'Aceita financiamento.' : '';
      const descricao = descDe([fatos, curtos].flatMap((sp) => [fin, ''].flatMap((f) => fim.map((e) => junta(ini(sp), f, `Cód. ${im.codigo}.`, e)))));
      out.push({ categoria: 'estoque', palavra, titulo, descricao, transacao: t, ims: [im], codigo: String(im.codigo), persona: (a && a.persona) || '', endereco: urlImovel(im),
        nota: 50 + (a ? 8 : 0) + (l.id === 'cidade' ? 0 : 6) });
    });
  });
  return out;
}

/* ---------- 2. bairros de BH e Contagem ---------- */
function deBairros() {
  const out = [];
  Object.entries(B.bairros).forEach(([cidade, lista]) => lista.forEach(([bairro, prep], idx) => {
    ['imovel', 'apartamento', 'casa'].forEach((k) => ['venda', 'locacao'].forEach((t) => [null, 2, 3].forEach((q) => {
      if (t === 'locacao' && q) return;
      const tp = TIPO[k], tr = transTxt(t), loc = `${prep} ${bairro}`, cid = curta(cidade);
      const palavra = junta(k === 'imovel' ? tp.p : tp.s, q && `${q} quartos`, tr, loc, cid);
      const titulo = tituloDe(junta(tp.P, q && `de ${q} quartos`, tr, `${loc}, ${cid}`));
      if (!titulo) return;
      const filtro = Object.assign({ transacao: t, bairro, cidades: [cidade] }, filtroTipo(k), q ? { quartos: q } : {});
      const ims = doFiltro(filtro);
      const descricao = ims.length
        ? descDe(fim.map((e) => `${junta(tp.P, q && `de ${q} quartos`, tr, `${loc}, ${cidade}`)}: ${texto(filtro, ims)}. ${e}`))
        : descDe([`Procura ${junta(k === 'imovel' ? 'imóvel' : tp.s, q && `de ${q} quartos`, tr, `${loc}, ${cidade}`)}? Conte pelo WhatsApp o que você precisa e a ${S.nome} busca opções no bairro e arredores. CRECI ${S.creci}.`,
          `Procura ${junta(k === 'imovel' ? 'imóvel' : tp.s, q && `de ${q} quartos`, tr, `${loc}, ${cid}`)}? Conte pelo WhatsApp o que você precisa e a ${S.nome} busca opções no bairro e arredores.`]);
      out.push({ categoria: 'bairro', palavra, titulo, descricao, transacao: t, ims, grupo: `${cidade}/${bairro}`, persona: cidade === 'Contagem' ? 'Rafael' : '',
        nota: (ims.length ? 40 + 5 * Math.min(ims.length, 3) : 0) + Math.max(0, 20 - idx) + (t === 'locacao' ? -8 : 0) + (k === 'imovel' ? 2 : 0) });
    })));
  }));
  return out;
}

/* ---------- 3. perfis das personas: tipo + característica + cidade ou faixa de preço ---------- */
function dePerfis() {
  const out = [];
  const locais = [{ k: 'em BH', t: 'em BH', d: 'em Belo Horizonte', cidades: ['Belo Horizonte'] }, { k: 'em Contagem', t: 'em Contagem', d: 'em Contagem', cidades: ['Contagem'] },
    { k: 'na Grande BH', t: 'na Grande BH', d: 'em BH, Contagem e região', cidades: null }];
  B.atributos.forEach((a) => a.tipos.forEach((k) => locais.forEach((l) => [null].concat(B.quartos, B.faixas).forEach((x) => {
    const tp = TIPO[k], q = typeof x === 'number' ? x : null, fx = x && typeof x === 'object' ? x : null;
    if (k === 'imovel' && q) return;
    if (fx && fx.persona && a.persona && fx.persona !== a.persona) return; // só combinações que fazem sentido para a mesma persona
    const persona = a.persona || (fx && fx.persona) || '';
    const aP = a.textoP || a.texto;
    const palavra = junta(tp.s, q && `${q} quartos`, a.texto, fx ? fx.texto : 'à venda', l.k);
    const titulo = tituloDe(junta(tp.P, q && `de ${q} quartos`, aP, fx ? fx.texto : 'à venda', l.t));
    if (!titulo) return;
    const filtro = combina(Object.assign({ transacao: 'venda' }, filtroTipo(k), l.cidades ? { cidades: l.cidades } : {}, q ? { quartos: q } : {}, fx ? { precoMax: fx.precoMax } : {}), filtroAtrib(a));
    const ims = doFiltro(filtro);
    const descricao = ims.length
      ? descDe(fim.map((e) => `${junta(tp.P, q && `de ${q} quartos`, aP, fx && fx.texto, 'à venda', l.d)}: ${texto(filtro, ims)}. ${e}`))
      : descDe([`Procura ${junta(tp.s, q && `de ${q} quartos`, a.texto, fx && fx.texto, l.d)}? Diga pelo WhatsApp o que é essencial para você e a ${S.nome} separa as opções. CRECI ${S.creci}.`,
        `Procura ${junta(tp.s, q && `de ${q} quartos`, a.texto, fx && fx.texto, l.d)}? Diga pelo WhatsApp o que é essencial e a ${S.nome} separa as opções.`]);
    out.push({ categoria: 'perfil', palavra, titulo, descricao, transacao: 'venda', ims, grupo: `${a.id}/${k}`, persona,
      nota: (ims.length ? 40 + 5 * Math.min(ims.length, 3) : 0) + (persona ? 10 : 0) + (l.cidades ? 6 : 0) + (fx ? 3 : 0) });
  }))));
  return out;
}

/* ---------- 4. cidades da Grande BH ---------- */
function deCidades() {
  const out = [];
  B.cidades.forEach((c) => Object.keys(TIPO).forEach((k) => ['venda', 'locacao'].forEach((t) => [null, 2, 3].forEach((q) => {
    if (t === 'locacao' && !['imovel', 'apartamento', 'casa'].includes(k)) return;
    if (q && !['apartamento', 'casa'].includes(k)) return;
    const tp = TIPO[k], tr = transTxt(t), cid = c.curto || c.nome;
    const palavra = junta(k === 'imovel' ? tp.p : tp.s, q && `${q} quartos`, tr, `em ${cid}`);
    const titulo = tituloDe(junta(tp.P, q && `de ${q} quartos`, tr, `em ${cid}`));
    if (!titulo) return;
    const filtro = Object.assign({ transacao: t, cidades: [c.nome] }, filtroTipo(k), q ? { quartos: q } : {});
    const ims = doFiltro(filtro);
    const descricao = ims.length
      ? descDe(fim.map((e) => `${junta(tp.P, q && `de ${q} quartos`, tr, `em ${c.nome} (MG)`)}: ${texto(filtro, ims)}. ${e}`))
      : descDe([`Procura ${junta(k === 'imovel' ? 'imóvel' : tp.s, q && `de ${q} quartos`, tr, `em ${c.nome}`)}? A ${S.nome} atende BH, Contagem e a Grande BH. Conte pelo WhatsApp o que você busca. CRECI ${S.creci}.`,
        `Procura ${junta(k === 'imovel' ? 'imóvel' : tp.s, q && `de ${q} quartos`, tr, `em ${c.nome}`)}? A ${S.nome} atende BH, Contagem e a Grande BH. Conte pelo WhatsApp o que você busca.`]);
    out.push({ categoria: 'cidade', palavra, titulo, descricao, transacao: t, ims, grupo: c.nome, persona: '',
      nota: (ims.length ? 40 + 5 * Math.min(ims.length, 3) : 0) + c.peso * 2 + (t === 'locacao' ? -6 : 0) + (q ? -2 : 0) });
  }))));
  return out;
}

/* ---------- 5. temas das personas para o guia ---------- */
const deTemas = () => B.temas.map((t, i) => ({ categoria: 'tema', palavra: t.palavra, titulo: tituloDe(t.titulo) || corta(t.titulo, 66), descricao: corta(t.descricao), transacao: 'venda', ims: [], persona: t.persona || '', grupo: 'tema', nota: 100 - i }));

/* ---------- escolha do dia ---------- */
const TODAS = { estoque: deEstoque(), bairro: deBairros(), perfil: dePerfis(), cidade: deCidades(), tema: deTemas() };
const vistas = new Set();
Object.values(TODAS).forEach((l) => l.forEach((i) => { i.k = chave(i.palavra); i.n = nucleo(i.k); }));
const cota = Object.assign({}, B.porDia);
const total = Object.values(cota).reduce((a, b) => a + b, 0);
const ideias = [];
const porCodigo = USADAS.porCodigo || {};

function escolhe(cat, n) {
  const usados = new Set();
  const cand = TODAS[cat].filter((i) => !bloqueadas.has(i.n) && !vistas.has(i.n))
    .map((i) => Object.assign(i, { pontos: i.nota + sorte() * 25 - (cat === 'estoque' ? 6 * (porCodigo[i.codigo] || 0) : 0) }))
    .sort((a, b) => b.pontos - a.pontos);
  const pegos = [];
  for (const i of cand) {
    if (pegos.length >= n) break;
    const g = i.codigo || i.grupo;
    if (g !== 'tema' && usados.has(g)) continue; // um por imóvel, bairro, perfil ou cidade no mesmo dia
    usados.add(g); vistas.add(i.n); pegos.push(i);
  }
  return pegos;
}
['estoque', 'bairro', 'perfil', 'cidade', 'tema'].forEach((c) => ideias.push(...escolhe(c, cota[c] || 0)));
// se alguma categoria acabou, completa com as outras para manter o tamanho da lista
for (const c of ['perfil', 'bairro', 'cidade', 'estoque']) { if (ideias.length >= total) break; ideias.push(...escolhe(c, total - ideias.length)); }

ideias.forEach((i) => {
  i.prioridade = i.categoria === 'tema' ? 'média' : i.ims.length ? 'alta' : i.persona ? 'média' : 'baixa';
  i.uso = uso(i);
});

/* ---------- gravação ---------- */
const NOMES = { estoque: 'Imóveis do estoque', bairro: 'Bairros de BH e Contagem', perfil: 'Perfis das personas', cidade: 'Cidades da Grande BH', tema: 'Tema para o guia do comprador' };
const dataBR = X.dataBR(hoje);
const publicadoHoje = (ler('data/seo-historico.json', []).find((h) => h.data === hoje) || {}).itens || [];
const md = [];
md.push(`# Lista SEO/GEO de ${dataBR}`, '');
md.push(`${ideias.length} palavras-chave novas para Belo Horizonte, Contagem e Grande BH, cada uma com título (até 66 caracteres) e descrição (até 155) prontos para usar. Lista montada automaticamente, sem IA, a partir do estoque do dia (${IMS.length} imóveis), do banco de bairros e cidades e do estudo de personas (Rafael, Camila e Marcos). Nenhuma palavra repete as dos dias anteriores nem as que já têm página no site.`, '');
md.push('Prioridade alta: já existe imóvel no estoque para a busca. Média: tema ou perfil de persona sem imóvel ainda. Baixa: só vale para captação.', '');
if (publicadoHoje.length) {
  md.push('## Publicado hoje no site', '');
  publicadoHoje.forEach((i) => md.push(`- ${i.titulo} — ${i.endereco}`));
  md.push('');
}
Object.keys(NOMES).forEach((c) => {
  const doGrupo = ideias.filter((i) => i.categoria === c);
  if (!doGrupo.length) return;
  md.push(`## ${NOMES[c]}`, '');
  doGrupo.forEach((i) => {
    md.push(`### ${i.palavra}`, '');
    md.push(`- Título: ${i.titulo}`);
    md.push(`- Descrição: ${i.descricao}`);
    md.push(`- Estoque: ${i.categoria === 'tema' ? '—' : i.ims.length ? `${X.pl(i.ims.length, 'imóvel', 'imóveis')} (Cód. ${codigos(i.ims).join(', ')})` : 'nenhum imóvel agora'} | Persona: ${i.persona || 'geral'} | Prioridade: ${i.prioridade}`);
    md.push(`- Onde usar: ${i.uso}`);
    if (i.endereco) md.push(`- Anúncio: ${i.endereco}`);
    md.push('');
  });
});
md.push('---', '', 'Gerado por ferramentas/seo_ideias.js. Todas as listas: seo/palavras-chave.csv. Para mudar bairros, cidades, características, faixas de preço ou temas: data/seo-banco.json.', '');

const csvCampo = (v) => { const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const CAB = ['data', 'categoria', 'palavra_chave', 'titulo', 'descricao', 'imoveis', 'codigos', 'persona', 'prioridade', 'onde_usar'];
const linhas = ideias.map((i) => [hoje, i.categoria, i.palavra, i.titulo, i.descricao, i.ims.length, codigos(i.ims).join(' '), i.persona, i.prioridade, i.uso].map(csvCampo).join(';'));

const jaFeito = fs.existsSync(arq(`seo/diario/${hoje}.md`)) && !FORCAR;
if (jaFeito) {
  console.log(`IDEIAS ${hoje}: a lista de hoje já existe (seo/diario/${hoje}.md). Use --forcar para refazer.`);
  process.exit(0);
}
if (SIMULAR) {
  console.log(md.join('\n'));
  console.log(`IDEIAS ${hoje} (simulação, nada gravado): ${ideias.length} palavras-chave.`);
  process.exit(0);
}
fs.mkdirSync(arq('seo/diario'), { recursive: true });
fs.writeFileSync(arq(`seo/diario/${hoje}.md`), md.join('\n'));
fs.writeFileSync(arq('seo/ULTIMO.md'), md.join('\n'));
const csvArq = arq('seo/palavras-chave.csv');
let antigas = fs.existsSync(csvArq) ? fs.readFileSync(csvArq, 'utf8').replace(/^﻿/, '').split('\n').slice(1).filter((l) => l && !l.startsWith(hoje + ';')) : [];
fs.writeFileSync(csvArq, '﻿' + [CAB.join(';')].concat(linhas, antigas).join('\n') + '\n');
Object.keys(USADAS.usadas).forEach((k) => { if (USADAS.usadas[k] === hoje) delete USADAS.usadas[k]; });
ideias.forEach((i) => { USADAS.usadas[i.k] = hoje; if (i.codigo) porCodigo[i.codigo] = (porCodigo[i.codigo] || 0) + 1; });
USADAS.porCodigo = porCodigo;
fs.writeFileSync(arq('data/seo-ideias.json'), JSON.stringify(USADAS, null, 1) + '\n');
const restam = Object.fromEntries(Object.entries(TODAS).map(([c, l]) => [c, l.filter((i) => !bloqueadas.has(i.n) && !vistas.has(i.n)).length]));
console.log(`IDEIAS ${hoje}: ${ideias.length} palavras-chave novas em seo/ULTIMO.md (ainda há ${Object.entries(restam).map(([c, n]) => `${n} de ${c}`).join(', ')}).`);
