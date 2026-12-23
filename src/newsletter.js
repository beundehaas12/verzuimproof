export function newsletterEmail(address) {
  const email=typeof address==='string'?address.trim().toLowerCase():'';
  if(email.length>254 || email.split('@')[0].length>64 || /\.\.|\.@/.test(email) ||
    !/^[a-z0-9_][a-z0-9_.+%'-]*@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null;
  return email;
}

export function startNewsletter(form,preview,onUnsubscribe) {
  if(!form) return;
  const unsubscribe=form.id==='unsubscribe-form';
  const success=unsubscribe?['unsubscribed']:['subscribed','duplicate'];
  const {email,website}=form.elements;
  const submit=form.querySelector('button[type=submit]');
  const fields=form.querySelector('.newsletter-fields');
  const status=form.querySelector('[role=status]');
  const alert=form.querySelector('[role=alert]');
  const invalid=show=>{
    email.setAttribute('aria-invalid',String(show));
    document.getElementById(email.getAttribute('aria-describedby')).hidden=!show;
  };
  function message(key='') {
    for(const node of form.querySelectorAll('[data-notice]')) node.hidden=node.dataset.notice!==key;
    status.hidden=!success.includes(key);
    alert.hidden=!['limited','unavailable','preview'].includes(key);
  }
  function reset() {
    form.reset();
    invalid(false);
    fields.hidden=false;
    message();
  }
  let version=0;
  if(unsubscribe) {
    const toggle=document.querySelector('[aria-controls="unsubscribe-form"]');
    function collapse() {
      version++;
      reset();
      form.hidden=true;
      toggle.setAttribute('aria-expanded','false');
    }
    toggle.addEventListener('click',()=>{
      if(!form.hidden) return collapse();
      toggle.setAttribute('aria-expanded','true');
      form.hidden=false;
      email.focus();
    });
    form.closest('dialog').addEventListener('close',collapse);
  }
  form.addEventListener('input',event=>{
    if(event.target===email) invalid(false);
    message();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled) return;
    message();
    const address=newsletterEmail(email.value);
    invalid(!address);
    if(!address) return email.focus();
    if(preview || location.protocol==='file:') return message('preview');
    function busy(value) {
      form.setAttribute('aria-busy',String(value));
      submit.disabled=email.readOnly=value;
      submit.querySelector('[data-idle]').hidden=value;
      submit.querySelector('[data-sending]').hidden=!value;
    }
    const requestVersion=version;
    busy(true);
    try {
      const response=await fetch('/api/newsletter',{
        method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email:address,website:website.value,
          ...(unsubscribe?{action:'unsubscribe'}:{language:document.documentElement.lang})}),
        redirect:'error',signal:AbortSignal.timeout(12000)
      });
      const result=await response.json();
      if(response.ok && result.status==='unsubscribed') onUnsubscribe?.();
      if(requestVersion!==version) return;
      if(response.ok && success.includes(result.status)) {
        form.reset();
        fields.hidden=true;
        message(result.status);
        status.focus({preventScroll:!unsubscribe});
      } else if(response.status===400) invalid(true);
      else message(response.status===429?'limited':'unavailable');
    } catch {if(requestVersion===version) message('unavailable');}
    finally {busy(false);}
  });
  form.querySelector('[data-another]')?.addEventListener('click',()=>{
    reset();
    email.focus();
  });
  return ()=>{if(!status.hidden) reset();};
}
