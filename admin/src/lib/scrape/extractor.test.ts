import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AcumuladorFicha,
  cuantasFotosDeColor,
  fotosPorColor,
  type FichaExtraida,
} from './extractor.ts';
import { skuDeOrigen } from './origen.ts';

/**
 * Los casos reproducen el HTML REAL del sitio rediseñado, bajado y medido el 2026-12-15 sobre
 * `/producto/62596-cg32230`: cada secuencia de eventos respeta el orden en que `HTMLRewriter`
 * los emitiría sobre esa página. No son fixtures inventados.
 *
 * El markup anterior (`/Prelude-images/`, `alt="product-thumb"`, miniaturas dentro del
 * bloque de colores) ya no existe y no se prueba: el rediseño lo reemplazó entero.
 */

const HOST = 'https://www.chenson.com.py';
/** Los `src` del origen pueden traer el puerto explícito. Se replica tal cual. */
const IMG = (hash: string) => `${HOST}:443/images/product/${hash}.jpg`;
/** La miniatura de 400 px del carrusel de «Productos Similares». */
const THUMB = (hash: string) => `${HOST}/images/product/thumbs/th_400_${hash}.jpg`;

// --- CG32230: 7 colores, 1 foto. El caso completo. ---

/**
 * Reproduce el orden real de eventos de `/producto/62596-cg32230`.
 *
 * El color propio sale del encabezado `Color: <span class="color-heading-name">`; la galería
 * repite la foto en la columna de miniaturas (`ul.product-thumbs`) y en el slider
 * (`img.magniflier`); el bloque de colores trae UN `<a class="color-swatch">` por color, sin
 * imagen, y el carrusel de «Productos Similares» cuelga de `<a class="thumb-link">`.
 */
function cg32230(): AcumuladorFicha {
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);

  a.verMeta('og:title', 'Cartera CG32230 - Negro | Chenson');
  a.verTitulo('Cartera CG32230 - Negro | Chenson');

  // Galería: la MISMA foto dos veces, en las miniaturas y en el slider.
  a.verImagen({ src: IMG('aaa1'), alt: '' });
  a.verImagen({ src: IMG('aaa1'), alt: 'Cartera CG32230, Negro' });

  a.verColorActual('(3) Negro');

  // El color de esta ficha: se enlaza a sí misma (`is-current`) y no cuenta como hermano.
  a.abrirEnlace('/producto/62596-cg32230');
  a.verTexto('(3) Negro');
  a.cerrarEnlace();

  // Hermanos: un `<a>` por color, con el nombre como texto y sin <img>.
  a.abrirEnlace('/producto/62600-cg32230');
  a.verTexto('\n  ');
  a.verTexto('(9) Azul');
  a.cerrarEnlace();
  a.abrirEnlace('/producto/64153-cg32230');
  a.verTexto('(P) Rosado');
  a.cerrarEnlace();

  // Recomendados: enlace a OTRO producto con su miniatura.
  a.abrirEnlace('/producto/71552-cg85550');
  a.verImagen({ src: THUMB('rec1'), alt: 'Cartera cruzada CG85550' });
  a.cerrarEnlace();

  return a;
}

test('el color de la ficha abierta sale del encabezado de color', () => {
  // El título ya no lo trae con prefijo (`Cartera CG32230 - Negro | Chenson`): el valor
  // completo, `(3) Negro`, está en `color-heading-name`. Sin el prefijo no hay SKU.
  assert.equal(cg32230().resultado().colorOrigen, '(3) Negro');
});

test('el encabezado de color manda sobre el título', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.verMeta('og:title', 'Producto: CG32230 (9) AZUL');
  a.verColorActual('(3) Negro');
  assert.equal(a.resultado().colorOrigen, '(3) Negro');
});

test('sin encabezado de color, el título con el formato anterior sigue sirviendo', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.verMeta('og:title', 'Producto: CG32230 (3) NEGRO');
  assert.equal(a.resultado().colorOrigen, '(3) NEGRO');
});

