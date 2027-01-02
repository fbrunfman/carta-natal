# Carta natal

App local para calcular y ver cartas natales, tránsitos y sinastría: rueda en SVG, posiciones, casas y aspectos.
Cálculo con Swiss Ephemeris (Moshier) por `pyswisseph`, zodiaco tropical. Todo corre en tu
computadora; solo usa internet para buscar la ciudad en «Lugar» (Open-Meteo: viaja el nombre de la ciudad, nada más) y,
si la configurás, para la sincronización entre dispositivos (cifrada).

## Instalar como app en el Mac (ícono propio, sin Terminal)

Se hace una sola vez. En Terminal escribí `bash ` (con el espacio al final), arrastrá el archivo
**`instalar-app.command`** a la ventana y apretá Enter. (Así macOS no lo frena por venir de internet;
con doble clic puede avisar que no puede verificarlo, como en `iniciar.command`, más abajo.)

El instalador prepara Python (la primera vez, uno o dos minutos), crea **`Carta natal.app`** en
`~/Applications` y la abre. Después:

- Se abre con doble clic, desde Launchpad o Spotlight. Arrastrala al Dock para dejarla fija.
- Arranca el servidor en segundo plano y abre una **ventana propia, sin pestañas ni barra de direcciones**
  (con Chrome, Edge o Brave si tenés alguno; con Safari u otro, una pestaña común).
- **Cuando cerrás la última ventana, el servidor se apaga solo** unos segundos después. No queda nada
  corriendo. Si la abrís de nuevo, vuelve a arrancar.
- **Corre desde la carpeta donde la instalaste**: lo que cambies ahí se ve al abrir la app (los cambios
  de interfaz, en `static/`, con solo recargar la ventana; los del motor, cerrándola y abriéndola de nuevo).
  Si movés o borrás esa carpeta, la app usa una copia completa que lleva adentro; si el código de la
  carpeta tiene un error y no arranca, también cae en esa copia y lo avisa con una notificación (el detalle
  queda en el registro). Para volver a enlazarla a otra carpeta, corré `instalar-app.command` desde ahí.
- Si el cambio agrega una librería nueva (`requirements.txt`), hay que volver a correr `instalar-app.command`.
  Tus cartas guardadas no se tocan nunca.
- Mientras la ventana está abierta, el Dock normalmente muestra el ícono del navegador (Chrome, Edge o
  Brave) y no el de Carta natal: la ventana la dibuja el navegador. El ícono propio se ve en Launchpad,
  Finder, Spotlight y en el Dock cuando la dejás fija como acceso directo.
- La ventana de la app usa su propio perfil de navegador, así que «lo último que calculaste» no se comparte
  con lo que hayas usado en una pestaña común. Las cartas guardadas sí, porque están en un archivo.
- Si algo falla, un aviso lo dice y ofrece abrir el registro (`~/Library/Application Support/Carta natal/servidor.log`).
- Para que use siempre su copia interna, borrá `Carta natal.app/Contents/Resources/carpeta.txt`
  (clic derecho → Mostrar contenido del paquete).
- Para quitarla: arrastrá `Carta natal.app` a la papelera. El entorno de Python
  (`~/Library/Application Support/Carta natal/venv`) y `ventana` se pueden borrar; `cartas.json` es
  tu archivo de cartas: dejalo si querés conservarlas.

**Alternativa: como web app** (Safari: Archivo → Agregar al Dock; Chrome: Instalar página como app). Queda con su propio ícono
y ventana, pero ese ícono no inicia el servidor: tiene que estar prendido. Para dejarlo prendido siempre, una sola vez:
`bash servidor-siempre.command` (en Terminal, en esta carpeta). Arranca al iniciar sesión en la Mac y, si se cae, vuelve solo.

- Lo que cambia en `static/` se ve recargando; si cambia el motor (los `.py`), hay que correrlo de nuevo.
- Si macOS no lo deja leer esta carpeta, usa una copia (`~/Library/Application Support/Carta natal/servicio`) y lo avisa: en ese
  caso hay que correrlo después de cada cambio.
- Para sacarlo: `bash servidor-siempre.command apagar`. Es un LaunchAgent (`~/Library/LaunchAgents/local.cartanatal.servidor.plist`).
- `Carta natal.app` puede convivir: si el servidor ya está prendido, usa ese.

## Abrir desde Terminal (`iniciar.command`)

Doble clic en **`iniciar.command`**. La primera vez crea un entorno propio (`.venv`) e instala
`pyswisseph`; después abre el navegador en http://127.0.0.1:8765. Para cerrar la app, cerrá la ventana
de Terminal. Esta forma no cierra el servidor sola (eso lo hace `Carta natal.app`).

- Si macOS dice que no puede verificar `iniciar.command` (el archivo no está firmado por Apple):
  elegí «Done», no «Move to Trash». Después, en Terminal, dentro de esta carpeta:
  `xattr -dr com.apple.quarantine .` y volvé a abrirlo. En macOS 15 o posterior, clic derecho → Abrir
  ya no alcanza; la alternativa es Ajustes del Sistema → Privacidad y seguridad → «Open Anyway».
