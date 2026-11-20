/* DGA Imóveis — comportamento comum a todas as páginas */
(function () {
  'use strict';
  var D = window.DGA || { site: {}, imoveis: [] };
  var S = D.site;
  var C = window.DGAcard;
  var ROOT = document.body.getAttribute('data-root') || '';

  /* ---------- armazenamento seguro ---------- */
  var mem = {};
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
    set: function (k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } }
  };

  /* ---------- WhatsApp ---------- */
  function wa(texto) { return 'https://api.whatsapp.com/send?phone=' + S.whatsapp + (texto ? '&text=' + encodeURIComponent(texto) : ''); }

  /* ---------- avisos (toasts) ---------- */
  var toastBox;
  function toast(msg, tipo) {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox); }
    var t = document.createElement('div'); t.className = 'toast' + (tipo ? ' toast--' + tipo : '');
    t.innerHTML = C.icon(tipo === 'erro' ? 'alert' : 'check') + '<span>' + msg + '</span>';
    toastBox.appendChild(t);
    setTimeout(function () { t.classList.add('is-saindo'); setTimeout(function () { t.remove(); }, 300); }, 3600);
  }

  /* ---------- favoritos ---------- */
  function favs() { return store.get('dga-favs', []); }
  function marcaFavs(ctx) {
    var l = favs();
    (ctx || document).querySelectorAll('[data-fav]').forEach(function (b) {
      var on = l.indexOf(b.getAttribute('data-fav')) > -1;
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Remover dos favoritos' : 'Salvar nos favoritos');
      var t = b.querySelector('[data-fav-txt]'); if (t) t.textContent = on ? 'Salvo nos favoritos' : 'Salvar';
    });
    document.querySelectorAll('[data-fav-count]').forEach(function (e) { e.textContent = l.length || ''; e.hidden = !l.length; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fav]'); if (!b) return;
    e.preventDefault();
    var c = b.getAttribute('data-fav'), l = favs(), i = l.indexOf(c);
    if (i > -1) { l.splice(i, 1); toast('Removido dos favoritos'); } else { l.push(c); toast('Salvo nos favoritos. <a href="' + ROOT + 'favoritos.html">Ver favoritos</a>'); }
    store.set('dga-favs', l); marcaFavs();
    document.dispatchEvent(new CustomEvent('dga:favs'));
  });

  /* ---------- carrossel dos cards ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-car]'); if (!b) return;
    e.preventDefault();
    var tr = b.closest('[data-carrossel]').querySelector('.cimg__track');
    var w = tr.clientWidth, n = tr.children.length, i = Math.round(tr.scrollLeft / w);
    i = b.getAttribute('data-car') === 'next' ? (i + 1) % n : (i - 1 + n) % n;
    tr.scrollTo({ left: i * w, behavior: reduz() ? 'auto' : 'smooth' });
  });
  document.addEventListener('scroll', function (e) {
    var tr = e.target; if (!tr.classList || !tr.classList.contains('cimg__track')) return;
    var c = tr.parentNode.querySelector('[data-car-i]'); if (c) c.textContent = Math.round(tr.scrollLeft / tr.clientWidth) + 1;
    tr.querySelectorAll('img[data-hd]:not([data-hd-ok])').forEach(hdObserva);
  }, true);
  function reduz() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* ---------- nitidez das imagens ----------
     Imagens menores que a área em que aparecem são reamostradas e recebem máscara de nitidez.
     Mesma origem: processamento real em canvas (reamostragem de alta qualidade + unsharp mask).
     Outra origem: filtro de nitidez SVG aplicado na exibição. */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (ents) {
    ents.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); hd(en.target); } });
  }, { rootMargin: '300px' }) : null;
  function hdObserva(img) { if (io) io.observe(img); else hd(img); }
  function mesmaOrigem(src) { try { var u = new URL(src, location.href); return /^https?:$/.test(location.protocol) && u.origin === location.origin && !/^blob:/.test(src); } catch (e) { return false; } }
  function hd(img, forca) {
    if (img.getAttribute('data-hd-ok') && !forca) return;
    if (!img.complete || !img.naturalWidth) { img.addEventListener('load', function () { hd(img, forca); }, { once: true }); return; }
    var w = img.getBoundingClientRect().width || (img.parentNode && img.parentNode.getBoundingClientRect().width) || 0;
    if (!w) return;
    var alvo = Math.round(w * Math.min(window.devicePixelRatio || 1, 2));
    if (img.naturalWidth >= alvo * 0.98) { img.setAttribute('data-hd-ok', 'nativa'); img.classList.remove('hd-filtro'); return; }
    if (mesmaOrigem(img.currentSrc || img.src)) {
      try { reamostra(img, alvo); return; } catch (e) { /* cai para o filtro */ }
    }
    img.classList.add('hd-filtro'); img.setAttribute('data-hd-ok', 'filtro');
  }
  function reamostra(img, alvo) {
    var esc = Math.min(alvo / img.naturalWidth, 3);
    var W = Math.round(img.naturalWidth * esc), H = Math.round(img.naturalHeight * esc);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    // reamostragem em etapas (melhor que um único salto)
    var src = img, sw = img.naturalWidth, sh = img.naturalHeight;
    while (sw * 1.6 < W) {
      var t = document.createElement('canvas'); t.width = Math.round(sw * 1.6); t.height = Math.round(sh * 1.6);
      var tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(src, 0, 0, t.width, t.height);
      src = t; sw = t.width; sh = t.height;
    }
    x.drawImage(src, 0, 0, W, H);
    var d = x.getImageData(0, 0, W, H);
    unsharp(d.data, W, H, esc > 1.8 ? 2 : 1, 0.7, 3);
    x.putImageData(d, 0, 0);
    c.toBlob(function (b) {
      if (!b) return;
      img.setAttribute('data-src-original', img.getAttribute('src'));
      img.src = URL.createObjectURL(b);
      img.setAttribute('data-hd-ok', 'canvas');
    }, 'image/jpeg', 0.93);
  }
  function unsharp(s, W, H, passes, amount, limiar) {
    var n = s.length, b = new Uint8ClampedArray(s), t = new Uint8ClampedArray(n), p, x, y, k, i;
    for (p = 0; p < passes; p++) {
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        i = (y * W + x) * 4; var l = (y * W + (x ? x - 1 : 0)) * 4, r = (y * W + (x < W - 1 ? x + 1 : x)) * 4;
        for (k = 0; k < 3; k++) t[i + k] = (b[l + k] + 2 * b[i + k] + b[r + k]) >> 2;
      }
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        i = (y * W + x) * 4; var u = ((y ? y - 1 : 0) * W + x) * 4, dn = ((y < H - 1 ? y + 1 : y) * W + x) * 4;
        for (k = 0; k < 3; k++) b[i + k] = (t[u + k] + 2 * t[i + k] + t[dn + k]) >> 2;
      }
    }
    for (i = 0; i < n; i += 4) for (k = 0; k < 3; k++) { var df = s[i + k] - b[i + k]; if (df > limiar || df < -limiar) s[i + k] = s[i + k] + amount * df; }
  }
  function atualiza(ctx) {
    ctx = ctx || document;
    ctx.querySelectorAll('img[data-hd]:not([data-hd-ok])').forEach(hdObserva);
    marcaFavs(ctx);
  }
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { document.querySelectorAll('img[data-hd-ok="nativa"]').forEach(function (i) { i.removeAttribute('data-hd-ok'); hdObserva(i); }); }, 400); });

  /* ---------- cabeçalho ---------- */
  function cabecalho() {
    var h = document.querySelector('.cab'); if (!h) return;
    var onScroll = function () { h.classList.toggle('is-rolado', window.scrollY > 8); };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    var menuBtn = document.getElementById('menu-btn'), nav = document.getElementById('nav-principal');
    if (menuBtn) menuBtn.addEventListener('click', function () {
      var on = menuBtn.getAttribute('aria-expanded') !== 'true';
      menuBtn.setAttribute('aria-expanded', String(on)); document.body.classList.toggle('menu-aberto', on);
      menuBtn.setAttribute('aria-label', on ? 'Fechar menu' : 'Abrir menu');
      var ic = menuBtn.querySelector('svg.i'); if (ic) ic.outerHTML = C.icon(on ? 'close' : 'menu');
      if (on) nav.querySelector('a, button').focus();
    });
    document.querySelectorAll('.nav__sub-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-expanded') !== 'true';
        document.querySelectorAll('.nav__sub-btn[aria-expanded="true"]').forEach(function (o) { if (o !== b) o.setAttribute('aria-expanded', 'false'); });
        b.setAttribute('aria-expanded', String(on));
      });
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.nav__item')) document.querySelectorAll('.nav__sub-btn[aria-expanded="true"]').forEach(function (o) { o.setAttribute('aria-expanded', 'false'); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var aberto = document.querySelector('.nav__sub-btn[aria-expanded="true"]');
      if (aberto) { aberto.setAttribute('aria-expanded', 'false'); aberto.focus(); }
      if (document.body.classList.contains('menu-aberto')) { menuBtn.click(); menuBtn.focus(); }
      fechaBuscaRapida();
    });
    // busca rápida
    var bb = document.getElementById('busca-rapida-btn'), br = document.getElementById('busca-rapida');
    if (bb && br) {
      bb.addEventListener('click', function () { var on = br.hidden; br.hidden = !on; bb.setAttribute('aria-expanded', String(on)); if (on) br.querySelector('input').focus(); });
      document.addEventListener('keydown', function (e) {
        if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); br.hidden = false; bb.setAttribute('aria-expanded', 'true'); br.querySelector('input').focus(); }
      });
    }
  }
  function fechaBuscaRapida() { var br = document.getElementById('busca-rapida'), bb = document.getElementById('busca-rapida-btn'); if (br && !br.hidden) { br.hidden = true; bb.setAttribute('aria-expanded', 'false'); bb.focus(); } }

  /* ---------- modais ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-modal]');
    if (a) { e.preventDefault(); abreModal(a.getAttribute('data-modal'), a); return; }
    var f = e.target.closest('[data-fechar]');
    if (f) { var d = f.closest('dialog'); if (d) d.close(); }
    if (e.target.tagName === 'DIALOG' && e.target.classList.contains('modal')) {
      var r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });
  function abreModal(id, origem) {
    var d = document.getElementById(id); if (!d) return;
    if (origem && origem.getAttribute('data-ficha')) { var s = d.querySelector('[name="tipoFicha"]'); if (s) s.value = origem.getAttribute('data-ficha'); }
    var ok = d.querySelector('.form-ok'); if (ok) ok.hidden = true;
    var fm = d.querySelector('form'); if (fm) fm.hidden = false;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }

  /* ---------- conversão do Google Ads: cada contato enviado (pop-up do WhatsApp ou formulário) ---------- */
  function conversao(origem) {
    try {
      if (!S.conversaoAds || typeof window.gtag !== 'function') return;
      window.gtag('event', 'conversion', { send_to: S.conversaoAds, transport_type: 'beacon' });
    } catch (er) { /* a medição nunca atrapalha o contato */ }
  }

  /* ---------- formulários enviados pelo WhatsApp ---------- */
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-wa]'); if (!f) return;
    e.preventDefault();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    var linhas = [f.getAttribute('data-wa')];
    f.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (!el.name || el.type === 'submit' || el.type === 'hidden' && !el.getAttribute('data-incluir')) return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      var v = el.value.trim(); if (!v) return;
      if (el.type === 'date') v = v.split('-').reverse().join('/');
      var rot = el.getAttribute('data-rotulo') || (el.labels && el.labels[0] ? el.labels[0].textContent.replace('*', '').trim() : el.name);
      linhas.push('• ' + rot + ': ' + v);
    });
    linhas.push('', 'Enviado pelo site ' + location.href.split('?')[0]);
    var url = wa(linhas.join('\n'));
    conversao('formulario');
    var w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (er) { /* ok */ } } else location.href = url;
    var ok = f.parentNode.querySelector('.form-ok');
    if (ok) { f.hidden = true; ok.hidden = false; ok.focus && ok.focus(); }
    toast(f.getAttribute('data-ok') || 'Mensagem pronta no WhatsApp. É só tocar em enviar.');
    f.reset();
  });

  /* ---------- WhatsApp: antes de abrir a conversa, um pop-up pede os dados do contato ---------- */
  // Vale para todo link de WhatsApp da DGA (botões, cards, rodapé, flutuante, favoritos, simulador).
  // Não vale para "Compartilhar" (manda o imóvel para outra pessoa) nem para os formulários,
  // que já pedem os dados e têm o próprio link de reserva (data-sem-lead).
  var LEAD_MSG = 'Olá! Vim pelo site DGA Imóveis e gostaria de agendar uma visita';
  var TIPO_INTERESSE = { 'Apartamento': 'Apartamento', 'Cobertura': 'Cobertura', 'Casa': 'Casa', 'Área': 'Lote', 'Lote': 'Lote', 'Terreno': 'Terreno', 'Chácara': 'Fazenda', 'Fazenda': 'Fazenda', 'Sítio': 'Fazenda' };
  var leadDlg = document.getElementById('m-lead');
  var leadForm = leadDlg && leadDlg.querySelector('#lead-form');
  var leadOrigem = null;

  function ehWhatsDGA(a) {
    if (!a || a.hasAttribute('data-sem-lead') || a.closest('[data-share]')) return false;
    var h = a.getAttribute('href') || '';
    return /api\.whatsapp\.com\/send\?[^#]*phone=|wa\.me\/\d/.test(h);
  }
  function enderecosDoContexto(a) {
    var canon = document.querySelector('link[rel="canonical"]');
    if (document.body.classList.contains('pg-imovel') && canon && !/\.invalid\//.test(canon.href)) return [canon.href];
    var lista = a && a.getAttribute('data-lead-urls');
    if (lista) return lista.split(' ').filter(Boolean);
    return [location.href.split('#')[0]];
  }
  function mascaraFone(v) {
    var d = v.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }
  function abreLead(a) {
    leadOrigem = a;
    var b = document.body, sub = leadDlg.querySelector('[data-lead-sub]');
    var cod = b.getAttribute('data-imovel-cod');
    sub.textContent = cod ? 'Cód. ' + cod + ' · ' + (b.getAttribute('data-imovel-titulo') || '') : 'Preencha seus dados e continue a conversa no WhatsApp.';
    var salvo = store.get('dga-lead', {}) || {};
    ['nome', 'whatsapp', 'email', 'interesse'].forEach(function (k) { var el = leadForm.elements[k]; if (el && salvo[k] && !el.value) el.value = salvo[k]; });
    var tipo = TIPO_INTERESSE[b.getAttribute('data-imovel-tipo')];
    if (tipo) leadForm.elements.interesse.value = tipo;
    leadForm.hidden = false; leadDlg.querySelector('.lead__escolha').hidden = true;
    if (leadDlg.showModal) { if (!leadDlg.open) leadDlg.showModal(); } else leadDlg.setAttribute('open', '');
    var vazio = [].filter.call(leadForm.querySelectorAll('input:not([tabindex="-1"]):not([type="checkbox"]), select'), function (el) { return !el.value; })[0];
    (vazio || leadForm.querySelector('[type="submit"]')).focus();
  }
  if (leadForm) {
    // em captura: abre o pop-up antes de qualquer outra ação do link
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!ehWhatsDGA(a) || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      abreLead(a);
    }, true);
    leadForm.elements.whatsapp.addEventListener('input', function () { var el = this, fim = el.selectionStart === el.value.length; el.value = mascaraFone(el.value); if (fim) el.selectionStart = el.selectionEnd = el.value.length; });
    var leadPainel = leadDlg.querySelector('.lead__escolha');
    var leadCodigo = '';
    var destinoLead = function () { return (document.body.getAttribute('data-root') || '') + 'lead.php'; };
    var postaLead = function (fd) {
      var enviou = false;
      try { enviou = navigator.sendBeacon && navigator.sendBeacon(destinoLead(), fd); } catch (er) { /* segue */ }
      if (!enviou) { try { fetch(destinoLead(), { method: 'POST', body: fd, keepalive: true }); } catch (er) { /* segue */ } }
    };
    leadForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!leadForm.checkValidity()) { leadForm.reportValidity(); return; }
      var urls = enderecosDoContexto(leadOrigem);
      var fd = new FormData(leadForm);
      // código do contato: liga o cadastro à escolha que a pessoa fizer depois (WhatsApp ou agenda)
      leadCodigo = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      fd.append('codigo', leadCodigo);
      fd.append('imovel', urls.join(' '));
      fd.append('pagina', location.href.split('#')[0]);
      postaLead(fd); // o contato fica registrado já aqui, mesmo que a pessoa não escolha nenhuma opção
      store.set('dga-lead', { nome: fd.get('nome'), whatsapp: fd.get('whatsapp'), email: fd.get('email'), interesse: fd.get('interesse') });
      conversao('formulario');
      // opção 1: WhatsApp com a mensagem fixa e o endereço do imóvel
      leadPainel.querySelector('[data-lead-opcao="whatsapp"]').href = wa(LEAD_MSG + '\n' + urls.join('\n'));
      // opção 2: agenda (Calendly) com nome e e-mail já preenchidos
      var cod = document.body.getAttribute('data-imovel-cod');
      var ag = leadPainel.querySelector('[data-lead-opcao="agenda"]');
      var base = S.agenda || ag.getAttribute('href').split('?')[0];
      ag.href = base + '?' + [['name', fd.get('nome')], ['email', fd.get('email')], ['utm_source', 'dgaimoveis.com'], ['utm_medium', 'site'], ['utm_campaign', 'formulario'], ['utm_content', cod ? 'cod-' + cod : location.pathname]]
        .map(function (p) { return p[0] + '=' + encodeURIComponent(p[1] || ''); }).join('&');
      var primeiro = String(fd.get('nome') || '').trim().split(/\s+/)[0];
      leadPainel.querySelector('[data-lead-ola]').textContent = primeiro ? 'Obrigado, ' + primeiro + '!' : 'Dados recebidos!';
      leadPainel.querySelector('[data-lead-nota]').textContent = '';
      leadForm.hidden = true;
      leadPainel.hidden = false; leadPainel.focus();
    });
    // registra a escolha (o link abre em outra aba normalmente)
    leadPainel.addEventListener('click', function (e) {
      var a = e.target.closest('[data-lead-opcao]'); if (!a) return;
      var op = a.getAttribute('data-lead-opcao');
      if (leadCodigo) { var fd = new FormData(); fd.append('acao', 'escolha'); fd.append('codigo', leadCodigo); fd.append('escolha', op); postaLead(fd); }
      leadPainel.querySelector('[data-lead-nota]').textContent = op === 'agenda'
        ? 'Abrimos a agenda em outra aba. Se preferir, também pode chamar no WhatsApp.'
        : 'Abrimos o WhatsApp com a sua mensagem. É só tocar em enviar.';
    });
  }

  /* ---------- compartilhar ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-share]'); if (!b) return;
    e.preventDefault();
    // nas páginas de imóvel, compartilha sempre o endereço oficial (domínio definitivo, sem parâmetros)
    var canon = document.querySelector('link[rel="canonical"]');
    var oficial = document.body.classList.contains('pg-imovel') && canon && !/\.invalid\//.test(canon.href) ? canon.href : '';
    var u = b.getAttribute('data-url') || oficial || location.href, t = b.getAttribute('data-titulo') || document.title, k = b.getAttribute('data-share');
    if (k === 'nativo' && navigator.share) { navigator.share({ title: t, url: u }).catch(function () {}); return; }
    if (k === 'nativo' || k === 'copiar') {
      var done = function () { toast('Link copiado'); };
      if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, function () { prompt('Copie o link:', u); });
      else { var ta = document.createElement('textarea'); ta.value = u; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (er) { prompt('Copie o link:', u); } ta.remove(); }
      return;
    }
    var map = {
      whatsapp: 'https://api.whatsapp.com/send?text=' + encodeURIComponent(t + ' ' + u),
      facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u),
      twitter: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(t) + '&url=' + encodeURIComponent(u),
      linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u)
    };
    if (map[k]) window.open(map[k], '_blank', 'noopener,width=640,height=560');
  });

  /* ---------- cookies ---------- */
  function cookies() {
    var c = document.getElementById('cookies'); if (!c) return;
    if (!store.get('dga-cookies', false)) c.hidden = false;
    c.querySelector('[data-aceitar]').addEventListener('click', function () { store.set('dga-cookies', true); c.hidden = true; });
  }

  /* ---------- abas genéricas ---------- */
  function abas() {
    document.querySelectorAll('[data-abas]').forEach(function (g) {
      var tabs = g.querySelectorAll('[role="tab"]');
      tabs.forEach(function (t) {
        t.addEventListener('click', function () {
          tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on; });
          if (t.id) history.replaceState(null, '', '#' + t.getAttribute('data-hash'));
        });
      });
      var h = location.hash.slice(1);
      tabs.forEach(function (t) { if (h && t.getAttribute('data-hash') === h) t.click(); });
    });
  }

  /* ---------- lista filtrável (dicionário) ---------- */
  function filtraveis() {
    document.querySelectorAll('[data-filtra]').forEach(function (inp) {
      var alvo = document.querySelector(inp.getAttribute('data-filtra')), info = document.querySelector(inp.getAttribute('data-filtra-info'));
      var norm = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
      inp.addEventListener('input', function () {
        var t = norm(inp.value.trim()), n = 0;
        alvo.querySelectorAll('[data-item]').forEach(function (it) { var on = !t || norm(it.textContent).indexOf(t) > -1; it.hidden = !on; if (on) n++; });
        alvo.querySelectorAll('[data-secao]').forEach(function (s) { s.hidden = !s.querySelector('[data-item]:not([hidden])'); });
        if (info) info.textContent = t ? C.plural(n, 'termo encontrado', 'termos encontrados') : '';
      });
    });
  }

  /* ---------- favoritos (página) ---------- */
  function paginaFavoritos() {
    var el = document.getElementById('lista-favoritos'); if (!el) return;
    function desenha() {
      var l = favs(), ims = D.imoveis.filter(function (i) { return l.indexOf(i.codigo) > -1; });
      document.getElementById('fav-total').textContent = ims.length ? C.plural(ims.length, 'imóvel salvo', 'imóveis salvos') : '';
      el.innerHTML = ims.length ? ims.map(function (i) { return C.card(i, { root: ROOT }); }).join('') :
        '<div class="vazio"><div class="vazio__ic">' + C.icon('heart') + '</div><h2>Nenhum imóvel salvo ainda</h2><p>Toque no coração de qualquer imóvel para guardá-lo aqui. Os favoritos ficam salvos neste navegador.</p><div class="vazio__acoes"><a class="btn btn--pri" href="' + ROOT + 'imoveis.html">Ver imóveis</a></div></div>';
      var share = document.getElementById('fav-share');
      if (share) { share.hidden = !ims.length; share.href = wa('Olá! Tenho interesse nestes imóveis:\n' + ims.map(function (i) { return '• Cód. ' + i.codigo + ' — ' + i.titulo + ' (' + C.fmt(C.precoInfo(i).valor) + ')'; }).join('\n')); share.setAttribute('data-lead-urls', ims.map(function (i) { return i.urlOriginal; }).join(' ')); }
      atualiza(el);
    }
    desenha(); document.addEventListener('dga:favs', desenha);
  }

  /* ---------- rodapé ---------- */
  function ano() { document.querySelectorAll('[data-ano]').forEach(function (e) { e.textContent = new Date().getFullYear(); }); }

  /* ---------- foto indisponível: mostra um quadro limpo em vez de imagem quebrada ---------- */
  var SEM_FOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#EEF2FA"/><path d="M0 0h90a90 90 0 0 1-90 90Z M400 300h-60a60 60 0 0 1 60-60Z" fill="#DDE4F4"/><g fill="none" stroke="#1F3D8F" stroke-width="6" stroke-linejoin="round" opacity=".55"><path d="M160 128a8 8 0 0 1 8-8h14l8-11h20l8 11h14a8 8 0 0 1 8 8v46a8 8 0 0 1-8 8h-64a8 8 0 0 1-8-8Z"/><circle cx="200" cy="150" r="15"/></g><text x="200" y="215" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" fill="#5B6377">Foto em atualização</text></svg>');
  function fotoFalhou(i) {
    if (!i || i.tagName !== 'IMG' || i.getAttribute('data-falhou') || i.classList.contains('logo__img')) return;
    // 1ª tentativa: a foto ainda não foi trazida para esta hospedagem → busca no site antigo
    var m = (i.getAttribute('src') || '').match(/admin\/imovel\/mini\/([^\/?#]+)$/);
    if (m && S.fotosRemotas && !i.getAttribute('data-remota')) {
      i.setAttribute('data-remota', '1'); i.removeAttribute('data-hd-ok');
      i.src = S.fotosRemotas + m[1];
      return;
    }
    i.setAttribute('data-falhou', '1'); i.setAttribute('data-hd-ok', 'falhou'); i.classList.remove('hd-filtro');
    i.src = SEM_FOTO;
  }
  document.addEventListener('error', function (e) { fotoFalhou(e.target); }, true);
  /* ---------- foto em pé (celular) num espaço deitado: mostra inteira, centralizada, sem cortar ---------- */
  var MOLDURAS = '.cimg__slide, .galeria__item, .mos__foto';
  function enquadra(img) {
    var m = img.parentNode;
    if (!m || !m.matches || !m.matches(MOLDURAS)) return;
    if (img.getAttribute('data-falhou')) { img.classList.remove('foto-inteira'); m.classList.remove('tem-foto-inteira'); return; }
    if (!img.naturalWidth) return;
    var cx = m.clientWidth, cy = m.clientHeight;
    if (!cx || !cy) return;
    // cortaria mais de 25% da foto: mostra inteira
    var inteira = img.naturalWidth / img.naturalHeight < (cx / cy) * 0.75;
    img.classList.toggle('foto-inteira', inteira);
    m.classList.toggle('tem-foto-inteira', inteira);
    if (inteira) m.style.setProperty('--foto-fundo', 'url("' + (img.currentSrc || img.src).replace(/"/g, '%22') + '")');
  }
  function enquadraTodas() { document.querySelectorAll('.cimg__slide img, .galeria__item img, .mos__foto img').forEach(function (i) { if (i.complete) enquadra(i); }); }
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') enquadra(e.target); }, true);
  var re; window.addEventListener('resize', function () { clearTimeout(re); re = setTimeout(enquadraTodas, 200); });
  enquadraTodas();

  function verificaFotos() { document.querySelectorAll('img').forEach(function (i) { if (i.complete && i.getAttribute('src') && !i.naturalWidth) fotoFalhou(i); }); }

  /* esconde o WhatsApp flutuante enquanto a área de compartilhar está visível (evita cobrir os botões) */
  function waFlutuante() {
    var alvos = document.querySelectorAll('.partilha'); if (!alvos.length || !('IntersectionObserver' in window)) return;
    var vis = new Set();
    var ob = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) vis.add(e.target); else vis.delete(e.target); });
      document.body.classList.toggle('wa-oculto', vis.size > 0);
    });
    alvos.forEach(function (a) { ob.observe(a); });
  }

  window.DGAapp = { wa: wa, toast: toast, hd: hd, atualiza: atualiza, store: store, abreModal: abreModal };

  document.addEventListener('DOMContentLoaded', function () {
    cabecalho(); cookies(); abas(); filtraveis(); paginaFavoritos(); ano(); atualiza(document); verificaFotos(); waFlutuante();
  });
})();
