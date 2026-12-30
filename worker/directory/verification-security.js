function parseIPv4(value) {
  if(!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(String(value||"")))return null;
  const parts=String(value).split(".").map(Number);
  if(parts.some(part=>!Number.isInteger(part)||part<0||part>255))return null;
  return parts;
}
function isPublicIPv4(parts) {
  const [a,b,c]=parts;
  if(a===0||a===10||a===127||a>=224)return false;
  if(a===100&&b>=64&&b<=127)return false;
  if(a===169&&b===254)return false;
  if(a===172&&b>=16&&b<=31)return false;
  if(a===192&&b===168)return false;
  if(a===192&&b===0&&c===0)return false;
  if(a===192&&b===0&&c===2)return false;
  if(a===192&&b===88&&c===99)return false;
  if(a===198&&(b===18||b===19))return false;
  if(a===198&&b===51&&c===100)return false;
  if(a===203&&b===0&&c===113)return false;
  return true;
}
function parseIPv6(value) {
  const input=String(value||"").toLowerCase();
  if(!input.includes(":")||input.includes("%")||input.includes("."))return null;
  const pieces=input.split("::");
  if(pieces.length>2)return null;
  const left=pieces[0]?pieces[0].split(":"):[];
  const right=pieces.length===2&&pieces[1]?pieces[1].split(":"):[];
  const missing=8-left.length-right.length;
  if((pieces.length===1&&missing!==0)||(pieces.length===2&&missing<1))return null;
  const groups=[...left,...Array(pieces.length===2?missing:0).fill("0"),...right];
  if(groups.length!==8||groups.some(group=>! /^[0-9a-f]{1,4}$/.test(group)))return null;
  return groups.map(group=>parseInt(group,16));
}
function isPublicIPv6(groups) {
  if(!groups||(groups[0]&0xe000)!==0x2000)return false;
  if(groups[0]===0x2002)return false;
  if(groups[0]===0x2001&&(
    groups[1]===0x0000||groups[1]===0x0db8||
    (groups[1]>=0x0010&&groups[1]<=0x001f)||
    (groups[1]>=0x0020&&groups[1]<=0x002f)
  ))return false;
  return true;
}

export function isPublicIpAddress(value) {
  const ipv4=parseIPv4(value);
  if(ipv4)return isPublicIPv4(ipv4);
  const ipv6=parseIPv6(value);
  return isPublicIPv6(ipv6);
}
