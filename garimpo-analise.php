<?php
/*
 * DGA Imóveis — garimpo de anúncios (OLX primeiro): regras da análise "flag verde / flag vermelha".
 * Só funções, sem acesso à rede. Usado por garimpo.php. Bloqueado no .htaccess.
 *
 * Dados guardados por anúncio: o necessário para avaliar o imóvel (preço, área, cômodos, bairro, data,
 * fotos). Nada do anunciante: nem nome, nem telefone, nem a descrição (que pode ter telefone).
 */
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) { http_response_code(404); exit; }

function gar_num($v) {
    if (is_int($v) || is_float($v)) return $v + 0;
    $s = preg_replace('/[^\d,.]/', '', (string) $v);
    if ($s === '') return 0;
    if (preg_match('/,\d{1,2}$/', $s)) $s = str_replace(['.', ','], ['', '.'], $s); // 1.234,56
    else $s = str_replace([',', '.'], '', $s);                                       // 450.000 ou 450,000
    return (float) $s;
}
function gar_txt($v, $max = 120) { return mb_substr(trim(preg_replace('/\s+/u', ' ', strip_tags((string) $v))), 0, $max); }
function gar_cat($c, $titulo = '') {
    $t = mb_strtolower($c . ' ' . $titulo);
    if (strpos($t, 'cobertura') !== false) return 'cobertura';
    if (preg_match('/apartament|apto|flat|kitnet|studio/u', $t)) return 'apartamento';
    if (preg_match('/casa|sobrado/u', $t)) return 'casa';
    if (preg_match('/lote|terreno|área/u', $t)) return 'lote';
    if (preg_match('/sala|loja|comercial|galp|prédio/u', $t)) return 'comercial';
    return 'outro';
}

// limpa um anúncio vindo do navegador: só campos esperados, nos formatos esperados
function gar_normalizar($a) {
    $url = (string) ($a['url'] ?? '');
    if (!preg_match('#^https://([a-z0-9-]+\.)*olx\.com\.br/[^\s"<>]+$#i', $url)) return null;
    $id = preg_replace('/\D/', '', (string) ($a['id'] ?? ''));
    if ($id === '' && preg_match('/-(\d{6,})(?:[?#]|$)/', $url, $m)) $id = $m[1];
    if ($id === '') return null;
    $dims = [];
    foreach (array_slice((array) ($a['fotosDim'] ?? []), 0, 4) as $d) if (is_array($d) && count($d) === 2) $dims[] = [max(0, (int) $d[0]), max(0, (int) $d[1])];
    $ids = [];
    foreach (array_slice((array) ($a['fotosIds'] ?? []), 0, 40) as $f) { $f = preg_replace('/[^A-Za-z0-9_-]/', '', (string) $f); if ($f !== '') $ids[] = substr($f, 0, 40); }
    $titulo = gar_txt($a['titulo'] ?? '');
    $capa = strtolower((string) ($a['capa'] ?? ''));
    $cep = preg_replace('/\D/', '', (string) ($a['cep'] ?? ''));
    $data = (int) ($a['data'] ?? 0);
    if ($data > 20000000000) $data = intdiv($data, 1000); // milissegundos
    return [
        'id' => $id, 'url' => $url, 'titulo' => $titulo,
        'categoria' => gar_cat((string) ($a['categoria'] ?? ''), $titulo),
        'preco' => (int) gar_num($a['preco'] ?? 0),
        'area' => round((float) gar_num($a['area'] ?? 0), 1),
        'quartos' => (int) gar_num($a['quartos'] ?? 0), 'banheiros' => (int) gar_num($a['banheiros'] ?? 0), 'vagas' => (int) gar_num($a['vagas'] ?? 0),
        'condominio' => (int) gar_num($a['condominio'] ?? 0), 'iptu' => (int) gar_num($a['iptu'] ?? 0),
        'bairro' => gar_txt($a['bairro'] ?? '', 60), 'cidade' => gar_txt($a['cidade'] ?? '', 60), 'uf' => strtoupper(gar_txt($a['uf'] ?? '', 2)),
        'cep' => strlen($cep) === 8 ? substr($cep, 0, 5) . '-' . substr($cep, 5) : '',
        'data' => $data > 946684800 && $data < time() + 86400 ? $data : 0,
        'fotos' => max(count($ids), (int) ($a['fotos'] ?? 0)),
        'fotosIds' => $ids, 'fotosDim' => $dims,
        'fotosIncertas' => !empty($a['fotosIncertas']) && empty($a['fotos']),
        'capa' => preg_match('/^[0-9a-f]{16}$/', $capa) ? $capa : '',
        'precoAnterior' => (int) gar_num($a['precoAnterior'] ?? 0),
        'profissional' => !empty($a['profissional']),
    ];
}

