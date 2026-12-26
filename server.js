const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000;
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||'change-me-please';
// 监控端上报密钥：只从环境变量读，未设置则上报接口一律拒绝（防伪造到账）
const PAY_NOTIFY_KEY=process.env.PAY_NOTIFY_KEY||'';
// 人工确认模式（2026-12-21 boss 弃用免签自动检测）：待确认订单不自动过期作废，
// 等 boss 在后台核对到账后点「确认到账」。ORDER_TTL_MS 仅保留给旧监控匹配窗口兼容。
const ORDER_TTL_MS=Number(process.env.ORDER_TTL_MS)||10*60*1000;
// Supabase（可选）：设置 SUPABASE_URL + SUPABASE_KEY 后订单/售后存云端，重启不丢；
// 未设置则回退本地 JSON。表结构见文件末尾注释。
const SUPABASE_URL=(process.env.SUPABASE_URL||'').replace(/\/+$/,'');
const SUPABASE_KEY=process.env.SUPABASE_KEY||'';
const USE_SUPABASE=!!(SUPABASE_URL&&SUPABASE_KEY);
const ROOT=__dirname, PUB=path.join(ROOT,'public'), DATA=path.join(ROOT,'data','orders.json'), ASDATA=path.join(ROOT,'data','after-sales.json'), CARDDATA=path.join(ROOT,'data','cards.json'), DELDATA=path.join(ROOT,'data','deliveries.json'), STOCKDATA=path.join(ROOT,'data','stock.json');
fs.mkdirSync(path.dirname(DATA),{recursive:true});
if(!fs.existsSync(DATA)) fs.writeFileSync(DATA,'[]');
if(!fs.existsSync(ASDATA)) fs.writeFileSync(ASDATA,'[]');
if(!fs.existsSync(CARDDATA)) fs.writeFileSync(CARDDATA,'[]');
if(!fs.existsSync(DELDATA)) fs.writeFileSync(DELDATA,'[]');
if(!fs.existsSync(STOCKDATA)) fs.writeFileSync(STOCKDATA,'{}');
const readOrders=()=>{try{return JSON.parse(fs.readFileSync(DATA,'utf8'))}catch{return[]}};
const saveOrders=o=>fs.writeFileSync(DATA,JSON.stringify(o,null,2));
const readAfterSales=()=>{try{return JSON.parse(fs.readFileSync(ASDATA,'utf8'))}catch{return[]}};
const saveAfterSales=o=>fs.writeFileSync(ASDATA,JSON.stringify(o,null,2));
const readCards=()=>{try{return JSON.parse(fs.readFileSync(CARDDATA,'utf8'))}catch{return[]}};
const saveCards=o=>fs.writeFileSync(CARDDATA,JSON.stringify(o,null,2));
const readDeliveries=()=>{try{return JSON.parse(fs.readFileSync(DELDATA,'utf8'))}catch{return[]}};
const saveDeliveries=o=>fs.writeFileSync(DELDATA,JSON.stringify(o,null,2));
const readManualStock=()=>{try{const v=JSON.parse(fs.readFileSync(STOCKDATA,'utf8'));return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return{}}};
const saveManualStock=o=>fs.writeFileSync(STOCKDATA,JSON.stringify(o,null,2));
const PRODUCT_META=[{"title":"Muse 邀请服务 | 一次拉满 / 3 次 / 自选次数","cat":"muse","tag":"邀请服务","type":"card"},{"title":"Muse 成品账号 | 协商老号 · 300亿额度 · 包售后","cat":"muse","tag":"成品账号","type":"manual"},{"title":"Muse 10亿成品号","cat":"muse","tag":"成品账号","type":"manual"},{"title":"MUSE 10亿 成品号 12.22注册 看清商品详情介意的勿拍不然不退款","cat":"muse","tag":"成品账号","type":"manual"},{"title":"精品1卡1绑五席位team母号｜可拉4个+母号一共五个1xteam | 成品号2fa格式 | 质保一小时首登","cat":"muse","tag":"成品账号","type":"manual"},{"title":"GPT PLUS【官方直充｜月卡｜质保30天订阅】","cat":"chatgpt","tag":"官方直充","type":"manual"},{"title":"超级低价--GPT Plus 一个月成品账号【质保全程订阅和封号】","cat":"chatgpt","tag":"成品账号","type":"manual"},{"title":"GPT GO 官方直充月卡【真实付费开通！保证正规充值】","cat":"chatgpt","tag":"官方直充","type":"manual"},{"title":"CodeX 实卡接码｜20-80天有效｜一码基本能绑3个｜不保证100%成功｜不退款","cat":"codex","tag":"接码","type":"manual"},{"title":"ChatGPT Pro 5X 100美金官方充值","cat":"chatgpt","tag":"官方充值","type":"manual"},{"title":"ChatGPT Pro 20X 200美金官方充值","cat":"chatgpt","tag":"官方充值","type":"manual"},{"title":"ChatGPT Pro 50X 500美金官方充值","cat":"chatgpt","tag":"官方充值","type":"manual"},{"title":"ChatGPT年PLUS会员官方代充值","cat":"chatgpt","tag":"官方充值","type":"manual"},{"title":"GPT专属邮箱普号|非日抛，适合个人长期使用|美国家宽注册|质保首登|带快速取件地址","cat":"chatgpt","tag":"成品账号","type":"manual"},{"title":"ChatGPT的Codex点数充值（下单后卡密自助充值）","cat":"chatgpt codex","tag":"官方充值","type":"manual"},{"title":"全自动谷歌登录扫码反重力/扫码认证（1扫，2扫，3扫都行）","cat":"gemini","tag":"官方充值","type":"manual"},{"title":"Gemini ultra 5x/20x官方代开通","cat":"gemini","tag":"官方充值","type":"manual"},{"title":"Gemini Pro代开通","cat":"gemini","tag":"官方充值","type":"manual"},{"title":"反重力ultra企业team版5x额度（包反重力首登）","cat":"gemini","tag":"成品账号","type":"manual"},{"title":"谷歌过了反重力接码和提出rt的普邮","cat":"gemini google","tag":"成品账号","type":"manual"},{"title":"谷歌长效接码（选对100%来码，无售后）","cat":"gemini google","tag":"接码","type":"manual"},{"title":"Claude pro","cat":"claude","tag":"官方充值","type":"manual"},{"title":"Claude pro 1个月官方直充成品账号（稳定）","cat":"claude","tag":"成品账号","type":"manual"},{"title":"Claude MAX5x/20x IOS渠道官方订阅到你账号","cat":"claude","tag":"官方充值","type":"manual"},{"title":"Gmail无2FA·无需扫码|新号·短期存活","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA+恢复邮箱|2005-2015老号|广告/开发/养号","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|3-7天老号·人工注册·混合IP","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA+恢复邮箱|2020-2025老号·多业务通用","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|新号·真机iPhone注册·干净","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail无2FA·带恢复邮箱|新号·高质量/存活久","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|3天老号·干净号·混合IP","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail无2FA|新号·发信/社媒可用·存活久","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail无2FA|新号·干净·高质量","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|新号·干净号·混合IP","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA·应用专用密码+接口回调|新号·干净号","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|新号·高质量·混合IP","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA|越南10天老号·YouTube/群发","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"Gmail有2FA·备用验证码+应用专用密码|7天老号·混合IP","cat":"google","tag":"谷歌邮箱","type":"manual"},{"title":"超高权重谷歌邮箱","cat":"google","tag":"成品账号","type":"manual"},{"title":"注册满7天iOS/PC全新谷歌随机地区邮箱（c料首选不罚站）","cat":"google","tag":"成品账号","type":"manual"},{"title":"普通谷歌邮箱（登录需要扫码/接码）","cat":"google","tag":"成品账号","type":"manual"},{"title":"GROK专属普号（没有会员的普通号，适合开通grok会员）","cat":"grok","tag":"成品账号","type":"manual"},{"title":"Grok·X推特·Cursor 8美刀三合一订阅Plus月卡","cat":"grok lanv","tag":"三合一月卡","type":"manual"},{"title":"Grok·X·Cursor三合一30美刀Premium月卡","cat":"grok lanv","tag":"三合一月卡","type":"manual"},{"title":"Grok·X·Cursor三合一100美刀Super月卡","cat":"grok lanv","tag":"三合一月卡","type":"manual"},{"title":"Grok·X·Cursor三合一200美刀Ultra月卡","cat":"grok lanv","tag":"三合一月卡","type":"manual"},{"title":"Heygen Pro 1个月会员账号","cat":"heygen","tag":"成品账号","type":"manual"},{"title":"CANVA PRO SLOT年费会员代开通（质保1年）","cat":"canva","tag":"官方充值","type":"manual"},{"title":"Kling可灵AI Standard账号1个月—660–1000积分（质保2天）","cat":"kling","tag":"成品账号","type":"manual"},{"title":"CapCut（国际剪映）个人版pro账号1个月会员","cat":"media","tag":"成品账号","type":"manual"},{"title":"YouTube premium会员-月费cdk","cat":"media","tag":"官方充值","type":"manual"},{"title":"Microsoft Office 365 plus成品账号-12个月","cat":"media","tag":"成品账号","type":"manual"}];
function stockStatus(type,qty){if(type==='card')return qty<=0?'补货中':qty<30?'库存紧张':qty<60?'有货':'库存充足';if(qty==null)return '有货';return qty<=0?'补货中':qty<=5?'库存紧张':qty<20?'有货':'库存充足'}
function stockItems(admin){const avail=readCards().filter(c=>c.status==='可用').length;const man=readManualStock();return PRODUCT_META.map(p=>{const qty=p.type==='card'?avail:(Object.prototype.hasOwnProperty.call(man,p.title)?man[p.title]:20);return{title:p.title,cat:p.cat,tag:p.tag,type:p.type,status:stockStatus(p.type,qty),qty}})}
function pricedStockTitle(priced){if(priced.product==='Muse 邀请服务')return PRODUCT_META[0].title;if(priced.product==='muse成品账号')return PRODUCT_META[1].title;const hit=PRODUCT_META.find(p=>p.title===priced.product);return hit?hit.title:null}
const maskCard=c=>{c=String(c||'');return c.length<=8?c.slice(0,2)+'****':c.slice(0,4)+'****'+c.slice(-4)};
function inviteQuantity(order){const p=String(order.plan||'');if(p.includes('一次拉满'))return 30;const m=p.match(/自选\s*(\d+)\s*次/)||p.match(/^(\d+)次/);return m?Math.min(30,Math.max(1,Number(m[1]))):0}
// 兑换站地址：默认正式站，环境变量仅供本地 mock 测试覆盖
const REDEEM_BASE=(process.env.REDEEM_BASE_URL||'https://muse.shook888.com').replace(/\/+$/,'');
const deliveringOrders=new Set();
async function redeemApi(pathname,body,timeoutMs){
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeoutMs);
  try{
    const r=await fetch(REDEEM_BASE+pathname,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(body),signal:ctrl.signal});
    const data=await r.json().catch(()=>null);
    return {ok:r.ok,status:r.status,data};
  }finally{clearTimeout(timer)}
}
async function autoDeliver(order){
  if(order.product!=='Muse 邀请服务')return null;
  if(deliveringOrders.has(order.id))return readDeliveries().find(x=>x.orderId===order.id)||null;
  deliveringOrders.add(order.id);
  try{
    await pullCardState();
    const qty=inviteQuantity(order);if(!qty)return null;
    const deliveries=readDeliveries();let d=deliveries.find(x=>x.orderId===order.id);
    if(d&&d.status==='已交付')return d;
    if(!d){d={orderId:order.id,inviteCode:order.inviteCode,quantity:qty,cards:[],status:'待处理',note:'',time:new Date().toISOString()};deliveries.unshift(d)}
    // 幂等账本：已受理/待确认的卡和次数持久化，重复确认/重试不重复扣卡
    d.cards=Array.isArray(d.cards)?d.cards:[];
    d.usedCards=Array.isArray(d.usedCards)?d.usedCards:[];
    d.pendingCards=Array.isArray(d.pendingCards)?d.pendingCards:[];
    d.deliveredQty=Number(d.deliveredQty)||0;
    d.pendingQty=Number(d.pendingQty)||0;
    const finish=async()=>{saveDeliveries(deliveries);await pushCardState();return d};
    // 释放未消耗的预占卡并从本单移除，避免被其他订单取走后重试串卡
    const releaseUnused=()=>{
      const keep=new Set([...d.usedCards,...d.pendingCards]);
      const cards=readCards();let changed=false;
      cards.forEach(c=>{if(d.cards.includes(c.code)&&!keep.has(c.code)&&c.status==='已预占'&&c.orderId===order.id){c.status='可用';c.orderId='';changed=true}});
      if(changed)saveCards(cards);
      d.cards=d.cards.filter(code=>keep.has(code));
    };
    if(d.deliveredQty>=qty){d.status='已交付';d.note='兑换成功';return finish()}
    if(d.pendingQty>0){d.status='待确认';d.note='兑换结果待确认 '+d.pendingQty+' 次，请先在兑换站核实，勿重复提交';return finish()}
    const reserveMore=(want)=>{
      if(want<=0)return 0;
      const cards=readCards();
      const take=cards.filter(c=>c.status==='可用'&&!d.cards.includes(c.code)).slice(0,want);
      take.forEach(c=>{c.status='已预占';c.orderId=order.id});
      if(take.length){d.cards.push(...take.map(c=>c.code));saveCards(cards)}
      return take.length;
    };
    let need=qty-d.deliveredQty;
    // 先按还差次数预占卡（每卡至少按1次估），余额为0/不可兑的卡会在循环里被换掉补卡
    reserveMore(need-d.cards.filter(code=>!d.usedCards.includes(code)).length);
    if(!d.cards.some(code=>!d.usedCards.includes(code))){
      d.status='缺卡';d.note='库存不足，还差 '+need+' 次（无可用卡）';releaseUnused();return finish();
    }
    let queryErrors=0,queryErrorNote='',rejectedNote='',tried=new Set();
    try{
      while(need>0){
        const code=d.cards.find(c=>!d.usedCards.includes(c)&&!d.pendingCards.includes(c)&&!tried.has(c));
        if(!code){
          // 已预占的卡都试过仍不够：再补预占新卡，没有新卡才结束
          if(reserveMore(need)>0)continue;
          break;
        }
        tried.add(code);
        // 查余额：兑换站现行接口 /api/card/query，返回 data.card.remaining_quantity / can_redeem
        let remain=0;
        try{
          const lr=await redeemApi('/api/card/query',{card_code:code},30000);
          const card=lr.data&&lr.data.card;
          if(!lr.ok||!card||card.remaining_quantity===undefined){
            queryErrors++;
            if(!queryErrorNote)queryErrorNote='兑换站查余额返回 '+lr.status+((lr.data&&(lr.data.message||lr.data.error))?'：'+String(lr.data.message||lr.data.error).slice(0,60):'（响应缺 card.remaining_quantity）');
            continue;
          }
          remain=Number(card.remaining_quantity)||0;
          if(card.can_redeem===false)remain=0;
        }catch(e){
          queryErrors++;
          if(!queryErrorNote)queryErrorNote='兑换站查余额请求失败：'+(e.name==='AbortError'?'超时':e.message);
          continue;
        }
        if(remain<=0)continue;
        const q=Math.min(need,remain);
        let r;
        try{
          r=await redeemApi('/api/redeem',{card_code:code,invite_code:order.inviteCode,quantity:q},90000);
        }catch(e){
          // 兑换请求超时/断网：结果不明，按待确认处理，不重复扣卡
          d.pendingCards.push(code);d.pendingQty+=q;
          d.status='待确认';d.note='兑换请求'+(e.name==='AbortError'?'超时':'失败')+'，结果待确认 '+q+' 次，请先在兑换站核实，勿重复提交';
          releaseUnused();return finish();
        }
        const rd=r.data||{};
        if(!r.ok){
          d.status='兑换失败';d.note=String(rd.message||rd.error||('兑换站返回 '+r.status)).slice(0,120);
          releaseUnused();return finish();
        }
        const state=rd.order&&rd.order.state;
        if(state==='accepted'){
          need-=q;d.deliveredQty+=q;d.usedCards.push(code);
          // 卡还有剩余次数则放回可用库存，只用完的才标已使用
          const cards=readCards();cards.forEach(c=>{if(c.code===code){if(remain>q){c.status='可用';c.orderId=''}else c.status='已使用'}});saveCards(cards);
          saveDeliveries(deliveries);
        }else if(state==='unknown'||state==='submitting'){
          d.pendingCards.push(code);d.pendingQty+=q;
          d.status='待确认';d.note='兑换结果待确认 '+q+' 次（'+state+'），请先在兑换站核实，勿重复提交';
          releaseUnused();return finish();
        }else if(state==='rejected'){
          // 未受理、未消耗：记原因，换下一张卡继续凑次数
          rejectedNote=String((rd.order&&(rd.order.message||rd.order.error_code))||rd.message||rd.error||'兑换未被受理').slice(0,80);
          continue;
        }else{
          // 响应缺 order.state：无法确认是否受理，按待确认处理，不重复扣卡
          d.pendingCards.push(code);d.pendingQty+=q;
          d.status='待确认';d.note='兑换响应缺 order.state，结果待确认 '+q+' 次，请先在兑换站核实，勿重复提交';
          releaseUnused();return finish();
        }
      }
    }catch(e){
      d.status='兑换失败';d.note=String(e.message||e).slice(0,120);releaseUnused();return finish();
    }
    releaseUnused();
    if(need<=0){d.status='已交付';d.note='兑换成功'}
    else if(queryErrors>0){d.status='兑换失败';d.note=queryErrorNote+'（'+queryErrors+' 张查不到），还差 '+need+' 次，未误判为余额不足'}
    else if(rejectedNote&&d.deliveredQty===0){d.status='兑换失败';d.note='兑换未被受理：'+rejectedNote}
    else{d.status='兑换失败';d.note='卡密余额不足，还差 '+need+' 次'+(rejectedNote?'（另有兑换未被受理：'+rejectedNote+'）':'')}
    return finish();
  }finally{deliveringOrders.delete(order.id)}
}
const send=(res,code,type,body)=>{res.writeHead(code,{'Content-Type':type+';charset=utf-8','Cache-Control':'no-store'});res.end(body)};
const json=(res,code,obj)=>send(res,code,'application/json',JSON.stringify(obj));
const mime={'.html':'text/html','.jpg':'image/jpeg','.png':'image/png','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};

// ---- Supabase REST ----
async function supa(table,query,opts={}){
  const r=await fetch(SUPABASE_URL+'/rest/v1/'+table+(query?'?'+query:''),{
    method:opts.method||'GET',
    headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+SUPABASE_KEY,'Content-Type':'application/json',Prefer:'return=representation'},
    body:opts.body?JSON.stringify(opts.body):undefined});
  const text=await r.text();
  if(!r.ok) throw new Error('Supabase '+r.status+': '+text.slice(0,200));
  return text?JSON.parse(text):[];
}
const orderToRow=o=>({id:o.id,invite_code:o.inviteCode,contact:o.contact,product:o.product,plan:o.plan,amount:o.amount,pay_method:o.payMethod,status:o.status||'pending',paid_amount:o.paidAmount,paid_at:o.paidAt||null});
const orderToBaseRow=o=>({id:o.id,invite_code:o.inviteCode,contact:o.contact,product:o.product,plan:o.plan,amount:o.amount,pay_method:o.payMethod});
const rowToOrder=r=>({id:r.id,inviteCode:r.invite_code||'',contact:r.contact||'',product:r.product||'',plan:r.plan||'',amount:Number(r.amount)||0,payMethod:r.pay_method||'',status:r.status||'pending',paidAmount:r.paid_amount!=null?Number(r.paid_amount):null,paidAt:r.paid_at||null,time:r.time||r.created_at});
// 本地镜像：Supabase 缺 status/paid_amount/paid_at 列时，支付字段存本地 JSON 兜底
function mirrorOrder(order){const list=readOrders();const i=list.findIndex(o=>o.id===order.id);if(i>=0)list[i]={...list[i],...order};else list.unshift(order);saveOrders(list)}
function mergeMirror(order){if(!order)return order;const m=readOrders().find(o=>o.id===order.id);if(m&&(order.paidAmount==null||m.status==='paid'))return{...order,status:m.status||order.status,paidAmount:m.paidAmount!=null?m.paidAmount:order.paidAmount,paidAt:m.paidAt||order.paidAt};return order}
// after_sales.id 是 bigint 自增、时间列 created_at 由数据库生成，都不要传
const afterToRow=a=>{const r={order_id:a.orderId,contact:a.contact,issue:a.issue};if(a.reply)r.reply=a.reply;return r};
const rowToAfter=r=>({id:r.id,orderId:r.order_id||'',contact:r.contact||'',issue:r.issue||'',reply:r.reply||'',time:r.time||r.created_at});
// 卡密库存云端持久化：状态存 after_sales 特殊行，重启自动恢复
async function pullCardState(){
  if(!USE_SUPABASE)return;
  try{
    const rows=await supa('after_sales','select=*&order_id=eq.__cards_state__&order=created_at.desc&limit=1');
    if(rows.length&&rows[0].issue){
      const st=JSON.parse(rows[0].issue);
      if(Array.isArray(st.cards))saveCards(st.cards);
      if(Array.isArray(st.deliveries))saveDeliveries(st.deliveries);
      if(st.manualStock&&typeof st.manualStock==='object')saveManualStock(st.manualStock);
    }
  }catch(e){console.error('拉取卡密状态失败',e.message)}
}
async function pushCardState(){
  if(!USE_SUPABASE)return;
  try{
    const body={order_id:'__cards_state__',contact:'__system__',issue:JSON.stringify({cards:readCards(),deliveries:readDeliveries(),manualStock:readManualStock()})};
    const rows=await supa('after_sales','select=id&order_id=eq.__cards_state__&limit=1');
    if(rows.length)await supa('after_sales','id=eq.'+rows[0].id,{method:'PATCH',body});
    else await supa('after_sales','',{method:'POST',body});
  }catch(e){console.error('保存卡密状态失败',e.message)}
}

