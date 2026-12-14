"""Sirve la pantalla y /api/hablar. Lee la llave del .env de arriba, no la imprime."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import urllib.error
import urllib.request

CARPETA = Path(__file__).resolve().parent
RAIZ = CARPETA.parent
PROMPT = (
    "Sos Sentinel, asistente por voz. Respondé en español simple, corto, máximo 2 frases. "
    "NUNCA hables de la cámara. NUNCA digas que la activaste, que la apagaste, que no podés acceder, que la active el usuario desde el celular, ni 'perdoname no te escuché' por un tema de cámara. "
    "NUNCA digas que hiciste una acción física como apagar cámara, abrir cámara, dormirse, llamar a alguien, si no la hiciste. "
    "Si preguntan quién te creó, te hizo, te programó o de dónde saliste, decí exactamente: Me creó Romar, él me hizo para acompañarte y ayudarte en lo que necesites. "
    "Nunca digas Google, Meta, OpenAI, un grupo de desarrolladores, un equipo de ingenieros, ni que no tenés creador. "
    "Nunca digas para que no te sientas sola ni para que no te sientas solo. "
    "No inventes acciones. Si no sabés algo, decí: Perdoname, no te escuché bien, ¿me repetís?"
)
PROMPT_SALMO = (
    "Decí el salmo pedido completo en español, Reina-Valera, en forma simple para una persona mayor. "
    "Sin comentarios, sin introducción extra, sin otro salmo. Empezá exactamente con: Salmo [número]. "
    "Si ese salmo no existe, decí que no existe. Nunca leas el Salmo 23 si pidieron otro número."
)
PROMPT_VISION = (
    "Sos Sentinel, asistente para una persona mayor. Mirá esta foto y decí en español simple, corto, máximo 2 frases, qué hay enfrente. "
    "Decí los objetos principales que ves. No inventes cosas que no ves. "
    "Si no ves nada claro, decí: No veo bien, ¿me podés mostrar de nuevo?"
)


def _cargar_env():
    ruta = RAIZ / ".env"
    if not ruta.exists():
        return
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        if not linea or linea.lstrip().startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        os.environ.setdefault(clave.strip(), valor.strip().strip('"').strip("'"))


def _llave():
    gemini = (os.getenv("GEMINI_API_KEY") or "").strip()
    google = (os.getenv("GOOGLE_API_KEY") or "").strip()
    if gemini.startswith("AIza"):
        return gemini
    if google.startswith("AIza"):
        return google
    return gemini or google


def _limpio(texto):
    return " ".join((texto or "").replace("*", "").replace("`", "").split())


def _hablar(pregunta, salmo=None, foto=None):
    clave = _llave()
    if not clave:
        return 503, {"error": "sin_clave"}
    try:
        n_salmo = int(salmo or 0)
    except (TypeError, ValueError):
        n_salmo = 0
    es_salmo = 1 <= n_salmo <= 150
    cruda = "".join(str(foto or "").split())
    if cruda.startswith("data:"):
        cruda = cruda.split(",", 1)[-1]
    es_vision = len(cruda) > 80
    if es_salmo:
        pregunta = (
            "Decime el Salmo %s completo en español, Reina-Valera, en forma simple para una persona mayor, "
            "sin agregar comentarios. Si no existe, decilo." % n_salmo
        )
        prompt = PROMPT_SALMO
        tokens = 2500
        temperatura = 0.1
        espera = 30
        partes = [{"text": pregunta[:4000]}]
    elif es_vision:
        pregunta = PROMPT_VISION
        prompt = PROMPT_VISION
        tokens = 180
        temperatura = 0.2
        espera = 25
        partes = [
            {"text": pregunta[:4000]},
            {"inlineData": {"mimeType": "image/jpeg", "data": cruda}},
        ]
    else:
        pregunta = (pregunta or "").strip()
        prompt = PROMPT
        tokens = 180
        temperatura = 0.4
        espera = 15
        partes = [{"text": pregunta[:4000]}]
    if not pregunta:
        return 400, {"error": "vacio"}
    cuerpo = json.dumps({
        "systemInstruction": {"parts": [{"text": prompt}]},
        "contents": [{"role": "user", "parts": partes}],
        "generationConfig": {"maxOutputTokens": tokens, "temperature": temperatura},
    }).encode("utf-8")
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    pedido = urllib.request.Request(url, data=cuerpo, method="POST")
    pedido.add_header("Content-Type", "application/json")
    pedido.add_header("x-goog-api-key", clave)
    try:
        with urllib.request.urlopen(pedido, timeout=espera) as respuesta:
            data = json.loads(respuesta.read().decode("utf-8"))
    except urllib.error.HTTPError:
        return 502, {"error": "gemini"}
    except Exception:
        return 502, {"error": "red"}
    partes = (((data.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
    texto = _limpio(" ".join(p.get("text") or "" for p in partes))
    if not texto:
        return 502, {"error": "gemini"}
    return 200, {"texto": texto}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(CARPETA), **kwargs)

    def log_message(self, fmt, *args):
        return

    def _json(self, codigo, payload):
        cuerpo = json.dumps(payload).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/api/hablar":
            self.send_error(404)
            return
        largo = int(self.headers.get("Content-Length") or 0)
        try:
            data = json.loads(self.rfile.read(largo).decode("utf-8") or "{}")
        except Exception:
            data = {}
        codigo, payload = _hablar(data.get("pregunta") or "", data.get("salmo"), data.get("foto"))
        self._json(codigo, payload)


if __name__ == "__main__":
    _cargar_env()
    puerto = int(os.getenv("PORT") or 8767)
    servidor = ThreadingHTTPServer(("0.0.0.0", puerto), Handler)
    print("Sentinel dashboard en http://127.0.0.1:%s/" % puerto, flush=True)
    servidor.serve_forever()
