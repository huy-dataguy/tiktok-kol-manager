import React, { useState } from 'react';
import { METRIC_DEFINITIONS } from '../lib/metrics';
import { SectionCard } from '../components/ui';

export function SettingsPage() {
  const [defaultPageSize, setDefaultPageSize] = useState<string>(() => {
    try {
      return localStorage.getItem('cp_page_size') ?? '10';
    } catch {
      return '10';
    }
  });
  const [savedNotice, setSavedNotice] = useState(false);

  function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    try {
      localStorage.setItem('cp_page_size', defaultPageSize);
    } catch {
      // ignore storage errors
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Quy chuẩn công thức chỉ số"
        subtitle="Công thức chuẩn, phân loại nguồn dữ liệu và quy tắc xử lý dữ liệu thiếu áp dụng toàn hệ thống"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-2.5 pl-5 pr-3">Chỉ số</th>
                <th className="py-2.5 px-3">Nguồn gốc</th>
                <th className="py-2.5 px-3">Công thức / Nguồn cung cấp</th>
                <th className="py-2.5 px-3">Đơn vị</th>
                <th className="py-2.5 pl-3 pr-5">Xử lý khi thiếu dữ liệu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {Object.values(METRIC_DEFINITIONS).map((def) => (
                <tr key={def.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pl-5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                    {def.name}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={
                        def.sourceType === 'source_provided'
                          ? 'text-blue-700 font-medium'
                          : 'text-slate-700 font-medium'
                      }
                    >
                      {def.sourceType === 'source_provided' ? 'Từ nguồn thu thập' : 'Tính toán'}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-700">{def.formula}</td>
                  <td className="py-3 px-3 font-mono text-slate-600">{def.unit}</td>
                  <td className="py-3 pl-3 pr-5 text-slate-500 max-w-md">{def.missingBehavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Tùy chọn không gian làm việc"
        subtitle="Lưu trực tiếp trên trình duyệt của bạn"
      >
        <form onSubmit={savePreferences} className="flex flex-wrap items-end gap-4 text-xs">
          <div>
            <label htmlFor="pref-page-size" className="block font-medium text-slate-700 mb-1">
              Số dòng mặc định mỗi trang
            </label>
            <select
              id="pref-page-size"
              value={defaultPageSize}
              onChange={(e) => setDefaultPageSize(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 min-w-[160px]"
            >
              <option value="10">10 dòng</option>
              <option value="20">20 dòng</option>
              <option value="50">50 dòng</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
          >
            Lưu tùy chọn
          </button>
          {savedNotice && <span className="text-emerald-700 font-medium">Đã lưu tùy chọn.</span>}
        </form>
      </SectionCard>
    </div>
  );
}
