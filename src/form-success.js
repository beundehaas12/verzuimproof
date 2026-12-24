// Both inline notices and dialog receipts use one checkmark, visibility and focus transition.
function formSuccess(fields, result, {heading,preventScroll=false}={}) {
  const message=result.querySelector('.form-success')||result;
  message.prepend(document.getElementById('success-icon').content.cloneNode(true));
  function visible(show) {
    // Keep the original panel in the dialog grid so a shorter receipt cannot resize it.
    if(heading) fields.inert=show;
    else fields.hidden=show;
    result.hidden=!show;
  }
  return {
    show() {
      visible(true);
      if(heading) {
        setDialogHeading(heading.closest('dialog'),heading.id);
        result.scrollTop=0;
      }
      (heading||result).focus({preventScroll});
    },
    reset() {visible(false);}
  };
}

// A dialog provides its translated heading, message and optional summary rows.
function dialogReceipt(form,heading) {
  const dialog=form.closest('dialog');
  const panel=form.closest('.dialog-body');
  const result=$('#dialog-receipt').content.firstElementChild.cloneNode(true);
  const message=$('.success-message',result);
  const details=$('.receipt-details',result);
  const close=$('button',result);
  let originalTitle;
  message.id=heading.getAttribute('aria-describedby');
  close.addEventListener('click',()=>dialog.close());
  dialog.append(result);
  const success=formSuccess(panel,result,{heading,preventScroll:true});
  function reset() {
    if(originalTitle && !heading.hidden) setDialogHeading(dialog,originalTitle);
    originalTitle=null;
    success.reset();
    details.replaceChildren();
    message.replaceChildren();
  }
  dialog.addEventListener('close',()=>{if(!dialog.open) reset();});
  return {
    reset,
    show(copy,rows=[]) {
      originalTitle=dialog.getAttribute('aria-labelledby');
      // A short greeting may be part of editable CMS copy. Keep all text plain.
      const greeting=copy.match(/^([^!\n.]{1,32}!)(?:\s+|$)/u);
      message.textContent=copy;
      if(greeting) {
        const emphasis=document.createElement('em');
        emphasis.textContent=greeting[1];
        message.replaceChildren(emphasis,copy.slice(greeting[1].length));
      }
      details.hidden=rows.length===0;
      details.replaceChildren();
      for(const [label,...value] of rows) {
        const row=document.createElement('div'), term=document.createElement('dt'), description=document.createElement('dd');
        term.textContent=label;
        description.append(...value);
        row.append(term,description);
        details.append(row);
      }
      close.textContent=$('.close',dialog).getAttribute('aria-label');
      success.show();
    }
  };
}
