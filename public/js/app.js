/* FDF 2027: ajuste de titulares, entrada al hacer scroll, pieza animada de la portada, cuenta atrás, preguntas frecuentes con chat de dudas y menú móvil */
(function () {
  'use strict';

  /* ---- Titulares que ocupan todo el ancho de su bloque, como en el cartel ---- */
  var bloques = Array.prototype.slice.call(document.querySelectorAll('[data-ajusta]'));

  /* ---- Letras pegadas de verdad, como en el cartel ----
     Con un espaciado igual para todas, el hueco depende de cada letra (N y U quedan lejos; E y S, cerca).
     Aquí se mide la tinta de cada letra y se compensa par a par, para que todas queden a la misma distancia.
     Solo se hace cuando la tipografía del titular ya está cargada; hasta entonces vale el espaciado de la hoja de estilos. */
  var HUECO_LETRAS = 0.014;    // em entre la tinta de una letra y la de la siguiente
  var HUECO_CON_BORDE = 0.012; // stickers: el borde va en una capa de detrás, así que las letras pueden tocarse como en las piezas
  var HUECO_PALABRAS_BORDE = 0.1; // y las palabras van más juntas, para que el borde las una en un solo bloque
  var HUECO_PALABRAS = 0.17;   // em entre palabras
  var lapiz = document.createElement('canvas').getContext('2d');
  var medidas = {};
  var mideTinta = lapiz && 'actualBoundingBoxLeft' in lapiz.measureText('A');

  function tinta(letra) {
    var clave = lapiz.font + letra;
    if (!medidas[clave]) {
      var m = lapiz.measureText(letra);
      medidas[clave] = { izq: -m.actualBoundingBoxLeft / 200, der: (m.width - m.actualBoundingBoxRight) / 200, ancho: m.width / 200 };
    }
    return medidas[clave];
  }

  /* La tipografía del titular tiene que estar cargada de verdad: medir con la de reserva dejaría los huecos mal */
  var tipoCargado = false;
  function tipoListo() {
    if (tipoCargado) return true;
    if (document.fonts && document.fonts.forEach) {
      document.fonts.forEach(function (cara) { if (/FDF Titular/i.test(cara.family) && cara.status === 'loaded') tipoCargado = true; });
    }
    return tipoCargado;
  }

  function apretar(linea) {
    if (!mideTinta || !tipoListo()) return;
    var primera = linea.firstElementChild;
    var propias = primera && primera.className === 'letra';
    if (primera && !propias) return;                 // lleva otras piezas dentro (la cuenta atrás en línea): no se toca
    var texto = propias ? linea.getAttribute('data-texto') : linea.textContent;
    if (!texto || (propias && linea.getAttribute('data-apretada') === texto)) return;
    var conBorde = !!linea.closest('.titular--borde');
    lapiz.font = conBorde ? '200px "FDF Sticker", "Anton"' : '200px "FDF Titular", "Anton"';
    var hueco = conBorde ? HUECO_CON_BORDE : HUECO_LETRAS;
    var letras = texto.toUpperCase().split('');
    var html = '';
    for (var i = 0; i < letras.length; i++) {
      var letra = letras[i], estilo = '';
      if (letra === ' ') {
        // El espacio se queda en lo justo para que entre palabra y palabra haya siempre lo mismo
        var antes = i > 0 ? tinta(letras[i - 1]).der : 0, despues = i < letras.length - 1 ? tinta(letras[i + 1]).izq : 0;
        estilo = 'letter-spacing:' + ((conBorde ? HUECO_PALABRAS_BORDE : HUECO_PALABRAS) - antes - despues - tinta(' ').ancho).toFixed(4) + 'em';
      } else {
        var sigue = letras[i + 1];
        if (sigue && sigue !== ' ') estilo = 'letter-spacing:' + (hueco - tinta(letra).der - tinta(sigue).izq).toFixed(4) + 'em';
        // La primera y la última letra llegan hasta el borde de la línea, sin el aire que traen de serie
        if (i === 0) estilo += ';margin-left:' + (-tinta(letra).izq).toFixed(4) + 'em';
        if (i === letras.length - 1) estilo += ';margin-right:' + (-tinta(letra).der).toFixed(4) + 'em';
      }
      html += '<span class="letra" style="--n:' + i + ';' + estilo + '">' + (letra === ' ' ? ' ' : letra.replace('&', '&amp;').replace('<', '&lt;')) + '</span>';
    }
    linea.setAttribute('data-texto', texto);
    linea.setAttribute('data-apretada', texto);
    linea.style.setProperty('--junto', '0em');
    linea.style.wordSpacing = '0';
    linea.style.whiteSpace = 'pre';
    linea.innerHTML = html;
  }

  function ajustar(bloque) {
    var ancho = bloque.clientWidth;
    if (!ancho) return;
    var lineas = bloque.querySelectorAll('.linea');
    for (var i = 0; i < lineas.length; i++) {
      var linea = lineas[i];
      if (linea.parentNode.classList.contains('sticker__fondo')) continue;
      apretar(linea);
      linea.style.fontSize = '100px';
      var medido = linea.offsetWidth;
      if (medido) linea.style.fontSize = (100 * ancho / medido).toFixed(2) + 'px';
    }
    if (bloque.classList.contains('titular--borde')) montarSticker(bloque);
  }

  /* ---- Stickers ("ENTRADAS A LA VENTA") como en las piezas: un solo bloque ----
     El borde índigo y la sombra lima van en una copia del titular que queda detrás; delante, solo las letras blancas.
     Así el borde de una letra nunca pisa a la de al lado y las líneas se funden en una sola forma. */
  function montarSticker(t) {
    var fondo = t.querySelector('.sticker__fondo');
    if (!fondo) {
      fondo = document.createElement('span');
      fondo.className = 'sticker__fondo';
      fondo.setAttribute('aria-hidden', 'true');
      t.insertBefore(fondo, t.firstChild);
    }
    fondo.innerHTML = '';
    /* El borde y la sombra salen por debajo de la última línea: se le deja ese aire para que no pise lo que viene después */
    var ultima = t.querySelector(':scope > .linea:last-of-type');
    if (ultima) t.style.paddingBottom = (parseFloat(getComputedStyle(ultima).fontSize) * 0.2).toFixed(1) + 'px';
    var lineas = t.children;
    for (var i = 0; i < lineas.length; i++) {
      var l = lineas[i];
      if (!l.classList.contains('linea')) continue;
      var copia = l.cloneNode(true);
      copia.style.left = l.offsetLeft + 'px';
      copia.style.top = l.offsetTop + 'px';
      fondo.appendChild(copia);
    }
  }
  /* Los titulares que no se ajustan al ancho también llevan las letras pegadas */
  var lineasDeCartel = Array.prototype.slice.call(document.querySelectorAll('.titular .linea'));
  function ajustarTodo() { lineasDeCartel.forEach(apretar); bloques.forEach(ajustar); }
  var stickers = Array.prototype.slice.call(document.querySelectorAll('.titular--borde:not([data-ajusta])'));
  function montarStickers() { stickers.forEach(montarSticker); }

  ajustarTodo();
  if ('ResizeObserver' in window) {
    var anchos = new WeakMap();
    var vigia = new ResizeObserver(function (entradas) {
      entradas.forEach(function (e) {
        var w = Math.round(e.contentRect.width);
        if (anchos.get(e.target) !== w) { anchos.set(e.target, w); ajustar(e.target); }
      });
    });
    bloques.forEach(function (b) { vigia.observe(b); });
  } else {
    window.addEventListener('resize', ajustarTodo);
  }

  /* ---- El único gesto: los titulares entran cuando se llega a ellos ---- */
  var titulares = Array.prototype.slice.call(document.querySelectorAll('[data-revela]'));

  function activarEntrada() {
    if (!('IntersectionObserver' in window)) {
      titulares.forEach(function (t) { t.classList.add('visible'); });
      return;
    }
    var ojo = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('visible'); ojo.unobserve(e.target); }
      });
    }, { threshold: 0.3, rootMargin: '0px 0px -6% 0px' });
    titulares.forEach(function (t) { ojo.observe(t); });
  }

  /* Se espera a la tipografía para medir bien; si tarda, se sigue igualmente */
  var listo = false;
  function arrancar() {
    if (listo) return;
    listo = true;
    ajustarTodo();
    montarStickers();
    activarEntrada();
    document.documentElement.classList.add('listo');
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { ajustarTodo(); arrancar(); });
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', ajustarTodo);
  }
  setTimeout(arrancar, 1200);

  /* ---- Pieza animada de la portada: el vídeo se ve una vez y se queda en su imagen final.
          Si no se puede reproducir (ahorro de batería del iPhone, "reducir movimiento", fallo de carga),
          se pone la imagen fija, que es ese mismo final. ---- */
  var cartelon = document.querySelector('[data-cartelon]');
  if (cartelon) {
    var video = cartelon.querySelector('video');
    var visto = false;
    var ponerFoto = function () {
      if (visto || cartelon.querySelector('img')) return;
      var foto = new Image();
      foto.className = 'cartelon__foto';
      foto.alt = '';
      foto.src = cartelon.getAttribute('data-foto');
      cartelon.appendChild(foto);
      cartelon.classList.add('cartelon--foto');
      if (video) { video.removeAttribute('autoplay'); try { video.pause(); } catch (e) {} }
    };
    var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!video || !video.play || quieto) {
      ponerFoto();
    } else {
      var yaSeVe = function () { visto = true; };
      video.addEventListener('playing', yaSeVe);
      video.addEventListener('error', ponerFoto, true);
      if (!video.paused && video.currentTime > 0) yaSeVe();
      var intento = video.play();
      if (intento && intento.catch) intento.catch(ponerFoto);
      setTimeout(function () { if (!visto) ponerFoto(); }, 5000);
    }
  }

  /* ---- Cuenta atrás hasta el 30 de julio de 2027 (hora peninsular) ---- */
  var cuenta = document.getElementById('cuenta');
  var META = new Date('2027-07-30T00:00:00+02:00').getTime();

  function pintar(el, texto) {
    if (el.dataset.valor === texto) return;
    var cambiaLargo = !el.dataset.valor || el.dataset.valor.length !== texto.length;
    el.dataset.valor = texto;
    if (el.hasAttribute('data-plano')) {
      /* Los días en letras de cartel van como texto normal: cambian una vez al día */
      el.textContent = texto;
    } else {
      /* Cada cifra en su hueco de ancho fijo, para que la línea no baile al cambiar */
      var html = '';
      for (var i = 0; i < texto.length; i++) html += '<i>' + texto.charAt(i) + '</i>';
      el.innerHTML = html;
    }
    /* La cuenta es una línea que llena su franja: si cambia el número de cifras, se vuelve a ajustar */
    if (cambiaLargo) {
      var franja = el.closest ? el.closest('[data-ajusta]') : null;
      if (franja) ajustar(franja);
    }
  }
  function dos(n) { return (n < 10 ? '0' : '') + n; }

  if (cuenta) {
    /* Cada unidad sale dos veces: en la pieza de escritorio y en la franja de móvil */
    var celdas = function (unidad) {
      return Array.prototype.slice.call(cuenta.querySelectorAll('[data-unidad="' + unidad + '"]'));
    };
    var todas = { dias: celdas('dias'), horas: celdas('horas'), min: celdas('min'), seg: celdas('seg') };
    var poner = function (unidad, texto) { todas[unidad].forEach(function (el) { pintar(el, texto); }); };
    var reloj;
    var tic = function () {
      var falta = META - Date.now();
      if (falta <= 0) { cuenta.hidden = true; clearInterval(reloj); return; }
      var s = Math.floor(falta / 1000);
      poner('dias', String(Math.floor(s / 86400)));
      poner('horas', dos(Math.floor(s % 86400 / 3600)));
      poner('min', dos(Math.floor(s % 3600 / 60)));
      poner('seg', dos(s % 60));
    };
    tic();
    reloj = setInterval(tic, 1000);
  }

  /* ---- Preguntas frecuentes: filtro por tema y chat de dudas ---- */
  var faq = document.querySelector('[data-faq]');
  if (faq) {
    var temas = Array.prototype.slice.call(faq.querySelectorAll('.tema'));
    var grupos = Array.prototype.slice.call(faq.querySelectorAll('.faq__grupo'));

    var limpio = function (t) {
      return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    };
    var preguntas = [];
    grupos.forEach(function (g) {
      Array.prototype.forEach.call(g.querySelectorAll('.pregunta'), function (p) {
        preguntas.push({
          el: p,
          grupo: g,
          pendiente: !!p.querySelector('.estado'),
          titulo: p.querySelector('.pregunta__texto').textContent.replace('Pendiente', '').trim(),
          respuesta: p.querySelector('.pregunta__respuesta').innerText.trim(),
          texto: limpio(p.textContent)
        });
      });
    });

    var verTema = function (clave) {
      temas.forEach(function (t) { t.setAttribute('aria-pressed', t.dataset.tema === clave ? 'true' : 'false'); });
      grupos.forEach(function (g) { g.hidden = clave !== 'todas' && g.dataset.tema !== clave; });
    };
    temas.forEach(function (t) {
      var n = t.querySelector('.tema__n');
      if (n) n.textContent = preguntas.filter(function (p) {
        return t.dataset.tema === 'todas' || p.grupo.dataset.tema === t.dataset.tema;
      }).length;
      t.addEventListener('click', function () { verTema(t.dataset.tema); });
    });

    /* Con ratón no se deja el recuadro de foco sobre la pregunta; con teclado se mantiene */
    faq.addEventListener('mousedown', function (e) {
      if (e.target.closest('summary')) e.preventDefault();
    });

    /* ---- Chat "Consulta tu duda aquí" ---- */
    var consulta = document.getElementById('consulta');
    if (consulta) {
      var CORREO = 'festivaldefiestas@gmail.com';
      var charla = consulta.querySelector('.consulta__charla');
      var formulario = consulta.querySelector('.consulta__form');
      var campo = formulario.querySelector('textarea');
      var botonEnviar = formulario.querySelector('button');
      var historial = [];
      var ocupado = false;

      /* Texto plano con los enlaces y correos pulsables, sin meter HTML de fuera */
      var conEnlaces = function (destino, texto) {
        var patron = /(https?:\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+|\/docs\/[\w.\/-]+\.pdf)/gi;
        var ultimo = 0, m;
        while ((m = patron.exec(texto))) {
          var trozo = m[0].replace(/[.,;:!?)]+$/, '');
          destino.appendChild(document.createTextNode(texto.slice(ultimo, m.index)));
          var a = document.createElement('a');
          a.textContent = trozo;
          if (trozo.charAt(0) === '/') { a.href = trozo; a.textContent = 'Descargar la autorización (PDF)'; a.target = '_blank'; a.rel = 'noopener'; }
          else if (trozo.indexOf('@') > -1) a.href = 'mailto:' + trozo;
          else { a.href = /^https?:/i.test(trozo) ? trozo : 'https://' + trozo; a.target = '_blank'; a.rel = 'noopener'; }
          destino.appendChild(a);
          ultimo = m.index + trozo.length;
          patron.lastIndex = ultimo;
        }
        destino.appendChild(document.createTextNode(texto.slice(ultimo)));
      };
      var burbuja = function (clase, texto) {
        var b = document.createElement('div');
        b.className = 'burbuja ' + clase;
        if (texto) conEnlaces(b, texto);
        charla.appendChild(b);
        b.scrollIntoView({ block: 'nearest', behavior: 'auto' });
        return b;
      };

      /* Si la IA no está disponible, se busca la pregunta frecuente más parecida */
      var VACIAS = ['que', 'con', 'los', 'las', 'del', 'para', 'una', 'uno', 'por', 'hay', 'como', 'puedo', 'puede', 'pueden', 'tengo', 'esta', 'este', 'son', 'mis', 'sus', 'ser'];
      var masParecida = function (texto) {
        var palabras = limpio(texto).split(/[^a-z0-9ñ]+/).filter(function (w) { return w.length > 2 && VACIAS.indexOf(w) < 0; });
        if (!palabras.length) return null;
        var mejor = null, puntos = 0;
        preguntas.forEach(function (p) {
          if (p.pendiente) return;
          var n = palabras.filter(function (w) { return p.texto.indexOf(w.slice(0, 5)) > -1; }).length;
          if (n > puntos) { puntos = n; mejor = p; }
        });
        return puntos / palabras.length >= 0.3 ? mejor : null;
      };
      var sinIA = function (destino, texto) {
        var cerca = masParecida(texto);
        if (!cerca) {
          conEnlaces(destino, 'Ahora mismo no puedo contestarte. Escríbenos a ' + CORREO + ' y te lo resolvemos.');
          return;
        }
        destino.appendChild(document.createTextNode('Ahora mismo no puedo consultarlo, pero esto dicen las preguntas frecuentes:'));
        var cita = document.createElement('span');
        cita.className = 'burbuja__cita';
        var q = document.createElement('b');
        q.textContent = cerca.titulo;
        cita.appendChild(q);
        conEnlaces(cita, cerca.respuesta);
        destino.appendChild(cita);
      };

      var bloquear = function (si) {
        ocupado = si;
        botonEnviar.disabled = si;
        campo.readOnly = si;
      };
      var enviar = function (texto) {
        texto = (texto || '').trim();
        if (!texto || ocupado) return;
        burbuja('burbuja--tu', texto);
        campo.value = '';
        campo.style.height = '';
        var espera = burbuja('burbuja--fdf burbuja--espera');
        espera.setAttribute('aria-label', 'Escribiendo');
        espera.innerHTML = '<i></i><i></i><i></i>';
        bloquear(true);

        var cerrar = function (rellenar) {
          espera.className = 'burbuja burbuja--fdf';
          espera.removeAttribute('aria-label');
          espera.textContent = '';
          rellenar(espera);
          espera.scrollIntoView({ block: 'nearest', behavior: 'auto' });
          bloquear(false);
          if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) campo.focus();
        };

        fetch('/api/duda', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pregunta: texto, historial: historial.slice(-6) })
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (datos) { return { estado: r.status, datos: datos }; });
        }).then(function (res) {
          if (res.estado === 200 && res.datos.respuesta) {
            historial.push({ rol: 'tu', texto: texto }, { rol: 'fdf', texto: res.datos.respuesta });
            cerrar(function (b) { conEnlaces(b, res.datos.respuesta); });
          } else if (res.estado === 429 && res.datos.error === 'limite') {
            cerrar(function (b) { conEnlaces(b, 'Has hecho muchas preguntas seguidas. Espera unos minutos o escríbenos a ' + CORREO + '.'); });
          } else {
            cerrar(function (b) { sinIA(b, texto); });
          }
        }).catch(function () {
          cerrar(function (b) { sinIA(b, texto); });
        });
      };

      formulario.addEventListener('submit', function (e) { e.preventDefault(); enviar(campo.value); });
      campo.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(campo.value); }
      });
      campo.addEventListener('input', function () {
        campo.style.height = 'auto';
        campo.style.height = Math.min(campo.scrollHeight + 6, 280) + 'px';
      });
    }
  }

  /* ---- Venta de entradas: la tienda de Entradon, incrustada en el apartado de entradas (entradas/) ----
     `publica` lleva la dirección real cuando el evento esté publicado (`https://…/e/<evento>?embed=checkout`);
     `local` solo se usa al ver la web en este ordenador, para la demostración. */
  var VENTA = { publica: '', local: 'http://localhost:3011/e/festival-de-fiestas-2027?embed=checkout' };

  var deVenta = Array.prototype.slice.call(document.querySelectorAll('[data-venta]'));
  if (deVenta.length) {
    var enLocal = /^(localhost$|127\.0\.0\.1$|192\.168\.)/.test(location.hostname);
    var direccion = VENTA.publica || (enLocal ? VENTA.local.replace('localhost', location.hostname) : '');
    var tienda = document.getElementById('tienda');
    var marco = tienda && tienda.querySelector('iframe');
    /* Con la venta abierta sale lo de comprar (el botón de la portada, la tienda del apartado)
       y se quita lo de "se abrirá" */
    var abrirVenta = function () {
      deVenta.forEach(function (pieza) { pieza.hidden = pieza.dataset.venta !== 'abierta'; });
      if (marco) marco.src = direccion;
    };
    if (VENTA.publica) abrirVenta();
    /* En local solo se abre si la copia de demostración de Entradon está arrancada */
    else if (direccion && window.fetch) fetch(direccion, { mode: 'no-cors' }).then(abrirVenta).catch(function () {});
  }

  if (tienda) {
    /* La tienda avisa de lo que mide su contenido y del paso de la compra (entradas, datos,
       confirmación). El marco crece con el contenido y, al cambiar de paso, la vista sube
       al principio de la tienda. Solo se atiende a la tienda de este marco. */
    var pasoAnterior = '';
    window.addEventListener('message', function (aviso) {
      if (!direccion || aviso.source !== marco.contentWindow) return;
      if (aviso.origin !== new URL(direccion, location.href).origin) return;
      var datos = aviso.data;
      if (!datos || datos.source !== 'entradon-embed' || typeof datos.height !== 'number') return;
      marco.style.height = Math.max(240, Math.min(Math.round(datos.height), 8000)) + 'px';
      if (datos.loaded && pasoAnterior && datos.step !== pasoAnterior) {
        var calmado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        tienda.scrollIntoView({ block: 'start', behavior: calmado ? 'auto' : 'smooth' });
      }
      if (datos.loaded) pasoAnterior = datos.step;
    });
  }

  /* ---- Solo en local: la página se recarga sola cuando cambia, para ver siempre lo último ---- */
  if (/^(localhost$|127\.0\.0\.1$|192\.168\.)/.test(location.hostname) && window.fetch) {
    var sello = null;
    setInterval(function () {
      if (document.hidden) return;
      fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
        var ahora = r.headers.get('Last-Modified');
        if (sello && ahora && ahora !== sello) location.reload();
        sello = ahora || sello;
      }).catch(function () {});
    }, 2500);
  }


  /* ---- Movimiento de la página: tarjetas que suben al llegar, formas que aparecen y flotan con el scroll ----
     Todo con transiciones largas y suaves. Con "reducir movimiento" no se hace nada de esto. */
  var sinMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!sinMovimiento && 'IntersectionObserver' in window) {
    var grupos = ['.pieza', '.bloque', '.consulta', '.pregunta', '.contacto', '.venta__caja', '.pie__rejilla > *'];
    var aparecen = [];
    grupos.forEach(function (sel) {
      var els = document.querySelectorAll(sel);
      for (var i = 0; i < els.length; i++) {
        els[i].classList.add('aparece');
        els[i].style.setProperty('--k', i % 6);
        aparecen.push(els[i]);
      }
    });
    var decorados = Array.prototype.slice.call(document.querySelectorAll('.decorado'));
    var vigilante = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('visible'); vigilante.unobserve(e.target); }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -4% 0px' });
    aparecen.concat(decorados).forEach(function (el) { vigilante.observe(el); });

    /* Parallax suave: cada forma se mueve a su ritmo al hacer scroll */
    var formas = Array.prototype.slice.call(document.querySelectorAll('.decorado .forma'));
    var ritmos = [0.14, -0.1, 0.2, -0.16, 0.08];
    var pendiente = false;
    var mover = function () {
      pendiente = false;
      var alto = window.innerHeight;
      formas.forEach(function (f, i) {
        var r = f.parentNode.getBoundingClientRect();
        if (r.bottom < -200 || r.top > alto + 200) return;
        var centro = r.top + r.height / 2 - alto / 2;
        f.style.transform = 'translate3d(0,' + (centro * ritmos[i % ritmos.length]).toFixed(1) + 'px,0)';
      });
    };
    window.addEventListener('scroll', function () { if (!pendiente) { pendiente = true; requestAnimationFrame(mover); } }, { passive: true });
    mover();
  } else {
    document.documentElement.classList.add('quieto');
  }



  /* ---- Portada en escena: --p (0 a 1) es lo que se ha bajado dentro de la portada; --mx / --my, el ratón.
     Se suavizan para que el parallax vaya fino aunque la rueda del ratón vaya a saltos. ---- */
  var escena = document.querySelector('[data-escena]');
  if (escena) {
    /* Los flotantes entran cuando ya ha salido el titular */
    setTimeout(function () { escena.classList.add('escena--lista'); }, sinMovimiento ? 0 : 900);
  }
  if (escena && !sinMovimiento) {
    var meta = { p: 0, mx: 0, my: 0 }, va = { p: 0, mx: 0, my: 0 }, girando = false;
    var medir = function () {
      var r = escena.getBoundingClientRect();
      var recorrido = escena.offsetHeight - window.innerHeight;
      meta.p = recorrido > 0 ? Math.max(0, Math.min(1, -r.top / recorrido)) : 1;
    };
    var paso = function () {
      var sigue = false;
      ['p', 'mx', 'my'].forEach(function (k) {
        var d = meta[k] - va[k];
        if (Math.abs(d) > 0.0005) { va[k] += d * 0.12; sigue = true; } else va[k] = meta[k];
      });
      escena.style.setProperty('--p', va.p.toFixed(4));
      escena.style.setProperty('--mx', va.mx.toFixed(3));
      escena.style.setProperty('--my', va.my.toFixed(3));
      if (sigue) requestAnimationFrame(paso); else girando = false;
    };
    var mover2 = function () { medir(); if (!girando) { girando = true; requestAnimationFrame(paso); } };
    window.addEventListener('scroll', mover2, { passive: true });
    window.addEventListener('resize', mover2);
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      window.addEventListener('pointermove', function (e) {
        meta.mx = e.clientX / window.innerWidth * 2 - 1;
        meta.my = e.clientY / window.innerHeight * 2 - 1;
        if (!girando) { girando = true; requestAnimationFrame(paso); }
      }, { passive: true });
    }
    medir(); va.p = meta.p; mover2();
  }

  /* ---- Secciones apiladas: la página no parece bajar, cada sección sube desde abajo y tapa a la anterior ----
     Cada sección se queda pegada cuando su final llega al borde de abajo de la pantalla (las cortas, arriba del todo),
     y la siguiente sube por encima. La que queda debajo se aleja un poco y se oscurece mientras la tapan. */
  var pila = Array.prototype.slice.call(document.querySelectorAll('main > section'));
  if (pila.length > 1 && window.CSS && CSS.supports('position', 'sticky')) {
    pila.forEach(function (s, i) { s.classList.add('apila'); s.style.zIndex = i + 1; });
    var colocar = function () {
      var alto = window.innerHeight;
      pila.forEach(function (s) {
        var arriba = Math.min(0, alto - s.offsetHeight);
        s.style.top = arriba + 'px';
        s.style.setProperty('--ojo', Math.round(-arriba + alto / 2) + 'px');
      });
    };
    colocar();
    window.addEventListener('resize', colocar);
    if ('ResizeObserver' in window) { var medidor = new ResizeObserver(colocar); pila.forEach(function (s) { medidor.observe(s); }); }

    if (!sinMovimiento) {
      var tapando = false;
      var tapar = function () {
        tapando = false;
        var alto = window.innerHeight;
        for (var i = 0; i < pila.length - 1; i++) {
          var r = pila[i + 1].getBoundingClientRect();
          var p = Math.max(0, Math.min(1, (alto - r.top) / alto));
          var antes = pila[i].style.getPropertyValue('--tapa');
          var ahora = p.toFixed(3);
          if (antes !== ahora) pila[i].style.setProperty('--tapa', ahora);
        }
      };
      window.addEventListener('scroll', function () { if (!tapando) { tapando = true; requestAnimationFrame(tapar); } }, { passive: true });
      tapar();
    }
  }

  /* ---- Menú móvil: se cierra al elegir, al pinchar fuera y con Esc ---- */
  var cabecera = document.getElementById('cabecera');
  var botonMenu = cabecera && cabecera.querySelector('.cabecera__menu');

  function menu(abrir) {
    if (abrir) {
      /* El menú sale en círculo desde el propio botón */
      var r = botonMenu.getBoundingClientRect();
      var nav = cabecera.querySelector('.cabecera__nav');
      nav.style.setProperty('--cx', Math.round(r.left + r.width / 2) + 'px');
      nav.style.setProperty('--cy', Math.round(r.top + r.height / 2) + 'px');
    }
    cabecera.classList.toggle('abierta', abrir);
    document.documentElement.classList.toggle('menu-abierto', abrir && window.matchMedia('(max-width: 759px)').matches);
    botonMenu.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    botonMenu.setAttribute('aria-label', abrir ? 'Cerrar el menú' : 'Abrir el menú');
  }
  /* Al bajar, la cabecera se compacta */
  if (cabecera) {
    var plegar = function () { cabecera.classList.toggle('cabecera--plegada', window.scrollY > 40); };
    window.addEventListener('scroll', plegar, { passive: true });
    plegar();
  }
  if (botonMenu) {
    botonMenu.addEventListener('click', function () { menu(!cabecera.classList.contains('abierta')); });
    window.addEventListener('resize', function () { if (!window.matchMedia('(max-width: 759px)').matches) document.documentElement.classList.remove('menu-abierto'); });
    cabecera.querySelector('.cabecera__nav').addEventListener('click', function (e) {
      if (e.target.closest('a')) menu(false);
    });
    document.addEventListener('click', function (e) {
      if (cabecera.classList.contains('abierta') && !cabecera.contains(e.target)) menu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && cabecera.classList.contains('abierta')) { menu(false); botonMenu.focus(); }
    });
  }
})();
