/**
 * Sentinel en el celular. Sin PC. Voz, oído y cámara del navegador.
 */
const CLAVE_NOMBRE = "sentinel_user_name";
const AVISO_PERMISO_CAMARA =
  "Tocá el candadito arriba y poné permitir cámara, y después decime de nuevo activar la cámara";
const NUMEROS_PALABRA = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100,
};

const phone = document.getElementById("phone");
const mirada = document.getElementById("mirada");
const canvas = document.getElementById("lluvia");
const ctx = canvas.getContext("2d");
const saludo = document.getElementById("saludo");
const cajaTexto = document.getElementById("cajaTexto");
const btnEnviar = document.getElementById("btnEnviar");
const linkTeclado = document.getElementById("linkTeclado");
const cajaTeclado = document.getElementById("cajaTeclado");
const oidoVivo = document.getElementById("oidoVivo");
const capaCamara = document.getElementById("capaCamara");
const videoCamara = document.getElementById("videoCamara");
const avisoPermiso = document.getElementById("avisoPermiso");

const GLIFOS = "01アイウエオカキクケコサシスセソタチツテトナニヌネノ";
const PALABRAS_WAKE = ["sentinela", "sentinel", "sentiel", "sentine", "centinela", "centinel", "centiel"];

let estado = "dormido";
let esperandoNombre = false;
let hablando = false;
let ocupado = false;
let camaraAbierta = false;
let streamCamara = null;
let reconocimiento = null;
let quiereEscuchar = false;
let oidoArrancado = false;
let activado = false;
let esperandoSalmo = false;
let columnas = [];
let proximoParpadeo = 0;
let relojOido = 0;
let relojMic = 0;

function sinAcento(texto) {
  return (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function leerNombre() {
  return (localStorage.getItem(CLAVE_NOMBRE) || "").trim();
}

function guardarNombre(nombre) {
  localStorage.setItem(CLAVE_NOMBRE, nombre);
}

function capitalizar(nombre) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1).toLowerCase())
    .join(" ");
}

function extraerNombre(frase) {
  let texto = (frase || "").trim().replace(/[.!?¡¿]+$/g, "");
  const prefijos = [
    /^me llamo\s+/i,
    /^mi nombre es\s+/i,
    /^yo me llamo\s+/i,
    /^yo soy\s+/i,
    /^soy\s+/i,
  ];
  prefijos.forEach((prefijo) => {
    texto = texto.replace(prefijo, "");
  });
  const coincidencia = texto.trim().match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+){0,2}/);
  if (!coincidencia) return "";
  const nombre = capitalizar(coincidencia[0]);
  const plano = sinAcento(nombre);
  if (plano.length < 2) return "";
  if (["sentinel", "hola", "camara", "salmo", "biblia"].includes(plano)) return "";
  return nombre;
}

function pareceTokenWake(token) {
  const t = (token || "").replace(/[^a-z]/g, "");
  if (t.length < 5) return false;
  if (PALABRAS_WAKE.some((palabra) => t === palabra || t.includes(palabra))) return true;
  return t.startsWith("senti") || t.startsWith("centi");
}

function contieneWake(norm) {
  const plano = sinAcento(norm).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!plano) return false;
  if (plano.split(" ").some((token) => pareceTokenWake(token))) return true;
  const junto = plano.replace(/\s+/g, "");
  return PALABRAS_WAKE.some((palabra) => junto.includes(palabra));
}

function quitarWake(norm) {
  const plano = sinAcento(norm).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  return plano.split(" ").filter((token) => token && !pareceTokenWake(token)).join(" ");
}

function pintarEscuchando(texto) {
  if (saludo) saludo.textContent = texto;
}

function borrarOido() {
  if (oidoVivo) oidoVivo.textContent = "";
}

function pintarOido(texto) {
  if (!oidoVivo) return;
  oidoVivo.textContent = texto ? "Escuché: " + texto : "";
  window.clearTimeout(relojOido);
  relojOido = window.setTimeout(borrarOido, 3000);
}

