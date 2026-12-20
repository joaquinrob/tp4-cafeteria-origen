# Catálogo

## SDL

Ya está en `schema.graphql`; esta spec lo implementa sin cambiarlo.

```graphql
enum TipoProducto {
  EXPRESO
  FILTRADO
  PASTELERIA
}

type Variedad {
  nombre: String!
  descripcion: String!
}

type Producto {
  id: ID!
  tipo: TipoProducto!
  nombre: String!
  tamanio: String
  gramosCafe: Int
  variedad: Variedad
  "Resultado de calcularPrecio(), en pesos."
  precio: Int!
}

input FiltroProductos {
  tipo: TipoProducto
  origen: String
  texto: String
  precioMax: Int
}

type Query {
  productos(filtro: FiltroProductos): [Producto!]!
  producto(id: ID!): Producto
}
```

## ADDED Requirements

### Requirement: Listar el catálogo con filtros

`productos` devuelve los productos activos, ordenados por tipo, origen e id. Cada
filtro es opcional; un filtro omitido, en `null` o con un texto vacío no filtra. Si hay
varios, se tienen que cumplir todos. Los ejemplos usan los 20 productos de la carga inicial.

#### Scenario: CA-1 un anónimo ve el catálogo completo
- **Dado** el catálogo inicial y un producto desactivado
- **Cuando** un visitante sin sesión consulta `productos` sin filtro
- **Entonces** recibe los 20 productos activos y no recibe el desactivado

#### Scenario: CA-2 filtro por tipo
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos(filtro: { tipo: PASTELERIA })`
- **Entonces** recibe solo el muffin y la torta selva negra, con `tipo` PASTELERIA

#### Scenario: CA-3 filtro por origen
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos(filtro: { origen: "Colombia" })`
- **Entonces** recibe 6 productos, todos con `variedad.nombre` igual a `"Colombia"`

#### Scenario: CA-4 un origen que no está en la carta
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos(filtro: { origen: "Kenia" })`
- **Entonces** recibe una lista vacía, sin errores

#### Scenario: CA-5 filtro por texto
- **Dado** el catálogo inicial
- **Cuando** se consulta con `texto: "MUFFIN"` y después con `texto: "cereza"`
- **Entonces** recibe el muffin (coincide el nombre, sin distinguir mayúsculas) y
  después la torta selva negra (coincide la descripción)

#### Scenario: CA-6 filtro por precio máximo
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos(filtro: { precioMax: 4200 })`
- **Entonces** recibe 3 productos: Filtrado Pocillo Brasil ($4.040), el muffin ($2.500)
  y la torta selva negra ($4.200, el máximo está incluido)

