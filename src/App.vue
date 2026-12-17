<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { fetchAppConfig, getVideoStatus, startVideoGeneration } from "./lib/api.js";
import { compressImage, fileToDataUrl } from "./lib/image.js";
import { DEFAULT_SETTINGS, STORAGE_KEY } from "./lib/constants.js";
import {
  MAX_GENERATIONS_PER_DAY,
  activateDebugFromQuery,
  isDebugEnabled,
  readGenerationState,
  writeGenerationState,
} from "./lib/generations.js";
import SnowScene from "./components/SnowScene.vue";
import SettingsPanel from "./components/SettingsPanel.vue";
import UploadZone from "./components/UploadZone.vue";
import CameraCapture from "./components/CameraCapture.vue";
import LoadingState from "./components/LoadingState.vue";
import ResultView from "./components/ResultView.vue";

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function applyStyleSheet(href) {
  if (!href || typeof document === "undefined") return;
  const existing = document.getElementById("app-style-theme");
  if (existing) {
    existing.href = href;
    return;
  }
  const link = document.createElement("link");
  link.id = "app-style-theme";
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

const step = ref("welcome");
const showSettings = ref(false);
const settings = ref(loadSettings());
const dragOver = ref(false);
const imageDataUrl = ref("");
const imageName = ref("");
const videoUrl = ref("");
const requestId = ref("");
const error = ref("");
const statusText = ref("Preparazione della scena");
const generationsRemaining = ref(MAX_GENERATIONS_PER_DAY);
const debugMode = ref(false);
const logoUrl = ref("");

const fileInput = ref(null);

let pollTimer = null;
let abortPoll = false;

const previewStep = computed(() => step.value === "preview");
const generationsLabel = computed(() => {
  if (debugMode.value) return "Modalità debug attiva · generazioni illimitate";
  const left = generationsRemaining.value;
  if (left <= 0) return `Limite giornaliero raggiunto (0/${MAX_GENERATIONS_PER_DAY})`;
  return `Generazioni rimaste oggi: ${left}/${MAX_GENERATIONS_PER_DAY}`;
});

function refreshGenerations() {
  debugMode.value = isDebugEnabled();
  const state = readGenerationState();
  generationsRemaining.value = debugMode.value ? MAX_GENERATIONS_PER_DAY : state.remaining;
}

function syncGenerationsFromResponse(data) {
  if (data?.generations?.debug || isDebugEnabled()) {
    debugMode.value = true;
    generationsRemaining.value = MAX_GENERATIONS_PER_DAY;
    return;
  }
  if (data?.generations && typeof data.generations.remaining === "number") {
    generationsRemaining.value = data.generations.remaining;
    writeGenerationState(
      data.generations.used ?? MAX_GENERATIONS_PER_DAY - data.generations.remaining
    );
    return;
  }
  refreshGenerations();
}

function saveSettings(next) {
  settings.value = { ...settings.value, ...next };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value));
  showSettings.value = false;
}

function clearPoll() {
  abortPoll = true;
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

async function acceptFile(file) {
  error.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    error.value = "Seleziona un file immagine (JPG, PNG, WEBP…).";
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    error.value = "Immagine troppo grande (max 15 MB).";
    return;
  }

  try {
    const raw = await fileToDataUrl(file);
    imageDataUrl.value = await compressImage(raw);
    imageName.value = file.name || "foto.jpg";
    videoUrl.value = "";
    step.value = "preview";
  } catch (err) {
    error.value = err.message || "Errore nel caricamento dell'immagine.";
  }
}

function onFileChange(event) {
  const file = event.target.files?.[0];
  acceptFile(file);
  event.target.value = "";
}

function onDrop(event) {
  event.preventDefault();
  dragOver.value = false;
  acceptFile(event.dataTransfer.files?.[0]);
}

function onDragOver(event) {
  event.preventDefault();
  dragOver.value = true;
}

function onDragLeave() {
  dragOver.value = false;
}

function openFilePicker() {
  fileInput.value?.click();
}

function openCamera() {
  error.value = "";
  step.value = "camera";
}

async function onCameraCapture(dataUrl) {
  error.value = "";
  try {
    imageDataUrl.value = await compressImage(dataUrl);
    imageName.value = `scatto-${Date.now()}.jpg`;
    videoUrl.value = "";
    step.value = "preview";
  } catch (err) {
    error.value = err.message || "Errore nel salvataggio dello scatto.";
    step.value = "camera";
  }
}

function onCameraCancel() {
  step.value = imageDataUrl.value ? "preview" : "welcome";
}

function onCameraError(message) {
  if (message) error.value = message;
}

