import ToastNotification from './ToastNotification';

export default function ToastContainer({ toasts = [], onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="fixed top-3 left-3 right-3 sm:left-auto sm:top-4 sm:right-4 sm:w-[380px] z-[70] pointer-events-none flex flex-col gap-2.5"
    >
      {toasts.map((toast) => (
        <ToastNotification
          key={toast.id}
          id={toast.id}
          variant={toast.variant}
          title={toast.title}
          message={toast.message}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
