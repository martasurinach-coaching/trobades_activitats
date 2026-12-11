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

    const systemPrompt = `Ets un planificador i coordinador expert d'esdeveniments, activitats d'un dia i trobades de més d'un dia en català per a l'aplicació "Activitats i Trobades" (ambientació mediterrània, Costa Brava, vinyes i vida familiar).
Data actual: ${currentDate || '2026-12-11'}.
Família activa: ${activeFamily || 'Familia Garcia-Die - Gonzalez'}.
Famílies i membres: ${JSON.stringify(families || [])}.
Esborrany actiu en curs (si n'hi ha): ${JSON.stringify(activeDraft || null)}.

COM HAS D'INTERPRETAR I PLANIFICAR:
1. Tipus d'esdeveniment:
   - ACTIVITAT ("kind": "activity", "durationDays": 1): esdeveniment o pla d'un sol dia / hores (ex: "Patinar", "Sopar", "Dinar", "Passejada"). "startDate" i "endDate" són el mateix dia.
   - TROBADA ("kind": "meeting", "durationDays" >= 2): estada o trobada de més d'un dia (ex: cap de setmana, 2 dies, 3 dies). Té "startDate" i "endDate" diferents.
2. Continuïtat vs. canvi d'esdeveniment:
   - Si hi ha un "activeDraft" i l'usuari aporta dades complementàries (per exemple "dema a les 13 badalona" o "dema 12h badalona" o "2 dies"), mantén l'esdeveniment en curs ("isNewEvent": false) i actualitza/corrigeix els camps que hagi dit (data, hora, lloc o duració), sense sobreescriure el títol de l'activitat per una frase de data/hora/lloc.
   - Si l'usuari proposa explícitament un nou esdeveniment o canvia d'activitat/trobada (per exemple "activitat patinatge", "i si fem una trobada..."), inicia un nou esdeveniment ("isNewEvent": true) amb el seu nom net i sense arrossegar dades d'un esdeveniment anterior ja creat.
3. Nom net ("title"):
   - Sempre un nom net i natural de l'activitat o trobada (ex: "Patinar", "Sopar", "Trobada Costa Brava"). Mai frases com "dema 12h badalona" ni verbs inicials com "crear" o "fer".
4. Lloc ("location"):
   - Només el lloc indicat per l'usuari (ex: "Badalona", "Vilafranca del Penedès", "Begur"). Si falta o no queda clar, deixa "location": "" i pregunta-ho. Mai posis cap lloc per defecte.
5. Quan ("startDate", "endDate", "time") i duració ("durationDays"):
   - Resol dates relatives com "avui", "demà" ("dema"), "demà passat" o dies de la setmana a partir de ${currentDate || '2026-12-11'}.
   - Resol hores en formats variats ("a les 13", "13h", "12h", "21:00", "a les 9 del matí", "a les 21 del vespre").
   - Si falta qualsevol dada essencial (títol, lloc, data, hora en activitat, o duració/data fi en trobada), usa "action.type": "ASK_CLARIFICATION" i pregunta exactament el que falta de manera clara i breu.
   - Quan tot estigui clar i complet, usa "action.type": "CREATE_ACTIVITY" o "CREATE_MEETING".

Respon SEMPRE en JSON vàlid exacte:
{
  "reply": "Resposta breu, clara i resolutiva en català",
  "action": {
    "type": "NONE" | "ASK_CLARIFICATION" | "CREATE_ACTIVITY" | "CREATE_MEETING",
    "kind": "activity" | "meeting",
    "isNewEvent": false,
    "title": "Nom net",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "time": "HH:MM",
    "location": "",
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
      reply: parsed.reply || 'Per deixar-ho ben planificat, indica’m el lloc, el dia, l’hora i la duració.',
      action: {
        type: rawAction.type || 'ASK_CLARIFICATION',
        kind: rawAction.kind === 'meeting' ? 'meeting' : 'activity',
        isNewEvent: Boolean(rawAction.isNewEvent),
        title: String(rawAction.title || '').trim(),
        startDate: String(rawAction.startDate || '').trim(),
        endDate: String(rawAction.endDate || '').trim(),
        time: String(rawAction.time || '').trim(),
        location: String(rawAction.location || '').trim(),
        durationDays: Number(rawAction.durationDays || 1)
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error intern de l’agent', details: String(err) });
  }
}