test('un encabezado de color vacío no pisa nada', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.verMeta('og:title', 'Producto: CG32230 (3) NEGRO');
  a.verColorActual('  \n ');
  assert.equal(a.resultado().colorOrigen, '(3) NEGRO');
});

test('los colores hermanos entran una sola vez cada uno, sin fotos todavía', () => {
  /**
   * EL BLOQUE DE COLORES YA NO TRAE IMAGEN. Medido el 2026-12-15: cada hermano es un
   * `<a class="color-swatch">` con un punto de color y el nombre, sin `<img>`. Su foto sale
   * de su propia ficha (`traerFotosDeHermanos`), así que acá llega con la lista vacía.
   */
  assert.deepEqual(cg32230().resultado().hermanos, [
    { url: `${HOST}/producto/62600-cg32230`, colorOrigen: '(9) Azul', fotos: [] },
    { url: `${HOST}/producto/64153-cg32230`, colorOrigen: '(P) Rosado', fotos: [] },
  ]);
});

test('la propia ficha, enlazada como color actual, no es un hermano', () => {
  const { hermanos } = cg32230().resultado();
  assert.ok(!hermanos.some((h) => h.url.includes('62596')));
});

test('la foto repetida entre miniaturas y slider no se duplica', () => {
  assert.deepEqual(cg32230().resultado().fotos, [`${HOST}/images/product/aaa1.jpg`]);
});

test('el puerto 443 explícito se normaliza', () => {
  // Comparar los strings crudos duplicaria cada imagen contra la ya guardada.
  assert.ok(!cg32230().resultado().fotos[0].includes(':443'));
});

test('los recomendados de «Productos Similares» se descartan', () => {
  /**
   * Cuelgan de un `<a class="thumb-link">` a OTRO producto y son miniaturas de
   * `/images/product/thumbs/`. Dos barreras independientes: la ruta rechaza la miniatura y
   * el corte por enlace ajeno rechaza cualquier imagen dentro del enlace.
   */
  const r = cg32230().resultado();
  assert.deepEqual(r.fotos, [`${HOST}/images/product/aaa1.jpg`]);
  assert.deepEqual(r.hermanos.map((h) => h.url).filter((u) => u.includes('cg85550')), []);
});

test('una imagen completa dentro del enlace a otro producto tampoco entra', () => {
  // Si el proveedor cambiara la miniatura por la foto completa, sigue siendo del otro.
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.abrirEnlace('/producto/71552-cg85550');
  a.verImagen({ src: IMG('ajena'), alt: 'Cartera cruzada CG85550' });
  a.cerrarEnlace();
  assert.deepEqual(a.resultado().fotos, []);
});

test('una miniatura suelta, fuera de todo enlace, no es foto del producto', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.verImagen({ src: THUMB('suelta'), alt: '' });
  assert.deepEqual(a.resultado().fotos, []);
});

test('una imagen dentro del enlace de un color hermano no es de esta ficha', () => {
  // Si algún día un swatch llevara una imagen, sería DEL HERMANO: colgársela a esta
  // variante le pondría la foto del color equivocado.
  const a = new AcumuladorFicha(`${HOST}/producto/62596-cg32230`);
  a.abrirEnlace('/producto/62600-cg32230');
  a.verImagen({ src: IMG('hermana') });
  a.verTexto('(9) Azul');
  a.cerrarEnlace();

  const r = a.resultado();
  assert.deepEqual(r.fotos, []);
  assert.deepEqual(r.hermanos[0].fotos, []);
});

// --- Varias fotos en la galería ---

/**
 * Una galería de seis fotos: la columna de miniaturas las lista una por `<li>` y el slider
 * las repite. NO SE PUDO VERIFICAR CONTRA UNA FICHA REAL: las 13 fichas medidas el
 * 2026-12-15 traían una sola foto, así que esto reproduce la estructura de `ul.product-thumbs`
 * con más de un `<li>`, no una página bajada.
 */
