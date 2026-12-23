export const formats={
  mailchimp:{label:'Mailchimp',columns:['Email Address','First Name']},
  brevo:{label:'Brevo',columns:['EMAIL','FIRSTNAME']},
  general:{label:'Algemene CSV',columns:['email','first_name','language','subscribed_at']}
};

function cell(value) {
  const clean=String(value).replace(/[\r\n\t]+/g,' ');
  // Spreadsheet readers sometimes evaluate quoted values as formulas.
  const text=/^\s*[=+@-]/.test(clean)?"'"+clean:clean;
  return '"'+text.replaceAll('"','""')+'"';
}

export async function subscriberCsv(load,filters,format,expected) {
  const {columns}=formats[format];
  const lines=[columns.join(',')];
  let before=null;
  for(;;) {
    const {rows,more,total}=await load({...filters,before,export:true});
    if(!before && total!==expected) break;
    for(const row of rows) {
      if(!Number.isSafeInteger(row.id) || row.id<1 || (before!==null && row.id>=before) ||
        !row.email || !row.first_name || !['nl','en'].includes(row.language) || !row.subscribed_at)
        throw Error('Onvolledige inschrijving ontvangen. Vernieuw de lijst.');
      before=row.id;
      const fields=[row.email,row.first_name,row.language,row.subscribed_at];
      lines.push(fields.slice(0,columns.length).map(cell).join(','));
    }
    if(!more && lines.length===expected+1) return lines.join('\r\n')+'\r\n';
    if(!more || !rows.length || lines.length>expected) break;
  }
  throw Error('De lijst is intussen gewijzigd. Vernieuw de lijst en exporteer opnieuw.');
}
