# Sesion 4 · Seguridad: fallas 25, 26 y 31

**Fecha:** 20/12/2026 · **Integrante:** Garcia · **Herramienta:** Claude Code

Partes de la sesion del 20/12 sobre introspeccion (25), abuso de alias (26) y mensajes que filtran el esquema (31): spec, tests en rojo, implementacion y reflexion. Tambien esta la correccion del CA-10 de F8, que es el error de la entrada 1 de `USO-DE-IA.md`.

Es un recorte del log de Claude Code pasado a Markdown. El numero entre corchetes es la linea del log original. Las salidas largas estan cortadas, se quitaron los avisos de fin de linea de git, no se incluye el razonamiento interno del agente y donde se saco algo mas dice [recorte].

---

## [620] Usuario

sigamos con el plan

_[recorte: preparacion, spec y tests en rojo de F8]_

## [802] Agente

**Bash** [802] Implementar límite de login y resolvers de sesión

````
cd "~/tp4-cafeteria-origen" && cat > src/services/limite-login.service.ts <<'EOF'
/**
 * Limite de intentos de login (fallas 12 y 26).
 *
 * En el TP4 el limite lo ponia express-rate-limit sobre la ruta, o sea que se
 * contaba por PETICION HTTP. En GraphQL una sola peticion puede traer muchos
 * `login` con alias, asi que el contador se llama desde el resolver: cuenta
 * cada intento de login, no cada peticion.
 *
 * Ventana deslizante de 15 minutos: 5 fallos por IP + usuario y 30 por IP.
 * Los logins correctos no cuentan.
 *
 * El contador vive en memoria del proceso. Con varias instancias del servidor
 * haria falta guardarlo en un almacenamiento compartido (por ejemplo Redis).
 */

export const LIMITE_POR_CUENTA = 5;
export const LIMITE_POR_IP = 30;
export const VENTANA_MS = 15 * 60 * 1000;

const fallosPorCuenta = new Map<string, number[]>();
const fallosPorIp = new Map<string, number[]>();

function claveCuenta(ip: string, usuario: string): string {
  return `${ip}|${usuario.toLowerCase()}`;
}

/** Devuelve los fallos que siguen dentro de la ventana (y limpia los viejos). */
function vigentes(mapa: Map<string, number[]>, clave: string): number[] {
  const desde = Date.now() - VENTANA_MS;
  const fallos = (mapa.get(clave) ?? []).filter((instante) => instante > desde);
  if (fallos.length > 0) mapa.set(clave, fallos);
  else mapa.delete(clave);
  return fallos;
}

export function estaBloqueado(ip: string, usuario: string): boolean {
  return (
    vigentes(fallosPorCuenta, claveCuenta(ip, usuario)).length >= LIMITE_POR_CUENTA ||
    vigentes(fallosPorIp, ip).length >= LIMITE_POR_IP
  );
}

export function registrarFallo(ip: string, usuario: string): void {
  const ahora = Date.now();
  const cuenta = claveCuenta(ip, usuario);
  fallosPorCuenta.set(cuenta, [...vigentes(fallosPorCuenta, cuenta), ahora]);
  fallosPorIp.set(ip, [...vigentes(fallosPorIp, ip), ahora]);
}

/** Borra todos los contadores (tests y `resetear` del entorno de test). */
export function reiniciarLimiteLogin(): void {
  fallosPorCuenta.clear();
  fallosPorIp.clear();
}
EOF
cat > src/graphql/resolvers/usuario.ts <<'EOF'
import { z } from 'zod';

import type { Resolvers } from '../generated/tipos';
import { demasiadosIntentos } from '../errores';
import { GraphQLError } from 'graphql';
import { validar } from '../validacion';
import * as usuarios from '../../services/usuarios.service';
import * as limite from '../../services/limite-login.service';
import type { UsuarioSesion } from '../../tipos';

/**
 * Resolvers de Usuario, yo, login y logout (F8).
 * Duenio: Garcia. Spec: openspec/changes/f8-sesion.
 *
 * Resolvers delgados: validan la entrada (validar + Zod), controlan el limite
 * de intentos y llaman a usuarios.service. La sesion es la del TP4, a traves
 * de ctx.sesion.
 */

/** Mismo mensaje exista o no el usuario (falla 17). */
const MENSAJE_LOGIN_FALLIDO = 'Usuario o contrasena incorrectos.';
const MAX_USUARIO = 50;
const MAX_CONTRASENA = 72;

const esquemaLogin = z.object({
  usuario: z.string().min(1, 'Falta usuario o contrasena.'),
  contrasena: z.string().min(1, 'Falta usuario o contrasena.'),
});

function loginFallido(): GraphQLError {
  return new GraphQLError(MENSAJE_LOGIN_FALLIDO, { extensions: { code: 'UNAUTHENTICATED' } });
}

