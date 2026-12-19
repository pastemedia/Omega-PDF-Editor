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
 for width in [1440,960]:
  t.set_viewport_size({'width':width,'height':800})
  t.click('#railToggle')
  assert t.is_hidden('#previews') and t.is_visible('#pageJump')
  t.click('#next'); assert t.input_value('#num')=='2'
  t.click('#sideToggle')
  assert t.locator('#view').bounding_box()['width']>=width-100
  t.screenshot(path=str(root/f'fold{width}.png'))
  t.click('#sidebar')
  assert t.is_visible('#previews') and t.is_hidden('#details')
  t.click('#sideToggle'); t.click('#prev')
  t.screenshot(path=str(root/f'open{width}.png'))
  assert t.locator('#railTitle').evaluate('e=>e.scrollWidth<=e.clientWidth')
 t.click('#railToggle');t.reload();t.wait_for_selector('body.compact',state='attached')
