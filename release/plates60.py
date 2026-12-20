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
 for media in ['sheet','roll']:
  if media=='roll':
   t.select_option('#media55','roll');t.fill('#max55','230');t.wait_for_selector('#canvas53')
  for mode in ['art','white','varnish','both']:
   t.select_option('#output60',mode);t.wait_for_timeout(450)
   print(media,mode,t.inner_text('#message53'))
   if mode=='white' and media=='sheet':
    t.locator('#white60').scroll_into_view_if_needed();t.screenshot(path='/tmp/white60.png')
   with t.expect_download() as f:t.click('#save53')
   if media=='sheet':f.value.save_as('/tmp/'+mode+'60.pdf')
   with m.open(f.value.path()) as pdf:
    boxes=[p.rect for p in pdf]
    if mode=='art':ref=boxes
    assert boxes==ref
    if mode!='art':
     for p in pdf:
      obj=pdf.xref_object(p.xref)
      res=pdf.xref_get_key(p.xref,'Resources')
      if res[0]=='xref':obj=pdf.xref_object(int(res[1].split()[0]))
      assert '/Separation' in obj and '/OPM 1' in obj,obj[:500]
      if mode in ['white','both']:assert '/White' in obj
      if mode in ['varnish','both']:assert '/Varnish' in obj
      if mode!='both':assert not p.get_images()
      pix=p.get_pixmap()
      assert min(pix.samples)<200
 t.fill('#whiteName60','Varnish');t.wait_for_timeout(400)
 assert t.is_disabled('#save53')
 t.fill('#whiteName60','Spot1');t.wait_for_timeout(400)
 assert t.is_enabled('#save53')
