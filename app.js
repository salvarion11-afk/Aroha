/* Nuestra Historia — app.js
   Los recuerdos y las fechas especiales se guardan en Firebase (Firestore),
   así se ven en tiempo real desde cualquier móvil u ordenador con el mismo enlace. */

const CODE_KEY = "nuestraHistoria.codigo";
const MAX_IMG_CHARS = 800000; // las reglas de Firestore aceptan < 950000

// Fechas por defecto — ¡cámbialas en «Nuestras fechas especiales» si el año no coincide!
const DEFAULT_MILESTONES = [
  { icon: "waving_hand", label: "Nos conocimos",  date: "2026-04-24" },
  { icon: "restaurant",  label: "Primera cita",   date: "2026-05-01" },
  { icon: "favorite",    label: "Primer beso",    date: "2026-05-07" },
];

const $ = (s) => document.querySelector(s);
const timeline   = $("#timeline");
const emptyState = $("#emptyState");
const dialog     = $("#dialog");
const dialogMs   = $("#dialogMilestones");
const scrim      = $("#scrim");
const snackbar   = $("#snackbar");
const btnSave    = $("#btnSave");

let photos = [];
let milestones = structuredClone(DEFAULT_MILESTONES);
let loaded = false;

/* ---------- Código de pareja (va en el enlace: ...#codigo) ---------- */
const CODE_RE = /^[A-Za-z0-9_-]{16,64}$/;
function newCode() {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => (x % 36).toString(36)).join("");
}
function getCode() {
  const fromUrl = location.hash.slice(1).trim();
  if (CODE_RE.test(fromUrl)) {
    try { localStorage.setItem(CODE_KEY, fromUrl); } catch {}
    return fromUrl;
  }
  let c = null;
  try { c = localStorage.getItem(CODE_KEY); } catch {}
  if (!c || !CODE_RE.test(c)) {
    c = newCode();
    try { localStorage.setItem(CODE_KEY, c); } catch {}
  }
  history.replaceState(null, "", "#" + c);
  return c;
}
const code = getCode();

/* ---------- Firebase ---------- */
const firebaseReady =
  typeof firebase !== "undefined" &&
  typeof firebaseConfig !== "undefined" &&
  firebaseConfig.apiKey &&
  !String(firebaseConfig.apiKey).startsWith("PEGA");

let photosRef = null;
let hitosRef = null;

function initFirebase() {
  firebase.initializeApp(firebaseConfig);
  const base = firebase.firestore().collection("parejas").doc(code);
  photosRef = base.collection("recuerdos");
  hitosRef = base.collection("config").doc("hitos");

  photosRef.onSnapshot(
    (snap) => {
      photos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      loaded = true;
      render();
    },
    (err) => {
      console.error(err);
      loaded = true;
      render();
      toast("⚠️ No se pudieron cargar los recuerdos (revisa las reglas de Firestore)");
    }
  );

  hitosRef.onSnapshot(
    (doc) => {
      const d = doc.exists ? doc.data() : null;
      milestones = d && Array.isArray(d.items) && d.items.length === 3
        ? d.items
        : structuredClone(DEFAULT_MILESTONES);
      renderMilestones();
      render();
    },
    (err) => console.error(err)
  );
}

