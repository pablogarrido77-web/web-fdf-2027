/* FDF 2027: muro de ediciones anteriores con relieve.
   La sección se queda fija mientras el titular y las fotos suben, estas en columnas inclinadas, y cada foto
   se abomba al pasar por un arco invisible, con su luz y su sombra. Va dibujado con WebGL sobre un lienzo.
   Si el navegador no tiene WebGL o está activado "reducir movimiento", no hace nada y se queda el muro
   normal de la página. La lista de fotos sigue en la página para lectores de pantalla. */
(function () {
  'use strict';

  var seccion = document.querySelector('[data-cresta]');
  if (!seccion) return;
  var lista = seccion.querySelector('.muro');
  var filas = lista ? Array.prototype.slice.call(lista.querySelectorAll('.muro__foto')) : [];
  if (!filas.length) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var lienzo = document.createElement('canvas');
  var gl = lienzo.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, depth: false, stencil: false });
  if (!gl) return;

  /* ---- Ajustes del efecto ---- */
  var INCLINA = 5 * Math.PI / 180;        // lo que se tumba la corriente de fotos hacia la izquierda al subir
  var CAMPO = 40 * Math.PI / 180;         // ángulo de la cámara
  var CAMARA = 1 / Math.tan(CAMPO / 2);   // distancia de la cámara: la pantalla mide 2 de alto
  var VELOCIDAD = 1.25;                   // 1 = las fotos suben lo mismo que se desliza la página
  var LLENO_AL_ENTRAR = 0.2;              // solo si no hubiera titular: parte de la pantalla ya ocupada al fijarse
  var TRAS_LA_ULTIMA = 34;                // píxeles entre la última foto y la sección siguiente, que sube hasta ella
  var BAJO_TITULAR = 26;                  // píxeles entre el titular y la primera foto que tiene debajo
  var LLENO_AL_SALIR = 0.62;              // parte que aún ocupan las últimas cuando se suelta: sin pantalla vacía al final
  var ALTURA = 0.22;                      // cuánto se levantan las fotos sobre el arco (en pantallas estrechas, menos)
  var ANCHO_CRESTA = 0.24;                // medio ancho de la cresta: estrecha, para que se note el lomo
  var CRECE = 0.4;                        // cuánto más se levanta al deslizar rápido
  var BRILLO = 0.38;                      // luz y sombra sobre la foto al doblarse
  var SOMBRA = 0.9;                       // sombra que la foto echa sobre el fondo
  var TINTE_SOMBRA = '0.0, 0.0, 0.0';     // color de esa sombra: negra sobre el fondo índigo (sobre un fondo claro, del tono del fondo más oscuro)
  var MALLA = 26;                         // divisiones de cada foto: a más, curva más fina

  /* Cada foto se compone en un lienzo propio: la foto con sus esquinas y, debajo, nombre y año */
  var ANCHO_T = 512, ALTO_FOTO = 640, ALTO_PIE = 112;
  var ALTO_T = ALTO_FOTO + ALTO_PIE;
  var PROPORCION = ALTO_T / ANCHO_T;      // alto / ancho de la pieza entera
  var RADIO_T = 40;

  /* ---- Programas ---- */
  var COMUN = [
    'attribute vec2 aPos;',
    'uniform mat4 uVista;',
    'uniform vec2 uCentro;',   // centro de la pieza
    'uniform vec2 uGiro;',     // coseno y seno de la inclinación
    'uniform vec4 uArco;',     // centro y radios del arco
    'uniform vec2 uCresta;',   // altura y medio ancho
    'uniform float uCamara;',
    // Altura del suelo: una cresta que sigue la mitad de arriba de una elipse
    'float altura(vec2 p) {',
    '  vec2 q = (p - uArco.xy) / uArco.zw;',
    '  float rho = max(length(q), 0.0001);',
    '  vec2 borde = uArco.xy + (q / rho) * uArco.zw;',
    '  float d = distance(p, borde) * sign(rho - 1.0);',
    '  float t = d / uCresta.y;',
    '  return uCresta.x * exp(-t * t) * smoothstep(-0.35, 0.05, q.y);',
    '}',
    'vec2 pendiente(vec2 p) {',
    '  float e = 0.012;',
    '  return vec2(altura(p + vec2(e, 0.0)) - altura(p - vec2(e, 0.0)), altura(p + vec2(0.0, e)) - altura(p - vec2(0.0, e))) / (2.0 * e);',
    '}',
    'vec2 girar(vec2 v) { return vec2(uGiro.x * v.x - uGiro.y * v.y, uGiro.y * v.x + uGiro.x * v.y); }',
    // Al acercarse a la cámara, la perspectiva empuja la pieza hacia fuera: se compensa para que no baile
    'vec2 firme() { return -uCentro * altura(uCentro) / uCamara; }'
  ].join('\n');

  var FOTO_V = COMUN + [
    '',
    'uniform vec2 uTam;',
    'uniform float uBrillo;',
    'varying vec2 vUv;',
    'varying float vLuz;',
    'void main() {',
    '  vUv = aPos;',
    '  vec2 p = uCentro + girar((aPos - 0.5) * uTam);',
    '  float z = altura(p);',
    '  vec3 n = normalize(vec3(-pendiente(p), 1.0));',
    '  vec3 luz = normalize(vec3(-0.45, 0.6, 0.65));',
    '  vec3 medio = normalize(luz + vec3(0.0, 0.0, 1.0));',
    '  float mate = dot(n, luz) / luz.z - 1.0;',
    '  float reflejo = max(0.0, pow(max(dot(n, medio), 0.0), 36.0) - pow(medio.z, 36.0));',
    '  vLuz = clamp(1.0 + (mate * 0.9 + reflejo * 0.4) * uBrillo, 0.7, 1.22);',
    '  gl_Position = uVista * vec4(p + firme(), z, 1.0);',
    '}'
  ].join('\n');

  var FOTO_F = [
    'precision mediump float;',
    'uniform sampler2D uFoto;',
    'uniform float uVisible;',
    'varying vec2 vUv;',
    'varying float vLuz;',
    'void main() {',
    '  vec4 c = texture2D(uFoto, vUv);',
    '  gl_FragColor = vec4(c.rgb * vLuz, c.a) * uVisible;',
    '}'
  ].join('\n');

  var SOMBRA_V = COMUN + [
    '',
    'uniform vec2 uFoto;',      // ancho y alto de la foto (sin el pie)
    'uniform float uSube;',     // lo que la foto queda por encima del centro de la pieza
    'uniform float uMargen;',
    'varying vec2 vLocal;',
    'varying vec2 vMitad;',
    'varying float vAlto;',
    'void main() {',
    '  vec2 local = (aPos - 0.5) * (uFoto + 2.0 * uMargen);',
    '  vLocal = local;',
    '  vMitad = uFoto * 0.5;',
    '  vec2 dentro = clamp(local, -vMitad, vMitad);',
    '  vec2 p = uCentro + girar(dentro + vec2(0.0, uSube));',
    '  float h = altura(p);',
    '  vAlto = h;',
    '  gl_Position = uVista * vec4(p + girar(local - dentro) + vec2(0.36, -0.5) * h + firme(), 0.0, 1.0);',
    '}'
  ].join('\n');

  var SOMBRA_F = [
    'precision mediump float;',
    'uniform float uRadio;',
    'uniform float uFuerza;',
    'varying vec2 vLocal;',
    'varying vec2 vMitad;',
    'varying float vAlto;',
    'const vec3 TINTE = vec3(' + TINTE_SOMBRA + ');',
    'void main() {',
    '  float suave = 0.008 + vAlto * 0.42;',
    '  vec2 q = abs(vLocal) - (vMitad - uRadio);',
    '  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadio;',
    '  float tapa = 1.0 - smoothstep(-suave, suave, d);',
    '  float oscuro = mix(0.18, 0.46, smoothstep(0.0, 0.08, vAlto)) / (1.0 + vAlto * 3.5);',
    '  float a = tapa * oscuro * uFuerza;',
    '  gl_FragColor = vec4(TINTE * a, a);',
    '}'
  ].join('\n');

  function compilar(tipo, texto) {
    var s = gl.createShader(tipo);
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { var aviso = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(aviso); }
    return s;
  }
  function programa(v, f) {
    var p = gl.createProgram();
    gl.attachShader(p, compilar(gl.VERTEX_SHADER, v));
    gl.attachShader(p, compilar(gl.FRAGMENT_SHADER, f));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var nombre = gl.getActiveUniform(p, i).name; u[nombre] = gl.getUniformLocation(p, nombre); }
    return { p: p, u: u };
  }

  var progFoto, progSombra;
  try {
    progFoto = programa(FOTO_V, FOTO_F);
    progSombra = programa(SOMBRA_V, SOMBRA_F);
  } catch (e) { return; }

  /* Malla de la pieza: una rejilla de 0 a 1 */
  var puntos = [], indices = [];
  for (var y = 0; y <= MALLA; y++) for (var x = 0; x <= MALLA; x++) puntos.push(x / MALLA, y / MALLA);
  for (var j = 0; j < MALLA; j++) for (var i = 0; i < MALLA; i++) {
    var a = j * (MALLA + 1) + i, b = a + 1, c = a + MALLA + 1, d = c + 1;
    indices.push(a, b, c, b, d, c);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puntos), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  /* ---- Las piezas: foto, nombre y año ---- */
  var piezas = filas.map(function (fila) {
    var img = fila.querySelector('img');
    var nombre = fila.querySelector('.muro__nombre');
    var ano = fila.querySelector('.muro__ano');
    return { src: img ? (img.currentSrc || img.src) : '', nombre: nombre ? nombre.textContent.trim() : '', ano: ano ? ano.textContent.trim() : '', textura: null, visible: 0, hueco: null };
  }).filter(function (p) { return p.src; });

  function componer(pieza, foto) {
    var t = document.createElement('canvas');
    t.width = ANCHO_T; t.height = ALTO_T;
    var c = t.getContext('2d');
    // Foto con las esquinas redondeadas, recortada para llenar su hueco
    c.save();
    c.beginPath();
    c.moveTo(RADIO_T, 0);
    c.arcTo(ANCHO_T, 0, ANCHO_T, ALTO_FOTO, RADIO_T);
    c.arcTo(ANCHO_T, ALTO_FOTO, 0, ALTO_FOTO, RADIO_T);
    c.arcTo(0, ALTO_FOTO, 0, 0, RADIO_T);
    c.arcTo(0, 0, ANCHO_T, 0, RADIO_T);
    c.closePath();
    c.clip();
    c.fillStyle = '#0F1B33';
    c.fillRect(0, 0, ANCHO_T, ALTO_FOTO);
    if (foto) {
      var escala = Math.max(ANCHO_T / foto.naturalWidth, ALTO_FOTO / foto.naturalHeight);
      var w = foto.naturalWidth * escala, h = foto.naturalHeight * escala;
      c.drawImage(foto, (ANCHO_T - w) / 2, (ALTO_FOTO - h) / 2, w, h);
    }
    c.restore();
    // Pie: nombre en lima y año en blanco, como en el muro normal
    c.textBaseline = 'alphabetic';
    var cuerpo = 44;
    var texto = pieza.nombre.toUpperCase();
    if ('letterSpacing' in c) c.letterSpacing = '1.6px';
    do { c.font = cuerpo + 'px "FDF Titular", "Anton", "Arial Narrow", sans-serif'; cuerpo -= 2; } while (c.measureText(texto).width > ANCHO_T - 8 && cuerpo > 22);
    c.fillStyle = '#E5FE6E';
    c.fillText(texto, 2, ALTO_FOTO + 54);
    if ('letterSpacing' in c) c.letterSpacing = '1.8px';
    c.font = '700 29px "Rubik", system-ui, sans-serif';
    c.fillStyle = '#FFFFFF';
    c.fillText(pieza.ano, 2, ALTO_FOTO + 94);
    return t;
  }

  function subir(pieza, origen) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, origen);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (pieza.textura) gl.deleteTexture(pieza.textura);
    pieza.textura = tex;
  }

  function cargar(pieza) {
    return new Promise(function (hecho) {
      var foto = new Image();
      foto.decoding = 'async';
      foto.onload = function () { if (activo !== false) { subir(pieza, componer(pieza, foto)); pintarPronto(); } hecho(); };
      foto.onerror = function () { if (activo !== false) { subir(pieza, componer(pieza, null)); pintarPronto(); } hecho(); };
      foto.src = pieza.src;
    });
  }

  /* ---- Reparto en columnas escalonadas ---- */
  var ancho = 0, alto = 0, altoEscena = 1, aspecto = 1, largo = 0, inicio = 0, fin = 1, alcance = 1;
  var frente = 0, objetivo = 0, crecer = 0, salto = true, antes = 0, cuadro = 0, pendienteDePintar = false, aLaVista = false;
  var subido = 0;   // píxeles que lleva subidos el titular
  var solape = 0;   // píxeles que la sección siguiente se mete sobre la escena, para llegar hasta la última foto
  var siguiente = seccion.nextElementSibling;
  var ESCALON = [0, 0.52, 0.2, 0.72, 0.38];

  /* Dónde queda el titular dentro de la escena, en píxeles y sin contar lo que ya haya subido */
  function titular() {
    var t = cabecera && (cabecera.querySelector('.antes__titular') || cabecera);
    if (!t) return null;
    var r = t.getBoundingClientRect(), e = escena.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { izq: r.left - e.left, der: r.right - e.left, abajo: r.bottom - e.top + subido };
  }

  function repartir() {
    var columnas = ancho < 700 ? 2 : (ancho < 1100 ? 3 : 4);
    var util = 2 * aspecto * (ancho < 700 ? 0.92 : 0.86) - 2 * Math.tan(INCLINA) * 0.6;
    var columna = Math.min(1.02, util / columnas);
    var w = columna * (columnas === 2 ? 0.86 : 0.76);
    var h = w * PROPORCION;
    var separa = Math.max((columna - w) * 0.9, w * 0.12);
    var cos = Math.cos(INCLINA), sin = Math.sin(INCLINA);
    var anchoEscena = Math.max(1, escena.clientWidth);
    // Hasta dónde llega la pantalla, desde su centro, en la dirección en que suben las fotos
    alcance = cos + aspecto * Math.abs(sin);

    // Cada columna arranca pegada a lo que tiene encima, para que no quede un hueco vacío al entrar:
    // las que caen debajo del titular, justo debajo de él; las demás, justo debajo de la barra de arriba.
    var tit = titular();
    var barra = document.querySelector('.cabecera__barra');
    var bajoBarra = (barra ? barra.getBoundingClientRect().bottom : 70) + 20;
    var arranques = [], bajo = 0, libre = 0;
    for (var c = 0; c < columnas; c++) {
      var x = (c - (columnas - 1) / 2) * columna;
      var izq = ((x - w / 2) / aspecto + 1) / 2 * anchoEscena, der = ((x + w / 2) / aspecto + 1) / 2 * anchoEscena;
      var tapada = !!tit && der > tit.izq - 28 && izq < tit.der + 28;
      var px = tapada ? tit.abajo + BAJO_TITULAR : bajoBarra;
      var y = 1 - 2 * px / altoEscena;
      y -= w / 2 * Math.abs(sin);                                   // la esquina de la foto, que con la inclinación sube
      y -= ESCALON[(tapada ? bajo++ : libre++) % ESCALON.length] * h * 0.4;   // un escalón corto, para que no queden en fila
      arranques.push(tit ? (y - x * sin) / cos : null);
    }
    var finales = [];
    if (tit) {
      inicio = Math.max.apply(null, arranques);
      for (c = 0; c < columnas; c++) finales.push(inicio - arranques[c]);
    } else {
      inicio = -alcance + 2 * alcance * LLENO_AL_ENTRAR;
      for (c = 0; c < columnas; c++) finales.push(ESCALON[c % ESCALON.length] * columna);
    }

    piezas.forEach(function (pieza) {
      var c = 0;
      for (var k = 1; k < columnas; k++) if (finales[k] < finales[c] - 0.0001) c = k;
      pieza.hueco = { x: (c - (columnas - 1) / 2) * columna, atras: finales[c] + h / 2, w: w, h: h };
      finales[c] += h + separa;
    });
    largo = Math.max.apply(null, finales);
    fin = Math.max(inicio + 0.2, alcance + largo - 2 * alcance * LLENO_AL_SALIR);

    // La sección siguiente sube por encima de la escena hasta quedar justo debajo de la última foto:
    // sin esto, al soltarse quedaba media pantalla vacía entre las fotos y lo siguiente.
    var larga = 0;
    for (c = 1; c < columnas; c++) if (finales[c] > finales[larga]) larga = c;
    var xLarga = (larga - (columnas - 1) / 2) * columna;
    var yUltima = xLarga * sin + (fin - (largo - separa)) * cos - w / 2 * Math.abs(sin);   // borde de abajo de la última foto, al final
    var pxUltima = (1 - yUltima) / 2 * altoEscena;
    solape = Math.max(0, Math.min(altoEscena * 0.7, altoEscena - (pxUltima + TRAS_LA_ULTIMA)));
  }

  function pantallasFijas() { return (fin - inicio) / 2 / VELOCIDAD; }

  /* ---- Montaje en la página ---- */
  var escena = document.createElement('div');
  escena.className = 'antes__escena';
  lienzo.className = 'antes__lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  var activo = null;   // null: sin montar; true: en marcha; false: retirado
  var hijos = [];
  var cabecera = seccion.querySelector('.antes__cabecera');   // el titular: se va hacia arriba con las fotos

  function montar() {
    hijos = Array.prototype.slice.call(seccion.children);
    hijos.forEach(function (hijo) { if (hijo !== escena) escena.appendChild(hijo); });
    escena.appendChild(lienzo);
    seccion.appendChild(escena);
    seccion.classList.add('antes--cresta');
    activo = true;
  }
  function retirar() {
    if (activo !== true) { activo = false; return; }
    activo = false;
    hijos.forEach(function (hijo) { seccion.appendChild(hijo); });
    if (escena.parentNode) escena.parentNode.removeChild(escena);
    seccion.classList.remove('antes--cresta');
    seccion.style.height = '';
    if (cabecera) cabecera.style.transform = '';
    subido = 0;
    if (siguiente) siguiente.style.marginTop = '';
    cancelAnimationFrame(cuadro);
  }

  function medir(forzar) {
    var w = window.innerWidth, h = window.innerHeight;
    // En el móvil la barra del navegador cambia el alto al deslizar: solo se rehace si cambia el ancho o mucho el alto
    if (!forzar && w === ancho && Math.abs(h - alto) < 140) return;
    ancho = w; alto = h;
    // La escena es la que manda: mide lo que la pantalla (en el móvil, con la barra del navegador recogida)
    altoEscena = Math.max(1, escena.clientHeight);
    aspecto = escena.clientWidth / altoEscena;
    repartir();
    seccion.style.height = Math.round(altoEscena * (1 + pantallasFijas())) + 'px';
    if (siguiente) siguiente.style.marginTop = 'calc(var(--r-seccion) * -1 - ' + Math.round(solape) + 'px)';
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pw = Math.round(escena.clientWidth * dpr), ph = Math.round(altoEscena * dpr);
    if (lienzo.width !== pw || lienzo.height !== ph) { lienzo.width = pw; lienzo.height = ph; }
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    salto = true;
    pintarPronto();
  }

  /* ---- Dibujo ---- */
  var vista = new Float32Array(16);
  function camara(asp) {
    var f = 1 / Math.tan(CAMPO / 2), cerca = 0.1, lejos = 20;
    var m = vista;
    for (var k = 0; k < 16; k++) m[k] = 0;
    m[0] = f / asp; m[5] = f; m[10] = (lejos + cerca) / (cerca - lejos); m[11] = -1;
    m[14] = (2 * lejos * cerca) / (cerca - lejos) + CAMARA * -m[10];   // perspectiva por traslación en -CAMARA
    m[15] = CAMARA;
    return m;
  }



  function progreso() {
    var r = seccion.getBoundingClientRect();
    var total = Math.max(1, seccion.offsetHeight - altoEscena);
    return Math.min(1, Math.max(0, -r.top / total));
  }

  function comunes(prog, pieza, cx, cy, cresta) {
    var u = prog.u;
    gl.uniformMatrix4fv(u.uVista, false, vista);
    gl.uniform2f(u.uCentro, cx, cy);
    gl.uniform2f(u.uGiro, Math.cos(INCLINA), Math.sin(INCLINA));
    var talla = Math.min(1, aspecto);
    gl.uniform4f(u.uArco, 0, -0.6, 1.2 * Math.max(aspecto, 0.6), 1.15);
    gl.uniform2f(u.uCresta, cresta * talla, ANCHO_CRESTA * talla);
    gl.uniform1f(u.uCamara, CAMARA);
  }

  function pintar(ahora) {
    cuadro = 0;
    pendienteDePintar = false;
    if (activo !== true) return;
    var dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016);
    antes = ahora;

    var total = Math.max(1, seccion.offsetHeight - altoEscena);
    var hecho = progreso() * total;
    var tramoFinal = Math.min(solape, total * 0.8);
    var mundoFinal = tramoFinal / (altoEscena / 2);
    if (hecho <= total - tramoFinal) objetivo = inicio + (fin - inicio - mundoFinal) * hecho / Math.max(1, total - tramoFinal);
    else objetivo = fin - mundoFinal + (hecho - (total - tramoFinal)) / (altoEscena / 2);
    var previo = frente;
    if (salto) { frente = objetivo; salto = false; } else frente += (objetivo - frente) * (1 - Math.exp(-dt * 9));
    var rapidez = Math.abs(frente - previo) / Math.max(dt, 0.001);
    crecer += (Math.min(1, rapidez / 4) - crecer) * (1 - Math.exp(-dt * 6));
    var cresta = ALTURA * (1 + CRECE * crecer);

    // El titular sube lo mismo que las fotos, así que se va con ellas y ninguna lo pisa
    subido = (frente - inicio) * Math.cos(INCLINA) * altoEscena / 2;
    if (cabecera) cabecera.style.transform = 'translate3d(0,' + (-subido).toFixed(1) + 'px,0)';

    camara(lienzo.width / Math.max(1, lienzo.height));
    gl.clear(gl.COLOR_BUFFER_BIT);

    var cs = Math.cos(INCLINA), sn = Math.sin(INCLINA);
    var visibles = [], seMueve = Math.abs(objetivo - frente) > 0.0005 || crecer > 0.002;
    piezas.forEach(function (pieza) {
      var hueco = pieza.hueco;
      if (!hueco || !pieza.textura) return;
      var sube = frente - hueco.atras;   // distancia al centro de la pantalla, en la dirección de subida
      if (Math.abs(sube) > alcance + hueco.h) return;
      if (pieza.visible < 1) { pieza.visible = Math.min(1, pieza.visible + dt * 3); seMueve = true; }
      visibles.push({ pieza: pieza, cx: hueco.x * cs - sube * sn, cy: hueco.x * sn + sube * cs });
    });

    var fotoAlto, pieAlto;
    gl.useProgram(progSombra.p);
    visibles.forEach(function (v) {
      var hueco = v.pieza.hueco;
      fotoAlto = hueco.h * (ALTO_FOTO / ALTO_T); pieAlto = hueco.h - fotoAlto;
      comunes(progSombra, v.pieza, v.cx, v.cy, cresta);
      gl.uniform2f(progSombra.u.uFoto, hueco.w, fotoAlto);
      gl.uniform1f(progSombra.u.uSube, pieAlto / 2);
      gl.uniform1f(progSombra.u.uMargen, 0.24);
      gl.uniform1f(progSombra.u.uRadio, hueco.w * (RADIO_T / ANCHO_T));
      gl.uniform1f(progSombra.u.uFuerza, SOMBRA * v.pieza.visible);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    });

    gl.useProgram(progFoto.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(progFoto.u.uFoto, 0);
    visibles.forEach(function (v) {
      var hueco = v.pieza.hueco;
      comunes(progFoto, v.pieza, v.cx, v.cy, cresta);
      gl.uniform2f(progFoto.u.uTam, hueco.w, hueco.h);
      gl.uniform1f(progFoto.u.uBrillo, BRILLO);
      gl.uniform1f(progFoto.u.uVisible, v.pieza.visible);
      gl.bindTexture(gl.TEXTURE_2D, v.pieza.textura);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    });

    if (seMueve && aLaVista) pintarPronto();
    else antes = 0;
  }

  function pintarPronto() {
    if (pendienteDePintar || activo !== true) return;
    pendienteDePintar = true;
    cuadro = requestAnimationFrame(pintar);
  }

  /* ---- Arranque ---- */
  lienzo.addEventListener('webglcontextlost', function (e) { e.preventDefault(); retirar(); });

  montar();
  medir(true);

  window.addEventListener('scroll', pintarPronto, { passive: true });
  // El titular se ajusta a su ancho cuando carga la tipografía: si cambia de tamaño, las fotos arrancan en otro sitio
  if ('ResizeObserver' in window && cabecera) {
    var altoTitular = 0, espera = 0;
    new ResizeObserver(function () {
      var mide = cabecera.offsetHeight;
      if (Math.abs(mide - altoTitular) < 2) return;
      altoTitular = mide;
      clearTimeout(espera);
      espera = setTimeout(function () { if (activo === true) medir(true); }, 60);
    }).observe(cabecera);
  }
  window.addEventListener('resize', function () { medir(false); });
  window.addEventListener('orientationchange', function () { setTimeout(function () { medir(true); }, 250); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { aLaVista = e[0].isIntersecting; if (aLaVista) pintarPronto(); }, { rootMargin: '20% 0px' }).observe(seccion);
  } else {
    aLaVista = true;
  }

  // Las fotos se componen cuando están cargadas las tipografías del pie; si tardan, se sigue igual
  var conLetra = (document.fonts && document.fonts.load)
    ? Promise.all([document.fonts.load('44px "FDF Titular"'), document.fonts.load('700 29px "Rubik"')]).catch(function () {})
    : Promise.resolve();
  Promise.race([conLetra, new Promise(function (r) { setTimeout(r, 1800); })]).then(function () {
    piezas.forEach(cargar);
  });
})();
