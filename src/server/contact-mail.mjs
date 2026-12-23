import {emailAddress} from '../cms/email.js';

export function mailConfigured(env={}) {
  return env.VERCEL_ENV==='production' && Boolean(emailAddress(env.VP_SMTP_USER) && env.VP_SMTP_PASSWORD?.trim()
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(env.VP_CONTACT_KEY||''));
}

// Plain text keeps the original enquiry readable when quoted in a reply.
function enquiryText(subject,contact) {
  const call=contact.channel==='phone';
  const first=call?contact.phone:contact.email;
  const second=call?contact.email:contact.phone;
  return [
    contact.message || (call?'Terugbelverzoek':'Contactverzoek per e-mail'),
    [contact.name,first+' (voorkeur)',second].join('\n'),
    [subject,'Via '+contact.source+' · '+contact.language.toUpperCase()].join('\n')
  ].join('\n\n');
}

// The mailbox authenticates the sender. Only the private CMS setting may select
// the recipient. The visitor's address belongs in Reply-To, never in From or To.
export async function deliver(env,route,contact,createTransport) {
  const recipient=emailAddress(route?.recipient);
  if(!mailConfigured(env) || !recipient) throw Error('mail.unavailable');
  const user=emailAddress(env.VP_SMTP_USER);
  const subject=route.subject?.replace(/[\p{Cc}\u2028\u2029]+/gu,' ').trim();
  if(!subject || subject.length>240) throw Error('mail.unknown_subject');
  const message={
    from:{name:'Verzuimproof',address:user},to:{address:recipient},
    subject:contact?'Verzuimproof · '+subject:'Verzuimproof · Testmail',
    text:'Deze testmail is verzonden vanuit het dashboard van Verzuimproof. Hier ontvang je de contactaanvragen van de website.'
  };
  if(contact) {
    message.replyTo={address:contact.email};
    message.text=enquiryText(subject,contact);
  }
  const transport=(createTransport || (await import('nodemailer')).createTransport)({
    host:'smtp.strato.de',port:465,secure:true,tls:{minVersion:'TLSv1.2'},
    auth:{user,pass:env.VP_SMTP_PASSWORD},
    connectionTimeout:5000,greetingTimeout:4000,socketTimeout:8000,dnsTimeout:3500,
    disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false
  });
  const result=await transport.sendMail(message);
  if(!result.accepted?.some(address=>address.toLowerCase()===recipient)) throw Error('mail.rejected');
}
