<?php
/*
 * DGA Imóveis — "Autorização de cadastro no site" (formulário com assinatura digital).
 * Parte comum às duas páginas privadas:
 *   /autorizacao.php?c=CÓDIGO   formulário que o proprietário preenche e assina (só abre com link gerado no painel)
 *   /autorizacao-painel.php     painel do administrador, protegido pelo código de acesso
 *
 * Nada disso aparece no site: sem link no menu, sem sitemap e com "noindex" (fora do Google).
 * Os dados ficam em /home/<conta>/domains/<domínio>/autorizacoes-dga/, FORA da pasta publicada:
 * não podem ser baixados pela internet e as publicações do site não apagam.
 *   links.json            um item por link gerado (para quem, quando, situação)
 *   <código>.json         a autorização assinada (dados, assinatura, data, hora, IP e navegador)
 *   tentativas.json       erros de código no painel, para bloquear quem tenta adivinhar
 * Este arquivo não abre pelo navegador (bloqueado no .htaccess).
 */
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) { http_response_code(404); exit; }
date_default_timezone_set('America/Sao_Paulo');

// código de acesso do painel: só o resumo (bcrypt) fica aqui; o código em si não está gravado em lugar nenhum
const AUT_HASH_PAINEL = '$2y$10$t3qy2Z5JXwtgfoMmw/PCneCcHucLr8A4sA6HaKvqkeErBuApmIEHa';
const AUT_SITE = 'https://dgaimoveis.com';
const AUT_CRECI = 'CRECI MG – 19.116';