function ponerOjo(modo) {
  estado = modo === "despierto" ? "despierto" : "dormido";
  phone.dataset.estado = estado;
  if (estado === "despierto") {
    phone.classList.remove("abre");
    void phone.offsetWidth;
    phone.classList.add("abre");
    proximoParpadeo = performance.now() + 5000;
    window.setTimeout(() => phone.classList.remove("abre"), 1000);
  }
}

function medirLluvia() {
  const r = mirada.getBoundingClientRect();
  canvas.width = Math.max(1, Math.floor(r.width));
  canvas.height = Math.max(1, Math.floor(r.height));
  const n = Math.ceil(canvas.width / 13);
  columnas = Array.from({ length: n }, () => ({
    y: Math.random() * canvas.height,
    glifo: GLIFOS[Math.floor(Math.random() * GLIFOS.length)],
  }));
}

function dibujarLluvia() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const dormido = estado === "dormido";
  const paso = dormido ? 3.2 : 5.2;
  ctx.font = "13px Consolas, monospace";
  columnas.forEach((col, i) => {
    col.y += paso * (0.65 + ((i * 17) % 5) / 10);
    if (col.y > h + 160) {
      col.y = -Math.random() * 120;
      col.glifo = GLIFOS[Math.floor(Math.random() * GLIFOS.length)];
    }
    const x = i * 13 + 2;
    const largo = dormido ? 10 : 16;
    for (let k = 0; k < largo; k += 1) {
      const y = col.y - k * 15;
      if (y < -8 || y > h + 8) continue;
      const alpha = k === 0 ? 0.95 : Math.max(0, (1 - k / largo) * (dormido ? 0.28 : 0.5));
      ctx.fillStyle = k === 0 ? `rgba(210, 255, 220, ${alpha})` : `rgba(70, 255, 130, ${alpha})`;
      ctx.fillText(GLIFOS[(col.glifo.charCodeAt(0) + k + i) % GLIFOS.length], x, y);
    }
  });
}

function parpadear(ahora) {
  if (estado !== "despierto" || phone.classList.contains("abre") || phone.classList.contains("parpadeo")) return;
  if (ahora < proximoParpadeo) return;
  phone.classList.add("parpadeo");
  window.setTimeout(() => phone.classList.remove("parpadeo"), 180);
  proximoParpadeo = ahora + 5000;
}

function frame(ahora) {
  dibujarLluvia();
  parpadear(ahora);
  requestAnimationFrame(frame);
}

function vozEspanol() {
  const voces = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  return voces.find((v) => /es[-_]?AR/i.test(v.lang))
    || voces.find((v) => /^es/i.test(v.lang))
    || null;
}

function callarMic() {
  window.clearTimeout(relojMic);
  if (!reconocimiento) return;
  try {
    reconocimiento.stop();
  } catch (e) {
    /* ya estaba parado */
  }
}

function programarMic() {
  window.clearTimeout(relojMic);
  relojMic = window.setTimeout(() => {
    if (quiereEscuchar && !hablando) empezarEscucha();
  }, 500);
}

function decir(texto, lento) {
  const dicho = String(texto || "").replace(/\s+/g, " ").trim();
  if (!dicho) return Promise.resolve();
  callarMic();
  hablando = true;
  const synth = window.speechSynthesis;
  if (!synth) {
    hablando = false;
    programarMic();
    return Promise.resolve();
  }
  synth.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(dicho);
    const voz = vozEspanol();
    if (voz) u.voice = voz;
    u.lang = (voz && voz.lang) || "es-ES";
    u.rate = lento ? 0.72 : 0.95;
    u.pitch = lento ? 0.9 : 1;
    const terminar = () => {
      hablando = false;
      programarMic();
      resolve();
    };
    u.onend = terminar;
    u.onerror = terminar;
    synth.speak(u);
  });
}

function ultimaFrase(evento) {
  const resultados = evento && evento.results ? evento.results : [];
  let ultimo = "";
  for (let i = resultados.length - 1; i >= 0; i -= 1) {
    const item = resultados[i];
    if (!item || !item.isFinal) continue;
    const primero = item[0];
    if (primero && primero.transcript) {
      ultimo = primero.transcript.trim();
      break;
    }
  }
  return ultimo.replace(/\s+/g, " ").trim();
}

