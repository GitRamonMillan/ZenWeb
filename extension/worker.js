chrome.action.onClicked.addListener(async ({id}) => {
  try {
    await chrome.action.setBadgeText({tabId:id, text:''})
    await chrome.action.setTitle({tabId:id, title:chrome.i18n.getMessage('openPlayer')})
    await chrome.scripting.executeScript({target:{tabId:id}, files:['exif-reader.js','player.js']})
  } catch {
    await chrome.action.setBadgeText({tabId:id, text:'!'})
    await chrome.action.setTitle({tabId:id, title:chrome.i18n.getMessage('unsupported')})
  }
})

// Use the extension's own database when Chrome hasn't loaded the storage permission.
async function databasePreference(key, value) {
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('ZenWebPreferences',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('sites')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('sites',value===undefined?'readonly':'readwrite')
      const store=tx.objectStore('sites')
      if (value!==undefined && value!==null) store.put(value,key)
      if (value===null) store.delete(key)
      const read=store.get(key)
      tx.oncomplete=()=>resolve(read.result)
      tx.onabort=()=>reject(tx.error || new Error('Transacción cancelada'))
    })
  } finally {
    db.close()
  }
}

async function preference(key,value,initial) {
  const local=chrome.storage?.local
  const change=value===initial ? null : value
  if (!local) return (await databasePreference(key,change)) ?? initial
  if (change===null) await local.remove(key)
  else if (change!==undefined) await local.set({[key]:change})
  return (await local.get(key))[key] ?? initial
}

// Keep rapid changes and immediate reopens in order, even after the player closes.
const pending=new Map()
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  const speed=message?.type==='zenweb.speed'
  if ((!speed && message?.type!=='zenweb.tall') || !sender.tab || !sender.url) return
  const hostname=new URL(sender.url).hostname
  const initial=speed ? 1 : false
  const valid=v=>speed ? Number.isFinite(v) && v>=.2 && v<=2 : typeof v==='boolean'
  if (!hostname || (message.value!==undefined && !valid(message.value))) return
  const key=(speed?'speed:':'tallPhotos:')+hostname
  const operation=(pending.get(key) || Promise.resolve()).then(()=>preference(key,message.value,initial))
  const done=operation.then(value=>{
    if (!valid(value)) value=initial
    reply(speed ? {rate:value} : {enabled:value})
  },error=>{
    console.warn('ZenWeb: preferencias',error)
    reply({error:error.message})
  })
  pending.set(key,done)
  done.finally(()=>{if (pending.get(key)===done) pending.delete(key)})
  return true
})
