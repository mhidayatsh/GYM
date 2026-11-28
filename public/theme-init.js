(function () {
  try {
    var t = localStorage.getItem('fitpulse_theme');
    if (t === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  } catch (e) {}
})();
