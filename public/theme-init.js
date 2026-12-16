/**
 * Pre-paint theme initializer preventing dark/light FOUC under strict `script-src 'self'` CSP.
 */
(function () {
  try {
    var theme = localStorage.getItem('tyyoj-theme') || 'system';
    var isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch {
    // Ignore storage read failures in restricted browsing modes.
  }
})();
