export function emailAddress(address) {
  const email=typeof address==='string'?address.trim().toLowerCase():'';
  if(email.length>254 || email.split('@')[0].length>64 || /\.\.|\.@/.test(email) ||
    !/^[a-z0-9_][a-z0-9_.+%'-]*@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null;
  return email;
}
