"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(14):
   src.new_page(width=280,height=180).insert_text((40,72),f"OMEGA    {n+1:02d}")
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.select_option('#press51','digital');t.check('#pair51');t.check('#ids47')
 t.select_option('#stock33','210,297')
 t.wait_for_selector('#canvas33')
 print(t.inner_text('#pairInfo52'))
 t.click('#next33');t.wait_for_timeout(600)
 t.screenshot(path=root/'duplex52.png')
 for output in ['all','front','back','reverse','proof']:
  t.select_option('#export52',output)
  with t.expect_download() as f:t.click('#makeSheet')
  with m.open(f.value.path()) as pdf:
   ids=[[int(x.split()[-1]) for x in p.get_text().splitlines() if 'OMEGA' in x] for p in pdf]
   print(output,ids)
   if output=='all':allids=ids
   else:assert ids==dict(front=allids[::2],back=allids[1::2],reverse=allids[1::2][::-1],proof=allids[:2])[output]
 t.click('[data-mode="labels"]')
 t.select_option('#scope47','range');t.fill('#range36','1,3,5')
 t.select_option('#pack34','quantities');t.fill('#quant52','10, 25, 7')
 t.wait_for_selector('#canvas33')
 assert '42 items' in t.inner_text('#result37')
 t.locator('#quant52').scroll_into_view_if_needed();t.wait_for_timeout(450);t.screenshot(path=root/'gang52.png')
 t.fill('#quant52','10,3');assert t.is_disabled('#makeSheet')
