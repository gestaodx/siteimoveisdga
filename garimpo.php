<?php
/*
 * DGA Imóveis — Garimpo de anúncios (OLX primeiro). Página privada: fora do menu e do Google.
 *
 * Como funciona: o administrador abre uma busca da OLX no Chrome do computador e toca no favorito
 * "Analisar na DGA". O favorito lê os anúncios daquela página (só dados do imóvel; nada de nome ou
 * telefone) e manda para cá. Aqui cada anúncio recebe flag verde (entrar em contato) ou vermelha (não),
 * com o motivo, e a ferramenta monta a rota por bairro e rua a partir do endereço informado.
 * O contato é sempre feito pela equipe da DGA, pelo próprio anúncio, e termina na autorização de cadastro.
 *
 * Acesso: administrador = mesmo código do painel de autorizações (mesma sessão).
 *         parceiro = e-mail + código cadastrados pelo administrador; vê só as análises compartilhadas com ele.
 * Dados em garimpo-dga/, fora da pasta publicada.
 */
require __DIR__ . '/autorizacao-comum.php';
require __DIR__ . '/garimpo-analise.php';
aut_cabecalhos();
@set_time_limit(150);

/*
 * Página que recebe os anúncios do favorito. Abre a partir da OLX (outro site), por isso NÃO abre a sessão
 * aqui: o navegador não manda o cookie da sessão nessa abertura e o PHP criaria uma sessão nova, desconectando
 * o administrador. A conferência do login é feita depois, pelo JavaScript da página (mesmo site, com cookie).
 * Os dados chegam por postMessage (janela aberta pelo favorito) ou, se a janela falhar, por um formulário
 * enviado pela página da OLX (conferido pelo cabeçalho Origin).
 */
function g_pagina_receber() {
    $embutido = null; $erro = '';
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $origem = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
        $bruto = (string) ($_POST['dados'] ?? '');
        $d = strlen($bruto) < 900000 ? json_decode($bruto, true) : null;
        if (!preg_match('#^https://([a-z0-9-]+\.)*olx\.com\.br$#i', $origem)) $erro = 'Envio recusado: use o favorito "Analisar na DGA" numa página da OLX.';
        elseif (!is_array($d) || ($d['tipo'] ?? '') !== 'dga-anuncios' || !is_array($d['anuncios'] ?? null)) $erro = 'Não recebi os anúncios. Toque de novo no favorito.';
        else $embutido = $d;
    }
    echo aut_head('Analisar anúncios | DGA Imóveis'); ?>
<main class="folha" style="max-width:560px">
<?= aut_timbre() ?>
<h1>Analisar anúncios da OLX</h1>
<div class="aviso" id="estado" aria-live="polite"><p><?= $erro ? e($erro) : 'Esperando os anúncios da página da OLX…' ?></p></div>
<div id="escolha" hidden>
<p style="margin:0 0 10px">Recebi <strong id="qtd">0</strong> anúncios. Onde colocar?</p>
<button class="enviar" type="button" data-destino="nova" style="margin-bottom:10px">Criar uma análise nova</button>
<div id="juntar"></div>
</div>
</main>
<style>.juntar{display:block;width:100%;font:inherit;font-weight:600;text-align:left;padding:12px 14px;margin:0 0 8px;border-radius:10px;border:1.5px solid var(--cobalto);background:#fff;color:var(--cobalto);cursor:pointer}.juntar small{display:block;font-weight:400;color:var(--suave)}</style>
<?php if ($embutido): ?><script type="application/json" id="dados-post"><?= json_encode($embutido, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script><?php endif; ?>
<script>
(function () {
  var dados = null, chave = '', est = document.getElementById('estado'), escolha = document.getElementById('escolha');
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function aviso(html, cls) { est.hidden = false; est.className = 'aviso ' + (cls || ''); est.innerHTML = '<p>' + html + '</p>'; }
  function botaoDeNovo(html) {
    aviso(html + ' <button type="button" class="btn-sec" id="de-novo">Tentar de novo</button>', 'erro');
    document.getElementById('de-novo').addEventListener('click', conferir);
  }
  function conferir() {
    aviso('Conferindo o acesso…');
    fetch('/garimpo.php?sessao=1', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (s) {
      if (!s.adm) { botaoDeNovo('Para salvar a análise, entre como administrador: <a href="/garimpo.php" target="_blank" rel="noopener">abrir o login em outra aba</a>. Depois volte aqui e toque em'); return; }
      chave = s.chave; est.hidden = true;
      document.getElementById('qtd').textContent = dados.anuncios.length;
      var cx = document.getElementById('juntar'); cx.textContent = '';
      if (s.ultimas && s.ultimas.length) cx.insertAdjacentHTML('beforeend', '<p style="margin:14px 0 8px;font-weight:600">Ou juntar com uma análise que já existe:</p>');
      (s.ultimas || []).forEach(function (u) { var b = document.createElement('button'); b.type = 'button'; b.className = 'juntar'; b.dataset.destino = u.id; b.textContent = u.nome; var m = document.createElement('small'); m.textContent = u.n + ' anúncios · atualizada ' + u.quando; b.appendChild(m); cx.appendChild(b); });
      escolha.hidden = false;
    }).catch(function () { botaoDeNovo('Falha de conexão.'); });
  }
  function receber(d) {
    if (dados || !d || d.tipo !== 'dga-anuncios' || !Array.isArray(d.anuncios)) return;
    dados = d;
    if (!d.anuncios.length) { aviso('Não achei anúncios de imóveis nessa página da OLX. Use o favorito na página com a lista de resultados da busca.' + (d.chaves && d.chaves.length ? '<br><small>Campos vistos: ' + esc(d.chaves.join(', ')) + '</small>' : ''), 'erro'); return; }
    conferir();
  }
  escolha.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-destino]'); if (!b || !dados) return;
    escolha.hidden = true; aviso('Analisando…');
    var corpo = { chave: chave, destino: b.dataset.destino, pagina: dados.pagina, titulo: dados.titulo, anuncios: dados.anuncios, chaves: dados.chaves };
    fetch('/garimpo.php?acao=importar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json(); }).then(function (r) {
        if (r.ok) { location.href = '/garimpo.php?a=' + r.id + '&recebidos=' + r.recebidos + '&novos=' + r.novos; return; }
        aviso(esc(r.erro || 'Não deu certo.') + (r.diagnostico ? '<br><small>Campos vistos: ' + esc(r.diagnostico.join(', ')) + '</small>' : ''), 'erro');
      }).catch(function () { botaoDeNovo('Falha de conexão.'); });
  });
  var embutido = document.getElementById('dados-post');
  if (embutido) { try { receber(JSON.parse(embutido.textContent)); } catch (e) { aviso('Não recebi os anúncios. Toque de novo no favorito.', 'erro'); } return; }
  if (<?= $erro ? 'true' : 'false' ?>) { est.className = 'aviso erro'; return; }
  window.addEventListener('message', function (ev) { if (ev.source === window.opener && /^https:\/\/([a-z0-9-]+\.)*olx\.com\.br$/.test(ev.origin)) receber(ev.data); });
  if (!window.opener) { aviso('Abra esta página pelo favorito "Analisar na DGA", numa página de busca da OLX. <a href="/garimpo.php">Ir para o garimpo</a>', 'erro'); return; }
  /* avisa a página da OLX que está pronta (sem dados); repete até os anúncios chegarem */
  var vezes = 0;
  (function pronto() {
    if (dados) return;
    if (!window.opener || ++vezes > 80) { aviso('Os anúncios não chegaram. Volte à página da OLX e toque de novo no favorito.', 'erro'); return; }
    try { window.opener.postMessage('dga-pronto', '*'); } catch (e) {}
    setTimeout(pronto, 400);
  })();
})();
</script>
</body></html>
<?php exit; }
if (isset($_GET['receber'])) g_pagina_receber();