async function pollUntilDone(id) {
  const startedAt = Date.now();
  const interval = Number(settings.value.pollIntervalMs) || 4000;
  const timeout = Number(settings.value.pollTimeoutMs) || 300000;

  return new Promise((resolve, reject) => {
    const tick = async () => {
      if (abortPoll) {
        reject(new Error("Generazione annullata."));
        return;
      }

      if (Date.now() - startedAt > timeout) {
        reject(new Error("Timeout: la generazione sta impiegando troppo. Riprova."));
        return;
      }

      try {
        const data = await getVideoStatus(id);
        const status = (data.status || "").toLowerCase();

        if (status === "done" || status === "completed" || status === "succeeded") {
          const url = data.video?.url || data.url;
          if (!url) {
            reject(new Error("Generazione completata ma senza URL video."));
            return;
          }
          videoUrl.value = url;
          step.value = "result";
          resolve(url);
          return;
        }

        if (status === "failed" || status === "error" || status === "cancelled") {
          reject(new Error(data.error || data.message || "La generazione video è fallita."));
          return;
        }

        const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
        statusText.value = `Generazione in corso · ${elapsedSec}s · stato: ${status || "pending"}`;
        pollTimer = setTimeout(tick, interval);
      } catch (err) {
        reject(err);
      }
    };

    tick();
  });
}

async function startGeneration() {
  error.value = "";
  if (!imageDataUrl.value) {
    error.value = "Carica prima un'immagine.";
    return;
  }

  refreshGenerations();
  if (!debugMode.value && generationsRemaining.value <= 0) {
    error.value = `Hai raggiunto il limite di ${MAX_GENERATIONS_PER_DAY} video al giorno. Torna domani!`;
    return;
  }

  clearPoll();
  abortPoll = false;
  step.value = "loading";
  videoUrl.value = "";
  requestId.value = "";
  statusText.value = "Invio dell'immagine a Grok";

  try {
    const startData = await startVideoGeneration({
      imageDataUrl: imageDataUrl.value,
      prompt: settings.value.prompt,
      model: settings.value.model,
      duration: Number(settings.value.duration) || 8,
      resolution: settings.value.resolution || "720p",
    });

    syncGenerationsFromResponse(startData);

    if (startData.video?.url) {
      videoUrl.value = startData.video.url;
      step.value = "result";
      return;
    }

    const id = startData.request_id || startData.id || startData.job_id;
    if (!id) {
      throw new Error("La risposta API non contiene né un video né un request_id.");
    }

    requestId.value = id;
    statusText.value = "Animazione della scena in Leonida";
    await pollUntilDone(id);
  } catch (err) {
    refreshGenerations();
    error.value = err?.message || String(err);
    step.value = imageDataUrl.value ? "preview" : "welcome";
  }
}

function resetToUpload() {
  clearPoll();
  error.value = "";
  videoUrl.value = "";
  requestId.value = "";
  step.value = imageDataUrl.value ? "preview" : "welcome";
}

function newPhoto() {
  clearPoll();
  imageDataUrl.value = "";
  imageName.value = "";
  videoUrl.value = "";
  requestId.value = "";
  error.value = "";
  step.value = "welcome";
}

async function downloadVideo() {
  if (!videoUrl.value) return;

  const filename = `gta6-yourself-${Date.now()}.mp4`;
  const proxyUrl = `/api/download-video?url=${encodeURIComponent(videoUrl.value)}&filename=${encodeURIComponent(filename)}`;

  try {
    const res = await fetch(proxyUrl);
    if (!res.ok) {
      let message = `Download fallito (${res.status})`;
      try {
        const data = await res.json();
        if (data.error) message = data.error;
      } catch {
        // ignore non-JSON error bodies
      }
      throw new Error(message);
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch (err) {
    error.value = err?.message || "Impossibile scaricare il video.";
  }
}

async function shareVideo() {
  if (!videoUrl.value) return;
  const shareData = {
    title: "Somethingize Me · GTA VI",
    text: "Guarda il mio video in stile GTA VI!",
    url: videoUrl.value,
  };

  try {
    if (navigator.share) {
      if (navigator.canShare) {
        const res = await fetch(videoUrl.value);
        const blob = await res.blob();
        const file = new File([blob], "gta6-yourself.mp4", { type: blob.type || "video/mp4" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ ...shareData, files: [file] });
          return;
        }
      }
      await navigator.share(shareData);
      return;
    }
  } catch (err) {
    if (err?.name === "AbortError") return;
  }

  try {
    await navigator.clipboard.writeText(videoUrl.value);
    alert("Link del video copiato negli appunti.");
  } catch {
    window.open(videoUrl.value, "_blank", "noopener,noreferrer");
  }
}

async function bootstrapStyleConfig() {
  try {
    const config = await fetchAppConfig();
    applyStyleSheet(config.styleSheetUrl);
    logoUrl.value = config.logoUrl || "";
    if (config.prompt) {
      settings.value = { ...settings.value, prompt: config.prompt };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value));
    }
    if (config.style) {
      document.title = `Somethingize Me · ${String(config.style).toUpperCase()}`;
    }
  } catch (err) {
    error.value = err?.message || "Impossibile caricare la configurazione dello stile.";
  }
}

