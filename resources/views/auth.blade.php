<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#1c0c0f">
    <meta name="description" content="A shared workspace for student group projects. Assign tasks, submit your work, and keep everyone on the same page with CRAFT.">
    <link rel="icon" type="image/svg+xml" href="{{ asset('craft-mark.svg') }}">
    <meta name="supabase-url" content="{{ config('services.supabase.url') }}">
    <meta name="supabase-anon-key" content="{{ config('services.supabase.anon_key') }}">
    <title>CRAFT | Collaborative work, made clear</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    <main class="auth-layout">
        <section class="landing-page" id="auth-intro" aria-labelledby="brand-name">
            <div class="landing-hero">
                <div class="landing-center">
                    <img class="landing-mark" src="{{ asset('craft-mark.svg') }}" alt="" width="112" height="112">
                    <h1 id="brand-name">CRAFT</h1>
                    <ol class="landing-progress" aria-label="From assigned to done">
                        <li><span aria-hidden="true"></span>Assigned</li>
                        <li><span aria-hidden="true"></span>In progress</li>
                        <li><span aria-hidden="true"></span>In review</li>
                        <li class="is-done"><span aria-hidden="true"><svg class="ui-icon" focusable="false" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg></span>Done</li>
                    </ol>
                    <p class="landing-description">Everyone knows what they own, and when it is due.</p>
                    <div class="landing-actions">
                        <button class="landing-primary" type="button" data-open-auth>Get started</button>
                        <button class="landing-secondary" type="button" data-open-auth>Log in</button>
                    </div>
                </div>

                <aside class="landing-note note-task" aria-label="Example assigned task">
                    <h2>Draft slides</h2>
                    <div class="note-task-bottom"><span class="note-due">Due soon</span><span class="note-avatar">AN</span></div>
                </aside>
                <aside class="landing-note note-checklist" aria-label="Example task checklist">
                    <h2>Checklist</h2>
                    <ul>
                        <li><span class="note-checkbox is-checked" aria-hidden="true"><svg class="ui-icon" focusable="false" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg></span>Outline<span class="sr-only">, completed</span></li>
                        <li><span class="note-checkbox is-checked" aria-hidden="true"><svg class="ui-icon" focusable="false" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg></span>First draft<span class="sr-only">, completed</span></li>
                        <li><span class="note-checkbox" aria-hidden="true"></span>Review<span class="sr-only">, pending</span></li>
                    </ul>
                </aside>
                <aside class="landing-note note-checkin" aria-label="Example group check-in">
                    <h2>Check-in</h2>
                    <p>Hi! Just checking in on the presentation. Need anything?</p>
                </aside>
                <aside class="landing-note note-contribution" aria-label="Example project contributions">
                    <h2>Contributions</h2>
                    <div class="note-person"><span>Ana</span><strong>3 of 4</strong></div><div class="note-track"><span style="width:75%"></span></div>
                    <div class="note-person"><span>Mark</span><strong>2 of 3</strong></div><div class="note-track"><span style="width:66.67%"></span></div>
                </aside>
            </div>

            <section class="landing-features" id="how-it-works" aria-label="How CRAFT works">
                <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><circle cx="12" cy="7" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></svg></span><h2>Assign</h2><p>Every task gets an owner and a due date.</p></article>
                <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M12 16V3m-5 5 5-5 5 5M5 17v4h14v-4" /></svg></span><h2>Submit</h2><p>Upload files or links as proof of work.</p></article>
                <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7Zm4 11h4" /></svg></span><h2>Follow up</h2><p>Keep up with your group’s progress before deadlines slip.</p></article>
            </section>
            <footer class="landing-footer">CRAFT · A shared space for student projects.</footer>
        </section>

        <section class="form-panel" id="account-workspace" aria-label="CRAFT account and project workspace" hidden>
            <div class="form-wrap" id="auth-panel" role="dialog" aria-modal="true" aria-labelledby="login-heading" hidden>
                <button class="auth-close" id="close-auth" type="button" aria-label="Close sign in"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
                <img class="auth-mark" src="{{ asset('craft-mark.svg') }}" alt="" width="56" height="56">
                <h2 id="login-heading">Welcome to CRAFT</h2>
                <p class="login-tagline">Projects, tasks, and deadlines in one place.</p>

                <button class="google-button" id="google-auth-button" type="button">
                    <svg class="google-mark" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.3c1.9-1.7 2.9-4.2 2.9-7.4ZM12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2 .9-3.4.9a6 6 0 0 1-5.6-4.1H3v2.6A10 10 0 0 0 12 22ZM6.4 13.9a6 6 0 0 1 0-3.8V7.5H3a10 10 0 0 0 0 9l3.4-2.6ZM12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A9.5 9.5 0 0 0 12 2a10 10 0 0 0-9 5.5l3.4 2.6A6 6 0 0 1 12 6Z" /></svg>
                    <span id="google-button-label">Continue with Google</span>
                </button>
                <p class="form-message" id="form-message" role="status" aria-live="polite"></p>
                <ul class="login-features" aria-label="CRAFT features">
                    <li>Projects</li>
                    <li>Tasks</li>
                    <li>Deadlines</li>
                </ul>
            </div>

            <div class="dashboard-wrap" id="dashboard-panel" hidden>
                <header class="workspace-topbar">
                    <a class="workspace-brand" href="{{ route('home') }}" aria-label="CRAFT home"><img src="{{ asset('craft-mark.svg') }}" alt="" width="30" height="30">CRAFT</a>
                    <button class="signout-button" id="sign-out-button" type="button">Log out</button>
                </header>

                <div class="workspace-shell">
                    <nav class="workspace-nav" aria-label="Workspace navigation">
                        <button class="workspace-nav-button is-active" id="workspace-projects-nav" type="button" data-workspace-view="projects" aria-current="page" title="Projects">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M8 5V3.5h8V5M8 10h8M8 14h5" /></svg>
                            <span class="workspace-nav-label">Projects</span>
                        </button>
                        <button class="workspace-nav-button" id="workspace-tasks-nav" type="button" data-workspace-view="tasks" title="My tasks">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 7 1.5 1.5L8 6M11 7h9M4 13l1.5 1.5L8 12M11 13h9M4 19l1.5 1.5L8 18M11 19h9" /></svg>
                            <span class="workspace-nav-label">My tasks</span>
                        </button>
                        <button class="workspace-nav-button" id="workspace-calendar-nav" type="button" data-workspace-view="calendar" title="Calendar">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" /></svg>
                            <span class="workspace-nav-label">Calendar</span>
                        </button>
                    </nav>
                    <div class="workspace-main">
                <div id="project-overview">
                <header class="dashboard-header project-overview-header">
                    <div class="dashboard-title">
                        <h2 id="dashboard-title">My projects</h2>
                        <span class="project-count" id="project-count"></span>
                    </div>
                    <div class="dashboard-actions">
                        <button class="dashboard-action-button dashboard-action-secondary" id="create-project-toggle" type="button">Create project</button>
                        <button class="dashboard-action-button" id="join-project-toggle" type="button">Join with code</button>
                    </div>
                </header>

                <p class="dashboard-message" id="dashboard-message" role="status" aria-live="polite"></p>

                <dialog class="project-dialog" id="create-project-dialog" aria-labelledby="create-project-title">
                    <section class="project-form-card">
                        <h3 id="create-project-title">Create a project</h3>
                        <p class="project-dialog-message" id="create-project-message" role="status" aria-live="polite"></p>
                        <form id="create-project-form">
                            <div class="project-field-grid">
                                <div class="field-group">
                                    <label for="project-name">Project title</label>
                                    <input id="project-name" name="name" type="text" autocomplete="off" maxlength="120" placeholder="e.g. CRAFT Capstone" required>
                                </div>
                                <div class="field-group">
                                    <label for="course-code">Course code <span class="optional-label">Optional</span></label>
                                    <input id="course-code" name="courseCode" type="text" maxlength="40" placeholder="e.g. CCC181">
                                </div>
                            </div>
                            <div class="field-group">
                                <label for="final-deadline">Final deadline <span class="optional-label">Optional</span></label>
                                <input id="final-deadline" name="finalDeadline" type="date">
                            </div>
                            <div class="project-form-actions">
                                <button class="submit-button" id="create-project-submit" type="submit">
                                    <span>Create project</span>
                                    <svg class="button-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                </button>
                                <button class="text-button" id="cancel-create-project" type="button">Cancel</button>
                            </div>
                        </form>
                    </section>
                </dialog>

                <dialog class="project-dialog" id="join-project-dialog" aria-labelledby="join-project-title">
                    <section class="project-form-card">
                        <h3 id="join-project-title">Join a project</h3>
                        <p class="project-form-description">Enter the invite code shared by a member of the project.</p>
                        <p class="project-dialog-message" id="join-project-message" role="status" aria-live="polite"></p>
                        <form id="join-project-form">
                            <div class="field-group">
                                <label for="invite-code">Project invite code</label>
                                <input id="invite-code" name="inviteCode" type="text" minlength="16" maxlength="25" pattern="(?:CRAFT-)?[A-Fa-f0-9-]{16,19}" autocomplete="off" autocapitalize="characters" placeholder="CRAFT-7C91-AB23-D4E5-F607" required>
                            </div>
                            <div class="project-form-actions">
                                <button class="submit-button" id="join-project-submit" type="submit">
                                    <span>Join project</span>
                                    <svg class="button-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                </button>
                                <button class="text-button" id="cancel-join-project" type="button">Cancel</button>
                            </div>
                        </form>
                    </section>
                </dialog>

                <section class="projects-section" aria-labelledby="dashboard-title">
                    <div class="empty-projects" id="empty-projects" hidden>
                        <svg class="empty-project-icon" aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M12 3.5 14.2 9.8 20.5 12l-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2L12 3.5Z" />
                        </svg>
                        <h4>No projects yet</h4>
                        <p>Create a project for your group or join one with an invite code.</p>
                    </div>
                    <div class="projects-grid" id="projects-list"></div>
                </section>
                </div>

                <dialog class="project-delete-dialog" id="project-delete-dialog" aria-labelledby="project-delete-heading">
                    <div class="project-delete-dialog-content">
                        <button class="task-management-close" id="close-project-delete" type="button" aria-label="Cancel project deletion">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                        </button>
                        <h3 id="project-delete-heading">Delete project?</h3>
                        <p>Deleting <strong id="project-delete-name"></strong> permanently removes its tasks, submissions, and activity. To confirm, type the project name below.</p>
                        <label class="project-delete-confirm-label" for="project-delete-confirmation">Project name</label>
                        <input class="project-delete-confirm-input" id="project-delete-confirmation" type="text" autocomplete="off" spellcheck="false">
                        <p class="project-delete-message" id="project-delete-message" role="status" aria-live="polite"></p>
                        <div class="task-delete-actions">
                            <button class="text-button" id="cancel-project-delete" type="button">Cancel</button>
                            <button class="delete-confirm-button" id="confirm-project-delete" type="button" disabled>Delete project</button>
                        </div>
                    </div>
                </dialog>

                <section class="project-detail-panel" id="project-detail-panel" aria-labelledby="selected-project-title" hidden>
                    <button class="back-button" id="back-to-projects" type="button">
                        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 18-6-6 6-6M8 12h12" /></svg>
                        All projects
                    </button>
                    <header class="project-detail-header">
                        <div>
                            <h2 id="selected-project-title"></h2>
                            <p class="project-detail-subtitle" id="selected-project-subtitle"></p>
                        </div>
                        <button class="invite-button" id="open-invite-dialog" type="button">Invite</button>
                    </header>

                    <dialog class="invite-dialog" id="invite-dialog" aria-labelledby="invite-dialog-title">
                        <div class="invite-dialog-content">
                            <h2 id="invite-dialog-title">Invite members</h2>
                            <p>Share this group code. Members join from “My projects”.</p>
                            <div class="invite-code-row">
                                <code id="selected-project-invite"></code>
                                <button class="copy-invite-button" id="copy-invite-code" type="button">Copy code</button>
                            </div>
                            <p class="invite-copy-message" id="invite-copy-message" role="status" aria-live="polite"></p>
                            <div class="invite-dialog-actions">
                                <button class="text-button" id="close-invite-dialog" type="button">Cancel</button>
                            </div>
                        </div>
                    </dialog>

                    <div class="project-workspace-layout">
                        <nav class="project-tabs project-sidebar" role="tablist" aria-label="Project sections">
                            <button class="project-tab is-active" id="project-tasks-tab" type="button" role="tab" aria-selected="true" aria-controls="project-tasks-view">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 7 1.5 1.5L9 6M12 7h7M5 13l1.5 1.5L9 12M12 13h7M5 19l1.5 1.5L9 18M12 19h7" /></svg>
                                <span>Tasks</span>
                            </button>
                            <button class="project-tab" id="project-activity-tab" type="button" role="tab" aria-selected="false" aria-controls="project-activity-view">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 7v5l3 2M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" /></svg>
                                <span>Activity</span>
                            </button>
                            <button class="project-tab" id="project-manage-tab" type="button" role="tab" aria-selected="false" aria-controls="project-manage-view" hidden>
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1Z" /></svg>
                                <span>Manage</span>
                            </button>
                        </nav>
                        <div class="project-content">

                    <section id="project-tasks-view" role="tabpanel" aria-labelledby="project-tasks-tab">
                    <div class="task-toolbar">
                        <div class="projects-heading">
                            <span class="project-count" id="task-count"></span>
                        </div>
                        <div class="task-toolbar-controls">
                            <div class="task-view-toggle" role="group" aria-label="Task layout">
                                <button class="task-view-button is-active" id="task-view-board" type="button" aria-pressed="true">Board</button>
                                <button class="task-view-button" id="task-view-list" type="button" aria-pressed="false">List</button>
                            </div>
                            <label class="filter-label" for="task-status-filter">Status</label>
                            <select id="task-status-filter">
                                <option value="all">All tasks</option>
                                <option value="not_started">Not started</option>
                                <option value="in_progress">In progress</option>
                                <option value="completed">Completed</option>
                            </select>
                            <button class="new-task-button" id="new-task-toggle" type="button"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>New task</button>
                        </div>
                    </div>

                    <p class="dashboard-message" id="task-message" role="status" aria-live="polite"></p>

                    <div class="empty-projects" id="empty-tasks" hidden>
                        <svg class="empty-project-icon" aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M12 3.5 14.2 9.8 20.5 12l-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2L12 3.5Z" />
                        </svg>
                        <h4>No tasks yet</h4>
                        <p>Create the first task and assign responsibility to your teammates.</p>
                    </div>
                    <div class="task-board" id="task-board" aria-label="Tasks by status"></div>
                    <div class="tasks-table-wrap tasks-list" id="tasks-list">
                        <table class="tasks-table">
                            <thead>
                                <tr>
                                    <th scope="col">Task</th>
                                    <th scope="col">Assigned</th>
                                    <th scope="col">Status</th>
                                    <th scope="col">Due</th>
                                    <th scope="col">Submitted</th>
                                    <th scope="col">Actions</th>
                                </tr>
                            </thead>
                            <tbody id="tasks-table-body"></tbody>
                        </table>
                    </div>
                    </section>

                    <dialog class="task-form-dialog" id="task-form-dialog" aria-labelledby="task-form-title">
                        <div class="task-form-dialog-content">
                            <button class="task-management-close" id="close-task-form" type="button" aria-label="Close task form">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <section class="project-form-card task-form-card">
                                <h3 id="task-form-title">Create a task</h3>
                                <p class="task-form-message" id="task-form-message" role="status" aria-live="polite"></p>
                                <form id="task-form">
                                    <div class="project-field-grid">
                                        <div class="field-group">
                                            <label for="task-title">Task title</label>
                                            <input id="task-title" name="title" type="text" maxlength="160" placeholder="e.g. Draft the project outline" required>
                                        </div>
                                        <div class="field-group">
                                            <label for="task-due-date">Due date <span class="optional-label">Optional</span></label>
                                            <input id="task-due-date" name="dueDate" type="date">
                                        </div>
                                    </div>
                                    <div class="field-group">
                                        <label for="task-description">Description <span class="optional-label">Optional</span></label>
                                        <textarea id="task-description" name="description" rows="3" maxlength="4000" placeholder="Add helpful context or acceptance criteria"></textarea>
                                    </div>
                                    <div class="field-group">
                                        <label for="task-status">Status</label>
                                        <select id="task-status" name="status">
                                            <option value="not_started">Not started</option>
                                            <option value="in_progress">In progress</option>
                                            <option value="completed">Completed</option>
                                        </select>
                                    </div>
                                    <fieldset class="assignee-fieldset">
                                        <legend>Assign to <span class="optional-label">Optional</span></legend>
                                        <div class="assignee-options" id="assignee-options"></div>
                                    </fieldset>
                                    <div class="project-form-actions">
                                        <button class="submit-button" id="save-task-button" type="submit">
                                            <span id="save-task-label">Create task</span>
                                            <svg class="button-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                        </button>
                                        <button class="text-button" id="cancel-task-form" type="button">Cancel</button>
                                    </div>
                                </form>
                            </section>
                        </div>
                    </dialog>

                    <dialog class="task-delete-dialog" id="task-delete-dialog" aria-labelledby="task-delete-heading">
                        <div class="task-delete-dialog-content">
                            <button class="task-management-close" id="close-task-delete" type="button" aria-label="Cancel task deletion">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <h3 id="task-delete-heading">Delete task?</h3>
                            <p>You are about to delete <strong id="task-delete-title"></strong>. This cannot be undone.</p>
                            <label class="task-delete-confirm-label" for="task-delete-confirmation">Type DELETE to confirm</label>
                            <input class="task-delete-confirm-input" id="task-delete-confirmation" type="text" autocomplete="off" spellcheck="false">
                            <div class="task-delete-actions">
                                <button class="text-button" id="cancel-task-delete" type="button">Cancel</button>
                                <button class="delete-confirm-button" id="confirm-task-delete" type="button" disabled>Delete task</button>
                            </div>
                        </div>
                    </dialog>

                    <dialog class="task-details-dialog" id="task-details-dialog" aria-labelledby="task-details-title">
                        <div class="task-details-dialog-content">
                            <button class="task-details-close" id="close-task-details" type="button" aria-label="Close task details">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <p class="task-details-message" id="task-details-message" role="status" aria-live="polite"></p>
                            <div id="task-details-content"></div>
                        </div>
                    </dialog>

                    <section class="manage-view" id="project-manage-view" role="tabpanel" aria-labelledby="project-manage-tab" hidden>
                        <p class="dashboard-message" id="manage-message" role="status" aria-live="polite"></p>
                        <div class="manage-overview-grid">
                            <section class="manage-panel" aria-labelledby="manage-project-heading">
                                <header class="manage-panel-header">
                                    <h3 id="manage-project-heading">Project details</h3>
                                    <span class="manage-role-badge">Leader</span>
                                </header>
                                <dl class="manage-project-details">
                                    <div><dt>Course code</dt><dd id="manage-project-course"></dd></div>
                                    <div><dt>Final deadline</dt><dd id="manage-project-deadline"></dd></div>
                                    <div><dt>Invite code</dt><dd><code id="manage-project-invite"></code></dd></div>
                                </dl>
                                <div class="manage-project-actions">
                                    <button class="task-table-action" id="edit-project-button" type="button">Edit project</button>
                                    <button class="task-table-action delete-task-button" id="manage-delete-project-button" type="button">Delete project</button>
                                </div>
                            </section>

                            <section class="manage-panel" aria-labelledby="manage-members-heading">
                                <header class="manage-panel-header">
                                    <h3 id="manage-members-heading">Members</h3>
                                    <span class="project-count" id="manage-member-count"></span>
                                </header>
                                <ul class="manage-members-list" id="manage-members-list"></ul>
                                <div class="manage-invite-row">
                                    <button class="invite-button" id="manage-invite-button" type="button">Invite members</button>
                                </div>
                            </section>
                        </div>

                        <section class="manage-panel manage-tasks-panel" aria-labelledby="manage-tasks-heading">
                            <header class="manage-panel-header">
                                <div>
                                    <h3 id="manage-tasks-heading">Tasks</h3>
                                    <span class="project-count" id="manage-task-count"></span>
                                </div>
                                <button class="new-task-button" id="manage-new-task-button" type="button">+ Create task</button>
                            </header>
                            <div class="tasks-table-wrap">
                                <table class="tasks-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Task</th>
                                            <th scope="col">Assigned</th>
                                            <th scope="col">Status</th>
                                            <th scope="col">Due</th>
                                            <th scope="col">Submitted</th>
                                            <th scope="col">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody id="manage-tasks-table-body"></tbody>
                                </table>
                            </div>
                        </section>
                    </section>

                    <dialog class="project-edit-dialog" id="project-edit-dialog" aria-labelledby="project-edit-heading">
                        <div class="project-edit-dialog-content">
                            <button class="task-management-close" id="close-project-edit" type="button" aria-label="Close project editor">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <h3 id="project-edit-heading">Edit project</h3>
                            <p class="project-edit-message" id="project-edit-message" role="status" aria-live="polite"></p>
                            <form id="project-edit-form">
                                <div class="field-group">
                                    <label for="edit-project-name">Project name</label>
                                    <input id="edit-project-name" name="name" type="text" autocomplete="off" maxlength="120" required>
                                </div>
                                <div class="field-group">
                                    <label for="edit-project-course">Course code <span class="optional-label">Optional</span></label>
                                    <input id="edit-project-course" name="courseCode" type="text" maxlength="40">
                                </div>
                                <div class="field-group">
                                    <label for="edit-project-deadline">Final deadline <span class="optional-label">Optional</span></label>
                                    <input id="edit-project-deadline" name="finalDeadline" type="date">
                                </div>
                                <div class="project-form-actions">
                                    <button class="submit-button" id="save-project-edit" type="submit">Save changes</button>
                                    <button class="text-button" id="cancel-project-edit" type="button">Cancel</button>
                                </div>
                            </form>
                        </div>
                    </dialog>

                    <dialog class="member-remove-dialog" id="member-remove-dialog" aria-labelledby="member-remove-heading">
                        <div class="member-remove-dialog-content">
                            <button class="task-management-close" id="close-member-remove" type="button" aria-label="Cancel member removal">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <h3 id="member-remove-heading">Remove project member?</h3>
                            <p>Remove <strong id="member-remove-name"></strong> from this project? Their task assignments will also be cleared; their past submissions will remain in the project history.</p>
                            <p class="member-remove-message" id="member-remove-message" role="status" aria-live="polite"></p>
                            <div class="task-delete-actions">
                                <button class="text-button" id="cancel-member-remove" type="button">Cancel</button>
                                <button class="delete-confirm-button" id="confirm-member-remove" type="button">Remove member</button>
                            </div>
                        </div>
                    </dialog>

                    <section class="activity-section" id="project-activity-view" role="tabpanel" aria-labelledby="project-activity-tab" hidden>
                        <div class="projects-heading">
                            <h3 id="activity-section-title">Activity</h3>
                            <span class="project-count" id="activity-count"></span>
                        </div>
                        <p class="activity-message" id="activity-message" role="status" aria-live="polite">No activity yet.</p>
                        <ol class="activity-list" id="activity-list" role="log" aria-labelledby="activity-section-title" aria-live="polite"></ol>
                    </section>
                        </div>
                    </div>
                </section>
                <section class="workspace-personal-view" id="workspace-tasks-view" aria-labelledby="workspace-tasks-title" hidden>
                    <header class="workspace-view-header">
                        <div>
                            <h2 id="workspace-tasks-title">My tasks</h2>
                        </div>
                    </header>
                    <p class="dashboard-message" id="workspace-tasks-message" role="status" aria-live="polite"></p>
                    <div class="workspace-task-list" id="workspace-task-list"></div>
                    <div class="empty-projects" id="workspace-tasks-empty" hidden>
                        <h4>No assigned tasks yet</h4>
                    </div>
                </section>
                <section class="workspace-personal-view" id="workspace-calendar-view" aria-labelledby="workspace-calendar-title" hidden>
                    <header class="workspace-view-header workspace-calendar-header">
                        <div>
                            <h2 id="workspace-calendar-title">Calendar</h2>
                        </div>
                        <div class="workspace-calendar-controls">
                            <button class="workspace-calendar-step" id="calendar-previous" type="button" aria-label="Previous month">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 18-6-6 6-6" /></svg>
                            </button>
                            <h3 id="calendar-month-label"></h3>
                            <button class="workspace-calendar-step" id="calendar-next" type="button" aria-label="Next month">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m10 18 6-6-6-6" /></svg>
                            </button>
                        </div>
                    </header>
                    <p class="dashboard-message" id="workspace-calendar-message" role="status" aria-live="polite"></p>
                    <div class="workspace-calendar-grid" id="workspace-calendar-grid" role="group" aria-label="Calendar dates"></div>
                    <div class="empty-projects" id="workspace-calendar-empty" hidden>
                        <h4>No deadlines to show</h4>
                    </div>
                </section>
            </div>
        </section>
    </main>
</body>
</html>
