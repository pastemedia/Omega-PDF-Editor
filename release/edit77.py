from playwright.sync_api import sync_playwright,expect
import pymupdf as pdf,os,xml.etree.ElementTree as ET
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 t=b.new_page(viewport={'width':1380,'height':900})
 t.set_default_timeout(20000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto('http://127.0.0.1:8245',timeout=60000)
 expect(t.locator('#status')).to_contain_text('Ready')
 d=pdf.open();p=d.new_page(width=400,height=500)
 for y in [90,140]:p.insert_text((50,y),'Repeat',fontsize=20)
 p.insert_text((50,190),'Original',fontsize=20)
 p.insert_link({'kind':pdf.LINK_URI,'from':pdf.Rect(10,300,100,320),'uri':'https://example.org/'})
 t.set_input_files('#file',dict(name='text.pdf',mimeType='application/pdf',buffer=d.tobytes()))
 expect(t.locator('#name')).to_contain_text('text.pdf')
 t.click('#modify')
 def edit(y,start,end):
  box=t.locator('#page').bounding_box()
  z=box['width']/400
  t.mouse.dblclick(box['x']+70*z,box['y']+(y-6)*z)
  print(errors,t.locator('#selection42').text_content(),flush=True)
  expect(t.locator('#inline42')).to_have_value(start)
  t.fill('#inline42',end)
  t.keyboard.press('Enter')
  expect(t.locator('#inline42')).to_be_hidden()
 edit(140,'Repeat','Second')
 t.click('#undo')
 edit(140,'Repeat','Second')
 edit(190,'Original','Changed')
 with t.expect_download() as dl:t.eval_on_selector('#save','el=>el.click()')
 result=pdf.open(dl.value.path(),filetype='pdf')
 words=result[0].get_text().split()
 print(words,flush=True)
 assert result[0].get_links()[0]['uri']=='https://example.org/'
 assert abs(result[0].search_for('Second')[0].x0-50)<.5
 pix=result[0].get_pixmap(clip=pdf.Rect(50,120,140,145))
 assert min(pix.samples)<80
 assert sorted(words)==sorted(['Repeat','Second','Changed'])
 svg=b'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="red"/><text x="20" y="50">Hello</text></svg>'
 t.set_input_files('#file',dict(name='art.svg',mimeType='image/svg+xml',buffer=svg))
 expect(t.locator('#name')).to_contain_text('art.svg')
 t.click('#editSvg77')
 t.fill('#fields77 [name=fill]','green')
 t.click('#undoSvg77')
 expect(t.locator('#fields77 [name=fill]')).to_have_value('red')
 t.fill('#fields77 [name=fill]','blue')
 t.select_option('#objects77','1')
 t.fill('#fields77 [name=Text]','Edited & saved')
 with t.expect_download() as dl:t.click('#saveSvg77')
 root=ET.parse(dl.value.path()).getroot()
 assert root[0].get('fill')=='blue' and root[1].text=='Edited & saved'
 assert not errors,errors
 b.close()
