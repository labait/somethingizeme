<script setup>
import { reactive, watch } from "vue";

const props = defineProps({
  settings: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(["save", "close"]);

const form = reactive({ ...props.settings });

watch(
  () => props.settings,
  (value) => {
    Object.assign(form, value);
  },
  { deep: true }
);
</script>

<template>
  <section
    class="animate-rise mt-6 rounded-[1.25rem] border border-snow/12 bg-pine-deep/72 p-5 backdrop-blur-md"
  >
    <h2 class="font-brand text-lg font-bold">Preferenze generazione</h2>
    <p class="mt-1 mb-4 text-sm leading-snug text-snow-dim">
      La chiave API resta su Netlify (`XAI_API_KEY`). Qui regoli solo modello, durata e prompt.
    </p>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="model" class="text-sm font-semibold text-gold-soft">Modello</label>
      <select
        id="model"
        v-model="form.model"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-[0.95rem] text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      >
        <option value="grok-imagine-video-1.5-lite">grok-imagine-video-1.5-lite (più economico)</option>
        <option value="grok-imagine-video-1.5">grok-imagine-video-1.5 (qualità alta)</option>
      </select>
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="duration" class="text-sm font-semibold text-gold-soft">Durata (secondi)</label>
      <input
        id="duration"
        v-model.number="form.duration"
        type="number"
        min="1"
        max="15"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-[0.95rem] text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      />
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="resolution" class="text-sm font-semibold text-gold-soft">Risoluzione</label>
      <select
        id="resolution"
        v-model="form.resolution"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-[0.95rem] text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      >
        <option value="480p">480p</option>
        <option value="720p">720p</option>
        <option value="1080p">1080p</option>
      </select>
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="prompt" class="text-sm font-semibold text-gold-soft">Prompt</label>
      <textarea
        id="prompt"
        v-model="form.prompt"
        class="min-h-24 w-full resize-y rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-[0.95rem] leading-snug text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      />
    </div>

    <div class="mt-4 flex flex-wrap justify-center gap-3 max-sm:flex-col">
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold px-5 py-2.5 font-brand text-[0.95rem] font-bold text-ink shadow-[0_10px_28px_rgba(212,160,23,0.28)] transition hover:-translate-y-0.5 max-sm:w-full"
        type="button"
        @click="emit('save', { ...form })"
      >
        Salva
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
        type="button"
        @click="emit('close')"
      >
        Chiudi
      </button>
    </div>
  </section>
</template>
