<?php
/*
 * DGA Imóveis — avisa o IndexNow (Bing e parceiros) quando uma página entra, muda ou sai do site.
 * Roda pelo agendador da Hostinger. Compara o sitemap.xml com o último envio, guardado fora da
 * pasta publicada (seo-dga/), e manda só os endereços que mudaram. Pelo navegador responde 404.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$CHAVE = 'e2ae9a2489dc61b9f50683f9bdd4077f';
$HOST = 'dgaimoveis.com';
$sm = @file_get_contents(__DIR__ . '/sitemap.xml');
if (!$sm) { echo "sitemap.xml não encontrado\n"; exit; }
preg_match_all('#<url><loc>([^<]+)</loc>(?:<lastmod>([^<]+)</lastmod>)?#', $sm, $m, PREG_SET_ORDER);
$atual = [];
foreach ($m as $u) $atual[html_entity_decode($u[1])] = $u[2] ?? '';
$dir = dirname(__DIR__) . '/seo-dga';
if (!is_dir($dir)) mkdir($dir, 0750, true);
$arq = "$dir/indexnow.json";
$antes = is_file($arq) ? (json_decode(file_get_contents($arq), true) ?: []) : [];
$lista = array_keys(array_diff_key($antes, $atual));                       // páginas que saíram
foreach ($atual as $u => $d) if (!isset($antes[$u]) || $antes[$u] !== $d) $lista[] = $u; // novas ou alteradas
if (!$lista) { echo date('Y-m-d H:i') . " | nada novo\n"; exit; }
$corpo = json_encode(['host' => $HOST, 'key' => $CHAVE, 'keyLocation' => "https://$HOST/$CHAVE.txt", 'urlList' => array_values($lista)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
$c = curl_init('https://api.indexnow.org/indexnow');
curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $corpo, CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8'], CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30]);
$resp = curl_exec($c);
$st = curl_getinfo($c, CURLINFO_HTTP_CODE);
curl_close($c);
if ($st === 200 || $st === 202) file_put_contents($arq, json_encode($atual));
echo date('Y-m-d H:i') . ' | enviados: ' . count($lista) . " | resposta HTTP $st" . ($st >= 400 ? ' ' . substr((string) $resp, 0, 200) : '') . "\n";