/* ---------- Utilidades ---------- */
function esc(str = "") {
  return String(str).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
}
function formatShort(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "long" });
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function daysSince(iso) {
  return Math.floor((new Date(todayISO() + "T00:00:00") - new Date(iso + "T00:00:00")) / 86400000);
}
let toastTimer;
function toast(msg) {
  snackbar.textContent = msg;
  snackbar.classList.add("snackbar--show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => snackbar.classList.remove("snackbar--show"), 3600);
}
function compressImage(file) {
  // Reduce la foto hasta que quepa en un documento de Firestore (límite ~1 MB)
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let max = 1100, q = 0.78;
        for (let i = 0; i < 8; i++) {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.round(img.width * k);
          const h = Math.round(img.height * k);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          const url = canvas.toDataURL("image/jpeg", q);
          if (url.length < MAX_IMG_CHARS) return resolve(url);
          max = Math.round(max * 0.85);
          q = Math.max(0.5, q - 0.05);
        }
        reject(new Error("Imagen demasiado grande"));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ---------- Hitos y hero ---------- */
function renderMilestones() {
  const box = $("#milestones");
  box.innerHTML = "";
  const todayMd = todayISO().slice(5); // mes-día

  milestones.forEach((m) => {
    const el = document.createElement("div");
    el.className = "milestone";
    const days = daysSince(m.date);
    const isToday = m.date.slice(5) === todayMd;
    el.innerHTML = `
      <span class="material-icons-round">${esc(m.icon)}</span>
      <div>
        <strong>${esc(m.label)}</strong>
        <small>${isToday ? "🎉 ¡Hoy es el aniversario!" : `Hace ${days} ${days === 1 ? "día" : "días"} · ${formatShort(m.date)}`}</small>
      </div>`;
    box.appendChild(el);
  });

  // Hero: días juntos desde que os conocisteis
  const met = milestones[0]?.date;
  if (met) {
    const days = daysSince(met);
    $("#heroDays").textContent = days.toLocaleString("es-ES");
    $("#heroSince").textContent = `desde el ${formatDate(met)}`;
  }
}

/* ---------- Render de la línea de tiempo ---------- */
function render() {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  emptyState.style.display = loaded && !sorted.length ? "block" : "none";
  timeline.innerHTML = "";

  const firstDate = sorted.length ? sorted[0].date : null;
  const lastDate  = sorted.length ? sorted[sorted.length - 1].date : null;

  $("#counter").textContent = sorted.length
    ? `${sorted.length} ${sorted.length === 1 ? "recuerdo guardado" : "recuerdos guardados"}`
    : "";

  sorted.forEach((p) => {
    const el = document.createElement("article");
    el.className = "memory";
    el.innerHTML = `
      <div class="memory__dot">
        <span class="material-icons-round">photo</span>
        ${p.date === firstDate ? '<span class="memory__badge">INICIO</span>' : ""}
        ${p.date === lastDate && p.date !== firstDate ? '<span class="memory__badge">ÚLTIMO</span>' : ""}
      </div>
      <div class="memory__card">
        ${p.img ? `<img class="memory__img" src="${esc(p.img)}" alt="${esc(p.title)}" data-full="${esc(p.img)}" />` : ""}
        <div class="memory__body">
          <span class="memory__date">
            <span class="material-icons-round">event</span>${formatDate(p.date)}
          </span>
          <h3>${esc(p.title)}</h3>
          ${p.desc ? `<p>${esc(p.desc)}</p>` : ""}
          ${lastDate && p.date === lastDate && sorted.length > 1 ? `
            <span class="memory__days">
              <span class="material-icons-round" style="font-size:15px">celebration</span>
              ¡${daysSince(firstDate)} días desde el primer recuerdo!
            </span>` : ""}
        </div>
        <div class="memory__actions">
          <button class="icon-button btn-delete" data-id="${esc(p.id)}" title="Eliminar" style="width:38px;height:38px">
            <span class="material-icons-round" style="font-size:20px">delete</span>
          </button>
        </div>
      </div>`;
    timeline.appendChild(el);
  });
}

/* ---------- Diálogo de recuerdo ---------- */
let currentImg = null;

function openDialog() {
  if (!firebaseReady) {
    toast("Falta configurar Firebase (mira LEEME-FIREBASE.md)");
    return;
  }
  currentImg = null;
  $("#fTitle").value = "";
  $("#fDesc").value = "";
  $("#fDate").value = todayISO();
  const prev = $("#photoPreview");
  prev.classList.remove("has-image");
  prev.style.backgroundImage = "";
  btnSave.disabled = true;
  btnSave.textContent = "Guardar";
  openScrim();
  dialog.classList.add("dialog--open");
}
function closeDialogs() {
  dialog.classList.remove("dialog--open");
  dialogMs.classList.remove("dialog--open");
  scrim.classList.remove("scrim--open");
}
function openScrim() { scrim.classList.add("scrim--open"); }

$("#btnAdd").addEventListener("click", openDialog);
$("#btnCancel").addEventListener("click", closeDialogs);
scrim.addEventListener("click", closeDialogs);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeDialogs(); closeLightbox(); }
});

/* Foto */
const photoInput = $("#photoInput");
const preview = $("#photoPreview");
preview.addEventListener("click", () => photoInput.click());
photoInput.addEventListener("change", async () => {
  const file = photoInput.files[0];
  if (!file) return;
  try {
    currentImg = await compressImage(file);
    preview.style.backgroundImage = `url(${currentImg})`;
    preview.classList.add("has-image");
    checkValid();
  } catch {
    toast("No se pudo leer la imagen");
  }
  photoInput.value = "";
});

