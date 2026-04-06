import { env } from '@/shared/config';

export function HomePage() {
  return (
    <main className="page">
      <section className="hero">
        <p className="eyebrow">Base application</p>
        <h1>{env.appName}</h1>
        <p>
          Next.js App Router starter with testing, shared config, aliases, and a
          Feature-Sliced Design foundation for product work.
        </p>
        <p>
          Tailwind CSS v4 is enabled through an opt-in add-on, so utility styling
          can layer on top of the generated shell without changing the base route
          structure.
        </p>

      </section>
    </main>
  );
}
