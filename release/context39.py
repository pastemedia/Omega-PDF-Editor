# Serve Omega on localhost:8245. Requires Playwright Chromium and PyMuPDF.
from playwright.sync_api import sync_playwright
import pymupdf as m
import tempfile, os
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as w:
 root=Path(tmp)
 for name,n in [('Pages38.pdf',8),('Fruit34.pdf',3)]:
  with m.open() as d:
   for i in range(n):d.new_page().insert_text((30,60),str(i+1))
   d.save(root/name)
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1100,'height':720});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Pages38.pdf');t.wait_for_selector('#previews canvas')
 t.on('dialog',lambda d:d.accept())
 def menu(i,root='#previews'):
  t.locator(root+' button[data-i="'+str(i)+'"]').click(button='right')
  t.wait_for_selector('#pageMenu39')
 def action(name):t.locator('#pageMenu39 button',has_text=name).click()
 t.locator('#previews button[data-i="1"]').click(modifiers=['Control'])
 menu(0);assert '2 pages' in t.inner_text('#pageMenu39')
 t.screenshot(path=root/'menu39.png')
 action('Rotate left');menu(1)
 with t.expect_download() as download:action('Extract to PDF')
 download.value.save_as(root/'out39.pdf')
 a=m.open(root/'out39.pdf');print('extracted',len(a),[p.rotation for p in a]);assert [p.rotation for p in a]==[270,270]
 menu(2);action('Insert blank');menu(3);action('Duplicate');menu(4);action('Delete')
 menu(1)
 with t.expect_file_chooser() as f:action('Insert files before')
 f.value.set_files(root/'Fruit34.pdf')
 t.wait_for_timeout(650);print(t.inner_text('#status'))
 t.click('#pages');menu(1,'#previews');action('Rotate right');menu(0,'#previews');action('Select all');menu(1,'#previews')
 print(t.inner_text('#pageMenu39'));assert '12 pages' in t.inner_text('#pageMenu39')
 assert t.locator('#pageMenu39 .danger39').is_disabled()
 action('Extract to new tab')
 print(t.inner_text('#tabs'))
