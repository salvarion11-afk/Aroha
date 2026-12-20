/* Álbum mensual — album.js
   Agrupa los recuerdos de Firebase por mes, como álbumes mensuales. */

const CODE_KEY = "nuestraHistoria.codigo";

const $ = (s) => document.querySelector(s);
const album      = $("#album");
const emptyState = $("#emptyState");
const snackbar   = $("#snackbar");

let photos = [];
let loaded = false;

/* ---------- Mismo código de pareja que en index ---------- */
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

// Los enlaces entre páginas llevan siempre el código de pareja
$("#btnBack").href   = "index.html"      + location.hash;
$("#btnGoIndex").href = "index.html"     + location.hash;
$("#btnFav1").href   = "favoritos1.html" + location.hash;
$("#btnFav2").href   = "favoritos2.html" + location.hash;

/* ---------- Firebase ---------- */
const firebaseReady =
  typeof firebase !== "undefined" &&
  typeof firebaseConfig !== "undefined" &&
  firebaseConfig.apiKey &&
  !String(firebaseConfig.apiKey).startsWith("PEGA");

let photosRef = null;

if (firebaseReady) {
  firebase.initializeApp(firebaseConfig);
  photosRef = firebase.firestore().collection("parejas").doc(code).collection("recuerdos");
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
      toast("⚠️ No se pudieron cargar los recuerdos");
    }
  );
} else {
  loaded = true;
  emptyState.innerHTML = `
    <div class="empty-state__art">🔧</div>
    <h2>Falta conectar Firebase</h2>
    <p>Abre <strong>firebase-config.js</strong>, pega los datos de tu proyecto y recarga.</p>`;
  render();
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
function monthLabel(iso) {
  const d = new Date(iso + "T00:00:00");
  const s = d.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
let toastTimer;
function toast(msg) {
  snackbar.textContent = msg;
  snackbar.classList.add("snackbar--show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => snackbar.classList.remove("snackbar--show"), 3600);
}

/* ---------- Render: álbumes por mes ---------- */
function render() {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  emptyState.style.display = loaded && !sorted.length ? "block" : "none";
  album.innerHTML = "";

  $("#counter").textContent = sorted.length
    ? `${sorted.length} ${sorted.length === 1 ? "foto" : "fotos"} · ${countMonths(sorted)} ${countMonths(sorted) === 1 ? "mes" : "meses"}`
    : "";

  // Agrupar por mes (clave AAAA-MM)
  const byMonth = new Map();
  sorted.forEach((p) => {
    const key = p.date.slice(0, 7);
    if (!byMonth.has(key)) byMonth.set(key, []);
    byMonth.get(key).push(p);
  });

  // Meses de más reciente a más antiguo
  const months = [...byMonth.keys()].sort((a, b) => b.localeCompare(a));

  months.forEach((key) => {
    const items = byMonth.get(key);
    const section = document.createElement("section");
    section.className = "album-month";
    section.innerHTML = `
      <div class="album-month__header">
        <span class="material-icons-round">calendar_month</span>
        <h2>${esc(monthLabel(items[0].date))}</h2>
        <span class="album-month__count">${items.length} ${items.length === 1 ? "foto" : "fotos"}</span>
      </div>
      <div class="album-grid"></div>`;
    const grid = section.querySelector(".album-grid");

    items.forEach((p) => {
      const cell = document.createElement("figure");
      cell.className = "album-grid__cell";
      cell.innerHTML = `
        ${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.title)}" data-title="${esc(p.title)}" data-date="${esc(formatDate(p.date))}" />` : ""}
        <figcaption>${esc(p.title)}</figcaption>`;
      grid.appendChild(cell);
    });

    album.appendChild(section);
  });
}

function countMonths(sorted) {
  return new Set(sorted.map((p) => p.date.slice(0, 7))).size;
}

/* ---------- Visor a pantalla completa ---------- */
album.addEventListener("click", (e) => {
  const img = e.target.closest("img");
  if (!img) return;
  const lb = document.createElement("div");
  lb.className = "lightbox";
  const wrap = document.createElement("div");
  wrap.className = "lightbox__wrap";
  const im = document.createElement("img");
  im.src = img.src;
  im.alt = img.alt;
  const cap = document.createElement("p");
  cap.className = "lightbox__caption";
  cap.textContent = `${img.dataset.title} · ${img.dataset.date}`;
  wrap.appendChild(im);
  wrap.appendChild(cap);
  lb.appendChild(wrap);
  lb.addEventListener("click", () => lb.remove());
  document.body.appendChild(lb);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const lb = document.querySelector(".lightbox");
    if (lb) lb.remove();
  }
});
