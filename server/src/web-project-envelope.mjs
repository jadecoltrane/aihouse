// Hybrid encryption for the public Git request slot. Only the host bridge holds private key.
import { createPublicKey, createPrivateKey, publicEncrypt, privateDecrypt, randomBytes, createCipheriv, createDecipheriv, constants } from "node:crypto";
import { Buffer } from "node:buffer";
const aad=(id,projectId)=>Buffer.from(id+":"+projectId,"utf8");
export function publicPem(privatePem){
  const key=createPrivateKey(privatePem);
  if(key.asymmetricKeyType!=="rsa"||(key.asymmetricKeyDetails?.modulusLength??0)<2048)throw Error("RSA key >=2048 bits required");
  return createPublicKey(key).export({type:"spki",format:"pem"}).toString();
}
export function sealWebProject({id,projectId,payload},pem){
  const key=randomBytes(32),nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
  cipher.setAAD(aad(id,projectId));
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify(payload),"utf8"),cipher.final()]);
  return {id,projectId,sealed:{key:publicEncrypt({key:pem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:"sha256"},key).toString("base64"),nonce:nonce.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:ciphertext.toString("base64")}};
}
export function openWebProject(request,pem){
  if(!request?.sealed||JSON.stringify(request).length>16000)throw Error("invalid envelope");
  const s=request.sealed;
  const key=privateDecrypt({key:pem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:"sha256"},Buffer.from(s.key,"base64"));
  const cipher=createDecipheriv("aes-256-gcm",key,Buffer.from(s.nonce,"base64"));
  cipher.setAAD(aad(request.id,request.projectId));cipher.setAuthTag(Buffer.from(s.tag,"base64"));
  return JSON.parse(Buffer.concat([cipher.update(Buffer.from(s.ciphertext,"base64")),cipher.final()]).toString("utf8"));
}
