"use strict";

const canvas = document.getElementById("paper-canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const textInput = document.getElementById("text-input");
const undoButton = document.getElementById("undo-button");
const emptyOverlay = document.getElementById("empty-overlay");
const toast = document.getElementById("toast");
const paperFrame = document.querySelector(".paper-frame");

const state = {
  mode: "write",
  ink: "#183e56",
  font: "serif",
  fontSize: 26,
  imageLoaded: false,
  erasing: false,
  drawing: false,
  brushSize: 24,
  undoStack: [],
  toastTimer: null,
};

const fontFamilies = {
  serif: '"Amiri", "Noto Naskh Arabic", serif',
  sans: '"IBM Plex Sans Arabic", "Noto Sans Arabic", sans-serif',
  calligraphy: '"Aref Ruqaa", "Amiri", serif',
};

const arabicDigits = (value) => String(value).replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[digit]);

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2800);
}

function saveUndo() {
  if (!state.imageLoaded) return;
  if (state.undoStack.length >= 12) state.undoStack.shift();
  state.undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  undoButton.disabled = false;
}

function undo() {
  const previous = state.undoStack.pop();
  if (!previous) return;
  ctx.putImageData(previous, 0, 0);
  undoButton.disabled = state.undoStack.length === 0;
  showToast("تم التراجع عن آخر تعديل");
}

