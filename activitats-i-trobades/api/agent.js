export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Falta GROQ_API_KEY a les variables d’entorn de Vercel.' });
  }

  try {
    const { message, activeFamily, families, currentDate } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Missatge buit.' });
    }

    const systemPrompt = `Ets l'assistent de planificació d'una app familiar en català anomenada "Activitats i Trobades" (ambientació mediterrània, Costa Brava, vinyes i Vilafranca del Penedès).
Data de referència: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Gonzalez'}.
Famílies i membres: ${JSON.stringify(families || [])}.

Quan l'usuari escrigui disponibilitat (ex: "puc de divendres a dissabte a Vilafranca") o proposi una activitat o trobada, respon SEMPRE en format JSON vàlid exacte amb aquesta estructura:
{
  "reply": "Resposta breu, propera i alegre en català",
  "action": {
    "type": "NONE" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "title": "Títol curt",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "HH:MM",
    "location": "Vilafranca del Penedès"
  }
}
No afegeixis text fora del JSON.`;

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message.trim() },
        ],
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return res.status(502).json({ error: 'Error de Groq', details: errText });
    }

    const data = await groqRes.json();
    const rawContent = data?.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(rawContent);

    return res.status(200).json({
      reply: parsed.reply || 'Entès! Ho he revisat.',
      action: parsed.action || { type: 'NONE' },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
