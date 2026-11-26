
/* ---------- extensão: lê a página da OLX só quando foi aberta pela análise automática ---------- */
(function () {
  chrome.runtime.sendMessage({ tipo: 'devo-ler' }, function (r) {
    if (chrome.runtime.lastError || !r || !r.ler) return;
    var inicio = Date.now();
    (function esperar() {
      var bloqueio = /just a moment|attention required|um momento/i.test(document.title) ||
        document.querySelector('#challenge-form, #cf-challenge-running, .cf-browser-verification, iframe[src*="challenges.cloudflare.com"]');
      if (bloqueio) { chrome.runtime.sendMessage({ tipo: 'bloqueio' }); return; }
      var pronto = document.getElementById('__NEXT_DATA__') || document.querySelectorAll('a[href*="/imoveis/"]').length >= 3;
      if (!pronto && Date.now() - inicio < 12000) { setTimeout(esperar, 500); return; }
      dgaLer(function () {}, function (dados) { chrome.runtime.sendMessage({ tipo: 'lido', dados: dados }); });
    })();
  });
})();
