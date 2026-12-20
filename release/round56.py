"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(3):
   d=[112,112,96][n];p=src.new_page(width=d,height=d);p.draw_rect(p.rect,fill=[(.03,.27,.56),(.02,.50,.44),(.79,.30,.13)][n],color=None);p.insert_text((d/2-22,d/2+4),"OMEGA",fontsize=12,color=(1,1,1))
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.set_default_timeout(6000)
 t.click('#impose');t.click('#mixed53');t.select_option('#shape56','circle');t.check('#dots56')
 t.fill('#gap53','2');t.fill('#qty53','30,20,10')
 t.wait_for_selector('#canvas53')
 t.screenshot(path='/tmp/round56.png')
 for roll in [False,True]:
  if roll:
   t.select_option('#media55','roll');t.fill('#max55','300');t.wait_for_selector('#canvas53')
  for id in ['steps54','save53']:
   with t.expect_download() as f:t.click('#'+id)
   with m.open(f.value.path()) as pdf:
    if id=='steps54':
     shapes=[(p.rect,p.get_drawings()) for p in pdf]
     assert sum(len(s) for _,s in shapes)==60
     assert b'CutContour' in pdf.tobytes()
    else:
     assert len(pdf)==len(shapes)
     for p,(bounds,paths) in zip(pdf,shapes):
      assert bounds==p.rect
      pix=p.get_pixmap()
      for path in paths:
       rect=path['rect'];x,y=rect.tl
       assert pix.pixel(int(x+rect.width/2),int(y+6))!=(255,255,255)
       assert pix.pixel(int(x+rect.width/2),int(y-2))==(255,255,255)
 t.select_option('#shape56','rect');t.wait_for_selector('#canvas53')
 assert t.inner_text('#steps54')=='Cut steps CSV'
