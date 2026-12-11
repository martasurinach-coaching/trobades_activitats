export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { event, familyName } = req.body || {};
    if (!event || !event.title) {
      return res.status(400).json({ error: 'Falten dades de l’activitat o trobada.' });
    }

    const isMeeting = event.kind === 'meeting';
    const dateLabel =
      isMeeting && event.endDate && event.endDate !== event.startDate
        ? `del ${event.startDate} al ${event.endDate}`
        : `${event.startDate || ''}${!isMeeting && event.time ? ` a les ${event.time}` : ''}`.trim();

    const attendeesList = Object.entries(event.attendees || {})
      .filter(([, mems]) => Array.isArray(mems) && mems.length > 0)
      .map(([fam, mems]) => `• ${fam}: ${mems.join(', ')}`)
      .join('\n');

    const text = [
      `🌊 *Activitats i Trobades*`,
      `*${isMeeting ? 'Trobada' : 'Activitat'}:* ${event.title}`,
      dateLabel ? `*Quan:* ${dateLabel}` : '',
      event.location ? `*On:* ${event.location}` : '',
      familyName ? `*Notificat per:* ${familyName}` : '',
      attendeesList ? `*Apuntats:*\n${attendeesList}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL || '';
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    const groupId = process.env.WHATSAPP_GROUP_ID || '';
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || '';

    if (webhookUrl) {
      const whRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId,
          message: text,
          event,
          familyName: familyName || ''
        })
      });
      if (!whRes.ok) {
        const errBody = await whRes.text();
        return res.status(502).json({ error: 'Error en enviar al webhook de WhatsApp', details: errBody });
      }
      return res.status(200).json({ ok: true, mode: 'webhook', message: text });
    }

    if (phoneNumberId && groupId && accessToken) {
      const waRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'group',
          to: groupId,
          type: 'text',
          text: { body: text }
        })
      });
      if (!waRes.ok) {
        const errBody = await waRes.text();
        return res.status(502).json({ error: 'Error de l’API de WhatsApp', details: errBody });
      }
      return res.status(200).json({ ok: true, mode: 'whatsapp_api', message: text });
    }

    return res.status(200).json({
      ok: true,
      mode: 'share_fallback',
      message: text
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern en notificar a WhatsApp', details: String(err) });
  }
}
