"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(6):
   src.new_page(width=[255,198,142][n//2],height=[142,113,142][n//2]).insert_text((14,55),f"OMEGA    {n+1:02d}")
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':960,'height':640});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.set_default_timeout(5000)
 t.click('#impose');t.click('#mixed53');t.select_option('#pair54','alternate');t.fill('#qty53','20,15,9')
 t.wait_for_selector('#canvas53');t.click('#next53')
 assert 'Back' in t.inner_text('#page53')
 t.screenshot(path='/tmp/p54.png')
 for id in ['steps54','csv53','proof54','save53']:
  with t.expect_download() as f:t.click('#'+id)
  if id=='steps54':assert sum(bool(row[9]) for row in list(csv.reader(f.value.path().read_text().splitlines()))[1:])==44
  elif id=='csv53':assert len(f.value.path().read_text().splitlines())==89
  else:
   with m.open(f.value.path()) as pdf:
    if id=='proof54':assert len(pdf)==2
    for n,p in enumerate(pdf):
     ids=[int(x.split()[-1]) for x in p.get_text().splitlines() if 'OMEGA' in x]
     if n%2:assert ids==[i+1 for i in front]
     else:front=ids
 t.select_option('#pair54','split');t.wait_for_timeout(450);assert t.is_disabled('#save53')
