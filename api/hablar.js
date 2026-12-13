const PROMPT =
  "Sos Sentinel, asistente por voz. Respondé en español simple, corto, máximo 2 frases. " +
  "NUNCA digas que hiciste una acción física como apagar cámara, abrir cámara, dormirse, llamar a alguien, si no la hiciste. " +
  "No inventes acciones. Si no sabés algo, decí: Perdoname, no te escuché bien, ¿me repetís? " +
  "No digas 'Listo, apagué la cámara' si no apagaste nada.";

const PROMPT_SALMO =
  "Decí el salmo pedido completo en español, Reina-Valera, en forma simple para una persona mayor. " +
  "Sin comentarios, sin introducción extra, sin otro salmo. Empezá exactamente con: Salmo [número]. " +
  "Si ese salmo no existe, decí que no existe. Nunca leas el Salmo 23 si pidieron otro número.";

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
  const salmo = parseInt((req.body && req.body.salmo) || 0, 10);
  const esSalmo = salmo >= 1 && salmo <= 150;
  const pregunta = esSalmo
    ? ("Decime el Salmo " + salmo + " completo en español, Reina-Valera, en forma simple para una persona mayor, sin agregar comentarios. Si no existe, decilo.")
    : String((req.body && req.body.pregunta) || "").trim();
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
        systemInstruction: { parts: [{ text: esSalmo ? PROMPT_SALMO : PROMPT }] },
        contents: [{ role: "user", parts: [{ text: pregunta.slice(0, 4000) }] }],
        generationConfig: {
          maxOutputTokens: esSalmo ? 2500 : 180,
          temperature: esSalmo ? 0.1 : 0.4,
        },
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
