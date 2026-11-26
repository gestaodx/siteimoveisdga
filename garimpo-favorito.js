/*
 * DGA Imóveis — favorito "Analisar na DGA". Roda na página de busca da OLX, no navegador do administrador.
 * A leitura fica em garimpo-leitor.js (entra no lugar de __LEITOR__); aqui ficam o painel e o envio para
 * garimpo.php?receber=1. Nunca lê nome nem telefone de anunciante.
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

  __LEITOR__;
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

  dgaLer(aviso, function (dados) {
    if (!dados.anuncios.length) aviso('Não achei anúncios de imóveis nesta página. Use o favorito na página com a lista de resultados da busca.');
    enviar(dados);
  });
})();
