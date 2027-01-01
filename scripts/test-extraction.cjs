// Run with Node and jsdom@26 (test only). Optional argument: saved Dan Badiu HTML.
const fs=require('node:fs')
const {JSDOM}=require('jsdom')
const path=require('node:path')
const assert=require('node:assert/strict')
const player=fs.readFileSync(path.join(__dirname,'../extension/player.js'),'utf8')
const extract=player.slice(player.indexOf('  const excluded='),player.indexOf('  function add(parent'))
const paragraph='<p>Un párrafo suficientemente largo para evaluar la selección del contenido.</p>'
const photo='<img width="800" src="https://example.org/a.jpg">'
const tests=[
  ['post-entry','<h1>Título</h1><div class="blog-thumb">'+photo+'</div><div class="post-entry">'+paragraph+'<img src="https://example.org/b.jpg"></div><div class="wp-block-latest-comments"><article>'+paragraph.repeat(30)+'</article></div>',2,1],
  ['entry-content','<article><h1>Título</h1><div class="entry-content">'+paragraph+'<aside>'+paragraph.repeat(30)+'</aside></div></article>',0,1],
  ['gallery','<nav>'+paragraph.repeat(30)+'</nav><section class="gallery">'+Array.from({length:30},(_,i)=>photo.replace('a.jpg',i+'.jpg')).join('')+'</section>',30,0],
  ['post-content','<div class="blog-thumb">'+photo+'</div><div class="post-content">'+photo+paragraph+'</div>',1,1],
  ['story','<div class="story">'+paragraph.repeat(4)+'</div><div class="widget">'+paragraph.repeat(50)+'</div>',0,4]
]
if (process.argv[2]) tests.push(['post-entry',fs.readFileSync(process.argv[2],'utf8'),2,26])
const inspect=new Function('document','location',extract+'\nreturn {root,blocks,slides}')
for (const [name,html,photos,paragraphs] of tests) {
  const {window}=new JSDOM(html,{url:'https://example.org/'})
  // jsdom has no layout engine. Treat fixture paragraphs as visible.
  Object.defineProperty(window.HTMLElement.prototype,'innerText',{get(){return this.textContent}})
  window.HTMLElement.prototype.getClientRects=()=>[{}]
  const {root,blocks,slides}=inspect(window.document,window.location)
  const images=blocks.filter(b=>b.sources)
  console.log(name,root.className,images.length,'photos',slides.length,'slides')
  assert(root.classList.contains(name))
  assert.equal(images.length,photos)
  const content=[...root.querySelectorAll('p:not(aside p)')]
  assert.equal(content.length,paragraphs)
  for (const p of content) {
    const start=p.textContent.trim().replace(/\s+/g,' ').slice(0,35)
    assert(blocks.some(b=>b.text?.startsWith(start)),start)
  }
  assert(slides.length>=Math.max(photos,paragraphs))
  window.close()
}