- Si falla la instalación de `pyswisseph`, falta el compilador de Apple: `xcode-select --install`.
- A mano: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/python app.py --open`.
  Con `--idle-exit` el servidor se cierra solo al cerrar la última ventana (lo que usa `Carta natal.app`).

## Qué hace

- **Colores** (de fábrica, la paleta «Océano»): tinta sobre celeste muy claro de día (`--bg` #F1F6FA) y sobre azul marino de
  noche (#0B1622); **lo elegido va en azul** (`--accent`, `--accent-2`: modos, pestañas, filtros, botones principales, la
  tarjeta abierta). Se cambian en Configuración → Apariencia → Colores. Los colores
  de «Cerca de cúspide» y «Viajes» prendidos no cambiaron (`--reach`, `--trip`). El **logo** es una estrella de cuatro
  puntas que toma el color de los botones (cambia con la paleta; arriba a la izquierda, lleva al inicio; también es el ícono de la pestaña, `static/icon.svg`; el ícono de
  `Carta natal.app` sigue siendo el de antes).
- **La barra de arriba** (no hay menú lateral): a la izquierda, el logo y un botón con el nombre de la sección en la que estás
  («Inicio ▾»), que despliega el menú de secciones (Inicio · Luna · Carta, con el nombre de la carta abierta · Combinar;
  con teclado: flecha abajo abre, flechas, Esc); a la derecha, **«Buscar o cambiar de carta…»** (la misma lista de la lupa
  de la carta; no aparece en la página Carta, que tiene su lupa), el tema (luna/sol: claro u oscuro) y el **engranaje** de la
  Configuración. **En la carta, en pantallas de 900 px o más**, el nombre de la carta, la lupa, la ⓘ, Natal / Tránsitos /
  Sinastría (con su ícono, desde 1520 px) y los botones de la carta pasan a esa misma fila (`app.js::paintMerge` pone `data-tbmerge` y las medidas
  `--tb-l`, `--tb-r` y `--tb-mb`): así la rueda tiene todo el alto de la pantalla (1600 × 1000: de 840 a 863 px; 1024 × 768:
  de 504 a 674). Por debajo de 1520 px los botones de la carta quedan solo con su ícono (el nombre está en el tooltip). Los
  datos de nacimiento (fecha, hora, lugar, sistema de casas y la hora UTC) están detrás de la **ⓘ**, con **«Editar los datos»**.
  **En el celular** la barra es solo el ícono de las secciones y el engranaje (se van con el scroll), y la barra de abajo de
  la carta suma **Inicio**.
- **Seis páginas** (Inicio · Luna · Cielo 3D · Carta · Mis cartas · Combinar). La dirección lleva la página
  (`#inicio`, `#sol-luna`, `#luna` y `#luna/2026-10` (el mes, en Sol y Luna), `#cielo`, `#carta`, `#cartas`, `#combinar`): el botón «atrás» del celular vuelve del calendario al inicio y al
  recargar queda la misma página. Sin nada en la dirección se abre **Inicio**.
  - **Cielo 3D** (`#cielo`): el cielo de **ahora** a pantalla completa, con todas las herramientas (Esfera y Horizonte, Qué se ve,
    Capas, Ángulos, Guía, latitud y hora). Con **«Cargar una carta ▾»** (o el buscador de arriba) se ve el cielo de cualquier carta
    guardada, sin cambiar la que está abierta en Carta; con «Ahora» se vuelve. «Ver carta natal» la abre en Carta. Es el mismo
    `cielo3d.js` con `solo: true`; el Cielo 3D de adentro de cada carta sigue igual. Las cartas sin hora no se pueden cargar.
  - **Inicio** (rediseño de noviembre 2026): arriba el título con la fecha, una constelación chica y **«+ Nueva carta»**.
    **«Cielo de hoy» se ve de dos formas** (arriba del cuadro; se recuerda en ese navegador, `carta:homesky`): **Horizonte**, la de
    entrada, y **Mapa**. *Horizonte* es la vista de Cielo 3D «Ahora» en chico (el mismo `cielo3d.js`, con `home: true`): el cielo real desde donde
    estás, con la hora que corre sola, qué se ve a simple vista y a qué hora sale lo demás, y un enlace a la página Cielo 3D. Se arrastra para mirar alrededor (en el celular, de costado:
    hacia arriba y abajo se mueve la página), y la hora se puede adelantar o atrasar. Pide la ubicación al entrar (queda en el
    navegador, `carta:here`); si ya la tiene, solo la actualiza cuando el permiso está dado. Sin permiso, usa el lugar de la última carta.
    En la compu, **dos columnas**: a la izquierda **«Cielo de hoy»** (el mapa es **redondo**) y debajo
    **«Eventos de hoy»**; a la derecha **«Última carta abierta»** (todo el cuadro la abre) y **«Mis cartas»**, en renglones a dos columnas. En el celular y el iPad vertical, una columna: la última
    abierta, Mis cartas, el cielo y los eventos de hoy.
    **Cielo ilustrado** (Configuración → Apariencia → «Cielo de hoy: Simple / Ilustrado»; viaja con la sincronización): el
    cuadro pasa a pergamino (con su propia paleta, igual en claro y en oscuro), con el título en Uncial Antiqua y los
    textos en IM Fell English (incluidas en `static/fonts`, OFL); cada signo lleva **su ilustración** (`static/cielo/aries.webp` …
    `piscis.webp`, cuadradas, recortadas por código en su porción exacta de 30°, así un planeta nunca cae sobre el dibujo de
    otro signo), alrededor el marco pintado (`static/cielo/marco.webp`) y al centro un brillo detrás de la Tierra; los
    planetas van encima pintados (`static/cielo/planetas/*.webp`, recortados en círculo de una plantilla; la Luna lleva
    encima la sombra de la fase del día, `moonShade` en moon.js, y la Tierra del centro también es pintada), con los nombres con un halo claro.
    Las ilustraciones de cada signo tienen su encuadre en `ART_FIT` (sky.js): dónde va la figura, giro y zoom, cubriendo toda la porción.
    El mapa: **el cielo de hoy visto desde la Tierra**. En el centro está la Tierra, alrededor los 12 signos (Aries a
    la derecha y siguiendo en contra de las agujas del reloj, como en la eclíptica) con el color de su elemento, y el Sol,
    la Luna y los planetas en la longitud que tienen ahora (la «R» marca a los retrógrados). La Luna se dibuja con su fase.
    Tocar un planeta dice en qué grado y signo está. Cuando dos están juntos se separan hacia adentro o hacia afuera sin
    cambiar el ángulo (y si en un grupo muy apretado no hay lugar, los círculos se achican un poco); el nombre va del lado
    donde hay lugar (y dentro del círculo). **La Luna de hoy** está en el medio del encabezado (el dibujo de la fase,
    su nombre, el signo y el porcentaje iluminado). **Al tocar la Luna —la del encabezado o la del mapa— se abre el poema** (y desde ahí el calendario lunar): un
    cuadro con **un poema para la Luna en ese signo**, con el nombre del autor y la obra, entero, más desde cuándo está en
    el signo, cuándo pasa al siguiente (y en cuánto) y la próxima fase. Sale uno al azar entre los de ese signo (cada vez que
    se entra al inicio sale otro, sin repetir el anterior; las actualizaciones no lo cambian); la barra de la izquierda lleva
    el color del elemento del signo; con las lecturas apagadas (hoy) el poema no se muestra. Se actualiza solo cada 5 minutos y al volver a la
    pestaña. Los poemas están en `static/poems.js` (uno por objeto, por signo; un poema sin `autor` no sale).
    **El encabezado** es la fecha, y abajo el lugar, la hora y la estación (sale del Sol y del hemisferio; en el trópico no se dice).
    **«Eventos de hoy»** (`static/hoy.js`): la hora de los aspectos que se hacen exactos (conjunción, sextil, cuadratura, trígono y
    oposición), las fases principales, los cambios de signo, los planetas que empiezan a retroceder o vuelven a avanzar, la salida y la puesta del Sol y de la Luna, y la
    salida de Venus, Marte, Júpiter y Saturno cuando es de noche. Lo que ya pasó va atenuado y lo próximo, resaltado. Se piden
    tres cielos (0, 12 y 24 h) en Greenwich y se interpolan en el navegador: el lugar no se manda.
    **Superponer una carta** (solo en «Mapa»): los planetas natales de la carta elegida van en el borde, con un aro, afuera de los de hoy;
    abajo dice los contactos más exactos (menos de 1°) y, al tocar uno natal, quién lo toca hoy (menos de 3°). Se recuerda (`carta:homeover`).
    **El horizonte** lleva el paisaje elegido en Cielo 3D (`static/silueta.js`), de adorno: no es ningún lugar y gira con la vista.
    **«Última carta abierta»** es la que tenés abierta (o la última que abriste), con su rueda en chico (`static/mini.js`, con el
    Ascendente a la izquierda), «Abrir carta» y atajos a **Tránsitos**, **Cielo 3D** y **Notas**. **«Mis cartas»**: solapas
    **Recientes** (las 6 que siguen; `carta:recent`), **Favoritas** (todas) y una por cada grupo con cartas; se recuerda la elegida
    (`carta:hometab`). Cada renglón lleva el grupo en su color, los datos, el **Sol, la Luna y el Ascendente**, la **estrella** de
    favorita (`carta:pins`; también al lado del nombre de la carta) y **«⋮»** (Editar / Favoritas / Eliminar). El Sol, la Luna, el
    Ascendente y la rueda aparecen cuando ya se conocen sus posiciones (en la versión local se calculan solas; en la pública, apenas
    se abre o se crea la carta, o después de calcularlas en Mis cartas). **«Ver todas (N) →»** lleva a **Mis cartas** (en la solapa de un grupo, con ese grupo elegido). Sin cartas:
    «Crear mi primera carta» (o la bienvenida con la sincronización). Al pie, en una línea, dónde se
    guardan las cartas y «Privacidad y copias» (abre la Configuración en *Datos*). No se abre ninguna carta hasta entrar
    a **Carta**. (Los «Tránsitos destacados de hoy» y «Buscar por posición» ya no están en el inicio.)
  - **Mis cartas** (`#cartas`): todas las cartas, en **Lista** (la de entrada) o en **Grilla**; se recuerda la última (`carta:mcview`).
    *Lista*: una tabla con nombre, grupo, nacimiento, lugar, Sol, Luna y Ascendente (los símbolos en el color de su elemento; el grado, al
    pasar el mouse), con los títulos fijos arriba. **Se ordena tocando un título** (de nuevo, al revés; `carta:mcorder`). Por Sol, Luna o
    Ascendente van de Aries a Piscis y por grado, con un separador por signo y cuántas hay («Piscis · 7»); por grupo, un separador por grupo. Las que no
    tienen hora van al final por Ascendente. Las columnas son las que entran (`mcWide`): en el iPad parado, sin grupo ni lugar (el grupo es un punto de color al lado del nombre); en el celular, el nombre y los tres símbolos, y «Favoritas» pasa al menú «···».
    *Grilla*: las tarjetas, en 4 columnas, 3, 2 o 1 según el ancho. El menú de orden vale para las dos vistas. Se ven todas
    seguidas; recién con más de 100 hay páginas (`MC_PAGE`). Cada carta tiene la **estrella** de favorita y **«···»** (Editar / Eliminar, este con dos
    toques); en la lista, además, el lápiz al pasar el mouse. Lo que filtra queda a la vista en **chips con ×**, con «7 de 44» y «Limpiar filtros». Se buscan:
    - **por nombre** (sin importar mayúsculas ni tildes: «agata» encuentra «Ágata»), también con **⌘K** (Ctrl K); en las otras páginas, ⌘K abre la lista para cambiar de carta;
    - **favoritas** y **por grupo** (un desplegable con cuántas tiene cada uno, «Sin grupo» y **«Editar grupos»** para quitarlos; ver «Grupos», abajo);
    - **por posición y por aspecto**, en **«Filtros»** (con cuántas condiciones hay puestas), que abre un panel con dos solapas:
      *Posiciones* (un planeta, el Ascendente o el Medio Cielo en un signo, en una casa o en los dos; sin planeta, el signo o la casa valen para
      cualquiera, y **signo y casa juntos buscan la cúspide**: «Casa II en Piscis»; con **«Cerca de cúspide»**, un planeta cerca de la cúspide de la casa que
      sigue cuenta también en ella, o solo en ella si está en cúspide, con los orbes de *Reglas avanzadas*) y *Aspectos* (conjunción,
      cuadratura, oposición, trígono, sextil o quincuncio, de un planeta con otro o con cualquiera; sin elegir cuál, los duros de los viajes de
      planetas). Los aspectos usan los orbes de Configuración y ahí se pueden **achicar** (5°, 3°, 2° o 1°), no agrandar.
      Tocar un botón lo elige y volver a tocarlo lo suelta; lo elegido se lee en palabras y la lista se filtra sola. **«+ Condición»** lo deja puesto y
      libera los botones para la que sigue; con dos o más, **Y** (se cumplen todas) u **O** (alguna). «Ver N cartas» cierra el panel. Las cartas sin hora no
      entran por casas, Ascendente ni cúspides. Todo se combina con el nombre, las favoritas y el grupo, y cada carta dice lo que encontró («☉ □ ♂ cuadratura con Marte 7°46′»).
    Para buscar por posición hace falta calcular cada carta una vez (`/api/chart`, de a dos a la vez; en la versión pública,
    esperando si el servidor lo pide). Queda en este navegador (`carta:pos`, sin el nombre): las longitudes, la casa de cada
    planeta y sus aspectos, con la firma de los datos de nacimiento (si se edita la carta, se recalcula) y del sistema
    de casas y los orbes (si cambian, se recalculan las casas y aspectos). **Servidor propio:** se calcula solo. **Versión
    pública:** los datos de nacimiento viajan al servidor, así que no se manda nada hasta apretar «Calcular posiciones»;
    después solo las cartas nuevas, editadas o con otra configuración. Abrir o crear una carta guardada (con la hora de
    nacimiento, en Natal) ya deja sus posiciones, sin pedir nada más. Si una falla se dice cuál y hay «Reintentar».
    Test: `e2e_miscartas`.
  - **Sol y Luna** (`sol-luna.js`): la rueda de los dos para explorar. Se arrastra (el Sol cambia la hora; la Luna, el día; el
    zodíaco, el año), se avanza de a hora, día, fase o vuelta, se cambia la latitud y se buscan momentos del ciclo. Abajo, el
    calendario con dos vistas: **Mes** (grilla de lunes a domingo con la fase de cada día al mediodía, el signo en que termina y
    la hora en que la Luna cambia de signo; arriba, las fases principales) y **Año** (todos los aspectos exactos). Tocar un día,
    una fase o un punto lleva la rueda ahí. `#luna` y `#luna/AAAA-M` abren el mes. Horas de la zona del navegador; el
    hemisferio desde el que se ve la Luna sale de la latitud.
  - **Carta**: todo lo de abajo (natal, tránsitos, sinastría), como siempre. Si no hay ninguna carta abierta y hay
    guardadas, abre la primera. **Cambiar de carta**: la lupa
    al lado del nombre abre la lista de las cartas guardadas (con su fecha y la abierta marcada) y un buscador **por nombre
    o por etiqueta** («music» encuentra las del grupo Músico, con la etiqueta al lado; varias palabras se combinan: «music
    bowie»), sin importar mayúsculas ni tildes; Enter abre la primera, flechas para moverse, Esc cierra), más «Nueva carta». En
    tránsitos o sinastría se queda en esa vista con la carta elegida. La lupa no agranda el renglón del título: la rueda
    mide lo mismo. Test: `e2e_cambiar`. **La rueda y su leyenda entran en la
    pantalla**: el encabezado es compacto (la equivalencia de la hora va como una línea gris más, sin recuadro) y la rueda
    se achica según el alto de la ventana y lo que tiene arriba (modos, fecha de los tránsitos, selector de viajes), sin
    bajar de 440 px (`app.js::fitWheel` → `--wheel-room`; con el mandala agrandado en Configuración manda ese tamaño). **Las
    pestañas de las tablas van siempre en una fila**: si no entran (celular, letra grande) se deslizan de costado, el borde
    que corta se esfuma y la elegida queda a la vista. **En escritorio la rueda crece**: el encabezado va en la barra de
    arriba (ver «La barra de arriba»); la leyenda va en **una banda justo debajo de la rueda** (antes, si entraba, iba al
    rincón de abajo a la izquierda). El tope de la rueda es 1100 px. `fitWheel` pone `data-headrow` en `<html>`. Sin el
    anillo de las cúspides, **la línea de cada casa sigue un poco por fuera del zodíaco** hasta su grado (`.cusp-x`), así se
    ve que ese grado es el de la cúspide; el **MC y el IC** van siempre con el grado del lado de la rueda y el rótulo más
    afuera, separados del mandala. **La matriz de aspectos** resalta, al pasar el cursor por una celda, su fila, su columna y
    los dos planetas de la diagonal; los símbolos y los orbes crecen con el ancho. Arriba, **tres niveles**: Natal /
    Tránsitos / Sinastría más grandes; Cerca de cúspide, Viajes y Mover la hora como botones secundarios (en pergamino, sin
    relleno); Notas e Imprimir solo con ícono, separados por una rayita (Notas con su numerito). En pergamino, la pestaña
    elegida lleva un fondo suave en vez de la raya, con más aire cuando la columna es ancha.
    Test: `e2e_escritorio`.
    **Los símbolos de la rueda son ≈ 15 % más grandes** (los círculos de los planetas 27,5 en vez de 24, los signos de la
    pila y del anillo, y los grados, minutos, «R», números de casa y Asc/MC); la pila se reacomodó entre el zodíaco y el
    círculo de las casas y los planetas juntos se separan 7° en vez de 6,2° (`layout.js::SEP`).
    **En el celular (hasta 640 px de ancho) y en el iPad parado** (pantalla táctil vertical de hasta 1100 px: se ve igual que
    el celular, con las tablas a todo el ancho; `PHONE_MQ` en app.js y la misma consulta en style.css), con una carta abierta, abajo hay una **barra fija: Carta · Tablas ·
    Tránsitos · Sinastría** que reemplaza al selector Natal / Tránsitos / Sinastría de arriba. «Carta» es la rueda natal
    sola (con el encabezado más chico entra entera en la primera pantalla); «Tablas», las tablas de la carta natal solas;
    «Tránsitos» y «Sinastría», sus vistas de siempre (rueda doble y tablas). Arriba, el nombre con la lupa y un **ícono de info** al lado: los
    datos de nacimiento (o la fecha del tránsito) y la hora UTC ya no ocupan lugar, se ven al tocar la info (se cierra
    tocándola otra vez o afuera). Si el nombre no entra con los íconos, los íconos pasan arriba del nombre; si el nombre
    solo no entra, se achica (hasta 20 px) y si igual no entra termina en «…» (`app.js::fitTitle`). Test: `e2e_info`.
    **Cerca de cúspide, Viajes e Imprimir viven en un botón flotante** abajo a la derecha (arriba de la barra): al tocarlo se
    despliegan hacia arriba, con su nombre (Viajes con la flechita del filtro al lado). Prender o apagar no lo pliega (se
    ve cómo quedó); Imprimir, el filtro de viajes, cambiar de vista, tocar afuera, Esc o el mismo botón sí. Un puntito en
    el botón avisa si «Cerca de cúspide» o «Viajes» están prendidos. Con la ficha de un planeta o el filtro de viajes abiertos
    (hojas de abajo) el botón se corre. En «Tablas», Tránsitos y Sinastría solo trae Imprimir. Test: `e2e_fab`.
    **En Tránsitos, la fecha va en una pastilla flotante** abajo a la izquierda (al lado del botón flotante): muestra la
    fecha y la hora («11 nov 2026 · 15:23») y el paso («de a 1 día»), con ‹ › para retroceder o avanzar ese paso. Al tocar
    la fecha sube una hoja con todos los controles (fecha, hora, zona horaria, paso y «Ahora»); se cierra con la ×, Esc o
    tocando afuera, y mientras está abierta los flotantes se corren. Los controles ya no ocupan lugar arriba de la rueda.
    Test: `e2e_tpill`. Al bajar, **las pestañas de las tablas quedan pegadas arriba** (dejando lugar al botón
    de las secciones). La barra no está en el Inicio, la Luna ni Combinar, ni en la tableta o el escritorio. Test: `e2e_celu`.
  - **Combinar** (**beta, en construcción**): diez círculos despintados, uno por planeta (Sol a Plutón); al tocarlos
    se pintan con su color. Con uno o más pintados se habilita «Buscar» y sale uno al azar de lo que coincide: con
    **un** planeta, lo que es de ese planeta solo («Neptuno solo»); con dos o más, lo que tiene **todos** los
    planetas elegidos (elegir de más acota). Si no hay nada, lo dice y ofrece las combinaciones que sí tienen algo.
    «Ver otro» (si hay más de uno para esa combinación) no repite el último, y el pie cuenta cuántos hay y cuántos
    están validados. Se ve también con «Solo datos», porque es una búsqueda que se pide a propósito.
    Lo que hay viene del grupo de **Conjugarnos**, tanto lo **validado** como lo que sigue **en debate**; cada
    resultado lo marca con «Validado» (círculo lleno) o «En debate» (círculo vacío). Puede ser un texto, una
    biografía, una película o una canción: las películas y canciones pueden venir sin texto y con un link
    (botón «Ver» o «Escuchar», que abre en otra pestaña y solo acepta http o https), y si el grupo escribió por qué
    lo propuso, se lee debajo («Por qué esta combinación»). Los versos de un poema conservan sus renglones.
    - **Cómo actualizarlo**: en Conjugarnos, página *Grupo* → *Descargar todo (JSON)* (solo quien administra; baja un
      `conjugarnos-….json`), y después `python3 importar_conjugarnos.py conjugarnos-….json`. Reescribe `static/combos-conjugarnos.js` entero (una
      entrada por combinación de planetas) y avisa lo que salteó (un link que no es web, un tipo raro…). Hay que
      subir el cambio (commit y push) para que Render lo publique: es una **foto** del grupo, no se actualiza sola.
    - **Qué no pasa**: los nombres de las personas (quién propuso, votó o comentó), los votos y los comentarios.
      La carta natal se abre con un link, sin ser del grupo, así que solo viaja lo que se ve en la pantalla.
      El export en sí trae esos nombres: no lo subas al repositorio (el `.gitignore` ya deja afuera `conjugarnos-*.json`).
    - **Algo propio**: `TEXTOS_PROPIOS` en `static/combos.js` (un objeto por entrada: `planetas`, `titulo`, `autor`
      y `texto`; opcionales `clase`, `tipo`, `enlace` y `porque`; los párrafos se separan con una línea en blanco;
      una entrada sin título, autor o texto —salvo película y canción—, o sin ningún planeta, no sale).
      Ojo con los derechos de autor de lo que se publica: los fragmentos largos de obras vigentes pueden dar problemas.
    La pantalla está en `static/combinar.js`.
- Fecha, hora local y lugar → posiciones de Sol a Plutón, Ascendente y Medio Cielo. **El nodo lunar está apagado**: no se
  calcula ni se muestra en ninguna parte (ver «Cosas apagadas a pedido», más abajo, para volver a ponerlo).
