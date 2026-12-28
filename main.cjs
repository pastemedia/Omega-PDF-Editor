// SPDX-License-Identifier: AGPL-3.0-or-later
const {app,BrowserWindow,protocol,dialog,session,shell}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
const fsSync=require('node:fs')
const {Readable}=require('node:stream')
const openedFiles=new Map()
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
function closeOpened(token){
 const entry=openedFiles.get(token)
 if(!entry)return
 openedFiles.delete(token)
 if(entry.handle){
  const h=entry.handle;entry.handle=null
  h.close().catch(()=>{})
 }
}
async function deliver(){
 if(!ready||sending||awaitingOpen)return
 sending=true
 try{
 while(pending.length&&ready&&!awaitingOpen&&!win.isDestroyed()){
 const {file,combine}=pending.shift()
 try{
 const info=await fs.stat(file)
 const maxOpen=/\.tiff?$/i.test(file)?4*1024*1024*1024:1024*1024*1024
 if(!info.isFile()||info.size>maxOpen)throw Error(/\.tiff?$/i.test(file)?'Open local TIFF files up to 4 GB from Explorer.':'Open local files up to 1 GB from Explorer.')
 const now=Date.now()
 for(const [k,v] of openedFiles)if(now-v.ts>15*60*1000)closeOpened(k)
 const token=require('node:crypto').randomUUID()
 openedFiles.set(token,{file,size:info.size,ts:now,handle:null})
 if(win.isDestroyed()){closeOpened(token);return}
 win.webContents.send('open-pdf',path.basename(file),{token,size:info.size},combine)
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
 if(url.host==='app'&&key.startsWith('.opened/')){
  const token=key.slice(8)
  if(req.method==='DELETE'){
   closeOpened(token)
   return new Response(null,{status:204})
  }
  const entry=openedFiles.get(token)
  if(!entry)return new Response(null,{status:404})
  const range=req.headers.get('range')
  if(range){
   const m=/^bytes=(\d+)-(\d*)$/.exec(range)
   if(!m)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+entry.size}})
   const start=Number(m[1])
   const end=m[2]?Math.min(entry.size-1,Number(m[2])):entry.size-1
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=entry.size){
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+entry.size}})
   }
   try{
    if(!entry.handle)entry.handle=await fs.open(entry.file,'r')
    const len=end-start+1
    const buf=Buffer.allocUnsafe(len)
    let pos=0
    while(pos<len){
     const {bytesRead}=await entry.handle.read(buf,pos,len-pos,start+pos)
     if(bytesRead<=0)break
     pos+=bytesRead
    }
    const body=pos===len?buf:buf.subarray(0,pos)
    return new Response(body,{
     status:206,
     headers:{
      'Content-Type':'application/octet-stream',
      'Accept-Ranges':'bytes',
      'Content-Range':`bytes ${start}-${start+pos-1}/${entry.size}`,
      'Content-Length':String(pos)
     }
    })
   }catch{return new Response(null,{status:404})}
  }
  const file=entry.file,size=entry.size
  closeOpened(token)
  try{
   return new Response(Readable.toWeb(fsSync.createReadStream(file,{highWaterMark:4*1024*1024})),{
    headers:{'Content-Type':'application/octet-stream','Content-Length':String(size),'Accept-Ranges':'bytes'}
   })
  }catch{return new Response(null,{status:404})}
 }
 const mime={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',wasm:'application/wasm',svg:'image/svg+xml',gz:'application/octet-stream'}[path.extname(key).slice(1)]
 if(url.host!=='app'||typeof mime!=='string'||!/^[A-Za-z0-9_./-]+$/.test(key)||key.includes('..'))return new Response(null,{status:403})
 try{return new Response(await fs.readFile(path.join(__dirname,key)),{headers:{'Content-Type':mime}})}
 catch{return new Response(null,{status:404})}
 })
 win=new BrowserWindow({width:1400,height:900,minWidth:960,minHeight:640,autoHideMenuBar:true,backgroundColor:'#f6f7f9',icon:path.join(__dirname,'omega.ico'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,spellcheck:false}})
 // A cancelled close must not destroy a running export.
 win.on('close',event=>{
  if(output||writing||savingPDF){
   event.preventDefault()
   dialog.showMessageBoxSync(win,{message:'Finish saving or exporting before closing.'})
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
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame||
    event.senderFrame.url!=='omega://app/index.html'||writing)throw Error('Invalid export request.')
 writing=true
 try{
  if(op==='abort')return await discard()
  if(op==='begin'){
   if(output||typeof data!=='string'||!/^[-_ .\p{L}\p{N}]+\.tiff?$/u.test(data))throw Error('Invalid TIFF name.')
   const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Save TIFF',defaultPath:data,filters:[{name:'TIFF',extensions:data.endsWith('.tif')?['tif','tiff']:['tiff','tif']}]})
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
const REPO_URL='https://github.com/pastemedia/Omega-PDF-Editor'
const REPO_RELEASES=REPO_URL+'/releases'
const isRepoUrl=(u,base)=>typeof u==='string'&&(u===base||u.startsWith(base+'/'))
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
 return {version:app.getVersion(),electron:process.versions.electron,node:process.versions.node,repo:REPO_URL,releases:REPO_RELEASES}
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
   htmlUrl:isRepoUrl(data.html_url,REPO_RELEASES)?data.html_url:REPO_RELEASES,
   downloadUrl:exe&&isRepoUrl(exe.browser_download_url,REPO_RELEASES)?exe.browser_download_url:null,
   assetName:exe?String(exe.name):null,
   assetSize:exe?Number(exe.size)||0:0
  }
 }finally{clearTimeout(timer)}
})
ipcMain.handle('open-release',async(event,url)=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 const target=isRepoUrl(url,REPO_URL)?url:REPO_RELEASES
 await shell.openExternal(target)
 return true
})
app.on('web-contents-created',(_,wc)=>{
 wc.on('render-process-gone',()=>{
  if(wc!==win?.webContents)return
  ready=awaitingOpen=false
  for(const k of [...openedFiles.keys()])closeOpened(k)
  void discard()
 })
})


