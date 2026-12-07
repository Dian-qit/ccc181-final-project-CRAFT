import { saveProjectTask } from '../../services/taskService';

export const bindTaskEvents = (context) => {
    const { elements, state, actions } = context;

    elements.backToProjects.addEventListener('click', actions.closeProject);
    elements.closeTaskDetailsButton.addEventListener('click', actions.closeTaskDetails);
    elements.taskDetailsDialog.addEventListener('close', () => {
        state.activeTaskDetailsId = null;
    });
    elements.taskDetailsDialog.addEventListener('click', (event) => {
        if (event.target === elements.taskDetailsDialog) {
            actions.closeTaskDetails();
        }
    });
    elements.closeTaskFormButton.addEventListener('click', actions.closeTaskForm);
    elements.cancelTaskForm.addEventListener('click', actions.closeTaskForm);
    elements.taskFormDialog.addEventListener('close', () => {
        elements.taskForm.reset();
        state.editingTaskId = null;
        actions.setTaskFormMessage('');
    });
    elements.taskFormDialog.addEventListener('click', (event) => {
        if (event.target === elements.taskFormDialog) {
            actions.closeTaskForm();
        }
    });
    elements.taskDeleteConfirmation.addEventListener('input', () => {
        elements.confirmTaskDeleteButton.disabled = elements.taskDeleteConfirmation.value !== 'DELETE';
    });
    elements.cancelTaskDeleteButton.addEventListener('click', actions.closeTaskDeleteDialog);
    elements.closeTaskDeleteButton.addEventListener('click', actions.closeTaskDeleteDialog);
    elements.confirmTaskDeleteButton.addEventListener('click', () => {
        if (elements.taskDeleteConfirmation.value !== 'DELETE') {
            return;
        }

        const pendingDeletion = state.pendingTaskDeletion;
        state.pendingTaskDeletion = null;
        elements.taskDeleteConfirmation.value = '';
        elements.taskDeleteDialog.close();

        if (pendingDeletion) {
            void actions.deleteTask(pendingDeletion.task, pendingDeletion.button);
        }
    });
    elements.taskDeleteDialog.addEventListener('click', (event) => {
        if (event.target === elements.taskDeleteDialog) {
            actions.closeTaskDeleteDialog();
        }
    });
    elements.taskDeleteDialog.addEventListener('close', () => {
        state.pendingTaskDeletion = null;
        elements.taskDeleteConfirmation.value = '';
        elements.confirmTaskDeleteButton.disabled = true;
    });
    document.addEventListener('click', (event) => {
        document.querySelectorAll('[data-task-actions-menu][open]').forEach((menu) => {
            if (!menu.contains(event.target)) {
                menu.open = false;
            }
        });
    });
    elements.newTaskToggle.addEventListener('click', () => {
        if (!elements.taskFormDialog.open) {
            actions.openTaskForm();
        } else {
            actions.closeTaskForm();
        }
    });

    elements.taskStatusFilter.addEventListener('change', actions.renderTasks);

    elements.taskForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const title = elements.taskTitleInput.value.trim();

        if (!state.selectedProject || !title) {
            actions.setTaskFormMessage('Enter a task title before saving.', true);
            return;
        }

        const taskId = state.editingTaskId;
        const successMessage = taskId ? 'Task updated.' : 'Task created.';
        elements.saveTaskButton.disabled = true;
        elements.saveTaskLabel.textContent = 'Saving...';
        actions.setTaskFormMessage('');

        try {
            const { error } = await saveProjectTask({
                id: taskId,
                projectId: state.selectedProject.id,
                title,
                description: elements.taskDescriptionInput.value,
                dueDate: elements.taskDueDateInput.value || null,
                status: elements.taskStatusInput.value,
                assigneeIds: Array.from(
                    elements.assigneeOptions.querySelectorAll('input:checked'),
                    (checkbox) => checkbox.value,
                ),
            });

            if (error) {
                throw error;
            }

            actions.closeTaskForm();

            if (await actions.loadTasks()) {
                actions.setTaskMessage(successMessage);
            }
            await actions.loadActivity();
        } catch (error) {
            actions.setTaskFormMessage(
                error instanceof Error ? error.message : 'We could not save that task. Please try again.',
                true,
            );
        } finally {
            elements.saveTaskButton.disabled = false;
            elements.saveTaskLabel.textContent = taskId ? 'Save changes' : 'Create task';
        }
    });
};
