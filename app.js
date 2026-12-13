/**
 * Sentinel en el celular. Sin PC. Voz, oído y cámara del navegador.
 */
const CLAVE_NOMBRE = "sentinel_user_name";
const SALMO_23 =
  "El Señor es mi pastor, nada me falta. En verdes prados me hace descansar. " +
  "Junto a quietas aguas me pastorea. Aunque camine por valle de sombra, no temeré, porque vos estás conmigo.";

const phone = document.getElementById("phone");
const mirada = document.getElementById("mirada");
const canvas = document.getElementById("lluvia");
const ctx = canvas.getContext("2d");
const saludo = document.getElementById("saludo");
const btnActivar = document.getElementById("btnActivar");
const btnProbarVoz = document.getElementById("btnProbarVoz");
const estadoMic = document.getElementById("estadoMic");
const cajaTexto = document.getElementById("cajaTexto");
const btnEnviar = document.getElementById("btnEnviar");
const oidoVivo = document.getElementById("oidoVivo");
const capaCamara = document.getElementById("capaCamara");
const videoCamara = document.getElementById("videoCamara");
const textoCamara = document.getElementById("textoCamara");
const btnPermisoCamara = document.getElementById("btnPermisoCamara");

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
let columnas = [];
let proximoParpadeo = 0;
let pruebaHasta = 0;
let ultimoEscuchado = "";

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

function pintarSaludo(texto) {
  if (saludo) saludo.textContent = texto;
}

function pintarMic(texto, ok) {
  if (!estadoMic) return;
  estadoMic.textContent = texto;
  estadoMic.dataset.ok = ok ? "1" : "0";
}

function pintarOido(texto) {
  if (!oidoVivo) return;
  oidoVivo.hidden = false;
  oidoVivo.textContent = texto ? "Escuché: " + texto : "Escuché: …";
}

function motivoMic(error) {
  if (error === "not-allowed") return "sin permiso";
  if (error === "no-speech") return "no-speech, no se oyó nada";
  if (error === "network") return "sin internet";
  if (error === "audio-capture") return "no hay micrófono";
  if (error === "service-not-allowed") return "el servicio de voz está bloqueado";
  if (error === "aborted") return "se cortó";
  return error || "no arrancó";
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

function decir(texto, lento) {
  const dicho = String(texto || "").replace(/\s+/g, " ").trim();
  if (!dicho) return Promise.resolve();
  hablando = true;
  pintarSaludo(dicho);
  const synth = window.speechSynthesis;
  if (!synth) {
    hablando = false;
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
      resolve();
    };
    u.onend = terminar;
    u.onerror = terminar;
    synth.speak(u);
  });
}

function pararEscucha() {
  quiereEscuchar = false;
  if (!reconocimiento) return;
  try {
    reconocimiento.stop();
  } catch (e) {
    /* ya estaba parado */
  }
}

function transcripcion(evento) {
  const dichos = [];
  const resultados = evento && evento.results ? evento.results : [];
  for (let i = 0; i < resultados.length; i += 1) {
    const primero = resultados[i][0];
    if (primero && primero.transcript) dichos.push(primero.transcript.trim());
  }
  return dichos.join(" ").replace(/\s+/g, " ").trim();
}

function asegurarReconocimiento() {
  const Reconocimiento = window.webkitSpeechRecognition || window.SpeechRecognition;
  if (!Reconocimiento) return null;
  if (reconocimiento) return reconocimiento;
  const rec = new Reconocimiento();
  rec.lang = "es-ES";
  rec.interimResults = false;
  rec.continuous = true;
  rec.onstart = () => {
    oidoArrancado = true;
    pintarMic("Micrófono: ACTIVADO", true);
    phone.classList.add("escuchando-vivo");
  };
  rec.onresult = (evento) => {
    const texto = transcripcion(evento);
    if (!texto) return;
    ultimoEscuchado = texto;
    pintarOido(texto);
    if (pruebaHasta && Date.now() < pruebaHasta) return;
    if (hablando || ocupado) return;
    atender(texto);
  };
  rec.onend = () => {
    phone.classList.remove("escuchando-vivo");
    if (!quiereEscuchar) return;
    pintarMic("Micrófono: se cortó. Tocá TE ESTOY ESCUCHANDO", false);
  };
  rec.onerror = (evento) => {
    const error = evento && evento.error;
    pintarMic("Micrófono: ERROR - " + motivoMic(error), false);
  };
  reconocimiento = rec;
  return rec;
}

