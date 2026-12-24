function startExperts(settings) {
  const signup=$('#expert-form'), section=$('#expert-pool');
  const controls=signup.elements, submit=$('button[type=submit]',signup);
  const result=$('[role=status]',section), alert=$('[role=alert]',signup);
  const picker=controls.cv, label=$('[data-file-name]',signup);
  const privacy=$('[data-expert-privacy]',info);
  const contactLink=$('[data-expert-contact]',privacy);
  contactLink.href=settings.email?'mailto:'+settings.email:callLink.href;
  contactLink.textContent=settings.email||$('span',callLink).textContent;
  $('[data-privacy-copy]',signup).append(privacy.cloneNode(true));
  let attempt;
  function reset() {
    attempt=null;
    signup.reset();
    signup.hidden=false;
    result.hidden=alert.hidden=true;
    $('details',signup).open=false;
    label.textContent='';
    for(const field of signup.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');
    busy(false);
  }
  function busy(value) {
    signup.setAttribute('aria-busy',String(value));
    for(const field of controls) field.disabled=value;
    $('[data-idle]',submit).hidden=value;
    $('[data-sending]',submit).hidden=!value;
  }
  function error(message,field) {
    const textField=field?.closest('.field');
    if(textField) textField.append(alert);
    else if(field) field.closest('label').after(alert);
    else submit.before(alert);
    alert.hidden=false;
    alert.textContent=message;
    if(field) field.setAttribute('aria-invalid','true');
    (field||alert).focus();
  }
  function fileChanged() {
    const file=picker.files[0];
    label.textContent=file?.name||'';
    if(!file || !/\.pdf$/i.test(file.name) || (file.type && file.type!=='application/pdf') || !file.size)
      return translate('Kies je cv als pdf.','Choose your CV as a PDF.');
    if(file.size>cvLimit) return translate('Je cv is groter dan 3 MB. Kies een kleinere pdf.','Your CV exceeds 3 MB. Choose a smaller PDF.');
  }
  signup.addEventListener('input',event=>{
    event.target.removeAttribute('aria-invalid');
    alert.hidden=true;
  });
  picker.addEventListener('change',()=>{
    const problem=fileChanged();
    if(problem) error(problem,picker);
  });
  info.addEventListener('close',()=>{if(!info.open && !section.hidden) reset();});
  window.addEventListener('pagehide',reset);
  signup.addEventListener('submit',async event=>{
    event.preventDefault();
    if(attempt) return;
    alert.hidden=true;
    const details=expertDetails(Object.fromEntries(new FormData(signup)));
    if(details.error) {
      const messages={
        firstName:['Vul je voornaam in.','Enter your first name.'],lastName:['Vul je achternaam in.','Enter your last name.'],
        email:['Vul een geldig e-mailadres in.','Enter a valid email address.'],
        phone:['Vul een geldig telefoonnummer in.','Enter a valid phone number.']
      };
      return error(translate(...messages[details.error]),controls[details.error]);
    }
    const problem=fileChanged();
    if(problem) return error(problem,picker);
    if(!controls.consent.checked) return error(translate('Geef toestemming om je aan te melden voor de expertpool.','Give permission to join the expert pool.'),controls.consent);
    if(settings.preview || !settings.production)
      return error(translate('In dit voorbeeld worden je gegevens en cv niet verstuurd.','This preview does not send your details or CV.'));
    const current=attempt={};
    const file=picker.files[0];
    busy(true);
    let status;
    try {
      const cv=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=reject;
        reader.readAsDataURL(file);
      });
      if(current!==attempt) return;
      const response=await fetch('/api/experts',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...details,cv,consent:true,version:expertConsent,language:document.documentElement.lang,website:controls.website.value}),
        redirect:'error',signal:AbortSignal.timeout(28000)});
      status=(await response.json()).status;
      if(response.ok && status==='registered' && current===attempt) {
        attempt=null;
        busy(false);
        signup.reset();
        label.textContent='';
        signup.hidden=true;
        result.hidden=false;
        result.focus();
        return;
      }
    } catch { /* Keep the form populated for a retry. */ }
    if(current!==attempt) return;
    attempt=null;
    busy(false);
    if(!info.open||section.hidden||signup.hidden) return;
    if(status==='pdf') return error(translate('Kies een leesbare pdf zonder wachtwoord, scripts of bijlagen.','Choose a readable PDF without a password, scripts or attachments.'),picker);
    error(status==='limited'?translate('Te veel pogingen. Probeer het later opnieuw.','Too many attempts. Please try again later.'):
      translate('We konden je aanmelding niet bevestigen. Probeer het later opnieuw.','We could not confirm your registration. Please try again later.'));
  });
}
