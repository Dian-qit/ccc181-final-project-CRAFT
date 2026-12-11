import { formatDeadline } from '../../utils/format';
import { taskStatusLabels } from './taskLabels';
import { createProfileIdentity } from '../../utils/avatar';
import { followWorkspaceLink, workspacePath } from '../../utils/workspaceRoutes';

export const createTaskRendering = (context) => {
    const { elements, state, actions, callbacks } = context;
    let detailsRefreshPending = false;

    const createAssigneeList = (assignees) => {
        const list = document.createElement('span');
        list.className = 'task-assignee-list';
        for (const assignment of assignees) {
            const member = state.selectedProject?.project_members?.find(({ user_id }) => user_id === assignment.user_id);
            list.append(createProfileIdentity(member?.profiles ?? assignment.profiles));
        }
        return list;
    };

    const hasSubmissionDraft = () => {
        const activeElement = document.activeElement;
        const isEditing = elements.taskDetailsContent.contains?.(activeElement)
            && activeElement?.matches?.('input, textarea');
        return isEditing || [...elements.taskDetailsContent.querySelectorAll('input, textarea')].some((input) => {
            return input.type === 'file' ? input.files?.length > 0 : Boolean(input.value?.trim());
        });
    };

    const createTaskStatusControl = (task, editable = true) => {
        if (!editable || !actions.canUpdateTaskStatus(task)) {
            const status = document.createElement('span');
            status.className = `task-status task-status-${task.status}`;
            status.textContent = taskStatusLabels[task.status] ?? task.status;

            return status;
        }

        const status = document.createElement('select');
        status.className = `task-status task-status-${task.status} task-status-control`;
        status.setAttribute('aria-label', `Update status for ${task.title}`);

        for (const [statusValue, statusLabel] of Object.entries(taskStatusLabels)) {
            const option = document.createElement('option');
            option.value = statusValue;
            option.textContent = statusLabel;
            status.append(option);
        }

        status.value = task.status;
        status.addEventListener('change', () => {
            status.className = `task-status task-status-${status.value} task-status-control`;
            void actions.updateTaskStatus(task, status);
        });

        return status;
    };

    const renderTaskDetails = () => {
        detailsRefreshPending = false;
        const task = state.projectTasks.find((projectTask) => projectTask.id === state.activeTaskDetailsId);

        if (!task) {
            closeTaskDetails();
            return;
        }

        elements.taskDetailsContent.replaceChildren(createTaskCard(task, {
            showActions: false,
            showSubmissions: true,
            interactive: false,
        }));
    };

    const openTaskDetails = (task, { notify = true } = {}) => {
        state.activeTaskDetailsId = task.id;
        actions.setTaskMessage('');
        renderTaskDetails();
        elements.taskDetailsDialog.showModal();
        if (notify) { callbacks.onTaskOpened?.(state.selectedProject.id, task.id); }
    };

    const closeTaskDetails = ({ notify = true } = {}) => {
        const taskId = state.activeTaskDetailsId;
        state.activeTaskDetailsId = null;

        if (elements.taskDetailsDialog.open) {
            elements.taskDetailsDialog.close();
        }
        if (notify && taskId) { callbacks.onTaskClosed?.(state.selectedProject?.id); }
    };

    const createTaskActionsMenu = (task) => {
        const menu = document.createElement('details');
        menu.className = 'task-actions-menu';
        menu.dataset.taskActionsMenu = '';

        const trigger = document.createElement('summary');
        trigger.setAttribute('aria-label', `Actions for ${task.title}`);
        trigger.title = `Actions for ${task.title}`;
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('aria-hidden', 'true');

        for (const verticalPosition of [5, 12, 19]) {
            const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            dot.setAttribute('cx', '12');
            dot.setAttribute('cy', String(verticalPosition));
            dot.setAttribute('r', '1.7');
            icon.append(dot);
        }

        trigger.append(icon);

        const menuItems = document.createElement('div');
        menuItems.className = 'task-actions-menu-items';

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.textContent = 'Edit task';
        editButton.addEventListener('click', () => {
            menu.open = false;
            actions.openTaskForm(task);
        });

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-task-button';
        deleteButton.textContent = 'Delete task';
        deleteButton.addEventListener('click', () => {
            menu.open = false;
            actions.requestTaskDeletion(task, deleteButton);
        });

        menuItems.append(editButton, deleteButton);
        menu.append(trigger, menuItems);
        return menu;
    };

    const createTaskCard = (task, {
        showActions = true,
        showSubmissions = false,
        interactive = true,
    } = {}) => {
        const card = document.createElement('article');
        card.className = 'task-card';

        const header = document.createElement('div');
        header.className = 'task-card-header';

        const title = document.createElement('h4');
        title.className = 'task-card-title';
        if (interactive) {
            const titleButton = document.createElement('a');
            titleButton.href = workspacePath({ projectId: task.project_id, taskId: task.id });
            titleButton.className = 'task-card-title-button';
            titleButton.textContent = task.title;
            titleButton.setAttribute('aria-haspopup', 'dialog');
            titleButton.addEventListener('click', (event) => followWorkspaceLink(event, () => openTaskDetails(task)));
            title.append(titleButton);
        } else {
            title.id = 'task-details-title';
            title.textContent = task.title;
        }

        const status = createTaskStatusControl(task, interactive);

        header.append(title, status);

        if (showActions && interactive && actions.canManageTask(task)) {
            const cardActions = document.createElement('div');
            cardActions.className = 'task-card-actions';
            cardActions.append(createTaskActionsMenu(task));
            header.append(cardActions);
        }

        card.append(header);

        if (task.description) {
            const description = document.createElement('p');
            description.className = 'task-card-description';
            description.textContent = task.description;
            card.append(description);
        }

        const meta = document.createElement('div');
        meta.className = 'task-card-meta';
        const dueDate = document.createElement('span');
        dueDate.textContent = task.due_date ? formatDeadline(task.due_date) : 'No due date';
        meta.append(dueDate);
        card.append(meta);

        const assignees = task.task_assignees ?? [];

        if (assignees.length > 0) {
            const assigneeNames = document.createElement('p');
            assigneeNames.className = 'task-card-assignees';
            const label = document.createElement('span');
            label.textContent = 'Assigned to ';
            assigneeNames.append(label, createAssigneeList(assignees));
            card.append(assigneeNames);
        }

        if (showSubmissions) {
            card.append(actions.createSubmissionPanel(task));
        }

        if (interactive) {
            card.addEventListener('click', (event) => {
                if (event.target.closest('button, input, select, a, summary, details, label, textarea')) {
                    return;
                }

                openTaskDetails(task);
            });
        }

        return card;
    };

    const createTaskTableRow = (task) => {
        const row = document.createElement('tr');

        const titleCell = document.createElement('th');
        titleCell.scope = 'row';
        const taskTitleButton = document.createElement('a');
        taskTitleButton.href = workspacePath({ projectId: task.project_id, taskId: task.id });
        taskTitleButton.className = 'task-table-title-button';
        taskTitleButton.textContent = task.title;
        taskTitleButton.setAttribute('aria-haspopup', 'dialog');
        taskTitleButton.addEventListener('click', (event) => followWorkspaceLink(event, () => openTaskDetails(task)));
        titleCell.append(taskTitleButton);

        const assignedCell = document.createElement('td');
        const assignees = task.task_assignees ?? [];
        if (assignees.length > 0) {
            assignedCell.append(createAssigneeList(assignees));
        } else {
            assignedCell.textContent = 'Unassigned';
        }

        const statusCell = document.createElement('td');
        statusCell.append(createTaskStatusControl(task));

        const dueCell = document.createElement('td');
        dueCell.textContent = task.due_date
            ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
                .format(new Date(`${task.due_date}T00:00:00`))
            : '—';

        const submissionCell = document.createElement('td');
        const submissionCount = task.task_submissions?.length ?? 0;
        submissionCell.textContent = `${submissionCount} ${submissionCount === 1 ? 'submission' : 'submissions'}`;

        const actionsCell = document.createElement('td');
        actionsCell.className = 'task-table-actions';

        const viewButton = document.createElement('button');
        viewButton.type = 'button';
        viewButton.className = 'task-table-action';
        viewButton.textContent = 'View';
        viewButton.setAttribute('aria-haspopup', 'dialog');
        viewButton.addEventListener('click', () => openTaskDetails(task));
        actionsCell.append(viewButton);

        if (actions.canManageTask(task)) {
            actionsCell.append(createTaskActionsMenu(task));
        }

        row.addEventListener('click', (event) => {
            if (event.target.closest('button, input, select, a, textarea, label, details, summary')) {
                return;
            }

            openTaskDetails(task);
        });

        row.append(titleCell, assignedCell, statusCell, dueCell, submissionCell, actionsCell);

        return [row];
    };

    const createTaskBoardColumn = (statusValue, statusLabel, tasks) => {
        const column = document.createElement('section');
        column.className = `task-board-column task-board-column-${statusValue}`;

        const heading = document.createElement('div');
        heading.className = 'task-board-heading';

        const title = document.createElement('h4');
        title.textContent = statusLabel;

        const count = document.createElement('span');
        count.textContent = String(tasks.length);
        heading.append(title, count);

        const cards = document.createElement('div');
        cards.className = 'task-board-cards';
        cards.replaceChildren(...tasks.map(createTaskCard));
        column.append(heading, cards);

        return column;
    };

    const renderTasks = ({ preserveDrafts = false } = {}) => {
        const filter = elements.taskStatusFilter.value;
        const visibleTasks = filter === 'all'
            ? state.projectTasks
            : state.projectTasks.filter((task) => task.status === filter);

        elements.taskCount.textContent = `${state.projectTasks.length} ${state.projectTasks.length === 1 ? 'task' : 'tasks'}`;
        elements.emptyTasks.hidden = visibleTasks.length > 0;
        elements.taskBoard.hidden = visibleTasks.length === 0 || state.taskViewMode !== 'board';
        elements.tasksList.hidden = visibleTasks.length === 0 || state.taskViewMode !== 'list';
        elements.tasksTableBody.replaceChildren(...visibleTasks.flatMap(createTaskTableRow));
        elements.manageTaskCount.textContent = `${state.projectTasks.length} ${state.projectTasks.length === 1 ? 'task' : 'tasks'}`;
        const manageTaskRows = state.projectTasks.flatMap(createTaskTableRow);

        if (manageTaskRows.length === 0) {
            const emptyRow = document.createElement('tr');
            const emptyCell = document.createElement('td');
            emptyCell.colSpan = 6;
            emptyCell.className = 'manage-tasks-empty';
            emptyCell.textContent = 'No tasks yet. Create a task to get started.';
            emptyRow.append(emptyCell);
            manageTaskRows.push(emptyRow);
        }

        elements.manageTasksTableBody.replaceChildren(...manageTaskRows);
        elements.taskBoard.replaceChildren(...Object.entries(taskStatusLabels).map(([statusValue, statusLabel]) => {
            const statusTasks = visibleTasks.filter((task) => task.status === statusValue);

            return createTaskBoardColumn(statusValue, statusLabel, statusTasks);
        }));

        if (elements.taskDetailsDialog.open) {
            const taskExists = state.projectTasks.some(({ id }) => id === state.activeTaskDetailsId);
            if (taskExists && preserveDrafts && hasSubmissionDraft()) {
                detailsRefreshPending = true;
            } else {
                renderTaskDetails();
            }
        }

        if (visibleTasks.length === 0) {
            const title = elements.emptyTasks.querySelector('h4');
            const description = elements.emptyTasks.querySelector('p');
            const noTasksExist = state.projectTasks.length === 0;

            title.textContent = noTasksExist ? 'No tasks yet' : 'No matching tasks';
            description.textContent = noTasksExist
                ? 'Create the first task and assign responsibility to your teammates.'
                : 'Try a different status filter.';
        }
    };

    elements.taskDetailsContent.addEventListener('focusout', () => {
        queueMicrotask(() => {
            if (detailsRefreshPending && elements.taskDetailsDialog.open && !hasSubmissionDraft()) {
                renderTaskDetails();
            }
        });
    });

    return { renderTasks, openTaskDetails, closeTaskDetails };
};
