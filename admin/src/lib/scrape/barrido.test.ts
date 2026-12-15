import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AVANCE_INICIAL,
  interpretarPostDeBarrido,
  continuarDespuesDe,
  pideCatalogoViejo,
  porcentaje,
  restoDelBarrido,
  revisados,
  sumar,
  textoDeBarrido,
} from './barrido.ts';

const avanceDe = (...presencias: Array<'presente' | 'ausente' | 'indeterminado'>) =>
  presencias.reduce((a, p) => sumar(a, p), { ...AVANCE_INICIAL, total: 10 });

test('suma cada respuesta en su columna', () => {
  const a = avanceDe('presente', 'presente', 'ausente', 'indeterminado');

  assert.equal(a.presentes, 2);
  assert.equal(a.ausentes, 1);
  assert.equal(a.indeterminados, 1);
  assert.equal(revisados(a), 4);
});

test('no muta el avance que recibe', () => {
  const antes = { ...AVANCE_INICIAL, total: 10 };
  sumar(antes, 'ausente');
  assert.equal(antes.ausentes, 0);
});

test('el porcentaje cuenta los indeterminados como recorridos', () => {
  /**
   * La barra mide CUÁNTO FALTA DEL RECORRIDO, no cuántas respuestas fueron útiles. Un
   * producto que no se pudo resolver ya se pidió y no se vuelve a pedir en esta
   * corrida: dejarlo afuera haría una barra que nunca llega al final.
   */
  assert.equal(porcentaje(avanceDe('indeterminado', 'indeterminado')), 20);
});

test('un total en cero no rompe la barra', () => {
  // Sin catálogo que barrer no hay division: sin este corte la barra desaparece con NaN.
  assert.equal(porcentaje(AVANCE_INICIAL), 0);
});

test('el renglón dice dónde está el recorrido y qué encontró', () => {
  const texto = textoDeBarrido(avanceDe('presente', 'ausente'));
  assert.match(texto, /2 de 10/);
  assert.match(texto, /1 dado de baja/);
});

test('los sin respuesta se nombran sólo si los hay', () => {
  /**
   * Un «0 sin respuesta» permanente enseña a ignorar el lugar donde después aparece el
   * aviso de verdad. Mismo criterio que los errores en `textoDeMarcha`.
   */
  assert.doesNotMatch(textoDeBarrido(avanceDe('presente')), /sin respuesta/);
  assert.match(textoDeBarrido(avanceDe('indeterminado')), /1 sin respuesta/);
});

test('el singular y el plural no se mezclan', () => {
  assert.match(textoDeBarrido(avanceDe('ausente')), /1 dado de baja/);
  assert.match(textoDeBarrido(avanceDe('ausente', 'ausente')), /2 dados de baja/);
});

test('sin bajas lo dice, en vez de callarse', () => {
  // Es el resultado bueno y el mas frecuente: un renglon que no lo nombra deja a quien
  // mira sin saber si el barrido reviso algo.
  assert.match(textoDeBarrido(avanceDe('presente', 'presente')), /ninguno dado de baja/i);
});

// --- Qué pide un POST a /barrido ---

test('la grilla manda una selección, no un cierre de corrida', () => {
  /**
   * EL BUG QUE ESTA FUNCIÓN CIERRA, reportado el 2026-08-12: se tildaban dos productos,
   * la pantalla decía «Se van a revisar 6».
   *
   * La decisión era `Number.isInteger(Number(form.get('scrapeId')))`, y `Number(null)`
   * es `0`, QUE ES UN ENTERO. Así que todo POST de la grilla —que no manda `scrapeId`—
   * se leía como «cerrá la corrida 0», redirigía, y la selección se perdía. La pantalla
   * caía a la cola automática y «Preguntar al proveedor» nunca revisó lo tildado.
   */
  assert.deepEqual(interpretarPostDeBarrido(null, ['7', '9']), {
    tipo: 'seleccion',
    ids: [7, 9],
  });
});

