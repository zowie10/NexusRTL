import { useNexus } from '../context/NexusContext';
import { Code2, Copy, Check, Download, Maximize2 } from 'lucide-react';
import { useState, useCallback, useMemo } from 'react';

/**
 * CodePreview — RTL 代码高亮预览区
 * 展示最终生成的 Verilog 代码，支持语法着色、复制、下载。
 */
export default function CodePreview() {
  const { state } = useNexus();
  const { rtlCode, hasGeneratedRTL } = state;
  const [copied, setCopied] = useState(false);

  // 复制到剪贴板
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(rtlCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      const ta = document.createElement('textarea');
      ta.value = rtlCode;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [rtlCode]);

  // 下载 .v 文件
  const handleDownload = useCallback(() => {
    const blob = new Blob([rtlCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus_rtl_output.v';
    a.click();
    URL.revokeObjectURL(url);
  }, [rtlCode]);

  // 简易 Verilog 语法着色
  const highlightedCode = useMemo(() => {
    if (!rtlCode) return '';
    return syntaxHighlightVerilog(rtlCode);
  }, [rtlCode]);

  return (
    <div className="h-full flex flex-col">
      {/* 标题栏 */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 shrink-0">
        <Code2 className="w-4 h-4 text-accent-green" />
        <span className="text-sm font-medium text-nexus-300">RTL 代码预览</span>
        <span className="text-xs text-nexus-600 ml-2 font-mono">Verilog</span>

        {hasGeneratedRTL && (
          <div className="ml-auto flex items-center gap-1">
            {/* 复制按钮 */}
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs
                         text-nexus-400 hover:text-nexus-200 hover:bg-nexus-800
                         transition-all duration-200"
              title="复制代码"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-accent-green" />
                  <span className="text-accent-green">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </>
              )}
            </button>

            {/* 下载按钮 */}
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs
                         text-nexus-400 hover:text-nexus-200 hover:bg-nexus-800
                         transition-all duration-200"
              title="下载 .v 文件"
            >
              <Download className="w-3.5 h-3.5" />
              <span>下载</span>
            </button>
          </div>
        )}
      </div>

      {/* 代码区域 */}
      <div className="flex-1 overflow-auto bg-nexus-950">
        {hasGeneratedRTL ? (
          <div className="relative">
            {/* 行号背景 */}
            <pre className="p-4 font-rtl text-sm leading-relaxed overflow-x-auto">
              <code
                dangerouslySetInnerHTML={{ __html: highlightedCode }}
                className="block"
              />
            </pre>

            {/* 底部信息条 */}
            <div className="sticky bottom-0 left-0 right-0 px-4 py-2 border-t border-nexus-800 bg-nexus-950/90 backdrop-blur-sm flex items-center gap-4 text-xs text-nexus-600">
              <span>{rtlCode.split('\n').length} 行</span>
              <span>{rtlCode.length} 字符</span>
              <span className="ml-auto">NexusRTL 自动生成</span>
            </div>
          </div>
        ) : (
          /* 空状态 */
          <div className="h-full flex flex-col items-center justify-center text-center px-8">
            <div className="w-16 h-16 rounded-2xl bg-nexus-900 border border-nexus-800 flex items-center justify-center mb-4">
              <Code2 className="w-8 h-8 text-nexus-700" />
            </div>
            <h3 className="text-sm font-medium text-nexus-500 mb-2">尚未生成 RTL 代码</h3>
            <p className="text-xs text-nexus-600 max-w-xs leading-relaxed">
              请先完成左侧的自然语言输入、IR 建模和静态检查，然后点击"生成 RTL"按钮。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================
// Verilog 语法高亮（简易实现）
// ============================================

/**
 * 对 Verilog 代码进行基于正则的简易语法着色。
 * 覆盖关键词、注释、字符串、数字、模块名、预处理指令等。
 */
function syntaxHighlightVerilog(code) {
  // HTML 转义
  let html = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Verilog 关键词
  const keywords = [
    'module', 'endmodule', 'input', 'output', 'inout', 'wire', 'reg',
    'always', 'posedge', 'negedge', 'assign', 'begin', 'end',
    'if', 'else', 'case', 'endcase', 'default',
    'parameter', 'localparam', 'integer',
    'for', 'while', 'function', 'endfunction', 'task', 'endtask',
    'generate', 'endgenerate', 'genvar',
  ];

  // 用占位符保护已处理的 span
  const protectedSpans = [];

  // 1. 块注释 /* ... */
  html = html.replace(/(\/\*[\s\S]*?\*\/)/g, (match) => {
    protectedSpans.push(`<span class="text-nexus-600 italic">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 2. 行注释 //
  html = html.replace(/(\/\/.*)/g, (match) => {
    protectedSpans.push(`<span class="text-nexus-600 italic">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 3. 预处理指令
  html = html.replace(/^(\s*`\w+)/gm, (match) => {
    protectedSpans.push(`<span class="text-accent-purple">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 4. 字符串 (双引号)
  html = html.replace(/("(?:[^"\\]|\\.)*")/g, (match) => {
    protectedSpans.push(`<span class="text-accent-yellow">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 5. 数字
  html = html.replace(/\b(\d+'[bdh]\w+|\d+)\b/g, (match) => {
    protectedSpans.push(`<span class="text-accent-cyan">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 6. 关键词
  const kwPattern = new RegExp(`\\b(${keywords.join('|')})\\b`, 'g');
  html = html.replace(kwPattern, (match) => {
    protectedSpans.push(`<span class="text-accent-blue">${match}</span>`);
    return `\x00P${protectedSpans.length - 1}\x00`;
  });

  // 还原占位符
  html = html.replace(/\x00P(\d+)\x00/g, (_, idx) => protectedSpans[parseInt(idx)]);

  return html;
}