- Zona horaria histórica con la base IANA (cambios de horario de verano incluidos). Avisa si la hora
  fue ambigua o no existió, y permite fijar el offset UTC a mano.
- Sistemas de casas: Placidus, Koch, Porfirio, Regiomontano, Campanus, iguales y signos enteros (en Configuración). En signos enteros los ángulos
  no son cúspides: la línea gruesa y los grados van en el Asc, el MC, el Dsc y el IC, y no se escribe el 0° de cada casa. (El MC, igual en casas iguales.)
- **Aspectos entre planetas** (conjunción 0°, oposición 180°, trígono 120°, cuadratura 90°, sextil 60°, semicuadratura 45°,
  sesquicuadratura 135° y quincuncio 150°) con orbe y fase aplicativa o separativa. **El Ascendente y el Medio Cielo no
  forman aspectos**: no aparecen en ninguna lista, matriz, cuadrícula, calendario ni línea de la rueda (siguen en las
  posiciones, las casas y el mandala, y se pueden tocar para leer su signo). El orbe máximo sale de esta tabla, por grupo
  de planetas y tipo de aspecto; **entre dos cuerpos de grupos distintos manda el orbe mayor** (Sol con Neptuno: el del Sol):

  | | conjunción, oposición, cuadratura | trígono | sextil | 45°, 135° y 150° |
  |---|---|---|---|---|
  | Sol, Luna | 10° | 8° | 6° | 2° |
  | Mercurio, Venus, Marte | 8° | 7° | 5° | 2° |
  | Júpiter, Saturno | 7° | 6° | 5° | 2° |
  | Urano, Neptuno, Plutón | 5° | 3° | 3° | 2° |

  El Nodo norte (apagado) no está en la tabla: usaría la última fila. En los trígonos de Mercurio, Venus y Marte (7/6) y de
  Júpiter y Saturno (6/5) la hoja trae dos valores; se usa el primero. Los números de fábrica están en `ORB_TABLE` y `HOUSE_ORBS` (`astro.py`) y, iguales, en `ORB_DEFAULTS` (`static/settings.js`): si se cambian, cambiarlos en los dos.
  El orbe de «Tránsitos destacados» es aparte (3°, y 2° en trígonos y sextiles), porque ahí se buscan los aspectos cerrados.
  **Esa tabla es la de fábrica y se puede cambiar** (Configuración → *Orbes*, ver abajo): el navegador manda los orbes
  elegidos con cada pedido (`orbs` en el cuerpo de la solicitud de la carta, los tránsitos y la sinastría) y el servidor
  los sanea (números de 0° a 15°; lo que falte o venga mal queda en el valor de fábrica, así que un pedido sin `orbs`
  calcula como siempre). En la sinastría mandan los de la carta A.
  Pasar el cursor por un planeta, o por una fila de la tabla, resalta sus aspectos, y **sobre cada
  línea resaltada aparece su orbe** (en una etiqueta del color del aspecto, sin pisarse con las otras; lo mismo con el
  teclado al enfocar el planeta). **Con el dedo** (celular, iPad) lo que se toca —un planeta de la rueda, una fila de la
  tabla o un aspecto— queda resaltado, y para volver a ver todos los aspectos se toca **afuera** o **de nuevo lo mismo**
  (tocar otro pasa al otro; arrastrar para desplazarse no lo suelta). Con el mouse sigue como antes: se suelta al salir.
  Test: `e2e_toque`. **Ficha del planeta**: con el dedo y las lecturas apagadas, tocar un planeta de la rueda abre abajo una
  tarjeta con su signo, grados (y «R»), su casa y sus aspectos —los mismos que resalta la rueda—, del más cerrado al más
  abierto, con el orbe y «A» (aplicativo) o «S» (separativo). En tránsitos y sinastría dice de qué carta es cada planeta
  («tránsito», «natal» o el nombre). Se cierra con la ×, tocando afuera, tocando de nuevo el planeta o cambiando de
  vista; leerla (tocar dentro) no la cierra. Con lecturas se abre la ventana del planeta, como siempre. Si el planeta pasa
  a otra casa («Cerca de cúspide») o es un viajero («Viajes»), la ficha trae arriba de los aspectos la misma explicación del
  cartelito (con el borde del color de cada cosa) y el cartelito aparte no se abre; con el mouse, el cartelito de siempre.
  Test: `e2e_fichatip`.
- **Notas de la carta natal**: cada carta guardada puede llevar **muchas notas** (de esa persona). Una nota es un texto
  libre con sus **vínculos**: planetas (en su casa y su signo), casas, el Ascendente, el Medio Cielo y aspectos que tiene
  la carta. Sin vínculos, la nota es sobre la carta en general. Solo se vincula lo que la carta tiene de verdad.
  - **El editor**: en la compu se abre **dentro del drawer de las notas** (ver abajo); en el iPad y el celular, en una
    ventana en el centro (en el celular se acomoda en lo que queda arriba del teclado). Tiene el texto, lo **vinculado** (chips con × para quitar), los **sugeridos por el texto** y
    **«+ Vincular»** (un planeta, una casa, el Asc, el MC o un aspecto de la carta). **No se guarda solo:** el botón
    **Guardar** (o Cmd/Ctrl+Enter) guarda y cierra; cerrar con cambios sin guardar (×, Esc o tocar afuera) pregunta
    «Guardar / Descartar / Seguir editando». «Borrar nota» pide tocarlo dos veces.
  - **Sugeridos**: la app lee el texto en castellano y propone vínculos que se confirman tocándolos (o «Sumar todos»).
    «Un Sol en I en Aries, haciendo cuadratura con la Luna y con Marte en IV, … el ascendente en Piscis» propone ☉ en I,
    la casa I, ☉□☽, ☉□♂, ☽ en IV, ♂ en IV, la casa IV y el Asc. Entiende planetas, signos, casas («en IV», «casa 4»,
    «cuarta casa», «5ta casa», «casas II y VII»), Asc y MC, y aspectos con la palabra («cuadratura con…», «la oposición
    entre…», «Sol y Luna en trígono», «Sol-Luna»). Si el texto dice otra cosa que la carta («Marte en III» y está en la IV,
    o «trígono» y es cuadratura), lo propone igual con un aviso (!). **Las casas siguen la lógica de «Cerca de cúspide»**: si
    Marte está al final de la III cerca de la cúspide de la IV (con los orbes de *Reglas avanzadas*), «Marte en IV» no
    lleva aviso, el aviso de «Marte en V» lo dice («está en la III (y, por estar cerca de la cúspide, en la IV)»), el filtro «casa IV» de las
    notas encuentra las notas de Marte, y los vínculos lo muestran («♂ en III/IV», «casas III y IV», «casa III, en cúspide
    de la IV»). Un número suelto después de «en» o «la» también es
    una casa («Marte en 4»), salvo que siga una unidad («en 3 días»). El texto con símbolos se entiende igual.
  - **«Pasar a símbolos»** (en el editor) cambia los nombres por sus símbolos (Sol → ☉, Aries → ♈, cuadratura → □,
    Ascendente → Asc, Medio Cielo → MC) y las casas a romanos («casa 12» → «casa XII», «cuarta casa» → «casa IV»,
    «Marte en 4» → «Marte en IV»). «Leo» y «Libra» solo después de «en» o «de» (para no tocar «leo mucho»). Se deshace
    con el mismo botón o con Cmd/Ctrl+Z.
  - **La letra de las notas** es Kalam (manuscrita y clara, de Indian Type Foundry) y Plutón va siempre con su símbolo
    astrológico (⯓): el «PL» (♇) de notas viejas o pegado en el texto se cambia solo. Las dos letras van incluidas en `static/fonts` (licencia OFL,
    con sus textos ahí mismo): la app no pide nada a internet.
  - **«Insertar símbolo»** (en el editor) abre una paleta con los planetas, los signos, los aspectos, Asc y MC: tocar uno
    lo escribe donde está el cursor (se deshace con Cmd/Ctrl+Z). Sirve cuando «Pasar a símbolos» no reconoce una palabra.
  - **En la rueda:** con una nota abierta se iluminan sus planetas, sus aspectos, sus casas (sombreadas) y el Asc o el MC;
    lo demás queda tenue. Lo que tiene notas lleva un **puntito dorado** (planetas, número de casa, Asc/MC; el símbolo del
    aspecto, con borde dorado); esas marcas están **apagadas por defecto** y se prenden con «Marcar en el mandala lo que
    tiene notas» en las notas (se recuerda en ese navegador). Con el mouse, pasar por una tarjeta de «Notas» la ilumina.
  - **Leer una nota:** tocar una tarjeta (o una nota de las listas) la abre grande y sin editar (en la compu, en el
    drawer; en el iPad y el celular, en el centro), con sus vínculos iluminados en la rueda y «Editar».
  - **Tocar la rueda:** un planeta, el número o la zona de una casa, el Asc o el MC o el símbolo de un aspecto que tienen
    notas muestran esas notas (y «+ Nota nueva sobre…»). Con el dedo, el planeta abre su ficha, que ya las trae; con
    lecturas, el planeta y los ángulos abren su ventana como siempre.
  - **Las notas** se abren con el botón **«Notas»** de arriba, entre Viajes e Imprimir (con la cantidad); en el celular
    está en el botón flotante. **En la compu** se abren en un **drawer al costado**, debajo de la barra y en el lugar de
    las tablas, **sin oscurecer nada**: el mandala queda a la vista y se puede usar mientras se lee o se escribe. La nota
    (nueva, para leer o para editar) se abre adentro, encima de la lista, con **«‹ Notas»** para volver; Esc cierra la
    nota y, otra vez, el drawer (también la ✕ o el botón «Notas»). Si la nota se empezó desde una tabla o la rueda, al
    guardarla o cerrarla se vuelve ahí (`data-ndock` en la raíz; test `nd_dock`). **En el iPad** (pantallas de hasta 1180 px o
    con el dedo) se abren en un **panel que entra por la derecha**, como la Configuración (en el celular, a pantalla
    completa; el panel de las notas se mueve adentro mientras está abierto), con el nombre de la carta; se cierra con la ✕, Esc o
    tocando afuera. Todas, la más nueva arriba, con sus chips; tocar una tarjeta la abre para leer. **Filtro** por elemento
    (un planeta encuentra también las notas de sus aspectos; una casa, las de los planetas que están en ella); tocar un
    chip filtra por eso. En el iPad y el celular, «Ver en la carta» cierra el panel y va a la rueda con la nota iluminada y un cartelito (Editar, ×).
  - **Atajos:** en Posiciones, Casas y Aspectos cada fila tiene un botón de nota (marcado si hay notas que lo nombran): sin
    notas empieza una nueva ya vinculada; con notas, muestra las que lo nombran y «+ Nota nueva sobre…». En el celular, la
    ficha del planeta lista sus notas y «+ Nota sobre…».
  - Cada vínculo guarda **qué había cuando se vinculó** (signo y casa, el tipo de aspecto): si después se corrigen los
    datos de nacimiento y eso cambió, la nota no se pierde y avisa.
  - Se guardan con la carta (`notes`: una lista de `{id, text, at, refs, snap}`): en la versión pública, en el navegador
    (no pasan por el servidor, tampoco al importar); en el servidor propio, en el archivo de cartas
    (`PUT /api/charts/<id>/notes`). Si el servidor de la Mac es de una versión anterior (quedó abierto al actualizar),
    lo dice y las notas quedan de respaldo en el navegador hasta poder guardarlas (al volver a abrir la carta). Cambiar los datos de la carta no las borra, y viajan al exportar e importar. Las de la
    versión anterior (una por cosa) pasan solas a la lista; una figura de tres queda como nota con sus tres aspectos. Hasta
    150 notas por carta, 24 vínculos por nota y 5000 caracteres. Solo carta natal y solo cartas guardadas. Lógica en
    `static/notes.js` (sin DOM). Tests: `test_notes.mjs`, `test_store_notes.py`, `e2e_notas`.
- **Imágenes propias de cada carta** (solo en la **versión local**, la de la Mac): en **Notas**, **«+ Imagen»** elige un
  archivo (JPG, PNG, WebP…); la app lo achica a 2000 px (WebP) y arma una miniatura antes de guardarlo. Cada imagen tiene
  **título**, **comentario** y **vínculos**, igual que las notas (planeta en su casa y signo, casa, Asc, MC, aspecto; el
  texto propone vínculos y «+ Vincular» los suma a mano), con la foto de cómo estaba la carta al vincular.
  - En la carta: una **tira de miniaturas** arriba de las notas (con el mismo filtro; con el mouse, pasar por una ilumina
    en la rueda lo que vincula), el **puntito** en la rueda, y al tocar un planeta, casa o aspecto que tiene imágenes
    aparecen sus miniaturas (también en la ficha del planeta), con «+ Imagen sobre…». Tocar una la abre **grande**, con
    su comentario, sus vínculos y «Editar» (ahí también se borra).
  - **Galería** (en el menú de secciones, al lado de Mis cartas): las imágenes de **todas las cartas**, con buscador por
    título/comentario, por carta y **por posición** (las mismas filas de símbolos y «Filtros activos» que Mis cartas; en el
    celular se despliega con «Posiciones»): planeta en signo/casa (un planeta encuentra también sus aspectos) y
    aspecto (planeta, tipo —o «conjunción, oposición o cuadratura»— y con qué planeta). Busca por la foto de cada vínculo,
    sin recalcular las cartas. Tocar una la abre; «Abrir la carta» va a esa carta con la imagen abierta.
  - Se guardan en la carpeta de datos, al lado de `cartas.json`: `imagenes/` (cada imagen y su miniatura) e
    `imagenes.json` (el índice). **No se sincronizan** ni van en «Exportar cartas»: para respaldarlas, copiar esa carpeta.
    Borrar una carta desde la app borra sus imágenes; si una carta se borra desde otro dispositivo (sincronización), sus
    imágenes quedan en la Galería como «Carta borrada», para borrarlas a mano. En la versión pública no existe nada de esto
    (`images.py`, `/api/images`; test `images_test`).
