import { formatDeadline, formatInviteCode, getProfileName } from '../../utils/format';
import { createProfileAvatar, createProfileIdentity } from '../../utils/avatar';

export const createProjectManagement = (context) => {
    const { elements, state, actions } = context;

    const populateAssigneeOptions = (project, selectedUserIds = []) => {
        elements.assigneeOptions.replaceChildren();

        for (const membership of project.project_members ?? []) {
            const label = document.createElement('label');
            label.className = 'assignee-option';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = membership.user_id;
            checkbox.checked = selectedUserIds.includes(membership.user_id);

            const name = document.createElement('span');
            name.textContent = getProfileName(membership.profiles);

            label.append(checkbox, createProfileAvatar(membership.profiles), name);
            elements.assigneeOptions.append(label);
        }
    };

    const setManageMessage = (message, isError = false) => {
        elements.manageMessage.textContent = message;
        elements.manageMessage.classList.toggle('is-error', isError);
    };

    const renderProjectMembers = (list, members, canRemoveMembers = false) => {
        list.replaceChildren();

        if (members.length === 0) {
            const emptyMessage = document.createElement('li');
            emptyMessage.className = 'manage-members-empty';
            emptyMessage.textContent = 'No members yet.';
            list.append(emptyMessage);
        }

        for (const membership of members) {
            const item = document.createElement('li');
            item.className = 'manage-member';

            const memberInfo = document.createElement('div');
            memberInfo.className = 'manage-member-info';

            const memberName = createProfileIdentity(membership.profiles);
            memberName.className = 'person-identity manage-member-name';

            const memberRole = document.createElement('span');
            memberRole.className = membership.role === 'leader'
                ? 'manage-member-role is-leader'
                : 'manage-member-role';
            memberRole.textContent = membership.role === 'leader' ? 'Leader' : 'Member';
            memberInfo.append(memberName, memberRole);
            item.append(memberInfo);

            if (canRemoveMembers && membership.role === 'member' && membership.user_id !== state.currentUser?.id) {
                const removeButton = document.createElement('button');
                removeButton.type = 'button';
                removeButton.className = 'manage-remove-member';
                removeButton.textContent = 'Remove';
                removeButton.setAttribute('aria-label', `Remove ${getProfileName(membership.profiles)} from project`);
                removeButton.addEventListener('click', () => {
                    state.pendingMemberRemoval = membership;
                    elements.memberRemoveName.textContent = getProfileName(membership.profiles);
                    elements.memberRemoveMessage.textContent = '';
                    elements.memberRemoveMessage.classList.remove('is-error');
                    elements.confirmMemberRemoveButton.disabled = false;
                    elements.memberRemoveDialog.showModal();
                });
                item.append(removeButton);
            }

            list.append(item);
        }
    };

    const renderManageProject = () => {
        if (!state.selectedProject) {
            return;
        }

        const project = state.selectedProject;
        const course = project.course_code || 'Not set';
        const deadline = project.final_deadline ? formatDeadline(project.final_deadline) : 'No deadline';
        const members = project.project_members ?? [];
        const memberCount = `${members.length} ${members.length === 1 ? 'member' : 'members'}`;

        elements.manageProjectCourse.textContent = course;
        elements.manageProjectDeadline.textContent = deadline;
        elements.manageProjectInvite.textContent = formatInviteCode(project.invite_code);
        elements.manageMemberCount.textContent = memberCount;
        renderProjectMembers(elements.manageMembersList, members, actions.isProjectLeader());

        elements.overviewProjectName.textContent = project.name;
        elements.overviewProjectCourse.textContent = course;
        elements.overviewProjectDeadline.textContent = deadline;
        elements.overviewMemberCount.textContent = memberCount;
        renderProjectMembers(elements.overviewMembersList, members);
    };

    const closeProjectEditDialog = () => {
        if (elements.projectEditDialog.open) {
            elements.projectEditDialog.close();
        }

        elements.projectEditForm.reset();
        elements.projectEditMessage.textContent = '';
        elements.projectEditMessage.classList.remove('is-error');
    };

    const openProjectEditDialog = () => {
        if (!state.selectedProject || !actions.isProjectLeader()) {
            return;
        }

        elements.projectEditName.value = state.selectedProject.name;
        elements.projectEditCourse.value = state.selectedProject.course_code ?? '';
        elements.projectEditDeadline.value = state.selectedProject.final_deadline ?? '';
        elements.projectEditMessage.textContent = '';
        elements.projectEditMessage.classList.remove('is-error');
        elements.projectEditDialog.showModal();
        elements.projectEditName.focus();
    };

    const closeMemberRemoveDialog = () => {
        state.pendingMemberRemoval = null;
        elements.memberRemoveMessage.textContent = '';
        elements.memberRemoveMessage.classList.remove('is-error');

        if (elements.memberRemoveDialog.open) {
            elements.memberRemoveDialog.close();
        }
    };

    return {
        populateAssigneeOptions,
        setManageMessage,
        renderManageProject,
        closeProjectEditDialog,
        openProjectEditDialog,
        closeMemberRemoveDialog,
    };
};
