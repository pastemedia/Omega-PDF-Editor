// SPDX-License-Identifier: AGPL-3.0-or-later
const {app,BrowserWindow,protocol,dialog,session,shell}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
protocol.registerSchemesAsPrivileged([{scheme:'omega',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}])
const pending=[]
let win,ready=false,sending=false,awaitingOpen=false
function enqueue(argv,cwd){
 const combine=argv.includes('--omega-combine')
 for(const arg of argv){
  if(typeof arg!=='string'||arg.startsWith('-')||!/\.(pdf|jpe?g|jpe|jfif|png|tiff?|bmp|gif|webp|avif|svg|ico|cur)$/i.test(arg))continue
  const file=path.resolve(cwd,arg)
  if(!file.startsWith('\\\\'))pending.push({file,combine})
 }
 deliver()
}
async function deliver(){
 if(!ready||sending||awaitingOpen)return
 sending=true
 try{
 while(pending.length&&ready&&!awaitingOpen&&!win.isDestroyed()){
 const {file,combine}=pending.shift()
 try{
 const info=await fs.stat(file)
 if(!info.isFile()||info.size>256*1024*1024)throw Error('Open local files up to 256 MB from Explorer.')
 const data=await fs.readFile(file)
 if(win.isDestroyed())return
 win.webContents.send('open-pdf',path.basename(file),data,combine)
 awaitingOpen=true
 }catch(e){dialog.showErrorBox('Unable to open file',e.message)}
 }
 }finally{sending=false}
}
const launchArgs=process.argv.slice(app.isPackaged?1:2)
if(!app.requestSingleInstanceLock({launchArgs}))app.quit()
else{
 enqueue(launchArgs,process.cwd())
 app.on('second-instance',(_,argv,cwd,extra)=>{
 if(win){if(win.isMinimized())win.restore();win.focus()}
 enqueue(extra?.launchArgs??argv.slice(app.isPackaged?1:2),cwd)
 })
 app.whenReady().then(()=>{
 app.setAppUserModelId('Omega.PressPDF')
 session.defaultSession.setPermissionCheckHandler(()=>false)
 session.defaultSession.setPermissionRequestHandler((wc,permission,callback)=>callback(false))
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true}))
 protocol.handle('omega',async req=>{
 const url=new URL(req.url),key=url.pathname.slice(1)
 const mime={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',wasm:'application/wasm',svg:'image/svg+xml',gz:'application/octet-stream'}[path.extname(key).slice(1)]
 if(url.host!=='app'||typeof mime!=='string'||!/^[A-Za-z0-9_./-]+$/.test(key)||key.includes('..'))return new Response(null,{status:403})
 try{return new Response(await fs.readFile(path.join(__dirname,key)),{headers:{'Content-Type':mime}})}
 catch{return new Response(null,{status:404})}
 })
 win=new BrowserWindow({width:1400,height:900,minWidth:960,minHeight:640,autoHideMenuBar:true,backgroundColor:'#f6f7f9',icon:path.join(__dirname,'omega.ico'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,spellcheck:false}})
 // A cancelled close must not destroy a running export.
 win.on('close',event=>{
  if(output||writing){
   event.preventDefault()
   dialog.showMessageBoxSync(win,{message:'Finish or cancel the TIFF export before closing.'})
  }
 })
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 win.webContents.on('will-prevent-unload',e=>{if(dialog.showMessageBoxSync(win,{buttons:['Keep editing','Close'],message:'Close editor? Check that you saved your edits.'})===1)e.preventDefault()})
 win.webContents.on('did-finish-load',()=>{ready=true;deliver()})
 win.loadURL('omega://app/index.html')
 })
 app.on('window-all-closed',()=>app.quit())
}

