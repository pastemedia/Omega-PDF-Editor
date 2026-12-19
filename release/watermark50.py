# Serve Omega on localhost:8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright
import pymupdf as m
import tempfile, os
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as w:
 root=Path(tmp)
 for name,n in [('Pages38.pdf',8),('Fruit34.pdf',3)]:
  with m.open() as d:
   for i in range(n):
    p=d.new_page();p.insert_text((40,80),'OMEGA PRESS    |    Proof '+str(i+1),fontsize=19);p.set_rotation(90*(i%4))
   d.save(root/name)
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1400,'height':900});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Pages38.pdf');t.wait_for_selector('#previews canvas')
 def openmark():
  t.click('#fileBtn49');t.locator('#fileMenu49 button',has_text='Watermark').click()
 def drag(id,x,y):
  r=t.locator('#'+id).bounding_box()
  a,b=r['x']+r['width']/2,r['y']+r['height']/2
  t.mouse.move(a,b);t.mouse.down();t.mouse.move(a+x,b+y,steps=6);t.mouse.up()
 def output():
  with t.expect_download() as dl:t.click('#save')
  return m.open(dl.value.path())
 openmark();t.fill('#wmText','CONFIDENTIAL')
 drag('wmPreview',12,45);drag('wmResize',23,0);drag('wmRotate',8,2)
 print(t.input_value('#wmWidth'),t.input_value('#wmAngle'))
 assert t.input_value('#wmWidth')!='55' and t.input_value('#wmAngle')!='-30'
 t.check('#all');t.locator('#wmOpacity').press('ArrowRight')
 assert t.input_value('#wmOpacity')=='31'
 t.screenshot(path=str(root/'preview.png'))
 t.click('#apply');print(t.inner_text('#status'))
 with output() as d:
  for p in d:
   assert 'CONFIDENTIAL' in p.get_text(),p.get_text()
   assert 'OMEGA' in p.get_text()
   pix=p.get_pixmap()
   assert any(pix.pixel(x,y)[0]<245 for x in range(100,pix.width-100,6) for y in range(150,pix.height-150,6))
 t.click('#undo')
 openmark();t.uncheck('#all');t.select_option('#wmKind',label='Image')
 from PIL import Image
 Image.new('RGBA',(120,60),(255,0,0,180)).save(root/'logo.png')
 t.set_input_files('#wmImage',root/'logo.png');t.wait_for_selector('#wmPreview')
 t.click('#wmCenter');t.click('#apply');print(t.inner_text('#status'))
 with output() as d:
  assert d[0].get_images() and not d[1].get_images()
  assert 'CONFIDENTIAL' not in d[0].get_text()
  assert 190<d[0].get_pixmap().pixel(297,421)[1]<215
