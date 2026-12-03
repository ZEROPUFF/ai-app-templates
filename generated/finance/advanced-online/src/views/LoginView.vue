<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  Button as VanButton,
  Field as VanField,
  Form as VanForm,
  Icon as VanIcon,
  showToast,
} from 'vant'

import { errorMessage, isApiConfigured } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const apiReady = isApiConfigured()
const submitting = ref(false)
const form = reactive({ email: '', password: '' })

function redirectTarget(): string {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/'
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return
  }
  if (!apiReady) {
    showToast('未配置服务器地址，暂时无法登录')
    return
  }
  submitting.value = true
  try {
    await auth.login(form.email.trim(), form.password)
    showToast('登录成功')
    await router.replace(redirectTarget())
  } catch (error) {
    showToast(errorMessage(error, '登录失败，请重试'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <header class="auth-hero">
      <div class="auth-hero__badge">
        <VanIcon name="gold-coin-o" />
      </div>
      <h1 class="auth-hero__title">
        云账本
      </h1>
      <p class="auth-hero__subtitle">
        多账户 · 预算 · 周期账单 · 云端同步
      </p>
    </header>

    <section class="auth-card">
      <h2 class="auth-card__title">
        账号登录
      </h2>
      <p class="auth-card__desc">
        登录后可跨设备读取同一份云端账本
      </p>

      <div
        v-if="!apiReady"
        class="auth-alert"
      >
        未配置服务器地址：请使用 VITE_API_BASE_URL 构建应用后再登录。
      </div>

      <VanForm @submit="handleSubmit">
        <VanField
          v-model="form.email"
          name="email"
          label="邮箱"
          placeholder="请输入邮箱"
          type="email"
          :rules="[
            { required: true, message: '请输入邮箱' },
            { pattern: /.+@.+\..+/, message: '邮箱格式不正确' },
          ]"
        />
        <VanField
          v-model="form.password"
          name="password"
          label="密码"
          placeholder="请输入密码"
          type="password"
          :rules="[{ required: true, message: '请输入密码' }]"
        />
        <div class="auth-card__actions">
          <VanButton
            type="primary"
            block
            round
            native-type="submit"
            :loading="submitting"
          >
            登录
          </VanButton>
        </div>
      </VanForm>

      <p class="auth-card__switch">
        还没有账号？
        <router-link
          class="auth-link"
          to="/register"
        >
          立即注册
        </router-link>
      </p>
    </section>

    <p class="auth-footnote">
      账本数据保存在你自己的服务器中，不同账号的数据严格隔离。
    </p>
  </div>
</template>

<style scoped>
.auth-page {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
  padding: calc(var(--app-spacing-xl) + var(--app-safe-top)) var(--app-spacing-lg)
    calc(var(--app-spacing-xl) + var(--app-safe-bottom));
  background: var(--app-color-background);
}

.auth-hero {
  padding: var(--app-spacing-xl) 0;
  text-align: center;
}

.auth-hero__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  font-size: 26px;
  color: #ffffff;
  background: linear-gradient(135deg, var(--app-color-primary), #6b7dff);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.auth-hero__title {
  margin: var(--app-spacing-md) 0 0;
  font-size: 24px;
  font-weight: 700;
  color: var(--app-color-text);
}

.auth-hero__subtitle {
  margin: var(--app-spacing-xs) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.auth-card {
  padding: var(--app-spacing-lg);
  background: var(--app-color-surface);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--app-shadow-card);
}

.auth-card__title {
  margin: 0;
  font-size: var(--app-font-size-lg);
  font-weight: 600;
}

.auth-card__desc {
  margin: 6px 0 var(--app-spacing-lg);
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}

.auth-alert {
  padding: var(--app-spacing-md);
  margin-bottom: var(--app-spacing-md);
  font-size: var(--app-font-size-sm);
  color: #8a4b00;
  background: #fff4e5;
  border-radius: var(--app-radius-md);
}

.auth-card__actions {
  margin-top: var(--app-spacing-lg);
}

.auth-card__switch {
  margin: var(--app-spacing-lg) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
  text-align: center;
}

.auth-link {
  color: var(--app-color-primary);
  text-decoration: none;
}

.auth-footnote {
  margin: var(--app-spacing-xl) 0 0;
  font-size: var(--app-font-size-xs);
  color: var(--app-color-text-tertiary);
  text-align: center;
}
</style>
