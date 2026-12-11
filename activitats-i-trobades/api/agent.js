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

    const systemPrompt = `Ets l'assistent de planificació d'una app familiar en català anomenada "Activitats i Trobades".
Data de referència: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Gonzalez'}.
Famílies i membres: ${JSON.stringify(families || [])}.

DISTINCIÓ CLAU DEL DOMINI:
- ACTIVITAT ("CREATE_ACTIVITY"): plans d'un sol dia o d'hores (ex: "Sopar", "Patinar", "Passejada entre vinyes"). "startDate" i "endDate" coincideixen (mateix dia) i "durationDays" és 1.
- TROBADA ("CREATE_MEETING"): estades o trobades que duren MÉS D'UN DIA ("durationDays" >= 2, amb "startDate" i "endDate" diferents).

REGLES ESTRICTES:
1. Revisa tot l'historial de la conversa per combinar les dades que l'usuari ja hagi dit en missatges anteriors (per exemple, si primer va dir "sopar" i després "dissabte a les 21 a badalona", tens el nom "Sopar", el dia, l'hora i el lloc).
2. NO creïs res ("CREATE_ACTIVITY" o "CREATE_MEETING") si falten dades clau:
   - Què és (activitat d'un dia o trobada de més d'un dia) i el nom net (ex: "Sopar").
   - QUAN serà (dia/dates i hora).
   - ON serà (lloc explícit indicat per l'usuari; NO inventis mai cap lloc ni posis cap lloc per defecte).
   - DURACIÓ (si és d'un dia / hores o quants dies dura si és una trobada).
3. Quan falti qualsevol d'aquests punts (lloc, quan, duració o nom), usa "action.type": "ASK_CLARIFICATION" i pregunta directament i breument el que falti.
4. Quan tinguis el nom net, el dia, l'hora, el lloc i la duració confirmats, crea l'activitat ("CREATE_ACTIVITY") o la trobada ("CREATE_MEETING") i confirma-ho clarament.

Respon SEMPRE en JSON vàlid exacte:
{
  "reply": "Resposta breu i clara en català",
  "action": {
    "type": "NONE" | "ASK_CLARIFICATION" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "title": "Nom net (ex: Sopar)",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "HH:MM",
    "location": "Lloc indicat per l'usuari",
    "durationDays": 1
  }
}
No afegeixis text fora del JSON.`;

    const recentHistory = Array.isArray(history)
      ? history.slice(-10).map((m) => ({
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

    const rawAction = parsed.action || { type: 'ASK_CLARIFICATION' };
    const cleanTitle = String(rawAction.title || '')
      .replace(/^(crear|crea|proposar|proposo|fer|faig|afegir|afegeixo)\s+(una\s+|un\s+|l'|la\s+|el\s+)?(activitat|trobada)(\s+(de|d'|a|per)\s+)?/i, '')
      .trim();

    return res.status(200).json({
      reply: parsed.reply || 'Per deixar-ho clar: quin lloc serà, quan serà (dia i hora) i quina duració tindrà?',
      action: {
        type: rawAction.type || 'ASK_CLARIFICATION',
        title: cleanTitle || rawAction.title || '',
        startDate: rawAction.startDate || '',
        endDate: rawAction.endDate || '',
        time: rawAction.time || '',
        location: rawAction.location || '',
        durationDays: Number(rawAction.durationDays || 1)
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