session_name('dga_painel');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => !getenv('DGA_TESTE_HTTP'), 'httponly' => true, 'samesite' => 'Strict']);
session_start();
if (time() - ($_SESSION['visto'] ?? 0) > 7200 && (!empty($_SESSION['adm']) || !empty($_SESSION['parceiro']))) { $_SESSION = []; session_regenerate_id(true); }
if (empty($_SESSION['chave'])) $_SESSION['chave'] = bin2hex(random_bytes(16));
$EU = '/garimpo.php';
$ADM = !empty($_SESSION['adm']);
$PARC = $ADM ? '' : (string) ($_SESSION['parceiro'] ?? '');
if ($ADM || $PARC) $_SESSION['visto'] = time();

/* ---------- armazenamento ---------- */
function g_dir($sub = '') {
    $d = dirname(__DIR__) . '/garimpo-dga' . ($sub ? "/$sub" : '');
    if (!is_dir($d)) { @mkdir($d, 0750, true); @file_put_contents(dirname(__DIR__) . '/garimpo-dga/.htaccess', "Require all denied\n"); }
    return $d;
}
function g_ler($arq, $padrao) { $f = g_dir() . "/$arq"; $j = is_file($f) ? json_decode((string) file_get_contents($f), true) : null; return is_array($j) ? $j : $padrao; }
function g_gravar($arq, $dados) {
    $f = g_dir() . "/$arq"; $tmp = "$f.tmp" . bin2hex(random_bytes(3));
    file_put_contents($tmp, json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX); @chmod($tmp, 0640); rename($tmp, $f);
}
function g_id_ok($id) { return is_string($id) && preg_match('/^[a-f0-9]{16}$/', $id); }
function g_analise($id) { g_dir('analises'); return g_id_ok($id) ? g_ler("analises/$id.json", null) : null; }
function g_salvar_analise($a) { g_dir('analises'); $a['atualizadaEm'] = time(); g_gravar("analises/{$a['id']}.json", $a); }
function g_analises() {
    $l = [];
    foreach ((array) glob(g_dir('analises') . '/*.json') as $f) { $a = json_decode((string) file_get_contents($f), true); if (is_array($a)) $l[] = $a; }
    usort($l, function ($x, $y) { return ($y['atualizadaEm'] ?? 0) <=> ($x['atualizadaEm'] ?? 0); });
    return $l;
}
function g_pode_ver($a, $adm, $parc) { return $a && ($adm || ($parc !== '' && in_array($parc, $a['compartilhada'] ?? [], true))); }
function g_json($dados, $cod = 200) { http_response_code($cod); header('Content-Type: application/json; charset=utf-8'); echo json_encode($dados, JSON_UNESCAPED_UNICODE); exit; }
function g_reais($v) { return 'R$ ' . number_format((float) $v, 0, ',', '.'); }

/* ---------- entrar / sair ---------- */
$erroLogin = '';
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$chaveOk = $post && hash_equals($_SESSION['chave'], (string) ($_POST['chave'] ?? ''));
if ($post && in_array($_POST['acao'] ?? '', ['entrar', 'entrar-parceiro'], true)) {
    $ipH = substr(hash('sha256', aut_ip() . '|gar'), 0, 16);
    $tent = g_ler('tentativas.json', []); $agora = time();
    foreach ($tent as $k => $t) if ($agora - ($t['ultima'] ?? 0) > 900) unset($tent[$k]);
    $ok = false;
    if (($tent[$ipH]['erros'] ?? 0) >= 5) { http_response_code(429); $erroLogin = 'Muitas tentativas. Espere 15 minutos e tente de novo.'; }
    elseif ($chaveOk && $_POST['acao'] === 'entrar' && password_verify((string) ($_POST['codigo'] ?? ''), AUT_HASH_PAINEL)) {
        session_regenerate_id(true); $_SESSION['adm'] = true; unset($_SESSION['parceiro']); $ok = true;
    } elseif ($chaveOk && $_POST['acao'] === 'entrar-parceiro') {
        $email = mb_strtolower(trim((string) ($_POST['email'] ?? '')));
        $p = g_ler('parceiros.json', [])[$email] ?? null;
        if ($p && !empty($p['ativo']) && password_verify((string) ($_POST['codigo'] ?? ''), $p['hash'])) {
            session_regenerate_id(true); $_SESSION['parceiro'] = $email; unset($_SESSION['adm']); $ok = true;
        }
    }
    if ($ok) {
        unset($tent[$ipH]); g_gravar('tentativas.json', $tent); $_SESSION['visto'] = $agora;
        $volta = (string) ($_POST['volta'] ?? '');
        header('Location: ' . (preg_match('#^/garimpo\.php(\?[a-z0-9=&]*)?$#i', $volta) ? $volta : $EU), true, 303); exit;
    }
    if (!$erroLogin) { $tent[$ipH] = ['erros' => ($tent[$ipH]['erros'] ?? 0) + 1, 'ultima' => $agora]; usleep(600000); $erroLogin = 'E-mail ou código incorreto.'; }
    g_gravar('tentativas.json', $tent);
}
if ($post && ($_POST['acao'] ?? '') === 'sair' && $chaveOk) { $_SESSION = []; session_destroy(); header('Location: ' . $EU, true, 303); exit; }