test('una selección vacía sigue siendo una selección', () => {
  // NO puede caer a la cola automatica: `barrido.astro` distingue por `null`, y una
  // seleccion vacia con la que alguien apreto el boton significa «cero productos»,
  // no «barreme el catalogo entero».
  assert.deepEqual(interpretarPostDeBarrido(null, []), { tipo: 'seleccion', ids: [] });
});

test('con scrapeId es un cierre de corrida', () => {
  assert.deepEqual(interpretarPostDeBarrido('42', []), { tipo: 'cerrar', scrapeId: 42 });
});

test('un scrapeId que no es un id no cierra nada', () => {
  // `''` importa: `Number('')` es 0, la misma trampa que `Number(null)`. Y no existe
  // ninguna corrida 0, asi que un 0 nunca es un cierre legitimo.
  for (const crudo of ['', '0', 'abc', '-1', '1.5']) {
    assert.equal(interpretarPostDeBarrido(crudo, ['3']).tipo, 'seleccion', `con ${JSON.stringify(crudo)}`);
  }
});

test('los ids que no son ids se descartan', () => {
  assert.deepEqual(interpretarPostDeBarrido(null, ['3', '', 'abc', '0', '-2', '8']), {
    tipo: 'seleccion',
    ids: [3, 8],
  });
});

/**
 * EL RESTO DE LA VUELTA.
 *
 * TERCERA VERSION de este calculo, y las dos anteriores fallaron por la misma razon de
 * fondo: intentaban derivar «cuanto falta» del estado de `productos`, y el barrido es una
 * rotacion. Despues de una corrida el catalogo queda tan barrible como estaba, asi que
 * cualquier cuenta derivada del estado da lo mismo siempre.
 *
 *   1. `contarBarribles() - cola.length` — dos constantes. Decia 1157 siempre.
 *   2. `revisado_en_origen IS NULL` — bajaba de verdad, pero una sola vez en la vida del
 *      catalogo. Llegaba a cero y no volvia a subir nunca.
 *
 * Ahora el pendiente entra YA CALCULADO contra la vuelta abierta (`vuelta.ts`), que es el
 * ancla que faltaba. Esta funcion solo decide que se dice.
 */
test('quedan productos para las proximas corridas de la vuelta', () => {
  const resto = restoDelBarrido({ aMano: false, pendientes: 1457, enLaCorrida: 300 });

  assert.deepEqual(resto, { tipo: 'resto', cuantos: 1157 });
});

test('EL RESTO BAJA DE UNA CORRIDA A LA OTRA', () => {
  // El test del bug original, ahora sobre la vuelta.
  const primera = restoDelBarrido({ aMano: false, pendientes: 1457, enLaCorrida: 300 });
  const segunda = restoDelBarrido({ aMano: false, pendientes: 1157, enLaCorrida: 300 });
  const tercera = restoDelBarrido({ aMano: false, pendientes: 857, enLaCorrida: 300 });

  assert.deepEqual(primera, { tipo: 'resto', cuantos: 1157 });
  assert.deepEqual(segunda, { tipo: 'resto', cuantos: 857 });
  assert.deepEqual(tercera, { tipo: 'resto', cuantos: 557 });
});

test('la corrida que cierra la vuelta lo dice', () => {
  /**
   * El final de una vuelta es corto: quedan 23 pendientes y la cola trae 23, no 300,
   * porque `proximosABarrer` filtra por la vuelta. Decirlo convierte el ultimo tramo en
   * algo que se termina, en vez de una corrida mas igual a todas.
   */
  const resto = restoDelBarrido({ aMano: false, pendientes: 23, enLaCorrida: 23 });

  assert.deepEqual(resto, { tipo: 'ultima' });
});

test('una vuelta que entra entera en una corrida tambien la cierra', () => {
  const resto = restoDelBarrido({ aMano: false, pendientes: 42, enLaCorrida: 42 });

  assert.deepEqual(resto, { tipo: 'ultima' });
});

test('sin nada para barrer no se anuncia nada', () => {
  const resto = restoDelBarrido({ aMano: false, pendientes: 0, enLaCorrida: 0 });

  assert.deepEqual(resto, { tipo: 'nada' });
});

