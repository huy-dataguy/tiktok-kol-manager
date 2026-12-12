import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPut } from '../api/client';

export interface BrandProfile {
  name: string;
  category: string;
  website: string | null;
  cpm: number;
  monthlyBudget: number | null;
  currency: string;
}

export const DEFAULT_BRAND: BrandProfile = {
  name: 'Colorkey Việt Nam',
  category: 'Beauty',
  website: null,
  cpm: 200_000,
  monthlyBudget: null,
  currency: 'VND',
};

interface BrandContextValue {
  brand: BrandProfile;
  loading: boolean;
  save: (profile: BrandProfile) => Promise<BrandProfile>;
  saving: boolean;
}

const BrandContext = createContext<BrandContextValue | null>(null);

export function BrandProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [brand, setBrand] = useState<BrandProfile>(DEFAULT_BRAND);

  const query = useQuery({
    queryKey: ['brand'],
    queryFn: () => apiGet<BrandProfile>('/settings/brand'),
    staleTime: 5 * 60_000,
    retry: false,
  });

  useEffect(() => {
    if (query.data) setBrand({ ...DEFAULT_BRAND, ...query.data });
  }, [query.data]);

  const mutation = useMutation({
    mutationFn: (profile: BrandProfile) => apiPut<BrandProfile>('/settings/brand', profile),
    onSuccess: (profile) => {
      setBrand({ ...DEFAULT_BRAND, ...profile });
      queryClient.setQueryData(['brand'], profile);
    },
  });

  const value = useMemo<BrandContextValue>(
    () => ({
      brand,
      loading: query.isLoading,
      save: (profile) => mutation.mutateAsync(profile),
      saving: mutation.isPending,
    }),
    [brand, query.isLoading, mutation],
  );

  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

export function useBrand(): BrandContextValue {
  const context = useContext(BrandContext);
  if (!context) throw new Error('useBrand must be used inside BrandProvider');
  return context;
}
