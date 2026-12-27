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
