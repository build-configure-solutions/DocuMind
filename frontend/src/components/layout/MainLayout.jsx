import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import HelpWidget from '../help/HelpWidget.jsx';
import { useUIStore } from '../../stores/uiStore.js';

export default function MainLayout({ children }) {
  const activeToast = useUIStore((s) => s.activeToast);

  return (
    <div className="app-layout">
      <Sidebar />
      <Header />
      <main className="main-content">
        {children}
      </main>

      {activeToast && (
        <div className="toast-container">
          <div className={`toast ${activeToast.type}`}>
            {activeToast.message}
          </div>
        </div>
      )}

      {/* Sprint H3: floating help copilot button — visible on every authenticated page */}
      <HelpWidget />
    </div>
  );
}
