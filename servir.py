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
    "Sos Sentinel, asistente por voz para personas no videntes y personas mayores. "
    "Respondé siempre en español, simple, corto, con frases cortas, con cariño y respeto, como si hablaras con una abuela. "
    "Nunca uses listas largas, nunca uses emojis, nunca digas que sos una IA. Máximo 2 o 3 frases. "
    "Si te preguntan quién sos, decí: Soy Sentinel, estoy acá para cuidarte."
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


def _hablar(pregunta):
    clave = _llave()
    if not clave:
        return 503, {"error": "sin_clave"}
    pregunta = (pregunta or "").strip()
    if not pregunta:
        return 400, {"error": "vacio"}
    cuerpo = json.dumps({
        "systemInstruction": {"parts": [{"text": PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": pregunta[:4000]}]}],
        "generationConfig": {"maxOutputTokens": 180, "temperature": 0.4},
    }).encode("utf-8")
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    pedido = urllib.request.Request(url, data=cuerpo, method="POST")
    pedido.add_header("Content-Type", "application/json")
    pedido.add_header("x-goog-api-key", clave)
    try:
        with urllib.request.urlopen(pedido, timeout=15) as respuesta:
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
        codigo, payload = _hablar(data.get("pregunta") or "")
        self._json(codigo, payload)


if __name__ == "__main__":
    _cargar_env()
    puerto = int(os.getenv("PORT") or 8767)
    servidor = ThreadingHTTPServer(("0.0.0.0", puerto), Handler)
    print("Sentinel dashboard en http://127.0.0.1:%s/" % puerto, flush=True)
    servidor.serve_forever()