function empezarEscucha() {
  const rec = asegurarReconocimiento();
  if (!rec) {
    pintarMic("Micrófono: ERROR - este Chrome no puede escuchar", false);
    pintarSaludo("Micrófono: ERROR - este Chrome no puede escuchar");
    return false;
  }
  quiereEscuchar = true;
  try {
    rec.start();
    pintarMic("Micrófono: ACTIVADO", true);
    return true;
  } catch (e) {
    const ya = String(e && e.message || "").toLowerCase().includes("already");
    if (ya) {
      pintarMic("Micrófono: ACTIVADO", true);
      return true;
    }
    pintarMic("Micrófono: ERROR - " + (e.message || "no arrancó"), false);
    pintarSaludo("Micrófono: ERROR - " + (e.message || "no arrancó"));
    return false;
  }
}

async function pedirPermisos() {
  const audio = await navigator.mediaDevices.getUserMedia({ audio: true });
  audio.getTracks().forEach((pista) => pista.stop());
  try {
    const video = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
    });
    video.getTracks().forEach((pista) => pista.stop());
  } catch (e) {
    /* la cámara se pide de nuevo cuando la abran */
  }
}

async function abrirCamara() {
  const nombre = leerNombre();
  textoCamara.textContent = nombre ? "Te estoy acompañando, " + nombre : "Te estoy acompañando";
  btnPermisoCamara.hidden = true;
  capaCamara.hidden = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { exact: "environment" } },
    }).catch(() => navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    }));
    streamCamara = stream;
    videoCamara.srcObject = stream;
    await videoCamara.play();
    camaraAbierta = true;
  } catch (e) {
    camaraAbierta = false;
    btnPermisoCamara.hidden = false;
  }
}

function cerrarCamara() {
  if (streamCamara) streamCamara.getTracks().forEach((pista) => pista.stop());
  streamCamara = null;
  videoCamara.srcObject = null;
  camaraAbierta = false;
  capaCamara.hidden = true;
  btnPermisoCamara.hidden = true;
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
  return norm.includes("anda a dormir") || norm.includes("andate a dormir") || /\bdormite\b/.test(norm);
}

function esSalmo(norm) {
  return norm.includes("salmo") || norm.includes("biblia");
}

function esAbrirCamara(norm) {
  if (norm.includes("acompaname") || norm.includes("acompan")) return true;
  return (/\b(abri|abrir|abre|prende|prender)\b/.test(norm) && norm.includes("camara"));
}

function esCerrarCamara(norm) {
  return (/\b(apaga|apagar|cierra|cerrar|cerra)\b/.test(norm) && norm.includes("camara"));
}

function preguntaGemini(original) {
  const palabras = String(original || "").split(/\s+/);
  return palabras.filter((p) => !pareceTokenWake(sinAcento(p))).join(" ").replace(/^(hola|hey|oye)[,.\s]+/i, "").trim();
}

