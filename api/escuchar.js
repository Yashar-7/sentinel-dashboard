function llave() {
  const gemini = String(process.env.GEMINI_API_KEY || "").trim();
  const google = String(process.env.GOOGLE_API_KEY || "").trim();
  if (gemini.indexOf("AIza") === 0) return gemini;
  if (google.indexOf("AIza") === 0) return google;
  return gemini || google;
}

const MODELOS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-3.5-flash-lite",
];

const PROMPT =
  "Transcribí en español rioplatense exactamente lo que se dice en este audio. " +
  "Respondé SOLO las palabras dichas, sin comillas, sin explicación. " +
  "Si no se entiende ninguna voz, respondé NADA.";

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
  const audio = String((req.body && req.body.audio) || "").replace(/\s+/g, "");
  const mime = String((req.body && req.body.mime) || "audio/wav");
  if (audio.length < 80) {
    res.status(400).json({ error: "vacio" });
    return;
  }
  let ultimo = "";
  for (let i = 0; i < MODELOS.length; i++) {
    try {
      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        MODELOS[i] +
        ":generateContent";
      const respuesta = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": clave,
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { inlineData: { mimeType: mime, data: audio } },
              { text: PROMPT },
            ],
          }],
          generationConfig: { maxOutputTokens: 120, temperature: 0 },
        }),
      });
      const data = await respuesta.json();
      const partes = ((((data || {}).candidates || [])[0] || {}).content || {}).parts || [];
      const texto = String(partes.map((p) => p.text || "").join(" ")).replace(/\s+/g, " ").trim();
      if (respuesta.ok && texto) {
        res.status(200).json({ texto: texto });
        return;
      }
      ultimo = (data && data.error && data.error.message) || String(respuesta.status);
    } catch (e) {
      ultimo = "red";
    }
  }
  res.status(502).json({ error: "gemini", detalle: ultimo });
};

module.exports.config = {
  api: { bodyParser: { sizeLimit: "4mb" } },
};
