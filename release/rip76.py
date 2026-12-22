# SPDX-License-Identifier: AGPL-3.0-or-later
# Run against the local app on port 8245 with Chromium and Pillow.
import os,tempfile
import pymupdf as pdf
from PIL import Image
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as w,tempfile.TemporaryDirectory() as tmp:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 t=b.new_page(viewport={'width':1440,'height':900})
 t.on('pageerror',lambda e:print(e))
 t.goto('http://127.0.0.1:8245')
 expect(t.locator('#status')).to_contain_text('Ready')
 d=pdf.open()
 p=d.new_page(width=600,height=360)
 p.draw_rect((0,0,300,360),fill=(1,0,0))
 t.set_input_files('#file',dict(name='flex.pdf',mimeType='application/pdf',buffer=d.tobytes()))
 expect(t.locator('#name')).to_contain_text('flex.pdf')
 t.eval_on_selector('#exportMenu','el=>el.click()')
 t.select_option('#format','tiff')
 t.check('#rip76')
 t.select_option('#outputDpi','72')
 t.select_option('#size38','custom')
 t.select_option('#unit38','in')
 t.fill('#width38','60')
 t.fill('#height38','36')
 expect(t.locator('#estimate37')).to_contain_text('4320 × 2592')
 for mode in ('rgb','cmyk'):
  t.select_option('#colour37',mode)
  with t.expect_download() as dl:t.click('#runExport')
  assert dl.value.suggested_filename.endswith('.tif')
  dest=tmp+'/job.tif'
  dl.value.save_as(dest)
  with Image.open(dest) as im:
   im.load()
   assert im.size==(4320,2592) and im.info['dpi']==(72,72)
   assert im.mode==mode.upper() and im.n_frames==1
   assert im.tag_v2[259]==1 and len(im.tag_v2[273])==1
   if mode=='rgb':assert im.getpixel((100,100))==(255,0,0)
  expect(t.locator('#zip37')).to_be_disabled()
 t.uncheck('#rip76')
 expect(t.locator('#zip37')).to_have_value('deflate')
 expect(t.locator('#layout37')).to_have_value('combined')
 b.close()
