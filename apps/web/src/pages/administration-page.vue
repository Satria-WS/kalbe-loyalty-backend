<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiFetch } from '../lib/http'

interface UserRow { id: string; email: string; first_name: string; roles: Array<{ name: string }> }
const users = ref<UserRow[]>([])
onMounted(async () => {
  const response = await apiFetch<{ data: UserRow[] }>('/admin/users')
  users.value = response.data
})
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Administration</h1>
    <v-table>
      <thead><tr><th>Name</th><th>Email</th><th>Roles</th></tr></thead>
      <tbody>
        <tr v-for="user in users" :key="user.id">
          <td>{{ user.first_name }}</td><td>{{ user.email }}</td>
          <td>{{ user.roles.map((role) => role.name).join(', ') }}</td>
        </tr>
      </tbody>
    </v-table>
  </v-container>
</template>
