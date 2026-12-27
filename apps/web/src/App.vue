<script setup lang="ts">
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
</script>

<template>
  <v-app>
    <v-app-bar v-if="auth.isAuthenticated" color="primary">
      <v-app-bar-title>Kalbe Inventory</v-app-bar-title>
      <v-spacer />
      <v-btn to="/" variant="text">Dashboard</v-btn>
      <v-btn to="/products" variant="text">Products</v-btn>
      <v-btn to="/transactions" variant="text">Transactions</v-btn>
      <v-btn to="/references" variant="text">References</v-btn>
      <v-btn to="/administration" variant="text">Admin</v-btn>
      <v-btn icon="mdi-logout" variant="text" aria-label="Logout" @click="auth.logout()" />
    </v-app-bar>
    <router-view />
  </v-app>
</template>
