import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import * as asar from '@electron/asar'
const root=resolve(process.argv[2]??'.lumi-test-temp/phase-c-package/win-unpacked')
const archive=join(root,'resources','app.asar')
assert.ok(existsSync(archive),'package archive exists')
assert.ok(existsSync(join(root,'desktop.exe')),'Windows executable exists')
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
const bad=walk(root).filter(p=>forbidden.test(p.slice(root.length+1).replace(/\\/g,'/'))&&!p.includes('node_modules'))
assert.deepEqual(bad,[])
console.log(JSON.stringify({archiveEntries:paths.length,archiveBytes:statSync(archive).size,secretPatternCheck:'pass',privateFileCheck:'pass',executable:join(root,'desktop.exe')}))
