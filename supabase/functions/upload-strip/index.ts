import { corsHeaders, isAllowedOrigin } from "../_shared/cors.ts";
import { createAdminClient } from "../_shared/supabase.ts";

const BUCKET = "photo-strips";
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const LINK_LIFETIME_SECONDS = 24 * 60 * 60;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DOWNLOAD_PREFIXES = { strip: "puzzlecam-tira", single: "puzzlecam-foto" } as const;

function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: corsHeaders(request) });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return isAllowedOrigin(request)
      ? new Response("ok", { headers: corsHeaders(request) })
      : json(request, { error: "Origen no permitido." }, 403);
  }

  if (request.method !== "POST") return json(request, { error: "Método no permitido." }, 405);
  if (!isAllowedOrigin(request)) return json(request, { error: "Origen no permitido." }, 403);

  const expectedToken = Deno.env.get("PUZZLECAM_UPLOAD_TOKEN");
  if (!expectedToken || request.headers.get("x-puzzlecam-token") !== expectedToken) {
    return json(request, { error: "Token del kiosco inválido." }, 401);
  }

  try {
    const form = await request.formData();
    const stripId = form.get("strip_id");
    const mode = form.get("mode");
    const file = form.get("file");

    if (typeof stripId !== "string" || !UUID_PATTERN.test(stripId)) {
      return json(request, { error: "Identificador de tira inválido." }, 400);
    }
    if (typeof mode !== "string" || !(mode in DOWNLOAD_PREFIXES)) {
      return json(request, { error: "Modo de experiencia inválido." }, 400);
    }
    if (!(file instanceof File) || file.type !== "image/jpeg") {
      return json(request, { error: "La tira debe enviarse como JPEG." }, 400);
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return json(request, { error: "La tira supera el límite de 5 MB." }, 413);
    }

    const objectPath = `${stripId}.jpg`;
    const supabase = createAdminClient();
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(objectPath, file, { contentType: "image/jpeg", upsert: false });

    if (uploadError) {
      const { data: existing, error: listError } = await supabase.storage
        .from(BUCKET)
        .list("", { search: objectPath, limit: 2 });
      const exists = !listError && existing?.some((entry) => entry.name === objectPath);
      if (!exists) throw uploadError;
    }

    const downloadName = `${DOWNLOAD_PREFIXES[mode as keyof typeof DOWNLOAD_PREFIXES]}-${stripId.slice(0, 8)}.jpg`;
    const { data, error: signedUrlError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(objectPath, LINK_LIFETIME_SECONDS, { download: downloadName });
    if (signedUrlError || !data?.signedUrl) {
      throw signedUrlError ?? new Error("No se pudo firmar la descarga.");
    }

    return json(request, {
      downloadUrl: data.signedUrl,
      expiresAt: new Date(Date.now() + LINK_LIFETIME_SECONDS * 1000).toISOString(),
    });
  } catch (error) {
    console.error("upload-strip", error);
    return json(request, { error: "No se pudo publicar la tira temporalmente." }, 500);
  }
});
