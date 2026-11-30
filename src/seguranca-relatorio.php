<?php
/*
 * DGA Imóveis — relatório do porteiro (só pela linha de comando / agendador da Hostinger).
 * Uso:  php seguranca-relatorio.php          resumo das últimas 24 horas e bloqueios ativos
 *       php seguranca-relatorio.php acessos  também as últimas 40 visitas, com os cabeçalhos de IP
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$PASTA = dirname(__DIR__) . '/seguranca-dga';
$agora = time();
date_default_timezone_set('America/Sao_Paulo');
echo 'PORTEIRO ' . date('Y-m-d H:i') . ' modo=__MODO__' . "\n";
if (!is_dir($PASTA)) { echo "Sem registros ainda (nenhuma página visitada desde a instalação).\n"; exit; }

$linhas = [];
foreach ([date('Y-m-d', $agora - 86400), date('Y-m-d', $agora)] as $d) {
  $arq = "$PASTA/acessos-$d.csv";
  if (is_file($arq)) foreach (file($arq, FILE_IGNORE_NEW_LINES) ?: [] as $l) $linhas[] = [$d, $l];
}
$ips = []; $plat = 0; $paginas = 0; $redir = 0;
foreach ($linhas as [$d, $l]) {
  $c = explode(';', $l);
  if (count($c) < 9) continue;
  if (strtotime("$d {$c[0]}") < $agora - 86400) continue;
  $paginas++;
  $ips[$c[1]] = true;
  if ($c[6] === 'plataforma') $plat++;
  if (strpos($c[8], 'redireciona') === 0) $redir++;
}
echo "Últimas 24 h: $paginas páginas vistas, " . count($ips) . " IPs, $plat de robôs de busca/IA/prévias, $redir levadas ao Google por bloqueio.\n";

// bloqueios de 7 dias de IPs de datacenter passam a ser para sempre (pedido do cliente em 29/11/2026)
if (is_file(__DIR__ . '/porteiro-robos.php')) require_once __DIR__ . '/porteiro-robos.php';
$ativos = [];
foreach (glob("$PASTA/bloqueados/*.json") ?: [] as $x) {
  $b = json_decode((string) file_get_contents($x), true) ?: [];
  if (($b['ate'] ?? 0) <= $agora) continue;
  $ipB = (string) ($b['ip'] ?? '');
  if (empty($b['permanente']) && function_exists('ip_de_datacenter') && filter_var($ipB, FILTER_VALIDATE_IP) && ($dc = ip_de_datacenter($ipB)) !== '') {
    $b['ate'] = BLOQUEIO_PERMANENTE; $b['permanente'] = "datacenter ($dc)";
    @file_put_contents($x, json_encode($b, JSON_UNESCAPED_UNICODE), LOCK_EX);
  }
  $prazo = !empty($b['permanente']) ? 'PARA SEMPRE: ' . $b['permanente'] : 'até ' . date('d/m H:i', (int) $b['ate']);
  $ativos[] = sprintf('%s %s (%s) arquivo %s', $ipB ?: '?', $prazo, implode(' + ', $b['navegadores'] ?? []), basename($x));
}
echo 'Bloqueios ativos: ' . count($ativos) . "\n";
foreach ($ativos as $a) echo "  $a\n";
if (is_file("$PASTA/liberacao.txt")) echo 'Link do dono para liberar o próprio acesso: https://dgaimoveis.com/?liberar=' . trim((string) file_get_contents("$PASTA/liberacao.txt")) . "\n";
if (is_file("$PASTA/liberados.txt")) echo 'Sempre liberados: ' . implode(', ', array_filter(array_map(function ($l) { return trim(preg_replace('/#.*$/', '', $l)); }, file("$PASTA/liberados.txt") ?: []))) . "\n";

if (is_file("$PASTA/registro.csv")) {
  $reg = array_slice(file("$PASTA/registro.csv", FILE_IGNORE_NEW_LINES) ?: [], -10);
  echo "Últimas ocorrências (3 navegadores em 10 s):\n";
  foreach ($reg as $r) { $c = explode(';', $r); echo '  ' . implode(' | ', array_slice($c, 0, 5)) . "\n"; }
}
if (($argv[1] ?? '') === 'acessos') {
  echo "Últimas visitas (hora;ip usado;REMOTE_ADDR;X-Forwarded-For;X-Real-IP;CF/True-Client;navegador;página;decisão;UA):\n";
  foreach (array_slice($linhas, -40) as [$d, $l]) echo "  $l\n";
}

// robôs de busca e de IA nos últimos 7 dias: quantas páginas cada um abriu e quando foi a última (para conferir indexação no Bing/ChatGPT)
$robos = ['Googlebot' => '#googlebot#i', 'Bingbot' => '#bingbot#i', 'OAI-SearchBot (ChatGPT)' => '#oai-searchbot#i', 'ChatGPT-User' => '#chatgpt-user#i', 'GPTBot' => '#gptbot#i',
  'ClaudeBot' => '#claudebot|claude-searchbot|claude-user#i', 'PerplexityBot' => '#perplexity#i', 'Applebot' => '#applebot#i', 'DuckDuckBot' => '#duckduckbot|duckassist#i', 'YandexBot' => '#yandex#i'];
$cont = []; $ult = []; $nao200 = [];
foreach (glob("$PASTA/acessos-*.csv") ?: [] as $arq) {
  if (!preg_match('/acessos-(\d{4}-\d{2}-\d{2})\.csv$/', $arq, $m)) continue;
  foreach (file($arq, FILE_IGNORE_NEW_LINES) ?: [] as $l) {
    $c = explode(';', $l);
    if (count($c) < 10) continue;
    foreach ($robos as $nome => $re) if (preg_match($re, $c[9])) {
      $cont[$nome] = ($cont[$nome] ?? 0) + 1;
      $quando = "{$m[1]} {$c[0]}";
      if (($ult[$nome] ?? '') < $quando) $ult[$nome] = $quando;
      if ($c[8] !== 'exibir') $nao200[$nome] = ($nao200[$nome] ?? 0) + 1;
      break;
    }
  }
}
echo "\nROBÔS DE BUSCA E IA (7 dias): ";
if (!$cont) echo "nenhum acesso registrado.\n";
else { echo "\n"; foreach ($robos as $nome => $re) if (!empty($cont[$nome])) echo "  $nome: {$cont[$nome]} páginas, última em " . date('d/m H:i', strtotime($ult[$nome])) . (!empty($nao200[$nome]) ? " ({$nao200[$nome]} sem a página)" : '') . "\n"; }

// contatos do pop-up (lidos pela verificação diária e copiados para o registro no Claude)
if (is_file(__DIR__ . '/leads-relatorio.php')) { echo "\n"; $argv = [$argv[0] ?? '', '168']; include __DIR__ . '/leads-relatorio.php'; }
if (is_file(__DIR__ . '/autorizacoes-relatorio.php')) { echo "\n"; include __DIR__ . '/autorizacoes-relatorio.php'; }
