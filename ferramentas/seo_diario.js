#!/usr/bin/env node
'use strict';
/*
 * DGA Imóveis — manutenção diária de SEO/GEO (não usa modelo de IA: só libera o que já está pronto).
 *
 * A cada dia:
 *   1. libera até "porDia.guia" respostas do guia do comprador que estão na fila de data/seo.json;
 *   2. libera até "porDia.paginas" páginas de busca da fila, mas só as que já têm imóveis
 *      suficientes no estoque (campo "minimo") e até o limite de páginas por imóvel cadastrado
 *      ("limiteBuscasPorImovel"); as demais esperam o estoque crescer;
 *   3. grava a lista do dia (palavras-chave, títulos e descrições) em data/seo-historico.json;
 *   4. mostra o estado da fila e avisa quando é hora de escrever mais conteúdo (REABASTECER=sim).
 *
 * Roda uma vez por dia: chamar de novo no mesmo dia não libera nada (use --forcar para repetir).
 * Uso:  node ferramentas/seo_diario.js [--data=AAAA-MM-DD] [--simular] [--forcar]
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const arq = (f) => path.join(RAIZ, f);
const ler = (f) => JSON.parse(fs.readFileSync(arq(f), 'utf8'));
const args = process.argv.slice(2);
const opcao = (n) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : null; };
const SIMULAR = args.includes('--simular');
const FORCAR = args.includes('--forcar');
const hoje = opcao('data') || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(hoje)) { console.error('Data inválida: ' + hoje); process.exit(2); }

const S = ler('data/site.json');
const SEO = ler('data/seo.json');
const IMS = ler('data/imoveis.json');
const DOMINIO = (S.dominio || '').replace(/\/$/, '');
const X = require('../src/seo.js')({ S, SEO, DOMINIO });

const doFiltro = (e) => IMS.filter((im) => X.casa(e.filtro, im));
const pronta = (e) => doFiltro(e).length >= (e.minimo || 2);
const corta = (t) => (t.length > 158 ? t.slice(0, 155).replace(/\s+\S*$/, '') + '…' : t);

const itemBusca = (e) => {
  const ims = doFiltro(e);
  return { tipo: 'busca', endereco: `${DOMINIO}/${e.grupo}/${e.slug}`, palavrasChave: [e.palavra].concat(e.variantes || []),
    titulo: X.cabe(e.titulo), descricao: X.descBusca(e, X.numeros(e, ims)), imoveis: ims.length, persona: e.persona || undefined };
};
const itemGuia = (g) => ({ tipo: 'guia', endereco: `${DOMINIO}/guia/${g.slug}`, palavrasChave: [g.palavra].concat(g.variantes || []),
  titulo: X.cabe(g.titulo), descricao: g.descricao || corta(g.resposta[0]), persona: g.persona || undefined });
const itemImovel = (im) => {
  const n = X.nome(im).toLowerCase(), q = im.quartos ? ` ${X.pl(im.quartos, 'quarto', 'quartos')}` : '';
  const chaves = [`${n}${q} ${X.trans(im)} ${X.onde(im)}`, `${n} ${X.trans(im)} em ${im.cidade}`];
  if (im.bairro) chaves.push(`${n} ${im.bairro}`);
  return { tipo: 'imovel', endereco: `${DOMINIO}/${String(im.codigo).replace(/^0+(?=\d)/, '')}/imoveis/${im.slug}`, palavrasChave: chaves, titulo: X.titulo(im), descricao: X.descricao(im), codigo: im.codigo };
};

const limiteBuscas = Math.ceil(IMS.length * (SEO.limiteBuscasPorImovel || 1.5));
const jaFeito = SEO.ultimaExecucao === hoje && !FORCAR;
const itens = [];
if (!jaFeito) {
  const guias = SEO.guia.filter((g) => !g.publicadoEm).slice(0, SEO.porDia.guia);
  guias.forEach((g) => { g.publicadoEm = hoje; g.atualizadoEm = hoje; itens.push(itemGuia(g)); });
  // limite de páginas de busca em relação ao estoque: poucas páginas boas valem mais do que muitas variações parecidas
  const vagas = Math.max(0, limiteBuscas - SEO.paginas.filter((e) => e.publicadoEm && pronta(e)).length);
  const buscas = SEO.paginas.filter((e) => !e.publicadoEm && pronta(e)).slice(0, Math.min(SEO.porDia.paginas, vagas));
  buscas.forEach((e) => { e.publicadoEm = hoje; itens.push(itemBusca(e)); });
  // imóveis cadastrados ou atualizados hoje: o título e a descrição são gerados pelas regras de src/seo.js
  IMS.filter((im) => X.atualizado(im) === hoje || im.cadastro === hoje).forEach((im) => itens.push(itemImovel(im)));
  SEO.ultimaExecucao = hoje;
}

const filaGuia = SEO.guia.filter((g) => !g.publicadoEm);
const filaBuscas = SEO.paginas.filter((e) => !e.publicadoEm);
const semEstoque = SEO.paginas.filter((e) => e.publicadoEm && !pronta(e));
const estado = { guiaNaFila: filaGuia.length, buscasProntas: filaBuscas.filter(pronta).length, buscasAguardandoImoveis: filaBuscas.filter((e) => !pronta(e)).length,
  guiaPublicado: SEO.guia.length - filaGuia.length, buscasPublicadas: SEO.paginas.length - filaBuscas.length, imoveis: IMS.length };
const reabastecer = filaGuia.length < (SEO.reabastecerQuando || 7);

if (!jaFeito && !SIMULAR) {
  fs.writeFileSync(arq('data/seo.json'), JSON.stringify(SEO, null, 2) + '\n');
  const hist = fs.existsSync(arq('data/seo-historico.json')) ? ler('data/seo-historico.json') : [];
  const resto = hist.filter((h) => h.data !== hoje);
  fs.writeFileSync(arq('data/seo-historico.json'), JSON.stringify([{ data: hoje, itens, fila: estado }].concat(resto), null, 2) + '\n');
}

const L = [];
L.push(`ROTINA SEO/GEO ${hoje}${SIMULAR ? ' (simulação, nada gravado)' : ''}`);
if (jaFeito) L.push('A rotina de hoje já tinha sido feita: nada novo liberado.');
else if (!itens.length) L.push('Nada para liberar hoje (fila vazia ou sem imóveis para as buscas da fila).');
else {
  L.push(`Liberado hoje: ${itens.filter((i) => i.tipo === 'guia').length} resposta(s) do guia, ${itens.filter((i) => i.tipo === 'busca').length} página(s) de busca, ${itens.filter((i) => i.tipo === 'imovel').length} imóvel(is) novo(s) ou atualizado(s).`);
  itens.forEach((i) => {
    L.push(`- [${i.tipo}] ${i.titulo}`);
    L.push(`  endereço: ${i.endereco}`);
    L.push(`  palavras-chave: ${i.palavrasChave.join('; ')}`);
    L.push(`  descrição: ${i.descricao}`);
  });
}
const noAr = SEO.paginas.filter((e) => e.publicadoEm && pronta(e)).length;
L.push(`Fila: ${estado.guiaNaFila} respostas do guia | ${estado.buscasProntas} buscas prontas | ${estado.buscasAguardandoImoveis} buscas aguardando imóveis. Páginas de busca no ar: ${noAr} de ${limiteBuscas} (limite para ${IMS.length} imóveis).`);
if (semEstoque.length) L.push(`Fora do Google por falta de imóveis (voltam sozinhas quando houver estoque): ${semEstoque.map((e) => e.slug).join(', ')}.`);
L.push(`RESUMO=${itens.filter((i) => i.tipo === 'guia').length} do guia, ${itens.filter((i) => i.tipo === 'busca').length} de busca, ${itens.filter((i) => i.tipo === 'imovel').length} de imóvel`);
L.push(`REABASTECER=${reabastecer ? 'sim' : 'não'}`);
console.log(L.join('\n'));
