const fs = require('node:fs')
const assert = require('node:assert/strict')
const manifest = require('../extension/manifest.json')
assert.equal(manifest.manifest_version, 3)
assert.equal(manifest.background.service_worker, 'worker.js')
assert.equal(manifest.default_locale, 'en')
for (const icons of [manifest.icons, manifest.action.default_icon]) {
  for (const [size, file] of Object.entries(icons)) {
    const bytes = fs.readFileSync(file)
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
    for (const offset of [16, 20]) assert.equal(bytes.readUInt32BE(offset), Number(size))
  }
}
assert(manifest.icons['128'])
const keys = [...JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)].map(m => m[1])
for (const file of ['player.js','worker.js']) {
  for (const match of fs.readFileSync(file,'utf8').matchAll(/i18n\.getMessage\('([\w]+)'/g)) keys.push(match[1])
}
for (const locale of ['en','es']) {
  const translations = JSON.parse(fs.readFileSync('_locales/'+locale+'/messages.json'))
  for (const key of keys) assert(translations[key]?.message.trim(), locale+' '+key)
  assert(translations.description.message.length <= 132)
}
console.log(manifest.name, manifest.version, '✓ ES / EN')
