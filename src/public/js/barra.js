/* =============================================================================
   Cafeteria Origen - cola de la barra (GraphQL)
   Muestra los pedidos PENDIENTE y EN_PREPARACION con sus items y su mesa en
   UNA sola consulta (dos alias del mismo campo), con botones para avanzar el
   estado y refresco cada 10 segundos.
   Todo se pinta con textContent / createElement.
   ============================================================================= */
(function () {
  'use strict';

  var gql = window.OrigenGraphQL;
  var REFRESCO_MS = 10000;
  var ROLES_PERSONAL = ['ADMIN', 'BARISTA', 'MOZO'];
  // cambiarEstadoPedido es solo BARISTA y ADMIN: el mozo ve la cola sin botones.
  var ROLES_QUE_CAMBIAN = ['ADMIN', 'BARISTA'];

  /* ----------------------------------------------------------- operaciones */
  var COLA = `
    query ColaDeLaBarra {
      pendientes: pedidos(estado: PENDIENTE) { ...PedidoDeLaBarra }
      enPreparacion: pedidos(estado: EN_PREPARACION) { ...PedidoDeLaBarra }
    }

    fragment PedidoDeLaBarra on Pedido {
      id
      estado
      creadoEn
      mesa { numero }
      items {
        cantidad
        producto { nombre }
      }
    }
  `;

  var AVANZAR = `
    mutation AvanzarPedido($id: ID!, $estado: EstadoPedido!) {
      cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
    }
  `;

  var YO = `
    query YoDeLaBarra {
      yo { id usuario rol }
    }
  `;

  var LOGIN = `
    mutation LoginDeLaBarra($usuario: String!, $contrasena: String!) {
      login(usuario: $usuario, contrasena: $contrasena) { id usuario rol }
    }
  `;

  var LOGOUT = `
    mutation LogoutDeLaBarra {
      logout
    }
  `;

  // Botones de cada estado (la regla real esta en el servidor)
  var ACCIONES = {
    PENDIENTE: [
      { estado: 'EN_PREPARACION', texto: 'Empezar', clase: 'btn btn-primary' },
      { estado: 'CANCELADO', texto: 'Cancelar', clase: 'btn btn-ghost' },
    ],
    EN_PREPARACION: [
      { estado: 'LISTO', texto: 'Listo', clase: 'btn btn-primary' },
    ],
  };

  var usuario = null;
  var temporizador = null;
  var cargando = false;

  function $(sel) { return document.querySelector(sel); }

  function crear(tag, clase, texto) {
    var el = document.createElement(tag);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    return el;
  }

  function vaciar(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function feedback(el, mensaje, tipo) {
    el.className = 'form-feedback' + (tipo ? ' is-' + tipo : '');
    el.textContent = mensaje;
  }

  function hora(fechaIso) {
    var fecha = new Date(fechaIso);
    if (isNaN(fecha.getTime())) return '';
    return fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  }

  /* ------------------------------------------------------------------ cola */
  function tarjetaPedido(p) {
    var card = crear('article', 'barra-pedido');
    card.setAttribute('data-pedido', String(p.id));

    var cabeza = crear('div', 'barra-pedido-cabeza');
    cabeza.appendChild(crear('strong', '', 'Pedido #' + p.id));
    cabeza.appendChild(crear('span', 'barra-mesa', p.mesa ? 'Mesa ' + p.mesa.numero : 'Retira en la barra'));
    cabeza.appendChild(crear('span', 'muted small', hora(p.creadoEn)));
    card.appendChild(cabeza);

    var lista = crear('ul', 'barra-items');
    (p.items || []).forEach(function (item) {
      lista.appendChild(crear('li', '', item.cantidad + ' x ' + item.producto.nombre));
    });
    card.appendChild(lista);

    if (usuario && ROLES_QUE_CAMBIAN.indexOf(usuario.rol) >= 0) {
      var acciones = crear('div', 'barra-acciones');
      (ACCIONES[p.estado] || []).forEach(function (a) {
        var boton = crear('button', a.clase, a.texto);
        boton.type = 'button';
        boton.setAttribute('data-id', String(p.id));
        boton.setAttribute('data-estado', a.estado);
        acciones.appendChild(boton);
      });
      card.appendChild(acciones);
    }
    return card;
  }

  function renderLista(contenedor, contador, pedidos, vacio) {
    vaciar(contenedor);
    contador.textContent = String(pedidos.length);
    if (pedidos.length === 0) {
      contenedor.appendChild(crear('p', 'empty', vacio));
      return;
    }
    pedidos.forEach(function (p) { contenedor.appendChild(tarjetaPedido(p)); });
  }

  function cargarCola() {
    if (cargando || !usuario) return Promise.resolve();
    cargando = true;
    return gql.consultar(COLA).then(function (data) {
      renderLista($('#lista-pendientes'), $('#cantidad-pendientes'), data.pendientes, 'No hay pedidos pendientes.');
      renderLista($('#lista-preparacion'), $('#cantidad-preparacion'), data.enPreparacion, 'Nada en preparacion.');
      $('#cola-actualizada').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-AR');
    }, function (err) {
      // Se conserva lo ultimo que se mostro y se avisa del error.
      if (err.codigo === 'UNAUTHENTICATED' || err.codigo === 'FORBIDDEN') mostrarLogin(err.message);
      else feedback($('#cola-feedback'), 'No se pudo actualizar la cola: ' + err.message, 'error');
    }).then(function () {
      cargando = false;
    });
  }

  function avanzar(evento) {
    var boton = evento.target.closest('button[data-estado]');
    if (!boton) return;
    boton.disabled = true;
    gql.consultar(AVANZAR, { id: boton.getAttribute('data-id'), estado: boton.getAttribute('data-estado') }).then(function (data) {
      var p = data.cambiarEstadoPedido;
      feedback($('#cola-feedback'), 'Pedido #' + p.id + ' actualizado.', 'ok');
      return cargarCola();
    }, function (err) {
      boton.disabled = false;
      feedback($('#cola-feedback'), 'No se pudo actualizar el pedido: ' + err.message, 'error');
    });
  }

  /* ---------------------------------------------------------------- sesion */
  function detenerRefresco() {
    if (temporizador) clearInterval(temporizador);
    temporizador = null;
  }

  function mostrarLogin(mensaje) {
    usuario = null;
    detenerRefresco();
    $('#vista-cola').hidden = true;
    $('#vista-login').hidden = false;
    vaciar($('#barra-usuario'));
    vaciar($('#lista-pendientes'));
    vaciar($('#lista-preparacion'));
    if (mensaje) feedback($('#login-feedback'), mensaje, 'error');
  }

  function entrar(datos) {
    if (!datos || ROLES_PERSONAL.indexOf(datos.rol) < 0) {
      mostrarLogin(datos ? 'Tu usuario no tiene acceso a la cola de la barra.' : '');
      return;
    }
    usuario = datos;
    $('#vista-login').hidden = true;
    $('#vista-cola').hidden = false;

    var caja = $('#barra-usuario');
    vaciar(caja);
    caja.appendChild(document.createTextNode('Sesion de '));
    caja.appendChild(crear('strong', '', usuario.usuario));
    caja.appendChild(document.createTextNode(' · rol: '));
    caja.appendChild(crear('strong', '', usuario.rol));

    cargarCola();
    detenerRefresco();
    temporizador = setInterval(cargarCola, REFRESCO_MS);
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
      entrar(data.login);
    }, function (err) {
      feedback(caja, err.message, 'error');
    });
  }

  function cerrarSesion() {
    gql.consultar(LOGOUT).then(function () { mostrarLogin(''); }, function () { mostrarLogin(''); });
  }

  function init() {
    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);
    $('#btn-actualizar').addEventListener('click', cargarCola);
    $('#lista-pendientes').addEventListener('click', avanzar);
    $('#lista-preparacion').addEventListener('click', avanzar);

    gql.consultar(YO).then(function (data) { entrar(data.yo); }, function () { mostrarLogin(''); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