- **Símbolo del aspecto sobre cada raya**: en el punto medio de cada línea de la rueda va el **símbolo del aspecto**
  (trígono △, cuadratura □, sextil ✱, semicuadratura ∠, sesquicuadratura, quincuncio, oposición) sobre un fondo del color del
  panel, para que se lea encima de las rayas. Siguen la paleta de la app: **rojo** los tensos (oposición, cuadratura,
  y también la semicuadratura y la sesquicuadratura), **azul** los fluidos (trígono, sextil) y **dorado** el quincuncio.
  Los tres aspectos menores (45°, 135° y 150°) llevan la **raya punteada**, aunque la semi y la sesquicuadratura sean rojas.
  El símbolo de la sesquicuadratura es un cuadrado con la semicuadratura (∠) cruzándole la base. Al resaltar un planeta quedan a pleno los de sus rayas y
  el resto se atenúa, y las etiquetas de orbe se acomodan para no taparlos. Son íconos vectoriales (`ASPECT_SVG` en
  `glyphs.js`), así que se ven igual en todas las fuentes; los usan también la lista de Aspectos, la Matriz, la cuadrícula,
  el calendario, los botones de Configuración y las ventanas de lectura. El estilo **Clásico** también los usa para los
  aspectos (lo que cambia entre estilos son los signos y los planetas).
- **Conjunciones en la rueda**: no llevan raya (sería un punto). En su lugar va un **circulito rojo** en el punto medio
  entre los dos cuerpos, sobre el círculo de los aspectos. Al pasar el cursor por uno de los planetas se resalta y muestra
  su orbe, igual que las rayas.
- **Anillo exterior con las cúspides**: por afuera del zodíaco hay un anillo (una banda con su circunferencia) que lleva, en
  cada cúspide, **grados · signo · minutos** apilados a lo largo del arco, como en otros programas: arriba o a la izquierda
  los grados, en el medio el **signo con el color de su elemento** (rojo fuego, verde tierra, dorado aire, azul agua) y
  abajo o a la derecha los minutos. **Los bordes de las 12 casas saltan el anillo de colores del zodíaco (no lo pisan) y reaparecen en
  este anillo**, con un hueco donde se asienta el signo; los de los ejes (casas 1, 4, 7 y 10) van más gruesos. Los nombres **Asc, MC, Dsc e IC** quedan
  afuera, sobre la prolongación del eje (Asc y MC siguen siendo tocables si las lecturas están prendidas). Si dos cúspides
  quedan tan cerca que sus rótulos se pisarían (casas de tamaños muy distintos), los rótulos se separan lo justo y su borde
  va entero. La letra grande (Configuración) los reacomoda. Funciona con cualquier sistema de casas, en el estilo Clásico
  (el signo va como símbolo de texto) y en la **rueda doble** de tránsitos y sinastría: ahí el anillo va por afuera del de
  tránsitos y los bordes cruzan ese anillo más tenues; las cúspides son las de la carta de adentro. El mandala se achica un poco
  (≈ 8 %) para que entre. **Se puede apagar** (Configuración → *Mandala* → «Anillo exterior con las cúspides»): vuelven
  los grados y minutos sueltos afuera del zodíaco, sin el signo, como antes. La pestaña Casas ya los traía en tabla.
- **Planetas cerca de cúspide** (botón «Cerca de cúspide», arriba a la derecha de la carta natal; viene apagado y solo está en la
  vista Natal): marca los planetas que **pasan a la casa que sigue** y los que **están en las dos**. **Se cuenta siempre
  hacia adelante**, nunca para atrás: lo que importa es cuántos grados le **faltan** al planeta para llegar a la cúspide de
  la casa que sigue; un planeta que ya pasó una cúspide es de esa casa y nada más. Los orbes de fábrica salen de la segunda
  tabla de la hoja (en las otras casas la hoja trae «3/2» y se toma un solo valor, 2,5°, el promedio):

  | | cúspide angular (casas 1, 4, 7, 10) | cúspide de las otras casas |
  |---|---|---|
  | En cúspide: pasa a la casa que sigue | hasta 4° | hasta 2,5° |
  | En las 2 casas: cuenta en las dos | de 4° a 7° | de 2,5° a 5° |

  *En cúspide*: si le faltan hasta esos grados, el planeta cuenta en la casa que sigue **y ya no en la suya**. *En las 2
  casas*: si le faltan más que eso y hasta estos grados, cuenta **en las dos**. Lo calcula el servidor (`_house_reach` en
  `astro.py`; la respuesta de la carta trae `house_reach`, con `kind` = `pass` o `both`, la casa donde cae, `also` = la
  que sigue y `dist` = los grados que le faltan). Cómo se ve: en la **rueda**, los planetas que pasan se dibujan **adentro de la casa que sigue**, con la pila de siempre (círculo, grados, signo y minutos, en la misma zona de los demás planetas) y un **borde violeta**: macizo si cuentan solo en la que sigue (el planeta sale de su casa), punteado si cuentan en las dos (queda su pila en la casa propia y otra copia en la que sigue). Una raya sale de la posición real, sobre la graduación. Se acomodan con el mismo reparto de siempre (`placePlanets`): como acaban de pasar la cúspide, quedan antes que los planetas de esa casa. Al pasar el cursor se resalta el planeta (las dos copias) y sus aspectos; al **tocar**, o con Enter, sale un **cartelito** con la misma explicación del hover («Venus está en la casa 5, a 0°28′ de la cúspide de la 6: cuenta en la 6 y no en la 5»); se cierra al tocar afuera, con Esc o al desplazar, y con las lecturas prendidas trae un botón «Ver lectura». En **Posiciones**, junto a la casa, `→ 11` (cuenta en la 11 y no en
  la suya) o `+ 11` (cuenta en las dos). En **Casas**, el planeta que pasa sale de su casa y aparece en la que sigue con
  borde macizo; el que cuenta en las dos queda en la suya y aparece también en la que sigue con borde punteado. La leyenda
  de la rueda y una nota debajo de las tablas lo explican con los orbes que se estén usando. Se recuerda (`spill` en
  `carta:cfg`). Los orbes se cambian en Configuración → *Orbes*. No cambia la casa que figura en el resto de la app.
  **Servidor de una versión anterior**: el cálculo vive en `astro.py`, y la página nueva puede estar hablando con un servidor que sigue
  abierto con el cálculo viejo (hay que cerrar la ventana de Carta natal, esperar unos segundos y volver a abrirla). La
  respuesta de la carta trae `orbs_v: 2`; si falta, la página no usa lo que el servidor calculó de las casas y avisa arriba
  (solo si hay orbes cambiados o «Cerca de cúspide» prendido).
- **Viajes de los planetas por las casas** (solo carta natal): un planeta «viaja» a una casa que no es la suya y ahí también actúa.
  Se calcula en el navegador (`static/trips.js`, sin DOM) a partir de los aspectos que ya trae el servidor
  (los mismos orbes de Configuración, estén o no a la vista en la rueda), las casas de cada planeta y las cúspides. Hay tres
  tipos, todos con aspectos duros: **por aspecto** (dos planetas en aspecto duro se intercambian de casa: Saturno en la III en
  oposición a Venus en la IX → Saturno viaja a la IX y Venus a la III), **por eje** (un planeta pegado a una cúspide, antes o
  después, viaja a la casa opuesta: Mercurio pegado a la cúspide de la V → viaja a la XI) y **por implicancia** (un planeta en
  aspecto duro con otro viaja a las casas cuya cúspide está en un signo que rige ese otro: Venus se opone a Saturno, que rige
  Capricornio, y la VIII tiene Capricornio → Venus viaja a la VIII; Saturno se opone a Venus, que rige Libra y Tauro → Saturno
  viaja a la V y a la XII). Un planeta nunca viaja a la casa donde ya está. Probado con la carta del pizarrón: da exactamente
  esos seis viajes.
  - **Pestaña «Viajes»** (carta natal, después de Casas): los tres grupos con la cantidad, y cada viaje con la notación del
    pizarrón y números romanos, `♄ → IX (♄ ☍ ♀ IX)` · `☿ → XI (☿ ☌ V)` · `♀ → VIII (♀ ☍ ♄ reg. de ♑ VIII)`. Al tocar una fila
    se lee la explicación en palabras (otra vez para cerrarla); al pasar el cursor, la rueda resalta el planeta.
  - **Botón «Viajes»** (arriba a la derecha de la carta natal, apagado de fábrica): dibuja en la rueda a cada viajero, solo el
    círculo del planeta, dentro de la casa a la que viaja, con borde **macizo** (por aspecto), **doble** (dos anillos, por eje) o
    **punteado** (por implicancia); si un planeta llega a una casa por más de un camino es un solo círculo, con el borde del
    tipo más fuerte. Al enfocar al planeta o a uno de sus viajeros sale una **flecha** desde su lugar hasta cada casa a la que
    viaja. Al **tocar** un viajero (o Enter) sale el cartelito con la explicación en palabras, un párrafo por camino; se cierra
    al tocar afuera, con Esc o al desplazar. Funciona junto con «Cerca de cúspide». Se recuerda (`tripsOn` en `carta:cfg`).
    Al prenderlo, el botón suma una **flechita ▾** que abre el **filtro de viajes** flotando debajo (en el celular, una hoja
    que sube desde abajo, arriba de la barra): no ocupa lugar arriba de la rueda, que no se mueve. Se cierra con la ×, Esc o
    tocando afuera (tocar las fichas no lo cierra). Con un filtro puesto, el botón dice cuántos se dibujan («Viajes 7/10»,
    o «11/12» por casa). Test: `e2e_tpop`. En el filtro se elige ver los viajes **«por Planeta»** (de fábrica) o **«por
    Casa»**, y nunca las dos cosas a la vez; se despliega solo la lista elegida. Por Planeta: una ficha por planeta con a cuántas
    casas viaja. Por Casa: una ficha por casa, I a XII, con cuántos viajeros llegan a ella (la casa de llegada, que es donde se
    dibuja). Vienen todas marcadas y se desmarcan de a una, con **Marcar todos / Desmarcar todos** (planetas) o **Marcar todas /
    Desmarcar todas** (casas). Al cambiar entre Planeta y Casa, o al volver a prender «Viajes», vuelve a estar todo marcado y
    rige solo el filtro elegido (no se guarda). La pestaña «Viajes» sigue mostrando todos los viajes. No sale en la hoja impresa.
  - **Configuración → «Viajes de planetas»** (`trips` en `carta:cfg`): los **aspectos duros** que cuentan (de fábrica los cinco:
    conjunción, oposición, cuadratura, semicuadratura y sesquicuadratura; se puede sacar cualquiera), el **orbe a la cúspide**
    del viaje por eje (de fábrica 1° en las angulares y 1° en las otras, de 0° a 15°) y **«Con Cerca de cúspide»** (prendido de
    fábrica): la casa de cada planeta es la del botón «Cerca de cúspide» (con los orbes de *Planetas cerca de cúspide*), esté o no
    prendido ese botón. Un planeta **en cúspide** cuenta en la casa que sigue: viaja desde ella y el que se intercambia con él
    por aspecto llega a ella; uno **en las 2 casas** cuenta en las dos: viaja desde las dos, no viaja a ninguna de ellas, y el
    otro llega a cada una. Las explicaciones lo dicen («Mercurio está entre las casas VI y VII…», «Venus está en la casa VI, en
    cúspide desde la V…»). Los **regentes** son siempre los modernos,
    como en la cruz de elementos (Escorpio de Plutón, Acuario de Urano, Piscis de Neptuno): ya no hay opción de regentes
    tradicionales. «Restablecer viajes» vuelve a los de fábrica. Lo guardado con los valores de fábrica de antes (oposición y
    cuadratura, 4° y 2,5°), o con los del medio sin tocar (conjunción, oposición y cuadratura), pasa solo a los de ahora; lo que se haya
    elegido a mano se respeta. Solo viajan los diez planetas
    (sin nodo).
  - No sale en la hoja impresa (la rueda sí, con los viajeros si el botón está prendido).
- **Zoom y pantalla completa de la rueda** (`static/zoom.js`): arriba a la derecha de la rueda hay **+** y **pantalla
  completa**; al acercar aparecen **−**, el porcentaje y **ver la rueda entera**. El zoom cambia el `viewBox` del `<svg>`
  (se redibuja nítido) y solo toca la rueda, no las tablas ni la página. Hasta 600 %.
  - Compu: **Ctrl o ⌘ + rueda del mouse**, o **pellizco en el trackpad**, acercan donde está el cursor. Acercada, la rueda
    del mouse (o dos dedos en el trackpad) y **arrastrar** la mueven; arrastrar no abre la lectura del planeta.
  - Celular y tablet: **pellizcar con dos dedos** acerca; acercada, **un dedo** la mueve. Sin zoom, un dedo hace scroll
    de la página como siempre.
  - **Pantalla completa**: solo la rueda, con el nombre y los datos arriba a la izquierda; pide la pantalla completa del
    navegador si la hay (en el iPhone no existe: ocupa toda la ventana). El mouse sigue marcando aspectos y la ficha se
    abre igual. Ahí la rueda del mouse acerca sola, y **+ / − / 0** acercan, alejan y vuelven al 100 %. Se sale con
    **Esc** o con el mismo botón.
  - El zoom se mantiene al mover la hora o cambiar de vista; con otra carta vuelve a la rueda entera. Al imprimir sale
    la rueda entera.
- **Qué aspectos se ven** (Configuración → *Aspectos*): ocho botones, uno por tipo (conjunción, oposición, trígono,
  cuadratura, sextil, semicuadratura, sesquicuadratura y quincuncio). Apagar uno lo saca de **la rueda** (rayas, símbolos y circulitos),
  **la lista de Aspectos**, **la Matriz y la cuadrícula**, **los aspectos de tránsitos y sinastría** y **el calendario de
  aspectos exactos**; volver a prenderlo los trae de vuelta. Es solo de la vista: el cálculo no cambia, y «Tránsitos
  destacados» y «Próximamente» (que buscan sus propios aspectos cerrados) no se filtran. Se recuerda en el navegador
  (`aspOff` dentro de `carta:cfg`) y «Restablecer» los prende todos.