// ---- 存储层：Supabase 优先，失败/未配置回退本地 JSON ----
// 人工确认：pending 订单不自动过期作废（旧 expired 单也可由后台手动确认到账）
async function expireStale(orders){return orders}
async function listOrders(){
  const local=readOrders().filter(o=>!String(o.id).startsWith('__views_'));
  if(USE_SUPABASE){try{
    const cloud=(await supa('orders','select=*&order=created_at.desc&limit=500')).map(r=>mergeMirror(rowToOrder(r)));
    const ids=new Set(cloud.map(o=>o.id));
    const localOnly=local.filter(o=>!ids.has(o.id));
    for(const o of localOnly){
      let ok=false;
      try{await supa('orders','',{method:'POST',body:orderToRow(o)});ok=true}catch(e){console.error('补写云端失败 '+o.id,e.message)}
      if(!ok)try{await supa('orders','',{method:'POST',body:orderToBaseRow(o)});ok=true}catch(e){console.error('补写云端失败 '+o.id,e.message)}
      o.cloudSync=ok?'已补写云端':'云端写入失败-仅本地';
    }
    return expireStale([...localOnly,...cloud]);
  }catch(e){console.error(e.message)}}
  return expireStale(local);
}
async function findOrder(id){
  if(USE_SUPABASE){try{const rows=await supa('orders','select=*&id=eq.'+encodeURIComponent(id)+'&limit=1');if(rows.length)return (await expireStale([mergeMirror(rowToOrder(rows[0]))]))[0]}catch(e){console.error(e.message)}}
  const local=readOrders().find(o=>o.id===id)||null;
  return local?(await expireStale([local]))[0]:null;
}
async function insertOrder(order){
  if(!USE_SUPABASE){mirrorOrder(order);return true}
  try{await supa('orders','',{method:'POST',body:orderToRow(order)});order.cloudSync='已写云端';mirrorOrder(order);return true}catch(e){console.error('写云端失败 '+order.id,e.message)}
  try{await supa('orders','',{method:'POST',body:orderToBaseRow(order)});order.cloudSync='已写云端';mirrorOrder(order);return true}catch(e){console.error('写云端失败 '+order.id,e.message)}
  order.cloudSync='云端写入失败';
  return false;
}
async function updateOrderPaid(order){
  mirrorOrder(order);
  if(!USE_SUPABASE)return true;
  try{
    const rows=await supa('orders','id=eq.'+encodeURIComponent(order.id),{method:'PATCH',body:{status:'paid',paid_amount:order.paidAmount,paid_at:order.paidAt}});
    if(rows.length){order.cloudSync='已写云端';mirrorOrder(order);return true}
  }catch(e){console.error(e.message)}
  try{await supa('orders','',{method:'POST',body:orderToRow(order)});order.cloudSync='已补写云端';mirrorOrder(order);return true}catch(e){console.error('补写云端失败 '+order.id,e.message)}
  try{await supa('orders','',{method:'POST',body:orderToBaseRow(order)});order.cloudSync='已补写云端';mirrorOrder(order);return true}catch(e){console.error('补写云端失败 '+order.id,e.message)}
  order.cloudSync='云端写入失败-仅本地';mirrorOrder(order);
  return false;
}
// 后台删单：Supabase + 本地镜像一起删（只删一边会从另一边"复活"）
async function deleteOrder(id){
  let deleted=0;
  if(USE_SUPABASE){
    const rows=await supa('orders','id=eq.'+encodeURIComponent(id),{method:'DELETE'});
    deleted=rows.length;
  }
  const list=readOrders(),keep=list.filter(o=>o.id!==id);
  if(keep.length!==list.length){saveOrders(keep);deleted=Math.max(deleted,list.length-keep.length)}
  return deleted;
}
async function lookupOrders(orderId,contact){
  if(USE_SUPABASE){try{
    const q=orderId?'id=eq.'+encodeURIComponent(orderId):'contact=eq.'+encodeURIComponent(contact);
    return expireStale((await supa('orders','select=*&'+q+'&order=created_at.desc&limit=20')).map(r=>mergeMirror(rowToOrder(r))));
  }catch(e){console.error(e.message)}}
  return expireStale(readOrders().filter(o=>orderId?o.id===orderId:o.contact===contact).slice(0,20));
}
async function listAfterSales(){
  if(USE_SUPABASE){try{return (await supa('after_sales','select=*&order=created_at.asc&limit=500')).filter(r=>r.order_id!=='__cards_state__').map(rowToAfter)}catch(e){console.error(e.message)}}
  return readAfterSales();
}
async function insertAfterSales(item){
  if(USE_SUPABASE){try{const rows=await supa('after_sales','',{method:'POST',body:afterToRow(item)});if(rows.length)return rowToAfter(rows[0])}catch(e){console.error(e.message)}}
  const list=readAfterSales();list.unshift(item);saveAfterSales(list);return item;
}
// 多轮回复：目标行还没回复就填 reply；已回复则追加一行纯回复，历史不覆盖
async function replyAfterSales(id,reply){
  if(USE_SUPABASE){try{
    const found=await supa('after_sales','select=*&id=eq.'+encodeURIComponent(id)+'&limit=1');
    if(!found.length)return null;
    if(!found[0].reply){
      const rows=await supa('after_sales','id=eq.'+encodeURIComponent(id),{method:'PATCH',body:{reply}});
      if(rows.length)return rowToAfter(rows[0]);
    }else{
      const rows=await supa('after_sales','',{method:'POST',body:{order_id:found[0].order_id,contact:found[0].contact,issue:'',reply}});
      if(rows.length)return rowToAfter(rows[0]);
    }
    return null;
  }catch(e){console.error(e.message)}}
  const list=readAfterSales(),item=list.find(x=>String(x.id)===String(id));
  if(!item)return null;
  if(!item.reply){item.reply=reply;saveAfterSales(list);return item}
  const extra={id:'AS'+Date.now().toString(36).toUpperCase(),orderId:item.orderId,contact:item.contact,issue:'',reply,time:new Date().toISOString()};
  list.unshift(extra);saveAfterSales(list);return extra;
}
async function deleteAfterSales(ids,orderId,contact){
  if(USE_SUPABASE){try{
    let q;
    if(ids.length) q='id=in.('+ids.map(encodeURIComponent).join(',')+')';
    else if(orderId&&contact) q='or=(order_id.eq.'+encodeURIComponent(orderId)+',contact.eq.'+encodeURIComponent(contact)+')';
    else q=orderId?'order_id=eq.'+encodeURIComponent(orderId):'contact=eq.'+encodeURIComponent(contact);
    const rows=await supa('after_sales',q,{method:'DELETE'});
    return rows.length;
  }catch(e){console.error(e.message)}}
  const list=readAfterSales();
  const keep=list.filter(x=>!(ids.length?ids.includes(String(x.id)):((orderId&&x.orderId===orderId)||(contact&&x.contact===contact))));
  saveAfterSales(keep);return list.length-keep.length;
}
async function lookupAfterSales(orderId,contact){
  if(USE_SUPABASE){try{
    const q=orderId?'order_id=eq.'+encodeURIComponent(orderId):'contact=eq.'+encodeURIComponent(contact);
    return (await supa('after_sales','select=*&'+q+'&order=created_at.asc&limit=200')).map(rowToAfter);
  }catch(e){console.error(e.message)}}
  return readAfterSales().filter(x=>orderId?x.orderId===orderId:x.contact===contact).sort((a,b)=>new Date(a.time)-new Date(b.time)).slice(-200);
}

