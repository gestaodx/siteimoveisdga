<?php
/*
 * DGA Imóveis — painel do administrador da "Autorização de cadastro no site".
 * Entra com o código de acesso (só o resumo bcrypt fica no servidor). Aqui o administrador:
 *   - gera um link novo para cada proprietário e envia pelo WhatsApp ou por e-mail;
 *   - acompanha quem já assinou, vê e imprime (ou salva em PDF) cada autorização;
 *   - cancela um link que ainda não foi usado.
 * Proteções: sessão só por HTTPS e só neste site, saída automática depois de 2 horas sem uso,
 * bloqueio de 15 minutos depois de 5 códigos errados no mesmo IP, e formulários com chave anti-falsificação.
 */
require __DIR__ . '/autorizacao-comum.php';
aut_cabecalhos();

session_name('dga_painel');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => !getenv('DGA_TESTE_HTTP'), 'httponly' => true, 'samesite' => 'Strict']); // teste local sem HTTPS: DGA_TESTE_HTTP=1
session_start();
$PAINEL = '/autorizacao-painel.php';
if (!empty($_SESSION['adm']) && time() - ($_SESSION['visto'] ?? 0) > 7200) { $_SESSION = []; session_regenerate_id(true); }
if (empty($_SESSION['chave'])) $_SESSION['chave'] = bin2hex(random_bytes(16));
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$chaveOk = $post && hash_equals($_SESSION['chave'], (string) ($_POST['chave'] ?? ''));

/* ---------- entrar / sair ---------- */
$erroLogin = '';
if ($post && ($_POST['acao'] ?? '') === 'entrar') {
    $ipH = substr(hash('sha256', aut_ip() . '|dga'), 0, 16);
    $tent = aut_ler('tentativas.json', []);
    $agora = time();
    foreach ($tent as $k => $t) if ($agora - ($t['ultima'] ?? 0) > 900) unset($tent[$k]);
    if (($tent[$ipH]['erros'] ?? 0) >= 5) {
        http_response_code(429);
        $erroLogin = 'Muitas tentativas. Espere 15 minutos e tente de novo.';
    } elseif ($chaveOk && password_verify((string) ($_POST['codigo'] ?? ''), AUT_HASH_PAINEL)) {
        unset($tent[$ipH]);
        session_regenerate_id(true);
        $_SESSION['adm'] = true; $_SESSION['visto'] = $agora;
        aut_gravar('tentativas.json', $tent);
        header('Location: ' . $PAINEL, true, 303); exit;
    } else {
        $tent[$ipH] = ['erros' => ($tent[$ipH]['erros'] ?? 0) + 1, 'ultima' => $agora];
        usleep(600000);
        $erroLogin = 'Código de acesso incorreto.';
    }
    aut_gravar('tentativas.json', $tent);
}
if ($post && ($_POST['acao'] ?? '') === 'sair' && $chaveOk) { $_SESSION = []; session_destroy(); header('Location: ' . $PAINEL, true, 303); exit; }

if (empty($_SESSION['adm'])) {
    echo aut_head('Painel | DGA Imóveis');
    ?>
<main class="folha" style="max-width:460px">
<?= aut_timbre() ?>
<h1>Painel de autorizações</h1>
<p class="intro">Área do administrador. Digite o código de acesso.</p>
<?php if ($erroLogin): ?><div class="aviso erro" role="alert"><p><?= e($erroLogin) ?></p></div><?php endif; ?>
<form method="post" action="<?= $PAINEL ?>" class="caixa" style="padding-top:20px">
<input type="hidden" name="acao" value="entrar"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<div class="campo"><label for="codigo">Código de acesso</label>
<div class="senha"><input type="password" id="codigo" name="codigo" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required autofocus>
<button type="button" id="ver-codigo" aria-controls="codigo" aria-pressed="false" aria-label="Mostrar código"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="risco" d="M3 3l18 18"/></svg><span>Mostrar</span></button></div></div>
<button class="enviar" type="submit" style="margin-bottom:12px">Entrar</button>
</form>
</main>
<style>
.senha { position: relative; }
.senha input { padding-right: 112px; }
.senha button { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); display: flex; align-items: center; gap: 6px; font: inherit; font-size: .875rem; font-weight: 650; color: var(--cobalto); background: none; border: 0; border-radius: 6px; padding: 8px 10px; cursor: pointer; min-height: 40px; }
.senha button:hover { background: var(--cobalto-50); }
.senha button .risco { display: none; }
.senha button[aria-pressed=true] .risco { display: inline; }
</style>
<script>
(function () {
  var b = document.getElementById('ver-codigo'), i = document.getElementById('codigo'), t = b.querySelector('span');
  b.addEventListener('click', function () {
    var ver = i.type === 'password';
    i.type = ver ? 'text' : 'password';
    b.setAttribute('aria-pressed', ver); b.setAttribute('aria-label', ver ? 'Esconder código' : 'Mostrar código');
    t.textContent = ver ? 'Esconder' : 'Mostrar';
    i.focus(); var n = i.value.length; try { i.setSelectionRange(n, n); } catch (e) {}
  });
  // ao entrar, volta a esconder (o navegador não guarda o código visível)
  i.form.addEventListener('submit', function () { i.type = 'password'; });
})();
</script>
</body></html>
<?php
    exit;
}
$_SESSION['visto'] = time();

