/* Nuestra Historia — app.js
   Guarda los recuerdos y fechas especiales en localStorage. Sin servidor. */

const STORAGE_KEY = "nuestraHistoria.v1";
const MILESTONES_KEY = "nuestraHistoria.hitos";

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

let photos = load();
let milestones = loadMilestones();

/* ---------- Persistencia ---------- */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
  } catch {
    toast("⚠️ Sin espacio: la foto es muy grande para el navegador");
  }
}
function loadMilestones() {
  try {
    const raw = localStorage.getItem(MILESTONES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return structuredClone(DEFAULT_MILESTONES);
}
function saveMilestones() {
  localStorage.setItem(MILESTONES_KEY, JSON.stringify(milestones));
}

/* ---------- Utilidades ---------- */
function esc(str = "") {
  return str.replace(/[&<>"']/g, (c) =>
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
  toastTimer = setTimeout(() => snackbar.classList.remove("snackbar--show"), 3200);
}
function compressImage(file) {
  // Redimensiona para que quepa en localStorage (máx. 1280px de lado)
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 1280;
        let { width: w, height: h } = img;
        if (w > MAX || h > MAX) {
          const k = MAX / Math.max(w, h);
          w = Math.round(w * k);
          h = Math.round(h * k);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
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
      <span class="material-icons-round">${m.icon}</span>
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
  emptyState.style.display = sorted.length ? "none" : "block";
  timeline.innerHTML = "";

  const firstDate = sorted.length ? sorted[0].date : null;
  const lastDate  = sorted.length ? sorted[sorted.length - 1].date : null;

  $("#counter").textContent = sorted.length
    ? `${sorted.length} ${sorted.length === 1 ? "recuerdo" : "recuerdos"} guardados`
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
        ${p.img ? `<img class="memory__img" src="${p.img}" alt="${esc(p.title)}" data-full="${p.img}" />` : ""}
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
          <button class="icon-button btn-delete" data-id="${p.id}" title="Eliminar" style="width:38px;height:38px">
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
  currentImg = null;
  $("#fTitle").value = "";
  $("#fDesc").value = "";
  $("#fDate").value = todayISO();
  const prev = $("#photoPreview");
  prev.classList.remove("has-image");
  prev.style.backgroundImage = "";
  btnSave.disabled = true;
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

btnSave.addEventListener("click", () => {
  photos.push({
    id: Date.now().toString(36),
    title: $("#fTitle").value.trim(),
    date: $("#fDate").value,
    desc: $("#fDesc").value.trim(),
    img: currentImg,
  });
  save();
  render();
  closeDialogs();
  toast("💕 Recuerdo guardado");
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
$("#btnMsSave").addEventListener("click", () => {
  milestones.forEach((m, i) => {
    const v = $(`#msDate${i}`).value;
    if (v) m.date = v;
  });
  saveMilestones();
  renderMilestones();
  render();
  closeDialogs();
  toast("💕 Fechas especiales guardadas");
});

/* ---------- Eliminar ---------- */
timeline.addEventListener("click", (e) => {
  const del = e.target.closest(".btn-delete");
  if (del) {
    const card = del.closest(".memory");
    card.style.opacity = "0.4";
    if (confirm("¿Eliminar este recuerdo?")) {
      photos = photos.filter((p) => p.id !== del.dataset.id);
      save();
      render();
      toast("Recuerdo eliminado");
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
  lb.innerHTML = `<img src="${src}" alt="Foto ampliada" />`;
  lb.addEventListener("click", () => lb.remove());
  document.body.appendChild(lb);
}
function closeLightbox() {
  const lb = document.querySelector(".lightbox");
  if (lb) lb.remove();
}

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

renderMilestones();
render();
