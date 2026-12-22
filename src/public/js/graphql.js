/* =============================================================================
   Cafeteria Origen - cliente GraphQL
   Es el UNICO archivo del front que hace fetch. Las pantallas definen sus
   operaciones como constantes con nombre y mandan los valores del usuario
   siempre en `variables`, nunca concatenados en el texto de la consulta.
   ============================================================================= */
(function (global) {
  'use strict';

  var ENDPOINT = '/graphql';
  // Unica ruta REST que queda: subir archivos por GraphQL agrega riesgos.
  var RUTA_IMAGENES = '/api/admin/imagenes';
  var RUTA_CSRF = '/api/csrf-token';

  /** Error con un mensaje apto para mostrar (con textContent) y su codigo. */
  function ErrorGraphQL(mensaje, codigo) {
    this.name = 'ErrorGraphQL';
    this.message = mensaje;
    this.codigo = codigo;
  }
  ErrorGraphQL.prototype = Object.create(Error.prototype);
  ErrorGraphQL.prototype.constructor = ErrorGraphQL;

  var MENSAJE_RED = 'No pudimos conectar con el servidor.';
  var MENSAJE_GENERICO = 'Ocurrio un error inesperado. Proba de nuevo en un rato.';

  /** Saca el nombre de `query Nombre` o `mutation Nombre`. */
  function nombreDeOperacion(operacion) {
    var m = String(operacion || '').match(/^\s*(?:query|mutation)\s+([A-Za-z_][A-Za-z0-9_]*)/);
    return m ? m[1] : null;
  }

  function leerJson(res) {
    return res.json().catch(function () {
      throw new ErrorGraphQL(MENSAJE_GENERICO, 'INTERNAL_SERVER_ERROR');
    });
  }

  /**
   * Ejecuta una operacion con nombre y devuelve `data`.
   * Si la respuesta trae `errors` (aunque el HTTP sea 200) rechaza con el
   * primero, como ErrorGraphQL.
   */
  function consultar(operacion, variables) {
    var nombre = nombreDeOperacion(operacion);
    if (!nombre) {
      return Promise.reject(new ErrorGraphQL('La operacion tiene que tener nombre.', 'OPERACION_SIN_NOMBRE'));
    }

    var pedido;
    try {
      pedido = fetch(ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: operacion, variables: variables || {}, operationName: nombre }),
      });
    } catch (e) {
      return Promise.reject(new ErrorGraphQL(MENSAJE_RED, 'RED'));
    }

    return pedido
      .then(null, function () {
        throw new ErrorGraphQL(MENSAJE_RED, 'RED');
      })
      .then(leerJson)
      .then(function (cuerpo) {
        if (!cuerpo || typeof cuerpo !== 'object') {
          throw new ErrorGraphQL(MENSAJE_GENERICO, 'INTERNAL_SERVER_ERROR');
        }
        if (cuerpo.errors && cuerpo.errors.length > 0) {
          var primero = cuerpo.errors[0] || {};
          var codigo = (primero.extensions && primero.extensions.code) || 'INTERNAL_SERVER_ERROR';
          throw new ErrorGraphQL(String(primero.message || MENSAJE_GENERICO), String(codigo));
        }
        return cuerpo.data;
      });
  }

  /** Token anti-CSRF de la ruta REST de imagenes (falla 8 del TP4). */
  var tokenCsrf = null;
  function obtenerTokenCsrf() {
    if (!tokenCsrf) {
      tokenCsrf = fetch(RUTA_CSRF, { credentials: 'same-origin' })
        .then(leerJson)
        .then(function (cuerpo) { return cuerpo.token; })
        .then(null, function (err) {
          tokenCsrf = null;
          throw err instanceof ErrorGraphQL ? err : new ErrorGraphQL(MENSAJE_RED, 'RED');
        });
    }
    return tokenCsrf;
  }

  /** Sube una imagen del panel (base64). Devuelve la URL publica. */
  function subirImagen(nombre, contenidoBase64) {
    return obtenerTokenCsrf()
      .then(function (token) {
        return fetch(RUTA_IMAGENES, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
          body: JSON.stringify({ nombre: nombre, contenidoBase64: contenidoBase64 }),
        }).then(null, function () {
          throw new ErrorGraphQL(MENSAJE_RED, 'RED');
        });
      })
      .then(function (res) {
        return leerJson(res).then(function (cuerpo) {
          if (!res.ok) throw new ErrorGraphQL(String((cuerpo && cuerpo.error) || MENSAJE_GENERICO), 'HTTP_' + res.status);
          return cuerpo.url;
        });
      });
  }

  global.OrigenGraphQL = {
    consultar: consultar,
    subirImagen: subirImagen,
    ErrorGraphQL: ErrorGraphQL,
  };
})(window);