onMounted(() => {
  activateDebugFromQuery();
  refreshGenerations();
  bootstrapStyleConfig();
});

onBeforeUnmount(() => {
  clearPoll();
});
</script>

<template>
  <SnowScene />

  <button
    class="absolute top-4 right-4 z-20 inline-flex items-center rounded-full border border-snow/20 bg-pine-deep/55 px-3.5 py-2 text-sm font-medium text-snow-dim backdrop-blur-md transition hover:bg-pine/85 hover:text-snow"
    type="button"
    @click="showSettings = !showSettings"
  >
    Impostazioni
  </button>

  <main class="relative z-10 mx-auto w-full max-w-[720px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
    <header class="animate-rise pb-6 pt-[clamp(2rem,8vh,4.5rem)] text-center">
      <p class="app-tagline mb-4 font-display text-sm font-semibold">Leonida · Una foto · Il tuo ruolo</p>
      <h1 class="m-0">
        <img
          v-if="logoUrl"
          class="app-logo"
          :src="logoUrl"
          alt="Grand Theft Auto VI"
          width="420"
          height="236"
        />
        <span v-else class="brand-gradient font-brand text-[clamp(2.75rem,10vw,4.75rem)] font-extrabold">
          GTA VI
        </span>
      </h1>
      <p class="app-headline mx-auto mt-5 max-w-[28ch] text-[clamp(1.15rem,3.2vw,1.45rem)] leading-snug text-snow">
        Entra nel gioco. <span class="text-gold-soft">Una foto basta.</span>
      </p>
      <p class="mx-auto mt-3 max-w-[36ch] text-[1.05rem] leading-relaxed text-snow-dim">
        Carica un ritratto e Grok ti colloca nelle scene di riferimento di GTA VI.
      </p>
      <p class="mx-auto mt-3 text-sm font-medium text-gold-soft/90">
        {{ generationsLabel }}
      </p>
    </header>

    <SettingsPanel
      v-if="showSettings"
      :settings="settings"
      @save="saveSettings"
      @close="showSettings = false"
    />

    <UploadZone
      v-if="step === 'welcome'"
      :drag-over="dragOver"
      @open-file="openFilePicker"
      @open-camera="openCamera"
      @drag-over="onDragOver"
      @drag-leave="onDragLeave"
      @drop="onDrop"
    />

    <CameraCapture
      v-else-if="step === 'camera'"
      @capture="onCameraCapture"
      @cancel="onCameraCancel"
      @error="onCameraError"
    />

    <section v-else-if="previewStep" class="animate-rise-delay mt-7 text-center">
      <div
        class="inline-block max-w-full rounded-[calc(1.25rem+4px)] bg-gradient-to-br from-gold-soft/35 to-holly/25 p-2"
      >
        <img
          :src="imageDataUrl"
          :alt="imageName || 'Anteprima foto'"
          class="mx-auto block max-h-[420px] max-w-[min(100%,420px)] rounded-[1.25rem] object-cover"
        />
      </div>
      <p class="mt-3 text-sm text-snow-dim">
        {{ imageName || "Foto pronta" }} · pronta per Leonida
      </p>
      <div class="mt-5 flex flex-wrap justify-center gap-3 max-sm:flex-col">
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-holly-bright to-holly px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow shadow-[0_10px_28px_rgba(196,30,58,0.35)] transition hover:-translate-y-0.5 max-sm:w-full"
          type="button"
          @click="startGeneration"
        >
          Entra in GTA VI
        </button>
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
          type="button"
          @click="openFilePicker"
        >
          Cambia foto
        </button>
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
          type="button"
          @click="openCamera"
        >
          Scatta di nuovo
        </button>
      </div>
    </section>

    <LoadingState
      v-else-if="step === 'loading'"
      :status-text="statusText"
      :request-id="requestId"
      @cancel="resetToUpload"
    />

    <ResultView
      v-else-if="step === 'result'"
      :video-url="videoUrl"
      @download="downloadVideo"
      @share="shareVideo"
      @regenerate="startGeneration"
      @new-photo="newPhoto"
    />

    <p
      v-if="error"
      class="mt-5 animate-rise rounded-[0.85rem] border border-holly-bright/45 bg-holly/18 px-4 py-3 text-[0.95rem] leading-snug text-[#ffd6dc]"
      role="alert"
    >
      {{ error }}
    </p>

    <p class="mt-10 text-center text-xs text-snow-dim/55">
      Vue · Vite · Tailwind · Netlify Functions
    </p>
  </main>

  <input ref="fileInput" class="sr-only" type="file" accept="image/*" @change="onFileChange" />
</template>
