import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { FichaExtraida } from './extractor.ts';
import { esHermanoPedible, hermanosPendientes } from './hermanos.ts';

const HOST = 'https://www.chenson.com.py';

function fichaConHermanos(): FichaExtraida {
  return {
    codigo: 'CG32230',
    url: `${HOST}/producto/62596-cg32230`,
    colorOrigen: '(3) Negro',
    fotos: [`${HOST}/images/product/negro.jpg`],
    hermanos: [
      { url: `${HOST}/producto/62600-cg32230`, colorOrigen: '(9) Azul', fotos: [] },
      { url: `${HOST}/producto/64153-cg32230`, colorOrigen: '(P) Rosado', fotos: [] },
    ],
    medidas: null,
  };
}

test('hermanosPendientes: cada hermano con color sale con su SKU y la URL de SU ficha', () => {
  assert.deepEqual(hermanosPendientes(fichaConHermanos()), [
    { sku: 'CG32230-9', url: `${HOST}/producto/62600-cg32230` },
    { sku: 'CG32230-P', url: `${HOST}/producto/64153-cg32230` },
  ]);
});

test('hermanosPendientes: no incluye a los que ya traen fotos ni a los que no tienen color', () => {
  const base = fichaConHermanos();
  base.hermanos[0].fotos = [`${HOST}/images/product/ya.jpg`];
  base.hermanos[1].colorOrigen = null;

  // Sin color no hay SKU donde colgar la foto: pedirla sería un viaje al proveedor en vano.
  assert.deepEqual(hermanosPendientes(base), []);
});

test('hermanosPendientes: un color del que no sale SKU se saltea sin lanzar', () => {
  const base = fichaConHermanos();
  base.hermanos[0].colorOrigen = '   ';

  assert.deepEqual(
    hermanosPendientes(base).map((h) => h.sku),
    ['CG32230-P']
  );
});

test('hermanosPendientes: dos hermanos con el mismo SKU se piden una sola vez', () => {
  const base = fichaConHermanos();
  base.hermanos[1].colorOrigen = '(9) Azul';

  assert.deepEqual(
    hermanosPendientes(base).map((h) => h.url),
    [`${HOST}/producto/62600-cg32230`]
  );
});

test('hermanosPendientes: sin hermanos no hay nada que pedir', () => {
  assert.deepEqual(hermanosPendientes({ ...fichaConHermanos(), hermanos: [] }), []);
});

test('hermanosPendientes: no muta la ficha que recibe', () => {
  const base = fichaConHermanos();
  const copia = structuredClone(base);
  hermanosPendientes(base);
  assert.deepEqual(base, copia);
});

test('esHermanoPedible: sólo una ficha del proveedor y del MISMO modelo', () => {
  assert.equal(esHermanoPedible(`${HOST}/producto/62600-cg32230`, 'CG32230'), true);
  // El código se compara sin distinguir mayúsculas, igual que en el resto del scrape.
  assert.equal(esHermanoPedible(`${HOST}/producto/62600-cg32230`, 'cg32230'), true);
});

test('esHermanoPedible: no es un proxy abierto', () => {
  // Otro modelo del mismo proveedor.
  assert.equal(esHermanoPedible(`${HOST}/producto/71803-cg86003`, 'CG32230'), false);
  // Otro host, aunque la ruta sea de ficha.
  assert.equal(esHermanoPedible('https://ejemplo.com/producto/62600-cg32230', 'CG32230'), false);
  // Una página del proveedor que no es una ficha.
  assert.equal(esHermanoPedible(`${HOST}/lanzamientos/?lz=2026-07-16`, 'CG32230'), false);
  assert.equal(esHermanoPedible('no es una url', 'CG32230'), false);
});
