import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, OL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/os-builder")({
  head: () => ({
    meta: [
      { title: "OS Builder — Black Whole Docs" },
      {
        name: "description",
        content:
          "Build your own Windows or Android operating system with Black Whole: pick OS in the prompt bar, describe it, preview it in a phone or desktop frame, customize it, and publish it.",
      },
      { property: "og:title", content: "OS Builder — Black Whole Docs" },
      {
        property: "og:description",
        content:
          "Your own OS, built end to end by the agent — boot, lock screen, real working apps, files, settings — in a phone or desktop frame.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/os-builder" }],
  }),
  component: OsBuilderDocs,
});

function OsBuilderDocs() {
  return (
    <article>
      <DocTitle kicker="Builder">OS Builder</DocTitle>
      <Lead>
        The OS Builder makes a complete working operating system from a prompt — Windows desktop
        or Android phone — with a boot screen, a lock screen, real working apps, files and
        settings. It is your OS: your name, your wallpaper, your apps. It previews in a phone or
        desktop frame and publishes through the same sandbox and deploy flow as a website.
      </Lead>

      <H2 id="start">How to build an OS</H2>
      <OL>
        <li>Open the dashboard and pick OS in the prompt bar.</li>
        <li>Pick Windows or Android on the kind switch next to it.</li>
        <li>
          Describe your OS — for example &ldquo;make me an Android OS called Nova, dark blue
          wallpaper, with Notes, Calculator and a music app&rdquo;.
        </li>
        <li>
          The agent builds the whole OS and shows it in the preview: a little phone opens for
          Android, a desktop window for Windows.
        </li>
        <li>
          Click the preview (or the full-screen button) to open the OS full screen in its frame.
        </li>
        <li>Change anything in the OS Settings app, then publish it like any site.</li>
      </OL>
      <P>
        Naming the kind in the prompt works too — &ldquo;make me an Android OS&rdquo; or &ldquo;build a
        Windows OS&rdquo;. When the prompt names a kind, the prompt wins over the switch; when it
        names neither, the switch decides, and the switch defaults to Windows.
      </P>

      <H2 id="kinds">Windows or Android</H2>
      <Table
        head={["Kind", "Frame", "Home", "Apps"]}
        rows={[
          [
            "Windows",
            "Desktop window",
            "Desktop icons + taskbar",
            "Start menu, File Explorer, Terminal, Notepad, Calculator, Browser, Photos, Music, Calendar, Notes",
          ],
          [
            "Android",
            "Phone",
            "App grid + widgets",
            "Phone, Messages, Camera, Gallery, Calculator, Notes, Files, Store, Clock",
          ],
        ]}
      />

      <H2 id="inside">What the OS contains</H2>
      <H3>Always</H3>
      <UL>
        <li>Boot screen with the OS name, then a lock screen with a live clock.</li>
        <li>Settings: OS name, wallpaper, accent colour, theme, and about.</li>
        <li>Everything saved between visits — settings, files, notes, messages.</li>
      </UL>
      <H3>Windows only</H3>
      <UL>
        <li>Taskbar with Start, search, pinned and running apps, system tray and clock.</li>
        <li>
          Window manager: drag, minimize, maximize, close, and snap to half the screen.
        </li>
        <li>Control center: wifi, brightness, volume, theme. Notification center.</li>
        <li>File Explorer and Terminal sharing one real file system.</li>
      </UL>
      <H3>Android only</H3>
      <UL>
        <li>Status bar with time, battery and signal; gesture navigation.</li>
        <li>App drawer, home-screen widgets, and a Store that really installs apps.</li>
        <li>Phone with contacts and call log; Messages with threaded conversations.</li>
      </UL>
      <P>
        Every button in the OS does something real. A control with no function behind it is a
        failed build — the agent removes it instead of faking it.
      </P>

      <H2 id="customize">Making it yours</H2>
      <P>
        The OS name, wallpaper, accent colour and app list come from your prompt when you give
        them, and everything can be changed later inside the OS Settings app. Changing the
        wallpaper in Settings changes the real OS — lock screen, home screen and desktop all
        follow it.
      </P>

      <H2 id="publish">Sandbox and publishing</H2>
      <P>
        An OS is built and run in the same sandbox as a website (E2B first, Daytona as
        fallback) and publishes through the same flow: Publish in the workspace, and the OS is
        live at your project address. There is no second deploy system to learn.
      </P>

      <Note title="The honest limit">
        The OS is a complete working simulation that runs in the browser. It is not a bootable
        OS image: it has no kernel, cannot run on bare hardware, and cannot install hardware
        drivers. It runs wherever a browser runs — including the phone frame on this page.
      </Note>

      <P>
        Start from the{" "}
        <Link to="/os" className="font-medium text-black underline">
          OS Builder page
        </Link>{" "}
        or straight from the{" "}
        <Link to="/dashboard" className="font-medium text-black underline">
          dashboard
        </Link>
        .
      </P>
    </article>
  );
}