function asegurarReconocimiento() {
  const Reconocimiento = window.webkitSpeechRecognition || window.SpeechRecognition;
  if (!Reconocimiento) return null;
  if (reconocimiento) return reconocimiento;
  const rec = new Reconocimiento();
  rec.lang = "es-ES";
  rec.interimResults = false;
  rec.continuous = true;
  rec.maxAlternatives = 1;
  rec.onstart = () => {
    oidoArrancado = true;
    phone.classList.add("escuchando-vivo");
    pintarEscuchando("Te estoy escuchando...");
  };
  rec.onresult = (evento) => {
    if (hablando || ocupado) return;
    const texto = ultimaFrase(evento);
    if (!texto) return;
    pintarOido(texto);
    atender(texto);
  };
  rec.onend = () => {
    phone.classList.remove("escuchando-vivo");
    if (!quiereEscuchar || hablando) return;
    programarMic();
  };
  rec.onerror = () => {
    /* no ensuciar la pantalla; el ojo se toca de nuevo si hace falta */
  };
  reconocimiento = rec;
  return rec;
}

function empezarEscucha() {
  const rec = asegurarReconocimiento();
  if (!rec) {
    pintarEscuchando("Este Chrome no puede escuchar. Tocá el enlace de abajo para escribir.");
    return false;
  }
  quiereEscuchar = true;
  try {
    rec.start();
    phone.classList.add("escuchando-vivo");
    pintarEscuchando("Te estoy escuchando...");
    return true;
  } catch (e) {
    const ya = String(e && e.message || "").toLowerCase().includes("already");
    if (ya) {
      phone.classList.add("escuchando-vivo");
      pintarEscuchando("Te estoy escuchando...");
      return true;
    }
    pintarEscuchando("Tocá el ojo otra vez para escucharte");
    return false;
  }
}

function pedirPermisos() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: { ideal: "environment" } },
  }).then((stream) => {
    stream.getTracks().forEach((pista) => pista.stop());
  }).catch(() => {
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    }).then((stream) => {
      stream.getTracks().forEach((pista) => pista.stop());
    }).catch(() => {});
  });
}

function pintarAvisoPermiso(texto) {
  if (!avisoPermiso) return;
  if (!texto) {
    avisoPermiso.hidden = true;
    avisoPermiso.textContent = "";
    return;
  }
  avisoPermiso.hidden = false;
  avisoPermiso.textContent = texto;
}

function fraseLimpia(norm) {
  return sinAcento(norm).replace(/[.,!?¡¿;:]/g, " ").replace(/\s+/g, " ").trim();
}

async function activarCamara() {
  pintarAvisoPermiso("");
  if (estado === "dormido") ponerOjo("despierto");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    }).catch(() => navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    }));
    streamCamara = stream;
    videoCamara.srcObject = stream;
    capaCamara.hidden = false;
    await videoCamara.play();
    camaraAbierta = true;
    await decir("Listo, activé la cámara");
  } catch (error) {
    camaraAbierta = false;
    capaCamara.hidden = true;
    pintarAvisoPermiso(AVISO_PERMISO_CAMARA);
    await decir(AVISO_PERMISO_CAMARA);
  }
}

function detenerCamara() {
  if (streamCamara) streamCamara.getTracks().forEach((pista) => pista.stop());
  streamCamara = null;
  if (videoCamara) videoCamara.srcObject = null;
  camaraAbierta = false;
  capaCamara.hidden = true;
}

async function apagarCamara() {
  detenerCamara();
  pintarAvisoPermiso("");
  ponerOjo("despierto");
  await decir("Listo, apagué la cámara");
}

async function verCamara() {
  if (!camaraAbierta) {
    await decir("Primero decime activar la cámara");
    return;
  }
  await decir(await mirarEnfrente());
}