function drawLinedPaper() {
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = "#fffefa";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.strokeStyle = "#dfe9e5";
  ctx.lineWidth = 1;
  for (let y = 96; y < height - 66; y += 58) {
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(width - 56, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#eac8c3";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(width - 91, 48);
  ctx.lineTo(width - 91, height - 48);
  ctx.stroke();
  ctx.restore();
}

function wrapArabicText(text, maxWidth) {
  const paragraphs = text.split(/\n/);
  const lines = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    const words = paragraph.trim().split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function renderWriting() {
  drawLinedPaper();
  paperFrame.style.setProperty("--paper-aspect", String(canvas.width / canvas.height));
  const margin = 132;
  const lineHeight = state.fontSize * 2.16;
  ctx.font = `${state.fontSize * 1.44}px ${fontFamilies[state.font]}`;
  ctx.fillStyle = state.ink;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  const lines = wrapArabicText(textInput.value || "", canvas.width - margin * 2);
  const limit = Math.max(1, Math.floor((canvas.height - 188) / lineHeight));
  lines.slice(0, limit).forEach((line, index) => {
    if (!line) return;
    const baseline = 122 + index * lineHeight + (index % 2 ? 1 : 0);
    ctx.fillText(line, canvas.width - margin, baseline, canvas.width - margin * 2);
  });
}

function updateCharacterCount() {
  const count = textInput.value.length;
  document.getElementById("char-count").textContent = `${arabicDigits(count)} ${count === 1 ? "حرف" : "حرفاً"}`;
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode-button").forEach((button) => {
    const selected = button.dataset.mode === mode;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  const editing = mode === "edit";
  document.querySelector(".write-controls").hidden = editing;
  document.querySelector(".edit-controls").hidden = !editing;
  document.getElementById("controls-title").textContent = editing ? "تحرير صورتك" : "نصّك بخط اليد";
  document.getElementById("controls-subtitle").textContent = editing ? "غيّر الحبر أو امسح ما تريد" : "اكتب أو الصق النص هنا";
  document.getElementById("preview-title").textContent = editing ? "معاينة الصورة" : "معاينة الورقة";
  document.getElementById("canvas-tip").innerHTML = editing
    ? '<span class="tip-star">✳</span> اسحب فوق الكتابة لتفعيل الممحاة'
    : '<span class="tip-star">✳</span> يتغيّر شكل الكتابة مباشرةً';
  document.getElementById("canvas-dimensions").textContent = editing ? "صورة الورقة" : "A4  ·  ٢١ × ٢٩٫٧ سم";
  document.getElementById("eraser-button").setAttribute("aria-pressed", "false");
  state.erasing = false;
  canvas.classList.remove("eraser-active");
  if (!editing) {
    emptyOverlay.hidden = true;
    renderWriting();
  } else if (!state.imageLoaded) {
    ctx.fillStyle = "#fffefa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    emptyOverlay.hidden = false;
  }
}

function hexToRgb(hex) {
  const normalized = hex.replace("#", "");
  const value = normalized.length === 3 ? normalized.split("").map((part) => part + part).join("") : normalized;
  return { r: parseInt(value.slice(0, 2), 16), g: parseInt(value.slice(2, 4), 16), b: parseInt(value.slice(4, 6), 16) };
}

function recolorInk() {
  if (!state.imageLoaded) {
    showToast("حمّل صورة أولاً لتغيير لون حبرها");
    return;
  }
  saveUndo();
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  const color = hexToRgb(document.getElementById("edit-color").value);
  let changed = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
    if (luminance < 184) {
      const strength = Math.max(0, Math.min(1, (220 - luminance) / 100));
      pixels[i] = Math.round(255 - (255 - color.r) * strength);
      pixels[i + 1] = Math.round(255 - (255 - color.g) * strength);
      pixels[i + 2] = Math.round(255 - (255 - color.b) * strength);
      changed++;
    }
  }
  ctx.putImageData(image, 0, 0);
  showToast(changed ? "تم تغيير لون الحبر" : "لم نعثر على حبر داكن في الصورة");
}

function loadImage(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
    showToast("اختر صورة بصيغة PNG أو JPG أو WEBP");
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    showToast("حجم الصورة يتجاوز الحد المسموح (٢٠ ميغابايت)");
    return;
  }
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.onload = () => {
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    paperFrame.style.setProperty("--paper-aspect", String(canvas.width / canvas.height));
    ctx.fillStyle = "#fffefa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    state.imageLoaded = true;
    state.undoStack = [];
    undoButton.disabled = true;
    emptyOverlay.hidden = true;
    document.getElementById("canvas-dimensions").textContent = `${arabicDigits(canvas.width)} × ${arabicDigits(canvas.height)} بكسل`;
    showToast("تم تحميل الصورة — ابدأ التحرير");
    document.getElementById("image-upload").value = "";
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    showToast("تعذّر فتح الصورة. جرّب ملفاً آخر.");
  };
  image.src = url;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function eraseAt(point) {
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#fffefa";
  ctx.beginPath();
  ctx.arc(point.x, point.y, state.brushSize * (canvas.width / canvas.getBoundingClientRect().width) / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportPdf() {
  const jpeg = await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("تعذّر تجهيز الصورة")), "image/jpeg", 0.94));
  const imageBytes = new Uint8Array(await jpeg.arrayBuffer());
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  const append = (chunk) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    chunks.push(bytes);
    length += bytes.byteLength;
  };
  append("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const pageWidth = 595;
  const pageHeight = Math.round(pageWidth * canvas.height / canvas.width);
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.byteLength} >>\nstream\n`,
  ];
  for (const object of objects) {
    offsets.push(length);
    append(object);
    if (object.startsWith("4 0 obj")) {
      append(imageBytes);
      append("\nendstream\nendobj\n");
    }
  }
  const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(length);
  append(`5 0 obj\n<< /Length ${encoder.encode(content).byteLength} >>\nstream\n${content}endstream\nendobj\n`);
  const xrefOffset = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  downloadBlob(new Blob(chunks, { type: "application/pdf" }), "azraq-handwriting.pdf");
}

async function exportFile(format) {
  try {
    if (format === "pdf") {
      await exportPdf();
    } else {
      const mime = format === "jpg" ? "image/jpeg" : "image/png";
      const blob = await new Promise((resolve, reject) => canvas.toBlob((file) => file ? resolve(file) : reject(new Error("تعذّر تجهيز الصورة")), mime, 0.94));
      downloadBlob(blob, `azraq-handwriting.${format}`);
    }
    showToast(`تم تصدير الملف بصيغة ${format.toUpperCase()}`);
  } catch (error) {
    console.error(error);
    showToast(error.message || "تعذّر تصدير الملف");
  }
}

async function extractTextFromImage() {
  if (!state.imageLoaded) {
    showToast("حمّل صورة مطبوعة من تبويب تحرير صورة أولاً");
    setMode("edit");
    return;
  }
  if (!("TextDetector" in window)) {
    showToast("استخراج النص غير مدعوم في هذا المتصفح — يمكنك كتابة النص أو لصقه هنا");
    return;
  }
  try {
    const detector = new window.TextDetector();
    const detections = await detector.detect(canvas);
    const lines = detections
      .sort((a, b) => a.boundingBox.y - b.boundingBox.y || b.boundingBox.x - a.boundingBox.x)
      .map((item) => item.rawValue)
      .filter(Boolean);
    if (!lines.length) {
      showToast("لم يُعثر على نص في الصورة");
      return;
    }
    textInput.value = lines.reverse().join("\n");
    updateCharacterCount();
    setMode("write");
    renderWriting();
    showToast("تم استخراج النص — راجعه قبل التصدير");
  } catch (error) {
    console.error(error);
    showToast("تعذّر استخراج النص من هذه الصورة");
  }
}

document.querySelectorAll(".mode-button").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
textInput.addEventListener("input", () => {
  updateCharacterCount();
  if (state.mode === "write") renderWriting();
});
document.querySelectorAll(".style-option").forEach((button) => button.addEventListener("click", () => {
  state.font = button.dataset.font;
  document.querySelectorAll(".style-option").forEach((option) => option.classList.toggle("selected", option === button));
  renderWriting();
}));
document.querySelectorAll(".color-swatch").forEach((button) => button.addEventListener("click", () => {
  state.ink = button.dataset.color;
  document.querySelectorAll(".color-swatch").forEach((swatch) => swatch.classList.toggle("selected", swatch === button));
  document.getElementById("custom-color").value = state.ink;
  document.getElementById("color-value").textContent = button.dataset.name;
  renderWriting();
}));
document.getElementById("custom-color").addEventListener("input", (event) => {
  state.ink = event.target.value;
  document.querySelectorAll(".color-swatch").forEach((swatch) => swatch.classList.remove("selected"));
  document.getElementById("color-value").textContent = "لون مخصص";
  renderWriting();
});
document.getElementById("text-size").addEventListener("input", (event) => {
  state.fontSize = Number(event.target.value);
  document.getElementById("size-value").textContent = arabicDigits(state.fontSize);
  renderWriting();
});
document.getElementById("brush-size").addEventListener("input", (event) => {
  state.brushSize = Number(event.target.value);
  document.getElementById("brush-value").textContent = arabicDigits(state.brushSize);
});
document.getElementById("image-upload").addEventListener("change", (event) => loadImage(event.target.files[0]));
document.getElementById("recolor-button").addEventListener("click", recolorInk);
document.getElementById("eraser-button").addEventListener("click", (event) => {
  if (!state.imageLoaded) {
    showToast("حمّل صورة أولاً لاستخدام الممحاة");
    return;
  }
  state.erasing = !state.erasing;
  event.currentTarget.setAttribute("aria-pressed", String(state.erasing));
  canvas.classList.toggle("eraser-active", state.erasing);
});
canvas.addEventListener("pointerdown", (event) => {
  if (!state.erasing || !state.imageLoaded) return;
  event.preventDefault();
  saveUndo();
  state.drawing = true;
  canvas.setPointerCapture(event.pointerId);
  eraseAt(canvasPoint(event));
});
canvas.addEventListener("pointermove", (event) => {
  if (state.drawing) eraseAt(canvasPoint(event));
});
canvas.addEventListener("pointerup", () => { state.drawing = false; });
canvas.addEventListener("pointercancel", () => { state.drawing = false; });
undoButton.addEventListener("click", undo);
document.getElementById("extract-button").addEventListener("click", extractTextFromImage);
document.getElementById("zoom-button").addEventListener("click", (event) => {
  const zoomed = document.getElementById("paper-stage").classList.toggle("zoomed");
  event.currentTarget.setAttribute("aria-label", zoomed ? "إعادة ملاءمة حجم الورقة" : "تكبير الورقة");
});
document.querySelectorAll(".export-button").forEach((button) => button.addEventListener("click", () => exportFile(button.dataset.format)));

updateCharacterCount();
renderWriting();
document.fonts.ready.then(renderWriting);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch((error) => console.error("Service worker registration failed", error)));
}
