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
 g.polygon([(25,135),(135,25),(520,410),(410,520)],fill='#13537c')
 g.ellipse((100,100,200,200),fill='#f6ae42')
 g.ellipse((119,119,181,181),fill=(0,0,0,0))
 im.save(root/'test.png',dpi=(254,254))
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'test.png');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#mixed53')
 t.select_option('#shape56','trace');t.fill('#gap53','2');t.fill('#qty53','24')
 t.select_option('#detail58','detail');t.check('#holes58')
 t.fill('#qty53','40');t.select_option('#turn57','45')
 t.wait_for_selector('#canvas53')
 print(t.inner_text('#message53'))
 t.screenshot(path='/tmp/angles59.png')
 for mode in ['sheet','roll']:
  if mode=='roll':
   t.select_option('#media55','roll');t.fill('#max55','230');t.wait_for_selector('#canvas53')
  for id in ['csv53','steps54','save53']:
   with t.expect_download() as f:t.click('#'+id)
   if id=='csv53':
    rows=list(csv.reader(f.value.path().read_text().splitlines()))[1:]
    assert len(rows)==40 and any(int(r[-1])%90 for r in rows),rows[:1]
    continue
   if mode=='sheet':f.value.save_as('/tmp/'+id+'-59.pdf')
   with m.open(f.value.path()) as pdf:
    if id=='steps54':
     cuts=[(p.rect,p.get_drawings()) for p in pdf]
     assert sum(len(paths) for _,paths in cuts)==80
    else:
     assert len(pdf)==len(cuts)
     for n,(p,(bounds,paths)) in enumerate(zip(pdf,cuts)):
      assert bounds==p.rect
      pix=p.get_pixmap(matrix=m.Matrix(2,2))
      for row,hole,outer in zip([r for r in rows if int(r[0])==n+1],paths[::2],paths[1::2]):
       r=hole['rect'];box=outer['rect']
       assert box.contains(r)
       for v,expected in zip([box.x0,box.y0,box.width,box.height],row[4:8]):assert abs(v*25.4/72-float(expected))<0.2
       x,y=int(r.x0+r.x1),int(r.y0+r.y1)
       assert pix.pixel(x,y)==(255,255,255)
       assert pix.pixel(x+22,y)[0]>190 and pix.pixel(x+22,y)[2]<160
       assert pix.pixel(int(box.x0+box.x1),int(box.y0+box.y1))[0]<60
