import { fetchWorkspaceTasks } from '../services/taskService';
import { getWorkspaceVersion } from '../services/apiClient';
import { followWorkspaceLink, workspacePath } from '../utils/workspaceRoutes';

const taskCacheLifetime = 30_000;

const taskStatusLabels = {
    not_started: 'Not started',
    in_progress: 'In progress',
    completed: 'Completed',
};

const formatTaskDate = (dateValue) => {
    if (!dateValue) {
        return 'No due date';
    }

    const [year, month, day] = dateValue.slice(0, 10).split('-').map(Number);
    const date = new Date(year, month - 1, day);

    return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(date);
};

const getProjectName = (task) => {
    return task.project?.name ?? task.projects?.name ?? 'Project';
};

export const initializeWorkspaceNavigation = ({ onCloseProject, onOpenTask, onCreateTask, onNavigateView, onNavigateTask }) => {
    const projectOverview = document.querySelector('#project-overview');
    const projectDetailPanel = document.querySelector('#project-detail-panel');
    const projectMessage = document.querySelector('#dashboard-message');
    const tasksView = document.querySelector('#workspace-tasks-view');
    const calendarView = document.querySelector('#workspace-calendar-view');
    const tasksList = document.querySelector('#workspace-task-list');
    const tasksMessage = document.querySelector('#workspace-tasks-message');
    const tasksEmpty = document.querySelector('#workspace-tasks-empty');
    const calendarGrid = document.querySelector('#workspace-calendar-grid');
    const calendarMessage = document.querySelector('#workspace-calendar-message');
    const calendarEmpty = document.querySelector('#workspace-calendar-empty');
    const calendarMonthLabel = document.querySelector('#calendar-month-label');
    const previousMonthButton = document.querySelector('#calendar-previous');
    const nextMonthButton = document.querySelector('#calendar-next');
    const navigationButtons = [...document.querySelectorAll('[data-workspace-view]')];
    let currentUser = null;
    let workspaceTasks = [];
    let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    let taskLoadSequence = 0;
    let tasksRequest = null;
    let hasLoadedTasks = false;
    let tasksLoadedAt = 0;
    let loadedWorkspaceVersion = -1;
    let activeView = 'projects';

    const setMessage = (element, message, isError = false) => {
        element.textContent = message;
        element.classList.toggle('is-error', isError);
    };

    const openTask = async (task) => {
        try {
            if (onNavigateTask) {
                return await onNavigateTask(task.project_id, task.id);
            }
            await setView('projects');
            const opened = await onOpenTask(task.project_id, task.id);

            if (!opened) {
                setMessage(projectMessage, 'We could not open that task. Refresh your projects and try again.', true);
            }
        } catch (error) {
            const message = error instanceof Error
                ? `We could not open that task: ${error.message}`
                : 'We could not open that task. Please try again.';
            setMessage(projectMessage, message, true);
        }
    };

    const createTaskItem = (task, isCalendarItem = false) => {
        const item = document.createElement('a');
        item.href = workspacePath({ projectId: task.project_id, taskId: task.id });
        item.className = isCalendarItem ? 'workspace-calendar-task' : 'workspace-task-item';
        item.setAttribute('aria-label', `${task.title}, ${getProjectName(task)}`);

        const title = document.createElement('span');
        title.className = isCalendarItem ? 'workspace-calendar-task-title' : 'workspace-task-title';
        title.textContent = task.title;

        const project = document.createElement('span');
        project.className = isCalendarItem ? 'workspace-calendar-task-project' : 'workspace-task-project';
        project.textContent = getProjectName(task);

        item.append(title, project);

        if (!isCalendarItem) {
            const dueDate = document.createElement('span');
            dueDate.className = 'workspace-task-due-date';
            dueDate.textContent = formatTaskDate(task.due_date);

            const status = document.createElement('span');
            status.className = `task-status task-status-${task.status}`;
            status.textContent = taskStatusLabels[task.status] ?? task.status;
            item.append(dueDate, status);
        }

        item.addEventListener('click', (event) => followWorkspaceLink(event, () => openTask(task)));

        return item;
    };

    const renderTasks = () => {
        tasksList.replaceChildren(...workspaceTasks.map((task) => createTaskItem(task)));
        tasksEmpty.hidden = workspaceTasks.length > 0;
    };

    const renderCalendar = () => {
        const year = calendarMonth.getFullYear();
        const month = calendarMonth.getMonth();
        const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
        const weekdayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
        const dateFormatter = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
        const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
        const tasksByDate = new Map();
        const today = new Date();
        const todayKey = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, '0'),
            String(today.getDate()).padStart(2, '0'),
        ].join('-');

        calendarMonthLabel.textContent = monthFormatter.format(calendarMonth);

        for (const task of workspaceTasks) {
            if (!task.due_date) {
                continue;
            }

            const dateKey = task.due_date.slice(0, 10);
            const tasksForDate = tasksByDate.get(dateKey) ?? [];
            tasksForDate.push(task);
            tasksByDate.set(dateKey, tasksForDate);
        }

        const weekdays = Array.from({ length: 7 }, (_, index) => {
            const monday = new Date(2024, 0, 1 + index);
            const weekday = document.createElement('span');
            weekday.className = 'workspace-calendar-weekday';
            weekday.textContent = weekdayFormatter.format(monday);
            return weekday;
        });

        const days = Array.from({ length: cellCount }, (_, index) => {
            const dayDate = new Date(year, month, index - firstWeekday + 1);
            const dayKey = [
                dayDate.getFullYear(),
                String(dayDate.getMonth() + 1).padStart(2, '0'),
                String(dayDate.getDate()).padStart(2, '0'),
            ].join('-');
            const cell = document.createElement('div');
            cell.className = 'workspace-calendar-day';
            cell.dataset.date = dayKey;
            cell.setAttribute('role', 'group');
            cell.setAttribute('aria-label', dateFormatter.format(dayDate));

            if (dayDate.getMonth() !== month) {
                cell.classList.add('is-outside-month');
            }

            if (dayKey === todayKey) {
                cell.classList.add('is-today');
            }

            const dayNumber = document.createElement('span');
            dayNumber.className = 'workspace-calendar-day-number';
            dayNumber.textContent = String(dayDate.getDate());
            const createButton = document.createElement('button');
            createButton.type = 'button';
            createButton.className = 'workspace-calendar-day-create';
            createButton.setAttribute('aria-label', `Create a task for ${dateFormatter.format(dayDate)}`);
            createButton.setAttribute('aria-haspopup', 'dialog');
            createButton.title = `Create a task for ${dateFormatter.format(dayDate)}`;
            const addIcon = document.createElement('span');
            addIcon.className = 'workspace-calendar-day-add';
            addIcon.setAttribute('aria-hidden', 'true');
            addIcon.textContent = '+';
            createButton.append(dayNumber, addIcon);
            createButton.addEventListener('click', () => onCreateTask?.(dayKey));

            const taskList = document.createElement('div');
            taskList.className = 'workspace-calendar-day-tasks';
            taskList.setAttribute('role', 'group');
            taskList.setAttribute('aria-label', `Tasks for ${dateFormatter.format(dayDate)}`);
            cell.append(createButton, taskList);

            const dateTasks = tasksByDate.get(dayKey) ?? [];

            for (const task of dateTasks) {
                taskList.append(createTaskItem(task, true));
            }

            cell.addEventListener('click', (event) => {
                if (event.target === cell) {
                    onCreateTask?.(dayKey);
                }
            });

            return cell;
        });

        calendarGrid.replaceChildren(...weekdays, ...days);
        calendarEmpty.hidden = workspaceTasks.some((task) => Boolean(task.due_date));
    };

    const loadWorkspaceTasks = () => {
        if (!currentUser) {
            setMessage(tasksMessage, 'Sign in to see your tasks.', true);
            setMessage(calendarMessage, 'Sign in to see your calendar.', true);
            return;
        }

        if (tasksRequest) {
            return tasksRequest;
        }

        if (hasLoadedTasks
            && loadedWorkspaceVersion === getWorkspaceVersion()
            && Date.now() - tasksLoadedAt < taskCacheLifetime) {
            return;
        }

        const requestSequence = ++taskLoadSequence;
        const userId = currentUser.id;
        setMessage(tasksMessage, hasLoadedTasks ? 'Updating your tasks...' : 'Loading your tasks...');
        setMessage(calendarMessage, hasLoadedTasks ? 'Updating your calendar...' : 'Loading your calendar...');

        if (!hasLoadedTasks) {
            renderCalendar();
            tasksEmpty.hidden = true;
            calendarEmpty.hidden = true;
        }

        tasksRequest = (async () => {
            try {
                while (requestSequence === taskLoadSequence && currentUser?.id === userId) {
                    const workspaceVersion = getWorkspaceVersion();
                    const tasks = await fetchWorkspaceTasks();

                    if (requestSequence !== taskLoadSequence || currentUser?.id !== userId) {
                        return;
                    }

                    if (workspaceVersion !== getWorkspaceVersion()) {
                        continue;
                    }

                    workspaceTasks = tasks;
                    hasLoadedTasks = true;
                    tasksLoadedAt = Date.now();
                    loadedWorkspaceVersion = workspaceVersion;
                    renderTasks();
                    renderCalendar();
                    setMessage(tasksMessage, '');
                    setMessage(calendarMessage, '');
                    return true;
                }
            } catch (error) {
                if (requestSequence !== taskLoadSequence || currentUser?.id !== userId) {
                    return;
                }

                const message = error instanceof Error
                    ? `We could not load your tasks: ${error.message}`
                    : 'We could not load your tasks. Please try again.';
                setMessage(tasksMessage, message, true);
                setMessage(calendarMessage, message, true);
                return false;
            } finally {
                if (requestSequence === taskLoadSequence) {
                    tasksRequest = null;
                }
            }
        })();

        return tasksRequest;
    };

    async function setView(view) {
        onCloseProject();
        projectOverview.hidden = view !== 'projects';
        projectDetailPanel.hidden = true;
        tasksView.hidden = view !== 'tasks';
        calendarView.hidden = view !== 'calendar';
        activeView = view;

        for (const button of navigationButtons) {
            const isActive = button.dataset.workspaceView === view;
            button.classList.toggle('is-active', isActive);

            if (isActive) {
                button.setAttribute('aria-current', 'page');
            } else {
                button.removeAttribute('aria-current');
            }
        }

        if (view !== 'projects') {
            await loadWorkspaceTasks();
        }
    }

    for (const button of navigationButtons) {
        button.addEventListener('click', (event) => followWorkspaceLink(event, () => onNavigateView
            ? onNavigateView(button.dataset.workspaceView)
            : setView(button.dataset.workspaceView)));
    }

    previousMonthButton.addEventListener('click', () => {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
        renderCalendar();
    });

    nextMonthButton.addEventListener('click', () => {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
        renderCalendar();
    });

    window.addEventListener('focus', () => {
        if (currentUser && activeView !== 'projects') {
            void loadWorkspaceTasks();
        }
    });

    return {
        setView,
        async refresh() {
            if (currentUser && activeView !== 'projects') {
                return (await loadWorkspaceTasks()) !== false;
            }
            return true;
        },
        setUser(user) {
            if (currentUser?.id !== user?.id) {
                this.clear();
            }

            currentUser = user;
        },
        clear() {
            taskLoadSequence += 1;
            currentUser = null;
            workspaceTasks = [];
            tasksRequest = null;
            hasLoadedTasks = false;
            tasksLoadedAt = 0;
            loadedWorkspaceVersion = -1;
            calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
            tasksList.replaceChildren();
            calendarGrid.replaceChildren();
            tasksEmpty.hidden = true;
            calendarEmpty.hidden = true;
            setMessage(tasksMessage, '');
            setMessage(calendarMessage, '');
            void setView('projects');
        },
    };
};