function gar_mediana($xs) {
    sort($xs); $n = count($xs);
    if (!$n) return 0;
    return $n % 2 ? $xs[intdiv($n, 2)] : ($xs[$n / 2 - 1] + $xs[$n / 2]) / 2;
}
function gar_pct($r) { return (int) round(abs($r - 1) * 100); }
// diferença entre as "impressões digitais" (64 bits) de duas fotos de capa: 0 = iguais
function gar_dist_capa($x, $y) {
    static $bits = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
    $d = 0;
    for ($i = 0; $i < 16; $i++) $d += $bits[hexdec($x[$i]) ^ hexdec($y[$i])];
    return $d;
}
// foto lisa (toda branca, logotipo) não serve para comparar
function gar_capa_util($h) {
    if (strlen($h) !== 16) return false;
    $uns = 0; for ($i = 0; $i < 16; $i++) $uns += substr_count(str_pad(decbin(hexdec($h[$i])), 4, '0', STR_PAD_LEFT), '1');
    return $uns >= 8 && $uns <= 56;
}
/*
 * Anúncios repetidos: mesmo imóvel em anúncios diferentes (2+ fotos com o mesmo arquivo ou foto de capa
 * praticamente igual). O mais antigo continua na análise com um alerta; os mais novos ficam vermelhos.
 * Devolve [id => ['original' => id do mais antigo, 'total' => quantos anúncios no grupo]].
 */
function gar_repetidos(array $ads) {
    $n = count($ads); $pai = range(0, max(0, $n - 1));
    $raiz = function ($i) use (&$pai) { while ($pai[$i] !== $i) { $pai[$i] = $pai[$pai[$i]]; $i = $pai[$i]; } return $i; };
    $juntar = function ($i, $j) use (&$pai, $raiz) { $a = $raiz($i); $b = $raiz($j); if ($a !== $b) $pai[$b] = $a; };
    $porFoto = [];
    foreach ($ads as $i => $a) foreach (array_unique($a['fotosIds']) as $f) $porFoto[$f][] = $i;
    $pares = [];
    foreach ($porFoto as $lista) if (count($lista) > 1) foreach ($lista as $x) foreach ($lista as $y) if ($x < $y) $pares["$x|$y"] = ($pares["$x|$y"] ?? 0) + 1;
    foreach ($pares as $k => $q) if ($q >= 2) { [$x, $y] = explode('|', $k); $juntar((int) $x, (int) $y); }
    for ($i = 0; $i < $n; $i++) {
        if (!gar_capa_util($ads[$i]['capa'] ?? '')) continue;
        for ($j = $i + 1; $j < $n; $j++) if (gar_capa_util($ads[$j]['capa'] ?? '') && gar_dist_capa($ads[$i]['capa'], $ads[$j]['capa']) <= 6) $juntar($i, $j);
    }
    $grupos = [];
    for ($i = 0; $i < $n; $i++) $grupos[$raiz($i)][] = $i;
    $res = [];
    foreach ($grupos as $g) {
        if (count($g) < 2) continue;
        usort($g, function ($x, $y) use ($ads) { return [$ads[$x]['data'] ?: PHP_INT_MAX, (int) $ads[$x]['id']] <=> [$ads[$y]['data'] ?: PHP_INT_MAX, (int) $ads[$y]['id']]; });
        foreach ($g as $i) $res[$ads[$i]['id']] = ['original' => $ads[$g[0]]['id'], 'tituloOriginal' => $ads[$g[0]]['titulo'], 'total' => count($g)];
    }
    return $res;
}

/*
 * Flag verde = vale a equipe da DGA entrar em contato agora. Vermelha = não vale (com o motivo).
 * Critérios: preço/m² comparado ao do mesmo bairro e tipo, tempo de anúncio, fotos (quantidade,
 * resolução, repetição) e coerência das informações.
 */