#### Scenario: CA-7 los filtros se combinan
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos(filtro: { tipo: EXPRESO, origen: "Colombia", precioMax: 7360 })`
- **Entonces** recibe solo el pocillo ($5.740) y el mediano ($7.360)

#### Scenario: CA-8 los filtros viajan como parámetros
- **Dado** el catálogo inicial
- **Cuando** se consulta con `origen` o con `texto` igual a `Colombia' OR '1'='1`
- **Entonces** recibe una lista vacía, sin errores: el valor se busca literal y no
  cambia la consulta SQL

#### Scenario: CA-9 los comodines de LIKE se buscan literales
- **Dado** el catálogo inicial, donde ningún texto contiene `%` ni `_`
- **Cuando** se consulta con `texto: "%"` o `texto: "_"`
- **Entonces** recibe una lista vacía y no el catálogo completo

#### Scenario: CA-10 filtros inválidos
- **Dado** un visitante
- **Cuando** manda `precioMax: 0`, `precioMax: -1` o un `texto` de 51 caracteres
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite la entrada, y con
  un `texto` de 50 caracteres no hay error

### Requirement: Consultar un producto por id

#### Scenario: CA-11 producto existente
- **Dado** el producto 5 de la carga inicial
- **Cuando** un visitante sin sesión consulta `producto(id: "5")`
- **Entonces** recibe Espresso Mediano Colombia con `precio` 7360

#### Scenario: CA-12 producto inexistente
- **Dado** un id que no corresponde a ningún producto, o el de uno desactivado
- **Cuando** se consulta `producto(id)`
- **Entonces** recibe `producto: null`, sin errores

#### Scenario: CA-13 id mal formado
- **Dado** el id `"abc"`
- **Cuando** se consulta `producto(id)`
- **Entonces** recibe `BAD_USER_INPUT` con un mensaje que no repite el id

### Requirement: Un solo cálculo de precio

`precio = gramos x precio por gramo + precio base`, y esa cuenta existe solo en
`calcularPrecio()`. Ejemplo: 27 g x $180 + $2.500 = $7.360.

#### Scenario: CA-14 el precio de toda la carta sale de calcularPrecio
- **Dado** el catálogo inicial
- **Cuando** se consulta `productos { id precio }`
- **Entonces** el `precio` de cada producto es igual a `calcularPrecio(fila)`

#### Scenario: CA-15 si cambia el costo, cambia el precio
- **Dado** que en la base el `precio_base` del producto 5 pasa de 2500 a 3000
- **Cuando** se consulta `producto(id: "5")` y `productos(filtro: { precioMax: 7360 })`
- **Entonces** el precio es 7860 y el producto ya no aparece en la lista filtrada

#### Scenario: CA-16 ni el front ni los resolvers repiten la regla
- **Dado** los archivos de `src/public/js/` y `src/graphql/resolvers/`
- **Cuando** se los revisa
- **Entonces** ninguno nombra los componentes del precio (`precio_base`,
  `precio_por_gramo`, `precioBase`, `precioPorGramo`)

### Requirement: Campos de Producto y Variedad

| Campo GraphQL | Columna o fuente | Si falta |
| --- | --- | --- |
| `Producto.id` | `id` | nunca falta |
| `Producto.tipo` | `tipo` (`espresso -> EXPRESO`, en `enums.ts`) | nunca falta |
| `Producto.nombre` | `nombre` | nunca falta |
| `Producto.tamanio` | `tamano` | `null` |
| `Producto.gramosCafe` | `gramos` | `null` |
| `Producto.variedad` | `variedad` | `null` |
| `Producto.precio` | `calcularPrecio(fila)` | nunca falta |
| `Variedad.nombre` | `variedad` | (no hay `Variedad`) |
| `Variedad.descripcion` | `NOTAS_ORIGEN[variedad]` de `src/catalogo.ts` | (no hay `Variedad`) |

#### Scenario: CA-17 un café tiene todos sus campos
- **Dado** el producto 5
- **Cuando** se consultan todos sus campos
- **Entonces** recibe `tipo` EXPRESO, `nombre` `"Espresso Mediano Colombia"`, `tamanio`
  `"Mediano"`, `gramosCafe` 27, `precio` 7360 y `variedad` con `nombre` `"Colombia"` y
  `descripcion` `"Acidez media, cuerpo equilibrado, notas cítricas y florales."`

#### Scenario: CA-18 la pastelería no tiene café
- **Dado** el producto 19 (Muffin de chocolate)
- **Cuando** se consultan todos sus campos
- **Entonces** `tamanio`, `gramosCafe` y `variedad` son `null`, y `precio` es 2500

## Errores

| Caso | `extensions.code` |
| --- | --- |
| `precioMax` menor que 1, `texto` u `origen` de más de 50 caracteres | `BAD_USER_INPUT` |
| Id mal formado | `BAD_USER_INPUT` |
| Tipo inexistente o `precioMax` no entero, enviado en variables | `BAD_USER_INPUT` (lo rechaza Apollo) |
| Tipo inexistente o `precioMax` no entero, escrito en la consulta | `GRAPHQL_VALIDATION_FAILED` (lo rechaza Apollo) |
| Producto inexistente o desactivado | sin error: `producto` es `null` |
| Origen que no está en la carta, o ninguna coincidencia | sin error: lista vacía |
