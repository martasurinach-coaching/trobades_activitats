export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { title, body, url, badgeCount, subscriptions } = req.body || {};
    const vapidPublic = process.env.VAPID_PUBLIC_KEY || '';
    const vapidPrivate = process.env.VAPID_PRIVATE_KEY || '';
    const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:familia@trobadesactivitats.vercel.app';

    if (!vapidPublic || !vapidPrivate) {
      return res.status(200).json({
        ok: true,
        mode: 'local_sw_fallback',
        message: 'Sense claus VAPID al servidor; s’ha usat notificació del Service Worker i Badging API.'
      });
    }

    let webpush;
    try {
      const mod = await import('web-push');
      webpush = mod.default || mod;
    } catch (_) {
      return res.status(200).json({
        ok: true,
        mode: 'webpush_not_installed',
        message: 'Mòdul web-push no instal·lat; s’ha usat notificació del Service Worker i Badging API.'
      });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const subs = Array.isArray(subscriptions) ? subscriptions : [];
    const payloadStr = JSON.stringify({
      title: title || 'Activitats i Trobades',
      body: body || 'Hi ha una novetat a l’aplicació.',
      url: url || '/',
      badgeCount: typeof badgeCount === 'number' ? badgeCount : 1
    });

    const results = await Promise.all(
      subs.map((sub) =>
        sub && sub.endpoint
          ? webpush.sendNotification(sub, payloadStr).then(() => true).catch(() => false)
          : Promise.resolve(false)
      )
    );

    return res.status(200).json({
      ok: true,
      mode: 'webpush_sent',
      delivered: results.filter(Boolean).length,
      total: subs.length
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error en enviar push', details: String(err) });
  }
}