function galeriaDeSeis(): AcumuladorFicha {
  const a = new AcumuladorFicha(`${HOST}/producto/66217-8735032`);
  a.verColorActual('(3) Negro');

  const galeria = ['696085d0', '6f8803f2', '01e21115', '98a85f1c', 'f7ee423e', '4dbf44e7'].map(IMG);
  for (const src of galeria) a.verImagen({ src, alt: '' });
  for (const src of galeria) a.verImagen({ src, alt: 'Cartera 8735032, Negro' });

  return a;
}

test('todas las fotos de la galería entran, sin repetirse', () => {
  const { fotos } = galeriaDeSeis().resultado();
  assert.equal(fotos.length, 6);
  assert.equal(new Set(fotos).size, fotos.length);
});

test('la foto principal queda PRIMERA, que es la portada de la variante', () => {
  // `vincularImagen` guarda `orden`, y el índice 0 es la foto que la grilla muestra.
  assert.equal(galeriaDeSeis().resultado().fotos[0], `${HOST}/images/product/696085d0.jpg`);
});

test('las seis fotos van al color de la ficha, normalizadas', () => {
  const [color] = fotosPorColor(galeriaDeSeis().resultado());
  assert.equal(color.sku, '8735032-3');
  assert.equal(color.fotos.length, 6);
  for (const f of color.fotos) assert.ok(!f.includes(':443'), f);
});

// --- Reglas transversales ---

test('la ficha no se toma a sí misma como hermana', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.abrirEnlace('/producto/71163-cg85700');
  a.cerrarEnlace();
  assert.deepEqual(a.resultado().hermanos, []);
});

test('el título de otro código no aporta color', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.verMeta('og:title', 'Producto: CG99999 (3) NEGRO');
  assert.equal(a.resultado().colorOrigen, null);
});

test('el <title> sirve de respaldo si no hay og:title', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.verTitulo('Producto: CG85700 (3) NEGRO');
  assert.equal(a.resultado().colorOrigen, '(3) NEGRO');
});

