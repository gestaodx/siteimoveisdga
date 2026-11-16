<?php
/*
 * DGA Imóveis — entrega as fotos dos imóveis.
 *
 * As fotos tratadas pelo importador ficam FORA da pasta publicada
 * (/home/<conta>/domains/<domínio>/fotos-dga/), porque cada publicação pelo GitHub
 * substitui todo o public_html. O .htaccess manda para cá os endereços
 * /admin/imovel/mini/<arquivo> e /admin/imovel/original/<arquivo>.
 */
$pasta = isset($_GET['d']) && $_GET['d'] === 'original' ? 'original' : 'mini';
$nome = isset($_GET['f']) ? basename((string) $_GET['f']) : '';
if (!preg_match('/^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i', $nome, $m)) { http_response_code(404); exit; }

$arquivo = dirname(__DIR__) . "/fotos-dga/$pasta/$nome";
if (!is_file($arquivo)) { http_response_code(404); exit; }

$tipos = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
$quando = filemtime($arquivo);
$etag = '"' . dechex($quando) . '-' . dechex(filesize($arquivo)) . '"';

header('Content-Type: ' . $tipos[strtolower($m[1])]);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $quando) . ' GMT');
header('ETag: ' . $etag);
// cache longo e nosniff vêm do .htaccess (ExpiresByType e Header always set)

if ((isset($_SERVER['HTTP_IF_NONE_MATCH']) && trim($_SERVER['HTTP_IF_NONE_MATCH']) === $etag)
    || (isset($_SERVER['HTTP_IF_MODIFIED_SINCE']) && strtotime($_SERVER['HTTP_IF_MODIFIED_SINCE']) >= $quando)) {
    http_response_code(304);
    exit;
}
header('Content-Length: ' . filesize($arquivo));
readfile($arquivo);
