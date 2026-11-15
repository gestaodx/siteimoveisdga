<?php
/*
 * DGA Imóveis — instalador (rode UMA vez, logo depois de enviar o site para a hospedagem).
 *
 *   1. Grava o domínio definitivo do site em todas as páginas (endereços, Google, compartilhamento).
 *   2. Copia as fotos e a logomarca do site antigo para esta hospedagem, ampliadas e com mais nitidez,
 *      nas pastas /admin/imovel/mini/ e /img/ (os originais ficam em /admin/imovel/original/).
 *
 * Abra  https://SEU-DOMINIO/instalar-XXXXXX.php  (este arquivo), confira o domínio e clique em "Instalar".
 * Ao terminar com sucesso, este arquivo se apaga sozinho.
 */
set_time_limit(900);
ini_set('memory_limit', '512M');
header('Content-Type: text/html; charset=utf-8');

$ORIGEM  = 'https://www.dgaimoveisbh.com.br';
$MARCADOR = 'https://dominio-do-site.invalid';
$FOTOS   = [
  '20261018T1557440300-553704499.jpg',
  '20261018T1557460300-802667517.jpg',
  '20261018T1557480300-231606503.jpg',
  '20261018T1557490300-282608480.jpg',
  '20261018T1557510300-952427757.jpg',
  '20261018T1557520300-893472103.jpg',
  '20261018T1557530300-558584040.jpg',
  '20261018T1557550300-939034038.jpg',
  '20261018T1557560300-703680590.jpg',
  '20261018T1557570300-204234930.jpg',
  '20260827T2123320300-342928336.jpg',
  '20260827T2123330300-201267856.jpg',
  '20260827T2123400300-643873868.jpg',
  '20260827T2036230300-640647866.jpg',
  '20260827T2036230300-863908611.jpg',
  '20260827T2036220300-556631726.jpg',
  '20260827T2022280300-293385560.jpg',
  '20260827T2022290300-211176437.jpg',
  '20260827T2022290300-482323225.jpg',
  '20260827T1158070300-974552974.jpg',
  '20260827T1158050300-439385627.jpg',
  '20260827T1158130300-811251272.jpg',
  '20260827T1128550300-895276686.jpg',
  '20260827T1128560300-369682126.jpg',
  '20260827T1128560300-649820085.jpg',
  '20260809T2042350300-122879076.jpg',
  '20260809T2042330300-613499298.jpg',
  '20260809T2042340300-815937532.jpg',
  '20260803T1415110300-41918109.jpg',
  '20260803T1415110300-752053893.jpg',
  '20260803T1415120300-137731411.jpg'
];
$LOGO    = '/img/logo-topo.png';
$LARGURA = 1600;
$PASTAS  = ['/admin/imovel/mini/', '/admin/imovel/', '/admin/imovel/big/', '/admin/imovel/grande/', '/admin/imovel/original/'];

function baixar($url) {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 40,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (DGA importador)', CURLOPT_SSL_VERIFYPEER => true]);
        $b = curl_exec($c); $st = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
        return ($st === 200 && $b) ? $b : null;
    }
    $b = @file_get_contents($url);
    return $b ?: null;
}

function maior_versao($nome, $origem, $pastas) {
    $melhor = null; $area = 0; $de = '';
    foreach ($pastas as $p) {
        $b = baixar($origem . $p . rawurlencode($nome));
        if (!$b) continue;
        $info = @getimagesizefromstring($b);
        if (!$info) continue;
        if ($info[0] * $info[1] > $area) { $melhor = $b; $area = $info[0] * $info[1]; $de = $p; }
    }
    return [$melhor, $de];
}

function nitidez($im, $forte) {
    // máscara de nitidez por convolução (soma 1: mantém o brilho)
    $m = $forte ? [[-1, -1, -1], [-1, 20, -1], [-1, -1, -1]] : [[0, -1, 0], [-1, 12, -1], [0, -1, 0]];
    $div = $forte ? 12 : 8;
    imageconvolution($im, $m, $div, 0);
    return $im;
}

function ampliar($im, $w) {
    // Mitchell: ampliação suave, sem serrilhado nem listras
    $h = (int) round(imagesy($im) * $w / imagesx($im));
    imagesetinterpolation($im, IMG_MITCHELL);
    $n = imagescale($im, $w, $h, IMG_MITCHELL);
    if (!$n) return $im;
    imagedestroy($im);
    return $n;
}