test('las imágenes fuera de la ruta del proveedor se ignoran', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71803-cg86003`);
  a.verImagen({ src: `${HOST}/static/logo.png`, alt: '' });
  a.verImagen({ src: null, alt: '' });
  assert.deepEqual(a.resultado().fotos, []);
});

test('un hermano sin nombre de color entra igual, con color nulo', () => {
  // Es preferible una variante que alguien tiene que nombrar a mano, a perder el
  // color entero en silencio.
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.abrirEnlace('/producto/71301-cg85700');
  a.cerrarEnlace();
  assert.deepEqual(a.resultado().hermanos, [
    { url: `${HOST}/producto/71301-cg85700`, colorOrigen: null, fotos: [] },
  ]);
});

test('un hermano cuyo enlace no lleva imagen queda con la lista de fotos vacía, no rota', () => {
  // El bloque de colores emite un `<a>` con la miniatura y otro con el texto: el
  // segundo no tiene imagen y no puede dejar la foto en `undefined`.
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.abrirEnlace('/producto/71301-cg85700');
  a.verTexto('(T) MARRON CLARO');
  a.cerrarEnlace();
  assert.deepEqual(a.resultado().hermanos[0].fotos, []);
});

// --- A qué variante va cada foto ---

test('fotosPorColor reparte la galería propia y las fotos de cada hermano', () => {
  /**
   * EL BUG QUE ESTA FUNCIÓN CIERRA: sólo el color de la ficha visitada recibía fotos.
   * Los hermanos entraban como variantes y se quedaban vacíos, porque su ficha nunca se
   * visita — la saltea el corte por código de §7.4. Se veían los colores, sin imagen.
   */
  const ficha = cg32230().resultado();
  // Las fotos de los hermanos salen de SU ficha (`traerFotosDeHermanos`), no de esta página.
  ficha.hermanos[0].fotos = [`${HOST}/images/product/bbb2.jpg`];
  ficha.hermanos[1].fotos = [`${HOST}/images/product/ccc3.jpg`, `${HOST}/images/product/ddd4.jpg`];

  assert.deepEqual(fotosPorColor(ficha), [
    { sku: 'CG32230-3', fotos: [`${HOST}/images/product/aaa1.jpg`] },
    { sku: 'CG32230-9', fotos: [`${HOST}/images/product/bbb2.jpg`] },
    { sku: 'CG32230-P', fotos: [`${HOST}/images/product/ccc3.jpg`, `${HOST}/images/product/ddd4.jpg`] },
  ]);
});

test('fotosPorColor usa el MISMO SKU que registra la variante', () => {
  // Si no coincidiera, la foto se vincularia a un SKU que no existe y el error
  // aparecería lejos de la causa.
  const ficha = cg32230().resultado();
  const propio = fotosPorColor(ficha)[0];
  assert.equal(propio.sku, skuDeOrigen(ficha.codigo, ficha.colorOrigen!));
});

test('fotosPorColor saltea un color sin nombre: no hay SKU donde colgar la foto', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.abrirEnlace('/producto/71301-cg85700');
  a.cerrarEnlace();
  const ficha = a.resultado();
  ficha.hermanos[0].fotos = [`${HOST}/images/product/huerfana.jpg`];
  assert.deepEqual(fotosPorColor(ficha), []);
});

test('fotosPorColor saltea un color cuyo nombre no da SKU, sin lanzar', () => {
  // `skuDeOrigen` lanza si del color no queda nada slugificable. Un color roto no puede
  // tumbar la ficha entera: el producto ya se registró.
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.abrirEnlace('/producto/71301-cg85700');
  a.verTexto('...');
  a.cerrarEnlace();
  const ficha = a.resultado();
  ficha.hermanos[0].fotos = [`${HOST}/images/product/bbb2.jpg`];
  assert.doesNotThrow(() => fotosPorColor(ficha));
  assert.deepEqual(fotosPorColor(ficha), []);
});

test('fotosPorColor no inventa una entrada para un color sin fotos', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.verMeta('og:title', 'Producto: CG85700 (3) NEGRO');
  a.abrirEnlace('/producto/71301-cg85700');
  a.verTexto('(T) MARRON CLARO');
  a.cerrarEnlace();
  // El propio tampoco tiene galeria en este HTML: la lista queda vacia.
  assert.deepEqual(fotosPorColor(a.resultado()), []);
});

// --- Cuántas fotos le tocaron a cada color ---

/**
 * POR QUÉ ESTOS TESTS EXISTEN, y por qué la función que prueban vive acá.
 *
 * La cuenta de fotos por color es la que decide con qué color NACE un producto
 * (`registrarFicha` ordena las variantes del alta por ella). Vivía como una clausura
 * dentro del `POST` de `/api/scrape/ficha`, o sea sin un solo test que la tocara: los de
 * `registrar.test.ts` inyectan `cantidadDeFotos` a mano y nunca llegan al cálculo.
 *
 * Y la falla que eso dejaba pasar era silenciosa. Si el SKU con el que se busca no
 * coincidiera con el que armó `fotosPorColor`, todos los colores contarían 0, empatarían,
 * y el orden caería de nuevo al alfabeto — exactamente el comportamiento que esta función
 * existe para reemplazar — sin que nada se pusiera en rojo.
 */

/**
 * El color propio con SEIS fotos y un hermano con UNA.
 *
 * Las cuentas tienen que ser DISTINTAS entre colores: si todos tuvieran la misma, una
 * implementación que devolviera siempre la primera entrada del reparto pasaría igual.
 */
function m8735032ConHermano(): FichaExtraida {
  const a = galeriaDeSeis();
  a.abrirEnlace('/producto/66300-8735032');
  a.verTexto('(T) MARRON CLARO');
  a.cerrarEnlace();
  const ficha = a.resultado();
  ficha.hermanos[0].fotos = [`${HOST}/images/product/hermana.jpg`];
  return ficha;
}

test('cada color cuenta SUS fotos, no las del primero del reparto', () => {
  const ficha = m8735032ConHermano();
  const porColor = fotosPorColor(ficha);

  assert.equal(cuantasFotosDeColor(ficha, porColor, ficha.colorOrigen), 6);
  assert.equal(cuantasFotosDeColor(ficha, porColor, ficha.hermanos[0].colorOrigen), 1);
});

test('la cuenta usa el MISMO SKU con el que se reparten las fotos', () => {
  /**
   * Es la precondición de todo lo demás. Se compara contra el reparto y no contra un
   * literal a propósito: un SKU que se calculara por otro camino podría dejar de
   * coincidir sin que ningún otro test lo notara.
   */
  const ficha = m8735032ConHermano();
  const porColor = fotosPorColor(ficha);

  for (const entrada of porColor) {
    const color = [ficha.colorOrigen, ...ficha.hermanos.map((h) => h.colorOrigen)].find(
      (c) => c && skuDeOrigen(ficha.codigo, c) === entrada.sku
    );
    assert.equal(cuantasFotosDeColor(ficha, porColor, color ?? null), entrada.fotos.length, entrada.sku);
  }
});

test('un color que no está en el reparto cuenta cero', () => {
  // Un hermano que el proveedor lista con el nombre pero sin fotos: `fotosPorColor`
  // no le abre entrada porque no hay foto que colgarle, y contarlo tiene que dar 0 y no
  // reventar buscando una entrada que no existe.
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.verMeta('og:title', 'Producto: CG85700 (3) NEGRO');
  a.verImagen({ src: IMG('aaa1'), alt: '' });
  a.abrirEnlace('/producto/71301-cg85700');
  a.verTexto('(T) MARRON CLARO');
  a.cerrarEnlace();

  const ficha = a.resultado();
  const porColor = fotosPorColor(ficha);
  assert.equal(cuantasFotosDeColor(ficha, porColor, '(T) MARRON CLARO'), 0);
  // El propio sí está: así se ve que el 0 es del color y no de la función entera.
  assert.equal(cuantasFotosDeColor(ficha, porColor, ficha.colorOrigen), 1);
});

test('un color nulo cuenta cero', () => {
  // Sin color no hay SKU, así que `registrarFicha` tampoco crea la variante: lo cuenta
  // en `coloresSinNombre`. No hay nada que ordenar y no hay nada que buscar.
  const ficha = cg32230().resultado();
  assert.equal(cuantasFotosDeColor(ficha, fotosPorColor(ficha), null), 0);
});

test('un color del que no sale SKU cuenta cero, sin lanzar', () => {
  /**
   * `skuDeOrigen` lanza cuando del color no queda nada slugificable. Es el camino que la
   * clausura vieja tapaba con un `catch` mudo, y el único que puede llegar acá con un
   * error: si en vez de devolver 0 propagara, la ficha entera se iría a `scrape_errores`
   * por un color roto, cuando el producto igual se puede registrar sin él.
   */
  const ficha = cg32230().resultado();
  const porColor = fotosPorColor(ficha);
  assert.doesNotThrow(() => cuantasFotosDeColor(ficha, porColor, '...'));
  assert.equal(cuantasFotosDeColor(ficha, porColor, '...'), 0);
});

test('correr la misma ficha dos veces da exactamente lo mismo', () => {
  // Es la precondicion de §7.5: sin salida determinista, el `git diff --exit-code`
  // que verifica la idempotencia no puede funcionar.
  assert.deepEqual(cg32230().resultado(), cg32230().resultado());
});

test('una URL que no es ficha se rechaza al construir', () => {
  assert.throws(() => new AcumuladorFicha(`${HOST}/lanzamientos/?lz=2026-07-16`), /ficha/i);
});

// --- Las medidas ---

/**
 * Los casos salen de HTML REAL, bajado y medido el 2026-08-12 sobre ocho fichas del
 * proveedor. La estructura es siempre la misma tabla de dos celdas:
 *
 *   <td><span>Medidas: ( alto x largo x ancho ):</span></td>
 *   <td>21 x 29 x 14cm</td>
 *
 * LAS OCHO TRAEN MEDIDAS, y la extracción se verificó contra esos ocho HTML: las nueve
 * páginas guardadas dan el valor correcto. Que el campo sea nullable es una falla
 * segura, no un caso observado: si mañana una ficha no las trae, entra sin descripción
 * en vez de tumbar la importación de la tanda.
 *
 * El texto de la etiqueta NO se toma del proveedor. Él escribe `Medidas:`, con
 * espacios sueltos dentro del paréntesis y sin espacio antes de `cm`. Lo que se
 * guarda es la redacción del catálogo, que es la que ve el cliente.
 */
function conMedidas(
  valor: string,
  etiqueta = '\n     Medidas: ( alto x largo x ancho ):\n    '
): AcumuladorFicha {
  const a = new AcumuladorFicha(`${HOST}/producto/70415-cg85398`);
  a.verMeta('og:title', 'Producto: CG85398 (3) NEGRO');

  // El texto de la etiqueta viene dentro de un <span>, no pegado al <td>.
  a.abrirCelda();
  a.verTextoCelda(etiqueta);
  a.cerrarCelda();

  a.abrirCelda();
  a.verTextoCelda(`\n     ${valor}                    `);
  a.cerrarCelda();

  return a;
}

/**
 * LAS DOS ETIQUETAS DEL PROVEEDOR, y este test existe por un bug que costó 427 productos.
 *
 * El regex era `/^\s*medidas\s*:/i`, o sea que exigía el `:` pegado a la palabra. Las ocho
 * fichas que se midieron el 2026-08-12 escribían `Medidas: ( alto x largo x ancho ):` y
 * pasaban; la otra forma del proveedor —`Medidas aprox. (alto x largo x ancho):`— no, y es
 * la MAYORITARIA. Medido el 2026-08-19 sobre lo importado de lanzamientos: 427 sin
 * descripción contra 31 con ella, y las dos fichas comparadas traían las medidas en el mismo
 * marcado. La única diferencia era la palabra `aprox.`.
 *
 * El comentario que estaba al lado del regex ya decía lo correcto —«basta con la palabra: la
 * llave es el orden»— y el regex no lo implementaba. Ahora sí.
 */
test('las dos etiquetas del proveedor dan medidas', () => {
  for (const etiqueta of [
    'Medidas: ( alto x largo x ancho ):',
    'Medidas aprox. (alto x largo x ancho):',
    '\n   MEDIDAS APROX. (ALTO X LARGO X ANCHO):  ',
    'Medidas ( alto x largo x ancho )',
  ]) {
    assert.equal(
      conMedidas('21 x 29 x 14cm', etiqueta).resultado().medidas,
      'Medidas aprox. (alto x largo x ancho): 21 x 29 x 14 cm',
      etiqueta
    );
  }
});

test('una celda que sólo empieza parecido no arrastra el valor de al lado', () => {
  // `\b` corta en el límite de palabra: `Medidasx` no es la etiqueta. Y si alguna colara,
  // `normalizarMedidas` devuelve `null` ante un valor que no son medidas: falla segura.
  assert.equal(conMedidas('21 x 29 x 14cm', 'Medidasx del envase:').resultado().medidas, null);
  assert.equal(conMedidas('21 x 29 x 14cm', 'Peso aproximado:').resultado().medidas, null);
});

test('las medidas salen de la celda que sigue a la etiqueta', () => {
  assert.equal(
    conMedidas('21 x 29 x 14cm').resultado().medidas,
    'Medidas aprox. (alto x largo x ancho): 21 x 29 x 14 cm'
  );
});

test('la unidad se separa del número y el separador se normaliza', () => {
  // El proveedor escribe `14cm` pegado. Sin esto, la ficha publica muestra el
  // literal del origen y no el castellano del catalogo.
  assert.equal(
    conMedidas('18 X 27 X 8cm').resultado().medidas,
    'Medidas aprox. (alto x largo x ancho): 18 x 27 x 8 cm'
  );
});

test('una ficha sin la tabla de medidas no las inventa', () => {
  // `null`, no una cadena vacia: la ficha publica pregunta por la descripcion para
  // decidir si dibuja el parrafo, asi que un '' le dejaria un bloque en blanco.
  assert.equal(cg32230().resultado().medidas, null);
});

test('una celda con valor pero sin etiqueta antes no es una medida', () => {
  /**
   * La pagina tiene TRES tablas. `#other-colors-tbl` lista los colores hermanos, y
   * sus celdas pasan por el mismo handler. Sin la etiqueta como llave, el nombre de
   * un color terminaria en la descripcion del producto.
   */
  const a = new AcumuladorFicha(`${HOST}/producto/70415-cg85398`);
  a.abrirCelda();
  a.verTextoCelda('(3) NEGRO');
  a.cerrarCelda();
  assert.equal(a.resultado().medidas, null);
});

