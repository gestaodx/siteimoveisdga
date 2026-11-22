#!/usr/bin/env node
/*
 * DGA Imóveis — cadastro diário de 1 imóvel (tarefa "Cadastro Site DGA Imóveis", autorizada pelo cliente em 20/11/2026).
 *
 * Fonte: lista de imóveis à venda em Belo Horizonte do portal Proprietário Direto
 *   https://www.proprietariodireto.com.br/venda/imovel/mg/belo-horizonte/direto-com-proprietario
 *
 * O que faz, sem IA e sem gastar modelo:
 *   1. NOVO: pega o anúncio residencial mais recente que ainda não foi cadastrado e grava em data/imoveis.json
 *      com todas as fotos (originais enviadas ao portal, sem marca d'água), título, descrição e características.
 *   2. ATUALIZAÇÃO: confere 1 imóvel já cadastrado por este importador (o que está há mais tempo sem conferir):
 *      preço, condomínio, IPTU, texto e fotos. Se o anúncio sair do ar em 2 conferências seguidas, sai do site.
 *
 * Regras do cliente (não mudar sem ele pedir):
 *   - nada do dono: nome, telefone, e-mail, foto de perfil ou qualquer dado do usuário do portal;
 *     frases da descrição com telefone, e-mail, site, WhatsApp, nome do dono ou contato direto são retiradas;
 *   - sem mapa e sem endereço (semMapa: true; só bairro e cidade);
 *   - fotos sem logomarca: usa o arquivo original enviado pelo dono (o portal só põe marca na exibição).
 *
 * Registro: data/importados.json (o que já veio, o que foi pulado e por quê, e o resumo de cada dia).
 *
 * Uso:
 *   node ferramentas/importar_proprietario.js            faz o cadastro e a atualização do dia
 *   node ferramentas/importar_proprietario.js --simular  só mostra o que faria (não grava nada)
 *   node ferramentas/importar_proprietario.js --pular=<id> --motivo="..."  marca um anúncio para não usar
 *   --forcar       refaz mesmo se o cadastro de hoje já foi feito
 *   --remover-fotos=<código>:<arq>,<arq>   tira do cadastro fotos que não chegaram ao site
 *   --excluir-foto=<código>:<arq>,<arq> --motivo="..."   tira a foto do site e a atualização não traz de volta
 *   --data=AAAA-MM-DD   dia de referência (padrão: hoje em Brasília)
 *
 * Saída: linhas CHAVE=valor no fim (NOVO=, ATUALIZADO=, MUDOU=, RESUMO=) para o workflow.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const ARQ_IMS = path.join(RAIZ, 'data/imoveis.json');
const ARQ_REG = path.join(RAIZ, 'data/importados.json');
const LISTA = 'https://www.proprietariodireto.com.br/venda/imovel/mg/belo-horizonte/direto-com-proprietario';
const PAGINAS = 4; // até 4 páginas da lista (15 por página, mais recentes primeiro)
const MIN_FOTOS = 5;

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const SIMULAR = !!args.simular;
const HOJE = args.data || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const lerJSON = (a, padrao) => (fs.existsSync(a) ? JSON.parse(fs.readFileSync(a, 'utf8')) : padrao);
const REG = lerJSON(ARQ_REG, { nota: '', anuncios: {}, dias: {} });
REG.nota = 'Cadastro diário (ferramentas/importar_proprietario.js). anuncios: id do portal -> situação; dias: o que cada execução fez.';
REG.anuncios = REG.anuncios || {}; REG.dias = REG.dias || {};
const REG_ANTES = JSON.stringify(REG);
const DIA = (REG.dias[HOJE] = REG.dias[HOJE] || {});
const log = (...a) => console.log(...a);

const R = require('./proprietario_regras.js');
const os = require('os');
const { execFileSync } = require('child_process');

/* ---------------- fotos com texto (OCR) ----------------
 * Lê o texto de cada foto com o tesseract (instalado pelo workflow). Foto com telefone, e-mail, nome do dono,
 * contato ou cara de panfleto fica fora do site (regra do cliente: sem telefone e sem dados do dono).
 * Sem tesseract (ex.: rodando à mão), avisa e não confere. */