export const usuarioResolvers: Resolvers = {
  Query: {
    yo: (_padre, _args, ctx) => ctx.usuario,
  },

  Mutation: {
    login: async (_padre, args, ctx) => {
      const { usuario, contrasena } = validar(esquemaLogin, args);

      // Se controla antes de comparar la contrasena: bloqueado es bloqueado.
      if (limite.estaBloqueado(ctx.ip, usuario)) throw demasiadosIntentos();

      if (usuario.length > MAX_USUARIO || contrasena.length > MAX_CONTRASENA) {
        limite.registrarFallo(ctx.ip, usuario);
        throw loginFallido();
      }

      const fila = await usuarios.autenticar(usuario, contrasena);
      if (!fila) {
        limite.registrarFallo(ctx.ip, usuario);
        throw loginFallido();
      }

      const datosSesion: UsuarioSesion = { id: fila.id, username: fila.username, rol: fila.rol, nombre: fila.nombre };
      ctx.sesion.iniciar(datosSesion);
      return datosSesion;
    },

    logout: (_padre, _args, ctx) => {
      ctx.sesion.cerrar();
      return true;
    },
  },

  Usuario: {
    usuario: (fila) => fila.username,
  },
};
EOF
npx vitest run tests/unit/limite-login.test.ts tests/resolvers/sesion.test.ts tests/integracion/sesion-http.test.ts 2>&1 | grep -E "×|FAIL|AssertionError|Expected|Received|Test Files|Tests " | head -30
````

Resultado [805]:

````
     × CA-10: los login con alias de una misma operacion se cuentan uno por uno 20ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |resolvers| tests/resolvers/sesion.test.ts > F8 · limite por intento de login > CA-10: los login con alias de una misma operacion se cuentan uno por uno
AssertionError: expected [ [ 'intento0', 'UNAUTHENTICATED' ] ] to deeply equal [ …(10) ]
- Expected
+ Received
 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 25 passed (26)
````

**Bash** [810] Corregir CA-10 en la spec y commitearlo aparte

````
cd "~/tp4-cafeteria-origen" && python - <<'EOF'
p='openspec/changes/f8-sesion/specs/sesion/spec.md'; s=open(p,encoding='utf8').read()
old=s[s.index("#### Scenario: CA-10"):s.index("#### Scenario: CA-11")]
new='''#### Scenario: CA-10 alias en una sola operacion
Como `login` devuelve `Usuario!`, las mutaciones raiz se ejecutan en serie y la
ejecucion se corta en el primer `login` que falla: el resto de los alias no
llega a correr. Cada `login` que si se ejecuta cuenta como un intento.

- **Dado** una operacion con 10 `login` con alias, mismo usuario y contrasenas equivocadas
- **Cuando** se envia 5 veces desde la misma IP
- **Entonces** cada envio cuenta un solo intento fallido (`UNAUTHENTICATED` en el primer alias y ningun otro alias ejecutado), y el sexto envio da `TOO_MANY_REQUESTS`

'''
s=s.replace(old,new)
open(p,'w',encoding='utf8',newline='\n').write(s)
p='openspec/changes/f8-sesion/design.md'; s=open(p,encoding='utf8').read()
s=s.replace("""puede seguir probando, ni siquiera con la clave correcta. Como las mutaciones
raiz se ejecutan en serie, los `login` con alias de una misma operacion pasan
uno por uno por el contador.""","""puede seguir probando, ni siquiera con la clave correcta. Las mutaciones raiz
se ejecutan en serie y, como `login` es `Usuario!`, la ejecucion se corta en el
primer `login` que falla: con alias, un envio prueba a lo sumo una contrasena
equivocada. Igual el contador vive en el resolver para que cada `login`
ejecutado cuente, aunque el esquema cambie a un tipo que acepte `null`.""")
open(p,'w',encoding='utf8',newline='\n').write(s)
EOF
git add openspec && git commit -q -m "spec: corrige CA-10 de F8" -m "login devuelve Usuario!, asi que en una operacion con alias la ejecucion se corta en el primer login fallido. El criterio pasa a medir que cada envio cuenta un intento y que el sexto queda bloqueado." && git log --oneline -1
````

Resultado [821]:

````
03082e6 spec: corrige CA-10 de F8
````

**Bash** [824] Ajustar el test de CA-10 y correr los tests de F8

