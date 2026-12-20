// Static checks for application sources, local module paths and release versions.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
if(!vm.SourceTextModule){
 execFileSync(process.execPath,['--experimental-vm-modules',process.argv[1]],{stdio:'inherit'})
 process.exit(0)
}
const read=p=>fs.readFileSync(p,'utf8')
const v=JSON.parse(read('package.json')).version
const lock=JSON.parse(read('package-lock.json'))
assert.equal(lock.version,v)
assert.equal(lock.packages[''].version,v)
assert.ok(read('index.html').includes('Version '+v))
assert.ok(read('release/setup.nsi').includes('VIProductVersion "'+v+'.0"'))
assert.ok(read('release/brand.mjs').includes(v.replaceAll('.',',')+',0,1033'))
let count=0
for(const p of fs.readdirSync('.',{recursive:true})){
 if(!/\.[cm]?js$/.test(p)||p.startsWith('node_modules/'))continue
 const source=read(p)
 if(p.endsWith('.cjs'))new vm.Script(source,{filename:p})
 else{
  const mod=new vm.SourceTextModule(source,{identifier:p})
  for(const spec of mod.dependencySpecifiers)if(spec.startsWith('.'))assert.ok(fs.existsSync(path.resolve(path.dirname(p),spec)),spec)
 }
 count++
}
console.log(count,'JavaScript files parsed. Release metadata and relative imports verified.')
const api=read('preload.cjs'),main=read('main.cjs')
const methods=(data,re)=>[...data.matchAll(re)].map(x=>x[1]).sort()
assert.deepEqual(methods(api,/ipcRenderer\.invoke\('([^']+)'/g),methods(main,/ipcMain\.handle\('([^']+)'/g))
const ids=methods(read('index.html'),/\sid=["']?([\w-]+)/g)
assert.equal(new Set(ids).size,ids.length)
console.log(ids.length,'unique HTML IDs. Preload and desktop request handlers matched.')
