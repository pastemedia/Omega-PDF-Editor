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
 def menu(name):
  t.click('#fileBtn49')
  return t.locator('#fileMenu49 button',has_text=name)
 assert menu('Save As').is_disabled()
 with t.expect_file_chooser() as f:t.locator('#fileMenu49 button').first.click()
 f.value.set_files(root/'Pages38.pdf')
 t.wait_for_selector('#previews canvas')
 t.on('dialog',lambda dlg:dlg.accept())
 for width in [960,1440]:
  t.set_viewport_size(dict(width=width,height=800))
  item=menu('Compress')
  t.screenshot(path=str(root/f'file{width}.png'))
  item.click()
  assert t.input_value('#format')=='pdf'
  t.click('#conversionClose')
 menu('Compress').click()
 with t.expect_download(timeout=30000) as dl:t.click('#runExport')
 with m.open(dl.value.path()) as doc:assert len(doc)==8 and not doc[0].get_text().strip()
 t.click('#conversionClose')
 for name in ['Optimize','Save As','Save Flattened']:
  with t.expect_download() as dl:menu(name).click()
  with m.open(dl.value.path()) as doc:
   assert len(doc)==8 and doc[0].get_text().strip()=='1'
  print(dl.value.suggested_filename)
 menu('Close Document').click()
 assert t.is_visible('#start')
 t.set_input_files('#file',root/'Pages38.pdf');t.wait_for_selector('#previews canvas')
 t.click('#pages');t.click('#addBlank');t.click('#pages')
 assert '•' in t.inner_text('#tabs')
 t.evaluate("window.desktopPDF={savePDF:async()=>null}")
 t.keyboard.press('Control+Shift+s')
 t.locator('#status',has_text='Save cancelled').wait_for()
 assert '•' in t.inner_text('#tabs')
 t.evaluate("window.desktopPDF.savePDF=async()=> 'Saved.pdf'")
 t.keyboard.press('Control+s')
 t.locator('#tabs',has_text='Saved.pdf').wait_for()
 assert '•' not in t.inner_text('#tabs')
