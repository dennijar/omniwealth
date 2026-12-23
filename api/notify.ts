import type { VercelRequest, VercelResponse } from '@vercel/node';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface NotifyBody {
  to?: unknown;
  subject?: unknown;
  text?: unknown;
}

/**
 * POST /api/notify — sends a transactional email via Resend.
 *
 * Required env vars (server-side only, never prefixed with VITE_):
 *   RESEND_API_KEY       re_... from https://resend.com/api-keys
 *   NOTIFY_FROM_EMAIL    verified sender, e.g. "OmniWealth <alerts@yourdomain.com>"
 *
 * Without RESEND_API_KEY the endpoint answers 503 EMAIL_NOT_CONFIGURED so the
 * client can tell the user the email channel is not configured yet.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Gunakan metode POST.' });
  }

  const body = (request.body ?? {}) as NotifyBody;
  const to = typeof body.to === 'string' ? body.to.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 200) : '';
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 5000) : '';

  if (!EMAIL_RE.test(to) || to.length > 254) {
    return response.status(400).json({ error: 'INVALID_RECIPIENT', message: 'Alamat email tujuan tidak valid.' });
  }
  if (!subject || !text) {
    return response.status(400).json({ error: 'INVALID_BODY', message: 'Subject dan isi email wajib diisi.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return response.status(503).json({
      error: 'EMAIL_NOT_CONFIGURED',
      message: 'Email belum dikonfigurasi di server. Set RESEND_API_KEY dan NOTIFY_FROM_EMAIL di Environment Variables.',
    });
  }

  const from = process.env.NOTIFY_FROM_EMAIL || 'OmniWealth <onboarding@resend.dev>';

  try {
    const upstream = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      console.error('[notify] Resend error', upstream.status, detail.slice(0, 300));
      let providerMessage = '';
      try {
        const parsed = JSON.parse(detail) as { message?: unknown };
        if (typeof parsed.message === 'string') providerMessage = parsed.message.slice(0, 240);
      } catch {
        providerMessage = '';
      }
      return response.status(502).json({
        error: 'EMAIL_SEND_FAILED',
        message: providerMessage
          ? `Resend menolak pengiriman (HTTP ${upstream.status}): ${providerMessage}`
          : `Penyedia email menolak permintaan (HTTP ${upstream.status}). Periksa RESEND_API_KEY dan domain pengirim.`,
      });
    }

    const data = await upstream.json().catch(() => ({})) as { id?: string };
    return response.status(200).json({ ok: true, id: data.id ?? null });
  } catch (error) {
    console.error('[notify] request failed:', error instanceof Error ? error.message : error);
    return response.status(502).json({
      error: 'EMAIL_SEND_FAILED',
      message: 'Gagal menghubungi penyedia email. Coba lagi nanti.',
    });
  }
}
