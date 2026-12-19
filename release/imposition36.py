"""Run against the app served at localhost:8245 with Playwright and PyMuPDF."""
import tempfile, os
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as m,csv
with tempfile.TemporaryDirectory() as directory, sync_playwright() as w:
 root=Path(directory)
 with m.open() as src:
  for n in range(3):
   src.new_page(width=144,height=144).insert_text((40,72),str(n+1))
  src.save(root/'Fruit34.pdf')
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 t=b.new_page(viewport={'width':1440,'height':960});t.set_default_timeout(6000);t.on('pageerror',lambda e:print('ERROR',e))
 t.goto('http://127.0.0.1:8245');t.locator('#status',has_text='Ready').wait_for(state='attached')
 t.set_input_files('#file',root/'Fruit34.pdf');t.wait_for_selector('#previews canvas')
 t.locator('#previews button').nth(2).click(modifiers=['Control'])
 t.click('#digital34')
 assert t.is_visible('#choices37') and not t.is_visible('#layout')
 for mode in ['grid','repeat','book','stack','labels']:
  t.click('#choices37 [data-mode="'+mode+'"]')
  assert t.input_value('#layout')==mode
 t.select_option('#scope47','range');t.fill('#range36','1,3')
 t.select_option('#preset34','38,38,oval')
 t.select_option('#pack34','mix');t.fill('#copies33','32')
 t.click('#best47');t.locator('#stocks47 button',has_text='A4').first.click()
 assert abs(float(t.input_value('#sw'))-210/25.4)<0.001
 t.select_option('#imposeUnit','cm');t.select_option('#imposeUnit','mm')
 assert sorted([float(t.input_value('#'+k)) for k in ['sw','sh']])==[210,297]
 with t.expect_download() as first:t.click('#makeSheet')
 first.value.save_as(root/'simple.pdf')
 t.click('#pro37')
 with t.expect_download() as other:t.click('#makeSheet')
 other.value.save_as(root/'advanced.pdf')
 with m.open(root/'simple.pdf') as a,m.open(root/'advanced.pdf') as b:
  assert len(a)==len(b)>0
  for x,y in zip(a,b):assert x.rect==y.rect and x.get_pixmap().samples==y.get_pixmap().samples
 t.fill('#gapY47','6');t.fill('#bleed34','1');t.select_option('#stock33','304.8,457.2')
 t.locator('summary',has_text='Saved setups').click();t.fill('#name36','Stickers');t.click('#save36')
 t.select_option('#stock33','210,297');t.click('#load36');assert t.input_value('#sw')=='304.8'
 t.check('#guides47');t.wait_for_timeout(500)
 print(t.inner_text('#plan'));t.screenshot(path=root/'pro36.png')
 for id in ['makeSheet','cut34','csv33','ticket36']:
  with t.expect_download() as f:t.click('#'+id)
  f.value.save_as(root/(id+'36'))
 rows=list(csv.DictReader(open(root/'csv3336')))
 assert len(rows)==64 and set(r['Source_page'] for r in rows)=={'1','3'}
 a=m.open(root/'makeSheet36',filetype='pdf');assert abs(a[0].rect.width-864)<.01
 assert len(a)==2
 t.fill('#range36','4');assert t.is_disabled('#makeSheet');t.fill('#range36','1-3')
 for width,height in [(960,640),(1280,720),(1440,900)]:
  t.set_viewport_size(dict(width=width,height=height))
  for mode in ['labels','book','stack','repeat','grid']:
   t.select_option('#layout',mode)
   t.evaluate("document.querySelectorAll('#config33 details').forEach(e=>e.open=true)")
   t.wait_for_timeout(200)
   assert not t.evaluate("""()=>{const issues=[];for(let el of document.querySelectorAll('#config33,#proof33,#config33 div,#bar33,#actions47'))if(el.clientWidth&&el.scrollWidth>el.clientWidth+2)issues.push(el.id||el.innerText.slice(0,20));return issues}""")
   if mode=='book' and width==960:
    t.locator('#bookProPanel').scroll_into_view_if_needed();t.screenshot(path=root/'book36.png')
