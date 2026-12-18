import ToastNotification from './ToastNotification';

export default function ToastContainer({ toasts = [], onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="fixed top-[74px] left-3 right-3 sm:left-auto sm:top-[78px] sm:right-4 sm:w-[380px] z-[var(--z-toast)] pointer-events-none flex flex-col gap-2.5 overflow-x-clip"
    >
      {toasts.map((toast) => (
        <ToastNotification
          key={toast.id}
          id={toast.id}
          variant={toast.variant}
          title={toast.title}
          message={toast.message}
          duration={toast.duration}
          closing={toast.closing}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