test('una seleccion a mano no anuncia resto: quien tildo ya eligio', () => {
  /**
   * Y tampoco corre la vuelta: verificar tres productos tildados no es empezar a barrer
   * el catalogo. Eso lo decide `api/scrape/abrir.ts`, que solo abre vuelta para la cola
   * automatica.
   */
  const resto = restoDelBarrido({ aMano: true, pendientes: 1457, enLaCorrida: 3 });

  assert.deepEqual(resto, { tipo: 'nada' });
});

test('el resto nunca es negativo aunque los conteos lleguen desfasados', () => {
  /**
   * El pendiente y la cola salen de dos consultas distintas: entre una y otra puede entrar
   * un alta o una baja desde otra pestaña. Un resto negativo rendiria «quedan -4».
   */
  const resto = restoDelBarrido({ aMano: false, pendientes: 296, enLaCorrida: 300 });

  assert.deepEqual(resto, { tipo: 'ultima' });
});

/**
 * SEGUIR DESPUES DE UNA CORRIDA.
 *
 * El bug de usabilidad que esto cierra, reportado el 2026-09-10 con «una vez termine los
 * 300 como continuo?»: no habia respuesta en la pantalla. `correr()` deshabilita el boton
 * al empezar y `cerrar()` no lo vuelve a habilitar —solo `terminar()`, que es el camino de
 * error—, asi que al terminar bien la unica salida era recargar a mano.
 *
 * `automatico` NO ES DECORACION, y la primera version se equivoco feo. Decia en un
 * comentario que una seleccion tildada «no mueve la vuelta», y es falso: no la ABRE, pero
 * si hay una abierta y el producto tildado estaba pendiente, `marcar()` le escribe
 * `revisado_en_origen` y la cuenta baja igual. O sea que un chequeo puntual de tres
 * productos podia terminar anunciando «con esto se completo la vuelta».
 *
 * Que la cuenta baje esta BIEN —a esos productos se les pregunto de verdad— pero
 * atribuirle el final de la vuelta a quien tildo tres filas, no. Quien hace un chequeo
 * puntual no pidio barrer el catalogo y no tiene por que recibir su contabilidad.
 */
test('quedando pendientes, se ofrece seguir y se dice cuantos', () => {
  assert.deepEqual(continuarDespuesDe(857, { automatico: true }), {
    tipo: 'seguir',
    cuantos: 857,
  });
});

test('la vuelta completa se anuncia, no se ofrece seguir', () => {
  assert.deepEqual(continuarDespuesDe(0, { automatico: true }), { tipo: 'vuelta-completa' });
});

test('UNA SELECCION TILDADA NUNCA RECIBE LA CONTABILIDAD DE LA VUELTA', () => {
  /**
   * Ni con pendientes ni con la vuelta recien completada. El servidor manda el numero
   * igual —es un dato de la vuelta, no de la corrida— y es aca donde se decide que no le
   * corresponde a esta pantalla.
   */
  assert.deepEqual(continuarDespuesDe(857, { automatico: false }), { tipo: 'nada' });
  assert.deepEqual(continuarDespuesDe(0, { automatico: false }), { tipo: 'nada' });
});

test('sin vuelta abierta no hay nada que ofrecer', () => {
  assert.deepEqual(continuarDespuesDe(null, { automatico: true }), { tipo: 'nada' });
});

test('un pendiente que no es un numero no inventa un boton', () => {
  // El servidor puede responder un 500 con forma de JSON, o una version vieja del worker.
  // Tambien llega `null` cuando el cierre salio bien pero el conteo fallo: ver `cerrar.ts`.
  assert.deepEqual(continuarDespuesDe(undefined, { automatico: true }), { tipo: 'nada' });
  assert.deepEqual(continuarDespuesDe('857' as unknown as number, { automatico: true }), {
    tipo: 'nada',
  });
});

// --- La cola del catálogo viejo ---

test('pideCatalogoViejo sólo reconoce el valor exacto', () => {
  assert.equal(pideCatalogoViejo('catalogo-viejo'), true);
  for (const otro of [null, '', 'catalogo', 'CATALOGO-VIEJO', 'chenson']) {
    assert.equal(pideCatalogoViejo(otro), false, String(otro));
  }
});
