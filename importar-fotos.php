<?php
/*
 * DGA Imóveis — importador automático de fotos (roda pelo agendador da Hostinger).
 *
 * Para cada foto da lista abaixo que ainda não existe em <domínio>/fotos-dga/mini/ (fora do public_html):
 *   1. baixa a maior versão disponível na origem (site antigo ou anúncio);
 *   2. guarda o arquivo como veio em fotos-dga/original/;
 *   3. amplia e aplica nitidez (sem inventar detalhes) e salva em fotos-dga/mini/.
 * Fotos que já existem são puladas, então rodar de novo não refaz nada.
 * As publicações não mexem nessa pasta; o foto.php entrega as fotos ao site.
 *
 * Só roda pela linha de comando (cron). Pelo navegador responde 404.
 * A lista é gerada por build.js a partir de data/imoveis.json.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
@ini_set('memory_limit', '512M'); // foto de celular grande ocupa ~50 MB aberta

$LISTA = json_decode(<<<'JSON'
[
 {
  "arquivo": "pd-18817943-01.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165436408-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-02.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20250131-164052772-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-03.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/image.png"
  ]
 },
 {
  "arquivo": "pd-18817943-04.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160400996-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-05.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160419193-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-06.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160507015-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-07.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160528492.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-08.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160808510.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-09.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160820623-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-10.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-160848214.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-11.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151008138-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-12.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161112133-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-13.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151022494.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-14.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161128261-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-15.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151040116.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-16.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161140133-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-17.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151059911-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-18.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161202961-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-19.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151113578-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-20.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161213005-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-21.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151150466.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-22.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161248508-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-23.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151203367-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-24.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161304196-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-25.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261109-151245641-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-26.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161311940-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-27.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161554469-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-28.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-161603800-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-29.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-162116476-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-30.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165257649-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-31.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165400393-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-32.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165418264.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-33.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165457821-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18817943-34.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218817943/img-20261030-165509692-hdr.jpg"
  ]
 },
 {
  "arquivo": "pd-18819676-02.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3932.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-03.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3931.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-04.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3930.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-05.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3919.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-06.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3918.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-07.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3917.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-08.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3905.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-09.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3923.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-10.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3922.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-11.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3921.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-12.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3920.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-13.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3887.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-14.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3904.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-15.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3903.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-16.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3901.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-17.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3899.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-18.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3898.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-19.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3897.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-20.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3896.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-21.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3894.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-22.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3893.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-23.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3892.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-24.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3891.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-25.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3890.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-26.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3889.jpeg"
  ]
 },
 {
  "arquivo": "pd-18819676-27.jpg",
  "origens": [
   "https://d23fj4m7c5vmpw.cloudfront.net/properties/863850711218819676/img-3888.jpeg"
  ]
 },
 {
  "arquivo": "safira-456267-01.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b845a179.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-02.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b85e6a89.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-03.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b86a5a60.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-04.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b87670f3.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-05.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8829423.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-06.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b88d37f7.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-07.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8993670.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-08.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8a4b027.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-09.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8b07a50.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-10.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8ba3b2c.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-11.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8c2ae1c.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-12.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8ccb47d.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-13.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8d5b574.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-14.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8e18efd.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-15.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8ea9148.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-16.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b8fce839.jpg"
  ]
 },
 {
  "arquivo": "safira-456267-17.jpg",
  "origens": [
   "https://storage.googleapis.com/hincrivel/realty/456267/area-privativa-garden-com-2-quartos-em-belo-horizonte-mg-no-bairro-alvaro-camargos-imovel456267-img6ad66b909c6a4.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-01.jpg",
  "origens": [
   "https://img.olx.com.br/images/95/950681225882307.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-02.jpg",
  "origens": [
   "https://img.olx.com.br/images/12/126606212841290.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-03.jpg",
  "origens": [
   "https://img.olx.com.br/images/95/951692465099466.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-04.jpg",
  "origens": [
   "https://img.olx.com.br/images/96/968686221624042.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-05.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/975679948341899.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-06.jpg",
  "origens": [
   "https://img.olx.com.br/images/96/968662228594189.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-07.jpg",
  "origens": [
   "https://img.olx.com.br/images/96/960698700944701.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-08.jpg",
  "origens": [
   "https://img.olx.com.br/images/96/961649581754919.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-09.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/975614228101278.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-10.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/977637700051725.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-11.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/974633820859862.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-12.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/971691468376804.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-13.jpg",
  "origens": [
   "https://img.olx.com.br/images/96/966657586551701.jpg"
  ]
 },
 {
  "arquivo": "olx-1549210979-14.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/978652947071089.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557440300-553704499.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557440300-553704499.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557440300-553704499.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557440300-553704499.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557440300-553704499.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557440300-553704499.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557460300-802667517.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557460300-802667517.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557460300-802667517.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557460300-802667517.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557460300-802667517.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557460300-802667517.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557480300-231606503.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557480300-231606503.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557480300-231606503.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557480300-231606503.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557480300-231606503.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557480300-231606503.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557490300-282608480.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557490300-282608480.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557490300-282608480.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557490300-282608480.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557490300-282608480.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557490300-282608480.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557510300-952427757.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557510300-952427757.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557510300-952427757.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557510300-952427757.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557510300-952427757.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557510300-952427757.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557520300-893472103.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557520300-893472103.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557520300-893472103.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557520300-893472103.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557520300-893472103.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557520300-893472103.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557530300-558584040.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557530300-558584040.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557530300-558584040.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557530300-558584040.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557530300-558584040.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557530300-558584040.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557550300-939034038.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557550300-939034038.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557550300-939034038.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557550300-939034038.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557550300-939034038.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557550300-939034038.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557560300-703680590.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557560300-703680590.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557560300-703680590.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557560300-703680590.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557560300-703680590.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557560300-703680590.jpg"
  ]
 },
 {
  "arquivo": "20261018T1557570300-204234930.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20261018T1557570300-204234930.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20261018T1557570300-204234930.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20261018T1557570300-204234930.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20261018T1557570300-204234930.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20261018T1557570300-204234930.jpg"
  ]
 },
 {
  "arquivo": "20260827T2123320300-342928336.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2123320300-342928336.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2123320300-342928336.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2123320300-342928336.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2123320300-342928336.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2123320300-342928336.jpg"
  ]
 },
 {
  "arquivo": "20260827T2123330300-201267856.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2123330300-201267856.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2123330300-201267856.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2123330300-201267856.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2123330300-201267856.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2123330300-201267856.jpg"
  ]
 },
 {
  "arquivo": "20260827T2123400300-643873868.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2123400300-643873868.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2123400300-643873868.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2123400300-643873868.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2123400300-643873868.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2123400300-643873868.jpg"
  ]
 },
 {
  "arquivo": "20260827T2036230300-640647866.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2036230300-640647866.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2036230300-640647866.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2036230300-640647866.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2036230300-640647866.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2036230300-640647866.jpg"
  ]
 },
 {
  "arquivo": "20260827T2036230300-863908611.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2036230300-863908611.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2036230300-863908611.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2036230300-863908611.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2036230300-863908611.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2036230300-863908611.jpg"
  ]
 },
 {
  "arquivo": "20260827T2036220300-556631726.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2036220300-556631726.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2036220300-556631726.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2036220300-556631726.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2036220300-556631726.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2036220300-556631726.jpg"
  ]
 },
 {
  "arquivo": "20260827T2022280300-293385560.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2022280300-293385560.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2022280300-293385560.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2022280300-293385560.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2022280300-293385560.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2022280300-293385560.jpg"
  ]
 },
 {
  "arquivo": "20260827T2022290300-211176437.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2022290300-211176437.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2022290300-211176437.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2022290300-211176437.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2022290300-211176437.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2022290300-211176437.jpg"
  ]
 },
 {
  "arquivo": "20260827T2022290300-482323225.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T2022290300-482323225.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T2022290300-482323225.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T2022290300-482323225.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T2022290300-482323225.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T2022290300-482323225.jpg"
  ]
 },
 {
  "arquivo": "20260827T1158070300-974552974.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1158070300-974552974.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1158070300-974552974.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1158070300-974552974.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1158070300-974552974.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1158070300-974552974.jpg"
  ]
 },
 {
  "arquivo": "20260827T1158050300-439385627.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1158050300-439385627.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1158050300-439385627.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1158050300-439385627.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1158050300-439385627.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1158050300-439385627.jpg"
  ]
 },
 {
  "arquivo": "20260827T1158130300-811251272.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1158130300-811251272.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1158130300-811251272.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1158130300-811251272.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1158130300-811251272.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1158130300-811251272.jpg"
  ]
 },
 {
  "arquivo": "20260827T1128550300-895276686.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1128550300-895276686.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1128550300-895276686.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1128550300-895276686.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1128550300-895276686.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1128550300-895276686.jpg"
  ]
 },
 {
  "arquivo": "20260827T1128560300-369682126.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1128560300-369682126.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1128560300-369682126.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1128560300-369682126.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1128560300-369682126.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1128560300-369682126.jpg"
  ]
 },
 {
  "arquivo": "20260827T1128560300-649820085.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260827T1128560300-649820085.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260827T1128560300-649820085.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260827T1128560300-649820085.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260827T1128560300-649820085.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260827T1128560300-649820085.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-01.jpg",
  "origens": [
   "https://img.olx.com.br/images/30/306647088367485.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-02.jpg",
  "origens": [
   "https://img.olx.com.br/images/31/315667927013088.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-03.jpg",
  "origens": [
   "https://img.olx.com.br/images/32/324698567661712.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-04.jpg",
  "origens": [
   "https://img.olx.com.br/images/33/334665449136760.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-05.jpg",
  "origens": [
   "https://img.olx.com.br/images/34/343676803993409.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-06.jpg",
  "origens": [
   "https://img.olx.com.br/images/35/354633927302043.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-07.jpg",
  "origens": [
   "https://img.olx.com.br/images/36/360642804610303.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-08.jpg",
  "origens": [
   "https://img.olx.com.br/images/38/384678680518371.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-09.jpg",
  "origens": [
   "https://img.olx.com.br/images/39/393601563641785.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-10.jpg",
  "origens": [
   "https://img.olx.com.br/images/40/406659923011487.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-11.jpg",
  "origens": [
   "https://img.olx.com.br/images/41/414614446260671.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-12.jpg",
  "origens": [
   "https://img.olx.com.br/images/42/427616446523852.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-13.jpg",
  "origens": [
   "https://img.olx.com.br/images/42/421647800346473.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-14.jpg",
  "origens": [
   "https://img.olx.com.br/images/44/446603329497210.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-15.jpg",
  "origens": [
   "https://img.olx.com.br/images/46/468617205847744.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-16.jpg",
  "origens": [
   "https://img.olx.com.br/images/48/488661323492117.jpg"
  ]
 },
 {
  "arquivo": "olx-1537219219-17.jpg",
  "origens": [
   "https://img.olx.com.br/images/97/971690445259986.jpg"
  ]
 },
 {
  "arquivo": "20260803T1415110300-41918109.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260803T1415110300-41918109.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260803T1415110300-41918109.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260803T1415110300-41918109.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260803T1415110300-41918109.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260803T1415110300-41918109.jpg"
  ]
 },
 {
  "arquivo": "20260803T1415110300-752053893.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260803T1415110300-752053893.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260803T1415110300-752053893.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260803T1415110300-752053893.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260803T1415110300-752053893.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260803T1415110300-752053893.jpg"
  ]
 },
 {
  "arquivo": "20260803T1415120300-137731411.jpg",
  "siteAntigo": true,
  "origens": [
   "https://www.dgaimoveisbh.com.br/admin/imovel/mini/20260803T1415120300-137731411.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/20260803T1415120300-137731411.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/big/20260803T1415120300-137731411.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/grande/20260803T1415120300-137731411.jpg",
   "https://www.dgaimoveisbh.com.br/admin/imovel/original/20260803T1415120300-137731411.jpg"
  ]
 }
]
JSON, true);
$LADO_MAIOR = 1600;                 // lado maior da foto tratada, em pixels
// As fotos ficam FORA da pasta publicada: cada publicação pelo GitHub substitui todo o public_html.
// O foto.php entrega os arquivos daqui nos endereços /admin/imovel/mini/... e /admin/imovel/original/...
$RAIZ = dirname(__DIR__) . '/fotos-dga';

// uma execução por vez
$trava = fopen(sys_get_temp_dir() . '/dga-importar-fotos.lock', 'c');
if (!$trava || !flock($trava, LOCK_EX | LOCK_NB)) { echo "Outra importação em andamento.\n"; exit; }

function baixar($url) {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 40,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (DGA importador)', CURLOPT_SSL_VERIFYPEER => true]);
        $b = curl_exec($c); $st = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
        return ($st === 200 && $b) ? $b : null;
    }
    $b = @file_get_contents($url);
    return $b ?: null;
}

function maior_versao($origens) {
    $melhor = null; $area = 0; $de = '';
    foreach ($origens as $u) {
        $b = baixar($u);
        if (!$b) continue;
        $info = @getimagesizefromstring($b);
        if (!$info) continue;
        if ($info[0] * $info[1] > $area) { $melhor = $b; $area = $info[0] * $info[1]; $de = $u; }
        if (count($origens) === 1) break;
    }
    return [$melhor, $de];
}

function nitidez($im, $forte) {
    // máscara de nitidez por convolução (soma 1: mantém o brilho)
    $m = $forte ? [[-1, -1, -1], [-1, 20, -1], [-1, -1, -1]] : [[0, -1, 0], [-1, 12, -1], [0, -1, 0]];
    $div = $forte ? 12 : 8;
    imageconvolution($im, $m, $div, 0);
    return $im;
}

function ampliar($im, $w) {
    // Mitchell: ampliação suave, sem serrilhado nem listras
    $h = (int) round(imagesy($im) * $w / imagesx($im));
    imagesetinterpolation($im, IMG_MITCHELL);
    $n = imagescale($im, $w, $h, IMG_MITCHELL);
    if (!$n) return $im;
    imagedestroy($im);
    return $n;
}

function tratar($bin, $ladoMaior) {
    if (!function_exists('imagecreatefromstring')) return [$bin, null];
    $im = @imagecreatefromstring($bin);
    if (!$im) return [$bin, null];
    // foto de celular: gira conforme a orientação gravada no arquivo (EXIF), senão aparece deitada
    if (function_exists('exif_read_data')) {
        $ex = @exif_read_data('data://image/jpeg;base64,' . base64_encode($bin));
        $o = $ex && isset($ex['Orientation']) ? (int) $ex['Orientation'] : 1;
        $giro = [3 => 180, 6 => -90, 8 => 90];
        if (isset($giro[$o])) { $r = imagerotate($im, $giro[$o], 0); if ($r) { imagedestroy($im); $im = $r; } }
    }
    if (!imageistruecolor($im)) imagepalettetotruecolor($im);
    $w = imagesx($im); $h = imagesy($im);
    // largura-alvo pelo lado maior: foto em pé (celular) não fica gigante
    $alvo = (int) min(round($ladoMaior * $w / max($w, $h)), $w * 4);
    if ($w < $alvo) {
        $im = ampliar($im, min($alvo, $w * 2));       // 1º estágio
        $im = nitidez($im, false);
        if (imagesx($im) < $alvo) $im = ampliar($im, $alvo); // 2º estágio
    } elseif ($w > $alvo) {
        // foto original grande (celular, 4000 px): reduz para o tamanho do site, a página fica leve
        $im = ampliar($im, $alvo);
    }
    // nitidez forte só quando a foto foi muito ampliada; foto boa (celular) recebe ajuste leve, sem halos
    $im = nitidez($im, $alvo / $w > 1.6);
    imagefilter($im, IMG_FILTER_CONTRAST, -4);
    ob_start();
    imageinterlace($im, true);
    imagejpeg($im, null, 88);
    $out = ob_get_clean();
    $dim = imagesx($im) . 'x' . imagesy($im);
    imagedestroy($im);
    return [$out, $dim];
}

function salvar($caminho, $bin) {
    $dir = dirname($caminho);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    return file_put_contents($caminho, $bin) !== false;
}

$novas = 0; $existentes = 0; $falhas = [];
$antigasOk = true;
foreach ($LISTA as $f) {
    $nome = basename($f['arquivo']);
    if (!preg_match('/^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i', $nome)) continue;
    $destino = "$RAIZ/mini/$nome";
    if (is_file($destino) && filesize($destino) > 0) { $existentes++; continue; }
    $origens = array_values(array_filter($f['origens'], function ($u) { return preg_match('#^https://#', $u); }));
    list($bin, $de) = maior_versao($origens);
    if (!$bin) { $falhas[] = $nome; if (!empty($f['siteAntigo'])) $antigasOk = false; continue; }
    $i = @getimagesizefromstring($bin);
    salvar("$RAIZ/original/$nome", $bin);
    list($novo, $dim) = tratar($bin, $LADO_MAIOR);
    salvar($destino, $novo);
    echo "$nome: " . ($i ? $i[0] . 'x' . $i[1] : '?') . ' -> ' . ($dim ?: 'copiada') . "\n";
    $novas++;
}

// fotos do site antigo todas presentes: o instalador manual deixa de ser necessário (ele se desativa)
if ($antigasOk) {
    $trava_inst = "$RAIZ/.instalado";
    if (!is_file($trava_inst)) salvar($trava_inst, date('c') . " (importador automático)\n");
}

// fotos do cadastro diário (pd-*) que saíram do site (foto excluída ou imóvel removido): apaga do servidor
$removidas = 0;
if (is_array($LISTA) && count($LISTA) >= 10) {
    $usadas = [];
    foreach ($LISTA as $f) $usadas[basename($f['arquivo'])] = true;
    foreach (['mini', 'original'] as $sub) {
        foreach ((array) @glob("$RAIZ/$sub/pd-*") as $arq) {
            if (!isset($usadas[basename($arq)]) && @unlink($arq) && $sub === 'mini') $removidas++;
        }
    }
}

echo date('Y-m-d H:i:s') . " | novas: $novas | já existiam: $existentes | falhas: " . count($falhas)
    . ($falhas ? ' (' . implode(', ', $falhas) . ')' : '') . " | removidas: $removidas\n";
