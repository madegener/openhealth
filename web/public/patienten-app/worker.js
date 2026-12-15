// Handle only navigation to the bare start URL. No API interception, stored
// responses, background requests, or URL parameters in the offline document.
self.addEventListener('fetch',event=>{
  const {request}=event
  if (request.method!=='GET' || request.mode!=='navigate' || request.url!==self.registration.scope) return
  event.respondWith(fetch(request).catch(()=>new Response(
    '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Meine Praxis</title><h1>Keine Verbindung zur Praxis</h1>'+
    '<p>Termine und Pläne sind nur bei bestehender Verbindung verfügbar. Bitte bei Bedarf in der Praxis anrufen.</p>'+
    '<a href="/patienten-app/">Erneut verbinden</a></html>',
    {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store',"Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"}})))
})
