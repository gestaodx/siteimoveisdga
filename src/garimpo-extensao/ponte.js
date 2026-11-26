/* DGA Imóveis — extensão do garimpo: ponte entre a página dgaimoveis.com/garimpo.php e a extensão. */
(function () {
  var ORIGEM = location.origin;
  document.documentElement.setAttribute('data-dga-extensao', chrome.runtime.getManifest().version);
  window.addEventListener('message', function (ev) {
    if (ev.source !== window || ev.origin !== ORIGEM || !ev.data || ev.data.tipo !== 'dga-ext-analisar') return;
    chrome.runtime.sendMessage({ tipo: 'analisar', url: String(ev.data.url || ''), paginas: Number(ev.data.paginas) || 1 }, function (r) {
      if (chrome.runtime.lastError) window.postMessage({ tipo: 'dga-ext-erro', msg: 'A extensão não respondeu. Recarregue esta página e tente de novo.' }, ORIGEM);
      else if (r && r.erro) window.postMessage({ tipo: 'dga-ext-erro', msg: r.erro }, ORIGEM);
    });
  });
  chrome.runtime.onMessage.addListener(function (m) {
    if (m && typeof m.tipo === 'string' && m.tipo.indexOf('dga-ext-') === 0) window.postMessage(m, ORIGEM);
  });
})();
