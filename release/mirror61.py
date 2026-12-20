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
 t.select_option('#preset61','dtf300')
 t.wait_for_selector('#canvas53')
 assert t.input_value('#output60')=='dtf' and t.is_checked('#mirror61')
 assert t.locator('#results53 button').count()==1
 print(t.inner_text('#message53'))
 t.screenshot(path='/tmp/mirror61.png')
 t.locator('#production61 summary').click()
 t.fill('#name61','My transfer')
 t.click('#store61')
 assert t.input_value('#preset61')=='user0'
 t.select_option('#preset61','uv');t.wait_for_selector('#canvas53')
 assert not t.is_checked('#mirror61') and t.input_value('#output60')=='both'
 t.reload();t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'test.png');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#mixed53');t.select_option('#shape56','trace')
 t.fill('#qty53','12');t.select_option('#preset61','user0');t.wait_for_selector('#canvas53')
 assert t.input_value('#qty53')=='12' and t.is_checked('#mirror61')
 import numpy as np
 for flag in [True,False]:
  t.set_checked('#mirror61',flag);t.wait_for_selector('#canvas53')
  for id in ['save53','steps54','csv53','proof54']:
   with t.expect_download() as f:t.click('#'+id)
   if id=='csv53':
    rows=list(csv.reader(f.value.path().read_text().splitlines()))[1:]
    if flag:mirrored=rows
    else:
     for a,b in zip(mirrored,rows):
      assert abs(float(a[4])+float(b[4])+float(a[6])-300)<.001 and a[-1]=='Yes'
    continue
   f.value.save_as('/tmp/'+id+str(flag)+'61.pdf')
 for id in ['save53','steps54','proof54']:
  with m.open('/tmp/'+id+'True61.pdf') as a,m.open('/tmp/'+id+'False61.pdf') as b:
   assert len(a)==len(b)
   for p,q in zip(a,b):
    def image(page):
     pix=page.get_pixmap(matrix=m.Matrix(1200/page.rect.width,2))
     return np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3).astype(float)
    diff=np.abs(image(p)[:,::-1]-image(q))
    print(id,diff.mean());assert diff.mean()<2
