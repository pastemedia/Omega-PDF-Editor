"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(16):
   src.new_page(width=411,height=567).insert_text((90,120),f"OMEGA    {n+1:02d}", color=(0,1,1,0) if n==0 else (0,))
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#offset62');t.wait_for_selector('#canvas53')
 for _ in range(2):
  t.click('#stocks72 summary')
  t.click('#check72')
  t.wait_for_selector('#results72 button')
  t.click('#stocks72 summary')
  t.click('#mixed53')
  t.wait_for_selector('#results53 button')
  assert t.locator('#results72 button,#compare62 button,#map63 button').count()==0
  t.click('#simple37')
  assert t.locator('#results53 button').count()==0
  assert t.locator('#canvas53').evaluate("e=>e.width===1 && e.height===1")
  t.click('#offset62');t.wait_for_selector('#canvas53')
 t.check('#mixed70');t.click('#scan70')
 t.click('#simple37')
 assert t.locator('#nest53').is_hidden()
