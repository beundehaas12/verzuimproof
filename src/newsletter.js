export function newsletterFields(name,address) {
  const firstName=typeof name==='string'?name.trim().normalize('NFC'):'';
  const email=typeof address==='string'?address.trim().toLowerCase():'';
  const errors=[];
  if(!firstName || firstName.length>80 || !/\p{L}/u.test(firstName) ||
    /^[=+@-]|[<>\p{Cc}]/u.test(firstName)) errors.push('firstName');
  if(email.length>254 || email.split('@')[0].length>64 || /\.\.|\.@/.test(email) ||
    !/^[a-z0-9_][a-z0-9_.+%'-]*@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(email)) errors.push('email');
  return {firstName,email,errors};
}

export function startNewsletter(form,preview) {
  if(!form) return;
  const {firstName,email,website}=form.elements;
  const submit=form.querySelector('button[type=submit]');
  const fields=form.querySelector('.newsletter-fields');
  const status=form.querySelector('[role=status]');
  const alert=form.querySelector('[role=alert]');
  const invalid=(field,show)=>{
    field.setAttribute('aria-invalid',String(show));
    document.getElementById(field.getAttribute('aria-describedby')).hidden=!show;
  };
  function message(key='') {
    for(const node of form.querySelectorAll('[data-notice]')) node.hidden=node.dataset.notice!==key;
    status.hidden=!['subscribed','duplicate'].includes(key);
    alert.hidden=!['limited','unavailable','invalid','preview'].includes(key);
  }
  form.addEventListener('input',event=>{
    if(event.target===email || event.target===firstName) invalid(event.target,false);
    message();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled) return;
    message();
    const values=newsletterFields(firstName.value,email.value);
    for(const field of [firstName,email]) invalid(field,values.errors.includes(field.name));
    if(values.errors.length) return form.elements[values.errors[0]].focus();
    if(preview || location.protocol==='file:') return message('preview');
    function busy(value) {
      form.setAttribute('aria-busy',String(value));
      submit.disabled=firstName.readOnly=email.readOnly=value;
      submit.querySelector('[data-idle]').hidden=value;
      submit.querySelector('[data-sending]').hidden=!value;
    }
    busy(true);
    try {
      const response=await fetch('/api/newsletter',{
        method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({firstName:values.firstName,email:values.email,
          language:document.documentElement.lang,website:website.value}),
        redirect:'error',signal:AbortSignal.timeout(12000)
      });
      const result=await response.json();
      if(response.ok && ['subscribed','duplicate'].includes(result.status)) {
        form.reset();
        fields.hidden=true;
        message(result.status);
        status.focus({preventScroll:true});
      } else message(response.status===429?'limited':response.status===400?'invalid':'unavailable');
    } catch {message('unavailable');}
    finally {busy(false);}
  });
  form.querySelector('[data-another]').addEventListener('click',()=>{
    fields.hidden=false;
    message();
    firstName.focus();
  });
}
