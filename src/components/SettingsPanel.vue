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
    <h2 class="font-brand text-xl font-bold">Generation settings</h2>
    <p class="mt-1 mb-4 text-base leading-snug text-snow-dim">
      The API key stays on Netlify (`XAI_API_KEY`). Adjust models, duration, and prompts here.
    </p>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="model" class="text-base font-semibold text-gold-soft">Video model</label>
      <select
        id="model"
        v-model="form.model"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      >
        <option value="grok-imagine-video-1.5-lite">grok-imagine-video-1.5-lite (cheaper)</option>
        <option value="grok-imagine-video-1.5">grok-imagine-video-1.5 (higher quality)</option>
      </select>
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="imageModel" class="text-base font-semibold text-gold-soft">Image model</label>
      <select
        id="imageModel"
        v-model="form.imageModel"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      >
        <option value="grok-imagine-image-2.0">grok-imagine-image-2.0</option>
        <option value="grok-imagine-image">grok-imagine-image</option>
      </select>
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="duration" class="text-base font-semibold text-gold-soft">Duration (seconds)</label>
      <input
        id="duration"
        v-model.number="form.duration"
        type="number"
        min="1"
        max="15"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      />
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="resolution" class="text-base font-semibold text-gold-soft">Video resolution</label>
      <select
        id="resolution"
        v-model="form.resolution"
        class="w-full rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      >
        <option value="480p">480p</option>
        <option value="720p">720p</option>
        <option value="1080p">1080p</option>
      </select>
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="prompt_image" class="text-base font-semibold text-gold-soft">Image prompt</label>
      <textarea
        id="prompt_image"
        v-model="form.prompt_image"
        class="min-h-24 w-full resize-y rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base leading-snug text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      />
    </div>

    <div class="mb-3.5 flex flex-col gap-1.5">
      <label for="prompt_video" class="text-base font-semibold text-gold-soft">Video prompt</label>
      <textarea
        id="prompt_video"
        v-model="form.prompt_video"
        class="min-h-24 w-full resize-y rounded-[0.65rem] border border-snow/18 bg-[#041510]/65 px-3.5 py-2.5 text-base leading-snug text-snow outline-none focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-gold/55"
      />
    </div>

    <div class="mt-4 flex flex-wrap justify-center gap-3 max-sm:flex-col">
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold px-5 py-2.5 font-brand text-base font-bold text-ink shadow-[0_10px_28px_rgba(212,160,23,0.28)] transition hover:-translate-y-0.5 max-sm:w-full"
        type="button"
        @click="emit('save', { ...form })"
      >
        Save
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-base font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
        type="button"
        @click="emit('close')"
      >
        Close
      </button>
    </div>
  </section>
</template>
