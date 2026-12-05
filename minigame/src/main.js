import { WebPreviewAdapter } from './platform/WebPreviewAdapter.js';
import { MiniGameArenaApp } from './App.js';

function initFeedbackDrawer(adapter, app) {
  const drawer = document.getElementById('feedback-drawer');
  const closeBtn = document.getElementById('fb-close');
  const submitBtn = document.getElementById('fb-submit');
  const commentInput = document.getElementById('fb-comment');
  const starBtns = Array.from(document.querySelectorAll('.fb-star'));
  const tagBtns = Array.from(document.querySelectorAll('.fb-tag'));
  const toastEl = document.getElementById('fb-toast');
  const metaEl = document.getElementById('fb-meta');

  let selectedRating = 5;
  const selectedTags = new Set();
  let contextInfo = { prototype: 'storage-rogue', level: 1 };

  function syncStars() {
    starBtns.forEach((btn) => {
      const val = Number(btn.dataset.star);
      btn.classList.toggle('active', val <= selectedRating);
    });
  }

  starBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRating = Number(btn.dataset.star);
      syncStars();
      adapter.playSfx('tap');
    });
  });

  tagBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (selectedTags.has(tag)) {
        selectedTags.delete(tag);
        btn.classList.remove('active');
      } else if (selectedTags.size < 5) {
        selectedTags.add(tag);
        btn.classList.add('active');
      }
      adapter.playSfx('tap');
    });
  });

  function open(info) {
    contextInfo = info || { prototype: app.activeId, level: app.getCurrentLevel() };
    const name = contextInfo.prototype === 'alchemy-sort' ? 'B 废灵根淬丹录' : 'A 苟道储物袋';
    if (metaEl) metaEl.textContent = `${name} · 第${contextInfo.level}关`;
    syncStars();
    drawer.classList.add('open');
  }

  function close() {
    drawer.classList.remove('open');
  }

  closeBtn?.addEventListener('click', close);
  drawer?.addEventListener('click', (e) => {
    if (e.target === drawer) close();
  });

  submitBtn?.addEventListener('click', async () => {
    submitBtn.disabled = true;
    await adapter.submitFeedback({
      prototype: contextInfo.prototype,
      rating: selectedRating,
      level: contextInfo.level,
      tags: Array.from(selectedTags),
      comment: (commentInput?.value || '').trim().slice(0, 140),
    });
    adapter.playSfx('seal');
    if (commentInput) commentInput.value = '';
    selectedTags.clear();
    tagBtns.forEach((b) => b.classList.remove('active'));
    submitBtn.disabled = false;
    close();

    if (toastEl) {
      toastEl.classList.add('show');
      setTimeout(() => toastEl.classList.remove('show'), 1400);
    }
  });

  return { open, close };
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const adapter = new WebPreviewAdapter({ canvas });
  let feedbackDrawer = null;

  const app = new MiniGameArenaApp(adapter, {
    onOpenFeedback: (info) => feedbackDrawer?.open(info),
  });

  feedbackDrawer = initFeedbackDrawer(adapter, app);

  window.addEventListener('pagehide', () => app.destroy());
  await app.start();
}

boot().catch((err) => {
  console.error('[minigame] boot failed:', err);
});
