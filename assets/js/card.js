/* DGA Imóveis — renderização compartilhada de cards (usada pelo gerador e pelo navegador) */
(function (root) {
  'use strict';

  var MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return MAP[c]; }); }

  function fmt(n) {
    if (n == null || n === '') return '';
    return 'R$ ' + Math.round(Number(n)).toLocaleString('pt-BR');
  }
  // área no padrão brasileiro: 101,5 m²
  function m2(n) { return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' m²'; }
  function fmtCurto(n) {
    if (n == null) return '';
    if (n >= 1000000) return 'R$ ' + (n / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + (n >= 2000000 ? ' milhões' : ' milhão');
    if (n >= 1000) return 'R$ ' + (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return fmt(n);
  }
  // Os ícones são desenhados direto em cada página (sem <use> apontando para um sprite):
  // assim aparecem inteiros e do tamanho certo em qualquer navegador, inclusive Safari/iPhone.
  var ICONES = null;
  function usarIcones(m) { ICONES = m; }
  function icon(id, cls) {
    var m = ICONES || root.DGAicones || {};
    var corpo = m[id] != null ? m[id] : '<use href="#i-' + id + '" width="24" height="24"></use>';
    return '<svg class="i' + (cls ? ' ' + cls : '') + ' i-' + id + '" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' + corpo + '</svg>';
  }
  function plural(n, s, p) { return n + ' ' + (n === 1 ? s : p); }

  function transacaoLabel(im) {
    var t = im.transacoes || [];
    if (t.indexOf('venda') > -1 && t.indexOf('locacao') > -1) return 'Venda e locação';
    if (t.indexOf('locacao') > -1) return 'Locação';
    if (t.indexOf('temporada') > -1) return 'Temporada';
    return 'Venda';
  }

  /* Preço principal conforme a transação escolhida no filtro */
  function precoInfo(im, transacao) {
    var venda = im.precoVenda, loc = im.precoLocacao;
    if (transacao === 'locacao' && loc) return { valor: loc, rotulo: 'Locação', sufixo: '/mês', secundario: venda ? 'Venda ' + fmt(venda) : '' };
    if (venda) return { valor: venda, rotulo: 'Venda', sufixo: '', secundario: loc ? 'Locação ' + fmt(loc) + '/mês' : '' };
    if (loc) return { valor: loc, rotulo: 'Locação', sufixo: '/mês', secundario: '' };
    return { valor: null, rotulo: '', sufixo: '', secundario: 'Consulte o valor' };
  }

  function local(im) {
    return [im.bairro, im.cidade].filter(Boolean).join(', ') + (im.uf ? ' - ' + im.uf : '');
  }

  function specs(im) {
    var out = [];
    if (im.areaPrincipal) out.push({ i: 'area', v: m2(im.areaPrincipal), t: 'Área' });
    if (im.quartos) out.push({ i: 'bed', v: String(im.quartos), t: plural(im.quartos, 'quarto', 'quartos') + (im.suites ? ', ' + plural(im.suites, 'suíte', 'suítes') : '') });
    if (im.banheiros) out.push({ i: 'bath', v: String(im.banheiros), t: plural(im.banheiros, 'banheiro', 'banheiros') });
    if (im.vagas) out.push({ i: 'car', v: String(im.vagas), t: plural(im.vagas, 'vaga', 'vagas') });
    return out;
  }

  function src(f, r) { return /^(https?:|data:|blob:|\/)/.test(f) ? f : (r || '') + f; }

  function alt(im, i) {
    return esc(im.tipo + ' ' + (im.bairro || im.cidade) + ' — foto ' + (i + 1));
  }

  /* o: { root, transacao, lazy, variante: 'grade'|'largo', maxFotos } */
  function card(im, o) {
    o = o || {};
    var r = o.root || '';
    var url = r + (im.href || im.url);
    var fotos = (im.fotos || []).slice(0, o.maxFotos || 12);
    var p = precoInfo(im, o.transacao);
    var sp = specs(im);
    var lazy = o.lazy === false ? '' : ' loading="lazy"';
    var slides = fotos.map(function (f, i) {
      return '<div class="cimg__slide"><img src="' + esc(src(f, r)) + '" alt="' + alt(im, i) + '"' + (i === 0 ? lazy : ' loading="lazy"') + ' decoding="async" width="640" height="480" data-hd></div>';
    }).join('');
    if (!fotos.length) slides = '<div class="cimg__slide cimg__slide--vazio">' + icon('camera') + '<span>Fotos em breve</span></div>';

    var flags = [];
    if (im.oportunidade && !im.vendido) flags.push('<span class="tag tag--ipe">Oportunidade</span>');
    var extras = [];
    if (im.aceitaFinanciamento) extras.push('Aceita financiamento');
    if (im.estudaPermuta) extras.push('Estuda permuta');

    return '' +
      '<article class="card' + (o.variante === 'largo' ? ' card--largo' : '') + (im.vendido ? ' card--vendido' : '') + '" data-codigo="' + esc(im.codigo) + '">' +
        '<div class="cimg" data-carrossel>' +
          '<div class="cimg__track" tabindex="-1">' + slides + '</div>' +
          (fotos.length > 1 ?
            '<button class="cimg__nav cimg__nav--prev" type="button" aria-label="Foto anterior" data-car="prev">' + icon('chev-left') + '</button>' +
            '<button class="cimg__nav cimg__nav--next" type="button" aria-label="Próxima foto" data-car="next">' + icon('chev-right') + '</button>' +
            '<span class="cimg__count" aria-hidden="true"><span data-car-i>1</span>/' + fotos.length + '</span>' : '') +
          '<div class="cimg__tags"><span class="tag">' + transacaoLabel(im) + '</span>' + flags.join('') + '</div>' +
          (im.vendido ? '<span class="vendido-faixa">Imóvel Vendido</span>' : '') +
          '<button class="fav" type="button" data-fav="' + esc(im.codigo) + '" aria-pressed="false" aria-label="Salvar nos favoritos">' + icon('heart') + '</button>' +
        '</div>' +
        '<div class="card__body">' +
          '<p class="card__meta"><span>' + esc(im.tipo) + (im.subtipo ? ' <span class="card__sub">' + esc(im.subtipo.toLowerCase()) + '</span>' : '') + '</span><span class="card__cod">Cód. ' + esc(im.codigo) + '</span></p>' +
          '<h3 class="card__titulo"><a href="' + esc(url) + '" class="card__link">' + esc(im.titulo) + '</a></h3>' +
          '<p class="card__local">' + icon('pin') + esc(local(im)) + '</p>' +
          (sp.length ? '<ul class="specs">' + sp.map(function (s) { return '<li title="' + esc(s.t) + '">' + icon(s.i) + '<span>' + esc(s.v) + '</span><span class="sr">' + esc(s.t) + '</span></li>'; }).join('') + '</ul>' : '') +
          '<div class="card__foot">' +
            '<p class="preco"><span class="preco__valor">' + (p.valor ? fmt(p.valor) : 'Consulte') + (p.sufixo ? '<small>' + p.sufixo + '</small>' : '') + '</span>' +
              (p.secundario && p.valor ? '<span class="preco__sec">' + esc(p.secundario) + '</span>' : '') +
              (im.condominio ? '<span class="preco__sec">Condomínio ' + fmt(im.condominio) + '</span>' : '') +
            '</p>' +
            (extras.length ? '<p class="card__extras">' + extras.map(function (e) { return '<span>' + icon('check') + esc(e) + '</span>'; }).join('') + '</p>' : '') +
          '</div>' +
        '</div>' +
      '</article>';
  }

  var api = { card: card, usarIcones: usarIcones, m2: m2, src: src, fmt: fmt, fmtCurto: fmtCurto, esc: esc, icon: icon, precoInfo: precoInfo, local: local, specs: specs, transacaoLabel: transacaoLabel, plural: plural };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DGAcard = api;
})(this);
