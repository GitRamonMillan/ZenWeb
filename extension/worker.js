chrome.action.onClicked.addListener(async ({id}) => {
  try {
    await chrome.action.setBadgeText({tabId:id, text:''})
    await chrome.action.setTitle({tabId:id, title:'Reproducir con ZenWeb'})
    await chrome.scripting.executeScript({target:{tabId:id}, files:['exif-reader.js','player.js']})
  } catch {
    await chrome.action.setBadgeText({tabId:id, text:'!'})
    await chrome.action.setTitle({tabId:id, title:'Abre un artículo en una página web compatible'})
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
      if (value===true) store.put(true,key)
      if (value===false) store.delete(key)
      const read=store.get(key)
      tx.oncomplete=()=>resolve(read.result===true)
      tx.onabort=()=>reject(tx.error || new Error('Transacción cancelada'))
    })
  } finally {
    db.close()
  }
}

async function preference(hostname,value) {
  const key='tallPhotos:'+hostname
  const local=chrome.storage?.local
  if (!local) return databasePreference(key,value)
  if (value===true) await local.set({[key]:true})
  if (value===false) await local.remove(key)
  return (await local.get(key))[key]===true
}

chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if (message?.type!=='zenweb.tall' || !sender.tab || !sender.url) return
  const hostname=new URL(sender.url).hostname
  if (!hostname || (message.value!==undefined && typeof message.value!=='boolean')) return
  preference(hostname,message.value).then(enabled=>reply({enabled}),error=>{
    console.warn('ZenWeb: preferencias',error)
    reply({error:error.message})
  })
  return true
})
