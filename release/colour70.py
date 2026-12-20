"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(8):
   src.new_page(width=411,height=567).insert_text((90,120),f"OMEGA    {n+1:02d}", color=(0,1,1,0) if n in (0,7) else (0,))
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#offset62');t.wait_for_selector('#canvas53')
 t.check('#mixed70');t.click('#scan70')
 t.wait_for_selector('#canvas53')
 print(t.input_value('#pages70'),t.inner_text('#summary70'))
 assert t.input_value('#pages70')=='1, 8'
 assert '7 plates' in t.inner_text('#summary70')
 t.locator('#black70').scroll_into_view_if_needed()
 t.screenshot(path='/tmp/colour70.png')
 for id in ['csv53','black70','cmyk70','save53']:
  with t.expect_download() as f:t.click('#'+id)
  f.value.save_as('/tmp/'+id+'-70.'+('csv' if id=='csv53' else 'pdf'))
  if id=='csv53':assert 'CMYK,4,1' in f.value.path().read_text()
  else:
   with m.open(f.value.path()) as pdf:
    assert len(pdf)=={'black70':3,'cmyk70':1,'save53':4}[id]
    nums={int(x.split()[-1]) for p in pdf for x in p.get_text().splitlines() if 'OMEGA' in x}
    assert nums=={'black70':set(range(2,8)),'cmyk70':{1,8},'save53':set(range(1,9))}[id]
 t.fill('#pages70','10');t.wait_for_timeout(300);assert t.is_disabled('#save53')
 t.fill('#pages70','none');t.wait_for_selector('#canvas53');assert t.is_disabled('#cmyk70')
 t.select_option('#scheme64','mixed');t.wait_for_selector('#canvas53')
