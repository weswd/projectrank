const { WeChatAdapter } = require('./src/platform/WeChatAdapter.js');
const { MiniGameArenaApp } = require('./src/App.js');

const adapter = new WeChatAdapter({
  apiBase: 'https://test.projectrank.top',
  adUnitId: '',
});

const app = new MiniGameArenaApp(adapter, {
  onOpenFeedback: (info) => {
    if (typeof wx === 'undefined') return;
    wx.showActionSheet({
      itemList: ['5★ 超上头', '4★ 不错', '3★ 一般', '2★ 卡手/晦涩'],
      success: (res) => {
        const rating = 5 - res.tapIndex;
        adapter.submitFeedback({
          prototype: info.prototype,
          rating,
          level: info.level,
          tags: [rating >= 4 ? '微创新上头' : '有点卡手/没看懂'],
          comment: '',
        });
        wx.showToast({ title: '已记录，感谢道友!', icon: 'success' });
      },
    });
  },
});

app.start().catch((err) => {
  console.error('[wechat-game] boot failed:', err);
});
