<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  fetchAppConfig,
  getVideoStatus,
  startImageGeneration,
  startVideoGeneration,
} from "./lib/api.js";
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
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    if (!merged.prompt_video && parsed.prompt) merged.prompt_video = parsed.prompt;
    if (!merged.prompt_image && parsed.prompt) merged.prompt_image = parsed.prompt;
    delete merged.prompt;
    return merged;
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
const resultUrl = ref("");
const resultType = ref("video");
const lastMode = ref("video");
const referenceUrls = ref([]);
const requestId = ref("");
const error = ref("");
const statusText = ref("Preparing your scene");
const generationsRemaining = ref(MAX_GENERATIONS_PER_DAY);
const debugMode = ref(false);
const logoUrl = ref("");
const appTitle = ref("");
const appInstructions = ref("");

const fileInput = ref(null);

let pollTimer = null;
let abortPoll = false;

const previewStep = computed(() => step.value === "preview");
const generationsLabel = computed(() => {
  if (debugMode.value) return "Debug mode · unlimited generations";
  const left = generationsRemaining.value;
  if (left <= 0) return `Daily limit reached (0/${MAX_GENERATIONS_PER_DAY})`;
  return `Generations left today: ${left}/${MAX_GENERATIONS_PER_DAY}`;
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
    error.value = "Please select an image file (JPG, PNG, WEBP…).";
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    error.value = "Image is too large (max 15 MB).";
    return;
  }

  try {
    const raw = await fileToDataUrl(file);
    imageDataUrl.value = await compressImage(raw);
    imageName.value = file.name || "photo.jpg";
    resultUrl.value = "";
    step.value = "preview";
  } catch (err) {
    error.value = err.message || "Could not load the image.";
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
    imageName.value = `shot-${Date.now()}.jpg`;
    resultUrl.value = "";
    step.value = "preview";
  } catch (err) {
    error.value = err.message || "Could not save the capture.";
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
        reject(new Error("Generation cancelled."));
        return;
      }

      if (Date.now() - startedAt > timeout) {
        reject(new Error("Timeout: generation is taking too long. Please try again."));
        return;
      }

      try {
        const data = await getVideoStatus(id);
        const status = (data.status || "").toLowerCase();

        if (status === "done" || status === "completed" || status === "succeeded") {
          const url = data.video?.url || data.url;
          if (!url) {
            reject(new Error("Generation finished but no video URL was returned."));
            return;
          }
          resultUrl.value = url;
          resultType.value = "video";
          step.value = "result";
          resolve(url);
          return;
        }

        if (status === "failed" || status === "error" || status === "cancelled") {
          reject(new Error(data.error || data.message || "Video generation failed."));
          return;
        }

        const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
        statusText.value = `Generating · ${elapsedSec}s · status: ${status || "pending"}`;
        pollTimer = setTimeout(tick, interval);
      } catch (err) {
        reject(err);
      }
    };

    tick();
  });
}

function pickRandomReference() {
  const refs = referenceUrls.value;
  if (!Array.isArray(refs) || refs.length === 0) return "";
  return refs[Math.floor(Math.random() * refs.length)];
}

function buildImagePrompt() {
  const chosen = pickRandomReference();
  const template = settings.value.prompt_image || "";
  return {
    prompt: template.replaceAll("{reference}", chosen || "(no reference available)"),
    referenceUrl: chosen,
  };
}

function assertCanGenerate() {
  error.value = "";
  if (!imageDataUrl.value) {
    error.value = "Upload an image first.";
    return false;
  }
  refreshGenerations();
  if (!debugMode.value && generationsRemaining.value <= 0) {
    error.value = `You reached the daily limit of ${MAX_GENERATIONS_PER_DAY} generations. Come back tomorrow!`;
    return false;
  }
  return true;
}

async function startVideo() {
  if (!assertCanGenerate()) return;

  clearPoll();
  abortPoll = false;
  lastMode.value = "video";
  step.value = "loading";
  resultUrl.value = "";
  resultType.value = "video";
  requestId.value = "";
  statusText.value = "Sending your image to Grok for video";

  try {
    const startData = await startVideoGeneration({
      imageDataUrl: imageDataUrl.value,
      prompt: settings.value.prompt_video,
      model: settings.value.model,
      duration: Number(settings.value.duration) || 8,
      resolution: settings.value.resolution || "720p",
    });

    syncGenerationsFromResponse(startData);

    if (startData.video?.url) {
      resultUrl.value = startData.video.url;
      resultType.value = "video";
      step.value = "result";
      return;
    }

    const id = startData.request_id || startData.id || startData.job_id;
    if (!id) {
      throw new Error("API response has neither a video nor a request_id.");
    }

    requestId.value = id;
    statusText.value = "Animating your Leonida scene";
    await pollUntilDone(id);
  } catch (err) {
    refreshGenerations();
    error.value = err?.message || String(err);
    step.value = imageDataUrl.value ? "preview" : "welcome";
  }
}

