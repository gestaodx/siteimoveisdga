<?php
/*
 * DGA Imóveis — formulário "Autorização de cadastro no site", para o proprietário preencher e assinar
 * pelo celular, tablet ou computador. Só abre com um link gerado no painel (/autorizacao-painel.php):
 * https://dgaimoveis.com/autorizacao.php?c=<código de 24 caracteres>. Cada link vale para uma assinatura.
 * Fica fora do site e do Google (sem links, sem sitemap, "noindex"). Detalhes em autorizacao-comum.php.
 */
require __DIR__ . '/autorizacao-comum.php';
aut_cabecalhos();

$c = (string) ($_GET['c'] ?? $_POST['c'] ?? '');
$links = aut_codigo_valido($c) ? aut_ler('links.json', []) : [];
$link = $links[$c] ?? null;

function pagina_aviso($titulo, $texto, $classe = '') {
    echo aut_head('Autorização de cadastro no site | DGA Imóveis') . '<main class="folha">' . aut_timbre()
        . '<div class="aviso ' . $classe . '"><h2>' . e($titulo) . '</h2><p>' . $texto . '</p></div>'
        . '<p class="rodape">DGA Imóveis · ' . e(AUT_CRECI) . '</p></main></body></html>';
    exit;
}

if (!$link || ($link['situacao'] ?? '') === 'cancelado') {
    http_response_code(404);
    pagina_aviso('Link inválido', 'Este link não existe ou foi cancelado. Peça um novo link à DGA Imóveis.', 'erro');
}
if (($link['situacao'] ?? '') === 'assinado') {
    pagina_aviso('Autorização já enviada', 'Esta autorização foi assinada em ' . e(aut_data($link['assinadoEm'] ?? 0)) . '. Obrigado! Se precisar mudar alguma informação, fale com a DGA Imóveis.', 'ok');
}

$val = []; $erros = [];
$modo = 'desenho';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (!empty($_POST['website'])) { http_response_code(204); exit; } // campo invisível: robô
    foreach (AUT_CAMPOS as $grupo => $campos) {
        foreach ($campos as $k => [$rot, $obrig]) {
            $v = trim(preg_replace('/\s+/u', ' ', (string) ($_POST[$k] ?? '')));
            $val[$k] = mb_substr($v, 0, 200);
            if ($obrig && $val[$k] === '') $erros[$k] = "Preencha: $rot.";
        }
    }
    if (($val['tel_celular'] ?? '') !== '' && strlen(preg_replace('/\D/', '', $val['tel_celular'])) < 10) $erros['tel_celular'] = 'Informe o celular com DDD.';
    $modo = ($_POST['assinatura_modo'] ?? '') === 'nome' ? 'nome' : 'desenho';
    $png = ''; $nomeAss = '';
    if ($modo === 'desenho') {
        $png = (string) ($_POST['assinatura_png'] ?? '');
        $bin = preg_match('#^data:image/png;base64,([A-Za-z0-9+/=]+)$#', $png, $m) ? base64_decode($m[1], true) : false;
        $info = $bin ? @getimagesizefromstring($bin) : false;
        if (!$bin || strlen($bin) > 600000 || !$info || $info[2] !== IMAGETYPE_PNG || $info[0] < 20 || $info[1] < 10) {
            $erros['assinatura'] = 'Faça sua rubrica no quadro ou escolha "Digitar nome".';
            $png = '';
        }
    } else {
        $nomeAss = mb_substr(trim(preg_replace('/\s+/u', ' ', (string) ($_POST['assinatura_nome'] ?? ''))), 0, 120);
        if (mb_strlen($nomeAss) < 5 || !preg_match('/\p{L}.*\s.*\p{L}/u', $nomeAss)) $erros['assinatura'] = 'Digite seu nome completo para assinar.';
    }
    $val['assinatura_nome'] = $nomeAss;
    if (empty($_POST['declaracao'])) $erros['declaracao'] = 'Marque a autorização para assinar.';
    if (empty($_POST['lgpd'])) $erros['lgpd'] = 'Marque a concordância com o uso dos dados.';

    if (!$erros) {
        $agora = time();
        $dados = [];
        foreach (AUT_CAMPOS as $grupo => $campos) foreach ($campos as $k => [$rot]) $dados[$k] = $val[$k];
        $registro = [
            'codigo' => $c,
            'documento' => 'Autorização de cadastro no site — DGA Imóveis (' . AUT_CRECI . ')',
            'dados' => $dados,
            'declaracao' => AUT_DECLARACAO,
            'lgpd' => AUT_LGPD,
            'assinatura' => $modo === 'desenho' ? ['tipo' => 'rubrica desenhada', 'imagem' => $png] : ['tipo' => 'nome digitado', 'nome' => $nomeAss],
            'assinadoEm' => $agora,
            'assinadoEmTexto' => date('d/m/Y H:i:s', $agora) . ' (horário de Brasília)',
            'ip' => aut_ip(),
            'navegador' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300),
        ];
        // resumo (SHA-256) do que foi assinado: qualquer mudança posterior no arquivo muda esse número
        $registro['resumoSha256'] = hash('sha256', json_encode([$registro['dados'], $registro['declaracao'], $registro['assinatura'], $agora], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $ok = aut_links_alterar(function (&$ls) use ($c, $agora, $dados, $registro) {
            if (($ls[$c]['situacao'] ?? '') !== 'aguardando') return false; // já assinado ou cancelado
            aut_gravar("$c.json", $registro);
            $ls[$c]['situacao'] = 'assinado';
            $ls[$c]['assinadoEm'] = $agora;
            $ls[$c]['proprietario'] = $dados['prop_nome'];
            $ls[$c]['imovel'] = trim($dados['im_tipo'] . ' — ' . $dados['im_bairro'] . ', ' . $dados['im_cidade'], ' —,');
            return true;
        });
        if (!$ok) pagina_aviso('Autorização já enviada', 'Este link já foi usado. Se precisar mudar alguma informação, fale com a DGA Imóveis.', 'ok');
        pagina_aviso('Autorização assinada e enviada', 'Obrigado, ' . e(explode(' ', $dados['prop_nome'])[0]) . '! A DGA Imóveis recebeu a autorização de cadastro do imóvel em '
            . e($dados['im_bairro']) . ' (' . e($dados['im_cidade']) . '), assinada em ' . e(aut_data($agora)) . '. Você já pode fechar esta página.', 'ok');
    }
}

