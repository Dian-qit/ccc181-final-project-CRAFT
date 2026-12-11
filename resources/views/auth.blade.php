<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" data-theme="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#1c0c0f">
    <script>
        try {
            if (localStorage.getItem('craft-theme') === 'light') {
                document.documentElement.dataset.theme = 'light';
                document.querySelector('meta[name="theme-color"]').content = '#f3eae3';
            }
        } catch {
            // Use the default dark theme when browser storage is unavailable.
        }
    </script>
    <meta name="description" content="A shared workspace for student group projects. Assign tasks, submit your work, and keep everyone on the same page with CRAFT.">
    <link rel="icon" type="image/svg+xml" href="{{ asset('craft-mark.svg') }}">
    <meta name="supabase-url" content="{{ config('services.supabase.url') }}">
    <meta name="supabase-anon-key" content="{{ config('services.supabase.anon_key') }}">
    <title>CRAFT | Collaborative work, made clear</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body
    data-home-url="{{ route('home', absolute: false) }}"
    data-projects-url="{{ route('projects.index', absolute: false) }}"
    data-tasks-url="{{ route('tasks.index', absolute: false) }}"
    data-calendar-url="{{ route('calendar', absolute: false) }}"
    data-project-url="{{ route('projects.show', ['project' => '__PROJECT__'], absolute: false) }}"
    data-task-url="{{ route('projects.tasks.show', ['project' => '__PROJECT__', 'task' => '__TASK__'], absolute: false) }}"
