# SPDX-License-Identifier: AGPL-3.0-or-later
import pymupdf as pdf
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as w:
    b=w.chromium.launch()
    t=b.new_page(permissions=['clipboard-read','clipboard-write'],viewport={'width':1440,'height':900})
    t.on('pageerror',lambda e:print('Page error',e))
    t.set_default_timeout(10000)
    t.goto('http://127.0.0.1:8245')
    expect(t.locator('#status')).to_contain_text('Ready')
    button=t.locator('#selectText75')
    line=t.locator('#textLayer75 div')
    for kind in ['text','scan','redact']:
        d=pdf.open()
        p=d.new_page(width=400,height=500)
        if kind!='scan':
            p.insert_text((40,100),'Omega Press',fontsize=22)
        if kind=='redact':
            p.add_redact_annot(p.search_for('Press')[0])
        t.set_input_files('#file',dict(name=kind+'.pdf',mimeType='application/pdf',buffer=d.tobytes()))
        d.close()
        expect(t.locator('#name')).to_contain_text(kind+'.pdf')
        button.click()
        print(kind,t.locator('#status').text_content())
        if kind!='text':
            expect(line).to_have_count(0)
            expect(t.locator('#status')).to_contain_text('OCR' if kind=='scan' else 'redactions')
            continue
        expect(line).to_have_text('Omega Press')
        box=line.bounding_box()
        x,y=box['x'],box['y']+box['height']/2
        t.mouse.move(x+1,y)
        t.mouse.down()
        t.mouse.move(x+box['width']-1,y,steps=12)
        t.mouse.up()
        assert t.evaluate('getSelection().toString().trim()')=='Omega Press'
        t.mouse.dblclick(x+box['width']*.2,y)
        assert t.evaluate('getSelection().toString().trim()')=='Omega'
        t.keyboard.press('Control+a')
        t.keyboard.press('Control+c')
        t.wait_for_function("async()=> (await navigator.clipboard.readText()).trim()==='Omega Press'")
        t.keyboard.press('Escape')
        expect(line).to_have_count(0)
    b.close()