function gar_analisar(array $ads, $agora = null) {
    $agora = $agora ?: time();
    // preço por m² de referência: mesmo tipo e bairro (4+ anúncios) ou, se não houver, mesmo tipo na análise toda
    $porGrupo = []; $porTipo = [];
    foreach ($ads as $a) {
        if ($a['preco'] > 0 && $a['area'] >= 15) { // anúncios de imobiliária também entram: mostram o preço do mercado
            $pm = $a['preco'] / $a['area'];
            $porGrupo[$a['categoria'] . '|' . mb_strtolower($a['bairro'])][] = $pm;
            $porTipo[$a['categoria']][] = $pm;
        }
    }
    $ads = array_values($ads);
    $repetidos = gar_repetidos($ads);

    foreach ($ads as &$a) {
        $ver = []; $mais = []; $menos = []; $nota = 50;
        $dias = $a['data'] ? (int) floor(($agora - $a['data']) / 86400) : null;
        $a['dias'] = $dias;
        $a['precoM2'] = $a['preco'] > 0 && $a['area'] >= 15 ? (int) round($a['preco'] / $a['area']) : 0;
        $ref = 0; $refTxt = '';
        $g = $a['categoria'] . '|' . mb_strtolower($a['bairro']);
        if (count($porGrupo[$g] ?? []) >= 4) { $ref = gar_mediana($porGrupo[$g]); $refTxt = 'do bairro'; }
        elseif (count($porTipo[$a['categoria']] ?? []) >= 4) { $ref = gar_mediana($porTipo[$a['categoria']]); $refTxt = 'da busca'; }
        $rel = $a['precoM2'] && $ref ? $a['precoM2'] / $ref : 0;
        $a['refM2'] = (int) round($ref); $a['rel'] = round($rel, 2);

        // --- motivos que deixam vermelho na hora ---
        if ($a['profissional']) $ver[] = 'anúncio de imobiliária ou corretor';
        if (!$a['preco']) $ver[] = 'sem preço';
        if ($a['categoria'] === 'comercial') $ver[] = 'imóvel comercial (fora do foco)';
        if (!$a['fotos'] && empty($a['fotosIncertas'])) $ver[] = 'sem fotos';
        if ($a['preco'] && !$a['area'] && $a['categoria'] !== 'comercial') $ver[] = 'sem área informada: não dá para avaliar se o preço está certo';
        if ($dias !== null && $dias < 21) $ver[] = ($dias === 0 ? 'anunciado hoje' : "anunciado há $dias dia" . ($dias === 1 ? '' : 's')) . ': o dono ainda está tentando sozinho (rever em ' . (45 - $dias) . ' dias)';
        if ($rel && $rel < 0.6) $ver[] = 'preço/m² ' . gar_pct($rel) . "% abaixo da média $refTxt: possível golpe ou erro";
        if ($rel && $rel > 1.4) $ver[] = 'preço/m² ' . gar_pct($rel) . "% acima da média $refTxt: muito difícil vender";
        if ($a['quartos'] >= 1 && $a['area'] > 0 && $a['area'] / $a['quartos'] < 10) $ver[] = 'área incompatível com o número de quartos';
        $dup = $repetidos[$a['id']] ?? null;
        if ($dup && $dup['original'] !== $a['id']) $ver[] = 'anúncio repetido: o mesmo imóvel (mesmas fotos) já está no anúncio mais antigo "' . mb_substr($dup['tituloOriginal'], 0, 60) . '"';

        // --- pontuação (só pesa se não houver motivo vermelho) ---
        if ($dias === null) { $menos[] = 'sem data do anúncio'; }
        elseif ($dias >= 45 && $dias <= 180) { $nota += 25; $mais[] = "anúncio maduro ($dias dias): dono mais aberto a ajuda"; }
        elseif ($dias >= 21 && $dias < 45) { $nota += 10; $mais[] = "anunciado há $dias dias"; }
        elseif ($dias > 180 && $dias <= 365) { $nota += 10; $mais[] = "anúncio antigo ($dias dias): dono pode estar cansado"; }
        elseif ($dias > 365) { $nota -= 10; $menos[] = "anúncio muito antigo ($dias dias): pode estar parado ou vendido"; }
        if (!$a['area']) { /* já está nos motivos vermelhos */ }
        elseif (!$rel) { $menos[] = 'poucos anúncios parecidos para comparar o preço'; }
        elseif ($rel >= 0.85 && $rel <= 1.15) { $nota += 20; $mais[] = 'preço na média ' . $refTxt . ' (R$ ' . number_format($a['precoM2'], 0, ',', '.') . '/m²)'; }
        elseif ($rel > 1.15) { $nota += 10; $mais[] = 'preço ' . gar_pct($rel) . "% acima da média $refTxt: espaço para a avaliação da DGA"; }
        elseif ($rel >= 0.6) { $nota += 5; $mais[] = 'preço ' . gar_pct($rel) . "% abaixo da média $refTxt: venda rápida, confirmar os dados"; }
        if (!empty($a['fotosIncertas'])) { $menos[] = 'quantidade de fotos não aparece na busca: conferir no anúncio'; }
        elseif ($a['fotos'] >= 10) { $nota += 10; $mais[] = $a['fotos'] . ' fotos'; }
        elseif ($a['fotos'] >= 5) { $nota += 5; $mais[] = $a['fotos'] . ' fotos'; }
        elseif ($a['fotos'] >= 1) { $nota -= 5; $menos[] = 'só ' . $a['fotos'] . ' foto' . ($a['fotos'] > 1 ? 's' : '') . ': oportunidade de fotos profissionais'; }
        if (($a['precoAnterior'] ?? 0) > $a['preco'] && $a['preco'] > 0) { $nota += 5; $mais[] = 'baixou o preço (de R$ ' . number_format($a['precoAnterior'], 0, ',', '.') . '): dono quer vender'; }
        if ($dup && $dup['original'] === $a['id']) $menos[] = 'o mesmo imóvel aparece em mais ' . ($dup['total'] - 1) . ' anúncio' . ($dup['total'] > 2 ? 's' : '') . ' desta análise: confira se é o mesmo dono';
        if ($a['fotosDim']) {
            $menor = min(array_map(function ($d) { return min($d); }, $a['fotosDim']));
            if ($menor > 0 && $menor < 500) { $nota -= 5; $menos[] = "fotos de baixa resolução ({$menor}px)"; }
            elseif ($menor >= 900) { $nota += 5; $mais[] = 'fotos em boa resolução'; }
        }
        $comp = ($a['quartos'] ? 1 : 0) + ($a['banheiros'] ? 1 : 0) + ($a['vagas'] || $a['categoria'] === 'lote' ? 1 : 0) + ($a['condominio'] || $a['iptu'] ? 1 : 0);
        $nota += $comp * 1.5;
        if ($comp <= 1) $menos[] = 'poucas informações do imóvel';

        $a['nota'] = (int) max(0, min(100, round($nota)));
        if ($ver) { $a['flag'] = 'vermelha'; $a['motivos'] = $ver; }
        elseif ($a['nota'] < 60) { $a['flag'] = 'vermelha'; $a['motivos'] = array_merge(["pontuação baixa ({$a['nota']} de 100)"], $menos); }
        else { $a['flag'] = 'verde'; $a['motivos'] = $mais; }
        $a['alertas'] = $ver ? [] : $menos;
    }
    unset($a);
    usort($ads, function ($x, $y) { return [$x['flag'] === 'verde' ? 0 : 1, -$x['nota']] <=> [$y['flag'] === 'verde' ? 0 : 1, -$y['nota']]; });
    return $ads;
}

