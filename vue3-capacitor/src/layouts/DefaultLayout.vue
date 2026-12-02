<script setup lang="ts">
import AppHeader from '@/components/AppHeader.vue'
</script>

<template>
  <div class="default-layout">
    <AppHeader title="ApkFactoryApp" />
    <main class="default-layout__main">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.default-layout {
  display: flex;
  flex-direction: column;
  /* 100vh stays as the fallback for WebViews without dynamic viewport units. */
  min-height: 100vh;
  min-height: 100dvh;
  padding-right: var(--app-safe-right);
  padding-left: var(--app-safe-left);
  background: var(--app-color-background);
}

.default-layout__main {
  flex: 1;
  padding: var(--app-spacing-lg);
  padding-bottom: calc(var(--app-spacing-lg) + var(--app-safe-bottom));
}
</style>