function pedidoWhatsapp(norm, original) {
  if (!/\b(whatsapp|wsp|guasap|mensaje)\b/.test(norm)) return null;
  if (!/\b(manda|mandale|enviar|envia|enviale|escribi|escribile)\b/.test(norm)) return null;
  const corte = original.replace(/[¿?¡!]/g, " ").replace(/\s+/g, " ").trim();
  const marca = corte.search(/\ba\s+/i);
  let resto = marca >= 0 ? corte.slice(marca).replace(/^a\s+/i, "") : "";
  resto = resto.replace(/\b(un\s+)?(whatsapp|mensaje)\b/ig, " ").replace(/\s+/g, " ").trim();
  let persona = resto;
  let mensaje = "Hola";
  const dice = resto.search(/\b(que\s+diga|y\s+decile|decile|dile)\b/i);
  if (dice >= 0) {
    persona = resto.slice(0, dice).trim();
    mensaje = resto.slice(dice).replace(/^(que\s+diga|y\s+decile|decile|dile)\s+/i, "").trim() || "Hola";
  }
  persona = persona.replace(/[.,]+$/g, "").trim();
  return { persona: persona || "esa persona", mensaje };
}

function esDormir(norm) {
  return /dorm|descans|desconect/.test(norm);
}

function esSalmo(norm) {
  return /salmo|biblia/.test(norm);
}

function palabrasANumero(frase) {
  const tokens = sinAcento(frase)
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((t) => t && t !== "y" && t !== "el" && t !== "la" && t !== "del" && t !== "numero" && t !== "por" && t !== "favor");
  if (!tokens.length) return 0;
  let valor = 0;
  let uso = false;
  tokens.forEach((token) => {
    if (NUMEROS_PALABRA[token] == null) return;
    valor += NUMEROS_PALABRA[token];
    uso = true;
  });
  return uso ? valor : 0;
}

function extraerNumeroSalmo(norm) {
  const plano = sinAcento(norm || "");
  const conDigito = plano.match(/salmo[s]?\s+(\d{1,3})\b/) || plano.match(/\b(\d{1,3})\s+salmo[s]?\b/);
  if (conDigito) {
    const n = parseInt(conDigito[1], 10);
    if (n >= 1 && n <= 150) return n;
  }
  const despues = plano.match(/salmo[s]?\s+([a-z\s]+)/);
  if (despues) {
    const n = palabrasANumero(despues[1]);
    if (n >= 1 && n <= 150) return n;
  }
  if (esperandoSalmo) {
    const solo = plano.match(/\b(\d{1,3})\b/);
    if (solo) {
      const n = parseInt(solo[1], 10);
      if (n >= 1 && n <= 150) return n;
    }
    const n = palabrasANumero(plano);
    if (n >= 1 && n <= 150) return n;
  }
  return 0;
}

function esActivarCamara(norm) {
  const f = fraseLimpia(norm);
  return f.includes("camara") && (f.includes("activar") || f.includes("activa"));
}

function esApagarCamara(norm) {
  const f = fraseLimpia(norm);
  return f.includes("camara") && (f.includes("apaga") || f.includes("cerra"));
}

function esQueVes(norm) {
  const f = fraseLimpia(norm);
  return (
    f.includes("que tengo enfrente")
    || f.includes("que tenes enfrente")
    || f.includes("que ves")
    || f.includes("que hay adelante")
    || f.includes("que hay enfrente")
    || f.includes("que hay delante")
    || f.includes("decime lo que ves")
    || f.includes("que es esto")
    || f.includes("que tengo aca")
  );
}

function fotoDeCamara() {
  if (!videoCamara || !camaraAbierta) return "";
  const ancho = videoCamara.videoWidth || 0;
  const alto = videoCamara.videoHeight || 0;
  if (!ancho || !alto) return "";
  const tope = 768;
  const escala = Math.min(1, tope / Math.max(ancho, alto));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(ancho * escala));
  lienzo.height = Math.max(1, Math.round(alto * escala));
  const dibujo = lienzo.getContext("2d");
  if (!dibujo) return "";
  dibujo.drawImage(videoCamara, 0, 0, lienzo.width, lienzo.height);
  const data = lienzo.toDataURL("image/jpeg", 0.7);
  return data.replace(/^data:image\/jpeg;base64,/, "");
}