ipcMain.handle('eci-reference',async(event,code)=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid request.')
 return require('./eci.cjs').reference(code,(url,opts)=>session.fromPartition('eci-reference').fetch(url,{...opts,credentials:'omit'}))
})

// Use the current user's certificate provider. Only public certs and CMS leave Windows.
let dscBusy=false,dscScriptEncoded=null
ipcMain.handle('windows-dsc',async(event,op,id,bytes,extra=[])=>{
 if(process.platform!=='win32'||event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame||
    event.senderFrame.url!=='omega://app/index.html'||dscBusy)throw Error('Windows DSC unavailable or busy.')
 if(!['list','sign','trust'].includes(op))throw Error('Unknown certificate action.')
 const cert=b=>b instanceof Uint8Array&&b.length>0&&b.length<=65536
 if(op==='trust'&&(!cert(bytes)||!Array.isArray(extra)||extra.length>32||!extra.every(cert)))throw Error('Unsupported certificate set.')
 if(op==='sign'&&(typeof id!=='string'||!/^[0-9A-F]{40}$/.test(id)||!(bytes instanceof Uint8Array)||bytes.length===0||bytes.length>512*1024*1024||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-'))throw Error('Invalid DSC request or PDF exceeds 512 MB.')
 dscBusy=true
 let tempFile=null
 try{
  if(op==='sign'){
   const reply=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Sign PDF'],defaultId:0,cancelId:0,message:'Use your Windows certificate to sign this PDF?',detail:'Certificate thumbprint: '+id+'\nOnly enter your PIN in the token provider window.'})
   if(reply.response!==1)throw Error('Signing cancelled.')
  }
  if(!dscScriptEncoded){
   const script=await fs.readFile(path.join(__dirname,'signing','windows.ps1'),'utf8')
   dscScriptEncoded=Buffer.from(script,'utf16le').toString('base64')
  }
  const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const encode=b=>Buffer.from(b).toString('base64')
  const request={op}
  if(op==='sign'){
   tempFile=path.join(require('node:os').tmpdir(),'.omega-dsc-'+require('node:crypto').randomUUID()+'.bin')
   const handle=await fs.open(tempFile,'wx',0o600)
   try{await handle.writeFile(bytes)}finally{await handle.close()}
   request.id=id
   request.file=tempFile
  }else if(op==='trust'){
   request.bytes=encode(bytes)
   request.extra=extra.map(encode)
  }
  return await new Promise((resolve,reject)=>{
   const child=require('node:child_process').execFile(exe,['-NoProfile','-NonInteractive','-EncodedCommand',dscScriptEncoded],{windowsHide:true,timeout:180000,maxBuffer:2097152},(error,out,errOut)=>{
    if(error){
     const detail=String(errOut||'').replace(/[\x00-\x1f]+/g,' ').trim().slice(0,240)
     return reject(Error('Windows certificate service failed or timed out.'+(detail?' '+detail:' Check PowerShell and the token driver.')))
    }
    try{
     const result=JSON.parse(out.trim())
     if(result.error)return reject(Error(result.error))
     resolve(op==='sign'?new Uint8Array(Buffer.from(result.cms,'base64')):result)
    }catch{reject(Error('Unexpected certificate provider response.'))}
   })
   child.stdin.on('error',reject)
   child.stdin.end(JSON.stringify(request)+'\n')
  })
 }finally{
  if(tempFile)await fs.unlink(tempFile).catch(()=>{})
  dscBusy=false
 }
})

let savingPDF=false
ipcMain.handle('save-pdf-as',async(event,name,bytes)=>{
 if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame||
    event.senderFrame.url!=='omega://app/index.html'||typeof name!=='string'||
    !(bytes instanceof Uint8Array)||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw Error('Invalid PDF save request.')
 if(savingPDF)throw Error('A PDF is already being saved.')
 savingPDF=true
 try{
  const base=path.parse(name).name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,160)||'Document'
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Save PDF As',defaultPath:base+'.pdf',filters:[{name:'PDF document',extensions:['pdf']}]})
  if(canceled||!filePath)return null
  if(path.extname(filePath).toLowerCase()!=='.pdf')throw Error('Choose a PDF filename.')
  const temp=path.join(path.dirname(filePath),'.omega-'+require('node:crypto').randomUUID()+'.tmp')
  const handle=await fs.open(temp,'wx')
  try{
   try{await handle.writeFile(bytes);await handle.sync()}finally{await handle.close()}
   await fs.rename(temp,filePath)
  }catch(e){await fs.unlink(temp).catch(()=>{});throw e}
  return path.basename(filePath)
 }finally{savingPDF=false}
})