test('la etiqueta sin un valor con números detrás no deja medidas a medias', () => {
  // Si el proveedor deja la celda vacia, la etiqueta sola no dice nada: mejor sin
  // descripcion que con «Medidas aprox. (alto x largo x ancho):» y nada despues.
  const a = conMedidas('   ');
  assert.equal(a.resultado().medidas, null);
});

test('la primera tabla de medidas gana', () => {
  // Misma regla que el titulo y que la foto del hermano: si apareciera una segunda,
  // pisar la primera daria un dato equivocado en vez de un error.
  const a = conMedidas('21 x 29 x 14cm');
  a.abrirCelda();
  a.verTextoCelda('Medidas: ( alto x largo x ancho ):');
  a.cerrarCelda();
  a.abrirCelda();
  a.verTextoCelda('99 x 99 x 99cm');
  a.cerrarCelda();
  assert.equal(a.resultado().medidas, 'Medidas aprox. (alto x largo x ancho): 21 x 29 x 14 cm');
});

test('las medidas no rompen el determinismo de la ficha', () => {
  // Misma precondicion de §7.5 que el test de arriba, ahora con el campo nuevo.
  assert.deepEqual(conMedidas('21 x 29 x 14cm').resultado(), conMedidas('21 x 29 x 14cm').resultado());
});