let OCR = null;
const temOCR = () => {
  if (OCR === null) { try { execFileSync('tesseract', ['--version'], { stdio: 'ignore' }); OCR = true; } catch (e) { OCR = false; log('AVISO: tesseract não instalado; as fotos não foram conferidas por OCR.'); } }
  return OCR;
};
async function textoDaFoto(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (DGA importador)' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-'));
  try {
    const a = path.join(dir, 'foto');
    fs.writeFileSync(a, Buffer.from(await r.arrayBuffer()));
    let alvo = a;
    try { execFileSync('convert', [a + '[0]', '-auto-orient', '-resize', '2000x2000>', path.join(dir, 'f.png')], { stdio: 'ignore', timeout: 60000 }); alvo = path.join(dir, 'f.png'); } catch (e) { /* sem ImageMagick: lê o original */ }
    return execFileSync('tesseract', [alvo, '-', '-l', 'por', '--psm', '11'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120000 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// devolve { url: motivo } das fotos que não podem ir para o site
async function fotosProibidas(urls, nomes) {
  const fora = {};
  if (!urls.length || !temOCR()) return fora;
  for (const u of urls) {
    try {
      const motivo = R.fotoComContato(await textoDaFoto(u), nomes);
      if (motivo) fora[u] = motivo;
    } catch (e) { log(`  AVISO: não consegui conferir a foto ${u.split('/').pop()} (${e.message}); ela fica`); }
  }
  return fora;
}
const { num, tipoDe, problemas } = R;
const montar = (p, codigo, existente) => R.montar(p, codigo, existente, HOJE);

/* ---------------- rede ---------------- */
const CAB = {
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9',
};
async function pagina(url, tentativas = 3) {
  // teste sem rede: --lista-arquivo=<json salvo da página da lista> (só para a 1ª página)
  if (args['lista-arquivo']) {
    const l = lerJSON(args['lista-arquivo']);
    if (url === LISTA) return { status: 200, dados: l };
    const p = l.props.pageProps.properties.find((x) => x.url === url);
    return p ? { status: 200, dados: { props: { pageProps: { property: p } } } } : url.includes('?page=') ? { status: 200, dados: { props: { pageProps: { properties: [] } } } } : { status: 404, dados: null };
  }
  let ult;
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(url, { headers: CAB, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      if (r.status === 404 || r.status === 410) return { status: r.status, dados: null };
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const html = await r.text();
      const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (!m) throw new Error('página sem __NEXT_DATA__');
      return { status: r.status, dados: JSON.parse(m[1]), urlFinal: r.url };
    } catch (e) { ult = e; await new Promise((ok) => setTimeout(ok, 4000 * (i + 1))); }
  }
  throw new Error(`não consegui abrir ${url}: ${ult && ult.message}`);
}

/* ---------------- principal ---------------- */
async function main() {
  if (args.pular) {
    REG.anuncios[args.pular] = { ...(REG.anuncios[args.pular] || {}), situacao: 'pulado', motivo: String(args.motivo || 'descartado'), em: HOJE };
    (DIA.pulados = DIA.pulados || []).push(String(args.pular));
    if (REG.anuncios[args.pular].codigo && !SIMULAR) {
      const ims = lerJSON(ARQ_IMS, []);
      const resto = ims.filter((i) => i.codigo !== REG.anuncios[args.pular].codigo || !(i.fonte && i.fonte.codigo === 'PD' + args.pular));
      fs.writeFileSync(ARQ_IMS, JSON.stringify(resto, null, 2) + '\n');
    }
    if (DIA.novo && DIA.novo.id === String(args.pular)) delete DIA.novo;
    if (!SIMULAR) fs.writeFileSync(ARQ_REG, JSON.stringify(REG, null, 1) + '\n');
    log(`Anúncio ${args.pular} marcado para não usar (${args.motivo || 'descartado'}).`);
    return;
  }

  if (args['excluir-foto']) {
    // --excluir-foto=<código>:<arquivo>,<arquivo>  tira a foto do site e não deixa a atualização trazer de volta
    const [cod, lista] = String(args['excluir-foto']).split(':');
    const tirar = new Set(String(lista || '').split(',').filter(Boolean));
    const ims = lerJSON(ARQ_IMS, []);
    const im = ims.find((i) => i.codigo === cod);
    const ent = Object.entries(REG.anuncios).find(([, a]) => a.codigo === cod);
    if (!im || !tirar.size) { log('Nada a excluir.'); return; }
    const sai = im.fotos.map((f, k) => [f, im.fotosOrigem[k]]).filter(([f]) => tirar.has(f));
    if (ent) for (const [, u] of sai) (ent[1].fotosExcluidas = ent[1].fotosExcluidas || []).push({ url: u, motivo: String(args.motivo || 'retirada a pedido do cliente'), em: HOJE });
    const fica = im.fotos.map((f, k) => [f, im.fotosOrigem[k]]).filter(([f]) => !tirar.has(f));
    im.fotos = fica.map((x) => x[0]); im.fotosOrigem = fica.map((x) => x[1]);
    im.atualizado = HOJE;
    (DIA.correcoes = DIA.correcoes || []).push(`cód. ${cod}: ${sai.length} foto(s) retirada(s) (${String(args.motivo || 'a pedido do cliente')})`);
    if (!SIMULAR) { fs.writeFileSync(ARQ_IMS, JSON.stringify(ims, null, 2) + '\n'); fs.writeFileSync(ARQ_REG, JSON.stringify(REG, null, 1) + '\n'); }
    log(`cód. ${cod}: ${sai.length} foto(s) retirada(s); ficaram ${im.fotos.length}. Capa agora: ${im.fotos[0]}.`);
    return;
  }

  if (args['remover-fotos']) {
    // --remover-fotos=<código>:<arquivo>,<arquivo>  (fotos que a Hostinger não conseguiu baixar até a revisão final)
    const [cod, lista] = String(args['remover-fotos']).split(':');
    const tirar = new Set(String(lista || '').split(',').filter(Boolean));
    const ims = lerJSON(ARQ_IMS, []);
    const im = ims.find((i) => i.codigo === cod);
    if (!im || !tirar.size) { log('Nada a remover.'); return; }
    const manter = im.fotos.map((f, k) => [f, im.fotosOrigem[k]]).filter(([f]) => !tirar.has(f));
    im.fotos = manter.map((x) => x[0]); im.fotosOrigem = manter.map((x) => x[1]);
    (DIA.correcoes = DIA.correcoes || []).push(`cód. ${cod}: ${tirar.size} foto(s) que não baixaram foram retiradas`);
    if (!SIMULAR) { fs.writeFileSync(ARQ_IMS, JSON.stringify(ims, null, 2) + '\n'); fs.writeFileSync(ARQ_REG, JSON.stringify(REG, null, 1) + '\n'); }
    log(`cód. ${cod}: ${tirar.size} foto(s) retiradas; ficaram ${im.fotos.length}.`);
    return;
  }

  const ims = lerJSON(ARQ_IMS, []);
  const resumo = [];
  let mudou = false;
  let novoAgora = false;

  /* 1. imóvel novo */
  const jaHoje = DIA.novo && ims.some((i) => i.codigo === DIA.novo.codigo);
  if (jaHoje && !args.forcar) {
    log(`Cadastro de hoje já feito: cód. ${DIA.novo.codigo} (anúncio ${DIA.novo.id}).`);
    resumo.push(`novo cód. ${DIA.novo.codigo} (já feito)`);
  } else {
    const candidatos = [];
    for (let pg = 1; pg <= PAGINAS && candidatos.length < 5; pg++) {
      const { dados } = await pagina(pg === 1 ? LISTA : `${LISTA}?page=${pg}`);
      const ps = (dados && dados.props && dados.props.pageProps && dados.props.pageProps.properties) || [];
      if (!ps.length) { if (pg === 1) throw new Error('lista do portal veio vazia (o formato da página pode ter mudado)'); break; }
      ps.filter((p) => !REG.anuncios[String(p.id)] && tipoDe(p) && num(p.sale) && (p.photos || []).length >= MIN_FOTOS
        && String(p.published ?? 1) !== '0' && !p.deleted_at && !p.unpublished_by_admin)
        .forEach((p) => { if (!candidatos.some((c) => c.id === p.id)) candidatos.push(p); });
    }
    candidatos.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    log(`Candidatos novos na lista: ${candidatos.length}`);
    let feito = null;
    const proximo = String(Math.max(0, ...ims.map((i) => parseInt(i.codigo, 10) || 0)) + 1);
    for (const p of candidatos) {
      const { im, retiradas, problemas: pr } = montar(p, proximo);
      if (pr.length) {
        log(`  pulado ${p.id} (${pr.join('; ')})`);
        REG.anuncios[String(p.id)] = { situacao: 'pulado', motivo: pr.join('; '), em: HOJE };
        (DIA.pulados = DIA.pulados || []).push(String(p.id));
        continue;
      }
      // fotos com contato/panfleto saem; os nomes de arquivo são renumerados em sequência
      const fora = await fotosProibidas(im.fotosOrigem, R.nomesDoDono(p));
      if (Object.keys(fora).length) {
        for (const [u, m] of Object.entries(fora)) log(`  foto retirada: ${u.split('/').pop()} (${m})`);
        im.fotosOrigem = im.fotosOrigem.filter((u) => !fora[u]);
        im.fotos = im.fotosOrigem.map((u, k) => `pd-${String(p.id).slice(-8)}-${String(k + 1).padStart(2, '0')}.jpg`);
        const pr2 = R.problemas(im);
        if (pr2.length) {
          log(`  pulado ${p.id} (${pr2.join('; ')}, depois de tirar fotos com contato)`);
          REG.anuncios[String(p.id)] = { situacao: 'pulado', motivo: pr2.join('; ') + ' (fotos com contato retiradas)', em: HOJE };
          (DIA.pulados = DIA.pulados || []).push(String(p.id));
          continue;
        }
      }
      if (ims.some((i) => i.slug === im.slug)) im.slug += '-' + im.codigo;
      feito = { p, im, retiradas, fora };
      break;
    }
    if (!feito) {
      log('Nenhum anúncio novo dentro das regras hoje.');
      resumo.push('nenhum anúncio novo dentro das regras');
      DIA.novo = null;
    } else {
      const { p, im, retiradas, fora } = feito;
      ims.unshift(im);
      REG.anuncios[String(p.id)] = { situacao: 'ativo', codigo: im.codigo, url: p.url, importadoEm: HOJE, verificadoEm: HOJE, ausente: 0 };
      if (Object.keys(fora).length) REG.anuncios[String(p.id)].fotosExcluidas = Object.entries(fora).map(([url, motivo]) => ({ url, motivo, em: HOJE }));
      DIA.novo = { codigo: im.codigo, id: String(p.id), fotos: im.fotos.length, frasesRetiradas: retiradas };
      mudou = true; novoAgora = true;
      log(`NOVO cód. ${im.codigo}: ${im.titulo} | ${im.bairro} | R$ ${im.precoVenda.toLocaleString('pt-BR')} | ${im.fotos.length} fotos | ${retiradas} frase(s) com contato/endereço retiradas`);
      log(`  página: https://dgaimoveis.com/${parseInt(im.codigo, 10)}/imoveis/${im.slug}`);
      resumo.push(`novo cód. ${im.codigo} (${im.tipo.toLowerCase()} no ${im.bairro}, ${im.fotos.length} fotos)`);
    }
  }

  /* 2. atualização de 1 imóvel já cadastrado */
  if (DIA.atualizado && !args.forcar) {
    resumo.push(DIA.atualizado.codigo ? `atualização: cód. ${DIA.atualizado.codigo} (já feita)` : 'atualização: nenhum cadastrado antes para conferir');
  } else {
    const ativos = Object.entries(REG.anuncios)
      .filter(([id, a]) => a.situacao === 'ativo' && a.importadoEm !== HOJE && ims.some((i) => i.codigo === a.codigo))
      .sort((x, y) => String(x[1].verificadoEm).localeCompare(String(y[1].verificadoEm)));
    if (!ativos.length) {
      resumo.push('atualização: nenhum cadastrado antes para conferir');
      DIA.atualizado = { codigo: null, mudancas: ['nenhum para conferir'] };
    } else {
      const [id, a] = ativos[0];
      const k = ims.findIndex((i) => i.codigo === a.codigo);
      const antes = ims[k];
      let r;
      try { r = await pagina(a.url); } catch (e) { r = { erro: e.message }; }
      const p = r.dados && r.dados.props && r.dados.props.pageProps && (r.dados.props.pageProps.property || r.dados.props.pageProps.properties);
      // o id é grande demais para número em JavaScript: compara como texto e, se vier como número, pelo valor aproximado
      const mesmo = (x) => x && (String(x.id) === id || (typeof x.id === 'number' && Math.abs(x.id - Number(id)) < 1e4));
      const prop = Array.isArray(p) ? p.find(mesmo) : p;
      if (r.erro) {
        resumo.push(`atualização cód. ${a.codigo}: portal não respondeu (${r.erro}); fica para a próxima`);
        DIA.atualizado = null;
      } else if (!mesmo(prop) || String(prop.published ?? 1) === '0' || prop.deleted_at || prop.unpublished_by_admin) {
        a.ausente = (a.ausente || 0) + 1; a.verificadoEm = HOJE;
        if (a.ausente >= 2) {
          ims.splice(k, 1); a.situacao = 'removido'; a.motivo = `anúncio fora do ar no portal (conferido 2 vezes, até ${HOJE})`; mudou = true;
          resumo.push(`atualização: cód. ${a.codigo} saiu do site (anúncio saiu do ar no portal)`);
        } else resumo.push(`atualização: anúncio do cód. ${a.codigo} não está no ar; confere de novo na próxima vez antes de tirar do site`);
        DIA.atualizado = { codigo: a.codigo, mudancas: [a.situacao === 'removido' ? 'removido' : 'fora do ar (1ª vez)'] };
      } else try {
        const { im: novo, problemas: pr } = montar({ ...prop, url: a.url }, a.codigo, antes);
        // fotos já excluídas não voltam; fotos novas no anúncio passam pelo OCR
        const excl = new Set((a.fotosExcluidas || []).map((x) => x.url));
        const novasUrls = novo.fotosOrigem.filter((u) => !excl.has(u) && !antes.fotosOrigem.includes(u));
        const fora = await fotosProibidas(novasUrls, R.nomesDoDono(prop));
        for (const [u, m] of Object.entries(fora)) { excl.add(u); (a.fotosExcluidas = a.fotosExcluidas || []).push({ url: u, motivo: m, em: HOJE }); log(`  foto nova retirada: ${u.split('/').pop()} (${m})`); }
        novo.fotosOrigem = novo.fotosOrigem.filter((u) => !excl.has(u));
        const mud = [];
        if (novo.precoVenda && novo.precoVenda !== antes.precoVenda) mud.push(`preço ${antes.precoVenda} → ${novo.precoVenda}`);
        if ((novo.condominio || null) !== (antes.condominio || null)) mud.push('condomínio');
        if ((novo.iptu || null) !== (antes.iptu || null)) mud.push('IPTU');
        if (JSON.stringify(novo.descricao) !== JSON.stringify(antes.descricao)) mud.push('descrição');
        if (novo.titulo !== antes.titulo) mud.push('título');
        if (novo.fotosOrigem.length >= MIN_FOTOS && JSON.stringify(novo.fotosOrigem) !== JSON.stringify(antes.fotosOrigem)) mud.push(`fotos (${antes.fotos.length} → ${novo.fotos.length})`);
        a.verificadoEm = HOJE; a.ausente = 0;
        if (mud.length && !pr.includes('sem preço de venda')) {
          // mantém o que foi ajustado à mão no cadastro (destaque, oportunidade, região, características editadas)
          const manter = { destaque: antes.destaque, oportunidade: antes.oportunidade, regiao: antes.regiao || novo.regiao, seo: antes.seo };
          if (novo.fotosOrigem.length < MIN_FOTOS) { novo.fotos = antes.fotos; novo.fotosOrigem = antes.fotosOrigem; }
          // fotos que continuam no anúncio mantêm o mesmo nome de arquivo (não baixa de novo)
          else {
            let n = Math.max(0, ...antes.fotos.map((f) => parseInt((f.match(/-(\d+)\.jpg$/) || [])[1], 10) || 0));
            novo.fotos = novo.fotosOrigem.map((u) => { const i0 = antes.fotosOrigem.indexOf(u); return i0 >= 0 ? antes.fotos[i0] : `pd-${id.slice(-8)}-${String(++n).padStart(2, '0')}.jpg`; });
          }
          ims[k] = Object.assign(novo, manter);
          if (!ims[k].seo) delete ims[k].seo;
          mudou = true;
          resumo.push(`atualização cód. ${a.codigo}: ${mud.join(', ')}`);
        } else resumo.push(`atualização cód. ${a.codigo}: conferido, sem mudança`);
        DIA.atualizado = { codigo: a.codigo, mudancas: mud.length ? mud : ['sem mudança'] };
      } catch (e) {
        // erro só na atualização: o cadastro novo do dia continua valendo; a revisão seguinte tenta de novo
        log(`ERRO na atualização do cód. ${a.codigo}: ${e.message}`);
        resumo.push(`atualização cód. ${a.codigo}: erro (${e.message.slice(0, 120)}); fica para a próxima`);
        DIA.atualizado = null;
      }
    }
  }

  const registroMudou = JSON.stringify(REG) !== REG_ANTES;
  if (registroMudou) DIA.ultimaExecucao = new Date().toISOString();
  if (!SIMULAR) {
    if (mudou) fs.writeFileSync(ARQ_IMS, JSON.stringify(ims, null, 2) + '\n');
    if (registroMudou) fs.writeFileSync(ARQ_REG, JSON.stringify(REG, null, 1) + '\n');
  } else if (DIA.novo) {
    const im = ims.find((i) => i.codigo === DIA.novo.codigo);
    log('\nSIMULAÇÃO (nada gravado). Cadastro que seria feito:\n' + JSON.stringify({ ...im, fotosOrigem: im.fotosOrigem.slice(0, 3).concat(['…']) }, null, 1));
  }
  log(`\nNOVO=${DIA.novo ? DIA.novo.codigo : ''}`);
  log(`NOVO_ID=${DIA.novo ? DIA.novo.id : ''}`);
  log(`NOVO_AGORA=${novoAgora ? 1 : 0}`);
  log(`REGISTRO=${registroMudou ? 1 : 0}`);
  log(`ATUALIZADO=${DIA.atualizado && DIA.atualizado.codigo ? DIA.atualizado.codigo : ''}`);
  log(`MUDOU=${mudou ? 1 : 0}`);
  log(`RESUMO=${resumo.join('; ')}`);
}

main().catch((e) => { console.error('ERRO: ' + e.message); process.exit(2); });
