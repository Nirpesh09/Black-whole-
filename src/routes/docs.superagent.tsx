import { createFileRoute } from "@tanstack/react-router";
import {
  DocTitle,
  Lead,
  H2,
  H3,
  P,
  UL,
  OL,
  Note,
  Callout,
  Steps,
  Step,
  FeatureGrid,
  Pill,
  DocVideo,
  Code,
  Table,
} from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/superagent")({
  head: () => ({
    meta: [
      { title: "Super Agent: Black Whole Docs" },
      {
        name: "description",
        content:
          "Learn how the super agent helps with general research, writing, planning, and files alongside your build projects.",
      },
      { property: "og:title", content: "Super Agent: Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/superagent" }],
  }),
  component: SuperAgent,
});

function SuperAgent() {
  return (
    <article>
      <DocTitle kicker="General Assistant">Super Agent</DocTitle>
      <Lead>
        The super agent lives at <code>/agent/chat</code> inside the same account as your projects.
        It handles questions, research, writing, planning, and working on files, separate from the site builder.
      </Lead>

      <DocVideo
        src="/docs/video/superagent-demo.mp4"
        poster="/docs/video/superagent-demo.jpg"
        title="The super agent in one minute"
      />

      <H2 id="overview">Overview and Capabilities</H2>
      <P>
        While the build agent writes and publishes a website inside a project, the super agent is the assistant you talk to about anything, and it can help plan a build before you start one.
      </P>

      <FeatureGrid
        items={[
          { title: "Chat Workspace", body: "Main chat interface located at /agent/chat for open-ended assistance." },
          { title: "Durable Memory", body: "Saved memory at /agent/memory keeps preferences and facts across chats." },
          { title: "Private Files", body: "Private workspace at /agent/files where it can read and write files it produces." },
          { title: "Saved Commands", body: "Reusable saved instructions living at /agent/commands." },
        ]}
      />

      <H2 id="workspace-tools">Agent Workspace Tools</H2>
      <P>The super agent provides specialized areas to manage your workflow:</P>
      <UL>
        <li><Pill>Memory</Pill> Keeps durable memory at <code>/agent/memory</code> so preferences and facts survive across conversations.</li>
        <li><Pill>Files</Pill> Private workspace at <code>/agent/files</code> where it can read and write files it produces.</li>
        <li><Pill>Commands</Pill> Reusable saved instructions live at <code>/agent/commands</code>.</li>
        <li><Pill>Connectors</Pill> It can be connected to outside services at <code>/agent/connectors</code>.</li>
        <li><Pill>Settings</Pill> Settings for the agent are at <code>/agent/settings</code>.</li>
      </UL>

      <H2 id="workflow-steps">Workflow Steps</H2>
      <OL>
        <li>Start conversations at <code>/agent/chat</code> for questions, research, writing, and planning.</li>
        <li>Keep durable memory at <code>/agent/memory</code> so preferences and facts survive across conversations.</li>
        <li>Work on files in your private workspace at <code>/agent/files</code>.</li>
      </OL>

      <H2 id="comparison">Build Agent vs Super Agent</H2>
      <P>Both agents share the same account, plan, and credit balance.</P>
      <Table
        head={["Comparison", "Build agent", "Super agent"]}
        rows={[
          ["Where it lives", "Inside a specific project workspace", "At /agent/chat inside the same account"],
          ["What it produces", "Writes and publishes a website inside a project", "Builds, publishes and edits websites from chat and shares the live URL — plus questions, research, writing, planning, and files"],
          ["What it remembers", "Project build context and files", "Durable memory at /agent/memory across conversations"],
          ["How it publishes", "Deploys website builds directly", "Builds and publishes websites in chat, then shares the live URL"],
        ]}
      />

      <Callout tone="info" title="Shared Account, Plan, and Credits">
        Both agents share the same account, plan, and credit balance.
      </Callout>

      <H2 id="getting-started">Getting Started Walkthrough</H2>
      <Steps>
        <Step n={1} title="Open Agent Chat">Navigate to <code>/agent/chat</code> to talk to the general assistant.</Step>
        <Step n={2} title="Plan or Research">Ask questions, research topics, draft content, or plan a build before you start one.</Step>
        <Step n={3} title="Manage Workspace Files">Use <code>/agent/files</code> to read and write files produced by the agent.</Step>
      </Steps>

      <H3>Example Saved Commands</H3>
      <Code>{`/agent/connectors -> connect to outside services\n/agent/commands -> execute reusable saved instructions`}</Code>

      <Note title="Tip for Planning Builds">
        The build agent writes and publishes a website inside a project. Use the super agent first to help plan a build before you start one.
      </Note>
    </article>
  );
}