// --------------------------------------------------------------------------
// El asterisco del proveedor en el titulo (medido el 2026-08-27)
// --------------------------------------------------------------------------

/**
 * EL BUG QUE ESTOS TESTS CIERRAN, y costo 17 productos sin variantes ni fotos.
 *
 * Los productos de outlet traen el titulo con un ASTERISCO entre el codigo y el color:
 * `Producto: 0031688 *(O8) NARANJA/LIL`, contra el `Producto: CG85700 (3) NEGRO` de los
 * demas. El regex del titulo exigia que despues del codigo viniera el parentesis, asi que
 * no reconocia ninguno de esos y `colorOrigen` quedaba en null.
 *
 * Y a partir de ahi la cascada era silenciosa: sin color no hay SKU, sin SKU
 * `registrarFicha` no crea la variante, y `fotosPorColor` descarta las fotos de la galeria
 * porque no hay donde colgarlas. El producto entraba SIN variantes y SIN fotos, y el unico
 * aviso —`coloresSinNombre`— no lo miraba nadie.
 */

test('el asterisco entre el codigo y el color no rompe el titulo', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/65745-0031688`);
  a.verMeta('og:title', 'Producto: 0031688 *(O8) NARANJA/LIL');
  a.verImagen({ src: IMG('out1'), alt: '' });

  const r = a.resultado();
  assert.equal(r.colorOrigen, '(O8) NARANJA/LIL', 'el asterisco no es parte del color');
  // Sin el `:443`: `normalizarUrl` le saca el puerto por defecto, igual que en los
  // casos de arriba. El proveedor lo sirve con puerto, nosotros lo guardamos sin.
  assert.deepEqual(r.fotos, [`${HOST}/images/product/out1.jpg`]);
});

test('con el asterisco, la foto de la galeria llega con su SKU', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/65745-0031688`);
  a.verMeta('og:title', 'Producto: 0031688 *(O8) NARANJA/LIL');
  a.verImagen({ src: IMG('out1'), alt: '' });

  // Es el paso que se perdia: sin color, `fotosPorColor` devolvia [] y nadie pedia la foto.
  const porColor = fotosPorColor(a.resultado());
  assert.equal(porColor.length, 1);
  assert.equal(porColor[0]?.sku, '0031688-O8');
  assert.deepEqual(porColor[0]?.fotos, [`${HOST}/images/product/out1.jpg`]);
});

