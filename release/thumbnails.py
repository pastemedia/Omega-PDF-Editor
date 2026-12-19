# SPDX-License-Identifier: AGPL-3.0-or-later
# Serve the app locally on port 8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright,expect
import pymupdf as m
import os
from tempfile import TemporaryDirectory
root = TemporaryDirectory()

q=m.open()
for i in range(8):
 p=q.new_page(width=170,height=210);p.insert_text((48,112),f'Page {i+1}',fontsize=22)
q.save(root.name+'/list44.pdf')
for _ in range(1492):q.fullcopy_page(0)
q.save(root.name+'/large42.pdf',garbage=3)
q.close()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 t=b.new_page(viewport={'width':1380,'height':900});t.set_default_timeout(5000)
 t.on('pageerror',lambda e:print('ERR',e));t.on('dialog',lambda d:d.accept())
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 def load(f):
  t.set_input_files('#file',root.name+'/'+f+'.pdf');t.locator('#name',has_text=f).wait_for(state='attached')
 def card(i,root='previews'):return t.locator(f'#{root} button[data-i="{i-1}"]')
 def output(id='#save'):
  with t.expect_download() as f:t.click(id)
  with m.open(f.value.path()) as d:return [(int(p.get_text().strip().split()[-1]),p.rotation) for p in d]
 def nums(id='#save'):return [i for i,r in output(id)]
 load('list44')
 card(1).click();card(3).click(modifiers=['Control']);expect(t.locator('#selected44')).to_have_text('2 selected')
 assert nums('#extract44')==[1,3]
 card(1).drag_to(card(4),target_position={'x':42,'y':130})
 print('drag',nums());assert nums()==[2,4,1,3,5,6,7,8]
 t.click('#rotate44');print('rotate',output());assert [r for i,r in output()]==[0,0,90,90,0,0,0,0]
 t.click('#delete44');assert nums()==[2,4,5,6,7,8]
 for _ in range(3):t.click('#undo')
 assert nums()==list(range(1,9))
 t.click('#pages');card(2).click();card(4).click(modifiers=['Shift'])
 t.select_option('#organize select.groupPicker','organizeGroup2')
 print('range',t.input_value('#range'));assert nums('#extract')==[2,3,4]
 t.select_option('#organize select.groupPicker','organizeGroup0')
 t.locator('#previews').evaluate('e=>e.scrollTop=0');t.wait_for_timeout(200)
 card(2).drag_to(card(1),target_position={'x':42,'y':35})
 print('range moved',t.input_value('#range'))
 t.click('#turn');t.click('#done');print(output());assert output()[:3]==[(2,90),(3,90),(4,90)]
 t.click('#pages');t.click('#all44');assert t.is_disabled('#remove')
 t.click('#clear44');t.click('#done')
 load('large42');card(1).click();t.keyboard.press('Shift+End');expect(t.locator('#selected44')).to_have_text('1500 selected');print('1500 selected',t.locator('#previews button').count())
 t.keyboard.press('Escape');assert t.is_hidden('#bar44')
 print('Thumbnail selection, reorder, rotation, extraction, undo and navigation passed.')
