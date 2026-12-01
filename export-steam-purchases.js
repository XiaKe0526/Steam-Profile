// 在已登录的 Steam「账号明细」页面运行：https://store.steampowered.com/account/history/
// 作用：自动点完「加载更多交易」，把所有记录整理成 purchases.json 下载下来。
// 只在你自己的浏览器里运行，不会发送任何数据。
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const findBtn = () =>
    document.querySelector('#load_more_button') ||
    [...document.querySelectorAll('a,button,div,span')].find(
      (e) => e.children.length === 0 && /加载更多|Load More/.test(e.textContent) && e.offsetParent !== null
    );

  console.log('开始加载全部交易记录…');
  let last = -1, same = 0;
  for (let i = 0; i < 300; i++) {
    const btn = findBtn();
    const n = document.querySelectorAll('.wallet_table_row').length;
    if (!btn || btn.offsetParent === null) break;
    same = n === last ? same + 1 : 0;
    if (same >= 4) break;
    last = n;
    btn.click();
    await sleep(1800);
  }

  const rows = [...document.querySelectorAll('.wallet_table_row')].map((r) => {
    const t = (c) => (r.querySelector('.' + c)?.innerText || '').replace(/\s+/g, ' ').trim();
    return {
      date: t('wht_date'),
      items: t('wht_items'),
      type: t('wht_type'),
      total: t('wht_total'),
      wallet: t('wht_wallet_change'),
      refunded: r.classList.contains('refunded'),
    };
  });

  if (!rows.length) {
    alert('没找到交易记录。请确认你在 store.steampowered.com/account/history/ 页面，并且已经登录。');
    return;
  }
  const blob = new Blob([JSON.stringify({ exportedAt: Date.now(), rows }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'purchases.json';
  a.click();
  console.log(`完成，共 ${rows.length} 条记录，已下载 purchases.json`);
})();
