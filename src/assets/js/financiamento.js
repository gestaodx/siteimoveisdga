/* DGA Imóveis — simulador de financiamento (Price e SAC) */
(function () {
  'use strict';
  var C = window.DGAcard;
  document.addEventListener('DOMContentLoaded', function () {
    var f = document.getElementById('simulador'); if (!f) return;
    var p = new URLSearchParams(location.search);
    var campos = { valor: f.querySelector('[name="valor"]'), entrada: f.querySelector('[name="entrada"]'), prazo: f.querySelector('[name="prazo"]'), taxa: f.querySelector('[name="taxa"]') };
    if (p.get('valor')) campos.valor.value = Number(p.get('valor')).toLocaleString('pt-BR');
    ['entrada', 'prazo', 'taxa'].forEach(function (k) { if (p.get(k)) campos[k].value = String(p.get(k)).replace('.', ','); });
    var sistema = p.get('sistema') === 'sac' ? 'sac' : 'price';
    var abas = f.querySelectorAll('[data-sistema]');
    function num(el) { return Number(String(el.value).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')) || 0; }

    function calc() {
      var valor = num(campos.valor), ent = Math.min(num(campos.entrada), 100) / 100, anos = Math.max(num(campos.prazo), 1), taxa = num(campos.taxa) / 100;
      var pv = valor * (1 - ent), n = Math.round(anos * 12), i = Math.pow(1 + taxa, 1 / 12) - 1;
      var primeira, ultima, total;
      if (sistema === 'price') {
        primeira = i ? pv * i / (1 - Math.pow(1 + i, -n)) : pv / n; ultima = primeira; total = primeira * n;
      } else {
        var a = pv / n; primeira = a + pv * i; ultima = a + a * i; total = pv + i * pv * (n + 1) / 2;
      }
      var out = function (k, v) { f.querySelector('[data-out="' + k + '"]').textContent = v; };
      out('parcela', valor ? C.fmt(primeira) : '—');
      out('parcela-rot', sistema === 'price' ? 'Parcela fixa estimada' : 'Primeira parcela estimada');
      out('ultima', sistema === 'sac' && valor ? 'Última parcela: ' + C.fmt(ultima) : 'Parcelas iguais durante todo o prazo');
      out('financiado', C.fmt(pv));
      out('entrada-v', C.fmt(valor * ent));
      out('renda', C.fmt(primeira / 0.3));
      out('juros', C.fmt(total - pv));
      out('total', C.fmt(total + valor * ent));
      out('n', n + ' parcelas');
      abas.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sistema') === sistema)); });
      var q = '?valor=' + Math.round(valor) + '&entrada=' + Math.round(ent * 100) + '&prazo=' + anos + '&taxa=' + (taxa * 100).toFixed(2) + '&sistema=' + sistema;
      history.replaceState(null, '', location.pathname + q);
      var wa = f.querySelector('[data-sim-wa]');
      wa.href = window.DGAapp.wa('Olá! Fiz uma simulação no site e gostaria de conversar:\n• Valor do imóvel: ' + C.fmt(valor) + '\n• Entrada: ' + Math.round(ent * 100) + '% (' + C.fmt(valor * ent) + ')\n• Prazo: ' + anos + ' anos\n• Taxa: ' + (taxa * 100).toLocaleString('pt-BR') + '% a.a.\n• Sistema: ' + sistema.toUpperCase() + '\n• Parcela estimada: ' + C.fmt(primeira));
    }
    abas.forEach(function (b) { b.addEventListener('click', function () { sistema = b.getAttribute('data-sistema'); calc(); }); });
    campos.valor.addEventListener('blur', function () { var v = num(campos.valor); if (v) campos.valor.value = v.toLocaleString('pt-BR'); });
    f.addEventListener('input', calc);
    f.addEventListener('submit', function (e) { e.preventDefault(); calc(); });
    calc();
  });
})();
