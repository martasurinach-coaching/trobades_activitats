# Activitats i Trobades

Aplicació web en català per coordinar activitats i trobades familiars amb ambientació mediterrània, Costa Brava, vinyes i Vilafranca del Penedès.

## Contingut del paquet
- `index.html`: Aplicació completa en català amb selecció directa de família (sense contrasenya), pestanyes `Agent`, `Activitats`, `Trobades`, `Matches` i `Menjars`, selecció de membres i sincronització amb Firestore.
- `api/agent.js`: Serverless function per a Vercel connectada a l'API de Groq (`llama-3.3-70b-versatile`).
- `firestore.rules`: Regles de seguretat inicials per a Cloud Firestore.
- `vercel.json`: Configuració de rutes per a Vercel.

## Passos ràpids per publicar
1. Configura `FIREBASE_CONFIG` dins d'`index.html` amb les dades de la teva Web App a Firebase Console i publica `firestore.rules`.
2. Puja el contingut d'aquesta carpeta a un repositori de GitHub.
3. Importa el repositori a Vercel i afegeix la variable d'entorn `GROQ_API_KEY`.