````
cd "~/tp4-cafeteria-origen" && python - <<'EOF'
p='tests/resolvers/sesion.test.ts'; s=open(p,encoding='utf8').read()
a=s.index("  test('CA-10:"); b=s.index("  test('CA-12:")
new='''  test('CA-10: con alias, cada envio cuenta un intento y el sexto queda bloqueado', async () => {
    const campos = Array.from(
      { length: 10 },
      (_, i) => `intento${i}: login(usuario: "f8_barista", contrasena: "mala-${i}") { id }`
    ).join('\\n');
    const ip = ipNueva();

    for (let envio = 0; envio < 5; envio++) {
      const res = await ejecutar(servidor, `mutation Alias { ${campos} }`, {}, contextoDePrueba(null, ip));
      const codigos = (res.errors ?? []).map((e) => [e.path?.[0], e.extensions?.code]);
      expect(codigos).toEqual([['intento0', 'UNAUTHENTICATED']]);
    }

    const sexto = await ejecutar(servidor, `mutation Alias { ${campos} }`, {}, contextoDePrueba(null, ip));
    expect(codigoDeError(sexto)).toBe('TOO_MANY_REQUESTS');
  });

'''
s=s[:a]+new+s[b:]
open(p,'w',encoding='utf8',newline='\n').write(s)
EOF
git add tests/resolvers/sesion.test.ts && git commit -q -m "test: corrige CA-10 de F8 segun la spec" && npx vitest run tests/unit/limite-login.test.ts tests/resolvers/sesion.test.ts tests/integracion/sesion-http.test.ts 2>&1 | grep -E "×|FAIL|Test Files|Tests "
````

Resultado [827]:

````
 Test Files  3 passed (3)
      Tests  26 passed (26)
````

_[recorte: resto de F8, F9 y F1 con las fallas 29 y 32]_

## [1066] Agente

F1 está en verde: 211/211 en `npm test` y seguridad 39/39. Paso a las fallas 25, 26 y 31: introspección, límite de alias y sugerencias que revelan el esquema.

**Bash** [1067] Escribir y commitear la spec de las fallas 25, 26 y 31

````
cd "~/tp4-cafeteria-origen" && D=openspec/changes/fallas-25-26-31 && mkdir -p $D/specs/esquema-oculto && cat > $D/proposal.md <<'EOF'
# Fallas 25, 26 y 31 · Introspeccion, alias y sugerencias

Responsable: Garcia

## Por que

Tres fallas propias de GraphQL que le cuentan al atacante como es la API o le
permiten multiplicar una operacion:

- **25 · Introspeccion abierta en produccion:** con `__schema` cualquiera
  descarga el esquema completo, incluidas las operaciones de administracion.
- **26 · Abuso de alias:** una sola operacion puede repetir el mismo campo con
  cientos de alias (por ejemplo, `login`) y esquivar limites pensados por
  peticion. El limite de intentos ya se cuenta por intento (F8); falta acotar
  cuantos alias trae una operacion.
- **31 · Mensajes que filtran el esquema:** los errores de validacion sugieren
  nombres parecidos («Did you mean "cambiarRol"?») y revelan operaciones aunque
  la introspeccion este cerrada.

## Que cambia

- Con `NODE_ENV=production`: `introspection: false` y
  `hideSchemaDetailsFromClientErrors: true` (sin sugerencias).
- En cualquier entorno: una regla de validacion rechaza las operaciones con
  mas de 10 alias.
- El Sandbox ya quedo deshabilitado en F1.

## Impacto

- `src/graphql/seguridad.ts` (regla `limiteDeAlias`).
- `src/graphql/servidor.ts` (opciones segun el entorno).
- No cambia `schema.graphql`.
EOF
cat > $D/specs/esquema-oculto/spec.md <<'EOF'
# Esquema oculto en produccion y limite de alias

## ADDED Requirements

### Requirement: Introspeccion cerrada en produccion (falla 25)

#### Scenario: CA-1 sin __schema en produccion
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __schema { types { name } } }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y la respuesta no contiene `cambiarRol` ni `probarConexion`

#### Scenario: CA-2 sin __type en produccion
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __type(name: "Mutation") { fields { name } } }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED`

#### Scenario: CA-3 en desarrollo y test sigue abierta
- **Dado** el servidor con `NODE_ENV=development` o `test`
- **Cuando** se consulta `{ __schema { queryType { name } } }`
- **Entonces** responde `Query`

#### Scenario: CA-4 __typename sigue funcionando
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se consulta `{ __typename }`
- **Entonces** responde `Query` (no es introspeccion del esquema)

### Requirement: Sin sugerencias en produccion (falla 31)

#### Scenario: CA-5 un campo mal escrito no revela el nombre real
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se envia `mutation M { cambiarRo }`
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` y el mensaje no contiene `Did you mean` ni `cambiarRol`

#### Scenario: CA-6 un argumento mal escrito tampoco
- **Dado** el servidor con `NODE_ENV=production`
- **Cuando** se envia `query Q { productos(filtr: {}) { id } }`
- **Entonces** el mensaje no contiene `Did you mean` ni `filtro`

#### Scenario: CA-7 en desarrollo las sugerencias ayudan
- **Dado** el servidor con `NODE_ENV=development`
- **Cuando** se envia `mutation M { cambiarRo }`
- **Entonces** el mensaje sugiere `cambiarRol`

### Requirement: Limite de alias por operacion (falla 26)

#### Scenario: CA-8 hasta 10 alias se aceptan
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 10 alias
- **Entonces** se ejecuta normalmente

#### Scenario: CA-9 mas de 10 alias se rechazan sin ejecutar
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 11 `login` con alias
- **Entonces** recibe `GRAPHQL_VALIDATION_FAILED` con el mensaje `La operacion tiene demasiados alias (maximo 10).` y no se cuenta ningun intento de login

