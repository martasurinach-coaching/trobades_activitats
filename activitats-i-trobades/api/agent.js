export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Falta GROQ_API_KEY a les variables d’entorn de Vercel.' });
  }

  try {
    const { message, history, activeDraft, activeFamily, families, currentDate } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Missatge buit.' });
    }

    const systemPrompt = `Ets un planificador i coordinador expert d'esdeveniments familiars en català per a l'aplicació "Activitats i Trobades" (ambientació mediterrània, Costa Brava, vinyes i família).
Data actual: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Lopez'}.
Famílies i membres: ${JSON.stringify(families || [])}.
Esborrany actiu en curs (si n'hi ha): ${JSON.stringify(activeDraft || null)}.

REGLES DE PLANIFICACIÓ:
1. DISTINCIÓ D'ESDEVENIMENT:
   - ACTIVITAT d'un dia ("kind": "activity", "durationDays": 1): esdeveniment o pla d'un sol dia (ex: "Patinar", "Sopar", "Dinar", "Passejada"). Requereix títol net, data ("startDate"), HORA ("time") i lloc ("location").
   - TROBADA de més d'un dia ("kind": "meeting", "durationDays" >= 2): cap de setmana ("finde", "cap de setmana") o estada de varis dies ("12-13 gener", "del 12 al 14", "2 dies"). Requereix títol net, dates ("startDate" i "endDate") i lloc ("location"). NO cal hora ("time" pot anar buit "").
2. ÀPATS ("includeMeals"):
   - Si l'usuari indica "afegir àpats", "amb àpats" o "àpats", activa "includeMeals": true perquè es mostri/completi l'apartat d'Àpats.
3. CANVI DE TEMA VS CONTINUÏTAT:
   - Si hi ha un "activeDraft" i l'usuari aporta dates, lloc o duració per completar-lo, mantén l'esborrany i actualitza els camps nous sense reescriure el títol per dates o llocs.
   - Si l'usuari proposa un nou esdeveniment diferent, marca "isNewEvent": true amb un títol net.
4. NO inventis mai cap lloc ni posis cap lloc per defecte. Si falta lloc, deixa "location": "".
5. Quan falti alguna dada obligatòria (lloc, dates, o hora si és activitat d'1 dia), usa "action.type": "ASK_CLARIFICATION" i pregunta directament el que falta. Quan estigui complet, usa "CREATE_MEETING" o "CREATE_ACTIVITY".

Respon SEMPRE en JSON vàlid exacte:
{
  "reply": "Resposta breu i clara en català",
  "action": {
    "type": "NONE" | "ASK_CLARIFICATION" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "kind": "activity" | "meeting",
    "isNewEvent": false,
    "title": "Nom net",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "",
    "location": "",
    "durationDays": 1,
    "includeMeals": false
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
        temperature: 0.15,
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

    return res.status(200).json({
      reply: parsed.reply || 'Indica’m el lloc i les dates.',
      action: {
        type: rawAction.type || 'ASK_CLARIFICATION',
        kind: rawAction.kind === 'meeting' ? 'meeting' : 'activity',
        isNewEvent: Boolean(rawAction.isNewEvent),
        title: String(rawAction.title || '').trim(),
        startDate: String(rawAction.startDate || '').trim(),
        endDate: String(rawAction.endDate || '').trim(),
        time: String(rawAction.time || '').trim(),
        location: String(rawAction.location || '').trim(),
        durationDays: Number(rawAction.durationDays || 1),
        includeMeals: Boolean(rawAction.includeMeals)
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