/* Validación: título + fecha + foto obligatorios */
function checkValid() {
  const ok = $("#fTitle").value.trim() && $("#fDate").value && currentImg;
  btnSave.disabled = !ok;
}
$("#fTitle").addEventListener("input", checkValid);
$("#fDate").addEventListener("input", checkValid);

btnSave.addEventListener("click", async () => {
  btnSave.disabled = true;
  btnSave.textContent = "Guardando…";
  try {
    await photosRef.add({
      title: $("#fTitle").value.trim(),
      date: $("#fDate").value,
      desc: $("#fDesc").value.trim(),
      img: currentImg,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    closeDialogs();
    toast("💕 Recuerdo guardado");
  } catch (err) {
    console.error(err);
    btnSave.disabled = false;
    btnSave.textContent = "Guardar";
    toast("⚠️ No se pudo guardar. Revisa tu conexión y las reglas de Firestore");
  }
});

/* ---------- Diálogo de hitos ---------- */
$("#btnMilestones").addEventListener("click", () => {
  milestones.forEach((m, i) => {
    $(`#msDate${i}`).value = m.date;
    const d = daysSince(m.date);
    $(`#msDays${i}`).textContent = `hace ${d} ${d === 1 ? "día" : "días"}`;
  });
  openScrim();
  dialogMs.classList.add("dialog--open");
});
$("#btnMsCancel").addEventListener("click", closeDialogs);
$("#btnMsSave").addEventListener("click", async () => {
  if (!firebaseReady) { toast("Falta configurar Firebase (mira LEEME-FIREBASE.md)"); return; }
  const items = milestones.map((m, i) => {
    const v = $(`#msDate${i}`).value;
    return { ...m, date: v || m.date };
  });
  try {
    await hitosRef.set({ items });
    closeDialogs();
    toast("💕 Fechas especiales guardadas");
  } catch (err) {
    console.error(err);
    toast("⚠️ No se pudieron guardar las fechas");
  }
});

/* ---------- Eliminar ---------- */
timeline.addEventListener("click", async (e) => {
  const del = e.target.closest(".btn-delete");
  if (del) {
    const card = del.closest(".memory");
    card.style.opacity = "0.4";
    if (confirm("¿Eliminar este recuerdo? Se borrará para los dos.")) {
      try {
        await photosRef.doc(del.dataset.id).delete();
        toast("Recuerdo eliminado");
      } catch (err) {
        console.error(err);
        card.style.opacity = "1";
        toast("⚠️ No se pudo eliminar");
      }
    } else {
      card.style.opacity = "1";
    }
    return;
  }
  // Visor de imagen
  const img = e.target.closest(".memory__img");
  if (img) openLightbox(img.dataset.full);
});

/* ---------- Visor a pantalla completa ---------- */
function openLightbox(src) {
  const lb = document.createElement("div");
  lb.className = "lightbox";
  const im = document.createElement("img");
  im.src = src;
  im.alt = "Foto ampliada";
  lb.appendChild(im);
  lb.addEventListener("click", () => lb.remove());
  document.body.appendChild(lb);
}
function closeLightbox() {
  const lb = document.querySelector(".lightbox");
  if (lb) lb.remove();
}

/* ---------- Compartir enlace (lleva el código de pareja) ---------- */
$("#btnShare").addEventListener("click", async () => {
  const url = location.href;
  if (location.protocol === "file:") {
    toast("Primero sube la web (GitHub Pages) y comparte ese enlace");
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("🔗 Enlace copiado. Envíaselo tal cual (incluye el código)");
  } catch {
    prompt("Copia este enlace y envíaselo (incluye el código):", url);
  }
});

/* ---------- Exportar copia de seguridad ---------- */
$("#btnExport").addEventListener("click", () => {
  const data = { fechasEspeciales: milestones, recuerdos: photos };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "nuestra-historia-respaldo.json";
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Copia de seguridad descargada");
});

/* ---------- Enlace al álbum mensual (lleva el código de pareja) ---------- */
$("#btnAlbum").href = "album.html" + location.hash;

/* ---------- Arranque ---------- */
renderMilestones();
if (firebaseReady) {
  initFirebase();
} else {
  loaded = true;
  emptyState.innerHTML = `
    <div class="empty-state__art">🔧</div>
    <h2>Falta conectar Firebase</h2>
    <p>Abre <strong>firebase-config.js</strong>, pega los datos de tu proyecto y recarga.
    Los pasos están en <strong>LEEME-FIREBASE.md</strong>.</p>`;
  render();
}
