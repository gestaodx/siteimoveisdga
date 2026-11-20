<?php
/*
 * DGA Imóveis — lista os contatos do pop-up dos últimos dias (só pela linha de comando; padrão 72 h, o relatório do porteiro usa 7 dias).
 * Roda junto com o relatório do porteiro no agendador da Hostinger; a verificação diária do Claude
 * lê essa saída e copia os contatos novos para o registro do projeto (claude/leads-dga-imoveis.md).
 * Uso:  php leads-relatorio.php [horas]
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
date_default_timezone_set('America/Sao_Paulo');
$horas = max(1, (int) ($argv[1] ?? 72));
$arquivo = dirname(__DIR__) . '/leads-dga/leads.csv';
echo "LEADS (últimas $horas h)\n";
if (!is_file($arquivo)) { echo "Nenhum contato ainda.\n"; return; }
$f = fopen($arquivo, 'r');
$bom = fread($f, 3); if ($bom !== "\xEF\xBB\xBF") rewind($f);
$cab = fgetcsv($f, 0, ';');
$limite = time() - $horas * 3600;
$n = 0;
while (($l = fgetcsv($f, 0, ';')) !== false) {
    $quando = DateTime::createFromFormat('d/m/Y H:i', $l[0] ?? '', new DateTimeZone('America/Sao_Paulo'));
    if (!$quando || $quando->getTimestamp() < $limite) continue;
    $n++;
    // data | nome | whatsapp | e-mail | interesse | próximo passo | imóvel | código
    echo implode(' | ', [$l[0], $l[1] ?? '', $l[2] ?? '', $l[3] ?? '', $l[4] ?? '', ($l[9] ?? '') ?: (($l[8] ?? '') === '' ? 'WhatsApp (abria direto, antes das 2 opções)' : 'Só preencheu os dados'), $l[5] ?? '', ($l[8] ?? '') ?: 'sem código']) . "\n";
}
fclose($f);
if (!$n) echo "Nenhum contato no período.\n";
