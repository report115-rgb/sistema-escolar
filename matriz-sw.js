const se7PushPaths = ['/index.html','/matriz-se7-index.html','/app-consultor.html'];

// A autenticação e os dados da Matriz são acessados pela rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
 let data;
 try { data = event.data?.json(); } catch { return; }
 if (!data?.id || !data.message) return;
 const scope = new URL(self.registration.scope).pathname;
 const path = se7PushPaths.includes(scope) ? scope : '/index.html';
 const app = path === '/app-consultor.html' ? 'SE7 Consultor EJA' : 'SE7 Matriz';
 const detail = path !== '/app-consultor.html' && typeof data.detail === 'string' ? data.detail : '';
 const payment = data.category === 'payment';
 const exam = data.category === 'exam-ready';
 const point = data.category === 'employee-point';
 const title = payment ? app+' · Pagamento confirmado' : exam ? app+' · Avaliação pronta'
  : point ? app+' · Ponto registrado' : app;
 const shown=self.registration.showNotification(title, {
  body:detail || data.message,
  icon:'/assets/se7-pwa-192.png',
  tag:'se7-matriz-'+data.id,
  data:{url:path+'#aviso='+encodeURIComponent(data.category)}
 });
 const refreshBell=point ? self.clients.matchAll({type:'window'}).then(windows=>{
  for(const client of windows){
   if(client.visibilityState==='visible')client.postMessage({type:'se7-employee-point-push'});
  }
 }) : null;
 event.waitUntil(Promise.all([shown,refreshBell]));
});

self.addEventListener('notificationclick', event => {
 event.notification.close();
 const target = new URL(event.notification.data?.url || '/index.html', self.location.origin);
 if (target.origin !== self.location.origin ||
     !se7PushPaths.includes(target.pathname)) return;
 event.waitUntil((async () => {
  const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const page = windows.find(client => {
   const url=new URL(client.url);
   return url.pathname===target.pathname&&!url.searchParams.has('visualizar');
  });
  if (!page) return self.clients.openWindow(target.href);
  page.postMessage({type:'se7-matriz-push-open',category:target.hash.slice('#aviso='.length)});
  return page.focus();
 })());
});
