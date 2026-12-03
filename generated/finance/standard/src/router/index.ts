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
    path: '/bills',
    name: 'bills',
    component: () => import('@/views/BillsView.vue'),
  },
  {
    path: '/categories',
    name: 'categories',
    component: () => import('@/views/CategoriesView.vue'),
  },
  {
    path: '/statistics',
    name: 'statistics',
    component: () => import('@/views/StatisticsView.vue'),
  },
]

const router = createRouter({
  // Hash history works inside the Capacitor WebView without server rewrites.
  history: createWebHashHistory(),
  routes,
})

export default router