#### Scenario: CA-10 los alias dentro de fragmentos tambien cuentan
- **Dado** el servidor levantado
- **Cuando** llega una operacion con 6 alias en la operacion y 6 en un fragmento
- **Entonces** se rechaza con `GRAPHQL_VALIDATION_FAILED`

#### Scenario: CA-11 las pantallas reales no se ven afectadas
- **Dado** el servidor levantado
- **Cuando** la barra pide `ColaDeLaBarra` (2 alias)
- **Entonces** la operacion pasa la validacion

## Errores

| Caso | `extensions.code` |
| --- | --- |
| Introspeccion en produccion, campo inexistente, mas de 10 alias | `GRAPHQL_VALIDATION_FAILED` |
EOF
cat > $D/design.md <<'EOF'
# Diseno · Fallas 25, 26 y 31

## Opciones de Apollo (`src/graphql/servidor.ts`)

```ts
const enProduccion = process.env.NODE_ENV === 'production';
new ApolloServer({
  introspection: !enProduccion,                       // falla 25
  hideSchemaDetailsFromClientErrors: enProduccion,    // falla 31
  validationRules: reglasDeValidacion,                // incluye limiteDeAlias (falla 26)
  plugins: [ApolloServerPluginLandingPageDisabled()], // sin Sandbox (F1)
});
```

El entorno se lee al construir el servidor (igual que las mutaciones de test),
asi los tests pueden armar un servidor "de produccion" cambiando `NODE_ENV`.

## Regla `limiteDeAlias` (`src/graphql/seguridad.ts`)

```ts
export const MAX_ALIAS = 10;
export function limiteDeAlias(maximo = MAX_ALIAS): ValidationRule
```

Recorre el documento con un visitor de `graphql` y cuenta los `Field` con
`alias`, en operaciones y fragmentos. Si supera el maximo, reporta un
`GraphQLError` en la validacion: la operacion no se ejecuta (y por eso tampoco
cuenta intentos de login). Contar en el documento completo es mas estricto que
contar por operacion, pero con el batching apagado cada peticion trae un solo
documento.

## Riesgos de seguridad

- Ocultar el esquema no es una defensa en si misma (el front publica sus
  operaciones): la autorizacion por resolver sigue siendo la que protege. Esto
  solo le quita al atacante el mapa completo.
- El limite de alias convive con el limite por intento de login: aunque alguien
  mande 10 alias, cada `login` pasa por el contador.
EOF
cat > $D/tasks.md <<'EOF'
# Tareas · Fallas 25, 26 y 31

- [ ] 1. Regla `limiteDeAlias` (CA-8 a CA-10)
  - Test: `tests/unit/limite-alias.test.ts`
- [ ] 2. Introspeccion cerrada en produccion (CA-1 a CA-4)
  - Test: `tests/seguridad/esquema-oculto.test.ts`
- [ ] 3. Sin sugerencias en produccion (CA-5 a CA-7)
  - Test: `tests/seguridad/esquema-oculto.test.ts`
- [ ] 4. Limite de alias aplicado en el servidor (CA-9, CA-11)
  - Test: `tests/seguridad/alias.test.ts`
EOF
git add $D && git commit -q -m "spec: fallas 25, 26 y 31 (introspeccion, alias y sugerencias)" && git log --oneline -1
````

Resultado [1078]:

````
d75e15b spec: fallas 25, 26 y 31 (introspeccion, alias y sugerencias)
````

**Bash** [1082] Escribir los tests de las fallas 25, 26 y 31 y correrlos

````
cd "~/tp4-cafeteria-origen" && cat > tests/unit/limite-alias.test.ts <<'EOF'
import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { buildSchema, parse, validate } from 'graphql';

import { MAX_ALIAS, limiteDeAlias } from '../../src/graphql/seguridad';

/** Falla 26. Spec: openspec/changes/fallas-25-26-31 (CA-8 a CA-10). */

const esquema = buildSchema(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'graphql', 'schema.graphql'), 'utf8'));

function errores(documento: string): string[] {
  return validate(esquema, parse(documento), [limiteDeAlias()]).map((e) => e.message);
}

function alias(cantidad: number, prefijo = 'a'): string {
  return Array.from({ length: cantidad }, (_, i) => `${prefijo}${i}: __typename`).join('\n');
}

