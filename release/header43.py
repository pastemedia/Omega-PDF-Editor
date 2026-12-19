# Serve Omega on localhost:8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright
import pymupdf as m
import tempfile, os
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as w:
 root=Path(tmp)
 for name,n in [('Pages38.pdf',8),('Fruit34.pdf',3)]:
  with m.open() as d:
   for i in range(n):d.new_page().insert_text((30,60),str(i+1))
   d.save(root/name)
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1100,'height':720});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Pages38.pdf');t.wait_for_selector('#previews canvas')
 for W,H in [(1440,900),(960,640)]:
  t.set_viewport_size(dict(width=W,height=H))
  for id,root,n in [('utilities','tools',3),('pages','organize',4)]:
   t.click('#'+id);t.wait_for_selector('#'+root)
   for i in range(n):
    t.select_option('#'+root+' .groupPicker',root+'Group'+str(i))
    t.wait_for_timeout(180)
    print(W,root,i,t.evaluate("""()=>['menus43','tabs','view'].map(id=>{const e=document.getElementById(id);return [e.offsetTop,e.clientHeight,e.scrollWidth-e.clientWidth]})"""))
    assert t.locator('#rail #pageJump').is_visible() and not t.locator('#strip').count()
    assert t.locator('#menus43').bounding_box()['height']<65
    assert t.locator("#"+root+"Group"+str(i)).evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert not t.locator('dialog[open]').count()
   t.select_option('#'+root+' .groupPicker',root+'Group0')
  t.click('#pages');assert not t.is_visible('#menus43')
 t.click('#pages');t.click('#previews button[data-i="1"]');t.click('#next')
 assert "Page 3 of 8" in t.inner_text("#position")
 t.keyboard.press('Escape');assert not t.is_visible('#menus43')
