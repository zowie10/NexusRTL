/* Run against local Vite. Only synthetic credentials are used; all API calls are intercepted. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    const requests = [];
    let testStatus = 200;
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('llm_api_key', 'synthetic-test-key');
      localStorage.setItem('llm_api_url', 'https://api.deepseek.com/v1');
      localStorage.setItem('llm_model_name', 'deepseek-chat');
      localStorage.setItem('llm_api_protocol', 'chat_completions');
    });
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname.startsWith('/api/')) {
        const body = request.postDataJSON();
        requests.push({ url: url.pathname, body });
        if (url.pathname === '/api/models') return route.fulfill({ json: { data: [{ id: 'synthetic-model' }] } });
        if (url.pathname === '/api/test-connection') return route.fulfill({ status: testStatus, json: testStatus === 200 ? { success: true } : { success: false, error: 'Synthetic authentication failure' } });
        return route.fulfill({ json: {} });
      }
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
      return route.continue();
    });
    await page.goto(process.env.API_CONFIG_URL || 'http://127.0.0.1:5175/');
    const dialog = page.getByRole('dialog');
    const open = async () => {
      await page.getByRole('link', { name: '配置 API', exact: true }).first().click();
      await dialog.waitFor();
    };
    await open();
    assert.equal(await dialog.locator('input[type=password]').count(), 0);
    const protocol = dialog.getByRole('combobox', { name: 'API 协议', exact: true });
    assert.deepEqual(await protocol.locator('option').evaluateAll(options => options.map(option => option.value)), ['chat_completions', 'messages', 'responses']);
    for (const value of ['chat_completions', 'messages', 'responses']) {
      await protocol.selectOption(value);
      await dialog.getByRole('button', { name: '测试连接', exact: true }).click();
      await dialog.getByText('连接测试成功', { exact: true }).waitFor();
      assert.equal(requests.at(-1).body.api_protocol, value);
      assert.equal(requests.at(-1).url, '/api/test-connection');
    }
    await protocol.selectOption('messages');
    assert.equal(await dialog.getByText('连接测试成功', { exact: true }).count(), 0);
    testStatus = 401;
    await dialog.getByRole('button', { name: '测试连接', exact: true }).click();
    await dialog.getByRole('alert').waitFor();
    assert.equal(await dialog.getByRole('alert').textContent(), 'Synthetic authentication failure');
    await dialog.getByRole('button', { name: '刷新模型列表', exact: true }).click();
    await dialog.getByText('1 个可用模型，可选择或输入名称。', { exact: true }).waitFor();
    assert.equal(requests.at(-1).url, '/api/models');
    assert.equal(requests.at(-1).body.api_protocol, 'messages');
    await dialog.getByRole('button', { name: '展开模型列表', exact: true }).click();
    await dialog.getByRole('option', { name: 'synthetic-model', exact: true }).click();
    const beforeSave = requests.length;
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await page.waitForTimeout(300);
    assert.equal(requests.length, beforeSave);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nexus_providers_v1')));
    assert.equal(saved.providers[0].apiProtocol, 'messages');
    assert.equal(saved.providers[0].selectedModel, 'synthetic-model');
    assert.deepEqual(saved.providers[0].models, ['deepseek-chat', 'synthetic-model']);
    for (const key of ['llm_api_key', 'llm_api_url', 'llm_model_name', 'llm_api_protocol']) assert.equal(await page.evaluate(name => localStorage.getItem(name), key), null);
    if (await dialog.isVisible()) {
      await dialog.getByRole('button', { name: '完成', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
    }
    await open();
    assert.equal(await protocol.inputValue(), 'messages');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth), true);
    await dialog.getByRole('button', { name: '删除供应商', exact: true }).click();
    for (const key of ['llm_api_key', 'llm_api_url', 'llm_model_name', 'llm_api_protocol']) assert.equal(await page.evaluate(name => localStorage.getItem(name), key), null);
    assert.equal(await protocol.inputValue(), 'chat_completions');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('nexus_providers_v1')).providers), []);
    await page.setViewportSize({ width: 1440, height: 960 });
    const addProvider = async (preset, name, key, model) => {
      await dialog.getByRole('button', { name: `+ ${preset}`, exact: true }).click();
      await dialog.getByRole('textbox', { name: '供应商名称', exact: true }).fill(name);
      if (preset === '自定义') await dialog.getByLabel('API 地址', { exact: true }).fill('https://example.test/v1');
      await dialog.getByLabel('API Key', { exact: true }).fill(key);
      await dialog.getByRole('combobox', { name: '模型名称', exact: true }).fill(model);
      await dialog.getByRole('button', { name: '添加自定义模型', exact: true }).click();
      await dialog.getByRole('button', { name: '保存', exact: true }).click();
      await dialog.getByText('已保存', { exact: true }).first().waitFor();
    };
    await addProvider('OpenAI', 'First synthetic', 'key-first-synthetic', 'first-extra');
    await addProvider('自定义', 'Second synthetic', 'key-second-synthetic', 'second-model');
    let profiles = await page.evaluate(() => JSON.parse(localStorage.getItem('nexus_providers_v1')));
    assert.equal(profiles.providers.length, 2);
    await dialog.getByRole('button', { name: '完成', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    await open();
    await dialog.getByRole('button', { name: 'First synthetic', exact: true }).click();
    assert.equal(await dialog.getByRole('textbox', { name: '供应商名称', exact: true }).inputValue(), 'First synthetic');
    await dialog.getByRole('button', { name: '删除供应商', exact: true }).click();
    profiles = await page.evaluate(() => JSON.parse(localStorage.getItem('nexus_providers_v1')));
    assert.equal(profiles.providers.length, 1);
    assert.equal(profiles.providers[0].name, 'Second synthetic');
    assert.equal(JSON.stringify(profiles).includes('key-first-synthetic'), false);
    await dialog.getByRole('button', { name: 'Second synthetic', exact: true }).click();
    await dialog.getByRole('button', { name: '删除供应商', exact: true }).click();
    assert.equal(await page.evaluate(() => localStorage.getItem('nexus_providers_v1').includes('key-second-synthetic')), false);
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.reload(); await open();
    assert.equal(await dialog.getByText('已配置 API Key', { exact: true }).count(), 0);
    const pickerPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await pickerPage.addInitScript(() => {
      localStorage.setItem('nexus_providers_v1', JSON.stringify({ version: 1, activeProviderId: 'first', providers: [
        { id: 'first', name: 'First', apiUrl: 'https://example.test/v1', apiKey: 'synthetic-first', apiProtocol: 'messages', models: ['one', 'two'], selectedModel: 'one' },
        { id: 'second', name: 'Second', apiUrl: 'https://example.test/v2', apiKey: 'synthetic-second', apiProtocol: 'responses', models: ['three'], selectedModel: 'three' },
      ] }));
    });
    await pickerPage.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    await pickerPage.goto(process.env.API_CONFIG_URL || 'http://127.0.0.1:5175/');
    await pickerPage.getByRole('button', { name: '开始使用', exact: true }).click();
    const trigger = pickerPage.getByRole('button', { name: '选择供应商与模型', exact: true }).first();
    await trigger.waitFor(); await trigger.click();
    const menu = pickerPage.locator('.provider-model-menu').first();
    const box = await menu.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    await menu.getByRole('button', { name: 'three', exact: true }).click();
    const switched = await pickerPage.evaluate(() => JSON.parse(localStorage.getItem('nexus_providers_v1')));
    assert.equal(switched.activeProviderId, 'second');
    await trigger.click(); await menu.getByRole('button', { name: '添加 / 管理供应商', exact: true }).click();
    await pickerPage.getByRole('dialog').waitFor();
    await pickerPage.close();
    assert.deepEqual(errors, []);
    console.log('PASS: all protocols test through backend; failure shown; model proxy forwards protocol; save is local after failed test; protocol restored; delete clears config; mobile fits.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
