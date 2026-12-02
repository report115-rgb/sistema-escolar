// A autenticação e os dados da Matriz são acessados pela rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
