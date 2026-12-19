"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(2):
   src.new_page(width=252,height=144).insert_text((40,72),["OMEGA    FRONT","OMEGA    BACK"][n])
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose')
 t.select_option('#press51','digital')
 t.click('[data-mode="repeat"]');t.check('#pair51')
 t.fill('#copies33','500')
 t.click('#run51 summary');t.fill('#gsm51','300');t.fill('#makeReady51','10')
 t.fill('#price51','5');t.fill('#click51','2')
 print(t.inner_text('#estimate51'),t.inner_text('#result37'))
 assert 'production impressions' in t.inner_text('#estimate51')
 t.click('#compare51');assert t.locator('#choices51 button').count()>=5
 t.wait_for_timeout(550);t.screenshot(path=root/'digital51.png')
 t.locator('#choices51 button').first.click()
 t.click('#next33');assert 'Back' in t.inner_text('#caption33')
 with t.expect_download() as dl:t.click('#makeSheet')
 with m.open(dl.value.path()) as pdf:
  assert len(pdf)==2 and 'BACK' in pdf[1].get_text()
 t.select_option('#press51','offset')
 t.wait_for_timeout(650);t.screenshot(path=root/'offset51.png')
 print(t.inner_text('#pressHint51'),t.inner_text('#estimate51'))
 with t.expect_download() as dl:t.click('#runTicket51')
 ticket=dl.value.path().read_text()
 assert 'Offset' in ticket and 'Duplex pairs' in ticket
 t.click('[data-mode="labels"]');t.wait_for_selector('#canvas33')
 assert t.is_enabled('#makeSheet')