async function preguntarGemini(pregunta) {
  try {
    const respuesta = await fetch("/api/hablar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pregunta: pregunta || "", nombre: leerNombre() || "" }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await respuesta.json().catch(() => ({}));
    const texto = String((data && data.texto) || "").trim();
    if (!respuesta.ok || !texto) throw new Error("gemini");
    return texto;
  } catch (e) {
    return "Perdoname, no te escuché bien, ¿me repetís?";
  }
}

async function despertar() {
  const nombre = leerNombre();
  ponerOjo("despierto");
  await decir(nombre ? "Te escucho " + nombre + ", ¿qué necesitás?" : "Te escucho, ¿qué necesitás?");
}

async function dormir() {
  cerrarCamara();
  ponerOjo("dormido");
  const nombre = leerNombre();
  await decir(nombre ? "Me quedo acá cuidándote, " + nombre : "Me quedo acá cuidándote.");
  pintarSaludo("Hola, soy Sentinel");
}

async function atender(texto, desdeTexto) {
  const dicho = (texto || "").trim();
  if (!dicho) return;
  if (!desdeTexto && (ocupado || hablando)) return;
  ocupado = true;
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  hablando = false;
  try {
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

    const norm = sinAcento(dicho);
    const resto = quitarWake(norm).replace(/^(hola|hey|oye)\s+/, "").trim();
    const desperto = contieneWake(norm);

    if (estado === "dormido" && !desperto) return;

    if (desperto && (!resto || /^(hola|hey|oye)$/.test(resto))) {
      await despertar();
      return;
    }

    if (esDormir(norm) || esDormir(resto)) {
      await dormir();
      return;
    }

    if (esCerrarCamara(norm) || esCerrarCamara(resto)) {
      cerrarCamara();
      const nombre = leerNombre();
      ponerOjo("despierto");
      pintarSaludo(nombre ? "Hola " + nombre + ", te escucho" : "Hola, soy Sentinel");
      await decir("Listo, apagué la cámara.");
      return;
    }

    if (esAbrirCamara(norm) || esAbrirCamara(resto)) {
      if (estado === "dormido") ponerOjo("despierto");
      await abrirCamara();
      if (!camaraAbierta) return;
      const nombre = leerNombre();
      await decir(nombre ? "Te estoy acompañando, " + nombre : "Te estoy acompañando.");
      return;
    }

    if (esSalmo(norm) || esSalmo(resto)) {
      if (estado === "dormido") ponerOjo("despierto");
      await decir(SALMO_23, true);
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

    const pregunta = preguntaGemini(dicho);
    if (!pregunta) {
      if (desperto) await despertar();
      return;
    }
    if (estado === "dormido") ponerOjo("despierto");
    await decir(await preguntarGemini(pregunta));
  } finally {
    ocupado = false;
    if (quiereEscuchar) empezarEscucha();
  }
}

function tocarActivar() {
  btnActivar.textContent = "TE ESTOY ESCUCHANDO...";
  ponerOjo("despierto");
  phone.classList.add("escuchando-vivo");
  if (window.speechSynthesis) window.speechSynthesis.getVoices();
  const arranco = empezarEscucha();
  if (arranco) pintarMic("Micrófono: ACTIVADO", true);
  if (activado) return;
  activado = true;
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

async function probarVoz() {
  pruebaHasta = Date.now() + 5000;
  ultimoEscuchado = "";
  pintarOido("…");
  btnActivar.textContent = "TE ESTOY ESCUCHANDO...";
  ponerOjo("despierto");
  empezarEscucha();
  await decir("¿Me escuchás?");
  window.setTimeout(() => {
    pruebaHasta = 0;
    pintarOido(ultimoEscuchado || "(nada en 5 segundos)");
  }, 5000);
}

btnActivar.addEventListener("click", () => {
  tocarActivar();
});

if (btnProbarVoz) {
  btnProbarVoz.addEventListener("click", () => {
    probarVoz();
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

btnPermisoCamara.addEventListener("click", () => {
  abrirCamara();
});

window.addEventListener("resize", medirLluvia);
window.addEventListener("pagehide", cerrarCamara);
medirLluvia();
requestAnimationFrame(frame);
if (window.speechSynthesis) window.speechSynthesis.getVoices();
