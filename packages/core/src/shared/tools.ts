import { defineMessages } from "@daive/sdk/i18n"

/** Every tool of Claude Code, by what it is for. A test says when a new one is missing. */
export const TOOLS = {
  files: ["Read", "Glob", "Grep", "LSP", "Edit", "Write", "NotebookEdit"],
  commands: ["Bash", "PowerShell", "Monitor"],
  web: ["WebFetch", "WebSearch", "OfferChromeSetup"],
  delegation: [
    "Agent",
    "SubagentHandback",
    "ListAgents",
    "SendMessage",
    "Workflow",
    "Skill",
    "propose_skills",
  ],
  organization: [
    "TodoWrite",
    "TaskCreate",
    "TaskGet",
    "TaskList",
    "TaskUpdate",
    "TaskStop",
    "SetGoal",
    "EnterPlanMode",
    "ExitPlanMode",
    "EnterWorktree",
    "ExitWorktree",
    "ReportFindings",
  ],
  later: ["ScheduleWakeup", "CronCreate", "CronList", "CronDelete", "RemoteTrigger"],
  me: [
    "AskUserQuestion",
    "SendUserMessage",
    "SendUserFile",
    "PushNotification",
    "ReadNotifications",
  ],
  servers: [
    "ToolSearch",
    "WaitForMcpServers",
    "ListMcpResourcesTool",
    "ReadMcpResourceTool",
    "ReadMcpResourceDirTool",
  ],
  claude: [
    "Artifact",
    "ClaudeDesign",
    "Projects",
    "SendFeedback",
    "ShareOnboardingGuide",
    "ShowOnboardingRolePicker",
    "EndConversation",
  ],
} as const

export type ToolGroup = keyof typeof TOOLS
export type Tool = (typeof TOOLS)[ToolGroup][number]

export const TOOL_GROUPS = Object.keys(TOOLS) as ReadonlyArray<ToolGroup>
export const TOOL_NAMES: ReadonlyArray<Tool> = Object.values(TOOLS).flat()

/** What each tool does. */
export const ToolMessages = defineMessages("tools", {
  en: {
    files: "Files",
    commands: "Commands",
    web: "Web",
    delegation: "Other agents and skills",
    organization: "Its own organization",
    later: "Work for later",
    me: "Reaching me",
    servers: "MCP servers",
    claude: "Claude and claude.ai",
    Read: "Read a file",
    Glob: "Find files by name",
    Grep: "Search in files",
    LSP: "Ask the language server about the code",
    Edit: "Change a file",
    Write: "Create or replace a file",
    NotebookEdit: "Change a notebook",
    Bash: "Run a command",
    PowerShell: "Run a PowerShell command",
    Monitor: "Watch a command in the background",
    WebFetch: "Read a web page",
    WebSearch: "Search the web",
    OfferChromeSetup: "Offer to set up Chrome",
    Agent: "Start another agent",
    SubagentHandback: "Hand its work back to the agent that started it",
    ListAgents: "List the agents it can write to",
    SendMessage: "Write to another agent",
    Workflow: "Run a workflow of many agents",
    Skill: "Use a skill",
    propose_skills: "Propose skills",
    TodoWrite: "Keep a list of what is left to do",
    TaskCreate: "Create a task",
    TaskGet: "Read a task",
    TaskList: "List its tasks",
    TaskUpdate: "Change a task",
    TaskStop: "Stop what runs in the background",
    SetGoal: "Set its goal",
    EnterPlanMode: "Start to plan",
    ExitPlanMode: "End its plan",
    EnterWorktree: "Work in a worktree of its own",
    ExitWorktree: "Leave its worktree",
    ReportFindings: "Report what a review found",
    ScheduleWakeup: "Wake up later",
    CronCreate: "Schedule something",
    CronList: "List what is scheduled",
    CronDelete: "Remove what is scheduled",
    RemoteTrigger: "Change the scheduled tasks of claude.ai",
    AskUserQuestion: "Ask me a question",
    SendUserMessage: "Send me a message",
    SendUserFile: "Send me a file",
    PushNotification: "Notify me",
    ReadNotifications: "Read its notifications",
    ToolSearch: "Look for a tool",
    WaitForMcpServers: "Wait for the servers to start",
    ListMcpResourcesTool: "List what the servers hold",
    ReadMcpResourceTool: "Read what a server holds",
    ReadMcpResourceDirTool: "List a folder of a server",
    Artifact: "Publish a page on claude.ai",
    ClaudeDesign: "Use Claude Design",
    Projects: "Use the projects of claude.ai",
    SendFeedback: "Send feedback to Anthropic",
    ShareOnboardingGuide: "Share an onboarding guide",
    ShowOnboardingRolePicker: "Ask me my role",
    EndConversation: "End the conversation",
  },
})

/** `ListWorkspaces` is "List workspaces". */
export const sentenceOf = (request: string) => {
  const words = request.replace(/(?<=[a-z])(?=[A-Z])/g, " ").toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
