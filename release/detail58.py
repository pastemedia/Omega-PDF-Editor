"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 from PIL import Image,ImageDraw
 im=Image.new('RGBA',(560,540))
 g=ImageDraw.Draw(im)
 g.polygon([(40,36),(520,36),(520,485),(345,485),(345,325),(215,325),(215,485),(40,485)],fill='#007879')
 g.ellipse((186,72,374,260),fill='#fbd788')
 g.ellipse((215,101,345,231),fill=(0,0,0,0))
 im.save(root/'test.png',dpi=(254,254))
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'test.png');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#mixed53')
 t.select_option('#shape56','trace');t.fill('#gap53','2');t.fill('#qty53','24')
 t.select_option('#detail58','detail');t.check('#holes58')
 t.wait_for_selector('#canvas53')
 t.screenshot(path='/tmp/detail58.png')
 for mode in ['sheet','roll']:
  if mode=='roll':
   t.select_option('#media55','roll');t.fill('#max55','230');t.wait_for_selector('#canvas53')
  for id in ['steps54','save53']:
   with t.expect_download() as f:t.click('#'+id)
   if mode=='sheet':f.value.save_as('/tmp/'+id+'-58.pdf')
   with m.open(f.value.path()) as pdf:
    if id=='steps54':
     cuts=[(p.rect,p.get_drawings()) for p in pdf]
     assert sum(len(paths) for _,paths in cuts)==48
    else:
     assert len(pdf)==len(cuts)
     for p,(bounds,paths) in zip(pdf,cuts):
      assert bounds==p.rect
      pix=p.get_pixmap()
      for hole,outer in zip(paths[::2],paths[1::2]):
       r=hole['rect']
       assert outer['rect'].contains(r)
       assert pix.pixel(int((r.x0+r.x1)/2),int((r.y0+r.y1)/2))==(255,255,255)
  t.uncheck('#holes58');t.wait_for_selector('#canvas53')
  with t.expect_download() as f:t.click('#steps54')
  with m.open(f.value.path()) as pdf:assert sum(len(p.get_drawings()) for p in pdf)==24
  t.check('#holes58')
