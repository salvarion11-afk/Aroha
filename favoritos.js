/* Favoritas — favoritos.js
   Cada persona tiene su página (favoritos1.html / favoritos2.html) con sus
   10 fotos favoritas, guardadas en Firebase. La página indica su número en
   <body data-persona="1|2">. */

const CODE_KEY = "nuestraHistoria.codigo";
const MAX_IMG_CHARS = 800000; // límite de las reglas de Firestore
const MAX_FOTOS = 10;

const persona = document.body.dataset.persona || "1";

const $ = (s) => document.querySelector(s);
const grid       = $("#favGrid");
const emptyState = $("#emptyState");
const dialog     = $("#dialog");
const scrim      = $("#scrim");
const snackbar   = $("#snackbar");
const btnSave    = $("#btnSave");
const btnAdd     = $("#btnAdd");

let fotos = [];
let loaded = false;
let currentImg = null;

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
$("#btnBack").href = "index.html" + location.hash;
$("#btnAlbum").href = "album.html" + location.hash;

/* ---------- Firebase ---------- */
const firebaseReady =
  typeof firebase !== "undefined" &&
  typeof firebaseConfig !== "undefined" &&
  firebaseConfig.apiKey &&
  !String(firebaseConfig.apiKey).startsWith("PEGA");

let fotosRef = null;
let nombreRef = null;

if (firebaseReady) {
  firebase.initializeApp(firebaseConfig);
  const base = firebase.firestore().collection("parejas").doc(code);
  fotosRef   = base.collection("favoritos").doc(persona).collection("fotos");
  nombreRef  = base.collection("config").doc("nombre" + persona);

  fotosRef.onSnapshot(
    (snap) => {
      fotos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      loaded = true;
      render();
    },
    (err) => {
      console.error(err);
      loaded = true;
      render();
      toast("⚠️ No se pudieron cargar las fotos");
    }
  );

  nombreRef.onSnapshot(
    (doc) => {
      if (doc.exists && doc.data().valor) {
        $("#pageTitle").textContent = doc.data().valor;
      }
    },
    (err) => console.error(err)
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
let toastTimer;
function toast(msg) {
  snackbar.textContent = msg;
  snackbar.classList.add("snackbar--show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => snackbar.classList.remove("snackbar--show"), 3600);
}
function compressImage(file) {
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

/* ---------- Render ---------- */
function render() {
  const sorted = [...fotos].sort((a, b) => {
    const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
    return ta - tb;
  });
  emptyState.style.display = loaded && !sorted.length ? "block" : "none";
  grid.innerHTML = "";

  $("#counter").textContent = `${sorted.length}/${MAX_FOTOS} fotos`;

  // Desactivar el FAB cuando se llega al máximo
  const full = sorted.length >= MAX_FOTOS;
  btnAdd.disabled = full;
  btnAdd.style.opacity = full ? "0.5" : "1";
  btnAdd.style.pointerEvents = full ? "none" : "auto";

  sorted.forEach((p, i) => {
    const el = document.createElement("figure");
    el.className = "fav-grid__cell";
    el.innerHTML = `
      <span class="fav-grid__num">${i + 1}</span>
      ${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.note || "Foto favorita")}" data-note="${esc(p.note || "")}" />` : ""}
      ${p.note ? `<figcaption>${esc(p.note)}</figcaption>` : ""}
      <button class="icon-button fav-grid__del" data-id="${esc(p.id)}" title="Quitar">
        <span class="material-icons-round" style="font-size:18px">delete</span>
      </button>`;
    grid.appendChild(el);
  });
}

/* ---------- Diálogo ---------- */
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
    btnSave.disabled = false;
  } catch {
    toast("No se pudo leer la imagen");
  }
  photoInput.value = "";
});

function openDialog() {
  if (!firebaseReady) {
    toast("Falta configurar Firebase");
    return;
  }
  if (fotos.length >= MAX_FOTOS) {
    toast(`Máximo ${MAX_FOTOS} fotos favoritas`);
    return;
  }
  currentImg = null;
  $("#fNote").value = "";
  preview.classList.remove("has-image");
  preview.style.backgroundImage = "";
  btnSave.disabled = true;
  btnSave.textContent = "Guardar";
  scrim.classList.add("scrim--open");
  dialog.classList.add("dialog--open");
}
function closeDialogs() {
  dialog.classList.remove("dialog--open");
  scrim.classList.remove("scrim--open");
}

btnAdd.addEventListener("click", openDialog);
$("#btnCancel").addEventListener("click", closeDialogs);
scrim.addEventListener("click", closeDialogs);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeDialogs(); closeLightbox(); }
});

btnSave.addEventListener("click", async () => {
  btnSave.disabled = true;
  btnSave.textContent = "Guardando…";
  try {
    await fotosRef.add({
      img: currentImg,
      note: $("#fNote").value.trim(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    closeDialogs();
    toast("💕 Foto favorita guardada");
  } catch (err) {
    console.error(err);
    btnSave.disabled = false;
    btnSave.textContent = "Guardar";
    toast("⚠️ No se pudo guardar. Revisa tu conexión y las reglas de Firestore");
  }
});

/* ---------- Editar nombre de la página ---------- */
$("#btnEditName").addEventListener("click", async () => {
  const actual = $("#pageTitle").textContent;
  const nuevo = prompt("¿Quién es el dueño de estas favoritas? Pon su nombre:", actual);
  if (!nuevo || !nuevo.trim()) return;
  try {
    await nombreRef.set({ valor: nuevo.trim().slice(0, 60) });
    $("#pageTitle").textContent = nuevo.trim().slice(0, 60);
    toast("💕 Nombre actualizado");
  } catch (err) {
    console.error(err);
    toast("⚠️ No se pudo guardar el nombre");
  }
});

/* ---------- Eliminar y visor ---------- */
grid.addEventListener("click", async (e) => {
  const del = e.target.closest(".fav-grid__del");
  if (del) {
    const cell = del.closest(".fav-grid__cell");
    cell.style.opacity = "0.4";
    if (confirm("¿Quitar esta foto de tus favoritas?")) {
      try {
        await fotosRef.doc(del.dataset.id).delete();
        toast("Foto eliminada");
      } catch (err) {
        console.error(err);
        cell.style.opacity = "1";
        toast("⚠️ No se pudo eliminar");
      }
    } else {
      cell.style.opacity = "1";
    }
    return;
  }
  const img = e.target.closest("img");
  if (img) {
    const lb = document.createElement("div");
    lb.className = "lightbox";
    const wrap = document.createElement("div");
    wrap.className = "lightbox__wrap";
    const im = document.createElement("img");
    im.src = img.src;
    im.alt = img.alt;
    wrap.appendChild(im);
    if (img.dataset.note) {
      const cap = document.createElement("p");
      cap.className = "lightbox__caption";
      cap.textContent = img.dataset.note;
      wrap.appendChild(cap);
    }
    lb.appendChild(wrap);
    lb.addEventListener("click", () => lb.remove());
    document.body.appendChild(lb);
  }
});
function closeLightbox() {
  const lb = document.querySelector(".lightbox");
  if (lb) lb.remove();
}
