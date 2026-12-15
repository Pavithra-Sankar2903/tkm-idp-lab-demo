// NH44 mockup uses a single light theme — force before React boots.
document.documentElement.style.colorScheme = 'light';
try {
  window.localStorage.setItem('theme', 'nh44');
} catch (_err) {
  /* ignore private-mode storage failures */
}
