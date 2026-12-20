# SPDX-License-Identifier: AGPL-3.0-or-later
# Serve the application on localhost port 8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright,expect
import pymupdf as m
from tempfile import TemporaryDirectory
import os
root=TemporaryDirectory()

q=m.open()
for i in range(3):
 p=q.new_page(width=612,height=792);p.insert_text((100,120),'Retained text');p.set_rotation(90 if i==1 else 0)
q.save(root.name+'/Test45.pdf')
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 t=b.new_page(viewport={'width':1350,'height':940});t.set_default_timeout(5000)
 t.on('pageerror',lambda e:print('ERR',e));t.on('dialog',lambda d:d.accept())
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root.name+'/Test45.pdf');t.locator('#name',has_text='Test45').wait_for(state='attached')
 def dims():
  with t.expect_download() as f:t.click('#save')
  with m.open(f.value.path()) as d:
   return [(round(p.rect.width,3),round(p.rect.height,3)) for p in d]
 t.select_option('#pageUnit','in');print(t.inner_text('#sizes'))
 t.locator('#previews button').nth(1).click(modifiers=['Control'])
 t.click('#modify')
 for key,val in zip(['Left','Top','Width','Height'],['.5','.5','6','4']):t.fill('#crop'+key,val)
 t.check('#cropMany');t.select_option('#cropUnit','mm');assert t.input_value('#cropWidth')=='152.4'
 t.select_option('#cropUnit','cm');assert t.input_value('#cropWidth')=='15.24'
 t.select_option('#cropUnit','in');t.click('#rulers')
 t.click('#apply');print(t.inner_text('#status'),dims());assert dims()==[(432,288),(432,288),(612,792)]
 t.click('#undo');assert dims()==[(612,792),(792,612),(612,792)]
 t.fill('#cropWidth','16');t.click('#apply');print(t.inner_text('#cropNote'));assert dims()[1]==(792,612)
 t.fill('#cropWidth','5');t.fill('#cropHeight','3');t.click('#cropCenter');t.click('#apply');assert dims()[1]==(360,216)
 t.click('#pages');t.select_option('#organize .groupPicker','organizeGroup3');t.fill('#width','10');t.select_option('#resizeUnit','cm');assert t.input_value('#width')=='25.4';t.click('#resize');t.click('#done');print(dims());assert dims()[1]==(720,432)
 print('passed')
