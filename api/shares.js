/**
 * Vercel Serverless Function: POST /api/shares
 * Validates and persists a shared portrait payload (plus optional consented cropped photo
 * in private Supabase Storage) and returns `{ id }` for short `/?v=<id>` links.
 */
import crypto from 'node:crypto';
import {
  getSupabaseConfig,
  sendJson,
  readJsonBody,
  validateSharePayload,
  sanitizeShareRow,
  uploadShareImage
} from './_supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    sendJson(res, 503, { error: 'Hosted share storage (Supabase) is not configured yet.' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.status || 400, { error: err.message || 'Invalid JSON body.' });
    return;
  }

  const validationError = validateSharePayload(body);
  if (validationError) {
    sendJson(res, 400, { error: validationError });
    return;
  }

  const id = crypto.randomBytes(6).toString('base64url'); // 8 URL-safe chars

  // Optionally save cropped photo to private Supabase Storage bucket ONLY if user opted in
  let imagePath = null;
  if (body.consentSavePhoto === true && typeof body.sourceImageDataUrl === 'string') {
    try {
      imagePath = await uploadShareImage(id, body.sourceImageDataUrl);
    } catch (err) {
      console.error('Optional image upload failed:', err.message);
    }
  }

  const row = sanitizeShareRow(id, body, imagePath);
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/shares`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Supabase insert error:', resp.status, errText);
      sendJson(res, 500, { error: 'Could not save share link to database.' });
      return;
    }

    sendJson(res, 201, { id });
  } catch (err) {
    console.error('Supabase network error:', err);
    sendJson(res, 500, { error: 'Database connection error.' });
  }
}
