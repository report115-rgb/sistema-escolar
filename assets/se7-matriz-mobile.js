(() => {
 const mobile = matchMedia('(max-width: 950px) and (pointer: coarse)');
 const menu = document.getElementById('se7-sidebar');
 const toggle = document.getElementById('se7-mobile-menu');
 const backdrop = document.getElementById('se7-mobile-backdrop');
 const install = document.getElementById('se7-mobile-install');

 function setMenu(open) {
  document.body.classList.toggle('se7-mobile-menu-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  backdrop.hidden = !open;
 }

 toggle.addEventListener('click', () => setMenu(backdrop.hidden));
 backdrop.addEventListener('click', () => {
  setMenu(false);
  toggle.focus();
 });
 menu.addEventListener('click', event => {
  if (mobile.matches && event.target.closest('#main-tabs-nav .tab-button')) {
   setMenu(false);
   toggle.focus({preventScroll: true});
  }
 });
 document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !backdrop.hidden) backdrop.click();
 });
 mobile.addEventListener('change', () => setMenu(false));

 let installPrompt;
 window.addEventListener('beforeinstallprompt', event => {
  if (!mobile.matches) return;
  event.preventDefault();
  installPrompt = event;
  install.hidden = false;
 });
 window.addEventListener('appinstalled', () => { install.hidden = true; });
 install.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  install.hidden = true;
  await prompt.prompt();
 });
 if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/matriz-sw.js').catch(error => {
   console.warn('Registro do aplicativo Matriz SE7:', error);
  });
 }
})();
