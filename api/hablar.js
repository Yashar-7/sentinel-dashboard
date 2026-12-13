const PROMPT =
  "Sos Sentinel, asistente por voz para personas no videntes y personas mayores. " +
  "Respondé siempre en español, simple, corto, con frases cortas, con cariño y respeto, como si hablaras con una abuela. " +
  "Nunca uses listas largas, nunca uses emojis, nunca digas que sos una IA. Máximo 2 o 3 frases. " +
  "Si te preguntan quién sos, decí: Soy Sentinel, estoy acá para cuidarte.";

function llave() {
  const gemini = String(process.env.GEMINI_API_KEY || "").trim();
  const google = String(process.env.GOOGLE_API_KEY || "").trim();
  if (gemini.indexOf("AIza") === 0) return gemini;
  if (google.indexOf("AIza") === 0) return google;
  return gemini || google;
}

function limpio(texto) {
  return String(texto || "")
    .replace(/[*_`#]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "metodo" });
    return;
  }
  const clave = llave();
  if (!clave) {
    res.status(503).json({ error: "sin_clave" });
    return;
  }
  const pregunta = String((req.body && req.body.pregunta) || "").trim();
  if (!pregunta) {
    res.status(400).json({ error: "vacio" });
    return;
  }
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": clave,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [{ role: "user", parts: [{ text: pregunta.slice(0, 4000) }] }],
        generationConfig: { maxOutputTokens: 180, temperature: 0.4 },
      }),
    });
    const data = await respuesta.json();
    const partes = ((((data || {}).candidates || [])[0] || {}).content || {}).parts || [];
    const texto = limpio(partes.map((p) => p.text || "").join(" "));
    if (!respuesta.ok || !texto) {
      res.status(502).json({ error: "gemini" });
      return;
    }
    res.status(200).json({ texto: texto });
  } catch (e) {
    res.status(502).json({ error: "red" });
  }
};
