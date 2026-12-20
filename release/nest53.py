"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(3):
   src.new_page(width=[255,198,142][n],height=[142,113,142][n]).insert_text((14,55),f"OMEGA    {n+1:02d}")
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.set_default_timeout(5000)
 t.click('#impose');t.click('#mixed53');t.fill('#qty53','20,15,9')
 t.wait_for_timeout(900)
 print(t.inner_text('#message53'))
 t.screenshot(path='/tmp/nest53.png')
 t.wait_for_selector('#canvas53')
 t.click('#next53');t.click('#prev53')
 for id in ['csv53','save53']:
  with t.expect_download() as f:t.click('#'+id)
  if id=='csv53':assert len(f.value.path().read_text().splitlines())==45
  else:
   with m.open(f.value.path()) as pdf:
    text=''.join(p.get_text() for p in pdf)
    assert [text.count(f'OMEGA    {i:02d}') for i in [1,2,3]]==[20,15,9],text[:100]
 t.fill('#qty53','3,');assert t.is_disabled('#save53')
 t.click('#simple37');assert t.is_visible('#config33')
