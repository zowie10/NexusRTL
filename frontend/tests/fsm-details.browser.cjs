const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
 try {
 const page = await browser.newPage({viewport:{width:1600,height:1100}});
 const errors=[]; page.on('pageerror', e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('llm_api_key','synthetic-test'); localStorage.setItem('llm_api_url','https://example.invalid/v1');localStorage.setItem('llm_model_name','mock');});
 const names=['WAIT_ZERO','SEEN_ZERO','SEEN_01','PULSE_END'];
 const ir={module_name:'pulse_detect',interface_def:[{name:'data_in',width:1,direction:'input'},{name:'data_out',width:1,direction:'output',registered:false}],timing_fsm:{initial_state:'WAIT_ZERO',initial_state_source_type:'explicit',clock_name:'',reset_name:'',fsm_states:names.map((name,i)=>({name,outputs:[{signal_name:'data_out',value:String(i===3?1:0)}],default_transition:['WAIT_ZERO','SEEN_ZERO','WAIT_ZERO','SEEN_ZERO'][i]})),fsm_transitions:names.map((name,i)=>({from_state:name,to_state:['SEEN_ZERO','SEEN_01','PULSE_END','SEEN_01'][i],condition:`data_in == ${i%2}`}))},constraints:{reset_behavior:'async_active_low',reset_value:''},control_data_flow:{trigger_sources:[{signal_name:'data_out',logic_description:'state output'}]}};
 if (process.env.NON_FSM) ir.timing_fsm = { fsm_states: [], fsm_transitions: [] };
 if (process.env.NAVIGATION) { ir.module_name = ''; ir.interface_def[0].name = 'a'; }
 const defects = process.env.NAVIGATION ? [
   {id:'module-missing',type:'fatal',title:'模块名缺失',related_field:'module_name'},
   {id:'interface-width',type:'warning',title:'接口定位',related_field:'interface_def[a].width'},
   {id:'unknown',type:'warning',title:'未知字段',related_field:'unknown'},
   {id:'state',type:'warning',title:'状态定位',related_field:'timing_fsm.fsm_states[PULSE_END]'},
   {id:'transition',type:'warning',title:'转移定位',related_field:'timing_fsm.fsm_transitions[3].condition'},
 ] : [];
 let checked;
 await page.route('**/api/**',r=>{const url=r.request().url(); if(url.endsWith('/nl-to-ir'))return r.fulfill({json:{status:'success',ir,message:{content:'FSM extracted'}}});if(url.endsWith('/static-check')){checked=r.request().postDataJSON().ir;return r.fulfill({json:{status:'success',passed:!process.env.NAVIGATION,fatals:defects.filter(d=>d.type==='fatal'),warnings:defects.filter(d=>d.type==='warning'),message:{content:'checked'}}});} return r.fulfill({json:{status:'success',is_hardware:true,data:[]}});});
 await page.goto('http://127.0.0.1:5175/');
 await page.route('**/models', r=>r.fulfill({json:{data:[{id:'mock'}]}}));
 await page.getByRole('link',{name:'配置 API',exact:true}).first().click();
 await page.getByRole('button',{name:'验证并保存',exact:true}).click();
 await page.getByRole('button',{name:'已验证并保存',exact:true}).waitFor();
 await page.getByRole('button',{name:'完成',exact:true}).click();
 await page.getByText('开始使用',{exact:true}).first().click();
 await page.getByPlaceholder('描述硬件需求...').fill('FSM pulse_detect');
 await page.getByPlaceholder('描述硬件需求...').press('Enter');
 await page.getByText(/IR 已生成 · 2 个接口/).waitFor();
 await page.waitForTimeout(200);
 if (await page.getByTitle('展开 IR 面板').count()) await page.getByTitle('展开 IR 面板').click();
 if (process.env.NON_FSM) {
   assert.equal(await page.getByRole('region',{name:'FSM 详细规格'}).count(),0);
   await page.getByText('无需状态机',{exact:true}).waitFor();
   await page.screenshot({path:'../docs/reports/non-fsm-browser.png',fullPage:true});
   console.log('Non-FSM empty state passed'); return;
 }
 await page.getByLabel('FSM 初始状态',{exact:true}).waitFor();
 if (process.env.NAVIGATION) {
   await page.getByRole('button',{name:'检查',exact:true}).first().click();
   const jump = title => page.getByRole('button').filter({has:page.getByText(title,{exact:true})}).getByTitle('跳转到 IR 编辑器');
   const highlighted = () => page.locator('[data-ir-target]').evaluateAll(els => els.filter(el => el.classList.contains('!bg-amber-500/20')).map(el => el.dataset.irTarget));
   await page.locator('[data-ir-target="module_name"]').evaluate(el => el.parentElement.scrollTop = el.parentElement.scrollHeight);
   await jump('模块名缺失').click(); await page.waitForTimeout(400);
   assert.deepEqual(await highlighted(), ['module_name']);
   const background = await page.locator('[data-ir-target="module_name"]').evaluate(el => getComputedStyle(el).backgroundColor);
   assert.notEqual(background, 'rgba(0, 0, 0, 0)'); assert.match(background, /245.*158.*11|251.*191.*36/);
   const box = await page.getByLabel('模块名',{exact:true}).boundingBox(); assert.ok(box.y > 0 && box.y < 1100);
   await page.screenshot({path:'../docs/reports/ir-navigation-module-browser.png',fullPage:true});
   await page.waitForTimeout(1600); await jump('模块名缺失').click(); await page.waitForTimeout(1600);
   assert.deepEqual(await highlighted(), ['module_name']);
   await page.waitForTimeout(1550); assert.deepEqual(await highlighted(), []);
   for (const [title,target] of [['接口定位','if-1'],['状态定位','fsm-state-3'],['转移定位','fsm-transition-3']]) {
     await jump(title).click(); await page.waitForTimeout(150); assert.deepEqual(await highlighted(), [target]);
   }
   await jump('未知字段').click(); await page.waitForTimeout(100); assert.deepEqual(await highlighted(), []);
   await page.getByTitle('折叠 IR 面板').click(); await jump('模块名缺失').click(); await page.waitForTimeout(150);
   assert.deepEqual(await highlighted(), ['module_name']);
   assert.deepEqual(errors,[]); console.log('IR navigation defect jumps, precise scroll, repeat timer, unknown and collapsed panel passed'); return;
 }
 assert.equal(await page.getByLabel('模块名',{exact:true}).inputValue(),'pulse_detect');
 assert.equal(await page.getByLabel('FSM 初始状态',{exact:true}).inputValue(),'WAIT_ZERO');
 assert.equal(await page.getByLabel('PULSE_END data_out 输出值',{exact:true}).inputValue(),'1');
 await page.getByLabel('模块名',{exact:true}).fill('pulse_edited');
 await page.getByLabel('PULSE_END data_out 输出值',{exact:true}).fill("1'b1");
 await page.getByRole('button',{name:'检查',exact:true}).first().click();
 await page.waitForTimeout(300);
 assert.equal(checked.module_name,'pulse_edited');assert.equal(checked.timing_fsm.fsm_states[3].outputs[0].value,"1'b1");assert.equal(checked.interface_def[1].registered,false);
 await page.screenshot({path:'../docs/reports/fsm-details-browser.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('FSM browser golden path passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
