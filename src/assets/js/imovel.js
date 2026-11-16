/* DGA Imóveis — página do imóvel: galeria, tela cheia e simulação rápida */
(function () {
  'use strict';
  var C = window.DGAcard;

  function galeria() {
    var lb = document.getElementById('lightbox'); if (!lb) return;
    var fotos = JSON.parse(lb.getAttribute('data-fotos') || '[]');
    var titulo = lb.getAttribute('data-titulo') || '';
    var img = lb.querySelector('[data-lb-img]'), fundo = lb.querySelector('[data-lb-fundo]');
    var cont = lb.querySelector('[data-lb-cont]'), tira = lb.querySelector('[data-lb-tira]');
    var i = 0;
    tira.innerHTML = fotos.map(function (f, k) {
      return '<button type="button" class="lb__mini" data-lb-ir="' + k + '" aria-label="Foto ' + (k + 1) + '"><img src="' + C.esc(f) + '" alt="" loading="lazy" width="96" height="72"></button>';
    }).join('');
    function mostra(k) {
      i = (k + fotos.length) % fotos.length;
      img.removeAttribute('data-hd-ok'); img.classList.remove('hd-filtro');
      img.src = fotos[i]; img.alt = titulo + ' — foto ' + (i + 1) + ' de ' + fotos.length;
      fundo.style.backgroundImage = 'url("' + fotos[i].replace(/"/g, '%22') + '")';
      cont.textContent = (i + 1) + ' / ' + fotos.length;
      tira.querySelectorAll('.lb__mini').forEach(function (b, n) { b.setAttribute('aria-current', String(n === i)); });
      // centraliza a miniatura rolando só a faixa (scrollIntoView também rolava o visualizador no iPhone e deslocava a foto)
      var mini = tira.children[i];
      if (mini) tira.scrollTo({ left: mini.offsetLeft - (tira.clientWidth - mini.offsetWidth) / 2, behavior: 'smooth' });
      lb.scrollLeft = 0; lb.scrollTop = 0;
      img.style.width = '';
      img.onload = function () {
        if (/^blob:/.test(img.src)) return; // já é a versão tratada
        // fotos pequenas são ampliadas até 2,2x (com reamostragem e nitidez) para ocupar melhor a tela
        var palco = img.parentNode.getBoundingClientRect();
        var nw = img.naturalWidth, nh = img.naturalHeight;
        var maxW = palco.width - (window.innerWidth > 640 ? 144 : 16), maxH = window.innerHeight - 200;
        img.style.width = Math.round(Math.min(nw * 2.2, maxW, maxH * nw / nh)) + 'px';
        window.DGAapp.hd(img, true);
      };
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-lb]');
      if (a) { e.preventDefault(); if (lb.showModal) lb.showModal(); else lb.setAttribute('open', ''); mostra(Number(a.getAttribute('data-lb')) || 0); return; }
      var ir = e.target.closest('[data-lb-ir]'); if (ir) mostra(Number(ir.getAttribute('data-lb-ir')));
      var nav = e.target.closest('[data-lb-nav]'); if (nav) mostra(i + (nav.getAttribute('data-lb-nav') === 'next' ? 1 : -1));
    });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); mostra(i + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); mostra(i - 1); }
    });
    var x0 = null;
    lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) mostra(i + (dx < 0 ? 1 : -1)); x0 = null; });
  }

  function simulacao() {
    var el = document.getElementById('sim-rapida'); if (!el) return;
    var valor = Number(el.getAttribute('data-valor')) || 0;
    function calc() {
      var ent = Number(el.querySelector('[name="entrada"]').value) / 100;
      var anos = Number(el.querySelector('[name="prazo"]').value);
      var taxa = Number(String(el.querySelector('[name="taxa"]').value).replace(',', '.')) / 100;
      var pv = valor * (1 - ent), n = anos * 12, im = Math.pow(1 + taxa, 1 / 12) - 1;
      var pmt = im ? pv * im / (1 - Math.pow(1 + im, -n)) : pv / n;
      el.querySelector('[data-sim-parcela]').textContent = C.fmt(pmt);
      el.querySelector('[data-sim-ent]').textContent = C.fmt(valor * ent);
      el.querySelector('[data-sim-renda]').textContent = C.fmt(pmt / 0.3);
      el.querySelector('[data-sim-ent-pct]').textContent = Math.round(ent * 100) + '%';
      var link = el.querySelector('[data-sim-link]');
      link.href = link.getAttribute('data-base') + '?valor=' + valor + '&entrada=' + Math.round(ent * 100) + '&prazo=' + anos + '&taxa=' + (taxa * 100).toFixed(2);
    }
    el.addEventListener('input', calc); calc();
  }

  function mapaEImpressao() {
    document.addEventListener('click', function (e) {
      var m = e.target.closest('.mapa__btn');
      if (m) {
        var box = m.closest('[data-mapa-src]');
        var f = document.createElement('iframe');
        f.title = box.getAttribute('data-mapa-tit'); f.src = box.getAttribute('data-mapa-src');
        f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
        box.innerHTML = ''; box.appendChild(f);
      }
      if (e.target.closest('[data-imprimir]')) window.print();
    });
  }

  document.addEventListener('DOMContentLoaded', function () { galeria(); simulacao(); mapaEImpressao(); });
})();