/* ---------- ações ---------- */
$novo = '';
if ($post && $chaveOk) {
    $acao = $_POST['acao'] ?? '';
    if ($acao === 'gerar') {
        $para = mb_substr(trim(preg_replace('/\s+/u', ' ', (string) ($_POST['para'] ?? ''))), 0, 100);
        $novo = aut_links_alterar(function (&$ls) use ($para) {
            do { $c = bin2hex(random_bytes(12)); } while (isset($ls[$c]));
            $ls[$c] = ['para' => $para, 'criadoEm' => time(), 'situacao' => 'aguardando'];
            return $c;
        });
        $_SESSION['novo'] = $novo;
        header('Location: ' . $PAINEL . '#link-novo', true, 303); exit;
    }
    if ($acao === 'cancelar' && aut_codigo_valido($_POST['c'] ?? '')) {
        $c = $_POST['c'];
        aut_links_alterar(function (&$ls) use ($c) { if (($ls[$c]['situacao'] ?? '') === 'aguardando') { $ls[$c]['situacao'] = 'cancelado'; $ls[$c]['canceladoEm'] = time(); } });
        header('Location: ' . $PAINEL, true, 303); exit;
    }
}
$novo = $_SESSION['novo'] ?? ''; unset($_SESSION['novo']);

function url_link($c) { return AUT_SITE . '/autorizacao.php?c=' . $c; }
function msg_link($c, $para) {
    return "Olá! Aqui é da DGA Imóveis. Para cadastrarmos o seu imóvel no nosso site, preencha e assine a autorização neste link (funciona no celular): " . url_link($c);
}
function botoes_envio($c, $para) {
    $msg = msg_link($c, $para);
    $wa = 'https://wa.me/?text=' . rawurlencode($msg);
    $mail = 'mailto:?subject=' . rawurlencode('Autorização de cadastro do imóvel no site — DGA Imóveis') . '&body=' . rawurlencode($msg . "\n\nDGA Imóveis — " . AUT_CRECI . "\n(31) 98367-0976");
    return '<div class="envio"><a class="b-wa" href="' . e($wa) . '" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>'
        . '<a class="b-mail" href="' . e($mail) . '">Enviar por e-mail</a>'
        . '<button type="button" class="b-copiar" data-copiar="' . e(url_link($c)) . '">Copiar link</button></div>';
}

