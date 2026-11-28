import {
    getCurrentSession,
    signInWithEmail,
    signInWithGoogle,
    signOut,
    signUpWithEmail,
} from '../services/authService';

export const initializeAuthentication = ({ onAuthenticated, onSignedOut }) => {
    const form = document.querySelector('#auth-form');
    const authPanel = document.querySelector('#auth-panel');
    const dashboardPanel = document.querySelector('#dashboard-panel');
    const signInTab = document.querySelector('#sign-in-tab');
    const signUpTab = document.querySelector('#sign-up-tab');
    const nameField = document.querySelector('#name-field');
    const nameInput = document.querySelector('#full-name');
    const confirmPasswordField = document.querySelector('#confirm-password-field');
    const confirmPasswordInput = document.querySelector('#confirm-password');
    const passwordInput = document.querySelector('#password');
    const emailInput = document.querySelector('#email');
    const googleButton = document.querySelector('#google-auth-button');
    const googleButtonLabel = document.querySelector('#google-button-label');
    const formTitle = document.querySelector('#form-title');
    const formSubtitle = document.querySelector('#form-subtitle');
    const submitButton = document.querySelector('#submit-button');
    const submitLabel = document.querySelector('#submit-label');
    const formMessage = document.querySelector('#form-message');
    const dashboardGreeting = document.querySelector('#dashboard-greeting');
    const dashboardMessage = document.querySelector('#dashboard-message');
    const signOutButton = document.querySelector('#sign-out-button');
    let mode = 'sign-in';

    const setAuthMessage = (message, isError = false) => {
        formMessage.textContent = message;
        formMessage.classList.toggle('is-error', isError);
    };

    const setDashboardMessage = (message, isError = false) => {
        dashboardMessage.textContent = message;
        dashboardMessage.classList.toggle('is-error', isError);
    };

    const setMode = (nextMode) => {
        mode = nextMode;
        const isSignUp = mode === 'sign-up';

        signInTab.classList.toggle('is-active', !isSignUp);
        signUpTab.classList.toggle('is-active', isSignUp);
        signInTab.setAttribute('aria-selected', String(!isSignUp));
        signUpTab.setAttribute('aria-selected', String(isSignUp));
        nameField.classList.toggle('is-hidden', !isSignUp);
        confirmPasswordField.classList.toggle('is-hidden', !isSignUp);
        nameInput.disabled = !isSignUp;
        nameInput.required = isSignUp;
        confirmPasswordInput.disabled = !isSignUp;
        confirmPasswordInput.required = isSignUp;
        passwordInput.autocomplete = isSignUp ? 'new-password' : 'current-password';
        formTitle.textContent = isSignUp ? 'Create your account' : 'Welcome back';
        formSubtitle.textContent = isSignUp
            ? 'Set up your CRAFT account and bring your team together.'
            : 'Sign in to pick up where your team left off.';
        submitLabel.textContent = isSignUp ? 'Create your account' : 'Sign in to CRAFT';
        setAuthMessage('');
    };

    const showDashboard = (user) => {
        authPanel.hidden = true;
        dashboardPanel.hidden = false;
        dashboardGreeting.textContent = user.user_metadata?.full_name
            ? `Welcome, ${user.user_metadata.full_name}`
            : `Signed in as ${user.email ?? 'your account'}`;
    };

    signInTab.addEventListener('click', () => setMode('sign-in'));
    signUpTab.addEventListener('click', () => setMode('sign-up'));

    googleButton.addEventListener('click', async () => {
        setAuthMessage('');
        googleButton.disabled = true;
        googleButtonLabel.textContent = 'Connecting to Google...';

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
            googleButtonLabel.textContent = 'Continue with Google';
        }
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setAuthMessage('');

        if (mode === 'sign-up' && passwordInput.value !== confirmPasswordInput.value) {
            setAuthMessage('Those passwords do not match. Please try again.', true);
            confirmPasswordInput.focus();
            return;
        }

        submitButton.disabled = true;
        submitLabel.textContent = mode === 'sign-up' ? 'Creating account...' : 'Signing in...';

        try {
            const result = mode === 'sign-up'
                ? await signUpWithEmail(
                    emailInput.value.trim(),
                    passwordInput.value,
                    nameInput.value.trim(),
                )
                : await signInWithEmail(emailInput.value.trim(), passwordInput.value);

            if (result.error) {
                throw result.error;
            }

            if (result.data.session) {
                showDashboard(result.data.session.user);
                await onAuthenticated(result.data.session.user);
            } else {
                setAuthMessage('Account created. Check your email to confirm your address before signing in.');
            }
        } catch (error) {
            setAuthMessage(
                error instanceof Error ? error.message : 'We could not complete that request. Please try again.',
                true,
            );
        } finally {
            submitButton.disabled = false;
            submitLabel.textContent = mode === 'sign-up' ? 'Create your account' : 'Sign in to CRAFT';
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
            authPanel.hidden = false;
            setMode('sign-in');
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
                showDashboard(data.session.user);
                await onAuthenticated(data.session.user);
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
