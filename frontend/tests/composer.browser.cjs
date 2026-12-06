const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const specPath = process.env.SPEC_PATH || 'D:/SIT/LLM FSM sit/dataset/by_dataset/RTLLM/NL_FSM/RTLLM_pulse_detect/spec.txt';
const spec = fs.readFileSync(specPath, 'utf8');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('theme', 'light');
      localStorage.setItem('llm_api_key', 'synthetic-test');
      localStorage.setItem('llm_api_url', 'https://example.invalid/v1');
      localStorage.setItem('llm_model_name', 'mock');
      window.SpeechRecognition = class {
        start() { this.onresult({ results: [[{ transcript: '语音测试' }]] }); this.onend(); }
      };
    });
    let requests = 0;
    await page.route('**/api/**', route => {
      if (route.request().url().endsWith('/nl-to-ir')) { requests++; return route.fulfill({ json: { status: 'error', error_detail: 'mock retry enabled' } }); }
      return route.fulfill({ json: { status: 'success', is_hardware: true, data: [] } });
    });
    await page.route('**/models', route => route.fulfill({ json: { data: [{ id: 'mock' }] } }));
    await page.goto('http://127.0.0.1:5175/');
    await page.getByRole('link', { name: '配置 API', exact: true }).first().click();
    await page.getByRole('button', { name: '验证并保存', exact: true }).click();
    await page.getByRole('button', { name: '已验证并保存', exact: true }).waitFor();
    await page.getByRole('button', { name: '完成', exact: true }).click();
    await page.getByText('开始使用', { exact: true }).first().click();
    const textarea = page.getByPlaceholder('描述硬件需求...');
    const verifyLayout = async label => {
      const geometry = await textarea.evaluate(el => {
        const t = el.getBoundingClientRect(), bar = el.parentElement.querySelector('.workspace-composer-toolbar').getBoundingClientRect();
        return { width: t.width, body: el.parentElement.clientWidth, bottom: t.bottom, toolbar: bar.top, height: t.height, max: parseFloat(getComputedStyle(el).maxHeight), scroll: el.scrollHeight, client: el.clientHeight, right: bar.right, viewport: innerWidth };
      });
      assert.ok(geometry.width > geometry.body * .85, `${label}: full width`);
      assert.ok(geometry.toolbar >= geometry.bottom, `${label}: toolbar below text`);
      assert.ok(geometry.height <= geometry.max + 1, `${label}: height capped`);
      assert.ok(geometry.scroll > geometry.client, `${label}: internally scrollable`);
      assert.ok(geometry.right <= geometry.viewport, `${label}: toolbar contained`);
      const send = await page.getByRole('button', { name: '发送需求', exact: true }).boundingBox();
      assert.ok(send.x + send.width <= geometry.right + 1, `${label}: send button contained`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      console.log(label, geometry);
    };
    await textarea.waitFor();
    await page.getByLabel('提示词文件', { exact: true }).setInputFiles(specPath);
    await page.getByText(/已导入 spec.txt/).waitFor();
    assert.equal((await textarea.inputValue()).trim(), spec.trim());
    await verifyLayout('welcome desktop');
    await page.screenshot({ path: 'tests/composer-welcome-desktop.png' });
    await textarea.press('Control+End'); await textarea.press('Shift+Enter'); await textarea.pressSequentially('cursor tail');
    assert.ok((await textarea.inputValue()).endsWith('\ncursor tail'));
    assert.ok(await textarea.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 5));
    await page.getByRole('button', { name: '语音输入', exact: true }).click();
    assert.ok((await textarea.inputValue()).endsWith('语音测试'));
    await page.getByRole('button', { name: '生成模式：Nexus 流程', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /直接 RTL/ }).click();
    await page.getByRole('button', { name: '生成模式：直接 RTL', exact: true }).click();
    await page.getByRole('menuitemradio', { name: /Nexus 流程/ }).click();
    await page.getByRole('button', { name: '打开 AI 助手', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: '打开 AI 助手', exact: true }).getAttribute('aria-expanded'), 'true');
    await page.locator('button').filter({ has: page.locator('.lucide-x') }).last().click();
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTitle('折叠侧边栏', { exact: true }).click();
    await page.waitForTimeout(600);
    assert.ok((await textarea.boundingBox()).width > 240);
    await verifyLayout('welcome mobile');
    await page.screenshot({ path: 'tests/composer-welcome-mobile.png' });
    await page.setViewportSize({ width: 1440, height: 960 });
    await textarea.fill(spec); await textarea.press('Enter');
    await page.locator('[data-event="progress"][data-status="error"]').waitFor();
    assert.equal(requests, 1);
    await textarea.fill(spec);
    await verifyLayout('conversation desktop');
    await page.screenshot({ path: 'tests/composer-conversation-light.png' });
    const colors = async () => page.locator('.workspace-assistant-bubble, .workspace-conversation .workflow-message').evaluateAll(elements => elements.map(el => getComputedStyle(el).backgroundColor));
    const light = await colors(); assert.ok(light.length >= 2); assert.equal(new Set(light).size, 1);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '切换夜间模式', exact: true }).click();
    await page.waitForTimeout(550);
    const dark = await colors(); assert.equal(new Set(dark).size, 1); assert.notEqual(dark[0], light[0]);
    await page.screenshot({ path: 'tests/composer-conversation-dark.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await verifyLayout('conversation mobile');
    await page.screenshot({ path: 'tests/composer-conversation-mobile.png' });
    await page.getByLabel('提示词文件', { exact: true }).setInputFiles(specPath);
    await page.getByText(/已导入 spec.txt/).waitFor();
    assert.ok((await textarea.inputValue()).length > spec.length);
    assert.deepEqual(errors, []);
    console.log('Composer long input, import, Enter/ShiftEnter, mode, assistant, voice, caret, mobile and theme colors passed', { light, dark });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
