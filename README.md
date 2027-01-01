# ZenWeb

[Español](#español) · [English](#english)

## Español

ZenWeb convierte artículos con fotos y texto en presentaciones animadas dentro de Chrome. Es especialmente útil para visitar blogs de viajes, fotografía y otros temas que combinan relatos e imágenes. Pulsa el icono de la extensión para empezar a leer y ver las imágenes sin salir de la pestaña.

### Apoya a ZenWeb

ZenWeb se sostiene gracias a donaciones voluntarias. Tu aporte ayuda a mantener la extensión y mejorar la compatibilidad con más sitios.

**[Donar a través de PayPal](https://paypal.me/ramonmillanh)**

### Instalación

1. Descarga y descomprime el proyecto o clónalo en tu equipo.
2. Abre `chrome://extensions/` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y selecciona la carpeta [extension](extension), donde está `manifest.json`.
4. Abre un artículo y pulsa **ZenWeb** en el menú de extensiones de Chrome.

### Controles

| Acción | Control |
| --- | --- |
| Pausar o reanudar | Botón de reproducción o barra espaciadora |
| Pausar temporalmente | Mueve el puntero sobre la foto y retíralo para continuar |
| Ir a la diapositiva anterior o siguiente | Flechas izquierda y derecha |
| Cambiar la posición o la velocidad | Barra inferior |
| Recorrer una foto alta al 100 % | Flecha en pantalla o teclas ↓ y ↑ |
| Ampliar hasta 6× en pausa | Rueda del mouse o teclas `+` y `-` |
| Mover la foto en pausa | Arrastra la imagen |
| Recuperar el encuadre y el texto | Tecla `0` |
| Salir de pantalla completa o cerrar | Tecla `Esc` |

### Fotos y lectura

Por defecto, las fotos se ajustan a la pantalla. Activa **Autoscroll** para verlas al 100 %. Si la foto supera el ancho o la altura de la pantalla, ZenWeb recorre toda la imagen antes de avanzar. Puedes saltar a la siguiente diapositiva en cualquier momento con la flecha derecha. ZenWeb recuerda Autoscroll y la velocidad (de 0,2× a 2×) por dominio y subdominio, incluso después de cerrar y volver a abrir la presentación. La velocidad controla tanto el desplazamiento como la duración de las diapositivas.

Haz clic en el dominio para abrir el artículo en otra pestaña. Las fotos y el texto no responden a clics. Cierra ZenWeb para volver a usar los enlaces del sitio.

El texto aparece a la izquierda. Los puntos suspensivos indican que el párrafo continúa en la diapositiva siguiente. Al ampliar o mover una foto, el texto se oculta y la reproducción queda en pausa.

ZenWeb busca imágenes de alta resolución en enlaces, `srcset`, `picture` y atributos de carga diferida. Durante la reproducción automática limita la ampliación según la densidad de píxeles de la pantalla. La esquina inferior derecha muestra los créditos y datos fotográficos disponibles, como cámara, apertura, exposición, ISO y fecha de captura.

Funciona mejor con artículos HTML. Pueden quedar fuera las imágenes de fondo, los marcos incrustados y las galerías sin cargar. Si aparecen más fotos al desplazarte por el artículo, vuelve a abrir ZenWeb. Los metadatos pueden faltar si el sitio los eliminó, bloquea la lectura del archivo o informa un tamaño superior a 32 MB.

### Plataformas y formatos compatibles

| Plataforma o formato | Qué reconoce ZenWeb |
|---|---|
| WordPress clásico | Texto, fotografías y pies de foto del artículo. |
| WordPress con Gutenberg | El contenido principal del editor de bloques. |
| WordPress con Elementor | El cuerpo del artículo, separado de las entradas recomendadas. |
| WordPress con Stackable | Algunos bloques promocionales que se omiten en la presentación. |
| Blogs fotográficos por bloques | Secuencias en las que cada foto permanece visible durante la lectura del texto que la sigue. |
| HTML estándar | Artículos con títulos, párrafos, listas e imágenes. |
| Schema.org | El cuerpo del artículo marcado con `itemprop="articleBody"`. |

ZenWeb compara los bloques de la página según sus párrafos, fotografías, enlaces y relación con el título. Así puede identificar galerías con poco texto y artículos en plantillas que usan `.post-entry`. También busca la portada justo antes del artículo y descarta los bloques de comentarios recientes y los menús que reconoce.

La compatibilidad puede variar según la plantilla, los complementos y la estructura de cada sitio.

🚀 **ZenWeb está en constante evolución.** Probamos continuamente nuevos sitios web y ampliamos el soporte para más plataformas, formatos y estilos de publicación.

### Privacidad y permisos

[Política de privacidad](PRIVACY.md#español)

ZenWeb usa `activeTab` para acceder temporalmente a la pestaña que activas y `scripting` para ejecutar el reproductor en ella. El permiso `storage` permite recordar en este navegador la velocidad y Autoscroll por sitio. Volver a 1× o desactivar Autoscroll elimina solo la preferencia correspondiente. El análisis se realiza en el navegador. La extensión solicita las fotos y el favicon a los servidores que los alojan. No envía el artículo a servicios de análisis ni muestra coordenadas GPS.

### Desarrollo

La carpeta [extension](extension) contiene la extensión Manifest V3 lista para cargar. No requiere compilación. [worker.js](extension/worker.js) responde al clic en el icono y [player.js](extension/player.js) extrae el contenido y gestiona la presentación.

Para validar la sintaxis y generar `ZenWeb.zip` en macOS o Linux, ejecuta `sh scripts/package.sh` desde el proyecto con Node.js, zip y unzip instalados. El paquete incluye únicamente los archivos de la extensión. Si utilizas ese ZIP, descomprímelo y selecciona directamente la carpeta que contiene `manifest.json`.

Para probar la extracción, ejecuta `node scripts/test-extraction.cjs` con `jsdom@26` disponible en Node.js. Esta dependencia solo se usa en las pruebas.

### Componente de terceros

La extensión incluye [ExifReader 4.60.0](https://registry.npmjs.org/exifreader/-/exifreader-4.60.0.tgz) bajo [Mozilla Public License 2.0](extension/ExifReader-LICENSE). Esta licencia corresponde a ExifReader.

[Volver arriba](#zenweb) · [English](#english)

---

## English

ZenWeb turns articles with photos and text into animated slideshows in Chrome. It’s especially useful for browsing travel blogs, photography blogs, and other sites that tell stories through words and images. Click the extension icon to start reading and viewing photos without leaving the tab.

### Support ZenWeb

Voluntary donations keep ZenWeb running. Your contribution helps maintain the extension and improve compatibility with more websites.

**[Donate via PayPal](https://paypal.me/ramonmillanh)**

### Installation

1. Download and unzip the project or clone the repository to your computer.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the [extension](extension) folder containing `manifest.json`.
4. Open an article and click **ZenWeb** in Chrome’s extensions menu.

### Controls

| Action | Control |
| --- | --- |
| Pause or resume | Use the playback button or press Space |
| Pause temporarily | Hover over the photo and move the pointer away to resume |
| Go to the previous or next slide | Left and right arrow keys |
| Jump to another slide or change playback speed | Bottom toolbar |
| Navigate a tall photo at 100% | On-screen arrow or ↓ and ↑ keys |
| Zoom up to 6× while paused | Mouse wheel or `+` and `-` keys |
| Pan while paused | Drag the photo |
| Reset the view and bring back the text | Press `0` |
| Exit full screen or close the slideshow | Press `Esc` |

### Photos and reading

Photos fit the screen by default. Enable **Autoscroll** to view them at 100%. When a photo exceeds the screen width or height, ZenWeb pans across the entire image before advancing. Press the right arrow at any time to skip ahead. ZenWeb remembers Autoscroll and playback speed (0.2× to 2×) for each domain and subdomain across sessions. The speed setting controls both scrolling and slide duration.

Click the domain to open the article in a new tab. Photos and text do not respond to clicks. Close ZenWeb to use the site’s links again.

Text appears on the left. An ellipsis indicates that the paragraph continues on the next slide. Zooming in or dragging a photo hides the text and pauses playback.

ZenWeb looks for high-resolution images in links, `srcset`, `picture` elements, and lazy-loading attributes. During automatic playback, it limits image scaling based on the display’s pixel density. The bottom-right corner of each photo shows available credits and camera details, including the camera model, aperture, exposure time, ISO, and capture date.

ZenWeb works best with HTML articles. It may miss background images, embedded frames, and galleries that haven’t loaded yet. If more photos appear as you scroll through an article, reopen ZenWeb. Metadata may be unavailable if the site removes it, blocks access to the file, or reports a file size over 32 MB.

### Supported platforms and formats

| Platform or format | What ZenWeb recognizes |
|---|---|
| Classic WordPress | Article text, photos, and captions. |
| WordPress with Gutenberg | The main content from the block editor. |
| WordPress with Elementor | The article body, separate from recommended posts. |
| WordPress with Stackable | Certain promotional blocks that ZenWeb skips during playback. |
| Block-based photography blogs | Photo sequences where each image stays visible while you read the text that follows it. |
| Standard HTML | Articles with headings, paragraphs, lists, and images. |
| Schema.org | Article content marked with `itemprop="articleBody"`. |

ZenWeb compares page sections using paragraphs, photos, links, and their relationship to the headline. This helps it find galleries with little text and articles in themes that use `.post-entry`. It also looks for a cover photo immediately before the article and skips recognized menus and recent comment widgets.

Compatibility may vary depending on each site’s theme, plugins, and structure.

🚀 **ZenWeb is constantly evolving.** We continuously test new websites and expand support for more platforms, formats, and publishing styles.

### Privacy and permissions

[Privacy policy](PRIVACY.md#english)

ZenWeb uses `activeTab` to access the current tab temporarily when you activate the extension and `scripting` to run the slideshow in that tab. The `storage` permission lets ZenWeb remember speed and Autoscroll for each site in this browser. Returning to 1× or disabling Autoscroll removes only the corresponding preference. It processes the article in your browser and requests photos and the favicon from their hosting servers. It does not send the article to analytics services or display GPS coordinates.

### Development

The [extension](extension) folder contains the Manifest V3 extension, ready to load without a build step. [worker.js](extension/worker.js) handles clicks on the extension icon. [player.js](extension/player.js) extracts the content and runs the slideshow.

To check the syntax and create `ZenWeb.zip` on macOS or Linux, install Node.js, zip, and unzip, then run `sh scripts/package.sh` from the project root. The archive contains only the extension files. If you use this ZIP, extract it and select the folder containing `manifest.json` directly.

Run `node scripts/test-extraction.cjs` with `jsdom@26` available to Node.js to test extraction. This dependency is only used for tests.

### Third-party component

ZenWeb includes [ExifReader 4.60.0](https://registry.npmjs.org/exifreader/-/exifreader-4.60.0.tgz) under the [Mozilla Public License 2.0](extension/ExifReader-LICENSE). This license applies to ExifReader.

[Back to top](#zenweb) · [Español](#español)
