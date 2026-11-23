<?php
/*
 * Teste único (22-23/11/2026): o servidor da DGA consegue ler uma busca da OLX?
 * Roda pela linha de comando, incluído no relatório do agendador, UMA vez (marca em seguranca-dga/olx-teste.feito).
 * Mostra só a estrutura e dados do imóvel (preço, área, data, bairro, nº de fotos). Nenhum nome ou telefone.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$marca = dirname(__DIR__) . '/seguranca-dga/olx-teste.feito';
if (is_file($marca)) return;
@file_put_contents($marca, date('c'));
echo "\nTESTE OLX (uma vez)\n";
$urls = [
    'https://www.olx.com.br/imoveis/venda/estado-mg/belo-horizonte-e-regiao/belo-horizonte?f=p',
    'https://www.olx.com.br/imoveis/venda/apartamentos/estado-mg/belo-horizonte-e-regiao/belo-horizonte',
];
foreach ($urls as $u) {
    $ch = curl_init($u);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 30, CURLOPT_ENCODING => '',
        CURLOPT_HTTPHEADER => ['User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
            'Accept: text/html,application/xhtml+xml', 'Accept-Language: pt-BR,pt;q=0.9']]);
    $html = (string) curl_exec($ch);
    $cod = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    echo "URL: $u\nHTTP $cod | " . strlen($html) . " bytes" . ($err ? " | erro: $err" : '') . "\n";
    if (preg_match('#<title>(.*?)</title>#s', $html, $t)) echo 'título: ' . trim(mb_substr($t[1], 0, 90)) . "\n";
    if (!preg_match('#<script id="__NEXT_DATA__"[^>]*>(.*?)</script>#s', $html, $m)) { echo "sem __NEXT_DATA__ (" . (stripos($html, 'captcha') !== false || stripos($html, 'cloudflare') !== false ? 'bloqueio/captcha' : 'formato diferente') . ")\n"; continue; }
    $d = json_decode($m[1], true); $pp = $d['props']['pageProps'] ?? [];
    echo 'pageProps: ' . implode(',', array_slice(array_keys($pp), 0, 25)) . "\n";
    $ads = $pp['ads'] ?? ($pp['searchData']['ads'] ?? []);
    echo 'anúncios: ' . count($ads) . ' | total: ' . ($pp['totalOfAds'] ?? $pp['searchData']['totalOfAds'] ?? '?') . ' | páginas: ' . ($pp['pageCount'] ?? '?') . "\n";
    $ads = array_values(array_filter($ads, 'is_array'));
    if ($ads) {
        $k = array_keys($ads[0]); sort($k);
        echo 'campos: ' . implode(',', array_diff($k, ['user', 'phone', 'name', 'seller', 'sellerName'])) . "\n";
        foreach (array_slice($ads, 0, 4) as $a) {
            $props = [];
            foreach (($a['properties'] ?? []) as $p) if (in_array($p['name'] ?? '', ['size', 'rooms', 'bathrooms', 'garage_spaces', 'category', 're_complex_features', 'condominio', 'iptu'], true)) $props[] = ($p['name'] ?? '') . '=' . mb_substr((string) ($p['value'] ?? ''), 0, 30);
            echo '  - ' . mb_substr((string) ($a['subject'] ?? $a['title'] ?? ''), 0, 50) . ' | preço ' . ($a['price'] ?? $a['priceValue'] ?? '?') . ' | data ' . ($a['date'] ?? $a['listTime'] ?? '?')
                . ' | local ' . json_encode($a['locationDetails'] ?? $a['location'] ?? '', JSON_UNESCAPED_UNICODE)
                . ' | fotos ' . count($a['images'] ?? []) . ' | prof ' . json_encode($a['professionalAd'] ?? null) . ' | ' . implode(' ', $props) . ' | url ' . (isset($a['url']) ? 'sim' : 'não') . "\n";
        }
        if (!empty($ads[0]['images'][0])) echo '  exemplo de foto: ' . json_encode(array_keys((array) $ads[0]['images'][0])) . ' ' . mb_substr(json_encode($ads[0]['images'][0]), 0, 160) . "\n";
    }
}
