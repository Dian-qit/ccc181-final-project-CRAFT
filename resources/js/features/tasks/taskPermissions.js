

export const createTaskPermissions = (context) => {
    const { state } = context;

    const isProjectLeader = () => {
        return state.selectedProject?.project_members?.some((membership) => {
            return membership.user_id === state.currentUser?.id && membership.role === 'leader';
        }) ?? false;
    };

    const canManageTask = (task) => {
        return isProjectLeader() || task.created_by === state.currentUser?.id;
    };

    const canUpdateTaskStatus = (task) => {
        return isProjectLeader()
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === state.currentUser?.id);
    };

    const canSubmitTaskFiles = (task) => {
        return isProjectLeader()
            || task.created_by === state.currentUser?.id
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === state.currentUser?.id);
    };

    const canReviewSubmission = (task, submission) => {
        if (!state.currentUser || submission.submitted_by === state.currentUser.id) {
            return false;
        }

        return isProjectLeader()
            || task.created_by === state.currentUser.id
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === state.currentUser.id);
    };

    return { isProjectLeader, canManageTask, canUpdateTaskStatus, canSubmitTaskFiles, canReviewSubmission };
};