describe('limiteDeAlias', () => {
  test('el maximo es 10', () => {
    expect(MAX_ALIAS).toBe(10);
  });

  test('CA-8: hasta 10 alias pasan la validacion', () => {
    expect(errores(`query Diez { ${alias(10)} }`)).toEqual([]);
  });

  test('CA-9: 11 alias se rechazan con un mensaje fijo', () => {
    expect(errores(`query Once { ${alias(11)} }`)).toEqual(['La operacion tiene demasiados alias (maximo 10).']);
  });

  test('CA-10: los alias dentro de fragmentos tambien cuentan', () => {
    const documento = `
      query ConFragmento { ${alias(6)} ...Mas }
      fragment Mas on Query { ${alias(6, 'b')} }
    `;
    expect(errores(documento)).toHaveLength(1);
  });

  test('los campos sin alias no cuentan', () => {
    expect(errores(`query SinAlias { yo { id usuario rol } resenas { id texto } }`)).toEqual([]);
  });
});
EOF
cat > tests/seguridad/esquema-oculto.test.ts <<'EOF'
import { afterEach, describe, expect, test } from 'vitest';

import { codigoDeError, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** Fallas 25 y 31. Spec: openspec/changes/fallas-25-26-31 (CA-1 a CA-7). */

const entornoOriginal = process.env.NODE_ENV;

afterEach(() => {
  process.env.NODE_ENV = entornoOriginal;
});

/** El servidor decide al construirse: se arma uno nuevo con el entorno pedido. */
async function servidorCon(entorno: string) {
  process.env.NODE_ENV = entorno;
  const servidor = crearServidorDePrueba();
  await servidor.start();
  return servidor;
}

describe('Falla 25 · introspeccion', () => {
  test('CA-1: en produccion __schema se rechaza y no filtra operaciones', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Esquema { __schema { types { name } } }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(JSON.stringify(res)).not.toMatch(/cambiarRol|probarConexion/);
  });

  test('CA-2: en produccion __type se rechaza', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Tipo { __type(name: "Mutation") { fields { name } } }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
  });

  test.each(['development', 'test'])('CA-3: con NODE_ENV=%s la introspeccion sigue abierta', async (entorno) => {
    const res = await ejecutar<{ __schema: { queryType: { name: string } } }>(
      await servidorCon(entorno),
      'query Esquema { __schema { queryType { name } } }'
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.__schema.queryType.name).toBe('Query');
  });

  test('CA-4: en produccion __typename sigue funcionando', async () => {
    const res = await ejecutar<{ __typename: string }>(await servidorCon('production'), 'query Minima { __typename }');
    expect(res.data?.__typename).toBe('Query');
  });
});

describe('Falla 31 · sugerencias', () => {
  test('CA-5: en produccion un campo mal escrito no revela el nombre real', async () => {
    const res = await ejecutar(await servidorCon('production'), 'mutation M { cambiarRo }');
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    const mensaje = res.errors?.[0]?.message ?? '';
    expect(mensaje).not.toMatch(/Did you mean/i);
    expect(mensaje).not.toContain('cambiarRol');
  });

  test('CA-6: en produccion un argumento mal escrito tampoco', async () => {
    const res = await ejecutar(await servidorCon('production'), 'query Q { productos(filtr: {}) { id } }');
    const mensajes = (res.errors ?? []).map((e) => e.message).join(' ');
    expect(mensajes).not.toMatch(/Did you mean/i);
    expect(mensajes).not.toContain('"filtro"');
  });

  test('CA-7: en desarrollo la sugerencia ayuda', async () => {
    const res = await ejecutar(await servidorCon('development'), 'mutation M { cambiarRo }');
    expect(res.errors?.[0]?.message).toContain('cambiarRol');
  });
});
EOF
cat > tests/seguridad/alias.test.ts <<'EOF'
import { beforeAll, describe, expect, test } from 'vitest';
import type { ApolloServer } from '@apollo/server';

import { inicializarBase, USUARIOS_INICIALES } from '../../src/inicializar';
import type { Contexto } from '../../src/graphql/contexto';
import { codigoDeError, contextoDePrueba, crearServidorDePrueba, ejecutar } from '../apoyo/graphql';

/** Falla 26 · Abuso de alias. Spec: openspec/changes/fallas-25-26-31 (CA-8, CA-9, CA-11). */

const barista = USUARIOS_INICIALES.find((u) => u.username === 'barista')!;
const LOGIN = 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { usuario } }';

let servidor: ApolloServer<Contexto>;

beforeAll(async () => {
  await inicializarBase();
  servidor = crearServidorDePrueba();
  await servidor.start();
});

function loginsConAlias(cantidad: number): string {
  const campos = Array.from(
    { length: cantidad },
    (_, i) => `intento${i}: login(usuario: "${barista.username}", contrasena: "mala-${i}") { id }`
  ).join('\n');
  return `mutation Alias { ${campos} }`;
}

