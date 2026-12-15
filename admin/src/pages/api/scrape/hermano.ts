import type { APIRoute } from 'astro';

import { cuerpoJson, json, soloPost } from '../../../lib/http.ts';
import { extraerFicha } from '../../../lib/scrape/ficha.ts';
import { esHermanoPedible } from '../../../lib/scrape/hermanos.ts';

/**
 * Las fotos de UN color hermano (SPEC-etapa2 §7.2, §7.3).
 *
 * EXISTE PORQUE EL BLOQUE DE COLORES YA NO TRAE IMAGEN (rediseño del 2026-12-15): la foto de
 * un hermano sólo está en SU ficha. Pedirlas todas desde `/api/scrape/ficha` costaría 1 + N
 * fichas parseadas en una invocación, y §7.3 midió un margen de CPU de ~5× que prohíbe más
 * de UNA. Por eso el navegador pide cada hermano por separado, de a uno y con la cortesía de
 * §7.4, igual que ya sube las imágenes una por una.
 *
 * **Una ficha por invocación, y NADA se escribe**: la variante ya la registró
 * `/api/scrape/ficha`; esto sólo devuelve las URLs. Quien las sube es `/api/scrape/imagen`.
 *
 * NO ES UN PROXY ABIERTO: la URL tiene que ser una ficha del proveedor Y del mismo modelo
 * que `codigo` (`esHermanoPedible`). Y si el proveedor redirige a una ficha de otro modelo,
 * se descarta: las fotos de otro producto no se le cuelgan a este.
 */

interface Peticion {
  url?: string;
  /** El modelo al que pertenece el hermano. */
  codigo?: string;
}

export const POST: APIRoute = async ({ request }) => {
  const datos = await cuerpoJson<Peticion>(request);
  if (!datos?.url) return json({ error: 'Falta la URL de la ficha del hermano.' }, 400);
  if (!datos.codigo) return json({ error: 'Falta el código del modelo.' }, 400);
  if (!esHermanoPedible(datos.url, datos.codigo)) {
    return json({ error: 'La URL no es una ficha del mismo modelo en el proveedor.' }, 403);
  }

  try {
    const ficha = await extraerFicha(datos.url);
    if (ficha.codigo.toUpperCase() !== datos.codigo.trim().toUpperCase()) {
      return json({ error: `La ficha es de ${ficha.codigo}, no de ${datos.codigo}.` }, 200);
    }
    return json({ fotos: ficha.fotos });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 200);
  }
};

export const ALL: APIRoute = () => soloPost();