// ---- 支付确认（免签监听）----
const cents=n=>Math.round(Number(n)*100);
function safeEqual(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&x.length>0&&crypto.timingSafeEqual(x,y)}
// 唯一实付金额：原价 + 0.01~0.09 随机分，同渠道待支付订单不撞；9 个分位占满才扩到 0.10+
async function uniquePaidAmount(amount,payMethod){
  const orders=await listOrders();
  const used=new Set(orders.filter(o=>o.status==='pending'&&o.payMethod===payMethod&&o.paidAmount!=null).map(o=>cents(o.paidAmount)));
  const start=1+Math.floor(Math.random()*9);
  for(let i=0;i<99;i++){const c=((start+i-1)%99)+1;const v=cents(amount)+c;if(!used.has(v))return v/100}
  return (cents(amount)+100)/100;
}
// 按渠道+实付金额+时间窗口匹配待支付订单
async function matchPayment(channel,amount,when){
  const payMethod=channel==='wechat'?'微信':channel==='alipay'?'支付宝':null;
  if(!payMethod||!Number.isFinite(Number(amount)))return null;
  const t=when?new Date(when).getTime():Date.now();
  const orders=await listOrders();
  const cand=orders.filter(o=>o.payMethod===payMethod&&o.paidAmount!=null&&cents(o.paidAmount)===cents(amount))
    .filter(o=>{const ot=new Date(o.time).getTime();return t>=ot-2*60000&&t<=ot+ORDER_TTL_MS})
    .sort((a,b)=>new Date(a.time)-new Date(b.time));
  const pending=cand.find(o=>o.status==='pending'||o.status==='expired');
  if(pending){pending.status='paid';pending.paidAt=new Date(t).toISOString();await updateOrderPaid(pending);return{order:pending,duplicated:false}}
  if(cand.length)return{order:cand[0],duplicated:true};
  return null;
}
// 服务端定价，前端改不了金额
const GPT_PLANS={'渠道1:质保开通卡密':124.99,'渠道1:质保全程卡密':129.99,'渠道3:质保开通卡密':146.99,'渠道3:质保全程卡密':150.99};
const GPT_ACCT_PLANS={'plus（质保全程）':115,'plus（质保首登）':107};
const GPT_GO_PLANS={'卡充【不可覆盖】':59.90,'iOS充【可覆盖】':69.90};
const CATALOG_PLANS={"Muse 10亿成品号": {"10亿成品号": 10}, "精品1卡1绑五席位team母号｜可拉4个+母号一共五个1xteam | 成品号2fa格式 | 质保一小时首登": {"五席位team母号": 80}, "MUSE 10亿 成品号 12.22注册 看清商品详情介意的勿拍不然不退款": {"10亿成品号": 8}, "ChatGPT Pro 5X 100美金官方充值": {"智利渠道": 679, "菲律宾渠道": 709, "iOS渠道": 684}, "ChatGPT Pro 20X 200美金官方充值": {"智利渠道": 1209, "菲律宾渠道": 1259, "iOS渠道": 1214}, "ChatGPT Pro 50X 500美金官方充值": {"智利渠道": 3179, "菲律宾渠道": 3309, "iOS渠道": 3184}, "ChatGPT年PLUS会员官方代充值": {"年PLUS代充值": 1398}, "GPT专属邮箱普号|非日抛，适合个人长期使用|美国家宽注册|质保首登|带快速取件地址": {"专属邮箱普号": 23.9}, "ChatGPT的Codex点数充值（下单后卡密自助充值）": {"Codex点数卡密": 99}, "全自动谷歌登录扫码反重力/扫码认证（1扫，2扫，3扫都行）": {"普通扫码": 40, "包过二扫": 45}, "Gemini ultra 5x/20x官方代开通": {"5x代开通": 709, "20x代开通": 1409}, "Gemini Pro代开通": {"仅质保开通": 129, "质保全程订阅": 149}, "反重力ultra企业team版5x额度（包反重力首登）": {"企业team版5x": 131}, "谷歌过了反重力接码和提出rt的普邮": {"已过反重力普邮": 114}, "谷歌长效接码（选对100%来码，无售后）": {"长效接码": 22}, "Claude pro": {"Claude pro月卡": 155}, "Claude pro 1个月官方直充成品账号（稳定）": {"成品账号1个月": 269}, "Claude MAX5x/20x IOS渠道官方订阅到你账号": {"MAX 5x": 879, "MAX 20x": 1709}, "Gmail无2FA·无需扫码|新号·短期存活": {"邮箱账号": 11.99}, "Gmail有2FA+恢复邮箱|2005-2015老号|广告/开发/养号": {"邮箱账号": 59}, "Gmail有2FA|3-7天老号·人工注册·混合IP": {"邮箱账号": 26.66}, "Gmail有2FA+恢复邮箱|2020-2025老号·多业务通用": {"邮箱账号": 34.63}, "Gmail有2FA|新号·真机iPhone注册·干净": {"邮箱账号": 22.57}, "Gmail无2FA·带恢复邮箱|新号·高质量/存活久": {"邮箱账号": 20.23}, "Gmail有2FA|3天老号·干净号·混合IP": {"邮箱账号": 25.65}, "Gmail无2FA|新号·发信/社媒可用·存活久": {"邮箱账号": 24.04}, "Gmail无2FA|新号·干净·高质量": {"邮箱账号": 22.43}, "Gmail有2FA|新号·干净号·混合IP": {"邮箱账号": 22.57}, "Gmail有2FA·应用专用密码+接口回调|新号·干净号": {"邮箱账号": 39}, "Gmail有2FA|新号·高质量·混合IP": {"邮箱账号": 26.05}, "Gmail有2FA|越南10天老号·YouTube/群发": {"邮箱账号": 24.71}, "Gmail有2FA·备用验证码+应用专用密码|7天老号·混合IP": {"邮箱账号": 33.8}, "超高权重谷歌邮箱": {"超高权重邮箱": 39}, "注册满7天iOS/PC全新谷歌随机地区邮箱（c料首选不罚站）": {"满7天随机地区邮箱": 29}, "普通谷歌邮箱（登录需要扫码/接码）": {"普通谷歌邮箱": 14}, "GROK专属普号（没有会员的普通号，适合开通grok会员）": {"GROK专属普号": 19.9}, "Grok·X推特·Cursor 8美刀三合一订阅Plus月卡": {"Plus月卡": 69}, "Grok·X·Cursor三合一30美刀Premium月卡": {"Premium月卡": 209}, "Grok·X·Cursor三合一100美刀Super月卡": {"Super月卡": 609}, "Grok·X·Cursor三合一200美刀Ultra月卡": {"Ultra月卡": 1209}, "Heygen Pro 1个月会员账号": {"Pro 1个月": 109}, "CANVA PRO SLOT年费会员代开通（质保1年）": {"年费代开通": 79}, "Kling可灵AI Standard账号1个月—660–1000积分（质保2天）": {"Standard 1个月": 59}, "CapCut（国际剪映）个人版pro账号1个月会员": {"个人版pro 1个月": 39}, "YouTube premium会员-月费cdk": {"月费CDK": 49}, "Microsoft Office 365 plus成品账号-12个月": {"12个月成品账号": 35}};
function priceOf(d){
const catPlans=CATALOG_PLANS[String(d.product||'')];
if(catPlans){const plan=Object.prototype.hasOwnProperty.call(catPlans,d.plan)?d.plan:Object.keys(catPlans)[0];return {product:String(d.product),plan,amount:catPlans[plan]};}
if(String(d.product||'').includes('CodeX 实卡接码')){
const qty=Math.max(1,Math.min(500,Math.round(Number(d.custom))||1));
const unit=qty>=500?23.30:qty>=100?23.80:qty>=50?24.30:25.80;
return {product:'CodeX 实卡接码｜20-80天有效｜一码基本能绑3个｜不保证100%成功｜不退款',plan:'实卡接码 x'+qty,amount:Math.round(qty*unit*100)/100};
}
if(String(d.product||'').includes('GPT Plus 一个月成品账号')||Object.prototype.hasOwnProperty.call(GPT_ACCT_PLANS,d.plan)){
const plan=Object.prototype.hasOwnProperty.call(GPT_ACCT_PLANS,d.plan)?d.plan:'plus（质保全程）';
return {product:'超级低价--GPT Plus 一个月成品账号【质保全程订阅和封号】',plan,amount:GPT_ACCT_PLANS[plan]};
}
if(String(d.product||'').includes('GPT GO')||Object.prototype.hasOwnProperty.call(GPT_GO_PLANS,d.plan)){
const plan=Object.prototype.hasOwnProperty.call(GPT_GO_PLANS,d.plan)?d.plan:'卡充【不可覆盖】';
return {product:'GPT GO 官方直充月卡【真实付费开通！保证正规充值】',plan,amount:GPT_GO_PLANS[plan]};
}
if(String(d.product||'').includes('GPT PLUS')||Object.prototype.hasOwnProperty.call(GPT_PLANS,d.plan)){
const plan=Object.prototype.hasOwnProperty.call(GPT_PLANS,d.plan)?d.plan:'渠道1:质保开通卡密';
return {product:'GPT PLUS【官方直充｜月卡｜质保30天订阅】',plan,amount:GPT_PLANS[plan]};
}
  if(String(d.product||'').includes('muse成品账号')||String(d.product||'').includes('Muse 成品账号 | 协商老号')||d.plan==='协商老号 · 300亿额度 · 包售后') return {product:'muse成品账号',plan:'协商老号 · 300亿额度 · 包售后',amount:40};
  if(d.plan==='一次拉满') return {product:'Muse 邀请服务',plan:'一次拉满',amount:15};
  if(d.plan==='3次') return {product:'Muse 邀请服务',plan:'3次',amount:3};
  const n=Math.round(Number(d.custom));
  if(Number.isFinite(n)&&n>=1&&n<=30) return {product:'Muse 邀请服务',plan:'自选 '+n+' 次',amount:n};
  return null;
}

