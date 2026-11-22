<?php
/*
 * DGA Imóveis — resumo das autorizações de cadastro (para o relatório do agendador da Hostinger).
 * Só roda pela linha de comando; incluído no fim do seguranca-relatorio.php.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
date_default_timezone_set('America/Sao_Paulo');
$f = dirname(__DIR__) . '/autorizacoes-dga/links.json';
$links = is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
$n = ['aguardando' => 0, 'assinado' => 0, 'cancelado' => 0];
foreach ($links as $l) $n[$l['situacao'] ?? ''] = ($n[$l['situacao'] ?? ''] ?? 0) + 1;
echo "AUTORIZAÇÕES DE CADASTRO: {$n['assinado']} assinadas, {$n['aguardando']} aguardando, {$n['cancelado']} canceladas\n";
$recentes = array_filter($links, function ($l) { return ($l['situacao'] ?? '') === 'assinado' && time() - ($l['assinadoEm'] ?? 0) < 7 * 86400; });
uasort($recentes, function ($a, $b) { return ($b['assinadoEm'] ?? 0) <=> ($a['assinadoEm'] ?? 0); });
foreach ($recentes as $l) echo date('d/m/Y H:i', (int) $l['assinadoEm']) . ' | ' . ($l['proprietario'] ?? '') . ' | ' . ($l['imovel'] ?? '') . "\n";
