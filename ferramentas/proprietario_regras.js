/*
 * DGA Imóveis — regras do cadastro diário a partir do portal Proprietário Direto (sem rede e sem disco).
 * Usado por ferramentas/importar_proprietario.js. Funciona também colado no console do navegador (para conferir).
 * Regras do cliente: nada do dono (nome, telefone, e-mail, foto), sem mapa nem endereço, fotos originais sem logomarca.
 */
'use strict';
const MIN_FOTOS = 5;
/* ---------------- texto ---------------- */
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const slug = (s) => semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ordm: 'º', ordf: 'ª', sup2: '²' };
const entidades = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m));

// frases que não podem ir para o site: contato do dono, intermediação, endereço exato
const PROIBIDO = [
  /[\w.+-]+@[\w-]+\.[\w.]+/, // e-mail
  /https?:\/\/|www\.|\.com\b|\.com\.br\b|\.net\b/i, // site
  /\b(whats\s*app|whats|wpp|zap|zapzap|telefone|tel\.|fone|celular|ligue|ligar|liga[çc][aã]o|me chame|chame no|contato|contatar|falar com|e-?mail|instagram|insta|facebook|direct|dm)\b/i,
  /\b(corretor|corretora|corretores|corretagem|imobili[aá]ria|creci|comiss[aã]o|intermedi[aá]ri|propriet[aá]ri[oa]s?|dono|(venda|vendo|vende-se|an[uú]ncio) particular|venda direta|negocia[çc][aã]o direta|direto com)\b/i,
  /\b\d{5}-?\d{3}\b/, // CEP
  /(^|[^\p{L}])([Rr]ua|RUA|R\.|[Aa]venida|AVENIDA|[Aa]v\.|AV\.|[Aa]lameda|[Tt]ravessa|[Rr]odovia|[Pp]ra[çc]a|PRA[ÇC]A)\s+(d[aeo]s?\s+|D[AEO]S?\s+)?[\p{Lu}\d]/u, // endereço (Rua X, Av. Y); "rua tranquila" fica
  /\bn[º°]\s*\d+|\bn\.\s*\d+|\bn[uú]mero\s+\d+/i, // número da casa
];
function temTelefone(s) {
  const t = s.replace(/R\$\s*[\d.,]+(\s*(mil|milh[õo]es))?/gi, ' ').replace(/\d[\d.,]*\s*(m²|m2|metros|mts|km|min)/gi, ' ');
  return (t.match(/\+?\(?\d[\d\s().-]{6,}\d/g) || []).some((x) => x.replace(/\D/g, '').length >= 8);
}
function frasePermitida(f, nomes) {
  if (temTelefone(f)) return false;
  if (PROIBIDO.some((r) => r.test(f))) return false;
  const n = semAcento(f).toLowerCase();
  return !nomes.some((x) => new RegExp(`\\b${x}\\b`).test(n));
}
function nomesDoDono(p) {
  const u = p.user || {};
  const partes = [u.first_name, u.last_name, u.full_name, u.username].filter(Boolean).join(' ');
  return [...new Set(semAcento(partes).toLowerCase().split(/[^a-z]+/).filter((x) => x.length >= 3 && !['de', 'da', 'do', 'dos', 'das'].includes(x)))];
}
const MARCA_ITEM = /^[-•–*✓✔►▪●]\s*/;
function paragrafos(html, nomes, proprios) {
  const t = entidades(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' '));
  let retiradas = 0;
  const limpa = (p) => {
    const frases = p.split(/(?<=[.!?…])(?<!\b(?:Av|R|Dr|Dra|Sr|Sra|Prof|Al|Apart|Apto|Ed|Cond|Jd|Sta|Sto)\.)\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9"“(•\-–])/);
    return frases.filter((f) => (frasePermitida(f, nomes) ? true : (retiradas++, false))).join(' ').trim();
  };
  const linhas = t.split(/\n+/).map((p) => p.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);
  const out = [];
  let lista = null; // itens "- ..." seguidos viram uma frase só: "Cabeçalho: item; item; item."
  const fecha = () => {
    if (!lista) return;
    if (lista.itens.length) {
      const txt = lista.itens.join('; ') + '.';
      if (lista.cab) out[out.length - 1] = out[out.length - 1] + ' ' + txt; else out.push(txt);
    } else if (lista.cab) out.pop(); // cabeçalho sem itens restantes
    lista = null;
  };
  for (const l of linhas) {
    const item = MARCA_ITEM.test(l);
    let p = limpa(l.replace(MARCA_ITEM, ''));
    if (!p || p.replace(/[^A-Za-zÀ-ú]/g, '').length < 3) continue;
    p = caixaDeFrase(p, proprios);
    if (item) {
      p = p.replace(/[;,.]+\s*$/, '');
      if (!lista) lista = { cab: out.length > 0 && /:$/.test(out[out.length - 1]), itens: [] };
      lista.itens.push(p);
    } else {
      fecha();
      out.push(p);
    }
  }
  fecha();
  // cabeçalho solto no fim ("Sobre o condomínio:") sem conteúdo depois
  while (out.length && /:$/.test(out[out.length - 1])) out.pop();
  return { paragrafos: out.map((p) => p.replace(/:$/, '.')), retiradas };
}
function caixaDeFrase(s, proprios) {
  const letras = s.replace(/[^A-Za-zÀ-ú]/g, '');
  const maius = s.replace(/[^A-ZÀ-Ý]/g, '');
  if (letras.length > 3 && maius.length / letras.length > 0.6) {
    s = s.toLowerCase();
    // devolve maiúsculas de nomes próprios conhecidos (bairro, cidade, siglas)
    for (const n of (proprios || []).concat(['Belo Horizonte', 'BH', 'MG', 'IPTU'])) {
      if (n) s = s.replace(new RegExp(`(^|[^\\p{L}])${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'gu'), (m, a) => a + n);
    }
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function limparTitulo(t, nomes, proprios) {
  let s = entidades(String(t || '')).replace(/\s+/g, ' ').trim();
  s = s.replace(/\bApart\.?(?=\s)/i, 'Apartamento').replace(/\bApto\.?(?=\s)/i, 'Apartamento');
  s = s.replace(/\s*[-–|,]?\s*(direto (com|do) (o )?(propriet[aá]rio|dono)|sem corretagem|sem comiss[aã]o|particular|propriet[aá]rio vende|vendo direto)\b/gi, '');
  s = s.replace(/^[^\p{L}\d]+/u, '').replace(/[.!\s]+$/, '').trim();
  // título com endereço ou contato: fica só a primeira parte ("Apto na Serra - perto da Rua X" -> "Apto na Serra")
  if (s && !frasePermitida(s, nomes)) s = s.split(/\s[-–|:]\s|\s*[|:]\s*/)[0].trim();
  if (!s || !frasePermitida(s, nomes)) return '';
  // título cortado pelo portal ("... e Toca da") não serve
  if (/\s(d[aeo]s?|e|a|o|com|no|na|em|para|ao|à)$/i.test(s) || s.replace(/[^\p{L}]/gu, '').length < 10) return '';
  return caixaDeFrase(s, proprios);
}

/* ---------------- dados do portal ---------------- */
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const TIPOS = {
  apartamento: ['Apartamento', ''], cobertura: ['Cobertura', ''], casa: ['Casa', ''], 'casa de condominio': ['Casa', 'Casa em condomínio'],
  'casa em condominio': ['Casa', 'Casa em condomínio'], flat: ['Apartamento', 'Flat'], kitnet: ['Apartamento', 'Kitnet'], loft: ['Apartamento', 'Loft'],
  'area privativa': ['Apartamento', 'Área privativa'], 'apartamento garden': ['Apartamento', 'Área privativa / Garden'], studio: ['Apartamento', 'Studio'],
  'lote/terreno': ['Área', 'Lote'], terreno: ['Área', 'Lote'], lote: ['Área', 'Lote'], chacara: ['Chácara', ''], sitio: ['Chácara', 'Sítio'],
};
// a lista usa property_type; a página do anúncio pode usar kind/type (texto ou objeto {name|title|label})
const textoDe = (v) => (v && typeof v === 'object' ? v.name || v.title || v.label || v.slug || '' : v || '');
const tipoDe = (p) => {
  for (const v of [p.property_type, p.kind, p.type]) {
    const t = TIPOS[semAcento(textoDe(v)).toLowerCase().replace(/-/g, ' ').trim()];
    if (t) return t;
  }
  return null;
};

// regionais de BH (Prefeitura) para os bairros mais comuns; bairro fora da lista fica sem região
const REGIONAIS = {
  'Centro-Sul': 'centro, funcionarios, savassi, lourdes, santo agostinho, santo antonio, sao pedro, serra, sion, anchieta, cruzeiro, carmo, mangabeiras, belvedere, santa lucia, sao bento, cidade jardim, luxemburgo, coracao de jesus, barro preto, boa viagem, sao lucas, comiteco, vila paris, santa isabel',
  Oeste: 'gutierrez, prado, calafate, barroca, grajau, nova suica, nova granada, salgado filho, estoril, buritis, havai, palmeiras, alto barroca, jardim america, betania, cinquentenario, madre gertrudes, vista alegre, estrela dalva, ventosa, nova cintra',
  Noroeste: 'alvaro camargos, padre eustaquio, caicara, caicaras, alto caicaras, caicara-adelaide, gloria, coracao eucaristico, carlos prates, dom bosco, alipio de melo, jardim montanhes, joao pinheiro, monsenhor messias, minas brasil, bonfim, lagoinha, pedro ii, santo andre, sao cristovao, aparecida, nova cachoeirinha, california, ermelinda',
  Pampulha: 'castelo, ouro preto, santa amelia, jaragua, itapoa, sao luiz, bandeirantes, santa rosa, liberdade, dona clara, santa terezinha, garcas, enseada das garcas, braunas, jardim atlantico, sao jose, paqueta, engenho nogueira, indaia, aeroporto, universitario, trevo, pampulha, itatiaia, santa branca, manacas',
  Leste: 'santa efigenia, floresta, santa tereza, sagrada familia, horto, esplanada, pompeia, vera cruz, caetano furquim, boa vista, paraiso, saudade, alto vera cruz, taquaril, instituto agronomico, colegio batista',
  Nordeste: 'cidade nova, uniao, ipiranga, silveira, palmares, fernao dias, sao paulo, concordia, cachoeirinha, goiania, nova floresta, renascenca, ipe, dom joaquim, eymard, sao marcos, jardim vitoria, ouro minas, guanabara, belmonte',
  Norte: 'planalto, heliopolis, primeiro de maio, floramar, jaqueline, tupi, guarani, aarao reis, sao bernardo, vila clori, etelvina carneiro, campo alegre, juliana, lajedo, solimoes, minaslandia',
  'Venda Nova': 'venda nova, santa monica, rio branco, ceu azul, mantiqueira, piratininga, candelaria, leticia, lagoa, sao joao batista, serra verde, jardim leblon, europa, maria helena, parque sao pedro, jardim dos comerciarios',
  Barreiro: 'barreiro, milionarios, diamante, lindeia, jatoba, tirol, itaipu, cardoso, flavio marques lisboa, bonsucesso, teixeira dias, brasil industrial, pilar, independencia, mineirao, araguaia, solar do barreiro, vale do jatoba, aguas claras, olaria, santa rita',
};
function regiaoDe(bairro, extra) {
  const chave = (s) => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
  for (const r of Object.keys(REGIONAIS)) if (extra && chave(r) === chave(extra)) return r;
  const alvo = chave(bairro);
  for (const [r, lista] of Object.entries(REGIONAIS)) if (lista.split(',').map(chave).includes(alvo)) return r;
  return '';
}

function fotosDe(p) {
  const fs_ = (p.photos || []).slice().sort((a, b) => (b.cover || 0) - (a.cover || 0) || (a.order || 0) - (b.order || 0));
  const urls = [];
  for (const f of fs_) {
    let u = f.url && typeof f.url === 'object' ? f.url.original || f.url.extra_large || f.url.large : f.url;
    if (!u || typeof u !== 'string') continue;
    // arquivo original (sem tarja do portal); se vier uma versão redimensionada, volta para o original
    u = u.replace(/\/\d+x\d+_([^/]+)$/, '/$1');
    if (!/^https:\/\//.test(u) || !/\.(jpe?g|png|webp)$/i.test(u)) continue;
    if (!urls.includes(u)) urls.push(u);
  }
  return urls;
}

function montar(p, codigo, existente, HOJE) {
  const nomes = nomesDoDono(p);
  // na atualização, tipo, bairro e região vêm do cadastro já feito (a página do anúncio usa outros nomes de campo)
  const t = existente ? [existente.tipo, existente.subtipo || ''] : tipoDe(p);
  if (!t) throw new Error('tipo não residencial: ' + JSON.stringify(textoDe(p.property_type || p.kind || p.type)) + ' (campos: ' + Object.keys(p).filter((k) => k !== 'user').join(',') + ')');
  const [tipo, subtipo0] = t;
  const bruto = String(textoDe(p.neighborhood) || p.neighborhood_name || '').trim();
  const mb = bruto.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const bairro = existente ? existente.bairro : mb ? mb[1] : bruto;
  const cidade = existente ? existente.cidade : 'Belo Horizonte';
  const regiao = existente ? existente.regiao : regiaoDe(bairro, mb && mb[2]);
  const { paragrafos: desc, retiradas } = paragrafos(p.desc, nomes, [bairro]);
  const textoTodo = semAcento(`${p.title} ${desc.join(' ')}`).toLowerCase();
  const quartos = parseInt(p.room, 10) || 0;
  const ms = textoTodo.match(/(\d+)\s*suites?/);
  const suites = ms ? Math.min(parseInt(ms[1], 10), quartos || 9) : /\bsuite\b/.test(textoTodo) && quartos ? 1 : 0;
  const vagas = Math.max(parseInt(p.vacancies, 10) || 0, parseInt(p.parking_spaces, 10) || 0);
  const estr = (p.structured_requirements_json && p.structured_requirements_json.data && p.structured_requirements_json.data.has) || [];
  const cobertas = /vagas? (de garagem )?cobertas?|garagem coberta/.test(textoTodo) || estr.includes('garagem_coberta');
  const area = num(p.area);
  const preco = num(p.sale);
  let subtipo = subtipo0;
  if (tipo === 'Apartamento' && !subtipo && /area privativa|garden/.test(textoTodo)) subtipo = /garden/.test(textoTodo) ? 'Área privativa / Garden' : 'Área privativa';
  let titulo = limparTitulo(p.title, nomes, [bairro]);
  const tituloGerado = `${subtipo && tipo === 'Apartamento' ? subtipo.split(' / ')[0] : tipo}${quartos ? ` com ${quartos} ${quartos > 1 ? 'quartos' : 'quarto'}` : ''}${bairro ? ` no ${bairro}` : ''}`;
  if (!titulo || titulo.length < 12) titulo = tituloGerado;
  const extras = (Array.isArray(p.extras) ? p.extras : String(p.extras || '').split(',')).map((s) => caixaDeFrase(String(s).trim())).filter(Boolean);
  const comuns = (Array.isArray(p.common_areas) ? p.common_areas : String(p.common_areas || '').split(',')).map((s) => caixaDeFrase(String(s).trim())).filter(Boolean);
  const caracteristicas = {};
  if (extras.length) caracteristicas['Características do imóvel'] = [...new Set(extras)];
  if (comuns.length) caracteristicas['Condomínio e lazer'] = [...new Set(comuns)];
  const fotosOrigem = fotosDe(p);
  const id8 = String(p.id).slice(-8);
  const quartosSlug = quartos ? `${quartos}-quarto${quartos > 1 ? 's' : ''}-` : '';
  const sub = (subtipo && tipo === 'Apartamento' ? slug(subtipo.split(' / ')[0]) : slug(tipo));
  const im = {
    codigo,
    slug: existente ? existente.slug : `venda-${sub}-${quartosSlug}${slug(bairro)}-${slug(cidade)}-mg`,
    titulo,
    tituloOriginal: titulo,
    tipo, subtipo, finalidade: 'Residencial', transacoes: ['venda'],
    precoVenda: preco, precoLocacao: null,
    condominio: num(p.condominium) || null, iptu: num(p.iptu) || null,
    endereco: '', bairro, cidade, uf: 'MG', regiao,
    areas: area ? { util: area } : {}, areaPrincipal: area || null, areaTerreno: null,
    quartos, suites, banheiros: parseInt(p.bath, 10) || 0, lavabos: /\blavabo\b/.test(textoTodo) ? 1 : 0,
    vagas, vagasCobertas: cobertas ? vagas : null,
    aceitaFinanciamento: /aceita(-se)? financiamento|financiavel|aceito financiamento/.test(textoTodo),
    estudaPermuta: /permuta/.test(textoTodo) && !/(nao|sem) (aceit\w* )?permuta/.test(textoTodo),
    emCondominio: tipo === 'Apartamento' || tipo === 'Cobertura' || /condominio/.test(semAcento(subtipo).toLowerCase()),
    destaque: false, oportunidade: false,
    cadastro: existente ? existente.cadastro : HOJE,
    semMapa: true,
    descricao: desc,
    caracteristicas, extras: [],
    fotos: fotosOrigem.map((u, k) => `pd-${id8}-${String(k + 1).padStart(2, '0')}.jpg`),
    fotosOrigem,
    fonte: {
      portal: 'Proprietário Direto', url: p.url || '', codigo: 'PD' + p.id,
      anunciante: 'proprietário particular (nome e contato não publicados)',
      atualizadoEm: String(p.updated_at || '').slice(0, 10), importadoEm: existente ? existente.fonte.importadoEm : HOJE,
      fotos: 'arquivos originais enviados ao portal, sem marca d\'água; cadastro diário autorizado pelo cliente (tarefa "Cadastro Site DGA Imóveis", 20/11/2026)',
    },
  };
  if (existente) im.atualizado = HOJE;
  if (!im.condominio) delete im.condominio;
  return { im, retiradas, problemas: problemas(im) };
}

function problemas(im) {
  const e = [];
  if (!im.precoVenda) e.push('sem preço de venda');
  if (im.fotos.length < MIN_FOTOS) e.push(`só ${im.fotos.length} fotos`);
  if (!im.bairro) e.push('sem bairro');
  if (im.descricao.join(' ').length < 80) e.push('descrição curta demais depois de retirar contatos');
  if (!im.areaPrincipal && im.tipo !== 'Área') e.push('sem área');
  if (im.precoVenda && (im.precoVenda < 50000 || im.precoVenda > 30000000)) e.push('preço fora da faixa');
  return e;
}


// Texto lido por OCR numa foto do anúncio: diz por que a foto não pode ir para o site ('' = pode).
// Pega panfleto/banner com telefone, e-mail, nome do dono ou contato (ex.: arte "Agende sua visita" com o WhatsApp do dono).
function fotoComContato(texto, nomes) {
  const t = String(texto || '');
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) return 'e-mail na imagem';
  if (temTelefone(t)) return 'telefone na imagem';
  if (/\b(contato|whats\s*app|zap|telefone|tel|tlf|fone|celular|e-?mail|ligue|creci|corretor|corretora|imobili[aá]ria|propriet[aá]ri[oa])\b/i.test(t)) return 'contato na imagem';
  const n = semAcento(t).toLowerCase();
  if ((nomes || []).some((x) => new RegExp(`\\b${x}\\b`).test(n))) return 'nome do dono na imagem';
  const palavras = (t.match(/\p{L}{3,}/gu) || []).length;
  if (palavras >= 25) return `muito texto na imagem (${palavras} palavras): provável panfleto`;
  return '';
}

if (typeof module !== 'undefined') module.exports = { semAcento, slug, entidades, frasePermitida, temTelefone, nomesDoDono, paragrafos, caixaDeFrase, limparTitulo, num, tipoDe, regiaoDe, fotosDe, montar, problemas, fotoComContato, textoDe, MIN_FOTOS };
