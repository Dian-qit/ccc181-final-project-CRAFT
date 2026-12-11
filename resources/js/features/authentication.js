import {
    getCurrentSession,
    signInWithGoogle,
    signOut,
    fetchWorkspace,
} from '../services/authService';
import { saveProfile } from '../services/profileService';
import { parseWorkspacePath } from '../utils/workspaceRoutes';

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
    const authOptions = document.querySelector('#auth-options');
    const setupPanel = document.querySelector('#profile-setup-panel');
    const setupForm = document.querySelector('#profile-setup-form');
    const setupFirstName = document.querySelector('#setup-first-name');
    const setupLastName = document.querySelector('#setup-last-name');
    const setupMessage = document.querySelector('#profile-setup-message');
    const setupSubmit = document.querySelector('#profile-setup-submit');
    const setupSignOut = document.querySelector('#profile-setup-signout');
    setupPanel.hidden = true;
    let setupUser = null;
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
        if (setupUser) {
            return;
        }
        accountWorkspace.hidden = true;
        authPanel.hidden = true;
        authIntro.inert = false;
        document.body.classList.remove('auth-open');
        if (parseWorkspacePath(window.location.pathname)) {
            window.history?.replaceState(null, '', document.body.dataset.homeUrl ?? '/');
        }
        authTrigger?.focus();
    };

    const openAuthentication = (mode = 'login') => {
        authOptions.hidden = false;
        setupPanel.hidden = true;
        authPanel.setAttribute('aria-labelledby', 'login-heading');
        setAuthMode(mode);
        accountWorkspace.hidden = false;
        authPanel.hidden = false;
        authIntro.inert = true;
        document.body.classList.add('auth-open');
        googleButton.focus();
    };

    document.querySelectorAll('[data-open-auth]').forEach((button) => {
        button.addEventListener('click', () => {
            authTrigger = button;
            openAuthentication(button.dataset.openAuth === 'signup' ? 'signup' : 'login');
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

        if (event.key === 'Escape' && !setupUser) {
            closeAuthentication();
        }

        if (event.key === 'Tab') {
            const controls = [...authPanel.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
                .filter((control) => !control.closest('[hidden]'));
            const firstControl = controls[0];
            const lastControl = controls.at(-1);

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

    const acceptWorkspace = async ({ user, projects, account }) => {
        if (account?.profile && !account.profile.profile_completed_at) {
            if (setupUser?.id !== user.id) {
                setupForm.reset();
                setupMessage.textContent = '';
            }
            setupUser = user;
            accountWorkspace.hidden = false;
            authPanel.hidden = false;
            dashboardPanel.hidden = true;
            authOptions.hidden = true;
            setupPanel.hidden = false;
            authIntro.inert = true;
            authPanel.setAttribute('aria-labelledby', 'profile-setup-heading');
            document.body.classList.remove('workspace-active');
            document.body.classList.add('auth-open');
            setupFirstName.focus();
            return;
        }

        setupUser = null;
        setupPanel.hidden = true;
        authOptions.hidden = false;
        showDashboard();
        await onAuthenticated(user, projects, account);
    };

    setupForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!setupUser) {
            return;
        }
        const firstName = setupFirstName.value.trim();
        const lastName = setupLastName.value.trim();
        setupMessage.classList.add('is-error');
        if (!firstName || !lastName) {
            setupMessage.textContent = 'Enter your first name and surname.';
            return;
        }

        setupMessage.textContent = '';
        setupSubmit.disabled = true;
        setupSubmit.textContent = 'Saving your profile...';
        try {
            await saveProfile({ firstName, lastName });
            await acceptWorkspace(await fetchWorkspace());
        } catch (error) {
            setupMessage.textContent = error instanceof Error ? error.message : 'We could not save your profile. Please try again.';
        } finally {
            setupSubmit.disabled = false;
            setupSubmit.textContent = 'Continue to CRAFT';
        }
    });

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

    const logOut = async () => {
        signOutButton.disabled = true;
        setupSignOut.disabled = true;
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
            setupUser = null;
            setupPanel.hidden = true;
            authOptions.hidden = false;
            authIntro.inert = false;
            document.body.classList.remove('auth-open');
            document.body.classList.remove('workspace-active');
            setAuthMessage('You are signed out.');
        } catch (error) {
            if (setupUser) {
                setupMessage.textContent = error instanceof Error ? error.message : 'We could not sign you out. Please try again.';
            }
            setDashboardMessage(
                error instanceof Error ? error.message : 'We could not sign you out. Please try again.',
                true,
            );
        } finally {
            signOutButton.disabled = false;
            setupSignOut.disabled = false;
        }
    };
    signOutButton.addEventListener('click', logOut);
    setupSignOut.addEventListener('click', logOut);

    const initializeWorkspace = async () => {
        try {
            const { data, error } = await getCurrentSession();

            if (error) {
                throw error;
            }

            if (data.session) {
                await acceptWorkspace(await fetchWorkspace());
            } else if (parseWorkspacePath(window.location.pathname)) {
                openAuthentication();
            }
        } catch (error) {
            if (parseWorkspacePath(window.location.pathname)) { openAuthentication(); }
            setAuthMessage(
                error instanceof Error ? error.message : 'We could not load your account. Please refresh the page.',
                true,
            );
        }
    };

    void initializeWorkspace();
};
