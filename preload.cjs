const {ipcRenderer,contextBridge}=require('electron')
const queue=[]
let receive
ipcRenderer.on('open-pdf',(_,name,bytes,combine)=>{
 if(receive)receive(name,bytes,combine)
 else queue.push([name,bytes,combine])
})
contextBridge.exposeInMainWorld('desktopPDF',{
 savePDF:(name,bytes)=>ipcRenderer.invoke('save-pdf-as',name,bytes),
 dsc:(op,id,bytes,extra)=>ipcRenderer.invoke('windows-dsc',op,id,bytes,extra),
 reference:code=>ipcRenderer.invoke('eci-reference',code),
 tiff:(op,data)=>ipcRenderer.invoke('tiff-stream',op,data),
 appInfo:()=>ipcRenderer.invoke('app-info'),
 checkUpdate:()=>ipcRenderer.invoke('check-update'),
 openRelease:url=>ipcRenderer.invoke('open-release',url),
 listen(fn){
  if(receive)return
  receive=(...args)=>Promise.resolve().then(()=>fn(...args)).finally(()=>ipcRenderer.send('opened-pdf'))
  for(const item of queue.splice(0))receive(...item)
 }
})
