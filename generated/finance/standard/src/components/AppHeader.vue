<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>

<template>
  <header class="app-header">
    <h1 class="app-header__title">
      {{ title }}
    </h1>
  </header>
</template>

<style scoped>
.app-header {
  padding: var(--app-spacing-md) var(--app-spacing-lg);
  padding-top: calc(var(--app-spacing-md) + var(--app-safe-top));
  background: var(--app-color-surface);
  border-bottom: 1px solid var(--app-color-border);
}

.app-header__title {
  margin: 0;
  font-size: var(--app-font-size-lg);
  font-weight: 600;
  color: var(--app-color-text);
}
</style>
