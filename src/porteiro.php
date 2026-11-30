<?php
/*
 * DGA Imóveis — porteiro do site.
 *
 * Todas as páginas (.html) passam por aqui antes de serem entregues. Regra pedida pelo cliente (18/11/2026):
 *   se o MESMO endereço IP abrir o site em 3 NAVEGADORES DIFERENTES em até 10 segundos, é sinal de robô
 *   ou tentativa de invasão: o IP fica marcado por 7 dias e, nesse tempo, qualquer navegador desse IP
 *   é levado para o google.com. Passou de 10 segundos, nada acontece: o site aparece normalmente.
 * Bloqueio PERMANENTE (pedido do cliente em 29/11/2026), sempre para o google.com:
 *   - o mesmo padrão vindo de servidor alugado em datacenter (Hetzner, Amazon, OVH, DigitalOcean...);
 *   - IP que repete o padrão depois de já ter sido bloqueado (reincidente, histórico de 180 dias);
 *   - programa de robô que se identifica (curl, python, HeadlessChrome, Scrapy...) vindo de datacenter.
 *   Programa de robô vindo de internet comum (casa, celular) é levado ao google.com a cada acesso, sem marcar o IP.
 *   Na internet de celular muitas pessoas dividem o mesmo IP: por isso a 1ª vez fora de datacenter continua 7 dias.
 *
 * Nunca contam (para não confundir com busca orgânica nem com as plataformas):
 *   - robôs de busca e de IA que se identificam (Google, Bing, ChatGPT, Gemini, Perplexity, Claude, Apple...);
 *   - prévias de link (WhatsApp, Instagram, Facebook, LinkedIn, Telegram...);
 *   - pré-carregamento de páginas feito pelo navegador ou pelo Google (cabeçalho Sec-Purpose/Purpose: prefetch).
 * Antes de bloquear, o porteiro ainda confere o DNS reverso do IP: se for do Google, Bing, Apple, Meta e outros
 * buscadores, não bloqueia. IPs internos e os da lista de liberados também nunca são bloqueados.
 *
 * Os registros ficam FORA da pasta publicada (../seguranca-dga/), não podem ser baixados pela internet e
 * duram 7 dias. Para liberar um IP antes do prazo:
 *   - o dono abre https://dgaimoveis.com/?liberar=CÓDIGO no aparelho bloqueado (o código aparece no relatório
 *     do agendador da Hostinger); o IP ou a rede passa a ficar sempre liberado;
 *   - ou apaga o arquivo do IP em seguranca-dga/bloqueados/ (o nome está no registro.csv);
 *   - ou inclui o IP ou a faixa em seguranca-dga/liberados.txt (um por linha).
 */
declare(strict_types=1);

const MODO = '__MODO__';            // 'bloquear' ou 'observar' (só registra o que faria)
const PROXIES = __PROXIES__;        // faixas (CIDR) da CDN: só delas o cabeçalho X-Forwarded-For é aceito
const JANELA = 10;                  // segundos
const NAVEGADORES = 3;              // navegadores diferentes no mesmo IP dentro da janela
const BLOQUEIO = 7 * 86400;         // 7 dias
const DESTINO = 'https://www.google.com/';
const DISJUNTOR = 30;               // mais que isso de bloqueios novos em 1 hora: para de bloquear (proteção contra erro)
const HISTORICO = 180 * 86400;      // por quanto tempo um IP bloqueado conta como reincidente
require __DIR__ . '/porteiro-robos.php';

// faixas conhecidas do Google, do Bing e da Apple: nunca bloqueadas, mesmo se o DNS reverso falhar
const FAIXAS_PLATAFORMAS = ['66.249.64.0/19', '64.233.160.0/19', '66.102.0.0/20', '72.14.192.0/18', '74.125.0.0/16', '108.177.0.0/17', '142.250.0.0/15', '172.217.0.0/16', '209.85.128.0/17', '216.239.32.0/19',
  '2001:4860::/32', '2404:6800::/32', '2607:f8b0::/32', '2800:3f0::/32', '2a00:1450::/32', '2c0f:fb50::/32',
  '157.55.0.0/16', '207.46.0.0/16', '40.77.167.0/24', '52.167.144.0/24', '13.66.139.0/24', '199.30.16.0/20', '17.0.0.0/8'];

