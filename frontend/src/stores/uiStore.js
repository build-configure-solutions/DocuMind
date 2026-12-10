import { create } from 'zustand';

export const useUIStore = create((set) => ({
  sidebarOpen: true,
  activeToast: null,
  currentPage: 'dashboard',
  // Pannello Guida/assistente: aperto dal pulsante "Guida" nella barra superiore
  helpOpen: false,
  toggleHelp: () => set((state) => ({ helpOpen: !state.helpOpen })),
  setHelpOpen: (open) => set({ helpOpen: !!open }),

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setCurrentPage: (page) => set({ currentPage: page }),

  showToast: (message, type = 'info', duration = 4000) => {
    const id = Date.now();
    set({ activeToast: { id, message, type } });
    setTimeout(() => {
      set((state) => (state.activeToast?.id === id ? { activeToast: null } : state));
    }, duration);
  },

  hideToast: () => set({ activeToast: null }),
}));
