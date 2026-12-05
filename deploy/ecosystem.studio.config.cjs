const path = require('node:path');

const appRoot = path.resolve(__dirname, '..');

module.exports = {
  apps: [
    {
      name: 'studio-staging',
      cwd: appRoot,
      script: 'studio-server/src/server.mjs',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '128M',
      node_args: ['--max-old-space-size=96', '--env-file-if-exists=.env'],
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '3001',
        STATIC_DIR: './minigame/dist/web',
        STUDIO_DATA_DIR: './studio-server/data',
      },
    },
  ],
};