async function startImage() {
  if (!assertCanGenerate()) return;

  clearPoll();
  abortPoll = false;
  lastMode.value = "image";
  step.value = "loading";
  resultUrl.value = "";
  resultType.value = "image";
  requestId.value = "";
  statusText.value = "Sending your image to Grok for a still";

  try {
    const { prompt, referenceUrl } = buildImagePrompt();
    const startData = await startImageGeneration({
      imageDataUrl: imageDataUrl.value,
      prompt,
      referenceUrl,
      imageModel: settings.value.imageModel,
    });

    syncGenerationsFromResponse(startData);

    const url = startData.image?.url || startData.data?.[0]?.url || startData.url;
    if (!url) {
      throw new Error("Image generation finished but no image URL was returned.");
    }

    resultUrl.value = url;
    resultType.value = "image";
    step.value = "result";
  } catch (err) {
    refreshGenerations();
    error.value = err?.message || String(err);
    step.value = imageDataUrl.value ? "preview" : "welcome";
  }
}

function regenerate() {
  if (lastMode.value === "image") {
    startImage();
    return;
  }
  startVideo();
}

function resetToUpload() {
  clearPoll();
  error.value = "";
  resultUrl.value = "";
  requestId.value = "";
  step.value = imageDataUrl.value ? "preview" : "welcome";
}

function newPhoto() {
  clearPoll();
  imageDataUrl.value = "";
  imageName.value = "";
  resultUrl.value = "";
  requestId.value = "";
  error.value = "";
  step.value = "welcome";
}

async function shareResult() {
  if (!resultUrl.value) return;
  const isVideo = resultType.value === "video";
  const shareData = {
    title: "Somethingize Me · GTA VI",
    text: isVideo ? "Check out my GTA VI style video!" : "Check out my GTA VI style image!",
    url: resultUrl.value,
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
  } catch (err) {
    if (err?.name === "AbortError") return;
  }

  try {
    await navigator.clipboard.writeText(resultUrl.value);
    alert("Link copied to clipboard.");
  } catch {
    window.open(resultUrl.value, "_blank", "noopener,noreferrer");
  }
}

async function bootstrapStyleConfig() {
  try {
    const config = await fetchAppConfig();
    applyStyleSheet(config.styleSheetUrl);
    logoUrl.value = config.logoUrl || "";
    appTitle.value = config.title || "";
    appInstructions.value = config.instructions || "";
    referenceUrls.value = Array.isArray(config.references) ? config.references : [];
    settings.value = {
      ...settings.value,
      prompt_video: config.prompt_video || config.prompt || settings.value.prompt_video,
      prompt_image: config.prompt_image || settings.value.prompt_image,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value));
    if (config.style) {
      document.title = `Somethingize Me · ${String(config.style).toUpperCase()}`;
    }
  } catch (err) {
    error.value = err?.message || "Could not load the style configuration.";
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
    class="absolute top-4 right-4 z-20 inline-flex items-center rounded-full border border-snow/20 bg-pine-deep/55 px-4 py-2.5 text-base font-medium text-snow-dim backdrop-blur-md transition hover:bg-pine/85 hover:text-snow"
    type="button"
    @click="showSettings = !showSettings"
  >
    Settings
  </button>

  <main class="relative z-10 mx-auto w-full max-w-[720px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
    <header class="animate-rise pb-6 pt-[clamp(1.5rem,6vh,3.5rem)] text-center">
      <h1 class="m-0">
        <img
          v-if="logoUrl"
          class="app-logo"
          :src="logoUrl"
          alt="Grand Theft Auto VI"
          width="640"
          height="360"
        />
        <span v-else class="brand-gradient font-brand text-[clamp(2.75rem,10vw,4.75rem)] font-extrabold">
          GTA VI
        </span>
      </h1>
      <p v-if="appTitle" class="app-title app-headline mx-auto mt-5 text-snow">
        {{ appTitle }}
      </p>
      <p v-if="appInstructions" class="app-instructions mx-auto mt-3 text-snow-dim">
        {{ appInstructions }}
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
          :alt="imageName || 'Photo preview'"
          class="mx-auto block max-h-[420px] max-w-[min(100%,420px)] rounded-[1.25rem] object-cover"
        />
      </div>
      <p class="mt-3 text-base text-snow-dim">
        {{ imageName || "Photo ready" }} · ready for Leonida
      </p>
      <div class="mt-5 flex flex-wrap justify-center gap-3 max-sm:flex-col">
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-holly-bright to-holly px-5 py-2.5 font-brand text-base font-bold text-snow shadow-[0_10px_28px_rgba(196,30,58,0.35)] transition hover:-translate-y-0.5 max-sm:w-full"
          type="button"
          @click="startImage"
        >
          Generate image
        </button>
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold px-5 py-2.5 font-brand text-base font-bold text-ink shadow-[0_10px_28px_rgba(212,160,23,0.28)] transition hover:-translate-y-0.5 max-sm:w-full"
          type="button"
          @click="startVideo"
        >
          Generate video
        </button>
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-base font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
          type="button"
          @click="openFilePicker"
        >
          Change photo
        </button>
        <button
          class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-base font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
          type="button"
          @click="openCamera"
        >
          Retake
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
      :media-url="resultUrl"
      :media-type="resultType"
      @share="shareResult"
      @regenerate="regenerate"
      @new-photo="newPhoto"
    />

    <p
      v-if="error"
      class="mt-5 animate-rise rounded-[0.85rem] border border-holly-bright/45 bg-holly/18 px-4 py-3 text-base leading-snug text-[#ffd6dc]"
      role="alert"
    >
      {{ error }}
    </p>

    <p class="mt-10 text-center text-base font-medium text-gold-soft/90">
      {{ generationsLabel }}
    </p>
  </main>

  <input ref="fileInput" class="sr-only" type="file" accept="image/*" @change="onFileChange" />
</template>
