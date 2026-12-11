let notifications;

export const createToastNotifications = (region) => {
    const visible = new Map();

    const positionRegion = () => {
        const dialogs = document.querySelectorAll('dialog[open]');
        const parent = dialogs[dialogs.length - 1] ?? document.body;
        if (region.parentElement !== parent) {
            region.hidePopover?.();
            parent.append(region);
        }
        if (visible.size > 0) {
            region.showPopover?.();
        }
    };

    const clear = () => {
        for (const dismiss of [...visible.values()]) {
            dismiss();
        }
    };

    const show = (message, { type = 'success' } = {}) => {
        if (!message) {
            return;
        }
        const key = `${type}:${message}`;
        if (visible.has(key)) {
            return;
        }
        if (visible.size >= 3) {
            visible.values().next().value();
        }

        const toast = document.createElement('div');
        toast.className = `workspace-toast workspace-toast-${type}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.setAttribute('aria-atomic', 'true');

        const icon = document.createElement('span');
        icon.className = 'workspace-toast-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = type === 'error' ? '!' : '✓';
        const text = document.createElement('p');
        text.className = 'workspace-toast-message';
        text.textContent = message;
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'workspace-toast-close';
        close.setAttribute('aria-label', 'Dismiss notification');
        close.textContent = '×';
        toast.append(icon, text, close);

        let timer;
        let remaining = 5000;
        let startedAt;
        let hovered = false;
        let focused = false;
        let dismissed = false;
        const dismiss = () => {
            if (dismissed) { return; }
            dismissed = true;
            clearTimeout(timer);
            toast.remove();
            visible.delete(key);
            if (visible.size === 0) {
                region.hidePopover?.();
            }
        };
        const pause = () => {
            if (timer !== undefined) {
                clearTimeout(timer);
                timer = undefined;
                remaining -= Date.now() - startedAt;
            }
        };
        const resume = () => {
            if (!dismissed && type !== 'error' && !hovered && !focused && timer === undefined) {
                startedAt = Date.now();
                timer = setTimeout(dismiss, Math.max(remaining, 0));
            }
        };
        toast.addEventListener('pointerenter', () => { hovered = true; pause(); });
        toast.addEventListener('pointerleave', () => { hovered = false; resume(); });
        toast.addEventListener('focusin', () => { focused = true; pause(); });
        toast.addEventListener('focusout', (event) => {
            focused = toast.contains(event.relatedTarget);
            if (!focused) { resume(); }
        });
        close.addEventListener('click', dismiss);
        visible.set(key, dismiss);
        region.append(toast);
        positionRegion();
        resume();
    };

    // Keep notifications interactive above modal dialogs and visible after they close.
    const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(positionRegion);
    observer?.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });

    return { show, clear, destroy() { clear(); observer?.disconnect(); } };
};

export const initializeToastNotifications = () => {
    const region = document.querySelector('#toast-region');
    notifications ??= region ? createToastNotifications(region) : undefined;
    return notifications;
};

export const showToast = (message, options) => initializeToastNotifications()?.show(message, options);

export const showActionError = (error, fallback) => {
    if (error?.status !== 422) {
        showToast(error instanceof Error ? error.message : fallback, { type: 'error' });
    }
};

export const clearToasts = () => notifications?.clear();