function tratar($bin, $largura, $logo = false) {
    if (!function_exists('imagecreatefromstring')) return [$bin, null];
    $im = @imagecreatefromstring($bin);
    if (!$im) return [$bin, null];
    if (!imageistruecolor($im)) imagepalettetotruecolor($im);
    if ($logo) { imagealphablending($im, false); imagesavealpha($im, true); }
    $w = imagesx($im);
    $alvo = min($largura, $w * ($logo ? 3 : 4));
    if ($w < $alvo) {
        $im = ampliar($im, min($alvo, $w * 2));       // 1º estágio
        if ($logo) { imagealphablending($im, false); imagesavealpha($im, true); }
        $im = nitidez($im, false);
        if (imagesx($im) < $alvo) {
            $im = ampliar($im, $alvo);                  // 2º estágio
            if ($logo) { imagealphablending($im, false); imagesavealpha($im, true); }
        }
    }
    $im = nitidez($im, !$logo);
    if (!$logo) imagefilter($im, IMG_FILTER_CONTRAST, -4);
    ob_start();
    if ($logo) imagepng($im, null, 6); else { imageinterlace($im, true); imagejpeg($im, null, 88); }
    $out = ob_get_clean();
    $dim = imagesx($im) . 'x' . imagesy($im);
    imagedestroy($im);
    return [$out, $dim];
}

function salvar($caminho, $bin) {
    $dir = dirname($caminho);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    return file_put_contents($caminho, $bin) !== false;
}

function arquivos_do_site($dir) {
    $lista = [];
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        $rel = str_replace('\\', '/', substr($f->getPathname(), strlen($dir) + 1));
        if (strpos($rel, 'admin/') === 0 || strpos($rel, 'img/') === 0) continue;
        if (preg_match('/\.(html|xml|txt|js)$/i', $rel)) $lista[] = $f->getPathname();
    }
    return $lista;
}
function precisa_dominio($marcador) {
    $p = @file_get_contents(__DIR__ . '/index.html');
    return $p !== false && strpos($p, $marcador) !== false;
}
function gravar_dominio($marcador, $dominio) {
    $n = 0;
    $troca = [$marcador => $dominio, rawurlencode($marcador) => rawurlencode($dominio)];
    foreach (arquivos_do_site(__DIR__) as $arq) {
        $c = file_get_contents($arq);
        $novo = strtr($c, $troca);
        if ($novo !== $c) { file_put_contents($arq, $novo); $n++; }
    }
    return $n;
}
function dominio_valido($d) {
    $d = rtrim(trim($d), '/');
    if (!preg_match('~^https?://~i', $d)) $d = 'https://' . $d;
    return preg_match('~^https?://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$~i', $d) ? strtolower($d) : null;
}

$executar = isset($_POST['executar']);
$pede_dominio = precisa_dominio($MARCADOR);
$sugestao = 'https://' . preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
// Já instalado (fotos importadas): o arquivo pode reaparecer numa nova publicação; não faz nada e se apaga.
$TRAVA = __DIR__ . '/admin/imovel/.instalado';
if (is_file($TRAVA) && !$pede_dominio) { @unlink(__FILE__); http_response_code(404); exit('Página não encontrada.'); }
?><!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Instalar site — DGA Imóveis</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#1a2236}h1{color:#1F3D8F}button{font:inherit;font-weight:600;padding:12px 22px;border:0;border-radius:8px;background:#1F3D8F;color:#fff;cursor:pointer}.ok{color:#11753A}.erro{color:#B42318}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:6px 8px;border-bottom:1px solid #dde1e8;text-align:left}.caixa{padding:16px 18px;border-radius:10px;background:#EEF2FA;margin:18px 0}label{display:block;font-weight:600;margin:18px 0 6px}input{font:inherit;width:100%;max-width:460px;padding:10px 12px;border:1.5px solid #c7ccc3;border-radius:8px}small{color:#5b6377}</style>
</head><body>
<h1>Instalar o site</h1>
<?php if (!$executar): ?>
  <p>Este passo deixa o site pronto no novo endereço:</p>
  <ol>
    <?php if ($pede_dominio): ?><li>grava o domínio definitivo em todas as páginas;</li><?php endif; ?>
    <li>copia as <strong><?= count($FOTOS) ?> fotos</strong> e a logomarca do site antigo (<?= htmlspecialchars($ORIGEM) ?>) para esta hospedagem, ampliadas e com nitidez melhorada.</li>
  </ol>
  <form method="post">
    <?php if ($pede_dominio): ?>
      <label for="dominio">Domínio definitivo do site</label>
      <input id="dominio" name="dominio" required value="<?= htmlspecialchars($sugestao) ?>" placeholder="https://www.seudominio.com.br">
      <p><small>Use o endereço com que os clientes vão acessar, por exemplo https://www.dgaimoveis.com.br. Se agora você está num endereço temporário da Hostinger, troque pelo domínio definitivo.</small></p>
    <?php endif; ?>
    <div class="caixa">Faça isso enquanto o site antigo (<?= htmlspecialchars($ORIGEM) ?>) ainda está no ar, porque as fotos são copiadas de lá. Leva de 1 a 3 minutos.</div>
    <button name="executar" value="1">Instalar</button>
  </form>
