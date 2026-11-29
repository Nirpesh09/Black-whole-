import { Link } from "@tanstack/react-router";

export function SeoContent() {
  return (
    <section aria-labelledby="workshop-brief" className="mx-auto w-full max-w-3xl px-6 py-16">
      <h2 id="workshop-brief" className="font-serif text-3xl italic sm:text-4xl">
        Try a first brief for a workshop website
      </h2>
      <blockquote className="my-6 border-l-2 border-current pl-5 text-lg">
        Build a one-page site for a fictional pottery workshop. Show Saturday and Sunday classes,
        with a day filter. Each result should tell me which class I selected. Use sample times
        and label them as examples. Keep bookings closed until I provide an enquiry address.
      </blockquote>
      <p className="leading-relaxed">
        In the preview, choose Sunday. Check that Saturday disappears and the selected class
        matches the one you clicked. Then ask for Saturday to move to Friday. Repeat the
        filter check on a phone-sized screen. This gives you a way to judge the build before you publish.
      </p>
      <p className="mt-4 leading-relaxed">
        Follow the <Link to="/docs/getting-started" className="underline">first-build guide</Link>,
        check the <Link to="/pricing" className="underline">current plans and credits</Link>, or
        browse the <Link to="/examples" className="underline">worked examples</Link>.
      </p>
    </section>
  );
}
