<script setup>
defineProps({
  statusText: {
    type: String,
    required: true,
  },
  requestId: {
    type: String,
    default: "",
  },
});

defineEmits(["cancel"]);
</script>

<template>
  <section class="animate-rise mt-7 w-full" aria-live="polite">
    <div
      class="mx-auto flex w-full max-w-full flex-col items-center justify-center gap-5 px-4 py-10 text-center"
    >
      <div class="relative mx-auto h-[88px] w-[88px]" role="status" aria-label="Caricamento">
        <div
          class="animate-spin-ring absolute inset-0 rounded-full border-4 border-snow/12 border-t-holly-bright border-r-gold"
        />
        <div class="tree-ornament animate-pulse-ornament absolute inset-3.5" aria-hidden="true" />
      </div>
      <h2 class="m-0 w-full font-brand text-[1.35rem] font-bold tracking-wide">
        Rendering in corso a Vice City
      </h2>
      <p class="m-0 w-full max-w-full break-words text-[0.95rem] text-snow-dim">
        <span>{{ statusText }}</span><span class="loading-dots" />
      </p>
      <p v-if="requestId" class="m-0 w-full max-w-full break-all text-sm text-snow-dim">
        Job: {{ requestId }}
      </p>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16"
        type="button"
        @click="$emit('cancel')"
      >
        Annulla
      </button>
    </div>
  </section>
</template>
