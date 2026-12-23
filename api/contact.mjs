import { createLimiter } from './_rate-limit.mjs';

const WINDOW_MINUTES = 10;
const allow = createLimiter({ limit: 5, windowMs: WINDOW_MINUTES * 60 * 1000 });

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PAGE_PATTERN = /^art-\d{4}#[a-z0-9-]{1,100}$/;

const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const parse = (body) => ({
  name: clean(body?.name, 256).replace(/\s+/g, ' '),
  email: clean(body?.email, 254),
  message: clean(body?.message, 5000),
  fax: clean(body?.fax, 100),
  painting: clean(body?.painting, 200).replace(/\s+/g, ' '),
  page: PAGE_PATTERN.test(body?.page) ? body.page : '',
});

const compose = ({ name, email, message, painting, page }) => ({
  subject: painting ? `Painting Inquiry: ${painting}` : `Website message from ${name || email}`,
  text: [
    message,
    '',
    ...(painting ? [`Painting: ${painting}`] : []),
    ...(page ? [`https://evelynhudson.com/${page}`] : []),
    `Name: ${name || 'Not given'}`,
    `Email: ${email}`,
  ].join('\n'),
});

async function sendMessage(fields, { apiKey, to }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'evelynhudson.com <noreply@owenhudsondesign.com>',
      to,
      reply_to: fields.email,
      ...compose(fields),
    }),
  });
  if (!response.ok) throw new Error(`Resend ${response.status}: ${await response.text()}`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!allow(req.headers['x-real-ip'] || 'unknown')) {
    res.setHeader('Retry-After', String(WINDOW_MINUTES * 60));
    return res.status(429).json({ success: false, error: 'Too many messages. Please try again in a few minutes.' });
  }

  try {
    const fields = parse(req.body);
    // Hidden field: only bots fill it in.
    if (fields.fax) return res.status(200).json({ success: true });
    if (!EMAIL_PATTERN.test(fields.email) || !fields.message) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email and a message.' });
    }

    const { RESEND_API_KEY: apiKey, CONTACT_TO } = process.env;
    // Comma-separated list of inboxes.
    const to = (CONTACT_TO || '').split(',').map((address) => address.trim()).filter(Boolean);
    if (!apiKey || !to.length) throw new Error('RESEND_API_KEY or CONTACT_TO is not set');

    await sendMessage(fields, { apiKey, to });
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Contact form failed:', error);
    return res.status(500).json({ success: false, error: 'Message could not be sent.' });
  }
}
