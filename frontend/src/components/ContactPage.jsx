import { ArrowLeft, Mail } from 'lucide-react';

export default function ContactPage({ onBack }) {
  return (
    <div className="h-screen w-screen bg-[#FBFBFA] text-[#1A1A1A] font-sans antialiased overflow-hidden relative">
      {/* 左上角返回 */}
      <button onClick={onBack}
        className="fixed top-5 left-6 z-50 flex items-center gap-2 text-sm text-[#666666] hover:text-[#1A1A1A] transition-colors">
        <ArrowLeft className="w-4 h-4" />
        <span>返回首页</span>
      </button>

      {/* 中间内容 */}
      <div className="h-full flex flex-col items-center justify-center px-6">
        <h1 className="text-3xl font-bold text-[#1A1A1A] mb-8">联系我们</h1>

        <p className="text-base text-[#666666] max-w-lg text-center leading-relaxed mb-10">
          如果您有任何有关平台使用相关问题的反馈/投诉/建议，请直接发送邮件至{' '}
          <a href="mailto:zhangzowie10@gmail.com" className="text-[#2563eb] hover:underline">
            zhangzowie10@gmail.com
          </a>
          。我们会尽快和您取得联系。
        </p>

        {/* QQ 和微信 */}
        <div className="flex items-start gap-16">
          <div className="flex flex-col items-center gap-3">
            <div className="w-40 h-40 bg-white border border-gray-200 rounded-xl shadow-sm flex items-center justify-center overflow-hidden">
              <img src="/qq.jpg" alt="客服QQ" className="w-full h-full object-contain" />
            </div>
            <span className="text-sm text-[#666666]">客服 QQ</span>
          </div>

          <div className="flex flex-col items-center gap-3">
            <div className="w-40 h-40 bg-white border border-gray-200 rounded-xl shadow-sm flex items-center justify-center overflow-hidden">
              <img src="/wechat.jpg" alt="客服微信" className="w-full h-full object-contain" />
            </div>
            <span className="text-sm text-[#666666]">客服微信</span>
          </div>
        </div>
      </div>
    </div>
  );
}