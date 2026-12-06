export async function exportIRFile(ir, name, browser = window) {
  const blob = new Blob([JSON.stringify(ir, null, 2) + '\n'], { type: 'application/json' });
  if (browser.showSaveFilePicker) {
    let handle;
    try { handle = await browser.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Hardware IR (JSON)', accept: { 'application/json': ['.json'] } }] }); }
    catch (error) { if (error.name === 'AbortError') return false; throw error; }
    const writer = await handle.createWritable();
    try { await writer.write(blob); await writer.close(); }
    catch (error) { await writer.abort().catch(() => {}); throw error; }
  } else {
    const url = browser.URL.createObjectURL(blob);
    const anchor = browser.document.createElement('a');
    anchor.href = url; anchor.download = name;
    browser.document.body.appendChild(anchor); anchor.click(); anchor.remove();
    browser.setTimeout(() => browser.URL.revokeObjectURL(url), 1000);
  }
  return true;
}
