import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiPatch } from '../api/client';

export function ShortlistButton({
  kol,
  size = 'sm',
  label = false,
}: {
  kol: { id: string; shortlisted: boolean };
  size?: 'sm' | 'normal';
  label?: boolean;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => apiPatch(`/kols/${kol.id}`, { shortlisted: !kol.shortlisted }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['kols'] });
      void queryClient.invalidateQueries({ queryKey: ['kol', kol.id] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['shortlist'] });
      void queryClient.invalidateQueries({ queryKey: ['shortlist-count'] });
    },
  });

  return (
    <button
      className={`btn ${size === 'sm' ? 'btn-sm' : ''} btn-ghost`}
      title={kol.shortlisted ? 'Bỏ khỏi shortlist' : 'Thêm vào shortlist'}
      disabled={mutation.isPending}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        mutation.mutate();
      }}
    >
      {kol.shortlisted ? '★' : '☆'}
      {label ? <span>{kol.shortlisted ? 'Đã shortlist' : 'Shortlist'}</span> : null}
    </button>
  );
}