function aut_dir() {
    $d = dirname(__DIR__) . '/autorizacoes-dga';
    if (!is_dir($d)) { @mkdir($d, 0750, true); @file_put_contents("$d/.htaccess", "Require all denied\n"); }
    return $d;
}
function aut_ler($arq, $padrao) {
    $f = aut_dir() . "/$arq";
    if (!is_file($f)) return $padrao;
    $j = json_decode((string) file_get_contents($f), true);
    return is_array($j) ? $j : $padrao;
}
function aut_gravar($arq, $dados) {
    $f = aut_dir() . "/$arq";
    $tmp = "$f.tmp" . bin2hex(random_bytes(3));
    file_put_contents($tmp, json_encode($dados, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
    @chmod($tmp, 0640);
    rename($tmp, $f);
}
// altera links.json com trava, para dois acessos ao mesmo tempo não se atropelarem
function aut_links_alterar(callable $fn) {
    $trava = fopen(aut_dir() . '/links.lock', 'c');
    flock($trava, LOCK_EX);
    $links = aut_ler('links.json', []);
    $res = $fn($links);
    aut_gravar('links.json', $links);
    flock($trava, LOCK_UN); fclose($trava);
    return $res;
}
function aut_codigo_valido($c) { return is_string($c) && preg_match('/^[a-f0-9]{24}$/', $c); }
function e($s) { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function aut_data($ts) { return $ts ? date('d/m/Y \à\s H:i', (int) $ts) : ''; }
function aut_ip() { return (string) ($_SERVER['REMOTE_ADDR'] ?? ''); }

function aut_cabecalhos() {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store, private');
    header('X-Robots-Tag: noindex, nofollow, noarchive');
    header('Referrer-Policy: no-referrer');
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
}

// campos do formulário em papel (sem "cartório" e "onerado", tirados a pedido do cliente em 22/11/2026)
const AUT_CAMPOS = [
    'Proprietário' => [
        'prop_nome'       => ['Nome', true, 'name'],
        'prop_endereco'   => ['Endereço', false, 'street-address'],
        'tel_residencial' => ['Telefone residencial', false, 'tel'],
        'tel_comercial'   => ['Telefone comercial', false, 'tel'],
        'tel_celular'     => ['Celular', true, 'tel'],
        'conjuge'         => ['Cônjuge', false, 'off'],
    ],
    'Imóvel' => [
        'im_tipo'      => ['Tipo', true, 'off'],
        'im_endereco'  => ['Endereço', true, 'off'],
        'im_bairro'    => ['Bairro', true, 'off'],
        'im_cidade'    => ['Cidade', true, 'off'],
        'im_preco'     => ['Preço', true, 'off'],
        'im_condicoes' => ['Condições de pagamento', false, 'off'],
    ],
];
const AUT_DECLARACAO = 'Autorizo a DGA Imóveis (CRECI MG – 19.116) a cadastrar e divulgar no site dgaimoveis.com o imóvel descrito acima, com as informações deste formulário.';
const AUT_LGPD = 'Concordo que a DGA Imóveis use estes dados apenas para o cadastro e para falar comigo sobre este imóvel, conforme a Lei Geral de Proteção de Dados (LGPD).';

// estilo das duas páginas: identidade da DGA (cobalto, marinho, ipê, cal) com a fonte Archivo do site
function aut_head($titulo) {
    $t = e($titulo);
    return <<<HTML
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>$t</title>
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Caveat:wght@500&display=swap">
<style>
:root { --cobalto:#1F3D8F; --cobalto-700:#18306F; --marinho:#0F1D45; --cobalto-100:#DDE4F4; --cobalto-50:#EEF2FA; --ipe:#F2C230; --ipe-50:#FDF6DA;
  --cal:#FBFBF9; --pedra:#F1F3EF; --pedra-300:#C7CCC3; --tinta:#141C33; --texto:#2A3246; --suave:#5B6377; --erro:#B3261E; --ok:#11793D; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--pedra); color: var(--texto); font: 400 1.0625rem/1.55 Archivo, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.folha { max-width: 760px; margin: 0 auto; padding: 20px 16px 48px; }
.timbre { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 4px 2px 18px; border-bottom: 3px solid var(--marinho); }
.timbre img { display: block; width: min(250px, 62vw); height: auto; }
.timbre small { display: block; margin-top: 6px; font-weight: 600; font-size: .8125rem; letter-spacing: .02em; color: var(--marinho); }
.timbre .faixa { width: 46px; height: 10px; background: var(--ipe); border-radius: 2px; margin-bottom: 6px; flex: none; }
h1 { margin: 26px 0 6px; font-weight: 750; font-stretch: 88%; font-size: clamp(1.45rem, 4.6vw, 1.95rem); line-height: 1.15; color: var(--marinho); letter-spacing: -.01em; }
.intro { margin: 0 0 22px; color: var(--suave); max-width: 60ch; }
.caixa { background: #fff; border: 1.5px solid var(--marinho); border-radius: 10px; padding: 18px 16px 6px; margin: 0 0 22px; }
.caixa > h2 { margin: 0 0 12px; font-weight: 750; font-stretch: 92%; font-size: 1.0625rem; color: var(--marinho); }
fieldset.caixa { min-width: 0; padding-top: 10px; }
.caixa > legend { padding: 0 8px; margin-left: -6px; font-weight: 750; font-stretch: 92%; font-size: 1.0625rem; color: var(--marinho); }
.grade { display: grid; grid-template-columns: repeat(6, 1fr); gap: 0 14px; }
.campo { grid-column: span 6; margin: 0 0 14px; }
@media (min-width: 620px) { .c3 { grid-column: span 3; } .c2 { grid-column: span 2; } .c4 { grid-column: span 4; } }
label, .rotulo { display: block; font-weight: 600; font-size: .875rem; color: var(--tinta); margin: 0 0 5px; }
label .opc { font-weight: 400; color: var(--suave); }
input[type=text], input[type=tel], input[type=password] { width: 100%; font: inherit; font-size: 1rem; color: var(--tinta); background: var(--cal); border: 0; border-bottom: 1.5px solid var(--tinta); border-radius: 6px 6px 0 0; padding: 10px 10px 8px; min-height: 46px; }
input:focus-visible, button:focus-visible, a:focus-visible, canvas:focus-visible { outline: 3px solid var(--ipe); outline-offset: 2px; }
input[aria-invalid=true] { border-bottom-color: var(--erro); background: #FDF1F0; }
.erro-campo { color: var(--erro); font-size: .8125rem; margin-top: 4px; }
.modos { display: flex; gap: 6px; margin: 0 0 10px; }
.modos button { flex: 1; font: inherit; font-size: .9375rem; font-weight: 600; padding: 10px; border-radius: 8px; border: 1.5px solid var(--cobalto); background: #fff; color: var(--cobalto); cursor: pointer; }
.modos button[aria-pressed=true] { background: var(--cobalto); color: #fff; }
.assin { position: relative; border: 1.5px dashed var(--suave); border-radius: 8px; background: #fff; }
.assin canvas { display: block; width: 100%; height: 190px; touch-action: none; cursor: crosshair; border-radius: 8px; }
.assin .linha { position: absolute; left: 18px; right: 18px; bottom: 42px; border-top: 1px solid var(--pedra-300); pointer-events: none; }
.assin .dica { position: absolute; left: 18px; bottom: 14px; font-size: .8125rem; color: var(--suave); pointer-events: none; }
.assin-acoes { display: flex; justify-content: flex-end; margin: 6px 0 14px; }
.btn-sec { font: inherit; font-size: .875rem; font-weight: 600; color: var(--cobalto); background: none; border: 0; padding: 6px 4px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.nome-assinado { font-family: Caveat, cursive; font-size: 2.4rem; color: var(--marinho); min-height: 64px; padding: 4px 10px; border-bottom: 1px solid var(--pedra-300); margin: 8px 0 14px; }
.decl { display: flex; gap: 10px; align-items: flex-start; margin: 0 0 14px; font-size: .9375rem; }
.decl input { width: 22px; height: 22px; margin: 2px 0 0; flex: none; accent-color: var(--cobalto); }
.enviar { width: 100%; font: inherit; font-weight: 700; font-size: 1.0625rem; color: var(--marinho); background: var(--ipe); border: 0; border-radius: 10px; padding: 15px 18px; cursor: pointer; }
.enviar:hover { background: #E8B71F; }
.enviar[disabled] { opacity: .6; cursor: progress; }
.nota { font-size: .8125rem; color: var(--suave); margin: 12px 0 0; }
.aviso { background: #fff; border-left: 5px solid var(--cobalto); border-radius: 8px; padding: 18px 18px; margin: 26px 0; }
.aviso.ok { border-left-color: var(--ok); }
.aviso.erro { border-left-color: var(--erro); }
.aviso h2 { margin: 0 0 6px; font-size: 1.125rem; color: var(--marinho); }
.aviso p { margin: 0; }
.rodape { margin-top: 28px; font-size: .8125rem; color: var(--suave); text-align: center; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
</style>
</head>
<body>
HTML;
}
function aut_timbre() {
    return '<header class="timbre"><div><img src="/assets/img/logo-dga.svg" alt="DGA Imóveis" width="250" height="29"><small>' . e(AUT_CRECI) . '</small></div><span class="faixa" aria-hidden="true"></span></header>';
}
