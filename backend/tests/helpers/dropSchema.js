/**
 * DROP SCHEMA ... CASCADE per la pulizia dei test di integrazione, con ritentativi sul
 * deadlock (40P01): scritture fire-and-forget appena partite (es. audit log di una richiesta)
 * possono ancora tenere lock sulle tabelle del tenant mentre l'afterAll lo elimina.
 */
export async function dropSchema(client, schema, { attempts = 5, delayMs = 200 } = {}) {
  for (let i = 1; ; i++) {
    try {
      await client.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE;`);
      return;
    } catch (e) {
      if (i >= attempts || !String(e?.message || '').includes('40P01')) throw e;
      await new Promise((r) => setTimeout(r, delayMs * i));
    }
  }
}