function campo($k, $rot, $obrig, $auto, $classe, $val, $erros) {
    $tipo = substr($k, 0, 4) === 'tel_' ? 'tel' : 'text';
    $extra = $tipo === 'tel' ? ' inputmode="tel"' : '';
    $inv = isset($erros[$k]) ? ' aria-invalid="true" aria-describedby="e-' . $k . '"' : '';
    $h = '<div class="campo ' . $classe . '"><label for="' . $k . '">' . e($rot) . ($obrig ? '' : ' <span class="opc">(opcional)</span>') . '</label>'
        . '<input type="' . $tipo . '" id="' . $k . '" name="' . $k . '" value="' . e($val[$k] ?? '') . '" autocomplete="' . e($auto) . '" maxlength="200"' . ($obrig ? ' required' : '') . $extra . $inv . '>';
    if (isset($erros[$k])) $h .= '<div class="erro-campo" id="e-' . $k . '">' . e($erros[$k]) . '</div>';
    return $h . '</div>';
}
$LARG = ['prop_nome' => '', 'prop_endereco' => '', 'tel_residencial' => 'c2', 'tel_comercial' => 'c2', 'tel_celular' => 'c2', 'conjuge' => '',
    'im_tipo' => 'c3', 'im_preco' => 'c3', 'im_endereco' => '', 'im_bairro' => 'c3', 'im_cidade' => 'c3', 'im_condicoes' => ''];
$ORDEM = ['Proprietário' => ['prop_nome', 'prop_endereco', 'tel_residencial', 'tel_comercial', 'tel_celular', 'conjuge'],
    'Imóvel' => ['im_tipo', 'im_preco', 'im_endereco', 'im_bairro', 'im_cidade', 'im_condicoes']];

