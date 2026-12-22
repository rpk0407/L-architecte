// The cookie notice of the public site (site.html holds its styles). A file, not an inline script: the CSP is script-src 'self'.
(function () {
  var seen = false;
  try { seen = localStorage.getItem('lx-ck') === '1'; } catch (e) {}
  if (seen) return;
  var d = document.createElement('div');
  d.className = 'ck'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Cookies');
  d.innerHTML = '<p><b>Cookies</b> : le nécessaire seulement, aucun suivi. <a href="/confidentialite#t-cookies">En savoir plus</a></p><button type="button" class="ck-ok">OK</button>';
  d.querySelector('.ck-ok').addEventListener('click', function () { try { localStorage.setItem('lx-ck', '1'); } catch (e) {} d.remove(); });
  var add = function () { if (!d.parentNode && document.body) document.body.appendChild(d); };
  // once the opening is over (site.html says so), so it is seen whole; after 6 s whatever happens
  window.addEventListener('lx-opened', add, { once: true });
  setTimeout(add, 6000);
})();