// 人机验证令牌：打开网页滑块通过后前端带令牌下单，12 小时内有效（HMAC 签名，防伪造）
const CAPTCHA_TTL_MS=12*60*60*1000;
function captchaToken(){const exp=Date.now()+CAPTCHA_TTL_MS;const sig=crypto.createHmac('sha256',ADMIN_PASSWORD).update(String(exp)).digest('hex');return exp+'.'+sig}
function captchaOk(tok){const p=String(tok||'').split('.');if(p.length!==2)return false;const exp=Number(p[0]);if(!Number.isFinite(exp)||exp<Date.now())return false;const sig=crypto.createHmac('sha256',ADMIN_PASSWORD).update(p[0]).digest('hex');return safeEqual(p[1],sig)}

const GOOGLE_CLIENT_ID='910915681869-qulfm89b9dkbgurcevjl8sjskbkabcrm.apps.googleusercontent.com';
async function verifyGoogle(cred){try{if(!cred)return null;const r=await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(cred));if(!r.ok)return null;const j=await r.json();if(j.aud!==GOOGLE_CLIENT_ID||!j.email)return null;return {email:j.email,name:j.name||'',sub:j.sub}}catch(e){return null}}
function couponRate(code){try{const m=JSON.parse(process.env.COUPON_CODES||'{}');const r=Number(m[String(code||'').trim().toUpperCase()]);return r>0&&r<1?r:null}catch(e){return null}}
const VISITS={total:0,days:{}};
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');
  if(url.pathname==='/api/coupon'&&req.method==='GET'){const r=couponRate(url.searchParams.get('code'));return json(res,200,{ok:!!r,rate:r})}
  if(url.pathname==='/api/visit'&&req.method==='POST'){const d=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);VISITS.total++;VISITS.days[d]=(VISITS.days[d]||0)+1;return json(res,200,{ok:true})}
  if(url.pathname==='/api/visits'&&req.method==='GET'){const d=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);return json(res,200,{ok:true,today:VISITS.days[d]||0,total:VISITS.total,days:VISITS.days})}
  if(url.pathname==='/api/time'&&req.method==='GET'){return json(res,200,{ok:true,now:Date.now()})}
  if(url.pathname==='/api/captcha'&&req.method==='GET'){return json(res,200,{ok:true,token:captchaToken()})}
  if(url.pathname==='/api/orders'&&req.method==='POST'){
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b);
      const priced=priceOf(d);
      if(!priced) return json(res,400,{error:'套餐无效'});
      const inviteCode=String(d.inviteCode||'').trim().slice(0,64);
      const contact=String(d.contact||'').trim().slice(0,128);
      if(priced.product==='Muse 邀请服务'&&!inviteCode) return json(res,400,{error:'请填写邀请码'});
      if(!contact) return json(res,400,{error:'请填写联系方式'});
      const clientId=String(d.orderId||'').trim().slice(0,64);
      const existing=clientId&&await findOrder(clientId);
      if(existing) return json(res,200,{ok:true,order:existing,duplicated:true});
      if(!captchaOk(d.captchaToken)) return json(res,403,{error:'请先完成人机验证'});
      await pullCardState();const stTitle=pricedStockTitle(priced);const stItem=stTitle?stockItems(true).find(x=>x.title===stTitle):null;if(stItem&&stItem.qty===0)return json(res,409,{error:'该商品补货中，可点站内聊天预留'});
      const payMethod=d.payMethod==='alipay'?'支付宝':'微信';
      const gUser=await verifyGoogle(d.googleCredential);
      let rate=1,tier='';if(gUser){let prior=[];if(USE_SUPABASE){try{prior=await supa('orders','select=*&contact=ilike.'+encodeURIComponent('*登录:'+gUser.email+'*')+'&limit=200')}catch(e){}}const paidCount=Math.max(prior.filter(o=>o.status==='paid').length,readOrders().filter(o=>String(o.contact).includes('登录:'+gUser.email)&&o.status==='paid').length);if(paidCount>=100){rate=0.91;tier='同行会员九一折'}else if(paidCount>=50){rate=0.93;tier='挚友会员九三折'}else if(paidCount>=10){rate=0.95;tier='知遇会员九五折'}else if(paidCount>=1){rate=0.98;tier='初遇会员九八折'}else{rate=0.99;tier='新用户九九折'}}
      const cr=couponRate(d.couponCode);if(cr){rate=rate*cr;tier=(tier?tier+' + ':'')+'礼遇码'+Math.round(cr*100)+'折'}
      const finalAmount=Math.round(priced.amount*rate*100)/100;
      const finalContact=gUser?(contact+' | 登录:'+gUser.email):contact;
      const order={
        id:/^[A-Za-z0-9_-]{4,64}$/.test(clientId)?clientId:'LD'+new Date().toISOString().slice(2,10).replace(/-/g,'')+crypto.randomBytes(3).toString('hex').toUpperCase(),
        inviteCode,contact:finalContact,product:priced.product,plan:priced.plan+(tier?'（'+tier+'）':''),amount:finalAmount,
        status:'pending',paidAmount:finalAmount,paidAt:null,
        payMethod,time:new Date().toISOString()};
      const saved=await insertOrder(order);
      if(!saved) return json(res,503,{error:'订单保存失败，请稍后重试，先不要付款'});
      json(res,201,{ok:true,order});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/orders'&&req.method==='GET'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    listOrders().then(orders=>json(res,200,{orders:orders.filter(o=>!String(o.id).startsWith('__views_'))}));
    return;
  }
  // 后台删单：DELETE /api/orders?id=订单号（需后台密码，测试单/误单清理用）
  if(url.pathname==='/api/orders'&&req.method==='DELETE'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    const id=String(url.searchParams.get('id')||'').trim().slice(0,64);
    if(!id) return json(res,400,{error:'缺少订单号'});
    deleteOrder(id).then(n=>json(res,200,{ok:true,deleted:n})).catch(e=>{console.error(e.message);json(res,500,{error:'删除失败'})});
    return;
  }
  // 后台人工确认到账：boss 核对微信/支付宝到账后点「确认到账」，订单置 paid
  if(url.pathname==='/api/orders/confirm'&&req.method==='POST'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b||'{}');
      const orderId=String(d.orderId||'').trim().slice(0,64);
      if(!orderId) return json(res,400,{error:'缺少订单号'});
      const order=await findOrder(orderId);
      if(!order) return json(res,404,{error:'订单不存在'});
      if(order.status==='paid'){const delivery=await autoDeliver(order);return json(res,200,{ok:true,order,duplicated:true,delivery:delivery?{status:delivery.status,quantity:delivery.quantity,note:delivery.note}:null})}
      order.status='paid';order.paidAmount=order.amount;order.paidAt=new Date().toISOString();
      await updateOrderPaid(order);
      const delivery=await autoDeliver(order);
      json(res,200,{ok:true,order,delivery:delivery?{status:delivery.status,quantity:delivery.quantity,note:delivery.note}:null});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/stock'&&req.method==='GET'){await pullCardState();const items=stockItems(false);return json(res,200,{ok:true,available:items[0].qty,inviteStatus:items[0].status,items});}
  if(url.pathname==='/api/admin/stock'&&req.method==='GET'){if(req.headers['x-admin-password']!==ADMIN_PASSWORD)return json(res,401,{error:'密码错误'});await pullCardState();return json(res,200,{ok:true,items:stockItems(true)});}
  if(url.pathname==='/api/admin/stock'&&req.method==='POST'){if(req.headers['x-admin-password']!==ADMIN_PASSWORD)return json(res,401,{error:'密码错误'});let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});req.on('end',async()=>{try{const d=JSON.parse(b||'{}');const p=PRODUCT_META.find(x=>x.title===String(d.title||''));if(!p)return json(res,400,{error:'商品不存在'});if(p.type==='card')return json(res,400,{error:'邀请库存由卡密导入决定'});await pullCardState();const man=readManualStock();if(d.qty===null||d.qty==='')delete man[p.title];else{const q=Math.round(Number(d.qty));if(!Number.isFinite(q)||q<0||q>99999)return json(res,400,{error:'库存数量无效'});man[p.title]=q}saveManualStock(man);await pushCardState();json(res,200,{ok:true,items:stockItems(true)})}catch(e){json(res,400,{error:'数据格式错误'})}});return;}
  if(url.pathname==='/api/cards'&&req.method==='GET'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    await pullCardState();
    const cards=readCards();
    return json(res,200,{ok:true,total:cards.length,available:cards.filter(c=>c.status==='可用').length,reserved:cards.filter(c=>c.status==='已预占').length,used:cards.filter(c=>c.status==='已使用').length,deliveries:readDeliveries().slice(0,50).map(d=>({orderId:d.orderId,inviteCode:d.inviteCode,quantity:d.quantity,status:d.status,note:d.note,time:d.time,cards:d.cards.map(maskCard)}))});
  }
  if(url.pathname==='/api/cards/import'&&req.method==='POST'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    let b='';req.on('data',c=>{b+=c;if(b.length>2e5)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b||'{}');
      const codes=String(d.codes||'').split(/[\s,，;；]+/).map(x=>x.trim()).filter(Boolean).slice(0,1000);
      await pullCardState();
      const cards=readCards();const exist=new Set(cards.map(c=>c.code));let added=0;
      codes.forEach(code=>{if(!exist.has(code)){cards.push({code,status:'可用',orderId:'',time:new Date().toISOString()});exist.add(code);added++}});
      saveCards(cards);await pushCardState();
      // 补货后重试缺卡订单
      const orders=await listOrders();
      for(const o of orders.filter(x=>x.status==='paid'&&x.product==='Muse 邀请服务'))await autoDeliver(o);
      json(res,200,{ok:true,added,available:readCards().filter(c=>c.status==='可用').length});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/cards/clear'&&req.method==='POST'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b||'{}');
      if(d.confirm!=='CLEAR_ALL_CARDS') return json(res,400,{error:'缺少确认'});
      await pullCardState();
      const before=readCards().length;
      saveCards([]);await pushCardState();
      json(res,200,{ok:true,cleared:before,total:0,available:0,reserved:0,used:0});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  if(url.pathname==='/api/my-orders'&&req.method==='GET'){
    verifyGoogle(url.searchParams.get('credential')).then(async g=>{
      if(!g)return json(res,401,{error:'请先登录'});
      let orders=[];
      if(USE_SUPABASE){try{orders=(await supa('orders','select=*&contact=ilike.'+encodeURIComponent('*登录:'+g.email+'*')+'&order=created_at.desc&limit=50')).map(r=>mergeMirror(rowToOrder(r)))}catch(e){console.error(e.message)}}
      if(!orders.length)orders=readOrders().filter(o=>String(o.contact).includes('登录:'+g.email));
      json(res,200,{ok:true,email:g.email,orders});
    });
    return;
  }
  // 客户查单：订单号或联系方式二选一
  if(url.pathname==='/api/orders/lookup'&&req.method==='GET'){
    const orderId=String(url.searchParams.get('orderId')||'').trim().slice(0,64);
    const contact=String(url.searchParams.get('contact')||'').trim().slice(0,128);
    if(!orderId&&!contact) return json(res,400,{error:'请填写订单号或联系方式'});
    lookupOrders(orderId,contact).then(orders=>json(res,200,{ok:true,orders}));
    return;
  }
  // 前端轮询支付状态
  if(url.pathname==='/api/orders/status'&&req.method==='GET'){
    const orderId=String(url.searchParams.get('orderId')||'').trim().slice(0,64);
    if(!orderId) return json(res,400,{error:'缺少订单号'});
    findOrder(orderId).then(o=>{if(!o)return json(res,404,{error:'订单不存在'});
      json(res,200,{ok:true,orderId:o.id,status:o.status||'pending',paid:o.status==='paid',expired:o.status==='expired',amount:o.amount,paidAmount:o.paidAmount,paidAt:o.paidAt||null,expiresAt:null})});
    return;
  }
  // 监控端上报到账：强密钥校验（header x-pay-key 或 body key）
  if(url.pathname==='/api/pay-notify'&&req.method==='POST'){
    let b='';req.on('data',c=>{b+=c;if(b.length>1e5)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b||'{}');
      if(!PAY_NOTIFY_KEY||!safeEqual(req.headers['x-pay-key']||d.key,PAY_NOTIFY_KEY)) return json(res,401,{error:'密钥错误'});
      const r=await matchPayment(String(d.channel||''),d.amount,d.time);
      if(!r) return json(res,404,{ok:false,error:'未匹配到待支付订单'});
      json(res,200,{ok:true,orderId:r.order.id,status:'paid',duplicated:r.duplicated});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  // V免签监控端兼容：GET /appHeart 心跳、GET /appPush?type=1微信/2支付宝&price=金额&t=毫秒&sign=md5(type+price+t+key)
  if((url.pathname==='/appHeart'||url.pathname==='/appPush')&&req.method==='GET'){
    const t=url.searchParams.get('t')||'',sign=url.searchParams.get('sign')||'';
    const md5=x=>crypto.createHash('md5').update(x).digest('hex');
    if(url.pathname==='/appHeart'){
      if(!PAY_NOTIFY_KEY||!safeEqual(sign,md5(t+PAY_NOTIFY_KEY))) return send(res,401,'text/plain','error');
      return send(res,200,'text/plain','success');
    }
    const type=url.searchParams.get('type')||'',price=url.searchParams.get('price')||'';
    if(!PAY_NOTIFY_KEY||!safeEqual(sign,md5(type+price+t+PAY_NOTIFY_KEY))) return send(res,401,'text/plain','error');
    matchPayment(type==='1'?'wechat':type==='2'?'alipay':'',Number(price),Number(t)||null)
      .then(r=>send(res,r?200:404,'text/plain',r?'success':'no order'));
    return;
  }
  if(url.pathname==='/api/after-sales'&&req.method==='POST'){
    let b='';req.on('data',c=>{b+=c;if(b.length>3e6)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b);
      const orderId=String(d.orderId||'').trim().slice(0,64);
      const contact=String(d.contact||'').trim().slice(0,128);
      const issueRaw=String(d.issue||'').trim();const issue=issueRaw.includes('[img:data:image')?issueRaw.slice(0,1800000):issueRaw.slice(0,1000);
      if(!orderId&&!contact) return json(res,400,{error:'订单号和联系方式请至少填写一项'});
      if(!issue) return json(res,400,{error:'请填写售后问题'});
      const item={id:'AS'+new Date().toISOString().slice(2,10).replace(/-/g,'')+crypto.randomBytes(3).toString('hex').toUpperCase(),
        orderId,contact,issue,reply:'',time:new Date().toISOString()};
      const saved=await insertAfterSales(item);
      json(res,201,{ok:true,item:saved});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  // 后台回复售后
  if(url.pathname==='/api/after-sales/reply'&&req.method==='POST'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    let b='';req.on('data',c=>{b+=c;if(b.length>3e6)req.destroy()});
    req.on('end',async()=>{try{
      const d=JSON.parse(b);
      const id=String(d.id??'').trim().slice(0,64);
      const replyRaw=String(d.reply||'').trim();const reply=replyRaw.includes('[img:data:image')?replyRaw.slice(0,1800000):replyRaw.slice(0,1000);
      if(!reply) return json(res,400,{error:'请填写回复内容'});
      let item=null;
      if(id) item=await replyAfterSales(id,reply);
      else if(d.orderId||d.contact){
        item=await insertAfterSales({id:'AS'+Date.now().toString(36).toUpperCase(),orderId:String(d.orderId||'').trim().slice(0,64),contact:String(d.contact||'').trim().slice(0,128),issue:'',reply,time:new Date().toISOString()});
      }else return json(res,400,{error:'缺少售后编号'});
      if(!item) return json(res,404,{error:'售后记录不存在'});
      json(res,200,{ok:true,item});
    }catch(e){json(res,400,{error:'数据格式错误'})}});
    return;
  }
  // 多轮对话：订单号或联系方式二选一，返回按时间排好的消息列表
  if(url.pathname==='/api/after-sales/thread'&&req.method==='GET'){
    const orderId=String(url.searchParams.get('orderId')||'').trim().slice(0,64);
    const contact=String(url.searchParams.get('contact')||'').trim().slice(0,128);
    if(!orderId&&!contact) return json(res,400,{error:'请填写订单号或联系方式'});
    lookupAfterSales(orderId,contact).then(items=>{
      const messages=[];
      items.slice().sort((a,b)=>new Date(a.time)-new Date(b.time)).forEach(x=>{
        if(x.issue)messages.push({id:x.id,role:'customer',text:x.issue,time:x.time});
        if(x.reply)messages.push({id:x.id,role:'admin',text:x.reply,time:x.time});
      });
      json(res,200,{ok:true,orderId,contact,messages,items});
    });
    return;
  }
  // 客户查自己的售后及回复：订单号或联系方式二选一
  if(url.pathname==='/api/after-sales/mine'&&req.method==='GET'){
    const orderId=String(url.searchParams.get('orderId')||'').trim().slice(0,64);
    const contact=String(url.searchParams.get('contact')||'').trim().slice(0,128);
    if(!orderId&&!contact) return json(res,400,{error:'请填写订单号或联系方式'});
    lookupAfterSales(orderId,contact).then(afterSales=>json(res,200,{ok:true,afterSales}));
    return;
  }
  // 后台删除售后对话：?id= 单条，或 ?ids=1,2,3，或 ?orderId=&contact= 整段对话
  if(url.pathname==='/api/after-sales'&&req.method==='DELETE'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    const ids=String(url.searchParams.get('ids')||url.searchParams.get('id')||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,500);
    const orderId=String(url.searchParams.get('orderId')||'').trim().slice(0,64);
    const contact=String(url.searchParams.get('contact')||'').trim().slice(0,128);
    if(!ids.length&&!orderId&&!contact) return json(res,400,{error:'缺少要删除的对话'});
    deleteAfterSales(ids,orderId,contact).then(n=>json(res,200,{ok:true,deleted:n}));
    return;
  }
  if(url.pathname==='/api/after-sales'&&req.method==='GET'){
    if(req.headers['x-admin-password']!==ADMIN_PASSWORD) return json(res,401,{error:'密码错误'});
    listAfterSales().then(afterSales=>json(res,200,{afterSales}));
    return;
  }
  let file=url.pathname==='/'?'index.html':url.pathname==='/admin'?'admin.html':url.pathname.slice(1);
  const fp=path.join(PUB,path.normalize(file));
  if(!fp.startsWith(PUB)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()) return send(res,404,'text/plain','404');
  send(res,200,mime[path.extname(fp)]||'application/octet-stream',fs.readFileSync(fp));
}).listen(PORT,()=>console.log('Muse invite service on http://localhost:'+PORT+'  admin: /admin  storage: '+(USE_SUPABASE?'Supabase':'local JSON')));

/*
Supabase 建表 SQL（在 Supabase SQL Editor 执行一次）：
create table orders(id text primary key, invite_code text, contact text, product text, plan text, amount numeric, pay_method text, created_at timestamptz default now());
create table after_sales(id bigint generated always as identity primary key, order_id text, contact text, issue text, reply text, created_at timestamptz default now());
-- 已有 after_sales 表时，只需执行这一句加回复列：
alter table after_sales add column if not exists reply text;
-- 支付确认列（已有 orders 表执行这三句）：
alter table orders add column if not exists status text default 'pending';
alter table orders add column if not exists paid_amount numeric;
alter table orders add column if not exists paid_at timestamptz;
alter table orders disable row level security;
alter table after_sales disable row level security;
Render 环境变量还要加 PAY_NOTIFY_KEY（监控端通讯密钥，自己生成一串强随机字符，监控端填同一个）。
然后在 Render 环境变量加 SUPABASE_URL（https://xxx.supabase.co）和 SUPABASE_KEY（service_role key）。
*/
