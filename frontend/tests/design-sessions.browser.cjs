const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
 const page = await browser.newPage({viewport:{width:1600,height:1000}});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('dialog',d=>d.accept());
 let hold='', release; let saves=0, fatalCheck=false;
 const ir={module_name:'counterA',interface_def:[{name:'clk',width:1,direction:'input'},{name:'count',width:8,direction:'output',signed:false}],timing_fsm:{fsm_states:[],fsm_transitions:[]},constraints:{},control_data_flow:{}};
 await page.addInitScript(()=>{localStorage.setItem('llm_api_key','synthetic-test');localStorage.setItem('llm_api_url','https://example.invalid/v1');localStorage.setItem('llm_model_name','mock');});
 await page.route('**/api/**', async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith(hold) && hold) await new Promise(r=>{release=r;});
  if(path.endsWith('/check-intent')) return route.fulfill({json:{is_hardware:true}}).catch(()=>{});
  if(path.endsWith('/nl-to-ir')) return route.fulfill({json:{status:'success',ir}}).catch(()=>{});
  if(path.endsWith('/static-check')) return route.fulfill({json:fatalCheck ? {passed:false,fatals:[{id:'sign',type:'fatal',title:'请明确符号类型',description:'count 需要确认符号',suggestions:['无符号']}],warnings:[]} : {passed:true,fatals:[],warnings:[]}}).catch(()=>{});
  if(path.endsWith('/auto-fix')) { const fixed=structuredClone(ir);fixed.interface_def[1].width=16; return route.fulfill({json:{status:'success',fixed_ir:fixed}}).catch(()=>{}); }
  if(path.endsWith('/generate-rtl')) return route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({done:true,rtl_code:'module counterA; endmodule'})+'\n\n'}).catch(()=>{});
  if(path.endsWith('/generate-tb')) return route.fulfill({json:{status:'success',tb_code:'module counterA_tb; endmodule'}}).catch(()=>{});
  if(path.endsWith('/generate-direct-rtl')) return route.fulfill({json:{status:'success',rtl_code:'module directB; endmodule'}}).catch(()=>{});
  if(path.endsWith('/storage/sessions')) {saves++; return route.fulfill({json:{path:'mock-only'}});}
  if(path.endsWith('/storage/config')) return route.fulfill({json:{root_id:'mock',path:'mock-only'}});
  return route.fulfill({json:{data:[],status:'success'}});
 });
 await page.route('**/models',r=>r.fulfill({json:{data:[{id:'mock'}]}}));
 async function enter(){await page.getByRole('link',{name:'配置 API',exact:true}).first().click();await page.getByRole('button',{name:'验证并保存',exact:true}).click();await page.getByRole('button',{name:'已验证并保存',exact:true}).waitFor();await page.getByRole('button',{name:'完成',exact:true}).click();await page.getByText('开始使用',{exact:true}).first().click();await page.getByPlaceholder('描述硬件需求...').waitFor();}
 async function temporary(){await page.getByRole('button',{name:'新建项目',exact:true}).click();await page.getByRole('button',{name:'暂不新建 / 选择文件夹，开始临时会话',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByText('请输入您的硬件设计需求',{exact:true}).waitFor();}
 async function records(){return page.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('nexus_design_sessions_v1');req.onsuccess=()=>{const r=req.result.transaction('sessions').objectStore('sessions').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);};}));}
 await page.goto('http://127.0.0.1:5175/');await enter();
 await page.getByPlaceholder('描述硬件需求...').fill('设计计数器A');await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();
 await page.getByRole('button',{name:'检查',exact:true}).click();await page.getByText('当前 IR 通过，可生成 RTL。').waitFor();await page.getByRole('button',{name:'生成RTL',exact:true}).click();await page.getByText('RTL 代码已生成',{exact:true}).waitFor();await page.getByRole('button',{name:'生成TB',exact:true}).click();await page.getByText('Testbench 已生成',{exact:true}).waitFor();
 await page.waitForTimeout(350);const a=(await records()).find(r=>r.snapshot?.rtlCode);assert.ok(a); const saved=saves;
 const savedPreview=(await records()).find(row=>row.sessionId===a.sessionId);assert.ok(savedPreview.snapshot?.messages?.some(message=>message.content==='设计计数器A'),'session timeline snapshot persisted');
 await page.locator('.workspace-project-row .workspace-project').filter({hasText:savedPreview.name}).click();
 await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();await page.getByText('Testbench 已生成',{exact:true}).waitFor();
 assert.equal(await page.locator('input[aria-label="if-2 位宽"]').inputValue(),'8');await page.screenshot({path:'tests/session-click-restores-snapshot.png'});
 await page.screenshot({path:'tests/session-a-restorable.png'});
 await temporary();assert.equal(await page.locator('[data-event]').count(),0);
 await page.getByPlaceholder('描述硬件需求...').fill('draft B');await page.waitForTimeout(350);
 const b=(await records()).find(r=>r.snapshot?.workspaceUI?.input==='draft B');assert.ok(b, 'draft B persisted');
 await page.locator('.workspace-project-row .workspace-project').filter({hasText:a.name}).click();await page.getByText('Testbench 已生成',{exact:true}).waitFor();assert.equal(saves,saved);assert.equal(await page.getByRole('button',{name:'生成TB',exact:true}).count(),0);
 await page.reload();await enter();await page.getByText('Testbench 已生成',{exact:true}).waitFor();assert.equal(saves,saved);
 await page.locator('.workspace-project-row .workspace-project').filter({hasText:b.name}).click();assert.equal(await page.getByPlaceholder('描述硬件需求...').inputValue(),'draft B');
 await page.getByRole('button',{name:'生成模式：Nexus 流程',exact:true}).click();await page.getByRole('menuitemradio',{name:/直接 RTL/}).click();await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('直接 RTL 已生成',{exact:true}).waitFor();
 await page.locator('.workspace-project-row .workspace-project').filter({hasText:a.name}).click();await page.getByText('Testbench 已生成',{exact:true}).waitFor();assert.equal(await page.getByText('直接 RTL 已生成',{exact:true}).count(),0);
 for (const endpoint of ['/check-intent','/nl-to-ir','/generate-direct-rtl']) {
  await temporary();hold=endpoint;release=null;
  if(endpoint==='/generate-direct-rtl'){await page.getByRole('button',{name:'生成模式：Nexus 流程',exact:true}).click();await page.getByRole('menuitemradio',{name:/直接 RTL/}).click();}
  await page.getByPlaceholder('描述硬件需求...').fill('slow old session');await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.waitForFunction(()=>document.querySelector('[data-status="pending"]'));
  await page.waitForTimeout(100);await temporary();hold='';release?.();await page.waitForTimeout(250);assert.equal(await page.locator('[data-event]').count(),0);
  await page.getByPlaceholder('描述硬件需求...').fill('new independent request');await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();
 }
 for (const endpoint of ['/static-check','/generate-rtl','/generate-tb']) {
  await temporary(); await page.getByPlaceholder('描述硬件需求...').fill('slow design '+endpoint);await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();
  if(endpoint!=='/static-check' && endpoint!=='/auto-fix'){await page.getByRole('button',{name:'检查',exact:true}).click();await page.getByText('当前 IR 通过，可生成 RTL。').waitFor();}
  if(endpoint==='/generate-tb'){await page.getByRole('button',{name:'生成RTL',exact:true}).click();await page.getByText('RTL 代码已生成',{exact:true}).waitFor();}

  hold=endpoint;release=null;await page.getByRole('button',{name:endpoint==='/static-check'?'检查':endpoint==='/generate-rtl'?'生成RTL':'生成TB',exact:true}).click();await page.waitForTimeout(120);await temporary();hold='';release?.();await page.waitForTimeout(200);assert.equal(await page.locator('[data-event]').count(),0);
 }
 for (const mode of ['card','global']) {
  await temporary();await page.getByPlaceholder('描述硬件需求...').fill('slow fix '+mode);await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();fatalCheck=true;
  await page.getByRole('button',{name:'检查',exact:true}).click();await page.getByText('请明确符号类型',{exact:true}).first().waitFor();hold='/auto-fix';release=null;
  if(mode==='card'){await page.getByRole('radio').first().check();await page.getByRole('button',{name:'✅ 提交回答，AI 自动修复',exact:true}).click();} else await page.getByRole('button',{name:'自动修复全部',exact:true}).click();
  await page.waitForTimeout(120);assert.ok(release,'repair request reached mock route');await temporary();hold='';fatalCheck=false;release();await page.waitForTimeout(200);assert.equal(await page.locator('[data-event]').count(),0);assert.equal(await page.getByRole('region',{name:'AI 修复变更'}).count(),0);
  await page.getByPlaceholder('描述硬件需求...').fill('independent after '+mode);await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counterA',{exact:true}).waitFor();assert.equal(await page.getByLabel('if-2 位宽').inputValue(),'8');
 }
 await temporary();await page.getByPlaceholder('描述硬件需求...').fill('current survives IDB failure');
 await page.evaluate(()=>{window.originalTransaction=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(){throw new Error('mock storage unavailable');};});
 await page.getByRole('button',{name:'新建项目',exact:true}).click();await page.getByRole('button',{name:'暂不新建 / 选择文件夹，开始临时会话',exact:true}).click();await page.locator('[role="alert"]').filter({hasText:'会话切换未完成'}).waitFor();await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(await page.getByPlaceholder('描述硬件需求...').inputValue(),'current survives IDB failure');
 await page.evaluate(()=>{IDBDatabase.prototype.transaction=window.originalTransaction;});
 await temporary();await page.getByRole('button',{name:'生成模式：Nexus 流程',exact:true}).click();await page.getByRole('menuitemradio',{name:/直接 RTL/}).click();await page.getByPlaceholder('描述硬件需求...').fill('export binding design');await page.getByPlaceholder('描述硬件需求...').press('Enter');await page.getByText('直接 RTL 已生成',{exact:true}).waitFor();
 await page.evaluate(async()=>{const root=await navigator.storage.getDirectory();window.sessionTestRoot=root;window.showDirectoryPicker=async()=>root;});
 await page.waitForTimeout(300);const beforeBind=(await records()).find(r=>r.snapshot?.messages?.some(m=>m.content==='export binding design'));
 await page.getByRole('button',{name:'下载代码',exact:true}).click();await page.getByRole('button',{name:'创建项目并保存',exact:true}).click();await page.getByLabel('项目名称',{exact:true}).fill('same_name');await page.getByRole('button',{name:'浏览…',exact:true}).click();await page.getByRole('button',{name:'创建项目',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByText('直接 RTL 已生成',{exact:true}).waitFor();
 const bound=(await records()).find(r=>r.project?.name==='same_name');assert.equal(bound.sessionId,beforeBind.sessionId);assert.match(bound.snapshot.rtlCode,/directB/);
 await temporary();await page.evaluate(async()=>{window.showDirectoryPicker=async()=>window.sessionTestRoot.getDirectoryHandle('same_name');});await page.getByRole('button',{name:'打开已有项目',exact:true}).click();await page.waitForTimeout(300);await page.getByText('直接 RTL 已生成',{exact:true}).waitFor();
 await page.locator('.workspace-project-row').filter({has:page.getByRole('button',{name:'从最近项目移除 same_name',exact:true})}).hover();await page.getByRole('button',{name:'从最近项目移除 same_name',exact:true}).click();assert.equal(await page.locator('.workspace-project-row .workspace-project').filter({hasText:'same_name'}).count(),0);assert.ok(await page.evaluate(async()=>Boolean(await (await window.sessionTestRoot.getDirectoryHandle('same_name')).getFileHandle('nexusrtl.project.json'))));
 await temporary();await page.evaluate(async()=>{const second=await window.sessionTestRoot.getDirectoryHandle('other_parent',{create:true});window.showDirectoryPicker=async()=>second;});await page.getByRole('button',{name:'新建项目',exact:true}).click();await page.getByLabel('项目名称',{exact:true}).fill('same_name');await page.getByRole('button',{name:'浏览…',exact:true}).click();await page.getByRole('button',{name:'创建项目',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(await page.locator('[data-event]').count(),0);assert.equal((await records()).filter(r=>r.project?.name==='same_name').length,2);
 await page.evaluate(async()=>{const root=await navigator.storage.getDirectory();const legacy=await root.getDirectoryHandle('legacy_project',{create:true});const manifest=await legacy.getFileHandle('nexusrtl.project.json',{create:true});const writer=await manifest.createWritable();await writer.write(JSON.stringify({name:'legacy_project',version:1}));await writer.close();window.showDirectoryPicker=async()=>legacy;});
 await page.getByRole('button',{name:'打开已有项目',exact:true}).click();await page.getByText('此文件夹没有本地会话历史，已打开空白会话；磁盘项目仅保存代码文件。',{exact:true}).waitFor();assert.equal(await page.locator('[data-event]').count(),0);assert.equal(await page.getByPlaceholder('描述硬件需求...').inputValue(),'');
 await page.screenshot({path:'tests/session-isolation.png'});
 const all=await records();assert.ok(!JSON.stringify(all.map(r=>r.snapshot)).includes('synthetic-test'));assert.ok(!JSON.stringify(all.map(r=>r.snapshot)).includes('saveDestination'));
 await page.waitForTimeout(350);await page.evaluate(()=>new Promise(resolve=>{localStorage.setItem('nexus_project_history_v1',JSON.stringify({version:1,activePath:'legacy/location',projects:[{name:'metadata_only',path:'legacy/location',updated:'旧记录'}]}));const request=indexedDB.open('nexus_design_sessions_v1');request.onsuccess=()=>{const tx=request.result.transaction(['sessions','meta'],'readwrite');tx.objectStore('sessions').clear();tx.objectStore('meta').clear();tx.oncomplete=resolve;};}));
 await page.reload();await enter();await page.locator('.workspace-project-row .workspace-project').filter({hasText:'metadata_only'}).click();await page.getByText('此项目没有本地对话历史，已打开空白会话。磁盘代码文件不包含完整对话。',{exact:true}).waitFor();assert.equal(await page.locator('[data-event]').count(),0);assert.equal(await page.getByPlaceholder('描述硬件需求...').inputValue(),'');
 assert.deepEqual(errors,[]);console.log('Session browser golden path passed: independent artifacts and drafts, blank new, recent/refresh restore, no autosave replay, delayed intent/NL/direct/check/RTL/TB/card-fix/global-fix isolation, IDB failure preservation, export binding, same-name directories, hidden recents preserve disk, legacy manifest and metadata blank fallback');
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
