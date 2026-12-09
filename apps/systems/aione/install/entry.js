const button = document.getElementById('copy-install-url');
const status = document.getElementById('copy-install-status');
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('https://aione.miwa-happyhouse.com/install/');
    status.textContent = '已复制。请打开 Safari，在地址栏粘贴并前往。';
  } catch {
    status.textContent = '未能自动复制。请长按上方完整网址，选择「复制链接」。';
  }
});