- **Matriz** (antes «Cuadro»; pestaña en las tres vistas; en la carta natal es la **primera** y la que se abre): los aspectos en escalera, con cada planeta como un círculo de
  color en la diagonal y, en cada celda, el **símbolo del aspecto con su orbe debajo**, como `0S41` o `3A49`
  (grados, **A** aplicativo o **S** separativo, minutos; la clave se explica en el botón de información, arriba a la derecha). Las celdas vacías son pares sin aspecto. Natal: todos contra todos
  (sin Ascendente ni Medio Cielo). Tránsitos y sinastría: filas = la carta de adentro, columnas = la de
  afuera. En tránsitos y sinastría la **cuadrícula** de aspectos lleva el mismo símbolo y orbe en cada celda. Al pasar el cursor se ve el orbe y la fase completos, y la rueda resalta el par y muestra su orbe sobre la línea. En el
  celular o la tablet, donde no hay cursor, se toca la celda y se abre la ventana del aspecto.
- **Elementos** (solo natal): una cruz con Fuego arriba a la izquierda, Aire arriba a la derecha, Tierra abajo
  a la izquierda y Agua abajo a la derecha. Cada cuadrante lista los planetas personales (Sol a Saturno, sin
  Urano, Neptuno ni Plutón) y el Ascendente según el elemento de su signo, sin porcentajes. El regente del
  Ascendente queda marcado en su cuadrante si es un planeta personal; con la regencia moderna, Escorpio,
  Acuario y Piscis tienen regentes transpersonales (Plutón, Urano, Neptuno) y no se marca ninguno. Debajo no va ningún texto. Ya no hay
  opción de «regente tradicional» en esta pestaña.
- **De fábrica** (desde fines de diciembre 2026): estilo **Moderno**, cielo de hoy Simple y **Avenir Next** en la app y en las notas. Lo guardado con los
  valores de antes (Pergamino, Redondeada, «Pluma») pasa solo a los de ahora, una vez (`v: 4` en `carta:cfg`); lo elegido después se respeta.
- **Estilo «Pergamino»** (Configuración → Apariencia → «Estilo de la app: Pergamino / Moderno»; viaja con la sincronización): papel con textura, títulos y nombres en EB Garamond, botones en azul tinta con filete dorado. **No tiene
  modo oscuro**: mientras está elegido la app va siempre clara (settings.js pone `data-theme="light"` sin tocar el tema
  guardado, que vuelve al pasar a «Moderno») y se esconden el botón de la luna y la opción «Tema». En la **carta**: en
  pantallas anchas la barra va en dos filas (el nombre y una constelación arriba; Natal / Tránsitos / Sinastría y los
  botones con nombre abajo, centrados; con nombre desde 1280 px, antes solo el ícono), el nombre en grande arriba de la
  rueda («Pepe · Carta natal», `#parchTitle`), la rueda y las tablas en cuadros de pergamino con doble filete dorado y
  adornos en las esquinas, la banda de los signos en **acuarela** (el filtro `#wcTex` que pone wheel.js), todo en Garamond
  y la matriz de aspectos con grilla y el orbe como «6°49′» (aplicativo o separativo al pasar el cursor). Al elegirlo se
  apaga el anillo de las cúspides (los grados quedan afuera de la rueda, como en el diseño), el cielo de hoy pasa a
  **Ilustrado** y las notas a la letra **«Pluma (antigua)»** (IM Fell English Italic, en `static/fonts`); al volver a
  **Moderno**, el cielo de hoy pasa a **Simple** y las notas, si estaban en «Pluma», a Avenir Next. Todo se puede volver a cambiar. La barra de la carta va en **una fila**, como en el estilo moderno (sin la constelación). En vez del
  lápiz, **una pluma** para editar (el SVG lleva los dos, `.ic-pencil` y `.ic-quill`). Las tarjetas y los cuadros llevan
  **ribetes**: doble filete dorado, rulos en las esquinas y un adorno arriba al medio. El **calendario lunar** (y todas
  las lunas que dibuja `moonIcon`) usa la Luna pintada con la sombra de la fase (`setMoonArt` en moon.js).
  Todo bajo `:root[data-look="parch"]` en `@media screen`: **la hoja impresa sale como siempre**. Test: `parch_test`.
- **«No sé la hora»** (casilla debajo de la fecha y la hora en el formulario): la hora queda deshabilitada y la carta se
  calcula a las **12:00** (el medio del día: el menor error posible), y se guarda así (`notime: true`; viaja en las copias y
  con la sincronización). La carta se ve **sin Ascendente, Medio Cielo ni casas**: la rueda va con 0° de Aries a la
  izquierda y sin cúspides ni ejes, Posiciones sin Asc/MC ni columna Casa, sin las pestañas Casas, Viajes y Superposición,
  sin «Cerca de cúspide» ni los viajes, Elementos sin el Ascendente, el Resumen sin las entradas a casas. Un
  aviso arriba de la carta dice **«Hora desconocida: sin Ascendente ni casas»** y dónde está la Luna ese día (todo el día en
  un signo, o «cambia de signo ese día: puede estar en Aries o en Tauro»). **«Probar horas»** (o «Mover la hora») muestra
  la carta entera con una hora de prueba que se mueve de a 1 hora (o el paso que se elija): el Ascendente y las casas cambian;
  **«Guardar esta hora…»** abre los datos con esa hora y la casilla destildada, y **«Volver a sin hora»** la deja como
  estaba. En las tarjetas: «sin hora» en vez de la hora y **«Asc ?»**; en «Buscar por posición» cuentan para signos y
  aspectos, no para casas ni Ascendente. Test: `notime_test`.
- **Grupos**: cada carta puede estar en **varios grupos**. **Amigos, Familia, Consultantes y Famosos** vienen de fábrica;
  **«+ Grupo»** crea otro (Enter lo crea ya marcado, Esc lo deja) y queda mientras alguna carta lo tenga. Se marcan en el
  formulario de la carta (debajo del nombre); las tarjetas los muestran y Mis cartas filtra por grupo. Se guardan con la
  carta (`groups`: hasta 12 nombres de hasta 30 caracteres, sin repetir sin importar mayúsculas ni tildes; los valida
  `store.clean_groups`), viajan al exportar y, al importar una carta que ya está, se le suman los grupos que trae.
  **Quitar un grupo**: Mis cartas → Grupos → «Editar grupos»; cada grupo lleva una ✕. El primer toque pide
  confirmar («¿Quitar «Famosos» de 3 cartas?», se desarma a los 6 s), el segundo lo saca de todas sus cartas (las demás
  etiquetas quedan). Si es de fábrica deja de aparecer también en el formulario: queda en la configuración (`groupsOff`,
  viaja con la sincronización) y **«Volver a poner …»** lo trae de nuevo. «Listo» vuelve al filtro. Test: `gedit_test`.
