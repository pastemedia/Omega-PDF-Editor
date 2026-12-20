"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 pt=72/25.4
 with m.open() as src:
  for i,width in enumerate([143,15.5,143]):
   page=src.new_page(width=(width+6)*pt,height=222*pt)
   page.draw_rect(page.rect,fill=[(.02,.29,.38),(.96,.62,.21),(.06,.17,.26)][i],color=None)
   page.set_trimbox(m.Rect(3*pt,3*pt,(3+width)*pt,219*pt))
   if i==0:
    page.insert_text((42,120),'FIELD NOTES',fontsize=40,color=(1,1,1))
    page.insert_text((44,152),'A GUIDE TO PAPER AND PRINT',fontsize=14,color=(1,.8,.5))
    for j in range(7):page.draw_circle((218,380),24+j*20,color=(.55,.9,.8),width=3)
   if i==2:page.insert_text((44,550),'OMEGA   /   PRINT SERIES     01',fontsize=12,color=(1,1,1))
   if i==1:page.insert_text((27,270),'FIELD NOTES',rotate=90,fontsize=13)
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.click('#impose');t.click('#coverTab65')
 t.select_option('#binding66','case');t.fill('#pages65','200');t.fill('#bleed65','3')
 t.wait_for_selector('#canvas53')
 with t.expect_download() as f:t.click('#save53')
 with m.open(f.value.path()) as pdf:assert not pdf[0].get_text()
 f.value.save_as('/tmp/template66.pdf')
 t.select_option('#art66','parts');t.fill('#spine65','2')
 for k,v in zip('CMYK',[85,45,25,35]):t.fill('#'+k+'66',str(v))
 t.wait_for_timeout(600);print(t.inner_text('#message53'));t.wait_for_selector('#canvas53')
 t.locator('#settings65').evaluate('e=>e.scrollTop=0')
 t.screenshot(path='/tmp/case66.png')
 for id in ['save53','proof54','csv53']:
  with t.expect_download() as f:t.click('#'+id)
  f.value.save_as('/tmp/'+id+'-66.'+('csv' if id=='csv53' else 'pdf'))
  if id=='csv53':assert 'Cover board,2,143,216' in f.value.path().read_text()
  else:
   with m.open(f.value.path()) as pdf:
    page=pdf[0];assert abs(page.trimbox.width/pt-353.5)<.001
    assert abs(page.bleedbox.height/pt-258)<.001
    assert 'FIELD NOTES' in page.get_text()
    if id=='save53':count=len(page.get_drawings())
    else:assert len(page.get_drawings())==count+12
 t.fill('#joint66','10');t.wait_for_timeout(350);assert t.is_disabled('#save53')
 t.click('#offset62');assert t.is_visible('#proof54')
