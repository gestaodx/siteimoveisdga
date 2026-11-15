"""Auditoria no navegador (Chrome) contra o Apache com o site instalado."""
import os, json, sys
from playwright.sync_api import sync_playwright

T = '/home/claude/tests'; BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
R = '/srv/hostinger/public_html'
paginas = sorted(os.path.relpath(os.path.join(d, f), R) for d, _, fs in os.walk(R) for f in fs if f.endswith('.html') and '/admin' not in d)
paginas.append('9/imoveis/venda-apartamento-3-quartos-alvaro-camargos-belo-horizonte-mg')  # endereço sem .html
AXE = open(T + '/node_modules/axe-core/axe.min.js').read()


def rotas(page):
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=open(T + '/fonts.css').read()))
    def gs(r):
        f = T + '/node_modules/@fontsource-variable/archivo/files/' + r.request.url.rsplit('/', 1)[-1]
        r.fulfill(status=200, content_type='font/woff2', body=open(f, 'rb').read(), headers={'access-control-allow-origin': '*'}) if os.path.exists(f) else r.abort()
    page.route('https://fonts.gstatic.com/**', gs)
    page.route('https://maps.google.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body='<p>mapa</p>'))


problemas = []; axe_total = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for largura, altura, movel in [(1440, 900, False), (390, 844, True)]:
        ctx = b.new_context(viewport={'width': largura, 'height': altura}, is_mobile=movel, has_touch=movel)
        for p in paginas:
            page = ctx.new_page(); erros = []; falhas = []
            page.on('pageerror', lambda e: erros.append(str(e)))
            page.on('console', lambda m: erros.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            page.on('response', lambda r: falhas.append(f'{r.status} {r.url}') if r.status >= 400 and r.url.startswith(BASE) else None)
            rotas(page)
            page.goto(BASE + p); page.wait_for_load_state('networkidle')
            h = page.evaluate('document.body.scrollHeight')
            for y in range(0, h, 600): page.evaluate(f'window.scrollTo(0,{y})'); page.wait_for_timeout(25)
            page.wait_for_timeout(400)
            r = page.evaluate('''() => ({
              largura: document.documentElement.scrollWidth, vp: document.documentElement.clientWidth,
              quebradas: [...document.images].filter(i => i.complete && i.getAttribute('src') && !i.naturalWidth && !i.closest('dialog')).map(i => i.getAttribute('src')).slice(0,3),
              placeholders: document.querySelectorAll('img[data-falhou]').length,
              remotas: [...document.images].filter(i => /dgaimoveisbh/.test(i.currentSrc)).length
            })''')
            nome = f'{p} [{largura}px]'
            if erros: problemas.append(f'{nome}: erro JS {erros[:2]}')
            if falhas: problemas.append(f'{nome}: {len(falhas)} pedidos com erro, ex.: {falhas[:2]}')
            if r['largura'] > r['vp'] + 1: problemas.append(f"{nome}: rolagem lateral ({r['largura']}px > {r['vp']}px)")
            if r['quebradas']: problemas.append(f"{nome}: imagens quebradas {r['quebradas']}")
            if r['placeholders'] or r['remotas']: problemas.append(f"{nome}: {r['placeholders']} fotos indisponíveis, {r['remotas']} vindas do site antigo")
            if not movel:
                page.add_script_tag(content=AXE)
                res = page.evaluate('async () => (await axe.run(document, {resultTypes:["violations"]})).violations.map(v => [v.id, v.impact, v.nodes.length, v.help, v.nodes.slice(0,2).map(n=>n.target.join(" "))])')
                for v in res:
                    k = (v[0], v[1], v[3]); axe_total.setdefault(k, []).append((p, v[2], v[4]))
            page.close()
        ctx.close()
    b.close()

print(f'{len(paginas)} endereços x 2 tamanhos de tela')
print('\n'.join(problemas) if problemas else 'Nenhum erro de JS, pedido falho, rolagem lateral ou imagem quebrada.')
print('\nAcessibilidade (axe-core):')
for (i, imp, ajuda), ocorr in sorted(axe_total.items(), key=lambda x: {'critical': 0, 'serious': 1, 'moderate': 2, 'minor': 3}.get(x[0][1], 4)):
    print(f'  [{imp}] {i}: {ajuda} — {len(ocorr)} páginas, ex.: {ocorr[0][0]} {ocorr[0][2]}')
if not axe_total: print('  nenhuma violação')