- **Lugar** (en el formulario): un **autocompletado** con las localidades de todo el mundo de la **API de geocodificación de
  [Open-Meteo](https://open-meteo.com)** (gratis y sin clave para uso no comercial; datos de [GeoNames](https://www.geonames.org)):
  cada resultado trae provincia o estado, país en castellano, coordenadas y zona horaria. Encima de eso, la app entiende
  abreviaturas («gral», «pto», «sta», «cnel»…), números («9 de julio», «25 de mayo») y algunos apodos («caba», «capital
  federal», «mdq», «cdmx»); después de una coma filtra por provincia o país («san martín, mendoza»; sin coma, si no aparece
  nada, prueba igual: «rosario santa fe»), y ordena por qué tan bien coincide y por población (las de Argentina pesan más).
  Se elige con ↑ ↓ y Enter (Enter no envía el formulario; Esc cierra solo la lista), con el mouse o con el dedo, y llena
  latitud, longitud y zona horaria, que se ven debajo para revisarlas. **Quién le pregunta a Open-Meteo es el servidor de la
  app** (`POST /api/places` → `places.py`), no el navegador: Open-Meteo no ve la IP de nadie, solo recibe el nombre de la
  ciudad que se escribe, y lo ya buscado queda en memoria (una semana; lo que no encontró nada, una hora). En la versión
  pública cuesta 0,2 pedidos de los límites. **Sin Open-Meteo** (sin internet, caído) se usa la lista corta de
  `static/places.json`. Open-Meteo pide no pasar de ~10.000 búsquedas por día y nombrarlo (está en Configuración → Datos).
  `CARTA_NATAL_GEOCODER` cambia la dirección de la API (para pruebas). Test: `e2e_lugar`.
- **El globito**: debajo de «Lugar» se ve un globo terráqueo chico girado hacia el lugar (el punto en el centro), con las
  coordenadas y la zona horaria con su diferencia con UTC **en la fecha de la carta** (Madrid: GMT+1 en enero, GMT+2 en
  julio). Se actualiza al elegir un lugar y al cambiar a mano latitud, longitud, zona, offset o fecha; si la zona está mal
  escrita dice «zona desconocida». Sirve para darse cuenta de que el lugar no es el que se quería (otro Rosario, signos
  cambiados en las coordenadas). Se dibuja punto por punto en un `<canvas>` (`static/globe.js`) sobre `static/land.png`
  (tierra/agua de 1024×512, Natural Earth 1:50m, dominio público; 26 KB que se bajan la primera vez que se abre el
  formulario). Funciona sin internet y sigue el tema claro u oscuro. Test: `globo_test`.
- **Crear y editar cartas**: el formulario se abre en una **ventana en el centro** al tocar **«Nueva carta»** (en la
  lista de la lupa, en «Buscar o cambiar de carta…» o en el inicio; en blanco) o **«Editar los datos»** (en la ⓘ de la
  carta, con sus datos). Abajo de todo, con una carta guardada abierta, **«Eliminar esta carta»** (dos toques; la
  confirmación espera 6 segundos) la borra y vuelve al inicio. Hay **un solo botón**, **«Calcular y
  guardar»** (también con Enter en cualquier campo): valida los datos, guarda la carta (hace falta un nombre), la
  calcula, cierra el formulario y la muestra. Con una carta guardada abierta dice **«Calcular y guardar cambios»** y
  actualiza esa carta; **«Guardar como carta nueva»** la duplica en vez de pisarla. Si falta algo (el nombre, la
  fecha…), no se guarda nada y el aviso queda debajo del formulario hasta que se corrija un campo. La **✕** de arriba
  (o Esc) cierra el formulario sin guardar y vuelve a como estaba antes de abrirlo (los campos, la carta elegida).
  El *sistema de casas* ya no está en el formulario: es una preferencia de la vista, está en
  Configuración, vale para todas las cartas y se aplica al instante, sin apretar nada.
- **Imprimir** (botón arriba a la derecha de la carta): abre la **vista previa**, con las hojas A4 como van a salir y los
  controles al costado (en el celular, abajo). Cada cambio se ve al instante:
  - **Título**: el de la hoja; no cambia el nombre de la carta, y vuelve al de siempre al pasar a otra carta.
  - **Qué va, y en qué orden**: cada parte se prende o se apaga y se arrastra de los puntitos (o con las flechas del
    teclado). Natal: Mandala, Posiciones, Casas, Matriz de aspectos, Elementos y Aspectos; tránsitos: Mandala, Tránsitos,
    Matriz y Aspectos; sinastría: Mandala, Superposición, Matriz y Aspectos. Posiciones y Casas seguidas van una al lado
    de la otra. Atajos: **Solo el mandala**, **Mandala y matriz** (los dos en una hoja) y **Todo** (la natal, dos hojas).
  - **Tamaño del mandala**, de 7 a 18,6 cm; lo que no entra pasa a la hoja siguiente. Si no se toca, lo elige la app.
    **«Con la matriz en la misma hoja»** pone la matriz debajo del mandala y achica el mandala lo justo para que entren (prendido solo cuando van
    nada más que esos dos).
  - Los **Elementos** salen en la misma tabla de dos por dos de la app; si van junto a la Matriz de aspectos (de fábrica), al lado.
  - **Color o blanco y negro** (la banda de los signos en blanco, para no gastar tinta; líneas y letras siguen nítidas).
  - **Detalles**: datos de nacimiento, hora UTC y referencias de las líneas.
  Se recuerda por vista (menos el título), y Ctrl/Cmd + P imprime eso mismo sin abrir la vista previa. Después se abre la
  impresión del navegador, donde también se guarda como PDF. Sale sin menú, **siempre en claro** y sin la fecha, el título ni la
  dirección que el navegador escribe en los bordes (la página va sin margen y el blanco lo ponen las hojas).
- **Mover la hora** (carta natal; botón de arriba, entre Viajes y Notas; en el celular, en el botón flotante): abre
  `‹ paso ›` para correr la fecha y la hora de la carta de a **1 minuto, 5 minutos, 15 minutos, 1 hora, 1 día, 1 semana,
  1 mes o 1 año** (meses y años sobre el calendario), y se recalcula todo: rueda, tablas, casas, aspectos. Muestra la hora
  que se ve y cuánto se movió («+1 h 15 min»), también en el subtítulo y en lo que se imprime. **No cambia la carta
  guardada**: «Volver a la de nacimiento» la deja como estaba (también apagar el botón, cambiar de carta o editarla) y
  «Guardar esta hora…» abre los datos de la carta con esa fecha y hora para guardarlas (sirve para rectificar). Con la
  hora movida no se muestran las notas (son de la hora de nacimiento). En Tránsitos y Sinastría no se usa: la carta
  natal va con su hora; al volver a Natal sigue movida. En el celular, la hora va en una pastilla abajo con ‹ ›, como
  la fecha de los tránsitos, y tocarla abre los controles. Test: `nd_shift`.
- **Cielo 3D** (`cielo3d.js`, `cielo3d.css`; al lado de Sinastría, en el celular en el botón flotante): la esfera del cielo de
  la carta abierta vista desde afuera, con la Tierra en el centro y el lugar de nacimiento arriba. No es un modo: va **por
  encima de la carta natal**, que sigue dibujada debajo. **«Ver carta natal →»** (o la ✕, Esc o la pestaña Natal) gira la
  cámara hasta mirar la eclíptica de frente, desde su polo norte y con el Ascendente a la izquierda, y el anillo termina justo
  sobre la rueda (`wheelAt` lee dónde está, con su zoom; los planetas van al lugar donde los dibuja, `data-disp`); al abrir,
  el recorrido inverso. Al volver, la hora se rebobina a la de nacimiento: lo que se mueve en Cielo 3D no cambia la carta. Los colores de los signos y los planetas se leen de la rueda y de la CSS.
  - **Capas** (se recuerdan en `carta:sky3d`): eclíptica, horizonte, meridiano, planetas, casas, ecuador celeste, eje de la Tierra y
    camino del Sol de hoy. Tocar un nombre, un ángulo o un planeta lo resalta y lo explica.
  - **Dos estilos** (arriba en «Capas»; se recuerda y vale para la Esfera y el Horizonte). **Simbólica**: la eclíptica es una banda de cristal con
    los colores de los elementos, y los planetas, el Sol y la Luna van como medallones. **Naturalista**: solo la línea dorada con sus divisiones y
    símbolos chicos; el Sol es un disco de luz, la Luna muestra su fase y los planetas son puntos según su brillo (aproximado: `SEEN_AS`), apenas
    marcados de día. En la esfera los medallones quedan en los dos estilos, la línea va en el borde de afuera (el radio 1, donde cruza de verdad
    el horizonte y el meridiano) y cada planeta se une con un trazo a su grado; la banda tiene canto y graduación de 10°, 5° y 1°, con los números
    10 y 20 de cada signo si hay lugar. En el Horizonte la línea va por el centro de la banda y el trazo se ve solo con el planeta elegido. Al
    elegir un planeta se ilumina su signo y se lee su posición. En Inicio siempre es la Simbólica.
  - **Paisaje** (en «Capas», con el Horizonte a la vista): ciudad, montañas, bosque, mar o llanura (`static/silueta.js`), en capas cuyos colores
    cambian con la luz; en la ciudad se prenden ventanas y en el mar se refleja el Sol o la Luna. Es de adorno: ninguno es un lugar real.
  - **La Vía Láctea** está en su lugar real y gira con el cielo: `static/via-lactea.js` guarda manchones de luz sacados de los contornos de
    brillo de d3-celestial (mapa de José R. Vieira); en el Horizonte aparece recién con el cielo oscuro (Sol 9° bajo el horizonte o más).
  - **Horizonte** (al lado de «Esfera»): el mismo cielo **desde adentro**, parado en el lugar. El horizonte queda recto y los signos
    suben por el Este. El color del cielo sale de la altura real del Sol, y los tonos del amanecer y el atardecer van del lado donde está; debajo del horizonte todo se apaga de a poco; las estrellas son las reales (hasta magnitud 4,2; `stars.js`) y el perfil del suelo es de adorno. N · E · S · O
    giran la vista, arrastrar mira alrededor y hacia arriba, el zoom (rueda del mouse, + y −, o dos dedos; también en la esfera) llega a mostrar la bóveda entera, y tocar un ángulo o un planeta lleva la vista a él.
    Siempre con cielo propio (no cambia con el tema). El pase entre las dos vistas es animado.
  - **Casas**: los límites como líneas del cielo del lugar, los rayos y los números (en la esfera) y «Casa N» junto al aro (en el
    horizonte), en el sistema elegido para la carta. En Placidus cada línea une los puntos que hicieron 1/3 o 2/3 del camino entre el
    horizonte y el meridiano, así que no se mueven con la hora. `houseCusps` repite los siete sistemas de astro.py para poder animar;
    con la hora quieta se usan las cúspides del motor. Koch no tiene líneas.
  - **Guía** (pestaña), dos recorridos de tres pasos con los datos del cielo que se está viendo: **El Ascendente** (el segundo paso corre
    una hora) y **Las casas** (el segundo sigue al grado que asoma hasta el Medio Cielo; siempre en Placidus). Al salir, la hora vuelve
    a donde estaba.
  - **Ahora** (arriba del panel, al lado de «Nacimiento»): el cielo de este momento donde está quien mira, con la hora corriendo sola. «Qué se ve»
    lista lo que está a la vista y hacia dónde mirar, lo de telescopio y a qué hora sale lo demás (`cielo-ahora.js`); la Luna lleva su fase.
    **La ubicación** se le pide al navegador recién al tocar «Ahora», queda en ese navegador (`carta:here`, redondeada a ~1 km) y **no se manda
    al servidor**: el motor calcula el cielo de Greenwich y acá se lo gira. Sin permiso se usa el lugar de la carta. Necesita https o 127.0.0.1.
  - **Vistas de la esfera** (botón junto a + y −, o las teclas 1, 2, 3 y 0): **Cuadrantes** (desde el Norte: el horizonte y el meridiano en cruz, con el
    Este a la izquierda), **Meridiano** (desde el Este), **Desde arriba** (desde el cenit) e **Inicial**. La esfera gira de a poco hasta ahí, se vuelve
    a centrar y suelta «Seguir la eclíptica». Con zoom, se mueve de lugar con dos dedos o con Shift y arrastrar; al alejarse vuelve sola al centro.
  - **Cámara** (en la esfera): fija en el lugar (el aro se bambolea) o **«Seguir la eclíptica»**: la cámara acompaña al aro, que se ve siempre
    abierto y con el Ascendente a la izquierda, y lo que se bambolea es el horizonte. Arrastrar gira; doble clic la vuelve a su lugar.
  - **Hora**: es la misma de «Mover la hora». Si se mueve acá, la carta queda en esa hora al volver (la guardada no cambia).
  - **Latitud**: de −90° a 90°, solo para explorar; al volver a la carta vuelve a la suya.
  - **Cálculo**: el motor da la carta; entre un cálculo y otro la hora sidérea sale del MC y avanza con el reloj, y al soltar
    la hora se piden las posiciones exactas. `/api/chart` trae además `blat`, la latitud eclíptica de cada cuerpo.
  - Sin hora de nacimiento no aparece (sí al «Probar horas»).
  **«Ver el giro de un día»** (en Esfera; en el celular, «Ver giro»): la cámara queda quieta y el cielo da una vuelta entera en unos 24 segundos. El aro
  de signos deja un rastro, una línea por hora, y 0° de Cáncer y 0° de Capricornio dibujan los dos bordes de la franja (los trópicos). Se prenden solos el
  eje y el ecuador, y se esconden los planetas, las casas y el meridiano; play y pausa andan igual, para atrás lo desarma, y al terminar se puede girar con
  el dedo. «Salir del giro» (o pasar a Horizonte, a la guía o a la carta) devuelve la hora, las capas y la cámara de antes.
  **«Apuntar»** (en Horizonte; solo en celular y iPad, y en una página segura: la versión pública sí, `http://` por la red de casa no): la vista sigue
  al aparato. El centro del cuadro, con una mira, es el punto que queda detrás de la pantalla, y abajo dice qué hay ahí («Saturno en Aries · Noroeste, a 34°»). Arrastrar de costado
  mientras se apunta **alinea**: corrige la brújula hasta que se apaga. Se apaga con el botón, con N/S/E/O, al cambiar de vista o al salir. `static/apuntar.js`: el giroscopio
  da el movimiento y la brújula, el norte (en iPhone y iPad hay que dar permiso), y el norte magnético se pasa al real con el modelo WMM 2025 según el lugar.
  Los datos de los sensores no se mandan ni se guardan.
- **Mientras piensa**: si un pedido al servidor tarda más de un instante (200 ms), aparece una **barrita animada arriba de
  todo** (`#busyBar`; `api.js` cuenta los pedidos en curso y avisa con el evento `carta:net`). Al recalcular la carta
  (cambiar de carta, de modo, de fecha o de ajustes) la **rueda y las tablas se atenúan** con un circulito girando en el
  centro del mandala (`data-calc` en la raíz); la primera vez, cuando todavía no hay nada para mostrar, dice
  **«Calculando la carta…»**. Si responde rápido no se ve nada. No sale al imprimir. Test: `busy_test`.
- **Configuración** (el engranaje de arriba a la derecha): un **panel que entra por la derecha** (en el celular, a pantalla
  completa; se cierra con la ✕, Esc o tocando afuera; siempre arranca cerrado). Los ajustes van en **cinco grupos
  plegados**, cada uno con una línea que resume cómo está («Tema automático · Redondeada · letra 100 %»), los textos
  largos detrás de **«¿Cómo funciona?»** y su propio **«Restablecer»** (apagado si ya está como de fábrica):
  - **Apariencia**: tema (Claro / Oscuro / Automático, el del sistema; el botón de la barra cambia entre claro y oscuro),
    **colores** (paletas Océano —la de fábrica—, Violeta, Bosque, Ámbar y Mineral, o un color a mano para los **botones** —y
    todo lo elegido—, el **fondo** —las tarjetas y paneles salen de él— y las **líneas**, por separado para el modo claro y
    el oscuro; si el fondo elegido es claro en el modo oscuro, o al revés, el texto se acomoda solo; la rueda no cambia y
    la hoja impresa sale con los de fábrica; `colors` en `carta:cfg` y la hoja armada en `carta:colorcss`, que el `<head>`
    pone antes de pintar),
    **letra de la app**, **letra de las notas**, tamaño de la letra (85 % a 130 %; escala todo el texto; el de la rueda sube
    con un tope ×1,25 para que no se pise con los símbolos) y estilo de los gráficos: **Nuevo** (círculos de colores con
    símbolos vectoriales, banda oscura de signos) o **Clásico** (los símbolos de texto de antes, sin círculos y con el anillo
    de signos claro; al elegirlo se activa también el tinte por elemento).
    - *Letra de la app*: un selector donde **cada opción se ve escrita con su letra** (`static/fontpick.js`, sobre un
      `<select>`; flechas, Enter, Esc). **Del dispositivo**: Sistema (SF Pro), Redondeada, Helvetica Neue, Avenir Next, New
      York y Monoespaciada (dependen de lo que tenga la compu: Avenir o New York solo existen en Apple). **Incluidas**, que
      se ven igual en todos lados: sin serif Inter, Source Sans, Nunito, Atkinson Hyperlegible (muy legible) e IBM Plex Sans;
      con serif Lora, Source Serif y EB Garamond. **De fábrica: Avenir Next** (sin ella, Helvetica o la que tenga el dispositivo).
    - *Letra de las notas*: Avenir Next (de fábrica), Kalam, Patrick Hand, Mali, Shantell Sans o la misma de la app.
    - Las letras incluidas están en `static/fonts` (de `@fontsource`, licencia OFL; los textos de las licencias están al
      lado), en versión variable cuando existe, partidas en latín y latín extendido: no se pide nada a internet.
  - **Mandala**: tamaño (60 % a 140 %; por encima de 100 % el mandala pasa a ocupar todo el ancho, más grande que el que
    entra en la pantalla, y las tablas bajan debajo de él), anillo exterior con las cúspides (ver arriba; apagado de
    fábrica), tinte por elemento en el anillo de signos (**prendido de fábrica**) y marcar en el mandala lo que tiene notas.
  - **Aspectos y orbes**: sistema de casas (Placidus, Koch, Porfirio, Regiomontano, Campanus, iguales o signos enteros;
    recalcula al instante), qué tipos de aspecto se ven (ver «Qué aspectos se ven», arriba) y los **orbes de los aspectos**
    por grupo de planetas y tipo de aspecto (Sol y Luna · Mercurio, Venus y Marte · Júpiter y Saturno · Urano, Neptuno y
    Plutón × conjunción/oposición/cuadratura · trígono · sextil · 45°, 135° y 150°). Se aplican a la carta natal, los
    tránsitos y la sinastría (y recalculan la carta que estás viendo); los de «Tránsitos destacados» y «Próximamente» son
    aparte, y el calendario de aspectos exactos busca el momento exacto, así que no los usa. Cada casilla acepta de 0° a 15°
    (más se acomoda a 15°; vacía vuelve a su valor de fábrica) y las modificadas se resaltan. Los «7/6» y «6/5» de la hoja
    (trígonos de personales y sociales) se cargan con el primer número.
  - **Reglas avanzadas**: los **orbes de los planetas en las casas** (ver «Planetas cerca de cúspide»; el «3/2» de las otras
    casas en cúspide se cargó como 2,5°) y los **viajes de planetas** (ver «Viajes»).
  - **Datos**: el zodíaco y el cálculo (en tu computadora, con Swiss Ephemeris), dónde se guardan las cartas y
    **Exportar / Importar cartas**.
  - *Interpretación*: **ya no está** (ver «Cosas apagadas a pedido»). La app queda siempre en «solo datos»: sin la
    ventana de lectura al tocar un planeta (rueda, tablas y Elementos) ni la de los aspectos (lista, Matriz y cuadrícula;
    ahí los aspectos dejan de ser tocables), sin los temas de las casas («Próximamente»), sin los textos de
    los tránsitos destacados, sin las pistas de «tocá un planeta…» y sin el poema de la Luna. Quedan las posiciones, casas,
    aspectos, orbes, fechas y horas.
  - Todo se recuerda en el navegador (clave `carta:cfg`; el tema en `carta:theme`) y se aplica antes de dibujar la
    página, así que no hay parpadeo al abrir. Mientras nadie toque la configuración no se guarda nada y rige lo de
    fábrica. Una configuración guardada antes de este cambio (sin `v`) que seguía en los valores de entonces (letra del
    sistema, sin tinte en el estilo Nuevo) cuenta como «sin elegir» y pasa a los de ahora; lo que se haya elegido de
    verdad (otra letra, el estilo Clásico sin tinte, tamaños) se respeta. Una configuración vieja con las lecturas prendidas
    no las reactiva: mientras estén apagadas en el código, mandan las del código.
- **Lectura de cada planeta** *(apagada a pedido; el código sigue)*: tocá un planeta en la rueda (o su fila en Posiciones, Tránsitos y Superposición, o su
  casilla en Elementos; también «Asc» y «MC» en la rueda) y se abre una ventana con:
  - *el signo*: elemento, modalidad, dignidad clásica (domicilio, exaltación, exilio, caída) y la lectura del planeta
    en ese signo. Para Urano, Neptuno y Plutón aclara que el signo describe a una generación;
  - *la casa*: el tema de la casa y la lectura del planeta ahí (el Nodo norte incluye su eje con el nodo sur;
    Ascendente y Medio Cielo no llevan casa ni aspectos);
  - *los aspectos*: cada uno con orbe y fase, qué relaciona ese par de cuerpos y cómo se comporta ese tipo de aspecto.
    Se respeta el filtro de orbe (hasta 1° / hasta 3° / todos, que es como arranca: los orbes de la tabla) y hay un botón para ver también los de orbe mayor. Tocando el
    otro planeta se salta a su lectura, y la flecha de la esquina vuelve;
  - *retrogradación*, con una aclaración en Urano, Neptuno y Plutón, donde es un estado muy frecuente.
  En **tránsitos** y **sinastría** el planeta del anillo exterior se lee igual (signo, casa de la carta de adentro y
  aspectos a esa carta) y el de adentro agrega los aspectos que recibe del anillo exterior.
- **Lectura de un aspecto** *(apagada a pedido; el código sigue)*: tocá un aspecto en la lista de Aspectos, en la Matriz o en la cuadrícula (natal, tránsitos
  y sinastría; con el teclado, Enter o espacio sobre la celda o la fila) y se abre una ventana. La cabecera lleva los
  dos planetas con el símbolo del aspecto, su nombre, el orbe y si es aplicativo o separativo. Debajo:
  - *Los dos puntos*: dónde está cada uno (signo, casa y, en tránsitos y sinastría, de quién es: «tránsito», «natal» o el
    nombre de cada carta);
  - *El aspecto*: el ángulo exacto, qué es el orbe, cómo se lee esa fase (aplicativo / separativo) y cómo se comporta ese
    tipo de aspecto;
  - *Qué une a este par*: el tema que relaciona a esos dos cuerpos (los mismos textos de `interp-aspects.js`);
  - *Movimiento*: si alguno de los dos está retrógrado.
  Cada planeta de la ventana es un botón: cierra el aspecto y abre la lectura de ese planeta. Mientras la ventana está
  abierta, la rueda deja resaltada la línea. El orbe sobre las líneas es un dato, así que se ve igual con las lecturas apagadas.
  Las lecturas son generales y simbólicas, no calculadas para la persona; al pie de la ventana se aclara que describen
  tendencias y no causas ni predicciones. Los textos están en `static/interp-signs.js`, `interp-houses.js` e
  `interp-aspects.js`, uno por línea, para editarlos a gusto.
- **Resumen de tránsitos**: la primera pestaña de la vista Tránsitos, para la fecha y la hora elegidas (arranca en «ahora»).
  - *Destacados*: los **tránsitos lentos (Júpiter a Plutón)** que están en aspecto cerrado con tu Sol, Luna,
    o planetas hasta Saturno. Orbe de hasta 3° (2° en trígonos y sextiles); «punto máximo»
    es a menos de 1° del exacto. Cada tarjeta dice de qué se trata (título y texto del par de planetas), hasta cuándo
    dura, desde cuándo está activo y las fechas exactas (tachadas las pasadas, resaltada la próxima, con «R» si el
    planeta está retrógrado). Muestra los 12 más importantes. Tocar una tarjeta abre la lectura del planeta en tránsito.
  - *Próximamente*: lo que viene en **30 días, 90 días o 6 meses**, agrupado por día y con la hora: ingresos de los
    planetas a un signo (con «R» si están retrógrados), estaciones (cuando un planeta se detiene para cambiar de
    sentido) y entradas a las casas de tu carta. Sin la Luna. Tocar un evento lleva la rueda a ese momento exacto.
  Los destacados y lo que viene los calcula el servidor (`/api/featured` y `/api/upcoming`) y solo se piden al abrir
  cada vista; si cambiás la fecha se recalculan, y si volvés a una vista ya calculada no se vuelve a pedir.
  Las fechas de «hasta» usan esos orbes de 3° y 2°, así que pueden diferir de las de otras apps que usan otros orbes.
- **Tránsitos**: pestaña «Tránsitos». La rueda pasa a ser doble: adentro la carta natal, afuera los
  planetas de la fecha que elijas (arranca en «ahora»). La pestaña «Tránsitos» es la tabla de posiciones. Fecha, hora y zona horaria se editan, y ‹ › mueven
  el momento de a 15 minutos, 1 hora, día, semana, mes o año. Tres tablas: dónde está cada planeta y qué casa natal
  recorre; aspectos del tránsito a la carta natal con orbe y fase (aplicativo / separativo); y un
  **calendario** de aspectos exactos con fecha y hora, para 3, 6, 12 o 24 meses desde la fecha que quieras
  (Júpiter–Plutón, más Marte, o del Sol a Plutón), con los mismos ocho aspectos de arriba y sin el Ascendente ni el Medio Cielo. El calendario marca los retrógrados y numera las
  pasadas (1ª de 3). Tocando una fila, la rueda salta a ese instante exacto.
- **Sinastría**: pestaña «Sinastría» y elegís otra carta guardada en «Comparar con». Adentro la carta
  abierta con sus casas, afuera la otra. Aspectos cruzados entre los planetas de ambas (sin Ascendente ni Medio Cielo),
  un cuadro de aspectos (filas = una carta, columnas = la otra) y la superposición de casas: en qué
  casa de cada una cae cada planeta de la otra. Al ser dos fechas de nacimiento, no se calcula fase.
- En las dos vistas el filtro de orbe (hasta 1° / hasta 3° / todos) también decide qué líneas se dibujan en la rueda.
- **Cartas guardadas**: guardá todas las que quieras con nombre. Se abren desde las tarjetas del inicio, la lupa al
  lado del nombre de la carta o «Buscar o cambiar de carta…» de la barra de arriba (una lista con buscador, sin tildes ni
  mayúsculas). «Calcular y guardar cambios» actualiza la abierta y «Guardar como carta nueva» la duplica. Eliminar: en
  «Editar los datos», «Eliminar esta carta» (dos toques; la confirmación espera 6 segundos).
- Los colores de los planetas son los de la tradición, suavizados (Sol oro, Luna plata, Mercurio naranja, Venus verde, Marte rojo, Júpiter azul, Saturno
  plomo); los modernos no tienen uno fijo: Urano turquesa, Neptuno lila, Plutón rojo casi negro. Están en `.pb-…` (style.css).
- En la rueda cada planeta es un círculo de color con su símbolo adentro (el Sol, con borde ondulado) y,
  debajo, grados, signo y minutos (como iPhemeris). Los signos van en una banda oscura con los símbolos en
  blanco. Cada planeta se dibuja siempre dentro de la casa a la que pertenece: si hay varios juntos se
  separan sin salirse de los límites de la casa. En la rueda doble, los círculos del anillo exterior llevan
  borde naranja.
- **Símbolos propios**: en el estilo Nuevo los de planetas y signos están dibujados como vectores
  (`static/glyphs.js`), con trazo redondeado, así que se ven igual en cualquier Mac y no dependen de ninguna
  fuente. Son los mismos en la rueda, las tablas y los cuadros. El estilo Clásico usa los símbolos de texto de
  la fuente del sistema (Plutón sigue siendo el vector de órbita). Los colores de cada planeta están en `static/style.css` (`.pb-sun`,
  `.pb-moon`, …) y los de la banda de signos en `--ring-bg` y `--ring-ink`.
- Lo último que calculaste se recuerda en el navegador. Los datos iniciales (tu carta) están en
  `DEFAULTS` al principio de `static/app.js`.

Los minutos de arco se **truncan** (no se redondean), igual que iPhemeris y la notación sexagesimal
habitual: 3°37′48″ se muestra como 3°37′. Plutón se dibuja con la forma de órbita (⯓).

`verificar.py` compara el motor con resultados ya verificados: una carta natal conocida (10 planetas más Ascendente y Medio Cielo —el nodo, solo si `SHOW_NODE` está en `True`—, con signo,
grado, minuto y casa), dos sinastrías de los documentos del proyecto (aspectos, orbes
y casas cruzadas; los aspectos al Ascendente y al Medio Cielo de los documentos ya no se calculan) y la gran conjunción Júpiter–Saturno del 21/12/2020. Trae fechas de nacimiento reales, por
eso no se sube al repositorio (ver `.gitignore`). Los momentos exactos del
calendario se afinan por bisección (precisión de un segundo) y se probaron contra un barrido por fuerza
bruta: mismos eventos, orbe menor a 0,001° en cada uno.

## Cosas apagadas a pedido (y cómo volver a ponerlas)

Dos cosas se sacaron sin borrar el código; las dos se vuelven a poner con una bandera:

- **Nodo lunar**: en `astro.py`, `SHOW_NODE = False`. Con `True` el cálculo vuelve a traerlo (Nodo norte, con su orbe de la
  última fila de la tabla, aspectos, casa, etc.). En `static/index.html`, sacar `hidden` del campo «Nodo lunar» de
  Configuración (el que tiene el comentario) para elegir entre verdadero y medio.
- **Lecturas e interpretación** (ventanas de planeta y de aspecto, temas de casas, textos de tránsitos, poema de la Luna,
  pistas de «tocá un planeta…», y la opción *Interpretación* de Configuración): en `static/settings.js`,
  `export const INTERP_ENABLED = false` y, en la cabecera de `static/index.html`, `var INTERP_ENABLED = false`. Para volver
  a ponerlas: las dos en `true` y sacar `hidden` del título, el selector y la aclaración de *Interpretación* en
  Configuración (el comentario ahí lo recuerda). Con eso vuelve el selector «Con lecturas / Solo datos» y arranca con
  lecturas. Se probó así: con las banderas en `true` pasan las pruebas de las ventanas de aspectos y de planetas.

## Dónde se guardan las cartas

En un archivo JSON fuera de la carpeta de la app, así que **reemplazar la carpeta por una versión nueva
no borra nada**:

- macOS: `~/Library/Application Support/Carta natal/`
- Windows: `%APPDATA%\Carta natal\`
- Linux: `~/.local/share/carta-natal/`

La ruta exacta aparece en Configuración → *Datos* y en la terminal al iniciar. Para usar otra carpeta:
variable de entorno `CARTA_NATAL_DATA`. Para hacer copia de seguridad alcanza con copiar ese archivo, o usar
**Exportar cartas** / **Importar cartas…** en Configuración → *Datos*: bajan y suben un archivo JSON con todas las cartas
(`cartas-natales-AAAA-MM-DD.json`). Al importar se suman a las que ya tenés. Una carta con la **misma fecha, hora y
ciudad** que una que ya está (el lugar con el mismo nombre, sin importar mayúsculas ni tildes, o casi las mismas
coordenadas) es la misma aunque traiga **otro nombre**: no se duplica, y se le **suman las notas** que trae y no tiene
(las de igual texto no se repiten); queda con su nombre de siempre. Las que no se pueden leer se cuentan aparte, y el
aviso dice cuántas cartas nuevas entraron, cuántas ya estaban y a cuántas se les sumaron notas. Es el mismo archivo de la
versión pública, así que sirve para pasar cartas de una a la otra.
Si el archivo se corrompe, la app lo aparta con otro nombre y empieza uno vacío en vez de pisarlo.
Las **imágenes propias** (versión local) viven en la misma carpeta (`imagenes/` e `imagenes.json`) y no entran en la
exportación: se respaldan copiando la carpeta.
(En la versión pública es distinto: ver «Alojarla en internet».)

## Sincronizar entre dispositivos (opcional)

Las mismas cartas en el celular, el iPad y la compu. Cada dispositivo trabaja con lo suyo —**nada espera a la red**: las
cartas aparecen al instante— y de fondo sube sus cambios y baja los de los otros: al abrir la app, al volver a ella, cada
2 minutos mientras se ve y unos segundos después de cada cambio. La base es un Postgres de **Neon (plan gratis)**.

**Qué viaja:** cada carta con sus notas y grupos, las cartas fijadas y la configuración (estilo, letras, colores, orbes,
tipos de aspecto, «Cerca de cúspide», viajes, sistema de casas y nodo). **No viaja:** el tamaño de la letra y del mandala (dependen
de cada pantalla), el tema claro u oscuro, las últimas cartas abiertas y las posiciones calculadas para las tarjetas.

**Privado:** todo se cifra en el dispositivo (AES-GCM) con una clave que sale de un **código de sincronización** (20 letras
y números, PBKDF2) que nunca viaja. El servidor y Neon guardan solo un identificador del espacio, una clave opaca por cosa,
cuándo cambió y el texto cifrado: ni nombres, ni fechas, ni notas. Quien no tiene el código no puede leer nada; si se
pierde el código, lo de la base no se puede recuperar (lo de cada dispositivo queda).

**Cómo se une:** gana el cambio más nuevo. Si una carta cambió en dos dispositivos a la vez, se juntan sus notas y sus
grupos. Al conectar un dispositivo que ya tenía cartas, las que son la misma persona (misma fecha, hora y lugar) se unen
en una sola; la configuración y las fijadas llegan de los otros (un dispositivo nuevo no pisa nada con lo de fábrica).
Borrar una carta la borra en todos.

**Ponerla en marcha (una vez):**

1. **Neon:** entrá a [neon.com](https://neon.com), creá una cuenta (sirve la de GitHub) y un proyecto (por ejemplo
   `carta-natal`). Región: la más cercana a Render (si no la cambiaste en Render, Oregon → *AWS US West 2 (Oregon)*).
   En el proyecto, **Connect** → copiá la *connection string* (empieza con `postgresql://` y termina en
   `?sslmode=require…`). Sirve la normal o la «pooled». La app crea su tabla sola.
