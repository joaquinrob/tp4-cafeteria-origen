# Diseno · F8 Sesion

## Resolvers (`src/graphql/resolvers/usuario.ts`)

```
login(_, args, ctx)
  { usuario, contrasena } = validar(esquemaLogin, args)       -> BAD_USER_INPUT si vacios
  si limite.estaBloqueado(ctx.ip, usuario)                    -> TOO_MANY_REQUESTS
  si usuario > 50 o contrasena > 72: registrarFallo           -> UNAUTHENTICATED
  fila = usuarios.autenticar(usuario, contrasena)
  si no hay fila: registrarFallo                              -> UNAUTHENTICATED
  ctx.sesion.iniciar({ id, username, rol, nombre })           (regenera el sid)
  return usuarioSesion

logout(_, __, ctx)   -> ctx.sesion.cerrar(); true
yo(_, __, ctx)       -> ctx.usuario

Usuario.usuario      -> fila.username
```

El limite se consulta ANTES de comparar la contrasena: un usuario bloqueado no
puede seguir probando, ni siquiera con la clave correcta. Las mutaciones raiz
se ejecutan en serie y, como `login` es `Usuario!`, la ejecucion se corta en el
primer `login` que falla: con alias, un envio prueba a lo sumo una contrasena
equivocada. Igual el contador vive en el resolver para que cada `login`
ejecutado cuente, aunque el esquema cambie a un tipo que acepte `null`.

## Servicio `limite-login.service.ts`

Contador en memoria con ventana deslizante, igual que el `express-rate-limit`
del TP4 pero llamado desde el resolver:

```ts
estaBloqueado(ip, usuario): boolean
registrarFallo(ip, usuario): void
reiniciarLimiteLogin(): void              // para los tests
LIMITE_POR_CUENTA = 5, LIMITE_POR_IP = 30, VENTANA_MS = 15 min
```

La clave por cuenta es `ip|usuario en minusculas`. Se guardan los instantes de
cada fallo y se descartan los que quedan fuera de la ventana.

## Zod

```ts
const esquemaLogin = z.object({
  usuario: z.string().min(1, 'Falta usuario o contrasena.'),
  contrasena: z.string().min(1, 'Falta usuario o contrasena.'),
});
```

El largo maximo no se valida con Zod a proposito: un largo excesivo es un
intento fallido mas (CA-6), no un error de entrada.

## Riesgos de seguridad

- Falla 12 y 26: el limite vive en el resolver, asi los alias no lo esquivan.
  La falla 26 agrega ademas un limite de alias por operacion (otro cambio).
- Falla 17: un unico mensaje para usuario inexistente y contrasena incorrecta;
  `autenticar()` compara contra un hash de relleno para igualar los tiempos.
- Falla 1: `autenticar()` usa consultas parametrizadas.
- Fallas 13-16: la sesion es la del TP4 (`crearSesion` regenera el id).
- El contador es en memoria y por proceso: con varias instancias haria falta
  un almacenamiento compartido (Redis). Queda anotado en SEGURIDAD-GRAPHQL.md.