// Only the main process knows the user-selected destination. Stage alongside
// it so cancellation and write errors leave an existing file untouched.
const {ipcMain}=require('electron')
// Keep at most one Explorer PDF in flight, even when a modal is open.
ipcMain.on('opened-pdf',event=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)return
 awaitingOpen=false
 deliver()
})
let output,writing=false
async function discard(){
 const temp=output
 output=null
 if(temp){
  await temp.file.close().catch(()=>{})
  await fs.unlink(temp.path).catch(()=>{})
 }
}
ipcMain.handle('tiff-stream',async(event,op,data)=>{
 if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||
    event.senderFrame.url!=='omega://app/index.html'||writing)throw Error('Invalid export request.')
 writing=true
 try{
  if(op==='abort')return await discard()
  if(op==='begin'){
   if(output||typeof data!=='string'||!/^[-_ .\p{L}\p{N}]+\.tiff$/u.test(data))throw Error('Invalid TIFF name.')
   const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Save TIFF',defaultPath:data,filters:[{name:'TIFF',extensions:['tiff','tif']}]})
   if(canceled)return false
   if(!/\.tiff?$/i.test(filePath))throw Error('Choose a .tif or .tiff filename.')
   const temp=path.join(path.dirname(filePath),'.omega-'+require('node:crypto').randomUUID()+'.tmp')
   output={file:await fs.open(temp,'wx'),path:temp,dest:filePath}
   return true
  }
  if(!output||!(data instanceof Uint8Array))throw Error('Invalid TIFF stream.')
  if(op==='write')return await output.file.writeFile(data)
  if(op!=='finish'||data.length!==16)throw Error('Invalid TIFF header.')
  if((await output.file.write(data,0,16,0)).bytesWritten!==16)throw Error('Incomplete header.')
  await output.file.sync()
  await output.file.close()
  await fs.rename(output.path,output.dest)
  output=null
 }catch(e){await discard();throw e}
 finally{writing=false}
})
// Secure GitHub Releases update check (runs strictly in main process so renderer stays offline/sandboxed).
const REPO_RELEASES='https://github.com/pastemedia/Omega-PDF-Editor/releases'
function compareSemver(a,b){
 const pa=String(a||'0').replace(/^v/i,'').split('.').map(n=>parseInt(n,10)||0)
 const pb=String(b||'0').replace(/^v/i,'').split('.').map(n=>parseInt(n,10)||0)
 for(let i=0;i<3;i++){
  if((pa[i]||0)<(pb[i]||0))return -1
  if((pa[i]||0)>(pb[i]||0))return 1
 }
 return 0
}
ipcMain.handle('app-info',event=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 return {version:app.getVersion(),electron:process.versions.electron,node:process.versions.node,repo:'https://github.com/pastemedia/Omega-PDF-Editor',releases:REPO_RELEASES}
})
ipcMain.handle('check-update',async event=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000)
 try{
  const res=await fetch('https://api.github.com/repos/pastemedia/Omega-PDF-Editor/releases/latest',{
   headers:{Accept:'application/vnd.github+json','User-Agent':'OmegaPressPDF/'+app.getVersion()},
   signal:ctrl.signal
  })
  if(!res.ok)throw Error('GitHub returned HTTP '+res.status)
  const data=await res.json()
  const latest=String(data.tag_name||'').replace(/^v/i,'')
  const current=app.getVersion()
  const exe=(data.assets||[]).find(a=>typeof a.name==='string'&&/\.exe$/i.test(a.name))
  return {
   current,latest,
   hasUpdate:Boolean(latest&&compareSemver(current,latest)<0),
   name:String(data.name||data.tag_name||''),
   notes:String(data.body||'').slice(0,2500),
   publishedAt:String(data.published_at||'').slice(0,10),
   htmlUrl:typeof data.html_url==='string'&&data.html_url.startsWith(REPO_RELEASES)?data.html_url:REPO_RELEASES,
   downloadUrl:exe&&typeof exe.browser_download_url==='string'&&exe.browser_download_url.startsWith(REPO_RELEASES)?exe.browser_download_url:null,
   assetName:exe?String(exe.name):null,
   assetSize:exe?Number(exe.size)||0:0
  }
 }finally{clearTimeout(timer)}
})
ipcMain.handle('open-release',async(event,url)=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 const target=typeof url==='string'&&url.startsWith('https://github.com/pastemedia/Omega-PDF-Editor')?url:REPO_RELEASES
 await shell.openExternal(target)
 return true
})
app.on('web-contents-created',(_,wc)=>{
 wc.on('render-process-gone',()=>{
  if(wc!==win?.webContents)return
  ready=awaitingOpen=false
  void discard()
 })
})


ipcMain.handle('eci-reference',async(event,code)=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 return require('./eci.cjs').reference(code,(url,opts)=>session.fromPartition('eci-reference').fetch(url,{...opts,credentials:'omit'}))
})