2. **Render:** en el servicio, **Environment → Add Environment Variable**: `CARTA_NATAL_SYNC_DB` = la connection string.
   Guardá: Render vuelve a desplegar (también hace falta el `git push` de esta versión, que trae `sync.py` y `psycopg`).
3. **Mac:** doble clic en **`sincronizar.command`**, pegá la misma connection string y Enter: la guarda en
   `~/Library/Application Support/Carta natal/sync-db.txt` (solo la lee tu usuario), instala `psycopg` y prueba la conexión.
   Después cerrá Carta natal y volvé a abrirla. (Para dejar de usar la base en esa compu: correlo de nuevo y escribí `borrar`.)
4. **En la app**, Configuración → **Datos** → *Sincronizar entre dispositivos*: en un dispositivo, **«Crear un código»**
   (lo muestra: copialo o anotalo); en los otros, **«Ya tengo un código»** y escribilo (mayúsculas, guiones y espacios no
   importan). Si el código no existe, avisa en vez de crear un espacio vacío.

**Sumar otro dispositivo sin tipear nada:** en uno ya conectado, **«Compartir link para conectar»** (en el celular abre
el menú de compartir; en la compu lo copia) o el **QR** de «Ver el código» (escaneado con la cámara). El link es
`…/#sync=CÓDIGO`: lo que va después de `#` no viaja al servidor. Al abrirlo, la app lo saca de la dirección y pregunta
«Conectar este dispositivo» (o avisa si ya está conectado, si pasaba con otro código —«Cambiar»— o si el link vino
cortado). En la compu, el link apunta a la versión web: su dirección sale de `PUBLIC_URL` en `static/defaults-local.js`
o de la que trae la sincronización desde la web. El QR lo dibuja `static/vendor/qrcode.js` (qrcode-generator, MIT), sin
pedir nada a internet. **Un dispositivo sin cartas ni código** abre en el inicio con dos caminos: **«Empezar de cero»**
o **«Ya uso Carta natal en otro dispositivo»** (pegar el link o el código, con **«Pegar»**). Test: `e2e_synclink`.

