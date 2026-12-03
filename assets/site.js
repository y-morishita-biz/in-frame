// 紹介ページと使い方の共通の動き: 明るさの切り替え(ジェネレーターと同じ保存先 inframe-theme を使う)
(function () {
  const root = document.documentElement;
  const btn = document.getElementById('theme');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const light = root.getAttribute('data-theme') !== 'light';
    if (light) root.setAttribute('data-theme', 'light'); else root.removeAttribute('data-theme');
    try { localStorage.setItem('inframe-theme', light ? 'light' : 'dark'); } catch (e) { /* 保存できなくても動く */ }
  });
})();
