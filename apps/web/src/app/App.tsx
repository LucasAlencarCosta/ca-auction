import { BrowserRouter } from 'react-router-dom';
import { routerFuture } from '@/shared/lib/routerFuture';
import { NavigatorBridge } from './NavigatorBridge';
import { AppProviders } from './providers';
import { RealtimeBridge } from './RealtimeBridge';
import { AppRoutes } from './router';

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter future={routerFuture}>
        <NavigatorBridge />
        <RealtimeBridge />
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}
