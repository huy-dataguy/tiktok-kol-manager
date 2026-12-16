import React, { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { apiGet, apiPut } from '../api/client';
import { METRIC_DEFINITIONS } from '../lib/metrics';
import { SectionCard } from '../components/ui';

interface BrandProfile {
  name: string;
  category: string;
  website: string | null;
  cpm: number;
  monthlyBudget: number | null;
  currency: string;
}

const CATEGORIES = ['Beauty', 'Skincare', 'Makeup', 'Haircare', 'Fragrance', 'Wellness', 'Lifestyle'];

export function SettingsPage() {
  const { user } = useAuth();
  const [defaultPageSize, setDefaultPageSize] = useState<string>(() => {
    try {
      return localStorage.getItem('cp_page_size') ?? '10';
    } catch {
      return '10';
    }
  });
  const [savedNotice, setSavedNotice] = useState(false);
  const [brand, setBrand] = useState<BrandProfile | null>(null);
  const [brandSaving, setBrandSaving] = useState(false);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);
  const [brandError, setBrandError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<BrandProfile>('/settings/brand')
      .then(setBrand)
      .catch(() => {});
  }, []);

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

  async function saveBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!brand) return;
    setBrandSaving(true);
    setBrandMessage(null);
    setBrandError(null);
    try {
      const saved = await apiPut<BrandProfile>('/settings/brand', {
        ...brand,
        website: brand.website?.trim() ? brand.website.trim() : null,
      });
      setBrand(saved);
      setBrandMessage('Đã lưu hồ sơ thương hiệu.');
    } catch (err) {
      setBrandError(err instanceof Error ? err.message : 'Không lưu được hồ sơ thương hiệu.');
    } finally {
      setBrandSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={saveBrand} className="space-y-0">
        <SectionCard
          title="Hồ sơ thương hiệu"
          subtitle="Thông tin hiển thị trong workspace và báo cáo"
          action={
            <button
              type="submit"
              disabled={!brand || brandSaving}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40"
            >
              {brandSaving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          }
        >
          {brandMessage && <div className="mb-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md px-3.5 py-2.5 text-xs">{brandMessage}</div>}
          {brandError && <div className="mb-3 bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs">{brandError}</div>}
          {!brand ? (
            <p className="text-xs text-slate-500">Đang tải hồ sơ thương hiệu...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label htmlFor="brand-name" className="block font-medium text-slate-700 mb-1">Tên thương hiệu</label>
                <input id="brand-name" type="text" required value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900" />
              </div>
              <div>
                <label htmlFor="brand-category" className="block font-medium text-slate-700 mb-1">Ngành hàng</label>
                <select id="brand-category" value={brand.category} onChange={(e) => setBrand({ ...brand, category: e.target.value })} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900">
                  {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="brand-website" className="block font-medium text-slate-700 mb-1">Website</label>
                <input id="brand-website" type="url" placeholder="https://thuonghieu.vn" value={brand.website ?? ''} onChange={(e) => setBrand({ ...brand, website: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900" />
              </div>
              <div>
                <label htmlFor="brand-currency" className="block font-medium text-slate-700 mb-1">Tiền tệ</label>
                <select id="brand-currency" value={brand.currency} onChange={(e) => setBrand({ ...brand, currency: e.target.value })} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900">
                  <option value="VND">VND</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              {user && (
                <div className="sm:col-span-2 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">{user.displayName}</div>
                    <div className="text-slate-500">{user.email}</div>
                  </div>
                  <span className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-slate-600 text-[11px] font-medium uppercase">{user.role}</span>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </form>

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
                  <td className="py-3 pl-5 pr-3 font-semibold text-slate-900 whitespace-nowrap">{def.name}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={def.sourceType === 'source_provided' ? 'text-blue-700 font-medium' : 'text-slate-700 font-medium'}>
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

      <SectionCard title="Tùy chọn không gian làm việc" subtitle="Lưu trực tiếp trên trình duyệt của bạn">
        <form onSubmit={savePreferences} className="flex flex-wrap items-end gap-4 text-xs">
          <div>
            <label htmlFor="pref-page-size" className="block font-medium text-slate-700 mb-1">Số dòng mặc định mỗi trang</label>
            <select id="pref-page-size" value={defaultPageSize} onChange={(e) => setDefaultPageSize(e.target.value)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 min-w-[160px]">
              <option value="10">10 dòng</option>
              <option value="20">20 dòng</option>
              <option value="50">50 dòng</option>
            </select>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700">Lưu tùy chọn</button>
          {savedNotice && <span className="text-emerald-700 font-medium">Đã lưu tùy chọn.</span>}
        </form>
      </SectionCard>
    </div>
  );
}
