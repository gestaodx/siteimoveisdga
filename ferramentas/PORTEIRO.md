# Porteiro do site: bloqueio de robôs e tentativas de invasão

Pedido do cliente em 18/11/2026.

## Regra

Se o mesmo endereço IP abrir o site em 3 navegadores diferentes em até 10 segundos, o porteiro trata isso como robô ou tentativa de invasão. Durante 7 dias, qualquer navegador desse IP é levado para o google.com. Passou de 10 segundos, nada acontece e o site aparece normalmente.

- **Como funciona:** toda página `.html` passa pelo `porteiro.php`. Isso está nas regras do `.htaccess` geradas pelo `build.js`. Sitemap, robots, CSS, JS e fotos não passam pelo porteiro.
- **O que é "navegador":** Chrome, Edge, Firefox, Safari, Samsung, Opera, navegador do Instagram, do Facebook ou do Google app, curl, python etc., sempre junto com o sistema. "Chrome (Windows)" e "Chrome (Android)" contam como dois.
- **No IPv6:** a regra é contada por endereço, mas o bloqueio vale para a rede /64 inteira. O aparelho troca de endereço todo dia dentro da mesma rede, e sem isso o bloqueio não duraria os 7 dias.

## Bloqueio permanente (pedido do cliente em 29/11/2026)

Pedido: "Se você identificar este padrão, semelhante a este IP ou outros robôs, você está autorizado a bloqueio permanente e levar sempre ao google.com." Em seguida: **"O bloqueio deverá ser para este padrão de pesquisa como o porteiro (robô) fez às 20h24. Não bloqueie clientes, a regra existe para este tipo de situação."**

- **O padrão das 20h24:** 195.201.111.82, servidor alugado da Hetzner (Alemanha), abriu o site como Chrome (Windows), Safari (Mac) e Chrome (Linux) em 10 segundos.
- **Para sempre, sempre para o google.com — SÓ servidor alugado em datacenter** (Hetzner, Amazon, OVH, DigitalOcean, Vultr, Linode, Contabo, Azure, Oracle e outros), reconhecido pelo nome reverso do IP:
  - o padrão dos 3 navegadores em 10 segundos;
  - programa de robô que se identifica (curl, python, HeadlessChrome, Scrapy, Selenium, Puppeteer, sqlmap…).
- **Nunca para sempre: internet de casa ou de celular**, onde estão os clientes. Para elas vale só a regra de 18/11 (3 navegadores em 10 segundos → 7 dias). Programa de robô vindo de casa ou celular não é tocado.
- **Bloqueios antigos de datacenter:** o relatório do agendador (a cada 5 minutos) transforma em permanentes.
- **Listas:** `src/porteiro-robos.php` (`DATACENTERS`, `AUTOMACAO`), bloqueado no `.htaccess`.
- **Para liberar um permanente:** link do dono `?liberar=CÓDIGO`, apagar o arquivo em `seguranca-dga/bloqueados/` ou incluir o IP em `liberados.txt`.
- **Na verificação diária:** se aparecer bloqueio permanente de IP que não seja de datacenter, é erro: avisar o cliente e liberar.

## O que nunca conta (para não confundir com busca orgânica)

- **Robôs de busca e de IA que se identificam:** Google, Bing, Apple, ChatGPT/OpenAI, Perplexity, Claude, Gemini (Google-Extended) e outros.
- **Prévias de link:** WhatsApp, Instagram/Facebook, LinkedIn, Telegram e outros.
- **Pré-carregamento:** pedidos com `Sec-Purpose`/`Purpose: prefetch`, como o pré-carregamento de resultados do Google.
- **Plataformas conferidas antes de bloquear:** faixas conhecidas do Google, do Bing e da Apple, e DNS reverso confirmado de buscadores, Meta, Amazon e OpenAI. IPs internos e os de `liberados.txt` também nunca são bloqueados.
- **Disjuntor:** com mais de 30 bloqueios novos em 1 hora, o porteiro para de bloquear e registra o motivo. Isso protege contra um erro de leitura do IP.

## Onde ficam os dados (fora do public_html, não abrem pela internet e duram 7 dias)

Pasta `/home/u975666004/domains/dgaimoveis.com/seguranca-dga/`:

| Arquivo | Conteúdo |
|---|---|
| `acessos-AAAA-MM-DD.csv` | uma linha por página: hora, IP, cabeçalhos de IP, navegador, página, decisão, navegador completo |
| `registro.csv` | cada vez que a regra disparou: bloqueado, ou não bloqueado e o motivo |
| `bloqueados/<hash>.json` | bloqueios ativos; apagar o arquivo libera o IP |
| `liberados.txt` | IPs ou faixas sempre liberados, um por linha (aceita `# comentário`) |
| `liberacao.txt` | código do link de liberação do dono |

## Relatório

O agendador da Hostinger roda `importar-fotos.php; seguranca-relatorio.php` a cada 5 minutos (cron uid `p7KETkLrbA`). A saída dele, lida por `hosting_cron-jobs_output`, mostra:
- as páginas vistas e os IPs das últimas 24 h;
- os bloqueios ativos;
- as últimas ocorrências;
- o link de liberação do dono.

Com o argumento `acessos`, mostra também as últimas 40 visitas com os cabeçalhos de IP.

## Liberar um acesso bloqueado por engano

1. **Pelo link do dono:** abrir `https://dgaimoveis.com/?liberar=CÓDIGO` no aparelho bloqueado. O código está no relatório. A rede passa a ficar sempre liberada.
2. **Pelo hPanel:** no Gerenciador de Arquivos, apagar o arquivo do IP em `seguranca-dga/bloqueados/`. O nome do arquivo está no `registro.csv`.
3. **Pelo hPanel:** incluir o IP ou a faixa em `seguranca-dga/liberados.txt`.

## Configuração

Em `data/site.json`, `"seguranca": { "modo": "bloquear", "proxies": [] }`.
- `modo` "observar" só registra o que faria, sem bloquear.
- `proxies` fica vazio porque a Hostinger já entrega o IP real do visitante em `REMOTE_ADDR`. Isso foi conferido em 18/11 com uma visita real pela CDN: `REMOTE_ADDR` era igual ao `X-Forwarded-For`, um IPv6 da operadora.

## Risco conhecido (explicado ao cliente)

No IPv4, operadoras de celular e redes de empresa colocam muitas pessoas atrás do mesmo IP (CGNAT). Se um link for compartilhado num grupo e 3 pessoas da mesma operadora, com navegadores diferentes, abrirem em 10 segundos, esse IP é bloqueado. A verificação diária avisa quando houver mais de 5 bloqueios num dia.
