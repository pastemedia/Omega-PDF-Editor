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
 t.select_option('#scheme64','auto')
 t.check('#mixed70');t.fill('#pages70','1')
 t.click('#costPanel63 summary');t.check('#cost63')
 for key,value in [('paper63','2'),('plate63','100'),('press63','2000')]:t.fill('#'+key,value)
 t.wait_for_selector('#canvas53')
 assert '6580.00' in t.inner_text('#total63')
 t.fill('#black71','200');t.wait_for_selector('#canvas53')
 assert '3990.00' in t.inner_text('#total63')
 t.locator('#total63').scroll_into_view_if_needed()
 t.screenshot(path='/tmp/rates71.png')
 with t.expect_download() as f:t.click('#csv53')
 f.value.save_as('/tmp/rates71.csv')
 ticket=f.value.path().read_text()
 assert 'K press cost,350.00' in ticket and 'CMYK press cost,500.00' in ticket
 t.fill('#black71','-1');t.wait_for_timeout(400);assert t.is_disabled('#save53')
 t.uncheck('#mixed70');t.wait_for_selector('#canvas53');assert t.is_hidden('#black71')
