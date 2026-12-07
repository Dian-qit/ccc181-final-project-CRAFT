import { deleteProjectTask, updateProjectTaskStatus } from '../../services/taskService';

export const createTaskActions = (context) => {
    const { elements, state, actions } = context;

    const updateTaskStatus = async (task, statusControl) => {
        const previousStatus = task.status;
        const nextStatus = statusControl.value;
        statusControl.disabled = true;
        actions.setTaskMessage('');

        try {
            const { error } = await updateProjectTaskStatus(task.id, nextStatus);

            if (error) {
                throw error;
            }

            if (await actions.loadTasks()) {
                actions.setTaskMessage('Task status updated.');
            }
            await actions.loadActivity();
        } catch (error) {
            statusControl.value = previousStatus;
            statusControl.className = `task-status task-status-${previousStatus} task-status-control`;
            actions.setTaskMessage(
                error instanceof Error ? error.message : 'We could not update that task status. Please try again.',
                true,
            );
        } finally {
            statusControl.disabled = false;
        }
    };

    const requestTaskDeletion = (task, button) => {
        state.pendingTaskDeletion = { task, button };
        elements.taskDeleteTitle.textContent = task.title;
        elements.taskDeleteConfirmation.value = '';
        elements.confirmTaskDeleteButton.disabled = true;
        elements.taskDeleteDialog.showModal();
        elements.taskDeleteConfirmation.focus();
    };

    const deleteTask = async (task, button) => {
        button.disabled = true;
        actions.setTaskMessage('');

        try {
            const { error } = await deleteProjectTask(task.id);

            if (error) {
                throw error;
            }

            if (await actions.loadTasks()) {
                actions.setTaskMessage('Task deleted.');
            }
            await actions.loadActivity();
        } catch (error) {
            actions.setTaskMessage(
                error instanceof Error ? error.message : 'We could not delete that task. Please try again.',
                true,
            );
        } finally {
            button.disabled = false;
        }
    };

    const closeTaskDeleteDialog = () => {
        state.pendingTaskDeletion = null;
        elements.taskDeleteConfirmation.value = '';
        elements.confirmTaskDeleteButton.disabled = true;
        elements.taskDeleteDialog.close();
    };

    return { updateTaskStatus, requestTaskDeletion, deleteTask, closeTaskDeleteDialog };
};
