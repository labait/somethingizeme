<script setup>
defineProps({
  videoUrl: {
    type: String,
    required: true,
  },
});

defineEmits(["download", "share", "regenerate", "new-photo"]);
</script>

<template>
  <section class="animate-rise mt-7">
    <h2 class="mb-4 text-center font-display text-2xl uppercase tracking-wide">Your GTA VI clip</h2>
    <div class="w-full">
      <div
        class="w-full rounded-[calc(1.25rem+4px)] bg-gradient-to-br from-gold-soft/35 to-holly/25 p-2"
      >
        <video
          :src="videoUrl"
          class="block h-auto w-full rounded-[1.25rem] bg-black object-contain"
          controls
          playsinline
          autoplay
          loop
        />
      </div>
    </div>
    <div class="mt-5 flex flex-wrap justify-center gap-3 max-sm:flex-col">
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold px-5 py-2.5 font-brand text-base font-bold text-ink shadow-[0_10px_28px_rgba(212,160,23,0.28)] transition hover:-translate-y-0.5 max-sm:w-full"
        type="button"
        @click="$emit('download')"
      >
        Download
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-holly-bright to-holly px-5 py-2.5 font-brand text-base font-bold text-snow shadow-[0_10px_28px_rgba(196,30,58,0.35)] transition hover:-translate-y-0.5 max-sm:w-full"
        type="button"
        @click="$emit('share')"
      >
        Share
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-base font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
        type="button"
        @click="$emit('regenerate')"
      >
        Regenerate
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-base font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
        type="button"
        @click="$emit('new-photo')"
      >
        New photo
      </button>
    </div>
  </section>
</template>