>
    <main class="auth-layout">
        <section class="landing-page" id="auth-intro" aria-labelledby="brand-name">
            <x-theme-toggle class="landing-theme-toggle" />
            <span class="landing-eyebrow">MSU-IIT · STUDENT WORKSPACE</span>
            <div class="landing-hero">
                <div class="landing-mark"><svg width="120" height="120" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M42 49 C28 54 14 47 14 33 L14 14 L25 22 Q32 19.5 39 22 L50 14 L50 35"/><path d="M25 35 L30 40 L39 30"/></g></svg></div>
                <h1 id="brand-name">CRAFT</h1>
                <div class="landing-progress" role="img" aria-label="Task progress: Assigned, In progress, Needs help, Done">
                    <svg viewBox="0 0 360 76" width="340" aria-hidden="true" focusable="false">
                        <line class="landing-progress-track" x1="30" y1="24" x2="330" y2="24" stroke-width="2" stroke-linecap="round"/>
                        <line class="landing-progress-line" x1="30" y1="24" x2="330" y2="24" stroke-width="2" stroke-linecap="round"/>
                        <circle class="landing-progress-ring" cx="30" cy="24" r="9" stroke-width="1.8"/>
                        <circle class="landing-progress-first" cx="30" cy="24" r="5.5"/>
                        <circle class="landing-progress-ring" cx="130" cy="24" r="9" stroke-width="1.8"/>
                        <circle class="landing-progress-second" cx="130" cy="24" r="5.5"/>
                        <circle class="landing-progress-ring" cx="230" cy="24" r="9" stroke-width="1.8"/>
                        <circle class="landing-progress-third" cx="230" cy="24" r="5.5"/>
                        <circle class="landing-progress-ring" cx="330" cy="24" r="12" stroke-width="1.8"/>
                        <g class="landing-progress-done"><circle cx="330" cy="24" r="12"/><path d="M324 24.5 L328.5 29 L336.5 19.5" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>
                        <g class="landing-progress-labels" text-anchor="middle" font-size="11" font-family="system-ui,sans-serif"><text x="30" y="62">Assigned</text><text x="130" y="62">In progress</text><text x="230" y="62">Needs help</text><text x="330" y="62">Done</text></g>
                    </svg>
                </div>
                <p class="landing-description">Everyone knows what they own, and when it is due.</p>
                <div class="landing-actions">
                    <button class="landing-primary" type="button" data-open-auth="signup">Get started</button>
                    <button class="landing-secondary" type="button" data-open-auth="login">Log in</button>
                </div>
                <section class="landing-features" id="how-it-works" aria-label="How CRAFT works">
                    <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/></svg></span><h2>Assign</h2><span class="landing-feature-description">Every task gets an owner and a due date.</span></article>
                    <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14"/></svg></span><h2>Submit</h2><span class="landing-feature-description">Upload files or links as proof of work.</span></article>
                    <article><span class="landing-feature-icon"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M6 17h12l-1.5-2v-4a4.5 4.5 0 0 0-9 0v4L6 17zM10 20h4"/></svg></span><h2>Follow up</h2><span class="landing-feature-description">Send a kind check-in before deadlines slip.</span></article>
                </section>
            </div>
            <footer class="landing-footer">Made for the students of Mindanao State University – Iligan Institute of Technology</footer>
        </section>

        <section class="form-panel" id="account-workspace" aria-label="CRAFT account and project workspace" hidden>
            <div class="form-wrap" id="auth-panel" role="dialog" aria-modal="true" aria-labelledby="login-heading" hidden>
                <div class="auth-brand">
                    <svg class="auth-mark" width="54" height="54" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M42 49 C28 54 14 47 14 33 L14 14 L25 22 Q32 19.5 39 22 L50 14 L50 35"/><path d="M25 35 L30 40 L39 30"/></g></svg>
                    <span class="auth-wordmark">CRAFT</span>
                </div>
                <p class="auth-brand-tagline">Everyone knows what they own, and when it is due.</p>
                <p class="auth-workspace-label"><span class="auth-workspace-badge">MSU-IIT student workspace</span></p>
                <div id="auth-options">
                <h2 id="login-heading">Welcome to CRAFT</h2>
                <p class="login-tagline" id="login-tagline">Sign in to your project workspace.</p>

                <button class="google-button" id="google-auth-button" type="button">
                    <svg class="google-mark" aria-hidden="true" focusable="false" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.18v5.13h6.61c3.87-3.56 6.08-8.81 6.08-14.81Z"/><path fill="#34A853" d="M24 44c5.4 0 9.93-1.79 13.24-4.85l-6.61-5.13c-1.79 1.2-4.08 1.93-6.63 1.93-5.21 0-9.63-3.52-11.21-8.26H5.97v5.29A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.79 27.69a12 12 0 0 1 0-7.38v-5.29H5.97a20 20 0 0 0 0 17.96l6.82-5.29Z"/><path fill="#EA4335" d="M24 12.05c2.95 0 5.59 1.02 7.67 3.02l5.75-5.75A19.3 19.3 0 0 0 24 4a20 20 0 0 0-18.03 11.02l6.82 5.29c1.58-4.74 6-8.26 11.21-8.26Z"/></svg>
                    <span id="google-button-label">Continue with Google</span>
                </button>
                <p class="form-message" id="form-message" role="status" aria-live="polite"></p>
                <p class="auth-mode-prompt"><span id="auth-mode-prompt">New here?</span> <button id="auth-mode-toggle" type="button">Sign up</button></p>
                <button class="auth-back" id="close-auth" type="button"><span aria-hidden="true">←</span> Back to home</button>
                </div>
                <section id="profile-setup-panel" aria-labelledby="profile-setup-heading" hidden>
                    <h2 id="profile-setup-heading">Complete your profile</h2>
                    <p class="login-tagline">Enter your first name and surname so your teammates know who you are.</p>
                    <form id="profile-setup-form">
                        <div class="account-name-fields">
                            <div class="field-group"><label for="setup-first-name">First name</label><input id="setup-first-name" name="first_name" autocomplete="given-name" maxlength="80" required></div>
                            <div class="field-group"><label for="setup-last-name">Surname</label><input id="setup-last-name" name="last_name" autocomplete="family-name" maxlength="80" required></div>
                        </div>
                        <p class="form-message" id="profile-setup-message" role="status" aria-live="polite"></p>
                        <button class="profile-setup-submit" id="profile-setup-submit" type="submit">Continue to CRAFT</button>
                    </form>
                    <button class="auth-back" id="profile-setup-signout" type="button">Log out</button>
                </section>
                <x-theme-toggle class="auth-theme-toggle" />
            </div>

            <div class="dashboard-wrap" id="dashboard-panel" hidden>
                <header class="workspace-topbar">
                    <a class="workspace-brand" href="{{ route('home') }}" aria-label="CRAFT home"><svg width="30" height="30" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M83 54V15L62 31a42 42 0 0 0-25 0L16 15v38c0 27 22 40 51 30"/><path d="m38 55 11 11 19-21"/></svg>CRAFT</a>
                    <div class="workspace-topbar-actions">
                        <x-theme-toggle />
                        <details class="account-dropdown" id="account-menu">
                            <summary class="account-trigger" id="account-menu-trigger" aria-label="Account options" aria-haspopup="menu"><span class="account-avatar" id="account-avatar" aria-hidden="true"></span><span id="account-name">Account</span><svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg></summary>
                            <div class="account-menu" role="menu" aria-label="Account options">
                                <div class="account-current"><span class="account-avatar account-avatar-large" id="account-menu-avatar" aria-hidden="true"></span><div><strong id="account-menu-name"></strong><small id="account-menu-email"></small><span class="account-student-badge">MSU-IIT student</span></div></div>
                                <button class="account-menu-item" id="view-profile-button" role="menuitem" type="button">View profile</button>
                                <button class="account-menu-item" id="switch-account-button" role="menuitem" type="button">Switch Google account</button>
                                <button class="account-menu-item" id="sign-out-button" role="menuitem" type="button">Log out</button>
                                <p class="form-message" id="account-menu-message" role="status" aria-live="polite"></p>
                            </div>
                        </details>
                    </div>
                </header>

                <dialog class="profile-dialog" id="profile-dialog" aria-labelledby="profile-heading">
                    <section class="profile-dialog-content">
                        <header class="profile-dialog-header"><h2 id="profile-heading">Your profile</h2><button class="profile-close" id="close-profile" type="button" aria-label="Close profile">×</button></header>
                        <div class="profile-identity"><span class="account-avatar account-avatar-xl" id="profile-avatar" aria-hidden="true"></span><div><h3 id="profile-full-name"></h3><p id="profile-email"></p><p id="profile-program"></p><span class="account-student-badge">MSU-IIT student</span></div></div>
                        <p class="form-message" id="profile-message" role="status" aria-live="polite"></p>
                        <dl class="profile-stats"><div><dt>Projects</dt><dd id="profile-project-count">0</dd></div><div><dt>Tasks assigned</dt><dd id="profile-task-count">0</dd></div><div><dt>Tasks completed</dt><dd id="profile-completed-count">0</dd></div><div><dt>Files submitted</dt><dd id="profile-file-count">0</dd></div></dl>
                        <p class="profile-workspace-note">MSU-IIT student workspace</p>
                        <button class="submit-button" id="edit-profile-button" type="button">Edit profile</button>
                    </section>
                </dialog>

                <dialog class="profile-dialog" id="profile-edit-dialog" aria-labelledby="profile-edit-heading">
                    <section class="profile-dialog-content">
                        <header class="profile-dialog-header"><h2 id="profile-edit-heading">Edit profile</h2><button class="profile-close" id="close-profile-edit" type="button" aria-label="Close profile editor">×</button></header>
                        <form id="profile-edit-form">
                            <div class="profile-photo-editor"><span class="account-avatar account-avatar-xl" id="profile-avatar-preview" aria-hidden="true"></span><div class="field-group"><label for="profile-avatar-file">Profile photo</label><input id="profile-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="profile-photo-help"><button class="text-button" id="remove-profile-photo" type="button">Remove photo</button></div></div>
                            <p class="profile-photo-help" id="profile-photo-help">JPG, PNG, or WebP. Up to 2 MB.</p>
                            <div class="account-name-fields"><div class="field-group"><label for="profile-first-name">First name</label><input id="profile-first-name" name="first_name" autocomplete="given-name" maxlength="80" required></div><div class="field-group"><label for="profile-last-name">Surname</label><input id="profile-last-name" name="last_name" autocomplete="family-name" maxlength="80" required></div></div>
                            <div class="field-group"><label for="profile-college-program">College or program <span class="optional-label">Optional</span></label><input id="profile-college-program" name="program" maxlength="120" placeholder="e.g. BS Computer Science"></div>
                            <p class="form-message" id="profile-edit-message" role="status" aria-live="polite"></p>
                            <div class="profile-edit-actions"><button class="submit-button" id="save-profile-button" type="submit">Save changes</button><button class="text-button" id="cancel-profile-edit" type="button">Cancel</button></div>
                        </form>
                    </section>
                </dialog>

                <div class="workspace-shell">
                    <nav class="workspace-nav" aria-label="Workspace navigation">
                        <a class="workspace-nav-button is-active" id="workspace-projects-nav" href="{{ route('projects.index') }}" data-workspace-view="projects" aria-current="page" title="Projects">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M8 5V3.5h8V5M8 10h8M8 14h5" /></svg>
                            <span class="workspace-nav-label">Projects</span>
                        </a>
                        <a class="workspace-nav-button" id="workspace-tasks-nav" href="{{ route('tasks.index') }}" data-workspace-view="tasks" title="My tasks">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 7 1.5 1.5L8 6M11 7h9M4 13l1.5 1.5L8 12M11 13h9M4 19l1.5 1.5L8 18M11 19h9" /></svg>
                            <span class="workspace-nav-label">My tasks</span>
                        </a>
                        <a class="workspace-nav-button" id="workspace-calendar-nav" href="{{ route('calendar') }}" data-workspace-view="calendar" title="Calendar">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" /></svg>
                            <span class="workspace-nav-label">Calendar</span>
                        </a>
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
                    <a class="back-button" id="back-to-projects" href="{{ route('projects.index') }}">
                        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 18-6-6 6-6M8 12h12" /></svg>
                        All projects
                    </a>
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
                            <button class="project-tab" id="project-overview-tab" type="button" role="tab" aria-selected="false" aria-controls="project-overview-view" hidden>
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16v16H4ZM8 8h8M8 12h8M8 16h4" /></svg>
                                <span>Overview</span>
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

                    <dialog class="task-delete-dialog" id="task-delete-dialog" aria-labelledby="task-delete-heading">
                        <div class="task-delete-dialog-content">
                            <button class="task-management-close" id="close-task-delete" type="button" aria-label="Cancel task deletion">
                                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                            </button>
                            <h3 id="task-delete-heading">Delete task?</h3>
                            <p>You are about to delete <strong id="task-delete-title"></strong> and all its submissions, links, and uploaded files. This cannot be undone.</p>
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

                    <section class="manage-view" id="project-overview-view" role="tabpanel" aria-labelledby="project-overview-tab" hidden>
                        <div class="manage-overview-grid">
                            <section class="manage-panel" aria-labelledby="overview-project-heading">
                                <header class="manage-panel-header">
                                    <h3 id="overview-project-heading">Project details</h3>
                                </header>
                                <dl class="manage-project-details">
                                    <div><dt>Project name</dt><dd id="overview-project-name"></dd></div>
                                    <div><dt>Course code</dt><dd id="overview-project-course"></dd></div>
                                    <div><dt>Final deadline</dt><dd id="overview-project-deadline"></dd></div>
                                </dl>
                            </section>

                            <section class="manage-panel" aria-labelledby="overview-members-heading">
                                <header class="manage-panel-header">
                                    <h3 id="overview-members-heading">Members</h3>
                                    <span class="project-count" id="overview-member-count"></span>
                                </header>
                                <ul class="manage-members-list" id="overview-members-list"></ul>
                            </section>
                        </div>
                    </section>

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
                <dialog class="task-form-dialog" id="task-form-dialog" aria-labelledby="task-form-title">
                    <div class="task-form-dialog-content">
                        <button class="task-management-close" id="close-task-form" type="button" aria-label="Close task form">
                            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
                        </button>
                        <section class="project-form-card task-form-card">
                            <h3 id="task-form-title">Create a task</h3>
                            <p class="task-form-message" id="task-form-message" role="status" aria-live="polite"></p>
                            <form id="task-form">
                                <div class="field-group" id="task-project-field" hidden>
                                    <label for="task-project">Project</label>
                                    <select id="task-project" name="project"></select>
                                </div>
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
                            <p class="workspace-calendar-hint">Click a date to create a task. Your assigned tasks appear here.</p>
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
    <div class="toast-region" id="toast-region" popover="manual" role="region" aria-label="Notifications"></div>
</body>
</html>
