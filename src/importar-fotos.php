<?php
/*
 * DGA Imóveis — importador automático de fotos (roda pelo agendador da Hostinger).
 *
 * Para cada foto da lista abaixo que ainda não existe em <domínio>/fotos-dga/mini/ (fora do public_html):
 *   1. baixa a maior versão disponível na origem (site antigo ou anúncio);
 *   2. guarda o arquivo como veio em fotos-dga/original/;
 *   3. amplia e aplica nitidez (sem inventar detalhes) e salva em fotos-dga/mini/.
 * Fotos que já existem são puladas, então rodar de novo não refaz nada.
 * As publicações não mexem nessa pasta; o foto.php entrega as fotos ao site.
 *
 * Só roda pela linha de comando (cron). Pelo navegador responde 404.
 * A lista é gerada por build.js a partir de data/imoveis.json.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
@ini_set('memory_limit', '512M'); // foto de celular grande ocupa ~50 MB aberta

$LISTA = json_decode(<<<'JSON'
__LISTA__
JSON, true);
$LADO_MAIOR = 1600;                 // lado maior da foto tratada, em pixels
// As fotos ficam FORA da pasta publicada: cada publicação pelo GitHub substitui todo o public_html.
// O foto.php entrega os arquivos daqui nos endereços /admin/imovel/mini/... e /admin/imovel/original/...
$RAIZ = dirname(__DIR__) . '/fotos-dga';

// uma execução por vez
$trava = fopen(sys_get_temp_dir() . '/dga-importar-fotos.lock', 'c');
if (!$trava || !flock($trava, LOCK_EX | LOCK_NB)) { echo "Outra importação em andamento.\n"; exit; }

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

function maior_versao($origens) {
    $melhor = null; $area = 0; $de = '';
    foreach ($origens as $u) {
        $b = baixar($u);
        if (!$b) continue;
        $info = @getimagesizefromstring($b);
        if (!$info) continue;
        if ($info[0] * $info[1] > $area) { $melhor = $b; $area = $info[0] * $info[1]; $de = $u; }
        if (count($origens) === 1) break;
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

function tratar($bin, $ladoMaior) {
    if (!function_exists('imagecreatefromstring')) return [$bin, null];
    $im = @imagecreatefromstring($bin);
    if (!$im) return [$bin, null];
    // foto de celular: gira conforme a orientação gravada no arquivo (EXIF), senão aparece deitada
    if (function_exists('exif_read_data')) {
        $ex = @exif_read_data('data://image/jpeg;base64,' . base64_encode($bin));
        $o = $ex && isset($ex['Orientation']) ? (int) $ex['Orientation'] : 1;
        $giro = [3 => 180, 6 => -90, 8 => 90];
        if (isset($giro[$o])) { $r = imagerotate($im, $giro[$o], 0); if ($r) { imagedestroy($im); $im = $r; } }
    }
    if (!imageistruecolor($im)) imagepalettetotruecolor($im);
    $w = imagesx($im); $h = imagesy($im);
    // largura-alvo pelo lado maior: foto em pé (celular) não fica gigante
    $alvo = (int) min(round($ladoMaior * $w / max($w, $h)), $w * 4);
    if ($w < $alvo) {
        $im = ampliar($im, min($alvo, $w * 2));       // 1º estágio
        $im = nitidez($im, false);
        if (imagesx($im) < $alvo) $im = ampliar($im, $alvo); // 2º estágio
    } elseif ($w > $alvo) {
        // foto original grande (celular, 4000 px): reduz para o tamanho do site, a página fica leve
        $im = ampliar($im, $alvo);
    }
    // nitidez forte só quando a foto foi muito ampliada; foto boa (celular) recebe ajuste leve, sem halos
    $im = nitidez($im, $alvo / $w > 1.6);
    imagefilter($im, IMG_FILTER_CONTRAST, -4);
    ob_start();
    imageinterlace($im, true);
    imagejpeg($im, null, 88);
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

$novas = 0; $existentes = 0; $falhas = [];
$antigasOk = true;
foreach ($LISTA as $f) {
    $nome = basename($f['arquivo']);
    if (!preg_match('/^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i', $nome)) continue;
    $destino = "$RAIZ/mini/$nome";
    if (is_file($destino) && filesize($destino) > 0) { $existentes++; continue; }
    $origens = array_values(array_filter($f['origens'], function ($u) { return preg_match('#^https://#', $u); }));
    list($bin, $de) = maior_versao($origens);
    if (!$bin) { $falhas[] = $nome; if (!empty($f['siteAntigo'])) $antigasOk = false; continue; }
    $i = @getimagesizefromstring($bin);
    salvar("$RAIZ/original/$nome", $bin);
    list($novo, $dim) = tratar($bin, $LADO_MAIOR);
    salvar($destino, $novo);
    echo "$nome: " . ($i ? $i[0] . 'x' . $i[1] : '?') . ' -> ' . ($dim ?: 'copiada') . "\n";
    $novas++;
}

// fotos do site antigo todas presentes: o instalador manual deixa de ser necessário (ele se desativa)
if ($antigasOk) {
    $trava_inst = "$RAIZ/.instalado";
    if (!is_file($trava_inst)) salvar($trava_inst, date('c') . " (importador automático)\n");
}

// fotos do cadastro diário (pd-*) que saíram do site (foto excluída ou imóvel removido): apaga do servidor
$removidas = 0;
if (is_array($LISTA) && count($LISTA) >= 10) {
    $usadas = [];
    foreach ($LISTA as $f) $usadas[basename($f['arquivo'])] = true;
    foreach (['mini', 'original'] as $sub) {
        foreach ((array) @glob("$RAIZ/$sub/pd-*") as $arq) {
            if (!isset($usadas[basename($arq)]) && @unlink($arq) && $sub === 'mini') $removidas++;
        }
    }
}

echo date('Y-m-d H:i:s') . " | novas: $novas | já existiam: $existentes | falhas: " . count($falhas)
    . ($falhas ? ' (' . implode(', ', $falhas) . ')' : '') . " | removidas: $removidas\n";