describe('Falla 26 · limite de alias', () => {
  test('CA-8: una operacion con 10 alias se ejecuta', async () => {
    const campos = Array.from({ length: 10 }, (_, i) => `a${i}: __typename`).join(' ');
    const res = await ejecutar(servidor, `query Diez { ${campos} }`);
    expect(res.errors).toBeUndefined();
  });

  test('CA-9: 11 login con alias se rechazan sin contar ningun intento', async () => {
    const ip = '10.26.0.1';
    const res = await ejecutar(servidor, loginsConAlias(11), {}, contextoDePrueba(null, ip));
    expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(res.errors?.[0]?.message).toBe('La operacion tiene demasiados alias (maximo 10).');

    // Con 4 fallos mas, un solo intento contado por la operacion rechazada bloquearia la cuenta.
    for (let i = 0; i < 4; i++) {
      await ejecutar(servidor, LOGIN, { usuario: barista.username, contrasena: `otra-${i}` }, contextoDePrueba(null, ip));
    }
    const correcto = await ejecutar(
      servidor,
      LOGIN,
      { usuario: barista.username, contrasena: barista.password },
      contextoDePrueba(null, ip)
    );
    expect(correcto.errors).toBeUndefined();
  });

  test('CA-11: la cola de la barra (2 alias) pasa la validacion', async () => {
    const res = await ejecutar(
      servidor,
      `query ColaDeLaBarra {
        pendientes: pedidos(estado: PENDIENTE) { id }
        enPreparacion: pedidos(estado: EN_PREPARACION) { id }
      }`,
      {},
      contextoDePrueba('barista')
    );
    expect(codigoDeError(res)).not.toBe('GRAPHQL_VALIDATION_FAILED');
  });
});
EOF
npx vitest run tests/unit/limite-alias.test.ts tests/seguridad/esquema-oculto.test.ts tests/seguridad/alias.test.ts 2>&1 | grep -E "✓|×|FAIL|Test Files|Tests "
````

Resultado [1093]:

````
     × el maximo es 10 17ms
     × CA-8: hasta 10 alias pasan la validacion 6ms
     × CA-9: 11 alias se rechazan con un mensaje fijo 3ms
     × CA-10: los alias dentro de fragmentos tambien cuentan 4ms
     × los campos sin alias no cuentan 2ms
     × CA-5: en produccion un campo mal escrito no revela el nombre real 26ms
     × CA-6: en produccion un argumento mal escrito tampoco 16ms
     × CA-9: 11 login con alias se rechazan sin contar ningun intento 149ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |unit| tests/unit/limite-alias.test.ts > limiteDeAlias > el maximo es 10
 FAIL  |unit| tests/unit/limite-alias.test.ts > limiteDeAlias > CA-8: hasta 10 alias pasan la validacion
 FAIL  |unit| tests/unit/limite-alias.test.ts > limiteDeAlias > CA-9: 11 alias se rechazan con un mensaje fijo
 FAIL  |unit| tests/unit/limite-alias.test.ts > limiteDeAlias > CA-10: los alias dentro de fragmentos tambien cuentan
 FAIL  |unit| tests/unit/limite-alias.test.ts > limiteDeAlias > los campos sin alias no cuentan
 FAIL  |seguridad| tests/seguridad/alias.test.ts > Falla 26 · limite de alias > CA-9: 11 login con alias se rechazan sin contar ningun intento
AssertionError: expected 'UNAUTHENTICATED' to be 'GRAPHQL_VALIDATION_FAILED' // Object.is equality
Expected: "GRAPHQL_VALIDATION_FAILED"
     39|     expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
 FAIL  |seguridad| tests/seguridad/esquema-oculto.test.ts > Falla 31 · sugerencias > CA-5: en produccion un campo mal escrito no revela el nombre real
     51|     expect(codigoDeError(res)).toBe('GRAPHQL_VALIDATION_FAILED');
 FAIL  |seguridad| tests/seguridad/esquema-oculto.test.ts > Falla 31 · sugerencias > CA-6: en produccion un argumento mal escrito tampoco
 Test Files  3 failed (3)
      Tests  8 failed | 8 passed (16)
````

**Bash** [1096] Commitear rojo e implementar alias, introspección y sugerencias

````
cd "~/tp4-cafeteria-origen" && git add tests && git commit -q -m "test: fallas 25, 26 y 31 (rojo)" -m "Fallan el limite de alias y las sugerencias en produccion. La introspeccion en produccion ya la cierra Apollo por defecto: esos tests quedan como regresion de la opcion explicita." && python - <<'EOF'
p='src/graphql/seguridad.ts'; s=open(p,encoding='utf8').read()
s=s.replace("import type { GraphQLError, GraphQLFormattedError, ValidationRule } from 'graphql';","""import { GraphQLError, type GraphQLFormattedError, type ValidationRule } from 'graphql';""")
s=s.replace("""export const reglasDeValidacion: ValidationRule[] = [];""","""/** Falla 26: cantidad maxima de alias en un documento. */
export const MAX_ALIAS = 10;

/**
 * Regla de validacion que rechaza los documentos con demasiados alias
 * (en operaciones y fragmentos). Corre antes de ejecutar: una operacion
 * rechazada no llega a ningun resolver, asi que tampoco cuenta intentos de
 * login.
 */
export function limiteDeAlias(maximo = MAX_ALIAS): ValidationRule {
  return (contexto) => {
    let alias = 0;
    let reportado = false;
    return {
      Field(nodo) {
        if (!nodo.alias) return;
        alias++;
        if (alias > maximo && !reportado) {
          reportado = true;
          contexto.reportError(new GraphQLError(`La operacion tiene demasiados alias (maximo ${maximo}).`, { nodes: [nodo] }));
        }
      },
    };
  };
}

export const reglasDeValidacion: ValidationRule[] = [limiteDeAlias()];""")
s=s.replace("const original = (error as GraphQLError | undefined)?.originalError ?? error;","const original = error instanceof GraphQLError ? (error.originalError ?? error) : error;")
open(p,'w',encoding='utf8',newline='\n').write(s)