test('los codigos de color reales del outlet entran, con guion y con varios digitos', () => {
  /**
   * Fichas y titulos medidos el 2026-08-27, los tres de productos que quedaron sin foto.
   *
   * La URL va con su codigo REAL y no una generica: `colorDesdeTitulo` exige que el codigo
   * del titulo coincida con el de la URL —para no colgarle a una variante el color de otro
   * producto si el proveedor cambia la plantilla— asi que una URL de mentira devuelve null
   * por el motivo equivocado y el test no probaria nada.
   */
  for (const [ficha, titulo, color] of [
    ['63135-0020894', 'Producto: 0020894 *(1-18) GRIS OSC.', '(1-18) GRIS OSC.'],
    ['71678-0030074', 'Producto: 0030074 *(V) LILA CLARO', '(V) LILA CLARO'],
    ['18730-4729607', 'Producto: 4729607 *(3) NEGRO', '(3) NEGRO'],
  ] as const) {
    const a = new AcumuladorFicha(`${HOST}/producto/${ficha}`);
    a.verMeta('og:title', titulo);
    assert.equal(a.resultado().colorOrigen, color, titulo);
  }
});

test('el titulo sin asterisco sigue funcionando igual', () => {
  const a = new AcumuladorFicha(`${HOST}/producto/71163-cg85700`);
  a.verMeta('og:title', 'Producto: CG85700 (3) NEGRO');
  assert.equal(a.resultado().colorOrigen, '(3) NEGRO');
});

/**
 * NO se acepta cualquier basura entre el codigo y el parentesis, solo el asterisco.
 *
 * Un `[^(]*` habria pasado estos tres y de paso cualquier titulo que el proveedor rediseñe
 * mañana, dando un color equivocado en vez de un aviso. Lo que no se reconoce tiene que
 * seguir dando `null`: eso es lo que `coloresSinNombre` cuenta.
 */
test('sigue sin reconocer un titulo que no es el del proveedor', () => {
  for (const titulo of [
    'Producto: 0031688 SIN PARENTESIS',
    'Producto: 0031688 -(O8) NARANJA',
    'Otra cosa: 0031688 *(O8) NARANJA',
  ]) {
    // La URL es la buena: lo unico que cambia es el titulo, asi que el `null` sale del
    // formato y no de la guarda que compara los codigos.
    const a = new AcumuladorFicha(`${HOST}/producto/65745-0031688`);
    a.verMeta('og:title', titulo);
    assert.equal(a.resultado().colorOrigen, null, titulo);
  }
});
