# Diseno · F7 Resenas

## Resolvers (`src/graphql/resolvers/resena.ts`)

```
resenas()                      -> comentarios.listar()

crearResena(_, args, ctx)
  usuario = requiereSesion(ctx)
  validar(esquemaResena, args)
  comentarios.crear({ autor: nombre del usuario, texto, calificacion: puntaje })

Resena.autor     -> fila.autor ?? 'Anonimo'      (filas viejas del TP4)
Resena.texto     -> fila.texto ?? ''
Resena.puntaje   -> fila.calificacion ?? 0
Resena.creadaEn  -> fila.creado_en en ISO 8601
```

La sesion se controla antes de validar.

## Zod

```ts
const esquemaResena = z.object({
  texto: z.string()
    .refine((t) => t.trim().length > 0, 'La resena no puede estar vacia.')
    .refine((t) => t.length <= 500, 'La resena puede tener hasta 500 caracteres.'),
  puntaje: z.number().int('El puntaje tiene que ser un numero entero.')
    .min(1, 'El puntaje tiene que estar entre 1 y 5.')
    .max(5, 'El puntaje tiene que estar entre 1 y 5.'),
});
```

## Servicio

Se usa `comentarios.service.ts` del TP4 sin cambios. Ese servicio vuelve a
validar largo y calificacion: como Zod valida antes, sus errores no deberian
dispararse nunca desde GraphQL.

## Riesgos de seguridad

- Falla 6 (XSS almacenado): la API guarda y devuelve el texto tal cual; el front lo
  pinta con `textContent`. Hay un test de API (CA-8) y la pantalla se cubre en el E2E.
- Fallas 5-7: los mensajes de error son fijos y no repiten el texto recibido.
- Suplantacion: el autor sale de la sesion, no de la entrada.
