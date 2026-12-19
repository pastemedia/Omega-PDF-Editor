# Serve Omega on localhost:8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright
import pymupdf as m
import tempfile, os
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as w:
 root=Path(tmp)
 for name,n in [('Pages38.pdf',3),('Fruit34.pdf',3)]:
  with m.open() as d:
   for i in range(n):d.new_page().insert_text((30,60),['Print proof and print settings','Artwork','Print production'][i%3])
   d.save(root/name)
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1100,'height':720});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Pages38.pdf');t.wait_for_selector('#previews canvas')
 t.keyboard.press('Control+f')
 t.fill('#query','print')
 def count(n):
  t.locator('#findCount',has_text=n).wait_for()
 count('1 of 3')
 assert t.locator('.hit').count()==2
 t.click('#case48');count('1 of 1');t.click('#case48');count('1 of 3');t.focus('#query')
 t.keyboard.press('Shift+Enter');count('3 of 3')
 assert t.input_value('#num')=='3'
 t.keyboard.press('Enter');count('1 of 3')
 t.keyboard.press('F3');count('2 of 3')
 t.click('#plus');assert t.locator('.current48').count()==1
 t.screenshot(path=str(root/'find.png'))
 t.fill('#query','unknown phrase');count('No matches')
 t.fill('#query','Artwork');count('1 of 1')
 t.keyboard.press('Enter');count('1 of 1')
 t.keyboard.press('Escape');assert not t.is_visible('#findBar')
 assert not t.locator('.hit').count()
 t.keyboard.press('Control+Shift+f');t.fill('#searchAllInput','print');t.click('#searchAllRun')
 t.locator('#searchAllList button').last.click();count('3 of 3')
 print('Find navigation, zoom, wrap, no results and result selection passed')
