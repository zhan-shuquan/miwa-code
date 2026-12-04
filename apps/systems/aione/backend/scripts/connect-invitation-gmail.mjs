// One-time operator setup, never a production endpoint. Gmail send scope only.
import http from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {OAuth2Client} from 'google-auth-library';
const [clientFile,outputFile]=process.argv.slice(2);
if(!clientFile||!outputFile)throw Error('Usage: node scripts/connect-invitation-gmail.mjs PRIVATE_CLIENT_JSON PRIVATE_OUTPUT_JSON');
if(resolve(outputFile).startsWith(resolve('.')+'/')||resolve(outputFile).startsWith(resolve('.')+'\\'))throw Error('Save credentials outside the repository');
const config=JSON.parse(await readFile(clientFile,'utf8')).installed;
if(!config?.client_id||!config?.client_secret)throw Error('Use a dedicated Google Desktop OAuth client JSON');
const redirect='http://127.0.0.1:8941/oauth/callback',state=randomBytes(32).toString('base64url');
const client=new OAuth2Client(config.client_id,config.client_secret,redirect);
const pkce=await client.generateCodeVerifierAsync();
const url=client.generateAuthUrl({scope:['openid','email','https://www.googleapis.com/auth/gmail.send'],access_type:'offline',prompt:'consent',login_hint:'info@miwa-happyhouse.com',state,code_challenge:pkce.codeChallenge,code_challenge_method:'S256'});
let complete=false;
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','text/plain; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 const u=new URL(req.url,redirect);
 if(u.pathname!=='/oauth/callback'){res.writeHead(404);res.end();return;}
 if(complete||u.searchParams.get('state')!==state){res.writeHead(403);res.end('授权状态不匹配，请重新启动配置。');return;}
 complete=true;
 try{
  if(!u.searchParams.get('code'))throw Error('授权未完成');
  const {tokens}=await client.getToken({code:u.searchParams.get('code'),codeVerifier:pkce.codeVerifier});
  const ticket=await client.verifyIdToken({idToken:tokens.id_token,audience:config.client_id}),identity=ticket.getPayload();
  if(identity?.email!=='info@miwa-happyhouse.com'||!identity.email_verified||!tokens.refresh_token||!tokens.scope?.split(' ').includes('https://www.googleapis.com/auth/gmail.send'))throw Error('请使用美和info邮箱并同意发送邮件权限');
  await writeFile(outputFile,JSON.stringify({client_id:config.client_id,client_secret:config.client_secret,refresh_token:tokens.refresh_token}),{encoding:'utf8',mode:0o600,flag:'wx'});
  res.end('美和发信授权已保存。可以关闭本页面，继续部署。');console.log('Gmail send authorization saved to the designated private file.');
 }catch{res.writeHead(400);res.end('授权未保存，请检查账号、授权范围或输出文件是否已存在，然后重新配置。');console.error('Gmail setup did not complete; no credentials printed.');}
 finally{clearTimeout(timer);server.close();}
});
const timer=setTimeout(()=>{console.error('Authorization timed out');server.close();},10*60*1000);
server.listen(8941,'127.0.0.1',()=>console.log(url));
