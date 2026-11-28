export const formatDeadline = (deadline) => {
    if (!deadline) {
        return 'No final deadline';
    }

    return `Due ${new Date(`${deadline}T00:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })}`;
};

export const formatActivityTimestamp = (timestamp) => {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(timestamp));
};

export const getProfileName = (profileRelation) => {
    const profile = Array.isArray(profileRelation) ? profileRelation[0] : profileRelation;

    return profile?.full_name || 'Team member';
};
