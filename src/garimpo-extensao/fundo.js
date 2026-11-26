/*
 * DGA Imóveis — extensão do garimpo (Chrome). A página do garimpo manda o endereço de uma busca da OLX; a extensão
 * abre a busca numa aba, lê página por página (até 5, com pausa entre elas) e devolve os anúncios à página do garimpo.
 * Lê só dados dos imóveis; nunca nome, telefone nem descrição. Não muda nada na OLX.
 */
var RE_OLX = /^https:\/\/([a-z0-9-]+\.)*olx\.com\.br\/\S*$/i;
var DGA = 'https://dgaimoveis.com/garimpo.php';

function ler(tab) { return chrome.storage.session.get('job:' + tab).then(function (o) { return o['job:' + tab]; }); }
function gravar(tab, j) { var o = {}; o['job:' + tab] = j; return chrome.storage.session.set(o); }
function apagar(tab) { return chrome.storage.session.remove('job:' + tab); }
function avisar(j, m) { chrome.tabs.sendMessage(j.dga, m).catch(function () {}); }
function enderecoDaPagina(base, n) { var u = new URL(base); if (n > 1) u.searchParams.set('o', String(n)); else u.searchParams.delete('o'); return u.href; }

chrome.runtime.onMessage.addListener(function (m, sender, responder) {
  var tab = sender.tab && sender.tab.id;
  if (!m || tab === undefined) return;

  if (m.tipo === 'analisar') {
    if (!sender.url || sender.url.indexOf(DGA) !== 0) return;
    if (!RE_OLX.test(m.url)) { responder({ erro: 'Cole o endereço de uma busca da OLX (olx.com.br).' }); return; }
    var inicio = Number(new URL(m.url).searchParams.get('o')) || 1, total = Math.max(1, Math.min(5, m.paginas | 0));
    chrome.tabs.create({ url: enderecoDaPagina(m.url, inicio), active: false })
      .then(function (t) { return gravar(t.id, { dga: tab, base: m.url, n: inicio, inicio: inicio, fim: inicio + total - 1, vistos: [] }); })
      .then(function () { responder({ ok: true }); }, function () { responder({ erro: 'Não consegui abrir a busca da OLX.' }); });
    return true;
  }

  if (m.tipo === 'devo-ler') { ler(tab).then(function (j) { responder({ ler: !!j }); }); return true; }

  if (m.tipo === 'bloqueio') {
    ler(tab).then(function (j) { if (!j) return; chrome.tabs.update(tab, { active: true }); avisar(j, { tipo: 'dga-ext-bloqueio' }); });
    return;
  }

  if (m.tipo === 'lido') {
    ler(tab).then(function (j) {
      if (!j) return;
      var ids = (m.dados.anuncios || []).map(function (a) { return a.id; });
      var novos = ids.filter(function (id) { return j.vistos.indexOf(id) < 0; });
      if (ids.length && novos.length) avisar(j, { tipo: 'dga-ext-pagina', dados: m.dados, pagina: j.n - j.inicio + 1, total: j.fim - j.inicio + 1 });
      else if (j.n === j.inicio) avisar(j, { tipo: 'dga-ext-vazio', chaves: m.dados.chaves || [] });
      if (!novos.length || j.n >= j.fim) {
        avisar(j, { tipo: 'dga-ext-fim' });
        apagar(tab).then(function () { chrome.tabs.remove(tab).catch(function () {}); });
        return;
      }
      j.vistos = j.vistos.concat(ids); j.n += 1;
      gravar(tab, j).then(function () {
        avisar(j, { tipo: 'dga-ext-andamento', pagina: j.n - j.inicio + 1, total: j.fim - j.inicio + 1 });
        setTimeout(function () { chrome.tabs.update(tab, { url: enderecoDaPagina(j.base, j.n) }).catch(function () {}); }, 3000 + Math.random() * 3000);
      });
    });
  }
});

/* aba da OLX fechada no meio: avisa a página do garimpo */
chrome.tabs.onRemoved.addListener(function (tab) {
  ler(tab).then(function (j) { if (j) { avisar(j, { tipo: 'dga-ext-cancelado' }); apagar(tab); } });
});
