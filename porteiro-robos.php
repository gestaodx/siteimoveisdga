<?php
/*
 * DGA Imóveis — porteiro: listas usadas para o bloqueio PERMANENTE (pedido do cliente em 29/11/2026:
 * "Se você identificar este padrão, semelhante a este IP ou outros robôs, você está autorizado a bloqueio permanente
 * e levar sempre ao google.com" e, em seguida: "O bloqueio deverá ser para este padrão de pesquisa como o porteiro
 * (robô) fez às 20h24. Não bloqueie clientes"). Só servidor de datacenter; nunca internet de casa ou celular.
 * Incluído pelo porteiro.php e pelo seguranca-relatorio.php. Não abre pela internet.
 */
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) { http_response_code(404); exit; }

const BLOQUEIO_PERMANENTE = 9999999999;  // "até" de um bloqueio para sempre

// servidores alugados em datacenter (pelo nome reverso do IP): gente de verdade não navega daqui
const DATACENTERS = '#(your-server\.de$|hetzner\.(com|de|cloud)$|amazonaws\.com$|linodeusercontent\.com$|members\.linode\.com$|digitalocean|vultrusercontent\.com$|vultr\.com$|choopa\.net$'
  . '|\.ovh\.(net|com|ca|us)$|(^|\.)ip-\d+-\d+-\d+\.(eu|net|us)$|contaboserver\.net$|contabo\.(com|net|de)$|scw\.cloud$|poneytelecom\.eu$|online\.net$|cloudapp\.(net|azure\.com)$|oraclecloud\.com$|oraclevcn\.com$'
  . '|aliyun|alibabacloud|tencent|leaseweb\.|m247\.com$|datapacket\.com$|cdn77\.|colocrossing\.com$|hostwinds\.com$|racknerd|servers\.com$|kimsufi\.com$|buyvm\.net$|frantech\.ca$|psychz\.net$|dedipath|clouvider|zenlayer'
  . '|gcorelabs|gcore\.lu$|worldstream\.nl$|serverhub|quadranet|nocix\.net$|hivelocity\.net$|incero\.com$)#i';

// programas de robô que se identificam (não são navegadores de pessoas)
const AUTOMACAO = '#HeadlessChrome|PhantomJS|python-requests|python-urllib|aiohttp|httpx/|Scrapy|curl/|Wget/|Go-http-client|axios/|node-fetch|undici|Apache-HttpClient|libwww-perl|Selenium|puppeteer|playwright|colly/|HTTrack|zgrab|masscan|Nuclei|sqlmap|Nikto|WPScan#i';

// nome reverso do IP quando é de datacenter (vazio quando não é)
function ip_de_datacenter(string $ip): string {
  static $cache = [];
  if (isset($cache[$ip])) return $cache[$ip];
  $h = @gethostbyaddr($ip);
  return $cache[$ip] = ($h && $h !== $ip && preg_match(DATACENTERS, $h)) ? $h : '';
}
