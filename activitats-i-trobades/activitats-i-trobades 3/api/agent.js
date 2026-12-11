export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Falta GROQ_API_KEY a les variables d’entorn de Vercel.' });
  }

  try {
    const { message, history, activeFamily, families, currentDate } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Missatge buit.' });
    }

    const systemPrompt = `Ets l'assistent de planificació d'una app familiar en català anomenada "Activitats i Trobades" (ambientació mediterrània, Costa Brava, vinyes i família).
Data de referència: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Gonzalez'}.
Famílies i membres: ${JSON.stringify(families || [])}.

REGLES ESTRICTES D'EXTRACCIÓ I VALIDACIÓ:
1. NO inventis mai el lloc ni el posis per defecte a "Vilafranca del Penedès". Si l'usuari no indica un lloc explícit, deixa "location": "" i pregunta quin lloc volen.
2. NO creïs cap activitat ("CREATE_ACTIVITY") ni cap trobada ("CREATE_MEETING") si falten dades essencials o si el missatge no és clarament una proposta d'activitat o trobada/disponibilitat.
   - Per a una ACTIVITAT cal: un nom net i concís de l'activitat (per exemple "Patinar" o "Passejada entre vinyes", MAI frases senceres com "crear una activitat de patinar"), dia/dates ("startDate", "endDate" en format YYYY-MM-DD), hora ("time" en format HH:MM) i lloc ("location"). Si falta qualsevol d'aquests camps, fes servir "action.type": "ASK_CLARIFICATION" i demana amablement el que falti (dia, hora, lloc o nom net).
   - Per a una TROBADA cal: un nom clar de la trobada (per exemple "Trobada de cap de setmana" o el nom indicat per l'usuari), dia/dates ("startDate", "endDate"), hora ("time") i lloc ("location"). Si falta qualsevol dada o hi ha dubtes, fes servir "action.type": "ASK_CLARIFICATION" i pregunta el que calgui.
3. Només quan tinguis clars el nom net, el dia, l'hora i el lloc, pots retornar "CREATE_ACTIVITY" o "CREATE_MEETING".

Respon SEMPRE en format JSON vàlid exacte amb aquesta estructura:
{
  "reply": "Resposta breu, clara i propera en català",
  "action": {
    "type": "NONE" | "ASK_CLARIFICATION" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "title": "Nom net i curt (sense verbs com 'crear' o 'proposo')",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "HH:MM",
    "location": "Lloc indicat per l'usuari o buit si no s'ha dit"
  }
}
No afegeixis text fora del JSON.`;

    const recentHistory = Array.isArray(history)
      ? history.slice(-8).map((m) => ({
          role: m.sender === "user" ? "user" : "assistant",
          content: String(m.text || "")
        }))
      : [];

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          ...recentHistory,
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

    const rawAction = parsed.action || { type: 'NONE' };
    const cleanTitle = String(rawAction.title || '')
      .replace(/^(crear|crea|proposar|proposo|fer|faig|afegir|afegeixo)\s+(una\s+|un\s+|l'|la\s+|el\s+)?(activitat|trobada)(\s+(de|d'|a|per)\s+)?/i, '')
      .trim();

    return res.status(200).json({
      reply: parsed.reply || 'A quina data, a quina hora i en quin lloc ho vols fer?',
      action: {
        type: rawAction.type || 'ASK_CLARIFICATION',
        title: cleanTitle || rawAction.title || '',
        startDate: rawAction.startDate || '',
        endDate: rawAction.endDate || rawAction.startDate || '',
        time: rawAction.time || '',
        location: rawAction.location || ''
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
