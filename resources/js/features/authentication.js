import {
    getCurrentSession,
    signInWithGoogle,
    signOut,
    fetchWorkspace,
} from '../services/authService';

export const initializeAuthentication = ({ onAuthenticated, onSignedOut }) => {
    const authIntro = document.querySelector('#auth-intro');
    const authPanel = document.querySelector('#auth-panel');
    const dashboardPanel = document.querySelector('#dashboard-panel');
    const googleButton = document.querySelector('#google-auth-button');
    const googleButtonLabel = document.querySelector('#google-button-label');
    const formMessage = document.querySelector('#form-message');
    const dashboardMessage = document.querySelector('#dashboard-message');
    const signOutButton = document.querySelector('#sign-out-button');
    const accountWorkspace = document.querySelector('#account-workspace');
    const closeAuthButton = document.querySelector('#close-auth');
    const loginHeading = document.querySelector('#login-heading');
    const loginTagline = document.querySelector('#login-tagline');
    const authModePrompt = document.querySelector('#auth-mode-prompt');
    const authModeToggle = document.querySelector('#auth-mode-toggle');
    let authMode = 'login';
    let authTrigger;

    const setAuthMessage = (message, isError = false) => {
        formMessage.textContent = message;
        formMessage.classList.toggle('is-error', isError);
    };

    const updateGoogleButtonLabel = () => {
        googleButtonLabel.textContent = googleButton.disabled
            ? 'Connecting to Google...'
            : authMode === 'signup' ? 'Sign up with Google' : 'Log in with Google';
    };

    const setAuthMode = (mode) => {
        authMode = mode;
        const isSigningUp = mode === 'signup';
        loginHeading.textContent = isSigningUp ? 'Create your account' : 'Welcome back';
        loginTagline.textContent = isSigningUp
            ? 'Sign up with your Google account.'
            : 'Sign in to your project workspace.';
        authModePrompt.textContent = isSigningUp ? 'Already have an account?' : 'New here?';
        authModeToggle.textContent = isSigningUp ? 'Log in' : 'Sign up';
        updateGoogleButtonLabel();
        setAuthMessage('');
    };

    const closeAuthentication = () => {
        accountWorkspace.hidden = true;
        authPanel.hidden = true;
        authIntro.inert = false;
        document.body.classList.remove('auth-open');
        authTrigger?.focus();
    };

    document.querySelectorAll('[data-open-auth]').forEach((button) => {
        button.addEventListener('click', () => {
            authTrigger = button;
            setAuthMode(button.dataset.openAuth === 'signup' ? 'signup' : 'login');
            accountWorkspace.hidden = false;
            authPanel.hidden = false;
            authIntro.inert = true;
            document.body.classList.add('auth-open');
            googleButton.focus();
        });
    });

    closeAuthButton.addEventListener('click', closeAuthentication);
    authModeToggle.addEventListener('click', () => {
        setAuthMode(authMode === 'signup' ? 'login' : 'signup');
    });

    document.addEventListener('keydown', (event) => {
        if (!document.body.classList.contains('auth-open')) {
            return;
        }

        if (event.key === 'Escape') {
            closeAuthentication();
        }

        if (event.key === 'Tab') {
            const firstControl = googleButton.disabled ? authModeToggle : googleButton;
            const lastControl = closeAuthButton;

            if (event.shiftKey && document.activeElement === firstControl) {
                event.preventDefault();
                lastControl.focus();
            } else if (!event.shiftKey && document.activeElement === lastControl) {
                event.preventDefault();
                firstControl.focus();
            }
        }
    });

    const setDashboardMessage = (message, isError = false) => {
        dashboardMessage.textContent = message;
        dashboardMessage.classList.toggle('is-error', isError);
    };

    const showDashboard = () => {
        accountWorkspace.hidden = false;
        authPanel.hidden = true;
        authIntro.hidden = true;
        authIntro.inert = false;
        dashboardPanel.hidden = false;
        document.body.classList.remove('auth-open');
        document.body.classList.add('workspace-active');
    };

    googleButton.addEventListener('click', async () => {
        setAuthMessage('');
        googleButton.disabled = true;
        updateGoogleButtonLabel();

        try {
            const { error } = await signInWithGoogle();

            if (error) {
                throw error;
            }
        } catch (error) {
            setAuthMessage(
                error instanceof Error ? error.message : 'We could not connect to Google. Please try again.',
                true,
            );
            googleButton.disabled = false;
            updateGoogleButtonLabel();
        }
    });

    signOutButton.addEventListener('click', async () => {
        signOutButton.disabled = true;
        setDashboardMessage('');

        try {
            const { error } = await signOut();

            if (error) {
                throw error;
            }

            await onSignedOut();
            dashboardPanel.hidden = true;
            authIntro.hidden = false;
            authPanel.hidden = true;
            accountWorkspace.hidden = true;
            document.body.classList.remove('workspace-active');
            setAuthMessage('You are signed out.');
        } catch (error) {
            setDashboardMessage(
                error instanceof Error ? error.message : 'We could not sign you out. Please try again.',
                true,
            );
        } finally {
            signOutButton.disabled = false;
        }
    });

    const initializeWorkspace = async () => {
        try {
            const { data, error } = await getCurrentSession();

            if (error) {
                throw error;
            }

            if (data.session) {
                const { user, projects } = await fetchWorkspace();
                showDashboard();
                await onAuthenticated(user, projects);
            }
        } catch (error) {
            setAuthMessage(
                error instanceof Error ? error.message : 'We could not load your account. Please refresh the page.',
                true,
            );
        }
    };

    void initializeWorkspace();
};
