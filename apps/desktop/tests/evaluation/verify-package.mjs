import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import * as asar from '@electron/asar'
const root=resolve(process.argv[2]??'.lumi-test-temp/phase-c-package/win-unpacked')
const archive=join(root,'resources','app.asar')
assert.ok(existsSync(archive),'package archive exists')
const executable=['LUMI.exe','desktop.exe'].find(name=>existsSync(join(root,name)))
assert.ok(executable,'Windows executable exists')
const entries=asar.listPackage(archive)
const paths=entries.map(p=>p.replace(/^[/\\]+/,'').replace(/\\/g,'/'))
const forbidden=/(?:^|\/)(?:\.lumi-[^/]+|tests|docs|lumi-ui-v1-backup|\.env(?:\.[^/]+)?|lumi-ai-v1\.json|LUMI-task-export[^/]*\.json)(?:\/|$)|\.(?:sqlite3?|db|gguf|onnx|wav|enc|lumibak)$/i
assert.deepEqual(paths.filter(p=>forbidden.test(p)&&!p.startsWith('node_modules/')),[])
assert.ok(paths.includes('out/main/index.js'))
assert.ok(paths.includes('out/renderer/index.html'))
for(const p of paths.filter(p=>/^out\/.*\.(?:js|html|css)$/.test(p))){
 const s=asar.extractFile(archive,join(...p.split(String.fromCharCode(47)))).toString('utf8')
 assert.ok(!/(?:AQ\.[A-Za-z0-9_-]{35,}|AIza[A-Za-z0-9_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(s),'Potential secret in '+p)
}
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)])}
const allowedModels=new Set(['resources/clip-vision.onnx','resources/u2netp.onnx'])
const bad=walk(root).filter(p=>{const relative=p.slice(root.length+1).replace(/\\/g,'/');return forbidden.test(relative)&&!relative.startsWith('resources/app.asar.unpacked/node_modules/')&&!allowedModels.has(relative)})
for(const relative of allowedModels){const packaged=join(root,relative);if(existsSync(packaged))assert.deepEqual(readFileSync(packaged),readFileSync(resolve(relative)),relative+' must match bundled public model')}
assert.deepEqual(bad,[])
console.log(JSON.stringify({archiveEntries:paths.length,archiveBytes:statSync(archive).size,secretPatternCheck:'pass',privateFileCheck:'pass',executable:join(root,executable)}))