/* ---------- recepção dos anúncios mandados pelo favorito (JSON) ---------- */
if (isset($_GET['sessao'])) {
    $ult = $ADM ? array_map(function ($a) { return ['id' => $a['id'], 'nome' => $a['nome'], 'n' => count($a['anuncios']), 'quando' => date('d/m H:i', $a['atualizadaEm'] ?? 0)]; }, array_slice(g_analises(), 0, 5)) : [];
    g_json(['adm' => $ADM, 'chave' => $ADM ? $_SESSION['chave'] : '', 'ultimas' => $ult]);
}
if (($_GET['acao'] ?? '') === 'importar') {
    if (!$ADM) g_json(['erro' => 'Entre como administrador e toque de novo no favorito.'], 403);
    $in = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($in) || !hash_equals($_SESSION['chave'], (string) ($in['chave'] ?? ''))) g_json(['erro' => 'Sessão expirada. Recarregue e toque de novo no favorito.'], 403);
    $pagina = (string) ($in['pagina'] ?? '');
    if (!preg_match('#^https://([a-z0-9-]+\.)*olx\.com\.br/#i', $pagina)) g_json(['erro' => 'Use o favorito numa página de busca da OLX.'], 422);
    $novos = [];
    foreach (array_slice((array) ($in['anuncios'] ?? []), 0, 120) as $a) { $n = is_array($a) ? gar_normalizar($a) : null; if ($n) $novos[$n['id']] = $n; }
    if (!$novos) g_json(['erro' => 'Nenhum anúncio de imóvel reconhecido nesta página.', 'diagnostico' => array_slice((array) ($in['chaves'] ?? []), 0, 60)], 422);
    $destino = (string) ($in['destino'] ?? 'nova');
    $a = $destino !== 'nova' ? g_analise($destino) : null;
    if (!$a) {
        $id = bin2hex(random_bytes(8));
        $titulo = gar_txt(preg_replace('/\s*[|-]\s*OLX.*$/i', '', (string) ($in['titulo'] ?? '')), 80);
        $a = ['id' => $id, 'nome' => $titulo !== '' ? $titulo : 'Busca de ' . date('d/m H:i'), 'criadaEm' => time(), 'paginas' => [], 'anuncios' => [], 'compartilhada' => [], 'status' => [], 'rota' => null];
    }
    $antes = count($a['anuncios']);
    foreach ($novos as $id => $n) $a['anuncios'][$id] = $n; // anúncio repetido: fica a leitura mais nova
    if (!in_array($pagina, $a['paginas'], true)) $a['paginas'][] = $pagina;
    $a['rota'] = null; // anúncios mudaram: a rota precisa ser refeita
    g_salvar_analise($a);
    g_json(['ok' => true, 'id' => $a['id'], 'recebidos' => count($novos), 'novos' => count($a['anuncios']) - $antes, 'total' => count($a['anuncios'])]);
}

/* ---------- página de login ---------- */
function g_login($erro) {
    $volta = e($_SERVER['REQUEST_URI'] ?? '/garimpo.php');
    echo aut_head('Garimpo | DGA Imóveis'); ?>
<main class="folha" style="max-width:460px">
<?= aut_timbre() ?>
<h1>Garimpo de anúncios</h1>
<p class="intro">Área restrita da DGA Imóveis.</p>
<?php if ($erro): ?><div class="aviso erro" role="alert"><p><?= e($erro) ?></p></div><?php endif; ?>
<form method="post" action="/garimpo.php" class="caixa" style="padding-top:18px">
<h2>Administrador</h2>
<input type="hidden" name="acao" value="entrar"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><input type="hidden" name="volta" value="<?= $volta ?>">
<div class="campo"><label for="codigo">Código de acesso</label><div class="senha"><input type="password" id="codigo" name="codigo" autocomplete="current-password" autocapitalize="off" spellcheck="false" required><button type="button" class="ver" aria-pressed="false" aria-label="Mostrar código">Mostrar</button></div></div>
<button class="enviar" type="submit" style="margin-bottom:12px">Entrar</button>
</form>
<form method="post" action="/garimpo.php" class="caixa" style="padding-top:18px">
<h2>Parceiro</h2>
<input type="hidden" name="acao" value="entrar-parceiro"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><input type="hidden" name="volta" value="<?= $volta ?>">
<div class="campo"><label for="email">E-mail</label><input type="text" id="email" name="email" inputmode="email" autocomplete="email" autocapitalize="off" required></div>
<div class="campo"><label for="codigo2">Código</label><div class="senha"><input type="password" id="codigo2" name="codigo" autocomplete="current-password" autocapitalize="off" spellcheck="false" required><button type="button" class="ver" aria-pressed="false" aria-label="Mostrar código">Mostrar</button></div></div>
<button class="enviar" type="submit" style="margin-bottom:12px;background:#fff;border:1.5px solid var(--marinho)">Entrar como parceiro</button>
</form>
</main>
<style>.senha{position:relative}.senha input{padding-right:96px}.senha .ver{position:absolute;right:4px;top:50%;transform:translateY(-50%);font:inherit;font-size:.875rem;font-weight:650;color:var(--cobalto);background:none;border:0;padding:8px 10px;cursor:pointer;min-height:40px}</style>
<script>[].forEach.call(document.querySelectorAll('.ver'),function(b){b.addEventListener('click',function(){var i=b.previousElementSibling,v=i.type==='password';i.type=v?'text':'password';b.textContent=v?'Esconder':'Mostrar';b.setAttribute('aria-pressed',v);b.setAttribute('aria-label',v?'Esconder código':'Mostrar código');});});
[].forEach.call(document.querySelectorAll('form'),function(f){f.addEventListener('submit',function(){[].forEach.call(f.querySelectorAll('input[name=codigo]'),function(i){i.type='password'})})});</script>
</body></html>
<?php exit; }

if (!$ADM && !$PARC) g_login($erroLogin);

if (isset($_GET['extensao']) && $ADM) {
    $zip = __DIR__ . '/garimpo-extensao.zip';
    if (!is_file($zip)) { http_response_code(404); exit('Extensão não encontrada.'); }
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="dga-garimpo-extensao.zip"');
    header('Content-Length: ' . filesize($zip));
    readfile($zip); exit;
}

/* ---------- ações do administrador ---------- */
if ($post && $chaveOk && $ADM) {
    $acao = $_POST['acao'] ?? '';
    $a = g_analise((string) ($_POST['a'] ?? ''));
    if ($acao === 'status' && $a) {
        $id = preg_replace('/\D/', '', (string) ($_POST['anuncio'] ?? ''));
        $st = (string) ($_POST['st'] ?? '');
        if (isset($a['anuncios'][$id]) && in_array($st, ['', 'contatado', 'captado', 'descartado'], true)) { if ($st === '') unset($a['status'][$id]); else $a['status'][$id] = $st; g_salvar_analise($a); }
        header('Location: ' . $EU . '?a=' . $a['id'] . '#ad-' . $id, true, 303); exit;
    }
    if ($acao === 'renomear' && $a) { $n = gar_txt($_POST['nome'] ?? '', 80); if ($n !== '') { $a['nome'] = $n; g_salvar_analise($a); } header('Location: ' . $EU . '?a=' . $a['id'], true, 303); exit; }
    if ($acao === 'apagar' && $a) { @unlink(g_dir('analises') . "/{$a['id']}.json"); header('Location: ' . $EU, true, 303); exit; }
    if ($acao === 'compartilhar' && $a) {
        $ps = g_ler('parceiros.json', []);
        $a['compartilhada'] = array_values(array_filter((array) ($_POST['com'] ?? []), function ($e) use ($ps) { return isset($ps[$e]); }));
        g_salvar_analise($a); header('Location: ' . $EU . '?a=' . $a['id'] . '#compartilhar', true, 303); exit;
    }
    if ($acao === 'rota' && $a) {
        $res = g_montar_rota($a, gar_txt($_POST['partida'] ?? '', 160), ($_POST['modo'] ?? '') === 'moto' ? 'moto' : 'carro');
        if (is_string($res)) $_SESSION['erroRota'] = $res; else { $a['rota'] = $res; g_salvar_analise($a); }
        header('Location: ' . $EU . '?a=' . $a['id'] . '#rota', true, 303); exit;
    }
    if ($acao === 'parceiro-novo') {
        $ps = g_ler('parceiros.json', []);
        $email = mb_strtolower(trim((string) ($_POST['email'] ?? '')));
        $nome = gar_txt($_POST['nome'] ?? '', 60);
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $cod = substr(str_replace(['+', '/', '='], ['', '', ''], base64_encode(random_bytes(12))), 0, 12);
            $ps[$email] = ['nome' => $nome, 'hash' => password_hash($cod, PASSWORD_BCRYPT), 'criadoEm' => time(), 'ativo' => true];
            g_gravar('parceiros.json', $ps);
            $_SESSION['codigoNovo'] = ['email' => $email, 'codigo' => $cod];
        }
        header('Location: ' . $EU . '?parceiros=1', true, 303); exit;
    }
    if ($acao === 'parceiro-remover') {
        $ps = g_ler('parceiros.json', []); unset($ps[mb_strtolower((string) ($_POST['email'] ?? ''))]); g_gravar('parceiros.json', $ps);
        header('Location: ' . $EU . '?parceiros=1', true, 303); exit;
    }
}

