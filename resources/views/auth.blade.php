<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#f5f7f4">
    <title>CRAFT | Collaborative work, made clear</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    <main class="auth-layout">
        <section class="form-panel" aria-label="CRAFT account and project workspace">
            <div class="form-wrap" id="auth-panel">
                <div class="mobile-brand">
                    <span class="brand-mark" aria-hidden="true">c</span>
                    <span>CRAFT</span>
                </div>
                <p class="eyebrow form-eyebrow">Your team’s next chapter</p>
                <h2 id="form-title">Welcome back</h2>
                <p class="form-subtitle" id="form-subtitle">Sign in to pick up where your team left off.</p>

                <div class="auth-switch" role="tablist" aria-label="Choose an account action">
                    <button class="switch-button is-active" id="sign-in-tab" type="button" role="tab" aria-selected="true">Sign in</button>
                    <button class="switch-button" id="sign-up-tab" type="button" role="tab" aria-selected="false">Create account</button>
                </div>

                <button class="google-button" id="google-auth-button" type="button">
                    <span class="google-mark" aria-hidden="true">G</span>
                    <span id="google-button-label">Continue with Google</span>
                </button>
                <div class="auth-divider"><span>or continue with email</span></div>

                <form id="auth-form">
                    <div class="field-group is-hidden" id="name-field">
                        <label for="full-name">Your name</label>
                        <input id="full-name" name="fullName" type="text" autocomplete="name" placeholder="e.g. Jamie Lee" disabled>
                    </div>

                    <div class="field-group">
                        <label for="email">Email address</label>
                        <input id="email" name="email" type="email" autocomplete="email" placeholder="you@company.com" required>
                    </div>

                    <div class="field-group">
                        <div class="label-row">
                            <label for="password">Password</label>
                        </div>
                        <input id="password" name="password" type="password" autocomplete="current-password" placeholder="At least 8 characters" minlength="8" required>
                    </div>

                    <div class="field-group is-hidden" id="confirm-password-field">
                        <label for="confirm-password">Confirm password</label>
                        <input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" placeholder="Enter your password again" disabled>
                    </div>

                    <p class="form-message" id="form-message" role="status" aria-live="polite"></p>

                    <button class="submit-button" id="submit-button" type="submit">
                        <span id="submit-label">Sign in to CRAFT</span>
                        <span class="button-arrow" aria-hidden="true">→</span>
                    </button>
                </form>

                <p class="terms-copy">By continuing, you agree to use CRAFT responsibly with your team.</p>
                <div class="form-footer">
                    <span>Made for teams that follow through</span>
                    <span class="footer-spark" aria-hidden="true">✳</span>
                </div>
            </div>

            <div class="dashboard-wrap" id="dashboard-panel" hidden>
                <div id="project-overview">
                <div class="mobile-brand dashboard-mobile-brand">
                    <span class="brand-mark" aria-hidden="true">c</span>
                    <span>CRAFT</span>
                </div>

                <header class="dashboard-header">
                    <div>
                        <p class="eyebrow form-eyebrow">Project workspace</p>
                        <h2 id="dashboard-title">Your projects</h2>
                        <p class="dashboard-greeting" id="dashboard-greeting"></p>
                    </div>
                    <button class="signout-button" id="sign-out-button" type="button">Sign out</button>
                </header>

                <p class="dashboard-message" id="dashboard-message" role="status" aria-live="polite"></p>

                <div class="dashboard-actions">
                    <button class="action-card" id="create-project-toggle" type="button">
                        <span class="action-card-icon" aria-hidden="true">+</span>
                        <span>
                            <strong>Create a project</strong>
                            <small>Start a group workspace</small>
                        </span>
                    </button>
                    <button class="action-card" id="join-project-toggle" type="button">
                        <span class="action-card-icon action-card-icon-join" aria-hidden="true">↗</span>
                        <span>
                            <strong>Join a project</strong>
                            <small>Enter your team’s invite code</small>
                        </span>
                    </button>
                </div>

                <section class="project-form-card" id="create-project-panel" aria-labelledby="create-project-title" hidden>
                    <h3 id="create-project-title">Create a project</h3>
                    <form id="create-project-form">
                        <div class="project-field-grid">
                            <div class="field-group">
                                <label for="project-name">Project title</label>
                                <input id="project-name" name="name" type="text" maxlength="120" placeholder="e.g. CRAFT Capstone" required>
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
                                <span class="button-arrow" aria-hidden="true">→</span>
                            </button>
                            <button class="text-button" id="cancel-create-project" type="button">Cancel</button>
                        </div>
                    </form>
                </section>

                <section class="project-form-card" id="join-project-panel" aria-labelledby="join-project-title" hidden>
                    <h3 id="join-project-title">Join a project</h3>
                    <p class="project-form-description">Ask a project leader for the 16-character invite code.</p>
                    <form id="join-project-form">
                        <div class="field-group">
                            <label for="invite-code">Project invite code</label>
                            <input id="invite-code" name="inviteCode" type="text" minlength="16" maxlength="16" pattern="[A-Fa-f0-9]{16}" autocomplete="off" autocapitalize="characters" placeholder="e.g. 7C91AB23D4E5F607" required>
                        </div>
                        <div class="project-form-actions">
                            <button class="submit-button" id="join-project-submit" type="submit">
                                <span>Join project</span>
                                <span class="button-arrow" aria-hidden="true">→</span>
                            </button>
                            <button class="text-button" id="cancel-join-project" type="button">Cancel</button>
                        </div>
                    </form>
                </section>

                <section class="projects-section" aria-labelledby="projects-section-title">
                    <div class="projects-heading">
                        <h3 id="projects-section-title">My projects</h3>
                        <span class="project-count" id="project-count"></span>
                    </div>
                    <div class="empty-projects" id="empty-projects" hidden>
                        <span class="empty-project-icon" aria-hidden="true">✳</span>
                        <h4>No projects yet</h4>
                        <p>Create a project for your group or join one with an invite code.</p>
                    </div>
                    <div class="projects-grid" id="projects-list"></div>
                </section>
                </div>

                <section class="project-detail-panel" id="project-detail-panel" aria-labelledby="selected-project-title" hidden>
                    <button class="back-button" id="back-to-projects" type="button">← All projects</button>
                    <header class="project-detail-header">
                        <div>
                            <p class="eyebrow form-eyebrow">Project workspace</p>
                            <h2 id="selected-project-title"></h2>
                            <p class="project-detail-subtitle" id="selected-project-subtitle"></p>
                        </div>
                        <div class="detail-invite">
                            <span>Invite code</span>
                            <code id="selected-project-invite"></code>
                        </div>
                    </header>

                    <div class="task-toolbar">
                        <div class="projects-heading">
                            <h3 id="task-section-title">Tasks</h3>
                            <span class="project-count" id="task-count"></span>
                        </div>
                        <div class="task-toolbar-controls">
                            <label class="filter-label" for="task-status-filter">Status</label>
                            <select id="task-status-filter">
                                <option value="all">All tasks</option>
                                <option value="not_started">Not started</option>
                                <option value="in_progress">In progress</option>
                                <option value="completed">Completed</option>
                            </select>
                            <button class="new-task-button" id="new-task-toggle" type="button">+ New task</button>
                        </div>
                    </div>

                    <p class="dashboard-message" id="task-message" role="status" aria-live="polite"></p>

                    <section class="project-form-card task-form-card" id="task-form-panel" aria-labelledby="task-form-title" hidden>
                        <h3 id="task-form-title">Create a task</h3>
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
                                    <span class="button-arrow" aria-hidden="true">→</span>
                                </button>
                                <button class="text-button" id="cancel-task-form" type="button">Cancel</button>
                            </div>
                        </form>
                    </section>

                    <div class="empty-projects" id="empty-tasks" hidden>
                        <span class="empty-project-icon" aria-hidden="true">✳</span>
                        <h4>No tasks yet</h4>
                        <p>Create the first task and assign responsibility to your teammates.</p>
                    </div>
                    <div class="tasks-list" id="tasks-list"></div>

                    <section class="activity-section" aria-labelledby="activity-section-title">
                        <div class="projects-heading">
                            <h3 id="activity-section-title">Project activity</h3>
                            <span class="project-count" id="activity-count"></span>
                        </div>
                        <p class="activity-message" id="activity-message" role="status" aria-live="polite">No activity yet.</p>
                        <ol class="activity-list" id="activity-list" role="log" aria-labelledby="activity-section-title" aria-live="polite"></ol>
                    </section>
                </section>
            </div>
        </section>
    </main>
</body>
</html>
