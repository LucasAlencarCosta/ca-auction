import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setNavigator } from '@/shared/lib/navigate';

/** Lets non-React code (the API client) navigate with React Router. */
export function NavigatorBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    setNavigator((to, opts) => navigate(to, opts));
    return () => setNavigator(null);
  }, [navigate]);
  return null;
}
