/*
 * DGA Imóveis — favorito "Analisar na DGA". Roda na página de busca da OLX, no navegador do administrador.
 * Lê só dados do imóvel que aparecem na página (preço, área, cômodos, bairro, data, fotos).
 * Nunca lê nome nem telefone de anunciante. Manda tudo para garimpo.php?receber=1.
 * Regras: só comentários de bloco e ponto e vírgula no fim de cada comando (o arquivo vira uma linha só).
 */
(function () {
  var DGA = '__DGA__';
  if (!/(^|\.)olx\.com\.br$/.test(location.hostname)) { alert('Use o favorito "Analisar na DGA" numa página de busca da OLX.'); return; }
  var janela = window.open(DGA + '/garimpo.php?receber=1', 'dga_garimpo');
  var pronto = false;
  window.addEventListener('message', function (ev) { if (ev.origin === DGA && ev.data === 'dga-pronto') pronto = true; });

  /* ---------- painel na página da OLX ---------- */
  var velho = document.getElementById('dga-garimpo');
  if (velho) velho.parentNode.removeChild(velho);
  function el(tag, texto, css) { var e = document.createElement(tag); if (texto) e.textContent = texto; if (css) e.style.cssText = css; return e; }
  function botao(texto, principal) {
    return el('button', texto, 'font:600 14px/1 system-ui,sans-serif;padding:10px 12px;border-radius:8px;cursor:pointer;border:1.5px solid #1F3D8F;' + (principal ? 'background:#F2C230;color:#0F1D45;border-color:#0F1D45' : 'background:#fff;color:#1F3D8F'));
  }
  var painel = el('div', '', 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:330px;max-width:calc(100vw - 32px);background:#fff;border:2px solid #0F1D45;border-radius:12px;padding:14px 16px;font:15px/1.45 system-ui,sans-serif;color:#141C33;box-shadow:0 10px 30px rgba(15,29,69,.28);text-align:left');
  painel.id = 'dga-garimpo';
  painel.appendChild(el('div', 'DGA Imóveis: garimpo', 'font-weight:700;color:#0F1D45;padding-bottom:6px;border-bottom:3px solid #F2C230'));
  var texto = el('div', 'Lendo os anúncios desta página…', 'margin:10px 0 12px');
  var acoes = el('div', '', 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap');
  var fechar = botao('Fechar', false);
  fechar.onclick = function () { if (painel.parentNode) painel.parentNode.removeChild(painel); };
  acoes.appendChild(fechar); painel.appendChild(texto); painel.appendChild(acoes);
  document.body.appendChild(painel);
  function aviso(t) { texto.textContent = t; }

  /* ---------- leitura dos anúncios ---------- */
  var anuncios = {}, chaves = {};
  var RE_AD = /^https:\/\/([a-z0-9-]+\.)*olx\.com\.br\/.+-(\d{6,})(?:[?#].*)?$/i;
  function idDaUrl(u) { var m = String(u || '').match(RE_AD); return m ? m[2] : ''; }
  function absoluta(u) { try { return new URL(String(u), location.href).href.split('#')[0]; } catch (e) { return ''; } }
  function anuncio(id) { if (!anuncios[id]) anuncios[id] = { id: id, fotosIds: [], fotosDim: [], _urls: [] }; return anuncios[id]; }
  function poe(a, campo, valor) { if (valor !== undefined && valor !== null && valor !== '' && (a[campo] === undefined || a[campo] === '' || a[campo] === 0)) a[campo] = valor; }
  function idFoto(u) { var m = String(u).split('?')[0].match(/\/([A-Za-z0-9_-]{6,})\.(?:jpe?g|png|webp|avif)$/i); return m ? m[1] : ''; }
  function grande(u) { return String(u).replace(/\/thumbs\d+x\d+\//, '/images/'); }
  function addFoto(a, u) {
    u = absoluta(u); if (!/^https:\/\/[^\/]*olx\.com\.br\//i.test(u) || /\.svg(\?|$)/i.test(u)) return;
    var f = idFoto(u); if (!f || a.fotosIds.indexOf(f) >= 0) return;
    a.fotosIds.push(f); a._urls.push(grande(u));
  }
  function segundos(v) {
    if (v === undefined || v === null || v === '') return 0;
    if (typeof v === 'number') return v > 2e10 ? Math.round(v / 1000) : v;
    if (/^\d{9,13}$/.test(String(v))) return segundos(Number(v));
    var t = Date.parse(String(v).replace(/^\$D/, '')); return isNaN(t) ? 0 : Math.round(t / 1000);
  }

  /* 1) dados estruturados da página (Next.js): objetos com link de anúncio da OLX */
  function urlDoObjeto(o) {
    var c = [o.url, o.friendlyUrl, o.link, o.adUrl, o.href];
    for (var i = 0; i < c.length; i++) if (typeof c[i] === 'string' && RE_AD.test(absoluta(c[i]))) return absoluta(c[i]);
    return '';
  }
  function propriedades(o) {
    var m = {}, p = o.properties || o.adProperties || o.attributes || o.props || [];
    if (Object.prototype.toString.call(p) === '[object Array]') {
      p.forEach(function (q) {
        if (!q || typeof q !== 'object') return;
        var v = q.value !== undefined ? q.value : (q.values && q.values[0] ? (q.values[0].label || q.values[0].value) : '');
        [q.name, q.label, q.key, q.id].forEach(function (k) { if (k) m[String(k).toLowerCase()] = v; });
      });
    } else if (p && typeof p === 'object') { for (var k in p) m[k.toLowerCase()] = p[k]; }
    return m;
  }
  function pega(m, nomes) { for (var i = 0; i < nomes.length; i++) if (m[nomes[i]] !== undefined && m[nomes[i]] !== null && m[nomes[i]] !== '') return m[nomes[i]]; return ''; }
  function doObjeto(o, url) {
    var id = String(o.listId || o.adId || o.list_id || '').replace(/\D/g, '') || idDaUrl(url);
    if (!id) return;
    var a = anuncio(id), m = propriedades(o), loc = o.locationDetails || o.location_details || {};
    a._json = true;
    poe(a, 'url', url);
    poe(a, 'titulo', o.subject || o.title);
    var preco = o.priceValue !== undefined ? o.priceValue : (o.price && typeof o.price === 'object' ? o.price.value : o.price);
    poe(a, 'preco', preco);
    if (o.oldPrice || o.previousPrice) poe(a, 'precoAnterior', o.oldPrice || o.previousPrice);
    poe(a, 'area', pega(m, ['size', 'area', 'área útil', 'área construída', 'areaútil', 'useful_area']));
    poe(a, 'quartos', pega(m, ['rooms', 'quartos', 'bedrooms']));
    poe(a, 'banheiros', pega(m, ['bathrooms', 'banheiros']));
    poe(a, 'vagas', pega(m, ['garage_spaces', 'vagas na garagem', 'vagas', 'parking_spaces']));
    poe(a, 'condominio', pega(m, ['condominio', 'condomínio']));
    poe(a, 'iptu', pega(m, ['iptu']));
    poe(a, 'categoria', o.categoryName || pega(m, ['category', 'categoria', 're_types', 'tipo']) || (typeof o.category === 'string' ? o.category : ''));
    poe(a, 'bairro', loc.neighbourhood || loc.neighborhood || o.neighbourhood || o.neighborhood);
    poe(a, 'cidade', loc.municipality || o.municipality || o.city);
    poe(a, 'uf', loc.uf || o.uf || o.state);
    poe(a, 'cep', loc.zipcode || o.zipcode || o.zipCode);
    if (!a.bairro && typeof o.location === 'string' && o.location.indexOf(',') > 0) { var pt = o.location.split(','); poe(a, 'cidade', pt[0].trim()); poe(a, 'bairro', pt[1].replace(/-\s*DDD.*$/i, '').trim()); }
    var datas = [o.origListTime, o.originalListTime, o.listTime, o.date, o.createdAt, o.created_at, o.publishedAt, o.PublicationDate].map(segundos).filter(function (x) { return x > 9e8; });
    if (datas.length) a.data = Math.min.apply(null, datas.concat(a.data ? [a.data] : []));
    if (o.professionalAd !== undefined || o.isProfessional !== undefined || o.isBusiness !== undefined) a.profissional = !!(o.professionalAd || o.isProfessional || o.isBusiness);
    var fotos = o.images || o.imagesList || o.photos || o.pictures || [];
    if (Object.prototype.toString.call(fotos) === '[object Array]') fotos.forEach(function (f) { addFoto(a, typeof f === 'string' ? f : f && (f.original || f.originalUrl || f.url || f.src || f.thumbnail)); });
    if (o.thumbnail) addFoto(a, o.thumbnail);
    poe(a, 'fotos', Number(o.imageCount || o.totalImages || o.NumberOfImages || o.images_count || 0) || '');
  }
  function andar(x, prof) {
    if (!x || typeof x !== 'object' || prof > 25) return;
    if (Object.prototype.toString.call(x) === '[object Array]') { for (var i = 0; i < x.length; i++) andar(x[i], prof + 1); return; }
    var url = urlDoObjeto(x);
    if (url && (x.listId || x.adId || x.list_id || x.subject || x.title || x.priceValue || x.price)) { doObjeto(x, url); return; }
    for (var k in x) { if (prof < 5) chaves[k] = 1; andar(x[k], prof + 1); }
  }
  function tentarJson(s) { try { andar(JSON.parse(s), 0); } catch (e) {} }
  var nd = document.getElementById('__NEXT_DATA__');
  if (nd) tentarJson(nd.textContent);
  [].forEach.call(document.querySelectorAll('script[type="application/json"]'), function (s) { if (s !== nd) tentarJson(s.textContent); });
  try {
    var voo = (self.__next_f || []).map(function (p) { return p && typeof p[1] === 'string' ? p[1] : ''; }).join('');
    voo.split('\n').forEach(function (linha) { var i = linha.indexOf(':'); if (i > 0 && i < 12) { var r = linha.slice(i + 1); if (r.charAt(0) === '[' || r.charAt(0) === '{') tentarJson(r); } });
  } catch (e) {}

  /* 2) o que está escrito nos cartões da página (completa o que faltou acima) */
  var MESES = { jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5, jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11 };
  function idsDentro(e) { var s = {}; [].forEach.call(e.querySelectorAll('a[href]'), function (l) { var i = idDaUrl(absoluta(l.getAttribute('href'))); if (i) s[i] = 1; }); return Object.keys(s); }
  function pedacos(card) {
    var p = [], w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null), n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) { ['aria-label', 'title', 'alt'].forEach(function (at) { var v = n.getAttribute(at); if (v && v.length < 80) p.push({ t: v.trim(), riscado: false }); }); continue; }
      var t = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (t) p.push({ t: t, riscado: !!(n.parentElement && n.parentElement.closest('s,del,strike,[class*="oldprice" i],[class*="old-price" i],[class*="old_price" i],[class*="previous" i]')) });
    }
    return p;
  }
  function dataDoTexto(t) {
    var agora = new Date(), m = t.match(/^(hoje|ontem)\b/i);
    if (m) { var d = new Date(agora); if (/ontem/i.test(m[1])) d.setDate(d.getDate() - 1); return Math.round(d.getTime() / 1000); }
    m = t.match(/^(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+(?:de\s+)?(\d{4}))?/i);
    if (!m) return 0;
    var ano = m[3] ? Number(m[3]) : agora.getFullYear(), dt = new Date(ano, MESES[m[2].toLowerCase()], Number(m[1]), 12);
    if (!m[3] && dt > agora) dt.setFullYear(ano - 1);
    return Math.round(dt.getTime() / 1000);
  }
  [].forEach.call(document.querySelectorAll('a[href]'), function (l) {
    var url = absoluta(l.getAttribute('href')), id = idDaUrl(url);
    if (!id || !/\/imoveis\//i.test(url)) return;
    var card = l;
    for (var i = 0; i < 8 && card.parentElement && card.parentElement !== document.body; i++) { if (idsDentro(card.parentElement).length > 1) break; card = card.parentElement; }
    var a = anuncio(id), ps = pedacos(card), titulo = (l.getAttribute('title') || (card.querySelector('h2,h3') || {}).textContent || '').trim();
    poe(a, 'url', url); poe(a, 'titulo', titulo);
    var precos = [];
    ps.forEach(function (p) {
      var t = p.t, m;
      var reR = /(condom[íi]nio|iptu)?\s*:?\s*R\$\s*([\d.]+(?:,\d{1,2})?)/gi;
      while ((m = reR.exec(t))) {
        if (m[1] && /iptu/i.test(m[1])) poe(a, 'iptu', m[2]);
        else if (m[1]) poe(a, 'condominio', m[2]);
        else if (p.riscado) poe(a, 'precoAnterior', m[2]);
        else precos.push(m[2]);
      }
      if ((m = t.match(/(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:m²|m2\b|metros? quadrados?)/i))) poe(a, 'area', m[1]);
      if ((m = t.match(/(\d{1,2})\s*(?:quartos?|dormit[óo]rios?)/i))) poe(a, 'quartos', m[1]);
      if ((m = t.match(/(\d{1,2})\s*banheiros?/i))) poe(a, 'banheiros', m[1]);
      if ((m = t.match(/(\d{1,2})\s*vagas?/i))) poe(a, 'vagas', m[1]);
      if ((m = t.match(/(\d{1,2})\s*fotos?\b/i)) || (m = t.match(/^\d{1,2}\s*\/\s*(\d{1,2})$/))) poe(a, 'fotos', m[1]);
      if (/^profissional$/i.test(t) || /an[úu]ncio profissional/i.test(t)) a.profissional = true;
      if (!a.data) { var d = dataDoTexto(t); if (d) a.data = d; }
      if (!a.bairro && t !== titulo && t.split(' ').length <= 8 && !/\d|R\$/.test(t) && (m = t.match(/^([^,|]{3,40}),\s*([^,|]{3,60})$/))) { poe(a, 'cidade', m[1].trim()); poe(a, 'bairro', m[2].replace(/-\s*DDD.*$/i, '').trim()); }
    });
    if (precos.length) poe(a, 'preco', precos.map(function (v) { return Number(v.replace(/\./g, '').replace(',', '.')); }).sort(function (x, y) { return y - x; })[0]);
    [].forEach.call(card.querySelectorAll('img'), function (im) { addFoto(a, im.currentSrc || im.getAttribute('src') || im.getAttribute('data-src') || ''); });
  });
  /* sem a quantidade de fotos escrita na página, a contagem pelo cartão é incerta (o cartão mostra só algumas) */
  Object.keys(anuncios).forEach(function (k) { var a = anuncios[k]; if (!a.fotos && !a._json) a.fotosIncertas = true; });

  var lista = Object.keys(anuncios).map(function (k) { return anuncios[k]; }).filter(function (a) { return a.url && /\/imoveis\//i.test(a.url); });
  var categoriaBusca = decodeURIComponent(location.pathname).replace(/[\/-]+/g, ' ');
  lista.forEach(function (a) { if (!a.categoria) a.categoria = categoriaBusca; });

  /* ---------- fotos: resolução e "impressão digital" da foto de capa (para achar repetidas) ---------- */
  function impressao(img) {
    var c = document.createElement('canvas'); c.width = 9; c.height = 8;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0, 9, 8);
    var d = x.getImageData(0, 0, 9, 8).data, bits = '', hex = '';
    for (var y = 0; y < 8; y++) for (var i = 0; i < 8; i++) { var o = (y * 9 + i) * 4; bits += (d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114) > (d[o + 4] * 299 + d[o + 5] * 587 + d[o + 6] * 114) ? '1' : '0'; }
    for (var k = 0; k < 64; k += 4) hex += parseInt(bits.substr(k, 4), 2).toString(16);
    return hex;
  }
  function medir(fim) {
    var fila = [], semCors = false, ativos = 0, feito = false, prazo = setTimeout(acabar, 9000);
    lista.forEach(function (a) { a._urls.slice(0, 2).forEach(function (u, i) { fila.push({ a: a, u: u, capa: i === 0 }); }); });
    function acabar() { if (feito) return; feito = true; clearTimeout(prazo); fim(); }
    function proxima() { if (feito) return; if (!fila.length && !ativos) { acabar(); return; } while (ativos < 8 && fila.length) carregar(fila.shift()); }
    function carregar(j) {
      ativos++;
      var img = new Image(), cors = j.capa && !semCors;
      if (cors) img.crossOrigin = 'anonymous';
      img.onload = function () {
        if (img.naturalWidth) j.a.fotosDim.push([img.naturalWidth, img.naturalHeight]);
        if (cors) { try { j.a.capa = impressao(img); } catch (e) {} }
        ativos--; proxima();
      };
      img.onerror = function () { ativos--; if (cors) { semCors = true; j.capa = false; fila.unshift(j); } proxima(); };
      img.src = j.u;
    }
    proxima();
  }

  /* ---------- envio para a DGA ---------- */
  function postar(dados) {
    var f = document.createElement('form'); f.method = 'post'; f.action = DGA + '/garimpo.php?receber=1'; f.target = '_blank'; f.acceptCharset = 'utf-8';
    var c = document.createElement('input'); c.type = 'hidden'; c.name = 'dados'; c.value = JSON.stringify(dados);
    f.appendChild(c); document.body.appendChild(f); f.submit(); f.parentNode.removeChild(f);
  }
  function oferecerBotao(dados, motivo) {
    aviso(motivo + ' Toque em "Enviar para a DGA".');
    var b = botao('Enviar para a DGA', true);
    b.onclick = function () { postar(dados); if (b.parentNode) b.parentNode.removeChild(b); aviso('Enviado. Continue na aba da DGA que abriu.'); };
    acoes.insertBefore(b, acoes.firstChild);
  }
  function enviar(dados) {
    if (!janela) { oferecerBotao(dados, 'O Chrome bloqueou a janela da DGA.'); return; }
    var inicio = Date.now();
    (function tentar() {
      if (pronto && !janela.closed) {
        janela.postMessage(dados, DGA);
        aviso(dados.anuncios.length ? 'Enviei ' + dados.anuncios.length + ' anúncios. Continue na janela da DGA. Para mais anúncios, abra a próxima página da busca e toque de novo no favorito.' : 'Não achei anúncios nesta página. Veja o aviso na janela da DGA.');
        try { janela.focus(); } catch (e) {}
        return;
      }
      if (Date.now() - inicio < 8000 && !janela.closed) { setTimeout(tentar, 300); return; }
      oferecerBotao(dados, 'A janela da DGA não respondeu.');
    })();
  }

  if (!lista.length) {
    aviso('Não achei anúncios de imóveis nesta página. Use o favorito na página com a lista de resultados da busca.');
    enviar({ tipo: 'dga-anuncios', pagina: location.href, titulo: document.title, anuncios: [], chaves: Object.keys(chaves).slice(0, 60) });
    return;
  }
  aviso('Achei ' + lista.length + ' anúncios. Conferindo as fotos…');
  medir(function () {
    var limpos = lista.slice(0, 120).map(function (a) { var c = {}; for (var k in a) if (k.charAt(0) !== '_') c[k] = a[k]; return c; });
    enviar({ tipo: 'dga-anuncios', pagina: location.href, titulo: document.title, anuncios: limpos, chaves: Object.keys(chaves).slice(0, 60) });
  });
})();
