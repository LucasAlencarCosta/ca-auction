import { BrowserRouter } from 'react-router-dom';
import { NavigatorBridge } from './NavigatorBridge';
import { AppProviders } from './providers';
import { RealtimeBridge } from './RealtimeBridge';
import { AppRoutes } from './router';

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <NavigatorBridge />
        <RealtimeBridge />
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}
