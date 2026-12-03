<script setup lang="ts">
import { Icon as VanIcon } from 'vant'

withDefaults(
  defineProps<{
    title: string
    showBack?: boolean
  }>(),
  { showBack: false },
)

const emit = defineEmits<{
  back: []
}>()
</script>

<template>
  <header class="app-header">
    <button
      v-if="showBack"
      class="app-header__back"
      type="button"
      aria-label="返回"
      @click="emit('back')"
    >
      <VanIcon name="arrow-left" />
    </button>
    <h1 class="app-header__title">
      {{ title }}
    </h1>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  gap: var(--app-spacing-sm);
  padding: var(--app-spacing-md) var(--app-spacing-lg);
  padding-top: calc(var(--app-spacing-md) + var(--app-safe-top));
  background: var(--app-color-surface);
  border-bottom: 1px solid var(--app-color-border);
}

.app-header__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  color: var(--app-color-text);
  background: none;
  border: none;
}

.app-header__title {
  margin: 0;
  font-size: var(--app-font-size-lg);
  font-weight: 600;
  color: var(--app-color-text);
}
</style>
