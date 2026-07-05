/** PM2 — lancer depuis la racine du projet : pm2 start deploy/ecosystem.config.cjs */
module.exports = {
  apps: [{
    name: 'nordhollow',
    script: 'server.js',
    cwd: __dirname + '/..',
    instances: 1,
    autorestart: true,
    max_memory_restart: '256M',
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: 3458,
    },
  }],
};
