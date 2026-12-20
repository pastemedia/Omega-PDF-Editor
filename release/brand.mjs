import * as R from 'resedit'
import fs from 'node:fs'
const exe=R.NtExecutable.from(fs.readFileSync('electron.exe'),{ignoreCert:true})
const resources=R.NtExecutableResource.from(exe)
const icons=R.Data.IconFile.from(fs.readFileSync('Omega/resources/app/omega.ico')).icons.map(i=>i.data)
for(const group of R.Resource.IconGroupEntry.fromEntries(resources.entries)){
 R.Resource.IconGroupEntry.replaceIconsForResource(resources.entries,group.id,group.lang,icons)
}
for(const v of R.Resource.VersionInfo.fromEntries(resources.entries)){
 v.setFileVersion(3,44,0,0,1033);v.setProductVersion(3,44,0,0,1033)
 for(const lang of v.getAllLanguagesForStringValues()){
 v.setStringValues(lang,{CompanyName:'Omega Press',ProductName:'Omega Press PDF',FileDescription:'Omega Press PDF',InternalName:'OmegaPress',OriginalFilename:'OmegaPress.exe'})
 }
 v.outputToResourceEntries(resources.entries)
}
resources.outputResource(exe)
fs.writeFileSync('Omega/OmegaPress.exe',new Uint8Array(exe.generate()))
