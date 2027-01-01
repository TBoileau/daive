import { defineMessages } from "@daive/sdk/i18n"

/** The words of the workspaces and of the views. */
export const WorkMessages = defineMessages("work", {
  en: {
    work: "Workspaces",
    description: "The folders work is done in, and what belongs to each.",
    worktrees: "Where worktrees are made",
    worktreesHint:
      "From the folder of the workspace, or a whole path. Each isolated run has a folder of its own there.",
    branches: "Branches start with",
    branchesHint: "Those made for an isolated run.",
    becauseRule: (p: { workspace: string }) => `A rule of ${p.workspace} says so.`,
    becauseClone: (p: { workspace: string }) => `${p.workspace} is a clone of its repository.`,
    workspaces: "Workspaces",
    workspace: "Workspace",
    workspacesHint:
      "The folders work is done in. Their rules say which issues, pull requests and other things belong to each.",
    workspacesUnreadable: "The workspaces could not be read",
    noWorkspace: "No workspace",
    noWorkspaceHint: "Add a folder of this computer: a repository, or any other.",
    addWorkspace: "Add a workspace",
    folder: "Folder",
    folderHint: "Type a path, or pick a folder.",
    add: "Add",
    repository: "Repository",
    plainFolder: "Folder, without branches",
    missingFolder: "Its folder is gone",
    countRules: (p: { count: number }) =>
      p.count === 0 ? "No rule" : p.count === 1 ? "1 rule" : `${p.count} rules`,
    countSessions: (p: { count: number }) => (p.count === 1 ? "1 session" : `${p.count} sessions`),
    name: "Name",
    view: "View",
    rules: "Rules",
    rulesHint:
      "An issue, a pull request or any other thing belongs here when one of these is true of it.",
    rulesRepository:
      "What comes from its repository belongs here without a rule, unless a rule of another workspace takes it.",
    noRule:
      "No rule yet. One is offered each time something starts on a thing that belongs nowhere.",
    addRule: "Add a rule",
    removeRule: "Remove this rule",
    ruleKindGone: "The plugin of this rule does not run: it takes nothing.",
    worktreesOf: "Worktrees",
    worktreesOfHint: "The copies runs and sessions work in, each on its branch.",
    noWorktree: "No worktree",
    changedFiles: (p: { count: number }) =>
      p.count === 0
        ? "Nothing to commit"
        : p.count === 1
          ? "1 file to commit"
          : `${p.count} files to commit`,
    removeWorktree: "Remove this worktree",
    removeWorktreeTitle: (p: { branch: string }) => `Remove the worktree of ${p.branch}?`,
    removeWorktreeBody: "Its folder is deleted. Its branch stays, with its commits.",
    removeWorktreeLoses: (p: { count: number }) =>
      p.count === 1
        ? "1 file of it is not committed, and is lost."
        : `${p.count} files of it are not committed, and are lost.`,
    remove: "Remove",
    trust: "I trust this folder",
    trustHint:
      "Claude Code also follows its CLAUDE.md, skills, permissions and hooks. Hooks run commands without asking.",
    removeWorkspace: "Remove this workspace",
    removeWorkspaceTitle: (p: { workspace: string }) => `Remove ${p.workspace}?`,
    removeWorkspaceBody: "Daive forgets it and its rules. Its folder stays as it is.",
    sessions: "Sessions",
    views: "Views",
    runs: "Runs",
    addWorkspaceHint: "Any folder of this computer. One that is a git repository has branches too.",
    cancel: "Cancel",
    details: "Details",
    kind: "Kind",
    remote: "Cloned from",
    defaultBranch: "Default branch",
    noSession: "No session works here.",
    nameHint: "Its folder keeps its own.",
    needsName: "It needs a name.",
    ruleUnfinished: "A rule is not finished.",
    noStore: "No plugin brings issues, pull requests or anything a rule could take.",
    worktreesUnreadable: "The worktrees could not be read",
    settings: "Workspaces",
    settingsHint: "Where runs and sessions that are apart from my own work are.",
    unknownWorkspace: "There is no such workspace any more.",
  },
})
