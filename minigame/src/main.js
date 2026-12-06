import { WebPreviewAdapter } from './platform/WebPreviewAdapter.js';
import { UntangleApp } from './App.js';

function initSocialModals(adapter, app) {
  const clubModal = document.getElementById('club-modal');
  const clubClose = document.getElementById('club-close');
  const clubShareBtn = document.getElementById('club-share-btn');
  const clubLevelLabel = document.getElementById('club-level-meta');
  const fbSubmit = document.getElementById('fb-submit');
  const fbComment = document.getElementById('fb-comment');
  const starBtns = Array.from(document.querySelectorAll('.fb-star'));
  const toastEl = document.getElementById('toast-banner');

  let rating = 5;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function syncStars() {
    starBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.star) <= rating));
  }

  starBtns.forEach((b) => {
    b.addEventListener('click', () => {
      rating = Number(b.dataset.star);
      syncStars();
      adapter.playSfx('tap');
    });
  });

  function openClub() {
    if (clubLevelLabel) clubLevelLabel.textContent = `当前进度：第 ${app.getCurrentLevel()} / 30 关`;
    syncStars();
    clubModal?.classList.add('open');
  }

  function closeClub() {
    clubModal?.classList.remove('open');
  }

  clubClose?.addEventListener('click', closeClub);
  clubModal?.addEventListener('click', (e) => {
    if (e.target === clubModal) closeClub();
  });

  clubShareBtn?.addEventListener('click', () => {
    adapter.shareToFriend(app.getSharePayload());
  });

  fbSubmit?.addEventListener('click', async () => {
    fbSubmit.disabled = true;
    await adapter.submitFeedback({
      prototype: 'storage-rogue',
      rating,
      level: app.getCurrentLevel(),
      tags: ['游戏圈留言'],
      comment: (fbComment?.value || '').trim().slice(0, 140),
    });
    adapter.playSfx('unlock');
    if (fbComment) fbComment.value = '';
    fbSubmit.disabled = false;
    closeClub();
    showToast('💬 已发布到游戏圈热评！感谢反馈');
  });

  return { openClub, showToast };
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  let socialUI = null;

  const adapter = new WebPreviewAdapter({
    canvas,
    onOpenGameClub: () => socialUI?.openClub(),
    onShareToast: (msg) => socialUI?.showToast(msg),
  });

  const app = new UntangleApp(adapter);
  socialUI = initSocialModals(adapter, app);

  window.addEventListener('pagehide', () => app.destroy());
  await app.start();
}

boot().catch((err) => {
  console.error('[minigame] boot failed:', err);
});
