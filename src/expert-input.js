import {emailAddress} from './cms/email.js';

export const cvLimit=3*1024*1024;
export const expertConsent='expert-pool-v1';

export function expertDetails(data) {
  function name(value) {
    return typeof value==='string' && value.length<=80 && /\p{L}/u.test(value) &&
      !/[\p{Cc}<>\u2028\u2029]/u.test(value) && value.trim();
  }
  const firstName=name(data.firstName),lastName=name(data.lastName);
  const email=emailAddress(data.email);
  const phone=typeof data.phone==='string' && data.phone.trim();
  if(!firstName) return {error:'firstName'};
  if(!lastName) return {error:'lastName'};
  if(!email) return {error:'email'};
  if(!phone || !/^\+?[\d ().-]{7,29}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g,'')))
    return {error:'phone'};
  return {firstName,lastName,email,phone};
}