<?php else:
    $ok = 0; $falhas = [];
    if ($pede_dominio) {
        $dom = dominio_valido($_POST['dominio'] ?? '');
        if (!$dom) { echo '<p class="erro">Domínio inválido. Volte e digite algo como https://www.seudominio.com.br</p></body></html>'; exit; }
        $n = gravar_dominio($MARCADOR, $dom);
        echo '<p class="ok">Domínio <strong>' . htmlspecialchars($dom) . '</strong> gravado em ' . $n . ' arquivos.</p>';
    } else {
        echo '<p class="ok">Domínio já configurado.</p>';
    }
    echo '<table><tr><th>Arquivo</th><th>Origem</th><th>Antes</th><th>Depois</th></tr>';
    foreach ($FOTOS as $nome) {
        $destino = __DIR__ . '/admin/imovel/mini/' . $nome;
        if (is_file($destino) && filesize($destino) > 0) { echo '<tr><td>' . htmlspecialchars($nome) . '</td><td colspan="3" class="ok">já importada</td></tr>'; $ok++; continue; }
        list($bin, $de) = maior_versao($nome, $ORIGEM, $PASTAS);
        if (!$bin) { $falhas[] = $nome; echo '<tr><td>' . htmlspecialchars($nome) . '</td><td colspan="3" class="erro">não encontrada</td></tr>'; flush(); continue; }
        $i = getimagesizefromstring($bin);
        salvar(__DIR__ . '/admin/imovel/original/' . $nome, $bin);
        list($novo, $dim) = tratar($bin, $LARGURA);
        salvar($destino, $novo);
        echo '<tr><td>' . htmlspecialchars($nome) . '</td><td>' . htmlspecialchars($de) . '</td><td>' . $i[0] . 'x' . $i[1] . '</td><td class="ok">' . ($dim ?: 'copiada') . '</td></tr>';
        $ok++; @ob_flush(); flush();
    }
    echo '</table>';
    $logoDestino = __DIR__ . $LOGO;
    if (!is_file($logoDestino)) {
        $b = baixar($ORIGEM . $LOGO);
        if ($b) {
            salvar(__DIR__ . '/img/logo-topo-original.png', $b);
            list($novo, $dim) = tratar($b, 900, true);
            salvar($logoDestino, $novo);
            echo '<p class="ok">Logomarca importada (' . ($dim ?: 'copiada') . ').</p>';
        } else { $falhas[] = 'logomarca'; echo '<p class="erro">Logomarca não encontrada.</p>'; }
    } else echo '<p class="ok">Logomarca já importada.</p>';

    if (!$falhas) {
        salvar($TRAVA, date('c'));
        @unlink(__FILE__);
        echo '<div class="caixa ok"><strong>Pronto: site instalado, com ' . $ok . ' fotos e a logomarca nesta hospedagem.</strong> Este instalador foi apagado. <a href="./">Abrir o site</a></div>';
    } else {
        echo '<div class="caixa erro"><strong>' . count($falhas) . ' arquivo(s) não foram encontrados.</strong> Confira se o site antigo ainda está no ar e tente de novo (o que já foi importado é mantido). Enquanto isso, o site funciona normalmente: as fotos que faltam são carregadas do site antigo.</div>';
        echo '<form method="post"><button name="executar" value="1">Tentar de novo</button></form>';
    }
endif; ?>
</body></html>
