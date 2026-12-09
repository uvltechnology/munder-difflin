const path = require('node:path');

module.exports = {
  apps: [{
    name: 'logica-sales',
    script: path.join(__dirname, 'src/start.mjs'),
    cwd: __dirname,
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    kill_timeout: 30000,
    max_memory_restart: '256M',
    min_uptime: '10s',
    max_restarts: 10,
    exp_backoff_restart_delay: 1000,
    env: {
      NODE_ENV: 'production',
      SALES_PORT: '3120',
      SALES_DATA_DIR: '/home/singaris/logica-sales-data',
      SALES_PUBLIC_ORIGIN: 'https://sales.logicatechnology.com'
    }
  }]
};
