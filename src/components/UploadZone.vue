<script setup>
defineProps({
  dragOver: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["open-file", "open-camera", "drag-over", "drag-leave", "drop"]);
</script>

<template>
  <section class="animate-rise-delay mt-7">
    <div
      class="relative flex min-h-60 cursor-pointer flex-col items-center justify-center gap-3 rounded-[1.25rem] border-2 border-dashed border-gold-soft/45 px-6 py-8 transition hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_0_0_4px_rgba(212,160,23,0.15),0_20px_50px_rgba(0,0,0,0.25)]"
      :class="
        dragOver
          ? 'border-gold bg-gradient-to-b from-holly/18 to-pine-deep/80 shadow-[0_0_0_4px_rgba(212,160,23,0.15)]'
          : 'bg-gradient-to-b from-pine/55 to-pine-deep/75'
      "
      role="button"
      tabindex="0"
      @click="$emit('open-file')"
      @keydown.enter.prevent="$emit('open-file')"
      @keydown.space.prevent="$emit('open-file')"
      @dragover="$emit('drag-over', $event)"
      @dragleave="$emit('drag-leave')"
      @drop="$emit('drop', $event)"
    >
      <div class="gift-icon animate-bob" aria-hidden="true" />
      <p class="m-0 font-brand text-xl font-bold tracking-wide">Trascina qui la tua foto</p>
      <p class="m-0 text-center text-[0.95rem] text-snow-dim">
        disco · fotocamera · entra a Leonida
      </p>
    </div>

    <div class="mt-5 flex flex-wrap justify-center gap-3 max-sm:flex-col">
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-holly-bright to-holly px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow shadow-[0_10px_28px_rgba(196,30,58,0.35)] transition hover:-translate-y-0.5 max-sm:w-full"
        type="button"
        @click.stop="$emit('open-file')"
      >
        Carica dal disco
      </button>
      <button
        class="inline-flex min-h-12 items-center justify-center rounded-full border border-snow/20 bg-snow/10 px-5 py-2.5 font-brand text-[0.95rem] font-bold text-snow transition hover:-translate-y-0.5 hover:bg-snow/16 max-sm:w-full"
        type="button"
        @click.stop="$emit('open-camera')"
      >
        Apri fotocamera
      </button>
    </div>
  </section>
</template>
