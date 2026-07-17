import { createAdminClient } from "../_shared/supabase.ts";

const BUCKET = "photo-strips";
const RETENTION_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Método no permitido." }, { status: 405 });
  }

  const expectedToken = Deno.env.get("PUZZLECAM_CLEANUP_TOKEN");
  if (!expectedToken || request.headers.get("x-cleanup-token") !== expectedToken) {
    return Response.json({ error: "Token de limpieza inválido." }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const cutoff = Date.now() - RETENTION_MS;
    let offset = 0;
    const expiredPaths: string[] = [];

    while (true) {
      const { data, error } = await supabase.storage.from(BUCKET).list("", {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: "created_at", order: "asc" },
      });
      if (error) throw error;

      for (const object of data ?? []) {
        if (object.created_at && new Date(object.created_at).getTime() <= cutoff) {
          expiredPaths.push(object.name);
        }
      }

      if (!data || data.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    for (let index = 0; index < expiredPaths.length; index += PAGE_SIZE) {
      const batch = expiredPaths.slice(index, index + PAGE_SIZE);
      const { error } = await supabase.storage.from(BUCKET).remove(batch);
      if (error) throw error;
    }

    return Response.json({ deleted: expiredPaths.length });
  } catch (error) {
    console.error("cleanup-strips", error);
    return Response.json({ error: "No se pudo limpiar el almacenamiento." }, { status: 500 });
  }
});
