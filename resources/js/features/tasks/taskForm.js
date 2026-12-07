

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
        setTaskFormMessage('');
    };

    const openTaskForm = (task = null) => {
        if (!state.selectedProject) {
            return;
        }

        actions.closeTaskDetails();
        state.editingTaskId = task?.id ?? null;
        elements.taskForm.reset();
        elements.taskFormTitle.textContent = task ? 'Edit task' : 'Create a task';
        elements.saveTaskLabel.textContent = task ? 'Save changes' : 'Create task';
        elements.taskTitleInput.value = task?.title ?? '';
        elements.taskDueDateInput.value = task?.due_date ?? '';
        elements.taskDescriptionInput.value = task?.description ?? '';
        elements.taskStatusInput.value = task?.status ?? 'not_started';

        const selectedUserIds = (task?.task_assignees ?? []).map((assignment) => assignment.user_id);
        actions.populateAssigneeOptions(state.selectedProject, selectedUserIds);
        setTaskFormMessage('');
        elements.taskFormDialog.showModal();
        elements.taskTitleInput.focus();
    };

    return { setTaskFormMessage, closeTaskForm, openTaskForm };
};
