// Aplică tema aleasă înainte de prima afișare, ca ecranul să nu clipească la deschidere.
(function () {
  var t = null;
  try { t = localStorage.getItem('incasari-medic:theme'); } catch (e) { /* fără acces la stocare */ }
  var dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#201A15' : '#FDFAF4';
})();
