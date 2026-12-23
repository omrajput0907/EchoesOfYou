/**
 * Vercel Serverless Function: GET /api/shares/:id
 * Returns the view-only share payload from Supabase.
 * Deliberately excludes `image_path` so recipients NEVER receive any uploaded photo.
 */
import { ID_REGEX, getSupabaseConfig, sendJson, rowToSharePayload } from '../_supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const id = String(req.query?.id || '').trim();
  if (!ID_REGEX.test(id)) {
    sendJson(res, 400, { error: 'Invalid share ID.' });
    return;
  }

  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    sendJson(res, 503, { error: 'Hosted share storage (Supabase) is not configured yet.' });
    return;
  }

  try {
    const selectCols = 'id,phrase,source_lang,translations,enabled_languages,to_name,from_name,note,allow_download,settings,grid,created_at';
    const endpoint = `${cfg.url}/rest/v1/shares?id=eq.${encodeURIComponent(id)}&select=${selectCols}&limit=1`;
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
        Accept: 'application/json'
      }
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Supabase read error:', resp.status, errText);
      sendJson(res, 500, { error: 'Unable to load shared portrait.' });
      return;
    }

    const rows = await resp.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      sendJson(res, 404, { error: 'Shared portrait not found.' });
      return;
    }

    sendJson(res, 200, rowToSharePayload(rows[0]), 'public, max-age=3600');
  } catch (err) {
    console.error('Supabase fetch error:', err);
    sendJson(res, 500, { error: 'Database connection error.' });
  }
}
