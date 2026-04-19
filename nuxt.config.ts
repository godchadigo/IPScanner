export default defineNuxtConfig({
  future: {
    compatibilityVersion: 4
  },

  modules: ['@nuxt/ui'],

  css: ['~/assets/css/main.css'],

  ssr: true,

  runtimeConfig: {
    databaseUrl:  process.env.DATABASE_URL   ?? 'postgresql://postgres:postgres@localhost:5432/ipscanner',
    subnetPrefix: process.env.SUBNET_PREFIX  ?? '',
    public: {
      projectName: process.env.PROJECTNAME ?? 'IP Scanner'
    }
  },

  vite: {
    optimizeDeps: {
      exclude: ['pg-native']
    }
  }
})
