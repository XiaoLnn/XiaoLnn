// Scope limited to the virtual download directory. Each URL can be used once.
const jobs = new Map()
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('message',e=>{
  const {id,name,size}=e.data||{}, port=e.ports[0]
  if (!port || !/^[a-f0-9-]{36}$/.test(id) || typeof name!=='string' ||
      !/\.(flac|mp3|m4a|wav|aac|ogg)$/i.test(name)) return
  jobs.set(id,{port,name,size})
  setTimeout(()=>jobs.delete(id),30000)
  port.postMessage('ready')
})
self.addEventListener('fetch',e=>{
  const id=e.request.url.slice(self.registration.scope.length)
  const job=jobs.get(id)
  if (!job || e.request.method!=='GET') return
  jobs.delete(id)
  const {port,name,size}=job
  const headers=new Headers({
    'Content-Type':'application/octet-stream',
    'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
  })
  if(Number.isSafeInteger(size)&&size>0) headers.set('Content-Length',String(size))
  const stream=new ReadableStream({
    pull(controller){
      return new Promise(resolve=>{
        port.onmessage=({data})=>{
          if(data instanceof Uint8Array) controller.enqueue(data)
          else {
            if(data==='end') controller.close()
            else controller.error(new Error('Download interrupted'))
            port.close()
          }
          resolve()
        }
        port.postMessage('pull')
      })
    },
    cancel(){port.postMessage('cancel');port.close()}
  })
  e.respondWith(new Response(stream,{headers}))
})
