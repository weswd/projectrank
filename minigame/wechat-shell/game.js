const { WeChatAdapter } = require('./src/platform/WeChatAdapter.js');
const { UntangleApp } = require('./src/App.js');

const adapter = new WeChatAdapter({
  apiBase: 'https://test.projectrank.top',
  adUnitId: '',
});

const app = new UntangleApp(adapter);

app.start().catch((err) => {
  console.error('[wechat-game] boot failed:', err);
});
