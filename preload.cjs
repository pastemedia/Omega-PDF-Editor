const {ipcRenderer,contextBridge}=require('electron')
const queue=[]
let receive
ipcRenderer.on('open-pdf',(_,name,bytes)=>{
 if(receive)receive(name,bytes)
 else queue.push([name,bytes])
})
contextBridge.exposeInMainWorld('desktopPDF',{tiff:(op,data)=>ipcRenderer.invoke('tiff-stream',op,data),listen(fn){
 if(receive)return
 receive=(...args)=>Promise.resolve().then(()=>fn(...args)).finally(()=>ipcRenderer.send('opened-pdf'))
 for(const item of queue.splice(0))receive(...item)
}})
