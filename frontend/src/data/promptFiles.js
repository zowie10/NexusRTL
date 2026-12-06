export async function readPromptFile(file) {
  if (!/\.txt$/i.test(file.name)) throw new Error('请选择 .txt 提示词文档。');
  if (file.size > 1024 * 1024) throw new Error('文档超过 1 MB，请精简后再导入。');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  if (bytes[0] === 255 && bytes[1] === 254) text = new TextDecoder('utf-16le', { fatal: true }).decode(bytes);
  else if (bytes[0] === 254 && bytes[1] === 255) text = new TextDecoder('utf-16be', { fatal: true }).decode(bytes);
  else {
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder('gb18030', { fatal: true }).decode(bytes); }
  }
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) throw new Error('文档为空，请选择包含提示词的 TXT 文件。');
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) throw new Error('文件包含非文本内容，请选择纯文本 TXT 文档。');
  return text;
}