function esQuienSos(norm) {
  return /quien sos|quien eres/.test(norm);
}

function esQuienEsRomar(norm) {
  const f = fraseLimpia(norm);
  return f.includes("quien es romar") || f.includes("quien fue romar");
}

function esQuienCreo(norm) {
  const f = fraseLimpia(norm);
  return (
    f.includes("quien te creo")
    || f.includes("quien te hizo")
    || f.includes("quien te programo")
    || f.includes("quien te invento")
    || f.includes("quien es tu creador")
    || f.includes("quien te desarrollo")
    || f.includes("de donde saliste")
  );
}

function preguntaGemini(original) {
  const palabras = String(original || "").split(/\s+/);
  return palabras.filter((p) => !pareceTokenWake(sinAcento(p))).join(" ").replace(/^(hola|hey|oye)[,.\s]+/i, "").trim();
}

async function preguntarGemini(pregunta, extra) {
  const esVision = !!(extra && extra.foto);
  if (!esVision && !(extra && extra.salmo) && fraseLimpia(pregunta).includes("camara")) {
    return "";
  }
  try {
    const respuesta = await fetch("/api/hablar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ pregunta: pregunta || "", nombre: leerNombre() || "" }, extra || {})),
      signal: AbortSignal.timeout(extra && extra.salmo ? 30000 : esVision ? 25000 : 15000),
    });
    const data = await respuesta.json().catch(() => ({}));
    const texto = String((data && data.texto) || "").trim();
    if (!respuesta.ok || !texto) throw new Error("gemini");
    return texto;
  } catch (e) {
    if (esVision) return "No veo bien, ¿me podés mostrar de nuevo?";
    return "Perdoname, no te escuché bien, ¿me repetís?";
  }
}

async function mirarEnfrente() {
  const foto = fotoDeCamara();
  if (!foto) return "No veo bien, ¿me podés mostrar de nuevo?";
  return preguntarGemini("", { foto: foto });
}

async function leerSalmo(numero) {
  return preguntarGemini(
    "Decime el Salmo " + numero + " completo en español, Reina-Valera, en forma simple para una persona mayor, sin agregar comentarios. Si no existe, decilo.",
    { salmo: numero }
  );
}

async function despertar() {
  const nombre = leerNombre();
  ponerOjo("despierto");
  await decir(nombre ? "Te escucho " + nombre + ", ¿qué necesitás?" : "Te escucho, ¿qué necesitás?");
}

async function dormir() {
  detenerCamara();
  pintarAvisoPermiso("");
  ponerOjo("dormido");
  const nombre = leerNombre();
  await decir(nombre ? "Me quedo acá cuidándote, " + nombre : "Me quedo acá cuidándote.");
  pintarEscuchando("Te estoy escuchando...");
}

