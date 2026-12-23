import {analyticsController,validMeasurementId} from './analytics.js';

function show(title,message,report=false) {
  document.querySelector('h1').textContent=title;
  document.getElementById('feedback').textContent=message;
  document.getElementById('report').hidden=!report;
}

function measure(id) {
  show('Testbezoek starten…','De Google-tag wordt geladen.');
  const script=analyticsController(window,document,id,{testVisit:true})(true);
  const failed=()=>show('Google-tag niet geladen','Controleer je verbinding en eventuele advertentieblokkers. Start daarna een nieuwe test vanuit Beheer → Analytics.');
  const timer=setTimeout(failed,15000);
  script.onerror=()=>{clearTimeout(timer);failed();};
  script.onload=()=>{
    clearTimeout(timer);
    show('Google-tag geladen','Controleer de ontvangst in Google Analytics bij Rapporten → Realtime. Zoek bij de paginatitels naar ‘Verzuimproof · Testbezoek’. Het kan even duren voordat het bezoek verschijnt.',true);
  };
}

// A saved URL or a refresh must never start another measurement.
function start() {
  const key=location.hash.slice(1);
  history.replaceState(null,'',location.pathname);
  const expired=()=>show('Geen test gestart','Start een testbezoek via Beheer → Analytics. Een testlink werkt maar één keer.');
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(key)) return expired();
  const channel=new BroadcastChannel('vp-test-'+key);
  const timeout=setTimeout(()=>{channel.close();expired();},30000);
  channel.onmessage=({data})=>{
    clearTimeout(timeout);
    channel.close();
    if(validMeasurementId(data?.id)) measure(data.id);
    else show('Geen test gestart',data?.error||'Controleer de opgeslagen tag in Beheer → Analytics.');
  };
  channel.postMessage('ready');
}
start();