/* ---------- rota: bairro e rua de cada anúncio verde, da mais próxima para a mais distante ---------- */
function g_http_json($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => ['User-Agent: DGA-Imoveis-garimpo/1.0 (+https://dgaimoveis.com; contato pelo site)', 'Accept-Language: pt-BR']]);
    $r = curl_exec($ch); $cod = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    return $cod === 200 ? json_decode((string) $r, true) : null;
}
// localização pelo OpenStreetMap (Nominatim: 1 consulta por segundo, com cache de 30 dias)
function g_geo($q) {
    static $ultima = 0, $consultas = 0;
    $cache = g_ler('geo.json', []); $k = mb_strtolower($q);
    if (isset($cache[$k]) && time() - $cache[$k]['t'] < 30 * 86400) return $cache[$k]['ll'];
    if (++$consultas > 50) { $GLOBALS['g_geo_limite'] = true; return null; } // o mapa aceita 1 consulta por segundo: o resto fica para o próximo clique
    $esp = 1.1 - (microtime(true) - $ultima); if ($esp > 0) usleep((int) ($esp * 1e6));
    $ultima = microtime(true);
    $r = g_http_json('https://nominatim.openstreetmap.org/search?' . http_build_query(['q' => $q, 'format' => 'json', 'limit' => 1, 'countrycodes' => 'br']));
    $ll = isset($r[0]['lat']) ? [round((float) $r[0]['lat'], 6), round((float) $r[0]['lon'], 6)] : null;
    $cache[$k] = ['ll' => $ll, 't' => time()]; g_gravar('geo.json', $cache);
    return $ll;
}
function g_rua_do_cep($cep) {
    if (!preg_match('/^\d{5}-\d{3}$/', $cep)) return null;
    $cache = g_ler('cep.json', []);
    if (!array_key_exists($cep, $cache)) {
        $r = g_http_json('https://viacep.com.br/ws/' . str_replace('-', '', $cep) . '/json/');
        $cache[$cep] = $r && empty($r['erro']) ? ['rua' => gar_txt($r['logradouro'] ?? '', 80), 'bairro' => gar_txt($r['bairro'] ?? '', 60)] : null;
        g_gravar('cep.json', $cache);
    }
    return $cache[$cep];
}
function g_montar_rota($a, $partida, $modo) {
    if ($partida === '') return 'Informe o endereço de partida.';
    $verdes = array_filter(gar_analisar(array_values($a['anuncios'])), function ($x) use ($a) { return $x['flag'] === 'verde' && !in_array($a['status'][$x['id']] ?? '', ['captado', 'descartado'], true); });
    if (!$verdes) return 'Não há anúncios com flag verde para visitar.';
    $qPart = preg_match('/belo horizonte|contagem|betim|nova lima|\bbh\b/i', $partida) ? $partida : "$partida, Belo Horizonte, MG";
    $ini = g_geo($qPart . ', Brasil');
    if (!$ini) return 'Não encontrei o endereço de partida no mapa. Confira rua, número e bairro.';
    $grupos = [];
    foreach ($verdes as $x) {
        $cidade = $x['cidade'] ?: 'Belo Horizonte';
        $rua = $x['cep'] ? g_rua_do_cep($x['cep']) : null;
        $bairro = ($rua['bairro'] ?? '') ?: $x['bairro'];
        $nome = ($rua['rua'] ?? '') !== '' ? $rua['rua'] . ' — ' . $bairro : $bairro;
        if ($nome === '') continue;
        $k = mb_strtolower("$nome|$cidade");
        if (!isset($grupos[$k])) $grupos[$k] = ['nome' => $nome, 'bairro' => $bairro, 'rua' => $rua['rua'] ?? '', 'cidade' => $cidade, 'anuncios' => []];
        $grupos[$k]['anuncios'][] = ['id' => $x['id'], 'titulo' => $x['titulo'], 'url' => $x['url'], 'preco' => $x['preco']];
    }
    $paradas = []; $fora = [];
    foreach (array_slice($grupos, 0, 40) as $g) {
        $ll = $g['rua'] ? g_geo("{$g['rua']}, {$g['bairro']}, {$g['cidade']}, MG, Brasil") : null;
        if (!$ll) $ll = g_geo("{$g['bairro']}, {$g['cidade']}, MG, Brasil");
        if ($ll && gar_km($ini, $ll) < 80) { $g['ll'] = $ll; $paradas[] = $g; } else $fora[] = $g['nome'];
    }
    if (!empty($GLOBALS['g_geo_limite'])) return 'Localizei parte dos bairros no mapa (o mapa gratuito responde devagar). Toque de novo em "Montar a rota" para completar.';
    if (!$paradas) return 'Não consegui localizar os bairros dos anúncios no mapa.';
    [$ordem, $km] = gar_ordenar_rota($ini, $paradas);
    return ['partida' => $partida, 'modo' => $modo, 'criadaEm' => time(), 'km' => $km, 'paradas' => $ordem, 'naoLocalizados' => $fora,
        'links' => gar_links_maps($partida . (stripos($partida, 'belo horizonte') === false ? ', Belo Horizonte' : ''), $ordem, 'driving')];
}