async function atender(texto, desdeTexto) {
  const dicho = (texto || "").trim();
  if (!dicho) return;
  if (!desdeTexto && (ocupado || hablando)) return;
  ocupado = true;
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  hablando = false;
  try {
    const norm = sinAcento(dicho);
    const resto = quitarWake(norm).replace(/^(hola|hey|oye)\s+/, "").trim();
    const desperto = contieneWake(norm);

    if (esActivarCamara(norm) || esActivarCamara(resto)) {
      await activarCamara();
      return;
    }
    if (esApagarCamara(norm) || esApagarCamara(resto)) {
      await apagarCamara();
      return;
    }
    if (esQueVes(norm) || esQueVes(resto)) {
      await verCamara();
      return;
    }

    if (esDormir(norm) || esDormir(resto)) {
      esperandoNombre = false;
      esperandoSalmo = false;
      await dormir();
      return;
    }

    if (esSalmo(norm) || esSalmo(resto) || esperandoSalmo) {
      const numero = extraerNumeroSalmo(norm) || extraerNumeroSalmo(resto);
      if (!numero) {
        esperandoSalmo = true;
        if (estado === "dormido") ponerOjo("despierto");
        await decir("¿Qué salmo querés que te lea?");
        return;
      }
      esperandoSalmo = false;
      if (estado === "dormido") ponerOjo("despierto");
      await decir(await leerSalmo(numero), true);
      return;
    }

    if (esQuienEsRomar(norm) || esQuienEsRomar(resto)) {
      if (estado === "dormido") ponerOjo("despierto");
      await decir("Romar es mi creador, él me hizo para acompañarte y ayudarte en lo que necesites");
      return;
    }

    if (esQuienCreo(norm) || esQuienCreo(resto)) {
      if (estado === "dormido") ponerOjo("despierto");
      await decir("Me creó Romar, él me hizo para acompañarte y ayudarte en lo que necesites");
      return;
    }

    if (esperandoNombre) {
      const nombre = extraerNombre(dicho);
      if (!nombre) {
        await decir("No llegué a escuchar el nombre. ¿Cómo te llamás?");
        return;
      }
      guardarNombre(nombre);
      esperandoNombre = false;
      ponerOjo("despierto");
      await decir("Hola " + nombre + ", te escucho");
      return;
    }

    if (estado === "dormido" && !desperto && !desdeTexto) return;

    if (desperto && (!resto || /^(hola|hey|oye)$/.test(resto))) {
      await despertar();
      return;
    }

    if (esQuienSos(norm) || esQuienSos(resto)) {
      if (estado === "dormido") ponerOjo("despierto");
      await decir("Soy Sentinel, estoy acá para cuidarte");
      return;
    }

    const whatsapp = pedidoWhatsapp(norm, dicho) || pedidoWhatsapp(resto, dicho);
    if (whatsapp) {
      if (estado === "dormido") ponerOjo("despierto");
      const url = "https://wa.me/?text=" + encodeURIComponent(whatsapp.mensaje);
      await decir("Te preparo el mensaje, tocá enviar cuando quieras");
      window.open(url, "_blank");
      return;
    }

    if (fraseLimpia(norm).includes("camara") || fraseLimpia(resto).includes("camara")) {
      await decir("Decime activar la cámara o apagar la cámara");
      return;
    }

    const pregunta = preguntaGemini(dicho);
    if (!pregunta) {
      if (desperto) await despertar();
      return;
    }
    if (estado === "dormido") ponerOjo("despierto");
    const respuesta = await preguntarGemini(pregunta);
    if (respuesta) await decir(respuesta);
  } finally {
    ocupado = false;
    borrarOido();
    if (quiereEscuchar && !hablando) programarMic();
  }
}

function tocarOjo() {
  ponerOjo("despierto");
  phone.classList.add("escuchando-vivo");
  if (window.speechSynthesis) window.speechSynthesis.getVoices();
  const arranco = empezarEscucha();
  if (arranco) pintarEscuchando("Te estoy escuchando...");
  if (activado) return;
  activado = true;
  pedirPermisos();
  const nombre = leerNombre();
  if (!nombre) {
    esperandoNombre = true;
    decir("Hola, ¿cómo te llamás?");
    return;
  }
  decir("Hola " + nombre + ", te escucho");
}

function enviarTexto() {
  const dicho = (cajaTexto && cajaTexto.value || "").trim();
  if (!dicho) return;
  cajaTexto.value = "";
  pintarOido(dicho);
  atender(dicho, true);
}

mirada.addEventListener("click", () => {
  tocarOjo();
});

mirada.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" || evento.key === " ") {
    evento.preventDefault();
    tocarOjo();
  }
});

if (linkTeclado) {
  linkTeclado.addEventListener("click", () => {
    if (!cajaTeclado) return;
    cajaTeclado.hidden = !cajaTeclado.hidden;
    if (!cajaTeclado.hidden && cajaTexto) cajaTexto.focus();
  });
}

if (btnEnviar) {
  btnEnviar.addEventListener("click", () => {
    enviarTexto();
  });
}

if (cajaTexto) {
  cajaTexto.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") enviarTexto();
  });
}

window.addEventListener("resize", medirLluvia);
window.addEventListener("pagehide", detenerCamara);
medirLluvia();
requestAnimationFrame(frame);
if (window.speechSynthesis) window.speechSynthesis.getVoices();
