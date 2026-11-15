import sys, subprocess, time, os
sys.argv=['x']
exec(open('shoot.py').read().split("cenarios = sys.argv")[0])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for url in ['index.html','imoveis.html','9/imoveis/venda-apartamento-3-quartos-alvaro-camargos-belo-horizonte-mg.html','financiamento.html','dicionario.html','contato.html','anuncie.html']:
        ctx, page, erros = nova(b, 390, 844, True); page.goto(BASE+url); page.wait_for_load_state('networkidle')
        r = page.evaluate("""() => { const W = document.documentElement.clientWidth; const out=[]; document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect(); if(r.right>W+1 && r.width>0 && getComputedStyle(e).position!=='fixed') out.push(e.tagName+'.'+(e.className&&e.className.baseVal===undefined?e.className:'')+' '+Math.round(r.right))}); return [document.documentElement.scrollWidth, W, out.slice(0,8)] }""")
        print(url, r, erros)
        ctx.close()
    b.close()
srv.terminate()
