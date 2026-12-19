const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||'change-me-please';
const ROOT=__dirname, PUB=path.join(ROOT,'public'), DATA=path.join(ROOT,'data','orders.json'), ASDATA=path.join(ROOT,'data','after-sales.json');
fs.mkdirSync(path.dirname(DATA),{recursive:true});
if(!fs.existsSync(DATA)) fs.writeFileSync(DATA,'[]');
if(!fs.existsSync(ASDATA)) fs.writeFileSync(ASDATA,'[]');
const readOrders=()=>{try{return JSON.parse(fs.readFileSync(DATA,'utf8'))}catch{return[]}};
const saveOrders=o=>fs.writeFileSync(DATA,JSON.stringify(o,null,2));
const readAfterSales=()=>{try{return JSON.parse(fs.readFileSync(ASDATA,'utf8'))}catch{return[]}};
const saveAfterSales=o=>fs.writeFileSync(ASDATA,JSON.stringify(o,null,2));
const send=(res,code,type,body)=>{res.writeHead(code,{'Content-Type':type+';charset=utf-8','Cache-Control':'no-store'});res.end(body)};
const json=(res,code,obj)=>send(res,code,'application/json',JSON.stringify(obj));
const mime={'.html':'text/html','.jpg':'image/jpeg','.png':'image/png','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
// 服务端定价，前端改不了金额
function priceOf(d){
  if(d.product==='muse成品账号'||d.plan==='muse成品账号') return {product:'muse成品账号',plan:'成品账号 · 自动发货',amount:9};
  if(d.plan==='一次拉满') return {product:'Muse 邀请服务',plan:'一次拉满',amount:15};
  if(d.plan==='3次') return {product:'Muse 邀请服务',plan:'3次',amount:3};
  const n=Math.round(Number(d.custom));
  if(Number.isFinite(n)&&n>=1&&n<=30) return {product:'Muse 邀请服务',plan:'自选 '+n+' 次',amount:n};
  return null;
}
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(url.pathname==='/api/orders'&&req.method==='POST'){
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',()=>{try{
      const d=JSON.parse(b);
      const priced=priceOf(d);
      if(!priced) return json(res,400,{error:'套餐无效'});
      const inviteCode=String(d.inviteCode||'').trim().slice(0,64);
      const contact=String(d.contact||'').trim().slice(0,128);
      if(priced.product==='Muse 邀请服务'&&!inviteCode) return json(res,400,{error:'请填写邀请码'});
      if(!contact) return json(res,400,{error:'请填写联系方式'});
      const clientId=String(d.orderId||'').trim().slice(0,64);
      const orders=readOrders();
      const existing=clientId&&orders.find(o=>o.id===clientId);
      if(existing) return json(res,200,{ok:true,order:existing,duplicated:true});
      const order={
        id:/^[A-Za-z0-9_-]{4,64}$/.test(clientId)?clientId:'LD'+new Date().toISOString().slice(2,10).replace(/-/g,'')+crypto.randomBytes(3).toString('hex').toUpperCase(),
        inviteCode,contact,product:priced.product,plan:priced.plan,amount:priced.amount,
        payMethod:d.payMethod==='alipay'?'支付宝':'微信',time:new Date().toISOString()};
      orders.unshift(order);saveOrders(orders);
      json(res,201,{ok:true,order});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/orders'&&req.method==='GET'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    return json(res,200,{orders:readOrders()});
  }
  if(url.pathname==='/api/after-sales'&&req.method==='POST'){
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',()=>{try{
      const d=JSON.parse(b);
      const orderId=String(d.orderId||'').trim().slice(0,64);
      const contact=String(d.contact||'').trim().slice(0,128);
      const issue=String(d.issue||'').trim().slice(0,1000);
      if(!contact) return json(res,400,{error:'请填写联系方式'});
      if(!issue) return json(res,400,{error:'请填写售后问题'});
      const item={id:'AS'+new Date().toISOString().slice(2,10).replace(/-/g,'')+crypto.randomBytes(3).toString('hex').toUpperCase(),
        orderId,contact,issue,time:new Date().toISOString()};
      const list=readAfterSales();list.unshift(item);saveAfterSales(list);
      json(res,201,{ok:true,item});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/after-sales'&&req.method==='GET'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    return json(res,200,{afterSales:readAfterSales()});
  }
  let file=url.pathname==='/'?'index.html':url.pathname==='/admin'?'admin.html':url.pathname.slice(1);
  const fp=path.join(PUB,path.normalize(file));
  if(!fp.startsWith(PUB)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()) return send(res,404,'text/plain','404');
  send(res,200,mime[path.extname(fp)]||'application/octet-stream',fs.readFileSync(fp));
}).listen(PORT,()=>console.log('Muse invite service on http://localhost:'+PORT+'  admin: /admin'));
