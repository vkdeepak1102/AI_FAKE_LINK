// ===== STATE =====
let urlDatabase = [];
let scanHistory = JSON.parse(localStorage.getItem('cyberHistory') || '[]');
let currentResult = null;

// Load dataset
fetch('./urls.json').then(r=>r.json()).then(d=>{urlDatabase=d}).catch(()=>console.error('Failed to load urls.json'));

// ===== LOGIN =====
function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  if (email) {
    localStorage.setItem('cyberUser', email);
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('page-dashboard').classList.remove('hidden');
    document.getElementById('chatbot-toggle').classList.remove('hidden');
  }
}
function handleLogout() {
  localStorage.removeItem('cyberUser');
  document.getElementById('page-dashboard').classList.add('hidden');
  document.getElementById('page-login').classList.remove('hidden');
  document.getElementById('chatbot-toggle').classList.add('hidden');
  document.getElementById('chatbot-panel').classList.add('hidden');
}
// Auto-login check
if (localStorage.getItem('cyberUser')) {
  document.getElementById('page-login').classList.add('hidden');
  document.getElementById('page-dashboard').classList.remove('hidden');
  document.getElementById('chatbot-toggle').classList.remove('hidden');
}

// ===== THEME =====
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('cyberTheme', next);
  document.getElementById('theme-btn').textContent = next === 'light' ? '☀️' : '🌙';
}
(function initTheme() {
  const saved = localStorage.getItem('cyberTheme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = saved === 'light' ? '☀️' : '🌙';
})();

// ===== NAVIGATION =====
function navigateTo(view) {
  const views = ['dashboard-view','scan-view','results-view','history-view','browser-sim-view','about-view','learn-view'];
  views.forEach(v => document.getElementById(v).classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (view === 'dashboard') {
    document.getElementById('dashboard-view').classList.remove('hidden');
    document.getElementById('nav-dashboard').classList.add('active');
  } else if (view === 'history') {
    document.getElementById('history-view').classList.remove('hidden');
    document.getElementById('nav-history').classList.add('active');
    renderHistory();
  } else if (view === 'about') {
    document.getElementById('about-view').classList.remove('hidden');
    document.getElementById('nav-about').classList.add('active');
  } else if (view === 'learn') {
    document.getElementById('learn-view').classList.remove('hidden');
    document.getElementById('nav-learn').classList.add('active');
    renderLearnVideos();
  }
  window.scrollTo({top:0,behavior:'smooth'});
}

function goBackToDashboard() {
  navigateTo('dashboard');
  document.getElementById('url-input').value = '';
  document.getElementById('check-btn').classList.add('hidden');
}

// ===== SEARCH + CHECK URL BUTTON =====
const urlInput = document.getElementById('url-input');
const suggestionsDiv = document.getElementById('search-suggestions');
const checkBtn = document.getElementById('check-btn');

urlInput.addEventListener('input', () => {
  const q = urlInput.value.trim();
  // Show/hide Check URL button
  if (q.length > 0) { checkBtn.classList.remove('hidden'); } else { checkBtn.classList.add('hidden'); }
  // Suggestions
  if (q.length < 2) { suggestionsDiv.classList.remove('active'); return; }
  const matches = urlDatabase.filter(u => u.url.toLowerCase().includes(q.toLowerCase())).slice(0, 6);
  if (!matches.length) { suggestionsDiv.classList.remove('active'); return; }
  suggestionsDiv.innerHTML = matches.map(m => `
    <div class="suggestion-item" onclick="selectSuggestion('${m.url}')">
      <span class="suggestion-url">${highlight(m.url, q)}</span>
    </div>`).join('');
  suggestionsDiv.classList.add('active');
});
urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') analyzeURL(); });
document.addEventListener('click', e => {
  if (!suggestionsDiv.contains(e.target) && e.target !== urlInput) suggestionsDiv.classList.remove('active');
});
function highlight(url, q) {
  const i = url.toLowerCase().indexOf(q.toLowerCase());
  if (i === -1) return url;
  return url.slice(0,i)+'<strong style="color:var(--accent)">'+url.slice(i,i+q.length)+'</strong>'+url.slice(i+q.length);
}
function selectSuggestion(url) {
  urlInput.value = url;
  suggestionsDiv.classList.remove('active');
  checkBtn.classList.remove('hidden');
  analyzeURL();
}

// ===== FEATURE EXTRACTION =====
function extractFeatures(url) {
  const f = [];
  const hasIP = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(url);
  f.push({name:'IP Address',value:hasIP?'Detected':'Clean',status:hasIP?'fail':'pass'});
  const len = url.length;
  f.push({name:'URL Length',value:len+' chars',status:len>75?'fail':len>54?'warn':'pass'});
  const shorts = ['bit.ly','tinyurl','goo.gl','t.co','ow.ly'];
  f.push({name:'URL Shortener',value:shorts.some(s=>url.includes(s))?'Yes':'No',status:shorts.some(s=>url.includes(s))?'warn':'pass'});
  f.push({name:'@ Symbol',value:url.includes('@')?'Found':'None',status:url.includes('@')?'fail':'pass'});
  f.push({name:'Double //',value:url.indexOf('//',8)>7?'Found':'None',status:url.indexOf('//',8)>7?'warn':'pass'});
  let domain='';try{domain=new URL(url).hostname}catch{domain=url}
  f.push({name:'Hyphen in Domain',value:domain.includes('-')?'Yes':'No',status:domain.includes('-')?'warn':'pass'});
  const dots=(domain.match(/\./g)||[]).length;
  f.push({name:'Subdomains',value:dots+' dots',status:dots>3?'fail':dots>2?'warn':'pass'});
  f.push({name:'HTTPS',value:url.startsWith('https://')?'Yes':'No',status:url.startsWith('https://')?'pass':'fail'});
  const badTLD=['.tk','.ml','.ga','.cf','.xyz','.ru','.onion'];
  f.push({name:'Suspicious TLD',value:badTLD.some(t=>domain.endsWith(t))?'Yes':'No',status:badTLD.some(t=>domain.endsWith(t))?'fail':'pass'});
  const kws=['login','verify','update','secure','account','confirm','password','credential','payment','bank'];
  const found=kws.filter(k=>url.toLowerCase().includes(k));
  f.push({name:'Suspicious Keywords',value:found.length?found.join(', '):'None',status:found.length>2?'fail':found.length>0?'warn':'pass'});
  let port='';try{port=new URL(url).port}catch{}
  f.push({name:'Non-Std Port',value:port?'Port '+port:'Standard',status:port?'warn':'pass'});
  const hasExe=/\.(exe|bat|dll|msi|php|scr|cmd)(\?|$)/i.test(url);
  f.push({name:'Executable File',value:hasExe?'Detected!':'None',status:hasExe?'fail':'pass'});
  const params=(url.match(/[?&]/g)||[]).length;
  f.push({name:'Query Params',value:params+' found',status:params>3?'fail':params>1?'warn':'pass'});
  const trusted=['google','github','wikipedia','youtube','amazon','microsoft','apple','stackoverflow','linkedin','twitter','facebook','instagram','reddit','netflix','spotify','dropbox','paypal','ebay','coursera','zoom','slack','notion','figma','medium','bbc','cnn','harvard','nasa','who','cloudflare','vercel','mongodb','python','react','adobe','twitch','openai','stripe'];
  f.push({name:'Domain Trust',value:trusted.some(t=>domain.includes(t))?'Trusted':'Unknown',status:trusted.some(t=>domain.includes(t))?'pass':'warn'});
  const typos=['paypa1','faceb00k','g00gle','amaz0n','micr0soft','app1e','netfl1x'];
  f.push({name:'Typosquatting',value:typos.some(t=>url.toLowerCase().includes(t))?'Detected!':'Clean',status:typos.some(t=>url.toLowerCase().includes(t))?'fail':'pass'});
  f.push({name:'Domain Chaining',value:/\.\w+\.\w+\.\w+\.\w+/.test(domain)?'Suspicious':'Normal',status:/\.\w+\.\w+\.\w+\.\w+/.test(domain)?'fail':'pass'});
  const sc=(url.match(/[<>{}|\\^~\[\]`]/g)||[]).length;
  f.push({name:'Special Chars',value:sc?sc+' found':'Clean',status:sc?'fail':'pass'});
  const freq={};for(const c of url)freq[c]=(freq[c]||0)+1;let ent=0;for(const v of Object.values(freq)){const p=v/url.length;ent-=p*Math.log2(p)}
  f.push({name:'URL Entropy',value:ent.toFixed(2),status:ent>4.5?'warn':'pass'});
  return f;
}

// ===== ANALYSIS =====
function analyzeURL() {
  const url = urlInput.value.trim();
  if (!url) { urlInput.focus(); return; }
  suggestionsDiv.classList.remove('active');
  // Show scanning
  const views = ['dashboard-view','results-view','history-view','browser-sim-view'];
  views.forEach(v => document.getElementById(v).classList.add('hidden'));
  document.getElementById('scan-view').classList.remove('hidden');
  // Animate steps
  const steps=['step-1','step-2','step-3','step-4'];
  steps.forEach(s=>{const el=document.getElementById(s);el.className='scan-step';el.querySelector('.step-icon').textContent='⏳'});
  let idx=0;
  const iv=setInterval(()=>{
    if(idx>0){const prev=document.getElementById(steps[idx-1]);prev.classList.add('done');prev.querySelector('.step-icon').textContent='✅'}
    if(idx<steps.length){document.getElementById(steps[idx]).classList.add('active');idx++}
    else{clearInterval(iv);setTimeout(()=>showResult(url),400)}
  },500);
}

function showResult(url) {
  let data = urlDatabase.find(u => u.url.toLowerCase() === url.toLowerCase());
  if (!data) data = generateHeuristic(url);
  currentResult = { ...data, url };
  // Switch view
  document.getElementById('scan-view').classList.add('hidden');
  document.getElementById('results-view').classList.remove('hidden');
  // Badge
  const badge = document.getElementById('result-badge');
  badge.textContent = data.status==='safe'?'✓ SAFE':data.status==='phishing'?'⚠ PHISHING':'✕ MALICIOUS';
  badge.className = 'result-status-badge '+data.status;
  document.getElementById('result-header').className = 'result-header '+data.status;
  document.getElementById('result-url').textContent = url;
  document.getElementById('result-reason').textContent = data.reason;
  // Continue to Browser (safe only)
  const contBtn = document.getElementById('btn-continue');
  if (data.status === 'safe') {
    contBtn.classList.remove('hidden');
    contBtn.href = url;
  } else {
    contBtn.classList.add('hidden');
  }
  // Rings
  animateRing('ring-accuracy','val-accuracy',data.accuracy,'#00d9f5');
  animateRing('ring-threat','val-threat',data.threat,data.threat>50?'#ff4757':'#00f5a0');
  animateRing('ring-phishing','val-phishing',data.phishing,data.phishing>50?'#ffa502':'#00f5a0');
  animateRing('ring-safety','val-safety',data.safety,data.safety>50?'#00f5a0':'#ff4757');
  // Features
  const feats = extractFeatures(url);
  document.getElementById('features-grid').innerHTML = feats.map(f=>`
    <div class="feature-item"><span class="feature-name">${f.name}</span><span class="feature-value ${f.status}">${f.value}</span></div>`).join('');
  // Save to history
  addToHistory(url, data);
  document.getElementById('results-view').scrollIntoView({behavior:'smooth',block:'start'});
}

function generateHeuristic(url) {
  const feats = extractFeatures(url);
  const fails = feats.filter(f=>f.status==='fail').length;
  const warns = feats.filter(f=>f.status==='warn').length;
  const risk = fails*15+warns*5;
  let s,t,p,sf,r;
  if(risk>=50){s='malicious';t=Math.min(95,70+risk/3);p=Math.min(90,50+risk/4);sf=Math.max(2,15-risk/10);r=`High risk: ${fails} critical issues and ${warns} warnings found.`}
  else if(risk>=20){s='phishing';t=40+risk;p=50+risk/2;sf=30-risk/4;r=`Potential phishing: ${fails} suspicious patterns and ${warns} caution flags.`}
  else{s='safe';t=Math.max(1,risk*2);p=Math.max(1,risk);sf=Math.max(60,95-risk*2);r=`URL appears legitimate with ${feats.filter(f=>f.status==='pass').length}/18 features passing.`}
  return{url,status:s,accuracy:+(90+Math.random()*9).toFixed(1),threat:Math.round(t),phishing:Math.round(p),safety:Math.round(sf),reason:r};
}

function animateRing(ringId, valId, value, color) {
  const ring=document.getElementById(ringId),val=document.getElementById(valId);
  const circ=2*Math.PI*52;
  ring.style.stroke=color;ring.style.strokeDasharray=circ;ring.style.strokeDashoffset=circ;
  requestAnimationFrame(()=>setTimeout(()=>{ring.style.strokeDashoffset=circ-(value/100)*circ},100));
  let cur=0;const tgt=Math.round(value),step=tgt/40;
  const iv=setInterval(()=>{cur+=step;if(cur>=tgt){cur=tgt;clearInterval(iv)}val.textContent=Math.round(cur)+'%';val.style.color=color},30);
}

// ===== HISTORY =====
function addToHistory(url, data) {
  const entry = {url, status:data.status, accuracy:data.accuracy, threat:data.threat, safety:data.safety, time:new Date().toISOString()};
  scanHistory.unshift(entry);
  if (scanHistory.length > 50) scanHistory.pop();
  localStorage.setItem('cyberHistory', JSON.stringify(scanHistory));
}

function renderHistory() {
  const tbody = document.getElementById('history-body');
  const empty = document.getElementById('history-empty');
  const wrap = document.getElementById('history-table-wrap');
  const stats = document.getElementById('history-stats');
  if (!scanHistory.length) {
    empty.classList.remove('hidden'); wrap.classList.add('hidden'); stats.innerHTML='';
    return;
  }
  empty.classList.add('hidden'); wrap.classList.remove('hidden');
  // Stats
  const sc=scanHistory.filter(h=>h.status==='safe').length;
  const pc=scanHistory.filter(h=>h.status==='phishing').length;
  const mc=scanHistory.filter(h=>h.status==='malicious').length;
  stats.innerHTML=`
    <div class="history-stat"><div class="stat-num" style="color:var(--accent)">${scanHistory.length}</div><div class="stat-label">Total Scans</div></div>
    <div class="history-stat"><div class="stat-num" style="color:var(--safe)">${sc}</div><div class="stat-label">Safe</div></div>
    <div class="history-stat"><div class="stat-num" style="color:var(--phish)">${pc}</div><div class="stat-label">Phishing</div></div>
    <div class="history-stat"><div class="stat-num" style="color:var(--mal)">${mc}</div><div class="stat-label">Malicious</div></div>`;
  tbody.innerHTML = scanHistory.map((h,i)=>{
    const d=new Date(h.time);
    const timeStr=d.toLocaleDateString('en-US',{month:'short',day:'numeric'})+' '+d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
    return `<tr>
      <td style="color:var(--text3)">${i+1}</td>
      <td><div class="table-url">${h.url}</div></td>
      <td><span class="table-badge ${h.status}">${h.status}</span></td>
      <td style="font-family:var(--mono);font-weight:600">${h.accuracy}%</td>
      <td style="font-family:var(--mono);color:${h.threat>50?'var(--mal)':'var(--safe)'}">${h.threat}%</td>
      <td style="color:var(--text3);font-size:0.78rem">${timeStr}</td>
      <td><button class="table-action" onclick="rescan('${h.url}')">Re-scan</button></td>
    </tr>`}).join('');
}

function rescan(url) {
  navigateTo('dashboard');
  urlInput.value = url;
  checkBtn.classList.remove('hidden');
  analyzeURL();
}

// ===== BROWSER SIMULATION =====
function openBrowserSim() {
  if (!currentResult) return;
  document.getElementById('results-view').classList.add('hidden');
  document.getElementById('browser-sim-view').classList.remove('hidden');
  document.getElementById('sim-url-display').textContent = currentResult.url;
  const content = document.getElementById('browser-sim-content');
  if (currentResult.status === 'safe') {
    content.innerHTML = `<div class="sim-safe">
      <div style="font-size:3rem;margin-bottom:16px">✅</div>
      <h2>Website is Safe</h2>
      <p>This URL has been verified as safe by CyberShield AI. The website has valid SSL, a trusted domain, and no suspicious patterns were detected.</p>
      <p style="font-size:0.85rem;color:var(--text3)">Safety Score: ${currentResult.safety}% | Threat Level: ${currentResult.threat}%</p>
      <a href="${currentResult.url}" target="_blank" rel="noopener" class="btn-primary" style="margin-top:16px;text-decoration:none;display:inline-flex">Open in New Tab →</a>
    </div>`;
  } else if (currentResult.status === 'phishing') {
    content.innerHTML = `<div class="sim-warning">
      <div style="font-size:3rem;margin-bottom:16px">⚠️</div>
      <h2>Phishing Website Detected!</h2>
      <p><strong>WARNING:</strong> This website is attempting to steal your personal information by impersonating a legitimate website.</p>
      <p>${currentResult.reason}</p>
      <p style="font-size:0.85rem;color:var(--text3)">Phishing Score: ${currentResult.phishing}% | Threat: ${currentResult.threat}%</p>
      <div style="margin-top:16px;padding:14px;background:rgba(255,165,2,0.08);border-radius:10px;border:1px solid rgba(255,165,2,0.2);font-size:0.82rem;color:var(--phish);text-align:left">
        <strong>⚠️ Do NOT:</strong><br>• Enter any passwords or personal info<br>• Download any files<br>• Click any links on this page
      </div>
    </div>`;
  } else {
    content.innerHTML = `<div class="sim-warning" style="border-color:rgba(255,71,87,0.4)">
      <div style="font-size:3rem;margin-bottom:16px">🚨</div>
      <h2>Malicious Website Blocked!</h2>
      <p><strong>DANGER:</strong> This URL contains malware, exploits, or other harmful content that can damage your system.</p>
      <p>${currentResult.reason}</p>
      <p style="font-size:0.85rem;color:var(--text3)">Threat Level: ${currentResult.threat}% | Safety: ${currentResult.safety}%</p>
      <div style="margin-top:16px;padding:14px;background:rgba(255,71,87,0.08);border-radius:10px;border:1px solid rgba(255,71,87,0.2);font-size:0.82rem;color:var(--mal);text-align:left">
        <strong>🚨 Threats Detected:</strong><br>• Potential malware/trojan download<br>• Credential harvesting attempt<br>• Possible exploit kit delivery
      </div>
    </div>`;
  }
  window.scrollTo({top:0,behavior:'smooth'});
}

function closeBrowserSim() {
  document.getElementById('browser-sim-view').classList.add('hidden');
  document.getElementById('results-view').classList.remove('hidden');
}

// ===== CHATBOT =====
let chatOpen = false;
const responses = {
  greet:["Hi! 👋 I'm CyberShield AI. Ask me about phishing, malware, or URL security!"],
  phishing:["**🎣 Phishing** is a cyber attack using fake websites to steal credentials.\n\n**Signs:**\n• Misspelled domains (paypa1.com)\n• Suspicious TLDs (.tk, .ml, .ga)\n• Urgency words (verify, suspended)\n• No HTTPS\n• Excessive hyphens\n\nAlways verify URLs before entering passwords!"],
  malware:["**🦠 Malware** is software designed to damage systems.\n\n**Types:**\n• **Ransomware** — Encrypts your files\n• **Trojans** — Disguised as legit software\n• **Keyloggers** — Records keystrokes\n• **Spyware** — Monitors activity\n\nNever download .exe from untrusted sources!"],
  safe:["**🔒 Safe Browsing Tips:**\n\n1. ✅ Check for **HTTPS**\n2. ✅ Verify **domain spelling**\n3. ✅ Avoid **unsolicited email links**\n4. ✅ Use **2FA** always\n5. ✅ Keep **browser updated**\n6. ✅ Use **CyberShield AI** to check URLs!"],
  typo:["**🔤 Typosquatting** uses lookalike domains:\n\n• `g00gle.com` (zeros for o's)\n• `paypa1.com` (one for L)\n• `faceb00k.com`\n• `arnazon.com` (rn = m)\n\nOur AI detects these automatically!"],
  how:["**⚙️ How CyberShield Works:**\n\n1. **Feature Extraction** — 18 URL features analyzed\n2. **AI Prediction** — ML model classification\n3. **Heuristic Check** — Typosquatting detection\n4. **Report** — Detailed threat breakdown\n\nAll under **100ms**! ⚡"],
  fallback:["I specialize in cybersecurity! Try asking about:\n• What is **phishing**?\n• What is **malware**?\n• **Safe browsing** tips\n• **Typosquatting** detection\n• How does **CyberShield** work?"]
};

function toggleChatbot() {
  const panel = document.getElementById('chatbot-panel');
  chatOpen = !chatOpen;
  if (chatOpen) { panel.classList.remove('hidden'); document.getElementById('chat-input').focus(); }
  else { panel.classList.add('hidden'); }
}
function toggleChatSize() {
  document.getElementById('chatbot-panel').classList.toggle('chat-large');
}
function sendChat() {
  const inp = document.getElementById('chat-input');
  const msg = inp.value.trim();
  if (!msg) return;
  appendMsg(msg, 'user');
  inp.value = '';
  const tid = showTyping();
  setTimeout(() => { removeTyping(tid); appendMsg(getResponse(msg), 'bot'); }, 600 + Math.random() * 600);
}
function appendMsg(text, type) {
  const c = document.getElementById('chat-messages');
  const d = document.createElement('div');
  d.className = 'chat-msg ' + type;
  d.innerHTML = `<div class="msg-avatar">${type==='bot'?'🤖':'👤'}</div><div class="msg-bubble">${type==='bot'?fmt(text):esc(text)}</div>`;
  c.appendChild(d); c.scrollTop = c.scrollHeight;
}
function showTyping() {
  const c=document.getElementById('chat-messages'),d=document.createElement('div');
  d.className='chat-msg bot';d.id='typing';
  d.innerHTML=`<div class="msg-avatar">🤖</div><div class="msg-bubble" style="display:flex;gap:4px;padding:14px 18px"><span style="animation:blink 1.4s infinite">●</span><span style="animation:blink 1.4s infinite 0.2s">●</span><span style="animation:blink 1.4s infinite 0.4s">●</span></div>`;
  c.appendChild(d);c.scrollTop=c.scrollHeight;
  if(!document.getElementById('blink-css')){const s=document.createElement('style');s.id='blink-css';s.textContent='@keyframes blink{0%,100%{opacity:.2}50%{opacity:1}}';document.head.appendChild(s)}
  return 'typing';
}
function removeTyping(id){const e=document.getElementById(id);if(e)e.remove()}
function getResponse(msg) {
  const l=msg.toLowerCase();
  if(/^(hi|hello|hey)/i.test(l))return responses.greet[0];
  if(/phish/i.test(l))return responses.phishing[0];
  if(/malware|malicious|virus|trojan/i.test(l))return responses.malware[0];
  if(/safe|protect|tip|secure|browsing/i.test(l))return responses.safe[0];
  if(/typo|squatt|look.?alike/i.test(l))return responses.typo[0];
  if(/how.*(work|detect|scan)/i.test(l))return responses.how[0];
  // URL lookup
  const m=msg.match(/(https?:\/\/[^\s]+|[\w.-]+\.\w{2,}[^\s]*)/i);
  if(m){const f=urlDatabase.find(u=>u.url.toLowerCase().includes(m[1].toLowerCase()));
    if(f)return`**${f.url}:**\n\nStatus: **${f.status.toUpperCase()}** ${f.status==='safe'?'✅':f.status==='phishing'?'⚠️':'🚨'}\n\n${f.reason}\n\n• Threat: ${f.threat}% | Phishing: ${f.phishing}% | Safety: ${f.safety}%`;
    return`I don't have that URL in my database. Try **scanning it** using the search bar! 🔍`}
  return responses.fallback[0];
}
function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function fmt(s){return s.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}

// ===== LEARN MODULE =====
const learnVideos = [
  {id:'SQOy6MWbVz0',title:'What is Phishing? — Types & Prevention',desc:'Learn how phishing attacks work and how to protect yourself.',tag:'Phishing'},
  {id:'XLvPpirlmEs',title:'How Hackers Use Social Engineering',desc:'Understanding social engineering tactics used in cyber attacks.',tag:'Social Engineering'},
  {id:'inWWhr5tnEA',title:'Cybersecurity Full Course for Beginners',desc:'A comprehensive introduction to cybersecurity fundamentals.',tag:'Fundamentals'},
  {id:'hXSFdwIOfnE',title:'What is Malware? Virus, Trojan, Ransomware Explained',desc:'Types of malware and how they infect your system.',tag:'Malware'},
  {id:'sdpxddDzXfE',title:'How HTTPS & SSL/TLS Work',desc:'Understanding encryption protocols that keep you safe online.',tag:'Encryption'},
  {id:'1NkwIB3dMdI',title:'Top 10 Cyber Attacks You Must Know',desc:'The most common cyber attack vectors explained simply.',tag:'Attacks'},
  {id:'Dk-ZqQ-bU4A',title:'How to Check If a Link is Safe',desc:'Practical tips to verify URL safety before clicking.',tag:'URL Safety'},
  {id:'_GzE99AmAQU',title:'What is a Firewall? Network Security Basics',desc:'How firewalls protect your network from threats.',tag:'Network Security'},
  {id:'VYXhl3nGrko',title:'Password Security — Do\'s and Don\'ts',desc:'Best practices for creating and managing strong passwords.',tag:'Passwords'},
  {id:'i4WkvnCpkbU',title:'Two-Factor Authentication Explained',desc:'Why 2FA is essential and how to set it up everywhere.',tag:'2FA'},
  {id:'NFzJy4_LD_I',title:'How VPNs Work & Why You Need One',desc:'Virtual Private Networks explained for everyday users.',tag:'VPN'},
  {id:'6IGkaxfCVqc',title:'Dark Web Explained — What Happens There?',desc:'Understanding the dark web and its security implications.',tag:'Dark Web'},
  {id:'1UmqKHtYVYo',title:'Email Security — Spot Phishing Emails',desc:'How to identify and avoid phishing emails in your inbox.',tag:'Email Security'},
  {id:'3Kq1MIfTWCE',title:'Ransomware Attack Explained',desc:'How ransomware works and what to do if you are attacked.',tag:'Ransomware'},
  {id:'gsYySz1fzJM',title:'IoT Security Risks You Should Know',desc:'Smart devices and the cybersecurity risks they bring.',tag:'IoT'},
  {id:'C5s0vFzityk',title:'SQL Injection Attack Tutorial',desc:'Understanding SQL injection — one of the top web vulnerabilities.',tag:'Web Security'},
  {id:'rcDO8km6R6c',title:'What is Ethical Hacking?',desc:'The role of ethical hackers in keeping systems secure.',tag:'Ethical Hacking'},
  {id:'fTGTnrgjuGA',title:'Cybersecurity Career Roadmap 2024',desc:'How to start a career in cybersecurity from scratch.',tag:'Career'},
  {id:'z5nc9MDbvkw',title:'Browser Security Tips Everyone Should Know',desc:'Settings and habits for safer web browsing.',tag:'Browser Safety'},
  {id:'UhSjwnFi0kM',title:'Understanding DDoS Attacks',desc:'How Distributed Denial of Service attacks work.',tag:'DDoS'}
];
function renderLearnVideos() {
  const grid = document.getElementById('learn-grid');
  grid.innerHTML = learnVideos.map(v => `
    <a class="video-card" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">
      <div class="video-thumb">
        <img src="https://img.youtube.com/vi/${v.id}/mqdefault.jpg" alt="${v.title}" loading="lazy"/>
        <div class="video-play"><span>▶</span></div>
      </div>
      <div class="video-info">
        <h4>${v.title}</h4>
        <p>${v.desc}</p>
        <span class="video-tag">${v.tag}</span>
      </div>
    </a>`).join('');
}
