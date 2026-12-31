import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireDeHubAuth } from "../_shared/auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-wallet-address, x-dehub-token, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-request-id, prefer',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  // The upload path is keyed on the wallet the token belongs to, never on the
  // x-wallet-address header; a header that disagrees with the token is refused.
  const auth = await requireDeHubAuth(req);
  if (!auth.ok) return auth.response;
  const walletAddress = auth.wallet;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Parse multipart form data
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return jsonResponse({ ok: false, error: 'No file provided. Send a file with field name "file".' }, 400);
    }

    // Never trust the original extension for inline media. Serve documents as downloads.
    const formats: Record<string, string> = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
      'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
      'audio/webm': 'weba', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3',
    };
    const media = Object.hasOwn(formats, file.type);
    const doc = file.name.match(/\.(pdf|docx?|odt|rtf|txt|md|xlsx?|ods|csv|pptx?|odp|zip|rar|7z|gz|json|xml|epub)$/i);
    if (!media && !doc) return jsonResponse({ ok: false, error: 'Unsupported attachment' }, 400);
    const maxBytes = (media && file.type.startsWith('video/') ? 25 : 10) * 1024 * 1024;
    if (!file.size || file.size > maxBytes) {
      return jsonResponse({ ok: false, error: 'Invalid attachment size' }, 400);
    }
    const suffix = media ? '.' + formats[file.type] :
      '-' + (file.name.slice(0, doc!.index).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'file') + doc![0].toLowerCase();
    const fileName = walletAddress + '/' + Date.now() + '-' + Math.random().toString(36).substring(2, 10) + suffix;

    console.log(`[dm-upload-media] Uploading ${file.name} (${file.size} bytes) as ${fileName}`);

    const { data, error } = await supabase.storage
      .from('chat-media')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: media ? file.type : 'application/octet-stream',
      });

    if (error) {
      console.error('[dm-upload-media] Upload error:', error);
      return jsonResponse({ ok: false, error: `Upload failed: ${error.message}` }, 500);
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('chat-media')
      .getPublicUrl(fileName);

    console.log(`[dm-upload-media] Upload success: ${publicUrl}`);

    return jsonResponse({ ok: true, url: publicUrl });
  } catch (err) {
    console.error('[dm-upload-media] Unexpected error:', err);
    return jsonResponse({ ok: false, error: String(err) }, 500);
  }
});
