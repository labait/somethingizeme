<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { isDebugEnabled } from "../lib/generations.js";

const emit = defineEmits(["capture", "cancel", "error"]);

const CAM_STORAGE_KEY = "elfyourself_cam_id";
const COUNTDOWN_SECONDS = 3;

const video = ref(null);
const shotOverlay = ref(null);
const videoDevices = ref([]);
const selectedDevice = ref("");
const countDown = ref(0);
const cameraError = ref("");
const isStarting = ref(false);

let countdownTimer = null;
let canvas = null;

const isCaptureActive = computed(() => countDown.value > 0);

function getStoredCamId() {
  try {
    return localStorage.getItem(CAM_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function storeCamId(deviceId) {
  try {
    localStorage.setItem(CAM_STORAGE_KEY, deviceId);
  } catch {
    // ignore quota / private mode
  }
}

function findDevice(deviceId) {
  return videoDevices.value.find((device) => device.deviceId === deviceId);
}

function deviceLabel(device, index) {
  return device.label || `Fotocamera ${index + 1}`;
}

function resolveInitialCamId() {
  const stored = getStoredCamId();
  if (stored && findDevice(stored)) {
    return { deviceId: stored, fromStorage: true };
  }
  if (videoDevices.value.length > 0) {
    return { deviceId: videoDevices.value[0].deviceId, fromStorage: false };
  }
  return null;
}

function clearCountdownTimer() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function stopCamera() {
  if (video.value?.srcObject) {
    video.value.srcObject.getTracks().forEach((track) => track.stop());
    video.value.srcObject = null;
  }
}

async function getVideoDevices() {
  try {
    const permission = await navigator.mediaDevices.getUserMedia({ video: true });
    const devices = await navigator.mediaDevices.enumerateDevices();
    videoDevices.value = devices.filter((device) => device.kind === "videoinput");
    permission.getTracks().forEach((track) => track.stop());
  } catch (error) {
    console.error("Error getting video devices:", error);
    cameraError.value =
      "Impossibile accedere alla fotocamera. Controlla i permessi del browser.";
    emit("error", cameraError.value);
  }
}

async function startCamera() {
  if (!selectedDevice.value) return;

  isStarting.value = true;
  cameraError.value = "";

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: selectedDevice.value ? { exact: selectedDevice.value } : undefined,
      },
    });

    if (video.value) {
      video.value.srcObject = stream;
      await video.value.play();
    }
  } catch (error) {
    console.error("Error accessing camera:", error);
    cameraError.value = "Errore nell'avvio della fotocamera selezionata.";
    emit("error", cameraError.value);
  } finally {
    isStarting.value = false;
  }
}

async function selectCamera(deviceId) {
  const device = findDevice(deviceId);
  if (!device) return;

  selectedDevice.value = deviceId;
  storeCamId(deviceId);
  stopCamera();
  await startCamera();
}

async function onCameraSelectChange() {
  await selectCamera(selectedDevice.value);
}

function cancelCapture() {
  clearCountdownTimer();
  countDown.value = 0;
}

function cancelAll() {
  cancelCapture();
  stopCamera();
  emit("cancel");
}

function flashShot() {
  if (!shotOverlay.value) return;
  shotOverlay.value.style.opacity = "1";
  window.setTimeout(() => {
    if (shotOverlay.value) shotOverlay.value.style.opacity = "0";
  }, 300);
}

function captureFrame() {
  if (!video.value) return;

  if (!canvas) {
    canvas = document.createElement("canvas");
  }

  const width = video.value.videoWidth;
  const height = video.value.videoHeight;
  if (!width || !height) {
    cameraError.value = "Anteprima non ancora pronta. Riprova tra un attimo.";
    return;
  }

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.save();
  // Specchio orizzontale come in preview
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video.value, 0, 0, width, height);
  ctx.restore();

  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  stopCamera();
  emit("capture", dataUrl);
}

function shotPrepare() {
  if (isCaptureActive.value || !selectedDevice.value || isStarting.value) return;

  countDown.value = isDebugEnabled() ? 1 : COUNTDOWN_SECONDS;
  clearCountdownTimer();
  countdownTimer = setInterval(() => {
    countDown.value -= 1;
    if (countDown.value === 0) {
      clearCountdownTimer();
      flashShot();
      captureFrame();
    }
  }, 1000);
}

onMounted(async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError.value = "Questo browser non supporta l'accesso alla fotocamera.";
    emit("error", cameraError.value);
    return;
  }

  await getVideoDevices();
  const initial = resolveInitialCamId();
  if (initial) {
    await selectCamera(initial.deviceId);
  } else if (!cameraError.value) {
    cameraError.value = "Nessuna fotocamera trovata.";
  }
});

onUnmounted(() => {
  clearCountdownTimer();
  stopCamera();
});
</script>

