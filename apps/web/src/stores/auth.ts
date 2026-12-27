import { defineStore } from 'pinia'
import { apiFetch } from '../lib/http'
import type { AuthUser } from '../types/auth'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as AuthUser | null,
    loaded: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user),
  },
  actions: {
    async fetchMe() {
      if (this.loaded) return this.user
      try {
        this.user = await apiFetch<AuthUser>('/auth/me')
      } catch {
        this.user = null
      } finally {
        this.loaded = true
      }
      return this.user
    },
    async login(email: string, password: string) {
      await apiFetch<{ message: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      this.loaded = false
      await this.fetchMe()
    },
    async logout() {
      await apiFetch<{ message: string }>('/auth/logout', { method: 'POST' })
      this.user = null
      this.loaded = true
    },
  },
})
