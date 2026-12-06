const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('llm_api_key', 'synthetic-test');
      localStorage.setItem('llm_api_url', 'https://example.invalid/v1');
      localStorage.setItem('llm_model_name', 'mock');
      window.copyFail = false;
      window.copyWrites = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => {
        if (window.copyFail) throw new Error('clipboard denied');
        window.copyWrites.push(text);
      } } });
    });
    const ir = { module_name: 'counter', interface_def: [{ name: 'clk', width: 1, direction: 'input' }, { name: 'count', width: 8, direction: 'output', signed: null }], timing_fsm: { fsm_states: [], fsm_transitions: [] }, constraints: {}, control_data_flow: {} };
    let checks = 0;
    await page.route('**/api/**', route => {
      const url = route.request().url();
      if (url.endsWith('/check-intent')) return route.fulfill({ json: { is_hardware: true } });
      if (url.endsWith('/nl-to-ir')) return route.fulfill({ json: { status: 'success', ir } });
      if (url.endsWith('/static-check')) return route.fulfill({ json: { passed: ++checks > 1, fatals: checks === 1 ? [{ id: 'sign', type: 'fatal', title: '请明确符号类型', description: 'count 未指定符号', suggestions: ['无符号'] }] : [], warnings: [], message: { content: checks === 1 ? '发现一项致命缺陷' : '静态检查全部通过' } } });
      if (url.endsWith('/auto-fix')) { const fixed = structuredClone(ir); fixed.interface_def[1].signed = false; return route.fulfill({ json: { status: 'success', fixed_ir: fixed } }); }
      if (url.endsWith('/generate-rtl')) return route.fulfill({ contentType: 'text/event-stream', body: 'data: ' + JSON.stringify({ content: 'module counter;\n' }) + '\n\ndata: ' + JSON.stringify({ done: true, rtl_code: 'module counter;\nendmodule', module_name: 'counter' }) + '\n\n' });
      return route.fulfill({ json: { status: 'success', is_hardware: true, data: [] } });
    });
    await page.route('**/models', route => route.fulfill({ json: { data: [{ id: 'mock' }] } }));
    await page.goto('http://127.0.0.1:5175/');
    await page.getByRole('link', { name: '配置 API', exact: true }).first().click();
    await page.getByRole('button', { name: '验证并保存', exact: true }).click();
    await page.getByRole('button', { name: '已验证并保存', exact: true }).waitFor();
    await page.getByRole('button', { name: '完成', exact: true }).click();
    await page.getByText('开始使用', { exact: true }).first().click();
    await page.getByPlaceholder('描述硬件需求...').fill('设计一个计数器');
    await page.getByPlaceholder('描述硬件需求...').press('Enter');
    await page.getByText('IR 已生成 · 2 个接口 · 无需状态机 · counter', { exact: true }).waitFor();

    const verify = async (name, matches) => {
      const button = page.getByRole('button', { name, exact: true });
      await page.evaluate(() => { window.copyFail = false; });
      await button.click();
      await button.locator('.copy-draw-check').waitFor();
      assert.match((await page.evaluate(() => window.copyWrites.at(-1))), matches);
      assert.equal(await button.locator('[aria-live]').textContent(), '复制成功');
      await page.evaluate(() => { window.copyFail = true; });
      await button.click();
      await page.waitForFunction(el => el.title.includes('复制失败'), await button.elementHandle());
      assert.equal(await button.locator('.copy-draw-check').count(), 0);
      assert.match(await button.locator('[aria-live]').textContent(), /复制失败/);
      console.log(name + ': success and failure verified');
    };
    await verify('复制 Hardware IR', /"module_name":\s*"counter"/);
    await page.getByRole('button', { name: '检查', exact: true }).click();
    await page.getByText('请明确符号类型', { exact: true }).first().waitFor();
    await verify('复制警告内容', /请明确符号类型/);
    await page.getByRole('radio').first().check();
    await page.getByRole('button', { name: '✅ 提交回答，AI 自动修复', exact: true }).click();
    await page.getByRole('region', { name: 'AI 修复变更' }).waitFor();
    await page.getByRole('button', { name: '再次检查', exact: true }).click();
    await page.getByText('上次修复·已验证 · 1 项变更', { exact: true }).waitFor();
    await page.getByRole('button', { name: '生成RTL', exact: true }).click();
    await page.getByText('RTL 代码已生成', { exact: true }).waitFor();
    await verify('复制代码', /module counter;\nendmodule/);
    assert.deepEqual(errors, []);
    console.log('Workspace clipboard golden path passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
