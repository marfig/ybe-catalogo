/**
 * Las fotos de los colores hermanos (SPEC-etapa2 §7.2, §7.3, §7.4).
 *
 * POR QUÉ EXISTE. Hasta el rediseño del 2026-12-15 el bloque de colores de una ficha traía
 * la foto de cada hermano —el mismo archivo de 600×600 que sirve su ficha—, así que visitar
 * UNA ficha por modelo alcanzaba. Ahora cada hermano es un punto de color con su nombre y
 * sin imagen, y la única fuente de su foto es SU propia ficha.
 *
 * POR QUÉ NO LAS PIDE EL SERVIDOR. §7.3 midió que el margen de CPU es ~5× y prohíbe parsear
 * varias fichas en un mismo request. Entonces el reparto es el mismo que con las imágenes:
 *
 *   1. `/api/scrape/ficha` (y la reposición) parsea UNA ficha y devuelve, además de las
 *      fotos que ya tiene, la lista de hermanos que todavía no tienen foto
 *      (`hermanosPendientes`).
 *   2. El navegador pide a `/api/scrape/hermano`, de a uno y con la cortesía de §7.4, la
 *      ficha de cada pendiente (ver `traerFotos` en `scripts/fotos.ts`).
 *
 * Todo lo de este archivo es puro: corre bajo `node --test` sin `HTMLRewriter` ni `fetch`.
 */
import type { FichaExtraida } from './extractor.ts';
import { esDelOrigen } from './ficha.ts';
import { esFichaDelMismoModelo, skuDeOrigen } from './origen.ts';

/** Un color hermano al que todavía le faltan las fotos: la variante y la ficha donde están. */
export interface HermanoPendiente {
  sku: string;
  url: string;
}

/**
 * Los hermanos a los que hay que pedirles la ficha para conocer sus fotos.
 *
 * No entran los que ya traen fotos ni los que no tienen color: sin color no hay SKU
 * (`skuDeOrigen`) y `fotosPorColor` descartaría la foto, así que el pedido sería en vano.
 * Tampoco se repite un SKU: dos enlaces al mismo color son una sola variante.
 */
export function hermanosPendientes(ficha: FichaExtraida): HermanoPendiente[] {
  const vistos = new Set<string>();
  const salida: HermanoPendiente[] = [];

  for (const hermano of ficha.hermanos) {
    if (hermano.fotos.length > 0) continue;
    if (!hermano.colorOrigen) continue;

    let sku: string;
    try {
      sku = skuDeOrigen(ficha.codigo, hermano.colorOrigen);
    } catch {
      // Un color del que no sale SKU tampoco generó variante: no hay dónde colgar la foto.
      continue;
    }

    if (vistos.has(sku)) continue;
    vistos.add(sku);
    salida.push({ sku, url: hermano.url });
  }

  return salida;
}

/**
 * ¿Esta URL se puede pedir como ficha de un hermano de `codigo`?
 *
 * ES LA GUARDA DE `/api/scrape/hermano`, que hace un `fetch` a una URL que manda el
 * navegador: sin ella sería un proxy abierto. Sólo pasa una ficha del proveedor Y del mismo
 * modelo, que es exactamente lo que `hermanosPendientes` le puede haber entregado.
 */
export function esHermanoPedible(url: string, codigo: string): boolean {
  return esDelOrigen(url) && esFichaDelMismoModelo(url, codigo);
}
