/** Goes to the create post page, remembering where to come back to. */
import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { postingCommunity } from '@/lib/posting-community';
import { isUploadPath, type CreateType } from './types';

export function useOpenCreatePage() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  return useCallback((type?: CreateType) => {
    const here = isUploadPath(pathname);
    if (here && !type) return;
    navigate(`/app/upload${type ? `?type=${type}` : ''}`, {
      replace: here,
      state: here ? state : { from: pathname + search, community: postingCommunity() },
    });
  }, [navigate, pathname, search, state]);
}