echo aut_head('Autorização de cadastro no site | DGA Imóveis');
?>
<main class="folha">
<?= aut_timbre() ?>
<h1>Autorização de cadastro no site</h1>
<p class="intro">Preencha os dados do proprietário e do imóvel e assine no fim da página. Leva uns 3 minutos e funciona no celular.</p>
<?php if ($erros): ?>
<div class="aviso erro" role="alert"><h2>Falta pouco</h2><p>Confira <?= count($erros) === 1 ? 'o item marcado' : 'os ' . count($erros) . ' itens marcados' ?> abaixo e envie de novo.</p></div>
<?php endif; ?>
<form method="post" action="/autorizacao.php?c=<?= e($c) ?>" id="form-aut" novalidate>
<input type="hidden" name="c" value="<?= e($c) ?>">
<div style="position:absolute;left:-9999px" aria-hidden="true"><label>Site <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<?php foreach ($ORDEM as $grupo => $ks): ?>
<fieldset class="caixa">
<legend><?= e($grupo) ?></legend>
<div class="grade">
<?php foreach ($ks as $k) { [$rot, $obrig, $auto] = AUT_CAMPOS[$grupo][$k]; echo campo($k, $rot, $obrig, $auto, $LARG[$k], $val, $erros); } ?>
</div>
</fieldset>
<?php endforeach; ?>

<fieldset class="caixa">
<legend>Assinatura</legend>
<div class="modos" role="group" aria-label="Como assinar" hidden id="modos">
<button type="button" data-modo="desenho" aria-pressed="<?= $modo === 'desenho' ? 'true' : 'false' ?>">Desenhar rubrica</button>
<button type="button" data-modo="nome" aria-pressed="<?= $modo === 'nome' ? 'true' : 'false' ?>">Digitar nome</button>
</div>
<input type="hidden" name="assinatura_modo" id="assinatura_modo" value="<?= e($erros ? $modo : 'nome') ?>"><?php /* sem JavaScript, só dá para digitar o nome */ ?>
<input type="hidden" name="assinatura_png" id="assinatura_png">
<div id="painel-desenho" hidden>
<div class="assin"><canvas id="quadro" aria-label="Quadro para desenhar a rubrica com o dedo, a caneta ou o mouse" tabindex="0"></canvas><span class="linha"></span><span class="dica" id="dica">Assine aqui com o dedo, a caneta ou o mouse</span></div>
<div class="assin-acoes"><button type="button" class="btn-sec" id="limpar">Limpar e assinar de novo</button></div>
</div>
<div id="painel-nome">
<div class="campo"><label for="assinatura_nome">Seu nome completo, como assinatura</label>
<input type="text" id="assinatura_nome" name="assinatura_nome" value="<?= e($val['assinatura_nome'] ?? '') ?>" autocomplete="name" maxlength="120"></div>
<div class="nome-assinado" id="previa" aria-hidden="true"><?= e($val['assinatura_nome'] ?? '') ?></div>
</div>
<?php if (isset($erros['assinatura'])): ?><div class="erro-campo" role="alert" style="margin:-4px 0 14px"><?= e($erros['assinatura']) ?></div><?php endif; ?>
<label class="decl"><input type="checkbox" name="declaracao" value="1" required<?= !empty($_POST['declaracao']) ? ' checked' : '' ?>><span><?= e(AUT_DECLARACAO) ?></span></label>
<?php if (isset($erros['declaracao'])): ?><div class="erro-campo" style="margin:-8px 0 12px 32px"><?= e($erros['declaracao']) ?></div><?php endif; ?>
<label class="decl"><input type="checkbox" name="lgpd" value="1" required<?= !empty($_POST['lgpd']) ? ' checked' : '' ?>><span><?= e(AUT_LGPD) ?> <a href="/privacidade.html" target="_blank" rel="noopener">Política de privacidade</a>.</span></label>
<?php if (isset($erros['lgpd'])): ?><div class="erro-campo" style="margin:-8px 0 12px 32px"><?= e($erros['lgpd']) ?></div><?php endif; ?>
</fieldset>

