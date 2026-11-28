import { createProject, fetchProjects, joinProject } from '../services/projectService';
import { formatDeadline, getProfileName } from '../utils/format';

export const initializeProjectWorkspace = ({ onOpenProject }) => {
    const dashboardMessage = document.querySelector('#dashboard-message');
    const createProjectToggle = document.querySelector('#create-project-toggle');
    const joinProjectToggle = document.querySelector('#join-project-toggle');
    const createProjectPanel = document.querySelector('#create-project-panel');
    const joinProjectPanel = document.querySelector('#join-project-panel');
    const createProjectForm = document.querySelector('#create-project-form');
    const joinProjectForm = document.querySelector('#join-project-form');
    const createProjectSubmit = document.querySelector('#create-project-submit');
    const joinProjectSubmit = document.querySelector('#join-project-submit');
    const projectNameInput = document.querySelector('#project-name');
    const courseCodeInput = document.querySelector('#course-code');
    const finalDeadlineInput = document.querySelector('#final-deadline');
    const inviteCodeInput = document.querySelector('#invite-code');
    const projectCount = document.querySelector('#project-count');
    const emptyProjects = document.querySelector('#empty-projects');
    const projectsList = document.querySelector('#projects-list');
    let currentUser = null;

    const setDashboardMessage = (message, isError = false) => {
        dashboardMessage.textContent = message;
        dashboardMessage.classList.toggle('is-error', isError);
    };

    const closeProjectPanels = () => {
        createProjectPanel.hidden = true;
        joinProjectPanel.hidden = true;
    };

    const createProjectCard = (project) => {
        const card = document.createElement('article');
        card.className = 'project-card';

        const cardHeader = document.createElement('div');
        cardHeader.className = 'project-card-header';

        const title = document.createElement('h4');
        title.textContent = project.name;

        const memberships = project.project_members ?? [];
        const currentMembership = memberships.find((membership) => membership.user_id === currentUser.id);
        const role = document.createElement('span');
        role.className = 'project-role';
        role.textContent = currentMembership?.role === 'leader' ? 'Leader' : 'Member';
        cardHeader.append(title, role);

        const course = document.createElement('p');
        course.className = 'project-course';
        course.textContent = project.course_code || 'Group project';

        const meta = document.createElement('div');
        meta.className = 'project-meta';

        const deadline = document.createElement('span');
        deadline.textContent = formatDeadline(project.final_deadline);

        const memberCount = document.createElement('span');
        memberCount.textContent = `${memberships.length} ${memberships.length === 1 ? 'member' : 'members'}`;
        meta.append(deadline, memberCount);

        const roster = document.createElement('div');
        roster.className = 'project-roster';

        const rosterLabel = document.createElement('span');
        rosterLabel.className = 'project-roster-label';
        rosterLabel.textContent = 'Project team';

        const rosterNames = memberships.map((membership) => getProfileName(membership.profiles));
        const rosterText = document.createElement('span');
        rosterText.textContent = rosterNames.slice(0, 3).join(', ')
            + (rosterNames.length > 3 ? ` +${rosterNames.length - 3} more` : '');
        roster.append(rosterLabel, rosterText);

        const invite = document.createElement('div');
        invite.className = 'project-invite';

        const inviteLabel = document.createElement('span');
        inviteLabel.textContent = 'Invite code';

        const inviteCode = document.createElement('code');
        inviteCode.textContent = project.invite_code;
        invite.append(inviteLabel, inviteCode);

        const openButton = document.createElement('button');
        openButton.type = 'button';
        openButton.className = 'open-project-button';
        openButton.textContent = 'Open project →';
        openButton.addEventListener('click', () => {
            void onOpenProject(project);
        });

        card.append(cardHeader, course, meta, roster, invite, openButton);

        return card;
    };

    const loadProjects = async () => {
        setDashboardMessage('');
        projectCount.textContent = '';
        emptyProjects.hidden = true;
        projectsList.replaceChildren();

        try {
            const projects = await fetchProjects();

            projectCount.textContent = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`;
            emptyProjects.hidden = projects.length > 0;
            projectsList.replaceChildren(...projects.map(createProjectCard));

            return true;
        } catch (error) {
            setDashboardMessage(
                error instanceof Error ? error.message : 'We could not load your projects. Please try again.',
                true,
            );

            return false;
        }
    };

    const submitProjectForm = async (projectForm, submitButton, submitText, action, successMessage) => {
        const buttonLabel = submitButton.querySelector('span');
        submitButton.disabled = true;
        buttonLabel.textContent = 'Please wait...';
        setDashboardMessage('');

        try {
            const { error } = await action();

            if (error) {
                throw error;
            }

            projectForm.reset();
            closeProjectPanels();

            if (await loadProjects()) {
                setDashboardMessage(successMessage);
            }
        } catch (error) {
            setDashboardMessage(
                error instanceof Error ? error.message : 'We could not complete that request. Please try again.',
                true,
            );
        } finally {
            submitButton.disabled = false;
            buttonLabel.textContent = submitText;
        }
    };

    createProjectToggle.addEventListener('click', () => {
        const shouldOpen = createProjectPanel.hidden;
        closeProjectPanels();
        createProjectPanel.hidden = !shouldOpen;

        if (shouldOpen) {
            projectNameInput.focus();
        }
    });

    joinProjectToggle.addEventListener('click', () => {
        const shouldOpen = joinProjectPanel.hidden;
        closeProjectPanels();
        joinProjectPanel.hidden = !shouldOpen;

        if (shouldOpen) {
            inviteCodeInput.focus();
        }
    });

    document.querySelector('#cancel-create-project').addEventListener('click', closeProjectPanels);
    document.querySelector('#cancel-join-project').addEventListener('click', closeProjectPanels);

    createProjectForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const name = projectNameInput.value.trim();

        if (!name || !currentUser) {
            setDashboardMessage('Enter a project title and sign in to create a project.', true);
            return;
        }

        await submitProjectForm(
            createProjectForm,
            createProjectSubmit,
            'Create project',
            () => createProject({
                name,
                course_code: courseCodeInput.value.trim() || null,
                final_deadline: finalDeadlineInput.value || null,
            }),
            'Project created. Share its invite code with your team.',
        );
    });

    joinProjectForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const inviteCode = inviteCodeInput.value.trim().toUpperCase();

        if (!/^[A-F0-9]{16}$/.test(inviteCode)) {
            setDashboardMessage('Enter the 16-character invite code from your project leader.', true);
            return;
        }

        await submitProjectForm(
            joinProjectForm,
            joinProjectSubmit,
            'Join project',
            () => joinProject(inviteCode),
            'You joined the project.',
        );
    });

    return {
        setUser(user) {
            currentUser = user;
        },
        loadProjects,
        clear() {
            currentUser = null;
            closeProjectPanels();
            projectCount.textContent = '';
            projectsList.replaceChildren();
            emptyProjects.hidden = true;
            setDashboardMessage('');
        },
    };
};
