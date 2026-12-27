;(() => {
  if (globalThis.closeZenWeb) return globalThis.closeZenWeb()
  const root = ['.entry-content','.wp-block-post-content','[itemprop="articleBody"]','.post-content','article','main']
    .map(s => document.querySelector(s)).find(Boolean) || document.body
  const title = (root.closest('article')?.querySelector('h1') || document.querySelector('h1'))?.innerText.trim() || document.title
  function names(tag) {
    if (Array.isArray(tag)) return tag.map(names).filter(Boolean).join(', ')
    if (typeof tag==='string') return tag.replace(/\0/g,'').trim()
    return tag ? names(tag.description || tag.value) : ''
  }
  async function readMetadata(url,signal,fallback) {
    const response=await fetch(url,{signal,credentials:'omit',cache:'force-cache'})
    if (!response.ok || Number(response.headers.get('content-length'))>32000000) return ''
    const tags=ExifReader.load(await response.arrayBuffer(),{expanded:true})
    const {exif={},xmp,iptc,png}=tags
    const author=names(exif?.Artist) || names(xmp?.creator) || names(iptc?.['By-line']) ||
      names(exif?.XPAuthor) || names(png?.Author) || names(xmp?.Credit) || names(iptc?.Credit) || fallback
    const field=key=>names(exif[key]) || names(xmp?.[key])
    const model=field('Model'), make=field('Make')
    const camera=model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make,model].filter(Boolean).join(' ')
    const date=field('DateTimeOriginal').replace(/^(\d{4}):(\d{2}):(\d{2})/, '$3/$2/$1')
    const iso=field('ISOSpeedRatings') || field('PhotographicSensitivity') || field('ISO')
    const exposure=field('ExposureTime')
    const focal=parseFloat(field('FocalLength'))
    const settings=[Number.isFinite(focal) && Math.round(focal*100)/100+' mm',field('FNumber'),
      exposure && exposure.replace(/\s*s$/,'')+' s',iso && 'ISO '+iso].filter(Boolean).join(' · ')
    return [author,camera || field('LensModel'),settings,date].filter(Boolean).join('\n')
  }
  const blocks = []
  function imageSources(img) {
    const link=img.closest('a')?.href || ''
    const full=/\.(jpe?g|webp|avif|png|gif)(\?|#|$)/i.test(link) ? link : ''
    const urls=new Map()
    function addUrl(raw,width=0) {
      if (!raw) return
      let url
      try {url=new URL(raw,document.baseURI).href} catch {return}
      if (!/^(https?:|blob:|data:image\/)/i.test(url)) return
      urls.set(url,Math.max(width,urls.get(url)||0))
    }
    for (const url of [full,img.dataset.fullUrl,img.dataset.original,img.dataset.zoomImage]) addUrl(url)
    const variants=[]
    const picture=img.closest('picture')
    const sources=picture ? [...picture.querySelectorAll('source')].filter(s=>!s.media || matchMedia(s.media).matches) : []
    for (const node of [...sources,img]) {
      for (const set of [node.dataset.lazySrcset,node.dataset.srcset,node.srcset]) {
        if (!set) continue
        // A URL can contain commas, including in CDN resizing parameters.
        const pattern=/(?:^|[\s,]+)([^\s]+?)\s+([\d.]+)(w|x)(?=\s*,|\s*$)/gi
        for (const [,url,n,unit] of set.matchAll(pattern)) {
          const width=unit==='w' ? +n : +n*(img.naturalWidth || img.width || 1)
          if (width>0) variants.push({url,width})
        }
      }
    }
    variants.sort((a,b)=>b.width-a.width)
    for (const {url,width} of variants) addUrl(url,width)
    for (const url of [img.dataset.lazySrc,img.dataset.src,img.currentSrc,img.src]) addUrl(url)
    return [...urls].map(([url,width])=>({url,width}))
  }
  const seen = new Set()
  const blockLayout=root.querySelector('section.paragraph-block .content') &&
    root.querySelector('section.image-block img')
  const selector=blockLayout
    ? 'section.image-block img, section.heading-block :is(h2,h3,h4), section.paragraph-block .content, section.paragraph-block p'
    : 'h1,h2,h3,h4,p,li,img,figcaption,blockquote,pre'
  for (const el of root.querySelectorAll(selector)) {
    if (el.closest('nav,footer,aside,form,button,[hidden],[aria-hidden="true"],.jp-relatedposts,.related-posts,.comments,#comments,.sharedaddy,.avatar,.advertisement,.social-share,.entry-meta')) continue
    if (el.matches('img')) {
      const candidates=imageSources(el)
      if (!candidates.length || seen.has(candidates[0].url)) continue
      if (!el.dataset.src && el.width && el.width<96 && el.naturalWidth<200 &&
          !candidates.some(c=>c.width>=200) && candidates.length===1) continue
      const sources=candidates.map(c=>c.url)
      seen.add(sources[0])
      const figure=el.closest('figure')
      const author=figure?.querySelector('[itemprop="creator"],[itemprop="author"],[itemprop="creditText"]')
      const credit=el.dataset.author || el.dataset.photographer || el.dataset.credit ||
        figure?.dataset.credit || author?.getAttribute('content') || author?.textContent
      blocks.push({credit:names(credit),sources,candidates,seconds:5})
      continue
    }
    if (el.querySelector('p,li,blockquote,pre') || !el.getClientRects().length) continue
    const value = el.innerText.trim().replace(/\s+/g,' ')
    if (!value || value.toLowerCase() === title.toLowerCase()) continue
    let rest = value
    while (rest) {
      const part = rest.length <= 175 ? rest : rest.slice(0,175).match(/^.{70,}[.!?;,](?=\s)|^.{1,174}(?=\s)/u)?.[0] || rest.slice(0,175)
      rest = rest.slice(part.length).trim()
      const text = rest && !/(?:…|\.{3})$/.test(part) ? part.replace(/[.,;:]$/, '') + '…' : part
      blocks.push({text,seconds:Math.max(4,1+part.split(' ').length/3)})
    }
  }
  const playable = blocks.length > 0
  blocks.unshift({text:playable ? title || location.hostname : 'No se encontró contenido para reproducir.',seconds:4})
  // In image-first layouts keep the photo through the following paragraphs.
  const photoFirst=blockLayout && blocks[1]?.sources
  const slides = []
  let lastPhoto
  for (let i=0; i<blocks.length;) {
    const lines=[], photos=[]
    if (photoFirst && i===0) lines.push(blocks[i++])
    if (!photoFirst) while (blocks[i]?.text) lines.push(blocks[i++])
    while (blocks[i]?.sources) photos.push(blocks[i++])
    if (photoFirst) while (blocks[i]?.text) lines.push(blocks[i++])
    for (let j=0; j<Math.max(lines.length,photos.length); j++) {
      const line=lines[j]
      lastPhoto=photos[j] || lastPhoto
      slides.push({credit:lastPhoto?.credit,sources:lastPhoto?.sources,candidates:lastPhoto?.candidates,text:line?.text,seconds:Math.max(5,line?.seconds || 0)})
    }
  }
  function add(parent,tag,content='',cls='') {
    const node = document.createElement(tag)
    node.className = cls
    node.textContent = content
    parent.append(node)
    return node
  }
  const host = add(document.documentElement,'div')
  const shadow = host.attachShadow({mode:'closed'})
  add(shadow,'style',`
    dialog{margin:0;border:0;padding:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:#101319;color:white;font:15px system-ui;overflow:hidden}
    section{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse at 18% 90%,#204541,transparent 72%),#101319}
    img{position:absolute;width:100%;height:100%;object-fit:contain}
    .blur{object-fit:cover;filter:blur(36px) brightness(.4);transform:scale(1.2)}
    aside{position:absolute;inset:0;display:grid;align-items:center;pointer-events:none}
    aside p{pointer-events:auto}
    img{user-select:none;touch-action:none}
    main.paused img:not(.blur){cursor:grab}
    main.paused img:active{cursor:grabbing}
    main.inspecting + aside{opacity:0;visibility:hidden}
    aside{transition:opacity .25s}
    .photo{width:auto;max-width:100%;right:0;transform-origin:right center}
    .captioned::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#060b12ed,#060b12aa 40%,transparent 75%);pointer-events:none}
    p{position:absolute;left:5%;width:39%;text-align:left;z-index:1;margin:0;max-height:70dvh;overflow:auto;font-size:clamp(16px,min(2.65vw,4.3vh),48px);text-shadow:0 2px 10px #000}
    .cover{font-size:clamp(22px,min(4.4vw,6vh),74px)}
    @media(max-aspect-ratio:1/1){p{width:80%;font-size:4.6vw}.captioned::after{background:linear-gradient(90deg,#060b12df,#060b1266)}}
    small{white-space:pre-line;text-align:right;box-sizing:border-box;position:absolute;z-index:2;width:max-content;visibility:hidden;pointer-events:none;background:rgba(8,11,16,.370588);color:white;border-radius:5px;padding:5px 9px;font:500 14px/1.35 system-ui;overflow-wrap:anywhere;max-width:60vw}
    small:empty{display:none}
    header,footer{position:absolute;left:0;right:0;padding:18px 4%;display:flex;align-items:center;gap:12px;background:linear-gradient(#000a,transparent);transition:opacity .35s}
    footer{bottom:0;background:linear-gradient(transparent,#000c);gap:clamp(2px,1vw,16px)}
    b{color:#9bf3d5;letter-spacing:3px} span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
    header a{display:flex;align-items:center;gap:7px;max-width:36vw;min-width:0;color:white;text-decoration:none;cursor:pointer}
    header a,header a:focus{border:0;outline:none;box-shadow:none;text-decoration:none}
    header a:hover span{color:#9bf3d5;text-decoration:underline;text-underline-offset:3px}
    header a:focus-visible span{color:#9bf3d5}
    main:focus{outline:none}
    header img{position:static;width:20px;height:20px;flex:none;border-radius:4px}
    header>span::before{content:"/";margin-right:12px;color:#bbb}
    button,select{background:#191e24ce;color:white;border:0;border-radius:24px;min-width:36px;height:38px;font:16px system-ui;cursor:pointer}
    button:hover{background:#356359}
    input{width:0;flex:1;accent-color:#9bf3d5;cursor:pointer}
    output{font-variant-numeric:tabular-nums}
    header{z-index:2;background:linear-gradient(#060b12ec,#060b12a8 65%,transparent);text-shadow:0 1px 4px #000}
    .idle footer{opacity:0}.idle{cursor:none}
    @media(max-width:480px){footer{padding:10px 1%}output{font-size:12px}}
  `)
  const dialog = add(shadow,'dialog')
  dialog.setAttribute('aria-label','ZenWeb')
  const screen = add(dialog,'div')
  screen.style.cssText='position:absolute;inset:0'
  const stage = add(screen,'main')
  stage.tabIndex=-1
  stage.autofocus=true
  const captions=add(screen,'aside')
  const creditLabel=add(screen,'small')
  let creditRequest
  function positionCredit() {
    if (!photo || !creditLabel.textContent) return
    const r=photo.getBoundingClientRect()
    const bounds=screen.getBoundingClientRect()
    const margin=12
    const right=Math.min(bounds.right,r.right)-margin
    const controlsTop=dialog.classList.contains('idle') ? bounds.bottom : bar.getBoundingClientRect().top
    const bottom=Math.min(controlsTop,r.bottom)-margin
    const width=right-Math.max(bounds.left,r.left)-margin
    const height=bottom-Math.max(top.getBoundingClientRect().bottom,r.top)-margin
    const style=creditLabel.style
    style.maxWidth=Math.max(0,width)+'px'
    style.right=(bounds.right-right)+'px'
    style.bottom=(bounds.bottom-bottom)+'px'
    style.visibility=width>=creditLabel.offsetWidth && height>=creditLabel.offsetHeight ? 'visible' : 'hidden'
  }
  const top = add(screen,'header')
  add(top,'b','ZENWEB')
  const source=add(top,'a')
  source.href=location.href
  source.target='_blank'
  source.rel='noopener noreferrer'
  source.title='Abrir en otra pestaña · '+source.href
  const icon=add(source,'img')
  icon.alt=''
  const icons=[...document.querySelectorAll('link[rel~="icon" i][href],link[rel^="apple-touch-icon" i][href]')]
    .filter(link=>!link.media || matchMedia(link.media).matches)
    .sort((a,b)=>Number(b.relList.contains('icon'))-Number(a.relList.contains('icon')))
    .map(link=>link.href).filter(url=>/^(https?:|data:image\/|blob:)/i.test(url))
  if (/^https?:$/.test(location.protocol)) icons.push(location.origin+'/favicon.ico')
  function nextIcon() {
    if (icons.length) icon.src=icons.shift()
    else icon.remove()
  }
  icon.onerror=nextIcon
  nextIcon()
  add(source,'span',location.hostname || location.href)
  add(top,'span',title).title=title
  function button(parent,label,icon,fn) {
    const b = add(parent,'button',icon)
    b.title = label
    b.setAttribute('aria-label',label)
    b.onclick = fn
    return b
  }
  let index=0, elapsed=0, last=performance.now(), playing=playable, frame, timer, motion, preload
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  function fitPhoto() {
    if (!photo?.naturalWidth) return
    const {naturalWidth:w,naturalHeight:h}=photo
    const ratio=Math.max(1,window.devicePixelRatio || 1)
    const width=Math.min(innerWidth,innerHeight*w/h,w/ratio)
    photo.style.width=width+'px'
    photo.style.height='auto'
    motion?.cancel()
    motion=null
    // Keep native-size images still to avoid continuous resampling.
    if (!reduced && width*ratio<w-1) {
      motion=photo.animate([{transform:'scale(.94)'},{transform:'scale(1)'}],{duration:1000,fill:'both'})
      motion.pause()
      motion.currentTime=elapsed/slides[index].seconds*1000
    }
  }
  window.addEventListener('resize',fitPhoto)
  function close() {
    window.removeEventListener('resize',fitPhoto)
    creditRequest?.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    dialog.close()
    host.remove()
    delete globalThis.closeZenWeb
  }
  globalThis.closeZenWeb = close
  button(top,'Cerrar (Esc)','×',close)
  screen.onfullscreenchange=()=>{if (!shadow.fullscreenElement) wake()}
  dialog.oncancel = e => {e.preventDefault(); close()}
  const bar = add(screen,'footer')
  button(bar,'Anterior','❮',()=>go(index-1))
  const play = button(bar,'Reproducir o pausar','Ⅱ',toggle)
  button(bar,'Siguiente','❯',()=>go(index+1))
  const seek = add(bar,'input')
  seek.type='range'
  seek.step='0.001'
  seek.max=slides.length
  seek.setAttribute('aria-label','Posición')
  const count = add(bar,'output')
  const speed = add(bar,'select')
  speed.setAttribute('aria-label','Velocidad')
  for (const rate of [.5,.75,1,1.25,1.5,2]) add(speed,'option',rate+'×').value=rate
  speed.value=1
  button(bar,'Pantalla completa','⛶',async()=>{
    try {
      if (shadow.fullscreenElement===screen) await document.exitFullscreen()
      else await screen.requestFullscreen()
    } catch { /* El navegador puede bloquear pantalla completa. */ }
  })
  let hovering=false
  function setHover(value) {
    if (hovering===value) return
    hovering=value
    last=performance.now()
    play.title=hovering && playing ? 'Pausa temporal al pasar el cursor' : 'Reproducir o pausar'
    wake()
    update()
  }
  function wake() {
    dialog.className=''
    clearTimeout(timer)
    if (playing && !hovering) timer=setTimeout(()=>dialog.className='idle',2600)
  }
  dialog.onpointermove=wake
  dialog.onfocusin=wake
  let photo, zoom=1, x=0, y=0, drag, moved=false
  function applyView() {
    if (!photo) return
    photo.style.translate=x+'px '+y+'px'
    photo.style.scale=zoom
    stage.classList.toggle('inspecting',zoom!==1 || x!==0 || y!==0)
  }
  function resetView() {
    zoom=1
    x=y=0
    drag=null
    applyView()
  }
  function inspect() {
    playing=false
    setHover(false)
    wake()
    update()
  }
  function magnify(factor,cx,cy) {
    if (!photo || (playing && !hovering)) return
    inspect()
    const rect=photo.getBoundingClientRect()
    const next=Math.max(1,Math.min(6,zoom*factor))
    if (next===1) return resetView()
    const originX=photo.classList.contains('photo') ? rect.right : rect.left+rect.width/2
    x+=((cx ?? rect.left+rect.width/2)-originX)*(1-next/zoom)
    y+=((cy ?? rect.top+rect.height/2)-rect.top-rect.height/2)*(1-next/zoom)
    zoom=next
    applyView()
  }
  stage.onwheel=e=>{
    if (e.target!==photo) return
    e.preventDefault()
    if (playing) setHover(true)
    magnify(Math.exp(-e.deltaY*(e.deltaMode ? .05 : .002)),e.clientX,e.clientY)
  }
  stage.onpointerdown=e=>{
    moved=false
    if (e.target!==photo || e.button!==0 || (playing && !hovering)) return
    drag={id:e.pointerId,cx:e.clientX,cy:e.clientY,x,y}
    photo.setPointerCapture(e.pointerId)
  }
  stage.onpointermove=e=>{
    if (!drag || drag.id!==e.pointerId) return
    const dx=e.clientX-drag.cx, dy=e.clientY-drag.cy
    if (!moved && Math.hypot(dx,dy)<4) return
    if (!moved) inspect()
    moved=true
    x=drag.x+dx
    y=drag.y+dy
    applyView()
    const r=photo.getBoundingClientRect()
    x+=Math.max(0,64-r.right)-Math.max(0,r.left-innerWidth+64)
    y+=Math.max(0,120-r.bottom)-Math.max(0,r.top-innerHeight+120)
    applyView()
  }
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=()=>{drag=null}
  stage.onclick=()=>{if (!moved) toggle()}
  captions.onclick=toggle
  function toggle() {
    if (!playable) return
    if (!playing && elapsed>=slides[index].seconds) go(0)
    playing=!playing
    if (playing) {
      resetView()
      setHover(false)
    }
    last=performance.now()
    wake()
    update()
  }
  function update() {
    stage.classList.toggle("paused",!playing || hovering)
    const fraction=elapsed/slides[index].seconds
    if (motion) motion.currentTime=fraction*1000
    seek.value=index+fraction
    play.textContent=playing && !hovering?'Ⅱ':fraction>=1?'↻':'▶'
  }
  let loadStart
  function go(target,fraction=0) {
    setHover(false)
    resetView()
    creditRequest?.abort()
    creditLabel.style.visibility='hidden'
    creditLabel.textContent=''
    photo=null
    loadStart=performance.now()
    const previous=index
    index=Math.max(0,Math.min(target,slides.length-1))
    const slide=slides[index]
    elapsed=slide.seconds*fraction
    last=performance.now()
    count.textContent=(index+1)+' / '+slides.length
    const scene=document.createElement('section')
    const oldText=captions.lastElementChild
    const duration=reduced ? 0 : 340
    if (oldText) {
      captions.replaceChildren(oldText)
      oldText.animate([{opacity:getComputedStyle(oldText).opacity},{opacity:0}],{duration,fill:'forwards'}).onfinish=()=>oldText.remove()
    }
    captions.className=slide.text && slide.sources ? 'captioned' : ''
    if (slide.text) {
      const text=add(captions,'p',slide.text,index?'':'cover')
      text.animate([{opacity:0},{opacity:1}],{duration:duration*1.5,delay:oldText?duration:0,fill:'both',easing:'ease-out'})
    }
    let subject
    if (slide.sources) {
      const bg=add(scene,'img','','blur')
      subject=add(scene,'img','',slide.text?'photo':'')
      photo=subject
      subject.draggable=false
      if (!slide.text) {
        subject.style.width='auto'
        subject.style.maxWidth='100%'
      }
      // Ignore a stationary cursor when a new scene slides underneath it.
      subject.onpointermove=e=>{
        if (playing && e.pointerType==='mouse' && stage.lastElementChild===scene) setHover(true)
      }
      subject.onpointerleave=()=>{if (stage.lastElementChild===scene) setHover(false)}
      let attempt=0
      const tried=new Set()
      function checkLargerVariant() {
        if (photo!==subject || !subject.isConnected) return
        const candidate=slide.candidates.find(c=>c.width>subject.naturalWidth && !tried.has(c.url))
        if (!candidate) return
        tried.add(candidate.url)
        const probe=new Image()
        probe.onerror=checkLargerVariant
        probe.onload=()=>{
          if (photo!==subject || !subject.isConnected) return
          if (probe.naturalWidth>subject.naturalWidth) subject.src=probe.src
          else checkLargerVariant()
        }
        probe.src=candidate.url
      }
      subject.onload=()=>{
        if (subject!==photo || !subject.isConnected) return
        tried.add(subject.src)
        fitPhoto()
        checkLargerVariant()
        bg.src=subject.src
        creditRequest?.abort()
        creditLabel.textContent=slide.credit || ''
        creditRequest=new AbortController()
        readMetadata(subject.src,creditRequest.signal,slide.credit).then(details=>{
          if (details && subject===photo) creditLabel.textContent=details
        }).catch(()=>{ /* Missing metadata or cross-origin access denied. */ })
      }
      subject.onerror=()=>{
        if (++attempt<slide.sources.length) subject.src=slide.sources[attempt]
        else {subject.remove(); if (!slide.text) add(scene,'p','Imagen no disponible')}
      }
      subject.src=slide.sources[0]
    }
    const old=stage.lastElementChild
    stage.replaceChildren(...(old?[old]:[]),scene)
    if (old) {
      const transition=scene.animate([{transform:'translateX('+(index>=previous?100:-100)+'%)'},{transform:'none'}],{duration:reduced?0:650,easing:'ease-in-out'})
      transition.onfinish=()=>old.remove()
    }
    motion=null
    preload=new Image()
    if (slides[index+1]?.sources) preload.src=slides[index+1].sources[0]
    update()
  }
  seek.oninput=()=>{
    const pos=Number(seek.value)
    const i=Math.min(Math.floor(pos),slides.length-1)
    if (index!==i) go(i,pos-i)
    else {elapsed=(pos-i)*slides[i].seconds; update()}
  }
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if (e.target===speed || e.key==='Escape') return
    if (e.key==='+' || e.key==='=') magnify(1.25)
    else if (e.key==='-') magnify(.8)
    else if (e.key==='0') resetView()
    else if (e.key==='ArrowRight') go(index+1)
    else if (e.key==='ArrowLeft') go(index-1)
    else if (e.code==='Space') toggle()
    else return
    e.preventDefault()
    wake()
  }
  function tick(now) {
    const photo=stage.lastElementChild.querySelector('img:not(.blur)')
    if (playing && !hovering && !document.hidden && (!photo || photo.complete || now-loadStart>8000)) {
      elapsed+=Math.min(.25,Math.max(0,now-last)/1000)*Number(speed.value)
      if (elapsed>=slides[index].seconds) {
        if (index+1<slides.length) go(index+1)
        else {elapsed=slides[index].seconds; playing=false; wake()}
      }
      update()
    }
    positionCredit()
    last=now
    frame=requestAnimationFrame(tick)
  }
  dialog.showModal()
  stage.focus({preventScroll:true})
  go(0)
  wake()
  frame=requestAnimationFrame(tick)
})()
