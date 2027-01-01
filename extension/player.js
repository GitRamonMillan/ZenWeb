;(async () => {
  if (globalThis.closeZenWeb) return globalThis.closeZenWeb()
  async function sitePreference(value) {
    const result=await chrome.runtime.sendMessage({type:'zenweb.tall',value})
    if (typeof result?.enabled!=='boolean' || (value!==undefined && result.enabled!==value)) {
      throw new Error(result?.error || chrome.i18n.getMessage('prefError'))
    }
    return result.enabled
  }
  const rates=[.2,.3,.4,.5,.75,1,1.25,1.5,2]
  async function siteSpeed(value) {
    const result=await chrome.runtime.sendMessage({type:'zenweb.speed',value})
    if (!rates.includes(result?.rate) || (value!==undefined && result.rate!==value)) {
      throw new Error(result?.error || chrome.i18n.getMessage('speedError'))
    }
    return result.rate
  }
  const [scrollPref,speedPref]=await Promise.allSettled([sitePreference(),siteSpeed()])
  let autoScroll=scrollPref.value ?? false
  let preferenceError=scrollPref.reason?.message || ''
  if (globalThis.closeZenWeb) return
  const excluded='nav,[role="navigation"],aside,footer,dialog,[role="dialog"],form,button,[hidden],[aria-hidden="true"],.ct-popup-content,.jp-relatedposts,.related-posts,.comments,#comments,.wp-block-latest-comments,.widget,.sharedaddy,.avatar,.advertisement,.social-share,.entry-meta,.site-logo,.custom-logo,.menu'
  const known='.elementor-widget-theme-post-content,[itemprop="articleBody"],.wp-block-post-content,.entry-content,.post-content,.post-entry'
  const semantic='article,main,[role="main"]'
  const headings=[...document.querySelectorAll('h1')].filter(el=>!el.closest(excluded))
  const heading=headings.find(el=>el.closest(semantic)) || headings[0]
  const promotions=new Set([...document.querySelectorAll('.wp-block-stackable-columns')]
    .filter(box=>box.querySelector('a[rel~="sponsored"],a[rel~="nofollow"][target="_blank"]') && box.querySelector('.stk-img')))
  function ignored(el) {
    return el.closest(excluded) || promotions.has(el.closest('.wp-block-stackable-columns'))
  }
  function articleBody() {
    // Aggregate once per paragraph/photo instead of rescanning overlapping subtrees.
    const scores=new Map()
    for (const el of document.querySelectorAll('p,img,li,blockquote,pre,section.paragraph-block .content')) {
      if (ignored(el)) continue
      const image=el.matches('img')
      if (!image && el.querySelector('p,li,blockquote,pre')) continue
      if (image && el.width && el.width<96 && el.naturalWidth<200 && !el.dataset.src && !el.srcset) continue
      const length=image ? 0 : el.textContent.trim().length
      if (!image && !length) continue
      const linked=el.closest('a') ? length :
        [...el.querySelectorAll('a')].reduce((sum,a)=>sum+a.textContent.length,0)
      for (let box=el.parentElement; box; box=box.parentElement) {
        if (!box.matches(known+','+semantic+',div,section')) continue
        if (!scores.has(box)) scores.set(box,{photos:0,paragraphs:0,chars:0,links:0})
        const stats=scores.get(box)
        if (image) stats.photos++
        if (length>=40) stats.paragraphs++
        stats.chars+=length
        stats.links+=linked
      }
    }
    let best=document.body, highest=-Infinity
    for (const [box,s] of scores) {
      const specific=box.matches(known)
      if (!specific && !box.matches(semantic) && s.photos+s.paragraphs<2) continue
      let score=Math.min(60,s.paragraphs*5)+Math.min(60,s.photos*10)+Math.min(20,s.chars/100)
      if (specific) score+=30
      if (box.matches('.elementor-widget-theme-post-content,article.hentry > .entry-content')) score+=10
      if (box.matches('article')) score+=20
      if (box.closest('main,[role="main"]')) score+=10
      if (heading && (box.contains(heading) || box.closest('article')?.contains(heading))) score+=15
      if (s.links>0.5*s.chars) score-=40
      // Prefer a focused body over a wrapper that also contains side content.
      if (box.querySelector(known)) score-=30
      if (box.querySelector('nav,aside,footer,.widget,#comments')) score-=15
      if (score>highest) {
        highest=score
        best=box
      }
    }
    return best
  }
  const root=articleBody()
  const titleNode=headings.find(el=>root.contains(el)) ||
    headings.find(el=>root.closest('article')?.contains(el)) || heading
  const title=titleNode?.innerText.trim() || document.title
  // Only accept a marked lead image immediately before the selected body.
  const previous=root.previousElementSibling
  const coverSelector='img.wp-post-image,.blog-thumb img,.post-thumbnail img,.wp-block-post-featured-image img'
  const cover=previous?.matches(coverSelector) ? previous : previous?.querySelector(coverSelector)
  function names(tag) {
    if (Array.isArray(tag)) return tag.map(names).filter(Boolean).join(', ')
    if (typeof tag==='string') return tag.replace(/\0/g,'').trim()
    return tag ? names(tag.description || tag.value) : ''
  }
  function photoCaption(img) {
    const link=img.closest('a')
    return names(img.title) || names(link?.title) || names(img.getAttribute('aria-label')) ||
      names(img.alt) || names(link?.getAttribute('aria-label'))
  }
  function photoDetails(author,caption,technical='') {
    return [author,technical || (caption!==author && caption)].filter(Boolean).join('\n')
  }
  async function readMetadata(url,signal,fallback,caption) {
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
    const technical=[camera || field('LensModel'),settings,date].filter(Boolean).join('\n')
    return photoDetails(author,caption,technical)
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
  const elements=[...root.querySelectorAll(selector)]
  if (root!==document.body && cover && !previous.matches('article,main') && !previous.querySelector('article,h1,h2')) {
    elements.unshift(cover)
    const caption=cover.closest('figure')?.querySelector('figcaption')
    if (caption && previous.contains(caption)) elements.splice(1,0,caption)
  }
  const subtitle=titleNode?.nextElementSibling
  if (subtitle?.matches('.subtitle,.post-subtitle,.entry-subtitle,[itemprop="alternativeHeadline"]') &&
      !root.contains(subtitle) && root.parentElement?.contains(titleNode) && !root.contains(titleNode)) {
    elements.unshift(subtitle)
  }
  for (const el of elements) {
    if (ignored(el)) continue
    if (el.matches('img')) {
      if (el.closest('a[rel~="nofollow"][href*="/go/"][href*="banner"]')) continue
      const candidates=imageSources(el)
      if (!candidates.length || seen.has(candidates[0].url)) continue
      if (!el.dataset.src && el.width && el.width<96 && el.naturalWidth<200 &&
          !candidates.some(c=>c.width>=200) && candidates.length===1) continue
      const sources=candidates.map(c=>c.url)
      seen.add(sources[0])
      if (el===cover) {
        for (const {url,width} of candidates) if (width>=200) seen.add(url)
      }
      const figure=el.closest('figure')
      const author=figure?.querySelector('[itemprop="creator"],[itemprop="author"],[itemprop="creditText"]')
      const credit=el.dataset.author || el.dataset.photographer || el.dataset.credit ||
        figure?.dataset.credit || author?.getAttribute('content') || author?.textContent
      blocks.push({credit:names(credit),caption:photoCaption(el),sources,candidates,seconds:5})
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
  blocks.unshift({text:playable ? title || location.hostname : chrome.i18n.getMessage('emptyArticle'),seconds:4})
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
      slides.push({credit:lastPhoto?.credit,caption:lastPhoto?.caption,sources:lastPhoto?.sources,candidates:lastPhoto?.candidates,text:line?.text,seconds:Math.max(5,line?.seconds || 0)})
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
    header,footer{position:absolute;left:0;right:0;padding:18px 4%;display:flex;align-items:center;gap:12px;background:linear-gradient(#000a,transparent)}
    header,footer,small{transition:opacity .35s}
    footer{bottom:0;background:linear-gradient(transparent,#000c);gap:clamp(2px,1vw,16px)}
    b{color:#9bf3d5;letter-spacing:3px} span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
    .source{display:flex;align-items:center;gap:7px;max-width:36vw;min-width:0;color:white}
    main:focus{outline:none}
    header img{position:static;width:20px;height:20px;flex:none;border-radius:4px}
    header>span::before{content:"/";margin-right:12px;color:#bbb}
    button,select{background:#191e24ce;color:white;border:0;border-radius:24px;min-width:36px;height:38px;font:16px system-ui;cursor:pointer}
    .more{position:absolute;z-index:3;right:16px;top:57%;height:34px;min-width:34px;font-size:21px;background:#101319bf;border:1px solid #ffffff66}
    .scroll-switch{display:flex;align-items:center;gap:7px;padding:0 10px;font-size:13px;white-space:nowrap}
    .scroll-switch::after{content:"";width:26px;height:16px;border-radius:12px;background:radial-gradient(circle at 8px center,white 5px,transparent 6px) #58616b}
    .scroll-switch[aria-checked=true]::after{background:radial-gradient(circle at 18px center,#102421 5px,transparent 6px) #9bf3d5}
    @media(max-width:540px){header{gap:6px;padding-inline:2%}header b{letter-spacing:0;font-size:12px}.scroll-switch{padding:0 5px;gap:4px}}
    button:hover{background:#356359}
    input{width:0;flex:1;accent-color:#9bf3d5;cursor:pointer}
    output{font-variant-numeric:tabular-nums}
    header{z-index:2;background:linear-gradient(#060b12ec,#060b12a8 65%,transparent);text-shadow:0 1px 4px #000}
    .idle header,.idle footer,.idle small{opacity:0}.idle{cursor:none}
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
    const controlsTop=bar.getBoundingClientRect().top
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
  const source=add(top,'a','','source')
  source.href=location.href
  source.target='_blank'
  source.rel='noopener noreferrer'
  source.title=source.href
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
  let route=null, slideSeconds=0, pendingFraction=0
  // Sweep overlapping strips. A diagonal pan would miss two corners.
  function scanRoute(dx,dy,width,height) {
    if (!dx && !dy) return null
    const rows=Math.ceil(dy/(height*.85))
    const cols=Math.ceil(dx/(width*.85))
    const horizontal=!dy || (dx>0 && (rows+1)*dx+dy <= (cols+1)*dy+dx)
    const steps=horizontal ? rows : cols
    const points=[{x:dx/2,y:0,distance:0}]
    function append(x,y) {
      const prev=points[points.length-1]
      points.push({x,y,distance:prev.distance+Math.hypot(x-prev.x,y-prev.y)})
    }
    if (dx) append(0,0)
    for (let i=0;i<=steps;i++) {
      const t=steps ? i/steps : 0
      if (i) append(horizontal ? points.at(-1).x : dx*t,horizontal ? dy*t : points.at(-1).y)
      append(horizontal ? (i%2?0:dx) : dx*t,horizontal ? dy*t : (i%2?0:dy))
    }
    if (dx) append(dx/2,points.at(-1).y)
    return {points,length:points.at(-1).distance}
  }
  function fitPhoto() {
    if (!photo?.naturalWidth) return
    const ratio=Math.max(1,window.devicePixelRatio || 1)
    const w=photo.naturalWidth/ratio,h=photo.naturalHeight/ratio
    const width=autoScroll ? w : Math.min(innerWidth,innerHeight*w/h,w)
    const dx=Math.max(0,w-innerWidth),dy=Math.max(0,h-innerHeight)
    route=autoScroll ? scanRoute(dx,dy,innerWidth,innerHeight) : null
    photo.classList.toggle('tall',!!route && dy>0)
    photo.style.maxWidth=route ? 'none' : '100%'
    photo.style.top=route && dy ? '0' : ''
    photo.style.left=route && dx ? '0' : ''
    photo.style.right=autoScroll ? 'auto' : ''
    photo.style.transformOrigin=autoScroll ? ((dx?'left':'center')+' '+(dy?'top':'center')) : ''
    photo.style.width=width+'px'
    photo.style.height='auto'
    holdingPhoto=false
    motion?.cancel()
    motion=null
    slideSeconds=slides[index].seconds
    if (route) {
      const pixelsPerSecond=Math.max(100,Math.min(innerWidth,innerHeight)*.23)
      slideSeconds=Math.max(slideSeconds,2+route.length/pixelsPerSecond)
      const frames=route.points.map(p=>({
        transform:'translate('+(-p.x)+'px,'+(-p.y)+'px)',
        offset:(1+(slideSeconds-2)*p.distance/route.length)/slideSeconds
      }))
      motion=photo.animate([{...frames[0],offset:0},...frames,{...frames.at(-1),offset:1}],{duration:1000,fill:'both'})
    } else if (!reduced && width<w-1) {
      motion=photo.animate([{transform:'scale(.94)'},{transform:'scale(1)'}],{duration:1000,fill:'both'})
    }
    motion?.pause()
    elapsed=slideSeconds*pendingFraction
    pendingFraction=0
    update()
  }
  window.addEventListener('resize',fitPhoto)
  const isolation=new AbortController()
  function blockPageClick(event) {
    // Intercept before document capture listeners. The closed shadow tree
    // exposes only its host here, so resolve pointer and keyboard targets inside it.
    event.stopImmediatePropagation()
    if (event.target!==host || event.type==='dblclick') {
      event.preventDefault()
      return
    }
    const target=event.type==='click' && event.detail===0 ? shadow.activeElement :
      shadow.elementFromPoint(event.clientX,event.clientY)
    if (source.contains(target) && (event.type==='click' || event.button===1)) return
    if (event.type!=='click') return event.preventDefault()
    if (target===seek || target===speed || target?.closest('select')===speed) return
    event.preventDefault()
    const control=target?.closest('button')
    if (control && !control.disabled) control.onclick?.(event)
  }
  function close() {
    isolation.abort()
    window.removeEventListener('resize',fitPhoto)
    creditRequest?.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    dialog.close()
    host.remove()
    delete globalThis.closeZenWeb
  }
  globalThis.closeZenWeb = close
  const scrollSwitch=button(top,'Autoscroll','',async()=>{
    const next=!autoScroll
    scrollSwitch.disabled=true
    try {
      await sitePreference(next)
      preferenceError=''
    } catch (error) {
      preferenceError=error.message
    } finally {
      scrollSwitch.disabled=false
    }
    if (!dialog.open) return
    stage.focus({preventScroll:true})
    autoScroll=next
    renderSwitch()
    resetView()
    fitPhoto()
    if (!autoScroll) more.hidden=true
  })
  scrollSwitch.className='scroll-switch'
  scrollSwitch.setAttribute('role','switch')
  function renderSwitch() {
    scrollSwitch.setAttribute('aria-checked',String(autoScroll))
    scrollSwitch.title=chrome.i18n.getMessage('scrollHint')+location.hostname+' · '+(autoScroll?chrome.i18n.getMessage('onLabel'):chrome.i18n.getMessage('offLabel'))
    scrollSwitch.textContent='Autoscroll'
    if (preferenceError) {
      scrollSwitch.textContent+=' ⚠'
      scrollSwitch.title+=chrome.i18n.getMessage('sessionWarning')+preferenceError
    }
  }
  renderSwitch()
  button(top,chrome.i18n.getMessage('closePlayer'),'×',close)
  screen.onfullscreenchange=()=>{if (!shadow.fullscreenElement) wake()}
  dialog.oncancel = e => {e.preventDefault(); close()}
  const bar = add(screen,'footer')
  button(bar,chrome.i18n.getMessage('backSlide'),'❮',()=>go(index-1))
  const play = button(bar,chrome.i18n.getMessage('playPause'),'Ⅱ',toggle)
  button(bar,chrome.i18n.getMessage('nextSlide'),'❯',()=>go(index+1))
  const seek = add(bar,'input')
  seek.type='range'
  seek.step='0.001'
  seek.max=slides.length
  seek.setAttribute('aria-label',chrome.i18n.getMessage('positionLabel'))
  const count = add(bar,'output')
  const speed = add(bar,'select')
  speed.setAttribute('aria-label',chrome.i18n.getMessage('speedLabel'))
  for (const rate of rates) add(speed,'option',rate+'×').value=rate
  speed.value=speedPref.value ?? 1
  const warning=add(bar,'output','⚠')
  warning.title=chrome.i18n.getMessage('speedWarning')
  warning.hidden=speedPref.status==='fulfilled'
  speed.onchange=async()=>{
    const selected=speed.value
    try {
      await siteSpeed(Number(selected))
      if (selected===speed.value) warning.hidden=true
    } catch {
      if (selected===speed.value) warning.hidden=false
    }
  }
  button(bar,chrome.i18n.getMessage('fullscreenLabel'),'⛶',async()=>{
    try {
      if (shadow.fullscreenElement===screen) await document.exitFullscreen()
      else await screen.requestFullscreen()
    } catch { /* El navegador puede bloquear pantalla completa. */ }
  })
  const more=button(screen,chrome.i18n.getMessage('moreBelow'),'↓',()=>scrollPhoto(1))
  more.className='more'
  more.hidden=true
  function scrollPhoto(direction) {
    if (!photo?.classList.contains('tall')) return
    inspect()
    const rect=photo.getBoundingClientRect()
    y+=direction>0 ? -Math.min(innerHeight*.75,Math.max(0,rect.bottom-innerHeight)) :
      Math.min(innerHeight*.75,Math.max(0,-rect.top))
    applyView()
  }
  let hovering=false
  function setHover(value) {
    if (hovering===value) return
    hovering=value
    last=performance.now()
    play.title=hovering && playing ? chrome.i18n.getMessage('hoverPause') : chrome.i18n.getMessage('playPause')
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
    const rightAligned=!autoScroll && photo.classList.contains('photo')
    const originX=photo.style.left ? rect.left : rightAligned ? rect.right : rect.left+rect.width/2
    x+=((cx ?? rect.left+rect.width/2)-originX)*(1-next/zoom)
    y+=((cy ?? rect.top+rect.height/2)-rect.top-(photo.classList.contains("tall") ? 0 : rect.height/2))*(1-next/zoom)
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
  function toggle() {
    if (!playable) return
    if (!playing && elapsed>=slideSeconds) go(0)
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
    const fraction=elapsed/slideSeconds
    if (motion && !holdingPhoto) motion.currentTime=fraction*1000
    seek.value=index+fraction
    play.textContent=playing && !hovering?'Ⅱ':fraction>=1?'↻':'▶'
  }
  let loadStart, holdingPhoto=false
  function go(target,fraction=0) {
    setHover(false)
    resetView()
    const previous=index
    index=Math.max(0,Math.min(target,slides.length-1))
    const slide=slides[index]
    const reuse=photo?.isConnected && slide.sources && slide.sources[0]===slides[previous].sources?.[0]
    slideSeconds=slide.seconds
    pendingFraction=slide.sources ? fraction : 0
    elapsed=slideSeconds*fraction
    last=performance.now()
    count.textContent=(index+1)+' / '+slides.length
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
    if (reuse) {
      // Keep the paused zoom or scroll at its current position across captions.
      holdingPhoto=true
      update()
      return
    }
    holdingPhoto=false
    route=null
    creditRequest?.abort()
    creditLabel.style.visibility='hidden'
    creditLabel.textContent=''
    photo=null
    loadStart=performance.now()
    const scene=document.createElement('section')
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
        creditLabel.textContent=photoDetails(slide.credit,slide.caption)
        creditRequest=new AbortController()
        readMetadata(subject.src,creditRequest.signal,slide.credit,slide.caption).then(details=>{
          if (details && subject===photo) creditLabel.textContent=details
        }).catch(()=>{ /* Missing metadata or cross-origin access denied. */ })
      }
      subject.onerror=()=>{
        if (++attempt<slide.sources.length) subject.src=slide.sources[attempt]
        else {subject.remove(); if (!slide.text) add(scene,'p',chrome.i18n.getMessage('noImage'))}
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
    let next=index+1
    while (slide.sources && slides[next]?.sources?.[0]===slide.sources[0]) next++
    if (slides[next]?.sources) preload.src=slides[next].sources[0]
    update()
  }
  seek.oninput=()=>{
    const pos=Number(seek.value)
    const i=Math.min(Math.floor(pos),slides.length-1)
    if (index!==i) go(i,pos-i)
    else {elapsed=(pos-i)*slideSeconds; if (photo && !photo.complete) pendingFraction=pos-i; update()}
  }
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if (e.target===speed || e.key==='Escape' || (e.target===scrollSwitch && e.code==='Space')) return
    if (photo?.classList.contains('tall') && ['ArrowDown','ArrowUp'].includes(e.key)) scrollPhoto(e.key==='ArrowDown'?1:-1)
    else if (e.key==='+' || e.key==='=') magnify(1.25)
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
    if (playing && !hovering && !document.hidden && (!photo || photo.complete || (!autoScroll && now-loadStart>8000))) {
      elapsed+=Math.min(.25,Math.max(0,now-last)/1000)*Number(speed.value)
      if (elapsed>=slideSeconds) {
        if (index+1<slides.length) go(index+1)
        else {elapsed=slideSeconds; playing=false; wake()}
      }
      update()
    }
    more.hidden=!route || !photo?.classList.contains('tall') || photo.getBoundingClientRect().bottom<=innerHeight+1
    positionCredit()
    last=now
    frame=requestAnimationFrame(tick)
  }
  dialog.showModal()
  for (const type of ['click','dblclick','auxclick']) {
    window.addEventListener(type,blockPageClick,{capture:true,signal:isolation.signal})
  }
  // Stop delegated handlers on the site without cancelling native controls.
  for (const type of ['click','dblclick','auxclick','mousedown','mouseup','pointerdown','pointerup','touchstart','touchend']) {
    shadow.addEventListener(type,event=>event.stopPropagation())
  }
  stage.focus({preventScroll:true})
  go(0)
  wake()
  frame=requestAnimationFrame(tick)
})()