<template>
  <section class="animate-rise-delay relative mt-7 flex flex-col items-center">
    <div
      ref="shotOverlay"
      class="shot-overlay pointer-events-none absolute inset-0 z-20 rounded-[1.25rem] bg-white"
      aria-hidden="true"
    />

    <div v-if="countDown > 0" class="countdown-overlay" aria-live="polite">
      <span class="countdown-number">{{ countDown }}</span>
    </div>

    <div class="relative z-10 flex w-full max-w-lg flex-col items-center gap-5">
      <div v-if="videoDevices.length > 1" class="cam-select-field w-full max-w-[483px]">
        <label for="cam-device" class="cam-select-label">Fotocamera</label>
        <div class="cam-select-wrap">
          <select
            id="cam-device"
            v-model="selectedDevice"
            class="cam-select"
            :disabled="isCaptureActive || isStarting"
            @change="onCameraSelectChange"
          >
            <option
              v-for="(device, index) in videoDevices"
              :key="device.deviceId"
              :value="device.deviceId"
            >
              {{ deviceLabel(device, index) }}
            </option>
          </select>
        </div>
      </div>

      <div
        class="cam-frame relative w-full max-w-[483px]"
        :class="{ 'cam-frame--capture': isCaptureActive }"
      >
        <div class="cam-viewport bg-black">
          <video
            ref="video"
            class="cam h-full w-full object-cover"
            autoplay
            playsinline
            muted
          />
        </div>

        <div class="cam-frame-actions">
          <button
            v-if="!isCaptureActive"
            type="button"
            class="cam-shot-btn"
            :disabled="!selectedDevice || isStarting || Boolean(cameraError)"
            @click="shotPrepare"
          >
            Scatta
          </button>
          <button v-else type="button" class="cam-cancel-btn" @click="cancelCapture">
            Annulla
          </button>
        </div>
      </div>

      <p v-if="cameraError" class="text-center text-sm text-[#ffd6dc]" role="alert">
        {{ cameraError }}
      </p>

      <button
        type="button"
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16"
        :class="{ 'pointer-events-none opacity-50': isCaptureActive }"
        :disabled="isCaptureActive"
        @click="cancelAll"
      >
        Torna indietro
      </button>
    </div>
  </section>
</template>

<style scoped>
.cam-frame {
  display: flex;
  flex-direction: column;
  padding: 5.58% 7.04% 3.5%;
  gap: 0.75rem;
  border-radius: 1.25rem;
  background: linear-gradient(180deg, rgba(247, 243, 234, 0.12), rgba(6, 38, 28, 0.85));
  border: 1px solid rgba(240, 215, 140, 0.28);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
}

.cam-viewport {
  width: 100%;
  aspect-ratio: 416 / 519;
  overflow: hidden;
  border-radius: 0.85rem;
}

.cam-frame-actions {
  display: flex;
  justify-content: center;
}

.cam-frame--capture {
  z-index: 35;
}

.cam {
  transform: scaleX(-1);
}

.shot-overlay {
  opacity: 0;
  transition: opacity 0.3s ease-in-out;
}

.countdown-overlay {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.countdown-number {
  color: #f0d78c;
  font-family: "Bricolage Grotesque", system-ui, sans-serif;
  font-size: clamp(7rem, 52vw, 24rem);
  font-weight: 800;
  line-height: 1;
  opacity: 0.9;
  text-shadow: 0 8px 40px rgba(0, 0, 0, 0.45);
}

.cam-select-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.cam-select-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #f0d78c;
  letter-spacing: -0.01em;
}

.cam-select-wrap {
  position: relative;
}

.cam-select-wrap::after {
  content: "";
  position: absolute;
  top: 50%;
  right: 1rem;
  width: 0.5rem;
  height: 0.5rem;
  pointer-events: none;
  border-right: 2px solid #f7f3ea;
  border-bottom: 2px solid #f7f3ea;
  transform: translateY(-65%) rotate(45deg);
  opacity: 0.75;
}

.cam-select {
  width: 100%;
  appearance: none;
  border: 1px solid rgba(247, 243, 234, 0.22);
  border-radius: 0.75rem;
  background-color: rgba(4, 21, 16, 0.75);
  color: #f7f3ea;
  font-size: 1rem;
  font-weight: 500;
  line-height: 1.4;
  padding: 0.875rem 2.75rem 0.875rem 1rem;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.cam-select:hover:not(:disabled) {
  border-color: rgba(240, 215, 140, 0.55);
}

.cam-select:focus {
  outline: none;
  border-color: #d4a017;
  box-shadow: 0 0 0 3px rgba(212, 160, 23, 0.25);
}

.cam-select:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.cam-shot-btn,
.cam-cancel-btn {
  width: 100%;
  min-height: 3rem;
  padding: 0.875rem 1.25rem;
  border: none;
  border-radius: 999px;
  font-family: "Bricolage Grotesque", system-ui, sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    background 0.2s ease,
    opacity 0.2s ease;
}

.cam-shot-btn {
  background: linear-gradient(135deg, #e63950, #c41e3a);
  color: #f7f3ea;
  box-shadow: 0 10px 28px rgba(196, 30, 58, 0.35);
}

.cam-shot-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}

.cam-shot-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

.cam-cancel-btn {
  border: 1px solid rgba(247, 243, 234, 0.22);
  background: rgba(247, 243, 234, 0.12);
  color: #f7f3ea;
}

.cam-cancel-btn:hover {
  background: rgba(247, 243, 234, 0.2);
}

@media (min-width: 640px) {
  .cam-shot-btn,
  .cam-cancel-btn {
    padding: 1rem 1.5rem;
    font-size: 1.15rem;
    min-height: 3.25rem;
  }
}
</style>