p='src/graphql/servidor.ts'; s=open(p,encoding='utf8').read()
s=s.replace("""  const enTest = esEntornoDeTest();""","""  const enTest = esEntornoDeTest();
  const enProduccion = process.env.NODE_ENV === 'production';""")
s=s.replace("""    formatError: formatearError,""","""    formatError: formatearError,
    // Falla 25: en produccion nadie descarga el esquema con __schema / __type.
    introspection: !enProduccion,
    // Falla 31: en produccion los errores no sugieren nombres ("Did you mean ...?").
    hideSchemaDetailsFromClientErrors: enProduccion,""")
open(p,'w',encoding='utf8',newline='\n').write(s)
EOF
sed -i 's/- \[ \]/- [x]/' openspec/changes/fallas-25-26-31/tasks.md && npx vitest run tests/unit/limite-alias.test.ts tests/seguridad/esquema-oculto.test.ts tests/seguridad/alias.test.ts tests/unit/graphql-format-error.test.ts 2>&1 | grep -E "×|Test Files|Tests "
````

Resultado [1108]:

````
 Test Files  4 passed (4)
      Tests  20 passed (20)
````

**Bash** [1111] Correr los cuatro chequeos tras las fallas 25, 26 y 31

````
cd "~/tp4-cafeteria-origen" && npm run typecheck 2>&1 | grep "error TS"; npm test 2>&1 | grep -E "×|FAIL|Test Files|Tests "; npm run test:seguridad 2>&1 | grep -E "×|FAIL|Test Files|Tests "; npm run check:security 2>&1 | grep "Faltan\|Todos"
````

Resultado [1114]:

````
 Test Files  24 passed (24)
      Tests  216 passed (216)
 Test Files  8 passed (8)
      Tests  50 passed (50)
  ✔ Todos los controles críticos están cubiertos (37/37).
````

**Bash** [1117] Commitear las fallas 25, 26 y 31 en verde

````
cd "~/tp4-cafeteria-origen" && git add -A && git commit -q -m "feat: fallas 25, 26 y 31 (verde)" -m "Con NODE_ENV=production la introspeccion queda cerrada y los errores no sugieren nombres del esquema (hideSchemaDetailsFromClientErrors). En todo entorno, la regla limiteDeAlias rechaza documentos con mas de 10 alias antes de ejecutar nada." && git log --oneline -1
````

Resultado [1118]:

````
a3fe231 feat: fallas 25, 26 y 31 (verde)
````

_[recorte: migracion de la bateria del TP4 a GraphQL]_

## [1335] Agente

**Write** [1335] SEGURIDAD-GRAPHQL.md

````
# Seguridad en GraphQL · Fallas 25 a 32

Una reflexión por falla, con este formato: **qué es**, **cómo se observa**, **cómo se corrigió**, **qué test la cubre** y **qué cambiaría en un proyecto real**. Todo se prueba contra `localhost`, a mano y sin scripts que automaticen ataques.

| # | Falla | Responsable | Spec |
| --- | --- | --- | --- |
| 25 | Introspección abierta en producción | García | `openspec/changes/fallas-25-26-31` |
| 26 | Abuso de alias | García | `openspec/changes/fallas-25-26-31` y `f8-sesion` |
| 27 | Consultas profundas | Bamberger | *pendiente* |
| 28 | Consultas costosas | Bamberger | *pendiente* |
| 29 | Batching sin límite | García | `openspec/changes/f1-endpoint-unico` |
| 30 | Autorización por campo ausente | Bamberger | *pendiente* |
| 31 | Mensajes que filtran el esquema | García | `openspec/changes/fallas-25-26-31` |
| 32 | Tamaño de petición sin límite | García | `openspec/changes/f1-endpoint-unico` |

> **Antes de entregar:** los pasos de "Cómo se observa" son los que hay que repetir a mano en `localhost`. Quien lo haga anota en cada falla la fecha y lo que vio (por ejemplo, el texto exacto del error o una captura de las DevTools).

---

## Falla 25 · Introspección abierta en producción

**Qué es.** GraphQL puede describirse a sí mismo: con `__schema` y `__type`, cualquiera descarga el esquema completo, incluidos los nombres de las operaciones de administración (`cambiarRol`, `probarConexion`, `usuarios`). No da acceso por sí sola, pero le entrega al atacante el mapa de la API.

