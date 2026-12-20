"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(37):
   src.new_page(width=411,height=567).insert_text((90,120),f"OMEGA    {n+1:02d}")
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#offset62');t.wait_for_selector('#canvas53')
 for mode in ['sheetwise','turn','tumble']:
  t.select_option('#method62',mode);t.wait_for_timeout(650)
  print(t.inner_text('#message53'))
  t.wait_for_selector('#canvas53')
  if mode=='turn':
   t.screenshot(path='/tmp/offset62.png')
  for id in ['csv53','save53','proof54']:
   with t.expect_download() as f:t.click('#'+id)
   if mode=='turn':f.value.save_as('/tmp/'+id+'-62.'+('csv' if id=='csv53' else 'pdf'))
   if id=='csv53':assert 'Plates,' in f.value.path().read_text()
   else:
    with m.open(f.value.path()) as pdf:
     assert len(pdf)==(2 if id=='proof54' else (20 if mode=='sheetwise' else 10))
     assert 'OMEGA' in pdf[0].get_text()
 t.click('#mixed53');t.wait_for_selector('#settings53');t.click('#offset62');t.wait_for_selector('#canvas53')
 t.click('#simple37');t.wait_for_selector('#config33')
