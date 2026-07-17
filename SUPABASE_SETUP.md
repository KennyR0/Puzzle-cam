# Configuración del QR temporal

La captura y la descarga local funcionan sin Supabase. Estos pasos habilitan el QR y el borrado automático.

## 1. Preparar el proyecto

1. Crea un proyecto en Supabase.
2. En **Storage**, crea un bucket privado llamado `photo-strips`.
3. Restringe el bucket a `image/jpeg` y a un máximo de 5 MB.
4. Instala la CLI de Supabase y comprueba su sintaxis actual con `supabase --help`.
5. Vincula este repositorio al proyecto con `supabase link` siguiendo las indicaciones de la CLI.

## 2. Configurar secretos

Genera dos tokens aleatorios, diferentes y de al menos 32 bytes. Configúralos como secretos de las funciones:

```powershell
supabase secrets set PUZZLECAM_UPLOAD_TOKEN="TOKEN_DEL_KIOSCO"
supabase secrets set PUZZLECAM_CLEANUP_TOKEN="TOKEN_DE_LIMPIEZA"
supabase secrets set ALLOWED_ORIGINS="http://localhost:5500,http://127.0.0.1:5500"
```

Si Live Server usa otro puerto, añádelo a `ALLOWED_ORIGINS` antes de desplegar.

## 3. Desplegar las funciones

```powershell
supabase functions deploy upload-strip
supabase functions deploy cleanup-strips
```

Las funciones aceptan únicamente los tokens anteriores. La clave secreta de Supabase permanece en el entorno servidor y nunca se incluye en el navegador.

## 4. Configurar la app local

Copia `config.example.js` como `config.js` y completa:

- `projectUrl`: URL del proyecto.
- `publishableKey`: publishable key del proyecto.
- `uploadToken`: el mismo valor de `PUZZLECAM_UPLOAD_TOKEN`.

`config.js` está ignorado por Git porque el token pertenece exclusivamente al kiosco local.

## 5. Programar la limpieza

Activa las extensiones `pg_cron` y `pg_net`. Guarda en Vault la URL del proyecto, la publishable key y el token de limpieza:

```sql
select vault.create_secret('https://TU-PROYECTO.supabase.co', 'puzzlecam_project_url');
select vault.create_secret('TU_SUPABASE_PUBLISHABLE_KEY', 'puzzlecam_publishable_key');
select vault.create_secret('TOKEN_DE_LIMPIEZA', 'puzzlecam_cleanup_token');
```

Programa la función cada hora:

```sql
select cron.schedule(
  'puzzlecam-cleanup-hourly',
  '7 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'puzzlecam_project_url') || '/functions/v1/cleanup-strips',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'puzzlecam_publishable_key'),
      'x-cleanup-token', (select decrypted_secret from vault.decrypted_secrets where name = 'puzzlecam_cleanup_token')
    ),
    body := '{}'::jsonb
  );
  $$
);
```

La URL firmada deja de funcionar exactamente 24 horas después de la subida. La limpieza horaria elimina físicamente los archivos vencidos mediante la API de Storage.
