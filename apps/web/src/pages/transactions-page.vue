<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiFetch } from '../lib/http'

interface Movement {
  id: string
  type: string
  quantity: number
  finalStock: number
  postedAt: string
  referenceNo?: string | null
}
const items = ref<Movement[]>([])
const loading = ref(false)
onMounted(async () => {
  loading.value = true
  try {
    const response = await apiFetch<{ data: Movement[] }>('/transactions')
    items.value = response.data
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Stock Transactions</h1>
    <v-progress-linear v-if="loading" indeterminate />
    <v-table v-else>
      <thead><tr><th>Type</th><th>Quantity</th><th>Final Stock</th><th>Reference</th></tr></thead>
      <tbody>
        <tr v-for="item in items" :key="item.id">
          <td>{{ item.type }}</td><td>{{ item.quantity }}</td><td>{{ item.finalStock }}</td><td>{{ item.referenceNo || '-' }}</td>
        </tr>
        <tr v-if="items.length === 0"><td colspan="4">No movements found.</td></tr>
      </tbody>
    </v-table>
  </v-container>
</template>
