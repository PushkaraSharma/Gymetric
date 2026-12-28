import subprocess
s=open('scene-invoice.html').read()
wa=s[s.index('<svg width="100" height="100"'):];wa=wa[:wa.index('</svg>')+6]
css=s[s.index('.abs{'):s.index('#phone{')]; chip=s[s.index('.chip{'):s.index('#pdf{')]; rest=s[s.index('#pdf{'):s.index('svg{display')]
fp='<path d="M18.9 7a8 8 0 0 1 1.100 5v1a6 6 0 0 0 .8 3M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6M12 11v2a14 14 0 0 0 2.500 8M8 15a18 18 0 0 0 1.800 6M4.900 19a22 22 0 0 1-.9-7v-1a8 8 0 0 1 12-6.950"/>'
keys=''.join(f'<rect x="{62+c*76}" y="{252+r*50}" width="64" height="38" rx="10" fill="#2b3148"/><text x="{94+c*76}" y="{278+r*50}" font-size="21" font-weight="600" fill="#c5cbe6" text-anchor="middle">{k}</text>' for r,row in enumerate(['123','456','789','*0#']) for c,k in enumerate(row))
machine=f'''<svg id="msvg" width="340" height="640" viewBox="0 0 340 640"><defs><linearGradient id="mb" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#4a5273"/><stop offset=".2" stop-color="#1f2438"/><stop offset="1" stop-color="#11141f"/></linearGradient><linearGradient id="ms" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#6C55FF"/><stop offset="1" stop-color="#3A2BC4"/></linearGradient></defs>
<rect width="340" height="640" rx="48" fill="url(#mb)"/><rect x="6" y="6" width="328" height="628" rx="43" fill="none" stroke="#6b7499" stroke-opacity=".45" stroke-width="2"/>
<rect x="36" y="38" width="268" height="186" rx="20" fill="#05060c"/><rect id="mscr" x="44" y="46" width="252" height="170" rx="14" fill="url(#ms)"/>
<g id="midle"><text x="170" y="128" font-size="66" font-weight="700" fill="#fff" text-anchor="middle">09:41</text><text x="170" y="174" font-size="25" font-weight="500" fill="#dcd6ff" text-anchor="middle">Place your finger</text></g>
<g id="mok" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"><circle cx="170" cy="131" r="58" stroke-width="9"/><path d="M144 133l19 19 34-39"/></g><g id="mno" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"><circle cx="170" cy="131" r="58" stroke-width="9"/><path d="M149 110l42 42M191 110l-42 42"/></g>
{keys}<circle id="mglow" cx="170" cy="536" r="76" fill="#5DE08F" opacity=".3"/><rect x="108" y="466" width="124" height="142" rx="36" fill="#080a12"/><rect id="msen" x="116" y="474" width="108" height="126" rx="29" fill="#0d2b1c" stroke="#5DE08F" stroke-width="4"/>
<g id="mfp" transform="translate(128 495) scale(3.5)" fill="none" stroke="#5DE08F" stroke-width="1.700" stroke-linecap="round">{fp}</g><rect id="mbeam" x="120" y="480" width="100" height="6" rx="3" fill="#fff"/></svg>'''
status=''
def line(i,top,words,size=96):
    o=''
    for w in words:
        h=w[0]=='_'; c=w[1:] if h else w
        col=''
        if h and c[0]=='!': c=c[1:];col=' style="background:#FF9B9B"'
        o+=f'<span class="w"{" style=margin-left:30px" if h and o else ""}>'+(f'<span class="hl"{col}></span>' if h else '')+c+'</span>'
    return f'<div class="abs line" id="{i}" style="top:{top}px;font-size:{size}px;z-index:1">{o}</div>'
heads=''.join([line('a1',150,['Your','gym','runs']),line('a2',268,['on','_WhatsApp']),line('b1',150,['Fees','paid?']),line('b2',268,['Invoice','_sent.']),
 line('c1',150,['Chat','without']),line('c2',268,['leaving','_the app']),line('d1',158,['Works','with','_real']),line('d2',272,['biometric','machines'],86),
 line('e1',150,['Paid?']),line('e2',268,['Door','_opens.']),line('f1',150,['Expired?']),line('f2',268,['It','_!stays shut.'])]).replace('id="b1"','id="bb1"').replace('id="b2"','id="bb2"')
