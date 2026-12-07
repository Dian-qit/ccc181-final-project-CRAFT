import { fetchProjectActivity } from '../../services/activityService';
import { formatActivityTimestamp, getProfileName } from '../../utils/format';
import { taskStatusLabels, submissionStatusLabels } from './taskLabels';

export const createProjectActivity = (context) => {
    const { elements, state, projectDataCache } = context;

    const formatActivityMessage = (activity) => {
        const actorName = getProfileName(activity.profiles);

        if (activity.event_type === 'task_created') {
            return `${actorName} created “${activity.task_title}”.`;
        }

        if (activity.event_type === 'task_deleted') {
            return `${actorName} deleted “${activity.task_title}”.`;
        }

        const changes = activity.changes ?? {};

        if (activity.event_type === 'submission_uploaded') {
            const fileCount = changes.file_count ?? 0;
            const linkCount = changes.link_count ?? 0;
            const attachmentCount = fileCount + linkCount;
            const attachmentSummary = [
                fileCount > 0 ? `${fileCount} ${fileCount === 1 ? 'file' : 'files'}` : null,
                linkCount > 0 ? `${linkCount} ${linkCount === 1 ? 'link' : 'links'}` : null,
            ].filter(Boolean).join(' and ');

            return `${actorName} submitted ${attachmentSummary || `${attachmentCount} attachments`} for “${activity.task_title}”.`;
        }

        if (activity.event_type === 'submission_reviewed') {
            const nextStatus = submissionStatusLabels[changes.status?.to] ?? changes.status?.to;

            return `${actorName} set a submission to ${nextStatus ?? 'for review'} for “${activity.task_title}”.`;
        }

        const descriptions = [];

        if (changes.title) {
            descriptions.push('renamed the task');
        }

        if (changes.status) {
            const previousStatus = taskStatusLabels[changes.status.from] ?? changes.status.from;
            const nextStatus = taskStatusLabels[changes.status.to] ?? changes.status.to;
            descriptions.push(`changed status from ${previousStatus} to ${nextStatus}`);
        }

        if (changes.description) {
            descriptions.push('updated the description');
        }

        if (changes.due_date) {
            descriptions.push('updated the due date');
        }

        const addedAssignees = changes.assignees_added?.length ?? 0;
        const removedAssignees = changes.assignees_removed?.length ?? 0;

        if (addedAssignees > 0) {
            descriptions.push(`assigned ${addedAssignees} ${addedAssignees === 1 ? 'member' : 'members'}`);
        }

        if (removedAssignees > 0) {
            descriptions.push(`unassigned ${removedAssignees} ${removedAssignees === 1 ? 'member' : 'members'}`);
        }

        const changeDescription = descriptions.length > 0 ? descriptions.join(', ') : 'updated';

        return `${actorName} ${changeDescription} “${activity.task_title}”.`;
    };

    const renderActivity = (activities) => {
        elements.activityMessage.classList.remove('is-error');
        elements.activityCount.textContent = `${activities.length} ${activities.length === 1 ? 'update' : 'updates'}`;
        elements.activityList.replaceChildren();

        if (activities.length === 0) {
            elements.activityMessage.textContent = 'No activity yet. Task updates will appear here.';
            return;
        }

        elements.activityMessage.textContent = '';
        elements.activityMessage.classList.remove('is-error');
        elements.activityList.replaceChildren(...activities.map((activity) => {
            const item = document.createElement('li');
            item.className = 'activity-item';

            const description = document.createElement('p');
            description.className = 'activity-description';
            description.textContent = formatActivityMessage(activity);

            const timestamp = document.createElement('time');
            timestamp.className = 'activity-timestamp';
            timestamp.dateTime = activity.created_at;
            timestamp.textContent = formatActivityTimestamp(activity.created_at);

            item.append(description, timestamp);

            return item;
        }));
    };

    const restoreActivity = () => {
        const activities = projectDataCache.get(state.selectedProject.id, 'activity');

        if (activities !== undefined) {
            renderActivity(activities);
        } else {
            elements.activityList.replaceChildren();
            elements.activityCount.textContent = '';
            elements.activityMessage.textContent = '';
            elements.activityMessage.classList.remove('is-error');
        }
    };

    const loadActivity = async () => {
        if (!state.selectedProject || elements.projectActivityView.hidden) {
            return;
        }

        const projectId = state.selectedProject.id;
        const sequence = ++state.activityLoadSequence;
        const cachedActivity = projectDataCache.get(projectId, 'activity');

        if (cachedActivity !== undefined) {
            renderActivity(cachedActivity);
        }

        if (cachedActivity === undefined || !projectDataCache.isFresh(projectId, 'activity')) {
            elements.activityMessage.textContent = cachedActivity === undefined ? 'Loading activity...' : 'Updating activity...';
            elements.activityMessage.classList.remove('is-error');
        }

        try {
            const activities = await projectDataCache.load(projectId, 'activity', () => fetchProjectActivity(projectId));

            if (sequence === state.activityLoadSequence && state.selectedProject?.id === projectId) {
                renderActivity(activities);
                return true;
            }
            return false;
        } catch (error) {
            if (sequence === state.activityLoadSequence && state.selectedProject?.id === projectId) {
                elements.activityMessage.textContent = error instanceof Error
                    ? `We could not load project activity: ${error.message}`
                    : 'We could not load project activity. Please try again.';
                elements.activityMessage.classList.add('is-error');
            }
            return false;
        }
    };

    return { loadActivity, restoreActivity };
};
