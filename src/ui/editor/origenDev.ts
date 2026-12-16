/** Comprueba que la cabecera `Origin` de una petición de escritura coincida con el `Host` del servidor local. */
export function esOrigenPermitido(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.host === host;
  } catch {
    return false;
  }
}
