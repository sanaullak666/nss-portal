import { toast } from 'sonner';

function cleanMsg(message, fallback = 'Something went wrong. Try again.') {
  const raw = String(message || '').trim();
  if (!raw) return fallback;
  return raw.replace(/!+$/g, '');
}

export const notify = {
  success(message, opts = {}) {
    return toast.success(cleanMsg(message, 'Done'), {
      duration: 3000,
      ...opts
    });
  },
  error(message, opts = {}) {
    return toast.error(cleanMsg(message, 'Something went wrong. Try again.'), {
      duration: 5000,
      ...opts
    });
  },
  info(message, opts = {}) {
    return toast.info(cleanMsg(message, 'Updated'), {
      duration: 3000,
      ...opts
    });
  },
  warning(message, opts = {}) {
    return toast.warning(cleanMsg(message, 'Check your input'), {
      duration: 4000,
      ...opts
    });
  },
  loading(message, opts = {}) {
    return toast.loading(cleanMsg(message, 'Working...'), opts);
  },
  promise(promiseOrFn, messages = {}, opts = {}) {
    return toast.promise(promiseOrFn, {
      loading: messages.loading || 'Working...',
      success: (res) =>
        typeof messages.success === 'function'
          ? cleanMsg(messages.success(res), 'Done')
          : cleanMsg(messages.success, 'Done'),
      error: (err) =>
        typeof messages.error === 'function'
          ? cleanMsg(messages.error(err), 'Something went wrong. Try again.')
          : cleanMsg(messages.error, 'Something went wrong. Try again.'),
      ...opts
    });
  },
  dismiss(id) {
    return toast.dismiss(id);
  }
};

export default notify;