/* ---------- telas ---------- */
$css = <<<CSS
<style>
.topo{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:22px 0 4px}.topo h1{margin:0}
.lnk{font:inherit;font-size:.875rem;font-weight:600;color:var(--cobalto);background:none;border:0;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:4px}
.resumo{color:var(--suave);margin:0 0 18px}
.lista{list-style:none;margin:0;padding:0}
.lista>li{background:#fff;border:1px solid var(--pedra-300);border-left:5px solid var(--pedra-300);border-radius:10px;padding:12px 14px;margin:0 0 10px}
.lista>li.verde{border-left-color:#11793D}.lista>li.vermelha{border-left-color:#B3261E}
.l1{display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap}
.l1 a{font-weight:650;color:var(--tinta)}
.selo{font-size:.75rem;font-weight:700;padding:3px 8px;border-radius:20px;background:var(--pedra);white-space:nowrap}
.verde .selo{background:#E3F3E8;color:#11793D}.vermelha .selo{background:#FCE8E6;color:#B3261E}
.dados{font-size:.875rem;color:var(--texto);margin:4px 0}
.motivos{margin:4px 0 0;padding-left:18px;font-size:.8125rem;color:var(--suave)}
.motivos.al{color:#7A5B00}
.st{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.st button{font:inherit;font-size:.75rem;font-weight:650;padding:5px 9px;border-radius:20px;border:1px solid var(--pedra-300);background:#fff;color:var(--texto);cursor:pointer}
.st button[aria-pressed=true]{background:var(--marinho);color:#fff;border-color:var(--marinho)}
.bloco{background:#fff;border:1.5px solid var(--marinho);border-radius:10px;padding:16px;margin:0 0 20px}
.bloco h2{margin:0 0 8px;font-size:1.0625rem;color:var(--marinho)}
.parada{padding:8px 0;border-bottom:1px solid var(--pedra-300)}.parada:last-child{border:0}
.parada b{color:var(--marinho)}.parada a{font-size:.875rem}
.botoes{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}
.botoes a,.botoes button{font:inherit;font-size:.875rem;font-weight:650;text-decoration:none;padding:9px 12px;border-radius:8px;border:1.5px solid var(--cobalto);background:#fff;color:var(--cobalto);cursor:pointer}
.botoes .pri{background:var(--cobalto);color:#fff}
.favorito{display:inline-block;font-weight:700;padding:10px 14px;border-radius:8px;background:var(--ipe);color:var(--marinho);text-decoration:none;border:2px dashed var(--marinho);cursor:grab}
details summary{cursor:pointer;font-weight:650;color:var(--marinho);margin:6px 0 10px}
.tab{width:100%;border-collapse:collapse;font-size:.875rem}.tab td,.tab th{padding:6px 4px;border-bottom:1px solid var(--pedra-300);text-align:left}
</style>
CSS;
function g_topo($titulo, $css) {
    global $ADM, $PARC;
    echo aut_head($titulo . ' | DGA Imóveis') . $css . '<main class="folha" style="max-width:860px">' . aut_timbre();
    echo '<div class="topo"><h1>' . e($titulo) . '</h1><form method="post" action="/garimpo.php"><input type="hidden" name="acao" value="sair"><input type="hidden" name="chave" value="' . e($_SESSION['chave']) . '"><button class="lnk" type="submit">Sair</button></form></div>';
    echo '<p class="resumo">' . ($ADM ? 'Administrador' : 'Parceiro: ' . e($PARC)) . ' · <a href="/garimpo.php">Todas as análises</a>' . ($ADM ? ' · <a href="/garimpo.php?parceiros=1">Parceiros</a> · <a href="/autorizacao-painel.php">Autorizações</a>' : '') . '</p>';
}
function g_rodape() { echo '<p class="rodape">Página restrita: não aparece no site nem no Google. O contato com proprietários é feito só pela equipe da DGA, pelo próprio anúncio.</p></main></body></html>'; exit; }

/* parceiros */
if (isset($_GET['parceiros']) && $ADM) {
    $ps = g_ler('parceiros.json', []); $novo = $_SESSION['codigoNovo'] ?? null; unset($_SESSION['codigoNovo']);
    g_topo('Parceiros', $css);
    if ($novo): ?>
<div class="aviso ok"><h2>Parceiro cadastrado</h2><p>Envie ao parceiro, por um canal seguro, o endereço <strong>https://dgaimoveis.com/garimpo.php</strong>, o e-mail <strong><?= e($novo['email']) ?></strong> e o código <strong style="font-size:1.125rem;letter-spacing:.04em"><?= e($novo['codigo']) ?></strong>. Este código não aparece de novo.</p></div>
<?php endif; ?>
<form method="post" action="/garimpo.php" class="bloco"><h2>Cadastrar parceiro</h2>
<input type="hidden" name="acao" value="parceiro-novo"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<div class="grade"><div class="campo c3"><label for="pn">Nome</label><input type="text" id="pn" name="nome" maxlength="60"></div>
<div class="campo c3"><label for="pe">E-mail</label><input type="text" id="pe" name="email" inputmode="email" required></div></div>
<button class="enviar" type="submit">Cadastrar e gerar código</button>
<p class="nota">Se cadastrar de novo um e-mail que já existe, o código antigo deixa de valer.</p></form>
<div class="bloco"><h2>Cadastrados</h2>
<?php if (!$ps): ?><p class="resumo">Nenhum parceiro ainda.</p><?php else: ?>
<table class="tab"><tr><th>Nome</th><th>E-mail</th><th>Desde</th><th></th></tr>
<?php foreach ($ps as $em => $p): ?><tr><td><?= e($p['nome'] ?? '') ?></td><td><?= e($em) ?></td><td><?= e(date('d/m/Y', $p['criadoEm'] ?? 0)) ?></td>
<td><form method="post" action="/garimpo.php" onsubmit="return confirm('Remover o acesso deste parceiro?')"><input type="hidden" name="acao" value="parceiro-remover"><input type="hidden" name="email" value="<?= e($em) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><button class="lnk" type="submit">Remover</button></form></td></tr><?php endforeach; ?>
</table><?php endif; ?></div>
<?php g_rodape(); }

/* uma análise */
$a = g_analise((string) ($_GET['a'] ?? ''));
if (isset($_GET['a'])) {
    if (!g_pode_ver($a, $ADM, $PARC)) { http_response_code(404); g_topo('Análise não encontrada', $css); echo '<div class="aviso erro"><p>Esta análise não existe ou não foi compartilhada com você.</p></div>'; g_rodape(); }
    $ads = gar_analisar(array_values($a['anuncios']));
    $verdes = array_values(array_filter($ads, function ($x) { return $x['flag'] === 'verde'; }));
    $verm = array_values(array_filter($ads, function ($x) { return $x['flag'] !== 'verde'; }));
    $ST = ['contatado' => 'Contatado', 'captado' => 'Captado', 'descartado' => 'Descartado'];
    g_topo($a['nome'], $css);
    if (isset($_GET['recebidos'])) {
        $pg = (int) ($_GET['paginas'] ?? 0);
        echo '<div class="aviso ok"><p>Recebi ' . (int) $_GET['recebidos'] . ' anúncios ' . ($pg > 1 ? "de $pg páginas da busca" : 'da busca') . ' (' . (int) ($_GET['novos'] ?? 0) . ' novos na análise).'
            . ($pg ? '' : ' Para analisar mais, abra a próxima página da busca na OLX e toque de novo no favorito.') . '</p></div>';
    }
    echo '<p class="resumo"><strong style="color:#11793D">' . count($verdes) . ' com flag verde</strong> · ' . count($verm) . ' com flag vermelha · ' . count($ads) . ' anúncios de ' . count($a['paginas']) . ' página(s) da OLX · atualizada em ' . e(aut_data($a['atualizadaEm'] ?? 0)) . '</p>';
    // lista de links para contato
    $links = implode("\n", array_map(function ($x) { return $x['url']; }, array_filter($verdes, function ($x) use ($a) { return !in_array($a['status'][$x['id']] ?? '', ['captado', 'descartado'], true); })));
    ?>
<section class="bloco"><h2>Entrar em contato (flag verde)</h2>
<p style="margin:0;font-size:.9375rem">Abra cada link e mande mensagem pelo chat da OLX, como DGA Imóveis. Quando o proprietário topar, envie o link de autorização de cadastro.</p>
<div class="botoes"><button type="button" class="pri" data-copiar="<?= e($links) ?>">Copiar todos os links verdes</button><a href="#rota">Montar a rota</a></div></section>
<ul class="lista">
<?php foreach ($verdes as $x): $st = $a['status'][$x['id']] ?? ''; ?>
<li class="verde" id="ad-<?= e($x['id']) ?>"><div class="l1"><a href="<?= e($x['url']) ?>" target="_blank" rel="noopener noreferrer"><?= e($x['titulo'] ?: 'Anúncio ' . $x['id']) ?></a><span class="selo">nota <?= (int) $x['nota'] ?><?= $st ? ' · ' . e($ST[$st]) : '' ?></span></div>
<p class="dados"><?= e(g_reais($x['preco'])) ?><?= $x['area'] ? ' · ' . e(str_replace('.', ',', (string) $x['area'])) . ' m²' : '' ?><?= $x['precoM2'] ? ' · ' . e(g_reais($x['precoM2'])) . '/m²' : '' ?><?= $x['quartos'] ? ' · ' . (int) $x['quartos'] . ' quartos' : '' ?> · <?= e($x['bairro'] ?: '—') ?><?= $x['dias'] !== null ? ' · ' . (int) $x['dias'] . ' dias no ar' : '' ?> · <?= (int) $x['fotos'] ?> fotos</p>
<ul class="motivos"><?php foreach ($x['motivos'] as $m) echo '<li>' . e($m) . '</li>'; ?></ul>
<?php if ($x['alertas']): ?><ul class="motivos al"><?php foreach ($x['alertas'] as $m) echo '<li>' . e($m) . '</li>'; ?></ul><?php endif; ?>
<?php if ($ADM): ?><form method="post" action="/garimpo.php" class="st"><input type="hidden" name="acao" value="status"><input type="hidden" name="a" value="<?= e($a['id']) ?>"><input type="hidden" name="anuncio" value="<?= e($x['id']) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<?php foreach ($ST as $k => $rot): ?><button type="submit" name="st" value="<?= $st === $k ? '' : $k ?>" aria-pressed="<?= $st === $k ? 'true' : 'false' ?>"><?= e($rot) ?></button><?php endforeach; ?></form><?php endif; ?>
</li>
<?php endforeach; ?>
<?php if (!$verdes): ?><li><p class="resumo" style="margin:0">Nenhum anúncio com flag verde nesta análise.</p></li><?php endif; ?>
</ul>
<details><summary>Flag vermelha: não entrar em contato agora (<?= count($verm) ?>)</summary>
<ul class="lista"><?php foreach ($verm as $x): ?>
<li class="vermelha"><div class="l1"><a href="<?= e($x['url']) ?>" target="_blank" rel="noopener noreferrer"><?= e($x['titulo'] ?: 'Anúncio ' . $x['id']) ?></a><span class="selo">vermelha</span></div>
<p class="dados"><?= e(g_reais($x['preco'])) ?><?= $x['area'] ? ' · ' . e(str_replace('.', ',', (string) $x['area'])) . ' m²' : '' ?> · <?= e($x['bairro'] ?: '—') ?><?= $x['dias'] !== null ? ' · ' . (int) $x['dias'] . ' dias no ar' : '' ?></p>
<ul class="motivos"><?php foreach ($x['motivos'] as $m) echo '<li>' . e($m) . '</li>'; ?></ul></li>
<?php endforeach; ?></ul></details>

<section class="bloco" id="rota" style="margin-top:20px"><h2>Rota por bairro e rua</h2>
<?php $erroRota = $_SESSION['erroRota'] ?? ''; unset($_SESSION['erroRota']); if ($erroRota): ?><div class="aviso erro" style="margin:0 0 12px"><p><?= e($erroRota) ?></p></div><?php endif; ?>
<?php if ($ADM): ?>
<form method="post" action="/garimpo.php"><input type="hidden" name="acao" value="rota"><input type="hidden" name="a" value="<?= e($a['id']) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<div class="grade"><div class="campo c4"><label for="partida">Endereço de partida</label><input type="text" id="partida" name="partida" value="<?= e($a['rota']['partida'] ?? 'Rua Nicanor Carvalho, 350, Álvaro Camargos, Belo Horizonte') ?>" required></div>
<div class="campo c2"><label for="modo">Indo de</label><select id="modo" name="modo" style="width:100%;font:inherit;min-height:46px;border-radius:6px;padding:8px"><option value="carro">Carro</option><option value="moto"<?= ($a['rota']['modo'] ?? '') === 'moto' ? ' selected' : '' ?>>Moto</option></select></div></div>
<button class="enviar" type="submit">Montar a rota mais curta</button>
<p class="nota">A rota passa pelos bairros e ruas dos anúncios com flag verde (sem os marcados como captados ou descartados), da parada mais próxima para a mais distante. Leva alguns segundos.</p></form>
<?php endif; ?>
<?php if (!empty($a['rota'])): $r = $a['rota']; ?>
<div style="margin-top:14px"><p style="margin:0 0 6px"><strong><?= count($r['paradas']) ?> paradas</strong> · cerca de <?= e(str_replace('.', ',', (string) $r['km'])) ?> km em linha reta · saindo de <?= e($r['partida']) ?> · <?= $r['modo'] === 'moto' ? 'moto' : 'carro' ?></p>
<div class="botoes"><?php foreach ($r['links'] as $i => $l): ?><a class="pri" href="<?= e($l) ?>" target="_blank" rel="noopener">Abrir no Google Maps<?= count($r['links']) > 1 ? ' (trecho ' . ($i + 1) . ')' : '' ?></a><?php endforeach; ?>
<button type="button" data-copiar="https://dgaimoveis.com/garimpo.php?a=<?= e($a['id']) ?>#rota">Copiar o link desta página</button></div>
<div style="margin-top:12px"><?php foreach ($r['paradas'] as $i => $p): ?><div class="parada"><b><?= $i + 1 ?>. <?= e($p['nome']) ?></b> <span class="resumo">(+<?= e(str_replace('.', ',', (string) $p['km'])) ?> km)</span><br>
<?php foreach ($p['anuncios'] as $x): ?><a href="<?= e($x['url']) ?>" target="_blank" rel="noopener noreferrer"><?= e($x['titulo']) ?></a> · <?= e(g_reais($x['preco'])) ?><br><?php endforeach; ?></div><?php endforeach; ?></div>
<?php if (!empty($r['naoLocalizados'])): ?><p class="nota">Não localizados no mapa: <?= e(implode(', ', $r['naoLocalizados'])) ?>.</p><?php endif; ?>
<?php if ($r['modo'] === 'moto'): ?><p class="nota">O Google Maps não tem modo moto no Brasil: o trajeto usa o de carro.</p><?php endif; ?>
</div>
<?php elseif (!$ADM): ?><p class="resumo">A rota ainda não foi montada.</p><?php endif; ?>
</section>

<?php if ($ADM): $ps = g_ler('parceiros.json', []); ?>
<form method="post" action="/garimpo.php" class="bloco" id="compartilhar"><h2>Compartilhar com parceiros</h2>
<input type="hidden" name="acao" value="compartilhar"><input type="hidden" name="a" value="<?= e($a['id']) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<?php if (!$ps): ?><p class="resumo" style="margin:0">Nenhum parceiro cadastrado. <a href="/garimpo.php?parceiros=1">Cadastrar parceiro</a></p>
<?php else: foreach ($ps as $em => $p): ?><label class="decl"><input type="checkbox" name="com[]" value="<?= e($em) ?>"<?= in_array($em, $a['compartilhada'] ?? [], true) ? ' checked' : '' ?>><span><?= e(($p['nome'] ?? '') ?: $em) ?> <span class="resumo">(<?= e($em) ?>)</span></span></label><?php endforeach; ?>
<button class="enviar" type="submit" style="margin-top:4px">Salvar compartilhamento</button>
<p class="nota">Envie ao parceiro o link <strong>https://dgaimoveis.com/garimpo.php?a=<?= e($a['id']) ?></strong>. Ele entra com o e-mail e o código dele e só vê esta análise, sem poder alterar nada.</p><?php endif; ?>
</form>
<div class="botoes" style="margin-bottom:8px">
<form method="post" action="/garimpo.php" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><input type="hidden" name="acao" value="renomear"><input type="hidden" name="a" value="<?= e($a['id']) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<input type="text" name="nome" value="<?= e($a['nome']) ?>" maxlength="80" aria-label="Nome da análise" style="width:auto;min-width:240px"><button type="submit">Renomear</button></form>
<form method="post" action="/garimpo.php" onsubmit="return confirm('Apagar esta análise?')"><input type="hidden" name="acao" value="apagar"><input type="hidden" name="a" value="<?= e($a['id']) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><button type="submit" style="border-color:#B3261E;color:#B3261E">Apagar análise</button></form></div>
<?php endif; ?>
<script>[].forEach.call(document.querySelectorAll('[data-copiar]'),function(b){b.addEventListener('click',function(){var t=b.getAttribute('data-copiar'),o=b.textContent,ok=function(){b.textContent='Copiado';setTimeout(function(){b.textContent=o},1800)};if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok,function(){prompt('Copie:',t)});else prompt('Copie:',t)})});</script>
<?php g_rodape(); }

/* início: lista de análises + favorito */
g_topo('Garimpo de anúncios', $css);
$lista = array_filter(g_analises(), function ($x) use ($ADM, $PARC) { return g_pode_ver($x, $ADM, $PARC); });
if ($ADM):
    $fav = str_replace('__LEITOR__;', (string) @file_get_contents(__DIR__ . '/garimpo-leitor.js'), (string) @file_get_contents(__DIR__ . '/garimpo-favorito.js'));
    $fav = str_replace('__DGA__', AUT_SITE, trim(preg_replace(['#/\*.*?\*/#s', '/\s*\n\s*/'], ['', ' '], $fav)));
    $recentes = array_slice(array_values($lista), 0, 8);
?>
<section class="bloco" id="analisar"><h2>Analisar uma busca da OLX</h2>
<ol style="margin:0 0 12px;padding-left:20px">
<li>Na OLX, faça a busca: Imóveis, Venda, Belo Horizonte, o bairro e o filtro <strong>Particular</strong>.</li>
<li>Copie o endereço da página de resultados, cole abaixo e toque em <strong>Analisar</strong>.</li>
</ol>
<p style="margin:0 0 4px"><a class="favorito" href="<?= e('javascript:' . rawurlencode($fav)) ?>" id="favorito">Analisar na DGA</a></p>
<p class="nota" id="dica-fav" hidden role="status">Este botão é para arrastar até a barra de favoritos do Chrome (outra forma de usar, direto na página da OLX). Para analisar daqui, cole o endereço no campo abaixo.</p>
<script>document.getElementById('favorito').addEventListener('click',function(ev){ev.preventDefault();document.getElementById('dica-fav').hidden=false;});</script>
<form id="form-url" class="form-url" novalidate>
<div class="campo"><label for="url-olx">Endereço da busca na OLX</label>
<input type="url" id="url-olx" name="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://www.olx.com.br/imoveis/venda/estado-mg/belo-horizonte-e-regiao/…" required></div>
<div class="url-linha">
<div class="campo"><label for="url-paginas">Páginas da busca</label><select id="url-paginas" name="paginas"><option value="1">Só esta</option><option value="2">2 páginas</option><option value="3" selected>3 páginas</option><option value="5">5 páginas</option></select></div>
<div class="campo"><label for="url-destino">Colocar em</label><select id="url-destino" name="destino"><option value="nova">Uma análise nova</option><?php foreach ($recentes as $r): ?><option value="<?= e($r['id']) ?>">Juntar com: <?= e(mb_substr($r['nome'], 0, 50)) ?></option><?php endforeach; ?></select></div>
<button class="enviar" type="submit">Analisar</button>
</div>
</form>
<div id="estado-url" class="aviso" aria-live="polite" hidden></div>
<div class="ext-estado" id="ext-estado"><p class="ext-sem">Para a análise sair sozinha, instale a extensão da DGA no Chrome do computador (uma vez só). Sem ela, o botão Analisar abre a busca e você toca no favorito lá.</p>
<a class="btn-ext" href="/garimpo.php?extensao=1" download>Instalar a extensão no Google Chrome</a></div>
<details id="extensao" open><summary>Como instalar a extensão (uma vez só, no Chrome do computador)</summary>
<ol style="margin:0 0 8px;padding-left:20px">
<li>Toque em <a href="/garimpo.php?extensao=1" download><strong>Instalar a extensão no Google Chrome</strong></a> (baixa o arquivo) e descompacte o arquivo (botão direito, "Extrair tudo"). Fica a pasta <strong>dga-garimpo-extensao</strong>.</li>
<li>No Chrome, abra o endereço <strong>chrome://extensions</strong> <button type="button" class="lnk" data-copiar="chrome://extensions">copiar</button></li>
<li>Ligue o <strong>Modo do desenvolvedor</strong>, no canto superior direito.</li>
<li>Clique em <strong>Carregar sem compactação</strong> e escolha a pasta <strong>dga-garimpo-extensao</strong>. Não apague a pasta depois.</li>
<li>Volte aqui e recarregue a página: aparece "extensão instalada".</li>
</ol>
</details>
<p class="nota">A leitura acontece no seu Chrome, na página da OLX: só preço, área, cômodos, bairro, data e fotos dos imóveis. Nome e telefone de anunciantes nunca são lidos nem guardados.</p>
</section>
<style>
.form-url{margin:16px 0 0}.form-url input[type=url]{width:100%;font:inherit;font-size:1rem;min-height:48px;padding:10px 12px;border:1.5px solid var(--marinho);border-radius:6px;background:#fff;color:var(--tinta)}.form-url input[type=url]:focus{outline:3px solid var(--ipe);outline-offset:1px}
.url-linha{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}.url-linha .campo{flex:1 1 170px;margin-bottom:0}
.url-linha select{width:100%;font:inherit;min-height:46px;border-radius:6px;padding:8px;border:1px solid var(--pedra-300);background:#fff}
.url-linha .enviar{flex:0 0 auto;width:auto;min-width:150px;margin:0;background:var(--cobalto);color:#fff;border-color:var(--cobalto)}.url-linha .enviar:disabled{opacity:.6;cursor:wait}
#estado-url{margin:14px 0 0}
.ext-estado{margin:16px 0 8px;padding:14px;border-radius:10px;background:#FFF8E1;border:1px solid #F2C230}.ext-estado p{margin:0 0 10px;font-size:.9375rem}.ext-sem{color:var(--tinta)}.ext-com{color:#11793D;font-weight:650;margin:0!important}
.ext-estado.instalada{background:#E3F3E8;border-color:#B7DFC4}
.btn-ext{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:1rem;padding:12px 18px;border-radius:8px;background:var(--marinho);color:#fff;text-decoration:none}
.btn-ext:hover{background:var(--cobalto)}.btn-ext:focus-visible{outline:3px solid var(--ipe);outline-offset:2px}
@media (max-width:600px){.url-linha .enviar{width:100%}}
</style>
<script>
(function () {
  var f = document.getElementById('form-url'), est = document.getElementById('estado-url'), btn = f.querySelector('button[type=submit]');
  var CHAVE = <?= json_encode($_SESSION['chave']) ?>, ORIGEM = location.origin;
  var fila = Promise.resolve(), destino = 'nova', idAnalise = '', recebidos = 0, novos = 0, paginas = 0, relogio = null, ativo = false;
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function aviso(html, cls) { est.hidden = false; est.className = 'aviso ' + (cls || ''); est.innerHTML = '<p>' + html + '</p>'; }
  function temExtensao() { return document.documentElement.hasAttribute('data-dga-extensao'); }
  function marcarExtensao() { if (temExtensao()) { var x = document.getElementById('ext-estado'); x.className = 'ext-estado instalada'; x.innerHTML = '<p class="ext-com">Análise automática: extensão instalada.</p>'; document.getElementById('extensao').open = false; } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', marcarExtensao); else marcarExtensao();
  function vigiar() { clearTimeout(relogio); relogio = setTimeout(function () { if (ativo) { parar(); aviso('A OLX não respondeu em 90 segundos. Veja a aba da OLX que abriu e tente de novo.', 'erro'); } }, 90000); }
  function parar() { ativo = false; clearTimeout(relogio); btn.disabled = false; }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var url = f.url.value.trim();
    if (!/^https:\/\/([a-z0-9-]+\.)*olx\.com\.br\/\S+$/i.test(url)) { aviso('Cole o endereço de uma busca da OLX. Ele começa com https://www.olx.com.br/ ou https://mg.olx.com.br/.', 'erro'); f.url.focus(); return; }
    destino = f.destino.value; idAnalise = ''; recebidos = 0; novos = 0; paginas = 0;
    if (!temExtensao()) {
      window.open(url, '_blank', 'noopener');
      aviso('Abri a busca numa nova aba. Lá, toque no favorito "Analisar na DGA". Para a análise sair sozinha, instale a extensão da DGA (passos abaixo).');
      document.getElementById('extensao').open = true;
      return;
    }
    ativo = true; btn.disabled = true; vigiar();
    aviso('Abrindo a busca na OLX numa aba ao lado e lendo a página 1 de ' + f.paginas.value + '…');
    window.postMessage({ tipo: 'dga-ext-analisar', url: url, paginas: f.paginas.value }, ORIGEM);
  });
  function importar(m) {
    aviso('Analisando a página ' + m.pagina + ' de ' + m.total + '…');
    var d = m.dados;
    return fetch('/garimpo.php?acao=importar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chave: CHAVE, destino: idAnalise || destino, pagina: d.pagina, titulo: d.titulo, anuncios: d.anuncios, chaves: d.chaves }) })
      .then(function (r) { return r.json(); }).then(function (r) {
        if (!r.ok) { aviso(esc(r.erro || 'Não deu certo.'), 'erro'); return; }
        idAnalise = r.id; recebidos += r.recebidos; novos += r.novos; paginas++;
        if (ativo) aviso('Página ' + m.pagina + ' de ' + m.total + ' analisada: ' + recebidos + ' anúncios até agora. Lendo a próxima…');
      }).catch(function () { aviso('Falha de conexão com o site da DGA.', 'erro'); });
  }
  window.addEventListener('message', function (ev) {
    if (ev.source !== window || ev.origin !== ORIGEM || !ev.data || typeof ev.data.tipo !== 'string') return;
    var m = ev.data;
    if (m.tipo === 'dga-ext-pagina') { vigiar(); fila = fila.then(function () { return importar(m); }); }
    else if (m.tipo === 'dga-ext-andamento') vigiar();
    else if (m.tipo === 'dga-ext-vazio') fila = fila.then(function () { aviso('Não achei anúncios de imóveis nesse endereço. Confira se é a página de resultados da busca.' + (m.chaves && m.chaves.length ? '<br><small>Campos vistos: ' + esc(m.chaves.join(', ')) + '</small>' : ''), 'erro'); });
    else if (m.tipo === 'dga-ext-fim') fila = fila.then(function () { parar(); if (idAnalise) location.href = '/garimpo.php?a=' + idAnalise + '&recebidos=' + recebidos + '&novos=' + novos + '&paginas=' + paginas; });
    else if (m.tipo === 'dga-ext-bloqueio') { vigiar(); aviso('A OLX pediu uma verificação de segurança. Abri a aba da OLX: resolva lá e a análise continua sozinha.', 'erro'); }
    else if (m.tipo === 'dga-ext-cancelado') fila = fila.then(function () { parar(); if (idAnalise) location.href = '/garimpo.php?a=' + idAnalise + '&recebidos=' + recebidos + '&novos=' + novos + '&paginas=' + paginas; else aviso('A aba da OLX foi fechada antes do fim.', 'erro'); });
    else if (m.tipo === 'dga-ext-erro') { parar(); aviso(esc(m.msg || 'Não deu certo.'), 'erro'); }
  });
  [].forEach.call(document.querySelectorAll('[data-copiar]'), function (b) { b.addEventListener('click', function () { var t = b.getAttribute('data-copiar'); if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { b.textContent = 'copiado'; }); }); });
})();
</script>
<?php endif; ?>
<section class="bloco"><h2>Análises</h2>
<?php if (!$lista): ?><p class="resumo" style="margin:0"><?= $ADM ? 'Nenhuma análise ainda. Cole acima o endereço de uma busca da OLX.' : 'Nenhuma análise compartilhada com você ainda.' ?></p>
<?php else: ?><ul class="lista"><?php foreach ($lista as $x): $v = count(array_filter(gar_analisar(array_values($x['anuncios'])), function ($y) { return $y['flag'] === 'verde'; })); ?>
<li><div class="l1"><a href="/garimpo.php?a=<?= e($x['id']) ?>"><?= e($x['nome']) ?></a><span class="selo" style="background:#E3F3E8;color:#11793D"><?= $v ?> verdes</span></div>
<p class="dados"><?= count($x['anuncios']) ?> anúncios · <?= count($x['paginas']) ?> página(s) · atualizada em <?= e(aut_data($x['atualizadaEm'] ?? 0)) ?><?= !empty($x['rota']) ? ' · rota pronta' : '' ?><?= $ADM && !empty($x['compartilhada']) ? ' · compartilhada com ' . count($x['compartilhada']) : '' ?></p></li>
<?php endforeach; ?></ul><?php endif; ?>
</section>
<?php g_rodape();
