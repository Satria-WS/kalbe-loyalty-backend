<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiFetch } from '../lib/http'

interface Product { id: string; name: string; sku: string; active: boolean }
const items = ref<Product[]>([])
const loading = ref(false)
const error = ref('')
onMounted(async () => {
  loading.value = true
  try {
    const response = await apiFetch<{ data: Product[] }>('/products')
    items.value = response.data
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : 'Failed to load products'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Products</h1>
    <v-alert v-if="error" type="error" variant="tonal">{{ error }}</v-alert>
    <v-progress-linear v-if="loading" indeterminate />
    <v-table v-else>
      <thead><tr><th>Name</th><th>SKU</th><th>Status</th></tr></thead>
      <tbody>
        <tr v-for="item in items" :key="item.id">
          <td><RouterLink :to="`/products/${item.id}`">{{ item.name }}</RouterLink></td>
          <td>{{ item.sku }}</td>
          <td>{{ item.active ? 'Active' : 'Inactive' }}</td>
        </tr>
        <tr v-if="items.length === 0"><td colspan="3">No products found.</td></tr>
      </tbody>
    </v-table>
  </v-container>
</template>
