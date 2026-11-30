import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import Activity from './pages/Activity.jsx';
import Connect from './pages/Connect.jsx';
import Console from './pages/Console.jsx';
import Home from './pages/Home.jsx';
import Overview from './pages/Overview.jsx';
import Tools from './pages/Tools.jsx';
import { GatewayProvider, useGateway } from './state/GatewayContext.jsx';

/** Dashboards need a connected agent. Without one, go to the connect screen. */
function Protected({ children }) {
  const { connected } = useGateway();
  return connected ? children : <Navigate to="/connect" replace />;
}

export default function App() {
  return (
    <GatewayProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/connect" element={<Connect />} />
          <Route path="/app" element={<Protected><Overview /></Protected>} />
          <Route path="/app/console" element={<Protected><Console /></Protected>} />
          <Route path="/app/tools" element={<Protected><Tools /></Protected>} />
          <Route path="/app/activity" element={<Protected><Activity /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </GatewayProvider>
  );
}
