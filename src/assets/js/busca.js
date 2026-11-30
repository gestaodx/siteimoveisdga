/* DGA Imóveis — motor de busca, busca inteligente, filtros facetados e autocompletar */
(function () {
  'use strict';
  var D = window.DGA || { imoveis: [], site: {} };
  var C = window.DGAcard;
  var ROOT = document.body.getAttribute('data-root') || '';
  var IMS = D.imoveis;

  /* ---------- utilidades ---------- */
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function words(s) { return norm(s).split(/[^a-z0-9²]+/).filter(Boolean); }
  function uniq(a) { return a.filter(function (v, i) { return v && a.indexOf(v) === i; }); }
  function codeKey(c) { var n = parseInt(String(c).replace(/\D/g, ''), 10); return isNaN(n) ? norm(c) : String(n); }
  function lev(a, b) {
    if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function sortPt(a) { return a.slice().sort(function (x, y) { return x.localeCompare(y, 'pt-BR'); }); }

  /* ---------- índice ---------- */
  IMS.forEach(function (im) {
    var car = [];
    Object.keys(im.caracteristicas || {}).forEach(function (k) { car = car.concat(im.caracteristicas[k]); });
    im._car = car.map(norm);
    im._forte = words([im.titulo, im.tipo, im.subtipo, im.bairro, im.cidade, im.regiao, im.codigo, im.tituloOriginal, im.condominioNome].join(' '));
    im._fraco = words([(im.descricao || []).join(' '), car.join(' '), (im.extras || []).join(' '), im.endereco, im.referencia, im.estagio, im.finalidade].join(' '));
    im._desc = norm((im.descricao || []).join(' ') + ' ' + (im.extras || []).join(' '));
  });

  var TIPOS = uniq(['Apartamento', 'Cobertura', 'Casa', 'Chácara', 'Área'].concat(IMS.map(function (i) { return i.tipo; })));
  var CIDADES = sortPt(uniq(IMS.map(function (i) { return i.cidade; })));
  var BAIRROS = sortPt(uniq(IMS.map(function (i) { return i.bairro; })));
  var REGIOES = sortPt(uniq(IMS.map(function (i) { return i.regiao; })));
  var FINALIDADES = uniq(['Residencial', 'Rural', 'Comercial'].concat(IMS.map(function (i) { return i.finalidade; })));
  var CARACTS = (D.site.caracteristicasFiltro || []).slice();

  function bairroCidade(b) { var im = IMS.filter(function (i) { return i.bairro === b; })[0]; return im ? im.cidade : ''; }

  /* ---------- estado ---------- */
  function vazio() {
    return { q: '', transacao: '', tipos: [], cidade: '', bairros: [], regiao: '', finalidade: '', precoMin: null, precoMax: null,
      quartos: 0, suites: 0, banheiros: 0, vagas: 0, vagasCobertas: 0, areaMin: null, areaMax: null, terrenoMin: null,
      financiamento: false, permuta: false, comFoto: false, condominio: false, caracts: [], codigo: '', categoria: '', ordem: '' };
  }
  var PARAMS = { q: 'q', transacao: 'transacao', cidade: 'cidade', regiao: 'regiao', finalidade: 'finalidade', precoMin: 'min', precoMax: 'max',
    quartos: 'quartos', suites: 'suites', banheiros: 'banheiros', vagas: 'vagas', vagasCobertas: 'cobertas', areaMin: 'amin', areaMax: 'amax',
    terrenoMin: 'tmin', codigo: 'codigo', categoria: 'cat', ordem: 'ordem' };
  var LISTAS = { tipos: 'tipo', bairros: 'bairro', caracts: 'carac' };
  var FLAGS = { financiamento: 'fin', permuta: 'permuta', comFoto: 'foto', condominio: 'cond' };
  var NUM = ['precoMin', 'precoMax', 'quartos', 'suites', 'banheiros', 'vagas', 'vagasCobertas', 'areaMin', 'areaMax', 'terrenoMin'];

  function fromURL(search) {
    var f = vazio(), p = new URLSearchParams(search || location.search);
    Object.keys(PARAMS).forEach(function (k) {
      var v = p.get(PARAMS[k]); if (v == null || v === '') return;
      f[k] = NUM.indexOf(k) > -1 ? (Number(v) || (k === 'precoMin' || k === 'precoMax' || k.indexOf('area') === 0 || k === 'terrenoMin' ? null : 0)) : v;
    });
    Object.keys(LISTAS).forEach(function (k) { var v = p.get(LISTAS[k]); if (v) f[k] = v.split('|').filter(Boolean); });
    Object.keys(FLAGS).forEach(function (k) { if (p.get(FLAGS[k]) === '1') f[k] = true; });
    if (f.transacao === 'comprar') f.transacao = 'venda';
    if (f.transacao === 'alugar') f.transacao = 'locacao';
    aplicarCategoria(f);
    return f;
  }
  function toQuery(f) {
    var p = new URLSearchParams();
    Object.keys(PARAMS).forEach(function (k) { var v = f[k]; if (v !== null && v !== '' && v !== 0 && v !== undefined) p.set(PARAMS[k], v); });
    Object.keys(LISTAS).forEach(function (k) { if (f[k] && f[k].length) p.set(LISTAS[k], f[k].join('|')); });
    Object.keys(FLAGS).forEach(function (k) { if (f[k]) p.set(FLAGS[k], '1'); });
    var s = p.toString();
    return s ? '?' + s : '';
  }
  function aplicarCategoria(f) {
    var cat = f.categoria && (D.site.categorias || {})[f.categoria];
    if (!cat) return;
    if (cat.tipos && !f.tipos.length) f.tipos = cat.tipos.slice();
    if (cat.finalidade && !f.finalidade) f.finalidade = cat.finalidade;
    if (cat.transacao) f.transacao = cat.transacao;
    f.categoria = '';
  }

  /* ---------- busca inteligente (linguagem natural) ---------- */
  var NUMPAL = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
  var STOP = ' a o e de da do das dos em no na nos nas com para pra por um uma ao aos que quero procuro procurando busco buscando preciso gostaria imovel imoveis tenha tem ter perto proximo proxima ou sem bairro cidade regiao valor preco r$ reais ate '.split(' ');
  var SINONIMOS = [
    ['churrasqueira', 'Churrasqueira'], ['churrasco', 'Churrasqueira'], ['ar condicionado', 'Ar condicionado'], ['ar-condicionado', 'Ar condicionado'],
    ['area de servico', 'Área de serviço'], ['armario de cozinha', 'Armário de cozinha'], ['armario embutido', 'Armário embutido'], ['armarios', 'Armário embutido'],
    ['closet', 'Closet'], ['copa', 'Copa'], ['cozinha americana', 'Cozinha americana'], ['dependencia de empregad', 'Dependência de empregados'],
    ['deposito', 'Depósito privativo no subsolo'], ['despensa', 'Despensa'], ['escritorio', 'Escritório'], ['wifi', 'Internet sem fio'], ['wi-fi', 'Internet sem fio'],
    ['internet', 'Internet sem fio'], ['jardim', 'Jardim'], ['lavabo', 'Lavabo'], ['lavanderia', 'Lavanderia'], ['piso de madeira', 'Piso de madeira'],
    ['piso frio', 'Piso frio'], ['piso laminado', 'Piso laminado'], ['laminado', 'Piso laminado'], ['quintal', 'Quintal'], ['sala de almoco', 'Sala de almoço'],
    ['sala de estar', 'Sala de estar'], ['sala de jantar', 'Sala de jantar'], ['sala de tv', 'Sala de TV'], ['salao de festas', 'Salão de festas'],
    ['telefone', 'Telefone'], ['terraco', 'Terraço'], ['varanda', 'Varanda'], ['sacada', 'Varanda'], ['wc de empregad', 'WC de empregados']
  ];
  var TIPOPAL = [
    ['apartamentos', 'Apartamento'], ['apartamento', 'Apartamento'], ['apto', 'Apartamento'], ['ap', 'Apartamento'], ['coberturas', 'Cobertura'], ['cobertura', 'Cobertura'],
    ['casas', 'Casa'], ['casa', 'Casa'], ['sobrado', 'Casa'], ['geminada', 'Casa'], ['chacaras', 'Chácara'], ['chacara', 'Chácara'], ['sitio', 'Chácara'], ['fazenda', 'Chácara'],
    ['lotes', 'Área'], ['lote', 'Área'], ['terrenos', 'Área'], ['terreno', 'Área'], ['area', 'Área']
  ];
  function locais() {
    var l = [];
    BAIRROS.forEach(function (b) { l.push({ a: norm(b), k: 'bairro', v: b }); });
    CIDADES.forEach(function (c) { l.push({ a: norm(c), k: 'cidade', v: c }); });
    REGIOES.forEach(function (r) { l.push({ a: norm(r), k: 'regiao', v: r }); });
    l.push({ a: 'bh', k: 'cidade', v: 'Belo Horizonte' }, { a: 'beaga', k: 'cidade', v: 'Belo Horizonte' }, { a: 'alvaro camargo', k: 'bairro', v: 'Álvaro Camargos' }, { a: 'padre eustaquio', k: 'bairro', v: 'Padre Eustáquio' });
    l = l.filter(function (x) { return x.v; });
    return l.sort(function (a, b) { return b.a.length - a.a.length; });
  }
  var LOCAIS = locais();

  function dinheiro(num, unid, transacao) {
    var s = String(num), v;
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) v = Number(s.replace(/\./g, ''));
    else v = Number(s.replace(/\./g, '').replace(',', '.'));
    if (isNaN(v)) return null;
    unid = unid || '';
    if (/^(mil|k)$/.test(unid)) v *= 1000;
    else if (/^(mi|milhao|milhoes|mm)$/.test(unid)) v *= 1000000;
    else if (v < 10000 && transacao !== 'locacao') v *= 1000;
    return Math.round(v);
  }

  function interpretar(texto) {
    var f = {}, chips = [];
    var s = ' ' + norm(texto).replace(/[?!;]/g, ' ').replace(/r\$\s*/g, ' ') + ' ';
    function tira(re) { s = s.replace(re, ' '); }
    var m;
    // código
    m = s.match(/\b(?:cod(?:igo)?|ref(?:erencia)?)\.?\s*:?\s*(\d{1,6})\b|#(\d{1,6})\b/);
    if (m) { f.codigo = m[1] || m[2]; tira(m[0]); }
    else if (/^\s*\d{1,4}\s*$/.test(s)) { f.codigo = s.trim(); s = ' '; }
    // transação
    if (/\b(alugar|aluguel|locacao|locar|alugo|alugado)\b/.test(s)) { f.transacao = 'locacao'; tira(/\b(para |pra )?(alugar|aluguel|locacao|locar|alugo|alugado)\b/g); }
    else if (/\b(comprar|compra|venda|a venda)\b/.test(s)) { f.transacao = 'venda'; tira(/\b(para |pra )?(comprar|compra|a venda|venda)\b/g); }
    // números por extenso
    s = s.replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis)\b(?=\s+(quartos?|suites?|banheiros?|vagas?|garagens?|dorm))/g, function (w) { return NUMPAL[w]; });
    function contagem(re, chave) {
      var mm = s.match(re); if (!mm) return;
      var n = Number(mm[2]); if (mm[1] && /mais de/.test(mm[1])) n += 1;
      f[chave] = n; tira(mm[0]);
    }
    contagem(/(no minimo |pelo menos |mais de |minimo )?(\d)\s*\+?\s*(ou mais )?(quartos?|qtos?|qts?|dormitorios?|dorms?)\b/, 'quartos');
    contagem(/(no minimo |pelo menos |mais de )?(\d)\s*\+?\s*(suites?)\b/, 'suites');
    contagem(/(no minimo |pelo menos |mais de )?(\d)\s*\+?\s*(banheiros?|banhos?|wcs?)\b/, 'banheiros');
    contagem(/(no minimo |pelo menos |mais de )?(\d)\s*\+?\s*(vagas?|garagens?)\b/, 'vagas');
    if (/\bcom suite\b/.test(s) && !f.suites) { f.suites = 1; tira(/\bcom suite\b/); }
    if (/\bcom (garagem|vaga)\b/.test(s) && !f.vagas) { f.vagas = 1; tira(/\bcom (garagem|vaga)\b/); }
    // área
    m = s.match(/(ate |menos de |no maximo |acima de |mais de |a partir de |minimo |no minimo )?(\d{2,5})\s*(m2|m²|metros quadrados|metros|mts|m)\b/);
    if (m) { if (m[1] && /ate|menos|maximo/.test(m[1])) f.areaMax = Number(m[2]); else f.areaMin = Number(m[2]); tira(m[0]); }
    // valores
    var NUMRE = '(\\d+(?:[.,]\\d+)*)\\s*(mil|k|milhoes|milhao|mi|mm)?\\b';
    m = s.match(new RegExp('entre\\s+' + NUMRE + '\\s+e\\s+' + NUMRE));
    if (m) { f.precoMin = dinheiro(m[1], m[2] || m[4], f.transacao); f.precoMax = dinheiro(m[3], m[4], f.transacao); tira(m[0]); }
    m = s.match(new RegExp('(ate|maximo|no maximo|abaixo de|menos de|por ate|valor maximo)\\s+(de\\s+)?' + NUMRE));
    if (m) { f.precoMax = dinheiro(m[3], m[4], f.transacao); tira(m[0]); }
    m = s.match(new RegExp('(a partir de|acima de|mais de|minimo|no minimo|desde)\\s+(de\\s+)?' + NUMRE));
    if (m) { f.precoMin = dinheiro(m[3], m[4], f.transacao); tira(m[0]); }
    m = s.match(/(\d+(?:[.,]\d+)*)\s*(mil|k|milhoes|milhao|mi)\b/);
    if (m && f.precoMax == null) { f.precoMax = dinheiro(m[1], m[2], f.transacao); tira(m[0]); }
    m = s.match(/\b(\d{1,3}(?:\.\d{3}){1,2})\b/);
    if (m && f.precoMax == null) { f.precoMax = dinheiro(m[1], '', f.transacao); tira(m[0]); }
    // características
    var car = [];
    SINONIMOS.forEach(function (p) {
      if (s.indexOf(' ' + p[0]) > -1) { if (car.indexOf(p[1]) < 0) car.push(p[1]); s = s.split(p[0]).join(' '); }
    });
    if (car.length) f.caracts = car;
    // opções
    if (/\b(financiamento|financiavel|financiar|financiado)\b/.test(s)) { f.financiamento = true; tira(/\b(aceita |que aceite |com )?(financiamento|financiavel|financiar|financiado)\b/g); }
    if (/\b(permuta|troca)\b/.test(s)) { f.permuta = true; tira(/\b(aceita |estuda |com )?(permuta|troca)\b/g); }
    if (/\bcondominio( fechado)?\b/.test(s)) { f.condominio = true; tira(/\b(em |de )?condominio( fechado)?\b/g); }
    if (/\b(rural|roca)\b/.test(s)) { f.finalidade = 'Rural'; tira(/\b(rural|roca)\b/g); }
    if (/\bcomercia(l|is)\b/.test(s)) { f.finalidade = 'Comercial'; tira(/\bcomercia(l|is)\b/g); }
    if (/\bresidencia(l|is)\b/.test(s)) { f.finalidade = 'Residencial'; tira(/\bresidencia(l|is)\b/g); }
    // locais (antes do tipo, para "parque das borboletas" etc.)
    var bairros = [];
    LOCAIS.forEach(function (l) {
      var re = new RegExp('(^|\\s)' + l.a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(s)?(?=\\s|$)');
      if (re.test(s)) {
        if (l.k === 'bairro') { if (bairros.indexOf(l.v) < 0) bairros.push(l.v); }
        else if (l.k === 'cidade') f.cidade = l.v;
        else f.regiao = l.v;
        s = s.replace(re, ' ');
      }
    });
    if (bairros.length) f.bairros = bairros;
    // tipos ("área privativa" não é terreno)
    var tipos = [];
    s = s.replace(/\barea (privativa|util|total|livre)\b/g, function (x) { return ' ' + x.replace(/^area /, 'ar3a '); });
    TIPOPAL.forEach(function (p) {
      var re = new RegExp('(^|\\s)' + p[0] + '(?=\\s|$)', 'g');
      if (re.test(s)) { if (tipos.indexOf(p[1]) < 0) tipos.push(p[1]); s = s.replace(re, ' '); }
    });
    s = s.replace(/ar3a /g, 'area ');
    if (tipos.length) f.tipos = tipos;
    // locais aproximados (erros de digitação)
    var resto = words(s).filter(function (w) { return STOP.indexOf(w) < 0 && w.length > 1; });
    if (!bairros.length && !f.cidade && resto.length) {
      for (var i = 0; i < LOCAIS.length; i++) {
        var l = LOCAIS[i], n = l.a.split(' ').length;
        for (var j = 0; j + n <= resto.length; j++) {
          var trecho = resto.slice(j, j + n).join(' ');
          if (trecho.length >= 5 && lev(trecho, l.a) <= (l.a.length > 9 ? 2 : 1)) {
            if (l.k === 'bairro') f.bairros = [l.v]; else if (l.k === 'cidade') f.cidade = l.v; else f.regiao = l.v;
            resto.splice(j, n); i = LOCAIS.length; break;
          }
        }
      }
    }
    f.q = resto.join(' ');
    return f;
  }

  /* ---------- correspondência ---------- */
  function preco(im, t) {
    if (t === 'locacao') return im.precoLocacao;
    if (t === 'venda') return im.precoVenda;
    return im.precoVenda != null ? im.precoVenda : im.precoLocacao;
  }
  function temCaract(im, c) {
    var n = norm(c);
    return im._car.some(function (x) { return x.indexOf(n) > -1; }) || im._desc.indexOf(n) > -1;
  }
  function pontuaToken(tok, lista) {
    var best = 0;
    for (var i = 0; i < lista.length; i++) {
      var w = lista[i];
      if (w === tok) return 3;
      if (w.indexOf(tok) === 0) { best = Math.max(best, 2.5); continue; }
      if (tok.length >= 4) {
        if (w.indexOf(tok) > -1) best = Math.max(best, 1.2);
        else if (tok.length >= 5 && w.length >= 4 && lev(tok, w.slice(0, tok.length)) <= 1) best = Math.max(best, 1.5);
        else if (w.length >= 5 && lev(tok, w) <= (tok.length > 7 ? 2 : 1)) best = Math.max(best, 1.5);
      }
    }
    return best;
  }
  function pontuacaoTexto(im, q) {
    var toks = words(q).filter(function (w) { return STOP.indexOf(w) < 0; });
    if (!toks.length) return 1;
    var total = 0;
    for (var i = 0; i < toks.length; i++) {
      var a = pontuaToken(toks[i], im._forte) * 2, b = pontuaToken(toks[i], im._fraco);
      var s = Math.max(a, b);
      if (!s) return 0;
      total += s;
    }
    return total;
  }

  function confere(im, f, skip) {
    skip = skip || {};
    if (!skip.transacao && f.transacao && (im.transacoes || []).indexOf(f.transacao) < 0) return false;
    if (!skip.tipos && f.tipos.length && f.tipos.indexOf(im.tipo) < 0) return false;
    if (!skip.cidade && f.cidade && im.cidade !== f.cidade) return false;
    if (!skip.bairros && f.bairros.length && f.bairros.indexOf(im.bairro) < 0) return false;
    if (!skip.regiao && f.regiao && im.regiao !== f.regiao) return false;
    if (!skip.finalidade && f.finalidade && im.finalidade !== f.finalidade) return false;
    if (!skip.preco) {
      var v = preco(im, f.transacao);
      if (f.precoMin && (v == null || v < f.precoMin)) return false;
      if (f.precoMax && (v == null || v > f.precoMax)) return false;
    }
    if (!skip.quartos && f.quartos && (im.quartos || 0) < f.quartos) return false;
    if (!skip.suites && f.suites && (im.suites || 0) < f.suites) return false;
    if (!skip.banheiros && f.banheiros && (im.banheiros || 0) < f.banheiros) return false;
    if (!skip.vagas && f.vagas && (im.vagas || 0) < f.vagas) return false;
    if (!skip.vagasCobertas && f.vagasCobertas && (im.vagasCobertas || 0) < f.vagasCobertas) return false;
    if (!skip.area) {
      if (f.areaMin && (im.areaPrincipal || 0) < f.areaMin) return false;
      if (f.areaMax && (!im.areaPrincipal || im.areaPrincipal > f.areaMax)) return false;
    }
    if (!skip.terreno && f.terrenoMin && (im.areaTerreno || 0) < f.terrenoMin) return false;
    if (!skip.financiamento && f.financiamento && !im.aceitaFinanciamento) return false;
    if (!skip.permuta && f.permuta && !im.estudaPermuta) return false;
    if (!skip.comFoto && f.comFoto && !(im.fotos && im.fotos.length)) return false;
    if (!skip.condominio && f.condominio && !im.emCondominio) return false;
    if (!skip.caracts && f.caracts.length && !f.caracts.every(function (c) { return temCaract(im, c); })) return false;
    if (!skip.codigo && f.codigo && codeKey(im.codigo) !== codeKey(f.codigo) && codeKey(im.id) !== codeKey(f.codigo)) return false;
    if (!skip.q && f.q && !pontuacaoTexto(im, f.q)) return false;
    return true;
  }

  function filtrar(f, skip) { return IMS.filter(function (im) { return confere(im, f, skip); }); }

  function ordenar(lista, f) {
    var ordem = f.ordem || (f.q ? 'relevancia' : 'recentes');
    var l = lista.slice();
    var rec = function (a, b) { return (b.cadastro || '').localeCompare(a.cadastro || '') || Number(codeKey(b.codigo)) - Number(codeKey(a.codigo)); };
    if (ordem === 'relevancia' && f.q) l.sort(function (a, b) { return pontuacaoTexto(b, f.q) - pontuacaoTexto(a, f.q) || rec(a, b); });
    else if (ordem === 'maior') l.sort(function (a, b) { return (preco(b, f.transacao) || 0) - (preco(a, f.transacao) || 0); });
    else if (ordem === 'menor') l.sort(function (a, b) { return (preco(a, f.transacao) || Infinity) - (preco(b, f.transacao) || Infinity); });
    else if (ordem === 'maior-area') l.sort(function (a, b) { return (b.areaPrincipal || 0) - (a.areaPrincipal || 0); });
    else if (ordem === 'menor-area') l.sort(function (a, b) { return (a.areaPrincipal || Infinity) - (b.areaPrincipal || Infinity); });
    else l.sort(rec);
    // imóveis vendidos sempre no fim da lista, em qualquer ordem
    return l.filter(function (im) { return !im.vendido; }).concat(l.filter(function (im) { return im.vendido; }));
  }

  /* ---------- rótulos dos filtros ativos ---------- */
  function rotulos(f) {
    var r = [];
    var fmtV = function (v) { return f.transacao === 'locacao' ? C.fmt(v) : C.fmtCurto(v); };
    if (f.q) r.push({ k: 'q', t: '“' + f.q + '”' });
    if (f.codigo) r.push({ k: 'codigo', t: 'Código ' + f.codigo });
    if (f.transacao) r.push({ k: 'transacao', t: f.transacao === 'locacao' ? 'Alugar' : f.transacao === 'temporada' ? 'Temporada' : 'Comprar' });
    f.tipos.forEach(function (t) { r.push({ k: 'tipos', v: t, t: t }); });
    if (f.cidade) r.push({ k: 'cidade', t: f.cidade });
    f.bairros.forEach(function (b) { r.push({ k: 'bairros', v: b, t: b }); });
    if (f.regiao) r.push({ k: 'regiao', t: 'Região ' + f.regiao });
    if (f.finalidade) r.push({ k: 'finalidade', t: f.finalidade });
    if (f.precoMin && f.precoMax) r.push({ k: 'preco', t: fmtV(f.precoMin) + ' a ' + fmtV(f.precoMax) });
    else if (f.precoMin) r.push({ k: 'preco', t: 'A partir de ' + fmtV(f.precoMin) });
    else if (f.precoMax) r.push({ k: 'preco', t: 'Até ' + fmtV(f.precoMax) });
    if (f.quartos) r.push({ k: 'quartos', t: f.quartos + '+ quartos' });
    if (f.suites) r.push({ k: 'suites', t: f.suites + '+ ' + (f.suites > 1 ? 'suítes' : 'suíte') });
    if (f.banheiros) r.push({ k: 'banheiros', t: f.banheiros + '+ banheiros' });
    if (f.vagas) r.push({ k: 'vagas', t: f.vagas + '+ vagas' });
    if (f.vagasCobertas) r.push({ k: 'vagasCobertas', t: f.vagasCobertas + '+ vagas cobertas' });
    if (f.areaMin || f.areaMax) r.push({ k: 'area', t: f.areaMin && f.areaMax ? f.areaMin + ' a ' + f.areaMax + ' m²' : f.areaMin ? 'Área a partir de ' + f.areaMin + ' m²' : 'Área até ' + f.areaMax + ' m²' });
    if (f.terrenoMin) r.push({ k: 'terreno', t: 'Terreno a partir de ' + f.terrenoMin + ' m²' });
    if (f.financiamento) r.push({ k: 'financiamento', t: 'Aceita financiamento' });
    if (f.permuta) r.push({ k: 'permuta', t: 'Estuda permuta' });
    if (f.comFoto) r.push({ k: 'comFoto', t: 'Com foto' });
    if (f.condominio) r.push({ k: 'condominio', t: 'Em condomínio' });
    f.caracts.forEach(function (c) { r.push({ k: 'caracts', v: c, t: c }); });
    return r;
  }
  function remover(f, k, v) {
    var g = JSON.parse(JSON.stringify(f));
    if (k === 'preco') { g.precoMin = null; g.precoMax = null; }
    else if (k === 'area') { g.areaMin = null; g.areaMax = null; }
    else if (k === 'terreno') g.terrenoMin = null;
    else if (Array.isArray(g[k])) g[k] = v == null ? [] : g[k].filter(function (x) { return x !== v; });
    else if (typeof g[k] === 'boolean') g[k] = false;
    else if (typeof g[k] === 'number') g[k] = 0;
    else g[k] = '';
    return g;
  }
  function mesclar(base, parcial) {
    var g = JSON.parse(JSON.stringify(base));
    Object.keys(parcial).forEach(function (k) { if (parcial[k] !== undefined) g[k] = parcial[k]; });
    return g;
  }

  /* ---------- autocompletar ---------- */
  function sugestoes(texto) {
    var t = norm(texto);
    if (t.length < 2) return [];
    var out = [];
    // cada palavra digitada precisa casar com uma palavra do nome (início ou pequeno erro de digitação)
    var bate = function (alvo) {
      var a = norm(alvo); if (a.indexOf(t) > -1) return true;
      var ws = a.split(' ');
      return t.split(' ').filter(function (x) { return STOP.indexOf(x) < 0; }).every(function (tk) {
        return ws.some(function (w) {
          if (w.indexOf(tk) === 0) return true;
          if (tk.length < 4) return false;
          return lev(tk, w.slice(0, tk.length)) <= 1 || lev(tk, w) <= (tk.length >= 7 ? 2 : 1);
        });
      });
    };
    BAIRROS.forEach(function (b) { if (bate(b)) out.push({ g: 'Bairros', t: b, d: bairroCidade(b), n: IMS.filter(function (i) { return i.bairro === b; }).length, href: ROOT + 'imoveis.html' + toQuery(mesclar(vazio(), { bairros: [b] })) }); });
    CIDADES.forEach(function (c) { if (bate(c)) out.push({ g: 'Cidades', t: c, d: 'MG', n: IMS.filter(function (i) { return i.cidade === c; }).length, href: ROOT + 'imoveis.html' + toQuery(mesclar(vazio(), { cidade: c })) }); });
    TIPOS.forEach(function (tp) { var n = IMS.filter(function (i) { return i.tipo === tp; }).length; if (n && bate(tp)) out.push({ g: 'Tipos', t: tp, n: n, href: ROOT + 'imoveis.html' + toQuery(mesclar(vazio(), { tipos: [tp] })) }); });
    var ims = IMS.map(function (im) {
      var sc = /^\d+$/.test(t) ? (codeKey(im.codigo) === codeKey(t) ? 10 : 0) : pontuacaoTexto(im, texto);
      return { im: im, sc: sc };
    }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 4);
    ims.forEach(function (x) { out.push({ g: 'Imóveis', t: x.im.titulo, d: 'Cód. ' + x.im.codigo + ' · ' + C.local(x.im), img: C.src(x.im.fotos[0], ROOT), preco: C.precoInfo(x.im).valor, href: ROOT + x.im.url }); });
    return out.slice(0, 10);
  }

  function autocompletar(input, aoEnviar) {
    var box = document.createElement('div');
    box.className = 'ac'; box.id = input.id + '-ac'; box.setAttribute('role', 'listbox'); box.hidden = true;
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', box.id);
    input.parentNode.appendChild(box);
    var itens = [], ativo = -1;
    function fecha() { box.hidden = true; input.setAttribute('aria-expanded', 'false'); ativo = -1; }
    function desenha() {
      var v = input.value.trim();
      itens = sugestoes(v);
      if (!v || v.length < 2) { fecha(); return; }
      var interp = interpretar(v), r = rotulos(mesclar(vazio(), interp)).filter(function (x) { return x.k !== 'q'; });
      var html = '', grupo = '';
      if (r.length) html += '<div class="ac__entendi">' + C.icon('sparkle') + '<span>Busca inteligente:</span> ' + r.map(function (x) { return '<span class="chip chip--mini">' + C.esc(x.t) + '</span>'; }).join('') + '</div>';
      itens.forEach(function (s, i) {
        if (s.g !== grupo) { grupo = s.g; html += '<div class="ac__grupo">' + s.g + '</div>'; }
        html += '<a class="ac__item" role="option" id="' + box.id + '-' + i + '" href="' + C.esc(s.href) + '">' +
          (s.img ? '<img src="' + C.esc(s.img) + '" alt="" width="56" height="42" loading="lazy">' : '<span class="ac__ic">' + C.icon(s.g === 'Imóveis' ? 'home' : s.g === 'Tipos' ? 'building' : 'pin') + '</span>') +
          '<span class="ac__txt"><strong>' + C.esc(s.t) + '</strong>' + (s.d ? '<small>' + C.esc(s.d) + '</small>' : '') + '</span>' +
          (s.n != null ? '<span class="ac__n">' + C.plural(s.n, 'imóvel', 'imóveis') + '</span>' : s.preco ? '<span class="ac__n">' + C.fmt(s.preco) + '</span>' : '') + '</a>';
      });
      var total = filtrar(mesclar(vazio(), interp)).length;
      html += '<button type="button" class="ac__todos" data-ac-enviar>' + C.icon('search') + 'Ver ' + C.plural(total, 'resultado', 'resultados') + ' para “' + C.esc(v) + '”</button>';
      box.innerHTML = html; box.hidden = false; input.setAttribute('aria-expanded', 'true'); ativo = -1;
    }
    function marca(i) {
      var els = box.querySelectorAll('.ac__item');
      els.forEach(function (e) { e.classList.remove('is-ativo'); e.removeAttribute('aria-selected'); });
      ativo = Math.max(-1, Math.min(i, els.length - 1));
      if (ativo > -1) { els[ativo].classList.add('is-ativo'); els[ativo].setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', els[ativo].id); els[ativo].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    }
    input.addEventListener('input', desenha);
    input.addEventListener('focus', function () { if (input.value.trim().length >= 2) desenha(); });
    input.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); marca(ativo + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); marca(ativo - 1); }
      else if (e.key === 'Escape') { fecha(); }
      else if (e.key === 'Enter' && ativo > -1) { e.preventDefault(); box.querySelectorAll('.ac__item')[ativo].click(); }
    });
    box.addEventListener('click', function (e) { if (e.target.closest('[data-ac-enviar]')) { fecha(); aoEnviar(input.value); } });
    document.addEventListener('click', function (e) { if (!box.contains(e.target) && e.target !== input) fecha(); });
    return { fecha: fecha };
  }

  function irParaBusca(texto, base) {
    var interp = interpretar(texto);
    if (interp.codigo && !interp.q && Object.keys(interp).length <= 2) {
      var im = IMS.filter(function (i) { return codeKey(i.codigo) === codeKey(interp.codigo) || codeKey(i.id) === codeKey(interp.codigo); })[0];
      if (im) { location.href = ROOT + (im.href || im.url); return; }
    }
    location.href = ROOT + 'imoveis.html' + toQuery(mesclar(base || vazio(), interp));
  }

  /* ---------- busca da página inicial ---------- */
  function iniciarHome() {
    var form = document.getElementById('busca-home');
    if (!form) return;
    // abas
    var abas = form.querySelectorAll('[role="tab"]');
    abas.forEach(function (a) {
      a.addEventListener('click', function () { ativaAba(a); });
      a.addEventListener('keydown', function (e) {
        var i = Array.prototype.indexOf.call(abas, a);
        if (e.key === 'ArrowRight') { e.preventDefault(); ativaAba(abas[(i + 1) % abas.length], true); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); ativaAba(abas[(i - 1 + abas.length) % abas.length], true); }
      });
    });
    function ativaAba(a, foco) {
      abas.forEach(function (x) { var on = x === a; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
      if (foco) a.focus();
      atualizaContagem();
    }
    // painel 1: campos
    var p = {
      transacao: form.querySelector('[name="transacao"]'), tipo: form.querySelector('[name="tipo"]'), cidade: form.querySelector('[name="cidade"]'),
      bairro: form.querySelector('[name="bairro"]'), quartos: form.querySelector('[name="quartos"]'), max: form.querySelector('[name="max"]')
    };
    function opcoesValor() {
      var loc = form.querySelector('[name="transacao"]:checked').value === 'locacao';
      var faixas = loc ? D.site.faixasLocacao : D.site.faixasVenda;
      var atual = p.max.value;
      p.max.innerHTML = '<option value="">Qualquer valor</option>' + faixas.map(function (v) { return '<option value="' + v + '">Até ' + (loc ? C.fmt(v) : C.fmtCurto(v)) + '</option>'; }).join('');
      if (faixas.indexOf(Number(atual)) > -1) p.max.value = atual;
    }
    function opcoesBairro() {
      var c = p.cidade.value, atual = p.bairro.value;
      var bs = BAIRROS.filter(function (b) { return !c || bairroCidade(b) === c; });
      p.bairro.innerHTML = '<option value="">Todos os bairros</option>' + bs.map(function (b) { return '<option>' + C.esc(b) + '</option>'; }).join('');
      if (bs.indexOf(atual) > -1) p.bairro.value = atual;
    }
    function estadoCampos() {
      var f = vazio();
      f.transacao = form.querySelector('[name="transacao"]:checked').value;
      if (p.tipo.value) f.tipos = p.tipo.value.split('|');
      f.cidade = p.cidade.value; if (p.bairro.value) f.bairros = [p.bairro.value];
      f.quartos = Number(p.quartos.value) || 0; f.precoMax = Number(p.max.value) || null;
      return f;
    }
    var intel = form.querySelector('#busca-intel'), cod = form.querySelector('#busca-cod');
    var btn = form.querySelector('[data-busca-btn]'), saida = form.querySelector('[data-busca-saida]');
    function abaAtiva() { return form.querySelector('[role="tab"][aria-selected="true"]').getAttribute('data-aba'); }
    function atualizaContagem() {
      var a = abaAtiva(), n, txt;
      if (a === 'campos') { n = filtrar(estadoCampos()).length; txt = n ? 'Ver ' + C.plural(n, 'imóvel', 'imóveis') : 'Nenhum imóvel com esses filtros'; }
      else if (a === 'intel') {
        var v = intel.value.trim(); var interp = interpretar(v); var f = mesclar(vazio(), interp);
        n = filtrar(f).length; txt = v ? (n ? 'Ver ' + C.plural(n, 'imóvel', 'imóveis') : 'Buscar mesmo assim') : 'Buscar';
        var r = rotulos(f);
        saida.innerHTML = v && r.length ? '<span class="entendi__rot">Entendi:</span> ' + r.map(function (x) { return '<span class="chip chip--mini">' + C.esc(x.t) + '</span>'; }).join(' ') : '';
      } else {
        var c = cod.value.trim(); var im = c && IMS.filter(function (i) { return codeKey(i.codigo) === codeKey(c) || codeKey(i.id) === codeKey(c); })[0];
        var res = form.querySelector('[data-cod-res]');
        if (!c) { res.innerHTML = ''; txt = 'Ir para o imóvel'; }
        else if (im) { res.innerHTML = '<a class="codres" href="' + ROOT + (im.href || im.url) + '"><img src="' + C.esc(C.src(im.fotos[0], ROOT)) + '" alt="" width="72" height="54"><span><strong>' + C.esc(im.titulo) + '</strong><small>' + C.esc(C.local(im)) + ' · ' + C.fmt(C.precoInfo(im).valor) + '</small></span></a>'; txt = 'Ir para o imóvel ' + im.codigo; }
        else { res.innerHTML = '<p class="codres codres--nada">Nenhum imóvel com o código ' + C.esc(c) + '. Confira o número ou use a busca inteligente.</p>'; txt = 'Ir para o imóvel'; }
      }
      btn.querySelector('span').textContent = txt;
    }
    form.addEventListener('change', function (e) {
      if (e.target.name === 'transacao') opcoesValor();
      if (e.target.name === 'cidade') opcoesBairro();
      atualizaContagem();
    });
    intel.addEventListener('input', atualizaContagem);
    cod.addEventListener('input', atualizaContagem);
    form.querySelectorAll('[data-exemplo]').forEach(function (b) { b.addEventListener('click', function () { intel.value = b.textContent.trim(); intel.focus(); atualizaContagem(); }); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = abaAtiva();
      if (a === 'campos') location.href = ROOT + 'imoveis.html' + toQuery(estadoCampos());
      else if (a === 'intel') irParaBusca(intel.value);
      else {
        var c = cod.value.trim(); if (!c) { cod.focus(); return; }
        var im = IMS.filter(function (i) { return codeKey(i.codigo) === codeKey(c) || codeKey(i.id) === codeKey(c); })[0];
        location.href = im ? ROOT + (im.href || im.url) : ROOT + 'imoveis.html?codigo=' + encodeURIComponent(c);
      }
    });
    opcoesValor(); opcoesBairro(); atualizaContagem();
  }

  /* ---------- página de listagem ---------- */
  var POR_PAGINA = 12;
  function iniciarLista() {
    var res = document.getElementById('resultados');
    if (!res) return;
    var f = fromURL(), pagina = 1, vista = 'grade';
    try { vista = localStorage.getItem('dga-vista') || 'grade'; } catch (e) { /* armazenamento indisponível */ }
    var painel = document.getElementById('filtros');
    var q = document.getElementById('busca-lista');
    var nota = document.getElementById('busca-nota');

    // monta controles estáticos
    function seg(nome, vals, rot) {
      return '<div class="seg" role="radiogroup" aria-label="' + rot + '">' + vals.map(function (v) {
        return '<button type="button" role="radio" data-f="' + nome + '" data-v="' + v[0] + '" aria-checked="false">' + v[1] + '</button>';
      }).join('') + '</div>';
    }
    var nums = [[0, 'Todos'], [1, '1+'], [2, '2+'], [3, '3+'], [4, '4+']];
    var gTrans = painel.querySelector('[data-grupo="transacao"]');
    if (gTrans) gTrans.innerHTML = seg('transacao', [['', 'Todos'], ['venda', 'Comprar'], ['locacao', 'Alugar']], 'Transação');
    ['quartos', 'suites', 'banheiros', 'vagas', 'vagasCobertas'].forEach(function (k) {
      var el = painel.querySelector('[data-grupo="' + k + '"]'); if (el) el.innerHTML = seg(k, nums, el.getAttribute('data-rotulo'));
    });
    function checks(nome, lista, el) {
      el.innerHTML = lista.map(function (v) {
        return '<label class="ck"><input type="checkbox" data-f="' + nome + '" value="' + C.esc(v) + '"><span class="ck__box">' + C.icon('check') + '</span><span class="ck__t">' + C.esc(v) + '</span><span class="ck__n"></span></label>';
      }).join('');
    }
    checks('tipos', TIPOS, painel.querySelector('[data-grupo="tipos"]'));
    checks('finalidade', FINALIDADES, painel.querySelector('[data-grupo="finalidade"]'));
    checks('caracts', CARACTS, painel.querySelector('[data-grupo="caracts"]'));
    var selCidade = painel.querySelector('[name="cidade"]'), selRegiao = painel.querySelector('[name="regiao"]');
    var boxBairros = painel.querySelector('[data-grupo="bairros"]');
    var selMin = painel.querySelector('[name="precoMin"]'), selMax = painel.querySelector('[name="precoMax"]');

    function opcoesPreco() {
      var loc = f.transacao === 'locacao', faixas = loc ? D.site.faixasLocacao : D.site.faixasVenda;
      var rot = function (v) { return loc ? C.fmt(v) : C.fmtCurto(v); };
      selMin.innerHTML = '<option value="">Mínimo</option>' + faixas.map(function (v) { return '<option value="' + v + '">' + rot(v) + '</option>'; }).join('');
      selMax.innerHTML = '<option value="">Máximo</option>' + faixas.map(function (v) { return '<option value="' + v + '">' + rot(v) + '</option>'; }).join('');
      [['precoMin', selMin], ['precoMax', selMax]].forEach(function (x) {
        var v = f[x[0]]; if (v && !x[1].querySelector('option[value="' + v + '"]')) x[1].insertAdjacentHTML('beforeend', '<option value="' + v + '">' + rot(v) + '</option>');
        x[1].value = v || '';
      });
    }

    function sincroniza() {
      // segmentados
      painel.querySelectorAll('.seg [data-f]').forEach(function (b) {
        var k = b.getAttribute('data-f'), v = b.getAttribute('data-v');
        var atual = String(f[k] || (k === 'transacao' ? '' : 0));
        b.setAttribute('aria-checked', String(atual === v));
        var o = {}; o[k] = k === 'transacao' ? v : Number(v);
        if (k === 'transacao') { o.precoMin = null; o.precoMax = null; }
        var n = v === '' || v === '0' ? null : filtrar(mesclar(f, o)).length;
        b.disabled = n === 0 && atual !== v;
        b.title = n == null ? '' : C.plural(n, 'imóvel', 'imóveis');
      });
      // checkboxes com contagem
      painel.querySelectorAll('input[type="checkbox"][data-f]').forEach(function (i) {
        var k = i.getAttribute('data-f'), v = i.value, on, n;
        if (k === 'finalidade') { on = f.finalidade === v; n = filtrar(mesclar(f, { finalidade: v })).length; }
        else if (k === 'tipos') { on = f.tipos.indexOf(v) > -1; n = filtrar(mesclar(f, { tipos: [v] })).length; }
        else if (k === 'caracts') { on = f.caracts.indexOf(v) > -1; n = filtrar(mesclar(f, { caracts: uniq(f.caracts.concat([v])) })).length; }
        else if (k === 'bairros') { on = f.bairros.indexOf(v) > -1; n = filtrar(mesclar(f, { bairros: [v] })).length; }
        else { on = !!f[k]; var o = {}; o[k] = true; n = filtrar(mesclar(f, o)).length; }
        i.checked = on;
        var lab = i.closest('.ck'); lab.querySelector('.ck__n').textContent = n;
        lab.classList.toggle('is-zero', n === 0 && !on); i.disabled = n === 0 && !on;
      });
      // cidade e região
      selCidade.innerHTML = '<option value="">Todas as cidades</option>' + CIDADES.map(function (c) {
        var n = filtrar(mesclar(f, { cidade: c, bairros: [] })).length;
        return '<option value="' + C.esc(c) + '"' + (n ? '' : ' disabled') + '>' + C.esc(c) + ' (' + n + ')</option>';
      }).join('');
      selCidade.value = f.cidade;
      selRegiao.innerHTML = '<option value="">Todas as regiões</option>' + REGIOES.map(function (r) {
        var n = filtrar(mesclar(f, { regiao: r })).length;
        return '<option value="' + C.esc(r) + '"' + (n ? '' : ' disabled') + '>' + C.esc(r) + ' (' + n + ')</option>';
      }).join('');
      selRegiao.value = f.regiao;
      // bairros (dependentes da cidade)
      var bs = BAIRROS.filter(function (b) { return !f.cidade || bairroCidade(b) === f.cidade; });
      checks('bairros', bs, boxBairros);
      boxBairros.querySelectorAll('input').forEach(function (i) {
        var v = i.value, on = f.bairros.indexOf(v) > -1, n = filtrar(mesclar(f, { bairros: [v] })).length;
        i.checked = on; i.closest('.ck').querySelector('.ck__n').textContent = n; i.disabled = !n && !on; i.closest('.ck').classList.toggle('is-zero', !n && !on);
        i.closest('.ck').querySelector('.ck__t').insertAdjacentHTML('beforeend', ' <small>' + C.esc(bairroCidade(v)) + '</small>');
      });
      opcoesPreco();
      ['areaMin', 'areaMax', 'terrenoMin', 'codigo'].forEach(function (k) { var el = painel.querySelector('[name="' + k + '"]'); if (el && document.activeElement !== el) el.value = f[k] || ''; });
      // contadores dos grupos
      painel.querySelectorAll('[data-conta]').forEach(function (el) {
        var ks = el.getAttribute('data-conta').split(','), n = 0;
        ks.forEach(function (k) { var v = f[k]; if (Array.isArray(v)) n += v.length; else if (v) n += 1; });
        el.textContent = n || ''; el.hidden = !n;
      });
    }

    function desenhaChips(lista) {
      var r = rotulos(f), el = document.getElementById('chips');
      el.innerHTML = r.map(function (x, i) { return '<button type="button" class="chip" data-chip="' + i + '" aria-label="Remover filtro ' + C.esc(x.t) + '">' + C.esc(x.t) + C.icon('close') + '</button>'; }).join('') +
        (r.length > 1 ? '<button type="button" class="chip chip--limpar" data-limpar>Limpar filtros</button>' : '');
      el.hidden = !r.length;
      el.querySelectorAll('[data-chip]').forEach(function (b) {
        b.addEventListener('click', function () { var x = r[Number(b.getAttribute('data-chip'))]; f = remover(f, x.k, x.v); pagina = 1; aplica(); });
      });
      var lb = el.querySelector('[data-limpar]'); if (lb) lb.addEventListener('click', limpa);
      var nf = document.getElementById('n-filtros'); if (nf) { nf.textContent = r.length || ''; nf.hidden = !r.length; }
    }

    function vazioHTML() {
      var r = rotulos(f);
      var opc = r.map(function (x) { return { x: x, n: filtrar(remover(f, x.k, x.v)).length }; }).filter(function (o) { return o.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4);
      return '<div class="vazio"><div class="vazio__ic">' + C.icon('search') + '</div><h2>Nenhum imóvel com todos esses filtros</h2>' +
        (opc.length ? '<p>Tente remover um deles:</p><div class="vazio__opc">' + opc.map(function (o, i) { return '<button type="button" class="btn btn--linha" data-relaxa="' + i + '">Sem “' + C.esc(o.x.t) + '” <span>' + C.plural(o.n, 'imóvel', 'imóveis') + '</span></button>'; }).join('') + '</div>' : '<p>Revise os filtros ou fale com a gente: encontramos o imóvel para você.</p>') +
        '<div class="vazio__acoes"><button type="button" class="btn btn--sec" data-limpar-tudo>Limpar todos os filtros</button><a class="btn btn--wa" href="' + window.DGAapp.wa('Olá! Procuro um imóvel com estas características: ' + r.map(function (x) { return x.t; }).join(', ')) + '" target="_blank" rel="noopener">' + C.icon('whatsapp') + 'Pedir ajuda no WhatsApp</a></div></div>';
    }

    function aplica(semURL) {
      var lista = ordenar(filtrar(f), f);
      var total = lista.length;
      document.getElementById('total').textContent = C.plural(total, 'imóvel encontrado', 'imóveis encontrados');
      var vis = lista.slice(0, pagina * POR_PAGINA);
      res.className = 'grade-imoveis' + (vista === 'lista' ? ' is-lista' : '');
      if (!total) {
        res.innerHTML = vazioHTML();
        var r = rotulos(f);
        var opc = r.map(function (x) { return { x: x, n: filtrar(remover(f, x.k, x.v)).length }; }).filter(function (o) { return o.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4);
        res.querySelectorAll('[data-relaxa]').forEach(function (b) { b.addEventListener('click', function () { var o = opc[Number(b.getAttribute('data-relaxa'))]; f = remover(f, o.x.k, o.x.v); aplica(); }); });
        res.querySelector('[data-limpar-tudo]').addEventListener('click', limpa);
      } else {
        res.innerHTML = vis.map(function (im) { return C.card(im, { root: ROOT, transacao: f.transacao, variante: vista === 'lista' ? 'largo' : '' }); }).join('');
      }
      var mais = document.getElementById('carregar-mais');
      mais.hidden = vis.length >= total;
      mais.querySelector('span').textContent = 'Mostrar mais ' + Math.min(POR_PAGINA, total - vis.length) + ' de ' + (total - vis.length);
      var ordSel = document.getElementById('ordem');
      var temRel = !!f.q;
      ordSel.querySelector('option[value="relevancia"]').hidden = !temRel;
      ordSel.value = f.ordem || (temRel ? 'relevancia' : 'recentes');
      document.querySelectorAll('[data-vista]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-vista') === vista)); });
      desenhaChips(); sincroniza();
      if (document.activeElement !== q) q.value = f.q || '';
      var bf = document.getElementById('ver-resultados'); if (bf) bf.textContent = total ? 'Ver ' + C.plural(total, 'imóvel', 'imóveis') : 'Nenhum imóvel';
      if (!semURL) history.replaceState(null, '', location.pathname + toQuery(f) + location.hash);
      document.title = (total ? C.plural(total, 'imóvel', 'imóveis') + ' ' : '') + 'à venda | DGA Imóveis';
      window.DGAapp && window.DGAapp.atualiza(res);
    }
    function limpa() { var o = f.ordem; f = vazio(); f.ordem = o; pagina = 1; nota.hidden = true; aplica(); }

    // eventos do painel
    painel.addEventListener('click', function (e) {
      var b = e.target.closest('.seg [data-f]'); if (!b) return;
      var k = b.getAttribute('data-f'), v = b.getAttribute('data-v');
      f[k] = k === 'transacao' ? v : Number(v);
      if (k === 'transacao') { f.precoMin = null; f.precoMax = null; }
      pagina = 1; aplica();
    });
    painel.addEventListener('change', function (e) {
      var t = e.target, k = t.getAttribute('data-f') || t.name;
      if (t.type === 'checkbox') {
        if (k === 'finalidade') f.finalidade = t.checked ? t.value : '';
        else if (Array.isArray(f[k])) f[k] = t.checked ? uniq(f[k].concat([t.value])) : f[k].filter(function (x) { return x !== t.value; });
        else f[k] = t.checked;
      } else if (k === 'cidade') { f.cidade = t.value; f.bairros = f.bairros.filter(function (b) { return !t.value || bairroCidade(b) === t.value; }); }
      else if (k === 'regiao') f.regiao = t.value;
      else if (k === 'precoMin' || k === 'precoMax') {
        f[k] = Number(t.value) || null;
        if (f.precoMin && f.precoMax && f.precoMin > f.precoMax) { var tmp = f.precoMin; f.precoMin = f.precoMax; f.precoMax = tmp; }
      }
      else if (k === 'areaMin' || k === 'areaMax' || k === 'terrenoMin') f[k] = Number(t.value) || null;
      else if (k === 'codigo') f.codigo = t.value.trim();
      else return;
      pagina = 1; aplica();
    });
    var filtroCar = painel.querySelector('[data-filtra-caracts]');
    if (filtroCar) filtroCar.addEventListener('input', function () {
      var t = norm(filtroCar.value);
      painel.querySelectorAll('[data-grupo="caracts"] .ck').forEach(function (l) { l.hidden = t && norm(l.textContent).indexOf(t) < 0; });
    });
    document.getElementById('ordem').addEventListener('change', function (e) { f.ordem = e.target.value; aplica(); });
    document.querySelectorAll('[data-vista]').forEach(function (b) {
      b.addEventListener('click', function () { vista = b.getAttribute('data-vista'); try { localStorage.setItem('dga-vista', vista); } catch (er) { /* sem armazenamento */ } aplica(true); });
    });
    document.getElementById('carregar-mais').addEventListener('click', function () { pagina++; aplica(true); });

    // busca da listagem (inteligente)
    var formQ = document.getElementById('form-busca-lista');
    function enviaBusca(texto) {
      var interp = interpretar(texto);
      var base = mesclar(f, { q: '' });
      f = mesclar(base, interp); pagina = 1;
      var r = rotulos(mesclar(vazio(), interp)).filter(function (x) { return x.k !== 'q'; });
      if (r.length) { nota.innerHTML = C.icon('sparkle') + '<span>Busca inteligente aplicou: ' + r.map(function (x) { return '<strong>' + C.esc(x.t) + '</strong>'; }).join(', ') + '. Ajuste nos filtros quando quiser.</span>'; nota.hidden = false; }
      else nota.hidden = true;
      ac.fecha(); aplica();
    }
    var ac = autocompletar(q, enviaBusca);
    formQ.addEventListener('submit', function (e) { e.preventDefault(); enviaBusca(q.value); });

    // painel no celular
    var abre = document.getElementById('abrir-filtros'), fecha = document.querySelectorAll('[data-fechar-filtros]');
    function painelMovel(on) {
      document.body.classList.toggle('filtros-abertos', on);
      abre.setAttribute('aria-expanded', String(on));
      if (on) painel.querySelector('button, input, select').focus(); else abre.focus();
    }
    abre.addEventListener('click', function () { painelMovel(true); });
    fecha.forEach(function (b) { b.addEventListener('click', function () { painelMovel(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('filtros-abertos')) painelMovel(false); });

    window.addEventListener('popstate', function () { f = fromURL(); aplica(true); });
    aplica(true);
  }

  window.DGAbusca = { interpretar: interpretar, filtrar: filtrar, ordenar: ordenar, fromURL: fromURL, toQuery: toQuery, vazio: vazio, mesclar: mesclar, rotulos: rotulos, autocompletar: autocompletar, irParaBusca: irParaBusca, norm: norm };

  document.addEventListener('DOMContentLoaded', function () {
    iniciarHome(); iniciarLista();
    // busca rápida do cabeçalho
    var hq = document.getElementById('busca-rapida-input');
    if (hq) {
      autocompletar(hq, function (v) { irParaBusca(v); });
      document.getElementById('busca-rapida-form').addEventListener('submit', function (e) { e.preventDefault(); irParaBusca(hq.value); });
    }
  });
})();