/* ---------- ver / imprimir uma autorização assinada ---------- */
if (aut_codigo_valido($_GET['ver'] ?? '')) {
    $c = $_GET['ver'];
    $r = aut_ler("$c.json", null);
    if (!$r) { http_response_code(404); echo aut_head('Não encontrada') . '<main class="folha"><div class="aviso erro"><p>Autorização não encontrada.</p></div><p><a href="' . $PAINEL . '">Voltar ao painel</a></p></main></body></html>'; exit; }
    $d = $r['dados'];
    echo aut_head('Autorização assinada — ' . ($d['prop_nome'] ?? '') . ' | DGA Imóveis');
    ?>
<style>
.doc { background:#fff; border:1.5px solid var(--marinho); border-radius:10px; padding:22px 20px; }
.doc h1 { text-align:center; margin:18px 0 18px; font-size:1.35rem; }
.doc table { width:100%; border-collapse:collapse; margin:0 0 16px; }
.doc caption { text-align:left; font-weight:750; color:var(--marinho); padding:0 0 4px; }
.doc th { width:34%; text-align:left; font-weight:600; font-size:.875rem; color:var(--suave); padding:7px 8px 7px 0; border-bottom:1px solid var(--pedra-300); vertical-align:top; }
.doc td { padding:7px 0; border-bottom:1px solid var(--pedra-300); color:var(--tinta); }
.doc .assin-final { margin:20px 0 6px; text-align:center; }
.doc .assin-final img { max-width:340px; max-height:120px; }
.doc .assin-final .nome-assinado { display:inline-block; border:0; }
.doc .traco { border-top:1px solid var(--tinta); max-width:380px; margin:2px auto 4px; padding-top:4px; font-size:.875rem; }
.doc .prova { font-size:.75rem; color:var(--suave); margin-top:18px; word-break:break-all; }
.acoes-doc { display:flex; gap:10px; margin:0 0 16px; flex-wrap:wrap; }
.acoes-doc a, .acoes-doc button { font:inherit; font-weight:600; font-size:.9375rem; padding:10px 14px; border-radius:8px; border:1.5px solid var(--cobalto); color:var(--cobalto); background:#fff; text-decoration:none; cursor:pointer; }
.acoes-doc button { background:var(--cobalto); color:#fff; }
@media print { body { background:#fff; } .folha { padding:0; max-width:none; } .acoes-doc { display:none; } .doc { border:0; padding:0; } @page { margin:16mm; } }
</style>
<main class="folha">
<div class="acoes-doc"><a href="<?= $PAINEL ?>">← Voltar ao painel</a><button type="button" onclick="window.print()">Imprimir ou salvar em PDF</button></div>
<article class="doc">
<?= aut_timbre() ?>
<h1>Autorização de cadastro no site</h1>
<?php foreach (AUT_CAMPOS as $grupo => $campos): ?>
<table><caption><?= e($grupo) ?></caption>
<?php foreach ($campos as $k => [$rot]): ?><tr><th scope="row"><?= e($rot) ?></th><td><?= e($d[$k] ?? '') ?: '—' ?></td></tr><?php endforeach; ?>
</table>
<?php endforeach; ?>
<p><?= e($r['declaracao'] ?? '') ?></p>
<p style="font-size:.875rem;color:var(--suave)"><?= e($r['lgpd'] ?? '') ?></p>
<div class="assin-final">
<?php if (($r['assinatura']['tipo'] ?? '') === 'rubrica desenhada'): ?>
<img src="<?= e($r['assinatura']['imagem']) ?>" alt="Rubrica de <?= e($d['prop_nome'] ?? '') ?>">
<?php else: ?>
<div class="nome-assinado"><?= e($r['assinatura']['nome'] ?? '') ?></div>
<?php endif; ?>
<div class="traco"><?= e($d['prop_nome'] ?? '') ?> — assinado em <?= e(aut_data($r['assinadoEm'] ?? 0)) ?></div>
</div>
<div class="prova">Assinatura eletrônica: <?= e($r['assinatura']['tipo'] ?? '') ?> · <?= e($r['assinadoEmTexto'] ?? '') ?> · IP <?= e($r['ip'] ?? '') ?><br>
Navegador: <?= e($r['navegador'] ?? '') ?><br>Código do link: <?= e($c) ?> · Resumo SHA-256: <?= e($r['resumoSha256'] ?? '') ?></div>
</article>
</main></body></html>
<?php
    exit;
}

/* ---------- painel ---------- */
$links = aut_ler('links.json', []);
uasort($links, function ($a, $b) { return ($b['criadoEm'] ?? 0) <=> ($a['criadoEm'] ?? 0); });
$SIT = ['aguardando' => 'Aguardando assinatura', 'assinado' => 'Assinado', 'cancelado' => 'Cancelado'];
$conta = array_count_values(array_map(function ($l) { return $l['situacao'] ?? ''; }, $links));
echo aut_head('Painel de autorizações | DGA Imóveis');
?>
<style>
.topo { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:22px 0 4px; }
.topo h1 { margin:0; }
.sair { font:inherit; font-size:.875rem; font-weight:600; color:var(--cobalto); background:none; border:0; cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
.resumo { color:var(--suave); margin:0 0 20px; }
.envio { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0 2px; }
.envio a, .envio button { font:inherit; font-size:.875rem; font-weight:650; text-decoration:none; padding:9px 12px; border-radius:8px; cursor:pointer; border:1.5px solid transparent; }
.b-wa { background:#11793D; color:#fff; }
.b-mail { background:#fff; color:var(--cobalto); border-color:var(--cobalto) !important; }
.b-copiar { background:#fff; color:var(--tinta); border-color:var(--pedra-300) !important; }
.url { font-size:.8125rem; color:var(--suave); word-break:break-all; margin:6px 0 0; }
.novo { background:var(--ipe-50); border:1.5px solid var(--ipe); border-radius:10px; padding:16px; margin:0 0 22px; }
.novo h2 { margin:0 0 4px; font-size:1.0625rem; color:var(--marinho); }
.lista { list-style:none; margin:0; padding:0; }
.lista li { background:#fff; border:1px solid var(--pedra-300); border-radius:10px; padding:14px 14px 12px; margin:0 0 10px; }
.lista .l1 { display:flex; justify-content:space-between; gap:10px; align-items:baseline; flex-wrap:wrap; }
.lista strong { color:var(--tinta); }
.sit { font-size:.75rem; font-weight:700; padding:3px 8px; border-radius:20px; white-space:nowrap; }
.sit.aguardando { background:var(--ipe-50); color:#7A5B00; } .sit.assinado { background:#E3F3E8; color:#11793D; } .sit.cancelado { background:var(--pedra); color:var(--suave); }
.lista .meta { font-size:.8125rem; color:var(--suave); margin:2px 0 0; }
.lista .acoes { display:flex; flex-wrap:wrap; gap:14px; align-items:center; margin-top:8px; }
.lista .acoes a { font-weight:650; color:var(--cobalto); }
.lista form { margin:0; }
.vazio { color:var(--suave); }
</style>
<main class="folha">
<?= aut_timbre() ?>
<div class="topo"><h1>Painel de autorizações</h1>
<form method="post" action="<?= $PAINEL ?>"><input type="hidden" name="acao" value="sair"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><button class="sair" type="submit">Sair</button></form></div>
<p class="resumo"><?= (int) ($conta['assinado'] ?? 0) ?> assinadas · <?= (int) ($conta['aguardando'] ?? 0) ?> aguardando</p>

<?php if ($novo && isset($links[$novo])): ?>
<section class="novo" id="link-novo" aria-live="polite">
<h2>Link pronto<?= $links[$novo]['para'] !== '' ? ' para ' . e($links[$novo]['para']) : '' ?></h2>
<p style="margin:0;font-size:.9375rem">Envie agora. Só quem receber este link consegue abrir o formulário, e ele vale para uma assinatura.</p>
<?= botoes_envio($novo, $links[$novo]['para']) ?>
<p class="url"><?= e(url_link($novo)) ?></p>
</section>
<?php endif; ?>

<form method="post" action="<?= $PAINEL ?>" class="caixa" style="padding-top:20px">
<h2>Novo link</h2>
<input type="hidden" name="acao" value="gerar"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>">
<div class="campo"><label for="para">Para quem é <span class="opc">(opcional, só aparece para você)</span></label>
<input type="text" id="para" name="para" maxlength="100" placeholder="Ex.: Sr. João, apartamento no Prado"></div>
<button class="enviar" type="submit" style="margin-bottom:14px">Gerar link para enviar</button>
</form>

<h2 style="font-size:1.125rem;color:var(--marinho);margin:8px 0 10px">Links enviados</h2>
<?php if (!$links): ?><p class="vazio">Nenhum link gerado ainda.</p><?php else: ?>
<ul class="lista">
<?php foreach ($links as $c => $l): $s = $l['situacao'] ?? ''; ?>
<li>
<div class="l1"><strong><?= e(($l['proprietario'] ?? '') ?: (($l['para'] ?? '') ?: 'Sem nome')) ?></strong><span class="sit <?= e($s) ?>"><?= e($SIT[$s] ?? $s) ?></span></div>
<p class="meta"><?php
    $m = ['Criado em ' . aut_data($l['criadoEm'] ?? 0)];
    if (($l['para'] ?? '') !== '' && ($l['proprietario'] ?? '') !== '') $m[] = 'enviado para ' . $l['para'];
    if ($s === 'assinado') { $m[] = 'assinado em ' . aut_data($l['assinadoEm'] ?? 0); if (!empty($l['imovel'])) $m[] = $l['imovel']; }
    if ($s === 'cancelado') $m[] = 'cancelado em ' . aut_data($l['canceladoEm'] ?? 0);
    echo e(implode(' · ', $m)); ?></p>
<?php if ($s === 'aguardando'): ?>
<?= botoes_envio($c, $l['para'] ?? '') ?>
<div class="acoes"><form method="post" action="<?= $PAINEL ?>" onsubmit="return confirm('Cancelar este link? Quem recebeu não vai mais conseguir assinar.')"><input type="hidden" name="acao" value="cancelar"><input type="hidden" name="c" value="<?= e($c) ?>"><input type="hidden" name="chave" value="<?= e($_SESSION['chave']) ?>"><button class="sair" type="submit">Cancelar link</button></form></div>
<?php elseif ($s === 'assinado'): ?>
<div class="acoes"><a href="<?= $PAINEL ?>?ver=<?= e($c) ?>">Ver, imprimir ou salvar em PDF</a></div>
<?php endif; ?>
</li>
<?php endforeach; ?>
</ul>
<?php endif; ?>
<p class="rodape">Esta página não aparece no site nem no Google. Saída automática depois de 2 horas sem uso.</p>
</main>
<script>
[].forEach.call(document.querySelectorAll('[data-copiar]'), function (b) {
  b.addEventListener('click', function () {
    var t = b.getAttribute('data-copiar'), ok = function () { var o = b.textContent; b.textContent = 'Link copiado'; setTimeout(function () { b.textContent = o; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, function () { prompt('Copie o link:', t); });
    else prompt('Copie o link:', t);
  });
});
</script>
</body></html>
