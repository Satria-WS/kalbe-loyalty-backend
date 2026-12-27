import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import LoginPage from '../pages/login-page.vue'
import DashboardPage from '../pages/dashboard-page.vue'
import ForbiddenPage from '../pages/forbidden-page.vue'
import NotFoundPage from '../pages/not-found-page.vue'
import ReferencesPage from '../pages/references-page.vue'
import ProductsPage from '../pages/products-page.vue'
import ProductDetailPage from '../pages/product-detail-page.vue'
import TransactionsPage from '../pages/transactions-page.vue'
import AdministrationPage from '../pages/administration-page.vue'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    roles?: string[]
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: LoginPage, meta: { public: true } },
    { path: '/', component: DashboardPage },
    { path: '/products', component: ProductsPage },
    { path: '/products/:id', component: ProductDetailPage },
    { path: '/transactions', component: TransactionsPage },
    { path: '/references', component: ReferencesPage, meta: { roles: ['Admin'] } },
    { path: '/administration', component: AdministrationPage, meta: { roles: ['Admin'] } },
    { path: '/403', component: ForbiddenPage, meta: { public: true } },
    { path: '/:pathMatch(.*)*', component: NotFoundPage, meta: { public: true } },
  ],
})

router.beforeEach(async (to) => {
  if (to.meta.public) return true

  const auth = useAuthStore()
  await auth.fetchMe()
  if (!auth.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  if (to.meta.roles?.length) {
    const roleNames = auth.user?.roles?.map((role) => role.name) || []
    if (!to.meta.roles.some((role) => roleNames.includes(role))) {
      return '/403'
    }
  }
  return true
})

export default router
