/* =============================================================================
   Cafeteria Origen - logica del sitio publico (GraphQL)
   Todo lo que viene del servidor se pinta con textContent / createElement,
   nunca armando HTML con strings (asi un <script> en una resena o en el
   buscador se muestra como texto y no se ejecuta).
   Las operaciones son constantes con nombre; los valores van en variables.
   ============================================================================= */
(function () {
  'use strict';

  var gql = window.OrigenGraphQL;
  var CARRITO_KEY = 'origen.carrito';

  /* ----------------------------------------------------------- operaciones */
  // El menu pide solo lo que muestra (sin gramosCafe).
  var MENU = `
    query Menu($filtro: FiltroProductos) {
      productos(filtro: $filtro) {
        id
        nombre
        tipo
        variedad { nombre descripcion }
        tamanio
        precio
      }
    }
  `;

  var CREAR_PEDIDO = `
    mutation CrearPedido($input: NuevoPedidoInput!) {
      crearPedido(input: $input) {
        id
        estado
        total
        mesa { numero }
      }
    }
  `;

  var RESENAS = `
    query Resenas {
      resenas { id autor texto puntaje }
    }
  `;

  var CREAR_RESENA = `
    mutation CrearResena($texto: String!, $puntaje: Int!) {
      crearResena(texto: $texto, puntaje: $puntaje) { id }
    }
  `;

  var YO = `
    query Yo {
      yo { id usuario rol }
    }
  `;

  var LOGIN = `
    mutation Login($usuario: String!, $contrasena: String!) {
      login(usuario: $usuario, contrasena: $contrasena) { id usuario rol }
    }
  `;

  var LOGOUT = `
    mutation Logout {
      logout
    }
  `;

  var TIPOS = { EXPRESO: 'Espresso', FILTRADO: 'Filtrado', PASTELERIA: 'Pasteleria' };

  var estado = {
    tipo: '',
    origen: '',
    texto: '',
    productos: {},
    carrito: cargarCarrito(),
    usuario: null,
  };

  /* ---------------------------------------------------------------- utils */
  function $(sel) { return document.querySelector(sel); }

  function money(valor) {
    var n = Number(valor || 0);
    return n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  }

  // Crea un elemento con clase y texto (el texto nunca se interpreta como HTML)
  function crear(tag, clase, texto) {
    var el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    return el;
  }

  function vaciar(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function mensajeVacio(el, texto) {
    vaciar(el);
    el.appendChild(crear('p', 'empty', texto));
  }

  function feedback(el, texto, tipo) {
    el.className = 'form-feedback' + (tipo ? ' is-' + tipo : '');
    el.textContent = texto;
  }

  function guardarCarrito() {
    try {
      localStorage.setItem(CARRITO_KEY, JSON.stringify(estado.carrito));
    } catch (e) { /* almacenamiento no disponible */ }
  }

  function cargarCarrito() {
    try {
      var guardado = JSON.parse(localStorage.getItem(CARRITO_KEY));
      return Array.isArray(guardado) ? guardado : [];
    } catch (e) {
      return [];
    }
  }

  /* ------------------------------------------------------------- catalogo */
  function filtroActual() {
    var filtro = {};
    if (estado.tipo) filtro.tipo = estado.tipo;
    if (estado.origen) filtro.origen = estado.origen;
    if (estado.texto) filtro.texto = estado.texto;
    return filtro;
  }

  function cargarProductos() {
    return gql.consultar(MENU, { filtro: filtroActual() }).then(function (data) {
      renderProductos(data.productos);
      renderResultado(data.productos.length);
    }, function (err) {
      mensajeVacio($('#productos-grid'), 'No se pudo cargar el menu: ' + err.message);
    });
  }

  function renderProductos(productos) {
    var grid = $('#productos-grid');

    if (!productos || productos.length === 0) {
      mensajeVacio(grid, 'No encontramos productos con esos filtros.');
      return;
    }

    vaciar(grid);
    productos.forEach(function (p) {
      estado.productos[p.id] = p;

      var card = crear('article', 'product-card');

      var top = crear('div', 'product-top');
      top.appendChild(crear('h3', 'product-name', p.nombre));
      top.appendChild(crear('span', 'product-price', money(p.precio)));
      card.appendChild(top);

      var tags = crear('div', 'product-tags');
      tags.appendChild(crear('span', 'tag', TIPOS[p.tipo] || p.tipo));
      if (p.variedad) tags.appendChild(crear('span', 'tag tag-origen', p.variedad.nombre));
      if (p.tamanio) tags.appendChild(crear('span', 'tag', p.tamanio));
      card.appendChild(tags);

      if (p.variedad) card.appendChild(crear('p', 'product-desc', p.variedad.descripcion));

      var boton = crear('button', 'btn btn-ghost btn-agregar', 'Agregar');
      boton.type = 'button';
      boton.setAttribute('data-id', String(p.id));
      card.appendChild(boton);

      grid.appendChild(card);
    });
  }

  function renderResultado(total) {
    var el = $('#resultado-busqueda');
    vaciar(el);

    if (estado.texto) {
      el.appendChild(document.createTextNode('Resultados para '));
      el.appendChild(crear('strong', '', estado.texto));
      el.appendChild(document.createTextNode(' - ' + total + ' producto(s)'));
    } else {
      el.textContent = total + ' producto(s) en el menu';
    }
  }

  /* --------------------------------------------------------------- carrito */
  function agregarAlCarrito(productoId) {
    var producto = estado.productos[productoId];
    var existente = null;
    for (var i = 0; i < estado.carrito.length; i++) {
      if (String(estado.carrito[i].id) === String(productoId)) existente = estado.carrito[i];
    }
    if (existente) {
      existente.cantidad = Math.min(20, existente.cantidad + 1);
    } else {
      estado.carrito.push({
        id: String(productoId),
        nombre: producto ? producto.nombre : 'Producto',
        precio: producto ? producto.precio : 0,
        cantidad: 1,
      });
    }
    guardarCarrito();
    renderCarrito();
  }

  function cambiarCantidad(indice, delta) {
    var item = estado.carrito[indice];
    if (!item) return;
    item.cantidad = Math.min(20, item.cantidad + delta);
    if (item.cantidad <= 0) estado.carrito.splice(indice, 1);
    guardarCarrito();
    renderCarrito();
  }

  function quitarDelCarrito(indice) {
    estado.carrito.splice(indice, 1);
    guardarCarrito();
    renderCarrito();
  }

  function botonCarrito(texto, accion, indice, clase, etiqueta) {
    var b = crear('button', clase || '', texto);
    b.type = 'button';
    b.setAttribute('data-acc', accion);
    b.setAttribute('data-i', String(indice));
    if (etiqueta) b.setAttribute('aria-label', etiqueta);
    return b;
  }

  function renderCarrito() {
    var cont = $('#carrito');
    var lista = $('#resumen-carrito');
    var total = 0;

    vaciar(lista);

    if (estado.carrito.length === 0) {
      mensajeVacio(cont, 'El carrito esta vacio.');
      $('#resumen-total').textContent = money(0);
      return;
    }

    vaciar(cont);
    estado.carrito.forEach(function (item, i) {
      var subtotal = item.precio * item.cantidad;
      total += subtotal;

      var fila = crear('div', 'cart-item');

      var info = crear('div');
      info.appendChild(crear('div', 'cart-item-name', item.nombre));
      info.appendChild(crear('div', 'cart-item-meta', money(item.precio) + ' c/u'));
      fila.appendChild(info);

      var qty = crear('div', 'qty-control');
      qty.appendChild(botonCarrito('-', 'menos', i, '', 'Quitar uno'));
      qty.appendChild(crear('span', 'cart-item-qty', item.cantidad));
      qty.appendChild(botonCarrito('+', 'mas', i, '', 'Agregar uno'));
      fila.appendChild(qty);

      var precio = crear('div');
      precio.appendChild(crear('div', 'cart-item-price', money(subtotal)));
      precio.appendChild(botonCarrito('Quitar', 'quitar', i, 'link-danger'));
      fila.appendChild(precio);

      cont.appendChild(fila);

      var li = crear('li');
      li.appendChild(crear('span', '', item.nombre + ' x ' + item.cantidad));
      li.appendChild(crear('span', '', money(subtotal)));
      lista.appendChild(li);
    });

    $('#resumen-total').textContent = money(total);
  }

  /* ---------------------------------------------------------------- pedidos */
  function leerMesa() {
    var valor = $('#pedido-mesa').value.trim();
    if (valor === '') return null;
    var numero = Number(valor);
    return Number.isInteger(numero) ? numero : NaN;
  }

  function enviarPedido(evento) {
    evento.preventDefault();
    var caja = $('#pedido-feedback');

    if (estado.carrito.length === 0) {
      feedback(caja, 'Agrega al menos un producto al carrito.', 'error');
      return;
    }
    var mesaId = leerMesa();
    if (Number.isNaN(mesaId)) {
      feedback(caja, 'La mesa tiene que ser un numero.', 'error');
      return;
    }

    feedback(caja, 'Enviando...', '');
    var input = {
      mesaId: mesaId,
      items: estado.carrito.map(function (item) {
        return { productoId: String(item.id), cantidad: item.cantidad };
      }),
    };

    gql.consultar(CREAR_PEDIDO, { input: input }).then(function (data) {
      var pedido = data.crearPedido;
      var destino = pedido.mesa ? 'Te lo llevamos a la mesa ' + pedido.mesa.numero + '.' : 'Retiralo en la barra.';
      feedback(caja, 'Pedido #' + pedido.id + ' recibido. Total ' + money(pedido.total) + '. ' + destino, 'ok');
      estado.carrito = [];
      guardarCarrito();
      renderCarrito();
      $('#form-pedido').reset();
    }, function (err) {
      // El carrito no se toca: el cliente corrige y vuelve a enviar.
      feedback(caja, 'No pudimos enviar el pedido: ' + err.message, 'error');
    });
  }

  /* --------------------------------------------------------------- resenas */
  function cargarResenas() {
    return gql.consultar(RESENAS).then(function (data) {
      var cont = $('#lista-resenas');
      if (!data.resenas || data.resenas.length === 0) {
        mensajeVacio(cont, 'Todavia no hay resenas. Se el primero!');
        return;
      }

      vaciar(cont);
      data.resenas.forEach(function (r) {
        var cantidad = Math.max(0, Math.min(5, Number(r.puntaje) || 0));
        var estrellas = new Array(cantidad + 1).join('★');

        var review = crear('article', 'review');
        var head = crear('div', 'review-head');
        head.appendChild(crear('span', 'review-author', r.autor));
        head.appendChild(crear('span', 'review-stars', estrellas));
        review.appendChild(head);
        review.appendChild(crear('p', 'review-text', r.texto));

        cont.appendChild(review);
      });
    }, function (err) {
      mensajeVacio($('#lista-resenas'), 'No se pudieron cargar las resenas: ' + err.message);
    });
  }

  function enviarResena(evento) {
    evento.preventDefault();
    var caja = $('#resena-feedback');
    feedback(caja, 'Publicando...', '');

    gql.consultar(CREAR_RESENA, {
      texto: $('#resena-texto').value,
      puntaje: Number($('#resena-calificacion').value),
    }).then(function () {
      feedback(caja, 'Gracias por tu resena!', 'ok');
      $('#form-resena').reset();
      cargarResenas();
    }, function (err) {
      if (err.codigo === 'UNAUTHENTICATED') mostrarSesion(null);
      feedback(caja, 'No se pudo publicar: ' + err.message, 'error');
    });
  }

  /* ---------------------------------------------------------------- sesion */
  function mostrarSesion(usuario) {
    estado.usuario = usuario;
    $('#resena-login').hidden = !!usuario;
    $('#form-resena').hidden = !usuario;
    var quien = $('#resena-usuario');
    vaciar(quien);
    if (usuario) {
      quien.appendChild(document.createTextNode('Publicando como '));
      quien.appendChild(crear('strong', '', usuario.usuario));
    }
  }

  function iniciarSesion(evento) {
    evento.preventDefault();
    var caja = $('#login-feedback');
    feedback(caja, 'Ingresando...', '');

    gql.consultar(LOGIN, {
      usuario: $('#login-usuario').value,
      contrasena: $('#login-contrasena').value,
    }).then(function (data) {
      feedback(caja, '', '');
      $('#form-login').reset();
      mostrarSesion(data.login);
    }, function (err) {
      feedback(caja, err.message, 'error');
    });
  }

  function cerrarSesion() {
    gql.consultar(LOGOUT).then(function () { mostrarSesion(null); }, function () { mostrarSesion(null); });
  }

  /* ------------------------------------------------------------- listeners */
  function init() {
    // Filtros
    document.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        document.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        estado.tipo = chip.getAttribute('data-tipo');
        cargarProductos();
      });
    });

    $('#filtro-variedad').addEventListener('change', function (e) {
      estado.origen = e.target.value;
      cargarProductos();
    });

    var temporizador = null;
    $('#filtro-busqueda').addEventListener('input', function (e) {
      estado.texto = e.target.value.trim();
      clearTimeout(temporizador);
      temporizador = setTimeout(cargarProductos, 250);
    });

    // Carrito (delegacion de eventos)
    $('#productos-grid').addEventListener('click', function (e) {
      var btn = e.target.closest('.btn-agregar');
      if (!btn) return;
      agregarAlCarrito(btn.getAttribute('data-id'));
    });

    $('#carrito').addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var i = Number(btn.getAttribute('data-i'));
      var accion = btn.getAttribute('data-acc');
      if (accion === 'mas') cambiarCantidad(i, 1);
      else if (accion === 'menos') cambiarCantidad(i, -1);
      else if (accion === 'quitar') quitarDelCarrito(i);
    });

    $('#form-pedido').addEventListener('submit', enviarPedido);
    $('#form-resena').addEventListener('submit', enviarResena);
    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);

    // Carga inicial
    cargarProductos();
    cargarResenas();
    renderCarrito();
    gql.consultar(YO).then(function (data) { mostrarSesion(data.yo); }, function () { mostrarSesion(null); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
