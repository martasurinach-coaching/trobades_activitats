# Activitats i Trobades

Aplicació web en català per coordinar activitats i trobades familiars amb ambientació mediterrània, Costa Brava, vinyes i família.

## Contingut del paquet
- `index.html`: Aplicació completa en català amb esborrat d'historial de conversa, agent amb validació de nom net, dia, hora i lloc sense lloc per defecte, modificació i eliminació d'activitats i trobades, i sincronització amb Firestore.
- `icon.svg` i `manifest.json`: Logotip mediterrani i manifest per a instal·lació com a app / descàrrega.
- `api/agent.js`: Serverless function per a Vercel connectada a l'API de Groq (`llama-3.3-70b-versatile`).
- `api/config.js`: Serverless function per servir la configuració de Firebase des de variables d'entorn de Vercel.
- `firestore.rules`: Regles de seguretat inicials per a Cloud Firestore.
- `vercel.json`: Configuració de rutes per a Vercel.