date_default_timezone_set('America/Sao_Paulo');
$PASTA = dirname(__DIR__) . '/seguranca-dga';

/* ---------- página pedida ---------- */
$p = (string) ($_GET['p'] ?? '');
$p = ltrim($p, '/');
if ($p === '' || substr($p, -1) === '/') $p .= 'index.html';
$arquivo = '';
if (preg_match('#^[A-Za-z0-9/_.-]+\.html$#', $p) && strpos($p, '..') === false) {
  $real = realpath(__DIR__ . '/' . $p);
  if ($real !== false && strpos($real, __DIR__ . '/') === 0 && is_file($real)) $arquivo = $real;
}

/* ---------- quem está visitando ---------- */
function ip_na_faixa(string $ip, string $cidr): bool {
  if (strpos($cidr, '/') === false) return $ip === $cidr;
  [$rede, $bits] = explode('/', $cidr, 2);
  $a = @inet_pton($ip); $b = @inet_pton($rede);
  if ($a === false || $b === false || strlen($a) !== strlen($b)) return false;
  $bits = (int) $bits; $bytes = intdiv($bits, 8); $resto = $bits % 8;
  if (strncmp($a, $b, $bytes) !== 0) return false;
  if ($resto === 0) return true;
  $mascara = chr((0xFF << (8 - $resto)) & 0xFF);
  return (($a[$bytes] & $mascara) === ($b[$bytes] & $mascara));
}
function eh_proxy(string $ip): bool {
  foreach (PROXIES as $f) if (ip_na_faixa($ip, $f)) return true;
  return false;
}
function ip_cliente(): string {
  $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
  if (!eh_proxy($ip)) return $ip;
  // conexão veio da CDN: o endereço real é o último da lista que não é da CDN
  $lista = array_map('trim', explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')));
  for ($i = count($lista) - 1; $i >= 0; $i--) {
    if (filter_var($lista[$i], FILTER_VALIDATE_IP) && !eh_proxy($lista[$i])) return $lista[$i];
  }
  $real = (string) ($_SERVER['HTTP_X_REAL_IP'] ?? '');
  return filter_var($real, FILTER_VALIDATE_IP) ? $real : $ip;
}
// endereço que fica marcado: o próprio IP (IPv4) ou a rede /64 (IPv6), porque no IPv6 o aparelho troca
// de endereço todo dia dentro da mesma rede e o bloqueio precisa valer os 7 dias
function alvo_bloqueio(string $ip): string {
  if (strpos($ip, ':') === false) return $ip;
  $b = @inet_pton($ip);
  return $b === false ? $ip : inet_ntop(substr($b, 0, 8) . str_repeat(chr(0), 8)) . '/64';
}
function ip_publico(string $ip): bool {
  return (bool) filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
}

// robôs de busca, de IA e de prévia de link: nunca contam como "navegador"
const PLATAFORMAS = '#googlebot|google-inspectiontool|googleother|google-extended|google-cloudvertexbot|storebot-google|adsbot-google|mediapartners-google|apis-google|feedfetcher-google|google-read-aloud|google-safety|googleproducer|google-site-verification|google favicon|chrome-lighthouse|gsa-crawler'
  . '|bingbot|bingpreview|msnbot|adidxbot|microsoftpreview|applebot|duckduckbot|duckassistbot|yandex|baiduspider|petalbot|sogou|seznambot|naver|yeti/'
  . '|oai-searchbot|chatgpt-user|gptbot|perplexitybot|perplexity-user|claudebot|claude-user|claude-searchbot|anthropic-ai|ccbot|amazonbot|meta-externalagent|meta-externalfetcher|mistralai-user|cohere-ai|youbot'
  . '|hostingerselfie|facebookexternalhit|facebot|whatsapp|twitterbot|linkedinbot|telegrambot|slackbot|discordbot|pinterest|skypeuripreview|iframely|embedly|redditbot|viber|snapchat|tumblr|mastodon#i';

function identidade(string $ua): string {
  if ($ua === '') return 'sem-identificacao';
  if (preg_match('#Edg(e|A|iOS)?/#', $ua)) $n = 'Edge';
  elseif (preg_match('#OPR/|Opera#', $ua)) $n = 'Opera';
  elseif (preg_match('#SamsungBrowser#', $ua)) $n = 'Samsung';
  elseif (preg_match('#Instagram#', $ua)) $n = 'Instagram';
  elseif (preg_match('#FBAN|FBAV|FB_IAB#', $ua)) $n = 'Facebook';
  elseif (preg_match('#musical_ly|TikTok|BytedanceWebview#i', $ua)) $n = 'TikTok';
  elseif (preg_match('#GSA/#', $ua)) $n = 'Google app';
  elseif (preg_match('#Firefox/|FxiOS#', $ua)) $n = 'Firefox';
  elseif (preg_match('#; wv\)#', $ua)) $n = 'WebView';
  elseif (preg_match('#Chrome/|CriOS#', $ua)) $n = 'Chrome';
  elseif (preg_match('#Version/[\d.]+.*Safari/#', $ua)) $n = 'Safari';
  else $n = substr(preg_replace('#[/\s(].*$#', '', $ua), 0, 30) ?: 'outro';
  if (preg_match('#iPhone|iPad|iPod#', $ua)) $s = 'iOS';
  elseif (preg_match('#Android#', $ua)) $s = 'Android';
  elseif (preg_match('#Windows#', $ua)) $s = 'Windows';
  elseif (preg_match('#Macintosh|Mac OS X#', $ua)) $s = 'Mac';
  elseif (preg_match('#CrOS#', $ua)) $s = 'ChromeOS';
  elseif (preg_match('#Linux#', $ua)) $s = 'Linux';
  else $s = '';
  return $s === '' ? $n : "$n ($s)";
}

// IP de buscador ou plataforma confirmado pelo DNS (reverso e direto)
function plataforma_verificada(string $ip): string {
  foreach (FAIXAS_PLATAFORMAS as $f) if (ip_na_faixa($ip, $f)) return "faixa conhecida $f";
  $host = @gethostbyaddr($ip);
  if (!$host || $host === $ip) return '';
  if (!preg_match('#\.(googlebot\.com|google\.com|googleusercontent\.com|1e100\.net|search\.msn\.com|applebot\.apple\.com|yandex\.(ru|net|com)|baidu\.(com|jp)|petalsearch\.com|crawl\.yahoo\.net|facebook\.com|fbsv\.net|crawl\.amazonbot\.amazon|duckduckgo\.com|openai\.com)$#i', $host)) return '';
  $ips = [];
  foreach ([DNS_A, DNS_AAAA] as $tipo) foreach ((@dns_get_record($host, $tipo) ?: []) as $r) $ips[] = $r['ip'] ?? ($r['ipv6'] ?? '');
  foreach ($ips as $x) if ($x !== '' && @inet_pton($x) === @inet_pton($ip)) return $host;
  return '';
}

function registra(string $pasta, string $arq, array $campos): void {
  $linha = implode(';', array_map(function ($v) { $v = str_replace(["\r", "\n", ';'], ' ', (string) $v); return preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v; }, $campos)) . "\n";
  @file_put_contents("$pasta/$arq", $linha, FILE_APPEND | LOCK_EX);
}

/* ---------- decisão ---------- */
$agora = microtime(true);
$ip = ip_cliente();
$ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400);
$id = identidade($ua);
$proposito = strtolower((string) ($_SERVER['HTTP_SEC_PURPOSE'] ?? ($_SERVER['HTTP_PURPOSE'] ?? ($_SERVER['HTTP_X_MOZ'] ?? ''))));
$prefetch = strpos($proposito, 'prefetch') !== false || strpos($proposito, 'prerender') !== false;
$plataforma = (bool) preg_match(PLATAFORMAS, $ua);
$decisao = 'exibir';

