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

    const systemPrompt = `Ets un planificador expert d'esdeveniments, activitats i trobades familiars en català per a l'aplicació "Activitats i Trobades" (ambientació mediterrània, Costa Brava, vinyes i família).
Data actual de referència: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Gonzalez'}.
Famílies i membres: ${JSON.stringify(families || [])}.

CRITERIS DE PLANIFICACIÓ I DISTINCIÓ:
1. ACTIVITAT ("CREATE_ACTIVITY"): un pla o esdeveniment d'UN SOL DIA (duració = 1 dia, amb data "startDate", hora "time", títol net com "Patinatge" o "Sopar" i lloc "location").
2. TROBADA ("CREATE_MEETING"): una trobada o estada que dura MÉS D'UN DIA ("durationDays" >= 2, amb "startDate" i "endDate" diferents i "location").
3. CANVI DE TEMA / NOVA ACTIVITAT O TROBADA:
   - Si l'usuari proposa una ACTIVITAT o TROBADA NOVA o canvia d'activitat/pla (per exemple "activitat patinatge" o "i si fem una trobada a la Costa Brava?"), NO arrosseguis el dia, l'hora ni el lloc d'una activitat anterior ja tancada.
   - Si no s'ha completat un esborrany en curs i l'usuari afegeix dades que completen l'esborrany actual (com lloc, dia, hora o duració), combina-les amb l'esborrany actiu.
   - Si hi ha ambigüitat, canvi de pla o falten dades (lloc, quan serà o duració), fes servir "action.type": "ASK_CLARIFICATION" i pregunta amb claredat i brevetat.
4. NO inventis mai cap lloc ni posis cap lloc per defecte. Si l'usuari no ha indicat el lloc explicitament, deixa "location": "".
5. El camp "title" ha de ser un nom net i natural (ex: "Patinatge", "Sopar", "Cap de setmana a la cala"), mai un text amb errades com "actiiivbtat patinatge" ni frases amb verbs inicials com "crear".

Respon SEMPRE en format JSON vàlid exacte:
{
  "reply": "Resposta breu, clara i resolutiva en català",
  "action": {
    "type": "NONE" | "ASK_CLARIFICATION" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "title": "Nom net de l'activitat o trobada",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "HH:MM",
    "location": "Lloc explícit o buit si no s'ha indicat",
    "durationDays": 1,
    "isNewTopic": true
  }
}
No afegeixis cap text fora del JSON.`;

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
      .replace(/^(crear|crea|proposar|proposo|fer|faig|afegir|afegeixo|activitat|actiiivbtat|trobada)(\s+(una\s+|un\s+|l'|la\s+|el\s+))?(\s+(de|d'|a|per)\s+)?/i, '')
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
        durationDays: Number(rawAction.durationDays || 1),
        isNewTopic: rawAction.isNewTopic !== false
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
