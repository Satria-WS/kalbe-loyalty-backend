<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { apiFetch } from '../lib/http'

const route = useRoute()
const product = ref<Record<string, unknown> | null>(null)
const error = ref('')
onMounted(async () => {
  try {
    const response = await apiFetch<{ data: Record<string, unknown> }>(`/products/${route.params.id}`)
    product.value = response.data
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : 'Failed to load product'
  }
})
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Product Detail</h1>
    <v-alert v-if="error" type="error" variant="tonal">{{ error }}</v-alert>
    <v-card v-if="product" class="pa-4">
      <pre>{{ JSON.stringify(product, null, 2) }}</pre>
    </v-card>
  </v-container>
</template>
