import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
  },
  {
    path: '/record',
    name: 'record',
    component: () => import('@/views/RecordView.vue'),
  },
  {
    path: '/record/:id',
    name: 'record-edit',
    component: () => import('@/views/RecordView.vue'),
  },
  {
    path: '/transfer',
    name: 'transfer',
    component: () => import('@/views/TransferView.vue'),
  },
  {
    path: '/transfer/:id',
    name: 'transfer-edit',
    component: () => import('@/views/TransferView.vue'),
  },
  {
    path: '/bills',
    name: 'bills',
    component: () => import('@/views/BillsView.vue'),
  },
  {
    path: '/accounts',
    name: 'accounts',
    component: () => import('@/views/AccountsView.vue'),
  },
  {
    path: '/categories',
    name: 'categories',
    component: () => import('@/views/CategoriesView.vue'),
  },
  {
    path: '/budgets',
    name: 'budgets',
    component: () => import('@/views/BudgetsView.vue'),
  },
  {
    path: '/analysis',
    name: 'analysis',
    component: () => import('@/views/AnalysisView.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
  },
]

const router = createRouter({
  // Hash history works inside the Capacitor WebView without server rewrites.
  history: createWebHashHistory(),
  routes,
})

export default router
