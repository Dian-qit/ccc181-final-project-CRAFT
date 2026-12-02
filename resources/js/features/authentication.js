import {
    getCurrentSession,
    signInWithGoogle,
    signOut,
} from '../services/authService';

export const initializeAuthentication = ({ onAuthenticated, onSignedOut }) => {
    const authIntro = document.querySelector('#auth-intro');
    const authPanel = document.querySelector('#auth-panel');
    const dashboardPanel = document.querySelector('#dashboard-panel');
    const googleButton = document.querySelector('#google-auth-button');
    const googleButtonLabel = document.querySelector('#google-button-label');
    const formMessage = document.querySelector('#form-message');
    const dashboardGreeting = document.querySelector('#dashboard-greeting');
    const dashboardMessage = document.querySelector('#dashboard-message');
    const signOutButton = document.querySelector('#sign-out-button');

    const setAuthMessage = (message, isError = false) => {
        formMessage.textContent = message;
        formMessage.classList.toggle('is-error', isError);
    };

    const setDashboardMessage = (message, isError = false) => {
        dashboardMessage.textContent = message;
        dashboardMessage.classList.toggle('is-error', isError);
    };

    const showDashboard = (user) => {
        authPanel.hidden = true;
        authIntro.hidden = true;
        dashboardPanel.hidden = false;
        document.body.classList.add('workspace-active');
        dashboardGreeting.textContent = user.user_metadata?.full_name
            ? `Welcome, ${user.user_metadata.full_name}`
            : `Signed in as ${user.email ?? 'your account'}`;
    };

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
            authPanel.hidden = false;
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
