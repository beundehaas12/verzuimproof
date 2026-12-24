'use strict';
(async function boot() {
  const params = new URLSearchParams(location.search);
  if (location.protocol==='file:') return startSite();
  if (params.has('admin')) {
    document.title = 'Beheer · Verzuimproof';
    document.querySelector('link[rel=stylesheet]').href = '/assets/admin.css';
    document.body.replaceChildren();
    await import('/assets/admin.js');
    return;
  }
  const config=document.querySelector('meta[name=vp-site]')?.dataset;
  if(config && !params.has('voorbeeld')) {
    try {
      const {publishedSite}=await import('/assets/website.js');
      const settings=await publishedSite(new URL(location.href),config);
      if(settings) {
        startSite(settings);
        if(location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      }
      return;
    } catch (error) {
      console.error('De gepubliceerde inhoud is niet bereikbaar.',error);
      // A stale bundled homepage would look like a successful but outdated publication.
      document.body.innerHTML='<main class="wrap story-body"><h1>Even geen verbinding</h1><p>De actuele pagina kon niet worden geladen.</p><a class="btn" href="">Opnieuw proberen</a></main>';
      return;
    }
  }
  if (params.has('voorbeeld') || params.has('pagina')) {
    try {
      const {mount,receivePreview} = await import('/assets/preview.js');
      const record=params.has('voorbeeld')?await receivePreview(params.get('voorbeeld')):undefined;
      if(record&&params.get('venster')==='onderhoud') {
        const {maintenancePreview}=await import('/assets/maintenance.js');
        const page=maintenancePreview(new URL(location.href),record.work);
        document.documentElement.lang=page.language;
        document.title=page.title;
        document.body.innerHTML=page.body;
        return;
      }
      startSite(mount(params,record));
      if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      return;
    } catch (error) {
      if(params.has('voorbeeld')) {document.body.textContent=error.message;return;}
      console.error('De pagina kon niet worden geladen.',error);
    }
  }
  // Existing local launchers may serve only the root document and its assets.
  if (location.port === '4173' && ['localhost','127.0.0.1'].includes(location.hostname)) {
    for (const anchor of document.querySelectorAll('a[href^="artikelen/"]')) {
      anchor.href='/?pagina='+anchor.getAttribute('href').slice(10,-5);
    }
  }
  startSite();
})();