<button type="submit" class="enviar" id="enviar">Assinar e enviar</button>
<p class="nota">Ao enviar, ficam registrados a data, a hora e o endereço de internet (IP) da assinatura, como comprovação. Os dados vão apenas para a DGA Imóveis.</p>
</form>
<p class="rodape">DGA Imóveis · <?= e(AUT_CRECI) ?> · Rua Nicanor Carvalho, 350, Sala 01, Álvaro Camargos, Belo Horizonte - MG</p>
</main>
<script>
(function () {
  var modos = document.getElementById('modos'), inModo = document.getElementById('assinatura_modo');
  var pDes = document.getElementById('painel-desenho'), pNome = document.getElementById('painel-nome');
  var cv = document.getElementById('quadro'), ctx = cv.getContext('2d'), dica = document.getElementById('dica');
  var tracos = [], atual = null;
  modos.hidden = false;
  function mudar(m) {
    inModo.value = m;
    pDes.hidden = m !== 'desenho'; pNome.hidden = m !== 'nome';
    [].forEach.call(modos.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b.dataset.modo === m); });
    if (m === 'desenho') ajustar(); else document.getElementById('assinatura_nome').focus();
  }
  [].forEach.call(modos.querySelectorAll('button'), function (b) { b.addEventListener('click', function () { mudar(b.dataset.modo); }); });

  // quadro de assinatura: guarda os traços e redesenha quando a tela muda de tamanho (ex.: celular girado)
  function ajustar() {
    var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (!r.width) return;
    cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0F1D45'; ctx.lineWidth = 2.6;
    tracos.forEach(desenhar);
  }
  function desenhar(t) {
    var w = cv.getBoundingClientRect().width;
    ctx.beginPath();
    t.forEach(function (p, i) {
      var x = p[0] * w, y = p[1];
      if (i === 0) { ctx.moveTo(x, y); ctx.lineTo(x + .01, y); }
      else { var q = t[i - 1], mx = (q[0] * w + x) / 2, my = (q[1] + y) / 2; ctx.quadraticCurveTo(q[0] * w, q[1], mx, my); }
    });
    ctx.stroke();
  }
  function ponto(ev) { var r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width, ev.clientY - r.top]; }
  cv.addEventListener('pointerdown', function (ev) { ev.preventDefault(); cv.setPointerCapture(ev.pointerId); atual = [ponto(ev)]; tracos.push(atual); dica.hidden = true; desenhar(atual); });
  cv.addEventListener('pointermove', function (ev) { if (!atual) return; ev.preventDefault(); atual.push(ponto(ev)); ctx.clearRect(0, 0, cv.width, cv.height); tracos.forEach(desenhar); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { cv.addEventListener(n, function () { atual = null; }); });
  document.getElementById('limpar').addEventListener('click', function () { tracos = []; ctx.clearRect(0, 0, cv.width, cv.height); dica.hidden = false; });
  window.addEventListener('resize', function () { if (!pDes.hidden) ajustar(); });

  // rubrica recortada (só a parte desenhada, com margem), em PNG
  function exportar() {
    var w = cv.width, h = cv.height, dados = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (dados[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return '';
    var m = 12, c = document.createElement('canvas'); x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
    c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(cv, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  var nome = document.getElementById('assinatura_nome'), previa = document.getElementById('previa');
  nome.addEventListener('input', function () { previa.textContent = nome.value; });

  document.getElementById('form-aut').addEventListener('submit', function (ev) {
    var falta = [].filter.call(this.querySelectorAll('[required]'), function (i) { return i.type === 'checkbox' ? !i.checked : !i.value.trim(); });
    if (inModo.value === 'desenho') {
      var png = tracos.length ? exportar() : '';
      document.getElementById('assinatura_png').value = png;
      if (!png) falta.push(cv);
    } else if (nome.value.trim().split(/\s+/).length < 2) falta.push(nome);
    if (falta.length) {
      ev.preventDefault();
      falta.forEach(function (i) { if (i.setAttribute && i !== cv) i.setAttribute('aria-invalid', 'true'); });
      if (falta[0] === cv) { cv.scrollIntoView({ block: 'center' }); dica.textContent = 'Faça sua rubrica aqui para assinar'; dica.style.color = '#B3261E'; }
      else falta[0].focus();
      return;
    }
    document.getElementById('enviar').disabled = true;
    document.getElementById('enviar').textContent = 'Enviando…';
  });
  [].forEach.call(document.querySelectorAll('input'), function (i) { i.addEventListener('input', function () { i.removeAttribute('aria-invalid'); }); i.addEventListener('change', function () { i.removeAttribute('aria-invalid'); }); });
  mudar(<?= json_encode($erros ? $modo : 'desenho') ?>);
})();
</script>
</body>
</html>
