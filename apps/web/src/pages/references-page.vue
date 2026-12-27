<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiFetch } from '../lib/http'

interface ReferenceItem { id: string; name: string; isActive: boolean }
const kinds = [
  { title: 'Suppliers', path: 'suppliers' },
  { title: 'Tiers', path: 'tiers' },
  { title: 'Categories', path: 'categories' },
  { title: 'Packing', path: 'packings' },
  { title: 'Storage Locations', path: 'storage-locations' },
] as const
const selected = ref<string>('suppliers')
const items = ref<ReferenceItem[]>([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    const response = await apiFetch<{ data: ReferenceItem[] }>(`/references/${selected.value}`)
    items.value = response.data
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">References</h1>
    <v-tabs v-model="selected" @update:model-value="load">
      <v-tab v-for="kind in kinds" :key="kind.path" :value="kind.path">{{ kind.title }}</v-tab>
    </v-tabs>
    <v-progress-linear v-if="loading" indeterminate />
    <v-table v-else>
      <thead><tr><th>Name</th><th>Status</th></tr></thead>
      <tbody>
        <tr v-for="item in items" :key="item.id">
          <td>{{ item.name }}</td>
          <td>{{ item.isActive === false ? 'Inactive' : 'Active' }}</td>
        </tr>
        <tr v-if="items.length === 0"><td colspan="2">No records found.</td></tr>
      </tbody>
    </v-table>
  </v-container>
</template>