if (is_dir($PASTA) || @mkdir($PASTA . '/bloqueados', 0750, true)) {
  @mkdir($PASTA . '/recentes', 0750, true);
  @mkdir($PASTA . '/bloqueados', 0750, true);
  @mkdir($PASTA . '/historico', 0750, true);
  if (!is_file("$PASTA/.htaccess")) @file_put_contents("$PASTA/.htaccess", "Require all denied\n");
  $alvo = alvo_bloqueio($ip);
  $chave = hash('sha256', $alvo);
  $arqBloqueio = "$PASTA/bloqueados/$chave.json";
  $liberado = false;
  if (is_file("$PASTA/liberados.txt")) {
    foreach (file("$PASTA/liberados.txt", FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) {
      $l = trim(preg_replace('/#.*$/', '', $l));
      if ($l !== '' && ip_na_faixa($ip, $l)) { $liberado = true; break; }
    }
  }

  // 0. link de liberação do dono do site (https://dgaimoveis.com/?liberar=CÓDIGO, o código está no relatório da Hostinger):
  //    libera este IP ou rede para sempre e apaga um bloqueio que exista
  if (!is_file("$PASTA/liberacao.txt")) @file_put_contents("$PASTA/liberacao.txt", bin2hex(random_bytes(12)));
  parse_str((string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_QUERY), $q);
  $codigo = trim((string) @file_get_contents("$PASTA/liberacao.txt"));
  if (isset($q['liberar']) && $codigo !== '' && hash_equals($codigo, (string) $q['liberar'])) {
    if (!$liberado) @file_put_contents("$PASTA/liberados.txt", "$alvo  # liberado pelo link em " . date('d/m/Y H:i') . "\n", FILE_APPEND | LOCK_EX);
    @unlink($arqBloqueio);
    $liberado = true;
    registra($PASTA, 'registro.csv', [date('Y-m-d H:i:s', (int) $agora), $alvo, 'liberado pelo link do dono', '', $id, substr($ua, 0, 200), $chave . '.json']);
  }

  // 1. IP já marcado: vai para o Google até o prazo acabar
  if (!$liberado && is_file($arqBloqueio)) {
    $b = json_decode((string) @file_get_contents($arqBloqueio), true) ?: [];
    if (($b['ate'] ?? 0) > $agora) $decisao = MODO === 'bloquear' ? 'redirecionado' : 'redirecionaria';
    else @unlink($arqBloqueio);
  }

  // 2. programa de robô que se identifica (curl, python, HeadlessChrome...): google.com; vindo de datacenter, para sempre
  if ($decisao === 'exibir' && !$plataforma && !$liberado && preg_match(AUTOMACAO, $ua) && ip_publico($ip) && plataforma_verificada($ip) === '') {
    $dc = ip_de_datacenter($ip);
    if (MODO === 'bloquear') {
      if ($dc !== '') {
        @file_put_contents($arqBloqueio, json_encode(['ip' => $alvo, 'desde' => date('c', (int) $agora), 'ate' => BLOQUEIO_PERMANENTE, 'permanente' => "programa de robô em datacenter ($dc)", 'navegadores' => [$id]], JSON_UNESCAPED_UNICODE), LOCK_EX);
        @touch("$PASTA/historico/$chave");
        registra($PASTA, 'registro.csv', [date('Y-m-d H:i:s', (int) $agora), $alvo, 'bloqueado', "para sempre: programa de robô em datacenter ($dc)", $id, substr($ua, 0, 200), $chave . '.json']);
        $decisao = 'bloqueado';
      } else $decisao = 'redirecionado';
    } else $decisao = 'bloquearia';
  }

  // 3. conta os navegadores diferentes deste IP nos últimos 10 segundos
  if ($decisao === 'exibir' && !$plataforma && !$prefetch && !$liberado && $arquivo !== '') {
    $f = @fopen("$PASTA/recentes/" . hash('sha256', $ip) . '.json', 'c+');
    if ($f && flock($f, LOCK_EX)) {
      $lista = json_decode((string) stream_get_contents($f), true) ?: [];
      $lista = array_values(array_filter($lista, function ($x) use ($agora) { return $agora - $x[0] <= JANELA; }));
      $lista[] = [$agora, $id, substr($ua, 0, 200)];
      $ids = array_values(array_unique(array_column($lista, 1)));
      if (count($ids) >= NAVEGADORES) {
        $motivo = '';
        if (!ip_publico($ip)) $motivo = 'ip interno';
        elseif (($host = plataforma_verificada($ip)) !== '') $motivo = "plataforma verificada ($host)";
        else {
          // disjuntor: muitos bloqueios novos em 1 hora indicam erro de leitura do IP, não ataque
          $novos = 0;
          foreach (glob("$PASTA/bloqueados/*.json") ?: [] as $x) if (filemtime($x) > $agora - 3600) $novos++;
          if ($novos >= DISJUNTOR) $motivo = 'disjuntor (muitos bloqueios em 1 hora)';
        }
        $ate = $agora + BLOQUEIO; $permanente = '';
        if ($motivo === '') {
          // para sempre: servidor de datacenter ou IP que já foi bloqueado antes (reincidente)
          if (($dc = ip_de_datacenter($ip)) !== '') $permanente = "datacenter ($dc)";
          elseif (is_file("$PASTA/historico/$chave") && filemtime("$PASTA/historico/$chave") > $agora - HISTORICO) $permanente = 'reincidente';
          if ($permanente !== '') $ate = BLOQUEIO_PERMANENTE;
          if (MODO === 'bloquear') {
            @file_put_contents($arqBloqueio, json_encode(['ip' => $alvo, 'desde' => date('c', (int) $agora), 'ate' => $ate, 'permanente' => $permanente, 'navegadores' => $ids], JSON_UNESCAPED_UNICODE), LOCK_EX);
            @touch("$PASTA/historico/$chave");
            $decisao = 'bloqueado';
          } else $decisao = 'bloquearia';
        } else $decisao = "nao bloqueado: $motivo";
        $uas = array_values(array_unique(array_column($lista, 2)));
        registra($PASTA, 'registro.csv', [date('Y-m-d H:i:s', (int) $agora), $alvo, $decisao, MODO === 'bloquear' && $decisao === 'bloqueado' ? ($permanente !== '' ? "para sempre: $permanente" : date('Y-m-d H:i', (int) $ate)) : '', implode(' + ', $ids), implode(' || ', $uas), $chave . '.json']);
        $lista = [];
      }
      ftruncate($f, 0); rewind($f); fwrite($f, json_encode($lista)); fflush($f); flock($f, LOCK_UN);
    }
    if ($f) fclose($f);
  }

  // registro de acessos (7 dias), para conferir o funcionamento e o IP real atrás da CDN
  registra($PASTA, 'acessos-' . date('Y-m-d') . '.csv', [date('H:i:s'), $ip, $_SERVER['REMOTE_ADDR'] ?? '', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '', $_SERVER['HTTP_X_REAL_IP'] ?? '',
    $_SERVER['HTTP_CF_CONNECTING_IP'] ?? ($_SERVER['HTTP_TRUE_CLIENT_IP'] ?? ''), $plataforma ? 'plataforma' : ($prefetch ? 'prefetch' : $id), '/' . $p, $decisao, substr($ua, 0, 160)]);

  // limpeza de vez em quando
  if (mt_rand(1, 200) === 1) {
    foreach (glob("$PASTA/recentes/*.json") ?: [] as $x) if (filemtime($x) < $agora - 120) @unlink($x);
    foreach (glob("$PASTA/acessos-*.csv") ?: [] as $x) if (filemtime($x) < $agora - BLOQUEIO) @unlink($x);
    foreach (glob("$PASTA/bloqueados/*.json") ?: [] as $x) { $b = json_decode((string) @file_get_contents($x), true) ?: []; if (($b['ate'] ?? 0) < $agora) @unlink($x); }
    foreach (glob("$PASTA/historico/*") ?: [] as $x) if (filemtime($x) < $agora - HISTORICO) @unlink($x);
  }
}

if ($decisao === 'redirecionado' || $decisao === 'bloqueado') {
  header('Cache-Control: no-store, private');
  header('Location: ' . DESTINO, true, 302);
  exit;
}

/* ---------- entrega da página ---------- */
header('Cache-Control: private, no-cache, max-age=0');
if ($arquivo === '') {
  http_response_code(404);
  $arquivo = __DIR__ . '/404.html';
}
header('Content-Type: text/html; charset=UTF-8');
$mtime = (int) @filemtime($arquivo);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
if (http_response_code() === 200 && isset($_SERVER['HTTP_IF_MODIFIED_SINCE']) && strtotime((string) $_SERVER['HTTP_IF_MODIFIED_SINCE']) >= $mtime) {
  http_response_code(304);
  exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') readfile($arquivo);
