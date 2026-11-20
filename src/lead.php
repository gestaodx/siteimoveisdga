<?php
/*
 * DGA Imóveis — recebe os dados do pop-up de contato (antes do WhatsApp ou da agenda).
 *
 * 1º envio: os dados do formulário (grava a linha com "Só preencheu os dados").
 * 2º envio (acao=escolha): a opção que a pessoa tocou depois, WhatsApp ou agenda (atualiza "Próximo passo").
 *
 * Grava cada contato em /home/<conta>/domains/<domínio>/leads-dga/leads.csv, FORA da pasta
 * publicada (não pode ser baixado pela internet e as publicações não apagam). A planilha
 * abre no Excel (separador ";"), e o arquivo pode ser baixado pelo Gerenciador de Arquivos do hPanel.
 * Se houver e-mail em "emailLeads" (data/site.json), também manda um aviso por e-mail.
 *
 * O IP não é gravado; serve só para limitar envios repetidos (proteção contra robôs).
 */
date_default_timezone_set('America/Sao_Paulo');
header('Cache-Control: no-store');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); exit; }
if (!empty($_POST['empresa'])) { http_response_code(204); exit; } // campo invisível preenchido: robô

$dir = dirname(__DIR__) . '/leads-dga';
$arquivo = "$dir/leads.csv";
$CAB = ['Data e hora', 'Nome', 'WhatsApp', 'E-mail', 'Interesse', 'Imóvel', 'Página', 'Consentimento LGPD', 'Código', 'Próximo passo'];
$codigo = preg_match('/^[a-z0-9]{6,20}$/', (string) ($_POST['codigo'] ?? '')) ? $_POST['codigo'] : '';
$PASSOS = ['whatsapp' => 'WhatsApp', 'agenda' => 'Agenda (Calendly)'];

// 2º envio: a pessoa escolheu WhatsApp ou agenda depois de mandar os dados -> anota na linha do contato
if (($_POST['acao'] ?? '') === 'escolha') {
    $passo = $PASSOS[$_POST['escolha'] ?? ''] ?? '';
    if ($codigo === '' || $passo === '' || !is_file($arquivo)) { http_response_code(422); exit; }
    $f = fopen($arquivo, 'r+');
    if (!$f) { http_response_code(500); exit; }
    flock($f, LOCK_EX);
    $bom = fread($f, 3); if ($bom !== "\xEF\xBB\xBF") rewind($f);
    $linhas = [];
    while (($l = fgetcsv($f, 0, ';')) !== false) $linhas[] = $l;
    $achou = false;
    foreach ($linhas as $i => $l) {
        if ($i === 0 || ($l[8] ?? '') !== $codigo) continue;
        $atual = $l[9] ?? '';
        $l[9] = ($atual === '' || $atual === 'Só preencheu os dados' || $atual === $passo) ? $passo : 'WhatsApp e agenda (Calendly)';
        $linhas[$i] = array_pad($l, 10, '');
        $achou = true;
    }
    if ($achou) {
        ftruncate($f, 0); rewind($f); fwrite($f, "\xEF\xBB\xBF");
        $linhas[0] = $CAB;
        foreach ($linhas as $l) fputcsv($f, $l, ';');
    }
    flock($f, LOCK_UN); fclose($f);
    http_response_code($achou ? 204 : 404);
    exit;
}

function campo($k, $max) {
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) ($_POST[$k] ?? ''));
    return trim(mb_substr($v, 0, $max, 'UTF-8'));
}
$nome = campo('nome', 120);
$whats = campo('whatsapp', 30);
$email = campo('email', 160);
$interesse = campo('interesse', 40);
$imovel = campo('imovel', 1500);
$pagina = campo('pagina', 400);
$consentiu = ($_POST['consentimento'] ?? '') === '1';

$INTERESSES = ['Apartamento', 'Casa', 'Terreno', 'Lote', 'Cobertura', 'Condomínio', 'Fazenda', 'Outro'];
$digitos = preg_replace('/\D/', '', $whats);
if ($nome === '' || strlen($digitos) < 10 || strlen($digitos) > 13 || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || !in_array($interesse, $INTERESSES, true) || !$consentiu) {
    http_response_code(422);
    exit;
}

// limite: 20 envios por hora por endereço (contagem temporária, sem guardar o IP)
$chave = sys_get_temp_dir() . '/dga-lead-' . hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('YmdH'));
$n = (int) @file_get_contents($chave);
if ($n >= 20) { http_response_code(429); exit; }
@file_put_contents($chave, (string) ($n + 1));

if (!is_dir($dir)) mkdir($dir, 0750, true);
$novo = !is_file($arquivo);
// planilha antiga, sem as colunas Código e Próximo passo: atualiza só o cabeçalho
if (!$novo) {
    $tudo = (string) file_get_contents($arquivo);
    if (strpos(strtok($tudo, "\n"), 'Código') === false) {
        $resto = substr($tudo, strpos($tudo, "\n") + 1);
        $t = fopen('php://temp', 'w+'); fputcsv($t, $CAB, ';'); rewind($t); $cab = stream_get_contents($t); fclose($t);
        file_put_contents($arquivo, "\xEF\xBB\xBF" . $cab . $resto, LOCK_EX);
    }
}
$f = fopen($arquivo, 'a');
if (!$f) { http_response_code(500); exit; }
flock($f, LOCK_EX);
if ($novo) {
    fwrite($f, "\xEF\xBB\xBF"); // acentos certos no Excel
    fputcsv($f, $CAB, ';');
}
// evita que um texto seja lido como fórmula na planilha
$seguro = function ($v) { return preg_match('/^[=+\-@\t]/', $v) ? "'" . $v : $v; };
fputcsv($f, array_map($seguro, [date('d/m/Y H:i'), $nome, $whats, $email, $interesse, $imovel, $pagina, 'sim, ' . date('d/m/Y H:i'), $codigo, 'Só preencheu os dados']), ';');
flock($f, LOCK_UN);
fclose($f);

$para = '__EMAIL_LEADS__';
if ($para !== '' && filter_var($para, FILTER_VALIDATE_EMAIL)) {
    $host = preg_replace('/[^a-z0-9.-]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    $corpo = "Novo contato pelo site\n\nNome: $nome\nWhatsApp: $whats\nE-mail: $email\nInteresse: $interesse\nImóvel: $imovel\nPágina: $pagina\nData: " . date('d/m/Y H:i') . "\n";
    $cab = "From: Site DGA Imóveis <nao-responda@$host>\r\nReply-To: $email\r\nContent-Type: text/plain; charset=UTF-8";
    @mail($para, '=?UTF-8?B?' . base64_encode("Novo contato: $nome ($interesse)") . '?=', $corpo, $cab);
}
http_response_code(204);
