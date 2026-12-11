import { removeProjectMember, updateProject } from '../../services/projectService';
import { formatDeadline, getProfileName } from '../../utils/format';
import { showActionError, showToast } from '../toastNotifications';

export const bindProjectManagementEvents = (context) => {
    const { elements, state, actions } = context;
    const { onRequestProjectDeletion, onProjectsChanged } = context.callbacks;

    document.querySelector('#edit-project-button').addEventListener('click', actions.openProjectEditDialog);
    document.querySelector('#manage-delete-project-button').addEventListener('click', () => {
        if (state.selectedProject && actions.isProjectLeader()) {
            onRequestProjectDeletion?.(state.selectedProject, actions.closeProject);
        }
    });
    document.querySelector('#manage-invite-button').addEventListener('click', () => {
        elements.inviteCopyMessage.textContent = '';
        elements.inviteCopyMessage.classList.remove('is-error');
        elements.inviteDialog.showModal();
    });
    document.querySelector('#manage-new-task-button').addEventListener('click', () => actions.openTaskForm());
    document.querySelector('#close-project-edit').addEventListener('click', actions.closeProjectEditDialog);
    document.querySelector('#cancel-project-edit').addEventListener('click', actions.closeProjectEditDialog);
    elements.projectEditDialog.addEventListener('close', () => {
        elements.projectEditForm.reset();
        elements.projectEditMessage.textContent = '';
        elements.projectEditMessage.classList.remove('is-error');
    });
    elements.projectEditDialog.addEventListener('click', (event) => {
        if (event.target === elements.projectEditDialog) {
            actions.closeProjectEditDialog();
        }
    });
    elements.projectEditForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        if (!state.selectedProject || !actions.isProjectLeader()) {
            return;
        }

        const name = elements.projectEditName.value.trim();

        if (!name) {
            elements.projectEditMessage.textContent = 'Enter a project name before saving.';
            elements.projectEditMessage.classList.add('is-error');
            return;
        }

        elements.saveProjectEditButton.disabled = true;
        elements.saveProjectEditButton.textContent = 'Saving...';
        elements.projectEditMessage.textContent = '';
        elements.projectEditMessage.classList.remove('is-error');

        try {
            const { data, error } = await updateProject(state.selectedProject.id, {
                name,
                courseCode: elements.projectEditCourse.value.trim() || null,
                finalDeadline: elements.projectEditDeadline.value || null,
            });

            if (error) {
                throw error;
            }

            state.selectedProject = { ...state.selectedProject, ...data };
            elements.selectedProjectTitle.textContent = state.selectedProject.name;
            elements.selectedProjectSubtitle.textContent = [
                state.selectedProject.course_code || 'Group project',
                formatDeadline(state.selectedProject.final_deadline),
            ].join(' · ');
            actions.renderManageProject();
            elements.projectEditDialog.close();
            showToast('Project updated.');
            void onProjectsChanged?.();
        } catch (error) {
            elements.projectEditMessage.textContent = error instanceof Error
                ? error.message
                : 'We could not update the project. Please try again.';
            elements.projectEditMessage.classList.add('is-error');
            showActionError(error, 'We could not update the project. Please try again.');
        } finally {
            elements.saveProjectEditButton.disabled = false;
            elements.saveProjectEditButton.textContent = 'Save changes';
        }
    });
    document.querySelector('#close-member-remove').addEventListener('click', actions.closeMemberRemoveDialog);
    document.querySelector('#cancel-member-remove').addEventListener('click', actions.closeMemberRemoveDialog);
    elements.memberRemoveDialog.addEventListener('click', (event) => {
        if (event.target === elements.memberRemoveDialog) {
            actions.closeMemberRemoveDialog();
        }
    });
    elements.memberRemoveDialog.addEventListener('close', () => {
        state.pendingMemberRemoval = null;
        elements.memberRemoveMessage.textContent = '';
        elements.memberRemoveMessage.classList.remove('is-error');
        elements.confirmMemberRemoveButton.disabled = false;
        elements.confirmMemberRemoveButton.textContent = 'Remove member';
    });
    elements.confirmMemberRemoveButton.addEventListener('click', async () => {
        if (!state.selectedProject || !state.pendingMemberRemoval || !actions.isProjectLeader()) {
            return;
        }

        const member = state.pendingMemberRemoval;
        const memberName = getProfileName(member.profiles);
        elements.confirmMemberRemoveButton.disabled = true;
        elements.confirmMemberRemoveButton.textContent = 'Removing...';
        elements.memberRemoveMessage.textContent = '';
        elements.memberRemoveMessage.classList.remove('is-error');

        try {
            const { error } = await removeProjectMember(state.selectedProject.id, member.user_id);

            if (error) {
                throw error;
            }

            state.selectedProject = {
                ...state.selectedProject,
                project_members: (state.selectedProject.project_members ?? []).filter((membership) => {
                    return membership.user_id !== member.user_id;
                }),
            };
            actions.populateAssigneeOptions(state.selectedProject);
            actions.renderManageProject();
            actions.closeMemberRemoveDialog();
            showToast(`${memberName} was removed from the project.`);
            await actions.loadTasks();
            void onProjectsChanged?.();
        } catch (error) {
            elements.memberRemoveMessage.textContent = error instanceof Error
                ? error.message
                : 'We could not remove this member. Please try again.';
            elements.memberRemoveMessage.classList.add('is-error');
            showActionError(error, 'We could not remove this member. Please try again.');
        } finally {
            elements.confirmMemberRemoveButton.disabled = false;
            elements.confirmMemberRemoveButton.textContent = 'Remove member';
        }
    });
};
