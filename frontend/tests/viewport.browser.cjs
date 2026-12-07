const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
 const page = await browser.newPage({ viewport: { width: 2000, height: 1070 } });
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 try {
  await page.addInitScript(() => { localStorage.setItem('llm_api_key','synthetic-test'); localStorage.setItem('llm_api_url','https://example.invalid/v1'); localStorage.setItem('llm_model_name','mock'); });
  const ir = { module_name:'counter', interface_def:Array.from({length:35},(_,i)=>({name:`signal_${i}`,width:8,direction:'input'})), timing_fsm:{fsm_states:[],fsm_transitions:[]}, constraints:{}, control_data_flow:{}, notes:'长内容'.repeat(200) };
  await page.route('**/api/**', r => { const u=r.request().url(); if(u.endsWith('/nl-to-ir')) return r.fulfill({json:{status:'success',ir}}); if(u.endsWith('/check-intent')) return r.fulfill({json:{is_hardware:true}}); if(u.endsWith('/chat')) return r.fulfill({contentType:'text/event-stream',body:'data: {"content":"计数器说明。"}\n\n'}); if(u.endsWith('/storage/config')) return r.fulfill({json:{root:'C:\\test',root_id:'a'.repeat(64)}}); if(u.endsWith('/storage/sessions')) return r.fulfill({json:{path:'C:\\test\\saved'}}); return r.fulfill({json:{status:'success',data:[]}}); });
  await page.route('**/models',r=>r.fulfill({json:{data:[{id:'mock'}]}}));
  await page.goto('http://127.0.0.1:5175/');
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  await page.getByRole('link',{name:'配置 API',exact:true}).first().click(); await page.getByRole('button',{name:'验证并保存',exact:true}).click(); await page.getByRole('button',{name:'已验证并保存',exact:true}).waitFor(); await page.getByRole('button',{name:'完成',exact:true}).click(); await page.getByText('开始使用',{exact:true}).first().click();
  await page.locator('.workspace-shell').waitFor();
  const assertFrame = async label => {
   await page.waitForTimeout(650);
   const metrics = await page.evaluate(() => {
    const elements=['html','body','#root','.workspace-viewport','.workspace-shell','aside','main','.workspace-conversation'];
    const boxes=Object.fromEntries(elements.map(selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect(); return [selector,{left:r.left,right:r.right,top:r.top,bottom:r.bottom,scrollLeft:e.scrollLeft,scrollTop:e.scrollTop,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,display:getComputedStyle(e).display}];}));
    const logo=document.querySelector('aside img'),r=logo.getBoundingClientRect();
    return {w:innerWidth,h:innerHeight,boxes,logo:{left:r.left,top:r.top,loaded:logo.complete&&logo.naturalWidth>0,visible:logo.parentElement.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))},frames:window.frames.length,ir:!!document.querySelector('.workspace-ir-panel')};
   });
   console.log(label,JSON.stringify({w:metrics.w,h:metrics.h,sidebar:metrics.boxes.aside,conversation:metrics.boxes['.workspace-conversation'],logo:metrics.logo,ir:metrics.ir}));
   for(const selector of ['html','body','#root','.workspace-viewport','.workspace-shell','main']) assert.equal(metrics.boxes[selector].scrollLeft,0,`${label}: ${selector} must not pan horizontally`);
   assert.equal(metrics.frames,0); assert.ok(metrics.boxes.aside.left>=0,`${label}: sidebar clipped`);
   assert.ok(metrics.logo.loaded&&metrics.logo.visible&&metrics.logo.left>=0&&metrics.logo.top>=0,`${label}: header logo must be visible`);
   assert.ok(Math.abs(metrics.boxes['.workspace-shell'].right-metrics.w)<=1,`${label}: shell must fill viewport`);
   assert.ok(metrics.boxes['.workspace-shell'].bottom<=metrics.h+1);
   if(!metrics.ir) assert.ok(Math.abs(metrics.boxes['.workspace-conversation'].right-(metrics.w-14))<=1,`${label}: closed IR must not reserve panel width`);
  };
  const exerciseAssistant = async () => {
   await page.getByRole('button',{name:'打开 AI 助手',exact:true}).click();
   const question=page.getByPlaceholder('输入问题...  Enter 发送 / Shift+Enter 换行');
   await question.fill('解释计数器'); await question.press('Enter'); await page.waitForTimeout(400);
   await page.locator('.workspace-viewport > .fixed.top-0.right-0 button').first().click();
  };
  await assertFrame('welcome'); await page.screenshot({path:'tests/viewport-welcome-fixed.png',fullPage:true});
  await page.getByRole('button',{name:'新建项目',exact:true}).click(); await page.getByRole('button',{name:'取消',exact:true}).click(); await assertFrame('cancel-project');
  await page.getByRole('button',{name:'新建项目',exact:true}).click(); await page.getByRole('button',{name:'暂不新建 / 选择文件夹，开始临时会话',exact:true}).click(); await assertFrame('temporary');
  await exerciseAssistant(); await assertFrame('assistant-closed');
  await page.getByTitle('展开 IR 面板',{exact:true}).click(); await assertFrame('empty-ir-open'); await page.getByTitle('折叠 IR 面板',{exact:true}).click(); await assertFrame('empty-ir-closed');
  const input=page.getByPlaceholder('描述硬件需求...'); await input.fill(('设计计数器与输入输出。\n').repeat(120)); await input.focus(); await input.evaluate(e=>e.scrollIntoView({block:'center'})); await assertFrame('long-input-focus'); await input.press('Enter'); await page.getByText(/IR 已生成/).waitFor();
  await page.getByRole('button',{name:'导出 Hardware IR'}).click(); await page.getByRole('menuitem',{name:'导出 Hardware IR JSON'}).click(); await page.getByRole('button',{name:'继续后端默认保存'}).click(); await page.getByText(/已保存至/).waitFor();
  const check = async label => {
   await assertFrame(label);
   const metrics=await page.evaluate(()=>{const root=document.scrollingElement,conversation=document.querySelector('.workspace-conversation'),list=conversation.querySelector('.overflow-y-auto'),ir=document.querySelector('[data-ir-target="interface_def"]').parentElement,input=conversation.querySelector('textarea'),r=input.getBoundingClientRect();return {h:innerHeight,scrollHeight:root.scrollHeight,clientHeight:root.clientHeight,input:{top:r.top,bottom:r.bottom},listScroll:list.scrollHeight-list.clientHeight,irScroll:ir.scrollHeight-ir.clientHeight};});
   assert.ok(metrics.scrollHeight<=metrics.clientHeight,'document must not scroll'); assert.ok(metrics.input.top>=0&&metrics.input.bottom<=metrics.h); assert.ok(metrics.listScroll>0&&metrics.irScroll>0);
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight)); await page.mouse.move(20,200); await page.mouse.wheel(0,4000); await page.waitForTimeout(200); assert.equal(await page.evaluate(()=>scrollY),0);
   const list=page.locator('.workspace-conversation > .overflow-y-auto'),panel=page.locator('[data-ir-target="interface_def"]').locator('..'); await list.evaluate(e=>e.scrollTop=0); await panel.evaluate(e=>e.scrollTop=0); await list.evaluate(e=>e.scrollTop=e.scrollHeight); assert.ok(await list.evaluate(e=>e.scrollTop)>0); assert.equal(await panel.evaluate(e=>e.scrollTop),0); await panel.evaluate(e=>e.scrollTop=e.scrollHeight); assert.ok(await panel.evaluate(e=>e.scrollTop)>0); assert.ok(await list.evaluate(e=>e.scrollTop)>0);
   await page.locator('[data-ir-target="exception_logic"]').focus(); await page.locator('.workspace-ir-panel tr[data-ir-target]').first().evaluate(e=>{e.classList.add('ir-navigation-highlight');e.scrollIntoView({behavior:'smooth',block:'center'});}); await assertFrame(`${label}-focus-highlight`);
   await page.getByTitle('折叠 IR 面板',{exact:true}).click(); await assertFrame(`${label}-ir-closed`); await page.getByTitle('展开 IR 面板',{exact:true}).click();
   await page.screenshot({path:`tests/viewport-${label}.png`,fullPage:true});
  };
  await check('desktop'); await exerciseAssistant(); await assertFrame('assistant-after-ir');
  for(const [label,size] of [['zoom-viewport',{width:1600,height:856}],['zoom150-viewport',{width:1333,height:713}]]) {await page.setViewportSize(size);await check(label);}
  await page.getByTitle('折叠侧边栏').click(); await page.setViewportSize({width:390,height:844}); await check('mobile'); await page.setViewportSize({width:1280,height:600}); await check('short');
  await page.evaluate(()=>document.documentElement.classList.add('dark')); await check('dark');
  assert.deepEqual(errors,[]); console.log('viewport regression passed; zoom125/150 are equivalent CSS viewport simulations, not actual browser zoom');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