// distância em linha reta (km)
function gar_km($a, $b) {
    $r = 6371; $dLat = deg2rad($b[0] - $a[0]); $dLon = deg2rad($b[1] - $a[1]);
    $h = sin($dLat / 2) ** 2 + cos(deg2rad($a[0])) * cos(deg2rad($b[0])) * sin($dLon / 2) ** 2;
    return 2 * $r * asin(min(1, sqrt($h)));
}
// ordena as paradas pela mais próxima da anterior, a partir do ponto de saída
function gar_ordenar_rota($inicio, array $paradas) {
    $ordem = []; $atual = $inicio; $resto = $paradas; $total = 0;
    while ($resto) {
        $mk = null; $md = INF;
        foreach ($resto as $k => $p) { $d = gar_km($atual, $p['ll']); if ($d < $md) { $md = $d; $mk = $k; } }
        $p = $resto[$mk]; unset($resto[$mk]);
        $p['km'] = round($md, 1); $total += $md; $ordem[] = $p; $atual = $p['ll'];
    }
    return [$ordem, round($total, 1)];
}
// links do Google Maps com até 9 paradas intermediárias cada (limite do Google Maps no celular)
function gar_links_maps($origemTxt, array $ordem, $modo = 'driving') {
    $links = []; $de = $origemTxt;
    foreach (array_chunk($ordem, 10) as $trecho) {
        $dest = array_pop($trecho);
        $q = ['api' => 1, 'origin' => $de, 'destination' => $dest['ll'][0] . ',' . $dest['ll'][1], 'travelmode' => $modo];
        if ($trecho) $q['waypoints'] = implode('|', array_map(function ($p) { return $p['ll'][0] . ',' . $p['ll'][1]; }, $trecho));
        $links[] = 'https://www.google.com/maps/dir/?' . http_build_query($q, '', '&', PHP_QUERY_RFC3986);
        $de = $dest['ll'][0] . ',' . $dest['ll'][1];
    }
    return $links;
}
