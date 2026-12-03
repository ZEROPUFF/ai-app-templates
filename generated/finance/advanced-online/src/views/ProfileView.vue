<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  Button as VanButton,
  Cell as VanCell,
  CellGroup as VanCellGroup,
  Field as VanField,
  Form as VanForm,
  showToast,
} from 'vant'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { errorMessage } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { formatDateTime } from '@/utils/format'

const auth = useAuthStore()
const router = useRouter()

const nameForm = reactive({ displayName: auth.user?.displayName ?? '' })
const passwordForm = reactive({ current: '', next: '', confirm: '' })
const savingName = ref(false)
const savingPassword = ref(false)

const email = computed(() => auth.user?.email ?? '')
const registeredAt = computed(() =>
  auth.user ? formatDateTime(auth.user.createdAt) : '—',
)
const canSaveName = computed(
  () =>
    nameForm.displayName.trim().length > 0 &&
    nameForm.displayName.trim() !== (auth.user?.displayName ?? ''),
)

function validateConfirm(value: string): boolean | string {
  if (!value) {
    return '请再次输入新密码'
  }
  return value === passwordForm.next ? true : '两次输入的新密码不一致'
}

async function saveName(): Promise<void> {
  if (!canSaveName.value || savingName.value) {
    return
  }
  savingName.value = true
  try {
    await auth.updateProfile(nameForm.displayName.trim())
    showToast('昵称已更新')
  } catch (error) {
    showToast(errorMessage(error, '保存失败，请重试'))
  } finally {
    savingName.value = false
  }
}

async function savePassword(): Promise<void> {
  if (savingPassword.value) {
    return
  }
  if (passwordForm.next !== passwordForm.confirm) {
    showToast('两次输入的新密码不一致')
    return
  }
  savingPassword.value = true
  try {
    const message = await auth.changePassword(passwordForm.current, passwordForm.next)
    showToast(message)
    // 改密后服务端已作废全部刷新令牌，这里同步清理本地登录态。
    await auth.logout()
    await router.replace('/login')
  } catch (error) {
    showToast(errorMessage(error, '修改密码失败，请重试'))
  } finally {
    savingPassword.value = false
  }
}
</script>

<template>
  <DefaultLayout
    title="个人资料"
    back
  >
    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">账号信息</span>
      </header>
      <VanCellGroup inset>
        <VanCell
          title="邮箱"
          :value="email"
        />
        <VanCell
          title="注册时间"
          :value="registeredAt"
        />
        <VanCell
          title="昵称"
          :value="auth.user?.displayName ?? ''"
        />
      </VanCellGroup>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">修改昵称</span>
      </header>
      <VanForm @submit="saveName">
        <VanField
          v-model="nameForm.displayName"
          label="昵称"
          placeholder="1-20 个字符"
          maxlength="20"
          :rules="[{ required: true, message: '请输入昵称' }]"
        />
        <div class="form-actions">
          <VanButton
            type="primary"
            block
            round
            native-type="submit"
            :disabled="!canSaveName"
            :loading="savingName"
          >
            保存昵称
          </VanButton>
        </div>
      </VanForm>
    </section>

    <section class="app-section">
      <header class="app-section__header">
        <span class="app-section__title">修改密码</span>
      </header>
      <VanForm @submit="savePassword">
        <VanField
          v-model="passwordForm.current"
          label="当前密码"
          type="password"
          placeholder="请输入当前密码"
          :rules="[{ required: true, message: '请输入当前密码' }]"
        />
        <VanField
          v-model="passwordForm.next"
          label="新密码"
          type="password"
          placeholder="至少 8 位，包含字母与数字"
          :rules="[
            { required: true, message: '请输入新密码' },
            { pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/, message: '至少 8 位且包含字母与数字' },
          ]"
        />
        <VanField
          v-model="passwordForm.confirm"
          label="确认新密码"
          type="password"
          placeholder="请再次输入新密码"
          :rules="[{ validator: validateConfirm, message: '两次输入的新密码不一致' }]"
        />
        <div class="form-actions">
          <VanButton
            type="primary"
            block
            round
            native-type="submit"
            :loading="savingPassword"
          >
            修改密码
          </VanButton>
        </div>
      </VanForm>
      <p class="page-hint">
        修改密码后，其他设备上的登录状态会立即失效，需要重新登录。
      </p>
    </section>
  </DefaultLayout>
</template>

<style scoped>
.form-actions {
  margin-top: var(--app-spacing-lg);
}

.page-hint {
  margin: var(--app-spacing-md) 0 0;
  font-size: var(--app-font-size-sm);
  color: var(--app-color-text-secondary);
}
</style>
