"""Run against localhost:8245. Check primary and secondary pending marks."""
import os,tempfile
from pathlib import Path
import pymupdf as m
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
 root=Path(tmp)
 for f in ['clean','marked']:
  with m.open() as src:
   page=src.new_page()
   page.insert_text((30,45),'Private')
   if f=='marked':page.add_redact_annot((20,20,100,55))
   src.save(root/(f+'.pdf'))
 browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=browser.new_page()
 t.set_default_timeout(30000)
 t.goto('http://127.0.0.1:8245')
 t.locator('#status',has_text='Ready').wait_for(state='attached')
 for name in ['clean','marked']:
  t.set_input_files('#file',root/(name+'.pdf'))
  t.locator('#name',has_text=name).wait_for(state='attached')
  t.click('#toolboxOpen')
  t.set_input_files('#tbDiffFile',root/'marked.pdf')
  t.click('#tbDiffHighlight')
  t.locator('#tbStatus',has_text='Pending redactions').wait_for(state='attached')
  if name=='marked':
   for id in ('tbRunCompress','tbRunPoster','tbSplitSize','tbRunSig'):
    t.locator('#tbStatus').evaluate("e=>e.textContent=''")
    t.click('#'+id)
    t.locator('#tbStatus',has_text='Pending redactions').wait_for(state='attached')
  t.click('#toolboxClose')
  if name=='marked':
   t.click('#impose')
   for choice in ['mixed53','offset62','coverTab65']:
    t.click('#'+choice)
    assert t.is_hidden('#nest53')
    assert 'Pending redactions' in t.inner_text('#plan')
 browser.close()
