"""Testa os recursos interativos no site instalado (Apache)."""
import os, sys, re, urllib.parse, json
from playwright.sync_api import sync_playwright

N = len(json.load(open('/home/claude/dga-site/data/imoveis.json', encoding='utf-8')))  # total de imóveis cadastrados
T = '/home/claude/tests'; BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
IM9 = '9/imoveis/venda-apartamento-3-quartos-alvaro-camargos-belo-horizonte-mg'
res = []
def ok(nome, cond, extra=''): res.append(('OK  ' if cond else 'FALHOU') + f' {nome}' + (f' — {extra}' if extra else ''))


def rotas(page):
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=open(T + '/fonts.css').read()))
    page.route('https://fonts.gstatic.com/**', lambda r: r.fulfill(status=200, content_type='font/woff2', body=open(T + '/node_modules/@fontsource-variable/archivo/files/' + r.request.url.rsplit('/', 1)[-1], 'rb').read(), headers={'access-control-allow-origin': '*'}))
    page.route('https://maps.google.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body='<p>mapa</p>'))



with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}); page = ctx.new_page(); rotas(page)
    for dom in ['https://api.whatsapp.com/**', 'https://www.facebook.com/**', 'https://twitter.com/**', 'https://www.linkedin.com/**']:
        ctx.route(dom, lambda r: r.fulfill(status=200, content_type='text/html', body='<p>ok</p>'))
    erros = []; page.on('pageerror', lambda e: erros.append(str(e)))
    tot = lambda: page.inner_text('#total')

    # cookies
    page.goto(BASE); page.wait_for_load_state('networkidle')
    ok('aviso de cookies aparece na 1ª visita', page.is_visible('#cookies'))
    page.click('#cookies [data-aceitar]'); page.reload(); page.wait_for_load_state('networkidle')
    ok('aviso de cookies some depois de aceitar', not page.is_visible('#cookies'))

    # busca da página inicial
    ok('botão de busca mostra total', page.inner_text('[data-busca-btn]').strip() == f'Ver {N} imóveis', page.inner_text('[data-busca-btn]'))
    page.select_option('[name="cidade"]', 'Contagem')
    bairros = page.eval_on_selector_all('[name="bairro"] option', 'e=>e.map(o=>o.textContent)')
    ok('bairros dependem da cidade', bairros == ['Todos os bairros', 'Arpoador', 'Cabral'], str(bairros))
    page.click('label:has-text("Alugar")'); page.wait_for_timeout(100)
    ok('aba Alugar troca faixas de valor', 'R$ 1.500' in page.inner_text('[name="max"]'))
    page.click('[data-busca-btn]'); page.wait_for_load_state('networkidle')
    ok('busca por campos leva à lista filtrada', 'transacao=locacao' in page.url and '1 imóvel' in tot(), page.url.split('?')[-1] + ' | ' + tot())
    page.goto(BASE); page.click('#aba-intel'); page.fill('#busca-intel', 'apartamento 3 quartos até 900 mil no alvaro camargo com churrasqueira'); page.wait_for_timeout(150)
    ok('busca inteligente interpreta a frase', all(x in page.inner_text('[data-busca-saida]') for x in ['Apartamento', 'Álvaro Camargos', '900 mil', '3+ quartos', 'Churrasqueira']))
    page.click('[data-busca-btn]'); page.wait_for_load_state('networkidle')
    ok('busca inteligente encontra o Cód. 9', page.eval_on_selector_all('#resultados .card', 'e=>e.map(x=>x.dataset.codigo)') == ['9'])
    page.goto(BASE); page.click('#aba-cod'); page.fill('#busca-cod', '001'); page.click('[data-busca-btn]'); page.wait_for_load_state('networkidle')
    ok('busca por código abre o imóvel (001)', '/1/imoveis/' in page.url)

    # lista e filtros
    page.goto(BASE + 'imoveis.html'); page.wait_for_load_state('networkidle')
    ok(f'lista mostra {N} imóveis', tot() == f'{N} imóveis encontrados', tot())
    page.check('input[data-f="tipos"][value="Casa"]', force=True); page.wait_for_timeout(100)
    ok('filtro de tipo', tot() == '2 imóveis encontrados', tot())
    page.click('.seg [data-f="quartos"][data-v="4"]'); page.wait_for_timeout(100)
    ok('filtro de quartos combina', tot() == '2 imóveis encontrados' and 'quartos=4' in page.url, tot())
    page.select_option('[name="precoMax"]', '600000'); page.wait_for_timeout(100)
    ok('filtro de valor', tot() == '1 imóvel encontrado', tot())
    page.click('#chips [data-limpar]'); page.wait_for_timeout(100)
    ok('limpar filtros', tot() == f'{N} imóveis encontrados')
    page.click('summary:has-text("Características")'); page.wait_for_timeout(150)
    page.check('input[data-f="caracts"][value="Churrasqueira"]', force=True); page.wait_for_timeout(100)
    ok('filtro de característica', tot() == '5 imóveis encontrados', tot())  # cód. 11, 10, 9, 2 e 001
    page.goto(BASE + 'imoveis.html?max=150000&quartos=3'); page.wait_for_load_state('networkidle')
    ok('sem resultado sugere remover filtro', page.is_visible('.vazio') and page.locator('[data-relaxa]').count() >= 1)
    page.goto(BASE + 'imoveis.html?ordem=menor'); page.wait_for_load_state('networkidle')
    precos = [int(re.sub(r'\D', '', x)) for x in page.eval_on_selector_all('.card .preco__valor', 'e=>e.map(x=>x.textContent)')]
    ok('ordenar por menor valor', precos == sorted(precos), str(precos))
    page.click('[data-vista="lista"]'); page.wait_for_timeout(100)
    ok('alternar para lista', 'is-lista' in page.get_attribute('#resultados', 'class'))
    page.click('[data-vista="grade"]')
    page.fill('#busca-lista', 'padre eustakio'); page.wait_for_timeout(200)
    ok('autocompletar tolera erro de digitação', 'Padre Eustáquio' in page.inner_text('.busca-lista .ac'))
    page.press('#busca-lista', 'ArrowDown'); page.press('#busca-lista', 'Enter'); page.wait_for_load_state('networkidle')
    ok('autocompletar navega com teclado', 'bairro=Padre' in page.url, page.url.split('?')[-1])
    page.goto(BASE + 'imoveis.html?transacao=venda&cat=apartamentos'); page.wait_for_load_state('networkidle')
    ok('menu Comprar > Apartamentos', tot() == '6 imóveis encontrados', tot())  # cód. 11, 10, 9, 6, 4 e 001

    # carrossel e favoritos
    page.goto(BASE + 'imoveis.html'); page.wait_for_load_state('networkidle')
    card = page.locator('.card[data-codigo="9"]'); card.hover(); card.locator('[data-car="next"]').click(); page.wait_for_timeout(500)
    ok('carrossel do card avança', card.locator('[data-car-i]').inner_text() == '2')
    card.locator('[data-fav]').click(); page.locator('.card[data-codigo="4"] [data-fav]').click(); page.wait_for_timeout(100)
    ok('favoritos contam no topo', page.inner_text('.cab [data-fav-count]') == '2')
    page.goto(BASE + 'favoritos.html'); page.wait_for_load_state('networkidle')
    ok('página de favoritos lista os salvos', sorted(page.eval_on_selector_all('#lista-favoritos .card', 'e=>e.map(x=>x.dataset.codigo)')) == ['4', '9'])

    # página do imóvel
    page.goto(BASE + IM9); page.wait_for_load_state('networkidle')
    page.click('.galeria__item--prin'); page.wait_for_timeout(500)
    ok('galeria abre em tela cheia', page.is_visible('#lightbox') and page.inner_text('[data-lb-cont]') == '1 / 10')
    page.keyboard.press('ArrowRight'); page.wait_for_timeout(200)
    ok('setas do teclado trocam a foto', page.inner_text('[data-lb-cont]') == '2 / 10')
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    ok('Esc fecha a galeria', not page.is_visible('#lightbox'))
    page.click('[data-modal="m-visita"]'); page.wait_for_timeout(200)
    ok('modal de visita abre', page.is_visible('#m-visita'))
    page.click('#m-visita button[type=submit]'); page.wait_for_timeout(100)
    ok('formulário exige campos obrigatórios', page.is_visible('#m-visita form'))
    page.fill('#m-visita [name=nome]', 'Teste'); page.fill('#m-visita [name=telefone]', '31999999999'); page.fill('#m-visita [name=data]', '2026-12-01'); page.select_option('#m-visita [name=horario]', index=1)
    pedidos = []
    ctx.on('request', lambda r: pedidos.append(r.url) if 'api.whatsapp.com' in r.url else None)
    with page.expect_popup() as pop: page.click('#m-visita button[type=submit]')
    pop.value.wait_for_timeout(500); url = pedidos[-1] if pedidos else pop.value.url; pop.value.close()
    ok('visita abre WhatsApp com a mensagem', 'api.whatsapp.com/send?phone=5531983670976' in url and 'c%C3%B3d.%209' in url)
    page.keyboard.press('Escape')
    # compartilhar
    pedidos2 = []
    ctx.on('request', lambda r: pedidos2.append(r.url) if ('whatsapp.com' in r.url or 'facebook.com' in r.url or 'twitter.com' in r.url or 'linkedin.com' in r.url) else None)
    for classe, dominio in [('wa', 'api.whatsapp.com/send?text='), ('fb', 'facebook.com/sharer'), ('x', 'twitter.com/intent/tweet'), ('in', 'linkedin.com/sharing')]:
        with page.expect_popup() as pop: page.click(f'.soc--{classe}')
        pop.value.wait_for_timeout(300); pop.value.close()
        ok(f'compartilhar: {classe}', any(dominio in u and 'https://dgaimoveis.com/9/imoveis/' in urllib.parse.unquote(u) for u in pedidos2), (pedidos2[-1] if pedidos2 else '')[:90])
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
    page.click('.soc--link'); page.wait_for_timeout(300)
    ok('compartilhar: copiar link', 'Link copiado' in page.inner_text('.toasts') and 'dgaimoveis' in page.evaluate('navigator.clipboard.readText()'))
    page.locator('#sim-rapida [name="prazo"]').select_option('20'); page.wait_for_timeout(100)
    ok('simulação rápida calcula parcela', page.inner_text('[data-sim-parcela]').startswith('R$'), page.inner_text('[data-sim-parcela]'))
    page.click('.mapa__btn'); page.wait_for_timeout(300)
    ok('mapa carrega ao clicar', page.locator('.mapa iframe').count() == 1)

    # financiamento
    page.goto(BASE + 'financiamento.html?valor=830000'); page.wait_for_load_state('networkidle')
    v1 = page.inner_text('[data-out="parcela"]'); page.click('[data-sistema="sac"]'); v2 = page.inner_text('[data-out="parcela"]')
    ok('simulador Price e SAC', v1 != v2 and v1.startswith('R$'), f'Price {v1} / SAC {v2}')

    # dicionário e contato
    page.goto(BASE + 'dicionario.html'); page.wait_for_load_state('networkidle')
    page.fill('[data-filtra]', 'usucap'); page.wait_for_timeout(100)
    ok('busca no dicionário', page.inner_text('#dic-info') == '2 termos encontrados', page.inner_text('#dic-info'))
    page.goto(BASE + 'contato.html#ligamos-para-voce'); page.wait_for_load_state('networkidle')
    ok('link direto para "Ligamos para você"', page.is_visible('#p-ligamos') and not page.is_visible('#p-fale'))

    # 404 e endereço antigo
    page.goto(BASE + 'imoveis.php'); page.wait_for_load_state('networkidle')
    ok('endereço antigo .php redireciona', page.url.endswith('/imoveis.html'))
    r = page.goto(BASE + 'nao-existe/abc'); page.wait_for_load_state('networkidle')
    ok('página 404 própria e com estilo', r.status == 404 and page.evaluate('getComputedStyle(document.body).fontFamily').startswith('Archivo'))

    # celular: menu e filtros
    m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page(); rotas(m)
    m.goto(BASE); m.wait_for_load_state('networkidle'); m.click('#menu-btn'); m.wait_for_timeout(400)
    ok('menu do celular abre', m.is_visible('#nav-principal .nav__lista'))
    m.keyboard.press('Escape'); m.wait_for_timeout(300)
    ok('menu do celular fecha com Esc', m.get_attribute('#menu-btn', 'aria-expanded') == 'false')
    m.goto(BASE + 'imoveis.html'); m.wait_for_load_state('networkidle'); m.click('#abrir-filtros'); m.wait_for_timeout(400)
    ok('filtros do celular abrem', m.is_visible('#filtros .filtros__pe'))
    m.check('input[data-f="tipos"][value="Apartamento"]', force=True); m.wait_for_timeout(100)
    ok('botão do celular mostra total', m.inner_text('#ver-resultados') == 'Ver 5 imóveis', m.inner_text('#ver-resultados'))  # apartamentos: cód. 11, 10, 9, 6 e 4

    ok('nenhum erro de JavaScript durante os testes', not erros, str(erros[:2]))
    b.close()

print('\n'.join(res))
print(f"\n{sum(1 for r in res if r.startswith('OK'))} de {len(res)} testes passaram")
