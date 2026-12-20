"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 pt=72/25.4
 with m.open() as src:
  for i,width in enumerate([148,10.5,148]):
   page=src.new_page(width=(width+6)*pt,height=216*pt)
   page.draw_rect(page.rect,fill=[(.02,.29,.38),(.96,.62,.21),(.06,.17,.26)][i],color=None)
   page.set_trimbox(m.Rect(3*pt,3*pt,(3+width)*pt,213*pt))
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
 t.fill('#pages65','200');t.fill('#spine65','2');t.fill('#bleed65','3')
 t.wait_for_timeout(700);print(t.inner_text('#message53'))
 t.screenshot(path='/tmp/cover65.png')
 t.wait_for_selector('#canvas53')
 for id in ['save53','proof54','csv53']:
  with t.expect_download() as f:t.click('#'+id)
  f.value.save_as('/tmp/'+id+'-65.'+('csv' if id=='csv53' else 'pdf'))
  if id=='csv53':assert 'Left spine,151.0000' in f.value.path().read_text()
  else:
   with m.open(f.value.path()) as pdf:
    page=pdf[0];assert abs(page.trimbox.width/pt-306.5)<.001
    assert abs(page.bleedbox.width/pt-312.5)<.001
    assert 'FIELD NOTES' in page.get_text()
    if id=='save53':count=len(page.get_drawings())
    else:assert len(page.get_drawings())==count+5
 t.select_option('#method65','gsm');t.wait_for_selector('#canvas53')
 t.select_option('#method65','fixed');t.fill('#fixed65','11')
 t.wait_for_timeout(400);assert t.is_disabled('#save53')
 t.fill('#fixed65','10.5');t.check('#rtl65');t.wait_for_selector('#canvas53')
 assert 'Front · Spine · Back' in t.inner_text('#page53')
 t.click('#mixed53');t.wait_for_selector('#settings53')
 t.click('#offset62');t.wait_for_selector('#settings62')
