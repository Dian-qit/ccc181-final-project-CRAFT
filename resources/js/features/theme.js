export const initializeTheme = () => {
    const buttons = document.querySelectorAll('[data-theme-toggle]');

    if (buttons.length === 0) {
        return;
    }

    const root = document.documentElement;
    const themeColor = document.querySelector('meta[name="theme-color"]');

    const applyTheme = (theme) => {
        const isLight = theme === 'light';
        root.dataset.theme = isLight ? 'light' : 'dark';
        themeColor?.setAttribute('content', isLight ? '#f3eae3' : '#1c0c0f');

        buttons.forEach((button) => {
            const label = `Switch to ${isLight ? 'dark' : 'light'} mode`;
            button.setAttribute('aria-label', label);
            button.setAttribute('title', label);
            button.querySelector('[data-theme-label]').textContent = isLight ? 'Dark mode' : 'Light mode';
        });
    };

    applyTheme(root.dataset.theme);

    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            const theme = root.dataset.theme === 'light' ? 'dark' : 'light';
            applyTheme(theme);

            try {
                window.localStorage.setItem('craft-theme', theme);
            } catch {
                // Keep the switch usable when browser storage is unavailable.
            }
        });
    });

    window.addEventListener('storage', (event) => {
        if (event.key === 'craft-theme' || event.key === null) {
            applyTheme(event.newValue);
        }
    });
};
