<script setup lang="ts">
import { useAuthStore } from '../stores/auth'
import { onMounted, ref } from 'vue'
import { apiFetch } from '../lib/http'

const auth = useAuthStore()
const summary = ref<Record<string, unknown> | null>(null)
onMounted(async () => {
  try {
    const response = await apiFetch<{ data: Record<string, unknown> }>('/dashboard/summary')
    summary.value = response.data
  } catch {
    summary.value = null
  }
})
</script>

<template>
  <v-container>
    <v-row>
      <v-col cols="12">
        <h1 class="text-h4">Dashboard</h1>
        <p class="text-body-1">Welcome, {{ auth.user?.first_name || 'User' }}</p>
      </v-col>
      <v-col v-if="summary" cols="12" md="4">
        <v-card class="pa-4"><div class="text-caption">Active products</div><div class="text-h5">{{ String(summary.activeProducts) }}</div></v-card>
      </v-col>
      <v-col v-if="summary" cols="12" md="4">
        <v-card class="pa-4"><div class="text-caption">Zero-stock locations</div><div class="text-h5">{{ String(summary.zeroStockLocations) }}</div></v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