K=604/721
def crop(i,y0,y1,extra=''): return f'<div class="abs row" id="{i}" style="height:{(y1-y0)*K:.2f}px;background-position:0 {-y0*K:.2f}px;{extra}"></div>'
ticks=lambda i:f'<svg width="46" height="28" fill="none" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" id="{i}"><path d="M3 15l8 8L28 5"/><path d="M18 22l1.500 1.500L38 5"/></svg>'
html=f'''<!doctype html><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0}}html,body{{width:886px;height:1920px;overflow:hidden;font-family:-apple-system,"SF Pro Display",system-ui,sans-serif;-webkit-font-smoothing:antialiased}}
{css}{chip}{rest}
#b3{{background:radial-gradient(700px 600px at 8% 4%,#FFC4C4,transparent 70%),radial-gradient(700px 600px at 100% 100%,#E3DCFF,transparent 70%),linear-gradient(#FFE9E9,#FFF9F9 55%,#FFE8E8)}}
#phone{{left:123px;top:500px;width:640px;height:1349px;transform-style:preserve-3d}}
#body{{inset:0;border-radius:104px;background:linear-gradient(120deg,#5a6382,#1d2338 18%,#10141f 60%,#49516c);box-shadow:0 70px 110px -20px rgba(52,36,140,.42),0 18px 40px rgba(52,36,140,.22)}}
#bez{{inset:5px;border-radius:99px;background:#05060a}}#scr{{left:18px;top:18px;width:604px;height:1313px;border-radius:86px;overflow:hidden;background:#f8fafc}}
.ly{{position:absolute;inset:0;background-size:100% 100%}}canvas{{width:604px;height:1313px;display:block}}
#isl{{left:248px;top:38px;width:144px;height:56px;border-radius:30px;background:#000}}
.row{{left:0;width:604px;background-image:url(assets/gate.png);background-size:604px auto}}
#glist{{left:24px;top:{327*K-.5:.1f}px;width:556px;height:1040px;border-radius:30px;overflow:hidden;background:#fff}}#glist .row{{position:relative;left:-24px;overflow:hidden}}
.bb{{padding:24px 30px 22px;border-radius:34px;font-size:37px;line-height:1.28;letter-spacing:-.6px;font-weight:500;color:#0f2b1a;box-shadow:0 34px 70px rgba(14,60,50,.26),0 6px 16px rgba(14,60,50,.12)}}
.in{{background:#fff;border-bottom-left-radius:8px}}.og{{background:#D6FBCB;border-bottom-right-radius:8px}}
.bb small{{display:flex;gap:10px;justify-content:flex-end;align-items:center;font-size:25px;color:#5b8069;margin-top:4px;stroke:#1E9BF0}}
.nm{{display:flex;align-items:center;gap:16px;font-weight:800;font-size:33px;color:#1b1552;margin-bottom:12px}}.av{{width:58px;height:58px;border-radius:50%;background:#ECEBFF;color:#4F46E5;display:grid;place-items:center;font-size:25px}}
.pr{{left:43px;width:800px;height:{109*800/661:.0f}px;border-radius:36px;background:#fff url(assets/gate.png) no-repeat;background-size:{721*800/661:.1f}px auto;box-shadow:0 50px 90px rgba(35,25,110,.34),0 6px 18px rgba(35,25,110,.16)}}
.bad{{width:92px;height:92px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:54px;font-weight:800;box-shadow:0 16px 30px rgba(20,20,60,.3)}}
#mach{{left:0;top:0;width:340px;height:640px;filter:drop-shadow(0 44px 46px rgba(30,20,90,.42))}}text{{font-family:-apple-system,"SF Pro Display",sans-serif}}
#door{{left:0;top:0;width:360px;height:600px;border-radius:24px 24px 8px 8px;background:#2A1B8F;padding:20px 20px 0;perspective:1100px;box-shadow:0 44px 60px rgba(30,20,90,.34)}}
#din{{position:relative;width:320px;height:580px;overflow:hidden;background:linear-gradient(#FFF6D6,#FFE08A 70%,#F7C65A)}}#dp{{position:absolute;left:20px;top:20px;width:320px;height:580px;transform-origin:0 50%;background:linear-gradient(100deg,#7C6BFF,#5B45EE);border-radius:4px}}
#dp:before,#dp:after{{content:"";position:absolute;left:44px;right:44px;height:200px;border-radius:14px;border:5px solid rgba(255,255,255,.22)}}#dp:before{{top:48px}}#dp:after{{top:310px}}#dk{{position:absolute;right:16px;top:262px;width:17px;height:66px;border-radius:9px;background:#fff}}
#logo{{left:338px;top:170px;width:210px;height:210px;border-radius:50px;background:#fff url(../../frontend/Gymetric/assets/images/app-icon.png) center/100%;box-shadow:0 34px 70px rgba(52,36,140,.3)}}
#note{{left:0;width:886px;top:742px;text-align:center;font-size:29px;font-weight:500;color:#5a5480;letter-spacing:-.3px}}
#tag{{left:0;width:886px;top:566px;text-align:center;font-size:54px;font-weight:700;color:#2A1B8F;letter-spacing:-1.4px;line-height:1.16}}
svg{{display:block}}
#abar,#ages{{z-index:20}}.andr{{display:none}}.A .andr{{display:block}}.A #body{{border-radius:76px}}.A #bez{{border-radius:71px}}.A #scr{{border-radius:58px}}.A #isl{{left:304px;top:42px;width:32px;height:32px;border-radius:50%;transform:translateZ(1px)}}
.A #abar{{display:flex;left:42px;top:24px;width:520px;height:32px;justify-content:space-between;align-items:center;font-size:26px;font-weight:600;color:#10131c}}#ages{{left:217px;bottom:12px;width:170px;height:6px;border-radius:3px;background:#10131c;opacity:.75}}
.strip{{position:absolute;left:0;top:0;width:604px;height:82px;background-size:120800px 1313px;background-position:-4000px 0}}</style>
<div class="abs bg" id="b1"></div><div class="abs bg" id="b2"></div><div class="abs bg" id="b3"></div>{heads}
<div class="abs" id="stage"><div class="abs" id="phone"><div class="abs" id="body"></div><div class="abs" id="bez"></div><div class="abs" id="scr">
<div class="ly" id="Lh" style="background-image:url(assets/home.png)"></div>
<div class="ly" id="Lp"><canvas id="cp" width="904" height="1966"></canvas><div class="abs" id="btn" style="left:{43*K:.1f}px;top:{1292*K:.1f}px;width:{635*K:.1f}px;height:{86*K:.1f}px;border-radius:18px;background:url(assets/sheet.png) {-43*K:.1f}px {-1292*K:.1f}px/604px auto"></div></div>
<div class="ly" id="Lc"><canvas id="cc" width="904" height="1966"></canvas></div>
<div class="ly" id="Lr" style="background-image:url(assets/reader.png)"></div>
<div class="ly" id="Lg" style="background:#F8FAFC">{crop('g0',0,322,'top:0')}<div class="abs" id="glist">{crop('gR',327,435)}{crop('gK',435,544)}{crop('gT',544,1500)}</div><div class="abs" style="left:0;top:1000px;width:604px;height:313px;background:linear-gradient(rgba(248,250,252,0),#F8FAFC 60%)"></div></div>
<div class="abs" id="dim" style="inset:0;background:#e9fff1"></div><div class="abs andr" id="abar"><span>9:41</span><svg width="112" height="30" viewBox="0 0 112 30" fill="#10131c"><path d="M17 25L2 9.500a22 22 0 0 1 30 0z"/><path d="M42 25h22V3z"/><rect x="80" y="1" width="7" height="4" rx="1"/><rect x="75" y="4" width="17" height="22" rx="3.500"/></svg></div><div class="abs andr" id="ages"></div></div><div class="abs" id="isl"></div><div class="abs andr" style="left:636px;top:300px;width:8px;height:150px;border-radius:0 6px 6px 0;background:#2b3247"></div><div class="abs andr" style="left:636px;top:500px;width:8px;height:88px;border-radius:0 6px 6px 0;background:#2b3247"></div></div></div>
<div class="abs bb in" id="m1" style="left:26px;top:720px">Can I pay by UPI?</div><div class="abs bb og" id="m2" style="right:26px;top:900px">Your plan ends on 30 Dec<small>9:41 AM{ticks('k1')}</small></div>
<div class="abs bb in" id="m3" style="left:22px;top:1130px">Will renew tomorrow 👍</div><div class="abs bb og" id="m4" style="right:22px;top:1330px">Payment received. Thank you!<small>9:41 AM{ticks('k2')}</small></div>
<svg class="abs" id="fx" style="left:0;top:0" width="886" height="1920"></svg>
<div class="abs chip" id="c1c" style="left:28px;top:1020px"><span class="dot" style="background:#17B26A">✓</span>₹6,500 received</div>
<div class="abs chip" id="c2c" style="right:34px;top:860px"><span class="dot" style="background:#5B3DF5;font-size:20px">UPI</span>₹4,500</div>
<div class="abs chip" id="c3c" style="right:44px;top:1190px"><span class="dot" style="background:#F59E0B">₹</span>Cash ₹2,000</div>
<div class="abs" id="g2" style="inset:0"><div class="abs" id="card"><div class="abs" id="who">Ananya Patel<small>WhatsApp</small></div><div class="abs" id="bub"><div id="doc"><div id="slot"></div><div><b>Invoice-INV-A0131BFC</b><i>PDF</i></div></div><div id="msg">Hello Ananya, here is your invoice.</div>
<div class="abs" id="tick">9:41 AM{ticks('tk').replace('L38 5"/>','L38 5" id="t2"/>')}</div></div></div><div class="abs" id="ico">{wa}</div><div class="abs chip" id="c4" style="right:20px;top:1486px;font-size:40px"><span class="dot" style="background:#1E9BF0">✓</span>Seen</div></div>
<div class="abs" id="pdf"></div>
<div class="abs bb in" id="r1" style="left:30px;top:800px;width:700px;font-size:43px"><div class="nm"><span class="av">MS</span>Meera Sharma</div>Thanks for the reminder! Will renew tomorrow morning 👍</div>
<div class="abs bb og" id="r2" style="right:30px;top:1130px;font-size:46px;padding:30px 36px 24px">Great! See you tomorrow<small>9:41 AM{ticks('k3')}</small></div>
<div class="abs chip" id="r3" style="left:60px;top:1330px;font-size:38px"><span class="dot" style="background:#4F46E5;font-size:26px">G</span>Sent from GymKarta</div>
<div class="abs" id="door"><div id="din"></div><div id="dp"><div id="dk"></div></div></div>
<div class="abs" id="mach">{machine}</div>
<div class="abs chip" id="e1c" style="font-size:44px">eSSL</div><div class="abs chip" id="e2c" style="font-size:44px">ZKTeco</div><div class="abs chip" id="e3c" style="left:368px;top:866px;font-size:40px"><span class="dot" style="background:#17B26A">✓</span>Reader online</div>
<div class="abs pr" id="pK" style="background-position:{-30*800/661:.1f}px {-435.8*800/661:.1f}px"></div><div class="abs pr" id="pR" style="background-position:{-30*800/661:.1f}px {-327.500*800/661:.1f}px"></div>
<div class="abs bad" id="bK" style="background:#17B26A">✓</div><div class="abs bad" id="bR" style="background:#EF3E4A">✕</div>
<div class="abs" id="tap"></div>
<div class="abs" id="logo"></div><div class="abs line" id="z1" style="top:414px;font-size:122px"><span class="w">GymKarta</span></div><div class="abs" id="tag"></div><div class="abs" id="note">WhatsApp and biometrics need a paid plan.</div>
<script>
'''
js=r'''
const A=location.search.includes('play')?1:0,END=25,V=location.search.includes('social')?1:0,$=i=>document.getElementById(i),cl=x=>Math.max(0,Math.min(1,x)),mix=(a,b,p)=>a+(b-a)*p;
const p=(t,a,d)=>cl((t-a)/d),out=x=>1-(1-x)**4,io=x=>x<.5?4*x**3:1-(-2*x+2)**3/2;
const sp=(t,a,f=2.1,z=5.5)=>t<=a?0:1-Math.exp(-z*(t-a))*Math.cos(f*6.283*(t-a));
const st=(e,o,tr,bl=0)=>{e.style.visibility=o<=.001?'hidden':'visible';e.style.opacity=o;e.style.transform=tr;e.style.filter=bl>.2?`blur(${bl}px)`:'none'};
const pop=(e,t,a,dx,dy,off,r=0)=>{const k=sp(t,a,1.900,10.500),o=p(t,a,.1)*(1-p(t,off,.18));const fl=Math.sin(t*2.200+dx)*5;st(e,o,`translate(${(1-cl(k))*dx}px,${(1-cl(k))*dy+fl}px) scale(${Math.max(.01,k)*(1-.3*p(t,off,.18))}) rotate(${r}deg)`,(1-cl(k))*7)};
const head=(ids,t,a,off)=>{let n=0;for(const id of ids){for(const w of $(id).children){const k=out(p(t,a+n*.11,.45)),q=io(p(t,off,.26));st(w,k*(1-q),`translateY(${(1-k)*54-q*46}px)`,(1-k)*12+q*8);const h=w.querySelector('.hl');if(h)h.style.transform=`scaleX(${out(p(t,a+n*.11+.22,.35))})`;n++}}};
// phone pose: [time, duration, x, y, rotY, rotX, rotZ, scale]
const PO=[[0,.01,0,0,-9,3,1.5,1],[2.35,.8,0,0,-7,3,1,1],[5.45,.7,0,40,-4,3,0,.95],[7.85,.7,0,-10,9,2,-1.5,1],[9.75,.7,0,-46,3,1,0,1.03],
 V?[11.75,.8,180,-90,-13,3,2,.78]:[11.75,.8,128,-20,-11,3,1.5,.9],V?[15.8,.7,0,-210,-6,3,0,.78]:[15.8,.7,0,-46,-6,3,0,.98],[20.75,.8,0,400,-8,8,0,1]];
const pose=t=>{let v=PO[0].slice(2);for(const k of PO.slice(1)){const e=io(p(t,k[0],k[1]));if(e>0)v=v.map((a,i)=>mix(a,k[i+2],e))}return v};
const OX=(1080-886*.9)/2,OY=62,Z=.9;if(V){document.documentElement.style.width='1080px';Object.assign(document.body.style,{overflow:'visible',transformOrigin:'0 0',transform:`translate(${OX}px,${OY}px) scale(${Z})`});for(const e of document.querySelectorAll('.bg'))e.style.inset='-72px -160px -160px'}
const BR=e=>{const r=e.getBoundingClientRect();return V?{left:(r.left-OX)/Z,top:(r.top-OY)/Z,width:r.width/Z,height:r.height/Z}:r};
if(A){document.documentElement.classList.add('A');for(const [l,n] of [['Lh','home'],['Lr','reader'],['Lg','gate']]){const d=document.createElement('div');d.className='strip';d.style.backgroundImage=`url(assets/${n}.png)`;$(l).append(d)}}
// Android: wipe the iPhone status bar from a recorded frame by stretching one column across it
const clean=im=>{const o=new OffscreenCanvas(904,1966),g=o.getContext('2d');g.drawImage(im,0,0,904,1966);if(A)g.drawImage(im,30*im.width/904,0,2,124*im.height/1966,0,0,904,124);return o};
const openChat=T=>{const c=$('cc'),g=c.getContext('2d'),k=out(p(T,8.4,.45));g.drawImage(clean(seq.cc[0]),0,0);g.drawImage(clean(seq.cc[50]),(1-k)*904,0);c._l=0};
const seq={};const draw=(id,n)=>{const im=seq[id][Math.max(0,Math.min(seq[id].length-1,n))],c=$(id);if(c._l!==im){c.getContext('2d').drawImage(clean(im),0,0);if(!A)c.getContext('2d').drawImage(im,330,16,4,112,334,16,240,112);c._l=im}};
const slide=(id,t,a,first)=>{const k=first?1:out(p(t,a,.5));const e=$(id);e.style.visibility=k<=0?'hidden':'visible';e.style.transform=`translateX(${(1-k)*604}px)`};
$('tag').innerHTML=V&&!A?'Free to start.':'Run your gym from one app.';if(V&&!A)$('tag').style.fontSize='66px';
function render(T){let s='';
 const burst=(t,a,x,y,c,R)=>{const u=p(t,a,.65),e=out(u);if(u<=0||u>=1)return;s+=`<circle cx="${x}" cy="${y}" r="${e*R}" fill="none" stroke="${c[0]}" stroke-width="${7*(1-u)}" opacity="${1-u}"/>`;for(let i=0;i<14;i++){const g=i/14*6.283+.3,d=e*R*(1.05+.3*(i%3));s+=`<circle cx="${x+Math.cos(g)*d}" cy="${y+Math.sin(g)*d}" r="${(i%3+1)*4.500*(1-u)}" fill="${c[i%c.length]}"/>`}};
 // backgrounds
 $('b2').style.opacity=T<4?1-io(p(T,2.3,.6)):T<11?io(p(T,5.5,.6))*(1-io(p(T,8.6,.6))):io(p(T,15.8,.6))*(1-io(p(T,18.3,.4)));$('b3').style.opacity=io(p(T,18.3,.4))*(1-io(p(T,20.75,.5)));
 head(['a1','a2'],T,.02,2.24);head(['bb1'],T,2.55,7.74);head(['bb2'],T,4.42,7.74);head(['c1','c2'],T,8.05,11.74);head(['d1','d2'],T,12.05,15.74);head(['e1','e2'],T,16.05,18.24);head(['f1','f2'],T,18.5,20.74);
 // phone
 const k=sp(T,-.3,.900,4.500),[x,y,ry,rx,rz,sc]=pose(T),t2=T-2.5,press=Math.sin(Math.PI*p(t2,1.72,.26)),pr3=Math.sin(Math.PI*p(T,10.42,.24));
 $('phone').style.transform=`translate(${x}px,${y+(1-k)*700+Math.sin(T*1.600)*6}px) rotateY(${ry-(1-cl(k))*30+Math.sin(T*.900)*3}deg) rotateX(${rx+(1-cl(k))*12}deg) rotateZ(${rz}deg) scale(${sc-.012*press-.01*pr3})`;
 slide('Lh',T,0,T<5||T>20.7);if(T>=20.7)$('Lh').style.zIndex=9;else $('Lh').style.zIndex=0;if(T>=20.7){const q=out(p(T,20.75,.5));$('Lh').style.transform=`translateX(${(q-1)*604}px)`}
 slide('Lp',T,2.3);slide('Lc',T,7.8,T>7.75&&T<7.8);slide('Lr',T,11.8);slide('Lg',T,15.75);
 draw('cp',Math.round((t2-.3)*30));$('btn').style.opacity=t2>1.35?1:0;$('btn').style.transform=`scale(${1-.05*press})`;$('btn').style.filter=`brightness(${1-.18*press})`;
 // chat recording: open chat, wait, type, then the empty box after sending
 if(A&&T>=8.4&&T<9)openChat(T);else draw('cc',A&&T<8.4?0:A&&T<9.7?50:T<8.3?0:T<9.7?Math.round((T-8.3)*30):T<10.55?Math.round(mix(TY[0],TY[1],p(T,9.75,.6))):50);
 $('dim').style.opacity=io(p(t2,2.95,.7))*.72*(1-p(T,7.75,.3));$('dim').style.background=T>14?'#F8FAFC':'#e9fff1';
 // 1 bubbles
 pop($('m1'),T,.45,220,260,2.2,-3);pop($('m2'),T,.72,-220,180,2.24,2);pop($('m3'),T,1.0,200,40,2.28,-2);pop($('m4'),T,1.26,-200,-120,2.3,2.5);
 // 2 invoice
 pop($('c1c'),t2,.98,190,60,1.95,-3);pop($('c2c'),t2,1.12,-190,150,1.95,3);pop($('c3c'),t2,1.26,-190,-20,1.95,-2);
 const b=BR($('btn')),X=b.left+b.width*.92,Y=b.top+b.height/2;
 const tapAt=(X,Y,t,a)=>{const tp=out(p(t,a,.26));st($('tap'),tp*(1-p(t,a+.5,.18)),`translate(${X-48+(1-tp)*110}px,${Y-48+(1-tp)*170}px) scale(${1.25-.25*tp-.22*Math.sin(Math.PI*p(t,a+.24,.26))})`)};
 const sr=BR($('scr'));
 if(T<8)tapAt(X,Y,t2,1.48);else tapAt(sr.left+sr.width*SEND[0],sr.top+sr.height*SEND[1],T,10.18);
 burst(t2,1.86,443,1000,['#5B3DF5','#5DE08F','#F59E0B'],390);burst(t2,4.22,700,1390,['#1E9BF0','#5DE08F'],190);
 const ex2=io(p(T,7.72,.3));st($('g2'),(T>2.5&&T<8.1)?1-ex2:0,`translateY(${-ex2*140}px) scale(${1-.08*ex2})`);
 const c=sp(t2,3.02,1.500,6);$('card').style.opacity=p(t2,3.02,.12);$('card').style.transform=`translateY(${(1-c)*230+Math.sin(t2*2)*4}px) scale(${mix(.72,1,c)})`;
 const i=sp(t2,3.2,2,5.500);$('ico').style.opacity=p(t2,3.2,.08);$('ico').style.transform=`scale(${Math.max(.01,i)}) rotate(${(1-i)*-40-6}deg) translateY(${Math.sin(t2*2.400)*5}px)`;
 const h=sp(t2,1.86,1.200,5.500),f=io(p(t2,3.12,.6)),sl=BR($('slot')),hy=mix(Y,1010,h);
 const px=mix(mix(b.left+b.width/2,443,h),sl.left+sl.width/2,f),py=mix(hy,sl.top+sl.height/2,f)-Math.sin(Math.PI*f)*210,ps=mix(mix(.08,1.13,h),sl.width/680,f);
 st($('pdf'),p(t2,1.86,.08)*(1-ex2)*(T<8.1?1:0),`translate(${px-443}px,${py-979}px) perspective(1500px) rotateY(${mix(mix(70,-10,h)+(t2-1.900)*7,0,f)}deg) rotateZ(${mix(mix(-18,3,h),0,f)-Math.sin(Math.PI*f)*12}deg) scale(${ps})`,Math.sin(Math.PI*f)*2.500);$('pdf').style.borderRadius=mix(20,40,f)+'px';
 const bl=t2>=4.22;$('tk').style.stroke=bl?'#1E9BF0':'#7d9a88';$('tick').style.opacity=p(t2,3.74,.12);$('t2').style.opacity=p(t2,3.98,.08);$('tk').style.transform=`scale(${1+.55*Math.sin(Math.PI*p(t2,4.2,.34))})`;pop($('c4'),t2,4.3,-40,-110,99,-3);
 // 3 chat
 pop($('r1'),T,9.05,-20,560,11.72,-1.5);pop($('r2'),T,10.6,120,520,11.76,1.5);pop($('r3'),T,10.98,60,-90,11.8,-2);
 $('k3').style.stroke=T>11.25?'#1E9BF0':'#7d9a88';burst(T,11.25,770,1240,['#1E9BF0','#5DE08F'],130);
 // 4+5 machine
 const M=V?{s4:1.32,x4:20,y4:930,s5:1.08,x5:40,y5:1130}:{s4:.98,x4:24,y4:1080,s5:.8,x5:60,y5:1330};
 const mk=sp(T,12.15,.900,5),mv=io(p(T,15.8,.7)),mo=io(p(T,20.68,.55)),ms=mix(M.s4,M.s5,mv),mx=mix(M.x4,M.x5,mv),my=mix(M.y4,M.y5,mv);
 st($('mach'),p(T,12.15,.1)*1,`translate(${mx-(1-mk)*520}px,${my+mo*1000+Math.sin(T*1.900+1)*5}px) scale(${ms}) perspective(1200px) rotateY(${mix(40,mix(14,6,mv),cl(mk))}deg)`);$('mach').style.transformOrigin='0 0';$('mach').style.filter='';
 const ok=T>=16.75&&T<18.3,no=T>=19.15&&T<20.9,scan=(a)=>p(T,a,.45),sc1=T<18?scan(16.3):scan(18.7),busy=sc1>0&&sc1<1,col=ok?'#5DE08F':no?'#FF5A66':busy?'#8FA2FF':'#5DE08F';
 $('mscr').setAttribute('fill',ok?'#17B26A':no?'#E5323F':'url(#ms)');$('midle').style.opacity=ok||no?0:1;$('mok').style.opacity=ok?1:0;$('mno').style.opacity=no?1:0;
 $('msen').setAttribute('stroke',col);$('msen').setAttribute('fill',no?'#33101a':'#0d2b1c');$('mfp').setAttribute('stroke',col);$('mglow').setAttribute('fill',col);$('mglow').setAttribute('r',72+10*Math.sin(T*5)+(ok||no?14:0));
 $('mbeam').style.opacity=busy?1:0;$('mbeam').setAttribute('y',480+108*(.5-.5*Math.cos(sc1*6.283)));
 // link from machine to phone
 const ln=out(p(T,12.85,.5))*(1-p(T,15.6,.2));if(ln>0){const x0=mx+170*ms,y0=my-4,x1=V?560:392,y1=V?752:908,qx=x0,qy=y1+10,P=u=>[(1-u)**2*x0+2*u*(1-u)*qx+u*u*x1,(1-u)**2*y0+2*u*(1-u)*qy+u*u*y1];let d='';for(let j=0;j<=30;j++){const q=P(j/30*ln);d+=(j?'L':'M')+q[0]+' '+q[1]}s+=`<path d="${d}" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" opacity=".9"/><path d="${d}" fill="none" stroke="#17B26A" stroke-width="8" stroke-linecap="round" stroke-dasharray="4 20" stroke-dashoffset="${-T*70}"/>`}
 pop($('e3c'),T,13.2,-160,120,15.66,2);$('e3c').style.top=(V?710:866)+'px';if(V)$('e3c').style.left='530px';burst(T,13.2,V?690:540,V?752:908,['#17B26A','#5B3DF5'],150);
 const e1=V?[500,1240]:[410,1330],e2=V?[520,1400]:[430,1480];$('e1c').style.left=e1[0]+'px';$('e1c').style.top=e1[1]+'px';$('e2c').style.left=e2[0]+'px';$('e2c').style.top=e2[1]+'px';
 for(const q of['e1c','e2c'])$(q).style.padding='22px 44px';pop($('e1c'),T,13.75,-220,40,15.66,-3);pop($('e2c'),T,14.25,-220,-40,15.7,2.500);
 // door
 const dk=sp(T,16.0,.900,5.500),ds=V?1.1:.82,dx=V?458:500,dy=V?1140:1345,op=out(p(T,16.85,.6))*(1-io(p(T,18.05,.4))),sh=no?Math.sin((T-19.15)*46)*9*Math.exp(-(T-19.15)*5):0;
 st($('door'),p(T,16,.1),`translate(${dx+(1-dk)*460}px,${dy+mo*1000}px) scale(${ds})`);$('door').style.transformOrigin='0 0';$('dp').style.transform=`translateX(${sh}px) rotateY(${-op*68}deg)`;
 // gate log rows
 const rk=out(p(T,17.0,.4)),rr=out(p(T,19.35,.4)),H=109*604/721;$('gK').style.height=rk*H+'px';$('gR').style.height=rr*(H-.8)+'px';
 const PY=V?870:1010;$('pK').style.top=$('pR').style.top=PY+'px';pop($('pK'),T,17.0,0,-150,18.2,-1);pop($('pR'),T,19.35,0,-150,20.7,1);
 for(const q of['bK','bR']){$(q).style.left='775px';$(q).style.top=PY-44+'px'}pop($('bK'),T,17.15,0,40,18.2,8);pop($('bR'),T,19.5,0,40,20.7,-8);
 burst(T,16.75,mx+170*ms,my+536*ms,['#17B26A','#5DE08F'],200);burst(T,19.15,mx+170*ms,my+536*ms,['#EF3E4A','#FF9B9B'],200);
 // 6 logo
 const lg=sp(T,21.05,1.300,5.500);st($('logo'),p(T,21.05,.1),`scale(${Math.max(.01,lg)}) rotate(${(1-lg)*-30}deg)`);burst(T,21.1,443,275,['#5B3DF5','#5DE08F','#F59E0B'],300);
 const z=out(p(T,21.35,.45)),z2=out(p(T,21.7,.45)),z3=out(p(T,22.1,.5));st($('z1').children[0],z,`translateY(${(1-z)*54}px)`,(1-z)*12);st($('tag'),z2,`translateY(${(1-z2)*40}px)`,(1-z2)*8);st($('note'),z3,'none');
 $('fx').innerHTML=s;}
for(const q of['k1','k2'])document.getElementById(q).style.stroke='#1E9BF0';
const TY=[115,130],SEND=[.92,.925];
const L=u=>{const i=new Image;i.src=u;return i.decode().then(()=>i)},pad=n=>String(n).padStart(3,'0');
(async()=>{await Promise.all(['home','sheet','reader','gate','invoice'].map(n=>L(`assets/${n}.png`)));
seq.cp=await Promise.all([...Array(31).keys()].map(n=>L(`assets/pay/${pad(n+1)}.jpg`)).concat(L('assets/sheet.png')));seq.cc=await Promise.all([...Array(181).keys()].map(n=>L(`assets/chat/${pad(n+1)}.jpg`)));
await L('../../frontend/Gymetric/assets/images/app-icon.png');render(0);window.ready=true;if(location.hash=='#play'){const z=performance.now();(function l(){render((performance.now()-z)/1000%END);requestAnimationFrame(l)})()}})();
</script>'''
open('film.html','w').write(html+js)
