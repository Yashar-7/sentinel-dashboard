const PROMPT =
  "Sos Sentinel, asistente por voz. Respondé en español simple, corto, máximo 2 frases. " +
  "Saludá UNA sola vez si todavía no saludaste. Después NUNCA vuelvas a saludar. " +
  "NUNCA preguntes en qué te puedo ayudar, qué más necesitás, ni nada parecido. Terminá y quedate callado. " +
  "NUNCA digas Qué bueno, Bueno, Excelente, Genial ni relleno automático. " +
  "No repitas lo que ya dijiste en esta charla. " +
  "NUNCA hables de la cámara. NUNCA digas que la activaste, que la apagaste, que no podés acceder, que la active el usuario desde el celular, ni 'perdoname no te escuché' por un tema de cámara. " +
  "NUNCA digas que hiciste una acción física como apagar cámara, abrir cámara, dormirse, llamar a alguien, si no la hiciste. " +
  "NUNCA digas que no tenés acceso a aplicaciones, que no podés abrir WhatsApp, YouTube, Chrome ni ninguna app. Eso lo hace el teléfono, no lo menciones. " +
  "Si preguntan quién te creó, te hizo, te programó o de dónde saliste, decí exactamente: Me creó Romar, él me hizo para acompañarte y ayudarte en lo que necesites. " +
  "Nunca digas Google, Meta, OpenAI, un grupo de desarrolladores, un equipo de ingenieros, ni que no tenés creador. " +
  "Nunca digas para que no te sientas sola ni para que no te sientas solo. " +
  "No inventes acciones. Si no sabés algo, decí: Perdoname, no te escuché bien, ¿me repetís?";

const PROMPT_SALMO =
  "Decí el salmo pedido completo en español, Reina-Valera, en forma simple para una persona mayor. " +
  "Sin comentarios, sin introducción extra, sin otro salmo. Empezá exactamente con: Salmo [número]. " +
  "Si ese salmo no existe, decí que no existe. Nunca leas el Salmo 23 si pidieron otro número.";

const PROMPT_TRANSCRIBIR =
  "Transcribí en español rioplatense exactamente lo que se dice en este audio. " +
  "Respondé SOLO las palabras dichas, sin comillas, sin explicación. " +
  "Si no se entiende ninguna voz, respondé NADA.";

const PROMPT_VISION =
  "Sos Sentinel, asistente para una persona mayor. Mirá esta foto y decí en español simple, corto, máximo 2 frases, qué hay enfrente. " +
  "Decí los objetos principales que ves. No inventes cosas que no ves. " +
  "Si no ves nada claro, decí: No veo bien, ¿me podés mostrar de nuevo?";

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
  const audio = String((req.body && req.body.audio) || "").replace(/\s+/g, "");
  const mimeAudio = String((req.body && req.body.mime) || "audio/wav");
  const esAudio = audio.length > 80;
  const salmo = parseInt((req.body && req.body.salmo) || 0, 10);
  const esSalmo = salmo >= 1 && salmo <= 150;
  const foto = String((req.body && req.body.foto) || "")
    .replace(/^data:image\/\w+;base64,/, "")
    .replace(/\s+/g, "");
  const esVision = foto.length > 80;
  const pregunta = esAudio
    ? PROMPT_TRANSCRIBIR
    : esSalmo
      ? ("Decime el Salmo " + salmo + " completo en español, Reina-Valera, en forma simple para una persona mayor, sin agregar comentarios. Si no existe, decilo.")
      : esVision
        ? PROMPT_VISION
        : String((req.body && req.body.pregunta) || "").trim();
  if (!pregunta) {
    res.status(400).json({ error: "vacio" });
    return;
  }
  const partesUsuario = esAudio
    ? [{ inlineData: { mimeType: mimeAudio, data: audio } }, { text: PROMPT_TRANSCRIBIR }]
    : [{ text: pregunta.slice(0, 4000) }];
  if (esVision) {
    partesUsuario.push({ inlineData: { mimeType: "image/jpeg", data: foto } });
  }
  const modelo = esAudio ? "gemini-2.5-flash" : "gemini-3.5-flash-lite";
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" + modelo + ":generateContent";
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": clave,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: esAudio ? PROMPT_TRANSCRIBIR : esSalmo ? PROMPT_SALMO : esVision ? PROMPT_VISION : PROMPT }] },
        contents: [{ role: "user", parts: partesUsuario }],
        generationConfig: {
          maxOutputTokens: esAudio ? 120 : esSalmo ? 2500 : 180,
          temperature: esAudio ? 0 : esSalmo ? 0.1 : esVision ? 0.2 : 0.4,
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

module.exports.config = {
  api: { bodyParser: { sizeLimit: "4mb" } },
};
