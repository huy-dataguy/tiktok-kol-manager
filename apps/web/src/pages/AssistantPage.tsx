import React, { useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { SectionCard } from '../components/ui';

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTED_PROMPTS = [
  'Đề xuất kế hoạch kết hợp 1 Mega KOL LIVE bán hàng + 2 Micro/Nano KOC seeding cho chiến dịch Mỹ phẩm từ dữ liệu hiện có (kèm báo giá VNĐ).',
  'Những KOL/KOC ngành Ẩm thực & Bếp núc nào có hiệu suất LIVE bán hàng và GMV 30 ngày cao nhất?',
  'So sánh hiệu quả chi phí (CPM tham khảo & ER) giữa @hamy.beautylab, @linh.skincare, @ngocanh.reviewda và @quynhnhu.skin.',
  'Những kênh nào có ER cao nhưng chưa thu thập dữ liệu thương mại TikTok Shop hoặc báo giá booking?',
];

export function AssistantPage() {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const nextHistory: ChatTurn[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await api.queryAssistant({
        question: trimmed,
        history: messages,
      });
      setMessages([...nextHistory, { role: 'assistant', content: res.answer }]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Hiện không thể kết nối tới trợ lý AI. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8">
        <SectionCard
          title="Trợ lý nghiên cứu AI"
          subtitle="Đặt câu hỏi bằng ngôn ngữ tự nhiên trên dữ liệu nhà sáng tạo, video, sản phẩm và lịch sử đã thu thập"
          action={
            messages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa hội thoại
              </button>
            ) : undefined
          }
        >
          <div className="min-h-[380px] max-h-[540px] overflow-y-auto space-y-4 pr-1">
            {messages.length === 0 ? (
              <div className="py-10 text-center max-w-md mx-auto space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Hỏi đáp dựa trên dữ liệu nhà sáng tạo thực tế
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Mọi câu trả lời đều bám sát bản ghi đã thu thập trong hệ thống. Các trường thương mại hoặc nhân khẩu học chưa thu thập sẽ được thông báo minh bạch thay vì suy đoán.
                </p>
              </div>
            ) : (
              messages.map((turn, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg p-3.5 text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-[#0B1628] text-white ml-8'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
                  }`}
                >
                  <div
                    className={`text-[11px] font-medium mb-1 ${
                      turn.role === 'user' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {turn.role === 'user' ? 'Bạn' : 'Chuyên viên phân tích CreatorPulse'}
                  </div>
                  <div className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed">
                    {turn.content}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 mr-4">
                <div className="text-[11px] font-medium text-slate-500 mb-1">
                  Chuyên viên phân tích CreatorPulse
                </div>
                <p className="text-xs text-slate-500">Đang phân tích dữ liệu đã thu thập...</p>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs"
            >
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(input);
            }}
            className="mt-4 pt-4 border-t border-slate-200 flex items-center gap-2"
          >
            <label htmlFor="assistant-question-input" className="sr-only">
              Đặt câu hỏi về tập dữ liệu nhà sáng tạo TikTok
            </label>
            <input
              id="assistant-question-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về top nhà sáng tạo, tỷ lệ tương tác ER, doanh thu GMV hoặc hoa hồng sản phẩm..."
              className="flex-1 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Phân tích
            </button>
          </form>
        </SectionCard>
      </div>

      <div className="lg:col-span-4 space-y-5">
        <SectionCard
          title="Gợi ý câu hỏi phân tích"
          subtitle="Nhấn vào một câu hỏi để truy vấn ngay tập dữ liệu hiện tại"
        >
          <div className="space-y-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => submitQuestion(prompt)}
                className="w-full text-left p-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs text-slate-700 leading-relaxed transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Nguyên tắc minh bạch dữ liệu">
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed list-disc pl-4">
            <li>Trả lời hoàn toàn dựa trên bản ghi nhà sáng tạo, video, sản phẩm và lịch sử đã thu thập.</li>
            <li>Không bao giờ suy đoán GMV hoặc giá booking cho các kênh chưa có dữ liệu thương mại.</li>
            <li>Phân biệt rõ ER tổng hợp và ER trung vị video.</li>
            <li>Thông báo rõ trạng thái "Chưa thu thập" với các chỉ số bị thiếu.</li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