Ahí mismo: cuándo se sincronizó por última vez (o el error), **«Sincronizar ahora»**, **«Ver el código»** (con «Copiar»)
y **«Dejar de sincronizar este dispositivo»** (pide confirmar; las cartas quedan en el dispositivo y los otros siguen
igual). Sin la base configurada en el servidor, esta parte no aparece y la app anda como siempre.

Detalles: `sync.py` (servidor: tabla `sync_items`, `/api/sync/pull` y `/api/sync/push`; en la pública cuestan 0,5 y 1
pedido de los límites) y `static/sync.js` (cliente). Límites por espacio: 3000 cosas y 40 MB; una carta cifrada, hasta 1,5 MB.
El servidor de internet y el de la compu pueden escribir a la vez: un candado de Postgres los ordena. En la compu, lo que
llega se guarda con `POST /api/charts/put` (con su id, notas y grupos). Neon gratis se duerme a los 5 minutos sin uso y
despierta en menos de un segundo; lo que sí tarda hasta un minuto es Render dormido (la página misma). Test: `e2e_sync`.

## Alojarla en internet (Render)

La app también puede correr en un servidor para que otras personas la usen con un link. Es la **versión
pública**: `python3 app.py --public` (o la variable `CARTA_NATAL_PUBLIC=1`, que ya trae el `Dockerfile`).
Es la misma app con tres diferencias:

- **Las cartas guardadas viven en el navegador de cada persona**, nunca en el servidor: cada uno ve solo
  las suyas, sin cuentas ni contraseñas. Si borran los datos del sitio se pierden, por eso hay
  *Exportar cartas* e *Importar cartas…* (un archivo JSON) en Configuración → *Datos*.
- **El servidor no guarda nada** (salvo, si la configurás, la sincronización entre dispositivos: cifrada, ver arriba):
  recibe los datos de nacimiento, calcula y responde. Los datos viajan en el
  cuerpo de un pedido POST (no en la URL) y el registro del servidor solo anota «POST /api/chart → 200».
  El formulario arranca vacío: tu carta de arranque está en `static/defaults-local.js`, que no se sube al
  repositorio y que la versión pública no sirve (devuelve 404).
  El mapa del inicio y el calendario lunar no mandan ningún dato personal: solo la zona horaria del navegador (y el mes).
  «Buscar por posición» en Mis cartas sí manda los datos de nacimiento de las cartas, recién al apretar «Calcular
  posiciones» y solo para calcular (como al abrir una carta).
- **Límites**: hasta 60 pedidos seguidos por persona y después 2 por segundo (el calendario de tránsitos cuesta
  20 pedidos; los destacados, 6; lo que viene, 8; el calendario lunar, 3; la Luna y los planetas de hoy, 1), 3 de esos cálculos pesados a la vez y 20 pedidos por segundo entre todos. Si se pasan, responde 429 o 503 con
  un mensaje. No hay `/api/charts` ni `/api/presence`, y `/healthz` responde `ok` para el hosting.

**Pasos en Render** (el plan gratis alcanza para compartir con amigos):

1. Subí esta carpeta a un repositorio **privado** de GitHub. El `.gitignore` ya deja afuera `verificar.py`,
   que trae fechas de nacimiento reales:
   ```
   cd ~/Documents/carta-natal
   git init -b main && git add . && git commit -m "Carta natal"
   gh repo create carta-natal --private --source=. --push
   ```
   (sin `gh`: creá el repositorio vacío en github.com y seguí las dos líneas que te da GitHub:
   `git remote add origin …` y `git push -u origin main`).
2. En render.com: **New + → Blueprint**, conectá tu cuenta de GitHub, elegí el repositorio y **Apply**.
   Render lee `render.yaml` y construye la imagen con el `Dockerfile` (la primera vez tarda unos minutos
   porque compila `pyswisseph`).
3. Cuando diga *Live*, el link es `https://carta-natal-….onrender.com` (aparece arriba en el servicio).
   Abrí `/healthz` en ese link: tiene que decir `ok`.
4. Para actualizar: `git push` y Render vuelve a construir solo (`autoDeploy`).

Cosas a saber:

- En el plan gratis Render duerme el servicio tras un rato sin visitas (hoy, unos 15 minutos); el primer
  pedido siguiente tarda hasta un minuto en despertarlo. Los planes pagos no se duermen.
- El link es público para quien lo tenga: no pide contraseña. Lleva `noindex`, así que los buscadores no
  lo listan, pero cualquiera con el link puede usarla.
- Variables de entorno opcionales: `CARTA_NATAL_HOSTS` (dominios permitidos, separados por coma; útil si le
  ponés un dominio propio), `CARTA_NATAL_RATE` (pedidos por segundo por persona, 2 por defecto) y
  `CARTA_NATAL_PROXIES` (cuántos proxies hay delante, 1 por defecto; la IP que se usa es la que anotó el último).
- Probarla en tu computadora: `python3 app.py --public` y abrí http://127.0.0.1:10000 (o el puerto de `PORT`).
  Con Docker: `docker build -t carta-natal . && docker run -p 10000:10000 carta-natal`.

## Estructura

```
astro.py          motor: zona horaria → UTC, posiciones, casas, aspectos, tránsitos, sinastría, calendario,
                  tránsitos destacados y próximos eventos (ingresos, estaciones, casas), y la Luna (signo, fase,
                  cambios de signo y fases principales del mes) y dónde están el Sol y los planetas ahora (el mapa del inicio)
store.py          cartas guardadas: archivo JSON, validación, escritura atómica
images.py         imágenes propias de cada carta (solo local): archivos e índice en la carpeta de datos
sync.py           sincronizar entre dispositivos (opcional): Postgres/Neon, lo cifrado de cada dispositivo
places.py         el buscador de «Lugar»: le pregunta a Open-Meteo (con abreviaturas, apodos, filtro y orden propios)
sincronizar.command  conecta la app de la compu con la base de Neon (guarda la conexión e instala psycopg)
app.py            servidor (local: solo 127.0.0.1; con --public, para alojarla): /api/chart, /api/timezones,
                  /api/charts, /api/transits, /api/featured, /api/upcoming, /api/synastry, /api/transit-calendar,
                  /api/moon, /api/moon-calendar, /api/validate-chart, /api/ping, /api/presence, /api/sync/pull, /api/sync/push, /healthz
presence.py       cuándo cerrar el servidor: cuando no queda ninguna ventana abierta (--idle-exit)
limits.py         límites de la versión pública: pedidos por persona y cálculos pesados a la vez
Dockerfile, render.yaml, .dockerignore, .gitignore   para alojarla en Render
instalar-app.command  crea «Carta natal.app» en ~/Applications
assets/           launcher.sh (lo que ejecuta la app), AppIcon.icns, hacer_icono.py (regenera el ícono)
static/           interfaz
  index.html, style.css, app.js     página y lógica
  wheel.js                          dibujo de la rueda
  zoom.js                           zoom y pantalla completa de la rueda
  sol-luna.js, sol-luna.css         Sol y Luna: la rueda de los dos, para mover, avanzar de a horas, días o ciclos, y buscar
  sol-luna-calc.js                  sus cuentas (sin DOM: se prueban con node); las posiciones, de /api/sun-moon
  cielo3d.js, cielo3d.css           Cielo 3D: la esfera, el horizonte, las guías y el paso a la rueda
  cielo3d-geo.js, cielo-ahora.js    su geometría y «Ahora» (sin DOM: se prueban con node)
  apuntar.js                        «Apuntar»: los sensores del celular y del iPad, y el norte magnético
  stars.js                          estrellas de Cielo 3D (de d3-celestial, licencia BSD)
  layout.js                         planetas dentro de su casa; separación del anillo exterior
  astro-data.js                     nombres, aspectos, formato de posiciones, círculos de color de cada cuerpo
  settings.js                       Configuración (el panel del engranaje): estilo, letras, tinte, letra, tamaños, tipos de aspecto, orbes, «Cerca de cúspide» y viajes (se guarda y se aplica)
  trips.js                          viajes de los planetas por las casas (por aspecto, por eje, por implicancia): cálculo, notación y explicaciones
  print.js                          la vista previa de impresión: arma y reparte las hojas A4 (sus estilos, en el @media print de style.css)
  summary.js                        pestaña Resumen: tránsitos destacados y próximamente
  planet-dialog.js                  ventana de lectura que se abre al tocar un planeta
  aspect-dialog.js                  ventana que explica un aspecto (se abre al tocarlo en la lista, la Matriz o la cuadrícula)
  reading.js                        qué muestran esas ventanas según la vista (natal, tránsitos, sinastría): subjectFor (planeta) y aspectFor (aspecto)
  interp.js                         junta los textos: signo, casa, dignidades, aspectos
  interp-signs.js, interp-houses.js, interp-aspects.js   los textos de interpretación (editables)
  glyphs.js                         símbolos de planetas y signos dibujados como vectores
  saved.js, api.js                  cartas guardadas (la lista, crear, editar, borrar) y cliente de la API
  sync.js                           sincronizar entre dispositivos: el código, cifrar, subir, bajar y unir
  vendor/qrcode.js                  qrcode-generator (MIT): el QR del link para conectar otro dispositivo
  fontpick.js                       el selector de letras con vista previa (cada opción con su letra)
  fonts/                            letras incluidas (OFL): Inter, Source Sans, Nunito, Atkinson, IBM Plex Sans, Lora, Source Serif, EB Garamond; Kalam, Patrick Hand, Mali, Shantell Sans; Plutón (⯓)
  notes.js                          notas de la carta: vínculos, leer el texto, qué cambió (sin DOM: se prueba con node)
  images.js                         imágenes propias: achicarlas antes de guardar y el buscador de la Galería
  local-charts.js                   cartas guardadas en el navegador (versión pública), exportar e importar
                                    (en la versión local lo hace el servidor: POST /api/charts/import)
  defaults-local.js                 tu carta de arranque en la versión local (si lo borrás, el formulario arranca vacío)
  stair.js                          matriz de aspectos en escalera
  elements.js                       balance de elementos y regente del Ascendente (moderno)
  moon.js                           la Luna del inicio y la grilla del mes de Sol y Luna, íconos de fase
  sky.js                            el mapa del inicio: signos alrededor, Sol, Luna y planetas en su lugar sin encimarse (sin DOM: se prueba con node)
  poems.js                          los poemas de la Luna (por signo; se leen al tocar la Luna del inicio) y cómo se eligen y se dibujan
  combos.js, combinar.js            la pestaña Combinar (beta): cómo se busca por planetas y la pantalla
  combos-conjugarnos.js             lo del grupo de Conjugarnos (generado por importar_conjugarnos.py: no se edita a mano)
  presence.js                       avisa al servidor que la ventana está abierta; avisa si el servidor se cierra
  icon.svg, icon-*.png, manifest.webmanifest   ícono y datos de instalación como app web
  places.json                       la lista corta de lugares (si el servidor no tiene el buscador)
  globe.js, land.png                el globito de «Lugar» (y el mapa de tierra/agua del que sale)
importar_conjugarnos.py  trae el export de Conjugarnos a la pestaña Combinar (genera static/combos-conjugarnos.js)
verificar.py      prueba contra una carta conocida
```

## Seguridad

En local, el servidor escucha solo en 127.0.0.1 y rechaza pedidos cuyo `Host` u `Origin` no sean locales, así
que otra página abierta en tu navegador no puede leer ni modificar tus cartas.

En la versión pública escucha en todas las interfaces, pero no guarda nada de nadie: rechaza un `Origin`
que no sea el mismo sitio, exige JSON para escribir, limita los pedidos por persona (la IP es la que anotó
el proxy del hosting, no la que diga el navegador en `X-Forwarded-For`), no sirve código del servidor ni
lista carpetas, y manda `X-Frame-Options`, `nosniff`, `no-referrer` y `noindex`.

La sincronización entre dispositivos no le da al servidor nada legible: el código queda en cada dispositivo y lo que llega
está cifrado. Quien conozca un código ajeno no puede adivinarlo (20 caracteres al azar, unos 100 bits), y en la versión
pública esos pedidos cuentan para los límites de siempre. La cadena de conexión de Neon vive solo en la variable de Render
y en `sync-db.txt` de la compu (fuera del repositorio).

## Límites

- Lugares: los que tiene Open-Meteo (GeoNames). Para un paraje que no aparezca, elegí el pueblo más cercano o escribí latitud
  y longitud. Sin internet, solo la lista corta.
- Efemérides Moshier: no incluye Quirón ni asteroides (requieren los archivos `.se1`).
- Tránsitos: los planetas en tránsito son Sol a Plutón (el nodo está apagado); el calendario y «Próximamente» dejan afuera
  la Luna (cambia de aspecto y de signo cada pocas horas). Los destacados son solo de Júpiter a Plutón.
- Luna: de 1800 a 2400, con las efemérides Moshier (la hora del cambio de signo y de las fases es al minuto; otro
  sitio puede diferir en un minuto según cómo redondee). Signos tropicales. La fase de cada día es la del mediodía
  y el signo mostrado es el del final del día; la hora indica cuándo entra en él.
- No hay profecciones (se sacaron a pedido, dic. 2026), progresiones, retornos ni revoluciones solares todavía.
- Sinastría: aspectos y casas cruzadas; falta la carta compuesta.
- El calendario muestra como máximo 800 aspectos; con «Todos» y 24 meses se llega a ese tope (con las semicuadraturas y sesquicuadraturas se llega antes que antes).
