module.exports = {
  apps: [
    {
      name: 'ip-scanner',
      script: '.output/server/index.mjs',
      instances: 1,
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    }
  ]
}