**Cómo se observa.**
1. Levantar la app con `NODE_ENV=production` (por ejemplo, cambiándolo en `docker-compose.yml`).
2. En la consola de las DevTools, sobre `http://localhost:8080`, mandar con `fetch` un `POST /graphql` con `{"query":"{ __schema { types { name } } }"}` y `Content-Type: application/json`.
3. Sin la corrección, la respuesta lista todos los tipos y campos. Con la corrección responde `GRAPHQL_VALIDATION_FAILED`.

**Cómo se corrigió.** En `src/graphql/servidor.ts`, `introspection: !enProduccion`. Además, el Sandbox de Apollo está deshabilitado en todos los entornos (`ApolloServerPluginLandingPageDisabled`) y `/graphql` solo acepta `POST` (F1). En desarrollo y test la introspección sigue abierta porque la usan las herramientas.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-1 a CA-4) y `tests/integracion/endpoint.test.ts` (CA-4: sin Sandbox).

**En un proyecto real.** Cerrar la introspección no reemplaza la autorización: el front publica sus operaciones y cualquiera las lee del JavaScript. Lo que protege es el control de rol en cada resolver. En un proyecto grande se suma una lista de operaciones permitidas (*persisted queries*), así el servidor solo ejecuta las consultas que conoce.

---

## Falla 26 · Abuso de alias

**Qué es.** Un alias permite pedir el mismo campo varias veces en una sola operación (`a: login(...) b: login(...)`). Si el límite de intentos se cuenta por petición HTTP, como hacía `express-rate-limit` en el TP4, una sola petición con 100 alias prueba 100 contraseñas.

**Cómo se observa.**
1. Desde la consola de las DevTools, mandar una operación con 11 `login` con alias, mismo usuario y contraseñas distintas.
2. Sin la corrección, se ejecutan los intentos y el contador por petición avanza una sola vez. Con la corrección, la operación responde `GRAPHQL_VALIDATION_FAILED` con el mensaje "La operacion tiene demasiados alias (maximo 10)." y no se ejecuta ningún `login`.

**Cómo se corrigió.** Hay dos defensas:
- **Límite de alias:** la regla de validación `limiteDeAlias` (`src/graphql/seguridad.ts`) rechaza los documentos con más de 10 alias antes de ejecutar nada.
- **Límite contado por intento:** `src/services/limite-login.service.ts` es el que llama el resolver de `login`, una vez por cada intento ejecutado (5 fallos por cuenta y 30 por IP en 15 minutos).

Un detalle que apareció en TDD: como `login` devuelve `Usuario!`, la ejecución se corta en el primer `login` que falla, así que con alias cada envío prueba a lo sumo una contraseña equivocada. Hubo que corregir el CA-10 de la spec de F8 (commit `spec: corrige CA-10 de F8`).

**Qué test la cubre.** `tests/unit/limite-alias.test.ts`, `tests/seguridad/alias.test.ts` (CA-9: 11 alias no cuentan ningún intento) y `tests/resolvers/sesion.test.ts` (CA-8 a CA-12).

**En un proyecto real.** El contador vive en la memoria del proceso: con varias instancias detrás de un balanceador, cada una tendría el suyo. Habría que guardarlo en un almacenamiento compartido (Redis) y sumar bloqueo progresivo o CAPTCHA después de varios fallos.

---

_[recorte: Falla 27 · Consultas profundas]_

_[recorte: Falla 28 · Consultas costosas]_

_[recorte: Falla 29 · Batching sin límite]_

_[recorte: Falla 30 · Autorización por campo ausente]_

## Falla 31 · Mensajes que filtran el esquema

**Qué es.** Cuando una consulta pide un campo que no existe, `graphql-js` sugiere nombres parecidos: *Cannot query field "cambiarRo" on type "Mutation". Did you mean "cambiarRol"?* Con la introspección cerrada, igual se puede reconstruir el esquema probando nombres.

**Cómo se observa.**
1. Con `NODE_ENV=production`, mandar desde la consola `{"query":"mutation M { cambiarRo }"}`.
2. Sin la corrección, el mensaje sugiere `cambiarRol`. Con la corrección, el mensaje solo dice que el campo no existe.

**Cómo se corrigió.** `hideSchemaDetailsFromClientErrors: enProduccion` en `src/graphql/servidor.ts`. En desarrollo las sugerencias se mantienen porque ayudan a programar.

**Qué test la cubre.** `tests/seguridad/esquema-oculto.test.ts` (CA-5 a CA-7).

**En un proyecto real.** Vale lo mismo que en la falla 25: ocultar detalles le cuesta más al atacante, pero no es la defensa. Conviene además registrar en el log las consultas con muchos errores de validación seguidos: suelen ser alguien explorando la API.

---

_[recorte: Falla 32 · Tamaño de petición sin límite]_
````

Resultado [1337]:

````
File created successfully at: ~/tp4-cafeteria-origen\SEGURIDAD-GRAPHQL.md (file state is current in your context — no need to Read it back)
````
