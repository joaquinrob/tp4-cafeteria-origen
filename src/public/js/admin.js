/* =============================================================================
   Cafeteria Origen - logica del panel de administracion (GraphQL)
   Los datos del servidor se agregan al DOM con textContent / createElement.
   Las operaciones son constantes con nombre; los valores van en variables.
   El panel esconde lo que el rol no puede usar, pero quien decide es el
   resolver de cada operacion.
   ============================================================================= */
(function () {
  'use strict';

  var gql = window.OrigenGraphQL;
  var usuario = null;

  /* ----------------------------------------------------------- operaciones */
  var YO = `
    query YoDelPanel {
      yo { id usuario rol }
    }
  `;

  var LOGIN = `
    mutation LoginDelPanel($usuario: String!, $contrasena: String!) {
      login(usuario: $usuario, contrasena: $contrasena) { id usuario rol }
    }
  `;

  var LOGOUT = `
    mutation LogoutDelPanel {
      logout
    }
  `;

  // La lista no pide los items: solo lo que muestra la tabla.
  var PEDIDOS = `
    query PedidosDelPanel {
      pedidos {
        id
        estado
        total
        creadoEn
        mesa { numero }
      }
    }
  `;

  var CAMBIAR_ESTADO = `
    mutation CambiarEstadoDesdeElPanel($id: ID!, $estado: EstadoPedido!) {
      cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
    }
  `;

  var CATALOGO = `
    query CatalogoDelPanel {
      productos {
        id
        nombre
        tipo
        variedad { nombre }
        tamanio
        gramosCafe
        precio
      }
    }
  `;

  var REPORTE = `
    query ReportePorOrigen($desde: String, $hasta: String) {
      reportePorOrigen(desde: $desde, hasta: $hasta) {
        origen
        unidades
        facturado
      }
    }
  `;

  var USUARIOS = `
    query UsuariosDelPanel {
      usuarios { id usuario rol }
    }
  `;

  var CAMBIAR_ROL = `
    mutation CambiarRol($usuarioId: ID!, $rol: Rol!) {
      cambiarRol(usuarioId: $usuarioId, rol: $rol) { id rol }
    }
  `;

  var PROBAR_CONEXION = `
    mutation ProbarConexion($host: String!) {
      probarConexion(host: $host)
    }
  `;

  var ROLES_PERSONAL = ['ADMIN', 'BARISTA', 'MOZO'];
  var ROLES = ['CLIENTE', 'MOZO', 'BARISTA', 'ADMIN'];
  var NOMBRE_ESTADO = {
    PENDIENTE: 'Pendiente',
    EN_PREPARACION: 'En preparacion',
    LISTO: 'Listo',
    ENTREGADO: 'Entregado',
    CANCELADO: 'Cancelado',
  };
  // Solo para armar el selector: la regla real esta en el servidor.
  var SIGUIENTES = {
    PENDIENTE: ['EN_PREPARACION', 'CANCELADO'],
    EN_PREPARACION: ['LISTO'],
    LISTO: ['ENTREGADO'],
    ENTREGADO: [],
    CANCELADO: [],
  };
  var TIPOS = { EXPRESO: 'Espresso', FILTRADO: 'Filtrado', PASTELERIA: 'Pasteleria' };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function money(valor) {
    return Number(valor || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
  }

  function esAdmin() { return !!usuario && usuario.rol === 'ADMIN'; }

  /* ------------------------------------------------------------- helpers DOM */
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

  // Arma una tabla: encabezados + filas (cada fila es un array de celdas,
  // una celda puede ser texto o un elemento ya creado)
  function llenarTabla(tabla, encabezados, filas) {
    vaciar(tabla);
    var thead = crear('thead');
    var trHead = crear('tr');
    encabezados.forEach(function (h) {
      trHead.appendChild(crear('th', h.clase || '', h.texto));
    });
    thead.appendChild(trHead);
    tabla.appendChild(thead);

    var tbody = crear('tbody');
    filas.forEach(function (fila) {
      var tr = crear('tr');
      fila.forEach(function (celda, i) {
        var td = crear('td', encabezados[i] && encabezados[i].clase ? encabezados[i].clase : '');
        if (celda instanceof Node) td.appendChild(celda);
        else td.textContent = celda == null ? '' : String(celda);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tabla.appendChild(tbody);
  }

  function crearSelect(clase, atributo, id, opciones, seleccionada, etiquetas) {
    var select = crear('select', clase);
    select.setAttribute(atributo, String(id));
    opciones.forEach(function (op) {
      var option = crear('option', '', etiquetas ? etiquetas[op] || op : op);
      option.value = op;
      if (op === seleccionada) option.selected = true;
      select.appendChild(option);
    });
    return select;
  }

  function renderKpis(contenedor, kpis) {
    vaciar(contenedor);
    kpis.forEach(function (k) {
      var div = crear('div', 'kpi');
      div.appendChild(crear('div', 'kpi-label', k.label));
      div.appendChild(crear('div', 'kpi-value', k.value));
      contenedor.appendChild(div);
    });
  }

  function feedback(el, mensaje, ok) {
    el.className = 'form-feedback ' + (ok ? 'is-ok' : 'is-error');
    el.textContent = mensaje;
  }

  /* ------------------------------------------------------------------ login */
  function iniciarSesion(evento) {
    evento.preventDefault();
    var caja = $('#login-feedback');
    caja.className = 'form-feedback';
    caja.textContent = 'Ingresando...';

    gql.consultar(LOGIN, {
      usuario: $('#login-usuario').value,
      contrasena: $('#login-password').value,
    }).then(function (data) {
      $('#form-login').reset();
      entrar(data.login);
    }, function (err) {
      feedback(caja, 'No pudimos iniciar sesion: ' + err.message, false);
    });
  }

  function cerrarSesion() {
    gql.consultar(LOGOUT).then(salir, salir);
  }

  function salir() {
    usuario = null;
    $('#vista-login').hidden = false;
    $('#vista-panel').hidden = true;
    vaciar($('#admin-user'));
  }

  function entrar(datos) {
    if (!datos || ROLES_PERSONAL.indexOf(datos.rol) < 0) {
      feedback($('#login-feedback'), 'Tu usuario no tiene acceso al panel.', false);
      return;
    }
    usuario = datos;
    $('#vista-login').hidden = true;
    $('#vista-panel').hidden = false;

    var caja = $('#admin-user');
    vaciar(caja);
    caja.appendChild(document.createTextNode('Sesion de '));
    caja.appendChild(crear('strong', '', usuario.usuario));
    caja.appendChild(document.createTextNode(' · rol: '));
    caja.appendChild(crear('strong', '', usuario.rol));

    $$('[data-solo-admin]').forEach(function (el) { el.hidden = !esAdmin(); });
    $('#panel-bienvenida').textContent = 'Hola, ' + usuario.usuario;
    cargarTodo();
  }

  function cargarTodo() {
    cargarPedidos();
    cargarProductos();
    if (esAdmin()) {
      cargarReporte();
      cargarUsuarios();
    }
  }

  /* --------------------------------------------------------------- pedidos */
  function selectorDeEstado(p) {
    var opciones = [p.estado].concat(SIGUIENTES[p.estado] || []);
    var select = crearSelect('sel-estado', 'data-pedido', p.id, opciones, p.estado, NOMBRE_ESTADO);
    if (opciones.length === 1) select.disabled = true;
    return select;
  }

  function tablaPedidos(tabla, filas, conAcciones) {
    if (!filas || filas.length === 0) {
      mensajeVacio(tabla, 'No hay pedidos.');
      return;
    }

    var encabezados = [
      { texto: '#' }, { texto: 'Mesa' }, { texto: 'Estado' },
      { texto: 'Total', clase: 'num' }, { texto: 'Fecha' },
    ];
    if (conAcciones) encabezados.push({ texto: 'Cambiar a' });

    var datos = filas.map(function (p) {
      var fila = [
        p.id,
        p.mesa ? p.mesa.numero : 'Barra',
        crear('span', 'badge badge-' + p.estado.toLowerCase(), NOMBRE_ESTADO[p.estado] || p.estado),
        money(p.total),
        new Date(p.creadoEn).toLocaleString('es-AR'),
      ];
      if (conAcciones) fila.push(selectorDeEstado(p));
      return fila;
    });

    llenarTabla(tabla, encabezados, datos);
  }

  function cargarPedidos() {
    gql.consultar(PEDIDOS).then(function (data) {
      // Del mas nuevo al mas viejo en el panel
      var pedidos = data.pedidos.slice().reverse();
      tablaPedidos($('#tabla-pedidos'), pedidos, true);
      tablaPedidos($('#tabla-ultimos'), pedidos.slice(0, 5), false);
      renderResumen(pedidos);
    }, function (err) {
      mensajeVacio($('#tabla-pedidos'), 'No se pudieron cargar los pedidos: ' + err.message);
      mensajeVacio($('#tabla-ultimos'), 'No se pudieron cargar los pedidos: ' + err.message);
    });
  }

  function renderResumen(pedidos) {
    var activos = pedidos.filter(function (p) { return p.estado !== 'CANCELADO'; });
    var facturado = activos.reduce(function (acc, p) { return acc + Number(p.total || 0); }, 0);
    var enCola = pedidos.filter(function (p) {
      return p.estado === 'PENDIENTE' || p.estado === 'EN_PREPARACION';
    }).length;
    renderKpis($('#kpis'), [
      { label: 'Pedidos registrados', value: pedidos.length },
      { label: 'En la cola de la barra', value: enCola },
      { label: 'Facturado (sin cancelados)', value: money(facturado) },
    ]);
  }

  function cambiarEstado(evento) {
    var select = evento.target.closest('.sel-estado');
    if (!select) return;
    var caja = $('#pedidos-feedback');
    gql.consultar(CAMBIAR_ESTADO, { id: select.getAttribute('data-pedido'), estado: select.value }).then(function (data) {
      feedback(caja, 'Pedido #' + data.cambiarEstadoPedido.id + ' actualizado.', true);
      cargarPedidos();
    }, function (err) {
      feedback(caja, 'No se pudo cambiar el estado: ' + err.message, false);
      cargarPedidos();
    });
  }

  /* ------------------------------------------------------------- productos */
  function cargarProductos() {
    gql.consultar(CATALOGO).then(function (data) {
      var datos = data.productos.map(function (p) {
        return [
          p.id,
          p.nombre,
          TIPOS[p.tipo] || p.tipo,
          p.variedad ? p.variedad.nombre : '-',
          p.tamanio || '-',
          p.gramosCafe == null ? '-' : p.gramosCafe + ' g',
          money(p.precio),
        ];
      });
      llenarTabla($('#tabla-productos'), [
        { texto: '#' }, { texto: 'Nombre' }, { texto: 'Tipo' }, { texto: 'Origen' },
        { texto: 'Tamano' }, { texto: 'Cafe', clase: 'num' }, { texto: 'Precio', clase: 'num' },
      ], datos);
    }, function (err) {
      mensajeVacio($('#tabla-productos'), 'No se pudo cargar el catalogo: ' + err.message);
    });
  }

  /* ---------------------------------------------------------------- upload */
  function subirArchivo(evento) {
    evento.preventDefault();
    var caja = $('#upload-feedback');
    var input = $('#archivo-subida');
    if (!input.files || !input.files[0]) {
      feedback(caja, 'Elegi un archivo primero.', false);
      return;
    }

    var archivo = input.files[0];
    if (archivo.size > 2 * 1024 * 1024) {
      feedback(caja, 'El archivo tiene que pesar menos de 2 MB.', false);
      return;
    }

    var lector = new FileReader();
    lector.onload = function () {
      var base64 = String(lector.result).split(',')[1] || '';
      gql.subirImagen(archivo.name, base64).then(function (url) {
        feedback(caja, 'Archivo subido a ' + url, true);
      }, function (err) {
        feedback(caja, 'No se pudo subir: ' + err.message, false);
      });
    };
    lector.readAsDataURL(archivo);
  }

  /* -------------------------------------------------------------- reportes */
  function cargarReporte(evento) {
    if (evento) evento.preventDefault();
    var caja = $('#reporte-feedback');
    var tabla = $('#tabla-ventas');
    var variables = {
      desde: $('#reporte-desde').value || null,
      hasta: $('#reporte-hasta').value || null,
    };

    gql.consultar(REPORTE, variables).then(function (data) {
      var filas = data.reportePorOrigen;
      var unidades = filas.reduce(function (acc, f) { return acc + f.unidades; }, 0);
      var facturado = filas.reduce(function (acc, f) { return acc + f.facturado; }, 0);
      renderKpis($('#kpis-reportes'), [
        { label: 'Unidades vendidas', value: unidades },
        { label: 'Facturado', value: money(facturado) },
        { label: 'Origenes con ventas', value: filas.length },
      ]);
      llenarTabla(tabla, [
        { texto: 'Origen' }, { texto: 'Unidades', clase: 'num' }, { texto: 'Facturado', clase: 'num' },
      ], filas.map(function (f) { return [f.origen, f.unidades, money(f.facturado)]; }));
      if (evento) feedback(caja, 'Consulta realizada.', true);
    }, function (err) {
      vaciar(tabla);
      feedback(caja, 'Error: ' + err.message, false);
    });
  }

  /* -------------------------------------------------------------- usuarios */
  function cargarUsuarios() {
    gql.consultar(USUARIOS).then(function (data) {
      var datos = data.usuarios.map(function (u) {
        var select = crearSelect('sel-rol', 'data-usuario', u.id, ROLES, u.rol);
        if (usuario && String(u.id) === String(usuario.id)) select.disabled = true;
        return [
          u.id,
          u.usuario,
          crear('span', 'badge' + (u.rol === 'ADMIN' ? ' badge-admin' : ''), u.rol),
          select,
        ];
      });
      llenarTabla($('#tabla-usuarios'), [
        { texto: '#' }, { texto: 'Usuario' }, { texto: 'Rol' }, { texto: 'Cambiar rol' },
      ], datos);
    }, function (err) {
      mensajeVacio($('#tabla-usuarios'), 'No se pudieron cargar los usuarios: ' + err.message);
    });
  }

  function cambiarRol(evento) {
    var select = evento.target.closest('.sel-rol');
    if (!select) return;
    var caja = $('#usuarios-feedback');
    gql.consultar(CAMBIAR_ROL, { usuarioId: select.getAttribute('data-usuario'), rol: select.value }).then(function () {
      feedback(caja, 'Rol actualizado.', true);
      cargarUsuarios();
    }, function (err) {
      feedback(caja, 'No se pudo actualizar: ' + err.message, false);
      cargarUsuarios();
    });
  }

  /* ----------------------------------------------------------- herramientas */
  function probarConexion(evento) {
    evento.preventDefault();
    var salida = $('#salida-conexion');
    salida.className = 'form-feedback';
    salida.textContent = 'Probando...';

    gql.consultar(PROBAR_CONEXION, { host: $('#conexion-host').value }).then(function (data) {
      feedback(salida, data.probarConexion ? 'El servidor responde.' : 'El servidor no responde.', data.probarConexion);
    }, function (err) {
      feedback(salida, 'Error: ' + err.message, false);
    });
  }

  /* ------------------------------------------------------------------ tabs */
  function activarTab(evento) {
    var tab = evento.target.closest('.tab');
    if (!tab) return;
    var vista = tab.getAttribute('data-vista');
    $$('.tab').forEach(function (t) { t.classList.remove('is-active'); });
    tab.classList.add('is-active');
    $$('.tab-panel').forEach(function (p) {
      p.classList.toggle('is-active', p.getAttribute('data-panel') === vista);
    });
  }

  /* ------------------------------------------------------------------ init */
  function init() {
    // El parametro ?vista= de la URL solo se acepta si es el nombre de una de
    // las pestanas del panel, y se muestra como texto, no como HTML.
    var VISTAS = ['resumen', 'pedidos', 'productos', 'reportes', 'usuarios', 'herramientas'];
    var params = new URLSearchParams(window.location.search);
    var objetivo = params.get('vista');
    if (objetivo && VISTAS.indexOf(objetivo) >= 0) {
      $('#panel-bienvenida').textContent = 'Panel ' + objetivo;
    }

    $('#form-login').addEventListener('submit', iniciarSesion);
    $('#btn-logout').addEventListener('click', cerrarSesion);
    $('#btn-refrescar').addEventListener('click', cargarTodo);
    $('#tabs').addEventListener('click', activarTab);
    $('#tabla-pedidos').addEventListener('change', cambiarEstado);
    $('#form-upload').addEventListener('submit', subirArchivo);
    $('#form-reporte').addEventListener('submit', cargarReporte);
    $('#tabla-usuarios').addEventListener('change', cambiarRol);
    $('#form-conexion').addEventListener('submit', probarConexion);

    // Ya hay sesion?
    gql.consultar(YO).then(function (data) {
      if (data.yo) entrar(data.yo);
    }, function () { /* sin sesion: se queda en el login */ });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
