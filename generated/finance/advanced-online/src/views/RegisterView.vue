<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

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

const apiReady = isApiConfigured()
const submitting = ref(false)
const form = reactive({
  email: '',
  displayName: '',
  password: '',
  confirmPassword: '',
})

function validateConfirm(value: string): boolean | string {
  if (!value) {
    return '请再次输入密码'
  }
  return value === form.password ? true : '两次输入的密码不一致'
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return
  }
  if (!apiReady) {
    showToast('未配置服务器地址，暂时无法注册')
    return
  }
  if (form.password !== form.confirmPassword) {
    showToast('两次输入的密码不一致')
    return
  }
  submitting.value = true
  try {
    await auth.register(form.email.trim(), form.password, form.displayName.trim())
    showToast('注册成功，已自动登录')
    await router.replace('/')
  } catch (error) {
    showToast(errorMessage(error, '注册失败，请重试'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <header class="auth-hero">
      <div class="auth-hero__badge">
        <VanIcon name="user-circle-o" />
      </div>
      <h1 class="auth-hero__title">
        创建账号
      </h1>
      <p class="auth-hero__subtitle">
        注册后自动创建默认账户与分类
      </p>
    </header>

    <section class="auth-card">
      <div
        v-if="!apiReady"
        class="auth-alert"
      >
        未配置服务器地址：请使用 VITE_API_BASE_URL 构建应用后再注册。
      </div>

      <VanForm @submit="handleSubmit">
        <VanField
          v-model="form.email"
          name="email"
          label="邮箱"
          placeholder="用于登录的邮箱"
          type="email"
          :rules="[
            { required: true, message: '请输入邮箱' },
            { pattern: /.+@.+\..+/, message: '邮箱格式不正确' },
          ]"
        />
        <VanField
          v-model="form.displayName"
          name="displayName"
          label="昵称"
          placeholder="1-20 个字符"
          maxlength="20"
          :rules="[{ required: true, message: '请输入昵称' }]"
        />
        <VanField
          v-model="form.password"
          name="password"
          label="密码"
          placeholder="至少 8 位，包含字母与数字"
          type="password"
          :rules="[
            { required: true, message: '请输入密码' },
            { pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/, message: '至少 8 位且包含字母与数字' },
          ]"
        />
        <VanField
          v-model="form.confirmPassword"
          name="confirmPassword"
          label="确认密码"
          placeholder="请再次输入密码"
          type="password"
          :rules="[{ validator: validateConfirm, message: '两次输入的密码不一致' }]"
        />
        <div class="auth-card__actions">
          <VanButton
            type="primary"
            block
            round
            native-type="submit"
            :loading="submitting"
          >
            注册并登录
          </VanButton>
        </div>
      </VanForm>

      <p class="auth-card__switch">
        已有账号？
        <router-link
          class="auth-link"
          to="/login"
        >
          返回登录
        </router-link>
      </p>
    </section>

    <p class="auth-footnote">
      密码使用 Argon2id 哈希后保存，服务器不存储明文密码。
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
