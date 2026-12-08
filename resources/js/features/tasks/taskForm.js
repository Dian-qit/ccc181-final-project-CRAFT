

export const createTaskForm = (context) => {
    const { elements, state, actions } = context;

    const setTaskFormMessage = (message, isError = false) => {
        elements.taskFormMessage.textContent = message;
        elements.taskFormMessage.classList.toggle('is-error', isError);
    };

    const closeTaskForm = () => {
        if (elements.taskFormDialog.open) {
            elements.taskFormDialog.close();
        }

        elements.taskForm.reset();
        state.editingTaskId = null;
        state.taskFormProject = null;
        state.taskFormProjects = [];
        elements.taskProjectField.hidden = true;
        elements.taskProjectInput.required = false;
        setTaskFormMessage('');
    };

    const openTaskForm = (task = null, { projects = null, dueDate = '' } = {}) => {
        if (!state.selectedProject && projects === null) {
            return;
        }

        actions.closeTaskDetails();
        state.editingTaskId = task?.id ?? null;
        elements.taskForm.reset();
        state.taskFormProjects = projects ?? [];
        state.taskFormProject = projects === null ? state.selectedProject : projects.length === 1 ? projects[0] : null;
        elements.taskProjectField.hidden = projects === null;
        elements.taskProjectInput.required = projects !== null;
        elements.taskProjectInput.replaceChildren();
        if (projects !== null) {
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = projects.length ? 'Choose a project' : 'No projects available';
            elements.taskProjectInput.append(placeholder);
            for (const project of projects) {
                const option = document.createElement('option');
                option.value = project.id;
                option.textContent = project.name;
                elements.taskProjectInput.append(option);
            }
            elements.taskProjectInput.value = state.taskFormProject?.id ?? '';
        }
        elements.saveTaskButton.disabled = projects !== null && projects.length === 0;
        elements.taskFormTitle.textContent = task ? 'Edit task' : 'Create a task';
        elements.saveTaskLabel.textContent = task ? 'Save changes' : 'Create task';
        elements.taskTitleInput.value = task?.title ?? '';
        elements.taskDueDateInput.value = task?.due_date ?? dueDate;
        elements.taskDescriptionInput.value = task?.description ?? '';
        elements.taskStatusInput.value = task?.status ?? 'not_started';

        const selectedUserIds = projects !== null ? [state.currentUser.id]
            : (task?.task_assignees ?? []).map((assignment) => assignment.user_id);
        actions.populateAssigneeOptions(state.taskFormProject ?? {}, selectedUserIds);
        setTaskFormMessage(projects?.length === 0 ? 'Create or join a project before adding a task.' : '');
        elements.taskFormDialog.showModal();
        if (projects !== null && !state.taskFormProject) {
            elements.taskProjectInput.focus();
        } else {
            elements.taskTitleInput.focus();
        }
    };

    return { setTaskFormMessage, closeTaskForm, openTaskForm };
};
