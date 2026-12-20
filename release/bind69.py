"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(19):
   src.new_page(width=411,height=567).insert_text((90,120),f"OMEGA    {n+1:02d}")
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#offset62');t.wait_for_selector('#canvas53')
 t.select_option('#scheme64','auto');t.wait_for_selector('#canvas53')
 print(t.inner_text('#message53'))
 t.select_option('#scheme64','mixed');t.wait_for_selector('#canvas53')
 t.click('#bind69 summary')
 t.fill('#mill69','3')
 t.fill('#inset69','6')
 t.wait_for_selector('#canvas53')
 t.click('#fold63 summary');t.wait_for_selector('#map63 button')
 t.screenshot(path='/tmp/mix69.png')
 t.locator('#map63 button').nth(1).click();assert 'Back' in t.inner_text('#page53')
 t.click('#next63');assert 'Signature 2' in t.inner_text('#page53')
 assert "4 pages" in t.inner_text("#message53")
 assert "1 blank" in t.inner_text("#alert63")
 t.screenshot(path="/tmp/tail69.png")
 for id in ['csv53','proof54','save53']:
  with t.expect_download() as f:t.click('#'+id)
  f.value.save_as('/tmp/'+id+'-69.'+('csv' if id=='csv53' else 'pdf'))
  if id=='csv53':assert 'Spine fold gap mm,6' in f.value.path().read_text()
  else:
   with m.open(f.value.path()) as pdf:
    assert len(pdf)==(4 if id=='save53' else 2)
    for page in pdf:
     strips=[d for d in page.get_drawings() if d['fill'] and abs(d['fill'][0]-.72)<.001]
     assert len(strips)==(8 if id=='proof54' else 0)
    if id=='save53':
     nums=[int(x.split()[-1]) for p in pdf for x in p.get_text().splitlines() if 'OMEGA' in x]
     assert sorted(nums)==list(range(1,17))+sorted([17,18,19]*4)
 t.select_option('#scheme64','32pp');t.wait_for_timeout(400);assert t.is_disabled('#save53')
 t.select_option('#scheme64','');t.wait_for_selector('#canvas53')
