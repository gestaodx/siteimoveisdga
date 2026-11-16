import time, urllib.parse
from playwright.sync_api import sync_playwright
T='/home/claude/tests'; BASE='http://127.0.0.1:8081/'
IM=BASE+'2/imoveis/venda-casa-4-quartos-alvaro-camargos-belo-horizonte-mg.html'
res=[]
def ok(n,c,x=''): res.append(c); print(('OK   ' if c else 'FALHOU ')+n+(' — '+str(x) if x and not c else ''))
def rotas(page):
    page.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=open(T+'/fonts.css').read()))
    page.route('https://fonts.gstatic.com/**', lambda r: r.fulfill(status=200, content_type='font/woff2', body=open(T+'/node_modules/@fontsource-variable/archivo/files/'+r.request.url.rsplit('/',1)[-1],'rb').read(), headers={'access-control-allow-origin':'*'}))
    page.route('https://maps.google.com/**', lambda r: r.abort())

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    ctx.route('https://api.whatsapp.com/**', lambda r: r.fulfill(status=200, body='wa'))
    p=ctx.new_page(); rotas(p)
    p.goto(IM); p.wait_for_load_state('networkidle'); p.evaluate("document.getElementById('cookies')&&document.getElementById('cookies').remove()")
    t0=time.time(); p.click('.caixa-preco a.btn--wa'); p.wait_for_selector('#m-lead[open]', timeout=2000); dt=time.time()-t0
    ok('Tenho interesse abre o pop-up em menos de 2 s', dt < 2, dt); print(f'     tempo: {dt*1000:.0f} ms')
    ok('nenhuma aba de WhatsApp aberta antes do formulário', len(ctx.pages)==1, len(ctx.pages))
    ok('subtítulo mostra o imóvel', 'Cód. 2' in p.inner_text('[data-lead-sub]'), p.inner_text('[data-lead-sub]'))
    ok('interesse já vem "Casa"', p.input_value('#lead-form select[name=interesse]')=='Casa')
    p.click('#lead-form [type=submit]'); p.wait_for_timeout(200)
    ok('formulário vazio não envia', p.is_visible('#lead-form') and len(ctx.pages)==1)
    p.fill('#lead-form [name=nome]','Maria Teste'); p.type('#lead-form [name=whatsapp]','31999998888'); p.fill('#lead-form [name=email]','maria@exemplo.com.br')
    ok('máscara do telefone', p.input_value('#lead-form [name=whatsapp]')=='(31) 99999-8888', p.input_value('#lead-form [name=whatsapp]'))
    p.click('#lead-form [type=submit]'); p.wait_for_timeout(200)
    ok('sem consentimento LGPD não envia', len(ctx.pages)==1)
    p.check('#lead-form [name=consentimento]')
    posts=[]; p.on('request', lambda r: posts.append(r) if r.url.endswith('lead.php') else None)
    with ctx.expect_page() as nova: p.click('#lead-form [type=submit]')
    w=nova.value; w.wait_for_load_state(); u=urllib.parse.unquote(w.url)
    ok('abre o WhatsApp do número 31 98367-0976', 'phone=5531983670976' in w.url, w.url[:80])
    ok('mensagem fixa', 'text=Olá! Vim pelo site DGA Imóveis e gostaria de agendar uma visita' in u, u[:160])
    ok('mensagem leva o endereço completo do imóvel', 'https://dgaimoveis.com/2/imoveis/venda-casa-4-quartos-alvaro-camargos-belo-horizonte-mg' in u, u)
    print('     mensagem:', repr(u.split('text=')[1]))
    p.wait_for_timeout(600)
    ok('dados enviados ao lead.php', len(posts)>=1)
    ok('pop-up mostra confirmação', p.is_visible('#m-lead .form-ok'))
    w.close()
    # 2ª vez: dados lembrados
    p.click('[data-fechar]', strict=False) if False else p.keyboard.press('Escape'); p.wait_for_timeout(300)
    p.evaluate("document.querySelector('.wa-flutuante').click()"); p.wait_for_selector('#m-lead[open]', timeout=2000)
    ok('2ª vez: nome já preenchido', p.input_value('#lead-form [name=nome]')=='Maria Teste')
    p.keyboard.press('Escape'); p.wait_for_timeout(300)
    # compartilhar não abre o pop-up
    p.evaluate("navigator.share = undefined")
    with ctx.expect_page() as nova2: p.click('.soc--wa')
    ok('Compartilhar no WhatsApp não abre o pop-up', not p.is_visible('#m-lead') and 'phone=' not in nova2.value.url, nova2.value.url[:80]); nova2.value.close()
    # formulário de visita continua direto
    p.click('[data-modal="m-visita"]'); p.wait_for_timeout(300)
    ok('Agendar visita abre o próprio formulário, não o pop-up', p.is_visible('#m-visita') and not p.is_visible('#m-lead'))
    p.keyboard.press('Escape')
    # página inicial: botão do topo/flutuante
    p.goto(BASE); p.wait_for_load_state('networkidle'); p.evaluate("document.getElementById('cookies')&&document.getElementById('cookies').remove()")
    p.evaluate("document.querySelector('.wa-flutuante').click()"); p.wait_for_selector('#m-lead[open]', timeout=2000)
    ok('página inicial: pop-up abre', True)
    ok('página inicial: interesse lembrado', p.input_value('#lead-form select[name=interesse]')=='Casa')
    p.check('#lead-form [name=consentimento]')
    with ctx.expect_page() as nova3: p.click('#lead-form [type=submit]')
    u3=urllib.parse.unquote(nova3.value.url); ok('página inicial: mensagem com o endereço da página', u3.endswith('agendar uma visita\nhttp://127.0.0.1:8081/'), repr(u3[-80:]))
    p.screenshot(path='/tmp/lead-ok.png')
    print(f'\n{sum(res)} de {len(res)} testes passaram')
