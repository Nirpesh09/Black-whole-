import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Section } from "@/components/site/PageShell";
import { OS_KINDS } from "@/lib/os-mode";

export const Route = createFileRoute("/os")({
  head: () => ({
    meta: [
      { title: "OS Builder — Black Whole" },
      {
        name: "description",
        content:
          "Build your own operating system with Black Whole: pick Windows or Android, describe it, and the agent builds a complete working OS — boot screen, lock screen, apps, settings — that you can preview in a phone or desktop frame and publish.",
      },
      { property: "og:title", content: "OS Builder — Black Whole" },
      {
        property: "og:description",
        content:
          "Your own Windows or Android OS, built by the agent end to end — boot, lock screen, apps, files, settings — previewed in a phone or desktop frame.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: "https://blackwhole.online/os" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/os" }],
  }),
  component: OsBuilderPage,
});

function OsBuilderPage() {
  return (
    <PageShell
      eyebrow="OS Builder"
      title="Build your own operating system."
      intro="Pick OS in the prompt bar, describe the system you want, and the agent builds it end to end — boot screen, lock screen, home screen, real working apps, files and settings. It is your OS: your name, your wallpaper, your apps. Preview it in a phone or a desktop frame, then publish it like any site."
    >
      <Section id="how" title="How it works">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Open the dashboard and pick <strong className="text-black">OS</strong> in the prompt
            bar, then <strong className="text-black">Windows</strong> or{" "}
            <strong className="text-black">Android</strong>.
          </li>
          <li>
            Describe your OS — a name, a wallpaper, the apps you want. Naming the kind in the
            prompt works too: &ldquo;make me an Android OS called Nova&rdquo;.
          </li>
          <li>
            The agent builds the whole OS and shows it in the preview — a little phone opens
            for Android, a desktop window for Windows. Click the preview to open the OS full
            screen.
          </li>
          <li>
            Change anything inside the OS Settings app, then publish it — the OS runs in the
            same sandbox and publishes through the same flow as a website.
          </li>
        </ol>
        <p>
          <Link
            to="/dashboard"
            className="inline-block rounded-lg bg-black px-5 py-2.5 text-[15px] font-semibold text-white transition-opacity hover:opacity-85"
          >
            Open Studio — build your OS
          </Link>
        </p>
      </Section>

      <Section id="kinds" title="Windows or Android">
        <ul className="list-disc space-y-1 pl-5">
          {OS_KINDS.map((k) => (
            <li key={k.id}>
              <strong className="text-black">{k.label}</strong> — {k.hint}
            </li>
          ))}
        </ul>
        <p>
          If the prompt names neither kind, the OS is built as a Windows desktop — the kind
          switch in the prompt bar always wins when you set it.
        </p>
      </Section>

      <Section id="inside" title="What the OS contains">
        <p>
          Every OS boots, locks, and unlocks, and every app inside it really works — no fake
          buttons, no dead controls.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-black">Windows:</strong> Start menu with search, taskbar
            with clock and system tray, window manager (drag, minimize, maximize, snap),
            control center, notifications, File Explorer, Settings, Notepad, Calculator,
            Terminal with real commands, Browser, Photos, Music, Calendar, sticky Notes.
          </li>
          <li>
            <strong className="text-black">Android:</strong> lock screen, home screen with app
            grid and widgets, app drawer, status bar, gesture navigation, Settings, Phone with
            contacts and call log, Messages, Camera, Gallery, Calculator, Notes, Files, Store,
            Clock with alarms and timer.
          </li>
          <li>
            <strong className="text-black">Both:</strong> your OS name, wallpaper and accent
            colour — from the prompt and changeable in Settings — with everything saved
            between visits.
          </li>
        </ul>
        <p>
          <Link to="/docs/os-builder" className="font-medium text-black underline">
            The full OS Builder guide
          </Link>
        </p>
      </Section>

      <Section id="honest" title="The honest limit">
        <p>
          The OS is a complete working simulation that runs in the browser — it boots, locks,
          runs apps and keeps files. It is not a bootable OS image: it has no kernel, cannot
          run on bare hardware, and cannot install real hardware drivers. It publishes as a
          website and runs wherever a browser runs.
        </p>
      </Section>
    </PageShell>
  );
}
